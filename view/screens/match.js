// Getting into a match and out of it again. With no match on, four bots play behind the menus.
import { $, CSS, app, sim } from '../base/setup.js';
import { release } from '../controls/input.js';
import { goTo, placeName, somewhere } from '../court/arena.js';
import { showEvent } from '../feel/events.js';
import { wake } from '../feel/sound.js';
import { banner, showScore } from './hud.js';
import { beginLesson, endLesson } from './lessons.js';
import { drawLobby } from './lobby.js';
import { dressAll, show } from './pages.js';
import { clearAwards, prizeText, results, showAwards } from './results.js';
import { openSheet, setCast, showOptions, syncTune } from './settings.js';

// ---------- In ----------
// A match that was cut short because the game was updated. The next one carries on from its score
let saved = null;
export const isSaved = () => !!saved;
export const keep = (match) => {
  saved = match;
};

// On your own. mode: solo, free or lesson
export function start(mode) {
  app.mode = mode;
  goTo(mode === 'lesson' ? 0 : somewhere());
  endLesson();
  openSheet(null);
  app.meId = 0;
  sim.players.forEach((player, id) => {
    player.human = id === 0;
  });
  sim.practice = mode !== 'solo';
  sim.newMatch();
  if (mode === 'lesson') {
    beginLesson();
  }
  syncTune();
  sim.events.length = 0;
  if (saved) {
    carryOn();
  }
  enter();
}
function carryOn() {
  sim.score = saved.score;
  sim.rounds = saved.rounds || [0, 0];
  sim.twists = (saved.twists || []).filter((twist) => twist.id);
  sim.load(sim.save());
  saved = null;
}

// From the menus to the match that's now in the sim, online too
export function enter() {
  wake();
  clearAwards();
  show(null);
  document.body.classList.add('playing');
  $('hud').hidden = false;
  app.playing = true;
  showScore();
  if (app.net) {
    goTo(app.net.place);
  }
  const isLesson = app.mode === 'lesson' && !app.net;
  banner(isLesson ? '' : placeName(), CSS[1], 1500, 'place');
  document.activeElement?.blur();
}

// ---------- Out ----------
export function stopPlaying() {
  app.playing = false;
  endLesson();
  document.body.classList.remove('playing');
  $('hud').hidden = true;
  release();
}

// Four bots, for something to look at behind the menus
export function playBehind() {
  stopPlaying();
  app.meId = 0;
  sim.remote = false;
  sim.practice = false;
  for (const player of sim.players) {
    player.human = false;
  }
  syncTune();
  sim.newMatch();
  sim.events.length = 0;
}

export function goHome() {
  openSheet(null);
  if (app.mode === 'free') {
    setCast(0);
    showOptions();
  }
  if (app.net) {
    app.net.leave();
    app.net = null;
  }
  clearAwards();
  playBehind();
  show('home');
  dressAll();
  if (location.hash) {
    history.replaceState(null, '', ' ');
  }
}

// ---------- The end ----------
export function onEvent(event) {
  if (event.type !== 'over') {
    if (!app.lineup) {
      showEvent(event);
    }
    return;
  }
  if (app.playing || app.net) {
    matchOver();
  } else {
    sim.newMatch();
  }
}

function matchOver() {
  const { team } = sim.players[app.meId];
  const ours = sim.rounds[team];
  const theirs = sim.rounds[1 - team];
  const isWon = ours > theirs;
  const isWatching = app.net && app.net.seat < 0;
  stopPlaying();
  results.overAt = performance.now();
  showAwards(!isWatching);
  let title = isWon ? 'You won' : 'You lost';
  if (isWatching) {
    title = sim.rounds[0] > sim.rounds[1] ? 'Blue won' : 'Yellow won';
  }
  if (app.net) {
    show('lobby');
    drawLobby(title);
    return;
  }
  sim.players[0].human = false;
  const remark = isWon ? 'Nobody saw most of that.' : 'When you see the !, get moving or hit first.';
  const score = `${Math.max(ours, theirs)} rounds to ${Math.min(ours, theirs)}.`;
  $('title').textContent = title;
  $('resultText').textContent = `${score} ${prizeText() || remark}`;
  show('result');
}
