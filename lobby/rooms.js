// Turns the relay's rooms into what the lobby shows. A game describes its rooms with isPlaying, freeSeats and
// canWatch: docs/networking-library.md, "The lobby". Games that say less are shown with their code.
const describedBy = room => (room.info?.net ? room.info.game : room.info) ?? {};

export function lobbyEntries(rooms, games) {
  return rooms.flatMap(room => {
    const game = games.find(({ app }) => app === room.app);
    return game ? [entry(room, game)] : [];
  });
}

function entry(room, game) {
  const { isPlaying, freeSeats = room.max - room.players, canWatch = false } = describedBy(room);
  const seats = Math.max(0, Number(freeSeats) || 0);
  return {
    game: game.name,
    title: room.name,
    situation: [
      isPlaying === undefined ? 'open' : isPlaying ? 'under way' : 'gathering players',
      `${room.players} connected`,
      room.locked ? 'closed to newcomers' : seats === 1 ? '1 seat free' : `${seats || 'no'} seats free`,
    ].join(', '),
    ...wayIn(room, game, seats, canWatch),
  };
}

function wayIn(room, game, seats, canWatch) {
  if (room.locked || (seats === 0 && !canWatch)) return { button: null, hint: '' };
  if (game.versions && !game.versions.includes(room.ver)) return { button: null, hint: 'This game is on another version.' };
  if (!game.play) return { button: null, hint: `Open the game and enter the code ${room.code}.` };
  if (!game.joinLink) return { button: { label: 'Open the game', href: game.play }, hint: `Then enter the code ${room.code}.` };
  return { button: { label: seats > 0 ? 'Join' : 'Observe', href: `${game.play}#${room.code}` }, hint: '' };
}
