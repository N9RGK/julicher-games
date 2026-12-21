// The game ledger: which games are under way, kept apart from their rooms and sockets (DESIGN.md §12, step 5).
// An entry holds a game's presence and its players, never its state. It lives while its room does, and for
// AWAY_MS after the room is gone, so that a game whose players all dropped at once keeps its join code.

const AWAY_MS = 3 * 60e3;

export const okGame = g => g && typeof g === 'object' &&
  typeof g.id === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(g.id) &&
  typeof g.key === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(g.key);

export function createLedger({ now = Date.now, awayMs = AWAY_MS } = {}) {
  const games = new Map();          // "app:ver|id" -> entry
  const awayCodes = new Map();      // a join code still held by a game whose room is gone -> entry

  const keyOf = (lobby, game) => `${lobby}|${game.id}`;
  const expired = e => !e.room && now() - e.last > awayMs;
  function current(k) {
    const e = games.get(k);
    if (e && expired(e)) { games.delete(k); awayCodes.delete(e.code); return undefined; }
    return e;
  }

  function playersOf(room) { return [...room.peers].map(([id, ws]) => ({ id, name: ws.name })); }

  function attach(entry, room) {
    awayCodes.delete(entry.code);
    entry.room = room; entry.code = room.code; entry.last = now();
    entry.players = playersOf(room);
    room.game = entry;
  }

  return {
    // A host opens a room for a game. Returns {entry} to go ahead (entry.code: the code to give the room, if it
    // had one), or {refused: 'game-live', entry} when the game already has a live room, or {refused: 'taken'}.
    claim(lobby, game) {
      const e = current(keyOf(lobby, game));
      if (!e) return { entry: null };
      if (e.secret !== game.key) return { refused: 'taken' };
      if (e.room) return { refused: 'game-live', entry: e };
      return { entry: e };
    },
    open(lobby, game, room) {
      const k = keyOf(lobby, game);
      let e = current(k);
      if (!e) { e = { lobby, id: game.id, secret: game.key, born: now() }; games.set(k, e); }
      attach(e, room);
      return e;
    },
    heldCode(code) { const e = awayCodes.get(code); return e && current(keyOf(e.lobby, e)); },
    codeInUse(code) { return !!this.heldCode(code); },
    touch(room) { if (room.game) room.game.last = now(); },
    players(room) { if (room.game) room.game.players = playersOf(room); },
    roomClosed(room) {
      const e = room.game;
      if (!e || e.room !== room) return;
      e.room = null; e.last = now();
      awayCodes.set(e.code, e);
    },
    find(lobby, game) {
      const e = current(keyOf(lobby, game));
      if (!e || e.secret !== game.key) return { state: 'none' };
      return { state: e.room ? 'live' : 'away', room: e.room?.id, code: e.code, players: e.players };
    },
    sweep() {
      for (const k of games.keys()) current(k);
    },
    entries() { return [...games.values()]; },
  };
}
