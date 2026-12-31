// Where you're playing, and what the house rules do to it. The places themselves are in places.js, the court
// in pitch.js and who's watching in stands.js.
import { PITCH } from '../../sim.js';
import { scene } from '../base/scene.js';
import { ice, paintPitch, sizeGoal } from './pitch.js';
import { moveTo, settle } from './stands.js';
import { PLACES } from './places.js';

const IDS = Object.keys(PLACES);
let here = 'street';
let moonlit = false;

function paintSky() {
  scene.background.set(moonlit ? 0x3a3f8f : PLACES[here].sky);
  scene.fog.color.copy(scene.background);
}

// Make it match the house rules
export function dressCourt({ twists, goals }) {
  const isShared = (id) => twists.some((twist) => twist.id === id && twist.team < 0);
  ice.visible = isShared('ice');
  moonlit = isShared('moon');
  paintSky();
  goals.forEach(({ w, h }, team) => sizeGoal(team, w, h));
}

// ---------- Going there ----------
export const placeName = () => PLACES[here].name;

// Anywhere but here, as a number
export function somewhere() {
  const pick = Math.floor(Math.random() * (IDS.length - 1));
  const skipHere = pick >= IDS.indexOf(here);
  return skipHere ? pick + 1 : pick;
}

// 0 is the street, where the tutorial is
export function goTo(number) {
  const id = IDS[number] || IDS[0];
  if (!moveTo(id)) {
    return;
  }
  here = id;
  paintPitch(PLACES[id]);
  paintSky();
  settle();
}

dressCourt({ twists: [], goals: [0, 1].map(() => ({ w: PITCH.goalW, h: PITCH.goalH })) });
goTo(Math.floor(Math.random() * IDS.length));
