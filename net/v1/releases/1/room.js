// One connection to the relay and the room it is in; the protocol is docs/network-games.md.
import { decodeFrame, encodeFrame } from './frames.js';

export const EVERYONE = 255;
const REPLY_TIMEOUT_MS = 8000;

const relayOfThisPage = () => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/v1/ws`;

export async function openRooms({ app, version, relay = relayOfThisPage() }) {
  const lobby = `${relay.replace(/^ws/, 'http').replace(/\/ws$/, '')}/apps/${app}/${version}/rooms`;
  const reply = await fetch(lobby).catch(() => null);
  if (!reply?.ok) throw new Error('unreachable');
  return reply.json();
}

export class Room {
  constructor({ app, version, relay = relayOfThisPage() }, handlers) {
    this.url = `${relay}?app=${app}&ver=${version}`;
    this.handlers = handlers;
    this.awaitedReply = null;
    this.you = null;
    this.owner = null;
    this.code = null;
    this.peers = new Set();
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = new WebSocket(this.url);
      this.socket.binaryType = 'arraybuffer';
      this.socket.onopen = resolve;
      this.socket.onerror = () => reject(new Error('unreachable'));
      this.socket.onclose = () => this.dropped();
      this.socket.onmessage = ({ data }) => (typeof data === 'string' ? this.control(JSON.parse(data)) : this.receive(data));
    });
  }

  dropped() {
    this.settleReply({ t: 'error', code: 'unreachable' });
    this.handlers.dropped?.();
  }

  control(message) {
    this.track(message);
    if (!this.settleReply(message)) this.handlers[message.t]?.(message);
  }

  track({ t, you, host, code, peers, id }) {
    if (t === 'hosted') Object.assign(this, { you, owner: you, code, peers: new Set() });
    else if (t === 'welcome') Object.assign(this, { you, owner: host, code, peers: new Set(peers.map(peer => peer.id)) });
    else if (t === 'join') this.peers.add(id);
    else if (t === 'leave') this.peers.delete(id);
    else if (t === 'owner') this.owner = id;
  }

  settleReply(message) {
    const awaited = this.awaitedReply;
    if (!awaited || (message.t !== awaited.type && message.t !== 'error')) return false;
    this.awaitedReply = null;
    clearTimeout(awaited.timeout);
    if (message.t === 'error') awaited.reject(Object.assign(new Error(message.code), { details: message }));
    else awaited.resolve(message);
    return true;
  }

  receive(data) {
    const frame = decodeFrame(new Uint8Array(data));
    if (frame) this.handlers.frame?.(frame);
  }

  request(message, type) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => this.settleReply({ t: 'error', code: 'unreachable' }), REPLY_TIMEOUT_MS);
      this.awaitedReply = { type, resolve, reject, timeout };
      this.tell(message);
    });
  }

  tell(message) { if (this.isOpen) this.socket.send(JSON.stringify(message)); }
  send(to, header, content) { if (this.isOpen) this.socket.send(encodeFrame(to, header, content)); }
  get isOpen() { return this.socket?.readyState === WebSocket.OPEN; }

  host(settings) { return this.request({ t: 'host', ...settings }, 'hosted'); }
  join(where) { return this.request({ t: 'join', ...where }, 'welcome'); }
  describe(info) { this.tell({ t: 'info', info }); }
  passTo(peer) { this.tell({ t: 'give', id: peer }); }
  remove(peer) { this.tell({ t: 'kick', id: peer }); }
  isPresent(peer) { return peer === this.you || this.peers.has(peer); }

  close() {
    this.handlers = {};
    this.socket?.close();
  }
}
