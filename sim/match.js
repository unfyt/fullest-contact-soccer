// The match: kickoffs, what a goal is worth, rounds, house rules, and who wins the night. It says when things
// start and stop, and never how anyone moves. Another way to play would be another file like this one, giving
// sim.js the same answers.
//
// What it looks after on sim:
//   phase    'ready' (waiting for the whistle), 'play', 'goal' (celebrating), 'pick' (choosing a twist) or 'over'
//   timer    seconds left of that phase
//   score    goals this round, by team
//   rounds   rounds won tonight, by team
//   first    the team that kicks off, because they conceded
//   twists   the house rules so far, and choices the three on offer
import {
  GOAL_TIME,
  HP,
  NIGHT,
  OPENING,
  PARTY,
  PICK_TIME,
  PITCH,
  ROUND,
  STAND_Y,
  STEP,
  ZERO,
} from './rules.js';
import { ITEMS } from './items.js';
import { TWISTS, TWIST_IDS, landsOn } from './twists.js';
import { PRANK, PRANKS } from './crowd.js';

export function createMatch(sim, kit) {
  const { players, ball } = sim;
  const { rnd, emit, attack, at, on, flat, knock, celebrate } = kit;

  Object.assign(sim, {
    phase: 'ready',
    timer: 1,
    score: [0, 0],
    rounds: [0, 0],
    first: 0,
    twists: [],
    choices: [],
  });

  // ---------- Starting ----------
  function newMatch() {
    sim.score = [0, 0];
    sim.rounds = [0, 0];
    sim.twists = [];
    sim.choices = [];
    applyTwists();

    // On your own, you kick off
    const people = players.filter((player) => player.human);
    sim.first = people.length === 1 ? people[0].team : (Math.random() * 2) | 0;

    sim.items = [];
    sim.itemT = 4;
    sim.prank = null;
    sim.prankT = sim.practice ? PRANK.practice : PRANK.first;
    sim.rng = (Math.random() * 1e9) | 0;
    for (const player of players) {
      player.item = null;
      player.ammo = 0;
      player.roll = 0;
      player.hp = HP;
      player.stats = kit.noStats();
    }

    kickoff();
    if (!sim.practice) {
      sim.timer = OPENING;
    }
  }

  function kickoff() {
    sim.phase = 'ready';
    sim.timer = 0.9;
    sim.shots.length = 0;
    sim.fans = [];
    sim.idle = 0;
    // The dog goes home. Whatever's on the floor stays there
    if (PRANKS[sim.prank?.kind] === 'dog') {
      sim.prank = null;
    }

    // Whoever conceded gets the ball, like real soccer; it also stops every match opening with a pile-up
    kit.spot(1.2, -attack(sim.first) * 2.6);
    ball.setAngvel(ZERO, true);
    for (const player of players) {
      takePosition(player);
    }
  }

  function takePosition(player) {
    kit.reset(player);
    player.face = attack(player.team) > 0 ? 0 : Math.PI;
    player.side = player.id % 3 ? 1 : -1;
    player.home = homeOf(player);
    updateCharacter(player);
    player.body.setTranslation({ x: player.home.x, y: STAND_Y, z: player.home.z }, true);
    player.body.setLinvel(ZERO, true);
  }

  // One up front and one behind. The team kicking off stands closer
  function homeOf(player) {
    const ownHalf = -attack(player.team);
    const inFront = player.id % 2 === 0;
    if (inFront) {
      return { x: 0, z: ownHalf * (player.team === sim.first ? 4 : 7) };
    }
    return { x: player.team ? -5 : 5, z: ownHalf * 11 };
  }

  function updateCharacter(player) {
    if (sim.practice) {
      return;
    }
    // Nobody stays the same person all night
    if (player.item && !kit.cast(player)) {
      kit.spend(player);
      if (!player.ammo) {
        kit.runOut(player);
      }
    }
    if (on('armed', player.team) && !player.item && !player.roll) {
      player.item = 'gun';
      player.ammo = ITEMS.gun.ammo;
    }
  }

  // ---------- A goal ----------
  function goal(position) {
    const team = position.z < 0 ? 0 : 1;
    const scorer = sim.lastTouch;
    const ownGoal = !!scorer && scorer.team !== team;
    sim.score[team]++;
    if (scorer && !ownGoal) {
      scorer.stats.goals++;
    }
    sim.first = 1 - team;
    sim.phase = 'goal';
    sim.timer = GOAL_TIME;
    sim.owner = null;
    emit('goal', position, { team, by: scorer ? scorer.id : -1, own: ownGoal });

    // The goal explodes, on the side that let it in. The others have something to do
    for (const player of players) {
      if (player.team !== team) {
        blowOver(player, position);
      }
    }
  }

  function blowOver(player, from) {
    const position = at(player);
    const x = position.x - from.x;
    const z = position.z - from.z;
    const distance = Math.hypot(x, z) || 1;
    if (distance >= 11) {
      return;
    }
    // Anyone inside the goal gets thrown out of it
    const insideGoal = Math.abs(position.z) > PITCH.l / 2;
    const dz = insideGoal ? -Math.sign(from.z) : z / distance;
    player.inv = 0;
    knock(player, x / distance, dz, 19 - distance * 0.8, null, { kind: 'goal', stop: 0.05 });
  }

  // The team that conceded has nothing to celebrate
  const canParty = (player) => sim.phase === 'goal' && player.team !== sim.first;

  // Whoever scored. For an own goal, whoever was nearest
  function star() {
    if (sim.lastTouch && canParty(sim.lastTouch)) {
      return sim.lastTouch;
    }
    const toBall = (player) => flat(at(player), ball.translation());
    return players.filter(canParty).sort((a, b) => toBall(a) - toBall(b))[0];
  }

  // ---------- Rounds and house rules ----------
  function applyTwists() {
    for (const player of players) {
      player.body.setGravityScale(on('moon', player.team) ? 0.41 : 1, true);
    }
    kit.fitBall();
    kit.fitGoals();
  }

  function endRound() {
    const winners = sim.score[0] > sim.score[1] ? 0 : 1;
    sim.rounds[winners]++;
    if (sim.rounds[winners] >= NIGHT) {
      sim.phase = 'over';
      emit('over', ZERO);
      return;
    }
    sim.choices = offerTwists(1 - winners);
    sim.phase = 'pick';
    sim.timer = PICK_TIME;
    emit('round', ZERO, { team: winners });
  }

  // Three the losers could pick that aren't already on
  function offerTwists(losers) {
    const left = TWIST_IDS.filter((id) => TWISTS[id].for !== 'all' && !on(id, landsOn(id, losers)));
    const takeOne = () => left.splice((rnd() * left.length) | 0, 1)[0];
    return [takeOne(), takeOne(), takeOne()];
  }

  // The losers pick what lands on the winners, or a perk for themselves. They conceded last, so that's
  // sim.first. The first person to tap decides; bots take a moment.
  function waitForPick() {
    sim.timer -= STEP;
    if (sim.timer > PICK_TIME - 0.4) {
      return;
    }
    const people = players.filter((player) => player.human && player.team === sim.first);
    const vote = people.map((player) => player.input.vote).find((choice) => choice >= 1 && choice <= 3);
    const waitUntil = people.length ? 0 : PICK_TIME - 3;
    if (!vote && sim.timer > waitUntil) {
      return;
    }
    addTwist(sim.choices[vote ? vote - 1 : (rnd() * 3) | 0]);
  }

  function addTwist(id) {
    const team = landsOn(id, sim.first);
    const news = { id, team };
    sim.twists.push({ id, team });

    // The last round: one more, for everyone
    if (Math.min(...sim.rounds) === NIGHT - 1) {
      const left = TWIST_IDS.filter((other) => !sim.twists.some((twist) => twist.id === other));
      news.last = left[(rnd() * left.length) | 0];
      sim.twists.push({ id: news.last, team: -1 });
    }

    sim.choices = [];
    sim.score = [0, 0];
    applyTwists();
    emit('twist', ZERO, news);
    kickoff();
  }

  // ---------- Every tick ----------
  // Before anyone moves. Guests don't run it: the host decides kickoffs and rounds
  function updateMatch() {
    if (sim.phase === 'ready') {
      waitForWhistle();
    } else if (sim.phase === 'goal') {
      waitForCelebration();
    } else if (sim.phase === 'pick') {
      waitForPick();
    }
  }

  function waitForWhistle() {
    sim.timer -= STEP;
    if (sim.timer <= 0) {
      sim.phase = 'play';
      emit('whistle', ZERO);
    }
  }

  function waitForCelebration() {
    // The scorer starts one on their own if nobody has
    const nudge = GOAL_TIME - PARTY.after;
    const partying = players.some((player) => player.act?.kind === 'party');
    if (sim.timer < nudge && sim.timer > nudge - 0.8 && !partying) {
      celebrate(star());
    }

    sim.timer -= STEP;
    if (sim.timer > 0) {
      return;
    }
    if (!sim.practice && Math.max(...sim.score) >= ROUND) {
      endRound();
    } else {
      kickoff();
    }
  }

  return { newMatch, kickoff, goal, canParty, star, applyTwists, updateMatch };
}
