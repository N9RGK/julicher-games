// Freezes net/v1/releases/next as the next numbered release, once it passes the tests:  npm run release
// A published release never changes: rooms opened with it may still be running.
import { execFileSync } from 'node:child_process';
import { cpSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const releases = join(here, 'v1/releases');

execFileSync('npm', ['test'], { cwd: here, stdio: 'inherit' });
const newest = Math.max(0, ...readdirSync(releases).map(Number).filter(Number.isInteger));
const release = String(newest + 1);
cpSync(join(releases, 'next'), join(releases, release), { recursive: true, errorOnExist: true, force: false });
writeFileSync(join(here, 'v1/latest.js'), `export const release = '${release}';\n`);
console.log(`release ${release} is ready to publish; to go back, name an earlier one in v1/latest.js`);
