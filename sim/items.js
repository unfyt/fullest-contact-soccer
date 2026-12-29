// Every pickup. An item changes what Fire does while standing and jogging; Kick and the tackle belong to everyone.
// To add one:
//   1. An entry here. Order matters: saves store the position in this list, so add to the end.
//   2. Its Fire moves in FIRE_WITH in sim.js.
//   3. Its look, sound and help text in view/items.js.
export const ITEMS = {
  gun: { ammo: 6, ranged: true, moves: { still: 'Hold to aim', jog: 'Hip shot' } },
};
export const ITEM_IDS = Object.keys(ITEMS);
