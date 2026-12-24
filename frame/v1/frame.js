const STYLE = `
  :host { position: sticky; top: 0; z-index: 10; display: block; color: #e8e9ee;
          font: 16px/1.4 -apple-system, "Segoe UI", system-ui, sans-serif; }
  [hidden] { display: none !important; }
  nav { display: flex; align-items: center; gap: 16px; min-height: 48px; padding: 0 16px; box-sizing: border-box;
        background: #14161c; border-bottom: 1px solid #2c303c; }
  a { display: flex; align-items: center; flex: none; min-height: 44px; color: #8cc8ff; text-decoration: none; }
  a:hover { text-decoration: underline; }
  strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button, input { font: inherit; color: inherit; background: #262a36; border: 1px solid #2c303c; border-radius: 8px;
                  min-height: 40px; padding: 0 14px; box-sizing: border-box; }
  button { cursor: pointer; flex: none; }
  button:hover { border-color: #8cc8ff; }
  :focus-visible { outline: 3px solid #f0b43c; outline-offset: 2px; }
  nav button { margin-left: auto; }
  nav button.unread { background: #f0b43c; color: #1a1405; border-color: #f0b43c; font-weight: 600; }
  section { position: absolute; right: 0; top: 100%; width: min(340px, 100vw); height: min(420px, 60vh); box-sizing: border-box;
            display: flex; flex-direction: column; gap: 8px; padding: 12px; background: #1d2029; border: 1px solid #2c303c; }
  p { margin: 0; color: #9aa0b0; font-size: 14px; }
  ol { flex: 1; margin: 0; padding: 0; list-style: none; overflow-y: auto; overflow-wrap: anywhere; }
  li { padding: 3px 0; }
  li b { color: #8cc8ff; }
  li.mine b { color: #f0b43c; }
  li button { min-height: 24px; padding: 0 8px; margin-left: 8px; font-size: 12px; color: #9aa0b0; background: none; }
  form { display: flex; gap: 8px; }
  input { flex: 1; min-width: 0; }
`;

function element(tag, properties, ...children) {
  const made = Object.assign(document.createElement(tag), properties);
  made.append(...children);
  return made;
}

const opensHere = event => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

/** The bar around every game's menus and lobbies, with a chat for the people in one game. See docs/site-frame.md. */
export function siteFrame({ game, beforeLeaving = () => {} }) {
  const wayHome = element('a', { href: '/', textContent: '← All games' });
  wayHome.addEventListener('click', event => opensHere(event) && beforeLeaving());
  const panel = new ChatPanel();
  // A shadow root keeps the game's styles off the frame and the frame's off the game.
  const frame = element('site-frame');
  frame.attachShadow({ mode: 'open' }).append(
    element('style', { textContent: STYLE }),
    element('nav', { ariaLabel: 'Games site' }, wayHome, element('strong', { textContent: game }), panel.toggle),
    panel.box,
  );
  // Keys typed in the chat are not the game's.
  for (const type of ['keydown', 'keyup', 'keypress']) frame.addEventListener(type, event => event.stopPropagation());

  let chat = null;
  const leaveChat = () => {
    chat?.leave();
    chat = null;
    panel.close();
  };
  return {
    show: () => { if (!frame.isConnected) document.body.prepend(frame); },
    hide: () => frame.remove(),
    joinChat({ code, name }) {
      if (!crypto.subtle || (chat?.code === code && chat.name === name)) return;
      const isSameGame = chat?.code === code;
      if (isSameGame) chat.leave();
      else leaveChat();
      chat = new ChatRoom({ game, code, name }, panel);
      panel.open(text => chat.say(text), { keepsLines: isSameGame });
    },
    leaveChat,
  };
}

const LONGEST_MESSAGE = 300;
const MOST_LINES = 200;
const WIDE_ENOUGH_TO_START_OPEN = '(min-width: 1300px)';

