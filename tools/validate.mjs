#!/usr/bin/env node
// Checks game folders: node tools/validate.mjs [games/<id> ...] [--fetch]
// With no folders, checks every folder in games/ (except those starting with _).
// --fetch also downloads every release file and browser zip and checks its size and SHA-256.
// Exits 1 if anything is wrong. Needs Node 22 or later; no packages.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const FETCH = args.includes('--fetch');
let dirs = args.filter(a => !a.startsWith('--'));
if (!dirs.length) dirs = fs.readdirSync(path.join(ROOT, 'games'), { withFileTypes: true })
  .filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => path.join(ROOT, 'games', d.name));

export const PLATFORMS = { mac: '.zip', win: '.zip', pico: '.uf2', rx72n: '.mot' };
const MAX_FILE = 100 << 20, MAX_IMAGE = 1 << 20;
let bad = 0;

// width and height of a PNG or JPEG, or null
export function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: 'png' };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    for (let i = 2; i + 9 < buf.length;) {
      if (buf[i] !== 0xff) return null;
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
        return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5), type: 'jpeg' };
      i += 2 + len;
    }
  }
  return null;
}

// download url, check it against size and sha256; returns the bytes or throws
export async function fetchChecked(url, size, sha256) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const len = Number(r.headers.get('content-length'));
  if (len > MAX_FILE) throw new Error(`${len} bytes is over the ${MAX_FILE >> 20} MB limit`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length !== size) throw new Error(`size is ${buf.length}, game.json says ${size}`);
  const sum = crypto.createHash('sha256').update(buf).digest('hex');
  if (sum !== sha256) throw new Error(`SHA-256 is ${sum}, game.json says ${sha256}`);
  return buf;
}

// the names in a zip's central directory (enough to check the layout)
export function zipNames(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  let n = buf.readUInt16LE(e + 10), p = buf.readUInt32LE(e + 16);
  const names = [];
  while (n-- > 0 && buf.readUInt32LE(p) === 0x02014b50) {
    const fl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    names.push(buf.toString('utf8', p + 46, p + 46 + fl));
    p += 46 + fl + xl + cl;
  }
  return names;
}

