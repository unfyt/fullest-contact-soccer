// Goes through the real page: every menu, every effect, aiming, both cameras, touch controls and an online
// lobby. Fails on any page error.
//
// Usage: node tests/browser.test.js [folder for screenshots]
//
// Each part below needs nothing from the others, and they take turns in one browser. PART=touch, or
// PART=touch,twists, runs just those, and tests/run.js picks which. Never two browsers at once: they draw in
// software, and starve each other.
import assert from 'node:assert/strict';
import { openPage, wait } from './page.js';

// Updates and online come last, because they change what the browser is given from then on
const PARTS = ['menus', 'effects', 'ending', 'characters', 'match', 'touch', 'twists', 'updates', 'online'];
const only = process.env.PART?.split(',') || PARTS;
for (const p of only) {
  assert(PARTS.includes(p), `there's no part called ${p}`);
}
const { url, cdp, run, until, click, shot, key, phone, ready, problems, close, site } = await openPage(
  process.argv[2],
);
// Everyone at the end of a match, head and feet, in the part of the screen the menu leaves free
const linedUp = async (when) => {
  for (const [width, height] of [
    [393, 852],
    [375, 548],
    [320, 568],
    [734, 340],
  ]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await wait(300);
    await shot(`lineup-${width}x${height}`);
    assert.deepEqual(
      await run(`const { app } = await import('/view/base/setup.js'), { chars } = await import('/view/players/characters.js'), { cam } = await import('/view/base/scene.js'), menu = document.querySelector('#menu').getBoundingClientRect(), bad = app.lineup ? [] : ['nobody is lined up'];
      chars.forEach((c, i) => { for (const y of [-0.8, 1.2]) { const p = c.root.position.clone(); p.y += y; p.project(cam); const x = (p.x + 1) / 2 * innerWidth, py = (1 - p.y) / 2 * innerHeight; if (x < 0 || x > innerWidth || py < 0 || py > innerHeight || (menu.left > 0 ? x > menu.left : py > menu.top + 12)) bad.push('player ' + i + ' at height ' + y); } }); return bad`),
      [],
      `${when}, on ${width}x${height}`,
    );
  }
  await phone(false);
};
// The page as someone sees it on their first visit
const open = async () => {
  await phone(false);
  await cdp('Storage.clearDataForOrigin', { origin: url.slice(0, -1), storageTypes: 'local_storage' });
  await cdp('Page.navigate', { url });
  await ready();
  await wait(300);
};
try {
  for (const PART of PARTS.filter((p) => only.includes(p))) {
    const began = Date.now();
    if (PART === 'menus') {
      // Every file the page loads should be fetched up front
      const missing = await (async () => {
        await cdp('Page.navigate', { url });
        await ready();
        return run(
          `const pre = new Set([...document.querySelectorAll('link[rel=modulepreload], link[rel=preload]')].map(l => l.href)); return performance.getEntriesByType('resource').map(r => r.name).filter(n => /\\.(js|wasm)$/.test(n) && !pre.has(n))`,
        );
      })();
      assert.deepEqual(missing, [], 'add these to the preload list in index.html');

      // Menus, then free play with the gun
      await cdp('Page.navigate', { url });
      await ready();
      await wait(500);
      await shot('home');
      await click('#movesBtn');
      assert(
        await run(
          `return !document.querySelector('#moves').hidden && document.querySelectorAll('#list section').length > 4`,
        ),
        'the help sheet should open',
      );
      await shot('help');
      await click('#moves .shut');
      await click('#pauseBtn');
      assert(await run(`return document.querySelector('#leaving').hidden`), 'nothing to quit yet');
      await shot('settings');
      await click('#dev');
      assert(
        await run(`return document.querySelectorAll('#sliders input').length > 4`),
        'the sliders should be there',
      );
      await click('#freeze');
      assert(
        await run(
          `return __game.sim.tune.freeze === 1 && document.querySelector('#freeze').textContent === 'On'`,
        ),
        'bots should freeze',
      );
      await shot('tune');
      await click('#fpsBtn');
      await until(`/fps/.test(document.querySelector('#fps').textContent)`, 'the frame rate');
      await click('#freeze');
      assert(await run(`return !__game.sim.tune.freeze`), 'and unfreeze');
      await click('#tuneBack');
      await click('#resume');

      // Your player: the name is the same one the lobby uses, looks are saved, and a hat you haven't won
      // stays locked
      await click('#me');
      await wait(300);
      await run(
        `const n = document.querySelector('#myName'); n.value = 'Bruiser'; n.dispatchEvent(new Event('input')); document.querySelector('#skins').children[4].click(); document.querySelector('#tints').children[7].click()`,
      );
      await click('#hairNext');
      await wait(200);
      await shot('player');
      assert.deepEqual(
        await run(
          `return [document.querySelector('#nick').value, JSON.parse(localStorage.getItem('fcs-me'))]`,
        ),
        ['Bruiser', { skin: 4, hair: 1, tint: 7 }],
      );
      for (let i = 0; i < 9; i++) {
        await click('#hairNext');
        await run(`await new Promise(r => requestAnimationFrame(r))`);
      }
      await click('#hatNext');
      assert(await run(`return /^Locked/.test(document.querySelector('#hatNote').textContent)`));
      await click('#meDone');
      assert(
        await run(
          `const { chars } = await import('/view/players/characters.js'); return !chars[0].wearing && chars[0].painted === '4,1,7'`,
        ),
        'a locked hat should come off again',
      );
      // You should be in view and in the clear on every shape of phone, browser bars included. Look from the
      // camera at the head and the feet
      for (const [width, height] of [
        [393, 852],
        [393, 660],
        [375, 548],
        [320, 454],
        [734, 340],
      ]) {
        await cdp('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: true,
        });
        await click('#me');
        await wait(250);
        await shot('player-' + width + 'x' + height);
        assert.deepEqual(
          await run(`const { T } = await import('/view/base/setup.js'), { chars } = await import('/view/players/characters.js'), { scene, cam } = await import('/view/base/scene.js'), menu = document.querySelector('#menu').getBoundingClientRect(), bad = [];
      for (const y of [0.15, 1.9]) { const at = chars[0].root.position.clone(); at.y = y; const p = at.clone().project(cam), x = (p.x + 1) / 2 * innerWidth, py = (1 - p.y) / 2 * innerHeight; if (x < 0 || x > innerWidth || py < 0 || py > innerHeight || (menu.left > 0 ? x > menu.left : py > menu.top)) bad.push('off screen or behind the menu at height ' + y);
        const ray = new T.Raycaster(cam.position, at.clone().sub(cam.position).normalize(), 0, cam.position.distanceTo(at) + 1), hit = ray.intersectObjects(scene.children.filter(o => o.visible && !o.isSprite && !o.isLight), true)[0]; let o = hit?.object; while (o && o !== chars[0].root) o = o.parent; if (hit && !o && y > 1) bad.push('something is in the way at height ' + y); } return bad`),
          [],
          `your player at ${width}x${height}`,
        );
        await click('#meDone');
      }
      // Text should fit every button you can see, on the narrowest phone
      await cdp('Emulation.setDeviceMetricsOverride', {
        width: 320,
        height: 568,
        deviceScaleFactor: 1,
        mobile: true,
      });
      for (const [path, page] of [
        [[], 'home'],
        [['#go'], 'modes'],
        [['#practice'], 'practising'],
        [['#me'], 'player'],
        [['#go', '#friends'], 'party'],
      ]) {
        for (const p of path) {
          await click(p);
        }
        await wait(50);
        assert.deepEqual(
          await run(
            `return [...document.querySelectorAll('#${page} button')].filter(b => b.offsetWidth && b.scrollWidth > b.clientWidth).map(b => b.textContent)`,
          ),
          [],
          page + ' has text that does not fit',
        );
        if (page === 'player') {
          await click('#meDone');
        } else if (page === 'party') {
          await click('#partyBack');
          await click('#modes .home');
        } else if (path.length) {
          await click(`#${page} .home`);
        }
      }
      await phone(false);
      // The tutorial: do one step for real, restart, skip to the last, and finish
      await click('#practice');
      await click('#learn');
      await wait(300);
      assert(await run(`return !document.querySelector('#lesson').hidden`));
      await shot('lesson');
      const step = (n) =>
        until(`document.querySelector('#lessonAt').textContent === '${n} of 9'`, 'step ' + n);
      await run(`__game.sim.players[0].body.setTranslation({ x: -4, y: 0.9, z: 1 }, true)`);
      await step(2);
      await click('#pauseBtn');
      await click('#restart');
      await step(1);
      for (let i = 0; i < 8; i++) {
        await click('#lessonSkip');
      }
      await run(`__game.sim.events.push({ type: 'ole', by: 0, x: 0, y: 0, z: 0 })`);
      await until(`!document.querySelector('#modes').hidden`, 'the end of the tutorial');
      await shot('learned');
      await click('#modes .home');
      await click('#practice');
      assert(
        await run(
          `return document.querySelector('#learnNote').textContent.startsWith('Done') && document.querySelector('#lesson').hidden`,
        ),
      );
      await shot('practising');
      await click('#free');
      await until(`__game.sim.phase === 'play'`, 'kickoff');
      assert(await run(`return !__game.sim.players[0].item`), 'free play starts with nobody special');
      await click('#pauseBtn');
      await shot('pause');
      await click('#as');
      await click('#resume');
      await until(`__game.sim.players[0].item === 'gun'`, 'the gun');
      await click('#quit');
      assert.equal(await run(`return __game.sim.tune.cast`), 0, 'and not in the next match');
      await click('#practice');
      await click('#free');
      await click('#as');
      await until(`__game.sim.players[0].item === 'gun'`, 'the gun again');
      await wait(300);
      await shot('practice');
      await until(`__game.sim.phase === 'play'`, 'the whistle'); // nobody can move before it
      const z = await run(`return __game.sim.players[0].body.translation().z`);
      await key('keydown', 'KeyW');
      await wait(700);
      await key('keyup', 'KeyW');
      assert(
        (await run(`return __game.sim.players[0].body.translation().z`)) < z - 0.5,
        'W should run up the pitch',
      );
      // with the ball, Fire is something else
      await run(
        `const s = __game.sim; s.owner = null; s.ball.setTranslation({ x: 9, y: 0.5, z: 14 }, true); s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);`,
      );
      await wait(300);
      await key('keydown', 'KeyK');
      await until(`!document.querySelector('#scope').hidden`, 'the aiming close-up');
      await wait(200);
      await shot('aim');
      await key('keyup', 'KeyK');
      await until(`__game.sim.players[0].state !== 'aim'`, 'the shot');
    }
    if (PART === 'effects') {
      await open();
      await click('#practice');
      await click('#free');
      await click('#as');
      await until(`__game.sim.phase === 'play'`, 'practice');
      // Every effect the sim can ask for, from both cameras
      const EVENTS = [
        ...[
          'haymaker',
          'ko',
          'trip',
          'tackle',
          'cannon',
          'head',
          'body',
          'leg',
          'throw',
          'reversal',
          'dodgeball',
          'bowled',
          'dragged',
          'lap',
          'bonk',
          'goal',
        ].map((kind) => ({ type: 'hit', kind, victim: 2, by: 0, dx: 0, dz: -1, power: 9 })),
        ...['pass', 'shot', 'strike', 'cannon', 'header', 'throw'].map((kind) => ({
          type: 'kick',
          kind,
          by: 0,
          c: 0.6,
          dx: 0,
          dz: -1,
        })),
        ...[
          'call',
          'item',
          'empty',
          'windup',
          'loaded',
          'lunge',
          'crouch',
          'mash',
          'slap',
          'dive',
          'flop',
          'sprint',
          'skid',
          'step',
          'roll',
          'ole',
          'puffed',
          'nope',
          'swat',
          'fetch',
          'dropball',
          'aim',
          'ping',
          'spark',
          'whistle',
          'up',
          'tell',
          'touch',
          'drop',
        ].map((type) => ({ type, by: 0 })),
        ...['gun', 'luchador', 'magician', 'coach'].map((item) => ({ type: 'pickup', by: 0, item })),
        ...[
          'parry',
          'reverse',
          'block',
          'heft',
          'lift',
          'escape',
          'lariat',
          'delivered',
          'cast',
          'quake',
          'lasso',
          'fizzle',
          'levitate',
          'barge',
          'fumble',
          'rodeo',
          'dizzy',
          'hat',
          'signal',
          'sub',
          'backswing',
          'swipe',
          'smack',
          'thud',
          'sorry',
        ].map((type) => ({ type, by: 0, victim: 2 })),
        ...['fling', 'punt', 'fanout'].map((type) => ({ type, by: 0, dx: 0, dz: 1 })),
        ...['swap', 'blink'].map((type) => ({ type, by: 0, victim: 2, tx: 3, tz: 3 })),
        ...[true, false].map((gold) => ({ type: 'crate', by: 0, gold })),
        { type: 'shot', by: 0, dx: 0, dz: -1 },
        ...['miss', 'head'].map((zone) => ({
          type: 'aimshot',
          by: 0,
          zone,
          dx: 0,
          dz: -1,
          tx: 1,
          ty: 1,
          tz: 2,
        })),
        ...[-1, 0, 1].map((n) => ({ type: 'stun', victim: 0, by: 2, dx: 0, dz: 1, n })),
        { type: 'round', team: 1 },
        { type: 'twist', id: 'ice' },
        ...['fish', 'row'].map((name) => ({ type: 'party', by: 0, victim: 1, name })),
        { type: 'goal', team: 0, by: 0 },
        { type: 'goal', team: 1, by: 0, own: true },
      ];
      for (const view of ['top', 'side']) {
        for (const e of EVENTS) {
          await run(
            `__game.sim.events.push(${JSON.stringify({ x: 1, y: 1, z: 2, ...e })}); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`,
          );
        }
        await wait(250);
        await shot(view);
        await run(`document.querySelector('#view').click()`);
      }
      // A match opens on the far goal and the stands, and by the whistle the camera is looking down at you
      const seen = () =>
        run(
          `const { cam } = await import('/view/base/scene.js'), { T } = await import('/view/base/setup.js'), { chars } = await import('/view/players/characters.js'), p = chars[0].root.position.clone().project(cam), stand = new T.Vector3(0, 3, -22).project(cam); return { stand: Math.abs(stand.y) < 1 && stand.z < 1, tilt: cam.getWorldDirection(new T.Vector3()).y, me: Math.abs(p.x) < 1 && Math.abs(p.y) < 1 }`,
        );
      await click('#quit');
      await phone(true);
      await click('#go');
      await click('#solo');
      await until(`__game.sim.timer < 1.5`, 'the opening');
      const wide = await seen();
      await shot('opening');
      assert(wide.stand && wide.tilt > -0.4, 'a match should open with a look at the stadium');
      await until(`__game.sim.phase === 'play'`, 'kickoff');
      const close = await seen();
      assert(close.me && close.tilt < -0.5, 'then come down to you');
      await phone(false);
      // Every place: everybody who came is somewhere real, and looking at the ball
      for (const n of [1, 2, 3, 0]) {
        assert.deepEqual(
          await run(`const { goTo, placeName } = await import('/view/court/arena.js'), { T } = await import('/view/base/setup.js'), { scene } = await import('/view/base/scene.js'); goTo(${n}); await new Promise(r => setTimeout(r, 900)); const bad = [], m = new T.Matrix4(), at = new T.Vector3(), way = new T.Vector3(), b = __game.sim.ball.translation(), copies = scene.children.filter(o => o.isInstancedMesh && o.visible && o.count);
      const [bodies, heads] = copies; if (bodies.count < 5) bad.push('nobody came'); for (const o of copies) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (!m.elements.every(Number.isFinite)) bad.push('someone is nowhere'); }
      for (let i = 0; i < heads.count; i++) { heads.getMatrixAt(i, m); at.setFromMatrixPosition(m); way.setFromMatrixColumn(m, 2); if (way.x * (b.x - at.x) + way.z * (b.z - at.z) <= 0) bad.push('someone is looking away'); } return [...new Set(bad)].map(t => placeName() + ': ' + t)`),
          [],
        );
        await shot('place-' + n);
      }
    }
    if (PART === 'ending') {
      await open();
      await click('#go');
      await click('#solo');
      await until(`__game.sim.phase === 'play'`, 'kickoff');
      await run(
        `__game.sim.rounds = [3, 1]; Object.assign(__game.sim.players[0].stats, { floored: 9, kos: 4 }); __game.sim.events.push({type:'over',x:0,y:0,z:0})`,
      );
      await until(`document.querySelector('#title').textContent === 'You won'`, 'the result screen');
      assert(
        await run(`return document.querySelector('#result .awards .new')?.textContent.includes('Bandages')`),
        'an award should unlock a look',
      );
      await shot('awards');
      await linedUp('at the end of a match');
      await phone(true);
      await wait(300);
      await shot('awards-phone');
      await phone(false);
      assert.deepEqual(
        await run(`return [...document.querySelectorAll('#result button')].map(b => b.textContent)`),
        ['Rematch', 'Main menu'],
      );
      await click('#result .home');
      await click('#me');
      await click('#hatNext');
      await wait(200);
      await shot('looks');
      assert.equal(await run(`return JSON.parse(localStorage.getItem('fcs-looks')).worn`), 'bandage');
      await click('#meDone');
      assert(await run(`return !document.querySelector('#home').hidden`), 'back to the menu');

      // Editing your saved looks gets you caught
      await run(
        `const k = 'fcs-looks', s = JSON.parse(localStorage.getItem(k)); s.won.push('halo'); localStorage.setItem(k, JSON.stringify(s))`,
      );
      await cdp('Page.navigate', { url: url + '?edited' });
      await until(`location.search === '?edited' && window.__game`, 'the page to reload');
      await ready();
      assert(
        await run(`return document.querySelector('#toast').textContent.includes('hackerman')`),
        'editing should be noticed',
      );
      await wait(400);
      await shot('hackerman');
      await cdp('Page.navigate', { url: url + '?again' });
      await until(`location.search === '?again' && window.__game`, 'the page to reload');
      await ready();
      assert(
        !(await run(`return document.querySelector('#toast').textContent.includes('hackerman')`)),
        'but only once',
      );
    }
    if (PART === 'updates') {
      await open();
      // While it loads, there's something moving. If the download fails, it says so and offers another go
      await cdp('Network.setBlockedURLs', { urls: ['*three.core.min.js*'] });
      await cdp('Page.navigate', { url: url + '?broken' });
      await until(
        `document.querySelector('#loadRetry') && !document.querySelector('#loadRetry').hidden`,
        'the loading screen to admit it',
      );
      await shot('load-failed');
      await cdp('Network.setBlockedURLs', { urls: [] });
      problems.length = 0;
      await run(`document.querySelector('#loadRetry').click()`).catch(() => {});
      await wait(300);
      await ready();
      await until(`document.querySelector('#loading').hidden`, 'the loading screen to go');

      // New versions, with files cached the way GitHub Pages does it. Opening the page finds one, and so does
      // the button
      const visit = async () => {
        await cdp('Page.navigate', { url: 'about:blank' });
        await cdp('Page.navigate', { url });
      };
      const version = (v) =>
        until(`window.__v === ${v} && !document.querySelector('#go').disabled`, 'version ' + v);
      await run(`localStorage.removeItem('fcs-build')`);
      const T0 = Date.parse('2026-01-01');
      Object.assign(site, { stamp: T0, v: 1 });
      await cdp('Network.clearBrowserCache');
      await visit();
      await version(1);
      Object.assign(site, { stamp: T0 + 60000, v: 2 });
      await visit();
      await version(2);
      assert.equal(await run(`return localStorage.getItem('fcs-build')`), String(T0 + 60000));
      await click('#go');
      await click('#solo');
      Object.assign(site, { stamp: T0 + 120000, v: 3 });
      await run(`document.dispatchEvent(new Event('visibilitychange'))`);
      await wait(700);
      assert.equal(await run(`return window.__v`), 2, 'a match should never be interrupted');
      assert(await run(`return document.querySelector('#version').textContent.startsWith('Version from')`));
      await click('#pauseBtn');
      await click('#dev');
      await shot('tune');
      await click('#update');
      await version(3);
      site.stamp = 0;
    }
    if (PART === 'characters') {
      await open();
      // Every character from the dev menu, then the crates and the reel
      await click('#practice');
      await click('#free');
      await until(`__game.sim.phase === 'play'`, 'practice');
      for (const [i, name] of ['Cowboy', 'Luchador', 'Magician', 'Coach'].entries()) {
        await run(`document.querySelector('#cast').click()`);
        assert.equal(await run(`return document.querySelector('#cast').textContent`), name);
        await until(
          `__game.sim.players[0].item === ${JSON.stringify(['gun', 'luchador', 'magician', 'coach'][i])}`,
          name,
        );
        await wait(150);
        await shot('as-' + name.toLowerCase());
      }
      await run(`document.querySelector('#cast').click()`);
      assert.equal(await run(`return document.querySelector('#cast').textContent`), 'From bubbles');

      // Every word a round button can say has to fit inside the circle
      assert.deepEqual(
        await run(
          `const s = __game.sim, was = s.label, bad = []; await document.fonts.ready; for (const t of ['Punch', 'Again!', 'Haymaker!', 'Flying tackle', 'Wriggle!', 'Throw!', 'Flick it!', 'Let go!', 'Hold to aim', 'Hip shot', 'Lasso', 'Parry', 'Lariat', 'Elbow drop', 'Levitate', "You're in!", 'Smack', 'Take a lap!', 'Punt', 'Celebrate', 'Get up!', 'Cannon!', 'Call for it', 'Cannon', 'Strike']) { s.label = () => t; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); for (const b of document.querySelectorAll('#fire, #kick')) { const c = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b.querySelector('span')); for (const q of g.getClientRects()) if (Math.hypot(Math.max(q.right - c.x - c.width / 2, c.x + c.width / 2 - q.left), Math.max(0, q.bottom - 4 - c.y - c.height / 2)) > c.width * 0.45) bad.push(b.id + ' ' + t); } } s.label = was; return [...new Set(bad)]`,
        ),
        [],
      );
      await click('#pauseBtn');
      await click('#quit');
      await click('#go');
      await click('#solo');
      await until(`__game.sim.phase === 'play'`, 'kickoff');
      const still = `const s = __game.sim; s.tune.freeze = 1; s.itemT = 99; s.owner = null; s.ball.setTranslation({ x: 0, y: 0.5, z: 0 }, true); s.players.forEach((p, i) => { p.body.setTranslation({ x: [0, 5, 0, -5][i], y: 0.9, z: [5, 3, 1, 3][i] }, true); p.face = i < 2 ? Math.PI : 0; });`;
      await run(`${still} s.players[0].item = 'luchador'; s.players[0].ammo = 5`);
      await until(
        `!document.querySelector('#drop').classList.contains('empty') && document.querySelector('#ammo').textContent === '5'`,
        'the icon',
      );
      await shot('perk');
      await run(
        `const f = t => document.querySelector('#drop').dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: 700, clientY: 300, bubbles: true })); f('pointerdown'); window.__up = () => f('pointerup')`,
      );
      await until(`__game.sim.players[0].hold > 0.3`, 'the hold');
      await shot('toss');
      await until(`!__game.sim.players[0].item`, 'the toss');
      await run(`__up()`);
      await until(`document.querySelector('#drop').classList.contains('empty')`, 'the empty ring');
      await run(
        `${still} s.items = []; const a = s.players[0]; a.item = 'coach'; a.ammo = 2; a.state = 'act'; a.act = { kind: 'sub', n: 0, t: 0.7, dur: 0.7, hits: new Set() }; s.fans = [0, 1].map(k => ({ team: k, k, by: k * 2, now: 1, x: k * 6 - 3, z: 2, vx: 0, vz: 1, sx: 1, t: 2, kick: 9, bump: 9 }));`,
      );
      await wait(300);
      await shot('coach');
      await run(
        `${still} s.fans = []; s.players[0].act = null; s.players[0].state = 'up'; s.players[0].item = 'luchador'`,
      );
      await run(
        `${still} s.items = ['box', 'gold', 'luchador'].map((kind, i) => ({ id: 90 + i, kind, x: i * 2.5 - 2.5, z: 2.5, ammo: 5, t: 1, sx: 0, sy: 1, sz: 0 }));`,
      );
      await wait(200);
      await shot('crates');
      await run(
        `const s = __game.sim; s.items = []; s.players.forEach((p, i) => { p.item = null; p.gold = 1; p.prize = i % 3; p.roll = 1.5 - i * 0.35; })`,
      );
      await wait(250);
      await shot('reel');
      await until(`__game.sim.players.every(p => p.item)`, 'the reels to land');
      await run(
        `${still} const [a, , b] = s.players; a.item = 'luchador'; a.ammo = 5; a.state = 'act'; a.act = { kind: 'carry', n: 0, t: 2.8, dur: 2.8, hits: new Set([b]) }; b.state = 'held'; b.item = null;`,
      );
      await wait(1000);
      await shot('carry');
      await run(
        `${still} const [a, , b] = s.players; a.item = 'luchador'; a.state = 'act'; a.act = { kind: 'carry', n: 0, t: 2.8, dur: 3, hits: new Set() }; s.owner = a; b.item = 'luchador'; b.state = 'act'; b.act = { kind: 'parry', n: 0, t: 0.6, dur: 0.6, hits: new Set() }`,
      );
      await wait(300);
      await shot('heft');
      // Tap Fire, then slide the same thumb: the ball goes that way, and it isn't a dodge
      await run(
        `${still} const a = s.players[0]; s.players[2].act = null; s.players[2].state = 'up'; a.item = 'magician'; a.ammo = 5; a.act = null; a.state = 'up'; a.cdFire = 0; s.owner = null; s.ball.setTranslation({ x: 3, y: 0.5, z: 0 }, true); window.__saw = []; const st = s.step; s.step = () => { st(); __saw.push(...s.events.map(e => e.type)); }; window.__fire = (t, x) => document.querySelector('#fire').dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: 400, bubbles: true })); __fire('pointerdown', 700)`,
      );
      await until(`document.querySelector('#fire span').textContent === 'Flick it!'`, 'the ball to rise');
      await wait(500);
      await shot('levitate');
      await run(`__fire('pointermove', 702); __fire('pointermove', 660); __fire('pointerup', 660)`);
      await until(`__saw.includes('fling')`, 'the flick');
      assert(
        await run(`return !__saw.some(t => ['hop', 'step', 'roll'].includes(t))`),
        'it should not dodge as well',
      );
      await run(
        `${still} const [a, , b] = s.players; a.item = 'gun'; a.face = 1.2; a.state = 'act'; a.act = { kind: 'drag', n: 0, t: 2, dur: 3, hits: new Set([b]) }; b.act = null; b.state = 'held'`,
      );
      await wait(300);
      await shot('drag');
      await run(`__game.sim.tune.freeze = 0`);
      await click('#pauseBtn');
      await click('#quit');
    }
    if (PART === 'match') {
      // the quickest way to see that the page and the rules still work together
      await open();
      // A real match against bots, drawn for a few seconds
      await click('#go');
      await click('#solo');
      await until(`__game.sim.phase === 'play'`, 'kickoff');
      const tick = await run(`return __game.sim.tick`);
      await wait(3000);
      await shot('match');
      assert((await run(`return __game.sim.tick`)) > tick + 30, 'the match should keep running');
    }
    if (PART === 'touch') {
      await open();
      await click('#go');
      await click('#solo');
      await until(`__game.sim.phase === 'play'`, 'kickoff');
      // On a phone: a full push jogs, a push past the rim locks into a sprint, easing off lets go
      const touch = (type, x) =>
        run(
          `document.querySelector('#game').dispatchEvent(new PointerEvent('${type}', { pointerId: 7, pointerType: 'touch', clientX: ${x}, clientY: 400, bubbles: true }))`,
        );
      const speed = async () => {
        await wait(150);
        return run(`const i = __game.sim.players[0].input; return Math.hypot(i.x, i.z)`);
      };
      await until(`__game.sim.phase === 'play'`, 'play');
      const on = () => run(`return document.querySelector('#stick').classList.contains('on')`);
      assert(!(await on()), 'the stick should be small until touched');
      assert(
        await run(
          `const [f, k] = ['fire', 'kick'].map(i => document.getElementById(i).getBoundingClientRect()); return f.right > k.right && f.top < k.top && f.width > k.width`,
        ),
        'Fire gets the easy spot',
      );
      await touch('pointerdown', 200);
      assert(await on(), 'and full size under the thumb');
      await touch('pointermove', 270);
      const jog = await speed();
      assert(jog > 0.6 && jog < 0.75, `a full push should jog, got ${jog}`);
      await run(`__game.sim.players[0].wind = 1; __game.sim.players[0].spent = 0`);
      await touch('pointermove', 292);
      assert(
        await run(`return document.querySelector('#stick').classList.contains('run')`),
        'pushing further should lock',
      );
      await shot('sprint');
      assert.equal(
        await run(`return document.querySelector('#stick').style.left`),
        '200px',
        'the circle should stay where you touched',
      );
      await touch('pointermove', 225);
      await wait(50);
      assert(
        await run(`return !document.querySelector('#stick').classList.contains('run')`),
        'easing off should let go',
      );
      await touch('pointerup', 225);
      assert(!(await on()), 'and small again after');
      await run(`Object.assign(__game.sim.players[0], { wind: 1, spent: 0 })`);
      await touch('pointerdown', 200);
      // No breath: pushing for a sprint, or asking for a dodge, shows how much you're short of. Jogging doesn't
      const lack = async (wind, spent) => {
        await run(
          `Object.assign(__game.sim.players[0], { wind: ${wind}, spent: ${spent}, rest: 1, state: 'up', act: null })`,
        );
        await wait(120);
        return run(`return (await import('/view/base/scene.js')).scene.getObjectByName('lack').visible`);
      };
      await touch('pointermove', 240);
      await wait(600);
      assert(!(await lack(0.1, 1)), 'jogging out of breath is fine');
      await touch('pointermove', 295);
      assert(await lack(0.1, 1), 'but a sprint should be refused in red');
      await shot('no-sprint');
      await touch('pointerup', 295);
      await wait(700);
      assert(!(await lack(0.1, 1)), 'and it goes away');
      await run(`__game.sim.events.push({ type: 'nope', by: 0, x: 0, y: 0, z: 0 })`);
      assert(await lack(0.1, 0), 'a refused dodge too');
      await shot('no-dodge');
      await run(`Object.assign(__game.sim.players[0], { wind: 1, spent: 0 })`);
      await touch('pointerdown', 50);
      await touch('pointermove', 4);
      assert(
        await run(`return document.querySelector('#stick').classList.contains('run')`),
        'there should be room to sprint left from near the edge',
      );
      await touch('pointerup', 4);

      // Flick with the other thumb to dodge, on the court or on a button, without pressing it. Or tap a key
      // twice.
      const dodged = () =>
        until(
          `['step', 'roll'].includes(__game.sim.players[0].act?.kind) || __game.sim.players[0].cdDodge > 0`,
          'a dodge',
        );
      const fresh = () =>
        run(
          `await new Promise(r => { const t = setInterval(() => { const p = __game.sim.players[0]; if (__game.sim.phase === 'play' && p.state === 'up' && !p.cdDodge && !p.slow) { clearInterval(t); r(); } }, 5); }); Object.assign(__game.sim.players[0], { wind: 1, spent: 0, limp: 0 })`,
        );
      const other = (sel, moves) =>
        run(
          `const el = document.querySelector('${sel}'), f = (t, x, y = 300) => el.dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); f('pointerdown', 700); ${moves}`,
        );
      await touch('pointerdown', 200);
      await touch('pointermove', 250);
      for (const sel of ['#game', '#fire']) {
        await fresh();
        await run(
          `window.__pressed = 0; const s = __game.sim, step = window.__step ??= s.step; s.step = () => { const i = s.players[0].input; if (i.fire || i.kick) window.__pressed++; step(); }`,
        );
        await other(sel, `f('pointermove', 712); f('pointermove', 735); f('pointerup', 740)`);
        await dodged();
        assert.equal(await run(`return __pressed`), 0, `flicking on ${sel} should not press it`);
        assert.equal(
          await run(`return document.querySelector('#stick').style.left !== ''`),
          true,
          'the stick should stay held',
        );
      }
      // It goes the way you flick, not the way you run. The stick is held right; way is 0 down the screen and
      // pi up it
      for (const [name, x, y, want] of [
        ['up', 700, 265, Math.PI],
        ['down', 700, 335, 0],
        ['left', 665, 300, -Math.PI / 2],
      ]) {
        for (const sel of ['#game', '#fire']) {
          await fresh();
          await other(sel, `f('pointermove', ${x}, ${y}); f('pointerup', ${x}, ${y})`);
          await dodged();
          const [way, stick] = await run(`const p = __game.sim.players[0]; return [p.way, p.input.x]`);
          assert(
            Math.abs(Math.atan2(Math.sin(way - want), Math.cos(way - want))) < 0.05,
            `flicking ${name} on ${sel} went ${way}`,
          );
          assert(stick > 0.5, 'the stick should still say right');
        }
      }
      for (const [name, moves] of [
        ['a quick tap', `f('pointerup', 701)`],
        ['a hold', `await new Promise(r => setTimeout(r, 150)); f('pointerup', 702)`],
      ]) {
        await fresh();
        await run(`window.__pressed = 0`);
        await other('#fire', moves);
        await wait(150);
        assert(
          await run(`return __pressed > 0 && !__game.sim.players[0].cdDodge`),
          `${name} should press Fire`,
        );
      }
      await touch('pointerup', 250);
      await run(`__game.sim.step = window.__step`);
      // The ball button never dodges: the ball goes the way you flick it, harder for a harder flick. Holding
      // shows an arrow
      const boot = async (path, opts = '') => {
        await fresh();
        return run(`const s = __game.sim, me = s.players[0], el = document.querySelector('#kick'), wait = ms => new Promise(r => setTimeout(r, ms)); s.tune.freeze = 1; s.players.forEach((p, i) => { if (i) p.body.setTranslation({ x: 9, y: .9, z: 8 + i * 2 }, true); }); me.body.setTranslation({ x: 0, y: .9, z: 6 }, true); me.face = Math.PI; me.charge = 0; s.ball.setTranslation({ x: 0, y: .42, z: 5 }, true); s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); s.owner = me; let sent = null; const step = s.step; s.step = () => { const own = s.owner === me; step(); if (own && s.owner !== me && !sent) { const v = s.ball.linvel(); sent = { way: Math.atan2(v.x, v.z), speed: Math.hypot(v.x, v.z), dodge: me.cdDodge }; } };
    const f = (t, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); f('pointerdown', 700, 300); ${path} for (let i = 0; i < 60 && !sent; i++) await wait(16); s.step = step; return sent;`);
      };
      const swipe = (dx, dy, ms) =>
        `{ const t0 = performance.now(); let k = 0; while (k < 1) { await wait(8); k = Math.min(1, (performance.now() - t0) / ${ms}); f('pointermove', 700 + ${dx} * k, 300 + ${dy} * k); } f('pointerup', 700 + ${dx}, 300 + ${dy}); }`;
      const gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
      for (const [name, dx, dy, want] of [
        ['left', -90, 0, -Math.PI / 2],
        ['back', 0, 90, 0],
        ['up', 0, -90, Math.PI],
      ]) {
        const k = await boot(swipe(dx, dy, 50));
        assert(k, `flicking ${name} should kick`);
        assert(gap(k.way, want) < 0.3, `flicked ${name}, went ${k.way}`);
        assert(!k.dodge, 'and not dodge');
      }
      const soft = await boot(swipe(-34, 0, 160));
      const hard = await boot(swipe(-150, 0, 50));
      assert(hard.speed > soft.speed + 6, `gently ${soft.speed}, hard ${hard.speed}`);
      await run(`document.querySelector('#power').click()`);
      const same = await boot(swipe(-34, 0, 160));
      assert(
        Math.abs(same.speed - 20.6) < 2,
        `with the switch off every flick is a normal shot, got ${same.speed}`,
      );
      await run(`document.querySelector('#power').click()`);
      const tapped = await boot(`f('pointerup', 701, 300);`);
      assert(tapped && gap(tapped.way, Math.PI) < 0.2, 'a tap kicks the way you face');
      await boot(
        `await wait(120); f('pointermove', 650, 270); await wait(250);  window.__held = f; window.__up = () => f('pointerup', 650, 270); sent = 1;`,
      );
      await shot('charge');
      await wait(700);
      await shot('loaded');
      await run(`__up()`);
      await until(`!__game.sim.players[0].charge`, 'the cannon to go');
      await run(`__game.sim.tune.freeze = 0`);
      await fresh();
      await run(
        `for (const t of ['keydown', 'keyup', 'keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code: 'KeyA', bubbles: true }))`,
      );
      await dodged();

      await fresh();
      await run(
        `const p = __game.sim.players[0]; p.ran = 0.4; for (const t of ['keydown', 'keyup', 'keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code: 'KeyD', bubbles: true })); await new Promise(r => { const t = setInterval(() => { if (p.act?.kind === 'roll' && p.act.t < 0.27) { clearInterval(t); r(); } }, 4); setTimeout(r, 1500); })`,
      );
      await shot('roll');
      // You have the ball and your teammate is behind the camera. Not the ball itself: the camera zooms out
      // until it's in view. Put back on every look, so nothing wanders off, and it has to stay on once the
      // camera has settled
      const apart = `(() => { const s = __game.sim, [a, mate, b, c] = s.players, put = (p, x, z) => { p.state = 'up'; p.act = null; p.body.setTranslation({ x, y: 0.9, z }, true); }; s.phase = 'play'; put(a, 0, -11); put(mate, 0, 15); put(b, 6, -13); put(c, -6, -13); a.wind = 0.4; a.face = Math.PI; a.sprint = b.sprint = c.sprint = b.tell = c.tell = 0; s.ball.setTranslation({ x: 0, y: 0.42, z: -12 }, true); s.owner = a; return !document.querySelector('#ballArrow').hidden; })()`;
      await until(apart, 'the arrow');
      for (let i = 0; i < 12; i++) {
        await run(`return ${apart}`);
        await wait(100);
      }
      assert(await run(`return ${apart}`), 'the arrow should stay on');
      await shot('arrow');
    }
    if (PART === 'twists') {
      await open();
      await click('#go');
      await click('#solo');
      await until(`__game.sim.phase === 'play'`, 'kickoff');
      // Lose a round, pick a twist, then see every twist at once
      await run(
        `const s = __game.sim; s.rounds = [0, 0]; s.twists = []; s.load(s.save()); s.score = [0, 3]; s.first = 0; s.phase = 'goal'; s.timer = 0; s.players[2].hp = 40; s.players[0].hp = 70`,
      );
      await until(`!document.querySelector('#pick').hidden`, 'the twist cards');
      await wait(1200);
      await shot('pick');
      await phone(true);
      await wait(900);
      await shot('pick-phone');
      await phone(false);
      await click('#choices button:nth-child(2)');
      await until(
        `__game.sim.twists.length === 1 && document.querySelector('#rules').children.length === 1`,
        'the twist to stick',
      );
      await run(
        `const s = __game.sim; s.twists = [{ id: 'ice', team: 1 }, { id: 'goals', team: 1 }, { id: 'armed', team: 0 }, { id: 'moon', team: 0 }]; s.load(s.save())`,
      );
      await wait(2000);
      await shot('curses');
      await run(
        `const s = __game.sim; s.twists = ['ice', 'ball', 'moon', 'fists', 'armed', 'goals'].map(id => ({ id, team: -1 })); s.load(s.save()); s.players[2].hp = 40; s.players[0].hp = 70`,
      );
      await wait(2200);
      await shot('twists');
      await run(
        `const { dress } = await import('/view/players/looks.js'), { chars } = await import('/view/players/characters.js'); ['bandage', 'cone', 'hackerman', 'halo'].forEach((id, i) => { dress(chars[i], id); }); const s = __game.sim; s.twists = []; s.load(s.save()); s.newMatch(); s.players.forEach((p, i) => { p.human = true; p.item = null; p.face = 0; p.body.setTranslation({ x: i * 1.7 - 2.5, y: 0.9, z: 5 }, true); }); s.remote = true; s.phase = 'goal'`,
      );
      await wait(300);
      await shot('hats');
      await click('#quit');
    }
    if (PART === 'online') {
      await open();
      // Hosting an online match, over a pretend room with nobody else in it
      await cdp('Page.addScriptToEvaluateOnNewDocument', {
        source: `window.claude={use:async()=>({join:async()=>({peers:()=>[{peer:'a',sameTab:true,presence:{}}],onPeers(){},presence:async()=>{},connected:()=>true,leave:async()=>{}})})}`,
      });
      await cdp('Page.navigate', { url: url + '?online' });
      await until(`location.search === '?online' && window.__game`, 'the page to reload');
      await ready();
      // Finish a match on your own first: the lobby used to think it was over before it began
      await click('#go');
      await click('#solo');
      await until(`__game.sim.phase === 'play'`, 'the solo kickoff');
      await run(
        `__game.sim.rounds = [3, 1]; __game.sim.phase = 'over'; __game.sim.events.push({ type: 'over', x: 0, y: 0, z: 0 })`,
      );
      await until(`!document.querySelector('#result').hidden`, 'the solo result');
      await click('#result .home');
      await click('#go');
      await click('#friends');
      await click('#make');
      await until(`!document.querySelector('#lobby').hidden`, 'the lobby');
      assert(
        await run(`return document.querySelector('#seats .you b').textContent === 'You'`),
        'you should have a seat',
      );
      assert.equal(
        await run(`return document.querySelector('#startNet').textContent`),
        'Kick off',
        'a new lobby should be ready to start',
      );
      await shot('lobby');
      await cdp('Emulation.setDeviceMetricsOverride', {
        width: 320,
        height: 568,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await wait(100);
      await shot('lobby-phone');
      assert.deepEqual(
        await run(
          `return [...document.querySelectorAll('#lobby button')].filter(b => b.offsetWidth && b.scrollWidth > b.clientWidth).map(b => b.textContent)`,
        ),
        [],
        'the lobby has text that does not fit',
      );
      await phone(false);
      await click('#lobbyMe');
      await wait(200);
      await click('#hairNext');
      await click('#meDone');
      assert(await run(`return !document.querySelector('#lobby').hidden`), 'back to the lobby');
      await click('#startNet');
      await until(`__game.net.st === 'play' && __game.sim.phase === 'play'`, 'the online kickoff');
      await wait(500);
      await shot('online');
      await run(
        `__game.sim.rounds = [3, 1]; __game.sim.phase = 'over'; __game.sim.events.push({ type: 'over', x: 0, y: 0, z: 0 })`,
      );
      await until(`document.querySelector('#lobbyTitle').textContent === 'You won'`, 'the online result');
      await linedUp('after an online match');
      await shot('online-over');
      assert(
        await run(`return !document.querySelector('#lobbyMe').offsetWidth`),
        'no way into your player from the end of a match',
      );
      await click('#startNet');
      await until(
        `__game.sim.phase === 'play' && document.querySelector('#menu').hidden`,
        'the online rematch',
      );
      assert(
        await run(
          `const { app } = await import('/view/base/setup.js'); return !app.lineup && !document.body.classList.contains('booked')`,
        ),
        'the line-up should break up',
      );
      await click('#quit');
      assert(
        await run(`return !__game.net && !document.querySelector('#home').hidden`),
        'leaving should go home',
      );
    }
    assert.deepEqual(problems, [], `${PART}: the page should not report any errors`);
    console.log(`ok     page:${PART.padEnd(11)} ${((Date.now() - began) / 1000).toFixed(1)} s`);
  }
} finally {
  await close();
}