class ChatPanel {
  constructor() {
    this.toggle = element('button', { type: 'button', hidden: true, textContent: 'Chat' });
    this.status = element('p');
    this.lines = element('ol', { ariaLive: 'polite', ariaLabel: 'Chat messages' });
    this.input = element('input', { maxLength: LONGEST_MESSAGE, ariaLabel: 'Message', placeholder: 'Message', autocomplete: 'off' });
    const form = element('form', {}, this.input, element('button', { textContent: 'Send' }));
    this.box = element('section', { hidden: true, ariaLabel: 'Chat' }, this.status, this.lines, form);
    this.hiddenPeople = new Set();
    this.unread = 0;
    this.toggle.addEventListener('click', () => this.unfold(this.box.hidden));
    this.box.addEventListener('keydown', event => { if (event.key === 'Escape') this.unfold(false); });
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.send();
    });
  }

  open(say, { keepsLines }) {
    this.say = say;
    this.toggle.hidden = false;
    if (keepsLines) return;
    this.box.hidden = !matchMedia(WIDE_ENOUGH_TO_START_OPEN).matches;
    this.showUnread();
  }

  close() {
    this.toggle.hidden = true;
    this.box.hidden = true;
    this.lines.replaceChildren();
    this.hiddenPeople.clear();
    this.unread = 0;
  }

  unfold(isOpen) {
    this.box.hidden = !isOpen;
    this.toggle.ariaExpanded = String(isOpen);
    if (isOpen) {
      this.unread = 0;
      this.showNewest();
      this.input.focus();
    } else this.toggle.focus();
    this.showUnread();
  }

  send() {
    const text = tidy(this.input.value);
    if (!text || !this.say(text)) return;
    this.input.value = '';
  }

  connecting() { this.status.textContent = 'Connecting to the chat…'; }

  peopleAre(names) {
    this.status.textContent = names.length > 0 ? `With ${names.join(', ')}` : 'Nobody else is here yet.';
  }

  said({ name, text, isMine }) {
    if (this.hiddenPeople.has(name)) return;
    const line = element('li', { className: isMine ? 'mine' : '' }, element('b', { textContent: name }), ` ${text}`);
    if (!isMine) line.append(this.hideButton(name));
    line.dataset.name = name;
    this.lines.append(line);
    if (this.lines.children.length > MOST_LINES) this.lines.firstChild.remove();
    this.showNewest();
    if (isMine || (!this.box.hidden && this.box.isConnected)) return;
    this.unread += 1;
    this.showUnread();
  }

  hideButton(name) {
    const button = element('button', { type: 'button', textContent: 'Hide', ariaLabel: `Hide messages from ${name}` });
    button.addEventListener('click', () => {
      this.hiddenPeople.add(name);
      for (const line of [...this.lines.children]) if (line.dataset.name === name) line.remove();
      this.lines.append(element('li', {}, `You won't see messages from ${name} in this game.`));
    });
    return button;
  }

  showNewest() { this.lines.scrollTop = this.lines.scrollHeight; }

  showUnread() {
    this.toggle.textContent = this.unread > 0 ? `Chat (${this.unread})` : 'Chat';
    this.toggle.className = this.unread > 0 ? 'unread' : '';
  }
}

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
  constructor({ game, code, name }, panel) {
    Object.assign(this, { code, name, panel, people: new Map(), recent: new Map(), hasLeft: false, retryMs: RETRY_MS });
    panel.connecting();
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
    if (this.isReady && !this.hasLeft) this.panel.peopleAre([...this.people.values()]);
  }

  enter(peers) {
    this.people = new Map(peers.map(({ id, name }) => [id, name]));
    this.isReady = true;
    this.retryMs = RETRY_MS;
  }

  retry() {
    this.isReady = false;
    if (this.hasLeft) return;
    this.panel.connecting();
    setTimeout(() => this.connect(), this.retryMs);
    this.retryMs = Math.min(SLOWEST_RETRY_MS, this.retryMs * 2);
  }

  say(text) {
    if (!this.isReady) return false;
    this.socket.send(new Uint8Array([EVERYONE, 0, ...new TextEncoder().encode(text)]));
    this.panel.said({ name: this.name, text, isMine: true });
    return true;
  }

  receive(frame) {
    const from = frame[1];
    const text = tidy(new TextDecoder().decode(frame.subarray(2)));
    if (text && this.people.has(from) && !this.isFlooding(from)) this.panel.said({ name: this.people.get(from), text, isMine: false });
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
