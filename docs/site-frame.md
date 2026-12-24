# The site frame

Every game on games.julicher.net lives in the site's frame: a bar above it with **← All games**, and below it a chat for
the people in the same online game. **Your game does nothing for this**, and should have no site menu or site chat of its own.

The site serves its own page at `/play/<id>/`, with your `index.html` in an iframe between the bar and the chat.
`tools/preview.mjs` does the same, so what you see there is what players get.

## What your game sees

- Its window is the space between the bar and the chat. The size changes when the chat opens or closes, so fit your
  canvas to the window whenever it changes.
- Join links work: your page gets the same `#CODE` and `?query`. If your game changes them, the address bar follows.
- `localStorage`, `sessionStorage` and relative addresses work as for any page. Your page is served as `the-game.html`, so
  your build must not have a file of that name.
- `document.documentElement.requestFullscreen()` keeps the bar and the chat on the screen. Any other element fills it alone.
- Keys typed into a message never reach your game. A press on the game gives it the keyboard again.
- A link out of `/play/<id>/` opens in the whole tab.

## The chat

- It follows the relay ([network-games.md](network-games.md)): a player who hosts or joins a room is in the chat of
  that room until they leave it. A game that is not online has no chat.
- Everyone with the room's join code is in the same chat: friends in a private game, anyone at all in an open one.
- The name shown is the `name` your game sends with `join`. For a host it is the start of the room's name: the host of
  `ANN'S GAME` chats as `ANN`.
- It shows the two newest messages, with a box to type in on the row below; **Chat** unfolds the earlier messages upwards.
- Nothing is stored. Someone who arrives later sees what is said from then on.
- A player can hide another player's messages for the rest of the game.
- Players of your downloadable version are not in it.

## For the maintainer

| File | Runs |
|---|---|
| `frame/put-in-frame.mjs` | when a game is published or previewed: makes the two pages from the game's `index.html` |
| `frame/v2/around.html`, `around.js` | the page around the game |
| `frame/v2/frame.js` | the bar and the chat |
| `frame/v2/inside.js` | in the game's page before the game: tells the page around it about rooms and the address |

Caches may hold an old copy of these files for up to 4 hours, so a new one must work with the old others.
`around.html` is part of each published game: publish the games again after changing it.
