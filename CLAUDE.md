# Walk It Off (fuller contact soccer)

The folder, the repository and the address still say `fullest-contact-soccer`, from before it had a name.

A browser "friend slop" soccer game: low-poly, very simple, and full contact on purpose. Touchstones are Golf With Your Friends, Mario Strikers, and Stick Fight for the pickups. It must play well on a phone.

Read `SOUL.md` before designing anything new. It says what the game is trying to be, and how to tell whether an idea fits. `DECISIONS.md` says why things are the way they are, and what has already been tried.

## How we work on it

- **Anything you can see gets mocked first.** Two to four options as screenshots from the real game, one recommended, then build only what was picked. Mocks live outside this folder.
- **Then it goes live.** Finished, tested work is pushed to `main` without asking, because it gets tried on a phone from the live page. So say what to look for on a phone.
- **Look at the screenshots yourself before calling it done**, at 390x780, 320x454 and sideways. The tests have passed with a headless crowd and with a camera pointing at the floor.
- **Write code for a person to read.** One step per line, real names (`player` and `victim`, not `p` and `v`), and short functions that each do one thing. Comments go above what they describe. All of it used to be squashed onto a few long lines, and nobody could follow it. `npm run format` does the spacing, and the tests fail without it, but only you can do the names. Copy the style of anything in `sim/`. All of it is done now, with the page, styles, tests and tools, so keep it that way. The names of fields on a player (`cdFire`, `act.t`) are still short, because they're used everywhere.
- **Write down why** in `DECISIONS.md` when something is chosen or turned down, and in `SOUL.md` when it says something about taste. This file is read in full every time, so it only gets the rule that comes out of it, in a line.

## Files

No build step. Plain ES modules, served as static files. Three.js and Rapier load from jsDelivr, with versions pinned in the import map in `index.html`.

- `index.html`: what's on the page, the list of files to fetch, and the loading screen with its styles, because that has to work before anything else arrives. The colours and fonts are there too, in `:root`. The icon and logo in it are drawn by `tools/logo.js`.
- The rest of the styles are in `.css` files next to the code they go with: `view/base/page.css` (what every page shares), `view/controls/controls.css`, `view/feel/closeup.css`, and in `view/screens/` one each for `menus`, `player`, `friends`, `sheets` (pause, dev menu, help), `lineup`, `hud`, `pick` and `lessons`. A new one needs a link in `index.html`, and `tests/files.test.js` fails without it. Later links win a tie.

**The rules** (`sim.js` and `sim/`): **no DOM and no Three.js**, because they also run in Node for tests. The linter enforces this. Everyone, human or bot, is driven by the same input: `{x, z, kick, to, pow, fire, drop, dodge, way}`. Stick length sets the speed (`JOG` is a full jog, 1 is a sprint).

- `sim.js`: puts the rest together and runs each tick. It holds what's true right now and has no rules of its own. Start here.
- `sim/player.js`: makes the players, says what every field on one means (`FRESH`), and lists the moves. What a character leaves out falls back to this.
- `sim/player/`: what a player does. `update.js` is one tick of one player, so start there. `hits.js`, `dodge.js`, `kick.js`, `fire.js` (punch, dive, barge), `celebrate.js`, and `shared.js` for what more than one character uses.
- `sim/ball.js`: what the ball is, who has it, everything that sends it somewhere, and drop balls.
- `sim/arena.js`: walls, goals, and whether the ball is in one.
- `sim/match.js`: kickoffs, what a goal is worth, rounds, house rules and who wins.
- `sim/rules.js`: shared numbers and small maths.
- `sim/characters/`: a file for each character: their numbers, their moves, and what bots do with them. The coach's also has the punt and being sent into the stands, and the fans who play for him are in `fans.js`.
- `sim/items.js`: the list of characters, crates, and picking up, running out of and dropping a character.
- `sim/twists.js`: the house rules losers pick from, and which team each one lands on.
- `sim/crowd.js`: what the crowd joins in with: a banana peel, a spilled drink, a dog.
- `sim/bots.js`: how bots choose their input. `think` is a list of things to do, most urgent first, and the rest is one function for each.
- `sim/lessons.js`: the tutorial, as steps that wait for you to do the thing.
- `sim/snapshot.js`: `save` and `load`. Whatever packs something is right above what unpacks it.

**What you see and hear** (`game.js` and `view/`): reads the sim and reacts to `sim.events`. It never decides an outcome.

