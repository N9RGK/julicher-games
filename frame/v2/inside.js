// Runs in the game's page before the game does, and tells the page around it which relay room the player is in.
(() => {
  const isAlone = window.parent === window;
  if (isAlone) return location.replace(`./${location.search}${location.hash}`);

  const tellRoom = room => window.parent.postMessage({ about: 'site-room', room }, location.origin);
  const isRelay = address => new URL(address, location.href).pathname === '/v1/ws';
  const controlMessage = data => {
    if (typeof data !== 'string') return {};
    try { return JSON.parse(data) ?? {}; } catch { return {}; }
  };
  // Hosts give the relay a name for the room, such as "ANN'S GAME", and none for themselves.
  const hostOf = roomName => String(roomName ?? '').replace(/['’]s [^'’]*$/i, '');

  const RECONNECT_MS = 15000;
  let socketInRoom = null;
  const enterRoom = (socket, code) => {
    socketInRoom = socket;
    tellRoom({ code, name: socket.playerName || 'Player' });
  };
  const leaveRoom = socket => {
    if (socketInRoom !== socket) return;
    socketInRoom = null;
    tellRoom(null);
  };

  class RelaySocket extends WebSocket {
    constructor(...how) {
      super(...how);
      if (!isRelay(this.url)) return;
      this.addEventListener('message', ({ data }) => this.hear(controlMessage(data)));
      this.addEventListener('close', ({ wasClean }) => setTimeout(leaveRoom, wasClean ? 0 : RECONNECT_MS, this));
    }

    hear({ t, code }) {
      if (t === 'hosted' || t === 'welcome') enterRoom(this, code);
      if (t === 'closed') leaveRoom(this);
    }

    send(data) {
      const { t, name } = controlMessage(data);
      if (t === 'host') this.playerName = hostOf(name);
      if (t === 'join') this.playerName = name;
      if (t === 'leave') leaveRoom(this);
      super.send(data);
    }
  }
  window.WebSocket = RelaySocket;

  // The address that players reload and share is the one of the page around the game.
  const shareAddress = () => window.parent.history.replaceState(null, '', `./${location.search}${location.hash}`);
  for (const change of ['pushState', 'replaceState']) {
    const original = history[change];
    history[change] = (...how) => {
      original.apply(history, how);
      shareAddress();
    };
  }
  window.addEventListener('hashchange', shareAddress);

  // A game that fills the screen with its whole page takes the chat along.
  const wholePage = window.parent.document;
  document.documentElement.requestFullscreen = how => wholePage.documentElement.requestFullscreen(how);
  document.exitFullscreen = () => wholePage.exitFullscreen();
  Object.defineProperty(document, 'fullscreenElement', { get: () => wholePage.fullscreenElement && document.documentElement });

  let lastCanvas = null;
  document.addEventListener('focusin', ({ target }) => { if (target.localName === 'canvas') lastCanvas = target; });
  window.addEventListener('focus', () => { if (document.activeElement === document.body) lastCanvas?.focus(); });

  // A game that cancels its pointer events would otherwise leave the keyboard with the chat.
  window.addEventListener('pointerdown', () => window.focus(), true);
})();
