// Keyboard, touch stick and buttons, turned into the {x, z, kick, to, pow, fire, drop, dodge, way} the sim
// takes.
import { JOG } from '../../sim.js';
import { KICK } from '../../sim/rules.js';
import { $, app, fx, sim } from '../base/setup.js';
import { stage } from '../base/scene.js';
import { RANGE, readFlick, strength } from './flick.js';
import { buzz, tone } from '../feel/sound.js';

const keys = new Set();
const stick = { id: null, x: 0, z: 0, ox: 0, oy: 0, dx: 0, dy: 0, lock: false };
const BTN = { kick: ['KeyJ', 'Space'], fire: ['KeyK'], drop: ['KeyL'] };
const names = Object.keys(BTN);
const held = {};
const taps = {};
const drops = [];
// Flicking: usually a dodge, but a move can claim it (flick in MOVES, in sim/player.js). On touch, flick
// anywhere with the thumb that isn't on the stick, Fire included, and you go the way you flicked while the
// stick keeps you running. On a keyboard, tap a direction twice. dash holds the request for a few ticks.
const DOUBLE = 260;
const dash = { x: 0, y: 0, ticks: 0 };
const WAYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const dashTo = (x, y) => {
  dash.x = x;
  dash.y = y;
  dash.ticks = 3;
};
let lastKey = '';
let lastKeyAt = 0;
const stickEl = $('stick');
const knob = $('knob');
const setTouch = (on) => document.body.classList.toggle('touch', on);
setTouch(matchMedia('(pointer:coarse)').matches);
addEventListener('pointerdown', (e) => setTouch(e.pointerType !== 'mouse'), true);
function dropStick() {
  stick.id = null;
  stick.x = stick.z = stick.dx = stick.dy = 0;
  stick.lock = stick.far = false;
  stickEl.classList.remove('run', 'on');
  knob.style.transform = '';
  stickEl.style.left = stickEl.style.top = '';
}
stage.addEventListener('pointerdown', (e) => {
  if (!app.playing || e.pointerType === 'mouse' || stick.id !== null || e.clientX > innerWidth * 0.55) {
    return;
  }
  stick.id = e.pointerId;
  stick.ox = e.clientX;
  stick.oy = e.clientY;
  stickEl.classList.add('on');
  stickEl.style.left = e.clientX + 'px';
  stickEl.style.top = e.clientY + 'px';
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {}
});
// Anywhere in the circle is a jog. Sprinting takes a deliberate push past the rim to the dashed ring, where
// it clicks and locks. It stays locked while you hold the stick out, and lets go when you ease off or run out
// of breath. The circle stays where you first touched until you lift. It used to trail the thumb, and crept
// to the edge of the screen, where there was no room left to push. Start close to an edge and that side needs
// a shorter push, so a sprint always fits.
const RIM = 54;
const LOCK = 88;
const FULL_JOG = 46;
const LET_GO = 32;
const EDGE = 6;
// 1 with room to spare, less if the screen ends before a full push would
function reach(dx, dy, d) {
  const room = Math.min(
    dx < 0 ? (stick.ox * d) / -dx : Infinity,
    dy > 0 ? ((innerHeight - stick.oy) * d) / dy : Infinity,
  );
  return Math.min(1, Math.max(0.3, (room - EDGE) / LOCK));
}
stage.addEventListener('pointermove', (e) => {
  if (e.pointerId !== stick.id) {
    return;
  }
  let dx = e.clientX - stick.ox;
  let dy = e.clientY - stick.oy;
  const far = Math.hypot(dx, dy) || 1;
  const k = reach(dx, dy, far);
  const d = far / k;
  const spent = sim.players[app.meId].spent;
  if (!stick.lock && !spent && d >= LOCK) {
    stick.lock = true;
    buzz(30);
    tone(520, 880, 0.07, 0.2, 'square');
  } else if (stick.lock && d < LET_GO) {
    stick.lock = false;
  }
  stick.far = d >= LOCK;
  const most = stick.lock || spent ? RIM : LOCK;
  const show = Math.min(d, most) / far;
  dx *= show;
  dy *= show;
  knob.style.transform = `translate(${dx}px,${dy}px)`;
  stick.dx = dx;
  stick.dy = dy;
  readStick();
});
function readStick() {
  const n = Math.hypot(stick.dx, stick.dy);
  const m = n < 10 ? 0 : stick.lock ? 1 : Math.min(JOG, 0.3 + ((n - 10) / (FULL_JOG - 10)) * (JOG - 0.3));
  const k = m / (n || 1);
  stick.x = stick.dx * k;
  stick.z = stick.dy * k;
  stickEl.classList.toggle('run', stick.lock);
}
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stage.addEventListener(t, (e) => e.pointerId === stick.id && dropStick());
}

