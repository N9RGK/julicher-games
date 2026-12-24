# Submitting a game

## A new game

1. **Build your release files.** Follow [docs/packaging.md](docs/packaging.md) for each platform you
   support. Include a "How to play" text file in every download.
2. **Build the browser version** (optional, recommended). Follow [docs/browser-play.md](docs/browser-play.md),
   test it with `node tools/preview.mjs <folder> <id>`, including on a phone or tablet, then zip the
   folder so that `index.html` is at the top of the zip.
3. **Online play** (optional). In a browser game, use the site's networking library:
   [docs/networking-library.md](docs/networking-library.md). Load it from the site; don't put a copy in your zip.
   Desktop games use the relay directly: [docs/network-games.md](docs/network-games.md). Test against your own copy of the relay (`relay/`), not
   the live site.
4. **Publish the files** somewhere with a permanent HTTPS address: a GitHub Release is ideal. Each file's
   address must keep serving the same bytes for good (never re-upload a different file under the same
   name and version).
5. **Fork this repository** and copy `games/_template/` to `games/<id>/`. The `<id>` is your game's
   permanent name on the site: lower case letters, digits and dashes, 3 to 32 characters, such as
   `moon-miner`.
6. **Fill in `game.json`** ([docs/game-json.md](docs/game-json.md)): name, blurb, picture, the release
   files with their SHA-256 checksums, the browser zip, and the network app id if it plays online.
   Checksums:

   ```sh
   shasum -a 256 My-Game-mac.zip          # Mac or Linux
   certutil -hashfile My-Game-windows.zip SHA256    # Windows
   ```

7. **Add the picture**: a screenshot, 16:9, at least 1280x720, PNG or JPEG, under 1 MB.
8. **Check it:**

   ```sh
   node tools/validate.mjs games/<id> --fetch
   ```

   This checks every field, downloads every file, and confirms the sizes and checksums.
9. **Open a pull request.** Say which platforms you tested on. CI runs the validator again.

After it is merged, the maintainer publishes it (usually within a few days) and the game appears on the site.

## A new version

Edit `games/<id>/game.json`: change `release.version` (it must be new: a version is published only once),
update `notes`, `files` and their checksums, and `play` if the browser build changed. Open a pull request.
The site shows the newest version first and keeps a few earlier ones.

Updates to the networking library need nothing from you. If your own rules or messages changed, change the `ver` your game sends to the relay and add it to
`network.versions` (see [docs/networking-library.md](docs/networking-library.md)).

## Removing a game

Open a pull request that deletes the folder, or an issue asking for it to be removed.

## For the maintainer

```sh
node tools/validate.mjs games/<id> --fetch                 # recheck after merging
node tools/fetch.mjs games/<id>                            # download into staging/<id>/<version>/, verify,
                                                           # unpack the browser build, print the publish commands
```

`fetch.mjs` prints the `publish.mjs` commands for the site (add the catalog entry first if the game is new,
then `add`, `play`, `prune` and `push`).
