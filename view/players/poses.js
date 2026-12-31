// How every move looks: where the arms, legs and top half go. view/players/characters.js does the rest of the
// body, and eases everyone from one pose to the next. No Three.js in here, only angles, so
// tests/moves.test.js can check that every move in the rules has one.
import { BARGE } from '../../sim/rules.js';
import { SMACK } from '../../sim/characters/coach.js';
import { RODEO } from '../../sim/characters/cowboy.js';
import { HAT } from '../../sim/characters/magician.js';

// By the move's name in MOVES (sim/player.js).
//   pose(j): ease(part, axis, angle) moves a joint toward an angle. j has the arms (aL, aR), legs (lL, lR),
//     top half (top) and feet (root),
//     the move itself (act), sw for the swing of a run, and burst for bits of paper.
//   over: it goes on top of running, for moves you do on the move. Without it, the pose is the whole body's.
//   fists: how big they get, and how far they shoot out of the sleeves. turns: it twists the top half itself.
export const POSES = {
  // Everyone
  dive: {
    fists: [0.8, -0.12],
    pose({ ease, root, top, aL, aR, lL, lR, ready }) {
      // the crouch
      if (ready) {
        ease(top, 'x', 0.95);
        ease(aL, 'x', 1.3);
        ease(aR, 'x', 1.3);
        ease(lL, 'x', -0.9);
        ease(lR, 'x', 0.6);
        root.y -= 0.22;
        return;
      }
      ease(aL, 'x', 1.25);
      ease(aR, 'x', 1.25);
      ease(aL, 'z', -0.7);
      ease(aR, 'z', 0.7);
      ease(lL, 'x', 0.3);
      ease(lR, 'x', -0.1);
      ease(top, 'x', 0);
    },
  },
  punch: {
    fists: [1.9, 0.3],
    turns: true,
    pose({ act, ease, top, aL, aR, lL, lR }) {
      // n: which punch of the three
      const n = act.n;
      ease(aL, 'x', n ? 0.7 + n * 0.2 : -2);
      ease(aR, 'x', n === 0 ? 0.7 : n === 2 ? -2.25 : -2);
      ease(aL, 'z', n ? -0.6 : 0.1);
      ease(aR, 'z', n ? -0.1 : 0.5);
      ease(top, 'y', n === 2 ? 0.15 : n ? 0.5 : -0.5);
      ease(lL, 'x', 0.9);
      ease(lR, 'x', -0.6);
      ease(top, 'x', 0.55);
    },
  },
  step: {
    pose({ act, p, ease, top, aL, aR, lL, lR }) {
      const s = Math.sin(act.n - p.face);
      ease(top, 'z', s * -0.5);
      ease(top, 'x', Math.cos(act.n - p.face) * 0.4);
      ease(aL, 'z', -1);
      ease(aR, 'z', 1);
      ease(lL, 'z', s * 0.5);
      ease(lR, 'z', s * 0.5);
    },
  },
  roll: {
    pose({ act, ease, root, top, arms, legs }) {
      // the tumble itself is in animateChar
      for (const m of arms) {
        ease(m, 'x', -1.9);
      }
      for (const m of legs) {
        ease(m, 'x', -1.8);
      }
      ease(top, 'x', 0.9);
      root.y -= Math.sin((act.t / act.dur) * Math.PI) * 0.3;
    },
  },
  hop: {
    pose({ act, ease, root, top, legs, aL, aR }) {
      ease(top, 'x', 0.7);
      ease(aL, 'z', -0.9);
      ease(aR, 'z', 0.9);
      for (const m of legs) {
        ease(m, 'x', -0.7);
      }
      root.y += Math.sin((act.t / act.dur) * Math.PI) * 0.35;
    },
  },
  party: {
    turns: true,
    pose({ ease, root, top, arms, legs, dt, burst, fun, team }) {
      ease(top, 'z', 0);
      fun.limbs(ease, arms, legs, top);
      if (dt && Math.random() < dt * 14) {
        burst(root.x, 0.1, root.z, 1, [0xfff4dc, team], 2, 0.15, 0.4);
      }
    },
  },
  barge: {
    fists: [1.5, 0.12],
    over: true,
    pose({ act, ease, root, top, aL, aR }) {
      // shoulder first
      const go = act.t < BARGE.dur;
      ease(top, 'x', go ? 0.75 : 0.35);
      ease(top, 'y', go ? 0.9 : -0.6);
      ease(aL, 'x', go ? -0.5 : 0.6);
      ease(aR, 'x', 0.8);
      ease(aL, 'z', -0.2);
      ease(aR, 'z', 0.7);
      if (!go) {
        root.y -= 0.18;
      }
    },
  },
  // The cowboy
  drag: {
    fists: [1.3, 0.1],
    over: true,
    pose({ ease, top, aL, aR }) {
      ease(aL, 'x', 1.5);
      ease(aR, 'x', 1.2);
      ease(top, 'x', 0.55);
    },
  },
  rodeo: {
    fists: [1.5, 0.15],
    over: true,
    pose({ act, ease, top, aL, aR }) {
      const w = act.t * RODEO.spin;
      ease(aR, 'x', -3 + Math.sin(w) * 0.3);
      ease(aR, 'z', Math.cos(w) * 0.3);
      ease(aL, 'x', 0.2);
      ease(aL, 'z', -1);
      ease(top, 'z', Math.sin(w) * 0.12);
    },
  },
  // The luchador
  parry: {
    fists: [1.5, 0.12],
    pose({ ease, root, top, aL, aR, lL, lR }) {
      ease(aL, 'x', -1.45);
      ease(aR, 'x', -1.75);
      ease(aL, 'z', 0.95);
      ease(aR, 'z', -0.95);
      ease(top, 'x', 0.15);
      ease(lL, 'x', 0);
      ease(lR, 'x', 0);
      ease(lL, 'z', -0.45);
      ease(lR, 'z', 0.45);
      root.y -= 0.08;
    },
  },
  carry: {
    fists: [1.35, 0.12],
    pose({ ease, top, aL, aR, lL, lR, sw }) {
      ease(aL, 'x', -3);
      ease(aR, 'x', -3);
      ease(aL, 'z', 0.1);
      ease(aR, 'z', -0.1);
      ease(top, 'x', -0.1);
      ease(lL, 'x', -sw * 1.2);
      ease(lR, 'x', sw * 1.2);
      ease(lL, 'z', -0.2);
      ease(lR, 'z', 0.2);
    },
  },
  lariat: {
    fists: [1.7, 0.2],
    pose({ ease, top, aL, aR, lL, lR }) {
      ease(aL, 'x', 0);
      ease(aR, 'x', 0);
      ease(aL, 'z', -1.55);
      ease(aR, 'z', 1.55);
      ease(top, 'x', 0.3);
      ease(lL, 'x', 1);
      ease(lR, 'x', -0.9);
    },
  },
  slam: {
    fists: [1.8, 0.2],
    pose({ act, ease, top, aL, aR, lL, lR }) {
      const k2 = 1 - act.t / act.dur;
      ease(aL, 'x', -1.5 - k2 * 2.4);
      ease(aR, 'x', -1.5 - k2 * 2.4);
      ease(aL, 'z', 0);
      ease(aR, 'z', 0);
      ease(top, 'x', 0.4 - k2 * 1.3);
      ease(lL, 'x', 0);
      ease(lR, 'x', 0);
    },
  },
  // The magician
  cast: {
    fists: [1.35, 0.12],
    pose({ ease, root, top, aL, aR, lL, lR, dt, burst }) {
      ease(aL, 'x', -2.7);
      ease(aR, 'x', -0.6);
      ease(aR, 'z', 0.7);
      ease(top, 'x', -0.2);
      ease(lL, 'x', 0);
      ease(lR, 'x', 0);
      if (dt) {
        burst(root.x, 2.4, root.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.14, 0.4);
      }
    },
  },
  levitate: {
    fists: [1.35, 0.12],
    pose({ ease, top, aL, aR, lL, lR, dt, time, ball, burst }) {
      const w = Math.sin(time * 9) * 0.12;
      ease(aL, 'x', -2.2 + w);
      ease(aR, 'x', -2.2 - w);
      ease(aL, 'z', -0.35);
      ease(aR, 'z', 0.35);
      ease(top, 'x', -0.2);
      ease(lL, 'x', 0);
      ease(lR, 'x', 0);
      if (dt) {
        burst(ball.x, ball.y - 0.3, ball.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.15, 0.4);
      }
    },
  },
  hat: {
    fists: [1.35, 0.12],
    over: true,
    pose({ ease, aR }) {
      // holding it on
      ease(aR, 'x', -2.9);
      ease(aR, 'z', -0.35);
    },
  },
  // The coach
  sub: {
    fists: [1.35, 0.12],
    over: true,
    pose({ ease, top, aL, aR }) {
      // holding the sign up
      ease(aL, 'x', -3);
      ease(aR, 'x', -3);
      ease(aL, 'z', -0.25);
      ease(aR, 'z', 0.25);
      ease(top, 'x', -0.12);
    },
  },
  smack: {
    fists: [1.4, 0.12],
    over: true,
    pose({ act, ease, top, aL, aR, lL, lR, sw }) {
      const go = act.header;
      const u = go ? 1 - act.t / SMACK.swing : 0;
      ease(aL, 'x', -0.25);
      ease(aL, 'z', -1.6);
      ease(aR, 'x', 0.7);
      ease(aR, 'z', 0.7);
      ease(top, 'x', 0.25);
      ease(lL, 'x', -sw * 1.2);
      ease(lR, 'x', sw * 1.2);
      if (go) {
        top.rotation.y = -0.9 + Math.min(1, u * 1.7) * 2.9;
      } else {
        ease(top, 'y', -0.9);
      }
    },
  },
  punt: {
    fists: [1.35, 0.12],
    over: true,
    pose({ ease, top, aL, aR, lL, lR }) {
      ease(lR, 'x', 1.7);
      ease(lL, 'x', -0.3);
      ease(top, 'x', -0.45);
      ease(aL, 'x', -1.4);
      ease(aR, 'x', 1.2);
    },
  },
};

