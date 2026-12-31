// Every screen you tap through: home, practice, help, pause, the dev menu, the online lobby and results. Also
// starts and ends matches. Choosing how you look is in player.js, and the tutorial card in lessons.js.
import { DEFAULTS } from '../../sim.js';
import { cleanCode, createSession, newCode } from '../../net.js';
import { $, CSS, RULES, app, go, sim, store, tune } from '../base/setup.js';
import { ITEM_IDS } from '../../sim/items.js';
import { KIT } from '../players/items.js';
import { chars, setTag } from '../players/characters.js';
import { LOOKS, awards, caught, myLook, present, win } from '../players/looks.js';
import { disperse, lineUp } from './lineup.js';
import { goTo, placeName, somewhere } from '../court/arena.js';
import { drawPage } from './paper.js';
import { beginLesson, endLesson, isLearned, onFinish } from './lessons.js';
import { closePlayer, nick, onChange, openPlayer } from './player.js';
import { afterCorrection, beforeCorrection } from '../base/motion.js';
import { banner, showScore, toast } from './hud.js';
import { release } from '../controls/input.js';
import { showEvent } from '../feel/events.js';
import { wake } from '../feel/sound.js';

const DEFS = [
  ['speed', 'Run speed', 5, 13, 0.5],
  ['sprint', 'Sprint boost', 1.1, 2.2, 0.05],
  ['stamina', 'Sprint seconds', 1, 6, 0.2],
  ['shove', 'Hit power', 6, 30, 1],
  ['down', 'Time on the floor', 0.4, 3, 0.1],
  ['sway', 'Crosshair speed', 0.4, 2, 0.1],
  ['shake', 'Camera shake', 0, 2, 0.1],
  ['bots', 'Bot skill', 0.4, 2, 0.1],
  ['crowd', 'Crowd joins in', 0, 10, 0.5],
];
$('sliders').innerHTML = DEFS.map(
  ([k, n, a, b, s]) =>
    `<label for="t-${k}">${n}<output id="o-${k}"></output><input type="range" id="t-${k}" min="${a}" max="${b}" step="${s}"></label>`,
).join('');
const syncTune = () => {
  if (app.net?.role !== 'guest') {
    for (const k of RULES) {
      sim.tune[k] = tune[k];
    }
  }
  if (app.lesson) {
    Object.assign(sim.tune, { cast: 0, freeze: 0 });
  }
};
const showTune = () =>
  DEFS.forEach(([k]) => {
    $('t-' + k).value = tune[k];
    $('o-' + k).textContent = +(+tune[k]).toFixed(2);
  });
