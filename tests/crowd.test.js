// What the crowd throws in.
import assert from 'node:assert/strict';
import { duel } from './duel.js';

{
  // The crowd. A peel floors whoever runs over it, but not in the air, and not if you hop it or stand still
  const out = (kind, x, z, t = 2) => {
    const d = duel(9);
    d.s.prank = { kind, x, z, vx: 0, vz: 0, sx: 14, sz: 0, t, by: -1, has: 0 };
    d.go = (n, inp) => {
      for (let i = 0; i < n; i++) {
        for (const p of d.s.players) {
          p.input = { x: 0, z: 0 };
        }
        Object.assign(d.me.input, typeof inp === 'function' ? inp(i) : inp);
        d.s.step();
        d.seen.push(...d.s.events.splice(0));
      }
    };
    return d;
  };
  const fell = (d, kind) => d.seen.some((e) => e.type === 'hit' && e.kind === kind && e.victim === 0);
  const a = out(0, 0, 2);
  a.go(40, { z: -0.7 });
  assert(fell(a, 'slip'));
  assert.equal(a.s.prank, null, 'one slip each');
  assert.equal(a.me.stats.floored, 0);
  assert.equal(a.me.stats.tripped, 1);
  const b = out(0, 0, 2, 0);
  b.go(40, { z: -0.7 });
  assert(!fell(b, 'slip'), 'still in the air');
  const c = out(0, 0, 4);
  c.go(40, {});
  assert(!fell(c, 'slip'), 'standing on it');
  const h = out(0, 0, 2);
  h.go(40, (i) => ({ z: -0.7, dodge: i > 6 && i < 9, way: Math.PI }));
  assert(!fell(h, 'slip') && h.s.prank, 'a dodge clears it');
  // Punch it, and it goes and gets someone else
  const d = out(0, 0, 2.6);
  d.foe.body.setTranslation({ x: 0, y: 0.9, z: -3 }, true);
  d.go(60, (i) => ({ fire: i < 3 }));
  assert(d.seen.some((e) => e.type === 'swat'));
  assert(
    d.seen.some((e) => e.type === 'hit' && e.kind === 'slip' && e.victim === 2 && e.by === 0),
    'it should trip them',
  );
  assert.equal(d.me.missT, 0, 'and it is not a miss');
  const old = out(0, 5, 0, 16);
  old.go(5, {});
  assert.equal(old.s.prank, null, 'it goes away');
  // A drink: jog and you skid, sprint and you fall. Either way it stays
  const e = out(1, 0, 1.5);
  e.go(40, { z: -0.7 });
  assert(e.seen.some((v) => v.type === 'skid') && !fell(e, 'wet'));
  assert(e.s.prank);
  const f = out(1, 0, -3);
  f.go(70, { z: -1 });
  assert(fell(f, 'wet'));
  assert(f.s.prank);
  // A dog: takes the ball, and gives it up to whoever touches it, or after a while
  const g = out(2, 6, 4);
  g.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true);
  g.s.owner = g.me;
  g.go(90, {});
  assert(g.seen.some((v) => v.type === 'fetch' && v.victim === 0));
  assert.equal(g.s.owner, null);
  const P = g.s.prank;
  assert.equal(P.has, 1);
  const q = g.s.ball.translation();
  assert(Math.hypot(q.x - P.x, q.z - P.z) < 2, 'it has the ball');
  g.me.body.setTranslation({ x: q.x, y: 0.9, z: q.z }, true);
  g.go(10, {});
  assert.equal(g.s.owner, g.me, 'and you can take it back');
  g.go(200, {});
  assert.equal(g.s.prank, null, 'then it goes home');
  const k = out(2, 6, 4);
  k.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true);
  k.go(900, {});
  assert.equal(k.s.prank, null);
  assert.deepEqual(k.s.score, [0, 0], 'a dog never scores');
  // The dev menu's slider: never, or a lot more
  const sent = (crowd) => {
    const { s } = duel(9);
    s.tune.crowd = crowd;
    s.prankT = 14;
    let n = 0;
    for (let i = 0; i < 60 * 90; i++) {
      for (const p of s.players) {
        p.input = { x: 0, z: 0 };
      }
      if (s.phase !== 'play') {
        s.phase = 'play';
      }
      s.step();
      n += s.events.splice(0).filter((e) => e.type === 'prank').length;
    }
    return n;
  };
  const usual = sent(1);
  const lots = sent(10);
  assert.equal(sent(0), 0);
  assert(usual >= 1 && usual <= 4, `usually ${usual}`);
  assert(lots >= 7, `turned up: ${lots}`);
  // Whatever the crowd sends lands on the court and clear of people
  for (let i = 0; i < 60; i++) {
    const r = duel();
    r.s.send(i % 3);
    const u = r.s.prank;
    if (u.kind < 2) {
      assert(
        Math.abs(u.x) <= 9 &&
          Math.abs(u.z) <= 13 &&
          r.s.players.every(
            (p) => Math.hypot(p.body.translation().x - u.x, p.body.translation().z - u.z) > 2.5,
          ),
      );
    }
  }
}
console.log('crowd ok: peel, drink, dog');
