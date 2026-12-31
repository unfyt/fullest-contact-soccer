// Two people facing each other, for the tests that play one move at a time. A test sets them up, plays some
// ticks (60 a second) with the buttons each of them presses, and checks what happened:
//
//   const { foe, play, firstHit } = duel();
//   play(60, mashFire);
//   assert.equal(foe.state, 'down');
//
// You're at the bottom of the court facing up it, and they're in front of you. Everyone else, and the ball, is
// far away and still.
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
await RAPIER.init();

export const newSim = () => createSim(RAPIER);

// ---------- Which way, and how fast ----------
// Up is the way you attack, so running up is a negative z
export const UP = Math.PI;
export const DOWN = 0;
export const LEFT = -Math.PI / 2;
export const RIGHT = Math.PI / 2;
export const JOG = 0.7;
export const SPRINT = 1;

// ---------- Buttons: what's pressed on each tick ----------
export const tapFire = (tick) => ({ fire: tick < 3 });
export const mashFire = (tick) => ({ fire: tick % 8 < 3 });
export const mashKick = (tick) => ({ kick: tick % 6 < 3 });
export const jogAndFire = (tick) => ({ z: -JOG, fire: tick < 3 });
// From this tick until just before that one
export const fireFrom = (from, to) => (tick) => ({ fire: tick >= from && tick < to });
export const dodgeFrom = (from, to, way) => (tick) => ({ dodge: tick >= from && tick < to, way });

const pressedAt = (buttons, tick) => (typeof buttons === 'function' ? buttons(tick) : buttons);

// ---------- The two of them ----------
// gap: metres between you. as: which character you are, with uses to spare
export function duel({ gap = 1.6, as = null } = {}) {
  const sim = newSim();
  sim.newMatch();
  for (const player of sim.players) {
    player.human = true;
  }
  while (sim.phase !== 'play') {
    sim.step();
  }
  sim.itemT = 999; // no crates, and nothing from the crowd
  sim.prankT = 999;
  sim.events.length = 0;

  const [me, mate, foe, foesMate] = sim.players;
  place(me, 0, 4);
  place(foe, 0, 4 - gap);
  place(mate, -9, 14);
  place(foesMate, 9, -14);
  me.face = UP;
  become(me, as);

  const events = []; // everything that has happened so far

  // Buttons are an object to hold down, or a function of the tick, counted from the start of this call
  function play(ticks, mine = {}, theirs = {}) {
    for (let tick = 0; tick < ticks; tick++) {
      for (const player of sim.players) {
        player.input = { x: 0, z: 0 };
      }
      Object.assign(me.input, pressedAt(mine, tick));
      Object.assign(foe.input, pressedAt(theirs, tick));
      sim.step();
      events.push(...sim.events.splice(0));
    }
  }
  // Stops as soon as it's true, and says how many ticks that took. The most if it never was
  function playUntil(isDone, most, mine = {}, theirs = {}) {
    let ticks = 0;
    while (!isDone() && ticks < most) {
      const now = ticks;
      play(
        1,
        () => pressedAt(mine, now),
        () => pressedAt(theirs, now),
      );
      ticks++;
    }
    return ticks;
  }

  const all = (type) => events.filter((event) => event.type === type);
  const duelists = {
    sim,
    me,
    mate,
    foe,
    foesMate,
    events,
    play,
    playUntil,
    all,
    has: (type) => all(type).length > 0,
    firstHit: () => all('hit')[0],
    placeBall(x, z, y = 0.42) {
      sim.ball.setTranslation({ x, y, z }, true);
      sim.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    },
    // At their feet, on the side they're facing
    giveBall(player) {
      const { x, z } = player.body.translation();
      duelists.placeBall(x + Math.sin(player.face), z + Math.cos(player.face));
      sim.owner = player;
    },
  };
  duelists.placeBall(9, 13, 1);
  return duelists;
}

export const place = (player, x, z) => player.body.setTranslation({ x, y: 0.9, z }, true);
export function become(player, item, uses = 5) {
  player.item = item;
  player.ammo = item ? uses : 0;
}

// You, sprinting at them and diving. dive(ticks, theirs) plays it
export function diver({ gap = 3.2, as = null } = {}) {
  const duelists = duel({ gap, as });
  duelists.me.sprint = 1;
  const dive = (tick) => ({ z: -SPRINT, fire: tick < 3 });
  return { ...duelists, dive: (ticks, theirs) => duelists.play(ticks, dive, theirs) };
}

// ---------- Measuring ----------
export const positionOf = (player) => player.body.translation();
export const speedOf = (body) => Math.hypot(body.linvel().x, body.linvel().z);
export const headingOf = (body) => Math.atan2(body.linvel().x, body.linvel().z);
// How far apart two directions are, whichever way round is shorter
export const angleBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
export const average = (numbers) => numbers.reduce((sum, number) => sum + number, 0) / numbers.length;