DEFS.forEach(([k]) =>
  $('t-' + k).addEventListener('input', (e) => {
    tune[k] = +e.target.value;
    syncTune();
    showTune();
    store.set('fcs-tune2', tune);
  }),
);
showTune();
$('reset').onclick = () => {
  setCast(0);
  Object.assign(tune, DEFAULTS, { shake: 1 });
  syncTune();
  showTune();
  showOpts();
  store.set('fcs-tune2', tune);
};
// Sheets cover the game: pause (just settings when you aren't playing), help, and the dev menu inside pause
const SHEETS = ['pause', 'moves', 'tune'];
const sheetOpen = () => SHEETS.some((k) => !$(k).hidden);
function sheet(id) {
  for (const k of SHEETS) {
    $(k).hidden = k !== id;
  }
  const { net, playing } = app;
  const guest = net?.role === 'guest';
  app.paused = !!id && !net;
  document.body.classList.toggle('guest', guest);
  $('pauseTitle').textContent = playing ? 'Paused' : 'Settings';
  $('pauseNote').hidden = !(playing && net);
  $('resume').textContent = playing ? 'Resume' : 'Done';
  $('leaving').hidden = !playing;
  $('restart').hidden = guest;
  $('asRow').hidden = !playing || mode !== 'free';
  for (const b of document.querySelectorAll('.shut')) {
    b.textContent = playing ? 'Back to game' : 'Close';
  }
  release();
}
$('pauseBtn').onclick = () => sheet('pause');
$('movesBtn').onclick = () => sheet('moves');
$('dev').onclick = () => sheet('tune');
$('tuneBack').onclick = () => sheet('pause');
$('resume').onclick = () => sheet(null);
for (const b of document.querySelectorAll('.shut')) {
  b.onclick = () => sheet(null);
}
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || e.repeat) {
    return;
  }
  if (sheetOpen()) {
    sheet($('tune').hidden ? null : 'pause');
  } else if (app.playing) {
    sheet('pause');
  }
});
const showOpts = () => {
  $('snd').textContent = app.muted ? 'Off' : 'On';
  $('view').textContent = app.view === 'side' ? 'Side on' : 'Top down';
  $('flash').textContent = app.flash ? 'On' : 'Off';
  $('fpsBtn').textContent = app.fps ? 'On' : 'Off';
  $('power').textContent = app.power ? 'On' : 'Off';
  $('freeze').textContent = tune.freeze ? 'On' : 'Off';
  $('cast').textContent = $('as').textContent = tune.cast
    ? KIT[ITEM_IDS[tune.cast - 1]].name
    : 'From bubbles';
};
showOpts();
$('snd').onclick = () => {
  app.muted = !app.muted;
  store.set('fcs-mute', app.muted);
  wake();
  showOpts();
};
$('flash').onclick = () => {
  app.flash = !app.flash;
  store.set('fcs-flash', app.flash);
  showOpts();
};
$('fpsBtn').onclick = () => {
  app.fps = !app.fps;
  store.set('fcs-fps', app.fps);
  showOpts();
};
$('power').onclick = () => {
  app.power = !app.power;
  store.set('fcs-power', app.power);
  showOpts();
};
$('freeze').onclick = () => {
  tune.freeze = tune.freeze ? 0 : 1;
  syncTune();
  showOpts();
};
// Be one character for as long as you like. Online, the host sets it for everyone.
$('cast').onclick = $('as').onclick = () => {
  setCast((tune.cast + 1) % (ITEM_IDS.length + 1));
  showOpts();
};
function setCast(n) {
  if (tune.cast && !n) {
    for (const p of sim.players) {
      if (p.human) {
        p.item = null;
        p.ammo = 0;
      }
    }
  }
  tune.cast = n;
  syncTune();
}
$('view').onclick = () => {
  app.view = app.view === 'side' ? 'top' : 'side';
  store.set('fcs-view', app.view);
  showOpts();
};
const GUIDE = [
  ['Standing', 'Stick at rest', 'Punch. Characters change this one.'],
  ['Jogging', 'Stick anywhere in the circle', 'Punch. Characters change this one too.'],
  [
    'Sprinting',
    'Push past the rim until it clicks, or hold Shift',
    "Flying tackle. Near a loose ball, it's a diving header. Each character ends it their own way. Everyone sees you crouch first, and if you hit nothing you land on your face.",
  ],
  [
    'With the ball',
    'Any speed',
    "Barge. Drop a shoulder, flatten whoever's in front of you and keep the ball. It takes some breath, and if they dodge you'll stumble and lose it. Characters have their own move here.",
  ],
];
const HITS = [
  ['Head', 'Straight knockout, whatever health they had'],
  ['Body', 'Sent flying, ball pops loose'],
  ['Leg', 'Faceplant, then a limp and no sprinting for five seconds'],
];
$('list').innerHTML =
  '<section><p>The fist is Fire, the ball is Kick. The word under the fist is what it does right now. To move, put your thumb anywhere on the left.</p></section>' +
  "<section><h3>Kicking</h3><p>Flick the ball button and the ball goes that way, whichever way you're running. Flick gently for a soft touch, harder for a shot. Close to your teammate or the goal is close enough. Hold it to charge, drag to aim, and let go. When the arrow turns red it's a cannon, and it flattens anyone in its way. Charging slows you down. A tap kicks the way you're facing. On a keyboard, hold J, aim with the movement keys and let go.</p></section>" +
  GUIDE.map(
    ([h, w, f]) => `<section><h3>${h}</h3><p>${w}</p><dl><dt>Fire</dt><dd>${f}</dd></dl></section>`,
  ).join('') +
  "<section><h3>Question marks</h3><p>Run into a bubble to draw a character. Blue ones hold the common ones. Gold ones might hold a rare one, but nothing is promised. Get floored while the reel spins and the bubble is anyone's again. Get floored as a character and you drop it. The number is how many uses are left, and every kickoff takes one. Your character shows in the corner by the buttons. Don't want it? Hold that icon, or L, and you toss it over your shoulder for someone else.</p></section>" +
  Object.values(KIT)
    .map((k) => `<section><h3>${k.help[0]}</h3><p>${k.help[1]}</p></section>`)
    .join('') +
  `<section><h3>Punch, punch, haymaker</h3><p>Land a punch and tap again for the next. The first two stagger, the third floors them. Swing at nothing and you slow down and lose some breath. Miss three times in a row and you fall over.</p></section><section><h3>Dodge</h3><p>Flick anywhere with your other thumb, except the ball button, and you dodge the way you flick. Keep hold of the stick and you carry on running after. On a keyboard, tap a direction twice. Standing it's a hop, jogging it's a quick step, sprinting it's a roll. Hits go straight through you for a moment. It costs breath, and with the ball it costs most of it, so you get one good one. Too tired, and nothing happens. With the ball floating, on a rope or under a hat, a flick throws that instead.</p></section><section><h3>Health</h3><p>Every hit takes some. Run out and you're down for a long time, then back at full. On the floor, mash the buttons: it gets you up a little sooner. Stay out of trouble for three seconds and it starts to heal.</p></section><section><h3>Celebrating</h3><p>Your team scored? Tap Fire. You can't be sure what you'll get, and if your teammate is close they're in it too. The other team can still tackle you.</p></section><section><h3>The crowd</h3><p>About once a round, somebody joins in. Watch for the shadow. Run over a banana peel and you slip, but hop it or punch it at someone and it's their problem. Jog through a spilled drink and you skid. Sprint through it and you fall over. If a dog takes the ball, run into it to get the ball back. It can't steal from you in the middle of a dodge.</p></section><section><h3>Chasing</h3><p>Running with the ball is a little slower. Get left behind and you run a bit faster until you've nearly caught them.</p></section><section><h3>House rules</h3><p>First to three goals takes the round. Whoever lost it gets even: they pick a curse for the winners, or a perk for themselves, and it stays all night. At two rounds each, the last round adds one more rule for everybody. First to three rounds wins.</p></section><section><h3>Where the cowboy shoots you</h3><dl>${HITS.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></section><section><h3>Sprinting costs you</h3><p>The ring at your feet is your breath. Empty it and you can't sprint again until you ease off and get some back. Tackles use it too. You also turn wide, your touches run loose enough to steal, and hits land harder. Without the ball, tap Kick to call for a pass.</p></section><br>`;
