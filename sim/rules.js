// Numbers and small maths shared by the whole sim. The view reads these too.
import { ITEMS } from './items.js';

export const PITCH = { w: 22, l: 34, goalW: 7, goalH: 3, goalD: 2.6 };
export const DEFAULTS = { speed: 8, sprint: 1.45, shove: 14, down: 1.2, sway: 1, bots: 1, bounce: 0.65 };
export const BALL_R = 0.42, STEP = 1 / 60, JOG = 0.7;      // JOG: stick length for a full jog; 1 is a sprint
export const ROUND = 3, NIGHT = 3, PICK_TIME = 10;                 // goals to win a round, rounds to win the night, seconds to pick a twist
export const HP = 100, HEAL_WAIT = 3, HEAL = 12;                    // health, seconds without a hit before it comes back, and how much a second
export const DAMAGE = { punch: [12, 14, 30], shot: 15, leg: 30, tackle: 45, body: 60, cannon: 60, head: HP };
export const STATS = ['hits', 'kos', 'floored', 'missed', 'tripped', 'goals'];      // counted all night, for the awards
export const STAND_Y = 0.9, G = 22, DRAG = 0.45;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const turn = (a, b, k) => a + clamp(wrap(b - a), -k, k);
export const mix = (a, b, k) => a + (b - a) * k;

// What each button is called at each speed. An item renames the Fire moves it changes.
const KICK = { still: 'Cannon', jog: 'Pass', sprint: 'Strike' }, FIRE = { still: 'Punch', jog: 'Punch', sprint: 'Flying tackle' };
export const moveName = (btn, gait, item) => (btn === 'kick' ? KICK[gait] : ITEMS[item]?.moves[gait] || FIRE[gait]);
// Where the crosshair is on the body. u is sideways from the middle, v is height off the ground, in metres
export const zoneAt = (u, v) => { const a = Math.abs(u); return v > 1.32 && v < 2 && a < 0.33 ? 'head' : v > 0.6 && v <= 1.32 && a < 0.5 ? 'body' : v > 0 && v <= 0.6 && a < 0.38 ? 'leg' : 'miss'; };
