// A host and a guest play for 15 real seconds over a pretend connection with lag and lost messages. Usage:
// node tests/net.test.js [one-way ms] [share of messages lost]
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim, DEFAULTS, STEP } from '../sim.js';
import { createSession } from '../net.js';
await RAPIER.init();

const LATENCY = +(process.argv[2] ?? 60);
const LOSS = +(process.argv[3] ?? 0.03);
const SECONDS = 15;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Stands in for the room inside a Claude artifact (see throughClaude in net/transport.js)
const nodes = [];
function joinRoom() {
  const me = { id: 'p' + nodes.length, presence: {}, listeners: [] };
  nodes.push(me);
  return {
    peers: () => nodes.map((n) => ({ peer: n.id, sameTab: n === me, presence: n.presence })),
    connected: () => true,
    onPeers: (f) => me.listeners.push(f),
    leave: async () => {},
    presence: async (data) => {
      const text = JSON.stringify(data);
      assert(text.length <= 4096, `message is ${text.length} bytes, and the room allows 4096`);
      me.presence = JSON.parse(text);
      if (Math.random() < LOSS) {
        return;
      }
      setTimeout(
        () => {
          for (const n of nodes) {
            if (n !== me) {
              for (const f of n.listeners) {
                f({
                  joined: [],
                  left: [],
                  updated: [{ peer: me.id, sameTab: false, presence: JSON.parse(text) }],
                });
              }
            }
          }
        },
        LATENCY + Math.random() * 25,
      );
    },
  };
}
// Rapier reads the clock from window.performance, so it has to be here
globalThis.window = { performance, claude: { use: async () => ({ join: async () => joinRoom() }) } };

async function player(hosting) {
  const sim = createSim(RAPIER);
  const o = { sim, jumps: [], lag: [], dodges: [], goals: 0 };
  let before;
  const spot = () => ({ ...sim.players[Math.max(0, o.net.seat)].body.translation() });
  o.net = await createSession({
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
      event(e) {
        if (e.type === 'goal') {
          o.goals++;
        }
      },
      before() {
        before = spot();
      },
      after() {
        const a = spot();
        o.jumps.push(Math.hypot(a.x - before.x, a.z - before.z));
      },
    },
  });
  let last = performance.now();
  let acc = 0;
  let k = 0;
  o.timer = setInterval(() => {
    const t = performance.now();
    acc += (t - last) / 1000;
    last = t;
    while (acc > STEP) {
      acc -= STEP;
      if (o.net.st !== 'play') {
        continue;
      }
      const p = sim.players[Math.max(0, o.net.seat)];
      const b = sim.ball.translation();
      const q = p.body.translation();
      const d = Math.hypot(b.x - q.x, b.z - q.z) || 1;
      const own = sim.owner === p;
      k++;
      for (const e of o.net.step({
        x: own ? 0 : ((b.x - q.x) / d) * 0.7,
        z: own ? (p.team ? 0.7 : -0.7) : ((b.z - q.z) / d) * 0.7,
        kick: own && k % 60 < 3,
        ...(own ? { to: p.team ? 0.4 : 2.7, pow: 0.9 } : {}),
        fire: !own && d < 4 && k % 60 < 3,
        dodge: !hosting && k % 90 > 86,
        way: k % 180 < 90 ? 1.23 : -1.23,
      })) {
        if (e.type === 'goal') {
          o.goals++;
        }
      }
      const theirs = hosting && sim.players[o.net.seats.findIndex((id) => id && id !== o.net.me)];
      if (theirs?.act && ['hop', 'step', 'roll'].includes(theirs.act.kind)) {
        o.dodges.push(theirs.act.n);
      }
      if (!hosting) {
        o.lag.push(o.net.lag());
      }
      if (hosting && sim.phase === 'over') {
        sim.newMatch();
      }
    }
    o.net.pump();
  }, 8);
  return o;
}
const pct = (list, p) => [...list].sort((a, b) => a - b)[(list.length * p) | 0];

const host = await player(true);
const guest = await player(false);
await wait(1500);
assert.equal(guest.net.host, host.net.me, 'the guest should find the host');
assert(guest.net.seat >= 0, 'the guest should get a seat');
host.net.start(2);
await wait(SECONDS * 1000);
assert.equal(guest.net.place, 2, 'everyone should be in the same stadium');
const lag = pct(guest.lag.slice(200), 0.5);
const typical = pct(guest.jumps, 0.5);
const bad = pct(guest.jumps, 0.95);
assert(typical < 0.05, `the guest's own player should rarely be corrected, typical was ${typical}`);
assert(lag < LATENCY * 2 + 250, `the guest is ${lag} ms ahead`);
assert(
  new Set(host.dodges).size === 2 && host.dodges.every((n) => Math.abs(n) === 1.23),
  `the host should see the guest dodge both ways they flicked, saw ${[...new Set(host.dodges)]}`,
);
console.log(
  `net ok: ${LATENCY} ms each way, ${LOSS * 100}% lost. Guest runs ${lag.toFixed(0)} ms ahead, own-player correction typically ${typical.toFixed(2)} m, worst 5% over ${bad.toFixed(2)} m`,
);

const score = host.sim.score.join();
clearInterval(host.timer); // the host vanishes without saying goodbye
await wait(4500);
assert.equal(guest.net.role, 'host', 'the guest should take over');
const tick = guest.sim.tick;
await wait(500);
assert(guest.sim.tick > tick, 'the match should carry on');
console.log(`takeover ok: score was ${score} when the host left`);
process.exit(0);