// mode: what Restart starts again. solo, free or lesson
let resume = null;
let mode = 'solo';
const PAGES = ['home', 'modes', 'practising', 'player', 'result', 'party', 'lobby'];
function show(id) {
  for (const k of PAGES) {
    $(k).hidden = k !== id;
  }
  $('menu').hidden = !id;
  $('menu').scrollTop = 0;
  document.body.classList.toggle('picking', id === 'player');
  const booked = ended && (id === 'result' || id === 'lobby');
  document.body.classList.toggle('booked', !!booked);
  if (booked) {
    lineUp(ended);
  } else if (app.lineup) {
    disperse();
    dressAll();
  }
  if (id === 'player') {
    openPlayer();
  } else {
    closePlayer();
  }
  if (id === 'practising') {
    $('learnNote').textContent = isLearned() ? 'Done. Do it again if you like' : 'Run, kick, fight, dodge';
  }
}
function enter() {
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
  banner(mode === 'lesson' && !app.net ? '' : placeName(), CSS[1], 1500, 'place');
  document.activeElement?.blur();
}
function start(what) {
  mode = what;
  goTo(what === 'lesson' ? 0 : somewhere());
  endLesson();
  sheet(null);
  app.meId = 0;
  sim.players.forEach((p, i) => {
    p.human = i === 0;
  });
  sim.practice = what !== 'solo';
  sim.newMatch();
  if (what === 'lesson') {
    beginLesson();
  }
  syncTune();
  sim.events.length = 0;
  if (resume) {
    sim.score = resume.score;
    sim.rounds = resume.rounds || [0, 0];
    sim.twists = (resume.twists || []).filter((t) => t.id);
    sim.load(sim.save());
    resume = null;
  }
  enter();
}
function idle() {
  app.playing = false;
  endLesson();
  document.body.classList.remove('playing');
  $('hud').hidden = true;
  release();
}
function attract() {
  idle();
  app.meId = 0;
  sim.remote = sim.practice = false;
  for (const p of sim.players) {
    p.human = false;
  }
  syncTune();
  sim.newMatch();
  sim.events.length = 0;
}
// ended: who gets lined up for what
let overAt = 0;
let ended = null;
const nameOf = (i) =>
  i === app.meId && (!app.net || app.net.seat >= 0)
    ? 'You'
    : app.net?.names[i] || (sim.players[i].team ? 'Yellow bot' : 'Blue bot');
