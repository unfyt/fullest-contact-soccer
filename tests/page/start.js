// Getting from the front page into a match, and what more than one part looks at.
import assert from 'node:assert/strict';
import { wait } from '../page.js';

export const PHONE = [390, 780];

export async function startMatch(page) {
  await page.clickAll('#go', '#solo');
  await page.until(`__game.sim.phase === 'play'`, 'kickoff');
}
export async function startPractice(page) {
  await page.clickAll('#practice', '#free');
  await page.until(`__game.sim.phase === 'play'`, 'practice');
}

// Three rounds to one, as if it had just been played. stats: what you did in it
export function endMatch(page, stats = {}) {
  return page.run((mine) => {
    const { sim } = __game;
    sim.rounds = [3, 1];
    sim.phase = 'over';
    Object.assign(sim.players[0].stats, mine);
    sim.events.push({ type: 'over', x: 0, y: 0, z: 0 });
  }, stats);
}

// Everyone at the end of a match, head and feet, in the part of the screen the menu leaves free
export async function assertLinedUp(page) {
  for (const [width, height] of [
    [393, 852],
    [375, 548],
    [320, 568],
    [734, 340],
  ]) {
    await page.resize(width, height);
    await wait(300);
    await page.shot(`lineup-${width}x${height}`);
    assert.deepEqual(await page.run(findAnyoneCutOff), [], `on ${width}x${height}`);
  }
  await page.resetSize();
}
// Runs in the page
async function findAnyoneCutOff() {
  const { app } = await import('/view/base/setup.js');
  const { cam } = await import('/view/base/scene.js');
  const { chars } = await import('/view/players/characters.js');
  if (!app.lineup) {
    return ['nobody is lined up'];
  }
  const FEET = -0.8;
  const HEAD = 1.2;
  const menu = document.querySelector('#menu').getBoundingClientRect();
  const isMenuBeside = menu.left > 0;
  const cutOff = [];
  chars.forEach((character, i) => {
    for (const height of [FEET, HEAD]) {
      const spot = character.root.position.clone();
      spot.y += height;
      spot.project(cam);
      const x = ((spot.x + 1) / 2) * innerWidth;
      const y = ((1 - spot.y) / 2) * innerHeight;
      const isOffScreen = x < 0 || x > innerWidth || y < 0 || y > innerHeight;
      const isBehindMenu = isMenuBeside ? x > menu.left : y > menu.top + 12;
      if (isOffScreen || isBehindMenu) {
        cutOff.push(`player ${i} at height ${height}`);
      }
    }
  });
  return cutOff;
}
