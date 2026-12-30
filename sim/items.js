// Every character that can drop onto the court. One changes what Fire does; Kick belongs to
// everyone. Sprinting, Fire is always the same dive, and only how it ends is different (see ENDING in sim.js).
// Uses (ammo): the strong moves cost one, and one risky move gives one back, never past the starting number (spend and regain in
// sim.js). Every kickoff takes one too, so nobody keeps a character all night. To add one:
//   1. An entry here. Order matters: saves store the position in this list, so add to the end.
//      rare: only comes out of gold crates. far: bots use it from a distance. pace: how fast they run, if not 1.
//   2. Its Fire moves in FIRE_WITH in sim.js.
//   3. Its look, sound, icon and help text in view/items.js.
export const ITEMS = {
  gun: { ammo: 3, ranged: true, far: true, moves: { still: 'Hold to aim', jog: 'Hip shot', sprint: 'Lasso' } },
  luchador: { ammo: 3, pace: 0.9, moves: { still: 'Parry', jog: 'Lariat', sprint: 'Elbow drop' } },
  magician: { ammo: 3, rare: true, far: true, moves: { still: 'Levitate', jog: 'Swap', sprint: 'Blink' } },
};
// Three taps for everyone, at the same pace: two that stagger, then an ending. A character's own ending sets up what they're good
// at, and any of their moves that staggers someone close counts as the first hit of the next one (opener in sim.js).
// arm: how close someone has to be, in metres, before Fire starts it instead of their usual move.
const PUNCHES = { hits: [12, 14], end: 'haymaker', dmg: 30, names: ['Punch', 'Again!', 'Haymaker!'] };
const COMBOS = {
  gun: { arm: 2.6, hits: [10, 12], end: 'boot', dmg: 23, names: ['Whip', 'Again!', 'Boot!'] },                  // leaves them reeling, just where he can shoot them
  luchador: { arm: 1.6, hits: [12, 14], end: 'suplex', dmg: 30, names: ['Chop', 'Again!', 'Suplex!'] },         // drops them right behind him, in reach
  magician: { arm: 2.6, hits: [8, 8], end: 'tada', dmg: 20, names: ['Tap', 'Again!', 'Ta-da!'] },               // weak, but the ball ends up at his feet
};
export const comboOf = item => COMBOS[item] || PUNCHES;
export const ITEM_IDS = Object.keys(ITEMS);
const COMMON = ITEM_IDS.filter(id => !ITEMS[id].rare), RARE = ITEM_IDS.filter(id => ITEMS[id].rare);

// Crates: floating bubbles that draw a character. Gold ones can give a rare character, but don't have to.
export const CRATES = ['box', 'gold'], ON_COURT = [...ITEM_IDS, ...CRATES];      // what can be lying around
export const MAX_LOOT = 3;                                          // in play at once: crates, spinning reels, loose characters and worn ones
export const GOLD = 0.3, LUCK = 0.45, SPIN = 1.8;                   // chance a crate is gold, chance gold gives a rare one, and seconds the reel spins
export const eligible = gold => (gold ? [...COMMON, ...RARE] : COMMON);
export const draw = (gold, rnd) => { const from = gold && rnd() < LUCK ? RARE : COMMON; return from[rnd() * from.length | 0]; };
