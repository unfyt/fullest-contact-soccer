// Every screen you tap through: home, help, settings, the online lobby and results. Also starts and ends matches.
import { DEFAULTS } from '../sim.js';
import { cleanCode, createSession, newCode } from '../net.js';
import { $, RULES, app, go, sim, store, tune } from './setup.js';
import { ITEM_IDS } from '../sim/items.js';
import { KIT } from './items.js';
import { chars, setTag } from './characters.js';
import { LOOKS, awards, caught, dress, owns, wear, win, worn } from './looks.js';
import { afterCorrection, beforeCorrection } from './motion.js';
import { banner, showScore, toast } from './hud.js';
import { release } from './input.js';
import { showEvent } from './events.js';
import { wake } from './sound.js';

const DEFS = [['speed', 'Run speed', 5, 13, 0.5], ['sprint', 'Sprint boost', 1.1, 2.2, 0.05], ['stamina', 'Sprint seconds', 1, 6, 0.2], ['shove', 'Hit power', 6, 30, 1], ['down', 'Time on the floor', 0.4, 3, 0.1], ['sway', 'Crosshair speed', 0.4, 2, 0.1], ['shake', 'Camera shake', 0, 2, 0.1], ['bots', 'Bot skill', 0.4, 2, 0.1]];
$('sliders').innerHTML = DEFS.map(([k, n, a, b, s]) => `<label for="t-${k}">${n}<output id="o-${k}"></output><input type="range" id="t-${k}" min="${a}" max="${b}" step="${s}"></label>`).join('');
const syncTune = () => { if (app.net?.role !== 'guest') for (const k of RULES) sim.tune[k] = tune[k]; };
const showTune = () => DEFS.forEach(([k]) => { $('t-' + k).value = tune[k]; $('o-' + k).textContent = +(+tune[k]).toFixed(2); });
DEFS.forEach(([k]) => $('t-' + k).addEventListener('input', e => { tune[k] = +e.target.value; syncTune(); showTune(); store.set('fcs-tune2', tune); }));
showTune();
$('reset').onclick = () => { setCast(0); Object.assign(tune, DEFAULTS, { shake: 1 }); syncTune(); showTune(); showOpts(); store.set('fcs-tune2', tune); };
const sheet = id => { $('tune').hidden = id !== 'tune'; $('moves').hidden = id !== 'moves'; $('looks').hidden = id !== 'looks'; if (id === 'looks') showLooks(); app.paused = !!id && !app.net; document.body.classList.toggle('guest', app.net?.role === 'guest'); $('quit').hidden = !app.playing; for (const b of document.querySelectorAll('.shut')) b.textContent = app.playing ? 'Back to game' : 'Close'; release(); };
$('tuneBtn').onclick = () => sheet('tune'); $('movesBtn').onclick = $('menuMoves').onclick = () => sheet('moves');
for (const b of document.querySelectorAll('.shut')) b.onclick = () => sheet(null);
const showOpts = () => { $('snd').textContent = app.muted ? 'Off' : 'On'; $('view').textContent = app.view === 'side' ? 'Side on' : 'Top down'; $('flash').textContent = app.flash ? 'On' : 'Off'; $('fpsBtn').textContent = app.fps ? 'On' : 'Off'; $('freeze').textContent = tune.freeze ? 'On' : 'Off'; $('cast').textContent = tune.cast ? KIT[ITEM_IDS[tune.cast - 1]].name : 'From bubbles'; }; showOpts();
$('snd').onclick = () => { app.muted = !app.muted; store.set('fcs-mute', app.muted); wake(); showOpts(); };
$('flash').onclick = () => { app.flash = !app.flash; store.set('fcs-flash', app.flash); showOpts(); };
$('fpsBtn').onclick = () => { app.fps = !app.fps; store.set('fcs-fps', app.fps); showOpts(); };
$('freeze').onclick = () => { tune.freeze = tune.freeze ? 0 : 1; syncTune(); showOpts(); };
// Be one character for as long as you like. Online, the host sets it for everyone.
$('cast').onclick = () => { setCast((tune.cast + 1) % (ITEM_IDS.length + 1)); showOpts(); };
function setCast(n) { if (tune.cast && !n) for (const p of sim.players) if (p.human) { p.item = null; p.ammo = 0; } tune.cast = n; syncTune(); }
$('view').onclick = () => { app.view = app.view === 'side' ? 'top' : 'side'; store.set('fcs-view', app.view); showOpts(); };
const GUIDE = [
  ['Standing', 'Stick at rest', 'Cannon. A slow wind-up, then a shot that flattens anyone in its way.', 'Punch. Characters change this one.'],
  ['Jogging', 'Stick anywhere in the circle', 'Pass. Close to goal and facing it, you shoot instead.', 'Punch. Characters change this one too.'],
  ['Sprinting', 'Push past the rim until it clicks, or hold Shift', 'Strike. A hard shot on the run.', 'Flying tackle. Near a loose ball, it\'s a diving header. Each character ends it their own way.'],
];
const HITS = [['Head', 'Straight knockout, whatever health they had'], ['Body', 'Sent flying, ball pops loose'], ['Leg', 'Faceplant, then a limp and no sprinting for five seconds']];
$('list').innerHTML = '<section><p>The fist is Fire, the ball is Kick. The word underneath is what it does right now. To move, put your thumb anywhere on the left.</p></section>' + GUIDE.map(([h, w, k, f]) => `<section><h3>${h}</h3><p>${w}</p><dl><dt>Kick</dt><dd>${k}</dd><dt>Fire</dt><dd>${f}</dd></dl></section>`).join('')
  + '<section><h3>Question marks</h3><p>Run into a bubble to draw a character. Blue ones hold the common ones. Gold ones might hold a rare one, but nothing is promised. Get floored while the reel spins and the bubble is anyone\'s again. Get floored as a character and you drop it. Don\'t want it? Keep holding Kick and you toss it over your shoulder for someone else.</p></section>'
  + Object.values(KIT).map(k => `<section><h3>${k.help[0]}</h3><p>${k.help[1]}</p></section>`).join('')
  + `<section><h3>Punch, punch, haymaker</h3><p>Land a punch and tap again for the next. The first two stagger, the third floors them. Swing at nothing and you slow down and lose some breath. Do it three times in a row and you fall over.</p></section><section><h3>Dodge</h3><p>Flick anywhere with your other thumb, even on the buttons, and you dodge the way you flick. Keep hold of the stick and you carry on running after. On a keyboard, tap a direction twice. Standing it's a hop, jogging it's a quick step, sprinting it's a roll. Hits go straight through you for a moment. It costs breath, so you can't do it forever. While a magician has the ball floating, a flick throws that instead.</p></section><section><h3>Health</h3><p>Every hit takes some. Run out and you're down for a long time, then back at full. Stay out of trouble for three seconds and it starts to heal.</p></section><section><h3>House rules</h3><p>First to three goals takes the round. Whoever lost it gets even: they pick a curse for the winners, or a perk for themselves, and it stays all night. At two rounds each, the last round adds one more rule for everybody. First to three rounds wins.</p></section><section><h3>Where the cowboy shoots you</h3><dl>${HITS.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></section><section><h3>Sprinting costs you</h3><p>The ring at your feet is your breath. Empty it and you can't sprint again until you ease off and get some back. Tackles use it too. You also turn wide, your touches run loose enough to steal, and hits land harder. Without the ball, tap Kick to call for a pass.</p></section><br>`;
