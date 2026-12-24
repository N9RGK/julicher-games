# game.json

Each game's folder holds `game.json` and its picture:

```
games/moon-miner/
    game.json
    moon-miner.png
```

## Example

```json
{
  "id": "moon-miner",
  "name": "Moon Miner",
  "blurb": "Dig for ice under the lunar dust before your air runs out. One player, or up to four online.",
  "image": "moon-miner.png",
  "authors": ["Ada Example"],
  "contact": "github:ada-example",
  "source": "https://github.com/ada-example/moon-miner",
  "license": "MIT",
  "release": {
    "version": "1.2.0",
    "notes": "Four players online. New ice caves.",
    "files": [
      { "platform": "mac", "url": "https://github.com/ada-example/moon-miner/releases/download/v1.2.0/Moon-Miner-mac.zip",
        "size": 3145728, "sha256": "4f1c…64 hex digits…" },
      { "platform": "win", "url": "https://github.com/ada-example/moon-miner/releases/download/v1.2.0/Moon-Miner-windows.zip",
        "size": 2621440, "sha256": "9a0e…" }
    ]
  },
  "play": {
    "url": "https://github.com/ada-example/moon-miner/releases/download/v1.2.0/Moon-Miner-web.zip",
    "size": 1887436, "sha256": "c31d…"
  },
  "network": { "app": "moon-miner", "versions": ["2"] }
}
```

## Fields

| Field | Required | Rules |
|---|---|---|
| `id` | yes | Same as the folder name. `a-z`, `0-9` and `-`, 3 to 32 characters. Permanent: it is the game's address on the site (`/play/<id>/`, `#<id>`). |
| `name` | yes | Shown as the heading. Up to 40 characters. |
| `blurb` | yes | One or two plain sentences about the game, up to 400 characters. No HTML or Markdown. |
| `image` | yes | File name of the picture in this folder: PNG or JPEG, 16:9, at least 1280x720, under 1 MB. It is shown at 360x203 and scaled to the screen width on phones. |
| `authors` | yes | List of names, as you want them shown. |
| `contact` | yes | How to reach you about the game: `github:<user>` or an email address. Not shown on the site. |
| `source` | no | Link to the game's source code, if public. |
| `license` | yes | The game's license (an SPDX id such as `MIT`, `GPL-3.0-only`, `CC-BY-4.0`) or `All rights reserved`. |
| `release` | one of `release` or `play` | The downloadable version (below). |
| `play` | one of `release` or `play` | The browser build (below). |
| `network` | if it plays online | `app`: the app id your game gives the relay (normally the same as `id`); `versions`: the protocol versions this release speaks; `joinLink`: `true` if `/play/<id>/#CODE` joins that game, which gives it a button in the [lobby](networking-library.md#6-the-lobby). |

### release

| Field | Rules |
|---|---|
| `version` | `A-Z a-z 0-9 . _ -`, up to 32 characters, never used before for this game. Dates (`2027.01.15`) or `1.2.0` both work. |
| `notes` | What changed, one or two sentences, up to 300 characters. |
| `files` | One entry per platform, each platform at most once. |
| `files[].platform` | `mac`, `win`, `pico` or `rx72n` (see [packaging.md](packaging.md)). Ask in an issue if you need another. |
| `files[].url` | A permanent `https://` address of the file. `mac` and `win` files are `.zip`; `pico` is `.uf2`; `rx72n` is `.mot`. |
| `files[].size` | Size in bytes. |
| `files[].sha256` | SHA-256 of the file, 64 lower-case hex digits. |

Files are limited to 100 MB each.

### play

| Field | Rules |
|---|---|
| `url` | A permanent `https://` address of a `.zip` holding the browser build, with `index.html` at the top level of the zip (not inside a folder). |
| `size`, `sha256` | As for release files. |

The unpacked build may be up to 50 MB. See [browser-play.md](browser-play.md).
