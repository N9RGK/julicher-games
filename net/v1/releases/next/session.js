// A game being played together: who is in it, who hosts it, and keeping it going when connections fail.
// What games may rely on is docs/networking-library.md.
import { EVERYONE, Room, openRooms } from './room.js';
import { IncomingOrders, OutgoingOrders } from './orders.js';

const HEARTBEAT_MS = 2000;
const HOST_SILENCE_LIMIT_MS = 8000;
const ASK_AGAIN_MS = 6000;
const RECONNECT_DELAY_MS = 1500;
const MAX_INFO_CHARACTERS = 440;
const MAX_REMEMBERED_PLAYERS = 64;

export async function listGames(options) {
  const rooms = await openRooms(options);
  return rooms.filter(({ info }) => info?.net).map(({ info, ...room }) => ({ ...room, info: info.game }));
}

export async function hostGame(options) {
  const session = new Session(options);
  session.ledgerEntry = { id: randomSecret(), key: randomSecret() };
  return session.open(async () => {
    await session.openRoom();
    session.startHosting();
  });
}

export async function joinGame({ room, code, ...options }) {
  const session = new Session(options);
  return session.open(() => session.enterRoom(code ? { code } : { room }));
}

const randomSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const isPlayerId = id => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);
const cleanName = name => String(name ?? '').trim().slice(0, 32) || 'Player';

class Session {
  #address; #release; #title; #maxPlayers; #isPublic; #game;
  #roster = [];
  #outgoing = new OutgoingOrders();
  #incoming = new IncomingOrders();
  #sequence = 0;
  #isInStep = false;
  #askedAt = 0;
  #describedAs = null;
  #hasLeft = false;
  #heartbeat = null;

  constructor({ app, version, relay, release, player, game, title = 'Game', maxPlayers = 32, isPublic = true }) {
    if (!isPlayerId(player?.id)) throw new TypeError('player.id must be 1 to 64 letters, digits, - or _');
    if (typeof game?.state !== 'function') throw new TypeError('game.state must be a function');
    this.#address = { app, version, relay };
    this.#release = release;
    this.#title = title;
    this.#maxPlayers = maxPlayers;
    this.#isPublic = isPublic;
    this.#game = game;
    this.me = { id: player.id, name: cleanName(player.name) };
    this.room = null;
    this.isHost = false;
    this.isReconnecting = false;
    this.ledgerEntry = null;
  }

