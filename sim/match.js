// The match: kickoffs, what a goal is worth, rounds, house rules, and who wins the night. It says when things
// start and stop, and never how anyone moves. Another way to play would be another file like this one, giving
// sim.js the same answers.
import { GOAL_TIME, HP, NIGHT, OPENING, PARTY, PICK_TIME, PITCH, ROUND, STAND_Y, STEP } from './rules.js';
import { ITEMS } from './items.js';
import { TWISTS, TWIST_IDS, landsOn } from './twists.js';
import { PRANK } from './crowd.js';

export function createMatch(sim, kit) {
  const { players, ball } = sim;
  const {
    rnd,
    emit,
    attack,
    at,
    on,
    flat,
    fitGoals,
    fitBall,
    spot,
    cast,
    spend,
    runOut,
    knock,
    celebrate,
    noStats,
    reset,
  } = kit;
  const { l } = PITCH;
  // first: who kicks off, because they conceded. rounds: how many each has won. choices: the three twists on
  // offer
  Object.assign(sim, {
    score: [0, 0],
    phase: 'ready',
    timer: 1,
    first: 0,
    rounds: [0, 0],
    twists: [],
    choices: [],
  });

  function newMatch() {
    const hs = players.filter((p) => p.human);
    sim.score = [0, 0];
    sim.rounds = [0, 0];
    sim.twists = [];
    sim.choices = [];
    applyTwists();
    sim.first = hs.length === 1 ? hs[0].team : (Math.random() * 2) | 0;
    sim.items = [];
    sim.itemT = 4;
    sim.prank = null;
    sim.prankT = sim.practice ? PRANK.practice : PRANK.first;
    sim.rng = (Math.random() * 1e9) | 0;
    for (const p of players) {
      p.item = null;
      p.ammo = 0;
      p.roll = 0;
      p.hp = HP;
      p.stats = noStats();
    }
    kickoff();
    if (!sim.practice) {
      sim.timer = OPENING;
    }
  }
  function applyTwists() {
    for (const p of players) {
      p.body.setGravityScale(on('moon', p.team) ? 0.41 : 1, true);
    }
    fitBall();
    fitGoals();
  }
  function kickoff() {
    sim.phase = 'ready';
    sim.timer = 0.9;
    sim.shots.length = 0;
    sim.fans = [];
    sim.idle = 0;
    // the dog goes home. Whatever's on the floor stays there
    if (sim.prank?.kind === 2) {
      sim.prank = null;
    }
    // Whoever conceded gets the ball, like real soccer; it also stops every match opening with a pile-up
    spot(1.2, -attack(sim.first) * 2.6);
    ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
    players.forEach((p, i) => {
      const back = -attack(p.team);
      const front = i % 2 === 0;
      reset(p);
      Object.assign(p, {
        face: attack(p.team) > 0 ? 0 : Math.PI,
        side: i % 3 ? 1 : -1,
        home: { x: front ? 0 : p.team ? -5 : 5, z: back * (front ? (p.team === sim.first ? 4 : 7) : 11) },
      });
      // nobody stays the same person all night
      if (p.item && !cast(p) && !sim.practice) {
        spend(p);
        if (!p.ammo) {
          runOut(p);
        }
      }
      if (on('armed', p.team) && !p.item && !p.roll && !sim.practice) {
        p.item = 'gun';
        p.ammo = ITEMS.gun.ammo;
      }
      p.body.setTranslation({ x: p.home.x, y: STAND_Y, z: p.home.z }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    });
  }

  // ---------- A goal ----------
  function goal(b) {
    const team = b.z < 0 ? 0 : 1;
    const s = Math.sign(b.z);
    sim.score[team]++;
    if (sim.lastTouch?.team === team) {
      sim.lastTouch.stats.goals++;
    }
    sim.first = 1 - team;
    sim.phase = 'goal';
    sim.timer = GOAL_TIME;
    sim.owner = null;
    emit('goal', b, {
      team,
      by: sim.lastTouch ? sim.lastTouch.id : -1,
      own: !!sim.lastTouch && sim.lastTouch.team !== team,
    });
    for (const p of players) {
      // the goal explodes, on the side that let it in. The others have something to do
      if (p.team === team) {
        continue;
      }
      const q = at(p);
      const dx = q.x - b.x;
      const dz = q.z - b.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < 11) {
        p.inv = 0;
        knock(p, dx / d, Math.abs(q.z) > l / 2 ? -s : dz / d, 19 - d * 0.8, null, {
          kind: 'goal',
          stop: 0.05,
        });
      }
    }
  }
  const canParty = (p) => sim.phase === 'goal' && p.team !== sim.first; // sim.first conceded
  // whoever scored. For an own goal, whoever was nearest
  function star() {
    if (sim.lastTouch && canParty(sim.lastTouch)) {
      return sim.lastTouch;
    }
    return players
      .filter(canParty)
      .sort((a, b) => flat(at(a), ball.translation()) - flat(at(b), ball.translation()))[0];
  }

  // ---------- Rounds and house rules ----------
  function endRound() {
    const team = sim.score[0] > sim.score[1] ? 0 : 1;
    sim.rounds[team]++;
    if (sim.rounds[team] >= NIGHT) {
      sim.phase = 'over';
      emit('over', { x: 0, y: 0, z: 0 });
      return;
    }
    const left = TWIST_IDS.filter((id) => TWISTS[id].for !== 'all' && !on(id, landsOn(id, 1 - team)));
    sim.choices = Array.from({ length: 3 }, () => left.splice((rnd() * left.length) | 0, 1)[0]);
    sim.phase = 'pick';
    sim.timer = PICK_TIME;
    emit('round', { x: 0, y: 0, z: 0 }, { team });
  }
  // The losers pick what lands on the winners, or a perk for themselves. They conceded last, so that's
  // sim.first. The first person to tap decides; bots take a moment.
  function waitForPick() {
    sim.timer -= STEP;
    if (sim.timer > PICK_TIME - 0.4) {
      return;
    }
    const people = players.filter((p) => p.human && p.team === sim.first);
    const vote = people.map((p) => p.input.vote).find((v) => v >= 1 && v <= 3);
    if (!vote && sim.timer > (people.length ? 0 : PICK_TIME - 3)) {
      return;
    }
    const id = sim.choices[vote ? vote - 1 : (rnd() * 3) | 0];
    const team = landsOn(id, sim.first);
    const extra = {};
    sim.twists.push({ id, team });
    if (Math.min(...sim.rounds) === NIGHT - 1) {
      // the last round: one more, for everyone
      const left = TWIST_IDS.filter((t) => !sim.twists.some((u) => u.id === t));
      extra.last = left[(rnd() * left.length) | 0];
      sim.twists.push({ id: extra.last, team: -1 });
    }
    sim.choices = [];
    sim.score = [0, 0];
    applyTwists();
    emit('twist', { x: 0, y: 0, z: 0 }, { id, team, ...extra });
    kickoff();
  }

  // Every tick, before anyone moves. Guests don't run it: the host decides kickoffs and rounds
  function updateMatch() {
    if (sim.phase === 'ready') {
      if ((sim.timer -= STEP) <= 0) {
        sim.phase = 'play';
        emit('whistle', { x: 0, y: 0, z: 0 });
      }
    } else if (sim.phase === 'goal') {
      const s = star();
      const late = GOAL_TIME - PARTY.after;
      if (sim.timer < late && sim.timer > late - 0.8 && !players.some((p) => p.act?.kind === 'party')) {
        celebrate(s);
      }
      if ((sim.timer -= STEP) <= 0) {
        if (!sim.practice && Math.max(...sim.score) >= ROUND) {
          endRound();
        } else {
          kickoff();
        }
      }
    } else if (sim.phase === 'pick') {
      waitForPick();
    }
  }

  return { newMatch, applyTwists, kickoff, updateMatch, goal, canParty, star };
}