let resume = null;
const show = id => { for (const k of ['home', 'party', 'lobby']) $(k).hidden = k !== id; $('menu').hidden = !id; };
function enter() { wake(); clearAwards(); show(null); $('hud').hidden = false; app.playing = true; showScore(); banner('', '', 0); document.activeElement?.blur(); }
function start(practice) {
  syncTune(); app.meId = 0; sim.players.forEach((p, i) => { p.human = i === 0; }); sim.practice = practice === true; sim.newMatch(); sim.events.length = 0;
  if (resume) { sim.score = resume.score; sim.rounds = resume.rounds || [0, 0]; sim.twists = (resume.twists || []).filter(t => t.id); sim.load(sim.save()); resume = null; } enter();
}
function idle() { app.playing = false; $('hud').hidden = true; release(); }
function attract() { idle(); app.meId = 0; sim.remote = sim.practice = false; for (const p of sim.players) p.human = false; syncTune(); sim.newMatch(); sim.events.length = 0; }
let overAt = 0;
const nameOf = i => (i === app.meId && (!app.net || app.net.seat >= 0) ? 'You' : app.net?.names[i] || (sim.players[i].team ? 'Yellow bot' : 'Blue bot'));
function nameThem(who) {                          // you first, and no long lists
  const names = [...who].sort((a, b) => (b === app.meId) - (a === app.meId)).map(nameOf);
  return names.length < 3 ? names.join(' and ') : `${names[0]} and ${names.length - 1} others`;
}
const put = (tag, text, parent) => { const el = document.createElement(tag); el.textContent = text; parent.append(el); return el; };      // text only: names come from other people
function showAwards(played) {
  const list = awards(), fresh = played ? list.filter(a => a.who.includes(app.meId) && win(a.id)) : [];
  for (const box of document.querySelectorAll('.awards')) {
    box.textContent = '';
    for (const a of list) { const row = put('div', '', box); put('b', a.title, row); put('span', `${nameThem(a.who)}: ${a.count}`, row); if (fresh.includes(a)) { row.className = 'new'; put('em', 'New look: ' + LOOKS[a.id].name, row); } }
  }
}
const clearAwards = () => { for (const box of document.querySelectorAll('.awards')) box.textContent = ''; };
// Your collection. Tap one to wear it, tap again to take it off.
function showLooks() {
  const box = $('lookList'); box.textContent = '';
  for (const [id, k] of Object.entries(LOOKS)) {
    const got = owns(id); if (k.secret && !got) continue;
    const b = put('button', '', box); put('b', k.name, b); put('small', got ? (worn() === id ? 'Wearing it' : 'Tap to wear') : k.award[0], b); b.disabled = !got; b.classList.toggle('on', worn() === id);
    b.onclick = () => { wear(worn() === id ? '' : id); if (app.net) drawLobby(); else dress(chars[0], worn()); showLooks(); };
  }
}
$('looksBtn').onclick = () => sheet('looks');
function matchOver() {
  const mine = sim.players[app.meId].team, a = sim.rounds[mine], b = sim.rounds[1 - mine], won = a > b, watching = app.net && app.net.seat < 0; idle(); overAt = performance.now();
  const title = watching ? (sim.rounds[0] > sim.rounds[1] ? 'Blue won' : 'Yellow won') : won ? 'You won' : 'You lost', text = `${Math.max(a, b)} rounds to ${Math.min(a, b)}. ${won ? 'Nobody saw most of that.' : 'When you see the !, get moving or hit first.'}`;
  showAwards(!watching);
  if (app.net) { show('lobby'); drawLobby(title); } else { sim.players[0].human = false; $('title').textContent = title; $('blurb').textContent = text; go.textContent = 'Rematch'; show('home'); }
}
go.onclick = () => start(false); $('practice').onclick = () => start(true);
const homeText = $('blurb').textContent;
function goHome() { sheet(null); if (app.net) { app.net.leave(); app.net = null; } clearAwards(); chars.forEach((c, i) => { setTag(c, ''); dress(c, i ? '' : worn()); }); attract(); $('title').textContent = 'Full contact soccer'; $('blurb').textContent = homeText; go.textContent = 'Play bots'; show('home'); if (location.hash) history.replaceState(null, '', ' '); }
$('quit').onclick = goHome;

