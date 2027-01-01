// What strangers are called. Nobody sees a name that somebody else typed, so there's nothing nasty to read.
// Everyone works the names out for themselves from who's in which seat, so nobody can send one either.
const NAMES = [
  'Kneecap',
  'Left Shin',
  'Elbows',
  'Bad Ankle',
  'Wet Sock',
  'Big Toe',
  'Shinpad',
  'Loose Lace',
  'Own Goal',
  'Throw-in',
  'Nosebleed',
  'Hamstring',
  'Stretcher',
  'Ice Pack',
  'Grass Stain',
  'Half Time',
  'Orange Peel',
  'Lost Boot',
  'Spare Kit',
  'Goalpost',
  'Funny Bone',
  'Stubbed Toe',
  'Sub',
  'Cramp',
];

// The same id always gives the same number
function numberFrom(id) {
  let number = 0;
  for (const letter of String(id)) {
    number = (number * 31 + letter.charCodeAt(0)) >>> 0;
  }
  return number;
}

// seats: who's in each one. Gives back a name for each seat with somebody in it, no two the same
export function nameStrangers(seats) {
  const names = {};
  seats.forEach((id, seat) => {
    if (!id) {
      return;
    }
    let pick = numberFrom(id) % NAMES.length;
    while (Object.values(names).includes(NAMES[pick])) {
      pick = (pick + 1) % NAMES.length;
    }
    names[seat] = NAMES[pick];
  });
  return names;
}
