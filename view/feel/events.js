// What each thing that happens in the sim looks, sounds and feels like. The sim decides, this only reacts. To
// add an effect: emit the event in the sim, then add a function with the same name here.
import { judge } from '../court/stands.js';
import { TWISTS } from '../../sim/twists.js';
import { CSS, T, TEAM, app, fx, rand, store } from '../base/setup.js';
import { chars } from '../players/characters.js';
import { knockHat } from '../players/ragdoll.js';
import { burst, counting, pickupWords, say, special, tally, trail, wave, words } from '../court/particles.js';
import { boom, punch } from './camera.js';
import { banner, rewarded, showScore, toast } from '../screens/hud.js';
import { KIT } from '../players/items.js';
import { refuse } from '../court/markers.js';
import { buzz, hiss, tone } from './sound.js';

const shake = (k) => {
  fx.shake = Math.max(fx.shake, k);
};
const thump = (k) => {
  tone(150, 30, 0.35, 0.8 * k);
  tone(75, 28, 0.45, 0.6 * k);
  hiss(1500, 0.07, 0.7 * k);
  hiss(420, 0.28, 0.45 * k);
};
// how hard each kind of hit lands
const HEAVY = {
  head: 1,
  ko: 1,
  cannon: 1,
  body: 0.9,
  tackle: 0.85,
  barge: 0.85,
  lap: 0.95,
  bonk: 0.8,
  haymaker: 0.8,
  throw: 1,
  reversal: 1,
  bowled: 0.9,
  dragged: 0.6,
  dodgeball: 0.85,
  leg: 0.6,
  goal: 0.4,
  slap: 0.4,
  trip: 0.2,
  slip: 0.45,
  wet: 0.4,
};
const bark = (v) =>
  [0, 0.16].forEach((t) => {
    tone(420, 180, 0.09, v, 'sawtooth', t);
  });
let wordNo = 0;
const TUNES = {
  fish: [330, 311, 294, 277],
  slide: [523, 659, 784, 1047],
  spin: [440, 554, 440, 659],
  robot: [262, 262, 392, 262],
  bump: [392, 523, 392, 659],
  row: [294, 392, 294, 392],
  five: [392, 494, 587, 784],
};

