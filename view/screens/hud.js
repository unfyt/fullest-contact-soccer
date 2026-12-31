// What's on top of the game while you play: the score, the round buttons' labels, and words that come and go.
// The arrow at the edge of the screen is in arrow.js, and picking a house rule in pick.js.
import { NIGHT, TOSS } from '../../sim/rules.js';
import { TWISTS } from '../../sim/twists.js';
import { $, app, sim } from '../base/setup.js';
import { chars } from '../players/characters.js';
import { KIT } from '../players/items.js';
import { updateArrow } from './arrow.js';
import { showPick } from './pick.js';

// look: where the camera is looking, from moveCamera
export function updateHud(look) {
  const me = chars[app.meId].player;
  updateScore();
  showPick();
  updateLabel('fire', me);
  updateLabel('kick', me);
  updateUses(me);
  updateRings(me);
  $('fire').classList.toggle('aim', me.state === 'aim');
  updateArrow(look);
}

// ---------- The score ----------
let lastScore = '';
function updateScore() {
  const twists = sim.twists.map((twist) => twist.id + twist.team);
  const score = [sim.score, sim.rounds, twists].join('|');
  if (score !== lastScore) {
    lastScore = score;
    showScore();
  }
}

export function showScore() {
  for (const team of [0, 1]) {
    const box = $('s' + team);
    const won = sim.rounds[team];
    box.textContent = sim.score[team];
    box.dataset.pips = '★'.repeat(won) + '☆'.repeat(NIGHT - won);
  }
  $('score').classList.toggle('practice', sim.practice);
  $('rules').textContent = '';
  $('rules').append(...sim.twists.map(ruleTag));
}

// A house rule, in the colour of the team it's on. Up is good for them, down is bad
function ruleTag({ id, team }) {
  const twist = TWISTS[id];
  const isShared = team < 0;
  const tag = document.createElement('span');
  tag.className = ['b', 'y'][team] || '';
  tag.textContent = isShared ? twist.shared : (twist.for === 'us' ? '▲ ' : '▼ ') + twist.name;
  return tag;
}

// ---------- Words that come and go ----------
let bannerTimer = 0;
// Big, across the middle. where: an extra class that says where it goes
export function banner(text, color, ms, where = '') {
  const element = $('banner');
  element.className = 'big ' + where;
  element.textContent = text;
  element.style.color = color;
  restart(element, 'on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => element.classList.remove('on'), ms);
}

let toastTimer = 0;
// Small, for telling you something
export function toast(text) {
  const element = $('toast');
  element.textContent = text;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.hidden = true;
  }, 3500);
}

// Play a class's animation from the start, even if it's already going. Asking for the width makes the browser
// notice that the class was gone
function restart(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

// ---------- The round buttons ----------
// What each one does right now
function updateLabel(name, me) {
  const button = $(name);
  const label = sim.label(me, name);
  if (button.dataset.t === label) {
    return;
  }
  button.dataset.t = label;
  const { text, px } = fit(label, button.offsetWidth);
  const span = button.querySelector('span');
  span.textContent = text;
  span.style.fontSize = px.toFixed(1) + 'px';
}

// The biggest text that fits a round button: on one line, or broken in two where that comes out bigger
const pen = document.createElement('canvas').getContext('2d'); // only for measuring
const fits = new Map(); // what we've worked out before
function fit(label, size) {
  const key = label + size;
  if (fits.has(key)) {
    return fits.get(key);
  }
  pen.font = '700 100px Barlow, system-ui, sans-serif';
  const biggest = size * 0.11 + 5.2;
  const options = [{ text: label, px: Math.min(biggest, (size * 0.72) / widthOf(label)) }];
  const words = label.split(' ');
  for (let count = 1; count < words.length; count++) {
    const first = words.slice(0, count).join(' ');
    const second = words.slice(count).join(' ');
    const widest = Math.max(widthOf(first), widthOf(second));
    options.push({ text: first + '\n' + second, px: Math.min(biggest, (size * 0.63) / widest) });
  }
  const best = options.reduce((winner, option) => (option.px > winner.px + 0.5 ? option : winner));
  // Measured before the font arrived, it would be wrong for good
  if (size && document.fonts.check('700 16px Barlow')) {
    fits.set(key, best);
  }
  return best;
}
// How wide it is for each pixel of font size
const widthOf = (text) => pen.measureText(text).width / 100;

// The rings fill up in steps, because repainting them at every change is slow on phones
const inSteps = (share) => (Math.round(share * 12) / 12).toFixed(2);
let lastReady = '';
let lastHold = '';
function updateRings(me) {
  const ready = inSteps(Math.max(0, 1 - me.cdFire));
  if (ready !== lastReady) {
    lastReady = ready;
    $('fire').style.setProperty('--c', ready);
  }
  const hold = inSteps(1 - me.hold / TOSS);
  if (hold !== lastHold) {
    lastHold = hold;
    $('drop').style.setProperty('--c', hold);
  }
}

// ---------- Who you are, in the corner. Hold it to toss them away ----------
let worn = null;
function updateUses(me) {
  const uses = String(me.item && !sim.tune.cast ? me.ammo : '');
  if ($('ammo').textContent !== uses) {
    $('ammo').textContent = uses;
  }
  if (worn !== me.item) {
    worn = me.item;
    drawCorner();
  }
}

// An empty ring when you're nobody
function drawCorner() {
  const kit = KIT[worn];
  const ink = $('dropIcon').getContext('2d');
  $('drop').classList.toggle('empty', !kit);
  $('drop').setAttribute('aria-label', kit ? `${kit.name}. Hold to toss it` : 'No character');
  ink.clearRect(0, 0, 96, 96);
  if (kit) {
    ink.lineWidth = 5;
    ink.lineJoin = 'round';
    ink.strokeStyle = '#16204f';
    kit.icon(ink);
  }
}

// A use came back: the icon jumps, with a small +1. It stays in the corner, so nothing covers the game
export const rewarded = () => restart($('drop'), 'back');
$('plus').addEventListener('animationend', () => $('drop').classList.remove('back'));

// Only tapped it
let pressedAt = 0;
$('drop').addEventListener('pointerdown', () => {
  pressedAt = performance.now();
});
$('drop').addEventListener('pointerup', () => {
  const isTap = performance.now() - pressedAt < TOSS * 700;
  if (worn && !sim.tune.cast && isTap) {
    toast('Hold it to toss it away.');
  }
});
