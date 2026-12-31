// For tuning: how much is each character worth? Bots play with no crates, and one player on one team is given
// the character again a few seconds after running out, half the time on each side. Prints the share of goals
// that team scores. 50% is no help at all. Usage: node tests/worth.js [character, fan, or none] [minutes]
import { ITEMS } from '../sim/items.js';
import { newSim } from './duel.js';
import { shareOf } from './share.js';

const [who = 'none', minutes = 60] = process.argv.slice(2);
const HALF = (minutes / 2) * 60 * 60; // ticks
const TURN = 60 * 60; // ticks before their teammate gets a go
const STEP = 1 / 60;
// Seconds before they get another one
const CHARACTER_AGAIN = 6;
const FAN_AGAIN = 1;

const sim = newSim();
const counts = {}; // how often each event happened
const fansOn = [0, 0, 0]; // ticks spent with none, one and two of them on
let theirGoals = 0;
let goals = 0;
let ticksWorn = 0;

for (const team of [0, 1]) {
  sim.newMatch();
  let waited = 0;
  for (let tick = 0; tick < HALF; tick++) {
    const player = sim.players[team * 2 + (Math.floor(tick / TURN) % 2)];
    sim.itemT = 999; // no crates, and nothing from the crowd
    sim.prankT = 999;
    sim.items = [];
    if (needsAnother(player, team)) {
      waited += STEP;
      if (waited > (who === 'fan' ? FAN_AGAIN : CHARACTER_AGAIN)) {
        waited = 0;
        giveAnother(player, team);
      }
    }
    fansOn[sim.fans.filter((fan) => fan.team === team && fan.now === 1).length]++;
    ticksWorn += !!player.item;

    sim.step();
    for (const event of sim.events.splice(0)) {
      const name = nameOf(event);
      counts[name] = (counts[name] || 0) + 1;
      if (event.type === 'goal') {
        goals++;
        theirGoals += event.team === team;
      }
    }
    if (sim.phase === 'pick' || sim.phase === 'over') {
      sim.newMatch();
    }
  }
}

// A fan isn't a character: there's always one on, called by nobody
function needsAnother(player, team) {
  if (who === 'fan') {
    return sim.phase === 'play' && !sim.fans.some((fan) => fan.team === team);
  }
  return !!ITEMS[who] && !player.item && player.state === 'up';
}
function giveAnother(player, team) {
  if (who === 'fan') {
    const standing = { vx: 0, vz: 0, sx: 1, t: 0, kick: 0, bump: 0 };
    sim.fans.push({ team, k: 0, by: player.id, now: 0, x: 13, z: 0, ...standing });
  } else {
    player.item = who;
    player.ammo = ITEMS[who].ammo;
  }
}
function nameOf({ type, kind }) {
  if (type === 'hit') {
    return 'hit ' + kind;
  }
  return kind === 'fan' ? 'fan kick' : type;
}

const percentOfTime = (ticks) => ((100 * ticks) / (HALF * 2)).toFixed(0) + '%';
console.log(
  `${who.padEnd(9)} their team scores ${shareOf(theirGoals, goals)},`,
  `${(goals / minutes).toFixed(1)} goals a minute, worn ${percentOfTime(ticksWorn)} of the time`,
);
if (['coach', 'fan'].includes(who)) {
  const NAMES = ['fan kick', 'sub', 'smack', 'punt', 'hit lap', 'hit bonk', 'sorry', 'fanout'];
  const perMinute = NAMES.map((name) => [name, +((counts[name] || 0) / minutes).toFixed(2)]);
  console.log(
    '  a minute:',
    Object.fromEntries(perMinute),
    `one fan on ${percentOfTime(fansOn[1])} of the time, two ${percentOfTime(fansOn[2])}`,
  );
}
