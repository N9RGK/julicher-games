#!/usr/bin/env node
// For the maintainer: node tools/fetch.mjs games/<id>
// Downloads a game's release files and browser zip into staging/<id>/<version>/, checks their sizes and
// checksums, unpacks the browser build into staging/<id>/<version>/web/, and prints the commands that
// publish them on the site (publish.mjs in the site's own repository).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fetchChecked, zipNames } from './validate.mjs';

const dir = process.argv[2];
if (!dir) { console.error('usage: node tools/fetch.mjs games/<id>'); process.exit(1); }
execFileSync(process.execPath, [new URL('./validate.mjs', import.meta.url).pathname, dir], { stdio: 'inherit' });

const g = JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8'));
const ver = g.release?.version || 'web-' + new Date().toISOString().slice(0, 10);
const out = path.resolve('staging', g.id, ver);
fs.mkdirSync(out, { recursive: true });
const q = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
const args = [];

for (const f of g.release?.files || []) {
  const buf = await fetchChecked(f.url, f.size, f.sha256);
  const file = path.join(out, decodeURIComponent(path.basename(new URL(f.url).pathname)));
  fs.writeFileSync(file, buf);
  args.push(`${f.platform}=${q(file)}`);
  console.log(`fetched ${f.platform}: ${file}`);
}
let web;
if (g.play) {
  const buf = await fetchChecked(g.play.url, g.play.size, g.play.sha256);
  const names = zipNames(buf);
  if (names.some(n => n.startsWith('/') || n.split('/').includes('..'))) throw new Error('the browser zip has unsafe paths');
  const zip = path.join(out, 'web.zip');
  fs.writeFileSync(zip, buf);
  web = path.join(out, 'web');
  fs.rmSync(web, { recursive: true, force: true });
  fs.mkdirSync(web);
  execFileSync('unzip', ['-qq', zip, '-d', web, '-x', '__MACOSX/*', '*.DS_Store'], { stdio: ['ignore', 'ignore', 'pipe'] });
  console.log(`unpacked the browser build: ${web}`);
}

const entry = { id: g.id, name: g.name, blurb: g.blurb, image: g.image, releases: [] };
console.log(`
If ${g.id} is new, add this to the site's catalog.json "games" list and copy ${path.join(dir, g.image)} to its images/:
${JSON.stringify(entry, null, 2)}

Then, in the site's folder:`);
if (args.length) console.log(`  node publish.mjs add ${g.id} ${q(ver)} --notes ${q(g.release.notes || '')} ${args.join(' ')}`);
if (web) console.log(`  node publish.mjs play ${g.id} ${q(web)}`);
console.log(`  node publish.mjs prune ${g.id} 3\n  node publish.mjs push`);
