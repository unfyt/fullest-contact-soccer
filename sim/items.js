// Every character that can drop onto the court. One changes what Fire does; Kick belongs to
// everyone. Sprinting, Fire is always the same dive, and only how it ends is different (see ENDING in sim.js). With the ball, Fire is one move at any speed.
// Uses (ammo): the strong moves cost one, and one risky move gives one back, never past the starting number (spend and regain in
// sim.js). Every kickoff takes one too, so nobody keeps a character all night. To add one:
//   1. An entry here. Order matters: saves store the position in this list, so add to the end.
//      rare: only comes out of gold crates. far: bots use it from a distance. pace: how fast they run, if not 1.
//   2. Its Fire moves in FIRE_WITH in sim.js, and what Fire does with the ball in WITH_IT.
//   3. Its look, sound, icon and help text in view/items.js.
export const ITEMS = {
  gun: { ammo: 3, ranged: true, far: true, moves: { still: 'Hold to aim', jog: 'Hip shot', sprint: 'Lasso', ball: 'Rodeo' } },
  luchador: { ammo: 3, pace: 0.9, moves: { still: 'Parry', jog: 'Lariat', sprint: 'Elbow drop', ball: 'Overhead' } },
  magician: { ammo: 3, rare: true, far: true, moves: { still: 'Levitate', jog: 'Swap', sprint: 'Blink', ball: 'Under the hat' } },
  coach: { ammo: 2, moves: { still: "You're in!", jog: 'Whistle', sprint: 'Take a lap!', ball: 'Punt' } },
};
export const ITEM_IDS = Object.keys(ITEMS);
const COMMON = ITEM_IDS.filter(id => !ITEMS[id].rare), RARE = ITEM_IDS.filter(id => ITEMS[id].rare);

// Crates: floating bubbles that draw a character. Gold ones can give a rare character, but don't have to.
export const CRATES = ['box', 'gold'], ON_COURT = [...ITEM_IDS, ...CRATES];      // what can be lying around
export const MAX_LOOT = 3;                                          // in play at once: crates, spinning reels, loose characters and worn ones
export const GOLD = 0.3, LUCK = 0.45, SPIN = 1.8;                   // chance a crate is gold, chance gold gives a rare one, and seconds the reel spins
export const eligible = gold => (gold ? [...COMMON, ...RARE] : COMMON);
export const draw = (gold, rnd) => { const from = gold && rnd() < LUCK ? RARE : COMMON; return from[rnd() * from.length | 0]; };
