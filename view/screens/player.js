// Your player: name, skin, hair and hat, with them standing there while you choose. Saved in this browser and
// used everywhere.
import { $, app, store } from '../base/setup.js';
import { SKINS, STYLES, TINTS, restyle } from '../players/body.js';
import { chars } from '../players/characters.js';
import { LOOKS, dress, face, owns, saveFace, wear, worn } from '../players/looks.js';

const NAMES = Object.keys(STYLES);
const HATS = () => ['', ...Object.keys(LOOKS).filter((id) => !LOOKS[id].secret || owns(id))];
export const nick = () => (store.get('fcs-nick') || '').trim().slice(0, 12) || 'Player';
const boxes = [$('myName'), $('nick')]; // here and in the lobby: the same name
let changed = () => {};
export const onChange = (fn) => {
  changed = fn;
};
for (const b of boxes) {
  b.value = store.get('fcs-nick') || '';
  b.addEventListener('input', () => {
    store.set('fcs-nick', b.value);
    for (const o of boxes) {
      if (o !== b) {
        o.value = b.value;
      }
    }
    changed();
  });
}

const css = (c) => '#' + c.toString(16).padStart(6, '0');
const swatches = (id, colors, key) => {
  $(id).append(
    ...colors.map((c, i) => {
      const b = document.createElement('button');
      b.dataset.tone = css(c);
      b.setAttribute('aria-label', `${key === 'skin' ? 'Skin' : 'Hair colour'} ${i + 1}`);
      b.onclick = () => set({ [key]: i });
      return b;
    }),
  );
};
swatches('skins', SKINS, 'skin');
swatches('tints', TINTS, 'tint');
let trying = ''; // the hat on show, which might be one you haven't won yet
const me = () => chars[app.meId];
function set(change) {
  saveFace({ ...face(), ...change });
  draw();
}
function draw() {
  const f = face();
  const hat = LOOKS[trying];
  const got = !trying || owns(trying);
  for (const [id, n] of [
    ['skins', f.skin],
    ['tints', f.tint],
  ]) {
    [...$(id).children].forEach((b, i) => {
      b.classList.toggle('on', i === n);
      b.setAttribute('aria-pressed', i === n);
    });
  }
  $('hairName').textContent = STYLES[NAMES[f.hair]].name;
  $('hatName').textContent = hat ? hat.name : 'No hat';
  $('hatNote').textContent = !got
    ? `Locked. Win it: ${hat.award.title.toLowerCase()}`
    : hat && !hat.hair
      ? 'Covers your hair'
      : '';
  restyle(me(), f);
  dress(me(), trying);
  changed();
}
const step = (id, by, fn) => {
  $(id).onclick = () => fn(by);
};
// take the hat off, or you couldn't see it
const hair = (by) => {
  if (trying && !LOOKS[trying].hair) {
    wearIt('');
  }
  set({ hair: (face().hair + by + NAMES.length) % NAMES.length });
};
const wearIt = (id) => {
  trying = id;
  if (!id || owns(id)) {
    wear(id);
  }
};
const hats = (by) => {
  const all = HATS();
  wearIt(all[(all.indexOf(trying) + by + all.length) % all.length]);
  draw();
};
step('hairBack', -1, hair);
step('hairNext', 1, hair);
step('hatBack', -1, hats);
step('hatNext', 1, hats);
$('shuffle').onclick = () => {
  const any = (n) => (Math.random() * n) | 0;
  if (trying && !LOOKS[trying].hair) {
    wearIt('');
  }
  set({ skin: any(SKINS.length), hair: any(NAMES.length), tint: any(TINTS.length) });
};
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
