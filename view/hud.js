// Score, banners, button labels and the arrow to the ball.
import { NIGHT, TOSS } from '../sim/rules.js';
import { TWISTS } from '../sim/twists.js';
import { $, T, app, sim } from './setup.js';
import { cam, renderer, stage } from './scene.js';
import { ballMesh, chars } from './characters.js';
import { BUTTONS, flip } from './input.js';

export function showScore() {
  for (const i of [0, 1]) { const el = $('s' + i); el.textContent = sim.score[i]; el.dataset.pips = '★'.repeat(sim.rounds[i]) + '☆'.repeat(NIGHT - sim.rounds[i]); }
  $('score').classList.toggle('practice', sim.practice); $('rules').textContent = ''; $('rules').append(...sim.twists.map(t => Object.assign(document.createElement('span'), { textContent: t.team < 0 ? TWISTS[t.id].shared : (TWISTS[t.id].for === 'us' ? '▲ ' : '▼ ') + TWISTS[t.id].name, className: ['b', 'y'][t.team] || '' })));
}
// The same choices, read by the team they're aimed at
const THEIRS = { ice: "You won't be able to stop.", moon: "Get hit and you'll float away.", fists: 'Every hit will hurt you more.', armed: 'They start every kickoff with a gun.', goals: 'The goal you defend gets a lot bigger.' };
// Between rounds: the losers choose a twist
function showPick() {
  const on = sim.phase === 'pick', el = $('pick'); if (!on) { app.vote = 0; if (!el.hidden) el.hidden = true; return; }
  const ours = sim.players[app.meId].team === sim.first, key = sim.choices.join() + ours;
  if (el.hidden || el.dataset.key !== key) {
    el.hidden = false; el.dataset.key = key; $('pickTitle').textContent = ours ? 'You lost the round. Get even.' : "They lost, so they're getting even with you.";
    $('choices').textContent = ''; sim.choices.forEach((id, i) => { const b = document.createElement('button'), n = document.createElement('b'); n.textContent = TWISTS[id].name; b.append(n, ours ? TWISTS[id].text : THEIRS[id]); b.disabled = !ours; b.onclick = () => { app.vote = i + 1; }; $('choices').append(b); });
  }
  const left = String(Math.max(0, Math.ceil(sim.timer))); if ($('pickTime').textContent !== left) $('pickTime').textContent = left;
}
let bannerT = 0;
export const banner = (text, color, ms) => { const b = $('banner'); b.classList.remove('on'); b.textContent = text; b.style.color = color; void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); };
export const toast = t => { const b = $('toast'); b.textContent = t; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { b.hidden = true; }, 3500); };

const v3 = new T.Vector3(); let lastScore = '', lastReady = '', lastHold = '';
const inSteps = k => (Math.round(k * 12) / 12).toFixed(2);      // the button rings are repainted at every change, which phones are slow at
export function updateHud({ fx, fz }) {           // fx, fz: where the camera is looking
  const pm = chars[app.meId].p, fl = flip(), side = app.view === 'side';
  const s = [sim.score, sim.rounds, sim.twists.map(t => t.id + t.team)].join('|'); if (s !== lastScore) { lastScore = s; showScore(); }
  showPick();
  for (const n of BUTTONS) { const el = $(n), t = sim.label(pm, n); if (el.dataset.t !== t) { el.dataset.t = t; el.querySelector('span').textContent = t; } }
  const shots = pm.item && !sim.practice ? pm.ammo : ''; if ($('ammo').textContent !== String(shots)) $('ammo').textContent = shots;
  const ready = inSteps(Math.max(0, 1 - pm.cdFire)); if (ready !== lastReady) { lastReady = ready; $('fire').style.setProperty('--c', ready); }
  const hold = inSteps(pm.hold > 0.2 ? 1 - pm.hold / TOSS : 1); if (hold !== lastHold) { lastHold = hold; $('kick').style.setProperty('--c', hold); }
  $('fire').classList.toggle('aim', pm.state === 'aim');
  pointTo(findTarget(), fx, fz, fl, side);
}
// Frame rate, for testing on real phones. The worst frame is what you feel as a stutter. The last lines remember the best and
// the slowest half second since it was switched on, so one screenshot says what went wrong. code: time spent in our own
// code. If that's small when it's slow, it's the drawing, or the phone holding itself back.
let beats = 0, total = 0, worst = 0, code = 0, best = 0, low = null, settling = 4;
export function countFrame(ms, codeMs) {
  if ($('fps').hidden === app.fps) $('fps').hidden = !app.fps;
  if (!app.fps) { low = null; best = 0; return; }
  beats++; total += ms; code += codeMs; worst = Math.max(worst, ms); if (total < 500) return;
  const fps = Math.round(beats * 1000 / total), mine = (code / beats).toFixed(1), sharp = `${renderer.getPixelRatio().toFixed(1)}x${app.lite ? ' lite' : ''}`;
  if (!app.playing || app.paused) settling = 4;      // the first two seconds of a match don't count
  else if (settling > 0) settling--;
  else { best = Math.max(best, fps); if (!low || fps < low.fps) low = { fps, text: `${fps} fps, ${sim.phase}\ncode ${mine} ms\n${sharp}` }; }
  $('fps').textContent = `${fps} fps\nworst ${Math.round(worst)} ms\n${renderer.info.render.calls} drawn\ncode ${mine} ms\n${sharp}${low ? `\n\nbest ${best} fps\nslowest:\n${low.text}` : ''}`; beats = total = worst = code = 0;
}
// One arrow, for whatever off screen matters most right now: someone coming for you, then the ball, then a teammate to pass to
const offScreen = at => { v3.copy(at).project(cam); return Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1 || v3.z > 1; };
function findTarget() {
  const me = chars[app.meId], my = me.root.position;
  const threat = chars.find(({ p, root }) => p.team !== me.p.team && p.state !== 'down' && offScreen(root.position) && (p.aim?.v === me.p || ((p.sprint > 0.5 || p.tell > 0) && root.position.distanceTo(my) < 12 && Math.cos(p.face - Math.atan2(my.x - root.position.x, my.z - root.position.z)) > 0.8)));
  if (threat) return { at: threat.root.position, color: '#ff2e4d' };
  if (offScreen(ballMesh.position)) return { at: ballMesh.position, color: '' };
  const mate = chars.find(c => c.p.team === me.p.team && c !== me);
  return sim.owner === me.p && mate.p.state !== 'down' && offScreen(mate.root.position) ? { at: mate.root.position, color: me.p.team ? 'var(--yellow)' : '#8fb0ff' } : null;
}
function pointTo(target, fx, fz, fl, side) {
  const el = $('ballArrow'); el.hidden = !target; if (!target) return;
  const w = stage.clientWidth, h = stage.clientHeight, bx = target.at.x - fx, bz = target.at.z - fz, X = fl * (side ? -bz : bx), Y = fl * (side ? bx : bz), k = Math.min((w / 2 - 26) / Math.max(0.01, Math.abs(X)), (h / 2 - 76) / Math.max(0.01, Math.abs(Y)));
  el.style.borderLeftColor = target.color; el.style.transform = `translate(${w / 2 + X * k}px,${h / 2 + Y * k}px) rotate(${Math.atan2(Y, X)}rad)`;
}
