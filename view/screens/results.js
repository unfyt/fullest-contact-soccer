// What a match came to: who gets which award, and the hats you won. The line-up draws it, and the menus and
// screen readers get it as text.
import { app, sim } from '../base/setup.js';
import { LOOKS, awards, win } from '../players/looks.js';

// With strangers, the next match starts by itself this many seconds after the last one
export const NEXT_MATCH_IN = 10;

// Fixed when the match ends, because online the sim keeps running behind the result screen
export const results = {
  overAt: 0, // when the last match ended. 0 once another one starts
  ended: null, // who gets lined up for what, for lineUp in lineup.js
};

// played: false if you only watched, and then you win nothing
export function showAwards(played) {
  const list = awards();
  const fresh = played ? list.filter((award) => award.who.includes(app.meId) && win(award.id)) : [];
  results.ended = {
    list,
    fresh,
    names: sim.players.map((player, id) => nameOf(id)),
    winner: sim.rounds[0] > sim.rounds[1] ? 0 : 1,
  };
  for (const box of document.querySelectorAll('.awards')) {
    box.textContent = '';
    for (const award of list) {
      addAward(award, fresh.includes(award), box);
    }
  }
}

function addAward(award, isNew, box) {
  const row = addText('div', '', box);
  addText('b', award.title, row);
  addText('span', `${nameThem(award.who)}: ${award.count}`, row);
  if (isNew) {
    row.className = 'new';
    addText('em', 'New look: ' + LOOKS[award.id].name, row);
  }
}
// Text only: names come from other people
function addText(tag, text, parent) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

export function clearAwards() {
  results.ended = null;
  for (const box of document.querySelectorAll('.awards')) {
    box.textContent = '';
  }
}

// "You get to keep the halo.", or nothing
export function prizeText() {
  if (!results.ended?.fresh.length) {
    return '';
  }
  const hats = results.ended.fresh.map((award) => LOOKS[award.id].name.toLowerCase());
  return `You get to keep the ${hats.join(' and the ')}.`;
}

// ---------- What to call people ----------
function nameOf(id) {
  const isWatching = app.net && app.net.seat < 0;
  if (id === app.meId && !isWatching) {
    return 'You';
  }
  return app.net?.names[id] || (sim.players[id].team ? 'Yellow bot' : 'Blue bot');
}
// You first, and no long lists
function nameThem(who) {
  const youFirst = [...who].sort((a, b) => (b === app.meId) - (a === app.meId));
  const names = youFirst.map(nameOf);
  return names.length < 3 ? names.join(' and ') : `${names[0]} and ${names.length - 1} others`;
}