// you first, and no long lists
function nameThem(who) {
  const names = [...who].sort((a, b) => (b === app.meId) - (a === app.meId)).map(nameOf);
  return names.length < 3 ? names.join(' and ') : `${names[0]} and ${names.length - 1} others`;
}
// text only: names come from other people
const put = (tag, text, parent) => {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
};
function showAwards(played) {
  const list = awards();
  const fresh = played ? list.filter((a) => a.who.includes(app.meId) && win(a.id)) : [];
  ended = {
    list,
    fresh,
    names: sim.players.map((p, i) => nameOf(i)),
    winner: sim.rounds[0] > sim.rounds[1] ? 0 : 1,
  };
  for (const box of document.querySelectorAll('.awards')) {
    box.textContent = '';
    for (const a of list) {
      const row = put('div', '', box);
      put('b', a.title, row);
      put('span', `${nameThem(a.who)}: ${a.count}`, row);
      if (fresh.includes(a)) {
        row.className = 'new';
        put('em', 'New look: ' + LOOKS[a.id].name, row);
      }
    }
  }
}
const clearAwards = () => {
  ended = null;
  for (const box of document.querySelectorAll('.awards')) {
    box.textContent = '';
  }
};
const prize = () =>
  ended?.fresh.length
    ? `You get to keep the ${ended.fresh.map((a) => LOOKS[a.id].name.toLowerCase()).join(' and the ')}.`
    : '';
function matchOver() {
  const mine = sim.players[app.meId].team;
  const a = sim.rounds[mine];
  const b = sim.rounds[1 - mine];
  const won = a > b;
  const watching = app.net && app.net.seat < 0;
  idle();
  overAt = performance.now();
  const title = watching
    ? sim.rounds[0] > sim.rounds[1]
      ? 'Blue won'
      : 'Yellow won'
    : won
      ? 'You won'
      : 'You lost';
  showAwards(!watching);
  const text = `${Math.max(a, b)} rounds to ${Math.min(a, b)}. ${prize() || (won ? 'Nobody saw most of that.' : 'When you see the !, get moving or hit first.')}`;
  if (app.net) {
    show('lobby');
    drawLobby(title);
  } else {
    sim.players[0].human = false;
    $('title').textContent = title;
    $('resultText').textContent = text;
    show('result');
  }
}

// ---------- Getting into a match ----------
go.onclick = () => {
  if (resume) {
    start('solo');
  } else {
    openModes();
  }
};
const openModes = (title = 'Play') => {
  $('modesTitle').textContent = title;
  show('modes');
};
$('solo').onclick = $('again').onclick = () => start('solo');
$('practice').onclick = () => show('practising');
$('learn').onclick = () => start('lesson');
$('free').onclick = () => start('free');
let back = 'home'; // where the player screen was opened from
for (const [id, from] of [
  ['me', 'home'],
  ['lobbyMe', 'lobby'],
]) {
  $(id).onclick = () => {
    back = from;
    if (app.net) {
      app.meId = Math.max(0, app.net.seat);
    }
    show('player');
  };
}
$('meDone').onclick = () => {
  show(back);
  if (app.net) {
    drawLobby();
  }
};
for (const b of document.querySelectorAll('.home')) {
  b.onclick = goHome;
}
onFinish((done) => {
  attract();
  if (done) {
    openModes('Good. Go hurt someone.');
  } else {
    show('practising');
  }
});
$('restart').onclick = () => {
  if (!app.net) {
    start(mode);
  } else if (app.net.role === 'host') {
    sheet(null);
    kickOff();
  }
};
function goHome() {
  sheet(null);
  if (mode === 'free') {
    setCast(0);
    showOpts();
  }
  if (app.net) {
    app.net.leave();
    app.net = null;
  }
  clearAwards();
  attract();
  show('home');
  dressAll();
  if (location.hash) {
    history.replaceState(null, '', ' ');
  }
}
$('quit').onclick = goHome;

