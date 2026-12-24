const { siteFrame } = await import(`./frame.js${new URL(import.meta.url).search}`);

const GAME_PAGE = 'the-game.html';

const gameWindow = document.querySelector('iframe');
const frame = siteFrame({ game: document.title });

let gameChat = null;
const followRoom = room => {
  if (gameChat) return;
  if (room) frame.joinChat(room);
  else frame.leaveChat();
};
const endGameChat = () => {
  gameChat?.end();
  gameChat = null;
};
window.carryGameChat = chat => {
  gameChat = frame.carryChat(chat);
  return { ...gameChat, end: endGameChat };
};
const giveKeysToGame = () => gameWindow.contentWindow.focus();
const passOnJoinCode = () => { gameWindow.contentWindow.location.hash = location.hash; };

function openGame() {
  gameWindow.addEventListener('load', endGameChat);
  gameWindow.addEventListener('load', giveKeysToGame);
  gameWindow.addEventListener('load', followLinksOutOfTheGame);
  gameWindow.src = GAME_PAGE + location.search + location.hash;
}

function followLinksOutOfTheGame() {
  const { pathname, href } = gameWindow.contentWindow.location;
  const isInTheGame = pathname.startsWith(new URL('.', location.href).pathname);
  if (!isInTheGame) location.assign(href);
}

window.addEventListener('message', ({ source, data }) => {
  if (source === gameWindow.contentWindow && data?.about === 'site-room') followRoom(data.room);
});
window.addEventListener('hashchange', passOnJoinCode);
document.addEventListener('focusout', ({ target }) => { if (target.localName === 'site-chat') giveKeysToGame(); });

frame.show();
openGame();
