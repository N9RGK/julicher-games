import test from 'node:test';
import assert from 'node:assert/strict';
import { agree, leaveAll, startRelay, stopRelay, threePlayers, until } from './words.mjs';

test('a game survives the relay restarting', { timeout: 50000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  ann.say('before');
  await until(() => agree(ann, bob, cat) && cat.said.length === 1, 'said');
  await stopRelay();
  await until(() => [ann, bob, cat].every(g => g.session.isReconnecting), 'all notice');
  cat.say('during');
  await startRelay();
  await until(() => [ann, bob, cat].every(g => !g.session.isReconnecting && g.said.length === 2), 'all are back', 30);
  assert.equal([ann, bob, cat].filter(g => g.session.isHost).length, 1);
  assert.ok(agree(ann, bob, cat));
  leaveAll(ann, bob, cat);
});
