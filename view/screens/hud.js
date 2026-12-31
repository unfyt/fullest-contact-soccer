// Score, banners, button labels and the arrow to the ball.
import { NIGHT, TOSS } from '../../sim/rules.js';
import { TWISTS } from '../../sim/twists.js';
import { $, T, app, sim } from '../base/setup.js';
import { cam, renderer, stage } from '../base/scene.js';
import { chars, eye } from '../players/characters.js';
import { flip } from '../controls/input.js';
import { KIT } from '../players/items.js';

export function showScore() {
  for (const i of [0, 1]) {
    const el = $('s' + i);
    el.textContent = sim.score[i];
    el.dataset.pips = '★'.repeat(sim.rounds[i]) + '☆'.repeat(NIGHT - sim.rounds[i]);
  }
  $('score').classList.toggle('practice', sim.practice);
  $('rules').textContent = '';
  $('rules').append(
    ...sim.twists.map((t) =>
      Object.assign(document.createElement('span'), {
        textContent:
          t.team < 0 ? TWISTS[t.id].shared : (TWISTS[t.id].for === 'us' ? '▲ ' : '▼ ') + TWISTS[t.id].name,
        className: ['b', 'y'][t.team] || '',
      }),
    ),
  );
}
// The same choices, read by the team they're aimed at
const THEIRS = {
  ice: "You won't be able to stop.",
  moon: "Get hit and you'll float away.",
  fists: 'Every hit will hurt you more.',
  armed: 'They start every kickoff with a gun.',
  goals: 'The goal you defend gets a lot bigger.',
};
// Between rounds: the losers choose a twist
function showPick() {
  const on = sim.phase === 'pick';
  const el = $('pick');
  if (!on) {
    app.vote = 0;
    if (!el.hidden) {
      el.hidden = true;
    }
    return;
  }
  const ours = sim.players[app.meId].team === sim.first;
  const key = sim.choices.join() + ours;
  if (el.hidden || el.dataset.key !== key) {
    el.hidden = false;
    el.dataset.key = key;
    $('pickTitle').textContent = ours
      ? 'You lost the round. Get even.'
      : "They lost, so they're getting even with you.";
    $('choices').textContent = '';
    sim.choices.forEach((id, i) => {
      const b = document.createElement('button');
      const n = document.createElement('b');
      n.textContent = TWISTS[id].name;
      b.append(n, ours ? TWISTS[id].text : THEIRS[id]);
      b.disabled = !ours;
      b.onclick = () => {
        app.vote = i + 1;
      };
      $('choices').append(b);
    });
  }
  const left = String(Math.max(0, Math.ceil(sim.timer)));
  if ($('pickTime').textContent !== left) {
    $('pickTime').textContent = left;
  }
}
let bannerT = 0;
export const banner = (text, color, ms, where = '') => {
  const b = $('banner');
  b.className = 'big ' + where;
  b.textContent = text;
  b.style.color = color;
  void b.offsetWidth;
  b.classList.add('on');
  clearTimeout(bannerT);
  bannerT = setTimeout(() => b.classList.remove('on'), ms);
};
export const toast = (t) => {
  const b = $('toast');
  b.textContent = t;
  b.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => {
    b.hidden = true;
  }, 3500);
};

