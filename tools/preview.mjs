#!/usr/bin/env node
// Serves a browser build the way games.julicher.net does, to test it before submitting:
//   node tools/preview.mjs <build folder> [id]        then open http://localhost:8080/play/<id>/
// The game is in the site's frame, with its bar and chat, as players see it.
// Same headers as the site (Content-Security-Policy, no-cache, content types), and /v1/ (the relay,
// WebSockets included) passed on to RELAY (default 127.0.0.1:3400: run it with "cd relay && npm start").
// The site's own pages are here too: the networking library at /net/, the lobby at /lobby/ and the frame at /frame/. NET_RELEASE=next
// tries the unreleased library.
// PORT (default 8080) and HOST (default 127.0.0.1; 0.0.0.0 to try it from a phone) change where it listens.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { framedPages } from '../frame/put-in-frame.mjs';

const [dirArg, id = 'my-game'] = process.argv.slice(2);
if (!dirArg || !fs.existsSync(path.join(dirArg, 'index.html'))) {
  console.error('usage: node tools/preview.mjs <folder with index.html> [id]');
  process.exit(1);
}
const ROOT = path.resolve(dirArg);
const PORT = Number(process.env.PORT || 8080), HOST = process.env.HOST || '127.0.0.1';
const [RELAY_HOST, RELAY_PORT] = (process.env.RELAY || '127.0.0.1:3400').split(':');
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; connect-src 'self' ws: wss:; img-src 'self' data: blob:";
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
};
const PREFIX = `/play/${id}/`;
const REPO = path.resolve(import.meta.dirname, '..');
const SITE_FOLDERS = ['/net/', '/lobby/', '/frame/'];

function catalog() {
  const games = fs.readdirSync(path.join(REPO, 'games'), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== '_template')
    .map(({ name }) => JSON.parse(fs.readFileSync(path.join(REPO, 'games', name, 'game.json'), 'utf8')))
    .filter(game => game.network && game.id !== id)
    .map(({ id, name, network, play }) => ({ id, name, ...network, play: play && `../play/${id}/` }));
  return [...games, { id, name: id, app: id, play: `..${PREFIX}`, joinLink: true }];
}
const GENERATED = { '/lobby/games.json': () => JSON.stringify(catalog()) };
const framed = file => () => framedPages({ name: id, page: fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') })[file];
GENERATED[PREFIX] = GENERATED[`${PREFIX}index.html`] = framed('index.html');
GENERATED[`${PREFIX}the-game.html`] = framed('the-game.html');
if (process.env.NET_RELEASE) GENERATED['/net/v1/latest.js'] = () => `export const release = '${process.env.NET_RELEASE}';`;

function send(res, code, msg) { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg + '\n'); }

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/v1/')) {
    const up = http.request({ host: RELAY_HOST, port: RELAY_PORT, method: req.method, path: req.url, headers: req.headers }, r => {
      res.writeHead(r.statusCode, r.headers); r.pipe(res);
    });
    up.on('error', () => send(res, 502, `the relay is not running at ${RELAY_HOST}:${RELAY_PORT} (cd relay && npm start)`));
    return req.pipe(up);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 400, 'bad path'); }
  if (rel === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!DOCTYPE html><meta charset="utf-8"><title>Preview</title><p><a href="${PREFIX}">Play ${id}</a></p>`);
  }
  if (GENERATED[rel]) {
    const type = path.extname(rel) || '.html';
    res.writeHead(200, { 'Content-Type': TYPES[type], 'Cache-Control': 'no-cache', ...(type === '.html' && { 'Content-Security-Policy': CSP }) });
    return res.end(GENERATED[rel]());
  }
  if (rel === PREFIX.slice(0, -1)) { res.writeHead(301, { Location: PREFIX }); return res.end(); }
  const isSitePage = SITE_FOLDERS.some(folder => rel.startsWith(folder));
  if (!isSitePage && !rel.startsWith(PREFIX)) return send(res, 404, `not found (the game is at ${PREFIX})`);
  const root = isSitePage ? REPO : ROOT;
  rel = rel.slice(isSitePage ? 1 : PREFIX.length);
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root + path.sep) || rel.split('/').some(p => p.startsWith('.'))) return send(res, 404, 'not found');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { console.log(`404 ${req.url}`); return send(res, 404, 'not found'); }
    const ext = path.extname(file).toLowerCase();
    const head = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': st.size,
                   'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' };
    if (ext === '.html') head['Content-Security-Policy'] = CSP;
    res.writeHead(200, head);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});
server.on('upgrade', (req, sock, head) => {
  if (!req.url.startsWith('/v1/')) return sock.destroy();
  const up = net.connect(Number(RELAY_PORT), RELAY_HOST, () => {
    let txt = `${req.method} ${req.url} HTTP/1.1\r\n`;
    for (const [k, v] of Object.entries(req.headers)) txt += `${k}: ${v}\r\n`;
    up.write(txt + '\r\n');
    if (head?.length) up.write(head);
    sock.pipe(up).pipe(sock);
  });
  const done = () => { sock.destroy(); up.destroy(); };
  up.on('error', done); sock.on('error', done); up.on('close', done); sock.on('close', done);
});
server.listen(PORT, HOST, () => console.log(`preview: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}${PREFIX} (relay ${RELAY_HOST}:${RELAY_PORT})`));
