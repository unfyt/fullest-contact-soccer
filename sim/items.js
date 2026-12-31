// Every character that can drop onto the court, and the crates they come in. One changes what Fire does; Kick
// belongs to everyone.
// Uses (ammo): the strong moves cost one, and one risky move gives one back, never past the starting number
// (spend and regain,
// below). Every kickoff takes one too, so nobody keeps a character all night. To add one:
//   1. A file in sim/characters/: what they are, then create(), which makes their moves. sim/player.js says
//     what it can return, above WORN.
//      rare: only comes out of gold crates. pace: how fast they run, if not 1. ranged: bots point at you
//        before they use it.
//   2. An entry here. Order matters: saves store the position in this list, so add to the end.
//   3. Its look, sound, icon and help text in view/players/items.js.
import { PITCH, STEP, clamp } from './rules.js';
import { cowboy } from './characters/cowboy.js';
import { luchador } from './characters/luchador.js';
import { magician } from './characters/magician.js';
import { coach } from './characters/coach.js';

export const ITEMS = { gun: cowboy, luchador, magician, coach };
export const ITEM_IDS = Object.keys(ITEMS);
// What Fire is called at each speed. An item renames the moves it changes.
const FIRE = { still: 'Punch', jog: 'Punch', sprint: 'Flying tackle', ball: 'Barge' };
export const moveName = (gait, item) => ITEMS[item]?.moves[gait] || FIRE[gait];
const COMMON = ITEM_IDS.filter((id) => !ITEMS[id].rare);
const RARE = ITEM_IDS.filter((id) => ITEMS[id].rare);

// Crates: floating bubbles that draw a character. Gold ones can give a rare character, but don't have to.
// what can be lying around
export const CRATES = ['box', 'gold'];
export const ON_COURT = [...ITEM_IDS, ...CRATES];
export const MAX_LOOT = 3; // in play at once: crates, spinning reels, loose characters and worn ones
// chance a crate is gold, chance gold gives a rare one, and seconds the reel spins
export const GOLD = 0.3;
export const LUCK = 0.45;
export const SPIN = 1.8;
export const eligible = (gold) => (gold ? [...COMMON, ...RARE] : COMMON);
export const draw = (gold, rnd) => {
  const from = gold && rnd() < LUCK ? RARE : COMMON;
  return from[(rnd() * from.length) | 0];
};

// Getting a character, running out of one, and dropping them for someone else
export function createItems(sim, kit) {
  const { players, ball, tune } = sim;
  const { rnd, emit, at, flat } = kit;
  const { w, l } = PITCH;
  Object.assign(sim, { items: [], itemT: 4, itemId: 0 });

  // When it's set (free play, a lesson, or the dev menu), people are always one character and never run out
  const cast = (p) => (p.human && ITEM_IDS[tune.cast - 1]) || null;
  function addItem(kind, x, z, ammo, sx, sy, sz) {
    const c = (v) => clamp(v, -w / 2 + 1.5, w / 2 - 1.5);
    sim.items.push({
      id: ++sim.itemId,
      kind,
      x: c(x),
      z: clamp(z, -l / 2 + 2, l / 2 - 2),
      ammo,
      t: 0,
      sx,
      sy,
      sz,
    });
  }
  // knocked over during their last use: nothing left to pick up
  function dropItem(v, dx, dz) {
    if (v.ammo <= 0) {
      runOut(v);
      return;
    }
    const q = at(v);
    const item = v.item;
    addItem(item, q.x + dx * 3 + dz * 1.5, q.z + dz * 3 - dx * 1.5, v.ammo, q.x, 1.8, q.z);
    v.item = null;
    v.ammo = 0;
    emit('drop', q, { by: v.id, item });
  }
  // The last use doesn't take the costume off halfway through a move: updatePlayer calls runOut once you're
  // back on your feet
  function spend(p) {
    if (p.item && !cast(p)) {
      p.ammo = Math.max(0, p.ammo - 1);
    }
  }
  function regain(p) {
    if (!p.item || cast(p) || p.ammo >= ITEMS[p.item].ammo) {
      return;
    }
    p.ammo++;
    emit('regain', at(p), { by: p.id });
  }
  function runOut(p) {
    p.item = null;
    p.ammo = 0;
    emit('empty', at(p), { by: p.id });
  }
  function wearIt(p, item, ammo) {
    p.item = item;
    p.ammo = ammo;
    p.cdFire = Math.max(p.cdFire, 0.25);
    emit('pickup', at(p), { by: p.id, item });
  }
  function updateItems() {
    for (const i of sim.items) {
      i.t += STEP;
      if (i.t < 0.9) {
        continue;
      }
      const p = players.find((p) => !p.item && !p.roll && p.state === 'up' && flat(at(p), i) < 1.2);
      if (!p) {
        continue;
      }
      i.t = 99;
      if (ITEMS[i.kind]) {
        wearIt(p, i.kind, i.ammo);
        continue;
      }
      const gold = i.kind === 'gold';
      p.gold = gold * 1;
      p.prize = ITEM_IDS.indexOf(draw(gold, rnd));
      p.roll = SPIN;
      emit('crate', at(p), { by: p.id, gold }); // already decided; the reel is for show
    }
    sim.items = sim.items.filter((i) => i.t < 16);
    if (sim.phase !== 'play' || (sim.itemT -= STEP) > 0) {
      return;
    }
    sim.itemT = sim.practice ? 4 : 9;
    if (sim.items.length + players.filter((p) => p.item || p.roll).length >= MAX_LOOT) {
      return;
    }
    const b = ball.translation();
    // somewhere away from the ball, so going for it costs you
    let x = 0;
    let z = 0;
    for (let k = 0; k < 12; k++) {
      x = (rnd() - 0.5) * 17;
      z = (rnd() - 0.5) * 24;
      if (Math.hypot(x - b.x, z - b.z) > 8) {
        break;
      }
    }
    addItem(rnd() < GOLD ? 'gold' : 'box', x, z, 0, x, 15, z);
    emit('item', { x, y: 0, z });
  }

  return { cast, addItem, dropItem, spend, regain, runOut, wearIt, updateItems };
}
