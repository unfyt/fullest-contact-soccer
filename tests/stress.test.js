// Everything on screen at once, on a phone-sized page: hats, characters, spinning reels, crates, a hit or a
// shot every few frames, words, impact frames, the aiming close-up and all the house rules. Fails if there's
// too much to draw, or if anything is built or uploaded for the first time mid-match, which is what makes a
// phone hitch. The whole-frame times are software drawing, so they say nothing about a phone. Compare the code
// times and the counts.
//
// Usage: node tests/stress.test.js [folder for screenshots]
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { openPage, wait } from './page.js';
import { PHONE, startMatch } from './page/start.js';

// How many things may be drawn, in a normal frame and in the worst one of all
const NORMAL_LIMIT = +(process.env.CALLS ?? 100);
const WORST_LIMIT = +(process.env.WORST ?? 200);

const page = await openPage(process.argv[2]);
after(page.close);
const { run } = page;

describe('drawing', () => {
  let atKickoff;
  let dressed;

  test('a match starts on a phone, with every extra on', async () => {
    await page.resize(...PHONE);
    await page.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${recordFrames})()` });
    await page.reload('?stress');
    await startMatch(page);
    // This computer draws in software, so the game would think it's a slow phone and drop the extras
    await run(async () => {
      const { app } = await import('/view/base/setup.js');
      Object.defineProperty(app, 'lite', { get: () => false, set() {} });
    });
    await wait(300);
    atKickoff = await countPrepared();
  });

  for (const place of [1, 2, 3, 0]) {
    test(`a normal frame in place ${place} is quick to draw`, async () => {
      await run(async (wanted) => (await import('/view/court/arena.js')).goTo(wanted), place);
      await wait(200);
      const { drawn } = await measure(`place ${place}`, place === 0 ? 4000 : 1500);
      assert(drawn <= NORMAL_LIMIT, `it drew ${drawn} things, and the limit is ${NORMAL_LIMIT}`);
    });
  }

  test('so is the worst one, with everything happening at once', async () => {
    await run(dressEveryone);
    dressed = await countPrepared();
    await run(startChaos);
    const measuring = measure('chaos', 9000);
    await wait(4000);
    await page.shot('chaos');
    const { drawnWorst } = await measuring;
    assert(drawnWorst <= WORST_LIMIT, `it drew ${drawnWorst} things, and the limit is ${WORST_LIMIT}`);
  });

  test('nothing was prepared for the first time after kickoff', async () => {
    const atEnd = await countPrepared();
    const since = (then) =>
      `${then.shaders - atKickoff.shaders} shaders, ${then.textures - atKickoff.textures} textures`;
    const message = `since kickoff: ${since(atEnd)}. From hats and house rules: ${since(dressed)}`;
    assert.deepEqual(atEnd, atKickoff, message);
  });

  test('the page reported no errors', () => {
    assert.deepEqual(page.problems, []);
  });
});

// ---------- Measuring ----------
const countPrepared = () =>
  run(() => {
    const { programs, memory } = __game.renderer.info;
    return { shaders: programs.length, textures: memory.textures };
  });

async function measure(name, ms) {
  await run(() => {
    window.__frames.length = 0;
    window.__isRecording = true;
  });
  await wait(ms);
  const frames = await run(() => {
    window.__isRecording = false;
    return window.__frames;
  });
  // share: 0.5 is a typical frame, 1 is the worst
  const pick = (field, share) => {
    const sorted = frames.map((frame) => frame[field]).sort((a, b) => a - b);
    return +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))].toFixed(1);
  };
  const drawn = pick('drawn', 0.5);
  const drawnWorst = pick('drawn', 1);
  console.log(
    name.padEnd(10),
    `code ${pick('code', 0.5)} ms (95%: ${pick('code', 0.95)}, worst ${pick('code', 1)}),`,
    `drawn ${drawn} (worst ${drawnWorst}), triangles ${pick('triangles', 0.5)},`,
    `whole frame ${pick('whole', 0.5)} ms (95%: ${pick('whole', 0.95)})`,
  );
  return { drawn, drawnWorst };
}

// ---------- These run in the page ----------
// Before any of the game loads: times every frame, and counts what it draws
function recordFrames() {
  window.__frames = [];
  const usual = requestAnimationFrame.bind(window);
  let last = 0;
  window.requestAnimationFrame = (draw) =>
    usual((now) => {
      const info = window.__game?.renderer.info;
      if (info) {
        info.autoReset = false;
        info.reset();
      }
      const began = performance.now();
      draw(now);
      if (info && window.__isRecording) {
        window.__frames.push({
          code: performance.now() - began,
          drawn: info.render.calls,
          triangles: info.render.triangles,
          whole: now - last,
        });
      }
      last = now;
    });
}

// Hats on everyone, and every house rule for both teams and for everyone
async function dressEveryone() {
  const { app } = await import('/view/base/setup.js');
  const { chars } = await import('/view/players/characters.js');
  const { dress } = await import('/view/players/looks.js');
  const { sim } = __game;
  app.flash = true;
  ['crown', 'cone', 'hackerman', 'flame'].forEach((hat, i) => dress(chars[i], hat));
  const ids = ['ice', 'ball', 'moon', 'fists', 'armed', 'goals'];
  sim.twists = ids.flatMap((id) => [-1, 0, 1].map((team) => ({ id, team })));
  sim.load(sim.save());
  await new Promise((resolve) => setTimeout(resolve, 400));
}

// From now on something happens every few ticks, and it never stops
function startChaos() {
  const { sim } = __game;
  const [me, mate] = sim.players;
  const usualStep = sim.step;
  const HITS = ['ko', 'tackle', 'head', 'haymaker', 'body', 'cannon', 'leg', 'trip'];
  const CHARACTERS = ['gun', 'luchador', 'magician'];
  const along = { dx: 0, dz: 1 };
  let tick = 0;
  let spot; // near you, and somewhere else every tick
  const every = (ticks, offset = 0) => tick % ticks === offset;
  const send = (...events) => sim.events.push(...events.map((event) => ({ ...event, ...spot })));

  sim.step = () => {
    tick++;
    if (sim.phase !== 'play') {
      sim.phase = 'play';
      sim.score = [0, 0];
    }
    keepEveryoneBusy();
    usualStep();
    const { x, z } = me.body.translation();
    spot = { x: x + Math.sin(tick) * 3, y: 1, z: z + Math.cos(tick) * 3 };
    fight();
    useCharacters();
    joinIn();
  };

  function keepEveryoneBusy() {
    sim.players.forEach((player, i) => {
      player.hp = 30 + i * 15;
      player.gold = 1;
      player.prize = i % 3;
      if (player !== me) {
        player.item = ['coach', 'luchador', 'magician'][i - 1];
        player.ammo = 6;
      }
      const isReelDone = !(player.roll > 0.1);
      if (isReelDone) {
        player.roll = 1.8;
      }
    });
    if (every(300, 5)) {
      const lying = { z: 0, ammo: 5, t: 1, sx: 0, sy: 1, sz: 0 };
      sim.items = ['box', 'gold', 'luchador'].map((kind, i) => ({
        id: 900 + i,
        kind,
        x: i * 3 - 3,
        ...lying,
      }));
    }
    // Fire is held down, so this starts another aimed shot
    if (every(240, 1)) {
      Object.assign(me, { item: 'gun', ammo: 6, state: 'up', act: null, cdFire: 0 });
    }
  }

  function fight() {
    if (every(9)) {
      const kind = HITS[(tick / 9) % HITS.length];
      send({ type: 'hit', kind, by: 0, victim: 1 + (tick % 3), power: 20, ...along });
    }
    // Punch, punch, haymaker
    const beat = tick % 40;
    if (beat === 0 || beat === 10) {
      send({ type: 'stun', by: 0, victim: 2, n: beat / 10, ...along });
    } else if (beat === 20) {
      send({ type: 'hit', kind: 'haymaker', by: 0, victim: 2, power: 20, ...along });
    }
    if (every(60)) {
      send({ type: 'regain', by: 0 });
    }
    if (every(180)) {
      send({ type: 'goal', team: 0, by: 0 });
    }
  }

  function useCharacters() {
    if (every(7)) {
      send(
        { type: 'shot', by: 1, ...along },
        { type: 'pickup', by: 0, item: CHARACTERS[tick % 3] },
        { type: 'swap', by: 3, victim: 1, tx: 1, tz: 1 },
      );
    }
    if (every(31)) {
      send({ type: 'aimshot', by: 2, zone: 'miss', tx: 0, ty: 1, tz: 0, ...along }, { type: 'ole', by: 0 });
    }
    if (every(60, 30)) {
      const moves = ['fumble', 'barge', 'rodeo', 'dizzy', 'hat'].map((type) => ({ type, by: 0 }));
      send(...moves, { type: 'fling', by: 0, ...along });
      send({ type: 'hit', kind: 'barge', by: 0, victim: 2, power: 6, ...along });
    }
    if (every(50)) {
      const moves = ['smack', 'punt', 'fanout', 'sub', 'thud', 'sorry'];
      send(...moves.map((type) => ({ type, by: 0, ...along })));
    }
    if (every(90) && mate.state === 'up') {
      mate.state = 'act';
      mate.act = { kind: 'sub', n: 0, t: 0.7, dur: 0.7, hits: new Set() };
    }
    if (every(200, 20)) {
      const running = { now: 1, z: 2, vx: 1, vz: 0, sx: 1, t: 0, kick: 0, bump: 0 };
      sim.fans = [0, 1, 2, 3].map((i) => ({ team: i >> 1, k: i & 1, by: i, x: i * 3 - 4, ...running }));
    }
    if (every(200, 60)) {
      sim.lob = { x: 0, z: 0, vx: 0, vz: 0, t: 0, by: 1 };
    }
  }

  // The crowd
  function joinIn() {
    if (every(150, 10)) {
      sim.send(Math.floor(tick / 150) % 3);
    }
    if (every(60, 30)) {
      const how = every(120, 30) ? 'slip' : 'wet';
      send({ type: 'swat', by: 0, ...along }, { type: 'fetch', victim: 0 });
      send({ type: 'hit', kind: how, by: -1, victim: 0, power: 6, ...along });
    }
  }
  document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK', bubbles: true }));
}
