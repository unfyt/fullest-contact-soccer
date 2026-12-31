// The coach: his fans, his clipboard, sending people into the stands, and the punt.
import assert from 'node:assert/strict';
import {
  DOWN,
  RIGHT,
  UP,
  diver,
  dodgeFrom,
  duel,
  fireFrom,
  mashKick,
  place,
  positionOf,
  speedOf,
  tapFire,
} from './duel.js';
import { describe, test } from './test.js';

const SECOND = 60; // ticks

// Somebody who's already on the court. What each field means is in sim/characters/fans.js
const fanAt = (x, z, more = {}) => ({
  team: 0,
  k: 0,
  by: 0,
  now: 1,
  x,
  z,
  vx: 0,
  vz: 0,
  sx: 1,
  t: 0,
  kick: 0,
  bump: 0,
  ...more,
});

describe("You're in!", () => {
  test('a fan climbs over, plays for a while, and goes home', () => {
    const { sim, me, play, has } = duel({ gap: 9, as: 'coach' });
    me.ammo = 2;
    play(SECOND, tapFire);
    assert(has('sub'));
    assert.equal(me.ammo, 1);
    assert.equal(sim.fans.length, 1);
    assert.equal(sim.fans[0].team, me.team);

    play(SECOND);
    assert(Math.abs(sim.fans[0].x) < 11, 'on the court by now');
    play(16 * SECOND);
    assert.equal(sim.fans.length, 0, 'and home again');
  });

  test('hit him first and nobody comes, and it costs nothing', () => {
    const { me, foe, play, has } = duel({ as: 'coach' });
    me.ammo = 2;
    foe.face = DOWN;
    play(70, tapFire, fireFrom(11, 14));
    assert(!has('sub'));
    assert.equal(me.ammo, 2);
  });

  test('two fans at most, and after that it is the clipboard', () => {
    const { sim, me, play, has } = duel({ gap: 9, as: 'coach' });
    me.ammo = 9;
    play(300, (tick) => ({ fire: tick % 80 < 3 }));
    assert.equal(sim.fans.length, 2);
    assert(has('swipe'));
  });

  for (const { who, z } of [
    { who: 'his own side', z: 2.4 },
    { who: 'the other side', z: 0.6 },
  ]) {
    test(`one hit from ${who} and the fan is done`, () => {
      const { sim, foe, play, has } = duel({ gap: 5 });
      sim.fans = [fanAt(0, z, { t: 1 })];
      foe.face = DOWN;
      const isMine = who === 'his own side';
      play(20, isMine ? tapFire : {}, isMine ? {} : tapFire);
      assert(has('fanout'));
      play(9 * SECOND);
      assert.equal(sim.fans.length, 0);
    });
  }

  test('a fan walks into whoever has the ball, and kicks a loose one', () => {
    const { sim, foe, play, has, all, placeBall } = duel({ gap: 6 });
    placeBall(0, -1.2);
    sim.owner = foe;
    sim.fans = [fanAt(3, -2)];
    play(150);
    assert(has('sorry'));
    assert(has('stun'));
    assert(all('kick').some((event) => event.kind === 'fan'));
  });
});

