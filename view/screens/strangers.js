// Playing with strangers: one tap, and you're in a match with whoever is around.
//
// Nobody keeps a list of matches. They're in numbered rooms, and everyone looks through those in the same order:
// take over from a bot in the first one with space, or start a match in the first one with nobody in it.
// What goes back and forth is in net.js, the same as with friends.
import { createSession } from '../../net.js';
import { afterCorrection, beforeCorrection } from '../base/motion.js';
import { $, RULES, app, sim } from '../base/setup.js';
import { wake } from '../feel/sound.js';
import { myLook } from '../players/looks.js';
import { kickOff, whyNot } from './friends.js';
import { toast } from './hud.js';
import { drawLobby } from './lobby.js';
import { enter, goHome, onEvent, playBehind, stopPlaying } from './match.js';
import { dressAll, show } from './pages.js';
import { NEXT_MATCH_IN, results } from './results.js';
import { openSheet, syncTune } from './settings.js';

// In seconds, unless it says otherwise
const LOOK_FOR = 4; // before deciding nobody's in a room. Finding someone has taken up to 2
const SEAT_WITHIN = 6; // the host should have given us a seat by then
const MISSED_THE_END = 1.5; // a match this long over, without us seeing it end, was over when we got here
const CHECK_EVERY = 200; // ms

const say = (text) => {
  $('lookingMsg').textContent = text;
};

// In a Claude artifact, messages go through Claude instead
$('exposed').hidden = !!window.claude?.use;

// ---------- Finding a match ----------
let attempt = 0; // goes up with each one, so one you gave up on can tell

$('strangers').onclick = () => {
  wake();
  lookIn(1);
};
$('lookingBack').onclick = () => {
  attempt++;
  goHome();
};

async function lookIn(room) {
  attempt++;
  const thisAttempt = attempt;
  openSheet(null);
  if (app.net) {
    app.net.leave();
    app.net = null;
    playBehind();
    dressAll(); // the names from there come off
  }
  show('looking');
  say('Looking for a match.');
  try {
    const session = await createSession({
      sim,
      code: 'open-' + room, // nobody can type this one: codes have no dashes
      hosting: false,
      isOpen: true,
      nick: () => '',
      look: myLook,
      tune: RULES,
      hooks,
    });
    const isElsewhere = $('looking').hidden; // opened a friend's link, say
    if (thisAttempt !== attempt || isElsewhere) {
      session.leave();
      return;
    }
    app.net = session;
    results.overAt = 0; // it might still be set from a match on your own
    sim.practice = false;
    syncTune();
    keepAnEyeOn(session, room);
  } catch (error) {
    console.error(error);
    if (thisAttempt === attempt) {
      say(whyNot(error));
    }
  }
}

// What net.js calls as things happen
const hooks = {
  // Called again once we have a seat
  play() {
    if (app.net?.seat >= 0) {
      results.overAt = 0;
      openSheet(null);
      app.meId = app.net.seat;
      enter();
    }
  },
  event: onEvent,
  lobby: () => drawLobby(),
  lost() {
    goHome();
    show('looking');
    say('The connection dropped. Go back and try again.');
  },
  host() {}, // nobody needs to know who's running it
  before: beforeCorrection,
  after: afterCorrection,
};

// ---------- While you're there ----------
function keepAnEyeOn(session, room) {
  let wasHost = false;
  let seatless = 0; // how long we've been without a seat, in seconds
  let over = 0; // and how long the match has been over
  let present = null; // who was here last time
  let last = performance.now();

  const timer = setInterval(() => {
    if (app.net !== session) {
      clearInterval(timer);
      return;
    }
    const now = performance.now();
    const seconds = (now - last) / 1000;
    last = now;

    if (session.waiting) {
      if (session.waitingFor() > LOOK_FOR) {
        session.becomeHost();
        present = [...session.seats];
        kickOff();
      }
      return;
    }

    seatless = session.seat < 0 ? seatless + seconds : 0;
    const isFull = session.seat < 0 && !session.seats.includes('');
    if (isFull || seatless > SEAT_WITHIN) {
      lookIn(room + 1);
      return;
    }

    // Two of us started a match here at the same time, and theirs was first
    const isHost = session.role === 'host';
    if (wasHost && !isHost) {
      toast('Found some people. You joined their match.');
      present = null;
    }
    wasHost = isHost;
    present = announce(session, present);

    over = sim.phase === 'over' ? over + seconds : 0;
    if (over) {
      betweenMatches(isHost, over);
    }
  }, CHECK_EVERY);
}

// Say who just turned up. before: who was here last time, or null if we've only just got here ourselves
function announce({ seats, names, me }, before) {
  const arrived = before ? seats.findIndex((id) => id && id !== me && !before.includes(id)) : -1;
  if (arrived >= 0 && app.playing) {
    toast(names[arrived] + ' took over from a bot.');
  }
  return [...seats];
}

// The next match starts by itself, because nobody here is in charge
function betweenMatches(isHost, seconds) {
  if (app.playing && seconds > MISSED_THE_END) {
    stopPlaying();
    results.overAt = performance.now();
    show('looking');
    say("They've just finished. The next match starts in a moment.");
  }
  if (isHost && seconds > NEXT_MATCH_IN) {
    kickOff();
    return;
  }
  drawLobby();
}
