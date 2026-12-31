// Celebrating a goal, alone or with a teammate. It's in the rules, not just the view, so the other team can
// flatten you in the middle of it.
import { DUO, PARTY, SOLO, heading, partyOf, wrap } from '../rules.js';

export function createCelebrate(sim, kit) {
  const { rnd, emit, at, flat, mateOf, go, act, angTo, knock } = kit;

  function celebrate(player) {
    if (!kit.canParty(player) || player.state !== 'up') {
      return;
    }
    const mate = mateOf(player);
    const together = mate.state === 'up' && flat(at(player), at(mate)) < PARTY.near;
    // 0 up: alone. 20 up: with a teammate, who gets 30 up
    const which = together ? 20 + ((rnd() * DUO.length) | 0) : (rnd() * SOLO.length) | 0;
    act(player, 'party', PARTY.time, together ? [mate] : []);
    player.act.n = which;
    player.sprint = 0;
    if (together) {
      act(mate, 'party', PARTY.time, [player]);
      mate.act.n = which + 10;
      mate.sprint = 0;
      faceEachOther(player, mate, partyOf(which));
    }
    emit('party', at(player), {
      by: player.id,
      victim: together ? mate.id : -1,
      name: partyOf(which),
    });
  }

  function faceEachOther(player, mate, name) {
    const toMate = angTo(player, mate);
    // In the boat you both face the same way
    player.face = name === 'row' ? wrap(toMate + Math.PI) : toMate;
    mate.face = wrap(toMate + Math.PI);
  }

  function partying(player) {
    const move = player.act;
    const name = partyOf(move.n);
    const elapsed = move.dur - move.t;
    const [mate] = move.hits;
    const mateWasFlattened = mate && mate.act?.kind !== 'party';
    if (move.t <= 0 || mateWasFlattened) {
      player.state = 'up';
      player.act = null;
      return;
    }
    const { dx, dz } = heading(player.face);
    if (name === 'slide') {
      const speed = Math.max(0, 10 - elapsed * 7);
      go(player, dx * speed, dz * speed);
      return;
    }
    // The teammate comes to the scorer
    if (mate && move.n >= 30 && elapsed < 0.6) {
      joinIn(player, mate, name);
      return;
    }
    const { x, z } = player.body.linvel();
    go(player, x * 0.8, z * 0.8);
    if (name === 'five' && move.n < 30 && elapsed > 0.95) {
      slap(player, mate, dx, dz);
    }
  }

  // Run to just in front of them, or behind them in the boat
  function joinIn(player, scorer, name) {
    const from = at(player);
    const to = at(scorer);
    const facing = heading(scorer.face);
    const side = name === 'row' ? -1 : 1;
    const x = (to.x + facing.dx * side * 1.15 - from.x) * 8;
    const z = (to.z + facing.dz * side * 1.15 - from.z) * 8;
    const limit = Math.min(1, 13 / (Math.hypot(x, z) || 1));
    go(player, x * limit, z * limit);
  }

  // A high five, a bit too hard
  function slap(player, mate, dx, dz) {
    emit('slap', at(player), { by: player.id, victim: mate.id });
    player.inv = 0;
    mate.inv = 0;
    knock(player, -dx, -dz, 8, null, { kind: 'slap', stop: 0.12 });
    knock(mate, dx, dz, 8, null, { kind: 'slap', stop: 0.12 });
  }

  return { celebrate, partying };
}
