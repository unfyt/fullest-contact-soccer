// Kicking: it goes where you aim, however you're running.
import assert from 'node:assert/strict';
import { duel } from './duel.js';

{
  const UP = Math.PI;
  const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  function kicker({ z = 6, mate = [9, 14], stick = 0, sprint = 0 } = {}) {
    const { s, me, foe } = duel(3);
    const pal = s.players[1];
    const seen = [];
    for (const [p, x, y] of [
      [me, 0, z],
      [pal, ...mate],
      [foe, -9, -14],
    ]) {
      p.body.setTranslation({ x, y: 0.9, z: y }, true);
    }
    s.ball.setTranslation({ x: 0, y: 0.42, z: z - 1 }, true);
    s.owner = s.lastTouch = me;
    me.face = UP;
    me.sprint = sprint;
    const go = (n, f) => {
      for (let i = 0; i < n; i++) {
        for (const p of s.players) {
          p.input = { x: 0, z: 0 };
        }
        me.input = { x: 0, z: -stick, ...f?.(i) };
        s.step();
        seen.push(...s.events.splice(0));
      }
    };
    return {
      s,
      me,
      pal,
      foe,
      seen,
      go,
      kick: () => seen.find((e) => e.type === 'kick'),
      way: () => {
        const v = s.ball.linvel();
        return Math.atan2(v.x, v.z);
      },
      speed: () => Math.hypot(s.ball.linvel().x, s.ball.linvel().z),
      flick: (to, pow) => go(4, (i) => (i < 1 ? { kick: true, to, pow } : {})),
    };
  }
  for (const [stick, sprint] of [
    [0, 0],
    [0.7, 0],
    [1, 1],
  ]) {
    for (const to of [0.5, 1.6, -1.2, 2.4]) {
      const k = kicker({ stick, sprint, mate: [-9, 15] });
      k.flick(to, 0.5);
      assert(k.kick(), 'it should kick');
      assert(off(k.way(), to) < 0.05, `aimed ${to} at speed ${stick}, went ${k.way()}`);
      if (stick) {
        assert(off(k.me.face, UP) < 0.7, 'a kick behind you should not turn you round');
      }
    }
  }
  const soft = kicker();
  const hard = kicker();
  soft.flick(1.5, 0);
  hard.flick(1.5, 1);
  assert(soft.speed() < 12 && hard.speed() > 24, `${soft.speed()} and ${hard.speed()}`);
  // Close to your teammate is close enough, and gets there at the same pace however hard it was. Not close
  // stays not close
  const at = Math.atan2(5, -6);
  const near = [0, 1].map((pow) => {
    const k = kicker({ mate: [5, 0] });
    k.flick(at + 0.2, pow);
    assert.equal(k.kick().kind, 'pass');
    assert(off(k.way(), at) < 0.05);
    return k.speed();
  });
  assert(Math.abs(near[0] - near[1]) < 0.1);
  const wide = kicker({ mate: [5, 0] });
  wide.flick(at - 0.5, 0.2);
  assert.equal(wide.kick().kind, 'shot');
  assert(off(wide.way(), at - 0.5) < 0.05, 'it should not be pulled to a teammate you were not pointing at');
  // Both in line: gently finds your teammate, hard shoots
  for (const [pow, kind] of [
    [0.2, 'pass'],
    [0.9, 'shot'],
  ]) {
    const k = kicker({ z: 0, mate: [0, -8] });
    k.flick(UP, pow);
    assert.equal(k.kick().kind, kind);
  }
  // Just off target is pulled inside the post
  const post = kicker({ z: -8 });
  post.flick(UP + 0.45, 0.9);
  assert(off(post.way(), UP) < 0.4 && off(post.way(), UP) > 0.2, `went ${post.way()}`);
  // Holding charges, slows you down, and turns into a cannon that can't be a pass. Let go early and it's just
  // a harder kick
  const h = kicker({ stick: 0.7, mate: [0, -3], z: 12 });
  h.go(30, () => ({ kick: true }));
  const v = h.me.body.linvel();
  assert(Math.hypot(v.x, v.z) < 4, 'charging should slow you down');
  assert(
    h.seen.some((e) => e.type === 'windup') && !h.kick(),
    'everyone sees it coming, and nothing leaves until you let go',
  );
  assert.notEqual(h.s.label(h.me, 'kick'), 'Cannon!');
  h.go(30, () => ({ kick: true }));
  assert(h.seen.some((e) => e.type === 'loaded'));
  assert.equal(h.s.label(h.me, 'kick'), 'Cannon!');
  assert(h.s.lineUp(h.me).full && !h.s.lineUp(h.me).mate);
  h.go(3);
  assert.equal(h.kick().kind, 'cannon');
  assert(h.s.hot && !h.me.charge);
  // A hit ends the charge, and so does losing the ball
  const lost = kicker();
  lost.go(50, () => ({ kick: true }));
  lost.foe.body.setTranslation({ x: 0, y: 0.9, z: 7.5 }, true);
  lost.foe.face = UP;
  lost.go(30, (i) => {
    lost.foe.input = { x: 0, z: 0, fire: i < 3 };
    return { kick: true };
  });
  assert(!lost.me.charge && !lost.kick(), 'getting hit should lose it');
  // A tap goes the way you're running, or facing if you aren't, and a held ball button in a dodge or on the
  // floor kicks nothing
  const t = kicker({ stick: 0.7, mate: [9, 15] });
  t.go(6, (i) => ({ kick: i < 2 }));
  assert(off(t.way(), UP) < 0.1 && t.speed() > 17);
  const c = kicker();
  c.s.owner = c.pal;
  c.s.ball.setTranslation({ x: 9, y: 0.42, z: 13 }, true);
  c.go(4, (i) => ({ kick: i < 2 }));
  assert(
    c.seen.some((e) => e.type === 'call'),
    'without the ball it calls for it',
  );
}
console.log('kicking ok: taps, flicks, passes, cannons');
