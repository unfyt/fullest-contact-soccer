// A host and a guest play for 15 real seconds over a pretend connection with lag and lost messages, and then
// the host vanishes. The tests carry on from each other. To try another connection:
// node tests/net.test.js [one-way ms] [share of messages lost]
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { createSession } from '../net.js';
import { DEFAULTS, STEP } from '../sim.js';
import { newSim, positionOf } from './duel.js';
import { describe, test } from './test.js';

const LATENCY = +(process.argv[2] ?? 60);
const LOSS = +(process.argv[3] ?? 0.03);
const SECONDS = 15;
const PLACE = 2; // which stadium the host picks
const MESSAGE_LIMIT = 4096; // bytes
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- The pretend connection ----------
// Stands in for the room inside a Claude artifact (see throughClaude in net/transport.js)
const members = [];
function joinRoom() {
  const me = { id: 'p' + members.length, presence: {}, listeners: [] };
  members.push(me);

  function deliver(text) {
    for (const member of members.filter((other) => other !== me)) {
      const updated = [{ peer: me.id, sameTab: false, presence: JSON.parse(text) }];
      member.listeners.forEach((listener) => listener({ joined: [], left: [], updated }));
    }
  }
  return {
    peers: () => members.map(({ id, presence }) => ({ peer: id, sameTab: id === me.id, presence })),
    connected: () => true,
    onPeers: (listener) => me.listeners.push(listener),
    leave: async () => {},
    presence: async (data) => {
      const text = JSON.stringify(data);
      assert(text.length <= MESSAGE_LIMIT, `a message is ${text.length} bytes, over ${MESSAGE_LIMIT}`);
      me.presence = JSON.parse(text);
      if (Math.random() >= LOSS) {
        setTimeout(() => deliver(text), LATENCY + Math.random() * 25);
      }
    },
  };
}
// Rapier reads the clock from window.performance, so it has to be here
globalThis.window = { performance, claude: { use: async () => ({ join: async () => joinRoom() }) } };

// ---------- Someone playing ----------
// Runs to the ball, runs it up the court, kicks and punches now and then. Guests dodge both ways as well
const DODGE_WAY = 1.23;
function chooseInput(sim, player, tick, { isGuest }) {
  const ball = sim.ball.translation();
  const at = positionOf(player);
  const distance = Math.hypot(ball.x - at.x, ball.z - at.z) || 1;
  const dodging = { dodge: isGuest && tick % 90 > 86, way: tick % 180 < 90 ? DODGE_WAY : -DODGE_WAY };
  const pressing = tick % 60 < 3;
  if (sim.owner === player) {
    const isYellow = player.team === 1;
    return {
      x: 0,
      z: isYellow ? 0.7 : -0.7,
      kick: pressing,
      to: isYellow ? 0.4 : 2.7,
      pow: 0.9,
      fire: false,
      ...dodging,
    };
  }
  return {
    x: ((ball.x - at.x) / distance) * 0.7,
    z: ((ball.z - at.z) / distance) * 0.7,
    kick: false,
    fire: distance < 4 && pressing,
    ...dodging,
  };
}

async function join({ hosting }) {
  const sim = newSim();
  const person = {
    sim,
    net: null,
    corrections: [], // how far each message moved their own player, in metres
    lags: [], // how far ahead a guest runs, in ms
    dodgesSeen: [], // which ways the host saw the guest dodge
    leave: () => clearInterval(timer),
  };
  const myPlayer = () => sim.players[Math.max(0, person.net.seat)];
  let before;
  person.net = await createSession({
    sim,
    code: 'test',
    hosting,
    nick: () => (hosting ? 'Host' : 'Guest'),
    tune: Object.keys(DEFAULTS),
    hooks: {
      play() {},
      lobby() {},
      lost() {},
      host() {},
      event() {},
      before() {
        before = { ...positionOf(myPlayer()) };
      },
      after() {
        const now = positionOf(myPlayer());
        person.corrections.push(Math.hypot(now.x - before.x, now.z - before.z));
      },
    },
  });

  let tick = 0;
  function playOneTick() {
    tick++;
    person.net.step(chooseInput(sim, myPlayer(), tick, { isGuest: !hosting }));
    if (!hosting) {
      person.lags.push(person.net.lag());
      return;
    }
    const guestSeat = person.net.seats.findIndex((id) => id && id !== person.net.me);
    const act = sim.players[guestSeat]?.act;
    if (act && ['hop', 'step', 'roll'].includes(act.kind)) {
      person.dodgesSeen.push(act.n);
    }
    if (sim.phase === 'over') {
      sim.newMatch();
    }
  }

  // As many ticks as real time says, like the game's own loop
  let last = performance.now();
  let owed = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    owed += (now - last) / 1000;
    last = now;
    while (owed > STEP) {
      owed -= STEP;
      if (person.net.st === 'play') {
        playOneTick();
      }
    }
    person.net.pump();
  }, 8);
  return person;
}

// share: 0.5 is the one in the middle, 0.95 is worse than nearly all of them
function percentile(numbers, share) {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * share)];
}

// ---------- The match ----------
describe(`online, ${LATENCY} ms each way and ${LOSS * 100}% lost`, () => {
  let host;
  let guest;
  after(() => {
    host?.leave();
    guest?.leave();
  });

  test('the guest finds the host and gets a seat', async () => {
    host = await join({ hosting: true });
    guest = await join({ hosting: false });
    await wait(1500);
    assert.equal(guest.net.host, host.net.me);
    assert(guest.net.seat >= 0);
  });

  test(`they play for ${SECONDS} seconds, in the same stadium`, async () => {
    host.net.start(PLACE);
    await wait(SECONDS * 1000);
    assert.equal(guest.net.place, PLACE);
  });

  test('the guest is rarely corrected, and not far ahead', (context) => {
    const typical = percentile(guest.corrections, 0.5);
    const bad = percentile(guest.corrections, 0.95);
    const lag = percentile(guest.lags.slice(200), 0.5);
    context.diagnostic(
      `corrected by ${typical.toFixed(2)} m typically, and over ${bad.toFixed(2)} m 5% of the time`,
    );
    context.diagnostic(`${lag.toFixed(0)} ms ahead`);
    assert(typical < 0.05, `the guest's own player was typically corrected by ${typical} m`);
    assert(lag < LATENCY * 2 + 250, `the guest is ${lag} ms ahead`);
  });

  test('the host sees the guest dodge both ways they flicked', () => {
    const ways = [...new Set(host.dodgesSeen)].sort((a, b) => a - b);
    assert.deepEqual(ways, [-DODGE_WAY, DODGE_WAY]);
  });

  test('the host vanishes without a word, and the guest takes over', async () => {
    host.leave();
    await wait(4500);
    assert.equal(guest.net.role, 'host');
    const { tick } = guest.sim;
    await wait(500);
    assert(guest.sim.tick > tick, 'the match should carry on');
  });
});
