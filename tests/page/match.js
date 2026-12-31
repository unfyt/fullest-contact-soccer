// A real match against bots, drawn for a few seconds: the quickest way to see that the page and the rules still
// work together.
import assert from 'node:assert/strict';
import { wait } from '../page.js';
import { startMatch } from './start.js';

export default function addSteps(page, step) {
  step('a match against bots keeps running', async () => {
    await startMatch(page);
    const findTick = () => page.run(() => __game.sim.tick);
    const before = await findTick();
    await wait(3000);
    await page.shot('match');
    assert((await findTick()) > before + 30);
  });

  step('and on a slow phone, with the extras dropped', async () => {
    await page.run(async () => {
      const { app } = await import('/view/base/setup.js');
      app.lite = true;
      // Something to draw fewer bits of
      __game.sim.events.push({ type: 'goal', team: 0, by: 0, x: 0, y: 1, z: 0 });
    });
    const findTick = () => page.run(() => __game.sim.tick);
    const before = await findTick();
    await wait(1000);
    await page.shot('match-slow-phone');
    assert((await findTick()) > before + 10);
  });
}
