// The house rules losers pick from.
import assert from 'node:assert/strict';
import { duel, newSim } from './duel.js';
import { DAMAGE, HP, PICK_TIME, ROUND } from '../sim/rules.js';
import { TWISTS, TWIST_IDS } from '../sim/twists.js';

{
  // The losers pick a twist, it sticks, and the round starts again
  const { s, run } = duel();
  s.score = [ROUND, 0];
  s.first = 1;
  s.phase = 'goal';
  s.timer = 0;
  run(2);
  assert.equal(s.phase, 'pick');
  assert.equal(new Set(s.choices).size, 3);
  const want = s.choices[1];
  for (let i = 0; i < 60; i++) {
    for (const p of s.players) {
      p.input = { x: 0, z: 0, vote: p.team === 0 ? 1 : 0 };
    }
    s.step();
  }
  assert.equal(s.phase, 'pick', "the winners shouldn't get a say");
  s.players[3].input = { x: 0, z: 0, vote: 2 };
  s.step();
  assert.deepEqual(
    s.twists,
    [{ id: want, team: TWISTS[want].for === 'us' ? 1 : 0 }],
    'it should land on the winners, unless it is a perk',
  );
  assert.deepEqual(
    [s.score, s.rounds],
    [
      [0, 0],
      [1, 0],
    ],
  );
  s.score = [0, ROUND];
  s.first = 0;
  s.phase = 'goal';
  s.timer = 0;
  run(PICK_TIME * 60 + 5);
  assert.equal(s.twists.length, 2, 'if nobody picks, one is picked for them');
  assert(!s.twists.some((t) => t.team < 0));
  s.rounds = [2, 1];
  s.score = [0, ROUND];
  s.first = 0;
  s.phase = 'goal';
  s.timer = 0;
  run(PICK_TIME * 60 + 5);
  assert.deepEqual(s.rounds, [2, 2]);
  assert.equal(s.twists.filter((t) => t.team < 0).length, 1, 'a last round adds one for everybody');
  assert.equal(new Set(s.twists.map((t) => t.id + t.team)).size, 4);
}
const curse = (s, id, team) => {
  s.twists = [{ id, team }];
  s.load(JSON.parse(JSON.stringify(s.save())));
};
{
  // Each one lands on one team only
  const a = duel();
  curse(a.s, 'goals', 1);
  assert(a.s.goals[1].w > a.s.goals[0].w, 'only the goal they defend grows');
  const x = a.s.goals[0].w / 2 + 1;
  const shot = (z) => {
    const { s } = duel();
    curse(s, 'goals', 1);
    for (const p of s.players) {
      p.body.setTranslation({ x: -9, y: 0.9, z: p.id * 2 - 3 }, true);
    }
    s.ball.setTranslation({ x, y: 1, z: z * 12 }, true);
    s.ball.setLinvel({ x: 0, y: 1, z: z * 25 }, true);
    let hit = false;
    for (let i = 0; i < 40; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      s.step();
      hit ||= s.events.splice(0).some((e) => e.type === 'goal');
    }
    return hit;
  };
  assert(shot(-1), 'a wide shot goes in the big one');
  assert(!shot(1), 'and not in the normal one');
  const hurt = (team) => {
    const d = duel();
    curse(d.s, 'fists', team);
    d.run(20, (i) => i < 3);
    return HP - d.foe.hp;
  };
  assert(hurt(1) > hurt(0) * 1.15);
  assert.equal(hurt(0), DAMAGE.punch[0]);
  const slide = (team) => {
    const { s, me } = duel(9);
    curse(s, 'ice', team);
    const go = (z) => {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      me.input.z = z;
      s.step();
    };
    for (let i = 0; i < 60; i++) {
      go(-0.7);
    }
    const from = me.body.translation().z;
    for (let i = 0; i < 60; i++) {
      go(0);
    }
    return from - me.body.translation().z;
  };
  assert(slide(0) > slide(1) * 1.5, 'only the cursed team should slide');
  const air = (team) => {
    const { s, foe } = duel(9);
    curse(s, 'moon', team);
    foe.body.setLinvel({ x: 0, y: 6, z: 0 }, true);
    let top = 0;
    for (let i = 0; i < 50; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      s.step();
      top = Math.max(top, foe.body.translation().y);
    }
    return top;
  };
  assert(air(1) > air(0) + 0.5, 'only the cursed team should float');
  const g = duel().s;
  curse(g, 'armed', 0);
  g.kickoff();
  assert.deepEqual(
    g.players.map((p) => p.item),
    ['gun', 'gun', null, null],
  );
}
{
  // All the twists at once, for five minutes
  const all = () => TWIST_IDS.map((id) => ({ id, team: -1 }));
  const s = newSim();
  s.newMatch();
  s.twists = all();
  s.load(JSON.parse(JSON.stringify(s.save())));
  assert(s.goals.every((g) => g.w > 7));
  let still = 0;
  let worst = 0;
  for (let i = 0; i < 60 * 300; i++) {
    s.step();
    s.events.length = 0;
    if (s.phase === 'over' || s.phase === 'pick') {
      s.newMatch();
      s.twists = all();
      s.load(s.save());
    }
    for (const p of s.players) {
      const q = p.body.translation();
      assert(
        Math.abs(q.x) < (p.off ? 12.5 : 12) && Math.abs(q.z) < 21 && q.y > 0 && q.y < 14,
        `player ${p.id} left the arena`,
      );
    }
    const v = s.ball.linvel();
    still = s.phase === 'play' && Math.hypot(v.x, v.z) < 0.3 ? still + 1 : 0;
    worst = Math.max(worst, still);
  }
  assert(worst < 600, 'the ball should not get stuck');
}
console.log('twists ok: picking, who they land on, all at once');
