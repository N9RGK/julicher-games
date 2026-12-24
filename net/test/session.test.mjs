// The networking library against a private relay:  npm test  (in net/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Words, agree, hosting, joining, leaveAll, library, loseConnection, options, publishRelease, relay, threePlayers, until } from './words.mjs';

test.describe('a session', { concurrency: 4 }, () => {
test('orders reach the host and updates reach everyone, once and in order', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  for (let i = 0; i < 20; i++) bob.say(`b${i}`);
  ann.say('a');
  cat.say('c');
  await until(() => bob.said.length === 22 && agree(ann, bob, cat), 'all hear all');
  assert.deepEqual(ann.said.filter(line => line.startsWith('Bob')), Array.from({ length: 20 }, (_, i) => `Bob:b${i}`));
  leaveAll(ann, bob, cat);
});

test('a latecomer gets the state as it is', { timeout: 40000 }, async () => {
  const ann = await hosting('Ann');
  ann.say('early');
  const bob = await joining('Bob', ann.session.code);
  await until(() => bob.said.length === 1, 'state arrives');
  assert.equal(bob.updates, 0);
  leaveAll(ann, bob);
});

test('bytes travel as bytes', { timeout: 40000 }, async () => {
  const ann = await hosting('Ann');
  const bob = await joining('Bob', ann.session.code);
  await until(() => ann.session.players.length === 2 && bob.session.players.length === 2, 'seated');
  let got;
  bob.updateArrived = update => { got = update; };
  ann.session.publishUpdate(new Uint8Array([1, 2, 255]));
  await until(() => got, 'bytes arrive');
  assert.deepEqual([...got], [1, 2, 255]);
  leaveAll(ann, bob);
});

test('orders given while disconnected arrive after the return, once', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  bob.say('before');
  await until(() => agree(ann, bob, cat) && bob.said.length === 1, 'first word');
  loseConnection(bob);
  await until(() => bob.log.includes('offline'), 'drop noticed');
  bob.say('during');
  await until(() => bob.log.includes('online') && ann.said.length === 2, 'word sent on return');
  bob.say('after');
  await until(() => bob.said.length === 3 && agree(ann, bob, cat), 'all agree');
  assert.deepEqual(ann.said, ['Bob:before', 'Bob:during', 'Bob:after']);
  assert.deepEqual(ann.log.filter(line => /Bob/.test(line)), ['+Bob', '-Bob', '+Bob']);
  leaveAll(ann, bob, cat);
});

test('an order the host took but never published is given again to the next host', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  ann.holdsBack = true;
  cat.say('precious');
  await until(() => ann.said.length === 1, 'old host takes it');
  ann.session.leave();
  await until(() => bob.session.isHost && agree(bob, cat) && bob.said.length === 1, 'new host has it');
  assert.deepEqual(bob.said, ['Cat:precious']);
  assert.ok(bob.log.includes('host') && bob.log.includes('-Ann'));
  leaveAll(bob, cat);
});

test('a player who reloads the page keeps their place and can go on giving orders', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  bob.say('one'); bob.say('two');
  await until(() => agree(ann, bob, cat) && bob.said.length === 2, 'said');
  bob.session.leave();
  const again = await joining('Bob', ann.session.code);
  again.say('three');
  await until(() => again.said.length === 3 && agree(ann, again, cat), 'order counted');
  assert.equal(ann.session.players.length, 3);
  leaveAll(ann, again, cat);
});

test('a host who drops off comes back as a player', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  loseConnection(ann);
  await until(() => bob.session.isHost, 'bob hosts');
  ann.say('still here');
  await until(() => ann.log.includes('online') && ann.said.length === 1 && agree(ann, bob, cat), 'ann is back');
  assert.equal(ann.session.isHost, false);
  leaveAll(ann, bob, cat);
});

test('hosting can be handed to another player', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  ann.session.passHostTo('id-Cat');
  await until(() => cat.session.isHost && !ann.session.isHost, 'cat hosts');
  ann.say('hello');
  await until(() => ann.said.length === 1 && agree(ann, bob, cat), 'orders go to cat');
  leaveAll(ann, bob, cat);
});