// me: you did it or it happened to you. near: a match is on, so other people's events make sound too.
const ON = {
  hit(e, me, near) {
    const h = HEAVY[e.kind];
    const onMe = e.victim === app.meId;
    burst(e.x, 0.9, e.z, (8 + h * 18) | 0, [0xfff4dc, 0xffce1f, 0xf7a184], 4 + h * 6, 0.16 + h * 0.12);
    wave(e.x, e.z, 2 + h * 3.5);
    say(special[e.kind] || words[wordNo++ % words.length], e.x, e.z);
    if (me && e.by === app.meId && (e.kind === 'haymaker' || (e.kind === 'ko' && counting()))) {
      tally(3, e.x, e.z);
    }
    // up goes the whistle
    if (near && ['slip', 'wet'].includes(e.kind)) {
      tone(320, 1500, 0.28, me ? 0.25 : 0.1, 'triangle');
    }
    if (near) {
      thump((me ? 1 : 0.35) * (0.5 + h * 0.5));
    }
    if (near && h > 0.5) {
      judge();
    }
    if (e.kind === 'head' || e.kind === 'ko') {
      knockHat(chars[e.victim], e.dx, e.dz);
    }
    if (!me) {
      return;
    }
    shake(0.45 + h * 0.55);
    punch(e.dx, e.dz, 0.4 + h * 0.8);
    buzz(onMe ? 80 : 30 + h * 30);
    if (h > 0.5 || onMe) {
      boom(e.x, 1, e.z, 0.06 + h * 0.05);
    }
  },
  stun(e, me, near) {
    const punch1 = e.n >= 0; // a punch, rising in pitch through the combo. Otherwise it's a hip shot
    burst(e.x, 1.2, e.z, punch1 ? 8 + e.n * 5 : 12, [0xffe36b, 0xffffff], 5, 0.17, 0.45);
    if (near && punch1) {
      const k = me ? 1 : 0.35;
      tone(190 + e.n * 70, 55, 0.12, 0.7 * k);
      hiss(1300 + e.n * 500, 0.07, 0.6 * k);
    } else if (near) {
      tone(320, 90, 0.16, 0.45, 'triangle');
      hiss(1200, 0.08, 0.3);
    }
    if (me && punch1 && e.by === app.meId) {
      tally(e.n + 1, e.x, e.z);
    }
    if (me) {
      shake(punch1 ? 0.3 + e.n * 0.1 : 0.45);
      punch(e.dx, e.dz, 0.45);
      buzz(e.victim === app.meId ? 40 : 15);
    }
  },

  // The crowd
  prank(e, me, near) {
    if (e.kind === 2) {
      say(special.woof, e.x * 0.8, e.z);
      if (near) {
        bark(0.3);
      }
    } else if (near) {
      hiss(700, 0.5, 0.12, 0.2);
    }
  },
  swat(e, me, near) {
    burst(e.x, 0.4, e.z, 10, [0xffce1f, 0xfff0b0], 5, 0.16, 0.4);
    if (near) {
      hiss(1500, 0.08, me ? 0.6 : 0.2);
      tone(260, 90, 0.12, me ? 0.5 : 0.15);
    }
    if (me) {
      shake(0.3);
      punch(e.dx, e.dz, 0.35);
      buzz(25);
    }
  },
  fetch(e, me, near) {
    say(special.fetch, e.x, e.z);
    if (near) {
      bark(me ? 0.35 : 0.2);
    }
    if (me) {
      buzz([30, 30, 30]);
    }
  },

  // Kicking
  kick(e, me, near) {
    const can = e.kind === 'cannon';
    burst(
      e.x,
      0.3,
      e.z,
      can ? 22 : 6,
      [0xfff4dc, can ? 0xffce1f : 0xfff4dc],
      can ? 7 : 2.5,
      can ? 0.24 : 0.14,
      0.45,
    );
    if (can) {
      wave(e.x, e.z, 4);
    }
    if (near) {
      tone(
        can ? 200 : 260 + e.c * 80,
        can ? 35 : 70,
        can ? 0.32 : 0.12,
        0.3 + e.c * 0.5,
        can ? 'sine' : 'triangle',
      );
      hiss(1800, can ? 0.16 : 0.05, 0.2 + e.c * 0.3);
    }
    if (me && e.kind === 'pass') {
      buzz(12);
    } else if (me) {
      shake(e.c * 0.7);
      punch(e.dx, e.dz, e.c * 0.8);
      buzz(20 + e.c * 30);
    }
    if (e.kind === 'header') {
      say(special.header, e.x, e.z);
    }
  },
  windup(e, me, near) {
    if (near) {
      tone(90, 230, 0.6, me ? 0.16 : 0.2, 'sawtooth');
    }
  },
  // it's a cannon now
  loaded(e, me, near) {
    burst(e.x, 0.3, e.z, 12, [0xff2e4d, 0xffce1f], 4, 0.18, 0.4);
    if (near) {
      tone(300, 330, 0.1, 0.22, 'square');
    }
    if (me) {
      buzz([12, 30, 12]);
    }
  },
  call(e, me) {
    if (me) {
      say(special.call, e.x, e.z);
    }
  },

  // Shoves, tackles and running
  lunge(e, me, near) {
    if (near) {
      hiss(1100 - (e.n || 0) * 250, 0.16, e.by === app.meId ? 0.2 : 0.07, 0.05);
    }
  },
  // the warning
  crouch(e, me, near) {
    burst(e.x, 0.1, e.z, 6, [0xfff4dc], 2, 0.14, 0.35);
    if (near) {
      tone(180, 420, 0.17, me ? 0.25 : 0.14, 'sawtooth');
    }
  },
  mash(e, me, near) {
    const c = chars[e.by];
    c.err.y = 0.16;
    burst(e.x, 0.3, e.z, 3, [0xffffff], 2.5, 0.12, 0.3);
    if (me && near) {
      tone(rand(260, 340), 420, 0.05, 0.12, 'triangle');
      buzz(8);
    }
  },
  dive(e, me, near) {
    burst(e.x, 0.1, e.z, 10, [0xfff4dc], 3, 0.18, 0.5);
    if (near) {
      hiss(800, 0.35, me ? 0.35 : 0.1, 0.08);
    }
  },
  flop(e, me, near) {
    burst(e.x, 0.1, e.z, 8, [0xfff4dc], 3, 0.16, 0.45);
    if (near) {
      tone(120, 50, 0.12, me ? 0.4 : 0.12);
    }
    if (me) {
      shake(0.3);
    }
  },
  sprint(e, me) {
    if (me) {
      buzz(12);
      hiss(600, 0.25, 0.14, 0.1);
    }
  },
  hop(e, me, near) {
    ON.step(e, me, near);
  },
  step(e, me, near) {
    burst(e.x, 0.1, e.z, 6, [0xfff4dc], 2.5, 0.13, 0.35);
    if (near) {
      hiss(1700, 0.12, me ? 0.25 : 0.06, 0.03);
    }
    if (me) {
      buzz(10);
    }
  },
  roll(e, me, near) {
    burst(e.x, 0.1, e.z, 12, [0xfff4dc], 3.5, 0.17, 0.5);
    if (near) {
      hiss(900, 0.3, me ? 0.3 : 0.08, 0.06);
      tone(120, 70, 0.3, me ? 0.25 : 0.06);
    }
    if (me) {
      buzz([10, 60, 10]);
    }
  },
  ole(e, me, near) {
    say(special.ole, e.x, e.z);
    fx.hype = Math.max(fx.hype, 0.5);
    if (near) {
      [587, 880].forEach((f, k) => tone(f, f, 0.1, me ? 0.2 : 0.07, 'square', k * 0.09));
    }
  },
  dropball(e, me, near) {
    wave(e.x, e.z, 3);
    if (near) {
      tone(2100, 2100, 0.15, 0.05, 'square');
    }
  },
  puffed(e, me, near) {
    burst(e.x, 1.9, e.z, 7, [0xffffff, 0xc9f1ff], 2, 0.13, 0.5);
    if (near) {
      hiss(500, 0.4, me ? 0.3 : 0.08, 0.12);
      if (me) {
        tone(260, 130, 0.25, 0.15, 'triangle');
        buzz([15, 40, 15]);
      }
    }
  },
  // not enough breath to dodge. Quiet, because people mash
  nope(e, me) {
    if (me) {
      refuse(e.n);
    }
  },
  skid(e, me, near) {
    burst(e.x, 0.1, e.z, 9, [0xfff4dc], 3, 0.15, 0.45);
    if (near) {
      hiss(2600, 0.16, me ? 0.18 : 0.05);
    }
  },

  // Characters
  crate(e, me, near) {
    burst(e.x, 1.2, e.z, 9, e.gold ? [0xffce1f, 0xfff4dc] : [0x2ba7c9, 0xfff4dc], 4, 0.2, 0.5);
    if (near) {
      tone(e.gold ? 700 : 500, e.gold ? 1400 : 900, 0.15, me ? 0.2 : 0.07, 'square');
    }
    if (me) {
      buzz(20);
    }
  },
  parry(e, me, near) {
    wave(e.x, e.z, 1.6);
    if (near) {
      tone(330, 440, 0.12, me ? 0.2 : 0.07, 'triangle');
    }
  },
  reverse(e, me, near) {
    burst(e.x, 1.2, e.z, 16, [0x7fe0d2, 0xffffff], 5, 0.18, 0.45);
    say(special.reverse, e.x, e.z);
    fx.hype = Math.max(fx.hype, 0.6);
    if (near) {
      tone(880, 1760, 0.12, me ? 0.3 : 0.1, 'square');
      hiss(3500, 0.1, me ? 0.4 : 0.1);
    }
    if (me) {
      shake(0.4);
      buzz([20, 30, 40]);
    }
  },
  block(e, me, near) {
    sparks({ x: e.x, y: 1.3, z: e.z });
    say(special.block, e.x, e.z);
    if (near) {
      tone(1900, 1500, 0.2, me ? 0.25 : 0.08, 'triangle');
    }
    if (me) {
      buzz(25);
    }
  },
  quake(e, me, near) {
    wave(e.x, e.z, 5);
    wave(e.x, e.z, 3);
    burst(e.x, 0.1, e.z, 18, [0xfff4dc, 0xf7a184], 6, 0.2, 0.5);
    say(special.quake, e.x, e.z);
    if (near) {
      thump(me ? 0.8 : 0.3);
    }
    if (me) {
      shake(0.7);
      buzz(50);
    }
  },
  blink(e, me, near) {
    for (const [x, z] of [
      [e.x, e.z],
      [e.tx, e.tz],
    ]) {
      burst(x, 1, z, 14, [0xb06bff, 0xffffff], 5, 0.2, 0.45);
    }
    say(special.blink, e.x, e.z);
    if (near) {
      tone(500, 1600, 0.12, me ? 0.3 : 0.1, 'square');
      hiss(3000, 0.12, me ? 0.3 : 0.1);
    }
    if (me) {
      shake(0.35);
      buzz(30);
    }
  },
  lasso(e, me, near) {
    say(special.lasso, e.x, e.z);
    burst(e.x, 0.2, e.z, 8, [0xfff4dc], 3, 0.16, 0.4);
    if (near) {
      hiss(1800, 0.25, me ? 0.4 : 0.12, 0.04);
      tone(500, 200, 0.2, me ? 0.25 : 0.08, 'sawtooth');
    }
    if (me) {
      shake(0.4);
      buzz(40);
    }
  },
  heft(e, me, near) {
    burst(e.x, 1.6, e.z, 8, [0xfff4dc], 2.5, 0.15, 0.35);
    if (near) {
      tone(140, 280, 0.2, me ? 0.3 : 0.1, 'sawtooth');
    }
    if (me) {
      buzz(20);
    }
  },
  lift(e, me, near) {
    say(special.lariat, e.x, e.z);
    burst(e.x, 1, e.z, 10, [0xfff4dc, 0xffce1f], 3, 0.16, 0.4);
    if (near) {
      tone(110, 260, 0.35, me ? 0.4 : 0.12, 'sawtooth');
      hiss(500, 0.1, 0.3);
    }
    if (me) {
      shake(0.35);
      buzz(40);
    }
  },
  escape(e, me, near) {
    say(special.escape, e.x, e.z);
    if (near) {
      tone(300, 900, 0.18, me ? 0.25 : 0.08, 'triangle');
    }
    if (me) {
      buzz([15, 30, 15]);
    }
  },
  lariat(e, me, near) {
    burst(e.x, 0.1, e.z, 9, [0xfff4dc], 3, 0.17, 0.45);
    if (near) {
      hiss(650, 0.35, me ? 0.35 : 0.1, 0.06);
    }
  },
  delivered(e, me, near) {
    say(special.delivered, e.x, e.z + (e.z > 0 ? -3 : 3));
    fx.hype = 1;
    if (near) {
      [523, 659, 784, 1047].forEach((f, k) => tone(f, f, 0.1, 0.14, 'square', k * 0.08));
    }
  },
  cast(e, me, near) {
    if (near) {
      tone(400, 1500, 0.4, me ? 0.16 : 0.09, 'triangle');
    }
  },
  swap(e, me, near) {
    for (const [x, z] of [
      [e.x, e.z],
      [e.tx, e.tz],
    ]) {
      burst(x, 1, z, 16, [0xb06bff, 0xffe36b, 0xffffff], 5, 0.2, 0.5);
      wave(x, z, 3);
    }
    say(special.swap, e.x, e.z);
    if (near) {
      tone(1500, 500, 0.16, me ? 0.3 : 0.1, 'square');
      hiss(3000, 0.15, me ? 0.3 : 0.1);
    }
    if (me) {
      shake(0.35);
      buzz(30);
    }
  },
  levitate(e, me, near) {
    burst(e.x, e.y, e.z, 12, [0xb06bff, 0xffe36b], 3, 0.17, 0.5);
    if (near) {
      tone(220, 660, 0.5, me ? 0.25 : 0.1, 'triangle');
    }
    if (me) {
      buzz(20);
    }
  },
  barge(e, me, near) {
    burst(e.x, 0.1, e.z, 8, [0xfff4dc], 4, 0.16, 0.4);
    if (near) {
      hiss(600, 0.25, me ? 0.4 : 0.12);
    }
    if (me) {
      buzz(20);
    }
  },
  fumble(e, me, near) {
    say(special.fumble, e.x, e.z);
    if (near) {
      tone(400, 120, 0.35, me ? 0.3 : 0.1, 'triangle');
    }
    if (me) {
      shake(0.3);
      buzz(50);
    }
  },
  dizzy(e, me, near) {
    say(special.dizzy, e.x, e.z);
    burst(e.x, 2, e.z, 10, [0xffe36b, 0xffffff], 3, 0.16, 0.6);
    if (near) {
      [600, 500, 600, 400].forEach((f, k) => tone(f, f * 0.8, 0.12, me ? 0.2 : 0.07, 'triangle', k * 0.12));
    }
    if (me) {
      shake(0.25);
      buzz([30, 40, 30]);
    }
  },
  // once round, whoosh
  rodeo(e, me, near) {
    burst(e.x, 0.3, e.z, 8, [0xd9a860, 0xfff4dc], 3, 0.16, 0.4);
    if (near) {
      [0, 0.57, 1.14].forEach((t) => hiss(900, 0.3, me ? 0.25 : 0.08, t));
    }
    if (me) {
      buzz(25);
    }
  },
  // The coach his whistle
  signal(e, me, near) {
    if (near) {
      for (const f of [2350, 2480]) {
        for (const t of [0, 0.16]) {
          tone(f, f * 0.98, t ? 0.3 : 0.1, me ? 0.08 : 0.04, 'square', t);
        }
      }
    }
    if (me) {
      buzz(15);
    }
  },
  sub(e, me, near) {
    fx.hype = Math.max(fx.hype, 0.6);
    if (near) {
      hiss(700, 0.6, me ? 0.3 : 0.12);
    }
    burst(e.x, 1.4, e.z, 14, [TEAM[chars[e.by].player.team], 0xfff4dc], 4, 0.2, 0.6);
    if (me) {
      buzz(20);
    }
  },
  backswing(e, me, near) {
    if (near) {
      tone(260, 420, 0.14, me ? 0.12 : 0.04, 'triangle');
    }
  },
  swipe(e, me, near) {
    if (near) {
      hiss(900, 0.2, me ? 0.35 : 0.12);
    }
  },
  // paper everywhere
  smack(e, me, near) {
    say(special.smack, e.x, e.z);
    burst(e.x, 1.5, e.z, 14, [0xfffaf0, 0xfffaf0, 0x8a5a34], 5, 0.22, 0.7);
    if (near) {
      hiss(2600, 0.08, me ? 0.7 : 0.25);
      thump(me ? 0.7 : 0.25);
    }
    if (me) {
      shake(0.5);
      buzz(40);
    }
  },
  punt(e, me, near) {
    say(special.punt, e.x, e.z);
    burst(e.x, 0.2, e.z, 14, [0xfff4dc], 5, 0.18, 0.4);
    if (near) {
      thump(me ? 0.7 : 0.3);
      tone(250, 900, 0.5, me ? 0.2 : 0.08, 'triangle');
    }
    if (me) {
      shake(0.35);
      buzz(30);
    }
  },
  thud(e, me, near) {
    burst(e.x, 0.1, e.z, 16, [0xfff4dc], 6, 0.2, 0.5);
    wave(e.x, e.z, 3);
    if (near) {
      thump(0.4);
    }
  },
  fanout(e, me, near) {
    burst(e.x, 1, e.z, 20, [0xf0453a, 0x5a3320, 0xfffaf0], 7, 0.2, 0.6);
    wave(e.x, e.z, 3);
    say(words[wordNo++ % words.length], e.x, e.z);
    if (near) {
      thump(me ? 0.9 : 0.35);
    }
    if (me) {
      shake(0.5);
      buzz(40);
    }
  },
  sorry(e, me, near) {
    say(special.sorry, e.x, e.z);
    if (near) {
      tone(500, 380, 0.15, 0.1, 'triangle');
    }
  },
  hat(e, me, near) {
    burst(e.x, 1.8, e.z, 12, [0xb06bff, 0xffe36b], 3, 0.17, 0.5);
    if (near) {
      tone(500, 160, 0.25, me ? 0.3 : 0.1, 'triangle');
    }
    if (me) {
      buzz(20);
    }
  },
  fling(e, me, near) {
    const west = chars[e.by].player.item === 'gun';
    burst(
      e.x,
      e.y,
      e.z,
      18,
      west ? [0xd9a860, 0xffce1f, 0xffffff] : [0xb06bff, 0xffe36b, 0xffffff],
      6,
      0.2,
      0.45,
    );
    wave(e.x, e.z, 3);
    say(west ? special.yeehaw : special.fling, e.x, e.z);
    if (near) {
      tone(700, 120, 0.25, me ? 0.4 : 0.12, 'square');
      hiss(2000, 0.2, me ? 0.4 : 0.12);
    }
    if (me) {
      shake(0.5);
      punch(e.dx, e.dz, 0.6);
      buzz(40);
    }
  },
  fizzle(e, me, near) {
    burst(e.x, 1.6, e.z, 6, [0xffffff], 2, 0.12, 0.4);
    if (me) {
      say(special.fizzle, e.x, e.z);
    }
    if (near) {
      tone(400, 120, 0.25, 0.1, 'triangle');
    }
  },
  // Pickups and shooting
  item(e, me, near) {
    if (near) {
      tone(1400, 500, 0.6, 0.12, 'triangle');
    }
  },
  pickup(e, me, near) {
    burst(e.x, 1.4, e.z, 14, [0xffce1f, 0xfff4dc], 4, 0.18, 0.5);
    wave(e.x, e.z, 2.5);
    if (me || !app.playing) {
      say(pickupWords[e.item], e.x, e.z);
    }
    if (near) {
      KIT[e.item].jingle.forEach((f, k) => tone(f, f, 0.09, me ? 0.2 : 0.07, 'square', k * 0.07));
    }
    // said once, ever
    if (me) {
      buzz(30);
      if (!store.get('fcs-toss')) {
        store.set('fcs-toss', 1);
        toast('Hold the icon by the buttons to toss a character away');
      }
    }
  },
  drop(e, me, near) {
    if (near) {
      tone(700, 260, 0.2, me ? 0.2 : 0.06, 'triangle');
    }
    if (me) {
      buzz(20);
    }
  },
  // a use back, for a risky move that worked
  regain(e, me) {
    if (me) {
      rewarded();
      [784, 1175].forEach((f, k) => tone(f, f, 0.09, 0.16, 'square', k * 0.07));
      buzz([10, 30, 20]);
    }
  },
  empty(e, me) {
    if (me) {
      say(special.empty, e.x, e.z);
    }
  },
  aim(e, me) {
    if (me) {
      tone(500, 900, 0.09, 0.12, 'triangle');
    }
  },
  shot(e, me, near) {
    gunshot(e, me, near, false);
  },
  aimshot(e, me, near) {
    gunshot(e, me, near, true);
    trail(new T.Vector3(e.x, e.y, e.z), new T.Vector3(e.tx, Math.max(0.1, e.ty), e.tz));
    if (e.zone === 'miss' && me) {
      say(special.miss, e.tx - e.dx * 11, e.tz - e.dz * 11);
    }
    if (e.by === app.meId) {
      fx.scopeHold = 0.7;
    }
  },
  ping(e, me, near) {
    sparks(e);
    if (near) {
      tone(1300, 700, 0.12, 0.3, 'triangle');
    }
  },
  spark(e) {
    sparks(e);
  },

  // The match
  round(e, me, near) {
    fx.hype = 1;
    if (near) {
      banner(e.team ? "YELLOW'S ROUND" : "BLUE'S ROUND", e.team ? CSS[1] : '#8fb0ff', 1800);
      for (const [k, f] of [392, 523, 659].entries()) {
        tone(f, f, 0.14, 0.12, 'square', k * 0.12);
      }
    }
  },
  twist(e, me, near) {
    if (near) {
      showScore();
      banner(TWISTS[e.id].name.toUpperCase(), e.team ? CSS[1] : '#8fb0ff', 1500);
      if (e.last) {
        setTimeout(() => app.playing && banner(TWISTS[e.last].shared.toUpperCase(), '#7fe0d2', 1800), 1600);
      }
      thump(0.5);
      tone(300, 900, 0.3, 0.15, 'triangle');
    }
  },
  whistle(e, me, near) {
    if (near) {
      for (const f of [2050, 2140]) {
        tone(f, f, 0.22, 0.05, 'square');
      }
    }
  },
  party(e, me, near) {
    fx.hype = 1;
    burst(e.x, 1.4, e.z, 26, [TEAM[chars[e.by].player.team], 0xfff4dc, 0xffce1f], 6, 0.22, 0.9);
    if (near) {
      (TUNES[e.name] || TUNES.robot).forEach((f, k) => tone(f, f * 0.98, 0.1, 0.13, 'square', k * 0.12));
    }
    if (me) {
      buzz([20, 40, 20]);
    }
  },
  slap(e, me, near) {
    wave(e.x, e.z, 3.5);
    if (near) {
      hiss(3200, 0.09, 0.8);
      thump(0.5);
    }
    if (me) {
      shake(0.6);
      buzz(60);
    }
  },
  goal(e, me, near) {
    app.lastGoal = e.team;
    fx.hype = 1;
    fx.slowmo = app.net ? 0 : 0.7; // players online share one clock, so nothing slows it
    burst(e.x, 1.2, e.z, 90, [TEAM[e.team], 0xfff4dc, 0xffffff], 12, 0.3, 1.6);
    wave(e.x, e.z, 9);
    if (!near) {
      return;
    }
    fx.shake = 1.1;
    punch(0, Math.sign(e.z), 1);
    showScore();
    banner(e.own ? 'OWN GOAL' : 'GOAL', e.team ? CSS[1] : '#8fb0ff', 1900);
    thump(1);
    hiss(900, 2.2, 0.35, 0.25);
    buzz([40, 40, 120]);
  },
};

const sparks = (e) => burst(e.x, e.y, e.z, 6, [0xffe36b, 0xffffff], 4, 0.12, 0.3);
function gunshot(e, me, near, big) {
  burst(e.x, e.y, e.z, big ? 14 : 6, [0xffe36b, 0xffffff], big ? 6 : 3, 0.15, 0.22);
  if (near) {
    tone(big ? 300 : 420, 40, big ? 0.24 : 0.15, 0.5, 'square');
    hiss(2600, big ? 0.22 : 0.12, 0.5);
  }
  if (me || (big && near)) {
    shake(big ? 0.6 : 0.3);
    punch(-e.dx, -e.dz, big ? 0.6 : 0.3);
    buzz(20);
  }
}

export function showEvent(e) {
  ON[e.type]?.(e, app.playing && (e.by === app.meId || e.victim === app.meId), app.playing);
}
