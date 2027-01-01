// Playing with friends: starting a match, joining one, and what the lobby's buttons do. What goes back and
// forth between you is in net.js.
import { cleanCode, createSession, newCode } from '../../net.js';
import { afterCorrection, beforeCorrection } from '../base/motion.js';
import { $, RULES, app, sim } from '../base/setup.js';
import { goTo, somewhere } from '../court/arena.js';
import { wake } from '../feel/sound.js';
import { myLook } from '../players/looks.js';
import { toast } from './hud.js';
import { drawLobby } from './lobby.js';
import { enter, goHome, onEvent, stopPlaying } from './match.js';
import { openModes, show } from './pages.js';
import { nick, onChange } from './player.js';
import { results } from './results.js';
import { openSheet, syncTune } from './settings.js';

// Where a link to your match points
const PAGE = window.claude?.use
  ? 'https://claude.ai/artifact/3kpDFX8Vxhr5saXdVuWeDu'
  : location.origin + location.pathname;

const say = (text) => {
  $('partyMsg').textContent = text;
};
const allowConnecting = (isAllowed) => {
  $('make').disabled = !isAllowed;
  $('join').disabled = !isAllowed;
};

// ---------- Connecting ----------
let attempt = 0; // goes up with each one, so one you gave up on can tell

export async function connect(code, hosting) {
  wake();
  attempt++;
  const thisAttempt = attempt;
  show('party');
  say(hosting ? 'Setting up your match.' : 'Looking for match ' + code + '.');
  allowConnecting(false);
  try {
    const session = await createSession({ sim, code, hosting, nick, look: myLook, tune: RULES, hooks });
    if (thisAttempt !== attempt) {
      session.leave();
      return;
    }
    openLobby(session, code);
  } catch (error) {
    console.error(error);
    if (thisAttempt === attempt) {
      say(whyNot(error));
    }
  } finally {
    allowConnecting(true);
  }
}
export const whyNot = (error) =>
  error.message === 'no-room'
    ? "Can't connect here. You need to be signed in to Claude and invited to this page."
    : "Couldn't connect. Check your internet and try again.";

function openLobby(session, code) {
  app.net = session;
  results.overAt = 0; // it might still be set from a match on your own
  sim.practice = false;
  syncTune();
  try {
    history.replaceState(null, '', '#play-' + code);
  } catch {}
  show('lobby');
  drawLobby();
}

// What net.js calls as things happen
const hooks = {
  play() {
    results.overAt = 0;
    openSheet(null);
    joinIn();
  },
  event: onEvent,
  lobby: () => drawLobby(),
  lost() {
    goHome();
    show('party');
    say('The connection dropped. Try joining again.');
  },
  // You're the host now
  host() {
    if (app.playing) {
      toast("The host left. You're running the match now.");
    }
  },
  before: beforeCorrection,
  after: afterCorrection,
};

// Into the match that's on: playing if you have a seat, watching if not
function joinIn() {
  if (app.net.seat >= 0) {
    app.meId = app.net.seat;
    enter();
    return;
  }
  app.meId = 0;
  goTo(app.net.place);
  show(null);
  stopPlaying();
  toast('This match is full, so you are watching.');
}

// The host started another match while you were on the result screen
export function checkRematch() {
  const { overAt } = results;
  if (!app.net || app.net.st !== 'play' || !overAt || sim.phase === 'over') {
    return;
  }
  if (performance.now() - overAt > 400) {
    results.overAt = 0;
    joinIn();
  }
}

// ---------- Starting or joining ----------
$('friends').onclick = () => {
  show('party');
  say('One person starts a match, and everyone else joins with the link or code.');
};
$('make').onclick = () => connect(newCode(), true);
$('join').onclick = () => {
  const code = cleanCode($('code').value);
  if (code.length < 4) {
    say('Codes are four letters or numbers.');
    return;
  }
  connect(code, false);
};
$('code').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    $('join').click();
  }
});
$('partyBack').onclick = () => {
  attempt++;
  allowConnecting(true);
  openModes();
};

// The code in the address, if someone sent you a link
export const invited = () => /^#play-[a-z0-9]{4,8}$/.test(location.hash) && cleanCode(location.hash);
addEventListener('hashchange', () => {
  const code = invited();
  if (!code || code === app.net?.code) {
    return;
  }
  if (app.net) {
    goHome();
  }
  connect(code, false);
});

// ---------- In the lobby ----------
$('seats').onclick = (event) => {
  const button = event.target.closest('button');
  if (button && app.net) {
    app.net.pick(+button.dataset.i);
  }
};
// Your name or looks changed
onChange(() => {
  if (app.net) {
    drawLobby();
  }
});

// Only the host can
export function kickOff() {
  if (app.net?.role !== 'host') {
    return;
  }
  syncTune();
  results.overAt = 0;
  app.net.start(somewhere());
  app.meId = Math.max(0, app.net.seat);
  enter();
}
$('startNet').onclick = kickOff;

$('copy').onclick = async () => {
  const link = PAGE + '#play-' + app.net.code;
  try {
    await navigator.clipboard.writeText(link);
    $('copy').textContent = 'Copied';
  } catch {
    // Then show it, to copy by hand
    $('copy').textContent = link;
  }
  setTimeout(() => {
    $('copy').textContent = 'Copy link';
  }, 2500);
};
$('leave').onclick = goHome;
