// Your player: name, skin, hair and hat, with them standing there while you choose. Saved in this browser and
// used everywhere.
import { $, app, store } from '../base/setup.js';
import { SKINS, STYLES, TINTS, restyle } from '../players/body.js';
import { chars } from '../players/characters.js';
import { LOOKS, dress, face, owns, saveFace, wear, worn } from '../players/looks.js';

const me = () => chars[app.meId];
// Told whenever your name or looks change
let changed = () => {};
export const onChange = (listener) => {
  changed = listener;
};

// ---------- Your name ----------
export const nick = () => (store.get('fcs-nick') || '').trim().slice(0, 12) || 'Player';

const nameBoxes = [$('myName'), $('nick')]; // here and in the lobby: the same name
for (const box of nameBoxes) {
  box.value = store.get('fcs-nick') || '';
  box.addEventListener('input', () => {
    store.set('fcs-nick', box.value);
    for (const other of nameBoxes) {
      if (other !== box) {
        other.value = box.value;
      }
    }
    changed();
  });
}

// ---------- Opening and closing ----------
let trying = ''; // the hat on show, which might be one you haven't won yet

export function openPlayer() {
  trying = worn();
  app.preview = true;
  draw();
}
export function closePlayer() {
  if (!app.preview) {
    return;
  }
  app.preview = false;
  trying = worn();
  dress(me(), trying);
}

function draw() {
  const { skin, hair, tint } = face();
  const hat = LOOKS[trying];
  drawChosen('skins', skin);
  drawChosen('tints', tint);
  $('hairName').textContent = STYLES[HAIR[hair]].name;
  $('hatName').textContent = hat ? hat.name : 'No hat';
  $('hatNote').textContent = hatNote(hat);
  restyle(me(), face());
  dress(me(), trying);
  changed();
}
function hatNote(hat) {
  if (!hat) {
    return '';
  }
  if (!owns(trying)) {
    return `Locked. Win it: ${hat.award.title.toLowerCase()}`;
  }
  return hat.hair ? '' : 'Covers your hair';
}

// ---------- Skin and hair colour ----------
const toCss = (color) => '#' + color.toString(16).padStart(6, '0');
addSwatches('skins', SKINS, 'Skin', (skin) => change({ skin }));
addSwatches('tints', TINTS, 'Hair colour', (tint) => change({ tint }));

function addSwatches(row, colors, label, choose) {
  const swatches = colors.map((color, i) => {
    const button = document.createElement('button');
    button.dataset.tone = toCss(color);
    button.setAttribute('aria-label', `${label} ${i + 1}`);
    button.onclick = () => choose(i);
    return button;
  });
  $(row).append(...swatches);
}
function drawChosen(row, chosen) {
  [...$(row).children].forEach((button, i) => {
    button.classList.toggle('on', i === chosen);
    button.setAttribute('aria-pressed', i === chosen);
  });
}

// Any of skin, hair and tint
function change(parts) {
  saveFace({ ...face(), ...parts });
  draw();
}

// ---------- Hair and hats, one at a time ----------
const HAIR = Object.keys(STYLES);
// by: 1 for the next one, -1 for the one before. Goes round at the ends
const stepIn = (list, from, by) => (from + by + list.length) % list.length;

function stepHair(by) {
  uncoverHair();
  change({ hair: stepIn(HAIR, face().hair, by) });
}
function stepHat(by) {
  const hats = ['', ...Object.keys(LOOKS).filter((id) => !LOOKS[id].secret || owns(id))];
  tryOn(hats[stepIn(hats, hats.indexOf(trying), by)]);
  draw();
}
$('hairBack').onclick = () => stepHair(-1);
$('hairNext').onclick = () => stepHair(1);
$('hatBack').onclick = () => stepHat(-1);
$('hatNext').onclick = () => stepHat(1);

// Only the ones you've won are kept
function tryOn(id) {
  trying = id;
  if (!id || owns(id)) {
    wear(id);
  }
}
// Take the hat off, or you couldn't see what you're choosing
function uncoverHair() {
  if (trying && !LOOKS[trying].hair) {
    tryOn('');
  }
}

$('shuffle').onclick = () => {
  const anyOf = (list) => Math.floor(Math.random() * list.length);
  uncoverHair();
  change({ skin: anyOf(SKINS), hair: anyOf(HAIR), tint: anyOf(TINTS) });
};
