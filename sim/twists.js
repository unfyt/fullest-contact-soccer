// House rules. After each round the losing team picks one, and it stays for the rest of the night.
// To add one: an entry here (at the end, because saves store positions), then use on('id') wherever sim.js should behave
// differently. If it changes the world itself, do that in applyTwists. The view reads sim.twists.
export const TWISTS = {
  ice: { name: 'Ice court', text: 'Nobody can stop.' },
  ball: { name: 'Beach ball', text: 'Twice the size, twice the problem.' },
  moon: { name: 'Moon shoes', text: 'What goes up takes its time.' },
  fists: { name: 'Heavy hands', text: 'Every hit hurts more and sends you further.' },
  armed: { name: 'High noon', text: 'Everyone starts with a gun.' },
  goals: { name: 'Barn doors', text: 'The goals are enormous.' },
};
export const TWIST_IDS = Object.keys(TWISTS);
