// The pages the site serves for a game's index.html: its own page with the bar and the chat, and the game inside it.
// publish.mjs and tools/preview.mjs use this for every game. See docs/site-frame.md.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const read = file => fs.readFileSync(new URL(`./v2/${file}`, import.meta.url), 'utf8');
const versionOfFrame = () => ['frame.js', 'sha256.js', 'around.js', 'inside.js']
  .reduce((hash, file) => hash.update(read(file)), createHash('sha256')).digest('hex').slice(0, 10);

const escapeHtml = text => text.replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[sign]));
const putFirstInHead = (html, tag) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, head => head + tag) : tag + html);

export function framedPages({ name, page }) {
  const version = versionOfFrame();
  return {
    'index.html': read('around.html').replaceAll('{{game}}', () => escapeHtml(name)).replace('{{version}}', version),
    'the-game.html': putFirstInHead(page, `<script src="/frame/v2/inside.js?v=${version}"></script>`),
  };
}
