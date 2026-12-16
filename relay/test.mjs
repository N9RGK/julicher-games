// Meetpoint test: a host and three joiners. Run against a local server (started here) or URL=ws://host:port.
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 3499;
const BASE = process.env.URL || `ws://127.0.0.1:${PORT}`;
let srv;
if (!process.env.URL) {
  srv = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 400));
}
let failed = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) failed++; };

function client(app = 'testgame', ver = '1') {
  const ws = new WebSocket(`${BASE}/v1/ws?app=${app}&ver=${ver}`);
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
ok((await a.wait(T('closed'))).why === 'host left', 'room closes when the host leaves');

const d = client(); await d.open;
for (let i = 0; i < 6; i++) d.send({ t: 'host', name: 'x' + i });
let errs = 0;
for (let i = 0; i < 6; i++) { const r = await d.wait(x => x.t === 'hosted' || x.t === 'error'); if (r.t === 'error') errs++; }
ok(errs === 0, 'hosting again replaces your own room');
const many = [];
for (let i = 0; i < 6; i++) { const e = client(); await e.open; e.send({ t: 'host', name: 'y' + i }); many.push(await e.wait(x => x.t === 'hosted' || x.t === 'error')); }
ok(many.filter(x => x.t === 'error' && x.code === 'too-many-rooms').length >= 1, 'rooms per address are limited');

const f = client(); await f.open;
for (let i = 0; i < 900; i++) f.send({ t: 'ping' });
ok((await f.wait(T('error'), 3000)).code === 'too-fast', 'flooding is refused');

const res = await fetch(BASE.replace(/^ws/, 'http') + '/v1/apps/testgame/1/rooms');
ok(res.ok && Array.isArray(await res.json()), 'HTTP room list works');

console.log(failed ? `${failed} FAILED` : 'all passed');
srv?.kill();
process.exit(failed ? 1 : 0);
