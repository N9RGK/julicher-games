// Meetpoint test: a host and three joiners. Run against a local server (started here) or URL=ws://host:port.
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3499;
const BASE = process.env.URL || `ws://127.0.0.1:${PORT}`;
let srv, TM_DIR;
if (!process.env.URL) {
  TM_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'meetpoint-tm-'));
  srv = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(PORT), PROBES: 'off', TELEMETRY_DIR: TM_DIR, LEDGER_AWAY_MS: '1500', PING_MS: '1000', PERF_MS: '1000', QUIET_MIN_MS: '1500', MAX_ROOMS: '40', GAME_ASLEEP_MS: '1500' }, stdio: 'ignore' });
  process.on('exit', () => srv.kill());
  await new Promise(r => setTimeout(r, 400));
}
let failed = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) failed++; };

function client(app = 'testgame', ver = '1', headers = {}) {
  const ws = new WebSocket(`${BASE}/v1/ws?app=${app}&ver=${ver}`, { headers });
  const q = [], waiters = [];
  ws.on('message', (d, bin) => {
    const m = bin ? { bin: Buffer.from(d) } : JSON.parse(d);
    const w = waiters.findIndex(x => x.f(m));
    if (w >= 0) waiters.splice(w, 1)[0].r(m); else q.push(m);
  });
  const c = {
    ws, open: new Promise(r => ws.on('open', r)),
    send: o => ws.send(JSON.stringify(o)),
    data: (to, s) => ws.send(Buffer.concat([Buffer.from([to, 77]), Buffer.from(s)])),
    wait: (f, ms = 1500) => new Promise((r, j) => {
      const i = q.findIndex(f);
      if (i >= 0) return r(q.splice(i, 1)[0]);
      const w = { f, r: m => { clearTimeout(t); r(m); } };
      const t = setTimeout(() => { waiters.splice(waiters.indexOf(w), 1); j(new Error('timeout')); }, ms);
      waiters.push(w);
    }),
    none: async (f, ms = 300) => { try { await c.wait(f, ms); return false; } catch { return true; } },
  };
  return c;
}
const T = t => m => m.t === t;

const h = client(); await h.open;
h.send({ t: 'host', name: 'Joe', max: 4, info: { rounds: 5 } });
const hosted = await h.wait(T('hosted'));
ok(hosted.you === 0 && /^[A-Z2-9]{6}$/.test(hosted.code), 'host gets peer 0 and a join code ' + hosted.code);

const a = client(); await a.open;
a.send({ t: 'list' });
const list = (await a.wait(T('rooms'))).rooms;
ok(list.length === 1 && list[0].name === 'Joe' && list[0].info.rounds === 5, 'room is listed with its info');
const other = client('othergame'); await other.open;
other.send({ t: 'list' });
ok((await other.wait(T('rooms'))).rooms.length === 0, 'another game does not see it');

a.send({ t: 'join', room: list[0].room, name: 'Ann' });
const wa = await a.wait(T('welcome'));
ok(wa.you === 1 && wa.peers[0].name === 'Joe', 'joiner by room gets peer 1 and the peer list');
ok((await h.wait(T('join'))).name === 'Ann', 'host hears of the join');

const b = client(); await b.open;
b.send({ t: 'join', code: hosted.code.toLowerCase(), name: 'Bob' });
ok((await b.wait(T('welcome'))).you === 2, 'joiner by code (any case) gets peer 2');
await h.wait(T('join')); await a.wait(T('join'));

a.data(0, 'hello host');
let m = await h.wait(x => x.bin);
ok(m.bin[0] === 0 && m.bin[1] === 1 && m.bin.subarray(2).toString() === 'hello host', 'data to the host, sender filled in (not spoofed)');
ok(await b.none(x => x.bin), 'a message to the host is not seen by others');
h.data(255, 'to all');
ok((await a.wait(x => x.bin)).bin.subarray(2).toString() === 'to all' && (await b.wait(x => x.bin)).bin[1] === 0, 'broadcast reaches everyone');
ok(await h.none(x => x.bin), 'broadcast does not echo to the sender');
const big = Buffer.alloc(300000, 7);
h.data(1, big);
ok((await a.wait(x => x.bin)).bin.length === 300002, 'a 300 KB message goes through');

