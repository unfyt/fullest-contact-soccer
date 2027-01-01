// Playing with strangers, over pretend rooms. The first one is full, and nobody's in the second.
import assert from 'node:assert/strict';
import { wait } from '../page.js';
import { PHONE, assertLinedUp, endMatch } from './start.js';

// window.says(room, id, message) is someone else in a room saying something. window.sent is what we last said
const ROOMS = `
  const listeners = {};
  const change = (room, what) => listeners[room]?.({ joined: [], updated: [], left: [], ...what });
  window.says = (room, peer, d) => change(room, { updated: [{ peer, sameTab: false, presence: { d } }] });
  window.leaves = (room, peer) => change(room, { left: [{ peer }] });
  window.sent = null;
  window.room = '';
  window.claude = {
    use: async () => ({
      join: async (name) => {
        window.room = name.replace(/^.*open-/, '');
        const room = window.room;
        return {
          peers: () => [{ peer: 'me', sameTab: true, presence: {} }],
          onPeers: (listener) => { listeners[room] = listener; },
          presence: async ({ d }) => { window.sent = d; },
          connected: () => true,
          leave: async () => { delete listeners[room]; },
        };
      },
    }),
  };
  setInterval(() => {
    if (window.__game && window.room === '1') {
      const seats = ['p', 'q', 'r', 's'];
      window.says('1', 'p', { n: 'x', e: 1, b: 1, seats, st: 'play', pl: 0, s: window.__game.sim.save() });
    }
  }, 100);
`;

export default function addSteps(page, step) {
  const { click, clickAll, isHidden, run, shot, text, until } = page;

  step('the card for strangers fits every phone', async () => {
    await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: ROOMS });
    await page.reload('?strangers');
    await click('#go');
    for (const [width, height] of [PHONE, [320, 454], [734, 340]]) {
      await page.resize(width, height);
      await wait(150);
      await shot(`strangers-card-${width}x${height}`);
      assert.deepEqual(await page.buttonsTooSmall('#modes'), []);
    }
    await page.resize(...PHONE);
  });

  step('looking passes the room that is full, and you can give up', async () => {
    await click('#strangers');
    await until(`window.room === '2'`, 'the second room');
    await shot('strangers-looking');
    assert(!(await isHidden('#looking')));
    const tags = await run(async () => {
      const { chars } = await import('/view/players/characters.js');
      return chars.map((character) => character.name || '');
    });
    assert.deepEqual(tags, ['', '', '', ''], 'nobody from the full room should still be named');
    await click('#lookingBack');
    assert(await run(() => !__game.net));
    assert(!(await isHidden('#home')));
  });

  step("nobody's in the next room, so a match starts there", async () => {
    await clickAll('#go', '#strangers');
    await until(`__game.net?.st === 'play' && __game.net.role === 'host'`, 'a match of our own');
    assert.equal(await run(() => window.room), '2');
    assert(await isHidden('#menu'));
  });

  step('someone turns up, and takes over from a bot under a name they did not type', async () => {
    await run(() => {
      window.newcomer = setInterval(() => window.says('2', 'new', { n: 'Rude', w: -1, c: '' }), 100);
    });
    await until(() => !document.querySelector('#toast').hidden, 'the message');
    assert.match(await text('#toast'), /^[A-Z].* took over from a bot\.$/);
    assert.doesNotMatch(await text('#toast'), /Rude/);
    await until(`__game.sim.phase === 'play'`, 'kickoff');
    await shot('strangers-arrival');
    assert(await run(() => __game.sim.players[2].human));
  });

  step('nobody can restart the match for everyone', async () => {
    await click('#pauseBtn');
    assert(await isHidden('#restart'));
    await click('#resume');
  });

  step('after a match the next one starts by itself', async () => {
    await endMatch(page);
    await until(
      () => /^Next match in/.test(document.querySelector('#startNet').textContent),
      'the countdown',
    );
    assert(await run(() => !document.querySelector('#copy').offsetWidth), 'there is nobody to invite');
    await assertLinedUp(page);
    await page.resize(...PHONE);
    await until(`__game.sim.phase !== 'over' && document.querySelector('#menu').hidden`, 'the next match');
  });

  step('a match here that started before ours takes us in', async () => {
    await run(() => {
      clearInterval(window.newcomer);
      const snapshot = __game.sim.save();
      const seats = ['old', '', 'me', ''];
      window.older = setInterval(() => {
        snapshot[0]++;
        window.says('2', 'old', {
          n: '',
          e: 1,
          b: 1,
          seats,
          st: 'play',
          pl: 0,
          s: snapshot,
          a: [0, 0, 0, 0],
        });
      }, 50);
    });
    await until(`__game.net.role === 'guest' && __game.net.seat === 2`, 'joining them');
    await until(() => /^Found some people/.test(document.querySelector('#toast').textContent), 'the message');
    assert(await isHidden('#menu'));
  });

  step('when they leave, we carry on, and leaving goes home', async () => {
    await run(() => {
      clearInterval(window.older);
      window.leaves('2', 'old');
    });
    await until(`__game.net.role === 'host'`, 'taking over');
    assert(await run(() => window.sent.n === ''), 'our own name is never sent');
    await clickAll('#pauseBtn', '#quit');
    assert(await run(() => !__game.net));
    assert(!(await isHidden('#home')));
    await page.resetSize();
  });
}
