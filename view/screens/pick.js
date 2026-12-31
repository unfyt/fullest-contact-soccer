// Between rounds: the losers choose a house rule, and the winners watch them do it.
import { TWISTS } from '../../sim/twists.js';
import { $, app, sim } from '../base/setup.js';

// The same choices, read by the team they're aimed at
const THEIRS = {
  ice: "You won't be able to stop.",
  moon: "Get hit and you'll float away.",
  fists: 'Every hit will hurt you more.',
  armed: 'They start every kickoff with a gun.',
  goals: 'The goal you defend gets a lot bigger.',
};

export function showPick() {
  const panel = $('pick');
  if (sim.phase !== 'pick') {
    app.vote = 0;
    if (!panel.hidden) {
      panel.hidden = true;
    }
    return;
  }
  const isOurs = sim.players[app.meId].team === sim.first;
  const key = sim.choices.join() + isOurs;
  if (panel.hidden || panel.dataset.key !== key) {
    panel.hidden = false;
    panel.dataset.key = key;
    drawChoices(isOurs);
  }
  const secondsLeft = String(Math.max(0, Math.ceil(sim.timer)));
  if ($('pickTime').textContent !== secondsLeft) {
    $('pickTime').textContent = secondsLeft;
  }
}

function drawChoices(isOurs) {
  $('pickTitle').textContent = isOurs
    ? 'You lost the round. Get even.'
    : "They lost, so they're getting even with you.";
  $('choices').textContent = '';
  sim.choices.forEach((id, i) => {
    const button = document.createElement('button');
    const name = document.createElement('b');
    name.textContent = TWISTS[id].name;
    button.append(name, isOurs ? TWISTS[id].text : THEIRS[id]);
    button.disabled = !isOurs;
    button.onclick = () => {
      app.vote = i + 1;
    };
    $('choices').append(button);
  });
}