a.send({ t: 'lock' });
ok((await a.wait(T('error'))).code === 'not-host', 'only the host may lock');
h.send({ t: 'lock' });
const c = client(); await c.open;
c.send({ t: 'join', code: hosted.code, name: 'Cy' });
ok((await c.wait(T('error'))).code === 'locked', 'a locked room takes no one new');
c.send({ t: 'list' });
ok((await c.wait(T('rooms'))).rooms.length === 0, 'a locked room is not listed');

b.ws.close();
ok((await h.wait(T('leave'))).id === 2, 'host hears a player leave');
h.ws.close();
{ const o = await a.wait(T('owner')); ok(o.id === 1 && o.was === 0, 'the host leaves: the next player owns the room'); }
ok((await a.wait(x => x.t === 'leave' && x.id === 0)).id === 0, '... and hears the host leave after');
a.send({ t: 'lock', locked: false });
ok(await a.none(T('error')), 'the new owner may use the owner\'s messages');
{ const e2 = client(); await e2.open; e2.send({ t: 'join', code: hosted.code, name: 'Ed' });
  const w = await e2.wait(T('welcome')); ok(w.host === 1, 'a newcomer is told who owns the room');
  e2.data(1, 'hi'); ok((await a.wait(x => x.bin)).bin[1] === w.you, 'data still flows to the new owner');
  e2.ws.close(); await a.wait(T('leave')); }
a.ws.close();
await new Promise(r => setTimeout(r, 200));
{ const g = client(); await g.open; g.send({ t: 'join', code: hosted.code, name: 'Gus' });
  ok((await g.wait(T('error'))).code === 'no-room', 'the room closes when its last player leaves'); g.ws.close(); }

const d = client(); await d.open;
for (let i = 0; i < 6; i++) d.send({ t: 'host', name: 'x' + i });
let errs = 0;
for (let i = 0; i < 6; i++) { const r = await d.wait(x => x.t === 'hosted' || x.t === 'error'); if (r.t === 'error') errs++; }
ok(errs === 0, 'hosting again replaces your own room');
const household = Array.from({ length: 41 }, () => client());
const openings = [];
for (const [i, e] of household.entries()) { await e.open; e.send({ t: 'host', name: 'y' + i }); openings.push(await e.wait(x => x.t === 'hosted' || x.t === 'error')); }
ok(openings.slice(0, 30).every(x => x.t === 'hosted'), 'one address may open any number of rooms');
ok(openings.at(-1).code === 'too-many-rooms', 'the relay as a whole has a limit');
for (const e of household) e.ws.close();
await new Promise(r => setTimeout(r, 200));

const f = client(); await f.open;
for (let i = 0; i < 900; i++) f.send({ t: 'ping' });
ok((await f.wait(T('error'), 3000)).code === 'too-fast', 'flooding is refused');

const res = await fetch(BASE.replace(/^ws/, 'http') + '/v1/apps/testgame/1/rooms');
ok(res.ok && Array.isArray(await res.json()), 'HTTP room list works');
{
  const everyRoom = () => fetch(BASE.replace(/^ws/, 'http') + '/v1/rooms').then(r => r.json());
  const open = client('lobbytest', '7', { 'cf-connecting-ip': '198.51.100.90' }); await open.open;
  const secret = client('lobbytest', '8', { 'cf-connecting-ip': '198.51.100.91' }); await secret.open;
  open.send({ t: 'host', name: 'SHOWN', public: true }); await open.wait(T('hosted'));
  secret.send({ t: 'host', name: 'HIDDEN', public: false }); await secret.wait(T('hosted'));
  open.send({ t: 'lock' }); open.send({ t: 'ping' }); await open.wait(T('pong'));
  const mine = (await everyRoom()).filter(r => r.app === 'lobbytest');
  ok(mine.length === 1 && mine[0].name === 'SHOWN' && mine[0].ver === '7' && mine[0].locked === true,
     'the list of all games has public rooms of every game, locked ones too, and no private ones');
  open.send({ t: 'leave' }); secret.send({ t: 'leave' });
}

