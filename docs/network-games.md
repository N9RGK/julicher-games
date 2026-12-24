# Network games: the Meetpoint relay

> **Making a browser game?** Use the [networking library](networking-library.md) instead. It does what this page
> leaves to you (reconnecting, a new host, lost messages) and is kept up to date by the site. This page is for
> desktop games and for games that want full control of the relay. To move an existing game over, or only to give
> it a Join button in the lobby, see [porting.md](porting.md).

games.julicher.net runs **Meetpoint**, a small relay that lets players of the same game find each other and
exchange messages. It is not a game server: it never looks inside your game's data. Your game decides what
the messages mean, who is in charge, and how the game is kept in step.

What it gives you:

- **Rooms.** One player hosts a room. Others see it in a list, or join with a six-letter code.
- **A relay.** Every player opens one WebSocket. Binary messages are passed between the players of a room,
  each stamped with who sent it.
- **Separation by game and protocol version.** Rooms of your game, at your protocol version, are the only
  ones your players ever see.

What it does not give you: accounts, saving, matchmaking by skill, reconnecting after a dropped connection,
or discovery on a local network (do that yourself if you want it; Iron Hills uses UDP broadcast on the LAN
and the relay over the internet).

The reference implementation is in [`relay/server.mjs`](../relay/server.mjs). It is the same code that runs
on the site, so you can test against your own copy.

## 1. Connecting

| From | URL |
|---|---|
| A browser game served by games.julicher.net | `wss://games.julicher.net/v1/ws?app=<app>&ver=<ver>`. Build it from the page's own address (below), so the same build also works on your local preview. |
| A desktop or console game | `wss://games.julicher.net/v1/ws?app=<app>&ver=<ver>` (TLS, port 443). |
| Your own local copy (testing) | `ws://127.0.0.1:3400/v1/ws?app=<app>&ver=<ver>`, or through the preview server: `ws://localhost:8080/v1/ws?...` |

In a browser:

```js
const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
const ws = new WebSocket(`${proto}//${location.host}/v1/ws?app=my-game&ver=1`);
ws.binaryType = 'arraybuffer';
```

The site's Content-Security-Policy allows WebSockets to any host, but `fetch`/XHR only to the page's own
origin, so use the WebSocket (or the same-origin HTTP list below) for everything.

Desktop clients need a WebSocket library (for example libwebsockets, IXWebSocket, websocketpp, Python
`websockets`, Go `nhooyr.io/websocket`, Rust `tungstenite`). Use TLS (`wss://`, port 443).
Plain `ws://games.julicher.net:80/v1/ws` also works today, which helps on systems without TLS, but it is not
guaranteed to stay available. No `Origin` header or authentication is needed.

**Parameters**

- `app`: your game's network id, 3 to 32 characters of `a-z 0-9 -`. Use your game's id from `game.json`
  and declare it there (`network.app`). Two games must never share an app id.
- `ver`: your protocol version, 1 to 16 characters of `A-Z a-z 0-9 . -`. **Change it whenever your
  messages or rules change** in a way old builds would not understand. Players on different versions never
  see each other's rooms, so an old download can't join a new game and fall out of step. Use something like
  `dev` while developing, so test rooms never appear to real players.

A bad `app` or `ver` gets `400 Bad Request` and no WebSocket.

## 2. Messages

Over the WebSocket, **text frames are JSON control messages** and **binary frames are game data**.

### Control messages you send

| Message | Who | What it does |
|---|---|---|
| `{"t":"list"}` | anyone | Asks for the open rooms. Reply: `rooms`. |
| `{"t":"host","name":"BOB'S GAME","max":8,"public":true,"info":{...},"game":{"id":"...","key":"..."},"quiet":8000}` | anyone | Opens a room with you as host (peer 0). `name` up to 32 characters; `max` players 2 to 32 (default 8); `public:false` hides it from the list so only the code finds it; `info` is any JSON object up to 512 bytes, shown in the list; `game` (optional) names the game in the relay's ledger, so it can be found again after everyone drops (section 3); `quiet` (optional, ms, at least 3000) lets the room move to another player if the host goes silent (section 3). Reply: `hosted`, or `error` with `taken` or `game-live`. If you were in a room you leave it first. |
| `{"t":"join","room":"<room id>","name":"ALICE"}` or `{"t":"join","code":"KQ7M2X","name":"ALICE"}` | anyone | Joins by room id (from the list) or by code (case-insensitive). Reply: `welcome`, or `error` (`away`: the game behind that code has lost all its players for now; try again shortly). |
| `{"t":"find","game":{"id":"...","key":"..."}}` | anyone | Asks the ledger about a game. Reply: `found`. |
| `{"t":"info","info":{...}}` | host | Replaces the room's info. Everyone in the room gets it; the list shows it. |
| `{"t":"lock","locked":true}` | host | Locks the room (game under way): it leaves the game's own list (the site's lobby shows it as closed) and nobody else can join. `"locked":false` opens it again. |
| `{"t":"kick","id":3}` | host | Removes a player; they get `closed` with `why:"kicked"`. |
| `{"t":"give","id":2}` | host | Makes that player the room's host. Everyone gets `owner` with `why:"given"`; you stay in the room as a player. |
| `{"t":"leave"}` | anyone | Leaves the room. If the host leaves, the player with the lowest id still there becomes host (`owner`, `why:"left"`). The room closes when its last player leaves. |
| `{"t":"ping","ts":123}` | anyone | Reply: `{"t":"pong","ts":123}` (`ts` is optional and comes back as sent: use it to time the round trip). The server keeps the connection alive itself. |
| `{"t":"tm",...}` | anyone | Optional telemetry: how your machine and link are doing (below). No reply. |

