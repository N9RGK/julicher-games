// Meetpoint: lobbies, join codes and a message relay for network games (see ../docs/network-games.md).
// Any game can use it: rooms are kept apart by app id and protocol version, and game data is passed on unread.
//
//   GET  /v1/health                       "ok"
//   GET  /v1/apps/<app>/<ver>/rooms       one game's public rooms, as JSON
//   GET  /v1/rooms                        every game's public rooms, locked ones too, for the site's lobby
//   GET  /                                a small page listing the live rooms
//   GET  /dash                            the telemetry dashboard (LAN, or Cloudflare Access; see access.mjs)
//   WS   /dash/ws                         the dashboard's live feed
//   WS   /v1/ws?app=<app>&ver=<ver>       everything else (below)
//
// Over the WebSocket, text frames are JSON control messages and binary frames are game data:
//   -> {"t":"list"}                                    <- {"t":"rooms","rooms":[{room,code,name,players,max,info}]}
//   -> {"t":"host","name","max","public","info","game","quiet"} <- {"t":"hosted","room","code","you":0}
//        quiet: ms, optional: an owner who sends nothing for this long, while another player still does, loses the
//        room to that player. (A sleeping game keeps its socket: the browser or system answers the pings for it.)
//        game: {id,key}, optional: the game's identity in the ledger (ledger.mjs). Hosting a game the ledger still
//        remembers, with its key, gives the room the game's old join code; error game-live (with the live room's
//        id as room and its join code as join) if that game has a live room already.
//   -> {"t":"join","room"|"code","name"}               <- {"t":"welcome","you","host","room","peers":[{id,name}],"info"}   (host: the owner's id)
//   -> {"t":"find","game":{id,key}}                    <- {"t":"found","state":"live"|"away"|"none","room","code","players"}
//   -> {"t":"info","info"} (host)    -> {"t":"lock","locked"} (host)    -> {"t":"kick","id"} (host)
//   -> {"t":"give","id"} (host)      the room's ownership passes to that player
//   -> {"t":"leave"}                 -> {"t":"ping","ts"}  <- {"t":"pong","ts"}
//   -> {"t":"tm",...}                telemetry: how this player's machine and link are doing (telemetry.mjs)
//   <- {"t":"join","id","name"}   <- {"t":"leave","id"}   <- {"t":"info","info"}   <- {"t":"closed","why"}
//   <- {"t":"owner","id","was","why"}  the room has a new owner, who may use the owner's messages. why "left": the owner
//                                 left and the lowest id still in it took over (sent before that "leave"); why "given";
//                                 why "quiet": the owner is still in the room but went silent (see host, quiet).
//   <- {"t":"perf","scores":[{id,score}]}   to the owner, every few seconds: each player's fitness to host (lower is better)
//   <- {"t":"error","code"}       codes: bad-request, no-room, away (the game's players are all gone for now: try
//                                 again), full, locked, not-host, too-many-rooms, too-fast, taken, game-live
//   binary [to][from][payload...]: to = a peer id or 255 for everyone else; the server fills in from.
// A room closes when its last player leaves.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { createLedger, okGame } from './ledger.mjs';
import { createTelemetry } from './telemetry.mjs';
import { createProbes } from './probes.mjs';
import { createAccess } from './access.mjs';

const PORT = Number(process.env.PORT || 3400);
const LIMIT = {
  players: 32,            // per room
  frame: 2 << 20,         // largest message, bytes (a game's full state can be big)
  control: 8192,          // largest control message
  rate: 200, burst: 600,  // messages per second per player
  roomsPerIp: 5,          // rooms open at once from one address
  idleMs: 10 * 60e3,      // a room with no messages closes
  lifeMs: 12 * 3600e3,    // any room closes
  list: 200,              // rooms returned by a list
  info: 512,              // bytes of room info
  quietMin: Number(process.env.QUIET_MIN_MS) || 3000,   // the shortest silence that may cost an owner the room
};
const PING_MS = Number(process.env.PING_MS) || 10e3;
const MISSED_PINGS = 2;       // in a row, and the socket is dropped: a short outage is left to TCP to mend
const GAME_ASLEEP_MS = Number(process.env.GAME_ASLEEP_MS) || 5000;
const STEADY_MS = 2000;       // how long a player must have been talking again to be trusted with the room
const PERF_MS = Number(process.env.PERF_MS) || 10e3;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DASH_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), 'dash');
const TELEMETRY_DIR = process.env.TELEMETRY_DIR ?? (process.env.STATE_DIRECTORY ? path.join(process.env.STATE_DIRECTORY, 'telemetry') : '');