test('a missed update is noticed and made good', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  const { handlers } = bob.session.room;
  const { frame } = handlers;
  handlers.frame = () => {};
  ann.say('missed');
  await until(() => cat.said.length === 1, 'cat hears it');
  handlers.frame = frame;
  await until(() => bob.said.length === 1, 'bob catches up');
  leaveAll(ann, bob, cat);
});

test('publishing a release leaves open rooms on theirs, and latecomers join them with it', { timeout: 40000 }, async () => {
  const ann = await hosting('Ann');
  const bob = await joining('Bob', ann.session.code);
  await until(() => bob.session.players.length === 2, 'seated');
  publishRelease('102');
  const cat = await joining('Cat', ann.session.code);
  assert.deepEqual([ann, bob, cat].map(g => g.session.release), ['101', '101', '101']);
  cat.say('hi');
  await until(() => cat.said.length === 1 && agree(ann, bob, cat), 'they play together');
  const dan = await hosting('Dan');
  assert.equal(dan.session.release, '102');
  const eve = await joining('Eve', dan.session.code);
  assert.equal(eve.session.release, '102');
  publishRelease('101');
  leaveAll(ann, bob, cat, dan, eve);
});

test('public games are listed with what the game says about them', { timeout: 40000 }, async () => {
  const ann = await hosting('Ann', { isPublic: true, title: "Ann's words" });
  ann.say('x');
  ann.session.publishState();
  await until(async () => (await library.listGames({ app: 'words', version: '1', relay }))[0]?.info.words === 1, 'listed');
  const [game] = await library.listGames({ app: 'words', version: '1', relay });
  assert.equal(game.name, "Ann's words");
  const bob = new Words('Bob');
  bob.session = await library.joinGame({ ...options(bob), room: game.room });
  leaveAll(ann, bob);
});

test('the host can speak to one player and remove another', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  const heard = [];
  for (const game of [ann, bob, cat]) game.messageArrived = message => heard.push(`${game.name}:${message}`);
  ann.session.sendMessage('id-Bob', 'psst');
  ann.session.sendMessage('id-Ann', 'note to self');
  await until(() => heard.length === 2, 'messages arrive');
  assert.deepEqual(heard.sort(), ['Ann:note to self', 'Bob:psst']);
  let why;
  cat.ended = reason => { why = reason; };
  ann.session.removePlayer('id-Cat');
  await until(() => why === 'kicked' && bob.session.players.length === 2, 'cat is out');
  assert.deepEqual(ann.log.filter(line => /Cat/.test(line)), ['+Cat', '-Cat']);
  leaveAll(ann, bob);
});

test('failures say why', { timeout: 40000 }, async () => {
  const lost = new Words('Bob');
  await assert.rejects(library.joinGame({ ...options(lost), code: 'ZZZZZZ' }), { message: 'no-room' });
  await assert.rejects(library.hostGame({ ...options(lost), relay: 'ws://127.0.0.1:1/v1/ws' }), { message: 'unreachable' });
});

test('a host whose game stops loses the room to a player who is awake', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  ann.session.room.send = () => {};
  await until(() => bob.session.isHost || cat.session.isHost, 'host moves', 25);
  assert.equal(ann.session.isHost, false);
  leaveAll(ann, bob, cat);
});
});

test('a player who returns under another name is known by the new one', { timeout: 40000 }, async () => {
  const [ann, bob, cat] = await threePlayers();
  bob.session.leave();
  const renamed = new Words('popcorn');
  const player = { id: 'id-Bob', name: 'popcorn' };
  renamed.session = await library.joinGame({ ...options(renamed), player, code: ann.session.code });
  await until(() => ann.log.includes('+popcorn'), 'the host hears the new name');
  assert.deepEqual(ann.session.players.map(({ name }) => name).sort(), ['Ann', 'Cat', 'popcorn']);
  leaveAll(ann, renamed, cat);
});
