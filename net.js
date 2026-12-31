// Multiplayer. One player's browser (the host) runs the real match. Everyone else runs the same sim a moment
// ahead with their own input applied at once, and is corrected by the host's snapshots. If the host goes, the
// next player takes over.
//
// A transport is {id, send(obj), alive(), leave()} and calls onData(peer, obj) and onLeave(peer). Messages
// may be lost: each one carries the full current state, so only the newest matters.
import { STEP } from './sim.js';
import { KICK } from './sim/rules.js';

// change the number when messages or saves change shape, so old and new versions never meet
const ROOM = 'match27-';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(4)), (v) => LETTERS[v % LETTERS.length]).join('');
export const cleanCode = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/^.*#/, '')
    .replace(/^play-/, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8);

// Inside a Claude artifact: messages go through the page's own room. No accounts beyond Claude, no server of
// ours.
async function roomTransport(code, on) {
  const lobby = await Promise.race([window.claude.use('room'), wait(15000)]);
  if (!lobby) {
    throw Error('no-room');
  }
  const room = await lobby.join(ROOM + code);
  const self = () => room.peers().find((p) => p.sameTab)?.peer;
  for (let i = 0; i < 50 && !self(); i++) {
    await wait(100);
  }
  if (!self()) {
    throw Error('no-room');
  }
  room.onPeers(
    ({ joined, updated, left }) => {
      for (const p of [...joined, ...updated]) {
        if (!p.sameTab && p.presence.d) {
          on.data(p.peer, p.presence.d);
        }
      }
      for (const p of left) {
        on.leave(p.peer);
      }
    },
    () => on.dead(),
  );
  return {
    id: self(),
    send: (d) => {
      room.presence({ d }).catch(() => {});
    },
    alive: () => room.connected(),
    leave: () => room.leave().catch(() => {}),
  };
}

// Hosted anywhere else: browsers connect straight to each other (WebRTC, introduced by public Nostr relays)
async function directTransport(code, on) {
  const [{ joinRoom }, cfg] = await Promise.all([import('./p2p.js'), import('./config.js')]);
  const room = joinRoom({ appId: cfg.APP_ID, identity: 'none', ...cfg.P2P }, ROOM + code);
  const act = room.makeAction('u');
  act.onMessage((d, { peerId }) => on.data(peerId, d));
  room.onPeerLeave(({ peerId }) => on.leave(peerId));
  const { peerId } = await room.getSelf();
  addEventListener('pagehide', () => room.leave());
  return {
    id: peerId,
    send: (d) => {
      if (Object.keys(room.getPeers()).length) {
        act.send(d).catch(() => {});
      }
    },
    alive: () => true,
    leave: () => room.leave(),
  };
}

// Sounds and effects a guest plays at once for their own actions, instead of waiting to hear back
const OWN = new Set([
  'kick',
  'windup',
  'loaded',
  'lunge',
  'dive',
  'flop',
  'sprint',
  'skid',
  'aim',
  'shot',
  'aimshot',
  'call',
  'puffed',
  'nope',
  'hop',
  'step',
  'roll',
  'parry',
  'lariat',
  'cast',
  'levitate',
  'fling',
  'hit',
  'stun',
  'crouch',
  'mash',
  'party',
  'slap',
  'swat',
  'barge',
  'rodeo',
  'hat',
  'fumble',
  'heft',
  'dizzy',
  'signal',
  'backswing',
  'swipe',
  'smack',
  'sub',
  'punt',
  'fanout',
]);
const QUIET = new Set(['touch', 'up', 'tell', 'spark']);

