// Telemetry: what the relay sees of every connection, what the games report of themselves, a few minutes of history
// for the dashboard, and a day-by-day JSONL record on disk (DESIGN.md §12, step 2). Players' addresses are never
// kept: a connection is placed by a salted hash of its address (its "site"), its country and its Cloudflare edge.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const STEP_MS = 5000;               // one point of history
const HISTORY = 360;                // points kept: 30 minutes
const PLAYER_HISTORY = 120;         // points kept per player: 10 minutes
const KEEP_DAYS = 30;
const DAY_CAP = Number(process.env.TELEMETRY_DAY_MB ?? 20) * 1e6;
const REPORT_MIN_MS = 2000;

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);
const pair = (v, hi) => (Array.isArray(v) ? [num(v[0], 0, hi), num(v[1], 0, hi)] : undefined);
const label = (v, n) => (typeof v === 'string' ? v.replace(/[^\w .:+-]/g, '').slice(0, n) : undefined);

// What a game may report of itself, every few seconds (see Iron Hills src/telemetry.c).
function cleanReport(m) {
  return {
    sim: pair(m.sim, 10000), draw: pair(m.draw, 10000), fps: num(m.fps, 0, 1000),
    rtt: num(m.rtt, 0, 60000), q: num(m.q, 0, 1 << 30), turn: pair(m.turn, 1e7),
    up: num(m.up, 0, 1 << 30), down: num(m.down, 0, 1 << 30), lan: num(m.lan, 0, 1 << 30),
    rc: num(m.rc, 0, 1e6), host: m.host === true, plat: label(m.plat, 12), build: label(m.build, 24),
  };
}

function ring(n) {
  const a = [];
  return { push(x) { a.push(x); if (a.length > n) a.shift(); }, all: () => a, last: () => a[a.length - 1] };
}

function journal(dir, now) {
  if (!dir) return { write() {}, flush() {} };
  fs.mkdirSync(dir, { recursive: true });
  let lines = [], day = '', written = 0;
  const dayOf = t => new Date(t).toISOString().slice(0, 10);
  const fileFor = d => path.join(dir, d + '.jsonl');
  function roomLeftToday(bytes) {            // a client that misbehaves (a reconnect loop) must not fill the disk
    const d = dayOf(now());
    if (d !== day) { day = d; try { written = fs.statSync(fileFor(d)).size; } catch { written = 0; } }
    if (written >= DAY_CAP) return false;
    written += bytes;
    if (written < DAY_CAP) return true;
    fs.appendFile(fileFor(d), JSON.stringify({ at: new Date(now()).toISOString(), t: 'capped', bytes: DAY_CAP }) + '\n', () => {});
    return false;
  }
  function dropOldDays() {
    const cutoff = new Date(now() - KEEP_DAYS * 86400e3).toISOString().slice(0, 10);
    for (const f of fs.readdirSync(dir)) if (/^\d{4}-\d\d-\d\d\.jsonl$/.test(f) && f.slice(0, 10) < cutoff) fs.rmSync(path.join(dir, f));
  }
  dropOldDays();
  setInterval(dropOldDays, 6 * 3600e3).unref();
  return {
    write(rec) { lines.push(JSON.stringify({ at: new Date(now()).toISOString(), ...rec })); },
    flush() {
      if (!lines.length) return;
      const text = lines.join('\n') + '\n'; lines = [];
      if (roomLeftToday(Buffer.byteLength(text))) fs.appendFile(fileFor(dayOf(now())), text, () => {});
    },
  };
}

function siteSalt(dir) {
  if (!dir) return crypto.randomBytes(16);
  const f = path.join(dir, 'salt');
  try { return fs.readFileSync(f); } catch {}
  const s = crypto.randomBytes(16);
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}

