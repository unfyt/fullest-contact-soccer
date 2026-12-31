// How every move looks: where the arms, legs and top half go. view/players/characters.js does the rest of the
// body, and eases everyone from one pose to the next. No Three.js in here, only angles, so
// tests/moves.test.js can check that every move in the rules has one.
import { BARGE } from '../../sim/rules.js';
import { SMACK } from '../../sim/characters/coach.js';
import { RODEO } from '../../sim/characters/cowboy.js';
import { HAT } from '../../sim/characters/magician.js';

// By the move's name in MOVES (sim/player.js).
//   pose    bends the joints. What it's given is in poseKit in view/players/characters.js:
//             bend(joint, { x, y, z })   ease a joint toward these angles
//             leftArm, rightArm, leftLeg, rightLeg, and top for the top half
//             root                       where they're standing, to move them off it
//             act                        the move itself
//             swing                      where the arms and legs are in a run, -1 to 1
//             burst                      throws bits of paper
//   over    it goes on top of running, for moves you do on the move. Without it, the pose is the whole body's
//   fists   [how big they get, how far they shoot out of the sleeves]
//   turns   it twists the top half itself
export const POSES = {
  // Everyone
  dive: {
    fists: [0.8, -0.12],
    pose({ bend, root, top, leftArm, rightArm, leftLeg, rightLeg, ready }) {
      // the crouch
      if (ready) {
        bend(top, { x: 0.95 });
        bend(leftArm, { x: 1.3 });
        bend(rightArm, { x: 1.3 });
        bend(leftLeg, { x: -0.9 });
        bend(rightLeg, { x: 0.6 });
        root.y -= 0.22;
        return;
      }
      bend(leftArm, { x: 1.25, z: -0.7 });
      bend(rightArm, { x: 1.25, z: 0.7 });
      bend(leftLeg, { x: 0.3 });
      bend(rightLeg, { x: -0.1 });
      bend(top, { x: 0 });
    },
  },
  punch: {
    fists: [1.9, 0.3],
    turns: true,
    pose({ act, bend, top, leftArm, rightArm, leftLeg, rightLeg }) {
      // Left, right, then the haymaker
      const which = act.n;
      if (which === 0) {
        bend(leftArm, { x: -2, z: 0.1 });
        bend(rightArm, { x: 0.7, z: 0.5 });
        bend(top, { x: 0.55, y: -0.5 });
      } else {
        const isHaymaker = which === 2;
        bend(leftArm, { x: 0.7 + which * 0.2, z: -0.6 });
        bend(rightArm, { x: isHaymaker ? -2.25 : -2, z: -0.1 });
        bend(top, { x: 0.55, y: isHaymaker ? 0.15 : 0.5 });
      }
      bend(leftLeg, { x: 0.9 });
      bend(rightLeg, { x: -0.6 });
    },
  },
  step: {
    pose({ act, player, bend, top, leftArm, rightArm, leftLeg, rightLeg }) {
      // Lean the way they're going
      const way = act.n - player.face;
      const sideways = Math.sin(way);
      bend(top, { x: Math.cos(way) * 0.4, z: sideways * -0.5 });
      bend(leftArm, { z: -1 });
      bend(rightArm, { z: 1 });
      bend(leftLeg, { z: sideways * 0.5 });
      bend(rightLeg, { z: sideways * 0.5 });
    },
  },
  roll: {
    pose({ act, bend, root, top, arms, legs }) {
      // the tumble itself is in animateChar
      for (const arm of arms) {
        bend(arm, { x: -1.9 });
      }
      for (const leg of legs) {
        bend(leg, { x: -1.8 });
      }
      bend(top, { x: 0.9 });
      root.y -= Math.sin((act.t / act.dur) * Math.PI) * 0.3;
    },
  },
  hop: {
    pose({ act, bend, root, top, legs, leftArm, rightArm }) {
      bend(top, { x: 0.7 });
      bend(leftArm, { z: -0.9 });
      bend(rightArm, { z: 0.9 });
      for (const leg of legs) {
        bend(leg, { x: -0.7 });
      }
      root.y += Math.sin((act.t / act.dur) * Math.PI) * 0.35;
    },
  },
  party: {
    turns: true,
    pose({ bend, root, top, arms, legs, seconds, burst, party, team }) {
      bend(top, { z: 0 });
      party.limbs(bend, arms, legs, top);
      if (seconds && Math.random() < seconds * 14) {
        burst(root.x, 0.1, root.z, 1, [0xfff4dc, team], 2, 0.15, 0.4);
      }
    },
  },
  barge: {
    fists: [1.5, 0.12],
    over: true,
    pose({ act, bend, root, top, leftArm, rightArm }) {
      bend(rightArm, { x: 0.8, z: 0.7 });
      const charging = act.t < BARGE.dur;
      if (charging) {
        // Shoulder first
        bend(top, { x: 0.75, y: 0.9 });
        bend(leftArm, { x: -0.5, z: -0.2 });
      } else {
        bend(top, { x: 0.35, y: -0.6 });
        bend(leftArm, { x: 0.6, z: -0.2 });
        root.y -= 0.18;
      }
    },
  },
  // The cowboy
  drag: {
    fists: [1.3, 0.1],
    over: true,
    pose({ bend, top, leftArm, rightArm }) {
      bend(leftArm, { x: 1.5 });
      bend(rightArm, { x: 1.2 });
      bend(top, { x: 0.55 });
    },
  },
  rodeo: {
    fists: [1.5, 0.15],
    over: true,
    pose({ act, bend, top, leftArm, rightArm }) {
      const turn = act.t * RODEO.spin;
      bend(rightArm, { x: -3 + Math.sin(turn) * 0.3, z: Math.cos(turn) * 0.3 });
      bend(leftArm, { x: 0.2, z: -1 });
      bend(top, { z: Math.sin(turn) * 0.12 });
    },
  },
  // The luchador
  parry: {
    fists: [1.5, 0.12],
    pose({ bend, root, top, leftArm, rightArm, leftLeg, rightLeg }) {
      bend(leftArm, { x: -1.45, z: 0.95 });
      bend(rightArm, { x: -1.75, z: -0.95 });
      bend(top, { x: 0.15 });
      bend(leftLeg, { x: 0, z: -0.45 });
      bend(rightLeg, { x: 0, z: 0.45 });
      root.y -= 0.08;
    },
  },
  carry: {
    fists: [1.35, 0.12],
    pose({ bend, top, leftArm, rightArm, leftLeg, rightLeg, swing }) {
      bend(leftArm, { x: -3, z: 0.1 });
      bend(rightArm, { x: -3, z: -0.1 });
      bend(top, { x: -0.1 });
      bend(leftLeg, { x: -swing * 1.2, z: -0.2 });
      bend(rightLeg, { x: swing * 1.2, z: 0.2 });
    },
  },
  lariat: {
    fists: [1.7, 0.2],
    pose({ bend, top, leftArm, rightArm, leftLeg, rightLeg }) {
      bend(leftArm, { x: 0, z: -1.55 });
      bend(rightArm, { x: 0, z: 1.55 });
      bend(top, { x: 0.3 });
      bend(leftLeg, { x: 1 });
      bend(rightLeg, { x: -0.9 });
    },
  },
  slam: {
    fists: [1.8, 0.2],
    pose({ act, bend, top, leftArm, rightArm, leftLeg, rightLeg }) {
      const done = 1 - act.t / act.dur;
      bend(leftArm, { x: -1.5 - done * 2.4, z: 0 });
      bend(rightArm, { x: -1.5 - done * 2.4, z: 0 });
      bend(top, { x: 0.4 - done * 1.3 });
      bend(leftLeg, { x: 0 });
      bend(rightLeg, { x: 0 });
    },
  },
  // The magician
  cast: {
    fists: [1.35, 0.12],
    pose({ bend, root, top, leftArm, rightArm, leftLeg, rightLeg, seconds, burst }) {
      bend(leftArm, { x: -2.7 });
      bend(rightArm, { x: -0.6, z: 0.7 });
      bend(top, { x: -0.2 });
      bend(leftLeg, { x: 0 });
      bend(rightLeg, { x: 0 });
      if (seconds) {
        burst(root.x, 2.4, root.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.14, 0.4);
      }
    },
  },
  levitate: {
    fists: [1.35, 0.12],
    pose({ bend, top, leftArm, rightArm, leftLeg, rightLeg, seconds, time, ball, burst }) {
      const waver = Math.sin(time * 9) * 0.12;
      bend(leftArm, { x: -2.2 + waver, z: -0.35 });
      bend(rightArm, { x: -2.2 - waver, z: 0.35 });
      bend(top, { x: -0.2 });
      bend(leftLeg, { x: 0 });
      bend(rightLeg, { x: 0 });
      if (seconds) {
        burst(ball.x, ball.y - 0.3, ball.z, 1, [0xb06bff, 0xffe36b], 1.5, 0.15, 0.4);
      }
    },
  },
  hat: {
    fists: [1.35, 0.12],
    over: true,
    pose({ bend, rightArm }) {
      // holding it on
      bend(rightArm, { x: -2.9, z: -0.35 });
    },
  },
  // The coach
  sub: {
    fists: [1.35, 0.12],
    over: true,
    pose({ bend, top, leftArm, rightArm }) {
      // holding the sign up
      bend(leftArm, { x: -3, z: -0.25 });
      bend(rightArm, { x: -3, z: 0.25 });
      bend(top, { x: -0.12 });
    },
  },
  smack: {
    fists: [1.4, 0.12],
    over: true,
    pose({ act, bend, top, leftArm, rightArm, leftLeg, rightLeg, swing }) {
      bend(leftArm, { x: -0.25, z: -1.6 });
      bend(rightArm, { x: 0.7, z: 0.7 });
      bend(top, { x: 0.25 });
      bend(leftLeg, { x: -swing * 1.2 });
      bend(rightLeg, { x: swing * 1.2 });
      const swinging = act.header;
      if (swinging) {
        const done = 1 - act.t / SMACK.swing;
        top.rotation.y = -0.9 + Math.min(1, done * 1.7) * 2.9;
      } else {
        bend(top, { y: -0.9 });
      }
    },
  },
  punt: {
    fists: [1.35, 0.12],
    over: true,
    pose({ bend, top, leftArm, rightArm, leftLeg, rightLeg }) {
      bend(rightLeg, { x: 1.7 });
      bend(leftLeg, { x: -0.3 });
      bend(top, { x: -0.45 });
      bend(leftArm, { x: -1.4 });
      bend(rightArm, { x: 1.2 });
    },
  },
};

