# Library demo

A counter that everyone in the room can add to, using the site's networking library
([docs/networking-library.md](../../docs/networking-library.md)).

```sh
cd relay && npm install && npm start                          # the relay, port 3400
node tools/preview.mjs examples/library-demo library-demo     # in another terminal
```

Open <http://localhost:8080/play/library-demo/> in two windows, and the lobby at <http://localhost:8080/lobby/>.
