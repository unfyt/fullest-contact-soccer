// The sheets that cover the game: pause (just settings when you aren't playing), how to play, and the dev menu
// inside pause. Also everything you can change on them.
import { DEFAULTS } from '../../sim.js';
import { ITEM_IDS } from '../../sim/items.js';
import { $, RULES, app, sim, store, tune } from '../base/setup.js';
import { release } from '../controls/input.js';
import { wake } from '../feel/sound.js';
import { KIT } from '../players/items.js';

// ---------- The sheets ----------
const SHEETS = ['pause', 'moves', 'tune'];
const isSheetOpen = () => SHEETS.some((id) => !$(id).hidden);

// Show one, or none at all
export function openSheet(id) {
  for (const sheet of SHEETS) {
    $(sheet).hidden = sheet !== id;
  }
  const { net, playing } = app;
  const isGuest = net?.role === 'guest';
  app.paused = !!id && !net;
  document.body.classList.toggle('guest', isGuest);
  $('pauseTitle').textContent = playing ? 'Paused' : 'Settings';
  $('pauseNote').hidden = !(playing && net);
  $('resume').textContent = playing ? 'Resume' : 'Done';
  $('leaving').hidden = !playing;
  $('restart').hidden = isGuest || !!net?.isOpen;
  $('asRow').hidden = !playing || app.mode !== 'free';
  for (const button of document.querySelectorAll('.shut')) {
    button.textContent = playing ? 'Back to game' : 'Close';
  }
  release();
}

$('pauseBtn').onclick = () => openSheet('pause');
$('movesBtn').onclick = () => openSheet('moves');
$('dev').onclick = () => openSheet('tune');
$('tuneBack').onclick = () => openSheet('pause');
$('resume').onclick = () => openSheet(null);
for (const button of document.querySelectorAll('.shut')) {
  button.onclick = () => openSheet(null);
}

addEventListener('keydown', (event) => {
  if (event.code !== 'Escape' || event.repeat) {
    return;
  }
  if (isSheetOpen()) {
    const isInDevMenu = !$('tune').hidden;
    openSheet(isInDevMenu ? 'pause' : null);
  } else if (app.playing) {
    openSheet('pause');
  }
});

// ---------- The dev menu's sliders ----------
const DEFS = [
  { name: 'speed', label: 'Run speed', min: 5, max: 13, step: 0.5 },
  { name: 'sprint', label: 'Sprint boost', min: 1.1, max: 2.2, step: 0.05 },
  { name: 'stamina', label: 'Sprint seconds', min: 1, max: 6, step: 0.2 },
  { name: 'shove', label: 'Hit power', min: 6, max: 30, step: 1 },
  { name: 'down', label: 'Time on the floor', min: 0.4, max: 3, step: 0.1 },
  { name: 'sway', label: 'Crosshair speed', min: 0.4, max: 2, step: 0.1 },
  { name: 'shake', label: 'Camera shake', min: 0, max: 2, step: 0.1 },
  { name: 'bots', label: 'Bot skill', min: 0.4, max: 2, step: 0.1 },
  { name: 'crowd', label: 'Crowd joins in', min: 0, max: 10, step: 0.5 },
];
const slider = ({ name, label, min, max, step }) =>
  `<label for="t-${name}">${label}<output id="o-${name}"></output>` +
  `<input type="range" id="t-${name}" min="${min}" max="${max}" step="${step}"></label>`;
$('sliders').innerHTML = DEFS.map(slider).join('');

for (const { name } of DEFS) {
  $('t-' + name).addEventListener('input', (event) => {
    tune[name] = +event.target.value;
    syncTune();
    showSliders();
    saveTune();
  });
}
$('reset').onclick = () => {
  setCast(0);
  Object.assign(tune, DEFAULTS, { shake: 1 });
  syncTune();
  showSliders();
  showOptions();
  saveTune();
};

function showSliders() {
  for (const { name } of DEFS) {
    $('t-' + name).value = tune[name];
    $('o-' + name).textContent = +(+tune[name]).toFixed(2);
  }
}
const saveTune = () => store.set('fcs-tune2', tune);

// Your settings, put into the match. A guest plays by the host's, and with strangers everyone plays by the
// usual ones
export function syncTune() {
  const { net } = app;
  if (net?.isOpen || net?.role !== 'guest') {
    const settings = net?.isOpen ? DEFAULTS : tune;
    for (const name of RULES) {
      sim.tune[name] = settings[name];
    }
  }
  if (app.lesson) {
    Object.assign(sim.tune, { cast: 0, freeze: 0 });
  }
}

// ---------- The buttons that switch something ----------
const onOff = (isOn) => (isOn ? 'On' : 'Off');
export function showOptions() {
  const character = tune.cast ? KIT[ITEM_IDS[tune.cast - 1]].name : 'From bubbles';
  $('snd').textContent = onOff(!app.muted);
  $('view').textContent = app.view === 'side' ? 'Side on' : 'Top down';
  $('flash').textContent = onOff(app.flash);
  $('fpsBtn').textContent = onOff(app.fps);
  $('power').textContent = onOff(app.power);
  $('freeze').textContent = onOff(tune.freeze);
  $('cast').textContent = character;
  $('as').textContent = character;
}

const SAVED_AS = {
  muted: 'fcs-mute',
  flash: 'fcs-flash',
  fps: 'fcs-fps',
  power: 'fcs-power',
  view: 'fcs-view',
};
// Change one of the settings in app, and remember it
function choose(name, value) {
  app[name] = value;
  store.set(SAVED_AS[name], value);
}

$('snd').onclick = () => {
  choose('muted', !app.muted);
  wake();
  showOptions();
};
$('flash').onclick = () => {
  choose('flash', !app.flash);
  showOptions();
};
$('fpsBtn').onclick = () => {
  choose('fps', !app.fps);
  showOptions();
};
$('power').onclick = () => {
  choose('power', !app.power);
  showOptions();
};
$('view').onclick = () => {
  choose('view', app.view === 'side' ? 'top' : 'side');
  showOptions();
};
$('freeze').onclick = () => {
  tune.freeze = tune.freeze ? 0 : 1;
  syncTune();
  showOptions();
};

// Be one character for as long as you like. Online, the host sets it for everyone
function nextCast() {
  setCast((tune.cast + 1) % (ITEM_IDS.length + 1));
  showOptions();
}
$('cast').onclick = nextCast;
$('as').onclick = nextCast;

// 0 is nobody in particular, then the characters in order
export function setCast(number) {
  if (tune.cast && !number) {
    for (const player of sim.players) {
      if (player.human) {
        player.item = null;
        player.ammo = 0;
      }
    }
  }
  tune.cast = number;
  syncTune();
}

showSliders();
showOptions();
