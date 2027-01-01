// Goes through the real page: every menu, every effect, aiming, both cameras, touch controls and an online
// lobby. Fails on any page error.
//
// Usage: node tests/browser.test.js [folder for screenshots]
//
// Each part is a file in tests/page/ and needs nothing from the others. They take turns in one browser.
// PART=touch, or PART=touch,twists, runs just those. tests/run.js gives each part a browser of its own.
//
// Inside a part, each step carries on from the one before, like a person would. So once one has failed, the
// rest of that part is skipped.
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { openPage } from './page.js';
import addCharacters from './page/characters.js';
import addEffects from './page/effects.js';
import addEnding from './page/ending.js';
import addMatch from './page/match.js';
import addMenus from './page/menus.js';
import addOnline from './page/online.js';
import addStrangers from './page/strangers.js';
import addTouch from './page/touch.js';
import addTwists from './page/twists.js';
import addUpdates from './page/updates.js';

// Updates, online and strangers come last, because they change what the browser is given from then on
const PARTS = {
  menus: addMenus,
  effects: addEffects,
  ending: addEnding,
  characters: addCharacters,
  match: addMatch,
  touch: addTouch,
  twists: addTwists,
  updates: addUpdates,
  online: addOnline,
  strangers: addStrangers,
};
const chosen = process.env.PART?.split(',') || Object.keys(PARTS);
for (const name of chosen) {
  assert(PARTS[name], `there's no part called ${name}`);
}

const page = await openPage(process.argv[2]);
after(page.close);

for (const [name, addSteps] of Object.entries(PARTS)) {
  if (!chosen.includes(name)) {
    continue;
  }
  describe('page:' + name, () => {
    let hasFailed = false;
    const step = (title, play) =>
      test(title, async (context) => {
        if (hasFailed) {
          context.skip('something before it failed');
          return;
        }
        try {
          await play();
        } catch (error) {
          hasFailed = true;
          throw error;
        }
      });

    step('the page opens', async () => {
      page.problems.length = 0;
      await page.open();
    });
    addSteps(page, step);
    test('the page reported no errors', () => {
      assert.deepEqual(page.problems, []);
    });
  });
}
