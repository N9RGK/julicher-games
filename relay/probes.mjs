// What the relay can see of its own way to the internet: the Cloudflare tunnel (cloudflared's /ready endpoint), the
// relay machine's internet link (timed TCP connections to 1.1.1.1), and its public address and Cloudflare edge
// (Cloudflare's /cdn-cgi/trace). Only with PROBES=on: a copy run for testing contacts nobody.
import net from 'node:net';

const WAN_EVERY_MS = 2000, WAN_WINDOW = 30;          // a minute of connection attempts makes the loss figure
const TUNNEL_EVERY_MS = 5000;
const TRACE_EVERY_MS = 10 * 60e3;

function timedConnect(host, port, timeoutMs) {
  return new Promise(resolve => {
    const t0 = performance.now();
    const s = net.connect({ host, port });
    const done = ms => { s.destroy(); resolve(ms); };
    s.setTimeout(timeoutMs, () => done(null));
    s.once('connect', () => done(Math.round(performance.now() - t0)));
    s.once('error', () => done(null));
  });
}

async function fetchText(url, timeoutMs) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return r.ok ? await r.text() : null;
  } catch { return null; }
}

export function createProbes({ enabled = process.env.PROBES === 'on', cloudflared = process.env.CLOUDFLARED_METRICS || '127.0.0.1:20241' } = {}) {
  const wan = { rtt: null, loss: null, samples: [] };
  const tunnel = { connections: null, drops: 0, since: null, location: null };
  const house = { ip: null, colo: null, country: null };

  async function sampleWan() {
    const ms = await timedConnect('1.1.1.1', 443, 1500);
    wan.samples.push(ms);
    if (wan.samples.length > WAN_WINDOW) wan.samples.shift();
    const ok = wan.samples.filter(x => x !== null);
    wan.rtt = ms;
    wan.loss = Math.round(100 * (wan.samples.length - ok.length) / wan.samples.length);
  }
  async function sampleTunnel() {
    const text = await fetchText(`http://${cloudflared}/ready`, 2000);
    let n = 0;
    try { n = JSON.parse(text).readyConnections | 0; } catch {}
    if (tunnel.connections !== null && n < tunnel.connections) tunnel.drops += tunnel.connections - n;
    if (n === 0 && tunnel.connections !== 0) tunnel.since = Date.now();
    if (n > 0 && tunnel.connections === 0) tunnel.since = Date.now();
    tunnel.connections = n;
  }
  async function sampleEdge() {               // the Cloudflare data centres the tunnel's connections are in now ("sea08")
    const text = await fetchText(`http://${cloudflared}/metrics`, 2000);
    if (!text) return;
    const now = [...text.matchAll(/^cloudflared_tunnel_server_locations\{[^}]*edge_location="([a-z0-9]+)"[^}]*\} 1$/gm)].map(m => m[1]);
    tunnel.location = now.length ? [...new Set(now)].sort().join(' ') : null;
  }
  async function sampleTrace() {
    const text = await fetchText('https://cloudflare.com/cdn-cgi/trace', 5000);
    if (!text) return;
    const kv = Object.fromEntries(text.trim().split('\n').map(l => l.split('=')));
    house.ip = kv.ip || house.ip; house.colo = kv.colo || house.colo; house.country = kv.loc || house.country;
  }

  if (enabled) {
    const every = (fn, ms) => { fn(); setInterval(fn, ms).unref(); };
    every(sampleWan, WAN_EVERY_MS);
    every(sampleTunnel, TUNNEL_EVERY_MS);
    every(sampleEdge, 60e3);
    every(sampleTrace, TRACE_EVERY_MS);
  }
  return {
    publicIp: () => house.ip,
    state: () => ({ enabled, wan: { rtt: wan.rtt, loss: wan.loss }, tunnel: { ...tunnel }, house: { colo: house.colo, country: house.country } }),
  };
}
