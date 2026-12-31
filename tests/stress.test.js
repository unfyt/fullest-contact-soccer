// Everything on screen at once, on a phone-sized page: hats, characters, spinning reels, crates, a hit or a
// shot every few frames, words, impact frames, the aiming close-up and all the twists. Fails if there's too
// much to draw, or if anything is built or uploaded for the first time mid-match, which is what makes a phone
// hitch. The whole-frame times are software drawing, so they say nothing about a phone. Compare the code
// times and the counts.
import assert from 'node:assert/strict';
import { openPage, wait } from './page.js';

const LIMIT = { calls: +(process.env.CALLS ?? 100), worst: +(process.env.WORST ?? 200) };
const { url, cdp, run, click, until, shot, phone, ready, problems, close } = await openPage(process.argv[2]);
try {
  await phone(true);
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__frames = []; const raf = requestAnimationFrame.bind(window); let last = 0;
    window.requestAnimationFrame = f => raf(t => { const i = window.__game?.renderer.info; if (i) { i.autoReset = false; i.reset(); } const a = performance.now(); f(t); if (i && window.__on) __frames.push([performance.now() - a, i.render.calls, i.render.triangles, t - last]); last = t; });`,
  });
  await cdp('Page.navigate', { url });
  await ready();
  await click('#go');
  await click('#solo');
  await until(`__game.sim.phase === 'play'`, 'kickoff');
  // This computer draws in software, so the game would think it's a slow phone and drop the extras. Keep them
  // all.
  await run(
    `const { app } = await import('/view/base/setup.js'); Object.defineProperty(app, 'lite', { get: () => false, set() {} })`,
  );
  const memory = () =>
    run(`const i = __game.renderer.info; return { shaders: i.programs.length, textures: i.memory.textures }`);
  const measure = async (name, ms) => {
    await run(`__frames.length = 0; window.__on = true`);
    await wait(ms);
    const r =
      await run(`window.__on = false; const at = (k, p) => { const s = __frames.map(f => f[k]).sort((a, b) => a - b); return +s[Math.min(s.length - 1, s.length * p | 0)].toFixed(1); };
      return { frames: __frames.length, code: at(0, 0.5), code95: at(0, 0.95), codeWorst: at(0, 1), calls: at(1, 0.5), callsWorst: at(1, 1), triangles: at(2, 0.5), frame: at(3, 0.5), frame95: at(3, 0.95) }`);
    console.log(
      name.padEnd(10),
      `code ${r.code} ms (95%: ${r.code95}, worst ${r.codeWorst}), drawn ${r.calls} (worst ${r.callsWorst}), triangles ${r.triangles}, whole frame ${r.frame} ms (95%: ${r.frame95})`,
    );
    return r;
  };
  await wait(300);
  const before = await memory();
  const goTo = (n) => run(`(await import('/view/court/arena.js')).goTo(${n})`);
  const places = [];
  for (const n of [1, 2, 3]) {
    await goTo(n);
    await wait(200);
    places.push(await measure('place ' + n, 1500));
  }
  await goTo(0);
  await wait(200);
  const quiet = await measure('normal', 4000);

  // Dress everyone, then keep hitting things
  await run(`const { dress } = await import('/view/players/looks.js'), { chars } = await import('/view/players/characters.js'), { app } = await import('/view/base/setup.js'); app.flash = true;
    const s = __game.sim; ['crown', 'cone', 'hackerman', 'flame'].forEach((id, i) => dress(chars[i], id)); s.twists = ['ice', 'ball', 'moon', 'fists', 'armed', 'goals'].flatMap(id => [-1, 0, 1].map(team => ({ id, team }))); s.load(s.save()); await new Promise(r => setTimeout(r, 400));`);
  const dressed = await memory();
  await run(`const s = __game.sim, step = s.step; let n = 0; const kinds = ['ko', 'tackle', 'head', 'haymaker', 'body', 'cannon', 'leg', 'trip'];
    s.step = () => {
      if (s.phase !== 'play') { s.phase = 'play'; s.score = [0, 0]; } n++; s.players.forEach((p, i) => { p.hp = 30 + i * 15; if (i) { p.item = ['coach', 'luchador', 'magician'][i - 1]; p.ammo = 6; } p.gold = 1; p.prize = i % 3; if (!(p.roll > 0.1)) p.roll = 1.8; });
      if (n % 300 === 5) s.items = ['box', 'gold', 'luchador'].map((kind, i) => ({ id: 900 + i, kind, x: i * 3 - 3, z: 0, ammo: 5, t: 1, sx: 0, sy: 1, sz: 0 }));
      const me = s.players[0]; if (n % 240 === 1) { me.item = 'gun'; me.ammo = 6; me.state = 'up'; me.act = null; me.cdFire = 0; } step();
      const q = me.body.translation(), at = { x: q.x + Math.sin(n) * 3, y: 1, z: q.z + Math.cos(n) * 3 };
      if (n % 9 === 0) s.events.push({ type: 'hit', kind: kinds[n / 9 % 8 | 0], by: 0, victim: 1 + n % 3, dx: 0, dz: 1, power: 20, ...at });
      if (n % 7 === 0) s.events.push({ type: 'shot', by: 1, dx: 0, dz: 1, ...at }, { type: 'pickup', by: 0, item: ['gun', 'luchador', 'magician'][n % 3], ...at }, { type: 'swap', by: 3, victim: 1, tx: 1, tz: 1, ...at }); if (n % 31 === 0) s.events.push({ type: 'aimshot', by: 2, zone: 'miss', dx: 0, dz: 1, tx: 0, ty: 1, tz: 0, ...at }, { type: 'ole', by: 0, ...at });
      if (n % 40 < 21 && n % 10 === 0) s.events.push(n % 40 === 20 ? { type: 'hit', kind: 'haymaker', by: 0, victim: 2, dx: 0, dz: 1, power: 20, ...at } : { type: 'stun', by: 0, victim: 2, n: n % 40 / 10, dx: 0, dz: 1, ...at }); if (n % 60 === 0) s.events.push({ type: 'regain', by: 0, ...at });
      if (n % 200 === 20) s.fans = [0, 1, 2, 3].map(i => ({ team: i >> 1, k: i & 1, by: i, now: 1, x: i * 3 - 4, z: 2, vx: 1, vz: 0, sx: 1, t: 0, kick: 0, bump: 0 })); if (n % 200 === 60) s.lob = { x: 0, z: 0, vx: 0, vz: 0, t: 0, by: 1 }; if (n % 50 === 0) s.events.push(...['smack', 'punt', 'fanout', 'sub', 'thud', 'sorry'].map(type => ({ type, by: 0, dx: 0, dz: 1, ...at }))); if (n % 90 === 0) { const c = s.players[1]; if (c.state === 'up') { c.state = 'act'; c.act = { kind: 'sub', n: 0, t: 0.7, dur: 0.7, hits: new Set() }; } }
      if (n % 150 === 10) s.send(n / 150 % 3 | 0); if (n % 60 === 30) s.events.push({ type: 'swat', by: 0, dx: 0, dz: 1, ...at }, { type: 'fetch', victim: 0, ...at }, { type: 'fumble', by: 0, ...at }, { type: 'barge', by: 0, ...at }, { type: 'rodeo', by: 0, ...at }, { type: 'dizzy', by: 0, ...at }, { type: 'hat', by: 0, ...at }, { type: 'fling', by: 0, dx: 0, dz: 1, ...at }, { type: 'hit', kind: 'barge', by: 0, victim: 2, dx: 0, dz: 1, power: 6, ...at }, { type: 'hit', kind: n % 120 === 30 ? 'slip' : 'wet', by: -1, victim: 0, dx: 0, dz: 1, power: 6, ...at });
      if (n % 180 === 0) s.events.push({ type: 'goal', team: 0, by: 0, ...at });
    }; document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK', bubbles: true }))`);
  const busy = measure('chaos', 9000);
  await wait(4000);
  await shot('chaos');
  const chaos = await busy;
  const after = await memory();
  console.log(
    `first-time work: ${after.shaders - before.shaders} shaders and ${after.textures - before.textures} textures (${dressed.shaders - before.shaders} and ${dressed.textures - before.textures} from hats and twists)`,
  );
  assert.deepEqual(problems, []);
  for (const { calls } of [quiet, ...places]) {
    assert(calls <= LIMIT.calls, `${calls} things drawn in a normal frame, the limit is ${LIMIT.calls}`);
  }
  assert(
    chaos.callsWorst <= LIMIT.worst,
    `${chaos.callsWorst} things drawn in the worst frame, the limit is ${LIMIT.worst}`,
  );
  assert.equal(after.shaders, before.shaders, 'shaders should all be ready before kickoff');
  assert.equal(after.textures, before.textures, 'textures should all be uploaded before kickoff');
  console.log('stress ok');
} finally {
  await close();
}
