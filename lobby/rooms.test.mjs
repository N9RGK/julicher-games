import test from 'node:test';
import assert from 'node:assert/strict';
import { lobbyEntries } from './rooms.js';

const GAMES = [
  { app: 'linked', name: 'Linked', play: '../play/linked/', joinLink: true, versions: ['4'] },
  { app: 'plain', name: 'Plain', play: '../play/plain/', versions: ['1'] },
];
const room = more => ({ app: 'linked', ver: '4', code: 'ABCDEF', name: 'Fun', players: 2, max: 8, locked: false, info: {}, ...more });
const only = more => lobbyEntries([room(more)], GAMES)[0];
const said = game => ({ net: '1', game });

test('a free seat can be joined straight from the lobby', () => {
  const { button, situation } = only({ info: said({ isPlaying: true, freeSeats: 1 }) });
  assert.deepEqual(button, { label: 'Join', href: '../play/linked/#ABCDEF' });
  assert.equal(situation, 'under way, 2 connected, 1 seat free');
});
test('a full game can be observed if it allows it', () => {
  assert.equal(only({ info: said({ freeSeats: 0, canWatch: true }) }).button.label, 'Observe');
  assert.equal(only({ info: said({ freeSeats: 0 }) }).button, null);
});
test('a locked game is shown without a way in', () => {
  assert.equal(only({ locked: true }).button, null);
  assert.match(only({ locked: true }).situation, /closed to newcomers/);
});
test('a game without join links shows its code', () => {
  const { button, hint } = only({ app: 'plain', ver: '1' });
  assert.deepEqual(button, { label: 'Open the game', href: '../play/plain/' });
  assert.match(hint, /ABCDEF/);
});
test('a room of another version has no button', () => assert.equal(only({ ver: '3' }).button, null));
test('rooms of games the site does not have are left out', () => assert.deepEqual(lobbyEntries([room({ app: 'mystery' })], GAMES), []));
test('odd descriptions do no harm', () => {
  for (const info of [null, 5, 'x', { net: '1' }, said({ freeSeats: 'many' })]) assert.ok(only({ info }).situation);
});
