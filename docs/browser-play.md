# The browser build

A game with a browser build gets a **Play in your browser** button. Players on any computer, phone or
tablet can play straight away, including online games with players on the downloadable versions.

## Where it lives

The zip you submit is unpacked as is and served at

```
https://games.julicher.net/play/<id>/
```

- `index.html` must be at the top level. It is what players open.
- Use **relative** paths for everything (`game.js`, `assets/level1.png`), never `/` or full URLs, so the
  build works under `/play/<id>/` and in the local preview. The one exception is the site's networking library,
  `/net/v1/meetpoint.js`.
- Everything else the game needs must be in the zip. Nothing may be loaded from other sites: no CDNs, web
  fonts, analytics or ads.
- Keep it reasonable: under 50 MB unpacked, ideally a few MB. People play on phones.

## The page's rules (Content-Security-Policy)

Every page is served with:

```
default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';
connect-src 'self' ws: wss:; img-src 'self' data: blob:
```

What that means for you:

| Allowed | Not allowed |
|---|---|
| Scripts from your own files and inline `<script>` | `eval()`, `new Function()`, scripts from other sites |
| WebAssembly | |
| Inline styles and `<style>` | Fonts, styles or images from other sites |
| `fetch` of your own files (same origin) | `fetch` to any other site |
| WebSockets to the relay (`/v1/ws`) | |
| Images from your files, `data:` and `blob:` URLs | Workers from `blob:` URLs (load workers from a file) |
| Web Audio | `<audio>`/`<video>` from `blob:` (play sound through Web Audio, or from files) |

**Emscripten:** link with `-sDYNAMIC_EXECUTION=0` if anything complains about `eval`, and
`-sENVIRONMENT=web`. **Godot, Unity and similar engines:** export as a plain web build, without
threads/SharedArrayBuffer (the site does not send the cross-origin isolation headers threads need), and test
with `tools/preview.mjs`, which serves the same headers.

## Caching

The site is behind Cloudflare, which keeps JavaScript files for up to four hours whatever the server says.
If a player gets your new `.wasm` with last week's `.js`, the game will not start. So:

- **Give each build's JS and WASM a unique address**, either by putting a build hash in the file names
  (`game.3f9a1c.js`) or by loading them with a query string (`game.js?v=3f9a1c`, and for Emscripten a
  `Module.locateFile` that adds the same `?v=` to the `.wasm`).
- `index.html` itself is never cached, so it can always name the current files.
- Show a clear message if loading fails ("Could not load: reload the page"), not an endless spinner.

## Screens of every size

- Fill the browser window and follow it as it changes size and orientation. Don't assume a size.
- On high-resolution screens don't render more pixels than you need: a tablet's full resolution can be
  5 million pixels or more, and drawing all of them in software makes the game crawl. Cap your
  framebuffer (1920x1080 is plenty) and let the browser scale it.
- Set `<meta name="viewport" content="width=device-width, initial-scale=1">`. Disable page zoom and
  scrolling on the game canvas (`touch-action: none`).

## Touch

Many players will be on a phone or tablet with no keyboard or mouse:

- **Every action must work by touch.** On-screen buttons for anything a key does, big enough for a finger
  (at least 44 CSS pixels).
- **Text entry (player names, chat):** iPhones and iPads show the keyboard only when a text field is
  focused **inside the handler of the user's tap**: call `input.focus()` directly in the `touchend` (or
  `click`) handler. Focusing it later, from a timer, a game loop or after an `await`, puts the cursor in the
  field without a keyboard. Use a real `<input>` element placed over the game, and copy its text into the
  game.
- **SDL3 builds:** SDL's web backend, when it fills the window, hides every other element in `<body>`. If
  you add your own HTML on top (a name box, a loading message), re-append it to `<body>` after SDL starts.
- Sound may only start after the first tap or key press (browser autoplay rules). Resume your
  `AudioContext` on the first input.
- Test on a real phone or tablet, in Safari as well as Chrome. Desktop "device mode" does not show these
  problems.

## Online play

Use the site's [networking library](networking-library.md), and accept join links (`/play/<id>/#CODE`) so that
players can come straight from the lobby.

Without the library: the page is on the same address as the relay, so connect to

```js
const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/v1/ws?app=<app>&ver=<ver>`);
```

See [network-games.md](network-games.md). Browser players and download players meet in the same rooms as
long as they use the same `app` and `ver`.

## Previewing locally

```sh
cd relay && npm install && npm start &                 # optional: the relay, for online play
node tools/preview.mjs path/to/build my-game           # http://localhost:8080/play/my-game/
```

`preview.mjs` serves the folder with the site's headers and passes `/v1/` to the relay on port 3400. To
try it on a phone, run it with `HOST=0.0.0.0` and open `http://<your computer's address>:8080/play/my-game/`
(phones need the computer on the same Wi-Fi network).

## Leaving the game

Add a way back to the game list if you can: a link to `../../` (the site's front page).
