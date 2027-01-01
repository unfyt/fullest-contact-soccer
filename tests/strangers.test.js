// Matches anyone can join: agreeing on one host, and what strangers are called. Over a pretend connection.
import assert from 'node:assert/strict';
import { afterEach } from 'node:test';
import { createSession } from '../net.js';
import { nameStrangers } from '../net/names.js';
import { DEFAULTS } from '../sim.js';
import { newSim } from './duel.js';
import { pretendRooms } from './room.js';
import { test } from './test.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
pretendRooms({ latency: 30, loss: 0 });

const here = []; // everyone in a match, to send home after each test
afterEach(() => here.splice(0).forEach((person) => person.leave()));

async function join(code, { isOpen = true, name = 'Typed name' } = {}) {
  const sim = newSim();
  const nothing = () => {};
  const hooks = { play: nothing, lobby: nothing, lost: nothing, host: nothing, event: nothing };
  const net = await createSession({
    sim,
    code,
    hosting: false,
    isOpen,
    nick: () => name,
    tune: Object.keys(DEFAULTS),
    hooks: { ...hooks, before: nothing, after: nothing },
  });
  const timer = setInterval(() => {
    if (net.st === 'play') {
      net.step({ x: 0, z: 0 });
    }
    net.pump();
  }, 16);
  const person = {
    sim,
    net,
    leave() {
      clearInterval(timer);
      net.leave();
    },
  };
  here.push(person);
  return person;
}
function startHosting({ net }) {
  net.becomeHost();
  net.start(0);
}

test('someone who finds a match takes over from a bot', async () => {
  const host = await join('a');
  startHosting(host);
  const guest = await join('a');
  await wait(500);
  assert.equal(guest.net.role, 'guest');
  assert.equal(guest.net.seat, 2, 'against the host');
  assert(host.sim.players[2].human);
});

test('two people who start a match in the same room end up in the older one', async () => {
  const first = await join('b');
  const second = await join('b');
  const third = await join('b');
  // Whoever joined last starts first, so it can't be their ids that decide
  startHosting(third);
  await wait(20);
  startHosting(first);
  startHosting(second);
  await wait(900);
  assert.deepEqual(
    [first, second, third].map(({ net }) => net.role),
    ['guest', 'guest', 'host'],
  );
  assert.deepEqual([first, second, third].map(({ net }) => net.seat).sort(), [0, 1, 2]);
  assert(first.sim.remote && !third.sim.remote);
});

test('a match that has already changed hands is never interrupted', async () => {
  const host = await join('c');
  startHosting(host);
  const guest = await join('c');
  await wait(500);
  host.leave();
  await wait(100);
  assert.equal(guest.net.role, 'host');
  const late = await join('c');
  startHosting(late);
  await wait(500);
  assert.equal(guest.net.role, 'host');
  assert.equal(late.net.role, 'guest');
});

test('nobody sees a name that a stranger typed', async () => {
  const host = await join('d', { name: 'Rude host' });
  startHosting(host);
  const guest = await join('d', { name: 'Rude guest' });
  await wait(500);
  assert.doesNotMatch(JSON.stringify([host.net.names, guest.net.names]), /Rude/);
  assert.equal(Object.keys(guest.net.names).length, 2);
  assert.deepEqual(host.net.names, guest.net.names);
});

test("a stranger's settings stay their own", async () => {
  const host = await join('e');
  host.sim.tune.shove = 30;
  startHosting(host);
  const guest = await join('e');
  await wait(500);
  assert.equal(guest.sim.tune.shove, DEFAULTS.shove);
});

test('four strangers always have four names', () => {
  for (let i = 0; i < 500; i++) {
    const seats = [0, 1, 2, 3].map((seat) => `id${i}-${seat * 7}`);
    assert.equal(new Set(Object.values(nameStrangers(seats))).size, 4);
  }
  assert.deepEqual(nameStrangers(['', '', '', '']), {});
});