const lobbies = new Map();   // "app:ver" -> Set(room)
const rooms = new Map();     // room id -> room
const codes = new Map();     // join code -> room
const log = (...a) => console.log(new Date().toISOString(), ...a);
const ledger = createLedger({ awayMs: Number(process.env.LEDGER_AWAY_MS) || undefined });
const probes = createProbes();
const tm = createTelemetry({ dir: TELEMETRY_DIR, probes });
const access = createAccess();

const okApp = s => typeof s === 'string' && /^[a-z0-9-]{3,32}$/.test(s);
const okVer = s => typeof s === 'string' && /^[0-9A-Za-z.-]{1,16}$/.test(s);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, n);

// Where a connection came from. Through the tunnel the socket is local (cloudflared, or the download site's proxy)
// and Cloudflare's headers say who it is; on the LAN the socket is the player's own.
function origin(req) {
  const ra = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const local = ra === '127.0.0.1' || ra === '::1';
  const fwd = req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ray = String(req.headers['cf-ray'] || '');
  return {
    ip: local && fwd ? fwd : ra,
    colo: /-([A-Z]{3})$/.test(ray) ? ray.slice(-3) : null,
    country: local ? clean(req.headers['cf-ipcountry'], 2) || null : null,
    direct: !(local && fwd),
  };
}

function newCode() {
  for (;;) {
    let c = '';
    for (const b of crypto.randomBytes(6)) c += CODE_CHARS[b % CODE_CHARS.length];
    if (!codes.has(c) && !ledger.codeInUse(c)) return c;
  }
}
function deliver(ws, data, binary) {
  if (ws.readyState !== 1) return;
  ws.send(data, { binary });
  tm.outbound(ws, data.length);
}
function send(ws, obj) { deliver(ws, JSON.stringify(obj), false); }
function roomView(r) {
  return { room: r.id, code: r.public ? r.code : undefined, name: r.name, players: r.peers.size, max: r.max,
           info: r.info, age: Math.round((Date.now() - r.born) / 1000) };
}
function lobbyView(r) {
  const [app, ver] = r.key.split(':');
  return { app, ver, ...roomView(r), locked: r.locked };
}
const publicRooms = () => [...rooms.values()].filter(r => r.public).slice(0, LIMIT.list).map(lobbyView);
function others(r, except, fn) { for (const [id, ws] of r.peers) if (id !== except) fn(ws, id); }

function closeRoom(r, why) {
  if (!rooms.has(r.id)) return;
  rooms.delete(r.id); codes.delete(r.code);
  lobbies.get(r.key)?.delete(r);
  ledger.roomClosed(r);
  for (const ws of r.peers.values()) { ws.room = null; ws.peer = -1; send(ws, { t: 'closed', why }); }
  r.peers.clear();
  log('room closed', r.key, r.code, why);
  tm.event({ t: 'room-close', app: r.key, room: r.code, why });
}
function changeOwner(r, id, why) {
  const was = r.owner;
  r.owner = id;
  others(r, -1, o => send(o, { t: 'owner', id, was, why }));
  log('room owner', r.key, r.code, was, '->', id, why);
  tm.event({ t: 'owner', app: r.key, room: r.code, was, id, why });
}
const quietFor = ws => Date.now() - ws.heard;
function hear(ws) {
  const now = Date.now();
  if (now - ws.heard > STEADY_MS + 1000) ws.talkingSince = now;
  ws.heard = now;
}
function someoneAwake(r) {
  const awake = [...r.peers].filter(([id, ws]) => id !== r.owner && quietFor(ws) < r.quietMs && Date.now() - ws.talkingSince >= STEADY_MS);
  const [id] = awake.find(([, ws]) => !ws.name?.startsWith('~')) ?? awake[0] ?? [];
  return id;
}
function relieveSleepingOwners() {
  for (const r of rooms.values()) {
    if (!r.quietMs || quietFor(r.peers.get(r.owner)) < r.quietMs) continue;
    const id = someoneAwake(r);
    if (id !== undefined) changeOwner(r, id, 'quiet');
  }
}
const everyoneAsleep = r => r.quietMs > 0 && [...r.peers.values()].every(ws => quietFor(ws) > GAME_ASLEEP_MS);
function nextPeerId(r) {                // in joining order; past 254, round again through the ids nobody holds
  for (let tries = 0; tries < 254; tries++) {
    const id = r.next;
    r.next = r.next % 254 + 1;
    if (!r.peers.has(id)) return id;
  }
}
function leaveRoom(ws, why = 'left') {
  const r = ws.room;
  if (!r) return;
  ws.room = null;
  const id = ws.peer; ws.peer = -1;
  r.peers.delete(id);
  if (!r.peers.size) return closeRoom(r, 'empty');
  if (id === r.owner) changeOwner(r, Math.min(...r.peers.keys()), 'left');
  others(r, -1, o => send(o, { t: 'leave', id }));
  ledger.players(r);
}

