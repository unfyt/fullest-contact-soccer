// The combat and house rules, one at a time, from set positions.
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { createSim } from '../sim.js';
import { BALL_DODGE, DAMAGE, DODGE, HP, PICK_TIME, ROUND } from '../sim/rules.js';
import { ITEMS, draw } from '../sim/items.js';
import { TWISTS, TWIST_IDS } from '../sim/twists.js';
await RAPIER.init();

// Two people facing each other, everyone else far away and still
function duel(gap = 1.6) {
  const s = createSim(RAPIER); s.newMatch(); for (const p of s.players) p.human = true;
  while (s.phase !== 'play') s.step();
  const put = (i, x, z) => s.players[i].body.setTranslation({ x, y: 0.9, z }, true);
  put(0, 0, 4); put(2, 0, 4 - gap); put(1, -9, 14); put(3, 9, -14); s.ball.setTranslation({ x: 9, y: 1, z: 13 }, true); s.itemT = s.prankT = 999;
  const [me, , foe] = s.players; me.face = Math.PI; const seen = [];
  const run = (ticks, fire = () => false) => { for (let i = 0; i < ticks; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.fire = fire(i); s.step(); seen.push(...s.events.splice(0)); } };
  return { s, me, foe, seen, run };
}
const mash = i => i % 8 < 3;

