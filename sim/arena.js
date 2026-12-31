// The court as the physics sees it: walls, goals, and whether something is in one. How it looks is in
// view/court/arena.js.
import { PITCH } from './rules.js';

const HALF_W = PITCH.w / 2;
const HALF_L = PITCH.l / 2;
const HEIGHT = 12; // of the walls, up to the ceiling
const NORMAL = { w: PITCH.goalW, h: PITCH.goalH };
const BARN = { w: 12, h: 4.5 }; // a barn door of a goal

export function createArena(sim, R, kit) {
  const { world } = sim;
  const { on } = kit;

  // Its middle, and how far it reaches from there each way
  function box(x, y, z, halfX, halfY, halfZ, angle = 0) {
    const shape = R.ColliderDesc.cuboid(halfX, halfY, halfZ)
      .setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) })
      .setFriction(0.1)
      .setRestitution(0.6);
    return world.createCollider(shape);
  }

  // The floor and the ceiling, then tall walls so nothing leaves, with the corners cut off so the ball never
  // gets stuck
  box(0, -0.5, 0, 40, 0.5, 40).setFriction(0.6);
  box(0, HEIGHT + 0.5, 0, 40, 0.5, 40);
  for (const side of [-1, 1]) {
    box(side * (HALF_W + 2), HEIGHT / 2, 0, 2, HEIGHT / 2, HALF_L + 4);
    for (const corner of [-1, 1]) {
      const angle = (corner * side * Math.PI) / 4;
      box((corner * PITCH.w) / 2, HEIGHT / 2, (side * PITCH.l) / 2, 2, HEIGHT / 2, 0.5, angle);
    }
  }

  // ---------- The ends ----------
  // Both by the team defending them, and rebuilt when a twist changes the size of the goal
  const goals = [0, 1].map(() => ({ w: 0, h: 0 }));
  const endWalls = [[], []];
  const goalAt = (z) => goals[z < 0 ? 1 : 0];

  function buildEnd(team, { w: width, h: height }) {
    const goal = goals[team];
    if (goal.w === width) {
      return;
    }
    for (const wall of endWalls[team]) {
      world.removeCollider(wall, false);
    }
    goal.w = width;
    goal.h = height;

    // Solid all the way back: a ball once got wedged in a gap above the goal
    const end = team ? -1 : 1;
    const beside = (PITCH.w - width) / 4;
    const deep = PITCH.goalD / 2;
    const z = end * (HALF_L + deep);
    const back = end * (HALF_L + PITCH.goalD + 0.5);
    endWalls[team] = [
      box(-(width / 2 + beside), HEIGHT / 2, z, beside, HEIGHT / 2, deep),
      box(width / 2 + beside, HEIGHT / 2, z, beside, HEIGHT / 2, deep),
      box(0, height + 5, z, width / 2, 5, deep),
      box(0, HEIGHT / 2, back, width / 2 + 1, HEIGHT / 2, 0.5),
    ];
  }

  // The size the house rules want
  function fitGoals() {
    for (const team of [0, 1]) {
      buildEnd(team, on('goals', team) ? BARN : NORMAL);
    }
  }

  // ---------- Where the ball is ----------
  function inGoal(ball) {
    const goal = goalAt(ball.z);
    const overTheLine = Math.abs(ball.z) > HALF_L + sim.ballR;
    return overTheLine && Math.abs(ball.x) < goal.w / 2 + 0.3 && ball.y < goal.h + 0.3;
  }

  // Anywhere but the court or a goal
  function outside(ball) {
    const goal = goalAt(ball.z);
    const missesGoal = ball.y > goal.h + 0.3 || Math.abs(ball.x) > goal.w / 2 + 0.3;
    const room = missesGoal ? 0.2 : PITCH.goalD + 1;
    const onCourt = Math.abs(ball.x) < HALF_W + 0.2 && Math.abs(ball.z) < HALF_L + room;
    return !(onCourt && ball.y > -2 && ball.y < 20);
  }

  sim.goals = goals;
  return { goalAt, fitGoals, inGoal, outside };
}
