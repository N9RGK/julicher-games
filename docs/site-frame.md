# The site frame

Every game on games.julicher.net leaves the same way: a bar at the top of its menus and lobbies, with **← All games**
on the left. The site serves the bar, so it stays the same everywhere and can change without a new release of
your game. Do not put a copy in your zip.

```js
const { siteFrame } = await import('/frame/v1/frame.js');

const frame = siteFrame({ game: 'My Game', beforeLeaving: () => session?.leave() });
frame.show();    // in every menu and lobby
frame.hide();    // while playing: the game has the whole page
```

| When | The page shows |
|---|---|
| Title, menu, lobby | the frame, with your screen below it |
| Playing | only the game, with its own way to leave |
| After leaving a game | your lobby or menu, and the frame again |

- Leaving a game goes to your lobby, never straight to the main page.
- `beforeLeaving` runs when the player follows **← All games**. Leave the room there, so others are not kept
  waiting for someone who has gone.
- The frame is the first thing in `<body>` and pushes your page down by its own height. It sticks to the top
  when the page scrolls. A game that draws on a full-page canvas should size the canvas to the space left.
- If the import fails, show your own link to `../../` instead.

## Chat

The frame also holds a chat for the people in one game. Say which game the player is in, and the frame does the
rest, whatever networking your game uses:

```js
frame.joinChat({ code: session.code, name: playerName });   // once someone else is in the game too
frame.leaveChat();                                          // when the player leaves the game
```

- `code` is your game's join code. Everyone who gives the same code is in the same chat, so it reaches exactly the
  people who could join the game: friends with the code in a private game, anyone at all in an open one.
- Call `joinChat` as often as you like; the same code and name change nothing.
- Join only when there are at least two people. The chat takes one of the five relay rooms an address may have open.
- The chat stays connected while the frame is hidden, and messages that came meanwhile are counted on its button.
- Nothing is stored. Someone who arrives later sees what is said from then on.
- A player can hide another player's messages for the rest of the game.

## For the maintainer

`frame.js` keeps its address when it changes, and caches may hold the old one for up to 4 hours. Keep it one
self-contained file, so that an old copy still works. Within `v1`, `siteFrame`, `show`, `hide`, `joinChat` and `leaveChat` keep working as
described here.
