# fullest-contact-soccer

Low-poly, full-contact soccer in the browser. Play bots, or up to 2v2 online with friends. Works on phones and computers.

**Play it: https://unfyt.github.io/fullest-contact-soccer/**

Two buttons. **Kick** (J) goes where you aim: flick the ball button, gently or hard, or hold it, drag and let go. Hold it long enough and it's a cannon that flattens people. On a keyboard, hold J, aim with the movement keys and let go.

**Fire** (K) depends on how fast you're going:

| | Standing | Jogging | Sprinting |
|---|---|---|---|
| **Fire** (K) | Punch | Punch | Flying tackle |

Question mark bubbles drop onto the court and turn you into a character, which changes Fire until you run out or get floored. An icon by the buttons shows who you are: hold it (or L) to toss them away. Blue bubbles hold the common ones, and gold ones might hold a rare one:

| | Standing | Jogging | Sprinting: the dive ends in... |
|---|---|---|---|
| **Luchador** | Parry: slam whoever hits you | Lariat: scoop up a person or the ball, then throw | An elbow drop that shakes everyone nearby |
| **Magician** (rare) | Lift the ball from a distance, then flick it any way you like | Swap places, and take the ball | Coming out behind them with the ball |
| **Cowboy** | Hold to aim | Hip shot | A lasso, dragging them behind you |

Land a punch and keep tapping: the third is a haymaker. A miss costs breath, and three in a row puts you on the floor. Run out of health and you're out cold for a bit.

First to three goals wins the round, and the losers get even: they pick a curse for the winners or a perk for themselves, and it stays all night. If it gets to two rounds each, the last round adds one more rule for everybody: an ice court, a beach ball, low gravity and so on. First to three rounds wins. Awards at the end unlock hats.

Move with WASD or the arrow keys, and hold Shift to sprint. On a phone, push the stick past the rim until it clicks. You run out of breath, shown by the ring at your feet. A tackle that hits nothing leaves you on your face. On the floor, mash the buttons to get up sooner. After you score, Fire celebrates. To dodge, flick any direction with your other thumb, or tap a direction key twice.

New to it? Practice has a short tutorial that waits for you to do each thing, or you can mess around while everyone else stands still. Your player is where you choose a name, skin, hair and hat. They're saved in your browser, and friends see them online.

## Run it

```
npm start
```

Then open http://localhost:8000. Any static file server works. Opening `index.html` directly doesn't.

## Test it

```
npm install
npm run check
```

That runs the linter, the match and online tests, and the real page in headless Chrome or Edge. [CLAUDE.md](CLAUDE.md) explains how the code is laid out and how to add things. [SOUL.md](SOUL.md) explains what the game is trying to be.

## Put it online

It's all static files with no build step. GitHub Pages serves the `main` branch, so pushing there updates the live game.

Online matches connect browsers directly, so there's no game server. Some mobile and office networks block that. To cover them, add a TURN relay in `config.js`. Everything in that file is public, so use short-lived or restricted credentials.

## Credits

[Three.js](https://threejs.org), [Rapier](https://rapier.rs) and [Trystero](https://github.com/dmotz/trystero) (bundled as `p2p.js`, licence in `LICENSE-trystero.txt`).