describe('the clipboard', () => {
  // They jog away with the ball and he runs after them, swinging. Also how slow he got while swinging
  function chase(theirs) {
    const duelists = duel({ gap: 3, as: 'coach' });
    const { sim, me, foe, play, placeBall } = duelists;
    foe.face = UP;
    placeBall(0, 0.1);
    sim.owner = foe;
    let slowest = Infinity;
    for (let tick = 0; tick < 70; tick++) {
      const wasFrozen = me.stop > 0; // everyone in a hit stops for an instant
      play(1, { z: -0.75, fire: tick > 20 && tick < 24 }, theirs(tick));
      const isFrozen = wasFrozen || me.stop > 0;
      if (tick > 22 && tick < 45 && !isFrozen) {
        slowest = Math.min(slowest, speedOf(me.body));
      }
    }
    return { ...duelists, slowest };
  }
  const jogAway = () => ({ z: -0.65 });

  test('catches someone with the ball and takes it, without breaking stride', () => {
    const { sim, me, has, slowest } = chase(jogAway);
    assert(has('smack'));
    assert(has('stun'));
    assert(!has('kick'));
    assert.equal(sim.owner, me);
    assert(slowest > 5, `he slowed to ${slowest}`);
  });

  test('a dodge beats it, and a miss costs him', () => {
    const { sim, me, foe, has } = chase((tick) => ({ ...jogAway(), ...dodgeFrom(36, 37, RIGHT)(tick) }));
    assert(has('swipe'));
    assert(!has('smack'));
    assert.equal(sim.owner, foe);
    assert.equal(me.miss, 1);
    assert(me.wind < 0.95);
  });

  const jogSwinging = (tick) => ({ z: -0.6, fire: tick < 3 });
  test('hits both of them if they stand together', () => {
    const { foe, foesMate, play, all } = duel({ gap: 3, as: 'coach' });
    place(foe, 0.45, 1);
    place(foesMate, -0.45, 1);
    play(40, jogSwinging);
    const victims = all('smack').map((event) => event.victim);
    assert.deepEqual(victims.sort(), [foe.id, foesMate.id]);
  });

  test('hits their fans too, and that is not a miss', () => {
    const { sim, me, foe, play, has } = duel({ gap: 9, as: 'coach' });
    sim.fans = [fanAt(0, 1.8, { team: foe.team, by: foe.id, t: 1, kick: 9, bump: 9 })];
    play(40, jogSwinging);
    assert(has('fanout'));
    assert(!me.miss);
  });
});

describe('Take a lap!', () => {
  function sendThem(whileOut = {}) {
    const duelists = diver({ as: 'coach' });
    const { me, foe, dive, play, firstHit } = duelists;
    me.ammo = 1;
    dive(40);
    assert.equal(firstHit()?.kind, 'lap');
    let ticks = 0;
    let furthest = 0;
    while (foe.state === 'down' && ticks < 300) {
      play(1, {}, typeof whileOut === 'function' ? whileOut(ticks) : whileOut);
      furthest = Math.max(furthest, Math.abs(positionOf(foe).x));
      ticks++;
    }
    return { ...duelists, ticks, furthest };
  }

  test('they go over the boards, and come back on their own', () => {
    const { foe, ticks, furthest } = sendThem();
    assert(furthest > 11.3, `they only got to ${furthest}`);
    assert(ticks < 120, `it took ${ticks} ticks`);
    assert.equal(foe.state, 'up');
    assert(Math.abs(positionOf(foe).x) < 11);
    assert(!foe.col.isSensor(), 'solid again');
  });

  test('it gives a use back', () => {
    const { me } = sendThem();
    assert.equal(me.ammo, 2);
  });

  test('mashing gets them back sooner', () => {
    const slow = sendThem().ticks;
    const quick = sendThem(mashKick).ticks;
    assert(quick < slow - 10, `${quick} ticks mashing, ${slow} not`);
  });

  test('a kickoff brings them straight back', () => {
    const { sim, foe, dive } = diver({ as: 'coach' });
    dive(30);
    assert(foe.off > 0, 'they should be out there');
    sim.kickoff();
    assert(!foe.off);
    assert(!foe.col.isSensor());
  });
});

describe('the punt', () => {
  for (const { where, twists } of [
    { where: 'usually', twists: [] },
    { where: 'on the moon', twists: [{ id: 'moon', team: -1 }] },
  ]) {
    test(`lands on its ring and floors whoever is under it, ${where}`, () => {
      const { sim, me, foesMate, play, all, has, giveBall } = duel({ gap: 3, as: 'coach' });
      sim.twists = twists;
      sim.load(sim.save());
      giveBall(me);
      let ring = null;
      for (let tick = 0; tick < 140 && !has('thud'); tick++) {
        play(1, tapFire(tick));
        ring = sim.lob || ring;
        if (ring) {
          place(foesMate, ring.x, ring.z);
        }
      }
      assert(has('thud'));
      const { x, z } = sim.ball.translation();
      const missedBy = Math.hypot(x - ring.x, z - ring.z);
      assert(missedBy < 1, `it landed ${missedBy} m off`);
      const hits = all('hit').map(({ kind, victim }) => ({ kind, victim }));
      assert.deepEqual(hits, [{ kind: 'bonk', victim: foesMate.id }], 'and nobody it went over');
    });
  }
});