// ---- the ledger: a game outlives a drop that takes every player off at once
const AT = n => ({ 'cf-connecting-ip': '198.51.100.' + n });   // (a player elsewhere: the rooms opened above count against this machine)
const sleep = ms => new Promise(r => setTimeout(r, ms));
const GAME = { id: 'g42', key: 'secret-key-1' };
{
  const lh = client('ledgertest', '1', AT(7)); await lh.open;
  lh.send({ t: 'host', name: 'Hal', public: false, game: GAME });
  const first = await lh.wait(T('hosted'));
  const lp = client('ledgertest', '1', AT(7)); await lp.open;
  lp.send({ t: 'join', code: first.code, name: 'Pam' }); await lp.wait(T('welcome'));
  lp.send({ t: 'find', game: GAME });
  { const f = await lp.wait(T('found')); ok(f.state === 'live' && f.code === first.code && f.players.length === 2, 'find: a live game, its code and players'); }
  lp.send({ t: 'find', game: { id: GAME.id, key: 'wrong-key-0' } });
  ok((await lp.wait(T('found'))).state === 'none', 'find: the wrong key learns nothing');
  const again = client('ledgertest', '1', AT(7)); await again.open;
  again.send({ t: 'host', name: 'Hal', public: false, game: GAME });
  { const e = await again.wait(T('error')); ok(e.code === 'game-live' && e.join === first.code && e.room === first.room, 'hosting a game that is live: game-live, with its room'); }
  again.send({ t: 'host', name: 'Eve', public: false, game: { id: GAME.id, key: 'another-key' } });
  ok((await again.wait(T('error'))).code === 'taken', 'hosting someone else\'s game id without its key: taken');
  again.ws.close();
  lh.ws.terminate(); lp.ws.terminate();
  await sleep(200);
  const back = client('ledgertest', '1', AT(7)); await back.open;
  back.send({ t: 'join', code: first.code, name: 'Pam' });
  ok((await back.wait(T('error'))).code === 'away', 'everyone dropped: joining by code says away (try again)');
  back.send({ t: 'find', game: GAME });
  ok((await back.wait(T('found'))).state === 'away', 'find: away');
  const hostBack = client('ledgertest', '1', AT(7)); await hostBack.open;
  hostBack.send({ t: 'host', name: 'Hal', public: false, game: GAME });
  ok((await hostBack.wait(T('hosted'))).code === first.code, 'the host comes back: the game keeps its join code');
  back.send({ t: 'join', code: first.code, name: 'Pam' });
  ok((await back.wait(T('welcome'))).you === 1, 'and its players get back in by that code');
  hostBack.ws.close(); back.ws.close();
  await sleep(1800);
  const late = client('ledgertest', '1', AT(7)); await late.open;
  late.send({ t: 'join', code: first.code, name: 'Pam' });
  ok((await late.wait(T('error'))).code === 'no-room', 'with no activity for long enough the game is forgotten');
  late.ws.close();
}

// ---- passing the room on, telemetry, and the owner's advice on who should host
{
  const o = client('perftest', '1', AT(8)); await o.open;
  o.send({ t: 'host', name: 'Own' }); const hd = await o.wait(T('hosted'));
  const p = client('perftest', '1', AT(8)); await p.open;
  p.send({ t: 'join', code: hd.code, name: 'Fast' }); await p.wait(T('welcome'));
  o.send({ t: 'ping', ts: 12345 });
  ok((await o.wait(T('pong'))).ts === 12345, 'a ping\'s time comes back in its pong');
  o.send({ t: 'tm', sim: [3, 9], draw: [10, 40], rtt: 80, q: 0, host: true, plat: 'mac', build: '2026.12.20' });
  p.send({ t: 'tm', sim: [1, 2], draw: [2, 4], rtt: 30, q: 0, plat: 'win', build: '2026.12.20' });
  p.send({ t: 'tm', sim: [1, 2], draw: [2, 4], rtt: 30, q: 0, plat: 'linux', build: '2026.12.20' });
  p.send({ t: 'give', id: 0 });
  ok((await p.wait(T('error'))).code === 'not-host', 'only the owner may give the room away');
  o.send({ t: 'give', id: 1 });
  { const w = await p.wait(T('owner')); ok(w.id === 1 && w.was === 0 && w.why === 'given', 'the owner gives the room to another player'); }
  ok(await o.none(T('closed')), '... and stays in it');
  await sleep(2500);
  const perf = await p.wait(T('perf'), 5000);
  const byId = Object.fromEntries(perf.scores.map(x => [x.id, x.score]));
  ok(byId[1] < byId[0], 'the owner hears each player\'s fitness to host: the faster machine scores better');
  o.ws.close(); p.ws.close();
}