export async function createSession({ sim, code, hosting, nick, look = () => '', tune, hooks }) {
  // peer -> {t, n, w, q, ...input queue}
  const now = () => performance.now();
  const peers = new Map();
  const S = {
    code,
    role: hosting ? 'host' : 'guest',
    epoch: hosting ? 1 : 0,
    host: '',
    seats: ['', '', '', ''],
    names: {},
    looks: {},
    st: 'lobby',
    place: 0,
    seat: -1,
    me: '',
    want: -1,
    waiting: !hosting,
  };
  let ring = [];
  let evId = 0;
  let seenEv = -1;
  let lastSnap = 0;
  let lastTick = -1;
  let seq = 0;
  let pending = [];
  let sentAt = 0;
  let dead = false;
  // mine: [who, when] for hits already shown locally, so the host's copy isn't shown twice
  const recent = [];
  const mine = [];

  const link = await (window.claude?.use ? roomTransport : directTransport)(code, {
    data: onData,
    leave: (p) => {
      peers.delete(p);
      if (p === S.host) {
        takeOver();
      }
    },
    dead: () => {
      if (!dead) {
        dead = true;
        hooks.lost();
      }
    },
  });
  S.me = link.id;
  if (hosting) {
    S.host = S.me;
    S.seats[0] = S.me;
    S.seat = 0;
  }
  const joinedAt = now();
  const seen = (p, ms) => p === S.me || (peers.has(p) && now() - peers.get(p).t < ms);

  function onData(id, m) {
    if (!m || typeof m !== 'object' || dead) {
      return;
    }
    let p = peers.get(id);
    if (!p) {
      peers.set(id, (p = { got: 0, ack: 0, q: [], last: null, count: 0 }));
    }
    p.t = now();
    p.n = String(m.n || '').slice(0, 12);
    p.w = m.w | 0;
    p.c = String(m.c || '').slice(0, 16);
    if (Array.isArray(m.i)) {
      // inputs come with a short history, so a lost message costs nothing
      const [last, list] = m.i;
      list.forEach((v, k) => {
        const n = last - list.length + 1 + k;
        if (n > p.got) {
          p.got = n;
          p.q.push([n, v]);
        }
      });
    }
    if (!m.e || m.e < S.epoch || (m.e === S.epoch && S.role === 'host' && id > S.me)) {
      return;
    }
    if (S.role === 'host' || m.e > S.epoch) {
      S.role = 'guest';
      lastTick = -1;
      pending = [];
      sim.remote = true;
    }
    const first = S.waiting || S.host !== id;
    S.host = id;
    S.epoch = m.e;
    S.waiting = false;
    lastSnap = now();
    S.names = m.nm || {};
    S.looks = m.lk || {};
    S.place = m.pl | 0;
    const was = S.st;
    const seat0 = S.seat;
    S.seats = m.seats;
    S.seat = S.seats.indexOf(S.me);
    S.st = m.st;
    if (m.tu) {
      tune.forEach((k, i) => {
        sim.tune[k] = m.tu[i];
      });
    }
    if (S.st === 'play') {
      if (was !== 'play' || seat0 !== S.seat) {
        sim.remote = true;
        hooks.play();
      }
      if (m.s && (m.s[0] > lastTick || first)) {
        lastTick = m.s[0];
        correct(m.s, m.a?.[S.seat] || 0);
      }
      const evs = (m.ev || []).filter((e) => e.id > seenEv);
      if (seenEv < 0) {
        seenEv = m.ev?.length ? m.ev.at(-1).id : 0;
      } else {
        for (const e of evs) {
          seenEv = e.id;
          if (!already(e)) {
            hooks.event(e);
          }
        }
      }
    }
    hooks.lobby();
  }
  const already = (e) => {
    if (e.by !== S.seat || !OWN.has(e.type)) {
      return false;
    }
    if (e.type !== 'hit' && e.type !== 'stun') {
      return true;
    }
    while (mine.length && now() - mine[0][1] > 1500) {
      mine.shift();
    }
    const i = mine.findIndex((m) => m[0] === e.victim);
    if (i >= 0) {
      mine.splice(i, 1);
    }
    return i >= 0;
  };

  // Jump to the host's truth, then replay what we've pressed since. The view glides over any difference.
  function correct(snap, ack) {
    hooks.before();
    sim.load(snap);
    sim.remote = true;
    pending = pending.filter((p) => p[0] > ack);
    if (pending.length > 45) {
      pending = pending.slice(-45);
    }
    for (const [, inp] of pending) {
      if (S.seat >= 0) {
        sim.players[S.seat].input = inp;
      }
      sim.step();
    }
    sim.events.length = 0;
    hooks.after();
  }

  const r2 = (v) => Math.round(v * 100) / 100;
  const pack = (i) => [
    Math.round(i.x * 100) / 100,
    Math.round(i.z * 100) / 100,
    (i.kick ? 1 : 0) |
      (i.fire ? 2 : 0) |
      ((i.vote || 0) << 2) |
      (i.dodge ? 16 : 0) |
      (i.drop ? 32 : 0) |
      (i.to !== undefined ? 64 : 0),
    ...(i.to !== undefined ? [r2(i.way || 0), r2(i.to), r2(i.pow ?? KICK.tap)] : i.dodge ? [r2(i.way)] : []),
  ];
  const unpack = (v) => ({
    x: +v[0] || 0,
    z: +v[1] || 0,
    kick: !!(v[2] & 1),
    fire: !!(v[2] & 2),
    vote: (v[2] >> 2) & 3,
    dodge: !!(v[2] & 16),
    drop: !!(v[2] & 32),
    ...(v[2] & 16 ? { way: +v[3] || 0 } : {}),
    ...(v[2] & 64 ? { to: +v[4] || 0, pow: Math.min(1, Math.max(0, +v[5] || 0)) } : {}),
  });
  // two ticks of input as one, without losing a press
  const fold = (a, b) => {
    const v = [b[0], b[1], b[2] | (a[2] & 115)];
    const way = b[2] & 16 ? b[3] : a[3];
    const aim = b[2] & 64 ? b : a;
    if (v[2] & 64) {
      v.push(way ?? 0, aim[4], aim[5]);
    } else if (v[2] & 16) {
      v.push(way);
    }
    return v;
  };

  // One physics tick. Returns the effects to show.
  function step(input) {
    if (S.role === 'host') {
      sim.remote = false;
      S.seats.forEach((id, i) => {
        const p = sim.players[i];
        p.human = !!id && seen(id, 2500);
        if (id === S.me) {
          p.input = input;
        } else if (p.human) {
          const r = peers.get(id);
          // fell behind: catch up without losing a press
          while (r.q.length > 6) {
            const a = r.q.shift();
            r.q[0][1] = fold(a[1], r.q[0][1]);
          }
          r.low = Math.min(r.low ?? 9, r.q.length); // a queue that never empties is pure lag: trim it
          if (++r.count >= 45) {
            if (r.low > 2) {
              const a = r.q.shift();
              r.q[0][1] = fold(a[1], r.q[0][1]);
            }
            r.low = 9;
            r.count = 0;
          }
          if (r.q.length) {
            const [n, v] = r.q.shift();
            r.ack = n;
            r.last = unpack(v);
          }
          p.input = r.last ? { ...r.last } : { x: 0, z: 0 };
        }
      });
      sim.step();
      const out = sim.events.splice(0);
      const t = now();
      for (const e of out) {
        if (!QUIET.has(e.type)) {
          const o = { id: ++evId };
          for (const k in e) {
            o[k] = typeof e[k] === 'number' ? Math.round(e[k] * 100) / 100 : e[k];
          }
          ring.push([t, o]);
        }
      }
      ring = ring.filter((r) => t - r[0] < 700).slice(-14);
      return out;
    }
    // Guest: out of touch for a while? Hold still instead of guessing further.
    if (now() - lastSnap > 1200) {
      sim.events.length = 0;
      return [];
    }
    const v = pack(input);
    const inp = unpack(v);
    seq++;
    pending.push([seq, inp]);
    recent.push(v);
    if (recent.length > 10) {
      recent.shift();
    }
    sim.remote = true;
    if (S.seat >= 0) {
      sim.players[S.seat].input = inp;
    }
    sim.step();
    return sim.events.splice(0).filter((e) => {
      const ok = S.seat >= 0 && e.by === S.seat && OWN.has(e.type);
      if (ok && (e.type === 'hit' || e.type === 'stun')) {
        mine.push([e.victim, now()]);
      }
      return ok;
    });
  }

  function seatPeople() {
    let changed = false;
    const s = S.seats;
    const set = (i, v) => {
      if (s[i] !== v) {
        s[i] = v;
        changed = true;
      }
    };
    s.forEach((id, i) => {
      if (id && !seen(id, 5000)) {
        set(i, '');
      }
    });
    for (const [id, p] of peers) {
      if (!seen(id, 3000)) {
        continue;
      }
      const at = s.indexOf(id);
      if (at < 0) {
        const f = p.w >= 0 && !s[p.w] ? p.w : [2, 1, 3, 0].find((i) => !s[i]);
        if (f !== undefined) {
          set(f, id);
        }
      } else if (S.st === 'lobby' && p.w >= 0 && p.w !== at && p.w < 4 && !s[p.w]) {
        set(at, '');
        set(p.w, id);
      }
    }
    S.names = {};
    s.forEach((id, i) => {
      if (id) {
        S.names[i] = id === S.me ? nick() : peers.get(id)?.n || 'Player';
      }
    });
    S.looks = {};
    s.forEach((id, i) => {
      const c = id === S.me ? look() : peers.get(id)?.c;
      if (id && c) {
        S.looks[i] = c;
      }
    });
    S.seat = s.indexOf(S.me);
    if (changed) {
      hooks.lobby();
    }
  }

  function takeOver() {
    if (dead || S.role === 'host' || S.waiting) {
      return;
    }
    const next = S.seats.find((id) => id && id !== S.host && seen(id, 4000));
    lastSnap = now();
    if (next !== S.me) {
      return;
    }
    S.role = 'host';
    S.epoch++;
    S.seats = S.seats.map((id) => (id === S.host ? '' : id));
    S.host = S.me;
    evId = seenEv + 50;
    ring = [];
    pending = [];
    sim.remote = false;
    for (const p of sim.players) {
      p.plan = null;
      p.recv = null;
    }
    for (const p of peers.values()) {
      p.q = [];
    }
    hooks.lobby();
    hooks.host();
  }

  // Call often; sends at most ~28 times a second in play
  function pump() {
    const t = now();
    if (dead || t - sentAt < (S.st === 'play' ? 35 : 200)) {
      return;
    }
    sentAt = t;
    const m = { n: nick(), w: S.want, c: look() };
    if (S.role === 'host') {
      seatPeople();
      Object.assign(m, {
        e: S.epoch,
        seats: S.seats,
        st: S.st,
        pl: S.place,
        nm: S.names,
        lk: S.looks,
        tu: tune.map((k) => sim.tune[k]),
      });
      if (S.st === 'play') {
        m.s = sim.save();
        m.a = S.seats.map((id) => peers.get(id)?.ack || 0);
        m.ev = ring.map((r) => r[1]);
        while (m.ev.length && JSON.stringify(m).length > 3900) {
          m.ev.shift();
        }
      }
    } else {
      if (S.st === 'play' && recent.length) {
        m.i = [seq, recent];
      }
      if (!S.waiting && t - lastSnap > 3500 && link.alive()) {
        takeOver();
      }
    }
    link.send(m);
  }

  return Object.assign(S, {
    step,
    pump,
    waitingFor: () => (now() - joinedAt) / 1000,
    lag: () => pending.length * STEP * 1000,
    start(place = 0) {
      S.st = 'play';
      S.place = place; // place: where it's played, which is only for looks
      sim.remote = false;
      S.seats.forEach((id, i) => {
        sim.players[i].human = !!id;
      });
      sim.newMatch();
      sim.events.length = 0;
      ring = [];
    },
    pick(i) {
      if (S.role === 'host') {
        if (S.st === 'lobby' && !S.seats[i]) {
          S.seats[S.seat] = '';
          S.seats[i] = S.me;
          seatPeople();
          hooks.lobby();
        }
      } else {
        S.want = i;
      }
      sentAt = 0;
    },
    leave() {
      dead = true;
      sim.remote = false;
      link.leave();
    },
  });
}
