// The close-up while you aim: a second picture in a small panel, with the crosshair over it. It stays up
// briefly after the shot, so you see what you did.
import { $, T, app, fx } from '../base/setup.js';
import { renderer, scene, stage } from '../base/scene.js';
import { chars } from '../players/characters.js';
import { lasers } from '../court/markers.js';
import { tone } from './sound.js';

const camera = new T.PerspectiveCamera(34, 1, 0.1, 160);
const panel = $('scope');
const crosshair = $('cross');
const label = $('zone');
let victim = null; // who's in the picture
const facing = { x: 0, z: 1 }; // and which way you were aiming
let lastZone = '';

export function drawCloseup(dt) {
  const { player } = chars[app.meId];
  const { aim } = player;
  if (aim?.v) {
    victim = aim.v;
    facing.x = Math.sin(player.face);
    facing.z = Math.cos(player.face);
    fx.scopeHold = 0.01;
  } else {
    fx.scopeHold -= dt;
  }
  const isOn = app.playing && victim && (aim?.v || fx.scopeHold > 0);
  if (!isOn) {
    close();
    return;
  }

  const size = Math.round(Math.min(210, stage.clientWidth * 0.54, stage.clientHeight * 0.52));
  open(size);
  const at = chars[victim.id].root.position;
  camera.position.set(at.x - facing.x * 4.6, 1.5, at.z - facing.z * 4.6);
  camera.lookAt(at.x, Math.max(0.85, at.y), at.z);
  camera.updateMatrixWorld();
  crosshair.hidden = !aim;
  if (aim) {
    moveCrosshair(aim, at, size);
    showZone(aim.zone);
  }
  drawPanel(size);
}

function open(size) {
  if (panel.hidden) {
    panel.hidden = false;
    panel.style.height = size + 'px';
    panel.style.width = size + 'px';
    panel.classList.add('zoomed');
  }
}
function close() {
  if (!panel.hidden) {
    panel.hidden = true;
    panel.classList.remove('zoomed');
    lastZone = '';
  }
}

const point = new T.Vector3(); // scratch
function moveCrosshair({ u, h }, at, size) {
  point.set(at.x - facing.z * u, at.y - 0.9 + h, at.z + facing.x * u).project(camera);
  const x = ((point.x + 1) * size) / 2;
  const y = ((1 - point.y) * size) / 2;
  crosshair.style.transform = `translate(${x}px,${y}px)`;
}

// What you'd hit if you let go now
const ZONES = {
  miss: { color: '' },
  leg: { color: '#2748e0', from: 420, to: 420 },
  body: { color: '#2748e0', from: 700, to: 420 },
  head: { color: '#ff2e4d', from: 1250, to: 1250 },
};
function showZone(zone) {
  if (zone === lastZone) {
    return;
  }
  lastZone = zone;
  const { color, from, to } = ZONES[zone];
  label.textContent = zone.toUpperCase();
  label.style.background = color;
  crosshair.classList.toggle('on', zone !== 'miss');
  if (from) {
    tone(from, to, 0.05, 0.14, 'triangle');
  }
}

// Just above the buttons, without you or the lasers in the way
function drawPanel(size) {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const left = Math.round(width / 2 - size / 2);
  const top = height - 72 - size;
  const inTheWay = [...lasers, chars[app.meId].root].filter((thing) => thing.visible);
  for (const thing of inTheWay) {
    thing.visible = false;
  }
  renderer.setScissorTest(true);
  renderer.setScissor(left, top, size, size);
  renderer.setViewport(left, top, size, size);
  renderer.render(scene, camera);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, width, height);
  for (const thing of inTheWay) {
    thing.visible = true;
  }
}
