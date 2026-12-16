// A small Meetpoint relay client for browsers and Node 22+. See docs/network-games.md.
//
//   const mp = new Meetpoint({ app: 'my-game', ver: '1' });      // url defaults to the page's own /v1/ws
//   await mp.connect();
//   mp.on('data', (from, bytes) => ...);     mp.on('join', m => ...);    mp.on('leave', m => ...)
//   mp.on('closed', m => ...);               mp.on('info', m => ...);    mp.on('error', m => ...)
//   const { code } = await mp.host({ name: 'MY ROOM', max: 4 });      or   await mp.join({ code: 'KQ7M2X', name: 'ALICE' })
//   const rooms = await mp.list();
//   mp.send(255, bytes);                     // to everyone else; or a peer id
export class Meetpoint {
  constructor({ app, ver, url }) {
    if (!url) {
      const loc = globalThis.location;
      if (!loc) throw new Error('give a url outside a browser, e.g. wss://games.julicher.net/v1/ws');
      url = `${loc.protocol === 'https:' ? 'wss:' : 'ws:'}//${loc.host}/v1/ws`;
    }
    this.url = `${url}?app=${encodeURIComponent(app)}&ver=${encodeURIComponent(ver)}`;
    this.handlers = {};
    this.waiting = [];          // [{ types, resolve, reject }] for replies to host/join/list
    this.you = -1;              // our peer id once in a room (0 = host)
    this.peers = new Map();     // id -> name
  }

  on(type, fn) { (this.handlers[type] ||= []).push(fn); return this; }
  emit(type, ...a) { for (const fn of this.handlers[type] || []) fn(...a); }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = this.ws = new WebSocket(this.url);
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => resolve(this);
      ws.onerror = () => reject(new Error('could not reach the relay'));
      ws.onclose = () => { this.you = -1; this.emit('disconnected'); };
      ws.onmessage = ev => typeof ev.data === 'string' ? this.control(JSON.parse(ev.data)) : this.binary(new Uint8Array(ev.data));
    });
  }

  control(m) {
    if (m.t === 'hosted') { this.you = 0; this.peers = new Map([[0, '(you)']]); }
    if (m.t === 'welcome') { this.you = m.you; this.peers = new Map(m.peers.map(p => [p.id, p.name])); }
    if (m.t === 'join') this.peers.set(m.id, m.name);
    if (m.t === 'leave') this.peers.delete(m.id);
    if (m.t === 'closed') { this.you = -1; this.peers.clear(); }
    const w = this.waiting.findIndex(x => x.types.includes(m.t));
    if (w >= 0) {
      const { types, resolve, reject } = this.waiting.splice(w, 1)[0];
      return m.t === 'error' ? reject(Object.assign(new Error(m.code), { code: m.code })) : resolve(m);
    }
    this.emit(m.t, m);
  }

  binary(buf) {
    if (buf.length < 2) return;
    this.emit('data', buf[1], buf.subarray(2), buf[0] === 255);
  }

  request(msg, types) {
    return new Promise((resolve, reject) => {
      this.waiting.push({ types: [...types, 'error'], resolve, reject });
      this.ws.send(JSON.stringify(msg));
    });
  }

  list() { return this.request({ t: 'list' }, ['rooms']).then(m => m.rooms); }
  host({ name, max = 8, public: pub = true, info = {} } = {}) { return this.request({ t: 'host', name, max, public: pub, info }, ['hosted']); }
  join({ room, code, name }) { return this.request({ t: 'join', room, code, name }, ['welcome']); }
  leave() { this.ws.send(JSON.stringify({ t: 'leave' })); this.you = -1; this.peers.clear(); }
  setInfo(info) { this.ws.send(JSON.stringify({ t: 'info', info })); }
  lock(locked = true) { this.ws.send(JSON.stringify({ t: 'lock', locked })); }
  kick(id) { this.ws.send(JSON.stringify({ t: 'kick', id })); }

  // to: a peer id, or 255 for everyone else in the room; payload: Uint8Array, ArrayBuffer or string
  send(to, payload) {
    const body = typeof payload === 'string' ? new TextEncoder().encode(payload) : new Uint8Array(payload);
    const buf = new Uint8Array(body.length + 2);
    buf[0] = to; buf[1] = 0;            // the relay fills in byte 1 (from)
    buf.set(body, 2);
    this.ws.send(buf);
  }

  close() { this.ws?.close(); }
}
