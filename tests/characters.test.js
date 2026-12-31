// Every character's moves, one at a time, and the crates they come in. The coach has his own file.
import assert from 'node:assert/strict';
import { as, dash, duel, swing } from './duel.js';
import { HP } from '../sim/rules.js';
import { ITEMS, draw } from '../sim/items.js';

{
  // Luchador: lariat, carry, throw. Aimed at a goal, they go in it
  const { s, me, foe, tick, has, seen } = as('luchador');
  me.body.setTranslation({ x: 0, y: 0.9, z: -11 }, true);
  foe.body.setTranslation({ x: 0, y: 0.9, z: -12.6 }, true);
  s.owner = foe;
  for (let i = 0; i < 25 && !has('lift'); i++) {
    tick(swing(i));
  }
  assert(has('lift'), 'should pick them up');
  assert.equal(foe.state, 'held');
  assert.notEqual(s.owner, foe, 'they should lose the ball');
  for (let i = 0; i < 15; i++) {
    tick();
  }
  assert(foe.body.translation().y > 2, 'overhead');
  for (let i = 0; i < 90; i++) {
    tick({ fire: i < 3 });
  }
  assert.equal(seen.find((e) => e.type === 'hit')?.kind, 'throw');
  assert(has('delivered'), 'thrown at the goal, they should go in');
  assert.equal(me.ammo, 4);
  assert(foe.hp < HP);
}
{
  // Mashing gets you out, and leaves the luchador dizzy
  const { me, foe, tick, has } = as('luchador');
  for (let i = 0; i < 25 && !has('lift'); i++) {
    tick(swing(i));
  }
  let n = 0;
  while (!has('escape') && n < 200) {
    tick({}, { kick: n++ % 6 < 3 });
  }
  assert(n < 70, `mashing took ${n} ticks`);
  assert.equal(me.state, 'stun');
  assert.equal(foe.state, 'up');
  assert.equal(foe.hp, HP);
}
{
  // Running at nobody costs you
  const { me, tick } = as('luchador', 9);
  for (let i = 0; i < 30; i++) {
    tick(swing(i));
  }
  assert(me.slow > 0.2 && me.wind < 1, 'a missed lariat should cost you');
  assert.equal(me.ammo, 5);
}
{
  // Parry: a punch, a tackle and another lariat all end with the attacker on the floor and the luchador
  // untouched
  for (const [name, gap, item, theirs] of [
    ['punch', 1.6, null, (i) => ({ fire: i >= 4 && i < 7 })],
    ['tackle', 3.5, null, (i) => ({ z: 1, fire: i >= 2 && i < 5 })],
    ['lariat', 3, 'luchador', (i) => ({ z: 0.7, fire: i >= 2 && i < 5 })],
  ]) {
    const { me, foe, tick, has, seen } = as('luchador', gap);
    foe.face = 0;
    foe.item = item;
    foe.ammo = 5;
    if (name === 'tackle') {
      foe.sprint = 1;
    }
    for (let i = 0; i < 70; i++) {
      tick({ fire: i < 3 }, theirs(i));
    }
    assert(has('reverse'), `should reverse a ${name}`);
    const hit = seen.find((e) => e.type === 'hit');
    assert.equal(hit?.kind, 'reversal');
    assert.equal(hit.victim, 2);
    assert.equal(foe.state, 'down', name);
    assert.equal(me.hp, HP, name);
    assert.equal(me.state, 'up');
    assert(foe.hp < HP);
    assert(foe.body.translation().z > me.body.translation().z, 'they should land behind');
  }
  const late = as('luchador');
  late.foe.face = 0;
  for (let i = 0; i < 60; i++) {
    late.tick({ fire: i < 3 }, { fire: i > 32 && i < 36 });
  }
  assert(!late.has('reverse') && late.has('stun'), 'too early, and you should still get hit');
  const idle = as('luchador', 9);
  for (let i = 0; i < 45; i++) {
    idle.tick({ fire: i < 3 });
  }
  assert(idle.me.wind < 1 && idle.me.slow > 0 && idle.me.ammo === 5, 'a parry nobody swings at is a miss');
}
{
  // Bullets bounce off a parry, even at the head, and a cannonball gets caught
  const a = as('luchador', 6);
  a.foe.item = 'gun';
  a.foe.ammo = 6;
  a.foe.face = 0;
  for (let i = 0; i < 40; i++) {
    a.tick({ fire: i >= 5 && i < 8 }, { z: 0.4, fire: i < 3 });
  }
  assert(a.has('shot') && a.has('block') && !a.has('stun'), 'a bullet should bounce off');
  assert.equal(a.me.hp, HP);
  const b = as('luchador', 9);
  b.s.ball.setTranslation({ x: 0, y: 1, z: 0 }, true);
  b.s.ball.setLinvel({ x: 0, y: 2, z: 30 }, true);
  b.s.hot = { by: b.foe, t: 1.6, age: 1, hit: new Set(), toss: false };
  for (let i = 0; i < 20; i++) {
    b.tick({ fire: i < 3 });
  }
  assert(b.has('heft'), 'should catch it');
  assert.equal(b.s.owner, b.me);
  assert(b.s.ball.translation().y > 2);
  assert.equal(b.me.hp, HP);
}
{
  // The ball: hoist your own or scoop up a loose one, then throw it at a goal or at someone's head
  for (const own of [true, false]) {
    const { s, me, foe, tick, has } = as('luchador');
    foe.body.setTranslation({ x: 9, y: 0.9, z: 10 }, true);
    me.body.setTranslation({ x: 0, y: 0.9, z: -8 }, true);
    s.ball.setTranslation({ x: 0, y: 0.42, z: own ? -8.9 : -11 }, true);
    if (own) {
      s.owner = me;
    } else {
      me.noGrab = 0;
    }
    for (let i = 0; i < 25 && !has('heft'); i++) {
      tick(swing(i));
    }
    assert(has('heft'), 'should pick up the ball');
    for (let i = 0; i < 12; i++) {
      tick();
    }
    assert(s.ball.translation().y > 2 && s.owner === me, 'overhead');
    for (let i = 0; i < 60 && !has('goal'); i++) {
      tick({ fire: i < 3 });
    }
    assert(has('goal'), 'thrown at the goal, it should go in');
  }
  const { s, me, foe, tick, has, seen } = as('luchador', 7);
  s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true);
  s.owner = me;
  me.face = Math.PI;
  me.body.setTranslation({ x: 0, y: 0.9, z: 4 }, true);
  for (let i = 0; i < 60; i++) {
    tick({ z: i < 3 ? -0.7 : 0, fire: i < 3 || (i > 20 && i < 24) });
  }
  assert(has('heft'));
  assert.equal(seen.find((e) => e.type === 'hit')?.kind, 'dodgeball');
  assert.equal(foe.state, 'down');
}
{
  // Knock a luchador over and the ball comes loose
  const { s, me, foe, tick, has } = as('luchador', 3);
  s.owner = me;
  me.state = 'act';
  me.act = { kind: 'carry', n: 0, t: 3, dur: 3, hits: new Set() };
  foe.face = 0;
  foe.sprint = 1;
  for (let i = 0; i < 25; i++) {
    tick({}, { z: 1, fire: i < 3 });
  }
  assert.equal(me.state, 'down');
  assert.notEqual(s.owner, me);
  assert(!has('goal'));
}
{
  // Throw someone at their teammate and both go down
  const { s, me, foe, seen, has } = as('luchador');
  const pal = s.players[3];
  me.body.setTranslation({ x: 0, y: 0.9, z: 4 }, true);
  pal.body.setTranslation({ x: 0.8, y: 0.9, z: -2 }, true);
  me.state = 'act';
  me.act = { kind: 'carry', n: 0, t: 1.5, dur: 1.8, hits: new Set([foe]) };
  foe.state = 'held';
  for (let i = 0; i < 50; i++) {
    for (const p of s.players) {
      p.input = { x: 0, z: 0 };
    }
    me.input.fire = i > 2 && i < 6;
    s.step();
    seen.push(...s.events.splice(0));
  }
  assert.deepEqual(
    seen.filter((e) => e.type === 'hit').map((e) => [e.kind, e.victim, e.by]),
    [
      ['throw', 2, 0],
      ['bowled', 3, 0],
    ],
  );
  assert.equal(pal.state, 'down');
  assert(pal.hp < HP);
  assert(!has('escape'));
}
{
  // The same dive for everyone, with a different ending. Bare-handed it's still the tackle
  const a = dash(null);
  a.go(40);
  assert(a.has('dive'));
  assert.equal(a.seen.find((e) => e.type === 'hit')?.kind, 'tackle');
  const b = dash('luchador', 5.6);
  const pal = b.s.players[3];
  pal.body.setTranslation({ x: 2, y: 0.9, z: -4.5 }, true);
  b.foe.body.setTranslation({ x: -2, y: 0.9, z: -4.7 }, true);
  b.go(44);
  assert(b.has('quake'));
  assert(b.seen.filter((e) => e.type === 'stun').length === 2, 'an elbow drop should shake everyone nearby');
  assert.equal(b.me.ammo, 5, 'the dive is free');
  assert(!b.me.missT, 'and not count as a miss');
  const c = dash('magician');
  c.s.ball.setTranslation({ x: 0, y: 0.42, z: 1.7 }, true);
  c.s.owner = c.foe;
  c.foe.face = 0;
  const z = c.foe.body.translation().z;
  for (let i = 0; i < 40 && !c.has('blink'); i++) {
    c.go(1);
  }
  if (!c.has('blink')) {
    c.go(40);
  }
  assert(c.has('blink'));
  assert(c.me.body.translation().z < z - 0.8, 'should come out behind them');
  assert.equal(c.s.owner, c.me, 'with the ball');
  assert(!c.seen.some((e) => e.type === 'hit'));
  const d = dash('gun');
  d.go(20);
  assert(d.has('lasso'));
  assert.equal(d.foe.state, 'held');
  d.go(20);
  assert(d.foe.body.translation().z > d.me.body.translation().z + 1, 'should be dragged behind');
  d.go(45);
  assert.equal(d.seen.find((e) => e.type === 'hit')?.kind, 'dragged');
  assert.equal(d.me.ammo, 5, 'the dive is free');
  const e = dash('gun');
  e.go(20);
  e.go(50, (i) => ({ kick: i % 8 < 4 }));
  assert(e.has('escape') && !e.seen.some((x) => x.type === 'hit'), 'mashing should break the rope');
  assert.equal(e.foe.hp, HP);
}
{
  // A dive at nothing ends on your face. Any dodge started before it arrives beats it, straight at it included
  const a = dash(null, 12);
  a.go(45);
  assert.equal(a.me.state, 'down');
  assert.equal(a.me.hp, HP, 'it hurts nothing but your pride');
  assert.equal(a.me.stats.tripped, 1);
  for (const way of [0, Math.PI / 2, Math.PI]) {
    const b = dash(null, 5);
    b.go(45, (i) => ({ dodge: i > 14 && i < 18, way }));
    assert(b.foe.hp === HP && (way === Math.PI / 2 || b.has('ole')), `dodging ${way} should beat a dive`);
    assert.equal(b.me.state, 'down', 'and leave them on the floor');
  }
}
{
  // All of them can be dodged and parried
  for (const item of ['gun', 'magician']) {
    const a = dash(item);
    a.go(25, (i) => ({ dodge: i > 4 && i < 8, way: Math.PI / 2 }));
    assert(!a.has('lasso') && !a.has('blink'), `a dodge should beat the ${item}`);
    const b = dash(item);
    b.foe.item = 'luchador';
    b.foe.ammo = 5;
    b.foe.face = 0;
    b.go(60, (i) => ({ fire: i < 3 }));
    assert(
      !b.has('lasso') && !b.has('blink') && (b.has('reverse') || b.has('block')),
      `a parry should beat the ${item}`,
    );
  }
}
{
  // Magician: swap places, and take the ball with you. Dodging it at the right moment works
  for (const dodge of [false, true]) {
    const { s, me, foe, tick, has } = as('magician', 9);
    const a = { ...me.body.translation() };
    const b = { ...foe.body.translation() };
    s.ball.setTranslation({ x: b.x, y: 0.42, z: b.z + 0.9 }, true);
    s.owner = foe;
    foe.face = 0;
    for (let i = 0; i < 28; i++) {
      tick({ z: i < 3 ? -0.5 : 0, fire: i < 3 }, { dodge: dodge && i > 21, way: Math.PI / 2 });
    }
    if (dodge) {
      assert(has('fizzle') && has('ole') && !has('swap'), 'a dodge should beat a swap');
      continue;
    }
    assert(has('swap'));
    assert(
      Math.abs(me.body.translation().z - b.z) < 0.6 && Math.abs(foe.body.translation().z - a.z) < 1.2,
      'they should trade places',
    );
    assert.equal(s.owner, me, 'and the ball should change hands');
    assert.equal(foe.state, 'stun');
  }
}
{
  // Magician, standing: lift the ball from a distance, then a flick sends it instead of dodging
  const lift = (setup = () => {}) => {
    const d = as('magician', 9);
    d.s.ball.setTranslation({ x: 5, y: 0.42, z: 2 }, true);
    d.s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    setup(d);
    return d;
  };
  const DODGES = ['hop', 'step', 'roll'];
  const a = lift();
  for (let i = 0; i < 50; i++) {
    a.tick({ fire: i < 3 });
  }
  assert(a.has('levitate'));
  assert.equal(a.s.owner, a.me);
  const b = a.s.ball.translation();
  assert(b.y > 1.5 && Math.abs(b.x - 5) < 0.6, 'it should float where it was');
  assert.equal(a.s.label(a.me, 'fire'), 'Flick it!');
  assert(a.s.wantsFlick(a.me));
  a.tick({ dodge: true, way: -Math.PI / 2 });
  a.tick();
  assert(a.has('fling') && !DODGES.some(a.has), 'the flick belongs to the ball');
  assert(a.s.ball.linvel().x < -20, 'and picks the way');
  assert.equal(a.me.ammo, 4);
  for (let i = 0; i < 60; i++) {
    a.tick();
  }
  a.tick({ dodge: true, way: 0 });
  a.tick();
  assert(a.has('hop'), 'with nothing floating, a flick is a dodge again');
  const early = lift();
  for (let i = 0; i < 24; i++) {
    early.tick({ fire: i < 3, dodge: i > 5 && i < 8, way: Math.PI });
  }
  assert(early.has('fling') && !DODGES.some(early.has), 'a flick a little early should wait for the ball');
  const goal = lift((d) => {
    d.s.ball.setTranslation({ x: 0, y: 0.42, z: -4 }, true);
    d.foe.body.setTranslation({ x: -8, y: 0.9, z: 0 }, true);
  });
  for (let i = 0; i < 120; i++) {
    goal.tick({ fire: i < 3 || (i > 60 && i < 63) });
  }
  assert(goal.has('goal'), 'Fire again should send it too, and it can score');
  const steal = (d) => {
    d.s.ball.setTranslation({ x: 0, y: 0.42, z: -4 }, true);
    d.s.owner = d.foe;
    d.foe.face = 0;
  };
  const c = lift(steal);
  for (let i = 0; i < 40; i++) {
    c.tick({ fire: i < 3 });
  }
  assert.equal(c.s.owner, c.me, 'it should come off their feet');
  c.tick({ dodge: true, way: Math.PI });
  for (let i = 0; i < 40; i++) {
    c.tick();
  }
  assert.equal(c.seen.find((e) => e.type === 'hit')?.kind, 'dodgeball', 'and flatten whoever it meets');
  const e = lift(steal);
  for (let i = 0; i < 40; i++) {
    e.tick({ fire: i < 3 }, { dodge: i > 12, way: Math.PI / 2 });
  }
  assert(e.has('ole') && e.has('fizzle') && !e.has('levitate'), 'a dodge should beat it');
  const f = lift();
  for (let i = 0; i < 190; i++) {
    f.tick({ fire: i < 3 });
  }
  assert(
    !f.has('fling') && !f.s.owner && f.me.state === 'up' && f.me.ammo === 4,
    'wait too long and it drops',
  );
}
{
  // Uses: the strong moves cost one, one risky move gives one back, and never past the starting number
  const full = ITEMS.luchador.ammo;
  const parry = (ammo) => {
    const d = as('luchador');
    d.me.ammo = ammo;
    d.foe.face = 0;
    for (let i = 0; i < 70; i++) {
      d.tick({ fire: i < 3 }, { fire: i >= 4 && i < 7 });
    }
    assert(d.has('reverse'));
    return d.me.ammo;
  };
  assert.equal(parry(1), 2, 'a parry should give one back');
  {
    const d = as('luchador');
    d.me.ammo = 2;
    d.foe.face = 0;
    for (let i = 0; i < 70; i++) {
      d.tick({ fire: i < 3 }, { fire: i >= 4 && i < 7 });
    }
    assert.equal(d.seen.filter((e) => e.type === 'regain').length, 1, 'and say so, once');
  }
  assert.equal(parry(full), full, 'but not a spare');
  const clang = as('luchador', 6);
  clang.me.ammo = 1;
  clang.foe.item = 'gun';
  clang.foe.ammo = 3;
  clang.foe.face = 0;
  for (let i = 0; i < 60; i++) {
    clang.tick({ fire: i >= 5 && i < 8 }, { z: 0.4, fire: i < 3 });
  }
  assert(clang.has('block'));
  assert.equal(clang.me.ammo, 2, 'bullets count too');
  const rope = dash('gun');
  rope.me.ammo = 1;
  rope.go(85);
  assert(rope.has('lasso'));
  assert.equal(rope.me.ammo, 2, 'a full drag gives a bullet back');
  const snap = dash('gun');
  snap.me.ammo = 1;
  snap.go(20);
  snap.go(50, (i) => ({ kick: i % 8 < 4 }));
  assert(snap.has('escape'));
  assert.equal(snap.me.ammo, 1, 'not if they break free');
  for (const had of [true, false]) {
    const c = dash('magician');
    c.me.ammo = 1;
    if (had) {
      c.s.ball.setTranslation({ x: 0, y: 0.42, z: 1.7 }, true);
      c.s.owner = c.foe;
      c.foe.face = 0;
    }
    c.go(40);
    assert(c.has('blink'));
    assert.equal(c.me.ammo, had ? 2 : 1, 'only a blink that steals the ball gives one back');
  }
  // A grab costs one even if you never throw, or they get out
  const free = as('luchador');
  for (let i = 0; i < 25 && !free.has('lift'); i++) {
    free.tick(swing(i));
  }
  assert.equal(free.me.ammo, 4);
  for (let n = 0; !free.has('escape') && n < 200; n++) {
    free.tick({}, { kick: n % 6 < 3 });
  }
  assert.equal(free.me.ammo, 4);
  const hog = as('luchador', 9);
  hog.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true);
  hog.s.owner = hog.me;
  for (let i = 0; i < 200; i++) {
    hog.tick(i < 3 ? swing(i) : {});
  }
  assert(hog.has('heft') && !hog.me.act);
  assert.equal(hog.me.ammo, 4, 'so does carrying the ball about');
  // The last one lets you finish the move first
  const last = as('luchador');
  last.me.ammo = 1;
  for (let i = 0; i < 25 && !last.has('lift'); i++) {
    last.tick(swing(i));
  }
  for (let i = 0; i < 15; i++) {
    last.tick();
  }
  assert(last.me.item === 'luchador' && !last.has('empty'), 'still a luchador while they are overhead');
  for (let i = 0; i < 12; i++) {
    last.tick({ fire: i < 3 });
  }
  assert(
    last.seen.some((e) => e.kind === 'throw') && last.has('empty') && !last.me.item,
    'and nobody after the throw',
  );
  const hit = as('luchador', 3);
  hit.me.ammo = 0;
  hit.s.owner = hit.me;
  hit.me.state = 'act';
  hit.me.act = { kind: 'carry', n: 0, t: 3, dur: 3, hits: new Set() };
  hit.foe.face = 0;
  hit.foe.sprint = 1;
  for (let i = 0; i < 25; i++) {
    hit.tick({}, { z: 1, fire: i < 3 });
  }
  assert(
    hit.me.state === 'down' && !hit.me.item && !hit.s.items.length,
    'floored on the last one, there is nothing left to drop',
  );
  // Every kickoff takes one
  const k = as('magician').s;
  const m = k.players[0];
  m.ammo = 2;
  k.kickoff();
  assert.equal(m.ammo, 1);
  k.kickoff();
  assert(!m.item && !m.ammo);
}
{
  // Characters keep their own move up close: no hidden combo. The one exception is a banana peel, which
  // anyone can punch
  for (const item of ['gun', 'luchador', 'magician']) {
    const d = as(item, 1.4);
    d.me.face = Math.PI;
    d.me.input = { x: 0, z: -0.6 };
    assert.equal(d.s.label(d.me, 'fire'), ITEMS[item].moves.jog);
    d.s.prank = { kind: 0, x: 0, z: 2.6, vx: 0, vz: 0, sx: 14, sz: 0, t: 3, by: -1, has: 0 };
    assert.equal(d.s.label(d.me, 'fire'), 'Punch');
  }
}
{
  // With the ball, Fire is one move at any speed, and never throws the ball away
  const on = (item, gap = 3) => {
    const d = as(item, gap);
    const q = d.me.body.translation();
    d.me.ammo = 3;
    d.me.face = Math.PI;
    d.s.ball.setTranslation({ x: q.x, y: 0.42, z: q.z - 1 }, true);
    d.s.owner = d.me;
    d.go = (n, mine = () => ({}), theirs = () => ({})) => {
      for (let i = 0; i < n; i++) {
        d.tick(mine(i), theirs(i));
      }
    };
    d.hit = () => d.seen.find((e) => e.type === 'hit');
    return d;
  };
  const tap = (z) => (i) => ({ z, fire: i < 3 });
  for (const [item, name] of [
    [null, 'Barge'],
    ['gun', 'Rodeo'],
    ['luchador', 'Overhead'],
    ['magician', 'Under the hat'],
  ]) {
    for (const z of [0, -0.7, -1]) {
      const d = on(item, 9);
      d.me.input = { x: 0, z };
      if (z === -1) {
        d.me.sprint = 1;
      }
      assert.equal(d.s.label(d.me, 'fire'), name);
      d.go(20, tap(z));
      assert(!d.has('dive') && d.s.owner === d.me, `${name} at ${z} should keep the ball`);
    }
  }
  // Barge: through them with the ball. A dodge makes you lose it, and it takes breath
  const a = on(null);
  a.go(40, tap(-0.7));
  assert.equal(a.hit()?.kind, 'barge');
  assert.equal(a.s.owner, a.me);
  assert(a.me.wind < 0.55, 'one, then a wait');
  const b = on(null);
  b.go(40, tap(-0.7), (i) => ({ dodge: i === 10, way: 0 }));
  assert(b.has('ole') && b.has('fumble') && !b.hit());
  assert.notEqual(b.s.owner, b.me);
  for (const way of [Math.PI / 2, -Math.PI / 2]) {
    const side = on(null);
    side.go(40, tap(-0.7), (i) => ({ dodge: i === 10, way }));
    assert(side.has('fumble') && !side.hit(), 'sideways works too');
  }
  const c = on(null);
  c.me.wind = 0.2;
  c.go(10, tap(-0.7));
  assert(c.has('nope') && !c.has('crouch') && c.s.owner === c.me);
  // Rodeo: floors anyone who comes close, then goes where you flick. The ball button works as well
  const d = on('gun', 2.2);
  d.go(70, tap(0));
  assert.equal(d.hit()?.kind, 'dodgeball');
  assert.equal(d.s.owner, d.me);
  assert.equal(d.me.ammo, 2);
  assert.equal(d.s.label(d.me, 'fire'), 'Flick it!');
  assert(d.s.wantsFlick(d.me));
  d.go(3, (i) => ({ dodge: i === 0, way: Math.PI / 2 }));
  assert(d.has('fling') && !d.has('hop'));
  assert(d.s.ball.linvel().x > 20 && !d.s.owner);
  const e = on('gun', 9);
  e.go(50, (i) => ({ fire: i < 3, kick: i > 40 && i < 45, to: -Math.PI / 2 }));
  assert(e.has('fling') && e.s.ball.linvel().x < -20, 'letting go of the ball button sends it too');
  const long = on('gun', 9);
  long.go(130, tap(0));
  assert(
    long.has('dizzy') && long.s.owner !== long.me && long.me.state === 'stun',
    'hang on and you drop it',
  );
  const under = on('gun', 4.2);
  under.foe.face = 0;
  under.go(75, tap(0), (i) => {
    if (i === 28) {
      under.foe.sprint = 1;
    }
    return { z: i > 27 ? 1 : 0, fire: i > 28 && i < 31 };
  });
  assert.equal(under.hit()?.kind, 'tackle', 'a dive goes under the ball');
  assert.notEqual(under.s.owner, under.me);
  const early = on('gun', 9);
  early.go(40, (i) => ({ fire: i < 3, dodge: i === 6, way: Math.PI / 2 }));
  assert(early.has('fling'), 'an early flick waits');
  // Under the hat: nobody can nick it, a hit knocks it out, and otherwise it comes back to your feet
  const f = on('magician', 3);
  f.go(60, tap(0));
  assert.equal(f.s.owner, f.me);
  assert(f.s.ball.translation().y > 1.8);
  f.go(140);
  assert(!f.me.act && f.s.ball.translation().y < 0.9 && f.s.owner === f.me);
  const g = on('magician', 2);
  g.foe.face = 0;
  g.go(60, tap(0), (i) => ({ fire: i > 25 && i < 28 }));
  assert.notEqual(g.s.owner, g.me, 'punch him and it falls out');
  const h = on('magician', 9);
  h.go(60, (i) => ({ fire: i < 3, dodge: i === 40, way: Math.PI / 2 }));
  assert(h.has('fling') && h.s.ball.linvel().x > 15);
  // Thrown from overhead, it hits someone close instead of going over them
  for (const gap of [2, 3, 5]) {
    const k = on('luchador', gap);
    k.go(60, (i) => ({ fire: i < 3 || (i > 25 && i < 28) }));
    assert.equal(k.hit()?.kind, 'dodgeball', `from ${gap} m`);
  }
}
{
  // Crates: blue ones never hold anyone rare, gold ones sometimes do
  const seen = { box: {}, gold: {} };
  let id = 0;
  for (const kind of ['box', 'gold']) {
    for (let i = 0; i < 150; i++) {
      seen[kind][
        draw(kind === 'gold', () => {
          id = (id * 9301 + 49297) % 233280;
          return id / 233280;
        })
      ] = 1;
    }
  }
  assert(!Object.keys(seen.box).some((k) => ITEMS[k].rare), 'a blue crate gave a rare character');
  assert(
    Object.keys(seen.gold).some((k) => ITEMS[k].rare) && Object.keys(seen.gold).some((k) => !ITEMS[k].rare),
    'a gold crate should be able to give either',
  );
  const crate = () => {
    const d = duel();
    d.s.items = [{ id: 1, kind: 'gold', x: 0, z: 4, ammo: 0, t: 1, sx: 0, sy: 1, sz: 4 }];
    d.run(3);
    assert(d.me.roll > 0 && !d.me.item, 'the reel should spin');
    return d;
  };
  const a = crate();
  a.run(120);
  assert(ITEMS[a.me.item] && a.me.ammo === ITEMS[a.me.item].ammo, 'and land on someone');
  const b = crate();
  b.me.hp = 1;
  b.me.face = 0;
  for (let i = 0; i < 25; i++) {
    for (const p of b.s.players) {
      p.input = { x: 0, z: 0 };
    }
    b.foe.face = 0;
    b.foe.input.fire = i < 3;
    b.s.step();
  }
  assert(b.me.state === 'down' && !b.me.roll && !b.me.item, 'floored mid-spin, you lose it');
  assert.equal(b.s.items[0]?.kind, 'gold', 'and it goes back on the court');
}
{
  // Holding its icon tosses your character behind you, uses and all. A tap doesn't, holding Kick doesn't, and
  // neither does it in the dev menu
  const a = as('magician', 9);
  a.me.ammo = 3;
  for (let i = 0; i < 30; i++) {
    a.tick({ drop: i % 10 < 5 });
  }
  for (let i = 0; i < 60; i++) {
    a.tick({ kick: true });
  }
  assert.equal(a.me.item, 'magician', 'neither should toss it');
  const z = a.me.body.translation().z;
  for (let i = 0; i < 50; i++) {
    a.tick({ drop: true });
  }
  assert(!a.me.item && a.has('drop'));
  assert.equal(a.s.items[0].kind, 'magician');
  assert.equal(a.s.items[0].ammo, 3);
  assert(a.s.items[0].z > z + 2, 'it should land behind you');
  for (let i = 0; i < 90; i++) {
    a.tick({ z: -0.3 });
  }
  assert(!a.me.item, 'and not come straight back');
  const b = as('magician', 9);
  b.s.tune.cast = 3;
  for (let i = 0; i < 60; i++) {
    b.tick({ drop: true });
  }
  assert.equal(b.me.item, 'magician');
}
{
  // Set in the dev menu: always that character, and it never runs out
  const { s, me, run } = duel();
  s.tune.cast = 3;
  run(1);
  assert.equal(me.item, 'magician');
  run(200, (i) => i % 90 < 3);
  assert.equal(me.ammo, ITEMS.magician.ammo);
}
console.log('characters ok: luchador, cowboy, magician, uses, crates');