// A flick is 24 px within a fifth of a second
const FLICK = 24;
const FLICK_MS = 200;
const WOBBLE = 9;
const DECIDE = 60;
const flicks = new Map();
stage.addEventListener('pointerdown', (e) => {
  if (app.playing && e.pointerType !== 'mouse' && e.pointerId !== stick.id) {
    flicks.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  }
});
stage.addEventListener('pointermove', (e) => {
  const f = flicks.get(e.pointerId);
  if (!f || Math.hypot(e.clientX - f.x, e.clientY - f.y) < FLICK) {
    return;
  }
  flicks.delete(e.pointerId);
  if (performance.now() - f.t < FLICK_MS) {
    dashTo(e.clientX - f.x, e.clientY - f.y);
  }
});
for (const t of ['pointerup', 'pointercancel']) {
  stage.addEventListener(t, (e) => flicks.delete(e.pointerId));
}
// On a button, a touch could be a press or the start of a flick. It counts as a press after DECIDE ms of
// staying put, or straight away if you lift. If the thumb is already moving by then, wait to see whether it
// becomes a flick.
for (const n of names) {
  const b = $(n);
  held[n] = null;
  if (n === 'kick') {
    continue;
  }
  taps[n] = 0;
  let wait = null;
  let slide = null;
  const press = (id) => {
    clearTimeout(wait?.timer);
    wait = null;
    held[n] = id;
    b.classList.add('down');
    taps[n] = 2;
  };
  const lift = () => {
    clearTimeout(wait?.timer);
    wait = slide = null;
    held[n] = null;
    b.classList.remove('down');
  };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (wait || held[n] !== null) {
      return;
    }
    try {
      b.setPointerCapture(e.pointerId);
    } catch {}
    if (e.pointerType === 'mouse') {
      press(e.pointerId);
      return;
    }
    const w = (wait = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 });
    w.timer = setTimeout(() => {
      if (w.far < WOBBLE) {
        press(w.id);
      } else {
        w.timer = setTimeout(() => press(w.id), FLICK_MS - DECIDE);
      }
    }, DECIDE);
  });
  b.addEventListener('pointermove', (e) => {
    if (held[n] === e.pointerId && sim.wantsFlick(sim.players[app.meId])) {
      // some moves wait for a flick, and the thumb that started them may still be down
      const t = performance.now();
      if (!slide || t - slide.t > FLICK_MS) {
        slide = { x: e.clientX, y: e.clientY, t };
      }
      const x = e.clientX - slide.x;
      const y = e.clientY - slide.y;
      if (Math.hypot(x, y) >= FLICK) {
        lift();
        dashTo(x, y);
      }
      return;
    }
    if (wait?.id !== e.pointerId) {
      return;
    }
    wait.far = Math.max(wait.far, Math.hypot(e.clientX - wait.x, e.clientY - wait.y));
    if (wait.far >= FLICK) {
      const { x, y } = wait;
      lift();
      dashTo(e.clientX - x, e.clientY - y);
    }
  });
  b.addEventListener('pointerup', (e) => {
    if (wait?.id === e.pointerId) {
      press(e.pointerId);
    }
    if (held[n] === e.pointerId) {
      lift();
    }
  });
  for (const t of ['pointercancel', 'lostpointercapture']) {
    b.addEventListener(t, (e) => {
      if (held[n] === e.pointerId || wait?.id === e.pointerId) {
        lift();
      }
    });
  }
  drops.push(lift);
}
// The ball button never dodges. Letting go is the kick: flick it, or hold it, drag to aim and let go, or just
// tap it.
const shot = { pts: [], out: null, ticks: 0, speed: 0 };
export const lastFlick = () => shot.speed;
{
  const b = $('kick');
  const add = (e) => {
    shot.pts.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (shot.pts.length > 80) {
      shot.pts.splice(1, 1);
    }
  };
  const lift = () => {
    held.kick = null;
    shot.pts = [];
    b.classList.remove('down');
  };
  const kick = () => {
    const f = readFlick(shot.pts);
    const quick = f.aimed && f.held < 350;
    shot.speed = quick ? f.speed : 0;
    shot.out = f.aimed
      ? { x: f.x, y: f.y, pow: quick && app.power ? strength(f.speed, app.reach || RANGE) : KICK.tap }
      : null;
    shot.ticks = 1;
    lift();
  };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (held.kick !== null) {
      return;
    }
    try {
      b.setPointerCapture(e.pointerId);
    } catch {}
    held.kick = e.pointerId;
    shot.pts = [];
    add(e);
    b.classList.add('down');
  });
  b.addEventListener('pointermove', (e) => {
    if (held.kick !== e.pointerId) {
      return;
    }
    add(e);
    // the ball is floating: throw that instead
    if (sim.wantsFlick(sim.players[app.meId])) {
      const f = readFlick(shot.pts);
      if (f.speed > 0.12 && Math.hypot(f.x, f.y) >= FLICK) {
        lift();
        dashTo(f.x, f.y);
      }
    }
  });
  b.addEventListener('pointerup', (e) => {
    if (held.kick === e.pointerId) {
      add(e);
      kick();
    }
  });
  for (const t of ['pointercancel', 'lostpointercapture']) {
    b.addEventListener(t, (e) => {
      if (held.kick === e.pointerId) {
        kick();
      }
    });
  }
  drops.push(lift);
}
// Where the ball button is being aimed right now, or null for wherever you're facing
function aiming() {
  if (shot.ticks > 0) {
    return shot.out;
  }
  if (held.kick === null || !shot.pts.length) {
    return null;
  }
  const a = shot.pts[0];
  const b = shot.pts.at(-1);
  const x = b.x - a.x;
  const y = b.y - a.y;
  return Math.hypot(x, y) >= 14 ? { x, y, pow: KICK.tap } : null;
}
addEventListener(
  'touchmove',
  (e) => {
    if (!e.target.closest('.sheet, #menu')) {
      e.preventDefault();
    }
  },
  { passive: false },
);
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) {
  addEventListener(t, (e) => e.preventDefault());
}
addEventListener('keydown', (e) => {
  if (!app.playing || app.paused || e.metaKey || e.ctrlKey || e.target.closest('input')) {
    return;
  }
  if (/^(Arrow|Space)/.test(e.code)) {
    e.preventDefault();
  }
  if (sim.phase === 'pick' && /^Digit[123]$/.test(e.code)) {
    app.vote = +e.code[5];
  }
  if (!e.repeat && WAYS[e.code]) {
    const t = performance.now();
    if (lastKey === e.code && t - lastKeyAt < DOUBLE) {
      dashTo(...WAYS[e.code]);
      lastKey = '';
    } else {
      lastKey = e.code;
      lastKeyAt = t;
    }
  }
  if (!e.repeat) {
    for (const n of names) {
      if (BTN[n].includes(e.code)) {
        taps[n] = 2;
      }
    }
  }
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
export const release = () => {
  keys.clear();
  dropStick();
  flicks.clear();
  dash.ticks = 0;
  for (const lift of drops) {
    lift();
  }
};
addEventListener('blur', release);
const any = (...k) => k.some((c) => keys.has(c));
export const flip = () => (sim.players[app.meId].team ? -1 : 1);
export function readInput() {
  if (stick.lock && sim.players[app.meId].spent) {
    stick.lock = false;
    readStick();
  }
  const kx = any('KeyD', 'ArrowRight') - any('KeyA', 'ArrowLeft');
  const ky = any('KeyS', 'ArrowDown') - any('KeyW', 'ArrowUp');
  const km = (any('ShiftLeft', 'ShiftRight') ? 1 : JOG) / (Math.hypot(kx, ky) || 1);
  const dodge = dash.ticks-- > 0;
  // asking for a sprint, whether or not you can have one
  fx.push = stick.far || (!!(kx || ky) && any('ShiftLeft', 'ShiftRight'));
  // on your own screen you always attack up, or right when side on
  const f = flip();
  const court = (x, y) => (app.view === 'side' ? { x: y * f, z: -x * f } : { x: x * f, z: y * f });
  const inp = court(stick.x + kx * km, stick.z + ky * km);
  // quick taps shorter than a physics step still count
  for (const n of names) {
    inp[n] = held[n] !== null || any(...BTN[n]) || taps[n]-- > 0;
  }
  const aim = aiming();
  // one tick with the final aim, then it's let go
  if (shot.ticks > 0) {
    inp.kick = true;
    shot.ticks--;
  }
  if (inp.kick && aim) {
    const d = court(aim.x, aim.y);
    inp.to = Math.atan2(d.x, d.z);
    inp.pow = aim.pow;
  }
  inp.dodge = dodge;
  if (dodge) {
    const d = court(dash.x, dash.y);
    inp.way = Math.atan2(d.x, d.z);
  }
  inp.vote = app.vote;
  return inp;
}
