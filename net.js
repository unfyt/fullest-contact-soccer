// Online play. One player's browser (the host) runs the real match. Everyone else is a guest: they run the
// same sim a moment ahead with their own input applied at once, and are corrected by the host's snapshots. If
// the host goes, the next player takes over.
//
// How messages travel is in net/transport.js, and how input is packed is in net/input.js. Messages may be
// lost, so each one carries the full current state and only the newest matters.
//
// What's in a message. The names are short because it's sent about 28 times a second:
//   n    their name
//   w    the seat they want, or -1
//   c    how they look
// From a guest, during play:
//   i    [the number of the last input, the last few inputs]
// From the host:
//   e       epoch: goes up by one each time someone takes over, so the newest host wins
//   b       when they became the host, to settle it when two have the same epoch
//   seats   who's in each seat
//   st      'lobby' or 'play'
//   pl      where it's played
//   nm, lk  everyone's names and looks, by seat
//   tu      the settings that affect play
//   s       the match, from sim.save()
//   a       the last input the host has used from each seat
//   ev      the last few effects, each with a number
import { STEP } from './sim.js';
import { connect } from './net/transport.js';
import { fold, pack, unpack } from './net/input.js';
import { nameStrangers } from './net/names.js';

// Change the number when messages or saves change shape, so old and new versions never meet
const ROOM = 'match28-';

// Everything below is in milliseconds, unless it says otherwise
const SEND_EVERY = { play: 35, lobby: 200 };
const BOT_AFTER = 2500; // someone gone this long has a bot playing for them
const SEAT_LOST = 5000; // and this long, they lose their seat
const HOLD_STILL = 1200; // a guest who hasn't heard from the host stops guessing
const HOST_GONE = 3500; // and then someone else takes over
const EFFECTS_FOR = 700; // how long an effect is sent for
const MOST_EFFECTS = 14;
const MOST_BYTES = 3900; // a room allows 4096
const HISTORY = 10; // ticks of input in each message
const MOST_REPLAYED = 45; // ticks a guest can be ahead
const LONGEST_QUEUE = 6; // ticks of someone's input waiting for the host
const TRIM_EVERY = 45; // ticks between checks that a queue isn't just lag
const NO_INPUT = { x: 0, z: 0 };

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'; // none that look like each other
export function newCode() {
  const numbers = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(numbers, (number) => LETTERS[number % LETTERS.length]).join('');
}
// From whatever they typed or pasted, a whole link included
export const cleanCode = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/^.*#/, '')
    .replace(/^play-/, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8);

// Effects a guest shows at once for their own actions, instead of waiting to hear back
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
// Effects nobody else needs to hear about
const QUIET = new Set(['touch', 'up', 'tell', 'spark']);
const isHit = (event) => event.type === 'hit' || event.type === 'stun';

const now = () => performance.now();

