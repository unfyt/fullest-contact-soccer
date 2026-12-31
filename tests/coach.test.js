// The coach and his fans.
import assert from 'node:assert/strict';
import { as, dash } from './duel.js';

{
  // You're in: a fan climbs over, plays for a while and goes home. Get hit first and nobody comes
  const d = as('coach', 9);
  d.me.ammo = 2;
  for (let i = 0; i < 60; i++) {
    d.tick({ fire: i < 3 });
  }
  assert(d.has('sub'));
  assert.equal(d.me.ammo, 1);
  assert.equal(d.s.fans.length, 1);
  assert.equal(d.s.fans[0].team, d.me.team);
  for (let i = 0; i < 60; i++) {
    d.tick();
  }
  assert(Math.abs(d.s.fans[0].x) < 11, 'he should be on the court by now');
  for (let i = 0; i < 60 * 16; i++) {
    d.tick();
  }
  assert.equal(d.s.fans.length, 0, 'and home again after his time is up');
  const e = as('coach', 1.6);
  e.me.ammo = 2;
  e.foe.face = 0;
  for (let i = 0; i < 70; i++) {
    e.tick({ fire: i < 3 }, { fire: i > 10 && i < 14 });
  }
  assert(!e.has('sub'));
  assert.equal(e.me.ammo, 2, 'stopped, so it costs nothing');
  const f = as('coach', 9);
  f.me.ammo = 9;
  for (let i = 0; i < 300; i++) {
    f.tick({ fire: i % 80 < 3 });
  }
  assert.equal(f.s.fans.length, 2, 'two at most');
  assert(f.has('swipe'), 'after that it is the clipboard');
}
{
  // One hit and the fan is done, whoever it is from
  for (const who of ['me', 'foe']) {
    const d = as(null, 5);
    d.s.fans = [
      {
        team: 0,
        k: 0,
        by: 0,
        now: 1,
        x: 0,
        z: who === 'me' ? 2.4 : 0.6,
        vx: 0,
        vz: 0,
        sx: 1,
        t: 1,
        kick: 0,
        bump: 0,
      },
    ];
    d.foe.face = 0;
    for (let i = 0; i < 20; i++) {
      d.tick({ fire: who === 'me' && i < 3 }, { fire: who === 'foe' && i < 3 });
    }
    assert(d.has('fanout'), who);
    for (let i = 0; i < 60 * 9; i++) {
      d.tick();
    }
    assert.equal(d.s.fans.length, 0);
  }
}
{
  // He walks into whoever has the ball, and kicks a loose one
  const d = as(null, 6);
  d.s.owner = d.foe;
  d.s.ball.setTranslation({ x: 0, y: 0.42, z: -1.2 }, true);
  d.s.fans = [{ team: 0, k: 0, by: 0, now: 1, x: 3, z: -2, vx: 0, vz: 0, sx: 1, t: 0, kick: 0, bump: 0 }];
  for (let i = 0; i < 150; i++) {
    d.tick();
  }
  assert(d.has('sorry') && d.has('stun'));
  assert(d.seen.some((e) => e.type === 'kick' && e.kind === 'fan'));
}
{
  // The clipboard: catch someone with the ball and it's yours, without breaking stride. A dodge beats it, and
  // a miss costs you
  const chase = (theirs) => {
    const d = as('coach', 3);
    d.s.owner = d.foe;
    d.foe.face = Math.PI;
    d.s.ball.setTranslation({ x: 0, y: 0.42, z: 0.1 }, true);
    let slow = 99;
    for (let i = 0; i < 70; i++) {
      const frozen = d.me.stop > 0;
      d.tick({ z: -0.75, fire: i > 20 && i < 24 }, theirs(i));
      const u = d.me.body.linvel();
      if (i > 22 && i < 45 && !frozen && !(d.me.stop > 0)) {
        slow = Math.min(slow, Math.hypot(u.x, u.z));
      }
    }
    return { ...d, slow };
  };
  const run = () => ({ z: -0.65 });
  const a = chase(run);
  assert(a.has('smack') && a.has('stun'));
  assert.equal(a.s.owner, a.me, 'the ball should be his');
  assert(a.slow > 5, `he slowed to ${a.slow}`);
  assert(!a.has('kick'));
  const b = chase((i) => ({ z: -0.65, dodge: i === 36, way: 1.57 }));
  assert(b.has('swipe') && !b.has('smack'), 'a dodge should beat it');
  assert.equal(b.s.owner, b.foe);
  assert.equal(b.me.miss, 1);
  assert(b.me.wind < 0.95);
  const pair = as('coach', 3);
  const other = pair.s.players[3];
  pair.foe.body.setTranslation({ x: 0.45, y: 0.9, z: 1 }, true);
  other.body.setTranslation({ x: -0.45, y: 0.9, z: 1 }, true);
  for (let i = 0; i < 40; i++) {
    pair.tick({ z: -0.6, fire: i < 3 });
  }
  assert.deepEqual(
    pair.seen
      .filter((e) => e.type === 'smack')
      .map((e) => e.victim)
      .sort(),
    [2, 3],
    'both of them, if they stand together',
  );
  const f = as('coach', 9);
  f.s.fans = [{ team: 1, k: 0, by: 2, now: 1, x: 0, z: 1.8, vx: 0, vz: 0, sx: 1, t: 1, kick: 9, bump: 9 }];
  for (let i = 0; i < 40; i++) {
    f.tick({ z: -0.6, fire: i < 3 });
  }
  assert(f.has('fanout') && !f.me.miss, 'and their fans');
}
{
  // Take a lap: into the stands, back on your own, and mashing helps. It gives a use back
  const go = (mashing) => {
    const d = dash('coach');
    d.me.ammo = 1;
    let n = 0;
    let out = 0;
    d.go(40);
    assert.equal(d.seen.find((e) => e.type === 'hit')?.kind, 'lap');
    assert.equal(d.me.ammo, 2);
    while (d.foe.state === 'down' && n++ < 300) {
      d.tick({}, { kick: mashing && n % 8 < 4 });
      out = Math.max(out, Math.abs(d.foe.body.translation().x));
    }
    assert(out > 11.3, `only got to ${out}`);
    const q = d.foe.body.translation();
    assert(Math.abs(q.x) < 11 && d.foe.state === 'up' && !d.foe.col.isSensor());
    return n;
  };
  const slow = go(false);
  const quick = go(true);
  assert(slow < 120 && quick < slow - 10, `${slow} ticks, ${quick} mashing`);
  const d = dash('coach');
  d.go(30);
  assert(d.foe.off > 0);
  d.s.kickoff();
  assert(!d.foe.off && !d.foe.col.isSensor(), 'a kickoff brings them straight back');
}
{
  // The punt lands on its ring, goes over whoever is close, and floors whoever stands under it
  for (const moon of [false, true]) {
    const d = as('coach', 3);
    const pal = d.s.players[3];
    if (moon) {
      d.s.twists = [{ id: 'moon', team: -1 }];
      d.s.load(d.s.save());
    }
    d.s.owner = d.me;
    d.s.ball.setTranslation({ x: 0, y: 0.42, z: 3 }, true);
    pal.body.setTranslation({ x: 0, y: 0.9, z: -11 }, true);
    let L;
    for (let i = 0; i < 140 && !d.has('thud'); i++) {
      d.tick({ fire: i < 3 });
      L = d.s.lob || L;
      if (L) {
        pal.body.setTranslation({ x: L.x, y: 0.9, z: L.z }, true);
      }
    }
    const b = d.s.ball.translation();
    const hits = d.seen.filter((e) => e.type === 'hit');
    assert(Math.hypot(b.x - L.x, b.z - L.z) < 1, `landed ${Math.hypot(b.x - L.x, b.z - L.z)} m off`);
    assert.deepEqual(
      hits.map((e) => [e.victim, e.kind]),
      [[3, 'bonk']],
    );
  }
}
console.log('coach ok: fans, clipboard, laps, punts');