- `game.js`: starts everything and runs the loop.
- `view/base/`: what everything else stands on. `setup.js` loads the libraries and holds shared state: `app` (what's on screen), `fx` (fading effects), `tune` (settings). `scene.js` the renderer and helpers for building things, `motion.js` smoothing between ticks, `ease.js` what slow phones give up, `update.js` getting new versions onto phones.
- `view/players/`: what people look like. `characters.js` puts the four players together and moves them every frame, so start there. `body.js` what they're made of and how they're painted, `poses.js` how every move and celebration looks, `loose.js` sleeves, hem, eyes and the head ducking into the collar, `ragdoll.js` going limp and hats flying off, `ball.js` the ball's model, `items.js` each character's costume, sound and help text, `looks.js` awards and the hats they unlock.
- `view/court/`: everything else out there. `arena.js` where you're playing and what the house rules do to it, `places.js` the four places, `pitch.js` the floor, boards and goals, `stands.js` who's watching, and the judges, `crowd.js` the peel, the drink and the dog, `fans.js` the coach's fans, sign, clipboard swish and punt ring, `markers.js` rings, lasers and drops, `particles.js` bits and comic words.
- `view/feel/`: `events.js` how each sim event looks, sounds and feels, one function per event name. `camera.js` where the camera is, `draw.js` putting it on the screen, `impact.js` the impact frame, `closeup.js` the close-up while you aim, `sound.js`.
- `view/controls/`: `input.js` puts together what you're pressing, so start there. `stick.js`, `buttons.js` and `keyboard.js` are what you press, `dodge.js` is flicking, and `flick.js` how hard a flick was.
- `view/screens/`: `menus.js` what the menu's buttons do, so start there. `pages.js` shows one page at a time, `match.js` gets you into a match and out again, `friends.js` and `lobby.js` are playing online, `strangers.js` is playing with whoever is around, `settings.js` the pause sheet and the dev menu, `help.js` how to play, and `player.js` where you choose your name and looks. During a match: `hud.js` the score and the buttons' labels, `pick.js` choosing a house rule, `arrow.js` the arrow to what's off screen, `lessons.js` the tutorial card, `frames.js` the frame rate. At the end: `results.js` who won what, `lineup.js` the line-up. `paper.js` is how the menus are drawn, with the marks in `crayon.js`.

**The rest**

- `net.js`: online play: the host, the guests, who sits where and taking over. The comment at the top says what every part of a message is.
- `net/`: `transport.js` gets messages between browsers, `input.js` packs what someone is pressing, `names.js` is what strangers are called.
- `p2p.js`: Trystero 0.27.0, bundled and minified. Don't edit it. To update: `npx esbuild node_modules/trystero/dist/index.mjs --bundle --minify --format=esm --outfile=p2p.js`
- `rapier.js`: the physics library without the 4 MB of text baked into it; the binary comes from the CDN. Don't edit it. After changing the Rapier version, run `node tools/slim-rapier.js`.
- `tools/logo.js`: draws the logo and the tab icon into `index.html`, and the logo into `docs/` for the readme. Run it after changing either: `node tools/logo.js`
- `tools/pictures.js`: retakes the readme's pictures, in `docs/`, from the real game. Run it when the look changes: `node tools/pictures.js`
- `tests/run.js`: picks which tests to run. `TOUCHES` lists what each file could break, so add new files there.
- `tests/<name>.test.js`: `test('what should happen', ...)`, with Node's own test runner. `combat`, `dodge`, `celebrate` and `kicking` are what everyone can do. `characters` is what all the characters share, and each has a file of their own. `sim` is whole matches of bots.
- `tests/duel.js`: two people facing each other, for testing one move. Nearly every test starts with it: set them up, press buttons for some ticks, check what happened.
- `tests/test.js`: `test` and `describe`, and the seed that makes a failure repeatable. `tests/random.js`: random numbers from a seed. `tests/arena.js`: what should never happen in a long match. `tests/script.js`: plays every character's moves. `tests/room.js`: a pretend connection, with lag.
- `tests/page.js`: opens the real page for the browser and stress tests, and the pictures. `tests/page/`: a file for each part of the browser test, and `start.js` for getting into a match.
- `tests/share.js`: works out the percentages for `curses.js` and `worth.js`.
- `config.js`: app ID and optional TURN relay, for the self-hosted version.

## Commands

- `npm start`: serve on port 8000
- `npm run quick`: only the tests that what you changed could break, counting everything since the last push. Use it while working and before pushing. `npm run quick -- list` says what it would run and why. A change to `game.js`, `index.html`, `view/base/setup.js` or `view/base/scene.js` runs everything, and so does any file it doesn't know.
- `node tests/run.js coach page:touch`: just the ones you name.
- `node --test-name-pattern="mashing" tests/luchador.test.js`: just the tests in a file with that in their name.
- A failed test ends with a seed. `SEED=1234 node tests/sim.test.js` plays the same bots and kickoffs again (in PowerShell: `$env:SEED = 1234; node tests/sim.test.js`). The online test runs in real time, so that one can still differ.
- `npm test`: everything that doesn't open the page, side by side: slow phones, flicks, every move, bot matches, saving and loading, combat, each character, house rules, every tutorial step, then a laggy online match with the host dropping out. About 25 seconds, nearly all of it the online match, which runs in real time.
- `npm run test:browser`: opens the real page in headless Chrome or Edge and goes through every menu, effect and camera. It's in parts that need nothing from each other, a file each in `tests/page/`: `PART=touch npm run test:browser` runs one. Needs the internet. Add a folder name to get screenshots: `npm run test:browser -- <folder>`.
- `npm run test:stress`: hats, guns, hits, words and every twist at once. Fails if too much is drawn, or if anything is prepared for the first time mid-match. Run it after adding anything you can see.
- `npm run lint`: missing imports, leftovers, and browser code in the rules.
- `npm run format`: puts one step on each line. Run it before testing.
- `npm run check`: all of the above, a bit over a minute. For big changes, or when something seems off. Pushing to `main` puts the game live on GitHub Pages, so never push with a test failing.
- `node tests/pace.js`: how long bot nights last, and how often each hit happens. Compare before and after tuning.
- `node tests/curses.js ice 30`: how much one curse or perk swings a match, over 30 minutes of bots.
- `node tests/worth.js coach 150`: how much one character is worth to a team of bots. `fan` keeps a fan on the whole time, `none` is the baseline. Run several at once, because each takes about 40 seconds.
- `npm run fingerprint`: hashes of four seeded matches, and of every character's moves against someone who stands there, hits back, dodges or mashes. When refactoring the sim, run it before and after: the hashes must not change. 6 seconds.

`tests/run.js` runs three browsers and three other tests at a time, which leaves you a computer to use. The graphics card draws the page. It used to be drawn in software, at five or six processor cores for a single page, so nothing else could run next to it: two at once made the menus fail. `SOFTWARE=1 npm run check` still does it that way, one page at a time, and so does a computer without a graphics card we know how to ask for.

## Adding things

- **A character:** they're the same player as everyone, so write only what's different. Copy the closest file in `sim/characters/`, then add it to the end of `ITEMS` in `sim/items.js` (`rare` if it's unfair) and to the preload list in `index.html`. Use `spend` on the strong moves and `regain` on a risky one. The comment above `WORN` in `sim/player.js` says everything a file can return, bots included, and `MOVES` below it explains `acts`. Its look, sound, reel icon and help text go in `view/players/items.js`, and a pose for each move in `view/players/poses.js`. Crates, the reel, dropping, saving, button labels, the help screen, the dev menu's switch and `tests/moves.test.js` then work by themselves. New moves change the order saves use, so change `ROOM` in `net.js`. Nothing else in `sim/` should need touching. In code, a character is a player's `item`.
- **A move that's aimed with a flick:** give its entry in `MOVES` or `acts` a `flick`.
- **A move:** write a function in `sim/player/` that emits an event, then give that event a function in `view/feel/events.js`, and a pose in `POSES` in `view/players/poses.js`. If it takes a moment to do, it needs an entry in `MOVES` in `sim/player.js`, or in its character's `acts`, started with `act`. That entry says everything about it: what it does each tick, where it holds the ball, what a flick does, and whether bots dodge it. `tests/moves.test.js` plays it and fails if something's missing. Read "Two buttons" in `DECISIONS.md` first.
- **Another way to play:** a file like `sim/match.js` that returns the same functions. The scoreboard and menus still assume first to 3, so they'd need work too.
- **A twist:** add it to the end of `sim/twists.js`, then use `on('id', team)` wherever things should differ, or `applyTwists` in `sim/match.js` if the world itself changes. Say how it reads to the other team in `THEIRS` in `view/screens/pick.js`. Shared ones show on the court (`dressCourt` in `view/court/arena.js`), a curse shows on the players (`isCursed` in `view/players/characters.js`). Then measure it with `tests/curses.js`. `tests/twists.test.js` plays all of them at once.
- **A test:** in the file for whatever it's about, named after what should happen. Keep it to one thing, because that name is all you see when it fails. A new `tests/<name>.test.js` runs by itself, but list it in `TOUCHES` in `tests/run.js` next to the files that could break it. For the page, add a `step` to a file in `tests/page/`.
- **A tutorial step:** add it in `sim/lessons.js`, then teach `tests/lessons.test.js` to do it. The test plays every step, so an impossible one can't ship.
- **A skin tone, hair style or hair colour:** add it to the end of `SKINS`, `STYLES` or `TINTS` in `view/players/body.js`. They're saved and sent as positions in the list, one digit each, so ten of each at most.
- **Something else from the crowd:** a name at the end of `PRANKS` in `sim/crowd.js`, a number in each list in `PRANK`, a function for what it does each tick, and its look in `view/court/crowd.js`. `sim.send(kind)` sends one now. Practice sends one every few seconds, so try it there, or turn up "Crowd joins in" in the dev menu (`tune.crowd`).
- **A place to play:** an entry at the end of `PLACES` in `view/court/places.js`: colours, four boards, a floor and what's around it. On a phone held upright you mostly see the floor, so start there, in tones close to the court. The browser and stress tests visit the first four, so add yours to the lists in `tests/page/effects.js` and `tests/stress.test.js`.
- **A hat:** an entry in `LOOKS` in `view/players/looks.js`, and what its card says in `CHARGES` in `view/screens/lineup.js`. A new kind of award may need a new count in `STATS` in `sim/rules.js`.
- **A player or match field:** save and load it in `sim/snapshot.js`. `tests/save.test.js` fails if you forget.
- **A celebration:** a name at the end of `SOLO` or `DUO` in `sim/rules.js`, a pose in `PARTIES` in `view/players/poses.js`, and a tune in `TUNES` in `view/feel/events.js`. If it moves you, add that to `partying` in `sim/player/celebrate.js`. `tests/celebrate.test.js` picks it up by itself, and fails if it never comes up.
- **A setting:** `DEFAULTS` in `sim/rules.js`, `DEFS` in `view/screens/settings.js`, and `RULES` in `view/base/setup.js` if it affects play, so guests follow the host's.

## Rules that came from trying things

Each of these was learned by building it the other way or measuring it. `DECISIONS.md` has the story, the numbers and what was turned down. **Read the entry there before changing anything a line here covers**, and before suggesting something new for it.

**Buttons and controls**

- Two buttons, three speeds. Don't grow the move list; make moves hit harder instead.
- Kick goes where you aim, for everyone. Characters change Fire and never Kick. The aiming help stays light, and the arrow at your feet always draws what `lineUp` decided.
- A cannon comes from holding, never from a hard flick, because people have to see it coming.
- A flick is a dodge unless the move you're in claims it (`flick` in `MOVES`). Nobody loses their dodge.
- With the ball, Fire is one move at any speed.
- The stick starts wherever the thumb lands, and doesn't trail it. Fire is bigger and higher than Kick.

**Fighting**

- Everything strong can be seen coming, and has an answer. Bots show a "!" first. So does a dive.
- Strong things cost something: a use, breath, or a miss that hurts. Missing is always worse than not trying.
- Characters don't punch, and the end of the dive is the only part of it that differs between them.
- Strong moves `spend` a use, and one risky one gives it back with `regain`. Nobody keeps a character forever.
- Test a move against bots as well as scripted opponents. The rodeo was fine against one and unbeatable against the other.
- Hit-freeze locks only the two players involved. Nothing slows time, because online players share one clock.
- Impact flashes are limited to two a second, and are off by default for people who prefer reduced motion. Keep both.

**A match**

- Characters drop onto the court. You don't pick one.
- Losing a round buys you a curse for the winners or a perk for yourselves. Whoever concedes kicks off.
- The crowd's tricks land near the ball, can be seen coming and can be dodged. Nothing is thrown straight at a player, because that's only bad luck.
- With strangers, nobody waits, nobody's in charge, and nothing they typed or set is shown or used.
- Places, hats and your player are only for looks. Saved looks are a joke, not security: never put anything that matters behind them.
- One tutorial, for what you can't play without. Characters are for finding out about mid-match.

**What it looks like**

- Not too many things on the screen. Rewards stay small, and only you see your own.
- Folded card: flat facets, no outline, no mouth, level brows, and detail only on the shirt. The team owns the body and the player owns the head. Nothing glossy.
- Menus are crayon on sketchbook paper. `view/screens/paper.js` draws every box, so boxes get no background colour in the CSS, and a new button needs a line in `WHAT`.
- You always attack up your own screen, or right in the side-on camera.
- The loading screen is plain CSS, moving only position and opacity, so it keeps going while the phone is busy.

**The code**

- Moves are entries in a table, and characters are only their differences. No classes that inherit: `p.act` is sent to guests and rebuilt from numbers and a name.
- `sim.js` calls the rules, it doesn't contain them. There's no system for modes or kinds of ball yet: build that around the first real one.
- Tests are small, and named after what should happen.

## How online play works

One player's browser is the host and runs the real match. Guests run the same sim slightly ahead with their own input applied at once. When a snapshot arrives they load it, replay the inputs the host hasn't seen yet, and glide over any difference. If the host goes quiet for 3.5 seconds, the next seated player takes over from their own copy.

- `sim.save()` and `sim.load()` must cover **every field that affects the simulation**. Miss one and guests drift and takeovers break.
- Randomness that affects physics uses `rnd()`, which is seeded and saved. Bot decisions can use `Math.random()`, since only the host thinks for bots.
- Decisions that must happen once (goals, kickoffs, pickups) are skipped when `sim.remote` is true.
- Change the number in `ROOM` in `net.js` whenever saves or messages change shape, so people on an old cached version can't join a new match and break it.
- Matches with strangers are the same thing in numbered rooms, with `isOpen` set. If two hosts meet, the one who has been host for longest wins.
- Messages may be lost, so each one carries the full current state. They must stay under 4096 bytes.
- There are two transports, in `net/transport.js`. Inside a Claude artifact, `window.claude.use('room')` relays messages. Anywhere else, Trystero connects browsers over WebRTC. Everything above that layer is shared.

The same files, minus `p2p.js` and `config.js`, also run as a Claude artifact. Its address is the `PAGE` constant in `view/screens/friends.js`. When updating it, include the `sim/`, `net/` and `view/` folders.

## Keeping it fast on phones

The target is 60 frames a second on an iPhone 11. The dev menu has a "Show frame rate" switch for checking on a real phone. It keeps the best and the slowest half second, with how long our own code took, so one screenshot tells you whether to look at the code or the drawing.

Reported on an iPhone 14 Pro: 15 to 19 frames a second after goals and in busy moments. Our own code isn't the cause as far as we can measure (no slower at a goal than in calm play, even slowed down six times). Cause not confirmed yet.

- **One mesh per body.** `jointed` in `view/base/scene.js` joins a player's parts into one skinned mesh, with the limb groups as bones. Four players take 16 draw calls, down from 56. Hiding a limb group does nothing, so anything that comes and goes (hair, hats, costumes) stays separate.
- **Few things drawn.** Each mesh is a separate instruction to the graphics chip. Call `fuse(group)` in `view/base/scene.js` once a group is built, and its meshes become one or two. A normal frame draws about 40 things; it was 179.
- **Nothing for the first time mid-match.** `warmUp()` in `view/feel/draw.js` draws everything once behind the loading screen. Make models and textures at the start and hide them, or the first use will hitch.
- **Repaint page elements rarely.** The button rings move in 12 steps, because a gradient repainted every frame is slow on phones.
- **Slow devices** lose extras first (`app.lite`: fewer bits, shadows every other frame, a calmer crowd), then sharpness. See `view/base/ease.js`, which has no browser code so `tests/ease.test.js` can play any phone at it. Very slow frames count for more, because a goal is over in two seconds. It used to need nearly three seconds of them, and gave up for good on phones capped at 30 frames a second (Low Power Mode).
- **New versions arrive by themselves.** GitHub Pages lets browsers keep files for ten minutes, so `view/base/update.js` checks the deploy time when the page opens and when you come back to the front page, and reloads if there's something newer. It re-downloads the files on the preload list. The dev menu has "Get latest" to force it.
- **Every file is on the preload list** in `index.html`. `tests/files.test.js` fails if one is missing, or if a `.css` file isn't linked.
- The three.js address in the import map appears twice, because the compressed build asks for the uncompressed core.

## Next ideas

- On a real phone: is the white ring easy to see on the grey car park, does the opening look around get old, and is it still 60 frames a second in all four places? The slow spell after goals on an iPhone 14 Pro was reported before the players became one mesh each, and hasn't been checked since.
- More places. They're only for looks, so they're cheap to add.
- Test online play between real devices on different networks. So far it has only been tested in simulation.
- More characters: a karate kid with a charged kick to the leg, body or head, and a goalie with giant gloves.
- Bots almost never land a cannon knockdown or a headshot. Teach them, so people see those more.