{ // Punch, punch, haymaker
  const { foe, me, seen, run } = duel(); run(60, mash);
  assert.deepEqual(seen.filter(e => e.type === 'stun').map(e => e.n), [0, 1], 'two punches should stagger');
  assert.equal(seen.find(e => e.type === 'hit')?.kind, 'haymaker', 'the third should floor them'); assert.equal(foe.state, 'down');
  assert(Math.abs(foe.hp - (HP - DAMAGE.punch.reduce((a, b) => a + b))) < 0.01, `a full combo left ${foe.hp}`); assert.equal(me.stats.hits, 3);
}
{ // One punch alone doesn't floor anyone, and health comes back
  const { foe, seen, run } = duel(); run(30, i => i < 3); assert(!seen.some(e => e.type === 'hit'), 'one punch should only stagger'); const hurt = foe.hp; assert(hurt < HP);
  run(120); assert.equal(foe.hp, hurt, 'health should wait before coming back'); run(240); assert.equal(foe.hp, HP, 'then it should come back');
}
{ // Out of health: the long way down, then back at full
  const { foe, seen, run } = duel(); foe.hp = 5; run(20, i => i < 3); const hit = seen.find(e => e.type === 'hit');
  assert.equal(hit?.kind, 'ko'); assert(foe.t > 2, 'a knockout should last'); run(400); assert.equal(foe.state, 'up'); assert.equal(foe.hp, HP);
}
{ // Swinging at nothing
  const { me, foe, seen, run } = duel(); foe.body.setTranslation({ x: -9, y: 0.9, z: 10 }, true); run(20, i => i < 3); assert(me.slow > 0.2 && me.missT > 0, 'a miss should slow you'); run(200, mash);
  assert(seen.some(e => e.type === 'hit' && e.kind === 'trip' && e.victim === 0), 'three misses in a row should trip you'); assert(me.stats.tripped > 0);
}
{ // Holding the stick at full during a combo still gives a combo, not a tackle
  const { s, me, foe, seen } = duel(3.2); for (let i = 0; i < 90 && !seen.some(e => e.type === 'hit'); i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input = { x: 0, z: seen.some(e => e.type === 'stun') ? -1 : -0.7, fire: mash(i) }; s.step(); seen.push(...s.events.splice(0)); }
  assert(!seen.some(e => e.type === 'dive'), 'a combo should not turn into a tackle'); assert.equal(seen.find(e => e.type === 'hit')?.kind, 'haymaker'); assert.equal(foe.state, 'down');
}
{ // Sprinting runs out, and holding on doesn't bring it back
  const { s, me } = duel(); let far = 0; const go = (z, ticks) => { for (let i = 0; i < ticks; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.x = z * (me.body.translation().x > 6 ? (far = -1) : me.body.translation().x < -6 ? (far = 1) : far || (far = 1)); s.step(); } };
  s.players[2].body.setTranslation({ x: 0, y: 0.9, z: -14 }, true); const left = () => { me.body.setTranslation({ x: -8, y: 0.9, z: 4 }, true); far = 1; };
  left(); go(1, 45); assert(me.sprint > 0.5 && me.wind < 0.8, 'sprinting should use breath');
  go(1, 400); assert(me.spent && me.sprint === 0, 'you should run out, and stay out while you hold on'); go(0.7, 200); assert(!me.spent, 'easing off should bring it back'); left(); go(1, 45); assert(me.sprint > 0.5);
}
{ // Dodging: a step or a roll goes where you point, slips a punch, and costs breath
  for (const kind of ['step', 'roll']) {
    const { s, me, foe } = duel(2.2), seen = []; if (kind === 'roll') me.ran = 0.3; foe.face = 0;
    const tick = (mine, theirs) => { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input = { x: 0, z: 0, ...mine }; foe.input = { x: 0, z: 0, ...theirs }; s.step(); seen.push(...s.events.splice(0)); };
    const x = me.body.translation().x; tick({ x: 1, dodge: true }, { fire: true }); for (let i = 0; i < 25; i++) tick({}, {});
    assert(seen.some(e => e.type === kind), `should ${kind}`); assert(me.body.translation().x > x + 1.5, 'it should cover some ground'); assert(me.wind < 1); assert.equal(me.hp, HP, 'the punch should miss'); assert(!seen.some(e => e.type === 'stun'));
  }
  { // From standing: a hop, the way you face
    const { s, me, seen } = duel(); s.players[2].body.setTranslation({ x: 9, y: 0.9, z: 0 }, true); const z = me.body.translation().z; for (let i = 0; i < 25; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.dodge = i < 3; s.step(); seen.push(...s.events.splice(0)); }
    assert(seen.some(e => e.type === 'hop')); assert(me.body.translation().z < z - 1, 'a hop should go forward');
  }
  // Running up the court and flicking any other way: you go that way, and you're still running up the court after
  for (const kind of ['step', 'roll']) for (const [name, way] of [['left', -Math.PI / 2], ['right', Math.PI / 2], ['back', 0]]) {
    const { s, me, seen } = duel(); s.players[2].body.setTranslation({ x: 9, y: 0.9, z: -14 }, true); const stick = { x: 0, z: kind === 'roll' ? -1 : -0.7 }, tick = more => { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input = { ...stick, ...more }; s.step(); seen.push(...s.events.splice(0)); };
    for (let i = 0; i < 35; i++) tick({}); const a = me.body.translation(); for (let i = 0; i < 3; i++) tick({ dodge: true, way }); while (me.state === 'act') tick({}); tick({}); const b = me.body.translation(), v = me.body.linvel();
    assert(seen.some(e => e.type === kind), `should ${kind}`); assert((b.x - a.x) * Math.sin(way) + (b.z - a.z) * Math.cos(way) > 1.5, `a ${kind} ${name} should go ${name}`);
    if (name !== 'back') assert(b.z < a.z - 0.5, `a ${kind} ${name} should keep some of the run`); assert(v.z < -5 && Math.abs(v.x) < 2, `after a ${kind} ${name} you should still be running, got ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`);
  }
  { // Standing, a flick still picks the direction
    const { s, me } = duel(); const x = me.body.translation().x; for (let i = 0; i < 20; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; if (i < 3) me.input = { x: 0, z: 0, dodge: true, way: Math.PI / 2 }; s.step(); } assert(me.body.translation().x > x + 1, 'a hop should go where you flick');
  }
  { // A real double tap out of a sprint: let go for a fifth of a second, then tap
    const { s, me, seen, run } = duel(); s.players[2].body.setTranslation({ x: 9, y: 0.9, z: 0 }, true); for (let i = 0; i < 40; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.z = -1; s.step(); }
    run(12); me.input = { x: -1, z: 0, dodge: true }; s.step(); seen.push(...s.events.splice(0)); assert(seen.some(e => e.type === 'roll'), 'a double tap out of a sprint should roll');
  }
  const { s, me, foe } = duel(1.6); foe.face = 0; let ole = false; me.input = { x: 0, z: -1, dodge: true }; foe.input = { x: 0, z: 0, fire: true };      // straight through it
  for (let i = 0; i < 10; i++) { s.step(); ole ||= s.events.splice(0).some(e => e.type === 'ole' && e.by === 0); } assert(ole, 'slipping a hit should be noticed'); assert.equal(me.hp, HP);
}
{ // A ball nobody touches is dropped back in
  const { s, run, seen } = duel(); s.ball.setTranslation({ x: 9, y: 0.42, z: 0 }, true); s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); s.players.forEach((p, i) => p.body.setTranslation({ x: -9 + i, y: 0.9, z: 14 }, true)); run(400); assert(seen.some(e => e.type === 'dropball'));
}
{ // The hollow above the goal, where a ball once got wedged for good. Anywhere outside the court brings it back
  for (const [x, y, z] of [[0.645, 6.37, 18.8], [-9, 1, 18.6], [12.5, 2, 3]]) { const { s, run } = duel(); s.ball.setTranslation({ x, y, z }, true); s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); run(30); const b = s.ball.translation(); assert(Math.abs(b.x) < 11 && Math.abs(b.z) < 17, `a ball at ${x}, ${y}, ${z} should come back, and it's at ${b.x}, ${b.y}, ${b.z}`); }
}
{ // Frozen bots stay put, and carry on when let go
  const s = createSim(RAPIER); s.newMatch(); s.tune.freeze = 1; while (s.phase !== 'play') s.step(); const spots = () => s.players.map(p => p.body.translation()), was = spots(); for (let i = 0; i < 300; i++) s.step();
  spots().forEach((q, i) => assert(Math.hypot(q.x - was[i].x, q.z - was[i].z) < 0.1, 'a frozen bot moved')); s.tune.freeze = 0; for (let i = 0; i < 120; i++) s.step(); assert(spots().some((q, i) => Math.hypot(q.x - was[i].x, q.z - was[i].z) > 1), 'they should move again');
}
// ---------- Characters ----------
const as = (item, gap) => { const d = duel(gap); d.me.item = item; d.me.ammo = 5; d.tick = (mine = {}, theirs = {}) => { for (const p of d.s.players) p.input = { x: 0, z: 0 }; d.me.input = { x: 0, z: 0, ...mine }; d.foe.input = { x: 0, z: 0, ...theirs }; d.s.step(); d.seen.push(...d.s.events.splice(0)); }; d.has = type => d.seen.some(e => e.type === type); return d; };
const run3 = { z: -0.7 }, swing = i => ({ ...run3, fire: i < 3 });
{ // Luchador: lariat, carry, throw. Aimed at a goal, they go in it
  const { s, me, foe, tick, has, seen } = as('luchador'); me.body.setTranslation({ x: 0, y: 0.9, z: -11 }, true); foe.body.setTranslation({ x: 0, y: 0.9, z: -12.6 }, true); s.owner = foe;
  for (let i = 0; i < 25 && !has('lift'); i++) tick(swing(i)); assert(has('lift'), 'should pick them up'); assert.equal(foe.state, 'held'); assert.notEqual(s.owner, foe, 'they should lose the ball'); for (let i = 0; i < 15; i++) tick(); assert(foe.body.translation().y > 2, 'overhead');
  for (let i = 0; i < 90; i++) tick({ fire: i < 3 }); assert.equal(seen.find(e => e.type === 'hit')?.kind, 'throw'); assert(has('delivered'), 'thrown at the goal, they should go in'); assert.equal(me.ammo, 4); assert(foe.hp < HP);
}
{ // Mashing gets you out, and leaves the luchador dizzy
  const { me, foe, tick, has } = as('luchador'); for (let i = 0; i < 25 && !has('lift'); i++) tick(swing(i)); let n = 0; while (!has('escape') && n < 200) tick({}, { kick: n++ % 6 < 3 }); assert(n < 70, `mashing took ${n} ticks`); assert.equal(me.state, 'stun'); assert.equal(foe.state, 'up'); assert.equal(foe.hp, HP);
}
{ // Running at nobody costs you
  const { me, tick } = as('luchador', 9); for (let i = 0; i < 30; i++) tick(swing(i)); assert(me.slow > 0.2 && me.wind < 1, 'a missed lariat should cost you'); assert.equal(me.ammo, 5);
}
{ // Parry: a punch, a tackle and another lariat all end with the attacker on the floor and the luchador untouched
  for (const [name, gap, item, theirs] of [['punch', 1.6, null, i => ({ fire: i >= 4 && i < 7 })], ['tackle', 3.5, null, i => ({ z: 1, fire: i >= 2 && i < 5 })], ['lariat', 3, 'luchador', i => ({ z: 0.7, fire: i >= 2 && i < 5 })]]) {
    const { me, foe, tick, has, seen } = as('luchador', gap); foe.face = 0; foe.item = item; foe.ammo = 5; if (name === 'tackle') foe.sprint = 1;
    for (let i = 0; i < 70; i++) tick({ fire: i < 3 }, theirs(i)); assert(has('reverse'), `should reverse a ${name}`); const hit = seen.find(e => e.type === 'hit'); assert.equal(hit?.kind, 'reversal'); assert.equal(hit.victim, 2); assert.equal(foe.state, 'down', name); assert.equal(me.hp, HP, name); assert.equal(me.state, 'up'); assert(foe.hp < HP); assert(foe.body.translation().z > me.body.translation().z, 'they should land behind');
  }
  const late = as('luchador'); late.foe.face = 0; for (let i = 0; i < 60; i++) late.tick({ fire: i < 3 }, { fire: i > 32 && i < 36 }); assert(!late.has('reverse') && late.has('stun'), 'too early, and you should still get hit'); const idle = as('luchador', 9); for (let i = 0; i < 45; i++) idle.tick({ fire: i < 3 }); assert(idle.me.wind < 1 && idle.me.slow > 0 && idle.me.ammo === 5, 'a parry nobody swings at is a miss');
}
{ // Bullets bounce off a parry, even at the head, and a cannonball gets caught
  const a = as('luchador', 6); a.foe.item = 'gun'; a.foe.ammo = 6; a.foe.face = 0; for (let i = 0; i < 40; i++) a.tick({ fire: i >= 5 && i < 8 }, { z: 0.4, fire: i < 3 }); assert(a.has('shot') && a.has('block') && !a.has('stun'), 'a bullet should bounce off'); assert.equal(a.me.hp, HP);
  const b = as('luchador', 9); b.s.ball.setTranslation({ x: 0, y: 1, z: 0 }, true); b.s.ball.setLinvel({ x: 0, y: 2, z: 30 }, true); b.s.hot = { by: b.foe, t: 1.6, age: 1, hit: new Set(), toss: false }; for (let i = 0; i < 20; i++) b.tick({ fire: i < 3 }); assert(b.has('heft'), 'should catch it'); assert.equal(b.s.owner, b.me); assert(b.s.ball.translation().y > 2); assert.equal(b.me.hp, HP);
}
{ // The ball: hoist your own or scoop up a loose one, then throw it at a goal or at someone's head
  for (const own of [true, false]) {
    const { s, me, foe, tick, has } = as('luchador'); foe.body.setTranslation({ x: 9, y: 0.9, z: 10 }, true); me.body.setTranslation({ x: 0, y: 0.9, z: -8 }, true); s.ball.setTranslation({ x: 0, y: 0.42, z: own ? -8.9 : -11 }, true); if (own) s.owner = me; else me.noGrab = 0;
    for (let i = 0; i < 25 && !has('heft'); i++) tick(swing(i)); assert(has('heft'), 'should pick up the ball'); for (let i = 0; i < 12; i++) tick(); assert(s.ball.translation().y > 2 && s.owner === me, 'overhead'); for (let i = 0; i < 60 && !has('goal'); i++) tick({ fire: i < 3 }); assert(has('goal'), 'thrown at the goal, it should go in');
  }
  const { s, me, foe, tick, has, seen } = as('luchador', 7); s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true); s.owner = me; me.face = Math.PI; me.body.setTranslation({ x: 0, y: 0.9, z: 4 }, true);
  for (let i = 0; i < 60; i++) tick({ z: i < 3 ? -0.7 : 0, fire: i < 3 || (i > 20 && i < 24) }); assert(has('heft')); assert.equal(seen.find(e => e.type === 'hit')?.kind, 'dodgeball'); assert.equal(foe.state, 'down');
}
{ // Knock a luchador over and the ball comes loose
  const { s, me, foe, tick, has } = as('luchador', 3); s.owner = me; me.state = 'act'; me.act = { kind: 'carry', n: 0, t: 3, dur: 3, hits: new Set() }; foe.face = 0; foe.sprint = 1; for (let i = 0; i < 25; i++) tick({}, { z: 1, fire: i < 3 }); assert.equal(me.state, 'down'); assert.notEqual(s.owner, me); assert(!has('goal'));
}
{ // Throw someone at their teammate and both go down
  const { s, me, foe, seen, has } = as('luchador'), pal = s.players[3]; me.body.setTranslation({ x: 0, y: 0.9, z: 4 }, true); pal.body.setTranslation({ x: 0.8, y: 0.9, z: -2 }, true); me.state = 'act'; me.act = { kind: 'carry', n: 0, t: 1.5, dur: 1.8, hits: new Set([foe]) }; foe.state = 'held';
  for (let i = 0; i < 50; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.fire = i > 2 && i < 6; s.step(); seen.push(...s.events.splice(0)); }
  assert.deepEqual(seen.filter(e => e.type === 'hit').map(e => [e.kind, e.victim, e.by]), [['throw', 2, 0], ['bowled', 3, 0]]); assert.equal(pal.state, 'down'); assert(pal.hp < HP); assert(!has('escape'));
}
const dash = (item, gap = 3.2) => { const d = as(item, gap); d.me.sprint = 1; d.go = (n, theirs = () => ({})) => { for (let i = 0; i < n; i++) d.tick({ z: -1, fire: i < 3 }, theirs(i)); }; return d; };
{ // The same dive for everyone, with a different ending. Bare-handed it's still the tackle
  const a = dash(null); a.go(40); assert(a.has('dive')); assert.equal(a.seen.find(e => e.type === 'hit')?.kind, 'tackle');
  const b = dash('luchador', 5.6), pal = b.s.players[3]; pal.body.setTranslation({ x: 2, y: 0.9, z: -4.5 }, true); b.foe.body.setTranslation({ x: -2, y: 0.9, z: -4.7 }, true); b.go(44); assert(b.has('quake')); assert(b.seen.filter(e => e.type === 'stun').length === 2, 'an elbow drop should shake everyone nearby'); assert.equal(b.me.ammo, 5, 'the dive is free'); assert(!b.me.missT, 'and not count as a miss');
  const c = dash('magician'); c.s.ball.setTranslation({ x: 0, y: 0.42, z: 1.7 }, true); c.s.owner = c.foe; c.foe.face = 0; const z = c.foe.body.translation().z; for (let i = 0; i < 40 && !c.has('blink'); i++) c.go(1); if (!c.has('blink')) c.go(40); assert(c.has('blink')); assert(c.me.body.translation().z < z - 0.8, 'should come out behind them'); assert.equal(c.s.owner, c.me, 'with the ball'); assert(!c.seen.some(e => e.type === 'hit'));
  const d = dash('gun'); d.go(20); assert(d.has('lasso')); assert.equal(d.foe.state, 'held'); d.go(20); assert(d.foe.body.translation().z > d.me.body.translation().z + 1, 'should be dragged behind'); d.go(45); assert.equal(d.seen.find(e => e.type === 'hit')?.kind, 'dragged'); assert.equal(d.me.ammo, 5, 'the dive is free');
  const e = dash('gun'); e.go(20); e.go(50, i => ({ kick: i % 8 < 4 })); assert(e.has('escape') && !e.seen.some(x => x.type === 'hit'), 'mashing should break the rope'); assert.equal(e.foe.hp, HP);
}
{ // A dive at nothing ends on your face. Any dodge started before it arrives beats it, straight at it included
  const a = dash(null, 12); a.go(45); assert.equal(a.me.state, 'down'); assert.equal(a.me.hp, HP, 'it hurts nothing but your pride'); assert.equal(a.me.stats.tripped, 1);
  for (const way of [0, Math.PI / 2, Math.PI]) { const b = dash(null, 5); b.go(45, i => ({ dodge: i > 14 && i < 18, way })); assert(b.foe.hp === HP && (way === Math.PI / 2 || b.has('ole')), `dodging ${way} should beat a dive`); assert.equal(b.me.state, 'down', 'and leave them on the floor'); }
}
// ---------- Kicking: it goes where you aim, however you're running ----------
{
  const UP = Math.PI, off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  function kicker({ z = 6, mate = [9, 14], stick = 0, sprint = 0 } = {}) {
    const { s, me, foe } = duel(3), pal = s.players[1], seen = []; for (const [p, x, y] of [[me, 0, z], [pal, ...mate], [foe, -9, -14]]) p.body.setTranslation({ x, y: 0.9, z: y }, true);
    s.ball.setTranslation({ x: 0, y: 0.42, z: z - 1 }, true); s.owner = s.lastTouch = me; me.face = UP; me.sprint = sprint;
    const go = (n, f) => { for (let i = 0; i < n; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input = { x: 0, z: -stick, ...f?.(i) }; s.step(); seen.push(...s.events.splice(0)); } };
    return { s, me, pal, foe, seen, go, kick: () => seen.find(e => e.type === 'kick'), way: () => { const v = s.ball.linvel(); return Math.atan2(v.x, v.z); }, speed: () => Math.hypot(s.ball.linvel().x, s.ball.linvel().z), flick: (to, pow) => go(4, i => (i < 1 ? { kick: true, to, pow } : {})) };
  }
  for (const [stick, sprint] of [[0, 0], [0.7, 0], [1, 1]]) for (const to of [0.5, 1.6, -1.2, 2.4]) {
    const k = kicker({ stick, sprint, mate: [-9, 15] }); k.flick(to, 0.5); assert(k.kick(), 'it should kick'); assert(off(k.way(), to) < 0.05, `aimed ${to} at speed ${stick}, went ${k.way()}`); if (stick) assert(off(k.me.face, UP) < 0.7, 'a kick behind you should not turn you round');
  }
  const soft = kicker(), hard = kicker(); soft.flick(1.5, 0); hard.flick(1.5, 1); assert(soft.speed() < 12 && hard.speed() > 24, `${soft.speed()} and ${hard.speed()}`);
  // Close to your teammate is close enough, and gets there at the same pace however hard it was. Not close stays not close
  const at = Math.atan2(5, -6), near = [0, 1].map(pow => { const k = kicker({ mate: [5, 0] }); k.flick(at + 0.2, pow); assert.equal(k.kick().kind, 'pass'); assert(off(k.way(), at) < 0.05); return k.speed(); }); assert(Math.abs(near[0] - near[1]) < 0.1);
  const wide = kicker({ mate: [5, 0] }); wide.flick(at - 0.5, 0.2); assert.equal(wide.kick().kind, 'shot'); assert(off(wide.way(), at - 0.5) < 0.05, 'it should not be pulled to a teammate you were not pointing at');
  // Both in line: gently finds your teammate, hard shoots
  for (const [pow, kind] of [[0.2, 'pass'], [0.9, 'shot']]) { const k = kicker({ z: 0, mate: [0, -8] }); k.flick(UP, pow); assert.equal(k.kick().kind, kind); }
  // Just off target is pulled inside the post
  const post = kicker({ z: -8 }); post.flick(UP + 0.45, 0.9); assert(off(post.way(), UP) < 0.4 && off(post.way(), UP) > 0.2, `went ${post.way()}`);
  // Holding charges, slows you down, and turns into a cannon that can't be a pass. Let go early and it's just a harder kick
  const h = kicker({ stick: 0.7, mate: [0, -3], z: 12 }); h.go(30, () => ({ kick: true })); const v = h.me.body.linvel(); assert(Math.hypot(v.x, v.z) < 4, 'charging should slow you down'); assert(h.seen.some(e => e.type === 'windup') && !h.kick(), 'everyone sees it coming, and nothing leaves until you let go');
  assert.notEqual(h.s.label(h.me, 'kick'), 'Cannon!'); h.go(30, () => ({ kick: true })); assert(h.seen.some(e => e.type === 'loaded')); assert.equal(h.s.label(h.me, 'kick'), 'Cannon!'); assert(h.s.lineUp(h.me).full && !h.s.lineUp(h.me).mate); h.go(3); assert.equal(h.kick().kind, 'cannon'); assert(h.s.hot && !h.me.charge);
  // A hit ends the charge, and so does losing the ball
  const lost = kicker(); lost.go(50, () => ({ kick: true })); lost.foe.body.setTranslation({ x: 0, y: 0.9, z: 7.5 }, true); lost.foe.face = UP; lost.go(30, i => { lost.foe.input = { x: 0, z: 0, fire: i < 3 }; return { kick: true }; }); assert(!lost.me.charge && !lost.kick(), 'getting hit should lose it');
  // A tap goes the way you're running, or facing if you aren't, and a held ball button in a dodge or on the floor kicks nothing
  const t = kicker({ stick: 0.7, mate: [9, 15] }); t.go(6, i => ({ kick: i < 2 })); assert(off(t.way(), UP) < 0.1 && t.speed() > 17);
  const c = kicker(); c.s.owner = c.pal; c.s.ball.setTranslation({ x: 9, y: 0.42, z: 13 }, true); c.go(4, i => ({ kick: i < 2 })); assert(c.seen.some(e => e.type === 'call'), 'without the ball it calls for it');
}
{ // Mashing gets you up sooner, but only by so much, and the presses left over don't trip you
  const up = every => { const d = duel(9); d.me.state = 'down'; d.me.body.lockRotations(false, true); d.me.t = 1.6; let n = 0; while (d.me.state === 'down' && n < 200) { d.run(1, () => every && n % every < every / 2); n++; } const at = n; for (let i = 0; i < 30; i++) d.run(1, () => every && n++ % every < every / 2); assert(!d.me.miss && d.me.state !== 'down', 'mashing should not cost you'); return at / 60; };
  const still = up(0), slow = up(12), fast = up(6); assert(slow < still - 0.15 && fast < slow, `${still}, ${slow}, ${fast}`); assert(fast > still * 0.5, 'only a little');
}
{ // The same after a real tackle, where you're sliding as well. Faster mashing must never be slower
  const time = (hp, rate, seed) => { const { s, me, foe } = duel(4); s.rng = seed * 7919 + 1; me.hp = hp; foe.face = 0; foe.sprint = 1; let from = 0; for (let i = 0; i < 400; i++) { foe.input = { x: 0, z: i < 5 ? 1 : 0, fire: i < 3 }; me.input = { x: 0, z: 0, fire: !!from && !!rate && i % rate < 3 }; s.step(); if (!from && me.state === 'down') from = i; if (from && me.state === 'up') return i - from; } return 400; };
  for (const hp of [HP, 20]) { const [none, slow, fast] = [0, 15, 7].map(r => Array.from({ length: 20 }, (_, i) => time(hp, r, i)).reduce((a, b) => a + b) / 20 / 60); console.log(`on the floor at ${hp} health: ${none.toFixed(2)} s, ${slow.toFixed(2)} mashing slowly, ${fast.toFixed(2)} fast`); assert(slow < none * 0.95 && fast < slow && fast > none * 0.45); }
}
{ // Celebrations: every one plays out, near a teammate they're in it too, and the team that conceded can't
  const seenKinds = new Set();
  for (let k = 0; k < 60 && seenKinds.size < 7; k++) {
    const s = createSim(RAPIER); s.newMatch(); for (const p of s.players) p.human = true; s.rng = k * 7919 + 3; const [me, , mate2, other] = s.players, mate = s.players[1], close = k % 2; while (s.phase !== 'play') s.step();
    me.body.setTranslation({ x: 0, y: 0.9, z: -8 }, true); mate.body.setTranslation({ x: close ? 2.5 : 0, y: 0.9, z: close ? -7 : 14 }, true); mate2.body.setTranslation({ x: 9, y: 0.9, z: 14 }, true); other.body.setTranslation({ x: -9, y: 0.9, z: 14 }, true);
    s.lastTouch = me; s.owner = null; s.ball.setTranslation({ x: 0, y: 0.6, z: -18 }, true); s.step(); assert.equal(s.phase, 'goal'); assert.equal(s.players[0].state, 'up', 'scorers should be on their feet');
    let name = '', slap = false; for (let i = 0; i < 195; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; other.input.fire = i < 3; s.step(); for (const e of s.events.splice(0)) { if (e.type === 'party') { assert.equal(e.by, 0); name = e.name; assert.equal(e.victim, close ? 1 : -1); assert.equal(mate.act?.kind === 'party', !!close); } slap ||= e.type === 'slap'; } }
    assert(name, 'the scorer should celebrate without being asked'); seenKinds.add(name); assert.equal(slap, name === 'five'); assert.notEqual(other.act?.kind, 'party'); assert(!me.act && !mate.act, name + ' should be over'); assert.equal(me.hp, HP);
  }
  assert.equal(seenKinds.size, 7, [...seenKinds].join());
}
{ // All of them can be dodged and parried
  for (const item of ['gun', 'magician']) {
    const a = dash(item); a.go(25, i => ({ dodge: i > 4 && i < 8, way: Math.PI / 2 })); assert(!a.has('lasso') && !a.has('blink'), `a dodge should beat the ${item}`);
    const b = dash(item); b.foe.item = 'luchador'; b.foe.ammo = 5; b.foe.face = 0; b.go(60, i => ({ fire: i < 3 })); assert(!b.has('lasso') && !b.has('blink') && (b.has('reverse') || b.has('block')), `a parry should beat the ${item}`);
  }
}
{ // Magician: swap places, and take the ball with you. Dodging it at the right moment works
  for (const dodge of [false, true]) {
    const { s, me, foe, tick, has } = as('magician', 9), a = { ...me.body.translation() }, b = { ...foe.body.translation() }; s.ball.setTranslation({ x: b.x, y: 0.42, z: b.z + 0.9 }, true); s.owner = foe; foe.face = 0;
    for (let i = 0; i < 28; i++) tick({ z: i < 3 ? -0.5 : 0, fire: i < 3 }, { dodge: dodge && i > 21, way: Math.PI / 2 }); if (dodge) { assert(has('fizzle') && has('ole') && !has('swap'), 'a dodge should beat a swap'); continue; }
    assert(has('swap')); assert(Math.abs(me.body.translation().z - b.z) < 0.6 && Math.abs(foe.body.translation().z - a.z) < 1.2, 'they should trade places'); assert.equal(s.owner, me, 'and the ball should change hands'); assert.equal(foe.state, 'stun');
  }
}
{ // Magician, standing: lift the ball from a distance, then a flick sends it instead of dodging
  const lift = (setup = () => { }) => { const d = as('magician', 9); d.s.ball.setTranslation({ x: 5, y: 0.42, z: 2 }, true); d.s.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); setup(d); return d; }, DODGES = ['hop', 'step', 'roll'];
  const a = lift(); for (let i = 0; i < 50; i++) a.tick({ fire: i < 3 }); assert(a.has('levitate')); assert.equal(a.s.owner, a.me); const b = a.s.ball.translation(); assert(b.y > 1.5 && Math.abs(b.x - 5) < 0.6, 'it should float where it was'); assert.equal(a.s.label(a.me, 'fire'), 'Flick it!'); assert(a.s.wantsFlick(a.me));
  a.tick({ dodge: true, way: -Math.PI / 2 }); a.tick(); assert(a.has('fling') && !DODGES.some(a.has), 'the flick belongs to the ball'); assert(a.s.ball.linvel().x < -20, 'and picks the way'); assert.equal(a.me.ammo, 4);
  for (let i = 0; i < 60; i++) a.tick(); a.tick({ dodge: true, way: 0 }); a.tick(); assert(a.has('hop'), 'with nothing floating, a flick is a dodge again');
  const early = lift(); for (let i = 0; i < 24; i++) early.tick({ fire: i < 3, dodge: i > 5 && i < 8, way: Math.PI }); assert(early.has('fling') && !DODGES.some(early.has), 'a flick a little early should wait for the ball');
  const goal = lift(d => { d.s.ball.setTranslation({ x: 0, y: 0.42, z: -4 }, true); d.foe.body.setTranslation({ x: -8, y: 0.9, z: 0 }, true); }); for (let i = 0; i < 120; i++) goal.tick({ fire: i < 3 || (i > 60 && i < 63) }); assert(goal.has('goal'), 'Fire again should send it too, and it can score');
  const steal = d => { d.s.ball.setTranslation({ x: 0, y: 0.42, z: -4 }, true); d.s.owner = d.foe; d.foe.face = 0; }, c = lift(steal); for (let i = 0; i < 40; i++) c.tick({ fire: i < 3 }); assert.equal(c.s.owner, c.me, 'it should come off their feet');
  c.tick({ dodge: true, way: Math.PI }); for (let i = 0; i < 40; i++) c.tick(); assert.equal(c.seen.find(e => e.type === 'hit')?.kind, 'dodgeball', 'and flatten whoever it meets');
  const e = lift(steal); for (let i = 0; i < 40; i++) e.tick({ fire: i < 3 }, { dodge: i > 12, way: Math.PI / 2 }); assert(e.has('ole') && e.has('fizzle') && !e.has('levitate'), 'a dodge should beat it');
  const f = lift(); for (let i = 0; i < 190; i++) f.tick({ fire: i < 3 }); assert(!f.has('fling') && !f.s.owner && f.me.state === 'up' && f.me.ammo === 4, 'wait too long and it drops');
}
{ // Uses: the strong moves cost one, one risky move gives one back, and never past the starting number
  const full = ITEMS.luchador.ammo, parry = ammo => { const d = as('luchador'); d.me.ammo = ammo; d.foe.face = 0; for (let i = 0; i < 70; i++) d.tick({ fire: i < 3 }, { fire: i >= 4 && i < 7 }); assert(d.has('reverse')); return d.me.ammo; };
  assert.equal(parry(1), 2, 'a parry should give one back'); { const d = as('luchador'); d.me.ammo = 2; d.foe.face = 0; for (let i = 0; i < 70; i++) d.tick({ fire: i < 3 }, { fire: i >= 4 && i < 7 }); assert.equal(d.seen.filter(e => e.type === 'regain').length, 1, 'and say so, once'); } assert.equal(parry(full), full, 'but not a spare');
  const clang = as('luchador', 6); clang.me.ammo = 1; clang.foe.item = 'gun'; clang.foe.ammo = 3; clang.foe.face = 0; for (let i = 0; i < 60; i++) clang.tick({ fire: i >= 5 && i < 8 }, { z: 0.4, fire: i < 3 }); assert(clang.has('block')); assert.equal(clang.me.ammo, 2, 'bullets count too');
  const rope = dash('gun'); rope.me.ammo = 1; rope.go(85); assert(rope.has('lasso')); assert.equal(rope.me.ammo, 2, 'a full drag gives a bullet back'); const snap = dash('gun'); snap.me.ammo = 1; snap.go(20); snap.go(50, i => ({ kick: i % 8 < 4 })); assert(snap.has('escape')); assert.equal(snap.me.ammo, 1, 'not if they break free');
  for (const had of [true, false]) { const c = dash('magician'); c.me.ammo = 1; if (had) { c.s.ball.setTranslation({ x: 0, y: 0.42, z: 1.7 }, true); c.s.owner = c.foe; c.foe.face = 0; } c.go(40); assert(c.has('blink')); assert.equal(c.me.ammo, had ? 2 : 1, 'only a blink that steals the ball gives one back'); }
  // A grab costs one even if you never throw, or they get out
  const free = as('luchador'); for (let i = 0; i < 25 && !free.has('lift'); i++) free.tick(swing(i)); assert.equal(free.me.ammo, 4); for (let n = 0; !free.has('escape') && n < 200; n++) free.tick({}, { kick: n % 6 < 3 }); assert.equal(free.me.ammo, 4);
  const hog = as('luchador', 9); hog.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true); hog.s.owner = hog.me; for (let i = 0; i < 200; i++) hog.tick(i < 3 ? swing(i) : {}); assert(hog.has('heft') && !hog.me.act); assert.equal(hog.me.ammo, 4, 'so does carrying the ball about');
  // The last one lets you finish the move first
  const last = as('luchador'); last.me.ammo = 1; for (let i = 0; i < 25 && !last.has('lift'); i++) last.tick(swing(i)); for (let i = 0; i < 15; i++) last.tick(); assert(last.me.item === 'luchador' && !last.has('empty'), 'still a luchador while they are overhead'); for (let i = 0; i < 12; i++) last.tick({ fire: i < 3 }); assert(last.seen.some(e => e.kind === 'throw') && last.has('empty') && !last.me.item, 'and nobody after the throw');
  const hit = as('luchador', 3); hit.me.ammo = 0; hit.s.owner = hit.me; hit.me.state = 'act'; hit.me.act = { kind: 'carry', n: 0, t: 3, dur: 3, hits: new Set() }; hit.foe.face = 0; hit.foe.sprint = 1; for (let i = 0; i < 25; i++) hit.tick({}, { z: 1, fire: i < 3 }); assert(hit.me.state === 'down' && !hit.me.item && !hit.s.items.length, 'floored on the last one, there is nothing left to drop');
  // Every kickoff takes one
  const k = as('magician').s, m = k.players[0]; m.ammo = 2; k.kickoff(); assert.equal(m.ammo, 1); k.kickoff(); assert(!m.item && !m.ammo);
}
{ // Characters keep their own move up close: no hidden combo. The one exception is a banana peel, which anyone can punch
  for (const item of ['gun', 'luchador', 'magician']) { const d = as(item, 1.4); d.me.face = Math.PI; d.me.input = { x: 0, z: -0.6 }; assert.equal(d.s.label(d.me, 'fire'), ITEMS[item].moves.jog); d.s.prank = { kind: 0, x: 0, z: 2.6, vx: 0, vz: 0, sx: 14, sz: 0, t: 3, by: -1, has: 0 }; assert.equal(d.s.label(d.me, 'fire'), 'Punch'); }
}
{ // With the ball, Fire is one move at any speed, and never throws the ball away
  const on = (item, gap = 3) => { const d = as(item, gap), q = d.me.body.translation(); d.me.ammo = 3; d.me.face = Math.PI; d.s.ball.setTranslation({ x: q.x, y: 0.42, z: q.z - 1 }, true); d.s.owner = d.me; d.go = (n, mine = () => ({}), theirs = () => ({})) => { for (let i = 0; i < n; i++) d.tick(mine(i), theirs(i)); }; d.hit = () => d.seen.find(e => e.type === 'hit'); return d; }, tap = z => i => ({ z, fire: i < 3 });
  for (const [item, name] of [[null, 'Barge'], ['gun', 'Rodeo'], ['luchador', 'Overhead'], ['magician', 'Under the hat']]) for (const z of [0, -0.7, -1]) { const d = on(item, 9); d.me.input = { x: 0, z }; if (z === -1) d.me.sprint = 1; assert.equal(d.s.label(d.me, 'fire'), name); d.go(20, tap(z)); assert(!d.has('dive') && d.s.owner === d.me, `${name} at ${z} should keep the ball`); }
  // Barge: through them with the ball. A dodge makes you lose it, and it takes breath
  const a = on(null); a.go(40, tap(-0.7)); assert.equal(a.hit()?.kind, 'barge'); assert.equal(a.s.owner, a.me); assert(a.me.wind < 0.55, 'one, then a wait');
  const b = on(null); b.go(40, tap(-0.7), i => ({ dodge: i === 10, way: 0 })); assert(b.has('ole') && b.has('fumble') && !b.hit()); assert.notEqual(b.s.owner, b.me);
  for (const way of [Math.PI / 2, -Math.PI / 2]) { const side = on(null); side.go(40, tap(-0.7), i => ({ dodge: i === 10, way })); assert(side.has('fumble') && !side.hit(), 'sideways works too'); }
  const c = on(null); c.me.wind = 0.2; c.go(10, tap(-0.7)); assert(c.has('nope') && !c.has('crouch') && c.s.owner === c.me);
  // Rodeo: floors anyone who comes close, then goes where you flick. The ball button works as well
  const d = on('gun', 2.2); d.go(70, tap(0)); assert.equal(d.hit()?.kind, 'dodgeball'); assert.equal(d.s.owner, d.me); assert.equal(d.me.ammo, 2); assert.equal(d.s.label(d.me, 'fire'), 'Flick it!'); assert(d.s.wantsFlick(d.me));
  d.go(3, i => ({ dodge: i === 0, way: Math.PI / 2 })); assert(d.has('fling') && !d.has('hop')); assert(d.s.ball.linvel().x > 20 && !d.s.owner);
  const e = on('gun', 9); e.go(50, i => ({ fire: i < 3, kick: i > 40 && i < 45, to: -Math.PI / 2 })); assert(e.has('fling') && e.s.ball.linvel().x < -20, 'letting go of the ball button sends it too');
  const long = on('gun', 9); long.go(130, tap(0)); assert(long.has('dizzy') && long.s.owner !== long.me && long.me.state === 'stun', 'hang on and you drop it');
  const under = on('gun', 4.2); under.foe.face = 0; under.go(75, tap(0), i => { if (i === 28) under.foe.sprint = 1; return { z: i > 27 ? 1 : 0, fire: i > 28 && i < 31 }; }); assert.equal(under.hit()?.kind, 'tackle', 'a dive goes under the ball'); assert.notEqual(under.s.owner, under.me);
  const early = on('gun', 9); early.go(40, i => ({ fire: i < 3, dodge: i === 6, way: Math.PI / 2 })); assert(early.has('fling'), 'an early flick waits');
  // Under the hat: nobody can nick it, a hit knocks it out, and otherwise it comes back to your feet
  const f = on('magician', 3); f.go(60, tap(0)); assert.equal(f.s.owner, f.me); assert(f.s.ball.translation().y > 1.8); f.go(140); assert(!f.me.act && f.s.ball.translation().y < 0.9 && f.s.owner === f.me);
  const g = on('magician', 2); g.foe.face = 0; g.go(60, tap(0), i => ({ fire: i > 25 && i < 28 })); assert.notEqual(g.s.owner, g.me, 'punch him and it falls out');
  const h = on('magician', 9); h.go(60, i => ({ fire: i < 3, dodge: i === 40, way: Math.PI / 2 })); assert(h.has('fling') && h.s.ball.linvel().x > 15);
  // Thrown from overhead, it hits someone close instead of going over them
  for (const gap of [2, 3, 5]) { const k = on('luchador', gap); k.go(60, i => ({ fire: i < 3 || (i > 25 && i < 28) })); assert.equal(k.hit()?.kind, 'dodgeball', `from ${gap} m`); }
}
{ // The crowd. A peel floors whoever runs over it, but not in the air, and not if you hop it or stand still
  const out = (kind, x, z, t = 2) => { const d = duel(9); d.s.prank = { kind, x, z, vx: 0, vz: 0, sx: 14, sz: 0, t, by: -1, has: 0 }; d.go = (n, inp) => { for (let i = 0; i < n; i++) { for (const p of d.s.players) p.input = { x: 0, z: 0 }; Object.assign(d.me.input, typeof inp === 'function' ? inp(i) : inp); d.s.step(); d.seen.push(...d.s.events.splice(0)); } }; return d; };
  const fell = (d, kind) => d.seen.some(e => e.type === 'hit' && e.kind === kind && e.victim === 0);
  const a = out(0, 0, 2); a.go(40, { z: -0.7 }); assert(fell(a, 'slip')); assert.equal(a.s.prank, null, 'one slip each'); assert.equal(a.me.stats.floored, 0); assert.equal(a.me.stats.tripped, 1);
  const b = out(0, 0, 2, 0); b.go(40, { z: -0.7 }); assert(!fell(b, 'slip'), 'still in the air'); const c = out(0, 0, 4); c.go(40, {}); assert(!fell(c, 'slip'), 'standing on it');
  const h = out(0, 0, 2); h.go(40, i => ({ z: -0.7, dodge: i > 6 && i < 9, way: Math.PI })); assert(!fell(h, 'slip') && h.s.prank, 'a dodge clears it');
  // Punch it, and it goes and gets someone else
  const d = out(0, 0, 2.6); d.foe.body.setTranslation({ x: 0, y: 0.9, z: -3 }, true); d.go(60, i => ({ fire: i < 3 })); assert(d.seen.some(e => e.type === 'swat')); assert(d.seen.some(e => e.type === 'hit' && e.kind === 'slip' && e.victim === 2 && e.by === 0), 'it should trip them'); assert.equal(d.me.missT, 0, 'and it is not a miss');
  const old = out(0, 5, 0, 16); old.go(5, {}); assert.equal(old.s.prank, null, 'it goes away');
  // A drink: jog and you skid, sprint and you fall. Either way it stays
  const e = out(1, 0, 1.5); e.go(40, { z: -0.7 }); assert(e.seen.some(v => v.type === 'skid') && !fell(e, 'wet')); assert(e.s.prank); const f = out(1, 0, -3); f.go(70, { z: -1 }); assert(fell(f, 'wet')); assert(f.s.prank);
  // A dog: takes the ball, and gives it up to whoever touches it, or after a while
  const g = out(2, 6, 4); g.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true); g.s.owner = g.me; g.go(90, {}); assert(g.seen.some(v => v.type === 'fetch' && v.victim === 0)); assert.equal(g.s.owner, null); const P = g.s.prank; assert.equal(P.has, 1); const q = g.s.ball.translation(); assert(Math.hypot(q.x - P.x, q.z - P.z) < 2, 'it has the ball');
  g.me.body.setTranslation({ x: q.x, y: 0.9, z: q.z }, true); g.go(10, {}); assert.equal(g.s.owner, g.me, 'and you can take it back'); g.go(200, {}); assert.equal(g.s.prank, null, 'then it goes home');
  const k = out(2, 6, 4); k.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true); k.go(900, {}); assert.equal(k.s.prank, null); assert.deepEqual(k.s.score, [0, 0], 'a dog never scores');
  // The dev menu's slider: never, or a lot more
  const sent = crowd => { const { s } = duel(9); s.tune.crowd = crowd; s.prankT = 14; let n = 0; for (let i = 0; i < 60 * 90; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; if (s.phase !== 'play') s.phase = 'play'; s.step(); n += s.events.splice(0).filter(e => e.type === 'prank').length; } return n; };
  const usual = sent(1), lots = sent(10); assert.equal(sent(0), 0); assert(usual >= 1 && usual <= 4, `usually ${usual}`); assert(lots >= 7, `turned up: ${lots}`);
  // Whatever the crowd sends lands on the court and clear of people
  for (let i = 0; i < 60; i++) { const r = duel(); r.s.send(i % 3); const u = r.s.prank; if (u.kind < 2) assert(Math.abs(u.x) <= 9 && Math.abs(u.z) <= 13 && r.s.players.every(p => Math.hypot(p.body.translation().x - u.x, p.body.translation().z - u.z) > 2.5)); }
}
{ // Chasing whoever has the ball: faster from behind, until you're close. Never in front of them, and running with the ball is a little slower
  // They run at +z with the ball, and you're gap metres behind them, or in front if it's negative
  const pace = (gap, ball = true) => { const { s, me, foe } = duel(); me.body.setTranslation({ x: 0, y: 0.9, z: -8 }, true); foe.body.setTranslation({ x: 0, y: 0.9, z: -8 + gap }, true); if (ball) { s.ball.setTranslation({ x: 0, y: 0.42, z: -7 + gap }, true); s.owner = foe; } for (let i = 0; i < 25; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.z = foe.input.z = 0.7; s.step(); } return [me, foe].map(p => p.body.linvel().z); };
  const [even, free] = pace(6, false); assert(pace(6)[0] > even * 1.2, 'behind the ball you catch up'); assert(pace(1.6)[0] < even * 1.02, 'but not once you are close'); assert(pace(-4)[0] < even * 1.02, 'nor from in front'); const slow = pace(6)[1] / free; assert(slow > 0.92 && slow < 0.98, `with the ball: ${slow}`);
}
{ // With the ball a dodge takes most of your breath, and without enough you don't get one
  const go = (wind, ball) => { const d = as(null, 9); d.me.wind = wind; if (ball) { d.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true); d.s.owner = d.me; } for (let i = 0; i < 6; i++) d.tick({ z: -0.7, dodge: i > 1 && i < 4, way: 0 }); return d; };
  const a = go(1, true); assert(a.has('step')); assert(Math.abs(a.me.wind - (1 - BALL_DODGE)) < 0.01); assert.equal(a.s.owner, a.me, 'you keep the ball');
  const b = go(BALL_DODGE - 0.1, true); assert(!b.has('step') && b.has('nope') && !b.has('puffed'), 'not enough breath, and it should say so quietly'); const c = go(BALL_DODGE - 0.1, false); assert(c.has('step'), 'plenty without the ball'); assert(Math.abs(c.me.wind - (BALL_DODGE - 0.1 - DODGE.step.cost)) < 0.02); assert(!go(DODGE.step.cost - 0.1, false).has('step'));
}
{ // Crates: blue ones never hold anyone rare, gold ones sometimes do
  const seen = { box: {}, gold: {} }; let id = 0; for (const kind of ['box', 'gold']) for (let i = 0; i < 150; i++) seen[kind][draw(kind === 'gold', () => { id = (id * 9301 + 49297) % 233280; return id / 233280; })] = 1;
  assert(!Object.keys(seen.box).some(k => ITEMS[k].rare), 'a blue crate gave a rare character'); assert(Object.keys(seen.gold).some(k => ITEMS[k].rare) && Object.keys(seen.gold).some(k => !ITEMS[k].rare), 'a gold crate should be able to give either');
  const crate = () => { const d = duel(); d.s.items = [{ id: 1, kind: 'gold', x: 0, z: 4, ammo: 0, t: 1, sx: 0, sy: 1, sz: 4 }]; d.run(3); assert(d.me.roll > 0 && !d.me.item, 'the reel should spin'); return d; };
  const a = crate(); a.run(120); assert(ITEMS[a.me.item] && a.me.ammo === ITEMS[a.me.item].ammo, 'and land on someone');
  const b = crate(); b.me.hp = 1; b.me.face = 0; for (let i = 0; i < 25; i++) { for (const p of b.s.players) p.input = { x: 0, z: 0 }; b.foe.face = 0; b.foe.input.fire = i < 3; b.s.step(); } assert(b.me.state === 'down' && !b.me.roll && !b.me.item, 'floored mid-spin, you lose it'); assert.equal(b.s.items[0]?.kind, 'gold', 'and it goes back on the court');
}
{ // Holding its icon tosses your character behind you, uses and all. A tap doesn't, holding Kick doesn't, and neither does it in the dev menu
  const a = as('magician', 9); a.me.ammo = 3; for (let i = 0; i < 30; i++) a.tick({ drop: i % 10 < 5 }); for (let i = 0; i < 60; i++) a.tick({ kick: true }); assert.equal(a.me.item, 'magician', 'neither should toss it'); const z = a.me.body.translation().z;
  for (let i = 0; i < 50; i++) a.tick({ drop: true }); assert(!a.me.item && a.has('drop')); assert.equal(a.s.items[0].kind, 'magician'); assert.equal(a.s.items[0].ammo, 3); assert(a.s.items[0].z > z + 2, 'it should land behind you'); for (let i = 0; i < 90; i++) a.tick({ z: -0.3 }); assert(!a.me.item, 'and not come straight back');
  const b = as('magician', 9); b.s.tune.cast = 3; for (let i = 0; i < 60; i++) b.tick({ drop: true }); assert.equal(b.me.item, 'magician');
}
{ // Set in the dev menu: always that character, and it never runs out
  const { s, me, run } = duel(); s.tune.cast = 3; run(1); assert.equal(me.item, 'magician'); run(200, i => i % 90 < 3); assert.equal(me.ammo, ITEMS.magician.ammo);
}
{ // Swinging at nothing costs breath, landing one doesn't
  const a = duel(); a.run(12, i => i < 3); assert.equal(a.me.wind, 1, 'a punch that lands should be free'); const b = duel(6); b.run(20, i => i < 3); assert(b.me.wind < 0.85, 'a miss should cost breath');
}
{ // The losers pick a twist, it sticks, and the round starts again
  const { s, run } = duel(); s.score = [ROUND, 0]; s.first = 1; s.phase = 'goal'; s.timer = 0; run(2); assert.equal(s.phase, 'pick'); assert.equal(new Set(s.choices).size, 3); const want = s.choices[1];
  for (let i = 0; i < 60; i++) { for (const p of s.players) p.input = { x: 0, z: 0, vote: p.team === 0 ? 1 : 0 }; s.step(); } assert.equal(s.phase, 'pick', "the winners shouldn't get a say");
  s.players[3].input = { x: 0, z: 0, vote: 2 }; s.step(); assert.deepEqual(s.twists, [{ id: want, team: TWISTS[want].for === 'us' ? 1 : 0 }], 'it should land on the winners, unless it is a perk'); assert.deepEqual([s.score, s.rounds], [[0, 0], [1, 0]]);
  s.score = [0, ROUND]; s.first = 0; s.phase = 'goal'; s.timer = 0; run(PICK_TIME * 60 + 5); assert.equal(s.twists.length, 2, 'if nobody picks, one is picked for them'); assert(!s.twists.some(t => t.team < 0));
  s.rounds = [2, 1]; s.score = [0, ROUND]; s.first = 0; s.phase = 'goal'; s.timer = 0; run(PICK_TIME * 60 + 5); assert.deepEqual(s.rounds, [2, 2]); assert.equal(s.twists.filter(t => t.team < 0).length, 1, 'a last round adds one for everybody'); assert.equal(new Set(s.twists.map(t => t.id + t.team)).size, 4);
}
const curse = (s, id, team) => { s.twists = [{ id, team }]; s.load(JSON.parse(JSON.stringify(s.save()))); };
{ // Each one lands on one team only
  const a = duel(); curse(a.s, 'goals', 1); assert(a.s.goals[1].w > a.s.goals[0].w, 'only the goal they defend grows'); const x = a.s.goals[0].w / 2 + 1;
  const shot = z => { const { s } = duel(); curse(s, 'goals', 1); for (const p of s.players) p.body.setTranslation({ x: -9, y: 0.9, z: p.id * 2 - 3 }, true); s.ball.setTranslation({ x, y: 1, z: z * 12 }, true); s.ball.setLinvel({ x: 0, y: 1, z: z * 25 }, true); let hit = false; for (let i = 0; i < 40; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; s.step(); hit ||= s.events.splice(0).some(e => e.type === 'goal'); } return hit; };
  assert(shot(-1), 'a wide shot goes in the big one'); assert(!shot(1), 'and not in the normal one');
  const hurt = team => { const d = duel(); curse(d.s, 'fists', team); d.run(20, i => i < 3); return HP - d.foe.hp; }; assert(hurt(1) > hurt(0) * 1.15); assert.equal(hurt(0), DAMAGE.punch[0]);
  const slide = team => { const { s, me } = duel(9); curse(s, 'ice', team); const go = z => { for (const p of s.players) p.input = { x: 0, z: 0 }; me.input.z = z; s.step(); }; for (let i = 0; i < 60; i++) go(-0.7); const from = me.body.translation().z; for (let i = 0; i < 60; i++) go(0); return from - me.body.translation().z; }; assert(slide(0) > slide(1) * 1.5, 'only the cursed team should slide');
  const air = team => { const { s, foe } = duel(9); curse(s, 'moon', team); foe.body.setLinvel({ x: 0, y: 6, z: 0 }, true); let top = 0; for (let i = 0; i < 50; i++) { for (const p of s.players) p.input = { x: 0, z: 0 }; s.step(); top = Math.max(top, foe.body.translation().y); } return top; }; assert(air(1) > air(0) + 0.5, 'only the cursed team should float');
  const g = duel().s; curse(g, 'armed', 0); g.kickoff(); assert.deepEqual(g.players.map(p => p.item), ['gun', 'gun', null, null]);
}
{ // All the twists at once, for five minutes
  const all = () => TWIST_IDS.map(id => ({ id, team: -1 })), s = createSim(RAPIER); s.newMatch(); s.twists = all(); s.load(JSON.parse(JSON.stringify(s.save()))); assert(s.goals.every(g => g.w > 7)); let still = 0, worst = 0;
  for (let i = 0; i < 60 * 300; i++) {
    s.step(); s.events.length = 0; if (s.phase === 'over' || s.phase === 'pick') { s.newMatch(); s.twists = all(); s.load(s.save()); }
    for (const p of s.players) { const q = p.body.translation(); assert(Math.abs(q.x) < (p.off ? 12.5 : 12) && Math.abs(q.z) < 21 && q.y > 0 && q.y < 14, `player ${p.id} left the arena`); }
    const v = s.ball.linvel(); still = s.phase === 'play' && Math.hypot(v.x, v.z) < 0.3 ? still + 1 : 0; worst = Math.max(worst, still);
  }
  assert(worst < 600, 'the ball should not get stuck');
}
console.log('combat ok: combo, healing, knockout, whiffs, breath, dodges, characters, crates, twists');

