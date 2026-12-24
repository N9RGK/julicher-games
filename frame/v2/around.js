import { siteFrame } from './frame.js';

const GAME_PAGE = 'the-game.html';

const gameWindow = document.querySelector('iframe');
const frame = siteFrame({ game: document.title });

const followRoom = room => (room ? frame.joinChat(room) : frame.leaveChat());
const giveKeysToGame = () => gameWindow.contentWindow.focus();
const passOnJoinCode = () => { gameWindow.contentWindow.location.hash = location.hash; };

function openGame() {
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