// nick() and look() say what your name and looks are now. tune is the names of the settings that affect play.
// hooks are what the screens want to know: lobby, play, event, host, lost, and before and after a correction.
// isOpen: anyone can join, so nobody's typed name is sent or shown, and the host's settings aren't followed.
export async function createSession(options) {
  const { sim, code, hosting, isOpen = false, nick, look = () => '', tune, hooks } = options;
  // What the screens can see
  const session = {
    code,
    isOpen,
    role: 'guest', // or 'host'
    epoch: 0,
    born: 0, // when the host became it, by their clock
    host: '', // who it is
    seats: ['', '', '', ''], // who's in each one
    names: {},
    looks: {},
    st: 'lobby', // or 'play'
    place: 0,
    seat: -1, // yours, or -1 if you're watching
    me: '',
    want: -1, // the seat you've asked for
    waiting: true, // haven't found the host yet
  };

  // Everyone else we've heard from, by id. See meet
  const peers = new Map();
  let dead = false;
  let sentAt = 0;

  // For the host: recent effects, as { at, event }
  let effects = [];
  let lastEffect = 0; // the number of the newest
  // For a guest
  let heardAt = 0; // when the host last said something
  let newestTick = -1; // the newest snapshot used
  let seenEffect = -1; // the newest effect shown
  let inputCount = 0;
  let pending = []; // inputs the host hasn't used yet, as { number, input }
  const recent = []; // the last few, packed, to send
  const shownHits = []; // hits already shown here, as { victim, at }, so the host's copy isn't shown twice

  const link = await connect(ROOM + code, {
    data: onData,
    leave: (id) => {
      peers.delete(id);
      if (id === session.host) {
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
  session.me = link.id;
  if (hosting) {
    becomeHost();
  }
  const joinedAt = now();

  // Have we heard from them in the last while?
  const isHere = (id, within) =>
    id === session.me || (peers.has(id) && now() - peers.get(id).heardAt < within);

  // ---------- A message arrives ----------
  function onData(id, message) {
    if (!message || typeof message !== 'object' || dead) {
      return;
    }
    const peer = peers.get(id) || meet(id);
    peer.heardAt = now();
    peer.name = String(message.n || '').slice(0, 12);
    peer.wants = message.w | 0;
    peer.looks = String(message.c || '').slice(0, 16);
    if (Array.isArray(message.i)) {
      queueInputs(peer, message.i);
    }
    if (isHostToFollow(id, message)) {
      followHost(id, message);
    }
  }

  function meet(id) {
    const peer = {
      heardAt: 0,
      name: '',
      wants: -1,
      looks: '',
      // The rest is for the host
      newest: 0, // the number of the newest input we've had
      used: 0, // and of the last one used
      queue: [], // the ones between, as { number, packed }
      input: null, // what they're pressing now
      ticks: 0, // since the queue was last checked
      shortest: Infinity, // the queue has been since then
    };
    peers.set(id, peer);
    return peer;
  }

  // Inputs come with a short history, so a lost message costs nothing
  function queueInputs(peer, [last, list]) {
    list.forEach((packed, i) => {
      const number = last - list.length + 1 + i;
      if (number > peer.newest) {
        peer.newest = number;
        peer.queue.push({ number, packed });
      }
    });
  }

  // If two people both think they're the host, it's whoever took over last. If neither did, it's whoever has
  // been one for longest, so a match that's already going isn't interrupted
  function isHostToFollow(id, { e: epoch, b: born, seats }) {
    const isHost = epoch && Array.isArray(seats) && seats.length === session.seats.length;
    if (!isHost || epoch < session.epoch) {
      return false;
    }
    if (epoch > session.epoch || id === session.host) {
      return true;
    }
    const isOursQuiet = session.role === 'guest' && now() - heardAt > HOLD_STILL;
    const isOlder = born === session.born ? id < session.host : born < session.born;
    return isOursQuiet || isOlder;
  }

  // ---------- Being a guest ----------
  function followHost(id, message) {
    const isRival = id !== session.host && message.e === session.epoch;
    if (isRival) {
      seenEffect = -1; // they number theirs differently
    }
    if (session.role === 'host' || message.e > session.epoch) {
      session.role = 'guest';
      newestTick = -1;
      pending = [];
      sim.remote = true;
    }
    const isNewHost = session.waiting || session.host !== id;
    const wasPlaying = session.st === 'play';
    const oldSeat = session.seat;
    heardAt = now();
    session.host = id;
    session.epoch = message.e;
    session.born = message.b;
    session.waiting = false;
    session.seats = message.seats;
    session.names = isOpen ? nameStrangers(session.seats) : message.nm || {};
    session.looks = message.lk || {};
    session.place = message.pl | 0;
    session.seat = session.seats.indexOf(session.me);
    session.st = message.st;
    if (message.tu && !isOpen) {
      tune.forEach((name, i) => {
        sim.tune[name] = message.tu[i];
      });
    }

    if (session.st === 'play') {
      if (!wasPlaying || oldSeat !== session.seat) {
        sim.remote = true;
        hooks.play();
      }
      const isNews = message.s && (message.s[0] > newestTick || isNewHost);
      if (isNews) {
        newestTick = message.s[0];
        correct(message.s, message.a?.[session.seat] || 0);
      }
      showEffects(message.ev || []);
    }
    hooks.lobby();
  }

  // Jump to the host's truth, then replay what we've pressed since. The view glides over any difference.
  function correct(snapshot, used) {
    hooks.before();
    sim.load(snapshot);
    sim.remote = true;
    pending = pending.filter(({ number }) => number > used).slice(-MOST_REPLAYED);
    for (const { input } of pending) {
      playTick(input);
    }
    sim.events.length = 0;
    hooks.after();
  }

  function playTick(input) {
    if (session.seat >= 0) {
      sim.players[session.seat].input = input;
    }
    sim.step();
  }

  function showEffects(events) {
    // Just arrived, so these are old news
    if (seenEffect < 0) {
      seenEffect = events.length ? events.at(-1).id : 0;
      return;
    }
    const fresh = events.filter((event) => event.id > seenEffect);
    for (const event of fresh) {
      seenEffect = event.id;
      if (!alreadyShown(event)) {
        hooks.event(event);
      }
    }
  }

  function alreadyShown(event) {
    if (event.by !== session.seat || !OWN.has(event.type)) {
      return false;
    }
    if (!isHit(event)) {
      return true;
    }
    // We might have thought we missed, so only the ones we did show
    while (shownHits.length && now() - shownHits[0].at > 1500) {
      shownHits.shift();
    }
    const shown = shownHits.findIndex(({ victim }) => victim === event.victim);
    if (shown < 0) {
      return false;
    }
    shownHits.splice(shown, 1);
    return true;
  }

  function stepAsGuest(input) {
    // Out of touch for a while? Hold still instead of guessing further
    if (now() - heardAt > HOLD_STILL) {
      sim.events.length = 0;
      return [];
    }
    // Rounded the same way the host will see it, or we'd drift apart
    const packed = pack(input);
    const asSent = unpack(packed);
    inputCount++;
    pending.push({ number: inputCount, input: asSent });
    recent.push(packed);
    if (recent.length > HISTORY) {
      recent.shift();
    }
    sim.remote = true;
    playTick(asSent);

    const isMine = (event) => session.seat >= 0 && event.by === session.seat && OWN.has(event.type);
    const events = sim.events.splice(0).filter(isMine);
    for (const event of events) {
      if (isHit(event)) {
        shownHits.push({ victim: event.victim, at: now() });
      }
    }
    return events;
  }

  // ---------- Being the host ----------
  function becomeHost() {
    session.role = 'host';
    session.epoch = 1;
    session.born = Date.now();
    session.host = session.me;
    session.seats = [session.me, '', '', ''];
    session.seat = 0;
    session.waiting = false;
  }

  function stepAsHost(input) {
    sim.remote = false;
    session.seats.forEach((id, seat) => {
      const player = sim.players[seat];
      player.human = !!id && isHere(id, BOT_AFTER);
      if (id === session.me) {
        player.input = input;
      } else if (player.human) {
        player.input = nextInput(peers.get(id));
      }
    });
    sim.step();
    const events = sim.events.splice(0);
    keepEffects(events);
    return events;
  }

  function nextInput(peer) {
    const { queue } = peer;
    while (queue.length > LONGEST_QUEUE) {
      catchUp(queue);
    }
    // A queue that never empties is pure lag, so trim it
    peer.shortest = Math.min(peer.shortest, queue.length);
    peer.ticks++;
    if (peer.ticks >= TRIM_EVERY) {
      if (peer.shortest > 2) {
        catchUp(queue);
      }
      peer.shortest = Infinity;
      peer.ticks = 0;
    }
    if (queue.length) {
      const { number, packed } = queue.shift();
      peer.used = number;
      peer.input = unpack(packed);
    }
    return { ...(peer.input || NO_INPUT) };
  }

  // Do the two oldest inputs as one
  function catchUp(queue) {
    const oldest = queue.shift();
    queue[0].packed = fold(oldest.packed, queue[0].packed);
  }

  // To send, for a little while
  function keepEffects(events) {
    const time = now();
    for (const event of events) {
      if (!QUIET.has(event.type)) {
        lastEffect++;
        effects.push({ at: time, event: { id: lastEffect, ...rounded(event) } });
      }
    }
    effects = effects.filter(({ at }) => time - at < EFFECTS_FOR).slice(-MOST_EFFECTS);
  }

  function rounded(event) {
    const copy = {};
    for (const name in event) {
      const value = event[name];
      copy[name] = typeof value === 'number' ? Math.round(value * 100) / 100 : value;
    }
    return copy;
  }

  // ---------- Who sits where ----------
  function seatPeople() {
    const { seats, me } = session;
    const before = seats.join();
    seats.forEach((id, seat) => {
      if (id && !isHere(id, SEAT_LOST)) {
        seats[seat] = '';
      }
    });
    for (const [id, peer] of peers) {
      if (isHere(id, 3000)) {
        seatPeer(id, peer.wants);
      }
    }

    session.names = isOpen ? nameStrangers(seats) : {};
    session.looks = {};
    seats.forEach((id, seat) => {
      if (!id) {
        return;
      }
      const isMe = id === me;
      const looks = isMe ? look() : peers.get(id)?.looks;
      if (!isOpen) {
        session.names[seat] = isMe ? nick() : peers.get(id)?.name || 'Player';
      }
      if (looks) {
        session.looks[seat] = looks;
      }
    });
    session.seat = seats.indexOf(me);
    if (seats.join() !== before) {
      hooks.lobby();
    }
  }

  // Where they asked for, if it's free. Otherwise against the host first, then with them
  function seatPeer(id, wants) {
    const { seats } = session;
    const isFree = (seat) => seat >= 0 && seat < seats.length && !seats[seat];
    const current = seats.indexOf(id);
    if (current < 0) {
      const seat = isFree(wants) ? wants : [2, 1, 3, 0].find(isFree);
      if (seat !== undefined) {
        seats[seat] = id;
      }
    } else if (session.st === 'lobby' && isFree(wants)) {
      seats[current] = '';
      seats[wants] = id;
    }
  }

  // The host is gone. The first person still here, in seat order, carries on from their own copy
  function takeOver() {
    if (dead || session.role === 'host' || session.waiting) {
      return;
    }
    const oldHost = session.host;
    const next = session.seats.find((id) => id && id !== oldHost && isHere(id, 4000));
    heardAt = now(); // give them a moment
    if (next !== session.me) {
      return;
    }
    session.role = 'host';
    session.epoch++;
    session.born = Date.now();
    session.seats = session.seats.map((id) => (id === oldHost ? '' : id));
    session.host = session.me;
    lastEffect = seenEffect + 50; // past any the old host sent that we never saw
    effects = [];
    pending = [];
    sim.remote = false;
    // Bots' plans aren't in the save
    for (const player of sim.players) {
      player.plan = null;
      player.recv = null;
    }
    for (const peer of peers.values()) {
      peer.queue = [];
    }
    hooks.lobby();
    hooks.host();
  }

  // ---------- Sending ----------
  // Call often. It sends only as often as SEND_EVERY says
  function pump() {
    const time = now();
    const every = session.st === 'play' ? SEND_EVERY.play : SEND_EVERY.lobby;
    if (dead || time - sentAt < every) {
      return;
    }
    sentAt = time;
    const message = { n: isOpen ? '' : nick(), w: session.want, c: look() };
    if (session.role === 'host') {
      seatPeople();
      addHostNews(message);
    } else {
      if (session.st === 'play' && recent.length) {
        message.i = [inputCount, recent];
      }
      if (!session.waiting && time - heardAt > HOST_GONE && link.alive()) {
        takeOver();
      }
    }
    link.send(message);
  }

  function addHostNews(message) {
    message.e = session.epoch;
    message.b = session.born;
    message.seats = session.seats;
    message.st = session.st;
    message.pl = session.place;
    message.nm = session.names;
    message.lk = session.looks;
    message.tu = tune.map((name) => sim.tune[name]);
    if (session.st !== 'play') {
      return;
    }
    message.s = sim.save();
    message.a = session.seats.map((id) => peers.get(id)?.used || 0);
    message.ev = effects.map(({ event }) => event);
    while (message.ev.length && JSON.stringify(message).length > MOST_BYTES) {
      message.ev.shift();
    }
  }

  // ---------- What the screens can do ----------
  return Object.assign(session, {
    pump,
    becomeHost, // when nobody else is
    // One tick of the match. Returns the effects to show
    step: (input) => (session.role === 'host' ? stepAsHost(input) : stepAsGuest(input)),
    waitingFor: () => (now() - joinedAt) / 1000, // seconds
    lag: () => pending.length * STEP * 1000,
    // place: where it's played, which is only for looks
    start(place = 0) {
      session.st = 'play';
      session.place = place;
      sim.remote = false;
      session.seats.forEach((id, seat) => {
        sim.players[seat].human = !!id;
      });
      sim.newMatch();
      sim.events.length = 0;
      effects = [];
    },
    // Ask for a seat. The host just takes it
    pick(seat) {
      const { seats } = session;
      if (session.role !== 'host') {
        session.want = seat;
      } else if (session.st === 'lobby' && !seats[seat]) {
        seats[session.seat] = '';
        seats[seat] = session.me;
        seatPeople();
        hooks.lobby();
      }
      sentAt = 0; // tell everyone now
    },
    leave() {
      dead = true;
      sim.remote = false;
      link.leave();
    },
  });
}
