// The menu's pages, one at a time, and what everyone's wearing behind them.
import { $, app } from '../base/setup.js';
import { chars, setTag } from '../players/characters.js';
import { myLook, present } from '../players/looks.js';
import { isLearned } from './lessons.js';
import { disperse, lineUp } from './lineup.js';
import { closePlayer, openPlayer } from './player.js';
import { results } from './results.js';

const PAGES = ['home', 'modes', 'practising', 'player', 'result', 'party', 'looking', 'lobby'];

// Show one, or none to see the game
export function show(id) {
  for (const page of PAGES) {
    $(page).hidden = page !== id;
  }
  $('menu').hidden = !id;
  $('menu').scrollTop = 0;
  document.body.classList.toggle('picking', id === 'player');
  showLineUp(id);
  if (id === 'player') {
    openPlayer();
  } else {
    closePlayer();
  }
  if (id === 'practising') {
    $('learnNote').textContent = isLearned() ? 'Done. Do it again if you like' : 'Run, kick, fight, dodge';
  }
}

export function openModes(title = 'Play') {
  $('modesTitle').textContent = title;
  show('modes');
}

// After a match, everyone stands above the result, or above the lobby online
function showLineUp(id) {
  const isLinedUp = !!results.ended && (id === 'result' || id === 'lobby');
  document.body.classList.toggle('booked', isLinedUp);
  if (isLinedUp) {
    lineUp(results.ended);
  } else if (app.lineup) {
    disperse();
    dressAll();
  }
}

// Everyone back in what they came in. The player screen dresses you itself
export function dressAll() {
  chars.forEach((char, seat) => {
    const isTaken = app.net?.seats[seat];
    const isMe = seat === (app.net ? app.net.seat : 0);
    setTag(char, isTaken && !isMe ? app.net.names[seat] || 'Player' : '');
    if (app.preview && seat === app.meId) {
      return;
    }
    if (isMe) {
      present(char, myLook());
    } else {
      present(char, isTaken ? app.net.looks[seat] : '');
    }
  });
}
