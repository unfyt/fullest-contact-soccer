// Every menu, the tutorial, and free play as the cowboy.
import assert from 'node:assert/strict';
import { wait } from '../page.js';

export default function addSteps(page, step) {
  const { click, clickAll, isHidden, run, shot, text, until } = page;

  step('every file it loaded was on the preload list', async () => {
    const missing = await run(() => {
      const links = document.querySelectorAll('link[rel=modulepreload], link[rel=preload]');
      const listed = new Set([...links].map((link) => link.href));
      const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
      return loaded.filter((name) => /\.(js|wasm)$/.test(name) && !listed.has(name));
    });
    assert.deepEqual(missing, [], 'add these to the preload list in index.html');
    await shot('home');
  });

  step('the help sheet opens', async () => {
    await click('#movesBtn');
    assert(!(await isHidden('#moves')));
    assert((await run(() => document.querySelectorAll('#list section').length)) > 4);
    await shot('help');
    await click('#moves .shut');
  });

  step('so do the settings and the dev menu, and its switches work', async () => {
    await click('#pauseBtn');
    assert(await isHidden('#leaving'), 'there is nothing to quit yet');
    await shot('settings');
    await click('#dev');
    assert((await run(() => document.querySelectorAll('#sliders input').length)) > 4);

    await click('#freeze');
    assert.equal(await run(() => __game.sim.tune.freeze), 1);
    assert.equal(await text('#freeze'), 'On');
    await shot('tune');
    await click('#fpsBtn');
    await until(() => /fps/.test(document.querySelector('#fps').textContent), 'the frame rate');
    await click('#freeze');
    assert(await run(() => !__game.sim.tune.freeze), 'bots should unfreeze');
    await clickAll('#tuneBack', '#resume');
  });

  step('your player: the lobby uses the same name, and your looks are saved', async () => {
    await click('#me');
    await wait(300);
    await run(() => {
      const name = document.querySelector('#myName');
      name.value = 'Bruiser';
      name.dispatchEvent(new Event('input'));
      document.querySelector('#skins').children[4].click();
      document.querySelector('#tints').children[7].click();
    });
    await click('#hairNext');
    await wait(200);
    await shot('player');
    assert.equal(await run(() => document.querySelector('#nick').value), 'Bruiser');
    assert.deepEqual(await run(() => JSON.parse(localStorage.getItem('fcs-me'))), {
      skin: 4,
      hair: 1,
      tint: 7,
    });
  });

  step("a hat you haven't won comes off again", async () => {
    // All the way round the hair styles, back to the same one
    for (let i = 0; i < 9; i++) {
      await click('#hairNext');
      await run(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    }
    await click('#hatNext');
    assert.match(await text('#hatNote'), /^Locked/);
    await click('#meDone');
    const you = await run(async () => {
      const { chars } = await import('/view/players/characters.js');
      return { isWearing: !!chars[0].wearing, painted: chars[0].painted };
    });
    assert.deepEqual(you, { isWearing: false, painted: '4,1,7' });
  });

  step('you are in view and in the clear on every shape of phone', async () => {
    for (const [width, height] of [
      [393, 852],
      [393, 660],
      [375, 548],
      [320, 454],
      [734, 340],
    ]) {
      await page.resize(width, height);
      await click('#me');
      await wait(250);
      await shot(`player-${width}x${height}`);
      assert.deepEqual(await run(findWhatHidesYou), [], `at ${width}x${height}`);
      await click('#meDone');
    }
  });

  step('words fit every button, on the narrowest phone', async () => {
    await page.resize(320, 568);
    const assertFits = async (screen) => assert.deepEqual(await page.buttonsTooSmall(screen), [], screen);
    await wait(50);
    await assertFits('#home');
    await click('#go');
    await wait(50);
    await assertFits('#modes');
    await click('#friends');
    await wait(50);
    await assertFits('#party');
    await clickAll('#partyBack', '#modes .home', '#practice');
    await wait(50);
    await assertFits('#practising');
    await clickAll('#practising .home', '#me');
    await wait(50);
    await assertFits('#player');
    await click('#meDone');
    await page.resetSize();
  });

  // ---------- The tutorial ----------
  const untilStep = (number) =>
    until(
      (wanted) => document.querySelector('#lessonAt').textContent === wanted,
      'step ' + number,
      `${number} of 9`,
    );

  step('the tutorial: do a step, start again, skip to the end and finish', async () => {
    await clickAll('#practice', '#learn');
    await wait(300);
    assert(!(await isHidden('#lesson')));
    await shot('lesson');
    await run(() => __game.sim.players[0].body.setTranslation({ x: -4, y: 0.9, z: 1 }, true));
    await untilStep(2);
    await clickAll('#pauseBtn', '#restart');
    await untilStep(1);
    for (let i = 0; i < 8; i++) {
      await click('#lessonSkip');
    }
    await run(() => __game.sim.events.push({ type: 'ole', by: 0, x: 0, y: 0, z: 0 }));
    await until(() => !document.querySelector('#modes').hidden, 'the end of the tutorial');
    await shot('learned');
  });

  step('and the menu says you have done it', async () => {
    await clickAll('#modes .home', '#practice');
    assert.match(await text('#learnNote'), /^Done/);
    assert(await isHidden('#lesson'));
    await shot('practising');
  });

  // ---------- Free play ----------
  const isCowboy = `__game.sim.players[0].item === 'gun'`;
  step('free play starts as nobody, and you can choose to be the cowboy', async () => {
    await click('#free');
    await until(`__game.sim.phase === 'play'`, 'kickoff');
    assert(await run(() => !__game.sim.players[0].item));
    await click('#pauseBtn');
    await shot('pause');
    await clickAll('#as', '#resume');
    await until(isCowboy, 'the gun');
    await click('#quit');
    assert.equal(await run(() => __game.sim.tune.cast), 0, 'but not in the next match');
  });

  step('W runs up the court', async () => {
    await clickAll('#practice', '#free', '#as');
    await until(isCowboy, 'the gun again');
    await wait(300);
    await shot('practice');
    await until(`__game.sim.phase === 'play'`, 'the whistle'); // nobody can move before it
    const findZ = () => run(() => __game.sim.players[0].body.translation().z);
    const before = await findZ();
    await page.key('keydown', 'KeyW');
    await wait(700);
    await page.key('keyup', 'KeyW');
    assert((await findZ()) < before - 0.5);
  });

  step('holding Fire aims, with the close-up, and letting go shoots', async () => {
    // With the ball, Fire is something else
    await run(() => {
      const { sim } = __game;
      sim.owner = null;
      sim.ball.setTranslation({ x: 9, y: 0.5, z: 14 }, true);
      sim.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    });
    await wait(300);
    await page.key('keydown', 'KeyK');
    await until(() => !document.querySelector('#scope').hidden, 'the aiming close-up');
    await wait(200);
    await shot('aim');
    await page.key('keyup', 'KeyK');
    await until(() => __game.sim.players[0].state !== 'aim', 'the shot');
  });
}

// Runs in the page. Looks from the camera at your head and your feet
async function findWhatHidesYou() {
  const { T } = await import('/view/base/setup.js');
  const { cam, scene } = await import('/view/base/scene.js');
  const { chars } = await import('/view/players/characters.js');
  const you = chars[0].root;
  const FEET = 0.15;
  const HEAD = 1.9;
  const menu = document.querySelector('#menu').getBoundingClientRect();
  const isMenuBeside = menu.left > 0;
  const solid = scene.children.filter((thing) => thing.visible && !thing.isSprite && !thing.isLight);

  function isPartOfYou(thing) {
    for (let parent = thing; parent; parent = parent.parent) {
      if (parent === you) {
        return true;
      }
    }
    return false;
  }
  const problems = [];
  for (const height of [FEET, HEAD]) {
    const spot = you.position.clone();
    spot.y = height;
    const onScreen = spot.clone().project(cam);
    const x = ((onScreen.x + 1) / 2) * innerWidth;
    const y = ((1 - onScreen.y) / 2) * innerHeight;
    const isOffScreen = x < 0 || x > innerWidth || y < 0 || y > innerHeight;
    const isBehindMenu = isMenuBeside ? x > menu.left : y > menu.top;
    if (isOffScreen || isBehindMenu) {
      problems.push(`off screen or behind the menu at height ${height}`);
    }
    const way = spot.clone().sub(cam.position).normalize();
    const ray = new T.Raycaster(cam.position, way, 0, cam.position.distanceTo(spot) + 1);
    const [first] = ray.intersectObjects(solid, true);
    if (height === HEAD && first && !isPartOfYou(first.object)) {
      problems.push(`something is in the way at height ${height}`);
    }
  }
  return problems;
}
