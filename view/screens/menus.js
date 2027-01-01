// What the menu's buttons do, and opening the menu once everything has loaded. Start here for the menus:
//
// - pages.js: showing one page at a time
// - match.js: getting into a match and out of it again
// - friends.js, lobby.js: playing online
// - strangers.js: playing online with whoever is around
// - settings.js, help.js: the sheets that cover the game
// - player.js: choosing how you look
import { $, app, go, sim } from '../base/setup.js';
import { caught } from '../players/looks.js';
import { connect, invited, kickOff } from './friends.js';
import './help.js';
import { toast } from './hud.js';
import { isLearned, onFinish } from './lessons.js';
import { drawLobby } from './lobby.js';
import { goHome, isSaved, keep, playBehind, start } from './match.js';
import { openModes, show } from './pages.js';
import { drawPage } from './paper.js';
import { openSheet } from './settings.js';
import './strangers.js';

// ---------- Playing ----------
go.onclick = () => {
  if (isSaved()) {
    start('solo');
  } else {
    openModes();
  }
};
$('solo').onclick = () => start('solo');
$('again').onclick = () => start('solo');
$('practice').onclick = () => show('practising');
$('learn').onclick = () => start('lesson');
$('free').onclick = () => start('free');

// The tutorial is over. isDone: false if you skipped to the end
onFinish((isDone) => {
  playBehind();
  if (isDone) {
    openModes('Good. Go hurt someone.');
  } else {
    show('practising');
  }
});

$('restart').onclick = () => {
  if (!app.net) {
    start(app.mode);
  } else if (app.net.role === 'host') {
    openSheet(null);
    kickOff();
  }
};
$('quit').onclick = goHome;
for (const button of document.querySelectorAll('.home')) {
  button.onclick = goHome;
}

// ---------- Your player ----------
let cameFrom = 'home';
const openPlayerFrom = (page) => {
  cameFrom = page;
  if (app.net) {
    app.meId = Math.max(0, app.net.seat);
  }
  show('player');
};
$('me').onclick = () => openPlayerFrom('home');
$('lobbyMe').onclick = () => openPlayerFrom('lobby');
$('meDone').onclick = () => {
  show(cameFrom);
  if (app.net) {
    drawLobby();
  }
};

// ---------- Keeping the score if the page updates mid-match, inside a Claude artifact ----------
const hot = window.claude?.hot;
const toKeep = () => {
  const isWorthKeeping = app.playing && !app.net && !sim.practice;
  return isWorthKeeping ? { score: sim.score, rounds: sim.rounds, twists: sim.twists } : {};
};
const offerToCarryOn = (match) => {
  const hasScore = match?.score && Math.max(...match.score, ...(match.rounds || [])) > 0;
  if (hasScore) {
    keep(match);
    $('blurb').textContent = `The game was updated. You were at ${match.score[0]} to ${match.score[1]}.`;
    go.textContent = 'Keep playing';
  }
};
try {
  hot?.snapshot?.(toKeep);
  if (hot?.ready) {
    hot.ready(offerToCarryOn);
  } else {
    offerToCarryOn(hot?.data);
  }
} catch {}

// ---------- Everything has loaded ----------
export function openMenu() {
  drawPage();
  if (!isSaved() && isLearned()) {
    $('blurb').hidden = true;
  }
  for (const button of document.querySelectorAll('#home button')) {
    button.disabled = false;
  }
  window.loading.done();
  if (caught) {
    toast('Nice try, hackerman. Check your hats.');
  }
  if (invited()) {
    connect(invited(), false);
  }
}
