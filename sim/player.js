// The player everyone is, person or bot. Characters only change what's in their own file in sim/characters/,
// and anything they leave out falls back to this.
//
// This file makes the players and lists what they can do. The doing is in sim/player/:
//   update.js     every tick: reading the buttons, running, lying on the floor
//   hits.js       getting hit: knocked down, staggered, dodging it, missing
//   dodge.js      hop, step and roll
//   kick.js       aiming, charging and kicking
//   fire.js       punch, dive and barge
//   celebrate.js  after a goal
//   shared.js     things more than one character does, like holding someone overhead
import { BARGE, DIVE, HP, KICK, REST, STAND_Y, STATS, ZERO, wrap } from './rules.js';
import { ITEMS, ITEM_IDS, moveName } from './items.js';
import { createHits } from './player/hits.js';
import { createDodge } from './player/dodge.js';
import { createKick } from './player/kick.js';
import { createFire } from './player/fire.js';
import { createCelebrate } from './player/celebrate.js';
import { createShared } from './player/shared.js';
import { createUpdate } from './player/update.js';

// What a player remembers during play, and what it is at every kickoff. Times are in seconds, counting down.
const FRESH = {
  // Can't do these yet
  cdFire: 0, // Fire
  cdDodge: 0, // dodge
  noGrab: 0, // touch the ball
  // Getting hit
  inv: 0, // nothing can hit you
  hurt: 0, // until your health starts coming back
  stop: 0, // frozen on impact
  launch: null, // where you'll fly when that ends
  slip: 0, // dives still go through you after a dodge
  slow: 0, // stumbling
  limp: 0, // shot in the leg
  wet: 0, // shoes, from a spilled drink
  flung: 0, // flying, because someone threw you
  thrower: 0, // who that was
  // Your combo, and swings that missed
  combo: 0, // punches landed in a row
  comboT: 0, // time left to land the next
  miss: 0,
  missT: 0,
  // Breath
  wind: 1, // how much you have, 0 to 1
  rest: 0, // until it starts coming back
  spent: 0, // 1 if you ran out and have to ease off
  ran: 0, // you were sprinting a moment ago
  // Kicking and aiming
  charge: 0, // how long Kick has been held
  to: 0, // the direction you're aiming a kick
  pow: 0, // and how hard, 0 to 1
  way: 0, // the direction of a dodge
  aims: 0, // shots aimed
  // The buttons: the last press, kept for a moment in case you can't do it yet, and what was held last tick
  buf: null,
  was: {},
  hold: 0, // how long you've held your character's icon
  // For drawing
  kickAnim: 0,
  aimAnim: 0,
  stride: 0,
  call: 0, // your teammate wants the ball
  // Sent over the boards
  offX: 0,
  offZ: 0,
  // For bots
  think: 0,
  tell: 0, // the "!" before they swing
  plan: null,
  force: null, // which Fire move to do, whatever their speed
  recv: null, // where a pass is going to arrive
  aimFor: 1,
};

