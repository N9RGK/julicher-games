// Meetpoint: lobbies, join codes and a message relay for network games (see ../docs/network-games.md).
// Any game can use it: rooms are kept apart by app id and protocol version, and game data is passed on unread.
//
//   GET  /v1/health                       "ok"
//   GET  /v1/apps/<app>/<ver>/rooms       the public rooms, as JSON
//   GET  /                                a small page listing the live rooms
//   WS   /v1/ws?app=<app>&ver=<ver>       everything else (below)
//
// Over the WebSocket, text frames are JSON control messages and binary frames are game data:
//   -> {"t":"list"}                                    <- {"t":"rooms","rooms":[{room,code,name,players,max,info}]}
//   -> {"t":"host","name","max","public","info"}       <- {"t":"hosted","room","code","you":0}
//   -> {"t":"join","room"|"code","name"}               <- {"t":"welcome","you","host":0,"room","peers":[{id,name}],"info"}
//   -> {"t":"info","info"} (host)    -> {"t":"lock","locked"} (host)    -> {"t":"kick","id"} (host)
//   -> {"t":"leave"}                 -> {"t":"ping"}  <- {"t":"pong"}
//   <- {"t":"join","id","name"}   <- {"t":"leave","id"}   <- {"t":"info","info"}   <- {"t":"closed","why"}
//   <- {"t":"error","code"}       codes: bad-request, no-room, full, locked, not-host, too-many-rooms, too-fast
//   binary [to][from][payload...]: to = a peer id or 255 for everyone else; the server fills in from.
import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';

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
};
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const lobbies = new Map();   // "app:ver" -> Set(room)
const rooms = new Map();     // room id -> room
const codes = new Map();     // join code -> room
const log = (...a) => console.log(new Date().toISOString(), ...a);

const okApp = s => typeof s === 'string' && /^[a-z0-9-]{3,32}$/.test(s);
const okVer = s => typeof s === 'string' && /^[0-9A-Za-z.-]{1,16}$/.test(s);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, n);

// the address a request came from: Cloudflare's or the local proxy's header, but only from this machine
function clientIp(req) {
  const ra = req.socket.remoteAddress || '';
  const local = ra === '127.0.0.1' || ra === '::1' || ra === '::ffff:127.0.0.1';
  if (local) {
    const h = req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (h) return h;
  }
  return ra.replace(/^::ffff:/, '');
}

function newCode() {
  for (;;) {
    let c = '';
    for (const b of crypto.randomBytes(6)) c += CODE_CHARS[b % CODE_CHARS.length];
    if (!codes.has(c)) return c;
  }
}
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function roomView(r) {
  return { room: r.id, code: r.public ? r.code : undefined, name: r.name, players: r.peers.size, max: r.max,
           info: r.info, age: Math.round((Date.now() - r.born) / 1000) };
}
function others(r, except, fn) { for (const [id, ws] of r.peers) if (id !== except) fn(ws, id); }

function closeRoom(r, why) {
  if (!rooms.has(r.id)) return;
  rooms.delete(r.id); codes.delete(r.code);
  lobbies.get(r.key)?.delete(r);
  for (const ws of r.peers.values()) { ws.room = null; ws.peer = -1; send(ws, { t: 'closed', why }); }
  r.peers.clear();
  log('room closed', r.key, r.code, why);
}
function leaveRoom(ws, why = 'left') {
  const r = ws.room;
  if (!r) return;
  ws.room = null;
  const id = ws.peer; ws.peer = -1;
  if (id === 0) return closeRoom(r, 'host left');
  r.peers.delete(id);
  others(r, -1, o => send(o, { t: 'leave', id }));
}