// The same dive for everyone, but a character can hold themselves differently in it
export const DIVES = {
  // leading with the elbow
  luchador({ bend, leftArm }) {
    bend(leftArm, { x: -1.2, z: -1.3 });
  },
};

// What a character is wearing or holding, when a move changes it. Runs every frame, so it can go back to
// normal after
export const PROPS = {
  // The clipboard doubles in size, so you see it coming
  coach({ held }, { kind, quickness }) {
    const swinging = kind === 'smack';
    if (swinging || held.scale.x > 1.001) {
      const size = swinging ? 2 : 1;
      held.scale.setScalar(held.scale.x + (size - held.scale.x) * quickness);
    }
  },
  // The hat swells and wobbles while the ball's in there
  magician({ worn: hat }, { kind, act, quickness, time }) {
    const full = kind === 'hat' && act.t < HAT.hold;
    if (!full && hat.scale.x <= 1.001) {
      return;
    }
    const wobble = full ? Math.sin(time * 17) * 0.09 : 0;
    const width = full ? 1.65 + wobble : 1;
    const height = full ? 1.75 - wobble : 1;
    hat.scale.x += (width - hat.scale.x) * quickness;
    hat.scale.z = hat.scale.x;
    hat.scale.y += (height - hat.scale.y) * quickness;
    hat.rotation.z = full ? Math.sin(time * 12) * 0.16 : 0;
    if (!full && hat.scale.x < 1.01) {
      hat.scale.setScalar(1);
    }
  },
};

