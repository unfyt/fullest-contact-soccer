// Every character that can drop onto the court, and the crates they come in. One changes what Fire does; Kick
// belongs to everyone.
//
// Uses (ammo): the strong moves cost one, and one risky move gives one back, never past the starting number
// (spend and regain, below). Every kickoff takes one too, so nobody keeps a character all night.
//
// To add one:
//   1. A file in sim/characters/: what they are, then create(), which makes their moves. sim/player.js says
//      what it can return, above WORN. What they are can include:
//        rare     only comes out of gold crates
//        pace     how fast they run, if not 1
//        ranged   bots point at you before they use it
//   2. An entry in ITEMS. Order matters: saves store the position in this list, so add to the end.
//   3. Its look, sound, icon and help text in view/players/items.js.
import { PITCH, STEP, clamp } from './rules.js';
import { cowboy } from './characters/cowboy.js';
import { luchador } from './characters/luchador.js';
import { magician } from './characters/magician.js';
import { coach } from './characters/coach.js';

export const ITEMS = { gun: cowboy, luchador, magician, coach };
export const ITEM_IDS = Object.keys(ITEMS);
const COMMON = ITEM_IDS.filter((id) => !ITEMS[id].rare);
const RARE = ITEM_IDS.filter((id) => ITEMS[id].rare);

// What Fire is called at each speed, and with the ball. A character renames the moves it changes
const FIRE = { still: 'Punch', jog: 'Punch', sprint: 'Flying tackle', ball: 'Barge' };
export const moveName = (gait, item) => ITEMS[item]?.moves[gait] || FIRE[gait];

// Crates: floating bubbles that draw a character. Gold ones can give a rare one, but don't have to
export const CRATES = ['box', 'gold'];
export const ON_COURT = [...ITEM_IDS, ...CRATES]; // what can be lying around
export const MAX_LOOT = 3; // in play at once: crates, spinning reels, loose characters and worn ones
export const GOLD = 0.3; // the chance a crate is gold
export const LUCK = 0.45; // the chance a gold one gives a rare character
export const SPIN = 1.8; // seconds the reel spins
const LAND = 0.9; // seconds something takes to land, before anyone can take it
const GONE = 16; // seconds before something nobody took disappears
const EVERY = 9; // seconds between crates
const EVERY_IN_PRACTICE = 4;

export const eligible = (gold) => (gold ? [...COMMON, ...RARE] : COMMON);

export function draw(gold, rnd) {
  const from = gold && rnd() < LUCK ? RARE : COMMON;
  return from[(rnd() * from.length) | 0];
}

export function createItems(sim, kit) {
  const { players, ball, tune } = sim;
  const { rnd, emit, at, flat } = kit;

  // itemT: seconds until the next crate. itemId: the last number given out
  Object.assign(sim, { items: [], itemT: 4, itemId: 0 });

  // ---------- Being a character ----------
  // When it's set (free play, a lesson, or the dev menu), people are always one character and never run out
  const cast = (player) => (player.human && ITEM_IDS[tune.cast - 1]) || null;

  function wearIt(player, item, ammo) {
    player.item = item;
    player.ammo = ammo;
    player.cdFire = Math.max(player.cdFire, 0.25);
    emit('pickup', at(player), { by: player.id, item });
  }

  // The last use doesn't take the costume off halfway through a move: updatePlayer calls runOut once you're
  // back on your feet
  function spend(player) {
    if (player.item && !cast(player)) {
      player.ammo = Math.max(0, player.ammo - 1);
    }
  }

  function regain(player) {
    if (!player.item || cast(player) || player.ammo >= ITEMS[player.item].ammo) {
      return;
    }
    player.ammo++;
    emit('regain', at(player), { by: player.id });
  }

  function runOut(player) {
    player.item = null;
    player.ammo = 0;
    emit('empty', at(player), { by: player.id });
  }

  function dropItem(player, dx, dz) {
    // Knocked over during their last use: nothing left to pick up
    if (player.ammo <= 0) {
      runOut(player);
      return;
    }
    const { item } = player;
    throwDown(item, player, dx, dz, player.ammo);
    player.item = null;
    player.ammo = 0;
    emit('drop', at(player), { by: player.id, item });
  }

  // ---------- Things on the court ----------
  // Land something at x and z, flying in from somewhere (sx, sy and sz, which only matter for how it looks)
  function addItem(kind, x, z, ammo, from) {
    const maxX = PITCH.w / 2 - 1.5;
    const maxZ = PITCH.l / 2 - 2;
    sim.items.push({
      id: ++sim.itemId,
      kind,
      x: clamp(x, -maxX, maxX),
      z: clamp(z, -maxZ, maxZ),
      ammo,
      t: 0,
      sx: from.x,
      sy: from.y,
      sz: from.z,
    });
  }

  // Off a player's head, landing a few metres away and a bit to one side
  function throwDown(kind, player, dx, dz, ammo = 0) {
    const { x, z } = at(player);
    addItem(kind, x + dx * 3 + dz * 1.5, z + dz * 3 - dx * 1.5, ammo, { x, y: 1.8, z });
  }

  // ---------- Every tick ----------
  function updateItems() {
    for (const item of sim.items) {
      item.t += STEP;
      const finder = item.t >= LAND && whoIsOn(item);
      if (finder) {
        item.t = 99;
        take(finder, item);
      }
    }
    sim.items = sim.items.filter((item) => item.t < GONE);
    if (sim.phase === 'play') {
      sendCrates();
    }
  }

  const whoIsOn = (item) =>
    players.find(
      (player) => !player.item && !player.roll && player.state === 'up' && flat(at(player), item) < 1.2,
    );

  function take(player, { kind, ammo }) {
    if (ITEMS[kind]) {
      wearIt(player, kind, ammo);
      return;
    }
    // Already decided; the reel is for show
    const gold = kind === 'gold';
    player.gold = gold ? 1 : 0;
    player.prize = ITEM_IDS.indexOf(draw(gold, rnd));
    player.roll = SPIN;
    emit('crate', at(player), { by: player.id, gold });
  }

  function sendCrates() {
    sim.itemT -= STEP;
    if (sim.itemT > 0) {
      return;
    }
    sim.itemT = sim.practice ? EVERY_IN_PRACTICE : EVERY;
    const taken = players.filter((player) => player.item || player.roll);
    if (sim.items.length + taken.length >= MAX_LOOT) {
      return;
    }
    const { x, z } = awayFromBall();
    addItem(rnd() < GOLD ? 'gold' : 'box', x, z, 0, { x, y: 15, z });
    emit('item', { x, y: 0, z });
  }

  // So going for it costs you
  function awayFromBall() {
    const position = ball.translation();
    let x = 0;
    let z = 0;
    for (let tries = 0; tries < 12; tries++) {
      x = (rnd() - 0.5) * 17;
      z = (rnd() - 0.5) * 24;
      if (Math.hypot(x - position.x, z - position.z) > 8) {
        break;
      }
    }
    return { x, z };
  }

  return { cast, dropItem, throwDown, spend, regain, runOut, wearIt, updateItems };
}
