// A private relay, a site with two releases on it, and a very small game to play through them.
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NET = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 20000 + process.pid % 20000;
export const relay = `ws://127.0.0.1:${PORT}/v1/ws`;
const UNDER_TEST = process.env.RELEASE ?? 'next';
let server;
let site;
export let library;

export const until = async (condition, what, seconds = 15) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    if (await condition()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail(`never happened: ${what}`);
};

export async function startRelay() {
  server = spawn('node', ['server.mjs'], { cwd: join(NET, '../relay'), env: { ...process.env, PORT }, stdio: 'ignore' });
  await until(() => fetch(`http://127.0.0.1:${PORT}/v1/health`).then(r => r.ok, () => false), 'relay starts');
}
export async function stopRelay() {
  const gone = new Promise(resolve => server.once('exit', resolve));
  server.kill('SIGKILL');
  await gone;
}
export const publishRelease = release => writeFileSync(join(site, 'latest.js'), `export const release = '${release}';\n`);

before(async () => {
  site = mkdtempSync(join(tmpdir(), 'net-'));
  cpSync(join(NET, 'v1'), site, { recursive: true });
  writeFileSync(join(site, 'package.json'), '{"type":"module"}');
  for (const release of ['101', '102']) cpSync(join(site, 'releases', UNDER_TEST), join(site, 'releases', release), { recursive: true });
  publishRelease('101');
  library = await import(pathToFileURL(join(site, 'meetpoint.js')));
  await startRelay();
});
after(async () => {
  await stopRelay();
  rmSync(site, { recursive: true, force: true });
});

// A game whose whole state is the list of words its players have said.
export class Words {
  constructor(name) {
    this.name = name;
    this.said = [];
    this.updates = 0;
    this.log = [];
  }
  state() { return { said: this.said }; }
  stateArrived({ said }) { this.said = said; }
  roomInfo() { return { words: this.said.length }; }
  orderArrived(word, player) {
    this.said.push(`${player.name}:${word}`);
    if (!this.holdsBack) this.session.publishUpdate(this.said.at(-1));
  }
  updateArrived(line) { this.said.push(line); this.updates++; }
  playerArrived({ name }) { this.log.push(`+${name}`); }
  playerLeft({ name }) { this.log.push(`-${name}`); }
  hostChanged(isHost) { this.log.push(isHost ? 'host' : 'guest'); }
  connectionChanged(isConnected) { this.log.push(isConnected ? 'online' : 'offline'); }
  say(word) { this.session.sendOrder(word); }
}
export const options = game => ({ app: 'words', version: '1', relay, player: { id: `id-${game.name}`, name: game.name }, game });
export async function hosting(name, more = {}) {
  const game = new Words(name);
  game.session = await library.hostGame({ ...options(game), isPublic: false, ...more });
  return game;
}
export async function joining(name, code) {
  const game = new Words(name);
  game.session = await library.joinGame({ ...options(game), code });
  return game;
}
export async function threePlayers() {
  const ann = await hosting('Ann');
  const bob = await joining('Bob', ann.session.code);
  const cat = await joining('Cat', ann.session.code);
  await until(() => [ann, bob, cat].every(g => g.session.players.length === 3), 'all are seated');
  return [ann, bob, cat];
}
export const leaveAll = (...games) => games.forEach(game => game.session.leave());
export const agree = (...games) => new Set(games.map(game => game.said.join())).size === 1;
export const loseConnection = game => game.session.room.socket.close();