### Control messages you receive

| Message | When |
|---|---|
| `{"t":"rooms","rooms":[{"room","code","name","players","max","info","age"}]}` | Reply to `list`. `code` is present only for public rooms; `age` is seconds since the room opened. Locked rooms are not listed. At most 200 rooms. |
| `{"t":"hosted","room","code","you":0}` | Your room is open. Show the code so friends can type it. |
| `{"t":"welcome","you","host","room","code","peers":[{"id","name"}],"info"}` | You joined. `you` is your peer id (1 to 254); `host` is the current host's peer id; `peers` lists who was already there, host included. |
| `{"t":"join","id","name"}` | Someone joined your room. |
| `{"t":"leave","id"}` | Someone left (or was kicked, or their connection dropped). |
| `{"t":"info","info"}` | The host changed the room's info. |
| `{"t":"owner","id","was","why"}` | The room has a new host, `id`, who may now send the host's messages. `why`: `"left"` (the host left; sent before their `leave`), `"given"`, or `"quiet"` (the host is still in the room but went silent). |
| `{"t":"perf","scores":[{"id","score"}]}` | To the host, every few seconds, once players send telemetry: how fit each player's machine and link are to host, lower being better. A game can use it to `give` the room to a better host. |
| `{"t":"found","state","room","code","players"}` | Reply to `find`. `state`: `"live"` (a room is open: join it by `room` or `code`), `"away"` (all its players dropped a moment ago; the first to `host` it again gets its old `code`), or `"none"`. |
| `{"t":"closed","why"}` | You are no longer in a room. `why`: `"kicked"`, `"idle"`, `"too old"`. |
| `{"t":"error","code"}` | Something you asked for failed (codes below). Your connection stays open. |

Error codes: `bad-request` (malformed or too big), `no-room` (no such room for this app and version),
`away` (see `join`), `full`, `locked`, `not-host` (a host-only message from a non-host), `too-many-rooms` (the
relay is full), `too-fast` (rate limit; the message was dropped), `taken` (that game id belongs to
another key), `game-live` (that game already has an open room; the error carries its `room` id and its `join`
code, so join it instead).

### Game data (binary frames)

```
byte 0     to:   the peer id to deliver to, or 255 for everyone else in the room
byte 1     from: filled in by the server with the sender's peer id (whatever you put there is replaced)
byte 2...  your payload, up to 2 MB
```

- Peer ids are 0 (the player who opened the room) and 1 to 254 for joiners, in the order they joined. After
  254 the numbers start again, skipping those in use. The host can change (`owner`), so don't assume the host is 0.
- A frame to 255 goes to every other player in the room; a frame to a peer id goes to that peer only, if
  they are still there (otherwise it is dropped silently).
- Because the server writes `from`, a player can't pretend to be someone else. It can still send you
  anything, so check what you receive.
- Frames between any two peers arrive in the order they were sent (one WebSocket each, TCP underneath).
  Frames from different senders have no ordering between them.
- Nothing is stored: a frame sent to a peer who isn't connected is lost.

## 3. A room's life

1. The host connects and sends `host`. The room appears in `list` (if public) for the same `app` and `ver`.
2. Players `join` (from the list, or by code). Everyone already there gets `join`; the newcomer gets
   `welcome` with the list of peers.
3. When the game starts, the host sends `lock`, so the room leaves the list and can't be joined half-way
   through. (Lock again, or don't, if your game takes players mid-game.)
4. Play: binary frames.
5. If the host leaves or drops, the player with the lowest id becomes host (`owner`). The room closes when its
   last player leaves, after 10 minutes with no messages if locked (30 if not), or after 12 hours.

**A host who goes quiet.** A connection can look healthy while the game behind it has stopped: a browser tab in
the background still answers the relay's pings. If your host always sends something (a heartbeat every second or
two), give `quiet` with `host`. When the host then sends nothing for that long while another player is still
sending, that player becomes host (`owner`, `why:"quiet"`) and the old one stays in the room as a player. If
nobody is awake the room stays as it is, and a player who comes back with the game's `id` and `key` may `host` it
again; those left in the old room get `closed` with `why:"replaced"`.

