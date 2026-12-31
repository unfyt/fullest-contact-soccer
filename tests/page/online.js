// Hosting an online match, over a pretend room with nobody else in it.
import assert from 'node:assert/strict';
import { wait } from '../page.js';
import { assertLinedUp, endMatch, startMatch } from './start.js';

const EMPTY_ROOM = `window.claude = {
  use: async () => ({
    join: async () => ({
      peers: () => [{ peer: 'a', sameTab: true, presence: {} }],
      onPeers() {},
      presence: async () => {},
      connected: () => true,
      leave: async () => {},
    }),
  }),
}`;

export default function addSteps(page, step) {
  const { click, clickAll, isHidden, run, shot, text, until } = page;

  // The lobby used to think it was over before it began
  step('after a match on your own, a new lobby is ready to start', async () => {
    await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: EMPTY_ROOM });
    await page.reload('?online');
    await startMatch(page);
    await endMatch(page);
    await until(() => !document.querySelector('#result').hidden, 'the solo result');
    await clickAll('#result .home', '#go', '#friends', '#make');
    await until(() => !document.querySelector('#lobby').hidden, 'the lobby');
    assert.equal(await text('#seats .you b'), 'You');
    assert.equal(await text('#startNet'), 'Kick off');
    await shot('lobby');
  });

  step('it fits the narrowest phone', async () => {
    await page.resize(320, 568);
    await wait(100);
    await shot('lobby-phone');
    assert.deepEqual(await page.buttonsTooSmall('#lobby'), []);
    await page.resetSize();
  });

  step('you can change how you look, and come back to it', async () => {
    await click('#lobbyMe');
    await wait(200);
    await clickAll('#hairNext', '#meDone');
    assert(!(await isHidden('#lobby')));
  });

  step('kick off', async () => {
    await click('#startNet');
    await until(`__game.net.st === 'play' && __game.sim.phase === 'play'`, 'the online kickoff');
    await wait(500);
    await shot('online');
  });

  step('at the end, the line-up stands above the lobby', async () => {
    await endMatch(page);
    await until(() => document.querySelector('#lobbyTitle').textContent === 'You won', 'the online result');
    await assertLinedUp(page);
    await shot('online-over');
    const canChangeLooks = await run(() => document.querySelector('#lobbyMe').offsetWidth > 0);
    assert(!canChangeLooks, "there's no way into your player from the end of a match");
  });

  step('a rematch breaks up the line-up', async () => {
    await click('#startNet');
    await until(
      () => __game.sim.phase === 'play' && document.querySelector('#menu').hidden,
      'the online rematch',
    );
    const isStillLinedUp = await run(async () => {
      const { app } = await import('/view/base/setup.js');
      return !!app.lineup || document.body.classList.contains('booked');
    });
    assert(!isStillLinedUp);
  });

  step('leaving goes home', async () => {
    await click('#quit');
    assert(await run(() => !__game.net));
    assert(!(await isHidden('#home')));
  });
}
