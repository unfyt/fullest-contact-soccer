<p align="center">
  <a href="https://unfyt.github.io/fullest-contact-soccer/"><img src="docs/logo.svg" alt="Walk It Off" width="440"></a>
</p>

<h3 align="center">(fuller contact soccer)</h3>

<p align="center">
  Two buttons, no refs. Play bots, or up to 2v2 with friends or strangers, in the browser on a phone or a computer.<br>
  <b><a href="https://unfyt.github.io/fullest-contact-soccer/">Play it</a></b>
</p>

<p align="center">
  <img src="docs/home.png" alt="The home screen, in crayon on torn paper" width="24%">
  <img src="docs/tackle.png" alt="A flying tackle" width="24%">
  <img src="docs/pick.png" alt="The losing team picking a curse for the winners" width="24%">
  <img src="docs/lineup.png" alt="The end of a match: everyone lined up, holding a card with what they did" width="24%">
</p>

## What this is

A place for me to experiment with three things at once: **Three.js**, **game design** and **multiplayer**. It's a soccer game where the foul is the point, and it's meant to be played with friends who will hold it against you.

There's no engine, no build step and no game server. It's plain JavaScript files that a browser can run as they are.

### Three.js

- **Everything is made in code.** There are no model or image files. Players are folded out of flat panels, like stiff card, and the hats are strips of card rolled into tubes.
- **It's built for phones.** A whole body is one skinned mesh, so four players take 16 draw calls instead of 56. A normal frame draws about 40 things.
- **Nothing is prepared mid-match.** Everything gets drawn once behind the loading screen, and a test fails if anything new turns up later. If a phone still struggles, the game drops the extras first, then sharpness.
- **The menus are drawn too.** Every button is a few wobbly crayon lines, worked out for its exact size.

### Game design

- **Two buttons, a lot of trouble.** An early version had about 20 moves, and they all felt the same. Now what you do depends on how fast you're going.
- **You can always see it coming.** Big hits have a tell, and there's an answer to all of them.
- **Losing buys you something.** Lose a round and you choose a curse for the winners or a perk for yourselves. It lasts all night.

[SOUL.md](SOUL.md) says what the game is trying to be. [DECISIONS.md](DECISIONS.md) has the reason behind each decision, including the ones that didn't work.

### Multiplayer

- **Browsers talk straight to each other** over WebRTC. One player's browser runs the real match, and joining takes a link.
- **Your own player reacts at once.** Everyone else's browser runs the same match slightly ahead. When the host's version arrives, it rewinds, replays your buttons and smooths over the difference.
- **Or play with whoever is around.** There's still no server: matches are in numbered rooms, and everyone looks through them in the same order.
- **The host can leave.** The next player's browser takes over and the match carries on.
- **It's tested on a bad connection**: a laggy pretend network that loses messages, with the host dropping out halfway.

## Somewhere different every match

<p align="center">
  <img src="docs/place-street.png" alt="Washing Day: a street court with shirts drying over the stands" width="24%">
  <img src="docs/place-park.png" alt="Sunday League: a muddy park" width="24%">
  <img src="docs/place-cars.png" alt="Two Hours Max: a supermarket car park" width="24%">
  <img src="docs/place-big.png" alt="Sold Out: a huge stadium with ten people in it" width="24%">
</p>

They're only for looks. The crowd follows the ball, and three judges score the big hits.

## How to play

| | Phone | Keyboard |
|---|---|---|
| **Move** | Thumb anywhere on the left | WASD or arrow keys |
| **Sprint** | Push past the rim until it clicks | Hold Shift |
| **Kick** | Flick the ball button the way you want it to go. Hold for a cannon | J, aimed with the movement keys |
| **Fire** | The fist | K |
| **Dodge** | Flick with your other thumb | Tap a direction twice |

**Fire** is a punch, and the third in a row is a haymaker. At a sprint it's a flying tackle. Miss and you'll regret it. On the floor, mash the buttons to get up sooner. After a goal, it celebrates.

Question mark bubbles turn you into someone else until you run out or get floored:

| | Standing | Jogging | Sprinting: the dive ends in... |
|---|---|---|---|
| **Luchador** | Parry: slam whoever hits you | Lariat: scoop up a person or the ball, then throw | An elbow drop that shakes everyone nearby |
| **Cowboy** | Hold to aim | Hip shot | A lasso, dragging them behind you |
| **Coach** | Call a fan out of the crowd to play for you | A clipboard to the head, without slowing down | Sending them into the stands |
| **Magician** (rare) | Lift the ball from a distance, then flick it any way you like | Swap places, and take the ball | Coming out behind them with the ball |

First to three goals takes the round, and first to three rounds takes the night. Awards at the end unlock hats, mostly for doing badly.

## Run it yourself

```
npm start
```

Then open http://localhost:8000. Any static file server works. Opening `index.html` directly doesn't.

To run every check, which needs Chrome or Edge:

```
npm install
npm run check
```

To put your own copy online, serve the files from anywhere, such as GitHub Pages. Some mobile and office networks block browsers from connecting directly. To cover them, add a TURN relay in `config.js`. Everything in that file is public, so use short-lived or restricted credentials.

## Built with

[Three.js](https://threejs.org) for drawing, [Rapier](https://rapier.rs) for physics and [Trystero](https://github.com/dmotz/trystero) for connecting players. Licences for the bundled ones are in `LICENSE-rapier.txt` and `LICENSE-trystero.txt`.
