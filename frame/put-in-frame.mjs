// The pages the site serves for a game's index.html: its own page with the bar and the chat, and the game inside it.
// publish.mjs and tools/preview.mjs use this for every game. See docs/site-frame.md.
import fs from 'node:fs';

const SITE_PAGE = new URL('./v2/around.html', import.meta.url);
const LISTENER = '<script src="/frame/v2/inside.js"></script>';

const escapeHtml = text => text.replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[sign]));
const putFirstInHead = (html, tag) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, head => head + tag) : tag + html);

export function framedPages({ name, page }) {
  return {
    'index.html': fs.readFileSync(SITE_PAGE, 'utf8').replaceAll('{{game}}', () => escapeHtml(name)),
    'the-game.html': putFirstInHead(page, LISTENER),
  };
}