// ---- an owner whose game has gone to sleep behind a live socket
{
  const talk = (c, to) => { const t = setInterval(() => c.data(to(), 'beat'), 250); return () => clearInterval(t); };
  const o = client('quiettest', '1', AT(9)); await o.open;
  o.send({ t: 'host', name: 'Own', quiet: 1500, game: { id: 'q1', key: 'quiet-key-1' } }); const hd = await o.wait(T('hosted'));
  const silent = client('quiettest', '1', AT(9)); await silent.open;
  silent.send({ t: 'join', code: hd.code, name: 'Silent' }); await silent.wait(T('welcome'));
  const p = client('quiettest', '1', AT(9)); await p.open;
  p.send({ t: 'join', code: hd.code, name: 'Awake' }); await p.wait(T('welcome'));
  const stopOwner = talk(o, () => 255), stopPlayer = talk(p, () => 0);
  ok(await p.none(T('owner'), 3000), 'an owner who keeps talking keeps the room');
  stopOwner();
  { const w = await p.wait(T('owner'), 5000); ok(w.id === 2 && w.was === 0 && w.why === 'quiet', 'an owner gone quiet loses the room to a player who is awake, not to a lower id asleep'); }
  ok((await o.wait(T('owner'))).id === 2 && o.ws.readyState === 1, '... and hears of it, still in the room');
  stopPlayer();
  ok(await o.none(T('owner'), 3000), 'nobody awake: the room stays where it is');
  const back = client('quiettest', '1', AT(9)); await back.open;
  back.send({ t: 'host', name: 'Own', game: { id: 'q1', key: 'quiet-key-1' } });
  ok((await back.wait(T('hosted'))).code === hd.code, 'a game whose players are all asleep can be reopened with its key, under its code');
  for (const c of [o, silent, p, back]) c.ws.close();
}
{
  const o = client('idtest', '1', AT(10)); await o.open;
  o.send({ t: 'host', name: 'Own' }); const hd = await o.wait(T('hosted'));
  const stay = client('idtest', '1', AT(10)); await stay.open;
  stay.send({ t: 'join', code: hd.code, name: 'Stays' }); await stay.wait(T('welcome'));
  const p = client('idtest', '1', AT(10)); await p.open;
  const ids = [];
  for (let i = 0; i < 260; i++) { p.send({ t: 'join', code: hd.code, name: 'Again' }); ids.push((await p.wait(x => x.t === 'welcome' || x.t === 'error')).you); if (i % 100 === 99) await sleep(600); }
  ok(ids.every(id => id >= 2 && id <= 254) && ids[252] === 254 && ids[253] === 2, 'a room outlives 254 joins: ids go round again, past the ones in use');
  for (const c of [o, stay, p]) c.ws.close();
}

// ---- the dashboard: the LAN only, unless Cloudflare Access lets a request in (where the dashboard is installed)
if (fs.existsSync(new URL('./dash/index.html', import.meta.url))) {
  const http = BASE.replace(/^ws/, 'http');
  ok((await fetch(http + '/dash/')).status === 200, 'the dashboard opens from this machine');
  ok((await fetch(http + '/dash/', { headers: { 'cf-connecting-ip': '203.0.113.9' } })).status === 403, 'not through the tunnel');
  ok((await fetch(http + '/dash/../server.mjs')).status !== 200, 'and serves nothing outside its folder');
  const feed = new WebSocket(BASE + '/dash/ws');
  const snap = await new Promise((r, j) => { feed.once('message', d => r(JSON.parse(d))); feed.once('error', j); });
  ok(Array.isArray(snap.rooms) && Array.isArray(snap.history) && snap.probes, 'its live feed sends a snapshot');
  feed.close();
  const viaTunnel = new WebSocket(BASE + '/dash/ws', { headers: { 'cf-connecting-ip': '203.0.113.9' } });
  ok(await new Promise(r => { viaTunnel.once('open', () => r(false)); viaTunnel.once('error', () => r(true)); }), 'nor its feed through the tunnel');
}
await sleep(2500);
if (TM_DIR) {
  const files = fs.readdirSync(TM_DIR).filter(f => f.endsWith('.jsonl'));
  const lines = files.flatMap(f => fs.readFileSync(path.join(TM_DIR, f), 'utf8').trim().split('\n')).map(l => JSON.parse(l));
  ok(lines.some(l => l.t === 'tm' && l.plat === 'win') && lines.some(l => l.t === 'room-open') && lines.some(l => l.t === 'owner' && l.why === 'given'), 'telemetry is written to the day\'s file');
  ok(!lines.some(l => JSON.stringify(l).includes('127.0.0.1')), '... without any address in it');
  ok(!lines.some(l => l.t === 'tm' && l.plat === 'linux'), '... and a player reporting too often is heard only every so often');
}

console.log(failed ? `${failed} FAILED` : 'all passed');
srv?.kill();
process.exit(failed ? 1 : 0);