export function createPlayers(sim, R, kit) {
  const { players, world } = sim;
  const { emit, at, flat, go, mateOf } = kit;

  const noStats = () => Object.fromEntries(STATS.map((name) => [name, 0]));

  function makePlayer(team, id) {
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(id, STAND_Y, 0)
        .lockRotations()
        .setAngularDamping(1)
        .setCanSleep(false),
    );
    const shape = R.ColliderDesc.capsule(0.5, 0.4).setMass(5).setFriction(0).setRestitution(0.35);
    return {
      id,
      team,
      body,
      col: world.createCollider(shape, body),
      human: false,
      item: null, // which character they are
      ammo: 0, // and how many uses are left
      input: { x: 0, z: 0 },
      was: {},
      hp: HP,
      stats: noStats(),
    };
  }
  for (const [id, team] of [0, 0, 1, 1].entries()) {
    players.push(makePlayer(team, id));
  }

  // ---------- Small things everyone needs ----------
  // On your feet, whatever you were doing
  function stand(player) {
    player.state = 'up';
    player.t = 0;
    player.act = null;
    player.aim = null;
    player.sprint = 0;
    if (player.off) {
      player.col.setSensor(false);
    }
    player.off = 0;
    if (!(player.hp > 0)) {
      player.hp = HP;
    }
    player.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    player.body.setAngvel(ZERO, true);
    player.body.lockRotations(true, true);
    player.col.setFriction(0);
  }

  // For a kickoff: everything but your health and your character forgotten
  function reset(player) {
    stand(player);
    Object.assign(player, FRESH, { was: {} });
  }

  // Start a move from MOVES, below
  function act(player, kind, seconds, hits = []) {
    player.state = 'act';
    player.act = { kind, n: 0, t: seconds, dur: seconds, hits: new Set(hits) };
  }

  // Done with it, and back on your feet
  function finish(player) {
    player.state = 'up';
    player.act = null;
  }

  // Slow down by yourself. keep is how much of your speed is left after each tick
  function coast(player, keep) {
    const { x, z } = player.body.linvel();
    go(player, x * keep, z * keep);
  }

  // Use some breath. Run out, and there's no sprinting until you ease off and get some back
  function tire(player, amount) {
    player.rest = REST;
    player.wind = Math.max(0, player.wind - amount);
    if (player.wind || player.spent) {
      return;
    }
    player.spent = 1;
    emit('puffed', at(player), { by: player.id });
  }

  // The nearest opponent within range, and no further than cone from the angle
  function pick(player, angle, cone, range) {
    const from = at(player);
    let nearest = range;
    let best = null;
    for (const victim of players) {
      if (victim.team === player.team || victim.state === 'down' || victim.state === 'held') {
        continue;
      }
      const position = at(victim);
      const distance = flat(position, from);
      const direction = Math.atan2(position.x - from.x, position.z - from.z);
      if (distance < nearest && Math.abs(wrap(direction - angle)) < cone) {
        nearest = distance;
        best = victim;
      }
    }
    return best;
  }

  // The angle from one player to another. lead: seconds ahead to aim, for each metre between them
  function angTo(player, target, lead = 0) {
    const from = at(player);
    const to = at(target);
    const running = target.body.linvel();
    const ahead = flat(from, to) * lead;
    return Math.atan2(to.x + running.x * ahead - from.x, to.z + running.z * ahead - from.z);
  }

  // ---------- What a button does depends on how fast you're going ----------
  function gait(player) {
    if (player.force) {
      return player.force;
    }
    // Mid-combo you keep punching, however fast you're going
    if (player.sprint > 0.5 && !(player.comboT > 0)) {
      return 'sprint';
    }
    const stick = Math.hypot(player.input.x, player.input.z);
    return stick < 0.25 ? 'still' : 'jog';
  }

  // Anyone can punch a banana peel, characters too
  const atPeel = (player, speed) => speed === 'jog' && kit.peelNear(player);

  // The words on the buttons
  function label(player, button) {
    if (player.state === 'held') {
      return 'Wriggle!';
    }
    if (player.state === 'down') {
      return 'Get up!';
    }
    return button === 'fire' ? fireLabel(player) : kickLabel(player);
  }

  function kickLabel(player) {
    if (player.charge >= KICK.full) {
      return 'Cannon!';
    }
    return sim.owner === mateOf(player) ? 'Call for it' : 'Kick';
  }

  function fireLabel(player) {
    if (kit.canParty(player)) {
      return 'Celebrate';
    }
    const midMove = doing(player)?.says;
    if (midMove) {
      return midMove;
    }
    if (player.state === 'aim') {
      return 'Let go!';
    }
    const speed = gait(player);
    if (player.comboT > 0 && !player.item && speed !== 'sprint') {
      return ['Punch', 'Again!', 'Haymaker!'][player.combo];
    }
    if (sim.owner === player) {
      return moveName('ball', player.item);
    }
    const move = WORN[player.item]?.reads?.(player, speed) || speed;
    return moveName(move, atPeel(player, speed) ? null : player.item);
  }

  // ---------- The move someone is in the middle of ----------
  const doing = (player) => MOVES[player.act?.kind];
  // An early flick waits until the move is ready for it
  const settled = (player) => !(player.act.t >= doing(player).waits);
  // The screen asks this, so that a thumb already holding a button can flick too
  function wantsFlick(player) {
    if (player.state !== 'act') {
      return false;
    }
    const aboutToLevitate = player.act.kind === 'cast' && player.act.n === 1;
    return !!doing(player).flick || aboutToLevitate;
  }

  Object.assign(kit, {
    noStats,
    stand,
    reset,
    act,
    finish,
    coast,
    tire,
    pick,
    angTo,
    gait,
    atPeel,
    doing,
    settled,
  });
  // Characters are made below, but getting hit has to ask the luchador
  kit.parried = (...args) => WORN.luchador.parried(...args);
  Object.assign(kit, createHits(sim, kit));
  Object.assign(kit, createDodge(sim, kit));
  Object.assign(kit, createKick(sim, kit));
  Object.assign(kit, createFire(sim, kit));
  Object.assign(kit, createCelebrate(sim, kit));
  Object.assign(kit, createShared(sim, kit));

  // ---------- The characters ----------
  // Everyone is the same player, and a character is only what's different about them. Each has a file in
  // sim/characters/, which makes:
  //   still(p), jog(p)  Fire without the ball
  //   ball(p)           Fire with it. Anything missing falls back to what everyone does
  //   touch(p, v)       their dive reached an opponent, instead of the tackle
  //   land(p)           their dive hit the floor. True if it caught anyone
  //                     Everyone's dive looks the same coming, with the same speed and reach, so only the end
  //                     can differ
  //   acts              their entries in MOVES
  //   reads(p, way)     which move the button should name, if it isn't the usual one
  //   bot               what a bot does with it. Each says how to press Fire ('still' or 'jog'), or nothing:
  //     attacked(p)       someone's coming at them
  //     spare(p, near)    nothing better to do
  //     far(p, d)         the ball's carrier is out of reach
  //     loose(p, d)       the ball is free
  //     ball(p, near, d)  true to use the move with the ball
  const WORN = Object.fromEntries(ITEM_IDS.map((id) => [id, ITEMS[id].create(sim, kit)]));
  kit.WORN = WORN;
  // What the rest of the rules needs from them: parries happen when you're hit, shots and fans outlive the
  // character who sent them
  kit.catches = WORN.luchador.catches;
  kit.aiming = WORN.gun.aiming;
  kit.updateShots = WORN.gun.updateShots;
  kit.updateFans = WORN.coach.updateFans;
  kit.lap = WORN.coach.lap;
  kit.fanNear = WORN.coach.fanNear;

  // ---------- The moves ----------
  // Everything that takes a moment to do: what everyone can do, then each character's own (acts, in their
  // files). player.act.kind is a name in here, and player.act is only numbers, so it can be saved and sent.
  // Saves store the position in this list, so when it changes, so does ROOM in net.js.
  //   tick(p)        what it does each tick, after its clock (p.act.t, counting down) has moved. Required, and
  //                  it has to end the move
  //   ball(p)        it has hold of the ball, and this puts the ball in its place. Nobody can take it, not even
  //                  the dog
  //   flick(p, way)  a flick, or letting go of the ball button, does this instead of dodging
  //   waits          no flick until p.act.t is under this
  //   grips          whoever is in p.act.hits is held
  //   mash(act)      what each of their presses does. Without it they can't get out
  //   scares         how close it gets before a bot tries to dodge it
  //   fells          from this many seconds before the end, it knocks a fan over
  //   says           what Fire's button says meanwhile
  //   bot(p, input)  what a bot does meanwhile. Without it, nothing
  const MOVES = {
    dive: { tick: kit.diving, scares: 5, fells: DIVE.dur },
    punch: { tick: kit.punching, scares: 2.5, fells: 9 },
    step: { tick: kit.dodging },
    roll: { tick: kit.dodging },
    hop: { tick: kit.dodging },
    party: { tick: kit.partying },
    barge: { tick: kit.charging, scares: 5, fells: BARGE.dur },
  };
  for (const id of ITEM_IDS) {
    Object.assign(MOVES, WORN[id].acts);
  }

  Object.assign(sim, { moves: MOVES, gait, label, wantsFlick, lineUp: kit.lineUp, needs: kit.breathNeeded });
  return createUpdate(sim, kit);
}
