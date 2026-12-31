// The house rules losers pick from. In code they're twists.
import assert from 'node:assert/strict';
import { DAMAGE, HP, PICK_TIME, ROUND } from '../sim/rules.js';
import { TWISTS, TWIST_IDS } from '../sim/twists.js';
import { assertInsideArena, createStillnessWatch } from './arena.js';
import { JOG, duel, newSim, place, positionOf, tapFire } from './duel.js';
import { describe, test } from './test.js';

const BLUE = 0;
const YELLOW = 1;
const EVERYONE = -1;

// Changes the world too, which a match does when a rule is picked
function useTwists(sim, twists) {
  sim.twists = twists;
  sim.load(JSON.parse(JSON.stringify(sim.save())));
}

describe('picking', () => {
  // The last goal of a round has just gone in
  function endRound(sim, winner) {
    const loser = 1 - winner;
    sim.score = winner === BLUE ? [ROUND, 0] : [0, ROUND];
    sim.first = loser;
    sim.phase = 'goal';
    sim.timer = 0;
  }
  const waitItOut = PICK_TIME * 60 + 5;

  test('the losers are offered three different ones, and the winners get no say', () => {
    const { sim, play } = duel();
    endRound(sim, BLUE);
    play(2);
    assert.equal(sim.phase, 'pick');
    assert.equal(new Set(sim.choices).size, 3);
    play(60, { vote: 1 });
    assert.equal(sim.phase, 'pick');
  });

  test('what they pick lands on the winners, unless it is a perk, and a new round starts', () => {
    const { sim, play } = duel();
    endRound(sim, BLUE);
    play(2);
    const picked = sim.choices[1];
    play(60); // taps in the first moment don't count
    play(1, {}, { vote: 2 });
    const team = TWISTS[picked].for === 'us' ? YELLOW : BLUE;
    assert.deepEqual(sim.twists, [{ id: picked, team }]);
    assert.deepEqual(sim.score, [0, 0]);
    assert.deepEqual(sim.rounds, [1, 0]);
  });

  test('if nobody picks, one is picked for them', () => {
    const { sim, play } = duel();
    endRound(sim, YELLOW);
    play(waitItOut);
    assert.equal(sim.twists.length, 1);
    assert.notEqual(sim.twists[0].team, EVERYONE);
  });

  test('at two rounds each, there is one more for everybody', () => {
    const { sim, play } = duel();
    for (const winner of [BLUE, YELLOW, BLUE, YELLOW]) {
      endRound(sim, winner);
      play(waitItOut);
    }
    assert.deepEqual(sim.rounds, [2, 2]);
    assert.equal(sim.twists.length, 5, 'they stay all night');
    assert.equal(sim.twists.filter((twist) => twist.team === EVERYONE).length, 1);
    const different = new Set(sim.twists.map(({ id, team }) => id + team));
    assert.equal(different.size, 5, 'and never the same one twice');
  });
});

describe('each one lands on one team only', () => {
  test('a bigger goal to defend', () => {
    const { sim } = duel();
    useTwists(sim, [{ id: 'goals', team: YELLOW }]);
    const [normal, big] = sim.goals;
    assert(big.w > normal.w);

    // Just wide of the normal goal. end: -1 is the one yellow defends
    const shootWide = (end) => {
      const { sim: match, play, has, placeBall } = duel();
      useTwists(match, [{ id: 'goals', team: YELLOW }]);
      match.players.forEach((player, i) => place(player, -9, i * 2 - 3));
      placeBall(normal.w / 2 + 1, end * 12, 1);
      match.ball.setLinvel({ x: 0, y: 1, z: end * 25 }, true);
      play(40);
      return has('goal');
    };
    assert(shootWide(-1), 'a wide shot goes in the big one');
    assert(!shootWide(1), 'and not in the normal one');
  });

  test('hits that hurt more', () => {
    const damageWithCurseOn = (team) => {
      const { sim, foe, play } = duel();
      useTwists(sim, [{ id: 'fists', team }]);
      play(20, tapFire);
      return HP - foe.hp;
    };
    assert.equal(damageWithCurseOn(BLUE), DAMAGE.punch[0]);
    assert(damageWithCurseOn(YELLOW) > DAMAGE.punch[0] * 1.15);
  });

  test('ice', () => {
    // How far you slide after letting go
    const slideWithCurseOn = (team) => {
      const { sim, me, play } = duel({ gap: 9 });
      useTwists(sim, [{ id: 'ice', team }]);
      play(60, { z: -JOG });
      const { z } = positionOf(me);
      play(60);
      return z - positionOf(me).z;
    };
    assert(slideWithCurseOn(BLUE) > slideWithCurseOn(YELLOW) * 1.5);
  });

  test('floating when hit', () => {
    const heightWithCurseOn = (team) => {
      const { sim, foe, play } = duel({ gap: 9 });
      useTwists(sim, [{ id: 'moon', team }]);
      foe.body.setLinvel({ x: 0, y: 6, z: 0 }, true);
      let highest = 0;
      for (let tick = 0; tick < 50; tick++) {
        play(1);
        highest = Math.max(highest, positionOf(foe).y);
      }
      return highest;
    };
    assert(heightWithCurseOn(YELLOW) > heightWithCurseOn(BLUE) + 0.5);
  });

  test('starting with a gun', () => {
    const { sim } = duel();
    useTwists(sim, [{ id: 'armed', team: BLUE }]);
    sim.kickoff();
    const items = sim.players.map((player) => player.item);
    assert.deepEqual(items, ['gun', 'gun', null, null]);
  });
});

test('all of them at once, for five minutes of bots', () => {
  const sim = newSim();
  const everything = () => TWIST_IDS.map((id) => ({ id, team: EVERYONE }));
  const restart = () => {
    sim.newMatch();
    useTwists(sim, everything());
  };
  restart();
  assert(sim.goals.every((goal) => goal.w > 7));

  const stillness = createStillnessWatch(sim);
  for (let tick = 0; tick < 5 * 60 * 60; tick++) {
    sim.step();
    sim.events.length = 0;
    if (sim.phase === 'over' || sim.phase === 'pick') {
      restart();
    }
    assertInsideArena(sim);
    stillness.tick();
  }
  assert(stillness.longest < 10, `the ball got stuck for ${stillness.longest} s`);
});
