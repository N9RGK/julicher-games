import { lobbyEntries } from './rooms.js';

const REFRESH_MS = 4000;
const list = document.getElementById('games');
const message = document.getElementById('message');
const getJson = url => fetch(url, { cache: 'no-store' }).then(reply => (reply.ok ? reply.json() : Promise.reject(new Error(url))));
const games = getJson('games.json');
let shown = null;

function element(tag, className, text) {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = text;
  return made;
}

function row({ game, title, situation, button, hint }) {
  const about = element('div', 'about', '');
  about.append(element('span', 'game', game), element('strong', 'title', title), element('span', 'situation', situation));
  if (hint) about.append(element('span', 'hint', hint));
  const item = element('li', '', '');
  item.append(about);
  if (button) item.append(Object.assign(element('a', 'button', button.label), { href: button.href }));
  return item;
}

// Redrawing only on a change keeps the keyboard focus and a half-made tap.
function show(entries) {
  const now = JSON.stringify(entries);
  if (now === shown) return;
  shown = now;
  list.replaceChildren(...entries.map(row));
  message.textContent = entries.length ? '' : 'Nobody is playing right now. Pick a game and start one.';
}

async function refresh() {
  try {
    show(lobbyEntries(await getJson('/v1/rooms'), await games));
  } catch {
    shown = null;
    message.textContent = 'The game server can\'t be reached. Trying again.';
  }
}

refresh();
setInterval(() => document.hidden || refresh(), REFRESH_MS);
document.addEventListener('visibilitychange', () => document.hidden || refresh());
