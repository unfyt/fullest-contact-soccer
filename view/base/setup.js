// Loads the libraries, then holds what every other view file shares: the sim, settings, and what's on screen.
import { createSim, DEFAULTS } from '../../sim.js';

export const $ = (id) => document.getElementById(id);
export const go = $('go'); // the Play button
const { loading } = window; // the loading screen, at the top of the body in index.html

// ---------- The libraries ----------
export let T; // Three.js, which draws
export let R; // Rapier, the physics
try {
  T = await import('three');
  loading.to(0.6, 6);
  R = await loadRapier();
} catch (error) {
  console.error(error);
  loading.fail();
  throw error;
}
loading.to(0.95, 5);
await loadFonts();

async function loadRapier() {
  try {
    const { default: slim } = await import('../../rapier.js');
    await slim.init();
    return slim;
  } catch {
    // Where the binary can't be fetched, the full package still works
    const { default: full } = await import('rapier');
    await full.init();
    return full;
  }
}

// The boards and the shirts are painted with these, so wait for them, but not for long
async function loadFonts() {
  const fonts = ["40px 'Bowlby One'", "20px 'Patrick Hand'"];
  const loaded = Promise.all(fonts.map((font) => document.fonts.load(font)));
  const longEnough = new Promise((resolve) => setTimeout(resolve, 1500));
  await Promise.race([loaded, longEnough]).catch(() => {});
}

// ---------- Settings ----------
// Their phone asks for less movement
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Saved in this browser. Some don't allow it, and then nothing is remembered
export const store = {
  get(name) {
    try {
      return JSON.parse(localStorage.getItem(name));
    } catch {
      return null;
    }
  },
  set(name, value) {
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {}
  },
};

// The dev menu's sliders. Frozen bots and a fixed character never carry over to the next visit
export const tune = { ...DEFAULTS, shake: 1, ...store.get('fcs-tune2'), freeze: 0, cast: 0 };
// The ones that affect play, so guests follow the host's
export const RULES = [
  'speed',
  'sprint',
  'shove',
  'down',
  'sway',
  'bots',
  'bounce',
  'stamina',
  'freeze',
  'cast',
  'crowd',
];

// ---------- The match ----------
// In someone else's match, sim.tune follows their settings instead of yours
export const sim = createSim(R, { ...tune });

// Blue, then yellow: for Three.js, and for the page
export const TEAM = [0x2748e0, 0xffce1f];
export const CSS = ['#2748e0', '#ffce1f'];

export const rand = (least, most) => least + Math.random() * (most - least);

// What changes as you play. Kept in one object because modules can't reassign each other's variables.
export const app = {
  // What's on screen
  meId: 0, // which player you are
  net: null, // the online match you're in, if any
  playing: false,
  mode: 'solo', // what Restart starts again: solo, free (messing around) or lesson
  paused: false,
  preview: false, // choosing how you look
  lineup: false, // everyone's lined up at the end of a match
  lesson: null, // the tutorial you're in, if any
  time: 0,
  lastGoal: -1,
  vote: 0, // the twist you tapped, 1 to 3
  lite: false, // a slow device: fewer extras
  // What you've chosen
  fps: !!store.get('fcs-fps'), // show the frame rate
  power: store.get('fcs-power') ?? true, // flicking harder kicks harder
  reach: store.get('fcs-flick'), // your own softest and hardest flick, from the tutorial
  view: store.get('fcs-view') === 'side' ? 'side' : 'top',
  flash: store.get('fcs-flash') ?? !calm,
  muted: !!store.get('fcs-mute'),
};

// Set by events, faded out every frame
export const fx = {
  shake: 0,
  slowmo: 0, // seconds of slow motion left
  impact: 0, // seconds of the impact flash left
  fovKick: 0, // how far the camera has been knocked wide
  scopeHold: 0, // seconds to stay on the close-up after a shot
  hype: 0, // how excited the crowd is
};