// The same dive for everyone, but a character can hold themselves differently in it
export const DIVES = {
  // leading with the elbow
  luchador({ ease, aL }) {
    ease(aL, 'x', -1.2);
    ease(aL, 'z', -1.3);
  },
};

// What a character is wearing or holding, when a move changes it. Runs every frame, so it can go back to
// normal after
export const PROPS = {
  // the clipboard, big enough to see coming
  coach({ held }, { kind, k }) {
    const on = kind === 'smack';
    if (on || held.scale.x > 1.001) {
      held.scale.setScalar(held.scale.x + ((on ? 2 : 1) - held.scale.x) * k);
    }
  },
  magician({ worn: h }, { kind, act, k, time }) {
    // the ball's in there
    const on = kind === 'hat' && act.t < HAT.hold ? 1 : 0;
    if (!on && h.scale.x <= 1.001) {
      return;
    }
    const j = Math.sin(time * 17) * 0.09 * on;
    const to = 1 + on * 0.65 + j;
    h.scale.x += (to - h.scale.x) * k;
    h.scale.z = h.scale.x;
    h.scale.y += (1 + on * 0.75 - j - h.scale.y) * k;
    h.rotation.z = Math.sin(time * 12) * 0.16 * on;
    if (!on && h.scale.x < 1.01) {
      h.scale.setScalar(1);
    }
  },
};