export function createTelemetry({ dir, probes, now = Date.now }) {
  const log = journal(dir, now);
  const salt = siteSalt(dir);
  const history = ring(HISTORY);
  const totals = { bin: 0, bout: 0, fin: 0, fout: 0, drops: 0 };
  let lastStep = { ...totals, t: now() }, steps = 0;
  const sockets = new Set();

  const siteOf = ip => crypto.createHash('sha256').update(salt).update(ip).digest('hex').slice(0, 10);

  function connect(ws, { ip, colo, country, direct }) {
    const home = direct || (probes.publicIp() && ip === probes.publicIp());
    ws.tm = {
      since: now(), site: home ? 'home' : siteOf(ip), colo, country, direct,
      bin: 0, bout: 0, fin: 0, fout: 0, rtt: undefined, rttAvg: undefined, report: undefined, reportAt: 0,
      history: ring(PLAYER_HISTORY), mark: { bin: 0, bout: 0 },
    };
    sockets.add(ws);
    log.write({ t: 'conn', app: ws.key, site: ws.tm.site, colo, cc: country });
  }
  function close(ws, why) {
    if (!ws.tm) return;
    sockets.delete(ws);
    if (why !== 'closed') totals.drops++;
    log.write({ t: 'close', app: ws.key, site: ws.tm.site, why, secs: Math.round((now() - ws.tm.since) / 1000), bin: ws.tm.bin, bout: ws.tm.bout });
  }
  function inbound(ws, bytes) { ws.tm.bin += bytes; ws.tm.fin++; totals.bin += bytes; totals.fin++; }
  function outbound(ws, bytes) { if (!ws.tm) return; ws.tm.bout += bytes; ws.tm.fout++; totals.bout += bytes; totals.fout++; }
  function rtt(ws, ms) {
    ws.tm.rtt = ms;
    ws.tm.rttAvg = ws.tm.rttAvg === undefined ? ms : ws.tm.rttAvg * 0.7 + ms * 0.3;
  }
  function report(ws, m) {
    if (now() - ws.tm.reportAt < REPORT_MIN_MS) return;   // (games report every 5 s)
    const r = cleanReport(m);
    ws.tm.report = r; ws.tm.reportAt = now();
    log.write({ t: 'tm', app: ws.key, room: ws.room?.code, id: ws.peer, name: ws.name, site: ws.tm.site, srtt: Math.round(ws.tm.rttAvg ?? -1), ...r });
  }
  function event(rec) { log.write(rec); }

  // A player's fitness to host: lower is better. Their round trip to the relay counts once (every message the host
  // settles crosses it), their slowest frames twice (a slow host holds up every turn), and a backlog of unsent
  // data is taken as an upload too slow for the game. No pictures at all: its window is out of sight, and the
  // browser may put it to sleep.
  function score(ws) {
    const r = ws.tm?.report;
    if (!r || now() - ws.tm.reportAt > 3 * STEP_MS || ws.tm.rttAvg === undefined) return undefined;
    const frame = (r.sim?.[1] ?? 0) + (r.draw?.[1] ?? 0);
    const backlog = (r.q ?? 0) > 64 * 1024 ? 250 : 0;
    const outOfSight = r.fps === 0 ? 1000 : 0;
    return Math.round(ws.tm.rttAvg + 2 * frame + backlog + outOfSight);
  }
  function scores(room) {
    const out = [];
    for (const [id, ws] of room.peers) { const s = score(ws); if (s !== undefined && !ws.name?.startsWith('~')) out.push({ id, score: s }); }
    return out;
  }

  function step(rooms) {
    const t = now(), dt = (t - lastStep.t) / 1000 || 1;
    const rate = k => Math.round((totals[k] - lastStep[k]) / dt);
    const rtts = [...sockets].map(ws => ws.tm.rttAvg).filter(x => x !== undefined);
    const p = probes.state();
    history.push({
      t, sockets: sockets.size, rooms: rooms.size, bin: rate('bin'), bout: rate('bout'), fin: rate('fin'), fout: rate('fout'),
      drops: totals.drops - lastStep.drops, rtt: rtts.length ? Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length) : null,
      wanRtt: p.wan.rtt, wanLoss: p.wan.loss, tunnel: p.tunnel.connections,
    });
    for (const ws of sockets) {
      const m = ws.tm.mark;
      ws.tm.history.push({ t, up: Math.round((ws.tm.bin - m.bin) / dt), down: Math.round((ws.tm.bout - m.bout) / dt), rtt: ws.tm.rtt,
                           sim: ws.tm.report?.sim?.[1], draw: ws.tm.report?.draw?.[1] });
      ws.tm.mark = { bin: ws.tm.bin, bout: ws.tm.bout };
    }
    if (++steps % 6 === 0) {
      for (const r of rooms.values()) log.write({ t: 'room', app: r.key, room: r.code, players: r.peers.size, owner: r.owner, scores: scores(r) });
      log.write({ t: 'net', wan: p.wan, tunnel: p.tunnel, sockets: sockets.size, rooms: rooms.size });
    }
    lastStep = { ...totals, t };
    log.flush();
  }

  function player(id, ws, room) {
    const tm = ws.tm;
    return {
      id, name: ws.name, owner: id === room.owner, standby: !!ws.name?.startsWith('~'), site: tm.site, colo: tm.colo, country: tm.country,
      direct: tm.direct, rtt: tm.rtt, rttAvg: tm.rttAvg && Math.round(tm.rttAvg), score: score(ws), report: tm.report,
      bin: tm.bin, bout: tm.bout, since: tm.since, history: tm.history.all(),
    };
  }
  function snapshot(rooms, ledger) {
    return {
      t: now(), history: history.all(), probes: probes.state(), totals,
      rooms: [...rooms.values()].map(r => ({
        id: r.id, app: r.key, code: r.code, name: r.name, public: r.public, locked: r.locked, max: r.max, owner: r.owner, born: r.born,
        last: r.last, players: [...r.peers].map(([id, ws]) => player(id, ws, r)),
      })),
      games: ledger.entries().map(e => ({ app: e.lobby, id: e.id, state: e.room ? 'live' : 'away', code: e.code, players: e.players, last: e.last })),
    };
  }

  setInterval(() => log.flush(), 2000).unref();
  return { connect, close, inbound, outbound, rtt, report, event, scores, step, snapshot, stepMs: STEP_MS };
}
