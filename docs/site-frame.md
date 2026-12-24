# The site frame

Every game on games.julicher.net leaves the same way: a bar at the top of its menus and lobbies, with **← All games**
on the left. The site serves the bar, so it stays the same everywhere and can change without a new release of
your game. Do not put a copy in your zip.

```js
const { siteFrame } = await import('/frame/v2/frame.js');

const frame = siteFrame({ game: 'My Game', beforeLeaving: () => session?.leave() });
frame.show();    // in every menu and lobby
frame.hide();    // while playing: the bar goes, the chat stays below
```

| When | The page shows |
|---|---|
| Title, menu, lobby | the frame, with your screen below it |
| Playing | only the game, with its own way to leave, and the chat below it |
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
frame.joinChat({ code: session.code, name: playerName });   // as soon as the player hosts or joins
frame.leaveChat();                                          // when the player leaves the game
```

- `code` is your game's join code. Everyone who gives the same code is in the same chat, so it reaches exactly the
  people who could join the game: friends with the code in a private game, anyone at all in an open one.
- Call `joinChat` as often as you like; the same code and name change nothing.
- The chat is a strip across the bottom of the page, in lobbies and during play. It shows the two newest
  messages, with a box to type in on the row below; **Chat** unfolds the earlier messages upwards, over the page.
- The strip pads `<body>` by its own height, so a page that scrolls needs nothing more. A game that fills the window
  must leave room for it: `height: calc(100dvh - var(--site-chat-height, 0px))`. The height is 0 without a chat, and
  can change while playing, so fit a canvas to its element, not to the window. The window gets a `resize` event
  whenever the bar or the strip changes the space your game has.
- Keys typed into a message never reach your game.
- Nothing is stored. Someone who arrives later sees what is said from then on.
- A player can hide another player's messages for the rest of the game.

### If your game has its own chat

The strip can carry it, so that players on other platforms are in the same conversation:

```js
const chat = frame.carryChat({ send: text => myGame.say(text), longest: 60 });
chat.said({ name, text, isMine });   // for every message, the player's own included
chat.focus();                        // to start typing, from a key of your game
frame.leaveChat();
```

Leave the game's own chat line out while the strip carries it.

## For the maintainer

`frame.js` keeps its address when it changes, and caches may hold the old one for up to 4 hours. Keep it one
self-contained file, so that an old copy still works. Within `v2`, `siteFrame`, `show`, `hide`, `joinChat`,
`carryChat`, `leaveChat` and `--site-chat-height` keep working as described here; a change that breaks one of them is a `v3`.
