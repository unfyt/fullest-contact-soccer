// One player, one tick: what they pressed, then whatever their state lets them do about it.
//
// player.state is one of:
//   up    on their feet: running, and free to do anything
//   act   in the middle of a move from MOVES, in sim/player.js
//   aim   the cowboy, lining up a shot
//   stun  staggering
//   down  on the floor, or over the boards
//   held  someone has hold of them
import {
  CATCH,
  CHASE,
  DODGE,
  GET_UP,
  HEAL,
  HP,
  JOG,
  KICK,
  PITCH,
  SECOND_WIND,
  STAND_Y,
  STEP,
  TOSS,
  WITH_BALL,
  ZERO,
  clamp,
  heading,
  mix,
  turn,
  wrap,
} from '../rules.js';
import { ITEMS, ITEM_IDS } from '../items.js';

// How strong the ice is, on everyone or on one cursed team. Check with tests/curses.js: sliding as much as
// everyone does on shared ice, a cursed team let in 87% of the goals
const ALL_SLIP = 0.28;
const SLIP = 0.6;

const FULL_STICK = 0.92; // pushed further than this, you want to sprint
const REMEMBER = 0.16; // how long a press waits for you to be able to do it
// These all count down to nothing
const CLOCKS = [
  'cdFire',
  'inv',
  'noGrab',
  'kickAnim',
  'aimAnim',
  'slow',
  'call',
  'limp',
  'hurt',
  'comboT',
  'missT',
  'rest',
  'cdDodge',
  'ran',
  'flung',
  'slip',
  'wet',
];