function control(ws, m) {
  const r = ws.room;
  switch (m.t) {
  case 'ping': return send(ws, { t: 'pong' });
  case 'list': {
    const set = lobbies.get(ws.key) || new Set();
    const list = [...set].filter(x => x.public && !x.locked).slice(0, LIMIT.list).map(roomView);
    return send(ws, { t: 'rooms', rooms: list });
  }
  case 'host': {
    if (r) leaveRoom(ws);
    let mine = 0;
    for (const x of rooms.values()) if (x.ip === ws.ip) mine++;
    if (mine >= LIMIT.roomsPerIp) return send(ws, { t: 'error', code: 'too-many-rooms' });
    const info = m.info && typeof m.info === 'object' ? m.info : {};
    if (JSON.stringify(info).length > LIMIT.info) return send(ws, { t: 'error', code: 'bad-request' });
    const room = {
      id: crypto.randomBytes(9).toString('base64url'), code: newCode(), key: ws.key, ip: ws.ip,
      name: clean(m.name, 32) || 'GAME', max: Math.max(2, Math.min(LIMIT.players, Number(m.max) || 8)),
      public: m.public !== false, locked: false, info, peers: new Map([[0, ws]]), next: 1,
      born: Date.now(), last: Date.now(),
    };
    rooms.set(room.id, room); codes.set(room.code, room);
    if (!lobbies.has(ws.key)) lobbies.set(ws.key, new Set());
    lobbies.get(ws.key).add(room);
    ws.room = room; ws.peer = 0; ws.name = room.name;
    log('room open', ws.key, room.code, room.name, ws.ip);
    return send(ws, { t: 'hosted', room: room.id, code: room.code, you: 0 });
  }
  case 'join': {
    if (r) leaveRoom(ws);
    const room = m.room ? rooms.get(String(m.room)) : codes.get(String(m.code || '').toUpperCase());
    if (!room || room.key !== ws.key) return send(ws, { t: 'error', code: 'no-room' });
    if (room.locked) return send(ws, { t: 'error', code: 'locked' });
    if (room.peers.size >= room.max || room.next > 254) return send(ws, { t: 'error', code: 'full' });
    const id = room.next++;
    ws.name = clean(m.name, 32) || 'PLAYER';
    const peers = [...room.peers].map(([pid, p]) => ({ id: pid, name: p.name }));
    others(room, -1, o => send(o, { t: 'join', id, name: ws.name }));
    room.peers.set(id, ws); ws.room = room; ws.peer = id;
    return send(ws, { t: 'welcome', you: id, host: 0, room: room.id, code: room.code, peers, info: room.info });
  }
  case 'leave': return leaveRoom(ws);
  }
  // host only from here on
  if (!r || ws.peer !== 0) return send(ws, { t: 'error', code: 'not-host' });
  switch (m.t) {
  case 'info':
    if (!m.info || typeof m.info !== 'object' || JSON.stringify(m.info).length > LIMIT.info) return send(ws, { t: 'error', code: 'bad-request' });
    r.info = m.info;
    others(r, 0, o => send(o, { t: 'info', info: r.info }));
    return;
  case 'lock': r.locked = m.locked !== false; return;
  case 'kick': {
    const p = r.peers.get(Number(m.id));
    if (p && m.id !== 0) { leaveRoom(p); send(p, { t: 'closed', why: 'kicked' }); }
    return;
  }
  }
  send(ws, { t: 'error', code: 'bad-request' });
}

function relay(ws, buf) {
  const r = ws.room;
  if (!r || buf.length < 2) return;
  r.last = Date.now();
  buf[1] = ws.peer;                                   // nobody can speak for someone else
  const to = buf[0];
  if (to === 255) others(r, ws.peer, o => o.send(buf, { binary: true }));
  else { const o = r.peers.get(to); if (o && o !== ws) o.send(buf, { binary: true }); }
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
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const m = u.pathname.match(/^\/v1\/apps\/([^/]+)\/([^/]+)\/rooms$/);
  if (u.pathname === '/v1/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok\n'); }
  if (m && okApp(m[1]) && okVer(m[2])) {
    const set = lobbies.get(`${m[1]}:${m[2]}`) || new Set();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify([...set].filter(r => r.public && !r.locked).slice(0, LIMIT.list).map(roomView)));
  }
  if (u.pathname === '/' || u.pathname === '/v1/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page()); }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found\n');
});

// ---------------------------------------------------------------- WebSocket
const wss = new WebSocketServer({ noServer: true, maxPayload: LIMIT.frame, perMessageDeflate: false });
server.on('upgrade', (req, sock, head) => {
  const u = new URL(req.url, 'http://x');
  const app = u.searchParams.get('app'), ver = u.searchParams.get('ver');
  if (u.pathname !== '/v1/ws' || !okApp(app) || !okVer(ver)) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
  wss.handleUpgrade(req, sock, head, ws => {
    ws.key = `${app}:${ver}`; ws.ip = clientIp(req); ws.room = null; ws.peer = -1; ws.alive = true;
    ws.tokens = LIMIT.burst; ws.refill = Date.now();
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (data, binary) => {
      ws.alive = true;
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
    ws.on('close', () => leaveRoom(ws));
    ws.on('error', () => {});
  });
});

setInterval(() => {                                           // dead sockets, idle and old rooms
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  const now = Date.now();
  for (const r of rooms.values()) {
    if (now - r.last > LIMIT.idleMs && r.locked) closeRoom(r, 'idle');
    else if (now - r.last > LIMIT.idleMs * 3) closeRoom(r, 'idle');
    else if (now - r.born > LIMIT.lifeMs) closeRoom(r, 'too old');
  }
}, 30e3).unref();

server.listen(PORT, () => log(`meetpoint on port ${PORT}`));
