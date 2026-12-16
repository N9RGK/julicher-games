# Meetpoint demo

`meetpoint.js` is a complete relay client (about 80 lines, no dependencies). `index.html` is a chat page
that hosts, lists and joins rooms with it.

Try it locally:

```sh
cd relay && npm install && npm start            # the relay, port 3400
node tools/preview.mjs examples/meetpoint-demo demo   # in another terminal
```

Open <http://localhost:8080/play/demo/> in two windows: host in one, join from the other, and chat.

`test.mjs` drives two clients through the same steps from Node:

```sh
node examples/meetpoint-demo/test.mjs           # against ws://127.0.0.1:3400 (start the relay first)
```
