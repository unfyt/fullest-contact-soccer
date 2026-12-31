// Loading: when it fails, and how new versions reach people who have the old one cached.
import assert from 'node:assert/strict';
import { wait } from '../page.js';

const FIRST_DEPLOY = Date.parse('2026-01-01');
const MINUTE = 60000;

export default function addSteps(page, step) {
  const { cdp, click, run, shot, site, until, url } = page;

  step('if the download fails, it says so and offers another go', async () => {
    await cdp('Network.setBlockedURLs', { urls: ['*three.core.min.js*'] });
    await cdp('Page.navigate', { url: url + '?broken' });
    await until(
      () => document.querySelector('#loadRetry')?.hidden === false,
      'the loading screen to admit it',
    );
    await shot('load-failed');

    await cdp('Network.setBlockedURLs', { urls: [] });
    page.problems.length = 0;
    await click('#loadRetry').catch(() => {}); // the page goes away before it can answer
    await wait(300);
    await page.ready();
    await until(() => document.querySelector('#loading').hidden, 'the loading screen to go');
  });

  step("and if only the styles don't arrive, it doesn't show the game without them", async () => {
    await cdp('Network.setBlockedURLs', { urls: ['*hud.css*'] });
    await cdp('Page.navigate', { url: url + '?unstyled' });
    await until(() => location.search === '?unstyled' && !!window.__game, 'the page to load');
    await page.ready();
    await wait(500); // it takes 350 ms to go away
    assert.equal(await page.isHidden('#loading'), false);
    assert.equal(await page.isHidden('#loadRetry'), false);

    await cdp('Network.setBlockedURLs', { urls: [] });
    page.problems.length = 0;
    await cdp('Page.navigate', { url });
    await until(() => !location.search && !!window.__game, 'the page to load again');
    await page.ready();
    await until(() => document.querySelector('#loading').hidden, 'the loading screen to go');
  });

  // Files are dated and cached the way GitHub Pages does it
  const deploy = (version) => Object.assign(site, { version, stamp: FIRST_DEPLOY + version * MINUTE });
  async function visit() {
    await cdp('Page.navigate', { url: 'about:blank' });
    await cdp('Page.navigate', { url });
  }
  const untilVersion = (version) =>
    until(
      (wanted) => window.__version === wanted && !document.querySelector('#go').disabled,
      'version ' + version,
      version,
    );

  step('opening the page finds a new version', async () => {
    await run(() => localStorage.removeItem('fcs-build'));
    deploy(1);
    await cdp('Network.clearBrowserCache');
    await visit();
    await untilVersion(1);
    deploy(2);
    await visit();
    await untilVersion(2);
    assert.equal(await run(() => localStorage.getItem('fcs-build')), String(site.stamp));
  });

  step('a match is never interrupted for one', async () => {
    await page.clickAll('#go', '#solo');
    deploy(3);
    await run(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(700);
    assert.equal(await run(() => window.__version), 2);
  });

  step('and the button in the dev menu gets it', async () => {
    assert.match(await page.text('#version'), /^Version from/);
    await page.clickAll('#pauseBtn', '#dev');
    await shot('tune');
    await click('#update');
    await untilVersion(3);
    site.stamp = 0;
  });
}
