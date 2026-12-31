// Loads the libraries, then holds what every other view file shares: the sim, settings, and what's on screen.
import { createSim, DEFAULTS } from '../../sim.js';

export const $ = id => document.getElementById(id), go = $('go');
const { loading } = window;                       // the loading screen, at the top of the body in index.html
export let T, R;                                 // Three.js and Rapier
try {
  T = await import('three'); loading.to(0.6, 6);
  R = await import('../../rapier.js').then(async m => { await m.default.init(); return m.default; })
    .catch(async () => { const { default: full } = await import('rapier'); await full.init(); return full; });      // where the binary can't be fetched, the full package still works
} catch (e) { console.error(e); loading.fail(); throw e; }
loading.to(0.95, 5);
await Promise.race([Promise.all(["40px 'Bowlby One'", "20px 'Patrick Hand'"].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]).catch(() => {});

export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
export const tune = { ...DEFAULTS, shake: 1, ...store.get('fcs-tune2'), freeze: 0, cast: 0 };      // frozen bots and a fixed character never carry over to the next visit
export const RULES = ['speed', 'sprint', 'shove', 'down', 'sway', 'bots', 'bounce', 'stamina', 'freeze', 'cast', 'crowd'];
export const sim = createSim(R, { ...tune });        // in someone else's match, sim.tune follows their settings instead of yours
export const TEAM = [0x2748e0, 0xffce1f], CSS = ['#2748e0', '#ffce1f'];
export const rand = (a, b) => a + Math.random() * (b - a);

// What changes as you play. Kept in one object because modules can't reassign each other's variables.
export const app = {
  meId: 0,                                       // which player you are
  net: null,                                     // the online match you're in, if any
  playing: false, paused: false, preview: false, // preview: choosing how you look
  lineup: false,                                 // everyone's lined up at the end of a match
  lesson: null,                                  // the tutorial you're in, if any
  time: 0, lastGoal: -1,
  lite: false,                                   // a slow device: fewer extras
  fps: !!store.get('fcs-fps'), power: store.get('fcs-power') ?? true, reach: store.get('fcs-flick'),      // power: flicking harder kicks harder. reach: your own softest and hardest, from the tutorial
  vote: 0,                                       // the twist you tapped, 1 to 3
  view: store.get('fcs-view') === 'side' ? 'side' : 'top', flash: store.get('fcs-flash') ?? !calm, muted: !!store.get('fcs-mute'),
};
export const fx = { shake: 0, slowmo: 0, impact: 0, fovKick: 0, scopeHold: 0, hype: 0 };      // set by events, faded out every frame
