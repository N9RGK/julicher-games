# The networking library

games.julicher.net serves a JavaScript library that handles the hard parts of playing together: rooms and codes,
players coming and going, choosing a new host, orders that arrive exactly once, and getting everyone back after
a lost connection.

**Your game loads it from the site each time it is played. Do not put a copy in your zip.** Networking fixes then
reach your game without a new release from you.

Use it for any new browser game. For a game that is already on the site, see [porting.md](porting.md). Desktop games cannot load it yet: they use the relay directly
([network-games.md](network-games.md)), as do games that want full control.

## 1. The idea

One player is the **host** and runs the real game. The library moves four things:

| Thing | Direction | What it is |
|---|---|---|
| **order** | player to host | something a player wants to do: "build here", "end my turn" |
| **update** | host to everyone else | what just happened, small and frequent |
| **state** | host to a player | the whole game, for a newcomer or someone who missed something |
| **room info** | host to the site | the few facts shown in game lists |

The library decides who hosts, and tells your game when that changes. Every copy of your game must be able to
become the host.

## 2. A complete example

[`examples/library-demo/`](../examples/library-demo/) is a small shared counter: host, join, list, leave.

```js
const { hostGame, joinGame, listGames, newPlayerId } = await import('/net/v1/meetpoint.js');

let count = 0;
let session = null;

const game = {
  state: () => ({ count }),                              // host: the whole game, right now
  stateArrived: state => { count = state.count; draw(); },
  orderArrived: (order, player) => {                     // host: a player wants something
    if (order !== 'add') return;                         //       check it: anyone can send anything
    count++;
    session.publishUpdate({ count });                    //       then tell the others
    draw();
  },
  updateArrived: update => { count = update.count; draw(); },
  roomInfo: () => ({ isPlaying: true, freeSeats: 8 - (session?.players.length ?? 1), canWatch: false }),
};
```

`session` is not set yet the first time `roomInfo` and `playerArrived` are called, while `hostGame` is still
opening the room, hence the `session?.`.

```js
const network = { app: 'my-game', version: '1', player: { id: playerId, name: 'Alice' }, game };
session = await hostGame({ ...network, title: "Alice's game", maxPlayers: 8 });
session = await joinGame({ ...network, code: 'KQ7M2X' });      // or room: <room from listGames>
session.sendOrder('add');                                       // the same call for the host and everyone else
```

## 3. What you call

**From the module**

| Call | Result |
|---|---|
| `hostGame({ app, version, player, game, title, maxPlayers, isPublic })` | Opens a room; gives a session. `title` up to 32 characters. `maxPlayers` 2 to 32 (default 32), watchers included. `isPublic: false` keeps it out of every list: only the code finds it. |
| `joinGame({ app, version, player, game, code })` or `{ ..., room }` | Joins a room; gives a session. `stateArrived` follows. |
| `listGames({ app, version })` | Your game's open public rooms: `[{ room, code, name, players, max, age, info }]`, where `info` is what `roomInfo` returned. |
| `newPlayerId()` | A random id for a player. |

`app` and `version` are the relay's: see [network-games.md](network-games.md#1-connecting). Players with
different versions never meet. **Change `version` whenever your rules or your orders, updates or state change.**
You do not change it for networking library updates.

All four are asynchronous except `newPlayerId`. A failure is an `Error` whose `message` is one of `unreachable`,
`no-room`, `away` (everyone in that game has lost their connection for now), `full`, `locked` or
`too-many-rooms`.

**From the session**

| | |
|---|---|
| `sendOrder(order)` | Asks the host to do something. Works for the host too. While disconnected it is kept and sent later. |
| `publishUpdate(update)` | Host: tells everyone else what happened. |
| `publishState()` | Host: sends everyone the whole state. For a new round, or a small game that needs no updates. |
| `requestState()` | Player: "I am out of step": the state follows. |
| `sendMessage(playerId, message)` | Host: something for one player only, such as why an order was refused. Lost if they are disconnected. |
| `removePlayer(playerId)` | Host: puts a player out; they get `ended('kicked')`. |
| `passHostTo(playerId)` | Host: hands hosting to a connected player. |
| `leave()` | Leaves for good. |
| `isHost`, `code`, `players`, `isReconnecting` | `players` is `[{ id, name, isConnected }]`, those who dropped out included. |

Orders, updates, messages and states are anything JSON can hold, or a `Uint8Array`. The largest is 2 MB.

## 4. What the library calls

Only `state` is required.