// Celebrations, given how many seconds in they are. The names are in sim/rules.js.
//   x, y, z   tip and turn the whole body
//   lift      moves it off the ground
//   out       and forwards
//   limbs     bends the joints, as a pose does
export const PARTIES = {
  fish: (seconds) => ({
    x: 1.5,
    z: Math.sin(seconds * 19) * 0.45,
    lift: -0.42 + Math.abs(Math.sin(seconds * 9.5)) * 0.45,
    limbs(bend, [leftArm, rightArm], [leftLeg, rightLeg], top) {
      const wriggle = Math.sin(seconds * 19) * 0.5;
      bend(leftArm, { x: 0.1, z: -0.35 + wriggle * 0.4 });
      bend(rightArm, { x: 0.1, z: 0.35 + wriggle * 0.4 });
      bend(leftLeg, { x: wriggle });
      bend(rightLeg, { x: wriggle });
      bend(top, { x: -wriggle * 0.7 });
    },
  }),
  slide: () => ({
    x: -0.25,
    z: 0,
    lift: -0.42,
    limbs(bend, [leftArm, rightArm], [leftLeg, rightLeg], top) {
      bend(leftArm, { x: -2.3, z: -0.8 });
      bend(rightArm, { x: -2.3, z: 0.8 });
      bend(leftLeg, { x: 1.55 });
      bend(rightLeg, { x: 1.55 });
      bend(top, { x: -0.35 });
    },
  }),
  spin: (seconds) => ({
    x: 3.05,
    y: seconds * 15,
    z: 0,
    lift: 0.22,
    limbs(bend, [leftArm, rightArm], [leftLeg, rightLeg], top) {
      bend(leftArm, { x: -2.6, z: -0.7 });
      bend(rightArm, { x: -2.6, z: 0.7 });
      bend(leftLeg, { z: -1 });
      bend(rightLeg, { z: 1 });
      bend(top, { x: 0 });
    },
  }),
  robot: (seconds) => {
    // A new stiff pose each beat, turning from one side to the other
    const beat = Math.floor(seconds * 4.5);
    const side = beat % 2 ? 1 : -1;
    return {
      x: 0,
      z: 0,
      lift: 0,
      limbs(bend, [leftArm, rightArm], [leftLeg, rightLeg], top) {
        bend(leftArm, { x: side > 0 ? -1.57 : 0, z: beat % 4 === 1 ? -1.4 : 0 });
        bend(rightArm, { x: side > 0 ? 0 : -1.57, z: beat % 4 === 2 ? 1.4 : 0 });
        bend(top, { x: beat % 4 === 3 ? 0.6 : 0, y: side * 0.6 });
        bend(leftLeg, { x: side * 0.3 });
        bend(rightLeg, { x: -side * 0.3 });
      },
    };
  },
  bump: (seconds) => {
    // One big jump after another, chest first
    const jump = seconds < 0.55 ? 0 : Math.abs(Math.sin(((seconds - 0.55) / 0.55) * Math.PI));
    return {
      x: 0,
      z: 0,
      lift: jump * 0.95,
      out: jump * 0.32,
      limbs(bend, [leftArm, rightArm], [leftLeg, rightLeg], top) {
        bend(top, { x: -0.45 * jump });
        bend(leftArm, { x: -0.6 - jump * 2, z: -0.7 });
        bend(rightArm, { x: -0.6 - jump * 2, z: 0.7 });
        bend(leftLeg, { x: jump * 0.9 });
        bend(rightLeg, { x: jump * 0.9 });
      },
    };
  },
  row: (seconds) => {
    const pull = Math.sin(seconds * 5.5);
    return {
      x: 0,
      z: 0,
      lift: -0.5,
      limbs(bend, [leftArm, rightArm], [leftLeg, rightLeg], top) {
        bend(top, { x: pull * 0.55 });
        bend(leftArm, { x: -1.3 + pull * 0.7, z: -0.2 });
        bend(rightArm, { x: -1.3 + pull * 0.7, z: 0.2 });
        bend(leftLeg, { x: -1.5 });
        bend(rightLeg, { x: -1.5 });
      },
    };
  },
  five: (seconds) => ({
    x: 0,
    z: 0,
    lift: 0,
    limbs(bend, [leftArm, rightArm], [leftLeg, rightLeg], top) {
      const windup = Math.min(1, seconds / 0.75);
      const slapping = seconds > 0.85;
      bend(rightArm, { x: slapping ? -1.8 : -3.1 * windup - 0.4, z: 0.2 });
      bend(leftArm, { x: 0.4, z: -0.3 });
      bend(top, { x: slapping ? 0.4 : -0.35 * windup, y: slapping ? 0.7 : -0.7 * windup });
      bend(leftLeg, { x: -0.4 });
      bend(rightLeg, { x: 0.4 });
    },
  }),
};