const v3 = new T.Vector3();
let lastScore = '';
let lastReady = '';
let lastHold = '';
// The biggest text that fits the round button: on one line, or broken in two where that comes out bigger
const pen = document.createElement('canvas').getContext('2d');
const fits = new Map();
function fit(el, text) {
  const size = el.offsetWidth;
  const most = size * 0.11 + 5.2;
  const key = text + size;
  if (fits.has(key)) {
    return fits.get(key);
  }
  pen.font = '700 100px Barlow, system-ui, sans-serif';
  const words = text.split(' ');
  const wide = (s) => pen.measureText(s).width / 100;
  const ways = [
    [text, (size * 0.72) / wide(text)],
    ...words.slice(1).map((_, i) => {
      const a = words.slice(0, i + 1).join(' ');
      const b = words.slice(i + 1).join(' ');
      return [a + '\n' + b, (size * 0.63) / Math.max(wide(a), wide(b))];
    }),
  ].map(([t, px]) => [t, Math.min(most, px)]);
  const best = ways.reduce((a, b) => (b[1] > a[1] + 0.5 ? b : a));
  if (size && document.fonts.check('700 16px Barlow')) {
    fits.set(key, best);
  }
  return best;
}
// Who you are right now, in the corner. Hold it to toss them away. An empty ring when you're nobody
let worn = null;
function drawPerk() {
  const el = $('drop');
  const k = KIT[worn];
  const g = $('dropIcon').getContext('2d');
  el.classList.toggle('empty', !k);
  el.setAttribute('aria-label', k ? `${k.name}. Hold to toss it` : 'No character');
  g.clearRect(0, 0, 96, 96);
  if (k) {
    g.lineWidth = 5;
    g.lineJoin = 'round';
    g.strokeStyle = '#16204f';
    k.icon(g);
  }
}
// A use came back: the icon jumps, with a small +1. It stays in the corner, so nothing covers the game
export function rewarded() {
  const el = $('drop');
  el.classList.remove('back');
  void el.offsetWidth;
  el.classList.add('back');
}
$('plus').addEventListener('animationend', () => $('drop').classList.remove('back'));
let pressedAt = 0;
$('drop').addEventListener('pointerdown', () => {
  pressedAt = performance.now();
});
$('drop').addEventListener('pointerup', () => {
  if (worn && !sim.tune.cast && performance.now() - pressedAt < TOSS * 700) {
    toast('Hold it to toss it away.');
  }
});
// the button rings are repainted at every change, which phones are slow at
const inSteps = (k) => (Math.round(k * 12) / 12).toFixed(2);
// fx, fz: where the camera is looking
export function updateHud({ fx, fz }) {
  const pm = chars[app.meId].player;
  const fl = flip();
  const side = app.view === 'side';
  const s = [sim.score, sim.rounds, sim.twists.map((t) => t.id + t.team)].join('|');
  if (s !== lastScore) {
    lastScore = s;
    showScore();
  }
  showPick();
  for (const n of ['fire', 'kick']) {
    const el = $(n);
    const t = sim.label(pm, n);
    if (el.dataset.t !== t) {
      el.dataset.t = t;
      const span = el.querySelector('span');
      const [words, px] = fit(el, t);
      span.textContent = words;
      span.style.fontSize = px.toFixed(1) + 'px';
    }
  }
  const shots = pm.item && !sim.tune.cast ? pm.ammo : '';
  if ($('ammo').textContent !== String(shots)) {
    $('ammo').textContent = shots;
  }
  const ready = inSteps(Math.max(0, 1 - pm.cdFire));
  if (ready !== lastReady) {
    lastReady = ready;
    $('fire').style.setProperty('--c', ready);
  }
  if (worn !== pm.item) {
    worn = pm.item;
    drawPerk();
  }
  const hold = inSteps(1 - pm.hold / TOSS);
  if (hold !== lastHold) {
    lastHold = hold;
    $('drop').style.setProperty('--c', hold);
  }
  $('fire').classList.toggle('aim', pm.state === 'aim');
  pointTo(findTarget(), fx, fz, fl, side);
}
// Frame rate, for testing on real phones. The worst frame is what you feel as a stutter. The last lines
// remember the best and the slowest half second since it was switched on, so one screenshot says what went
// wrong. code: time spent in our own code. If that's small when it's slow, it's the drawing, or the phone
// holding itself back.
let beats = 0;
let total = 0;
let worst = 0;
let code = 0;
let best = 0;
let low = null;
let settling = 4;
export function countFrame(ms, codeMs) {
  if ($('fps').hidden === app.fps) {
    $('fps').hidden = !app.fps;
  }
  if (!app.fps) {
    low = null;
    best = 0;
    return;
  }
  beats++;
  total += ms;
  code += codeMs;
  worst = Math.max(worst, ms);
  if (total < 500) {
    return;
  }
  const fps = Math.round((beats * 1000) / total);
  const mine = (code / beats).toFixed(1);
  const sharp = `${renderer.getPixelRatio().toFixed(1)}x${app.lite ? ' lite' : ''}`;
  if (!app.playing || app.paused) {
    settling = 4;
  } // the first two seconds of a match don't count
  else if (settling > 0) {
    settling--;
  } else {
    best = Math.max(best, fps);
    if (!low || fps < low.fps) {
      low = { fps, text: `${fps} fps, ${sim.phase}\ncode ${mine} ms\n${sharp}` };
    }
  }
  $('fps').textContent =
    `${fps} fps\nworst ${Math.round(worst)} ms\n${renderer.info.render.calls} drawn\ncode ${mine} ms\n${sharp}${low ? `\n\nbest ${best} fps\nslowest:\n${low.text}` : ''}`;
  beats = total = worst = code = 0;
}
// One arrow, for whatever off screen matters most right now: someone coming for you, then the ball, then a
// teammate to pass to
const offScreen = (at) => {
  v3.copy(at).project(cam);
  return Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1 || v3.z > 1;
};
// everyone's watching the celebration
function findTarget() {
  if (sim.phase === 'goal') {
    return null;
  }
  const me = chars[app.meId];
  const my = me.root.position;
  const threat = chars.find(
    ({ player, root }) =>
      player.team !== me.player.team &&
      player.state !== 'down' &&
      offScreen(root.position) &&
      (player.aim?.v === me.player ||
        ((player.sprint > 0.5 || player.tell > 0) &&
          root.position.distanceTo(my) < 12 &&
          Math.cos(player.face - Math.atan2(my.x - root.position.x, my.z - root.position.z)) > 0.8)),
  );
  if (threat) {
    return { at: threat.root.position, color: '#ff2e4d' };
  }
  if (offScreen(eye())) {
    return { at: eye(), color: app.lesson?.spot ? 'var(--yellow)' : '' };
  }
  const mate = chars.find((c) => c.player.team === me.player.team && c !== me);
  return sim.owner === me.player && mate.player.state !== 'down' && offScreen(mate.root.position)
    ? { at: mate.root.position, color: me.player.team ? 'var(--yellow)' : '#8fb0ff' }
    : null;
}
function pointTo(target, fx, fz, fl, side) {
  const el = $('ballArrow');
  el.hidden = !target;
  if (!target) {
    return;
  }
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const bx = target.at.x - fx;
  const bz = target.at.z - fz;
  const X = fl * (side ? -bz : bx);
  const Y = fl * (side ? bx : bz);
  const k = Math.min((w / 2 - 26) / Math.max(0.01, Math.abs(X)), (h / 2 - 76) / Math.max(0.01, Math.abs(Y)));
  el.style.borderLeftColor = target.color;
  el.style.transform = `translate(${w / 2 + X * k}px,${h / 2 + Y * k}px) rotate(${Math.atan2(Y, X)}rad)`;
}
