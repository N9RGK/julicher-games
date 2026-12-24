# Games for games.julicher.net

[games.julicher.net](https://games.julicher.net) is a small site for home-made games. Each game gets:

- **downloads** for the platforms it supports (Mac, Windows, Raspberry Pi Pico, RX72N Envision Kit), and
- if it has a browser build, a **Play in your browser** button, with online play through the site's relay.

This repository is how a game gets there. You build and host your release files wherever you like (GitHub
Releases is easiest), then open a pull request that adds one folder: `games/<your-game>/` with a `game.json`
describing the game and a picture. When the pull request is merged, the maintainer fetches the files,
checks them against the checksums you gave, and publishes them.

## Contents

| Path | What it is |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | **Start here:** the steps to submit a game or a new version |
| [docs/game-json.md](docs/game-json.md) | Every field of `game.json` |
| [docs/packaging.md](docs/packaging.md) | What each download must contain (Mac, Windows, Pico, RX72N) |
| [docs/browser-play.md](docs/browser-play.md) | Requirements for the browser build: the page's rules, phones and tablets, caching |
| [docs/networking-library.md](docs/networking-library.md) | **Online play, start here:** the site's networking library, and how to appear in the lobby of all games |
| [docs/site-frame.md](docs/site-frame.md) | The bar every game shares in its menus and lobbies, and its chat |
| [docs/porting.md](docs/porting.md) | **Already on the site?** Joining from the lobby, and moving an existing game to the library |
| [docs/network-games.md](docs/network-games.md) | The relay underneath it, for desktop games and games that want full control |
| [games/](games/) | One folder per game; `games/_template/` to copy |
| [tools/validate.mjs](tools/validate.mjs) | Checks `game.json` files (run before you open a pull request; CI runs it too) |
| [tools/preview.mjs](tools/preview.mjs) | Serves your browser build the way the site does, with the relay, the networking library and the lobby, on your own computer |
| [relay/](relay/) | The relay server itself, to run locally for testing network games |
| [net/](net/) | The networking library, as the site serves it at `/net/` |
| [lobby/](lobby/) | The lobby of all games being played |
| [examples/library-demo/](examples/library-demo/) | A small game that uses the networking library |
| [examples/meetpoint-demo/](examples/meetpoint-demo/) | A tiny JavaScript relay client and a chat page that uses it |

All tools need only [Node.js](https://nodejs.org) 22 or later.

```sh
node tools/validate.mjs                      # check every game folder
node tools/validate.mjs games/my-game --fetch   # also download the files and check their checksums
node tools/preview.mjs path/to/web-build my-game   # http://localhost:8080/play/my-game/
```

## What gets accepted

- Your own original work, or work you have the right to share (say so in `license`). No copies or
  look-alikes of other people's games, characters or names.
- Suitable for everyone: the site is family-friendly.
- Builds that run without installers, accounts, ads, trackers or network access other than the site's relay.
- Free to play. You keep your copyright; you give permission for the site to host and serve your files.

## License

The documentation, tools, relay and examples in this repository are under the MIT License (see
[LICENSE](LICENSE)). Games listed here keep their own licenses, given in each `game.json`.
