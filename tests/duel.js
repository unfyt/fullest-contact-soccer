// Two people facing each other, for the tests that play one move at a time from set positions.
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
await RAPIER.init();

export const newSim = () => createSim(RAPIER);
// Everyone else is far away and still
export function duel(gap = 1.6) {
  const s = newSim();
  s.newMatch();
  for (const p of s.players) {
    p.human = true;
  }
  while (s.phase !== 'play') {
    s.step();
  }
  const put = (i, x, z) => s.players[i].body.setTranslation({ x, y: 0.9, z }, true);
  put(0, 0, 4);
  put(2, 0, 4 - gap);
  put(1, -9, 14);
  put(3, 9, -14);
  s.ball.setTranslation({ x: 9, y: 1, z: 13 }, true);
  s.itemT = s.prankT = 999;
  const [me, , foe] = s.players;
  me.face = Math.PI;
  const seen = [];
  const run = (ticks, fire = () => false) => {
    for (let i = 0; i < ticks; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      me.input.fire = fire(i);
      s.step();
      seen.push(...s.events.splice(0));
    }
  };
  return { s, me, foe, seen, run };
}
export const mash = (i) => i % 8 < 3;
// The same, as a character. tick() takes what you do and what they do
export const as = (item, gap) => {
  const d = duel(gap);
  d.me.item = item;
  d.me.ammo = 5;
  d.tick = (mine = {}, theirs = {}) => {
    for (const p of d.s.players) {
      p.input = { x: 0, z: 0 };
    }
    d.me.input = { x: 0, z: 0, ...mine };
    d.foe.input = { x: 0, z: 0, ...theirs };
    d.s.step();
    d.seen.push(...d.s.events.splice(0));
  };
  d.has = (type) => d.seen.some((e) => e.type === type);
  return d;
};
export const run3 = { z: -0.7 };
export const swing = (i) => ({ ...run3, fire: i < 3 });
// Sprinting at them and diving
export const dash = (item, gap = 3.2) => {
  const d = as(item, gap);
  d.me.sprint = 1;
  d.go = (n, theirs = () => ({})) => {
    for (let i = 0; i < n; i++) {
      d.tick({ z: -1, fire: i < 3 }, theirs(i));
    }
  };
  return d;
};