  get release() { return this.#release; }
  get code() { return this.room.code; }
  get players() { return this.#roster.map(publicView); }

  // ---- what the game does

  sendOrder(order) {
    const numbered = this.#outgoing.add(order);
    if (this.isHost) this.#takeOrder(this.me.id, numbered);
    else if (this.#isInStep) this.#sendToHost({ kind: 'order', number: numbered.number }, order);
  }

  publishUpdate(update) {
    if (!this.isHost) return;
    this.#sequence++;
    this.room.send(EVERYONE, { kind: 'update', sequence: this.#sequence, published: this.#incoming.publish() }, update);
    this.#outgoing.finishedUpTo(this.#incoming.published[this.me.id] ?? 0);
  }

  publishState() {
    if (!this.isHost) return;
    this.#incoming.publish();
    this.#outgoing.finishedUpTo(this.#incoming.published[this.me.id] ?? 0);
    this.#sendState(EVERYONE);
    this.#describeRoom();
  }

  requestState() {
    if (this.isHost) return;
    this.#isInStep = false;
    this.#askForState();
  }

  sendMessage(playerId, message) {
    if (!this.isHost) return;
    if (playerId === this.me.id) this.#game.messageArrived?.(message);
    else if (this.#peerOf(playerId) !== null) this.room.send(this.#peerOf(playerId), { kind: 'message' }, message);
  }

  passHostTo(playerId) {
    if (this.#canActOn(playerId)) this.room.passTo(this.#peerOf(playerId));
  }

  removePlayer(playerId) {
    if (!this.#canActOn(playerId)) return;
    const player = this.#roster.find(({ id }) => id === playerId);
    this.room.remove(player.peer);
    this.#markAbsent(player);
    this.#roster.splice(this.#roster.indexOf(player), 1);
    this.#rosterChanged();
  }

  #peerOf(playerId) { return this.#roster.find(({ id }) => id === playerId)?.peer ?? null; }
  #canActOn(playerId) { return this.isHost && playerId !== this.me.id && this.#peerOf(playerId) !== null; }

  leave() {
    this.#hasLeft = true;
    clearInterval(this.#heartbeat);
    this.room.close();
  }

  // ---- getting into a room

  async open(getIn) {
    try {
      await this.connect();
      await getIn();
    } catch (error) {
      this.leave();
      throw error;
    }
    this.#startHeartbeat();
    return this;
  }

  async connect() {
    this.room = new Room(this.#address, {
      frame: frame => this.#receive(frame),
      leave: ({ id }) => this.#peerLeft(id),
      owner: () => this.#hostChanged(),
      closed: ({ why }) => this.#roomClosed(why),
      dropped: () => this.#reconnect(),
    });
    await this.room.connect();
  }

  async openRoom() {
    const info = this.#roomInfo();
    await this.room.host({
      name: this.#title, max: this.#maxPlayers, public: this.#isPublic,
      info, game: this.ledgerEntry, quiet: HOST_SILENCE_LIMIT_MS,
    });
    this.#describedAs = JSON.stringify(info);
  }

  async enterRoom(where) {
    const { info } = await this.room.join({ ...where, name: this.me.name });
    if (info?.net !== this.#release) {
      throw Object.assign(new Error('other-release'), { release: info?.net });
    }
    this.#becomeGuest();
    this.#greetHost();
  }

  // ---- who is here (the host keeps the roster)

  seat({ id, name }, peer) {
    let player = this.#roster.find(known => known.id === id);
    if (!player) {
      this.#forgetLongestAbsent();
      player = { id, peer: null };
      this.#roster.push(player);
    }
    player.name = cleanName(name);
    player.peer = peer;
    this.#game.playerArrived?.(publicView(player));
    this.#rosterChanged();
  }

  #forgetLongestAbsent() {
    if (this.#roster.length < MAX_REMEMBERED_PLAYERS) return;
    this.#roster.splice(this.#roster.findIndex(({ peer }) => peer === null), 1);
  }

  #peerLeft(peer) {
    const player = this.#roster.find(known => known.peer === peer);
    if (!this.isHost || !player) return;
    this.#markAbsent(player);
    this.#rosterChanged();
  }

  #markAbsent(player) {
    player.peer = null;
    this.#game.playerLeft?.(publicView(player));
  }

  #rosterChanged() {
    this.room.send(EVERYONE, { kind: 'players' }, this.#roster);
    this.#describeRoom();
    this.#game.playersChanged?.(this.players);
  }

  get #iAmSeated() { return this.#roster.some(({ id, peer }) => id === this.me.id && peer !== null); }

  #roomInfo() {
    const info = { net: this.#release, game: this.#game.roomInfo?.() ?? {} };
    if (JSON.stringify(info).length > MAX_INFO_CHARACTERS) throw new RangeError('game.roomInfo() is too long for the relay');
    return info;
  }

  #describeRoom() {
    const info = this.#roomInfo();
    if (JSON.stringify(info) === this.#describedAs) return;
    this.#describedAs = JSON.stringify(info);
    this.room.describe(info);
  }

  // ---- who hosts

  #hostChanged() {
    const isMine = this.room.owner === this.room.you;
    if (isMine && !this.isHost) this.#becomeHost();
    else if (!isMine) this.#becomeGuest();
  }

  #becomeGuest() {
    const wasHost = this.isHost;
    this.isHost = false;
    this.#isInStep = false;
    this.#askedAt = Date.now();
    if (wasHost) this.#game.hostChanged?.(false);
  }

  startHosting() {
    this.isHost = true;
    this.#outgoing.isNumbered = true;
    this.seat(this.me, this.room.you);
  }

  #becomeHost() {
    this.isHost = true;
    this.#incoming.takeOver();
    this.#outgoing.continueFrom({ published: this.#incoming.published[this.me.id] ?? 0, taken: 0 });
    this.#game.hostChanged?.(true);
    this.#tellGameWhoIsAbsent();
    if (!this.#iAmSeated) this.seat(this.me, this.room.you);
    else this.#rosterChanged();
    this.publishState();
    for (const numbered of this.#outgoing.toSendAgain().slice()) this.#takeOrder(this.me.id, numbered);
  }

  // The last host may have gone before its game dealt with those already marked absent.
  #tellGameWhoIsAbsent() {
    for (const player of this.#roster) if (!this.room.isPresent(player.peer)) this.#markAbsent(player);
  }

  // ---- messages

  #receive({ from, header, content }) {
    const fromHost = from === this.room.owner;
    if (this.isHost) this.#receiveAsHost(from, header, content);
    else if (fromHost) this.#receiveAsGuest(header, content);
  }

  #receiveAsHost(from, { kind, number }, content) {
    if (kind === 'hello' && isPlayerId(content?.id)) {
      this.seat(content, from);
      this.#sendState(from);
    } else if (kind === 'behind') this.#sendState(from);
    else if (kind === 'order') {
      const player = this.#roster.find(({ peer }) => peer === from);
      if (player) this.#takeOrder(player.id, { number, order: content });
    }
  }

  #receiveAsGuest(header, content) {
    if (header.kind === 'state') this.#adoptState(header, content);
    else if (header.kind === 'update') this.#followUpdate(header, content);
    else if (header.kind === 'message') this.#game.messageArrived?.(content);
    else if (header.kind === 'heartbeat') this.#compareSequence(header);
    else if (header.kind === 'players') this.#learnRoster(content);
  }

  #sendToHost(header, content) { this.room.send(this.room.owner, header, content); }
  #greetHost() { this.#sendToHost({ kind: 'hello' }, this.me); }

  #takeOrder(playerId, { number, order }) {
    if (!this.#incoming.take(playerId, number)) return;
    const player = this.#roster.find(({ id }) => id === playerId);
    this.#game.orderArrived?.(order, publicView(player));
  }

  #sendState(to) {
    const playerId = this.#roster.find(({ peer }) => peer === to)?.id;
    this.room.send(to, {
      kind: 'state', sequence: this.#sequence, published: this.#incoming.published,
      taken: this.#incoming.taken[playerId] ?? 0,
      roster: this.#roster, ledgerEntry: this.ledgerEntry, isPublic: this.#isPublic, title: this.#title,
    }, this.#game.state());
  }

  #adoptState({ sequence, published, taken, roster, ledgerEntry, isPublic, title }, state) {
    this.#sequence = sequence;
    this.#isInStep = true;
    this.ledgerEntry = ledgerEntry;
    this.#isPublic = isPublic;
    this.#title = title;
    this.#incoming.replace(published);
    this.#learnRoster(roster);
    this.#game.stateArrived?.(state);
    if (!this.#iAmSeated) return this.#greetHost();
    this.#outgoing.continueFrom({ published: published[this.me.id] ?? 0, taken });
    this.#sendOrdersAgain();
  }

  #followUpdate({ sequence, published }, update) {
    if (!this.#isInStep) return;
    if (sequence !== this.#sequence + 1) return this.requestState();
    this.#sequence = sequence;
    this.#incoming.learn(published);
    this.#outgoing.finishedUpTo(this.#incoming.published[this.me.id] ?? 0);
    this.#game.updateArrived?.(update);
  }

  #compareSequence({ sequence }) {
    if (this.#isInStep && sequence !== this.#sequence) this.requestState();
    else if (!this.#isInStep && Date.now() - this.#askedAt > ASK_AGAIN_MS) this.#askForState();
  }

  #askForState() {
    this.#askedAt = Date.now();
    if (this.#iAmSeated) this.#sendToHost({ kind: 'behind' });
    else this.#greetHost();
  }

  #learnRoster(roster) {
    this.#roster = roster;
    this.#game.playersChanged?.(this.players);
  }

  #sendOrdersAgain() {
    for (const { number, order } of this.#outgoing.toSendAgain()) this.#sendToHost({ kind: 'order', number }, order);
  }

  // The relay moves a room off a host it hears nothing from, to a player it does hear.
  #startHeartbeat() {
    this.#heartbeat = setInterval(() => this.#beat(), HEARTBEAT_MS);
    this.#heartbeat.unref?.();
  }

  #beat() {
    if (this.isReconnecting) return;
    if (this.isHost) {
      this.room.send(EVERYONE, { kind: 'heartbeat', sequence: this.#sequence });
      this.#describeRoom();
    } else {
      this.#sendToHost({ kind: 'heartbeat' });
      if (this.#isInStep && this.#outgoing.isOverdue) this.#sendOrdersAgain();
    }
  }

  // ---- losing the relay and finding it again

  #roomClosed(why) {
    if (why === 'replaced') return this.#reconnect();
    this.leave();
    this.#game.ended?.(why);
  }

  async #reconnect() {
    if (this.#hasLeft || this.isReconnecting || !this.#heartbeat) return;
    this.isReconnecting = true;
    this.#becomeGuest();
    this.#game.connectionChanged?.(false);
    while (!this.#hasLeft && !(await this.#returnToRoom())) await pause(RECONNECT_DELAY_MS);
    this.isReconnecting = false;
    if (!this.#hasLeft) this.#game.connectionChanged?.(true);
  }

  async #returnToRoom() {
    const { code } = this.room;
    this.room.close();
    try {
      await this.connect();
      this.room.code = code;
      await this.enterRoom({ code });
      return true;
    } catch (error) {
      this.room.code = code;
      return ['away', 'no-room'].includes(error.message) && this.ledgerEntry !== null && this.#reopenRoom();
    }
  }

  async #reopenRoom() {
    try {
      await this.openRoom();
    } catch (error) {
      if (error.message === 'game-live') this.room.code = error.details.join;
      return false;
    }
    for (const player of this.#roster) player.peer = null;
    this.#becomeHost();
    return true;
  }
}

const publicView = ({ id, name, peer }) => ({ id, name, isConnected: peer !== null });
