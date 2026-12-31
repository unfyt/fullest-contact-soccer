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
}