async function check(dir) {
  const errs = [], warn = [];
  const E = m => errs.push(m), W = m => warn.push(m);
  const id = path.basename(dir);
  let g;
  try { g = JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8')); }
  catch (e) { E(`game.json: ${e.message}`); return report(id, errs, warn); }

  const str = (k, max, req = true) => {
    if (g[k] === undefined) { if (req) E(`"${k}" is missing`); return; }
    if (typeof g[k] !== 'string' || !g[k].trim()) return E(`"${k}" must be a non-empty string`);
    if (g[k].length > max) E(`"${k}" is longer than ${max} characters`);
    if (/[<>]/.test(g[k])) E(`"${k}" must be plain text (no < or >)`);
  };
  const known = ['id', 'name', 'blurb', 'image', 'authors', 'contact', 'source', 'license', 'release', 'play', 'network'];
  for (const k of Object.keys(g)) if (!known.includes(k)) W(`unknown field "${k}" (ignored)`);

  if (g.id !== id) E(`"id" must be "${id}", the folder's name`);
  if (!/^[a-z0-9-]{3,32}$/.test(id)) E('the folder name (id) must be 3 to 32 characters of a-z, 0-9 and -');
  str('name', 40); str('blurb', 400); str('contact', 100); str('license', 60); str('source', 300, false);
  if (g.source && !/^https:\/\//.test(g.source)) E('"source" must be an https:// link');
  if (!Array.isArray(g.authors) || !g.authors.length || g.authors.some(a => typeof a !== 'string' || !a.trim()))
    E('"authors" must be a list of names');

  str('image', 100);
  if (typeof g.image === 'string') {
    const f = path.join(dir, path.basename(g.image));
    if (!fs.existsSync(f)) E(`the image "${g.image}" is not in the folder`);
    else {
      const buf = fs.readFileSync(f), s = imageSize(buf);
      if (!s) E('the image must be a PNG or JPEG');
      else {
        if (buf.length > MAX_IMAGE) E(`the image is ${(buf.length / 1048576).toFixed(1)} MB; keep it under 1 MB`);
        if (s.w < 1280 || s.h < 720) E(`the image is ${s.w}x${s.h}; it must be at least 1280x720`);
        if (Math.abs(s.w / s.h - 16 / 9) > 0.03) E(`the image is ${s.w}x${s.h}; it must be 16:9`);
      }
    }
  }

  const fileRules = (f, where, ext) => {
    if (!f || typeof f !== 'object') return E(`${where} must be an object`);
    if (typeof f.url !== 'string' || !/^https:\/\/[^\s]+$/.test(f.url)) E(`${where}.url must be an https:// address`);
    else if (ext && !new URL(f.url).pathname.toLowerCase().endsWith(ext)) E(`${where}.url must be a ${ext} file`);
    if (!Number.isInteger(f.size) || f.size <= 0) E(`${where}.size must be the file's size in bytes`);
    else if (f.size > MAX_FILE) E(`${where} is over the ${MAX_FILE >> 20} MB limit`);
    if (typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) E(`${where}.sha256 must be 64 lower-case hex digits`);
    else if (/^0{64}$/.test(f.sha256)) E(`${where}.sha256 is still the template's placeholder`);
  };

  if (!g.release && !g.play) E('give "release" (downloads), "play" (browser build), or both');
  const r = g.release;
  if (r) {
    if (typeof r.version !== 'string' || !/^[\w.-]{1,32}$/.test(r.version)) E('release.version must be 1 to 32 characters of A-Z a-z 0-9 . _ -');
    if (r.notes !== undefined && (typeof r.notes !== 'string' || r.notes.length > 300 || /[<>]/.test(r.notes)))
      E('release.notes must be plain text up to 300 characters');
    if (!Array.isArray(r.files) || !r.files.length) E('release.files must list at least one file');
    else {
      const seen = new Set();
      r.files.forEach((f, i) => {
        const where = `release.files[${i}]`;
        if (!PLATFORMS[f?.platform]) return E(`${where}.platform must be one of ${Object.keys(PLATFORMS).join(', ')}`);
        if (seen.has(f.platform)) E(`${where}: ${f.platform} is listed twice`);
        seen.add(f.platform);
        fileRules(f, where, PLATFORMS[f.platform]);
      });
    }
  }
  if (g.play) fileRules(g.play, 'play', '.zip');
  if (g.network !== undefined) {
    const n = g.network;
    if (!n || typeof n.app !== 'string' || !/^[a-z0-9-]{3,32}$/.test(n.app)) E('network.app must be 3 to 32 characters of a-z, 0-9 and -');
    else if (n.app !== id) W(`network.app "${n.app}" differs from the game's id; fine if intended`);
    if (!Array.isArray(n?.versions) || !n.versions.length || n.versions.some(v => typeof v !== 'string' || !/^[0-9A-Za-z.-]{1,16}$/.test(v)))
      E('network.versions must list the protocol versions, each 1 to 16 characters of A-Z a-z 0-9 . -');
    if (n?.joinLink !== undefined && typeof n.joinLink !== 'boolean') E('network.joinLink must be true or false');
  }

  if (FETCH && !errs.length) {
    const all = [...(r?.files || []).map((f, i) => [f, `release.files[${i}] (${f.platform})`]), ...(g.play ? [[g.play, 'play']] : [])];
    for (const [f, where] of all) {
      try {
        const buf = await fetchChecked(f.url, f.size, f.sha256);
        if (f.url.toLowerCase().endsWith('.zip')) {
          const names = zipNames(buf);
          if (where === 'play') {
            if (!names.includes('index.html')) E('play: index.html must be at the top level of the zip');
          } else {
            const tops = new Set(names.map(n => n.split('/')[0]));
            if (tops.size !== 1 || !names.some(n => n.includes('/'))) W(`${where}: put everything in one folder inside the zip`);
            if (!names.some(n => /how.to.play/i.test(n))) W(`${where}: no "How to play" file found`);
            if (f.platform === 'mac' && !names.some(n => /\.app\/Contents\/Info\.plist$/.test(n))) E(`${where}: no .app found in the zip`);
            if (f.platform === 'win' && !names.some(n => /\.exe$/i.test(n))) E(`${where}: no .exe found in the zip`);
          }
        }
        console.log(`  ${where}: ${f.size} bytes, checksum ok`);
      } catch (e) { E(`${where}: ${e.message}`); }
    }
  }
  return report(id, errs, warn);
}

function report(id, errs, warn) {
  console.log(`${errs.length ? 'FAIL' : 'ok  '} ${id}`);
  for (const e of errs) console.log(`     error: ${e}`);
  for (const w of warn) console.log(`     warning: ${w}`);
  if (errs.length) bad++;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('validate.mjs')) {
  if (!dirs.length) console.log('no games to check');
  for (const d of dirs) await check(path.resolve(d));
  process.exit(bad ? 1 : 0);
}
