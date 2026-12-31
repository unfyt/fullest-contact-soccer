// What each thing that happens in the sim looks, sounds and feels like. The sim decides, this only reacts. To
// add an effect: emit the event in the sim, then add a function with the same name here.
import { judge } from '../court/stands.js';
import { TWISTS } from '../../sim/twists.js';
import { PRANKS } from '../../sim/crowd.js';
import { CSS, T, TEAM, app, fx, rand, store } from '../base/setup.js';
import { chars } from '../players/characters.js';
import { knockHat } from '../players/ragdoll.js';
import { burst, counting, pickupWords, say, special, tally, trail, wave, words } from '../court/particles.js';
import { punch } from './camera.js';
import { flash } from './impact.js';
import { banner, rewarded, showScore, toast } from '../screens/hud.js';
import { KIT } from '../players/items.js';
import { refuse } from '../court/markers.js';
import { buzz, hiss, tone } from './sound.js';

const CREAM = 0xfff4dc;
const PAPER = 0xfffaf0;
const WHITE = 0xffffff;
const YELLOW = 0xffce1f;
const SPARK = 0xffe36b;
const PURPLE = 0xb06bff;
const ROPE = 0xd9a860;
const CLAY = 0xf7a184;
const RED = 0xff2e4d;
const CSS_YELLOW = CSS[1];
const CSS_BLUE = '#8fb0ff'; // paler than the shirts, so it reads on a banner
const colorOf = (team) => (team ? CSS_YELLOW : CSS_BLUE);

// ---------- What effects are built with ----------
const shake = (amount) => {
  fx.shake = Math.max(fx.shake, amount);
};
const excite = (amount) => {
  fx.hype = Math.max(fx.hype, amount);
};
const thump = (volume) => {
  tone(150, 30, 0.35, 0.8 * volume);
  tone(75, 28, 0.45, 0.6 * volume);
  hiss(1500, 0.07, 0.7 * volume);
  hiss(420, 0.28, 0.45 * volume);
};
// A few notes, gap seconds apart. slide: how far each one drops, 1 for not at all
const playNotes = (notes, { length, volume, gap, type = 'square', slide = 1 }) => {
  notes.forEach((note, i) => tone(note, note * slide, length, volume, type, i * gap));
};
const bark = (volume) => {
  for (const at of [0, 0.16]) {
    tone(420, 180, 0.09, volume, 'sawtooth', at);
  }
};
const spark = ({ x, y, z }) => burst(x, y, z, 6, [SPARK, WHITE], 4, 0.12, 0.3);

let nextWord = 0;
function sayAnything(x, z) {
  say(words[nextWord % words.length], x, z);
  nextWord++;
}

// How hard each kind of hit lands
const HEAVY = {
  head: 1,
  ko: 1,
  cannon: 1,
  throw: 1,
  reversal: 1,
  lap: 0.95,
  body: 0.9,
  bowled: 0.9,
  tackle: 0.85,
  barge: 0.85,
  dodgeball: 0.85,
  bonk: 0.8,
  haymaker: 0.8,
  dragged: 0.6,
  leg: 0.6,
  slip: 0.45,
  goal: 0.4,
  slap: 0.4,
  wet: 0.4,
  trip: 0.2,
};

// A tune for each celebration
const TUNES = {
  fish: [330, 311, 294, 277],
  slide: [523, 659, 784, 1047],
  spin: [440, 554, 440, 659],
  robot: [262, 262, 392, 262],
  bump: [392, 523, 392, 659],
  row: [294, 392, 294, 392],
  five: [392, 494, 587, 784],
};

function gunshot(event, mine, heard, isBig) {
  burst(event.x, event.y, event.z, isBig ? 14 : 6, [SPARK, WHITE], isBig ? 6 : 3, 0.15, 0.22);
  if (heard) {
    tone(isBig ? 300 : 420, 40, isBig ? 0.24 : 0.15, 0.5, 'square');
    hiss(2600, isBig ? 0.22 : 0.12, 0.5);
  }
  if (mine || (isBig && heard)) {
    shake(isBig ? 0.6 : 0.3);
    punch(-event.dx, -event.dz, isBig ? 0.6 : 0.3);
    buzz(20);
  }
}