// ---------- Playing with friends ----------
const PAGE = window.claude?.use ? 'https://claude.ai/artifact/3kpDFX8Vxhr5saXdVuWeDu' : location.origin + location.pathname;
const nick = () => $('nick').value.trim().slice(0, 12) || 'Player';
$('nick').value = store.get('fcs-nick') || ''; $('nick').addEventListener('input', () => { store.set('fcs-nick', $('nick').value); if (app.net) drawLobby(); });
const say2 = t => { $('partyMsg').textContent = t; };
let joining = 0;
async function connect(code, hosting) {
  wake(); const mineJoin = ++joining; show('party'); say2(hosting ? 'Setting up your match.' : 'Looking for match ' + code + '.'); $('make').disabled = $('join').disabled = true;
  try {
    const s = await createSession({ sim, code, hosting, nick, look: worn, tune: RULES, hooks: {
      play: () => { overAt = 0; sheet(null); if (app.net.seat >= 0) { app.meId = app.net.seat; enter(); } else { app.meId = 0; attractWatch(); } },
      event: onEvent,
      lobby: () => drawLobby(), lost: () => { goHome(); show('party'); say2('The connection dropped. Try joining again.'); },
      host: () => { if (app.playing) toast("The host left. You're running the match now."); },
      before: beforeCorrection,
      after: afterCorrection,
    } });
    if (mineJoin !== joining) { s.leave(); return; }
    app.net = s; sim.practice = false; syncTune(); try { history.replaceState(null, '', '#play-' + code); } catch { } show('lobby'); drawLobby();
  } catch (e) {
    console.error(e); if (mineJoin !== joining) return;
    say2(e.message === 'no-room' ? "Can't connect here. You need to be signed in to Claude and invited to this page." : "Couldn't connect. Check your internet and try again.");
  } finally { $('make').disabled = $('join').disabled = false; }
}
function attractWatch() { show(null); $('hud').hidden = true; app.playing = false; toast('This match is full, so you are watching.'); }
const SPOTS = ['Blue', 'Blue', 'Yellow', 'Yellow'];
$('seats').innerHTML = [0, 2, 1, 3].map(i => `<button data-i="${i}" class="${i < 2 ? 'b' : 'y'}"><b></b><small>${SPOTS[i]}</small></button>`).join('');
$('seats').onclick = e => { const b = e.target.closest('button'); if (b && app.net) app.net.pick(+b.dataset.i); };
function drawLobby(title) {
  if (!app.net) return; const host = app.net.role === 'host', over = !!overAt;
  for (const b of $('seats').children) {
    const i = +b.dataset.i, id = app.net.seats[i], you = id && id === app.net.me; b.firstChild.textContent = id ? (you ? nick() + ' (you)' : app.net.names[i] || 'Player') : 'Bot'; b.classList.toggle('you', !!you); b.classList.toggle('bot', !id); b.disabled = !!id || over;
  }
  chars.forEach((c, i) => { const taken = app.net.seats[i], me = i === app.net.seat; setTag(c, taken && !me ? app.net.names[i] || 'Player' : ''); dress(c, !taken ? '' : me ? worn() : app.net.looks[i]); });
  if (typeof title === 'string') $('lobbyTitle').textContent = title; else if (!over) $('lobbyTitle').textContent = 'Match ' + app.net.code;
  $('lobbyMsg').textContent = app.net.waiting ? 'Waiting for the host. Check the code if this takes a while.' : over ? `${Math.max(...sim.rounds)} rounds to ${Math.min(...sim.rounds)}.` : host ? "Send friends the link. Tap an empty spot to switch. Bots fill the rest, and friends can join mid-match." : 'Tap an empty spot to switch. The host starts the match.';
  $('startNet').disabled = !host; $('startNet').textContent = host ? (over ? 'Rematch' : 'Kick off') : over ? 'Waiting for a rematch' : 'Waiting for the host';
}
$('friends').onclick = () => { show('party'); say2('One person starts a match, and everyone else joins with the link or code.'); };
$('make').onclick = () => connect(newCode(), true);
$('join').onclick = () => { const c = cleanCode($('code').value); if (c.length < 4) { say2('Codes are four letters or numbers.'); return; } connect(c, false); };
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('join').click(); });
$('partyBack').onclick = () => { joining++; $('make').disabled = $('join').disabled = false; show('home'); }; $('leave').onclick = goHome;
$('startNet').onclick = () => { if (app.net?.role !== 'host') return; syncTune(); overAt = 0; app.net.start(); app.meId = Math.max(0, app.net.seat); enter(); };
$('copy').onclick = async () => { const link = PAGE + '#play-' + app.net.code; try { await navigator.clipboard.writeText(link); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = link; } setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2500); };
// Keep the score if the page updates mid-match
const boot = d => { if (d?.score && Math.max(...d.score, ...(d.rounds || [])) > 0) { resume = d; $('blurb').textContent = `The game was updated. You were at ${d.score[0]} to ${d.score[1]}.`; go.textContent = 'Keep playing'; } };
const invited = () => /^#play-[a-z0-9]{4,8}$/.test(location.hash) && cleanCode(location.hash);
addEventListener('hashchange', () => { const c = invited(); if (c && c !== app.net?.code) { if (app.net) goHome(); connect(c, false); } });
const hot = window.claude?.hot; try { hot?.snapshot?.(() => (app.playing && !app.net ? { score: sim.score, rounds: sim.rounds, twists: sim.twists } : {})); hot?.ready ? hot.ready(boot) : boot(hot?.data); } catch { }

// ---------- What game.js needs ----------
export function onEvent(e) {
  if (e.type === 'over') { if (app.playing || app.net) matchOver(); else sim.newMatch(); } else showEvent(e);
}
export function checkRematch() {                  // the host started another match while you were on the result screen
  if (!app.net || app.net.st !== 'play' || !overAt || sim.phase === 'over' || performance.now() - overAt <= 400) return;
  overAt = 0; if (app.net.seat >= 0) { app.meId = app.net.seat; enter(); } else attractWatch();
}
export function openMenu() {                      // everything has loaded
  if (!resume) go.textContent = 'Play bots';
  go.disabled = $('practice').disabled = $('friends').disabled = false;
  if (caught) toast('Nice try, hackerman. Check your looks.');
  if (invited()) connect(invited(), false);
}