// ---------- The coach ----------
{ // You're in: a fan climbs over, plays for a while and goes home. Get hit first and nobody comes
  const d = as('coach', 9); d.me.ammo = 2; for (let i = 0; i < 60; i++) d.tick({ fire: i < 3 }); assert(d.has('sub')); assert.equal(d.me.ammo, 1); assert.equal(d.s.fans.length, 1); assert.equal(d.s.fans[0].team, d.me.team);
  for (let i = 0; i < 60; i++) d.tick(); assert(Math.abs(d.s.fans[0].x) < 11, 'he should be on the court by now'); for (let i = 0; i < 60 * 16; i++) d.tick(); assert.equal(d.s.fans.length, 0, 'and home again after his time is up');
  const e = as('coach', 1.6); e.me.ammo = 2; e.foe.face = 0; for (let i = 0; i < 70; i++) e.tick({ fire: i < 3 }, { fire: i > 10 && i < 14 }); assert(!e.has('sub')); assert.equal(e.me.ammo, 2, 'stopped, so it costs nothing');
  const f = as('coach', 9); f.me.ammo = 9; for (let i = 0; i < 300; i++) f.tick({ fire: i % 80 < 3 }); assert.equal(f.s.fans.length, 2, 'two at most'); assert(f.has('swipe'), 'after that it is the clipboard');
}
{ // One hit and the fan is done, whoever it is from
  for (const who of ['me', 'foe']) { const d = as(null, 5); d.s.fans = [{ team: 0, k: 0, by: 0, now: 1, x: 0, z: who === 'me' ? 2.4 : 0.6, vx: 0, vz: 0, sx: 1, t: 1, kick: 0, bump: 0 }]; d.foe.face = 0; for (let i = 0; i < 20; i++) d.tick({ fire: who === 'me' && i < 3 }, { fire: who === 'foe' && i < 3 }); assert(d.has('fanout'), who); for (let i = 0; i < 60 * 9; i++) d.tick(); assert.equal(d.s.fans.length, 0); }
}
{ // He walks into whoever has the ball, and kicks a loose one
  const d = as(null, 6); d.s.owner = d.foe; d.s.ball.setTranslation({ x: 0, y: 0.42, z: -1.2 }, true); d.s.fans = [{ team: 0, k: 0, by: 0, now: 1, x: 3, z: -2, vx: 0, vz: 0, sx: 1, t: 0, kick: 0, bump: 0 }]; for (let i = 0; i < 150; i++) d.tick(); assert(d.has('sorry') && d.has('stun')); assert(d.seen.some(e => e.type === 'kick' && e.kind === 'fan'));
}
{ // The clipboard: catch someone with the ball and it's yours, without breaking stride. A dodge beats it, and a miss costs you
  const chase = theirs => { const d = as('coach', 3); d.s.owner = d.foe; d.foe.face = Math.PI; d.s.ball.setTranslation({ x: 0, y: 0.42, z: 0.1 }, true); let slow = 99; for (let i = 0; i < 70; i++) { const frozen = d.me.stop > 0; d.tick({ z: -0.75, fire: i > 20 && i < 24 }, theirs(i)); const u = d.me.body.linvel(); if (i > 22 && i < 45 && !frozen && !(d.me.stop > 0)) slow = Math.min(slow, Math.hypot(u.x, u.z)); } return { ...d, slow }; }, run = () => ({ z: -0.65 });
  const a = chase(run); assert(a.has('smack') && a.has('stun')); assert.equal(a.s.owner, a.me, 'the ball should be his'); assert(a.slow > 5, `he slowed to ${a.slow}`); assert(!a.has('kick'));
  const b = chase(i => ({ z: -0.65, dodge: i === 36, way: 1.57 })); assert(b.has('swipe') && !b.has('smack'), 'a dodge should beat it'); assert.equal(b.s.owner, b.foe); assert.equal(b.me.miss, 1); assert(b.me.wind < 0.95);
  const pair = as('coach', 3), other = pair.s.players[3]; pair.foe.body.setTranslation({ x: 0.45, y: 0.9, z: 1 }, true); other.body.setTranslation({ x: -0.45, y: 0.9, z: 1 }, true); for (let i = 0; i < 40; i++) pair.tick({ z: -0.6, fire: i < 3 }); assert.deepEqual(pair.seen.filter(e => e.type === 'smack').map(e => e.victim).sort(), [2, 3], 'both of them, if they stand together');
  const f = as('coach', 9); f.s.fans = [{ team: 1, k: 0, by: 2, now: 1, x: 0, z: 1.8, vx: 0, vz: 0, sx: 1, t: 1, kick: 9, bump: 9 }]; for (let i = 0; i < 40; i++) f.tick({ z: -0.6, fire: i < 3 }); assert(f.has('fanout') && !f.me.miss, 'and their fans');
}
{ // Take a lap: into the stands, back on your own, and mashing helps. It gives a use back
  const go = mashing => { const d = dash('coach'); d.me.ammo = 1; let n = 0, out = 0; d.go(40); assert.equal(d.seen.find(e => e.type === 'hit')?.kind, 'lap'); assert.equal(d.me.ammo, 2); while (d.foe.state === 'down' && n++ < 300) { d.tick({}, { kick: mashing && n % 8 < 4 }); out = Math.max(out, Math.abs(d.foe.body.translation().x)); } assert(out > 11.3, `only got to ${out}`); const q = d.foe.body.translation(); assert(Math.abs(q.x) < 11 && d.foe.state === 'up' && !d.foe.col.isSensor()); return n; };
  const slow = go(false), quick = go(true); assert(slow < 120 && quick < slow - 10, `${slow} ticks, ${quick} mashing`);
  const d = dash('coach'); d.go(30); assert(d.foe.off > 0); d.s.kickoff(); assert(!d.foe.off && !d.foe.col.isSensor(), 'a kickoff brings them straight back');
}
{ // The punt lands on its ring, goes over whoever is close, and floors whoever stands under it
  for (const moon of [false, true]) { const d = as('coach', 3), pal = d.s.players[3]; if (moon) { d.s.twists = [{ id: 'moon', team: -1 }]; d.s.load(d.s.save()); } d.s.owner = d.me; d.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true); pal.body.setTranslation({ x: 0, y: 0.9, z: -11 }, true); let L; for (let i = 0; i < 140 && !d.has('thud'); i++) { d.tick({ fire: i < 3 }); L = d.s.lob || L; if (L) { pal.body.setTranslation({ x: L.x, y: 0.9, z: L.z }, true); } }
    const b = d.s.ball.translation(), hits = d.seen.filter(e => e.type === 'hit'); assert(Math.hypot(b.x - L.x, b.z - L.z) < 1, `landed ${Math.hypot(b.x - L.x, b.z - L.z)} m off`); assert.deepEqual(hits.map(e => [e.victim, e.kind]), [[3, 'bonk']]); }
}
console.log('coach ok');
