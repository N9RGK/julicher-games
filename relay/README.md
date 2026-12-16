# Meetpoint relay

The relay that runs at `games.julicher.net/v1/`, for testing network games on your own computer.
The protocol is described in [../docs/network-games.md](../docs/network-games.md).

```sh
npm install
npm start               # port 3400; PORT=3499 npm start for another
npm test                # starts its own copy on port 3499 and checks every message type
```

Then point your game at `ws://127.0.0.1:3400/v1/ws?app=<app>&ver=<ver>`, or serve your browser build with
`node ../tools/preview.mjs <folder> <id>`, which passes `/v1/` through to it.