| Function on your `game` | When |
|---|---|
| `state()` | Host: return the whole game. |
| `stateArrived(state)` | Player: replace what you have with this. |
| `updateArrived(update)` | Player: apply it. Updates arrive in order and none is missing: after a gap you get a state instead. |
| `messageArrived(message)` | Player: the host's `sendMessage`. |
| `orderArrived(order, player)` | Host: a player's order, the host's own included. |
| `playerArrived(player)` | Host: someone is here, new or returning (same `id`). Called for the host too. |
| `playerLeft(player)` | Host: someone has gone. May be called again for the same player after a change of host, so make a repeat harmless. |
| `playersChanged(players)` | Everyone: the list changed. |
| `hostChanged(isHost)` | You became the host, or stopped being it. |
| `connectionChanged(isConnected)` | The connection was lost or is back. Show it; the library reconnects by itself. |
| `roomInfo()` | Host: the facts for game lists (section 6). |
| `ended(why)` | The room is gone: `kicked`, `idle` or `too old`. |

## 5. Rules that keep a game right

**Orders.** The library sends an order again until the host *publishes* (an update or a state) after taking it,
and never delivers one twice. So:

- After `orderArrived` changes the game, publish. It need not be at once: a game that runs in ticks can publish
  all of a tick's orders together.
- If you collect orders to apply later, throw the unapplied ones away on `hostChanged(false)`. The library gives
  them to the new host.

**Losing the connection.** `hostChanged(false)` is called on a host that drops off, before
`connectionChanged(false)`. Stop the game's clock whenever `session.isHost` is false. If everyone dropped at once,
one of you will be made host again.

**Background tabs.** Browsers slow the timers of a hidden page. After 8 seconds of silence the library lets
another player host. If your game has a clock, run it from a worker so that a hidden host keeps going.

**Player ids.** Keep the `id` in `sessionStorage`, so that a reload returns a player to their place while two tabs
are two players:

```js
const playerId = sessionStorage.getItem('player') ?? newPlayerId();
sessionStorage.setItem('player', playerId);
```

An id is 1 to 64 letters, digits, `-` or `_`. Everyone in the room can see it, so it is not a password.

**Check what arrives.** Orders come from other people's computers. Never assume their shape.

## 6. The lobby

[games.julicher.net/lobby/](https://games.julicher.net/lobby/) lists every open public game on the site, whatever
the game, with a button to join or observe. To appear there with a button:

1. **Describe the room.** Return these from `roomInfo`, with anything else you want in your own list (about 400
   characters of JSON in all):

   | Field | Meaning |
   |---|---|
   | `isPlaying` | `true` once the game is under way |
   | `freeSeats` | how many more people could play now, seats taken over from computer players included |
   | `canWatch` | `true` if someone who joins without a seat can watch |

2. **Accept join links.** `/play/<id>/#KQ7M2X` must join that game: read `location.hash` when the page opens.
3. **Say so** in `game.json`: `"network": { "app": "my-game", "versions": ["1"], "joinLink": true }`.

With free seats the button says **Join**; with none and `canWatch`, **Observe**. Without join links, players are
shown the code to type. Private games are never listed.

Games that use the relay directly can do the same: put the three fields in the room's `info`.

## 7. Which release you get

- A room keeps the library release it was opened with until it closes. Everyone who joins loads that same
  release, so publishing a new one never disturbs a game being played.
- New rooms use the newest release.
- `/net/v1/` is the version of this interface. Within it, things are only added: what this page says keeps
  working. Use only what is written here; anything else in the files may change.

## 8. Testing on your own computer

```sh
cd relay && npm install && npm start &
node tools/preview.mjs path/to/web-build my-game
```

This serves your game, the library and the lobby as the site does: open
<http://localhost:8080/play/my-game/> in two windows, and <http://localhost:8080/lobby/> in a third. Then try what
goes wrong in real life: close the host's window, reload a player's, and stop the relay and start it again.

To test in Node, call `hostGame` and `joinGame` with `relay: 'ws://127.0.0.1:3400/v1/ws'`; import the library
from `net/v1/meetpoint.js` in this repository.

Load the library with `import()` when someone goes online, as in the example, so that your game still opens
for one player if the site's library cannot be reached.

## 9. For the maintainer: changing the library

```sh
cd net
npm test                 # tests net/v1/releases/next
npm run release          # tests, then freezes next as the next number and names it in latest.js
```

- Edit only `releases/next`. A numbered release never changes, because rooms may still be using it.
- `NET_RELEASE=next node tools/preview.mjs ...` plays a game with the unreleased library.
- To go back, name an earlier release in `v1/latest.js`. New rooms use it at once.
- Keep `v1/meetpoint.js` small and stable: caches may hold it for hours.
