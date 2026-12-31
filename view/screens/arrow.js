// One arrow at the edge of the screen, for whatever you can't see that matters most right now: someone coming
// for you, then the ball, then a teammate to pass to.
import { $, T, app, sim } from '../base/setup.js';
import { cam, stage } from '../base/scene.js';
import { flip } from '../controls/input.js';
import { chars, eye } from '../players/characters.js';

const RED = '#ff2e4d';
const PALE_BLUE = '#8fb0ff';
const YELLOW = 'var(--yellow)';
// Pixels kept clear at the edges
const BESIDE = 26;
const ABOVE = 76;

// fx, fz: where the camera is looking
export function updateArrow({ fx, fz }) {
  const target = findTarget();
  const arrow = $('ballArrow');
  arrow.hidden = !target;
  if (!target) {
    return;
  }
  const { x, y } = wayOnScreen(target.at.x - fx, target.at.z - fz);
  const halfWidth = stage.clientWidth / 2;
  const halfHeight = stage.clientHeight / 2;
  // Out from the middle until it reaches a side
  const reach = Math.min(
    (halfWidth - BESIDE) / Math.max(0.01, Math.abs(x)),
    (halfHeight - ABOVE) / Math.max(0.01, Math.abs(y)),
  );
  const left = halfWidth + x * reach;
  const top = halfHeight + y * reach;
  arrow.style.borderLeftColor = target.color;
  arrow.style.transform = `translate(${left}px,${top}px) rotate(${Math.atan2(y, x)}rad)`;
}

function wayOnScreen(dx, dz) {
  const turn = flip();
  return app.view === 'side' ? { x: turn * -dz, y: turn * dx } : { x: turn * dx, y: turn * dz };
}

function findTarget() {
  // Everyone's watching the celebration
  if (sim.phase === 'goal') {
    return null;
  }
  const me = chars[app.meId];
  const threat = chars.find((char) => isThreat(char, me));
  if (threat) {
    return { at: threat.root.position, color: RED };
  }
  if (isOffScreen(eye())) {
    return { at: eye(), color: app.lesson?.spot ? YELLOW : '' };
  }
  const mate = chars.find((char) => char.player.team === me.player.team && char !== me);
  const canPass = sim.owner === me.player && mate.player.state !== 'down';
  if (canPass && isOffScreen(mate.root.position)) {
    return { at: mate.root.position, color: me.player.team ? YELLOW : PALE_BLUE };
  }
  return null;
}

// Aiming at you, or close and coming at you fast
function isThreat({ player, root }, me) {
  const canHurt = player.team !== me.player.team && player.state !== 'down';
  if (!canHurt || !isOffScreen(root.position)) {
    return false;
  }
  if (player.aim?.v === me.player) {
    return true;
  }
  const mine = me.root.position;
  const wayToMe = Math.atan2(mine.x - root.position.x, mine.z - root.position.z);
  const isAttacking = player.sprint > 0.5 || player.tell > 0;
  const isNear = root.position.distanceTo(mine) < 12;
  const isFacingMe = Math.cos(player.face - wayToMe) > 0.8;
  return isAttacking && isNear && isFacingMe;
}

const point = new T.Vector3(); // scratch
function isOffScreen(position) {
  point.copy(position).project(cam);
  return Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || point.z > 1;
}