// Celebrations. x, z and y tip and turn the whole body, lift moves it off the ground. g is seconds in. The
// names are in sim/rules.js
export const PARTIES = {
  fish: (g) => ({
    x: 1.5,
    z: Math.sin(g * 19) * 0.45,
    lift: -0.42 + Math.abs(Math.sin(g * 9.5)) * 0.45,
    limbs(e, [aL, aR], [lL, lR], top) {
      const w = Math.sin(g * 19) * 0.5;
      e(aL, 'x', 0.1);
      e(aR, 'x', 0.1);
      e(aL, 'z', -0.35 + w * 0.4);
      e(aR, 'z', 0.35 + w * 0.4);
      e(lL, 'x', w);
      e(lR, 'x', w);
      e(top, 'x', -w * 0.7);
    },
  }),
  slide: () => ({
    x: -0.25,
    z: 0,
    lift: -0.42,
    limbs(e, [aL, aR], [lL, lR], top) {
      e(aL, 'x', -2.3);
      e(aR, 'x', -2.3);
      e(aL, 'z', -0.8);
      e(aR, 'z', 0.8);
      e(lL, 'x', 1.55);
      e(lR, 'x', 1.55);
      e(top, 'x', -0.35);
    },
  }),
  spin: (g) => ({
    x: 3.05,
    y: g * 15,
    z: 0,
    lift: 0.22,
    limbs(e, [aL, aR], [lL, lR], top) {
      e(aL, 'x', -2.6);
      e(aR, 'x', -2.6);
      e(aL, 'z', -0.7);
      e(aR, 'z', 0.7);
      e(lL, 'z', -1);
      e(lR, 'z', 1);
      e(top, 'x', 0);
    },
  }),
  robot: (g) => {
    const q = Math.floor(g * 4.5);
    const s = q % 2 ? 1 : -1;
    return {
      x: 0,
      z: 0,
      lift: 0,
      limbs(e, [aL, aR], [lL, lR], top) {
        e(aL, 'x', s > 0 ? -1.57 : 0);
        e(aR, 'x', s > 0 ? 0 : -1.57);
        e(aL, 'z', q % 4 === 1 ? -1.4 : 0);
        e(aR, 'z', q % 4 === 2 ? 1.4 : 0);
        e(top, 'y', s * 0.6);
        e(top, 'x', q % 4 === 3 ? 0.6 : 0);
        e(lL, 'x', s * 0.3);
        e(lR, 'x', -s * 0.3);
      },
    };
  },
  bump: (g) => {
    const j = g < 0.55 ? 0 : Math.abs(Math.sin(((g - 0.55) / 0.55) * Math.PI));
    return {
      x: 0,
      z: 0,
      lift: j * 0.95,
      out: j * 0.32,
      limbs(e, [aL, aR], [lL, lR], top) {
        e(top, 'x', -0.45 * j);
        e(aL, 'x', -0.6 - j * 2);
        e(aR, 'x', -0.6 - j * 2);
        e(aL, 'z', -0.7);
        e(aR, 'z', 0.7);
        e(lL, 'x', j * 0.9);
        e(lR, 'x', j * 0.9);
      },
    };
  },
  row: (g) => {
    const w = Math.sin(g * 5.5);
    return {
      x: 0,
      z: 0,
      lift: -0.5,
      limbs(e, [aL, aR], [lL, lR], top) {
        e(top, 'x', w * 0.55);
        e(aL, 'x', -1.3 + w * 0.7);
        e(aR, 'x', -1.3 + w * 0.7);
        e(aL, 'z', -0.2);
        e(aR, 'z', 0.2);
        e(lL, 'x', -1.5);
        e(lR, 'x', -1.5);
      },
    };
  },
  five: (g) => ({
    x: 0,
    z: 0,
    lift: 0,
    limbs(e, [aL, aR], [lL, lR], top) {
      const w = Math.min(1, g / 0.75);
      const go = g > 0.85;
      e(aR, 'x', go ? -1.8 : -3.1 * w - 0.4);
      e(aR, 'z', 0.2);
      e(aL, 'x', 0.4);
      e(aL, 'z', -0.3);
      e(top, 'y', go ? 0.7 : -0.7 * w);
      e(top, 'x', go ? 0.4 : -0.35 * w);
      e(lL, 'x', -0.4);
      e(lR, 'x', 0.4);
    },
  }),
};