function host(ws, m) {
  if (ws.room) leaveRoom(ws);
  let mine = 0;
  for (const x of rooms.values()) if (x.ip === ws.ip) mine++;
  if (mine >= LIMIT.roomsPerIp) return send(ws, { t: 'error', code: 'too-many-rooms' });
  const info = m.info && typeof m.info === 'object' ? m.info : {};
  if (JSON.stringify(info).length > LIMIT.info) return send(ws, { t: 'error', code: 'bad-request' });
  const game = m.game === undefined ? null : m.game;
  if (game && !okGame(game)) return send(ws, { t: 'error', code: 'bad-request' });
  let claim = game ? ledger.claim(ws.key, game) : { entry: null };
  if (claim.refused === 'game-live' && everyoneAsleep(claim.entry.room)) {
    closeRoom(claim.entry.room, 'replaced');
    claim = ledger.claim(ws.key, game);
  }
  if (claim.refused === 'game-live') return send(ws, { t: 'error', code: 'game-live', room: claim.entry.room.id, join: claim.entry.code });
  if (claim.refused) return send(ws, { t: 'error', code: claim.refused });
  const room = {
    id: crypto.randomBytes(9).toString('base64url'), code: claim.entry?.code || newCode(), key: ws.key, ip: ws.ip,
    name: clean(m.name, 32) || 'GAME', max: Math.max(2, Math.min(LIMIT.players, Number(m.max) || 8)),
    public: m.public !== false, locked: false, info, peers: new Map([[0, ws]]), next: 1, owner: 0,
    born: Date.now(), last: Date.now(), lastPerf: 0,
    quietMs: m.quiet === undefined ? 0 : Math.max(LIMIT.quietMin, Number(m.quiet) || 0),
  };
  rooms.set(room.id, room); codes.set(room.code, room);
  if (!lobbies.has(ws.key)) lobbies.set(ws.key, new Set());
  lobbies.get(ws.key).add(room);
  ws.room = room; ws.peer = 0; ws.name = room.name;
  if (game) ledger.open(ws.key, game, room);
  log('room open', ws.key, room.code, room.name, claim.entry ? '(the game is back)' : '');
  tm.event({ t: 'room-open', app: ws.key, room: room.code, name: room.name, again: !!claim.entry, site: ws.tm.site });
  send(ws, { t: 'hosted', room: room.id, code: room.code, you: 0 });
}
function join(ws, m) {
  if (ws.room) leaveRoom(ws);
  const code = String(m.code || '').toUpperCase();
  const room = m.room ? rooms.get(String(m.room)) : codes.get(code);
  if (!room && !m.room && ledger.heldCode(code)?.lobby === ws.key) return send(ws, { t: 'error', code: 'away' });
  if (!room || room.key !== ws.key) return send(ws, { t: 'error', code: 'no-room' });
  if (room.locked) return send(ws, { t: 'error', code: 'locked' });
  if (room.peers.size >= room.max) return send(ws, { t: 'error', code: 'full' });
  const id = nextPeerId(room);
  ws.name = clean(m.name, 32) || 'PLAYER';
  const peers = [...room.peers].map(([pid, p]) => ({ id: pid, name: p.name }));
  others(room, -1, o => send(o, { t: 'join', id, name: ws.name }));
  room.peers.set(id, ws); ws.room = room; ws.peer = id;
  ledger.players(room);
  send(ws, { t: 'welcome', you: id, host: room.owner, room: room.id, code: room.code, peers, info: room.info });
}
function find(ws, m) {
  if (!okGame(m.game)) return send(ws, { t: 'error', code: 'bad-request' });
  send(ws, { t: 'found', ...ledger.find(ws.key, m.game) });
}
function report(ws, m) {
  tm.report(ws, m);
  if (ws.room) { ws.room.last = Date.now(); ledger.touch(ws.room); }
}

