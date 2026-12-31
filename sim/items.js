// Every character that can drop onto the court, and the crates they come in. One changes what Fire does; Kick belongs to everyone.
// Uses (ammo): the strong moves cost one, and one risky move gives one back, never past the starting number (spend and regain in
// sim.js). Every kickoff takes one too, so nobody keeps a character all night. To add one:
//   1. A file in sim/characters/: what they are, then create(), which makes their moves. sim.js says what it can return, above WORN.
//      rare: only comes out of gold crates. pace: how fast they run, if not 1. ranged: bots point at you before they use it.
//   2. An entry here. Order matters: saves store the position in this list, so add to the end.
//   3. Its look, sound, icon and help text in view/items.js.
import { cowboy } from './characters/cowboy.js';
import { luchador } from './characters/luchador.js';
import { magician } from './characters/magician.js';
import { coach } from './characters/coach.js';

export const ITEMS = { gun: cowboy, luchador, magician, coach };
export const ITEM_IDS = Object.keys(ITEMS);
// What Fire is called at each speed. An item renames the moves it changes.
const FIRE = { still: 'Punch', jog: 'Punch', sprint: 'Flying tackle', ball: 'Barge' };
export const moveName = (gait, item) => ITEMS[item]?.moves[gait] || FIRE[gait];
const COMMON = ITEM_IDS.filter(id => !ITEMS[id].rare), RARE = ITEM_IDS.filter(id => ITEMS[id].rare);

// Crates: floating bubbles that draw a character. Gold ones can give a rare character, but don't have to.
export const CRATES = ['box', 'gold'], ON_COURT = [...ITEM_IDS, ...CRATES];      // what can be lying around
export const MAX_LOOT = 3;                                          // in play at once: crates, spinning reels, loose characters and worn ones
export const GOLD = 0.3, LUCK = 0.45, SPIN = 1.8;                   // chance a crate is gold, chance gold gives a rare one, and seconds the reel spins
export const eligible = gold => (gold ? [...COMMON, ...RARE] : COMMON);
export const draw = (gold, rnd) => { const from = gold && rnd() < LUCK ? RARE : COMMON; return from[rnd() * from.length | 0]; };
