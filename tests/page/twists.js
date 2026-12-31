// Losing a round, picking a house rule, and how they all look. In code they're twists.
import { wait } from '../page.js';
import { PHONE, startMatch } from './start.js';

export default function addSteps(page, step) {
  const { click, run, shot, until } = page;
  const useTwists = (twists) =>
    run((wanted) => {
      const { sim } = __game;
      sim.twists = wanted;
      sim.load(sim.save());
    }, twists);

  step('lose a round and you get to pick one, and it sticks', async () => {
    await startMatch(page);
    await useTwists([]);
    await run(() => {
      const { sim } = __game;
      sim.rounds = [0, 0];
      sim.score = [0, 3];
      sim.first = 0;
      sim.phase = 'goal';
      sim.timer = 0;
      sim.players[2].hp = 40;
      sim.players[0].hp = 70;
    });
    await until(() => !document.querySelector('#pick').hidden, 'the cards');
    await wait(1200);
    await shot('pick');
    await page.resize(...PHONE);
    await wait(900);
    await shot('pick-phone');
    await page.resetSize();
    await click('#choices button:nth-child(2)');
    await until(
      () => __game.sim.twists.length === 1 && document.querySelector('#rules').children.length === 1,
      'it to stick',
    );
  });

  step('curses and perks', async () => {
    await useTwists([
      { id: 'ice', team: 1 },
      { id: 'goals', team: 1 },
      { id: 'armed', team: 0 },
      { id: 'moon', team: 0 },
    ]);
    await wait(2000);
    await shot('curses');
  });

  step('all of them at once, for everyone', async () => {
    await useTwists(['ice', 'ball', 'moon', 'fists', 'armed', 'goals'].map((id) => ({ id, team: -1 })));
    await run(() => {
      __game.sim.players[2].hp = 40;
      __game.sim.players[0].hp = 70;
    });
    await wait(2200);
    await shot('twists');
  });

  step('hats, on everyone', async () => {
    await useTwists([]);
    await run(async () => {
      const { chars } = await import('/view/players/characters.js');
      const { dress } = await import('/view/players/looks.js');
      ['bandage', 'cone', 'hackerman', 'halo'].forEach((hat, i) => dress(chars[i], hat));
      const { sim } = __game;
      sim.newMatch();
      sim.players.forEach((player, i) => {
        player.human = true;
        player.item = null;
        player.face = 0;
        player.body.setTranslation({ x: i * 1.7 - 2.5, y: 0.9, z: 5 }, true);
      });
      sim.remote = true;
      sim.phase = 'goal';
    });
    await wait(300);
    await shot('hats');
    await click('#quit');
  });
}
