# Fullest contact soccer

A browser "friend slop" soccer game: low-poly, very simple, and full contact on purpose. Touchstones are Golf With Your Friends, Mario Strikers, and Stick Fight for the pickups. It must play well on a phone.

Read `SOUL.md` before designing anything new. It says what the game is trying to be, and how to tell whether an idea fits.

## Files

No build step. Plain ES modules, served as static files. Three.js and Rapier load from jsDelivr, with versions pinned in the import map in `index.html`.

**The rules** (`sim.js` and `sim/`): **no DOM and no Three.js**, because they also run in Node for tests. The linter enforces this. Everyone, human or bot, is driven by the same input: `{x, z, kick, fire}`. Stick length sets the speed (`JOG` is a full jog, 1 is a sprint).

- `sim.js`: the arena, moves, hits, ball and match flow. Start here.
- `sim/rules.js`: shared numbers and small maths.
- `sim/items.js`: the list of pickups.
- `sim/bots.js`: how bots choose their input.
- `sim/snapshot.js`: `save` and `load`.

**What you see and hear** (`game.js` and `view/`): reads the sim and reacts to `sim.events`. It never decides an outcome.

- `game.js`: starts everything and runs the loop.
- `view/setup.js`: loads the libraries. Holds shared state: `app` (what's on screen), `fx` (fading effects), `tune` (settings).
- `view/events.js`: how each sim event looks, sounds and feels. One function per event name.
- `view/scene.js` court and crowd, `characters.js` models and animation, `items.js` how pickups look, `particles.js` bits and comic words, `markers.js` rings, lasers and drops, `camera.js`, `motion.js` smoothing between ticks, `hud.js`, `input.js`, `menus.js` every screen and the lobby, `sound.js`.

**The rest**

- `net.js`: online play.
- `p2p.js`: Trystero 0.27.0, bundled and minified. Don't edit it. To update: `npx esbuild node_modules/trystero/dist/index.mjs --bundle --minify --format=esm --outfile=p2p.js`
- `config.js`: app ID and optional TURN relay, for the self-hosted version.

## Commands

- `npm start`: serve on port 8000
- `npm test`: bot matches and every move, saving and loading, then a laggy online match with the host dropping out. About 25 seconds. Run it after any change to the sim or `net.js`.
- `npm run test:browser`: opens the real page in headless Chrome or Edge and goes through every menu, effect and camera. About 30 seconds, needs the internet. Run it after any change to `game.js`, `view/` or `index.html`. Add a folder name to get screenshots: `npm run test:browser -- <folder>`.
- `npm run lint`: missing imports, leftovers, and browser code in the rules.
- `npm run check`: all of the above. Run it before pushing, because pushing to `main` puts the game live on GitHub Pages.
- `npm run fingerprint`: hashes of three seeded matches. When refactoring the sim, run it before and after: the hashes must not change.

The online test runs in real time, so don't run it alongside the browser test. A busy computer makes it fail.

## Adding things

- **An item:** add it to the end of `sim/items.js`, give it Fire moves in `FIRE_WITH` in `sim.js`, and its look, sound and help text in `view/items.js`. Dropping, picking up, saving, button labels and the help screen then work by themselves. Check whether bots need to know how to use it (`ranged` in `sim/bots.js`).
- **A move:** write a function in `sim.js` that emits an event, then give that event a function in `view/events.js`, and a pose in `animateChar`. If it's a new `act` kind, add it to the end of `ACTS` in `sim/snapshot.js`. Read "Two buttons, three speeds" below first.
- **A player or match field:** save and load it in `sim/snapshot.js`. `tests/save.test.js` fails if you forget.
- **A setting:** `DEFAULTS` in `sim/rules.js`, `DEFS` in `view/menus.js`, and `RULES` in `view/setup.js` if it affects play, so guests follow the host's.

## Design decisions

- **Two buttons, three speeds.** An earlier version had four buttons with a different move for each stick direction (about 20 moves). It was confusing and the moves felt the same. Don't grow the move list; make moves hit harder instead.
- **Items, not fixed characters.** Everyone is the same default player. A dropped item changes the Fire moves and the model. Kick never changes. The gun (cowboy hat and pistol, six shots) is the only item so far. You lose it by running out, or by being floored, which knocks it loose for anyone.
- **The aimed shot is timing, not luck.** The crosshair sways over the nearest opponent and passes the head quickly. Leg: faceplant, then a limp and no sprinting. Body: launched, ball pops loose. Head: hat flies off, longest knockdown. The shooter can't move and the target can see it.
- **Impact matters most.** Hit-freeze, impact frame, camera punch, ragdoll, big words. Hit-freeze locks only the two players involved, and nothing slows time during online play, because players share one clock.
- **Bots show a "!" before they swing**, so there's time to react.
- **Whoever concedes kicks off.** Without this, one team won far more bot matches.
- **You always attack up your own screen**, or right in the side-on camera, whichever team you're on.
- Impact flashes are limited to two a second, and are off by default for people who prefer reduced motion. Keep both.

## How online play works

One player's browser is the host and runs the real match. Guests run the same sim slightly ahead with their own input applied at once. When a snapshot arrives they load it, replay the inputs the host hasn't seen yet, and glide over any difference. If the host goes quiet for 3.5 seconds, the next seated player takes over from their own copy.

- `sim.save()` and `sim.load()` must cover **every field that affects the simulation**. Miss one and guests drift and takeovers break.
- Randomness that affects physics uses `rnd()`, which is seeded and saved. Bot decisions can use `Math.random()`, since only the host thinks for bots.
- Decisions that must happen once (goals, kickoffs, pickups) are skipped when `sim.remote` is true.
- Messages may be lost, so each one carries the full current state. They must stay under 4096 bytes.
- There are two transports. Inside a Claude artifact, `window.claude.use('room')` relays messages. Anywhere else, Trystero connects browsers over WebRTC. Everything above that layer is shared.

The same files, minus `p2p.js` and `config.js`, also run as a Claude artifact. Its address is the `PAGE` constant in `view/menus.js`. When updating it, include the `sim/` and `view/` folders.

## Next ideas

- Test online play between real devices on different networks. So far it has only been tested in simulation.
- A second item: a karate headband, with a charged kick that uses the same leg, body and head targets.
