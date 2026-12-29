// Score, banners, button labels and the arrow to the ball.
import { NIGHT } from '../sim/rules.js';
import { TWISTS } from '../sim/twists.js';
import { $, T, app, sim } from './setup.js';
import { cam, stage } from './scene.js';
import { ballMesh, chars } from './characters.js';
import { BUTTONS, flip } from './input.js';

export function showScore() {
  for (const i of [0, 1]) { const el = $('s' + i); el.textContent = sim.score[i]; el.dataset.pips = '★'.repeat(sim.rounds[i]) + '☆'.repeat(NIGHT - sim.rounds[i]); }
  $('score').classList.toggle('practice', sim.practice); $('rules').textContent = ''; $('rules').append(...sim.twists.map(id => Object.assign(document.createElement('span'), { textContent: TWISTS[id].name })));
}
// Between rounds: the losers choose a twist
function showPick() {
  const on = sim.phase === 'pick', el = $('pick'); if (!on) { app.vote = 0; if (!el.hidden) el.hidden = true; return; }
  const ours = sim.players[app.meId].team === sim.first, key = sim.choices.join() + ours;
  if (el.hidden || el.dataset.key !== key) {
    el.hidden = false; el.dataset.key = key; $('pickTitle').textContent = ours ? 'You lost the round. Change the rules.' : "They lost, so they're changing the rules.";
    $('choices').textContent = ''; sim.choices.forEach((id, i) => { const b = document.createElement('button'), n = document.createElement('b'); n.textContent = TWISTS[id].name; b.append(n, TWISTS[id].text); b.disabled = !ours; b.onclick = () => { app.vote = i + 1; }; $('choices').append(b); });
  }
  $('pickTime').textContent = Math.max(0, Math.ceil(sim.timer));
}
let bannerT = 0;
export const banner = (text, color, ms) => { const b = $('banner'); b.classList.remove('on'); b.textContent = text; b.style.color = color; void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); };
export const toast = t => { const b = $('toast'); b.textContent = t; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { b.hidden = true; }, 3500); };

const v3 = new T.Vector3(); let lastScore = '';
export function updateHud({ fx, fz }) {           // fx, fz: where the camera is looking
  const pm = chars[app.meId].p, fl = flip(), side = app.view === 'side';
  const s = [sim.score, sim.rounds, sim.twists].join('|'); if (s !== lastScore) { lastScore = s; showScore(); }
  showPick();
  for (const n of BUTTONS) { const el = $(n), t = sim.label(pm, n); if (el.dataset.t !== t) { el.dataset.t = t; el.querySelector('span').textContent = t; } }
  const shots = pm.item && !sim.practice ? pm.ammo : ''; if ($('ammo').textContent !== String(shots)) $('ammo').textContent = shots;
  $('fire').style.setProperty('--c', Math.max(0, 1 - pm.cdFire).toFixed(2)); $('fire').classList.toggle('aim', pm.state === 'aim'); $('stick').classList.toggle('run', pm.sprint > 0.5);
  v3.copy(ballMesh.position).project(cam); const w = stage.clientWidth, h = stage.clientHeight, el = $('ballArrow'), off = Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1 || v3.z > 1;
  el.hidden = !off; if (off) { const bx = ballMesh.position.x - fx, bz = ballMesh.position.z - fz, X = fl * (side ? -bz : bx), Y = fl * (side ? bx : bz), k = Math.min((w / 2 - 26) / Math.max(0.01, Math.abs(X)), (h / 2 - 76) / Math.max(0.01, Math.abs(Y))); el.style.transform = `translate(${w / 2 + X * k}px,${h / 2 + Y * k}px) rotate(${Math.atan2(Y, X)}rad)`; }
}