function control(ws, m) {
  const r = ws.room;
  switch (m.t) {
  case 'ping': return send(ws, typeof m.ts === 'number' ? { t: 'pong', ts: m.ts } : { t: 'pong' });
  case 'tm': return report(ws, m);
  case 'list': {
    const set = lobbies.get(ws.key) || new Set();
    const list = [...set].filter(x => x.public && !x.locked).slice(0, LIMIT.list).map(roomView);
    return send(ws, { t: 'rooms', rooms: list });
  }
  case 'host': return host(ws, m);
  case 'join': return join(ws, m);
  case 'find': return find(ws, m);
  case 'leave': return leaveRoom(ws);
  }
  if (!r || ws.peer !== r.owner) return send(ws, { t: 'error', code: 'not-host' });
  switch (m.t) {
  case 'info':
    if (!m.info || typeof m.info !== 'object' || JSON.stringify(m.info).length > LIMIT.info) return send(ws, { t: 'error', code: 'bad-request' });
    r.info = m.info;
    others(r, r.owner, o => send(o, { t: 'info', info: r.info }));
    return;
  case 'lock': r.locked = m.locked !== false; return;
  case 'kick': {
    const p = r.peers.get(Number(m.id));
    if (p && Number(m.id) !== r.owner) { leaveRoom(p); send(p, { t: 'closed', why: 'kicked' }); }
    return;
  }
  case 'give': {
    const id = Number(m.id);
    if (!r.peers.has(id) || id === r.owner) return send(ws, { t: 'error', code: 'bad-request' });
    return changeOwner(r, id, 'given');
  }
  }
  send(ws, { t: 'error', code: 'bad-request' });
}

function relay(ws, buf) {
  const r = ws.room;
  if (!r || buf.length < 2) return;
  r.last = Date.now();
  ledger.touch(r);
  buf[1] = ws.peer;                                   // nobody can speak for someone else
  const to = buf[0];
  if (to === 255) others(r, ws.peer, o => deliver(o, buf, true));
  else { const o = r.peers.get(to); if (o && o !== ws) deliver(o, buf, true); }
}

// ---------------------------------------------------------------- HTTP
const page = () => {
  const rows = [...lobbies].flatMap(([k, set]) => [...set].map(r =>
    `<tr><td>${k}</td><td>${r.name.replace(/[<&]/g, '')}</td><td>${r.peers.size}/${r.max}</td><td>${r.public ? 'public' : 'code only'}${r.locked ? ', playing' : ''}</td><td>${Math.round((Date.now() - r.born) / 60000)} min</td></tr>`));
  return `<!DOCTYPE html><meta charset="utf-8"><title>Meetpoint</title>
<style>body{font:15px system-ui;margin:30px;background:#15171d;color:#ddd}td,th{padding:4px 14px;text-align:left}th{color:#999}</style>
<h1>Meetpoint</h1><p>${rooms.size} room(s) open.</p>
<table><tr><th>Game</th><th>Room</th><th>Players</th><th></th><th>Open</th></tr>${rows.join('')}</table>`;
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
                '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
function dashFile(res, name) {
  const file = path.join(DASH_DIR, name || 'index.html');
  if (!file.startsWith(DASH_DIR + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}
function sendRooms(res, list) {
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(list));
}
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const m = u.pathname.match(/^\/v1\/apps\/([^/]+)\/([^/]+)\/rooms$/);
  if (u.pathname === '/v1/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok\n'); }
  if (m && okApp(m[1]) && okVer(m[2])) {
    const set = lobbies.get(`${m[1]}:${m[2]}`) || new Set();
    return sendRooms(res, [...set].filter(r => r.public && !r.locked).slice(0, LIMIT.list).map(roomView));
  }
  if (u.pathname === '/v1/rooms') return sendRooms(res, publicRooms());
  const d = u.pathname.match(/^\/dash(?:\/([\w.-]*))?$/);
  if (d) {
    if (!(await access.allowed(req))) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end('the dashboard is for the LAN\n'); }
    if (u.pathname === '/dash') { res.writeHead(302, { Location: '/dash/' }); return res.end(); }
    return dashFile(res, d[1]);
  }
  if (u.pathname === '/' || u.pathname === '/v1/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page()); }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found\n');
});

