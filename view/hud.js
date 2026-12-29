// Score, banners, button labels and the arrow to the ball.
import { $, T, app, sim } from './setup.js';
import { cam, stage } from './scene.js';
import { ballMesh, chars } from './characters.js';
import { BUTTONS, flip } from './input.js';

export const showScore = () => { $('s0').textContent = sim.score[0]; $('s1').textContent = sim.score[1]; };
let bannerT = 0;
export const banner = (text, color, ms) => { const b = $('banner'); b.classList.remove('on'); b.textContent = text; b.style.color = color; void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.remove('on'), ms); };
export const toast = t => { const b = $('toast'); b.textContent = t; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { b.hidden = true; }, 3500); };

const v3 = new T.Vector3(); let lastScore = '';
export function updateHud({ fx, fz }) {           // fx, fz: where the camera is looking
  const pm = chars[app.meId].p, fl = flip(), side = app.view === 'side';
  if (app.net) { const s = sim.score.join(); if (s !== lastScore) { lastScore = s; showScore(); } }
  for (const n of BUTTONS) { const el = $(n), t = sim.label(pm, n); if (el.dataset.t !== t) { el.dataset.t = t; el.querySelector('span').textContent = t; } }
  const shots = pm.item && !sim.practice ? pm.ammo : ''; if ($('ammo').textContent !== String(shots)) $('ammo').textContent = shots;
  $('fire').style.setProperty('--c', Math.max(0, 1 - pm.cdFire).toFixed(2)); $('fire').classList.toggle('aim', pm.state === 'aim'); $('stick').classList.toggle('run', pm.sprint > 0.5);
  v3.copy(ballMesh.position).project(cam); const w = stage.clientWidth, h = stage.clientHeight, el = $('ballArrow'), off = Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1 || v3.z > 1;
  el.hidden = !off; if (off) { const bx = ballMesh.position.x - fx, bz = ballMesh.position.z - fz, X = fl * (side ? -bz : bx), Y = fl * (side ? bx : bz), k = Math.min((w / 2 - 26) / Math.max(0.01, Math.abs(X)), (h / 2 - 76) / Math.max(0.01, Math.abs(Y))); el.style.transform = `translate(${w / 2 + X * k}px,${h / 2 + Y * k}px) rotate(${Math.atan2(Y, X)}rad)`; }
}