export function createUpdate(sim, kit) {
  const { players, tune } = sim;
  const { emit, attack, at, mateOf, on, flat, go, cast, dropItem, wearIt, runOut } = kit;
  const { stand, tire, gait, doing, settled, bowl, fresh, dodge, charge, doKick, doFire } = kit;

  function updatePlayer(player) {
    if (player.stop > 0) {
      freeze(player);
      return;
    }
    for (const clock of CLOCKS) {
      player[clock] = Math.max(0, player[clock] - STEP);
    }
    readButtons(player);
    updateCharacter(player);
    recover(player);
    charge(player);

    if (player.state === 'held') {
      wriggle(player);
    } else if (player.state === 'down' && player.off > 0) {
      runLap(player);
    } else if (player.state === 'down') {
      lieThere(player);
    } else if (player.state === 'stun') {
      stagger(player);
    } else if (player.state === 'aim') {
      kit.aiming(player);
    } else if (player.state === 'act') {
      carryOn(player);
    } else {
      moveFreely(player);
    }
  }

  // Locked in place by a hit, until it lets go of you
  function freeze(player) {
    player.stop -= STEP;
    player.body.setLinvel(ZERO, true);
    if (player.stop <= 0 && player.launch) {
      player.body.setLinvel(player.launch.lin, true);
      player.body.setAngvel(player.launch.ang, true);
      player.launch = null;
    }
  }

  // ---------- Buttons ----------
  // The way the stick points, or the way you're facing if it's hardly pushed
  function stickAngle(player) {
    const { x, z } = player.input;
    return Math.hypot(x, z) > 0.25 ? Math.atan2(x, z) : wrap(player.face);
  }

  // player.buf ends up as the last thing pressed: 'kick', 'fire', 'dodge', or 'boot' for letting go of Kick
  function readButtons(player) {
    const { input, was } = player;
    if (input.kick) {
      player.to = input.to ?? stickAngle(player);
      player.pow = input.pow ?? KICK.tap;
    } else if (was.kick && canBoot(player)) {
      player.buf = { b: 'boot', t: REMEMBER };
    }
    for (const button of ['kick', 'fire', 'dodge']) {
      if (input[button] && !was[button]) {
        player.buf = { b: button, t: REMEMBER };
      }
      was[button] = !!input[button];
    }
    if (input.dodge) {
      player.way = input.way ?? stickAngle(player);
    }
    if (player.buf) {
      player.buf.t -= STEP;
      if (player.buf.t <= 0) {
        player.buf = null;
      }
    }
  }

  // Letting go of Kick means something when you're on your feet, dodging, or in a move that sends the ball
  const canBoot = (player) => player.state === 'up' || player.act?.kind in DODGE || !!doing(player)?.flick;

  // ---------- Things that happen whatever you're doing ----------
  function updateCharacter(player) {
    // Hold the character's own icon to toss it over your shoulder, for anyone to pick up
    const tossing = player.input.drop && player.item && !cast(player) && ['up', 'act'].includes(player.state);
    player.hold = tossing ? Math.min(TOSS, player.hold + STEP) : 0;
    if (player.hold >= TOSS && player.state === 'up') {
      player.hold = 0;
      const { dx, dz } = heading(player.face);
      dropItem(player, -dx, -dz);
    }
  }

  function recover(player) {
    if (!player.rest) {
      player.wind = Math.min(1, player.wind + STEP / CATCH);
    }
    if (!player.hurt && player.hp > 0) {
      player.hp = Math.min(HP, player.hp + HEAL * STEP);
    }
    // The reel stops, and you find out who you are
    if (player.roll > 0) {
      player.roll -= STEP;
      if (player.roll <= 0) {
        player.roll = 0;
        const prize = ITEM_IDS[player.prize];
        if (!player.item) {
          wearIt(player, prize, ITEMS[prize].ammo);
        }
      }
    }
    // Your last use lets you finish the move first
    if (player.item && player.ammo <= 0 && player.state === 'up' && !cast(player)) {
      runOut(player);
    }
  }

  // ---------- When you're not in charge ----------
  function wriggle(player) {
    const holder = players.find((other) => doing(other)?.grips && other.act.hits.has(player));
    if (!holder) {
      player.state = 'up';
      player.inv = 0.4;
      return;
    }
    const { mash } = doing(holder);
    if (player.buf && mash) {
      player.buf = null;
      mash(holder.act);
    }
  }

  // The coach sent you over the boards
  function runLap(player) {
    const pressed = !!player.buf;
    player.buf = null;
    if (pressed) {
      emit('mash', at(player), { by: player.id });
    }
    kit.lap(player, pressed);
  }

  function lieThere(player) {
    const velocity = player.body.linvel();
    if (player.buf) {
      player.buf = null;
      mashToGetUp(player, velocity);
    }
    player.t -= STEP;

    const position = at(player);
    if (player.flung && Math.abs(position.z) > PITCH.l / 2 + 0.4) {
      player.flung = 0;
      emit('delivered', position, { victim: player.id }); // thrown into the goal
    }
    if (player.flung) {
      landOnPeople(player, position, velocity);
    }

    // Not while you're still sliding, unless it's gone on too long
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    if ((player.t <= 0 && speed < 3) || player.t < -0.8) {
      const y = Math.max(position.y, STAND_Y);
      player.body.setTranslation({ x: position.x, y, z: position.z }, true);
      stand(player);
      player.inv = 1;
      emit('up', position, { by: player.id });
    }
  }

  // It helps, a little, and slows the slide too. Once your time is up a press gets you up even if you're still
  // sliding
  function mashToGetUp(player, velocity) {
    if (player.t > 0) {
      player.t *= GET_UP;
    } else {
      player.t = -1;
    }
    player.body.setLinvel({ x: velocity.x * 0.85, y: velocity.y, z: velocity.z * 0.85 }, true);
    emit('mash', at(player), { by: player.id });
  }

  // Anyone a thrown player lands on goes down too
  function landOnPeople(player, position, velocity) {
    const speed = Math.hypot(velocity.x, velocity.z);
    if (speed <= 5) {
      return;
    }
    for (const victim of players) {
      if (victim === player || victim.id === player.thrower || victim.state === 'down') {
        continue;
      }
      const there = at(victim);
      if (flat(there, position) < 1.35 && Math.abs(there.y - position.y) < 1.7) {
        bowl(player, victim, velocity, speed);
      }
    }
  }

  function stagger(player) {
    const { x, z } = player.body.linvel();
    go(player, x * 0.9, z * 0.9);
    player.t -= STEP;
    if (player.t <= 0) {
      player.state = 'up';
      player.inv = 0.4;
    }
  }

  // ---------- In the middle of a move ----------
  function carryOn(player) {
    const move = doing(player);
    // A flick sends the ball, and so does letting go of the ball button
    if (move.flick && ['dodge', 'boot'].includes(player.buf?.b)) {
      if (settled(player)) {
        const way = player.buf.b === 'boot' ? player.to : player.way;
        player.buf = null;
        move.flick(player, way);
        return;
      }
      player.buf.t = REMEMBER; // too early, so it waits
    }
    player.act.t -= STEP;
    move.tick(player);
  }

  // ---------- On your feet ----------
  function moveFreely(player) {
    if (tryDodge(player)) {
      return;
    }
    run(player);

    const pressed = player.buf?.b;
    if (pressed === 'boot') {
      player.buf = null;
      doKick(player);
    } else if (pressed === 'kick') {
      player.buf = null;
      callForIt(player);
    } else if (pressed === 'fire' && player.cdFire <= 0) {
      player.buf = null;
      doFire(player, gait(player));
    }
  }

  function tryDodge(player) {
    if (player.buf?.b !== 'dodge' || player.cdDodge > 0 || player.slow > 0 || player.limp > 0) {
      return false;
    }
    player.buf = null;
    if (!fresh(player)) {
      emit('nope', at(player), { by: player.id });
      return false;
    }
    dodge(player);
    return true;
  }

  // Pressing Kick when your teammate has the ball
  function callForIt(player) {
    if (sim.owner && sim.owner === mateOf(player)) {
      sim.owner.call = 0.8;
      emit('call', at(player), { by: player.id });
    }
  }

  function run(player) {
    const { x, z } = player.input;
    const stick = Math.min(1, Math.hypot(x, z));
    const direction = Math.atan2(x, z);
    const charging = player.charge > KICK.wait;
    updateSprint(player, stick, direction, charging);

    const { sprint } = player;
    const speed = topSpeed(player, stick, charging);
    if (charging) {
      player.face = turn(player.face, player.to, 0.2);
    } else if (stick > 0.12) {
      player.face = turn(player.face, direction, mix(0.26, 0.05, sprint));
    }

    // At speed you go where you face, not where you point
    const { dx, dz } = heading(sprint > 0.3 ? player.face : direction);
    const push = stick > 0.12 ? 1 : 0;
    const velocity = player.body.linvel();
    const grip = gripOf(player);
    go(
      player,
      velocity.x + (dx * speed * push - velocity.x) * grip,
      velocity.z + (dz * speed * push - velocity.z) * grip,
    );
  }

  // player.sprint goes from 0 to 1 as you get up to speed. Past halfway, you're sprinting
  function updateSprint(player, stick, direction, charging) {
    const turning = Math.abs(wrap(direction - player.face));
    if (player.sprint > 0.5 && stick > 0.25 && turning > 2) {
      player.sprint = 0;
      player.slow = 0.22;
      emit('skid', at(player), { by: player.id });
    }
    if (stick <= FULL_STICK && player.wind > SECOND_WIND) {
      player.spent = 0;
    }

    // A combo keeps you on your feet: holding the stick at full doesn't turn the next punch into a tackle
    const able = !player.spent && !(player.comboT > 0) && player.limp <= 0 && player.slow <= 0 && !charging;
    const wants = stick > FULL_STICK && able && turning < 2;
    const before = player.sprint;
    player.sprint = clamp(before + (wants ? STEP / 0.35 : -STEP / 0.15), 0, 1);
    if (before <= 0.5 && player.sprint > 0.5) {
      emit('sprint', at(player), { by: player.id });
    }
    if (wants) {
      tire(player, STEP / tune.stamina);
    }
    // A double tap means letting go for a moment, so a sprint counts for a little longer
    if (player.sprint > 0.5) {
      player.ran = 0.45;
    }
  }

  function topSpeed(player, stick, charging) {
    const jog = tune.speed * 0.85 * Math.min(1, stick / JOG);
    let speed = mix(jog, tune.speed * tune.sprint, player.sprint);
    if (!player.human) {
      speed *= 0.78 + 0.14 * tune.bots;
    }
    speed *= ITEMS[player.item]?.pace ?? 1;
    if (sim.owner === player) {
      speed *= WITH_BALL;
    } else if (isChasing(player)) {
      // It brings you close, and the tackle is still yours to land
      const distance = flat(at(sim.owner), at(player));
      speed *= 1 + CHASE.boost * clamp((distance - CHASE.near) / (CHASE.far - CHASE.near), 0, 1);
    }
    if (player.limp > 0) {
      speed *= 0.55;
    }
    if (player.slow > 0) {
      speed *= 0.3;
    }
    if (charging) {
      speed *= KICK.pace;
    }
    return speed;
  }

  // The other team has the ball, and is past you
  function isChasing(player) {
    const { owner } = sim;
    if (!owner || owner.team === player.team) {
      return false;
    }
    return (at(owner).z - at(player).z) * attack(owner.team) > 0;
  }

  // How quickly you get to the speed you want, each tick
  function gripOf(player) {
    let ice = 1;
    if (on('ice')) {
      ice = ALL_SLIP;
    } else if (on('ice', player.team)) {
      ice = SLIP;
    }
    return mix(0.2, 0.11, player.sprint) * ice * (player.wet > 0 ? 0.12 : 1);
  }

  return { updatePlayer };
}
