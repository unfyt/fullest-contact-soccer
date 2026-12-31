// How to play: the words on the help sheet. What each character says about itself is in view/players/items.js.
import { $ } from '../base/setup.js';
import { KIT } from '../players/items.js';

const INTRO =
  'The fist is Fire, the ball is Kick. The word under the fist is what it does right now. To ' +
  'move, put your thumb anywhere on the left.';

const KICKING = {
  title: 'Kicking',
  text:
    "Flick the ball button and the ball goes that way, whichever way you're running. Flick gently " +
    'for a soft touch, harder for a shot. Close to your teammate or the goal is close enough. ' +
    "Hold it to charge, drag to aim, and let go. When the arrow turns red it's a cannon, and it " +
    "flattens anyone in its way. Charging slows you down. A tap kicks the way you're facing. On a " +
    'keyboard, hold J, aim with the movement keys and let go.',
};

// What Fire does, by how fast you're going
const FIRE = [
  { title: 'Standing', when: 'Stick at rest', fire: 'Punch. Characters change this one.' },
  { title: 'Jogging', when: 'Stick anywhere in the circle', fire: 'Punch. Characters change this one too.' },
  {
    title: 'Sprinting',
    when: 'Push past the rim until it clicks, or hold Shift',
    fire:
      "Flying tackle. Near a loose ball, it's a diving header. Each character ends it their own " +
      'way. Everyone sees you crouch first, and if you hit nothing you land on your face.',
  },
  {
    title: 'With the ball',
    when: 'Any speed',
    fire:
      "Barge. Drop a shoulder, flatten whoever's in front of you and keep the ball. It takes some " +
      "breath, and if they dodge you'll stumble and lose it. Characters have their own move here.",
  },
];

const CRATES = {
  title: 'Question marks',
  text:
    'Run into a bubble to draw a character. Blue ones hold the common ones. Gold ones might hold ' +
    'a rare one, but nothing is promised. Get floored while the reel spins and the bubble is ' +
    "anyone's again. Get floored as a character and you drop it. The number is how many uses are " +
    "left, and every kickoff takes one. Your character shows in the corner by the buttons. Don't " +
    'want it? Hold that icon, or L, and you toss it over your shoulder for someone else.',
};

const THE_REST = [
  {
    title: 'Punch, punch, haymaker',
    text:
      'Land a punch and tap again for the next. The first two stagger, the third floors them. Swing ' +
      'at nothing and you slow down and lose some breath. Miss three times in a row and you fall ' +
      'over.',
  },
  {
    title: 'Dodge',
    text:
      'Flick anywhere with your other thumb, except the ball button, and you dodge the way you ' +
      'flick. Keep hold of the stick and you carry on running after. On a keyboard, tap a direction ' +
      "twice. Standing it's a hop, jogging it's a quick step, sprinting it's a roll. Hits go " +
      'straight through you for a moment. It costs breath, and with the ball it costs most of it, ' +
      'so you get one good one. Too tired, and nothing happens. With the ball floating, on a rope ' +
      'or under a hat, a flick throws that instead.',
  },
  {
    title: 'Health',
    text:
      "Every hit takes some. Run out and you're down for a long time, then back at full. On the " +
      'floor, mash the buttons: it gets you up a little sooner. Stay out of trouble for three ' +
      'seconds and it starts to heal.',
  },
  {
    title: 'Celebrating',
    text:
      "Your team scored? Tap Fire. You can't be sure what you'll get, and if your teammate is close " +
      "they're in it too. The other team can still tackle you.",
  },
  {
    title: 'The crowd',
    text:
      'About once a round, somebody joins in. Watch for the shadow. Run over a banana peel and you ' +
      "slip, but hop it or punch it at someone and it's their problem. Jog through a spilled drink " +
      'and you skid. Sprint through it and you fall over. If a dog takes the ball, run into it to ' +
      "get the ball back. It can't steal from you in the middle of a dodge.",
  },
  {
    title: 'Chasing',
    text:
      'Running with the ball is a little slower. Get left behind and you run a bit faster until ' +
      "you've nearly caught them.",
  },
  {
    title: 'House rules',
    text:
      'First to three goals takes the round. Whoever lost it gets even: they pick a curse for the ' +
      'winners, or a perk for themselves, and it stays all night. At two rounds each, the last ' +
      'round adds one more rule for everybody. First to three rounds wins.',
  },
];

const AIMED_SHOT = [
  { where: 'Head', what: 'Straight knockout, whatever health they had' },
  { where: 'Body', what: 'Sent flying, ball pops loose' },
  { where: 'Leg', what: 'Faceplant, then a limp and no sprinting for five seconds' },
];

const SPRINTING = {
  title: 'Sprinting costs you',
  text:
    "The ring at your feet is your breath. Empty it and you can't sprint again until you ease off " +
    'and get some back. Tackles use it too. You also turn wide, your touches run loose enough to ' +
    'steal, and hits land harder. Without the ball, tap Kick to call for a pass.',
};

// ---------- Putting it on the page ----------
const section = (title, inside) => `<section><h3>${title}</h3>${inside}</section>`;
const paragraph = ({ title, text }) => section(title, `<p>${text}</p>`);
const term = (name, meaning) => `<dt>${name}</dt><dd>${meaning}</dd>`;

const fireSection = ({ title, when, fire }) => section(title, `<p>${when}</p><dl>${term('Fire', fire)}</dl>`);
const characterSection = ({ help: [title, text] }) => paragraph({ title, text });
const aimedShot = AIMED_SHOT.map(({ where, what }) => term(where, what)).join('');

$('list').innerHTML = [
  `<section><p>${INTRO}</p></section>`,
  paragraph(KICKING),
  ...FIRE.map(fireSection),
  paragraph(CRATES),
  ...Object.values(KIT).map(characterSection),
  ...THE_REST.map(paragraph),
  section('Where the cowboy shoots you', `<dl>${aimedShot}</dl>`),
  paragraph(SPRINTING),
  '<br>',
].join('');
