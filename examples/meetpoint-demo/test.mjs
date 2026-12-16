// Two clients through the relay: host, list, join by code, exchange data, leave.
//   node examples/meetpoint-demo/test.mjs        (URL=ws://host:port/v1/ws to use another relay)
import { Meetpoint } from './meetpoint.js';

const url = process.env.URL || 'ws://127.0.0.1:3400/v1/ws';
const app = 'meetpoint-demo', ver = 'test-' + process.pid;     // a version nobody else uses
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const next = (mp, type) => new Promise(r => mp.on(type, (...a) => r(a)));

const a = await new Meetpoint({ app, ver, url }).connect();
const b = await new Meetpoint({ app, ver, url }).connect();
const h = await a.host({ name: 'TEST ROOM', max: 4 });
ok(h.you === 0 && /^[A-Z2-9]{6}$/.test(h.code), `hosted, code ${h.code}`);
const rooms = await b.list();
ok(rooms.length === 1 && rooms[0].code === h.code, 'the room is listed');
const joined = next(a, 'join');
const w = await b.join({ code: h.code.toLowerCase(), name: 'BOB' });
ok(w.you === 1 && w.peers[0].id === 0, 'joined by code as player 1');
ok((await joined)[0].name === 'BOB', 'the host saw BOB join');
const got = next(a, 'data');
b.send(0, 'hello');
const [from, bytes] = await got;
ok(from === 1 && new TextDecoder().decode(bytes) === 'hello', 'host got "hello" from player 1');
const got2 = next(b, 'data');
a.send(255, new Uint8Array([1, 2, 3]));
const [from2, bytes2, bcast] = await got2;
ok(from2 === 0 && bytes2.join() === '1,2,3' && bcast, 'player 1 got the broadcast from the host');
try { await b.host({ name: 'X' }).then(() => b.leave()); await b.join({ code: 'ZZZZZZ', name: 'X' }); ok(false, 'bad code'); }
catch (e) { ok(e.code === 'no-room', 'a wrong code gives no-room'); }
a.close(); b.close();
