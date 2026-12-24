const LOOK = `
  :host { z-index: 10; display: block; color: #e8e9ee; font: 16px/1.4 -apple-system, "Segoe UI", system-ui, sans-serif; }
  [hidden] { display: none !important; }
  :focus-visible { outline: 3px solid #f0b43c; outline-offset: 2px; }
`;

const BAR_LOOK = `
  :host { position: sticky; top: 0; }
  nav { display: flex; align-items: center; gap: 16px; min-height: 48px; padding: 0 16px; box-sizing: border-box;
        background: #14161c; border-bottom: 1px solid #2c303c; }
  a { display: flex; align-items: center; flex: none; min-height: 44px; color: #8cc8ff; text-decoration: none; }
  a:hover { text-decoration: underline; }
  strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

const CHAT_LOOK = `
  :host { position: fixed; left: 0; right: 0; bottom: 0; background: #14161c; border-top: 1px solid #2c303c;
          padding-bottom: env(safe-area-inset-bottom); }
  form { display: flex; align-items: center; gap: 8px; padding: 4px 8px; }
  button, input { font: inherit; color: inherit; background: #262a36; border: 1px solid #2c303c; border-radius: 8px;
                  min-height: 40px; padding: 0 14px; box-sizing: border-box; }
  button { cursor: pointer; flex: none; }
  button:hover { border-color: #8cc8ff; }
  input { flex: 1; min-width: 0; -webkit-user-select: text; user-select: text; }
  output { display: flex; flex-direction: column; justify-content: flex-end; height: 48px; padding: 4px 12px 0; font-size: 15px; line-height: 22px; }
  output div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #9aa0b0; }
  output div.new { color: #f0b43c; }
  section { position: absolute; left: 0; right: 0; bottom: 100%; height: min(260px, 40vh); box-sizing: border-box;
            display: flex; flex-direction: column; gap: 4px; padding: 10px 16px; background: #1d2029; border-top: 1px solid #2c303c; }
  p { margin: 0; color: #9aa0b0; font-size: 14px; }
  ol { flex: 1; margin: 0; padding: 0; list-style: none; overflow-y: auto; overflow-wrap: anywhere; }
  li { padding: 2px 0; }
  li b { color: #8cc8ff; }
  li.mine b { color: #f0b43c; }
  li button { min-height: 24px; padding: 0 8px; margin-left: 8px; font-size: 12px; color: #9aa0b0; background: none; }
`;

function element(tag, properties, ...children) {
  const made = Object.assign(document.createElement(tag), properties);
  made.append(...children);
  return made;
}

// A shadow root keeps the game's styles off the site's parts and the site's off the game.
function sitePart(tag, look, ...children) {
  const part = element(tag);
  part.attachShadow({ mode: 'open' }).append(element('style', { textContent: LOOK + look }), ...children);
  return part;
}

const opensHere = event => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

/** The bar around every game's menus and lobbies, and the chat below every game. See docs/site-frame.md. */
export function siteFrame({ game, beforeLeaving = () => {} }) {
  const wayHome = element('a', { href: '/', textContent: '← All games' });
  wayHome.addEventListener('click', event => opensHere(event) && beforeLeaving());
  const bar = sitePart('site-frame', BAR_LOOK,
    element('nav', { ariaLabel: 'Games site' }, wayHome, element('strong', { textContent: game })));
  const strip = new ChatStrip();

  let chat = null;
  const leaveChat = () => {
    chat?.leave();
    chat = null;
    strip.close();
  };
  return {
    show() {
      if (bar.isConnected) return;
      document.body.prepend(bar);
      tellGameItsSpaceChanged();
    },
    hide() {
      if (!bar.isConnected) return;
      bar.remove();
      tellGameItsSpaceChanged();
    },
    joinChat({ code, name }) {
      if (!crypto.subtle || (chat?.code === code && chat.name === name)) return;
      if (chat?.code === code) chat.leave();
      else leaveChat();
      chat = new ChatRoom({ game, code, name }, strip);
      strip.open(text => chat.say(text));
    },
    carryChat({ send, longest = LONGEST_MESSAGE }) {
      leaveChat();
      strip.open(text => { send(text); return true; }, longest);
      strip.tellStatus('Everyone in the game sees what you say here.');
      return { said: message => strip.said(message), focus: () => strip.input.focus() };
    },
    leaveChat,
  };
}

const tellGameItsSpaceChanged = () => window.dispatchEvent(new Event('resize'));

const LONGEST_MESSAGE = 300;
const MOST_LINES = 200;
const ROWS_IN_VIEW = 2;
const NEW_FOR_MS = 6000;

class ChatStrip {
  constructor() {
    this.toggle = element('button', { type: 'button', textContent: 'Chat', ariaExpanded: 'false' });
    this.latest = element('output');
    this.input = element('input', { maxLength: LONGEST_MESSAGE, ariaLabel: 'Message', placeholder: 'Message', autocomplete: 'off' });
    this.form = element('form', {}, this.toggle, this.input, element('button', { textContent: 'Send' }));
    this.status = element('p');
    this.lines = element('ol', { ariaLabel: 'Chat messages' });
    this.history = element('section', { hidden: true, ariaLabel: 'Chat' }, this.status, this.lines);
    this.part = sitePart('site-chat', CHAT_LOOK, this.history, this.latest, this.form);
    this.hiddenPeople = new Set();
    this.listen();
  }

  listen() {
    this.toggle.addEventListener('click', () => this.unfold(this.history.hidden));
    this.form.addEventListener('submit', event => {
      event.preventDefault();
      this.send();
    });
    this.input.addEventListener('keydown', event => { if (event.key === 'Escape') this.giveKeysBack(); });
    // The game does hear keyup: a key may have been held down before the chat took the keyboard.
    for (const type of ['keydown', 'keypress']) this.input.addEventListener(type, keepFromGame);
    // A game that cancels its pointer events would otherwise never get the keyboard back.
    window.addEventListener('pointerdown', event => { if (event.target !== this.part) this.input.blur(); }, true);
    new ResizeObserver(() => this.reserveSpace()).observe(this.part);
  }

  open(say, longest = LONGEST_MESSAGE) {
    this.say = say;
    this.input.maxLength = longest;
    document.body.append(this.part);
    this.reserveSpace();
  }

  close() {
    this.part.remove();
    this.reserveSpace();
    this.unfold(false);
    this.lines.replaceChildren();
    this.hiddenPeople.clear();
  }

  reserveSpace() {
    const height = `${this.part.offsetHeight}px`;
    document.documentElement.style.setProperty('--site-chat-height', height);
    document.body.style.paddingBottom = height;
    tellGameItsSpaceChanged();
  }

  unfold(isOpen) {
    this.history.hidden = !isOpen;
    this.toggle.ariaExpanded = String(isOpen);
    this.toggle.blur();
    this.showLastLine();
  }

  giveKeysBack() {
    this.unfold(false);
    this.input.blur();
  }

  send() {
    const text = tidy(this.input.value);
    if (!text || !this.say(text)) return;
    this.input.value = '';
  }

  connecting() { this.tellStatus('Connecting to the chat…'); }

  peopleAre(names) {
    this.tellStatus(names.length > 0 ? `With ${names.join(', ')}` : 'Nobody else is here yet.');
  }

  tellStatus(status) {
    this.status.textContent = status;
    if (this.lines.children.length === 0) this.latest.replaceChildren(element('div', { textContent: status }));
  }

  said({ name, text, isMine }) {
    if (this.hiddenPeople.has(name)) return;
    const line = element('li', { className: isMine ? 'mine' : '' }, element('b', { textContent: name }), ` ${text}`);
    if (!isMine) line.append(this.hideButton(name));
    line.dataset.name = name;
    if (this.lines.children.length === 0) this.latest.replaceChildren();
    this.lines.append(line);
    if (this.lines.children.length > MOST_LINES) this.lines.firstChild.remove();
    this.showLastLine();
    this.showLatest(`${name}: ${text}`, { name, isNew: !isMine });
  }

  showLatest(text, { name = '', isNew = false }) {
    const row = element('div', { textContent: text, className: isNew ? 'new' : '' });
    row.dataset.name = name;
    this.latest.append(row);
    if (this.latest.children.length > ROWS_IN_VIEW) this.latest.firstChild.remove();
    setTimeout(() => row.classList.remove('new'), NEW_FOR_MS);
  }

  hideButton(name) {
    const button = element('button', { type: 'button', textContent: 'Hide', ariaLabel: `Hide messages from ${name}` });
    button.addEventListener('click', () => this.hidePerson(name));
    return button;
  }

  hidePerson(name) {
    this.hiddenPeople.add(name);
    for (const line of [...this.lines.children, ...this.latest.children]) if (line.dataset.name === name) line.remove();
    const notice = `You won't see messages from ${name} in this game.`;
    this.lines.append(element('li', {}, notice));
    this.showLatest(notice, {});
  }

  showLastLine() { this.lines.scrollTop = this.lines.scrollHeight; }
}

const keepFromGame = event => event.stopPropagation();

const tidy = text => String(text).replace(/\p{C}+/gu, ' ').trim().slice(0, LONGEST_MESSAGE);

const EVERYONE = 255;
const RETRY_MS = 4000;
const SLOWEST_RETRY_MS = 60000;
const FLOOD = { messages: 8, withinMs: 10000 };
const relayAddress = () => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/v1/ws?app=site-chat&ver=1`;

// Everyone who knows a game's join code finds the same relay room, through the relay's ledger of games
// (docs/network-games.md): the first one opens it and the rest are told where it is.
async function sharedRoomOf(game, code) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${game}:${code}`)));
  const hex = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  return { id: hex.slice(0, 32), key: hex.slice(32) };
}

class ChatRoom {
  constructor({ game, code, name }, strip) {
    Object.assign(this, { code, name, strip, people: new Map(), recent: new Map(), hasLeft: false, retryMs: RETRY_MS });
    strip.connecting();
    sharedRoomOf(game, code).then(room => {
      this.sharedRoom = room;
      this.connect();
    });
  }

  connect() {
    if (this.hasLeft) return;
    this.socket = new WebSocket(relayAddress());
    this.socket.binaryType = 'arraybuffer';
    this.socket.onopen = () => this.tell({ t: 'host', name: this.name, public: false, max: 32, game: this.sharedRoom });
    this.socket.onmessage = ({ data }) => (typeof data === 'string' ? this.hear(JSON.parse(data)) : this.receive(new Uint8Array(data)));
    this.socket.onclose = () => this.retry();
  }

  tell(message) { this.socket.send(JSON.stringify(message)); }

  hear(message) {
    const reactions = {
      hosted: () => this.enter([]),
      welcome: ({ peers }) => this.enter(peers),
      join: ({ id, name }) => this.people.set(id, name),
      leave: ({ id }) => this.people.delete(id),
      closed: () => this.socket.close(),
      error: ({ code, room }) => (code === 'game-live' ? this.tell({ t: 'join', room, name: this.name }) : this.socket.close()),
    };
    if (!Object.hasOwn(reactions, message.t)) return;
    reactions[message.t](message);
    if (this.isReady && !this.hasLeft) this.strip.peopleAre([...this.people.values()]);
  }

  enter(peers) {
    this.people = new Map(peers.map(({ id, name }) => [id, name]));
    this.isReady = true;
    this.retryMs = RETRY_MS;
  }

  retry() {
    this.isReady = false;
    if (this.hasLeft) return;
    this.strip.connecting();
    setTimeout(() => this.connect(), this.retryMs);
    this.retryMs = Math.min(SLOWEST_RETRY_MS, this.retryMs * 2);
  }

  say(text) {
    if (!this.isReady) return false;
    this.socket.send(new Uint8Array([EVERYONE, 0, ...new TextEncoder().encode(text)]));
    this.strip.said({ name: this.name, text, isMine: true });
    return true;
  }

  receive(frame) {
    const from = frame[1];
    const text = tidy(new TextDecoder().decode(frame.subarray(2)));
    if (text && this.people.has(from) && !this.isFlooding(from)) this.strip.said({ name: this.people.get(from), text, isMine: false });
  }

  isFlooding(from) {
    const now = performance.now();
    const lately = [...(this.recent.get(from) ?? []), now].filter(at => now - at < FLOOD.withinMs);
    this.recent.set(from, lately);
    return lately.length > FLOOD.messages;
  }

  leave() {
    this.hasLeft = true;
    this.socket?.close();
  }
}