// ---------------------------------------------------------------- WebSocket
const wss = new WebSocketServer({ noServer: true, maxPayload: LIMIT.frame, perMessageDeflate: false });
const dashWss = new WebSocketServer({ noServer: true });

function player(ws, req, app, ver) {
  ws.key = `${app}:${ver}`; ws.room = null; ws.peer = -1; ws.missed = 0; ws.heard = ws.talkingSince = Date.now();
  const o = origin(req);
  ws.ip = o.ip;
  tm.connect(ws, o);
  ws.tokens = LIMIT.burst; ws.refill = Date.now();
  ws.on('pong', () => { ws.missed = 0; if (ws.pingAt) tm.rtt(ws, Math.round(performance.now() - ws.pingAt)); });
  ws.on('message', (data, binary) => {
    ws.missed = 0;
    hear(ws);
    tm.inbound(ws, data.length);
    const now = Date.now();                                  // rate limit: a token bucket
    ws.tokens = Math.min(LIMIT.burst, ws.tokens + (now - ws.refill) * LIMIT.rate / 1000); ws.refill = now;
    if (ws.tokens < 1) { if (!ws.warned) send(ws, { t: 'error', code: 'too-fast' }); ws.warned = true; return; }
    ws.tokens -= 1; ws.warned = false;
    if (binary) return relay(ws, data);
    if (data.length > LIMIT.control) return send(ws, { t: 'error', code: 'bad-request' });
    let m;
    try { m = JSON.parse(data.toString()); } catch { return send(ws, { t: 'error', code: 'bad-request' }); }
    if (m && typeof m.t === 'string') control(ws, m);
  });
  ws.on('close', code => { leaveRoom(ws); tm.close(ws, ws.timedOut ? 'timeout' : code === 1000 || code === 1001 ? 'closed' : 'dropped'); });
  ws.on('error', () => {});
}
server.on('upgrade', async (req, sock, head) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/dash/ws') {
    if (!(await access.allowed(req))) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    return dashWss.handleUpgrade(req, sock, head, ws => ws.send(JSON.stringify(tm.snapshot(rooms, ledger))));
  }
  const app = u.searchParams.get('app'), ver = u.searchParams.get('ver');
  if (u.pathname !== '/v1/ws' || !okApp(app) || !okVer(ver)) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
  wss.handleUpgrade(req, sock, head, ws => player(ws, req, app, ver));
});

function pingEveryone() {                               // and drop the sockets that have stopped answering
  for (const ws of wss.clients) {
    if (ws.missed >= MISSED_PINGS) { ws.timedOut = true; ws.terminate(); continue; }
    ws.missed++; ws.pingAt = performance.now(); ws.ping();
  }
}
function closeStaleRooms() {
  const now = Date.now();
  for (const r of rooms.values()) {
    if (now - r.last > LIMIT.idleMs && r.locked) closeRoom(r, 'idle');
    else if (now - r.last > LIMIT.idleMs * 3) closeRoom(r, 'idle');
    else if (now - r.born > LIMIT.lifeMs) closeRoom(r, 'too old');
  }
  ledger.sweep();
}
function tellOwnersWhoShouldHost() {
  for (const r of rooms.values()) {
    const scores = tm.scores(r);
    const owner = r.peers.get(r.owner);
    if (owner && scores.length >= 2) send(owner, { t: 'perf', scores });
  }
}
function feedDashboards() {
  if (!dashWss.clients.size) return;
  const snap = JSON.stringify(tm.snapshot(rooms, ledger));
  for (const ws of dashWss.clients) if (ws.readyState === 1) ws.send(snap);
}

setInterval(pingEveryone, PING_MS).unref();
setInterval(relieveSleepingOwners, 1000).unref();
setInterval(closeStaleRooms, 30e3).unref();
setInterval(tellOwnersWhoShouldHost, PERF_MS).unref();
setInterval(() => tm.step(rooms), tm.stepMs).unref();
setInterval(feedDashboards, 2000).unref();

server.listen(PORT, () => log(`meetpoint on port ${PORT}`));
