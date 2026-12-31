// The court as the physics sees it: walls, goals, and whether something is in one. How it looks is in
// view/court/arena.js.
import { PITCH } from './rules.js';

export function createArena(sim, R, kit) {
  const { world } = sim;
  const { on } = kit;
  const { w, l, goalD } = PITCH;
  const H = 12;

  // Tall walls so nothing leaves, chamfered corners so the ball never gets stuck
  const box = (x, y, z, hx, hy, hz, yaw = 0) =>
    world.createCollider(
      R.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(x, y, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setFriction(0.1)
        .setRestitution(0.6),
    );
  box(0, -0.5, 0, 40, 0.5, 40).setFriction(0.6);
  box(0, H + 0.5, 0, 40, 0.5, 40);
  for (const s of [-1, 1]) {
    box(s * (w / 2 + 2), H / 2, 0, 2, H / 2, l / 2 + 4);
    for (const t of [-1, 1]) {
      box((t * w) / 2, H / 2, (s * l) / 2, 2, H / 2, 0.5, (t * s * Math.PI) / 4);
    }
  }
  // The end walls and goals, rebuilt when a twist changes their size by the team defending it
  const goals = [0, 1].map(() => ({ w: 0, h: 0 }));
  const walls = [[], []];
  const goalAt = (z) => goals[z < 0 ? 1 : 0];
  function buildEnd(team, gw, gh) {
    const goal = goals[team];
    const ends = [];
    const s = team ? -1 : 1;
    if (goal.w === gw) {
      return;
    }
    for (const c of walls[team]) {
      world.removeCollider(c, false);
    }
    goal.w = gw;
    goal.h = gh;
    walls[team] = ends;
    // solid all the way back: a ball once got wedged in a gap above the goal
    const side = (w - gw) / 4;
    const deep = goalD / 2;
    for (const t of [-1, 1]) {
      ends.push(box(t * (gw / 2 + side), H / 2, s * (l / 2 + deep), side, H / 2, deep));
    }
    ends.push(
      box(0, gh + 5, s * (l / 2 + deep), gw / 2, 5, deep),
      box(0, H / 2, s * (l / 2 + goalD + 0.5), gw / 2 + 1, H / 2, 0.5),
    );
  }
  const BARN = [12, 4.5]; // a barn door of a goal
  function fitGoals() {
    for (const t of [0, 1]) {
      if (on('goals', t)) {
        buildEnd(t, ...BARN);
      } else {
        buildEnd(t, PITCH.goalW, PITCH.goalH);
      }
    }
  }
  // For the ball, at b
  const inGoal = (b) => {
    const goal = goalAt(b.z);
    return Math.abs(b.z) > l / 2 + sim.ballR && Math.abs(b.x) < goal.w / 2 + 0.3 && b.y < goal.h + 0.3;
  };
  const outside = (b) => {
    // anywhere but the court or a goal
    const goal = goalAt(b.z);
    return !(
      Math.abs(b.x) < w / 2 + 0.2 &&
      Math.abs(b.z) < l / 2 + (b.y > goal.h + 0.3 || Math.abs(b.x) > goal.w / 2 + 0.3 ? 0.2 : goalD + 1) &&
      b.y > -2 &&
      b.y < 20
    );
  };

  sim.goals = goals;
  return { goalAt, fitGoals, inGoal, outside };
}