**Getting a game back after everyone drops.** If all the players lose their connections at once (the relay's
own internet link dropping, say), the room closes. A game that sent `game` with `host` is kept in the relay's
ledger for 3 minutes after its last activity: no game state, only that it exists, its join code and its
players. Joining its code meanwhile answers `away`. The first player to `host` it again, with the same
`game` id and key, gets the old join code back, so everyone else's join by code works again; anyone else who
tries to host it gets `game-live`, with the room to join instead. Make `id` unique to the game and `key` a
random secret that only its players know (your game's own sync is a good place to share it).

**Telemetry.** A game may send `{"t":"tm",...}` every few seconds (at most one every 2 seconds is kept) with
any of: `sim` and `draw` (`[p50, p95]` milliseconds for a game step and a picture), `fps`, `rtt` (your own
measured round trip, ms), `q` (bytes waiting to be sent), `up`, `down`, `lan` (bytes per second), `rc`
(reconnects), `host` (true if you host), `plat`, `build` and `turn`. The relay keeps it for 30 days to
show how games and links perform, with each player's name but never an address (a player's network is kept
only as a salted hash). It also uses the latest report to score who should host (`perf`).

## 4. Limits

| Limit | Value |
|---|---|
| Players per room | 32 (and peer ids only go to 254 over a room's life) |
| Binary frame | 2 MB |
| Control message | 8 KB; room `info` 512 bytes of JSON |
| Rate | 200 messages a second per connection, bursts up to 600. Over that, messages are dropped and you get one `too-fast` error. |
| Rooms open at once | 2000 for the whole relay; no limit per address |
| Room lifetime | 12 hours; idle rooms close after 10 minutes (locked) or 30 minutes (open) |
| Connections | Dead connections are found by WebSocket ping every 10 seconds (two missed pings in a row and the connection is closed, so within about 30 seconds). Browsers and good libraries answer automatically. |
| Ledger | A game named with `game` is remembered for 3 minutes after its last message |

Send at most a few dozen messages a second per player. Batch small updates into one frame per tick.

## 5. Designing the game's protocol

The relay only moves bytes. Some patterns that work:

- **Host is in charge.** Peer 0 runs the real game; others send their inputs to 0 and show what the host
  sends back. Simple and cheat-resistant. The host's connection carries the most traffic.
- **Lockstep / deterministic.** Everyone runs the same simulation from the same inputs and random seed
  (Iron Hills does this for each shot). Very little traffic, but every machine must compute exactly the
  same results: avoid uninitialised memory, reading the clock, and floating point that differs between
  builds. Have the host send a full snapshot now and then (Iron Hills sends one at the start of every turn),
  so any drift is corrected.
- **Put a type byte first** in your payload, and a version number in your first hello message, even though
  `ver` already separates protocols.
- **Expect anything.** A frame may be short, garbled or hostile. Check lengths and ranges before using them.
- **Handle `leave` and `closed`.** Players drop out; hand their part to the computer, or end the game cleanly.
- **Mind the order of events.** A joiner may send its hello before the host's code has noticed `join`
  arrive. Buffer frames from peers you haven't set up yet rather than dropping them.
- **Don't hammer.** Aim (say) 10 to 30 updates a second, and send snapshots only when needed.

## 6. Listing rooms over HTTP

`GET /v1/apps/<app>/<ver>/rooms` returns the same array as `rooms`, as JSON (`Cache-Control: no-store`,
`Access-Control-Allow-Origin: *`). Handy for showing a lobby before opening a WebSocket.
`GET /v1/rooms` returns every game's public rooms, each with its `app`, `ver` and `locked` as well; rooms under way
and locked are included. The site's [lobby](networking-library.md#6-the-lobby) shows them.
`GET /v1/health` returns `ok`.

## 7. Testing

Run your own relay and the site preview (see the main README):

```sh
cd relay && npm install && npm start        # the relay on port 3400
node tools/preview.mjs path/to/web-build my-game   # http://localhost:8080/play/my-game/, relay at /v1/
```

- Point desktop builds at `ws://127.0.0.1:3400/v1/ws` (make the relay address a setting or an environment
  variable in your game).
- `cd relay && npm test` exercises every message type against a local copy.
- Test with two or more instances, including one in a browser if you have a browser build.
- **Don't run automated tests or bots against games.julicher.net.** Real people play there; an automated
  "join the first room" test can walk into their game. Use a local relay, or at least `ver=dev`.

## 8. A small client in JavaScript

[`examples/meetpoint-demo/meetpoint.js`](../examples/meetpoint-demo/meetpoint.js) is a complete client in
about 80 lines (browser, or Node 22 and later). The demo page next to it hosts, lists, joins and chats.

```js
import { Meetpoint } from './meetpoint.js';
const mp = new Meetpoint({ app: 'my-game', ver: '1' });     // URL from the page's address by default
await mp.connect();
mp.on('join', m => console.log(`${m.name} joined as ${m.id}`));
mp.on('data', (from, bytes) => console.log(`from ${from}:`, bytes));
const { code } = await mp.host({ name: "BOB'S GAME", max: 4 });
mp.send(255, new Uint8Array([1, 2, 3]));                   // to everyone else
```

## 9. Declaring it

In your `game.json`:

```json
"network": { "app": "my-game", "versions": ["3"] }
```

`app` must match the `app=` you connect with, and is normally your game's id. `versions` lists the protocol
versions the release speaks, for the record (the relay accepts any version string).