// ---------- Playing with friends ----------
const PAGE = window.claude?.use
  ? 'https://claude.ai/artifact/3kpDFX8Vxhr5saXdVuWeDu'
  : location.origin + location.pathname;
onChange(() => {
  if (app.net) {
    drawLobby();
  }
});
const say2 = (t) => {
  $('partyMsg').textContent = t;
};
let joining = 0;
async function connect(code, hosting) {
  wake();
  const mineJoin = ++joining;
  show('party');
  say2(hosting ? 'Setting up your match.' : 'Looking for match ' + code + '.');
  $('make').disabled = $('join').disabled = true;
  try {
    const s = await createSession({
      sim,
      code,
      hosting,
      nick,
      look: myLook,
      tune: RULES,
      hooks: {
        play: () => {
          overAt = 0;
          sheet(null);
          if (app.net.seat >= 0) {
            app.meId = app.net.seat;
            enter();
          } else {
            app.meId = 0;
            attractWatch();
          }
        },
        event: onEvent,
        lobby: () => drawLobby(),
        lost: () => {
          goHome();
          show('party');
          say2('The connection dropped. Try joining again.');
        },
        host: () => {
          if (app.playing) {
            toast("The host left. You're running the match now.");
          }
        },
        before: beforeCorrection,
        after: afterCorrection,
      },
    });
    if (mineJoin !== joining) {
      s.leave();
      return;
    }
    app.net = s;
    sim.practice = false;
    syncTune();
    try {
      history.replaceState(null, '', '#play-' + code);
    } catch {}
    show('lobby');
    drawLobby();
  } catch (e) {
    console.error(e);
    if (mineJoin !== joining) {
      return;
    }
    say2(
      e.message === 'no-room'
        ? "Can't connect here. You need to be signed in to Claude and invited to this page."
        : "Couldn't connect. Check your internet and try again.",
    );
  } finally {
    $('make').disabled = $('join').disabled = false;
  }
}
function attractWatch() {
  goTo(app.net.place);
  show(null);
  idle();
  toast('This match is full, so you are watching.');
}
const SPOTS = ['Blue', 'Blue', 'Yellow', 'Yellow'];
$('seats').innerHTML = [0, 2, 1, 3]
  .map((i) => `<button data-i="${i}" class="${i < 2 ? 'b' : 'y'}"><b></b><small>${SPOTS[i]}</small></button>`)
  .join('');
