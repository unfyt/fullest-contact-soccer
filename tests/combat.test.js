// Punches, health, breath, dodges and getting up: what everyone can do.
import assert from 'node:assert/strict';
import { as, duel, mash, newSim } from './duel.js';
import { BALL_DODGE, DAMAGE, DODGE, HP } from '../sim/rules.js';

{
  // Punch, punch, haymaker
  const { foe, me, seen, run } = duel();
  run(60, mash);
  assert.deepEqual(
    seen.filter((e) => e.type === 'stun').map((e) => e.n),
    [0, 1],
    'two punches should stagger',
  );
  assert.equal(seen.find((e) => e.type === 'hit')?.kind, 'haymaker', 'the third should floor them');
  assert.equal(foe.state, 'down');
  assert(
    Math.abs(foe.hp - (HP - DAMAGE.punch.reduce((a, b) => a + b))) < 0.01,
    `a full combo left ${foe.hp}`,
  );
  assert.equal(me.stats.hits, 3);
}
{
  // One punch alone doesn't floor anyone, and health comes back
  const { foe, seen, run } = duel();
  run(30, (i) => i < 3);
  assert(!seen.some((e) => e.type === 'hit'), 'one punch should only stagger');
  const hurt = foe.hp;
  assert(hurt < HP);
  run(120);
  assert.equal(foe.hp, hurt, 'health should wait before coming back');
  run(240);
  assert.equal(foe.hp, HP, 'then it should come back');
}
{
  // Out of health: the long way down, then back at full
  const { foe, seen, run } = duel();
  foe.hp = 5;
  run(20, (i) => i < 3);
  const hit = seen.find((e) => e.type === 'hit');
  assert.equal(hit?.kind, 'ko');
  assert(foe.t > 2, 'a knockout should last');
  run(400);
  assert.equal(foe.state, 'up');
  assert.equal(foe.hp, HP);
}
{
  // Swinging at nothing
  const { me, foe, seen, run } = duel();
  foe.body.setTranslation({ x: -9, y: 0.9, z: 10 }, true);
  run(20, (i) => i < 3);
  assert(me.slow > 0.2 && me.missT > 0, 'a miss should slow you');
  run(200, mash);
  assert(
    seen.some((e) => e.type === 'hit' && e.kind === 'trip' && e.victim === 0),
    'three misses in a row should trip you',
  );
  assert(me.stats.tripped > 0);
}
{
  // Holding the stick at full during a combo still gives a combo, not a tackle
  const { s, me, foe, seen } = duel(3.2);
  for (let i = 0; i < 90 && !seen.some((e) => e.type === 'hit'); i++) {
    for (const p of s.players) {
      p.input = { x: 0, z: 0 };
    }
    me.input = { x: 0, z: seen.some((e) => e.type === 'stun') ? -1 : -0.7, fire: mash(i) };
    s.step();
    seen.push(...s.events.splice(0));
  }
  assert(!seen.some((e) => e.type === 'dive'), 'a combo should not turn into a tackle');
  assert.equal(seen.find((e) => e.type === 'hit')?.kind, 'haymaker');
  assert.equal(foe.state, 'down');
}
{
  // Sprinting runs out, and holding on doesn't bring it back
  const { s, me } = duel();
  let far = 0;
  const go = (z, ticks) => {
    for (let i = 0; i < ticks; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      me.input.x =
        z *
        (me.body.translation().x > 6
          ? (far = -1)
          : me.body.translation().x < -6
            ? (far = 1)
            : far || (far = 1));
      s.step();
    }
  };
  s.players[2].body.setTranslation({ x: 0, y: 0.9, z: -14 }, true);
  const left = () => {
    me.body.setTranslation({ x: -8, y: 0.9, z: 4 }, true);
    far = 1;
  };
  left();
  go(1, 45);
  assert(me.sprint > 0.5 && me.wind < 0.8, 'sprinting should use breath');
  go(1, 400);
  assert(me.spent && me.sprint === 0, 'you should run out, and stay out while you hold on');
  go(0.7, 200);
  assert(!me.spent, 'easing off should bring it back');
  left();
  go(1, 45);
  assert(me.sprint > 0.5);
}
{
  // Dodging: a step or a roll goes where you point, slips a punch, and costs breath
  for (const kind of ['step', 'roll']) {
    const { s, me, foe } = duel(2.2);
    const seen = [];
    if (kind === 'roll') {
      me.ran = 0.3;
    }
    foe.face = 0;
    const tick = (mine, theirs) => {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      me.input = { x: 0, z: 0, ...mine };
      foe.input = { x: 0, z: 0, ...theirs };
      s.step();
      seen.push(...s.events.splice(0));
    };
    const x = me.body.translation().x;
    tick({ x: 1, dodge: true }, { fire: true });
    for (let i = 0; i < 25; i++) {
      tick({}, {});
    }
    assert(
      seen.some((e) => e.type === kind),
      `should ${kind}`,
    );
    assert(me.body.translation().x > x + 1.5, 'it should cover some ground');
    assert(me.wind < 1);
    assert.equal(me.hp, HP, 'the punch should miss');
    assert(!seen.some((e) => e.type === 'stun'));
  }
  {
    // From standing: a hop, the way you face
    const { s, me, seen } = duel();
    s.players[2].body.setTranslation({ x: 9, y: 0.9, z: 0 }, true);
    const z = me.body.translation().z;
    for (let i = 0; i < 25; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      me.input.dodge = i < 3;
      s.step();
      seen.push(...s.events.splice(0));
    }
    assert(seen.some((e) => e.type === 'hop'));
    assert(me.body.translation().z < z - 1, 'a hop should go forward');
  }
  // Running up the court and flicking any other way: you go that way, and you're still running up the court
  // after
  for (const kind of ['step', 'roll']) {
    for (const [name, way] of [
      ['left', -Math.PI / 2],
      ['right', Math.PI / 2],
      ['back', 0],
    ]) {
      const { s, me, seen } = duel();
      s.players[2].body.setTranslation({ x: 9, y: 0.9, z: -14 }, true);
      const stick = { x: 0, z: kind === 'roll' ? -1 : -0.7 };
      const tick = (more) => {
        for (const p of s.players) {
          p.input = { x: 0, z: 0 };
        }
        me.input = { ...stick, ...more };
        s.step();
        seen.push(...s.events.splice(0));
      };
      for (let i = 0; i < 35; i++) {
        tick({});
      }
      const a = me.body.translation();
      for (let i = 0; i < 3; i++) {
        tick({ dodge: true, way });
      }
      while (me.state === 'act') {
        tick({});
      }
      tick({});
      const b = me.body.translation();
      const v = me.body.linvel();
      assert(
        seen.some((e) => e.type === kind),
        `should ${kind}`,
      );
      assert(
        (b.x - a.x) * Math.sin(way) + (b.z - a.z) * Math.cos(way) > 1.5,
        `a ${kind} ${name} should go ${name}`,
      );
      if (name !== 'back') {
        assert(b.z < a.z - 0.5, `a ${kind} ${name} should keep some of the run`);
      }
      assert(
        v.z < -5 && Math.abs(v.x) < 2,
        `after a ${kind} ${name} you should still be running, got ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`,
      );
    }
  }
  {
    // Standing, a flick still picks the direction
    const { s, me } = duel();
    const x = me.body.translation().x;
    for (let i = 0; i < 20; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      if (i < 3) {
        me.input = { x: 0, z: 0, dodge: true, way: Math.PI / 2 };
      }
      s.step();
    }
    assert(me.body.translation().x > x + 1, 'a hop should go where you flick');
  }
  {
    // A real double tap out of a sprint: let go for a fifth of a second, then tap
    const { s, me, seen, run } = duel();
    s.players[2].body.setTranslation({ x: 9, y: 0.9, z: 0 }, true);
    for (let i = 0; i < 40; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      me.input.z = -1;
      s.step();
    }
    run(12);
    me.input = { x: -1, z: 0, dodge: true };
    s.step();
    seen.push(...s.events.splice(0));
    assert(
      seen.some((e) => e.type === 'roll'),
      'a double tap out of a sprint should roll',
    );
  }
  const { s, me, foe } = duel(1.6);
  foe.face = 0;
  let ole = false;
  me.input = { x: 0, z: -1, dodge: true };
  foe.input = { x: 0, z: 0, fire: true }; // straight through it
  for (let i = 0; i < 10; i++) {
    s.step();
    ole ||= s.events.splice(0).some((e) => e.type === 'ole' && e.by === 0);
  }
  assert(ole, 'slipping a hit should be noticed');
  assert.equal(me.hp, HP);
}
{
  // A ball nobody touches is dropped back in
  const { s, run, seen } = duel();
  s.ball.setTranslation({ x: 9, y: 0.42, z: 0 }, true);
  s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
  s.players.forEach((p, i) => p.body.setTranslation({ x: -9 + i, y: 0.9, z: 14 }, true));
  run(400);
  assert(seen.some((e) => e.type === 'dropball'));
}
{
  // The hollow above the goal, where a ball once got wedged for good. Anywhere outside the court brings it back
  for (const [x, y, z] of [
    [0.645, 6.37, 18.8],
    [-9, 1, 18.6],
    [12.5, 2, 3],
  ]) {
    const { s, run } = duel();
    s.ball.setTranslation({ x, y, z }, true);
    s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    run(30);
    const b = s.ball.translation();
    assert(
      Math.abs(b.x) < 11 && Math.abs(b.z) < 17,
      `a ball at ${x}, ${y}, ${z} should come back, and it's at ${b.x}, ${b.y}, ${b.z}`,
    );
  }
}
{
  // Frozen bots stay put, and carry on when let go
  const s = newSim();
  s.newMatch();
  s.tune.freeze = 1;
  while (s.phase !== 'play') {
    s.step();
  }
  const spots = () => s.players.map((p) => p.body.translation());
  const was = spots();
  for (let i = 0; i < 300; i++) {
    s.step();
  }
  spots().forEach((q, i) => assert(Math.hypot(q.x - was[i].x, q.z - was[i].z) < 0.1, 'a frozen bot moved'));
  s.tune.freeze = 0;
  for (let i = 0; i < 120; i++) {
    s.step();
  }
  assert(
    spots().some((q, i) => Math.hypot(q.x - was[i].x, q.z - was[i].z) > 1),
    'they should move again',
  );
}
{
  // Mashing gets you up sooner, but only by so much, and the presses left over don't trip you
  const up = (every) => {
    const d = duel(9);
    d.me.state = 'down';
    d.me.body.lockRotations(false, true);
    d.me.t = 1.6;
    let n = 0;
    while (d.me.state === 'down' && n < 200) {
      d.run(1, () => every && n % every < every / 2);
      n++;
    }
    const at = n;
    for (let i = 0; i < 30; i++) {
      d.run(1, () => every && n++ % every < every / 2);
    }
    assert(!d.me.miss && d.me.state !== 'down', 'mashing should not cost you');
    return at / 60;
  };
  const still = up(0);
  const slow = up(12);
  const fast = up(6);
  assert(slow < still - 0.15 && fast < slow, `${still}, ${slow}, ${fast}`);
  assert(fast > still * 0.5, 'only a little');
}
{
  // The same after a real tackle, where you're sliding as well. Faster mashing must never be slower
  const time = (hp, rate, seed) => {
    const { s, me, foe } = duel(4);
    s.rng = seed * 7919 + 1;
    me.hp = hp;
    foe.face = 0;
    foe.sprint = 1;
    let from = 0;
    for (let i = 0; i < 400; i++) {
      foe.input = { x: 0, z: i < 5 ? 1 : 0, fire: i < 3 };
      me.input = { x: 0, z: 0, fire: !!from && !!rate && i % rate < 3 };
      s.step();
      if (!from && me.state === 'down') {
        from = i;
      }
      if (from && me.state === 'up') {
        return i - from;
      }
    }
    return 400;
  };
  for (const hp of [HP, 20]) {
    const [none, slow, fast] = [0, 15, 7].map(
      (r) => Array.from({ length: 20 }, (_, i) => time(hp, r, i)).reduce((a, b) => a + b) / 20 / 60,
    );
    console.log(
      `on the floor at ${hp} health: ${none.toFixed(2)} s, ${slow.toFixed(2)} mashing slowly, ${fast.toFixed(2)} fast`,
    );
    assert(slow < none * 0.95 && fast < slow && fast > none * 0.45);
  }
}
{
  // Celebrations: every one plays out, near a teammate they're in it too, and the team that conceded can't
  const seenKinds = new Set();
  for (let k = 0; k < 60 && seenKinds.size < 7; k++) {
    const s = newSim();
    s.newMatch();
    for (const p of s.players) {
      p.human = true;
    }
    s.rng = k * 7919 + 3;
    const [me, , mate2, other] = s.players;
    const mate = s.players[1];
    const close = k % 2;
    while (s.phase !== 'play') {
      s.step();
    }
    me.body.setTranslation({ x: 0, y: 0.9, z: -8 }, true);
    mate.body.setTranslation({ x: close ? 2.5 : 0, y: 0.9, z: close ? -7 : 14 }, true);
    mate2.body.setTranslation({ x: 9, y: 0.9, z: 14 }, true);
    other.body.setTranslation({ x: -9, y: 0.9, z: 14 }, true);
    s.lastTouch = me;
    s.owner = null;
    s.ball.setTranslation({ x: 0, y: 0.6, z: -18 }, true);
    s.step();
    assert.equal(s.phase, 'goal');
    assert.equal(s.players[0].state, 'up', 'scorers should be on their feet');
    let name = '';
    let slap = false;
    for (let i = 0; i < 195; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      other.input.fire = i < 3;
      s.step();
      for (const e of s.events.splice(0)) {
        if (e.type === 'party') {
          assert.equal(e.by, 0);
          name = e.name;
          assert.equal(e.victim, close ? 1 : -1);
          assert.equal(mate.act?.kind === 'party', !!close);
        }
        slap ||= e.type === 'slap';
      }
    }
    assert(name, 'the scorer should celebrate without being asked');
    seenKinds.add(name);
    assert.equal(slap, name === 'five');
    assert.notEqual(other.act?.kind, 'party');
    assert(!me.act && !mate.act, name + ' should be over');
    assert.equal(me.hp, HP);
  }
  assert.equal(seenKinds.size, 7, [...seenKinds].join());
}
{
  // Chasing whoever has the ball: faster from behind, until you're close. Never in front of them, and running
  // with the ball is a little slower They run at +z with the ball, and you're gap metres behind them, or in
  // front if it's negative
  const pace = (gap, ball = true) => {
    const { s, me, foe } = duel();
    me.body.setTranslation({ x: 0, y: 0.9, z: -8 }, true);
    foe.body.setTranslation({ x: 0, y: 0.9, z: -8 + gap }, true);
    if (ball) {
      s.ball.setTranslation({ x: 0, y: 0.42, z: -7 + gap }, true);
      s.owner = foe;
    }
    for (let i = 0; i < 25; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      me.input.z = foe.input.z = 0.7;
      s.step();
    }
    return [me, foe].map((p) => p.body.linvel().z);
  };
  const [even, free] = pace(6, false);
  assert(pace(6)[0] > even * 1.2, 'behind the ball you catch up');
  assert(pace(1.6)[0] < even * 1.02, 'but not once you are close');
  assert(pace(-4)[0] < even * 1.02, 'nor from in front');
  const slow = pace(6)[1] / free;
  assert(slow > 0.92 && slow < 0.98, `with the ball: ${slow}`);
}
{
  // With the ball a dodge takes most of your breath, and without enough you don't get one
  const go = (wind, ball) => {
    const d = as(null, 9);
    d.me.wind = wind;
    if (ball) {
      d.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true);
      d.s.owner = d.me;
    }
    for (let i = 0; i < 6; i++) {
      d.tick({ z: -0.7, dodge: i > 1 && i < 4, way: 0 });
    }
    return d;
  };
  const a = go(1, true);
  assert(a.has('step'));
  assert(Math.abs(a.me.wind - (1 - BALL_DODGE)) < 0.01);
  assert.equal(a.s.owner, a.me, 'you keep the ball');
  const b = go(BALL_DODGE - 0.1, true);
  assert(
    !b.has('step') && b.has('nope') && !b.has('puffed'),
    'not enough breath, and it should say so quietly',
  );
  const c = go(BALL_DODGE - 0.1, false);
  assert(c.has('step'), 'plenty without the ball');
  assert(Math.abs(c.me.wind - (BALL_DODGE - 0.1 - DODGE.step.cost)) < 0.02);
  assert(!go(DODGE.step.cost - 0.1, false).has('step'));
}
{
  // Swinging at nothing costs breath, landing one doesn't
  const a = duel();
  a.run(12, (i) => i < 3);
  assert.equal(a.me.wind, 1, 'a punch that lands should be free');
  const b = duel(6);
  b.run(20, (i) => i < 3);
  assert(b.me.wind < 0.85, 'a miss should cost breath');
}
console.log('combat ok: combo, healing, knockout, whiffs, breath, dodges, celebrations');
