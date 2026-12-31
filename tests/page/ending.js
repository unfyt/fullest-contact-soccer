// The end of a match: the awards, the line-up, and the hats you win.
import assert from 'node:assert/strict';
import { wait } from '../page.js';
import { PHONE, assertLinedUp, endMatch, startMatch } from './start.js';

export default function addSteps(page, step) {
  const { click, run, shot, text } = page;

  step('winning shows the result, and an award unlocks a hat', async () => {
    await startMatch(page);
    await endMatch(page, { floored: 9, kos: 4 });
    await page.until(() => document.querySelector('#title').textContent === 'You won', 'the result screen');
    assert.match(await text('#result .awards .new'), /Bandages/);
    await shot('awards');
  });

  step('everyone is in the line-up', async () => {
    await assertLinedUp(page);
    await page.resize(...PHONE);
    await wait(300);
    await shot('awards-phone');
    await page.resetSize();
  });

  step('from there you can play again or go to the menu', async () => {
    const buttons = await run(() =>
      [...document.querySelectorAll('#result button')].map((button) => button.textContent),
    );
    assert.deepEqual(buttons, ['Rematch', 'Main menu']);
  });

  step('the hat you won stays on', async () => {
    await page.clickAll('#result .home', '#me', '#hatNext');
    await wait(200);
    await shot('looks');
    assert.equal(await run(() => JSON.parse(localStorage.getItem('fcs-looks')).worn), 'bandage');
    await click('#meDone');
    assert(!(await page.isHidden('#home')));
  });

  step('editing your saved looks gets you caught, once', async () => {
    await run(() => {
      const saved = JSON.parse(localStorage.getItem('fcs-looks'));
      saved.won.push('halo');
      localStorage.setItem('fcs-looks', JSON.stringify(saved));
    });
    await page.reload('?edited');
    assert.match(await text('#toast'), /hackerman/);
    await wait(400);
    await shot('hackerman');
    await page.reload('?again');
    assert.doesNotMatch(await text('#toast'), /hackerman/);
  });
}
