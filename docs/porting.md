# Moving an existing game over

For games already on the site that talk to the relay directly. **Nothing breaks if you do nothing:** the relay
and its protocol ([network-games.md](network-games.md)) stay as they are.

There are two separate steps. The first is small and worth doing for every game.

| Step | What players get | Work |
|---|---|---|
| **1. Join from the lobby** | A Join or Observe button for your games in the [lobby of all games](networking-library.md#6-the-lobby) | An hour or so |
| **2. The networking library** | Reconnecting, a new host when one leaves, no lost orders, and later improvements without a release from you | Depends on the game: read "Is it worth it?" first |

## Step 1: join from the lobby

1. **Accept links.** `/play/<id>/#KQ7M2X` opens that game. Read `location.hash` once when the page opens, check that
   it is six letters or digits, and do what typing the code does. If the game is gone, show your usual menu with a
   message.
2. **Describe your rooms.** Put these in the room's `info`, in `host` and in every `info` message:
   `isPlaying` (true or false), `freeSeats` (how many more people could play now) and `canWatch` (true if you have
   spectators). Without them the lobby works the free seats out from `max` and the players connected.
3. **Say so in `game.json`:** `"network": { "app": "...", "versions": ["..."], "joinLink": true }`. Set it in the same
   pull request as the build that accepts links, not before.

Your protocol version stays the same: old and new builds can still play together.

**Try it:** run the relay and `tools/preview.mjs` as in [networking-library.md](networking-library.md#8-testing-on-your-own-computer),
host a public game in one window and join from <http://localhost:8080/lobby/> in another.

Until a game does this, the lobby still lists it, with a button that opens the game and the code to type.

## Step 2: the networking library

### Is it worth it?

| Your game | Advice |
|---|---|
| Browser game, and any player's copy could run the game | Yes |
| Browser game that ends when its host leaves | Yes, in two stages (below) |
| One particular person must stay in charge, such as a game master | Not yet: the library moves hosting to someone else when the host drops. Do step 1 only. |
| Has desktop downloads that play online with the browser version | Not yet: the library runs in browsers only, and players on different protocols cannot meet |

### What replaces what

| With the relay | With the library |
|---|---|
| open a WebSocket, `host`, `join`, `list` | `hostGame`, `joinGame`, `listGames` |
| your own hello message | gone: `playerArrived(player)` |
| `peers`, `join`, `leave`, peer numbers | `session.players`, `playerArrived`, `playerLeft`, and an `id` that survives a reconnect |
| a message to the host | `session.sendOrder(order)`, then `orderArrived(order, player)` on the host |
| a frame to 255 | `session.publishUpdate(update)`, then `updateArrived(update)` |
| the first full copy for a newcomer | `state()` and `stateArrived(state)`: the library sends it when needed |
| a frame to one player | `session.sendMessage(playerId, message)`, then `messageArrived(message)` |
| `kick`, `give`, `info` | `removePlayer`, `passHostTo`, `roomInfo()` |
| `owner` | `hostChanged(isHost)` |
| heartbeats, `quiet`, ledger `game`, retry loops | gone: the library does them |

### In this order

1. Put everything that sends or receives behind one file, if it is not already.
2. **Key players by `player.id`**, not by peer number, everywhere in your rules.
3. Write `state()` and `stateArrived()`. The state must be **everything** another copy needs to carry on as host,
   hidden counters and random number seeds included.
4. Turn guest messages into orders and host broadcasts into updates.
5. Handle `hostChanged`: start your clock when it says true; stop it and drop unapplied orders when it says false.
6. Delete your reconnecting code.
7. **Change your protocol version**: old builds cannot talk to the new ones.
8. Test the four things in [section 8](networking-library.md#8-testing-on-your-own-computer): the host leaves, a player
   reloads, the relay restarts, and a tab is hidden.

**If your state is not complete yet**, a new host cannot carry on. Until it is, call `session.leave()` and end the
game when `hostChanged(true)` arrives on a player who did not open the room. That is no worse than ending when the
host leaves, and you can improve it later without touching the rest.

### Bundlers and engines

- **esbuild, Vite, webpack, TypeScript:** the library must stay out of your bundle. Keep its address in a variable so
  the tool leaves the import alone: `const LIBRARY = '/net/v1/meetpoint.js'; const net = await import(LIBRARY);`
  (Vite also wants `import(/* @vite-ignore */ LIBRARY)`.)
- **Emscripten, Godot and other engines:** the site forbids `eval`, so load the library from your page's own script
  and let the game call functions you define there. In Godot that is the custom HTML shell, with
  `JavaScriptBridge.get_interface` and `create_callback`. This route has not been tried yet: please report what you find.

## Story Table

**Do step 1. Leave step 2 alone:** a table belongs to its Game Master, and the game already takes a table back safely
after a dropped connection.

This change was built and tried against commit `e03e8fa` with a local relay: a table hosted in one window was joined from the
lobby in another, and the game's own tests pass. A full or closed table opens in Watch.

```diff
diff --git a/src/main.ts b/src/main.ts
--- a/src/main.ts
+++ b/src/main.ts
@@ -1040,4 +1040,15 @@ function watchTable(target: Target) {
 clearTimeout((window as any).__loadFail);
 // The testkit (robots for system testing) gets the app's own screens, so robots join and host like people do.
 const robotTookOver = TK.boot({ heroes, saveHero, kidTable: (hero, target) => kidTable(hero, target), gmTable: o => gmTable({ rules: DEFAULT_RULES, ...o, shared: o.shared ?? true }), lobbyScreen });
-if (!robotTookOver) lobbyScreen();
+/** The site's lobby and shared links open a table by its code: /play/story-table/#KQ7M2X */
+async function openLinkedTable(code: string) {
+  history.replaceState(null, '', location.pathname);
+  const lobby = new Lobby();
+  const room = await lobby.rooms().then(rs => rs.find(r => r.code === code)).catch(() => undefined);
+  lobby.close();
+  const info: Partial<TableInfo> = room?.info || {};
+  const target: Target = { code, table: room?.name ?? 'table ' + code, tid: info.tid, rules: info.rules ? checkRules(info.rules) : undefined };
+  if (info.freeSeats === 0) watchTable(target); else heroPicker(target);
+}
+const linkedCode = location.hash.slice(1).toUpperCase();
+if (!robotTookOver) { if (/^[A-Z0-9]{6}$/.test(linkedCode)) openLinkedTable(linkedCode); else lobbyScreen(); }
diff --git a/src/net/session.ts b/src/net/session.ts
--- a/src/net/session.ts
+++ b/src/net/session.ts
@@ -44,7 +44,8 @@ class Emitter {
   protected emit(t: string, ...a: any[]) { for (const f of this.h[t] || []) f(...a); }
 }
 
-export interface TableInfo { tid: string; gm: string; heroes: number; status: 'gathering' | 'playing'; rules?: TableRules; closed?: boolean; }
+export interface TableInfo { tid: string; gm: string; heroes: number; status: 'gathering' | 'playing'; rules?: TableRules; closed?: boolean;
+  isPlaying: boolean; freeSeats: number; canWatch: boolean; }
 
 // The GM says "still here" every 2 seconds, from a worker clock (background tabs don't slow it down), and
 // asks the relay to move the room to a kid if the GM goes quiet for QUIET_MS (a frozen or sleeping tab):
@@ -173,7 +174,9 @@ export class GmSession extends Emitter {
   private reconnects = 0;
 
   private info(): TableInfo {
-    return { tid: this.tid, gm: this.opts.gm.slice(0, 16), heroes: [...this.party.values()].filter(m => m.online).length, status: this.status, rules: this.rules, ...(this.open ? {} : { closed: true }) };
+    const heroes = [...this.party.values()].filter(m => m.online).length;
+    return { isPlaying: this.status === 'playing', freeSeats: this.open ? Math.max(0, this.opts.max - heroes) : 0, canWatch: true,
+      tid: this.tid, gm: this.opts.gm.slice(0, 16), heroes, status: this.status, rules: this.rules, ...(this.open ? {} : { closed: true }) };
   }
 
   private onData(from: number, bytes: Uint8Array) {
```

Then add `"joinLink": true` to `network` in `game.json`.

## Isle Raiders

**Step 1** is this change, made against commit `ab99ebf`. The project loads and its checks pass with it in Godot 4.7.1.
It has **not** been tried in a web build, so try it there before releasing.

```diff
diff --git a/ui/menu.gd b/ui/menu.gd
--- a/ui/menu.gd
+++ b/ui/menu.gd
@@ -80,6 +80,7 @@ func _ready() -> void:
 	stack.add_child(_online)
 	# So a family can check at a glance that everyone is on the same one.
 	stack.add_child(UiKit.label("Version %s" % Meetpoint._config().release, 17, Color(Palette.INK, 0.65)))
+	_join_linked_game.call_deferred()
 
 
 func say(text: String) -> void:
@@ -132,6 +133,28 @@ static func save_color(index: int) -> void:
 	f.save("user://player.cfg")
 
 
+## The site's lobby and shared links open a game by its code: /play/isle-raiders/#KQ7M2X
+## Only the first menu follows the link, so leaving that game does not lead straight back in.
+static var _link_followed := false
+
+
+static func _linked_code() -> String:
+	if _link_followed or not OS.has_feature("web"):
+		return ""
+	_link_followed = true
+	var loc := JavaScriptBridge.get_interface("location")
+	var code := str(loc.hash).trim_prefix("#").to_upper() if loc != null else ""
+	return code if code.length() == 6 else ""
+
+
+func _join_linked_game() -> void:
+	var code := _linked_code()
+	if code == "":
+		return
+	_open_online()
+	_net.opened.connect(func() -> void: _join(code), CONNECT_DEFERRED)
+
+
 func _open_online() -> void:
 	_colors.visible = false  # makes room for the list of games
 	_online.visible = true
```

Then add `"joinLink": true` to `network` where `tools/site_entry.sh` writes `game.json`. The free seats need nothing: the
lobby works them out from the room's size.

**Step 2** suits the game, with these points to plan for:

- `sim.players` is keyed by peer number; it needs to be keyed by the player's id.
- `FULL` and `META` become the state, `SNAP` and `EVENTS` one update, `CMD` an order and `NOTICE` a `sendMessage`.
- `CoreCodec` packs what is seen, not all of `CoreSim`. For another player to carry on as host the state must hold the
  whole simulation. Until then, end the game on `hostChanged(true)`, as it does today when the host leaves.
- The library has to be reached through `tools/shell.html` (see "Bundlers and engines").
