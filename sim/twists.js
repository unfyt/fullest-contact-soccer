// House rules. Whoever loses a round picks one, and it stays for the rest of the night. It's there to even
// things up, so it lands on one team: a curse on the winners, or a perk for the losers. If the night goes to
// a last round, everybody also gets one shared rule, drawn from all of these.
//
// sim.twists holds the ones that are on, as {id, team}: team is who it lands on, or -1 for everyone.
//
// Each entry says:
//   for          'them' is a curse, 'us' is a perk, and 'all' can only ever be shared, because there's one ball
//   name, text   what the losers read
//   shared       what it's called when everyone has it
//
// To add one: an entry here (at the end, because saves store positions), then use on('id', team) wherever sim/
// should behave differently. If it changes the world itself, do that in applyTwists, in sim/match.js.
export const TWISTS = {
  ice: {
    for: 'them',
    name: 'Icy boots',
    text: "They can't stop.",
    shared: 'Ice court',
  },
  ball: {
    for: 'all',
    shared: 'Beach ball',
  },
  moon: {
    for: 'them',
    name: 'Moon shoes',
    text: 'Hit them and they float away.',
    shared: 'Low gravity',
  },
  fists: {
    for: 'them',
    name: 'Glass jaws',
    text: 'Every hit hurts them more and sends them further.',
    shared: 'Heavy hands',
  },
  armed: {
    for: 'us',
    name: 'High noon',
    text: 'Your team starts every kickoff with a gun.',
    shared: 'High noon',
  },
  goals: {
    for: 'them',
    name: 'Barn door',
    text: 'The goal they defend gets a lot bigger.',
    shared: 'Barn doors',
  },
};
export const TWIST_IDS = Object.keys(TWISTS);
export const landsOn = (id, losers) => (TWISTS[id].for === 'us' ? losers : 1 - losers);
