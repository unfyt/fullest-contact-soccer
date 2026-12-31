// For the tests that let bots play for minutes: things that should never happen, whatever else does.
import assert from 'node:assert/strict';

// Someone in the stands (off) may be a bit further out
export function assertInsideArena(sim) {
  for (const player of sim.players) {
    const { x, y, z } = player.body.translation();
    const furthest = player.off ? 12.5 : 12;
    const isInside = Math.abs(x) < furthest && Math.abs(z) < 21 && y > 0 && y < 14;
    assert(isInside, `player ${player.id} left the arena: ${JSON.stringify({ x, y, z })}`);
  }
}

// Watches how long the ball lies still. Call it every tick
export function createStillnessWatch(sim) {
  let still = 0;
  const watch = {
    longest: 0, // in seconds
    tick() {
      const { x, z } = sim.ball.linvel();
      const isStill = sim.phase === 'play' && Math.hypot(x, z) < 0.3;
      still = isStill ? still + 1 : 0;
      watch.longest = Math.max(watch.longest, still / 60);
    },
  };
  return watch;
}