$('seats').onclick = (e) => {
  const b = e.target.closest('button');
  if (b && app.net) {
    app.net.pick(+b.dataset.i);
  }
};
// Everyone back in what they came in the player screen dresses you itself
function dressAll() {
  chars.forEach((c, i) => {
    const taken = app.net?.seats[i];
    const me = app.net ? i === app.net.seat : !i;
    setTag(c, taken && !me ? app.net.names[i] || 'Player' : '');
    if (!(app.preview && i === app.meId)) {
      present(c, me ? myLook() : taken ? app.net.looks[i] : '');
    }
  });
}
function drawLobby(title) {
  if (!app.net) {
    return;
  }
  const host = app.net.role === 'host';
  const over = !!overAt;
  for (const b of $('seats').children) {
    const i = +b.dataset.i;
    const id = app.net.seats[i];
    const you = id && id === app.net.me;
    b.firstChild.textContent = id ? (you ? 'You' : app.net.names[i] || 'Player') : 'Bot';
    b.classList.toggle('you', !!you);
    b.classList.toggle('bot', !id);
    b.disabled = !!id || over;
  }
  if (!app.lineup) {
    dressAll();
  }
  if (typeof title === 'string') {
    $('lobbyTitle').textContent = title;
  } else if (!over) {
    $('lobbyTitle').textContent = 'Match ' + app.net.code;
  }
  $('lobbyMsg').textContent = app.net.waiting
    ? 'Waiting for the host. Check the code if this takes a while.'
    : over
      ? `${Math.max(...sim.rounds)} rounds to ${Math.min(...sim.rounds)}. ${prize()}`
      : host
        ? 'Send friends the link. Tap an empty spot to switch. Bots fill the rest, and friends can join mid-match.'
        : 'Tap an empty spot to switch. The host starts the match.';
  $('startNet').disabled = !host;
  $('startNet').textContent = host
    ? over
      ? 'Rematch'
      : 'Kick off'
    : over
      ? 'Waiting for a rematch'
      : 'Waiting for the host';
}
$('friends').onclick = () => {
  show('party');
  say2('One person starts a match, and everyone else joins with the link or code.');
};
$('make').onclick = () => connect(newCode(), true);
$('join').onclick = () => {
  const c = cleanCode($('code').value);
  if (c.length < 4) {
    say2('Codes are four letters or numbers.');
    return;
  }
  connect(c, false);
};
$('code').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    $('join').click();
  }
});
$('partyBack').onclick = () => {
  joining++;
  $('make').disabled = $('join').disabled = false;
  openModes();
};
$('leave').onclick = goHome;
const kickOff = () => {
  if (app.net?.role !== 'host') {
    return;
  }
  syncTune();
  overAt = 0;
  app.net.start(somewhere());
  app.meId = Math.max(0, app.net.seat);
  enter();
};
$('startNet').onclick = kickOff;
$('copy').onclick = async () => {
  const link = PAGE + '#play-' + app.net.code;
  try {
    await navigator.clipboard.writeText(link);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = link;
  }
  setTimeout(() => {
    $('copy').textContent = 'Copy link';
  }, 2500);
};
// Keep the score if the page updates mid-match
const boot = (d) => {
  if (d?.score && Math.max(...d.score, ...(d.rounds || [])) > 0) {
    resume = d;
    $('blurb').textContent = `The game was updated. You were at ${d.score[0]} to ${d.score[1]}.`;
    go.textContent = 'Keep playing';
  }
};
const invited = () => /^#play-[a-z0-9]{4,8}$/.test(location.hash) && cleanCode(location.hash);
addEventListener('hashchange', () => {
  const c = invited();
  if (c && c !== app.net?.code) {
    if (app.net) {
      goHome();
    }
    connect(c, false);
  }
});
const hot = window.claude?.hot;
try {
  hot?.snapshot?.(() =>
    app.playing && !app.net && !sim.practice
      ? { score: sim.score, rounds: sim.rounds, twists: sim.twists }
      : {},
  );
  hot?.ready ? hot.ready(boot) : boot(hot?.data);
} catch {}

// ---------- What game.js needs ----------
export function onEvent(e) {
  if (e.type === 'over') {
    if (app.playing || app.net) {
      matchOver();
    } else {
      sim.newMatch();
    }
  } else if (!app.lineup) {
    showEvent(e);
  }
}
// the host started another match while you were on the result screen
export function checkRematch() {
  if (
    !app.net ||
    app.net.st !== 'play' ||
    !overAt ||
    sim.phase === 'over' ||
    performance.now() - overAt <= 400
  ) {
    return;
  }
  overAt = 0;
  if (app.net.seat >= 0) {
    app.meId = app.net.seat;
    enter();
  } else {
    attractWatch();
  }
}
// everything has loaded
export function openMenu() {
  drawPage();
  if (!resume && isLearned()) {
    $('blurb').hidden = true;
  }
  for (const b of document.querySelectorAll('#home button')) {
    b.disabled = false;
  }
  window.loading.done();
  if (caught) {
    toast('Nice try, hackerman. Check your hats.');
  }
  if (invited()) {
    connect(invited(), false);
  }
}