// ---------- Every event ----------
//   event   what happened and where, from emit in the sim
//   mine    you did it, or it happened to you
//   heard   a match is on. Behind the menus the bots play in silence
const ON = {
  // ---------- Hits ----------
  hit(event, mine, heard) {
    const { kind, x, z, dx, dz } = event;
    const weight = HEAVY[kind];
    const byYou = mine && event.by === app.meId;
    burst(
      x,
      0.9,
      z,
      Math.floor(8 + weight * 18),
      [CREAM, YELLOW, CLAY],
      4 + weight * 6,
      0.16 + weight * 0.12,
    );
    wave(x, z, 2 + weight * 3.5);
    if (special[kind]) {
      say(special[kind], x, z);
    } else {
      sayAnything(x, z);
    }
    const finishedCombo = kind === 'haymaker' || (kind === 'ko' && counting());
    if (byYou && finishedCombo) {
      tally(3, x, z);
    }
    if (kind === 'head' || kind === 'ko') {
      knockHat(chars[event.victim], dx, dz);
    }
    if (heard) {
      hearHit(kind, weight, mine);
    }
    if (mine) {
      feelHit(event, weight);
    }
  },
  // A punch, or a hip shot
  stun(event, mine, heard) {
    const { x, z, n } = event; // n: how far into the combo, or below 0 for a hip shot
    const isPunch = n >= 0;
    burst(x, 1.2, z, isPunch ? 8 + n * 5 : 12, [SPARK, WHITE], 5, 0.17, 0.45);
    if (heard && isPunch) {
      const volume = mine ? 1 : 0.35;
      tone(190 + n * 70, 55, 0.12, 0.7 * volume);
      hiss(1300 + n * 500, 0.07, 0.6 * volume);
    } else if (heard) {
      tone(320, 90, 0.16, 0.45, 'triangle');
      hiss(1200, 0.08, 0.3);
    }
    if (mine && isPunch && event.by === app.meId) {
      tally(n + 1, x, z);
    }
    if (mine) {
      shake(isPunch ? 0.3 + n * 0.1 : 0.45);
      punch(event.dx, event.dz, 0.45);
      buzz(event.victim === app.meId ? 40 : 15);
    }
  },

  // ---------- The crowd ----------
  prank(event, mine, heard) {
    if (PRANKS[event.kind] === 'dog') {
      say(special.woof, event.x * 0.8, event.z);
      if (heard) {
        bark(0.3);
      }
    } else if (heard) {
      hiss(700, 0.5, 0.12, 0.2);
    }
  },
  swat(event, mine, heard) {
    burst(event.x, 0.4, event.z, 10, [YELLOW, 0xfff0b0], 5, 0.16, 0.4);
    if (heard) {
      hiss(1500, 0.08, mine ? 0.6 : 0.2);
      tone(260, 90, 0.12, mine ? 0.5 : 0.15);
    }
    if (mine) {
      shake(0.3);
      punch(event.dx, event.dz, 0.35);
      buzz(25);
    }
  },
  fetch(event, mine, heard) {
    say(special.fetch, event.x, event.z);
    if (heard) {
      bark(mine ? 0.35 : 0.2);
    }
    if (mine) {
      buzz([30, 30, 30]);
    }
  },

  // ---------- Kicking ----------
  kick(event, mine, heard) {
    const { kind, x, z, c: charge } = event;
    if (kind === 'cannon') {
      burst(x, 0.3, z, 22, [CREAM, YELLOW], 7, 0.24, 0.45);
      wave(x, z, 4);
    } else {
      burst(x, 0.3, z, 6, [CREAM], 2.5, 0.14, 0.45);
    }
    if (heard && kind === 'cannon') {
      tone(200, 35, 0.32, 0.3 + charge * 0.5, 'sine');
      hiss(1800, 0.16, 0.2 + charge * 0.3);
    } else if (heard) {
      tone(260 + charge * 80, 70, 0.12, 0.3 + charge * 0.5, 'triangle');
      hiss(1800, 0.05, 0.2 + charge * 0.3);
    }
    if (mine && kind === 'pass') {
      buzz(12);
    } else if (mine) {
      shake(charge * 0.7);
      punch(event.dx, event.dz, charge * 0.8);
      buzz(20 + charge * 30);
    }
    if (kind === 'header') {
      say(special.header, x, z);
    }
  },
  windup(event, mine, heard) {
    if (heard) {
      tone(90, 230, 0.6, mine ? 0.16 : 0.2, 'sawtooth');
    }
  },
  // It's a cannon now
  loaded(event, mine, heard) {
    burst(event.x, 0.3, event.z, 12, [RED, YELLOW], 4, 0.18, 0.4);
    if (heard) {
      tone(300, 330, 0.1, 0.22, 'square');
    }
    if (mine) {
      buzz([12, 30, 12]);
    }
  },
  call(event, mine) {
    if (mine) {
      say(special.call, event.x, event.z);
    }
  },

  // ---------- Tackles, dodges and running ----------
  lunge(event, mine, heard) {
    if (heard) {
      hiss(1100 - (event.n || 0) * 250, 0.16, event.by === app.meId ? 0.2 : 0.07, 0.05);
    }
  },
  // The warning before a dive
  crouch(event, mine, heard) {
    burst(event.x, 0.1, event.z, 6, [CREAM], 2, 0.14, 0.35);
    if (heard) {
      tone(180, 420, 0.17, mine ? 0.25 : 0.14, 'sawtooth');
    }
  },
  mash(event, mine, heard) {
    chars[event.by].err.y = 0.16; // a little jump, smoothed away again
    burst(event.x, 0.3, event.z, 3, [WHITE], 2.5, 0.12, 0.3);
    if (mine && heard) {
      tone(rand(260, 340), 420, 0.05, 0.12, 'triangle');
      buzz(8);
    }
  },
  dive(event, mine, heard) {
    burst(event.x, 0.1, event.z, 10, [CREAM], 3, 0.18, 0.5);
    if (heard) {
      hiss(800, 0.35, mine ? 0.35 : 0.1, 0.08);
    }
  },
  flop(event, mine, heard) {
    burst(event.x, 0.1, event.z, 8, [CREAM], 3, 0.16, 0.45);
    if (heard) {
      tone(120, 50, 0.12, mine ? 0.4 : 0.12);
    }
    if (mine) {
      shake(0.3);
    }
  },
  sprint(event, mine) {
    if (mine) {
      buzz(12);
      hiss(600, 0.25, 0.14, 0.1);
    }
  },
  hop(event, mine, heard) {
    ON.step(event, mine, heard);
  },
  step(event, mine, heard) {
    burst(event.x, 0.1, event.z, 6, [CREAM], 2.5, 0.13, 0.35);
    if (heard) {
      hiss(1700, 0.12, mine ? 0.25 : 0.06, 0.03);
    }
    if (mine) {
      buzz(10);
    }
  },
  roll(event, mine, heard) {
    burst(event.x, 0.1, event.z, 12, [CREAM], 3.5, 0.17, 0.5);
    if (heard) {
      hiss(900, 0.3, mine ? 0.3 : 0.08, 0.06);
      tone(120, 70, 0.3, mine ? 0.25 : 0.06);
    }
    if (mine) {
      buzz([10, 60, 10]);
    }
  },
  ole(event, mine, heard) {
    say(special.ole, event.x, event.z);
    excite(0.5);
    if (heard) {
      playNotes([587, 880], {
        length: 0.1,
        volume: mine ? 0.2 : 0.07,
        gap: 0.09,
      });
    }
  },
  dropball(event, mine, heard) {
    wave(event.x, event.z, 3);
    if (heard) {
      tone(2100, 2100, 0.15, 0.05, 'square');
    }
  },
  puffed(event, mine, heard) {
    burst(event.x, 1.9, event.z, 7, [WHITE, 0xc9f1ff], 2, 0.13, 0.5);
    if (heard) {
      hiss(500, 0.4, mine ? 0.3 : 0.08, 0.12);
      if (mine) {
        tone(260, 130, 0.25, 0.15, 'triangle');
        buzz([15, 40, 15]);
      }
    }
  },
  // Not enough breath to dodge. Quiet, because people mash
  nope(event, mine) {
    if (mine) {
      refuse(event.n);
    }
  },
  skid(event, mine, heard) {
    burst(event.x, 0.1, event.z, 9, [CREAM], 3, 0.15, 0.45);
    if (heard) {
      hiss(2600, 0.16, mine ? 0.18 : 0.05);
    }
  },

  // ---------- Characters ----------
  crate(event, mine, heard) {
    burst(event.x, 1.2, event.z, 9, event.gold ? [YELLOW, CREAM] : [0x2ba7c9, CREAM], 4, 0.2, 0.5);
    if (heard) {
      tone(event.gold ? 700 : 500, event.gold ? 1400 : 900, 0.15, mine ? 0.2 : 0.07, 'square');
    }
    if (mine) {
      buzz(20);
    }
  },
  parry(event, mine, heard) {
    wave(event.x, event.z, 1.6);
    if (heard) {
      tone(330, 440, 0.12, mine ? 0.2 : 0.07, 'triangle');
    }
  },
  reverse(event, mine, heard) {
    burst(event.x, 1.2, event.z, 16, [0x7fe0d2, WHITE], 5, 0.18, 0.45);
    say(special.reverse, event.x, event.z);
    excite(0.6);
    if (heard) {
      tone(880, 1760, 0.12, mine ? 0.3 : 0.1, 'square');
      hiss(3500, 0.1, mine ? 0.4 : 0.1);
    }
    if (mine) {
      shake(0.4);
      buzz([20, 30, 40]);
    }
  },
  block(event, mine, heard) {
    spark({ x: event.x, y: 1.3, z: event.z });
    say(special.block, event.x, event.z);
    if (heard) {
      tone(1900, 1500, 0.2, mine ? 0.25 : 0.08, 'triangle');
    }
    if (mine) {
      buzz(25);
    }
  },
  quake(event, mine, heard) {
    wave(event.x, event.z, 5);
    wave(event.x, event.z, 3);
    burst(event.x, 0.1, event.z, 18, [CREAM, CLAY], 6, 0.2, 0.5);
    say(special.quake, event.x, event.z);
    if (heard) {
      thump(mine ? 0.8 : 0.3);
    }
    if (mine) {
      shake(0.7);
      buzz(50);
    }
  },
  blink(event, mine, heard) {
    for (const [x, z] of [
      [event.x, event.z],
      [event.tx, event.tz],
    ]) {
      burst(x, 1, z, 14, [PURPLE, WHITE], 5, 0.2, 0.45);
    }
    say(special.blink, event.x, event.z);
    if (heard) {
      tone(500, 1600, 0.12, mine ? 0.3 : 0.1, 'square');
      hiss(3000, 0.12, mine ? 0.3 : 0.1);
    }
    if (mine) {
      shake(0.35);
      buzz(30);
    }
  },
  lasso(event, mine, heard) {
    say(special.lasso, event.x, event.z);
    burst(event.x, 0.2, event.z, 8, [CREAM], 3, 0.16, 0.4);
    if (heard) {
      hiss(1800, 0.25, mine ? 0.4 : 0.12, 0.04);
      tone(500, 200, 0.2, mine ? 0.25 : 0.08, 'sawtooth');
    }
    if (mine) {
      shake(0.4);
      buzz(40);
    }
  },
  heft(event, mine, heard) {
    burst(event.x, 1.6, event.z, 8, [CREAM], 2.5, 0.15, 0.35);
    if (heard) {
      tone(140, 280, 0.2, mine ? 0.3 : 0.1, 'sawtooth');
    }
    if (mine) {
      buzz(20);
    }
  },
  lift(event, mine, heard) {
    say(special.lariat, event.x, event.z);
    burst(event.x, 1, event.z, 10, [CREAM, YELLOW], 3, 0.16, 0.4);
    if (heard) {
      tone(110, 260, 0.35, mine ? 0.4 : 0.12, 'sawtooth');
      hiss(500, 0.1, 0.3);
    }
    if (mine) {
      shake(0.35);
      buzz(40);
    }
  },
  escape(event, mine, heard) {
    say(special.escape, event.x, event.z);
    if (heard) {
      tone(300, 900, 0.18, mine ? 0.25 : 0.08, 'triangle');
    }
    if (mine) {
      buzz([15, 30, 15]);
    }
  },
  lariat(event, mine, heard) {
    burst(event.x, 0.1, event.z, 9, [CREAM], 3, 0.17, 0.45);
    if (heard) {
      hiss(650, 0.35, mine ? 0.35 : 0.1, 0.06);
    }
  },
  delivered(event, mine, heard) {
    say(special.delivered, event.x, event.z + (event.z > 0 ? -3 : 3));
    fx.hype = 1;
    if (heard) {
      playNotes([523, 659, 784, 1047], {
        length: 0.1,
        volume: 0.14,
        gap: 0.08,
      });
    }
  },
  cast(event, mine, heard) {
    if (heard) {
      tone(400, 1500, 0.4, mine ? 0.16 : 0.09, 'triangle');
    }
  },
  swap(event, mine, heard) {
    for (const [x, z] of [
      [event.x, event.z],
      [event.tx, event.tz],
    ]) {
      burst(x, 1, z, 16, [PURPLE, SPARK, WHITE], 5, 0.2, 0.5);
      wave(x, z, 3);
    }
    say(special.swap, event.x, event.z);
    if (heard) {
      tone(1500, 500, 0.16, mine ? 0.3 : 0.1, 'square');
      hiss(3000, 0.15, mine ? 0.3 : 0.1);
    }
    if (mine) {
      shake(0.35);
      buzz(30);
    }
  },
  levitate(event, mine, heard) {
    burst(event.x, event.y, event.z, 12, [PURPLE, SPARK], 3, 0.17, 0.5);
    if (heard) {
      tone(220, 660, 0.5, mine ? 0.25 : 0.1, 'triangle');
    }
    if (mine) {
      buzz(20);
    }
  },
  barge(event, mine, heard) {
    burst(event.x, 0.1, event.z, 8, [CREAM], 4, 0.16, 0.4);
    if (heard) {
      hiss(600, 0.25, mine ? 0.4 : 0.12);
    }
    if (mine) {
      buzz(20);
    }
  },
  fumble(event, mine, heard) {
    say(special.fumble, event.x, event.z);
    if (heard) {
      tone(400, 120, 0.35, mine ? 0.3 : 0.1, 'triangle');
    }
    if (mine) {
      shake(0.3);
      buzz(50);
    }
  },
  dizzy(event, mine, heard) {
    say(special.dizzy, event.x, event.z);
    burst(event.x, 2, event.z, 10, [SPARK, WHITE], 3, 0.16, 0.6);
    if (heard) {
      playNotes([600, 500, 600, 400], {
        length: 0.12,
        volume: mine ? 0.2 : 0.07,
        gap: 0.12,
        type: 'triangle',
        slide: 0.8,
      });
    }
    if (mine) {
      shake(0.25);
      buzz([30, 40, 30]);
    }
  },
  // Once round, whoosh
  rodeo(event, mine, heard) {
    burst(event.x, 0.3, event.z, 8, [ROPE, CREAM], 3, 0.16, 0.4);
    if (heard) {
      for (const at of [0, 0.57, 1.14]) {
        hiss(900, 0.3, mine ? 0.25 : 0.08, at);
      }
    }
    if (mine) {
      buzz(25);
    }
  },
  // ---------- The coach ----------
  // His whistle
  signal(event, mine, heard) {
    if (heard) {
      // Two notes at once, short and then long
      for (const note of [2350, 2480]) {
        tone(note, note * 0.98, 0.1, mine ? 0.08 : 0.04, 'square', 0);
        tone(note, note * 0.98, 0.3, mine ? 0.08 : 0.04, 'square', 0.16);
      }
    }
    if (mine) {
      buzz(15);
    }
  },
  sub(event, mine, heard) {
    excite(0.6);
    if (heard) {
      hiss(700, 0.6, mine ? 0.3 : 0.12);
    }
    burst(event.x, 1.4, event.z, 14, [TEAM[chars[event.by].player.team], CREAM], 4, 0.2, 0.6);
    if (mine) {
      buzz(20);
    }
  },
  backswing(event, mine, heard) {
    if (heard) {
      tone(260, 420, 0.14, mine ? 0.12 : 0.04, 'triangle');
    }
  },
  swipe(event, mine, heard) {
    if (heard) {
      hiss(900, 0.2, mine ? 0.35 : 0.12);
    }
  },
  // Paper everywhere
  smack(event, mine, heard) {
    say(special.smack, event.x, event.z);
    burst(event.x, 1.5, event.z, 14, [PAPER, PAPER, 0x8a5a34], 5, 0.22, 0.7);
    if (heard) {
      hiss(2600, 0.08, mine ? 0.7 : 0.25);
      thump(mine ? 0.7 : 0.25);
    }
    if (mine) {
      shake(0.5);
      buzz(40);
    }
  },
  punt(event, mine, heard) {
    say(special.punt, event.x, event.z);
    burst(event.x, 0.2, event.z, 14, [CREAM], 5, 0.18, 0.4);
    if (heard) {
      thump(mine ? 0.7 : 0.3);
      tone(250, 900, 0.5, mine ? 0.2 : 0.08, 'triangle');
    }
    if (mine) {
      shake(0.35);
      buzz(30);
    }
  },
  thud(event, mine, heard) {
    burst(event.x, 0.1, event.z, 16, [CREAM], 6, 0.2, 0.5);
    wave(event.x, event.z, 3);
    if (heard) {
      thump(0.4);
    }
  },
  fanout(event, mine, heard) {
    burst(event.x, 1, event.z, 20, [0xf0453a, 0x5a3320, PAPER], 7, 0.2, 0.6);
    wave(event.x, event.z, 3);
    sayAnything(event.x, event.z);
    if (heard) {
      thump(mine ? 0.9 : 0.35);
    }
    if (mine) {
      shake(0.5);
      buzz(40);
    }
  },
  sorry(event, mine, heard) {
    say(special.sorry, event.x, event.z);
    if (heard) {
      tone(500, 380, 0.15, 0.1, 'triangle');
    }
  },
  hat(event, mine, heard) {
    burst(event.x, 1.8, event.z, 12, [PURPLE, SPARK], 3, 0.17, 0.5);
    if (heard) {
      tone(500, 160, 0.25, mine ? 0.3 : 0.1, 'triangle');
    }
    if (mine) {
      buzz(20);
    }
  },
  // The ball let go: off the cowboy's rope, or by the magician
  fling(event, mine, heard) {
    const { x, y, z } = event;
    const isCowboy = chars[event.by].player.item === 'gun';
    burst(x, y, z, 18, isCowboy ? [ROPE, YELLOW, WHITE] : [PURPLE, SPARK, WHITE], 6, 0.2, 0.45);
    wave(x, z, 3);
    say(isCowboy ? special.yeehaw : special.fling, x, z);
    if (heard) {
      tone(700, 120, 0.25, mine ? 0.4 : 0.12, 'square');
      hiss(2000, 0.2, mine ? 0.4 : 0.12);
    }
    if (mine) {
      shake(0.5);
      punch(event.dx, event.dz, 0.6);
      buzz(40);
    }
  },
  fizzle(event, mine, heard) {
    burst(event.x, 1.6, event.z, 6, [WHITE], 2, 0.12, 0.4);
    if (mine) {
      say(special.fizzle, event.x, event.z);
    }
    if (heard) {
      tone(400, 120, 0.25, 0.1, 'triangle');
    }
  },

  // ---------- Pickups and shooting ----------
  item(event, mine, heard) {
    if (heard) {
      tone(1400, 500, 0.6, 0.12, 'triangle');
    }
  },
  pickup(event, mine, heard) {
    burst(event.x, 1.4, event.z, 14, [YELLOW, CREAM], 4, 0.18, 0.5);
    wave(event.x, event.z, 2.5);
    if (mine || !app.playing) {
      say(pickupWords[event.item], event.x, event.z);
    }
    if (heard) {
      playNotes(KIT[event.item].jingle, {
        length: 0.09,
        volume: mine ? 0.2 : 0.07,
        gap: 0.07,
      });
    }
    if (mine) {
      buzz(30);
      // Said once, ever
      if (!store.get('fcs-toss')) {
        store.set('fcs-toss', 1);
        toast('Hold the icon by the buttons to toss a character away');
      }
    }
  },
  drop(event, mine, heard) {
    if (heard) {
      tone(700, 260, 0.2, mine ? 0.2 : 0.06, 'triangle');
    }
    if (mine) {
      buzz(20);
    }
  },
  // A use back, for a risky move that worked
  regain(event, mine) {
    if (mine) {
      rewarded();
      playNotes([784, 1175], { length: 0.09, volume: 0.16, gap: 0.07 });
      buzz([10, 30, 20]);
    }
  },
  empty(event, mine) {
    if (mine) {
      say(special.empty, event.x, event.z);
    }
  },
  aim(event, mine) {
    if (mine) {
      tone(500, 900, 0.09, 0.12, 'triangle');
    }
  },
  shot(event, mine, heard) {
    gunshot(event, mine, heard, false);
  },
  aimshot(event, mine, heard) {
    gunshot(event, mine, heard, true);
    trail(
      new T.Vector3(event.x, event.y, event.z),
      new T.Vector3(event.tx, Math.max(0.1, event.ty), event.tz),
    );
    if (event.zone === 'miss' && mine) {
      say(special.miss, event.tx - event.dx * 11, event.tz - event.dz * 11);
    }
    if (event.by === app.meId) {
      fx.scopeHold = 0.7;
    }
  },
  ping(event, mine, heard) {
    spark(event);
    if (heard) {
      tone(1300, 700, 0.12, 0.3, 'triangle');
    }
  },
  spark(event) {
    spark(event);
  },

  // ---------- The match ----------
  round(event, mine, heard) {
    fx.hype = 1;
    if (heard) {
      banner(event.team ? "YELLOW'S ROUND" : "BLUE'S ROUND", colorOf(event.team), 1800);
      playNotes([392, 523, 659], { length: 0.14, volume: 0.12, gap: 0.12 });
    }
  },
  twist(event, mine, heard) {
    if (heard) {
      showScore();
      banner(TWISTS[event.id].name.toUpperCase(), colorOf(event.team), 1500);
      if (event.last) {
        // Two rounds each, so there's a shared one as well
        const shared = TWISTS[event.last].shared.toUpperCase();
        setTimeout(() => app.playing && banner(shared, '#7fe0d2', 1800), 1600);
      }
      thump(0.5);
      tone(300, 900, 0.3, 0.15, 'triangle');
    }
  },
  whistle(event, mine, heard) {
    if (heard) {
      for (const note of [2050, 2140]) {
        tone(note, note, 0.22, 0.05, 'square');
      }
    }
  },
  party(event, mine, heard) {
    fx.hype = 1;
    burst(event.x, 1.4, event.z, 26, [TEAM[chars[event.by].player.team], CREAM, YELLOW], 6, 0.22, 0.9);
    if (heard) {
      const tune = TUNES[event.name] || TUNES.robot;
      playNotes(tune, { length: 0.1, volume: 0.13, gap: 0.12, slide: 0.98 });
    }
    if (mine) {
      buzz([20, 40, 20]);
    }
  },
  slap(event, mine, heard) {
    wave(event.x, event.z, 3.5);
    if (heard) {
      hiss(3200, 0.09, 0.8);
      thump(0.5);
    }
    if (mine) {
      shake(0.6);
      buzz(60);
    }
  },
  goal(event, mine, heard) {
    app.lastGoal = event.team;
    fx.hype = 1;
    fx.slowmo = app.net ? 0 : 0.7; // players online share one clock, so nothing slows it
    burst(event.x, 1.2, event.z, 90, [TEAM[event.team], CREAM, WHITE], 12, 0.3, 1.6);
    wave(event.x, event.z, 9);
    if (!heard) {
      return;
    }
    fx.shake = 1.1;
    punch(0, Math.sign(event.z), 1);
    showScore();
    banner(event.own ? 'OWN GOAL' : 'GOAL', colorOf(event.team), 1900);
    thump(1);
    hiss(900, 2.2, 0.35, 0.25);
    buzz([40, 40, 120]);
  },
};

// ---------- Being hit ----------
function hearHit(kind, weight, mine) {
  if (kind === 'slip' || kind === 'wet') {
    tone(320, 1500, 0.28, mine ? 0.25 : 0.1, 'triangle'); // up goes the slide whistle
  }
  thump((mine ? 1 : 0.35) * (0.5 + weight * 0.5));
  if (weight > 0.5) {
    judge();
  }
}

function feelHit({ victim, x, z, dx, dz }, weight) {
  const onYou = victim === app.meId;
  shake(0.45 + weight * 0.55);
  punch(dx, dz, 0.4 + weight * 0.8);
  buzz(onYou ? 80 : 30 + weight * 30);
  if (weight > 0.5 || onYou) {
    flash(x, 1, z, 0.06 + weight * 0.05);
  }
}

// ---------- What the menus call ----------
export function showEvent(event) {
  const isYou = event.by === app.meId || event.victim === app.meId;
  ON[event.type]?.(event, app.playing && isYou, app.playing);
}
