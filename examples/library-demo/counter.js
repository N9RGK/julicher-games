// A counter that everyone in the room can add to: docs/networking-library.md explains each part.
const SEATS = 8;
const element = id => document.getElementById(id);
const library = () => import('/net/v1/meetpoint.js');

let count = 0;
let session = null;

const game = {
  state: () => ({ count }),
  stateArrived: state => show(state.count),
  updateArrived: update => show(update.count),
  orderArrived: order => {
    if (order !== 'add') return;
    show(count + 1);
    session.publishUpdate({ count });
  },
  roomInfo: () => ({ isPlaying: true, freeSeats: SEATS - (session?.players.length ?? 1), canWatch: false }),
  playersChanged: players => {
    element('players').textContent = players.map(({ name, isConnected }) => (isConnected ? name : `${name} (away)`)).join(', ');
  },
  connectionChanged: isConnected => { element('message').textContent = isConnected ? '' : 'Reconnecting'; },
  ended: why => showMenu(`The game ended: ${why}`),
};

function show(newCount) {
  count = newCount;
  element('count').textContent = count;
}

function showMenu(message) {
  session = null;
  history.replaceState(null, '', location.pathname);
  element('menu').hidden = false;
  element('game').hidden = true;
  element('message').textContent = message;
}

async function thisPlayer() {
  const id = sessionStorage.getItem('player') ?? (await library()).newPlayerId();
  sessionStorage.setItem('player', id);
  return { id, name: element('name').value };
}

async function enter(opening) {
  try {
    show(0);
    const player = await thisPlayer();
    session = await opening(await library(), { app: 'library-demo', version: '1', player, game });
  } catch (error) {
    return showMenu(`That did not work: ${error.message}`);
  }
  history.replaceState(null, '', `#${session.code}`);
  element('shown-code').textContent = session.code;
  element('message').textContent = '';
  element('menu').hidden = true;
  element('game').hidden = false;
}

const host = () => enter(({ hostGame }, network) => hostGame({ ...network, title: `${network.player.name}'s counter`, maxPlayers: SEATS }));
const join = code => enter(({ joinGame }, network) => joinGame({ ...network, code }));

element('host').addEventListener('click', host);
element('join').addEventListener('click', () => join(element('code').value.trim()));
element('add').addEventListener('click', () => session.sendOrder('add'));
element('leave').addEventListener('click', () => { session.leave(); showMenu(''); });
if (location.hash) join(location.hash.slice(1));
