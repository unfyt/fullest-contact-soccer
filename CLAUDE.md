# Fullest contact soccer

A browser "friend slop" soccer game: low-poly, very simple, and full contact on purpose. Touchstones are Golf With Your Friends, Mario Strikers, and Stick Fight for the pickups. It must play well on a phone.

## Files

No build step. Plain ES modules, served as static files. Three.js and Rapier load from jsDelivr, with versions pinned in the import map in `index.html`.

- `sim.js`: every rule and all physics. **No DOM and no Three.js**, because it also runs in Node for tests. Everyone, human or bot, is driven by the same input: `{x, z, kick, fire}`. Stick length sets the speed (`JOG` is a full jog, 1 is a sprint).
- `game.js`: drawing, animation, sound, input and menus. It reads the sim and reacts to `sim.events`. It never decides an outcome.
- `net.js`: online play.
- `p2p.js`: Trystero 0.27.0, bundled and minified. Don't edit it. To update: `npx esbuild node_modules/trystero/dist/index.mjs --bundle --minify --format=esm --outfile=p2p.js`
- `config.js`: app ID and optional TURN relay, for the self-hosted version.

## Commands

- `npm start`: serve on port 8000
- `npm test`: bot matches, every move, save and load, then a laggy online match with the host dropping out. Takes about 30 seconds. Run it after any change to `sim.js` or `net.js`.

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

- `sim.save()` and `sim.load()` must cover **every field that affects the simulation**. Add a new per-player or match field to both, or guests drift and takeovers break.
- Randomness that affects physics uses `rnd()`, which is seeded and saved. Bot decisions can use `Math.random()`, since only the host thinks for bots.
- Decisions that must happen once (goals, kickoffs, pickups) are skipped when `sim.remote` is true.
- Messages may be lost, so each one carries the full current state. They must stay under 4096 bytes.
- There are two transports. Inside a Claude artifact, `window.claude.use('room')` relays messages. Anywhere else, Trystero connects browsers over WebRTC. Everything above that layer is shared.

The same files, minus `p2p.js` and `config.js`, also run as a Claude artifact. Its address is the `PAGE` constant in `game.js`.

## Next ideas

- Test online play between real devices on different networks. So far it has only been tested in simulation.
- A second item: a karate headband, with a charged kick that uses the same leg, body and head targets.
