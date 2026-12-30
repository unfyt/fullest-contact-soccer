# Walk It Off (fuller contact soccer)

The folder, the repository and the address still say `fullest-contact-soccer`, from before it had a name.

A browser "friend slop" soccer game: low-poly, very simple, and full contact on purpose. Touchstones are Golf With Your Friends, Mario Strikers, and Stick Fight for the pickups. It must play well on a phone.

Read `SOUL.md` before designing anything new. It says what the game is trying to be, and how to tell whether an idea fits.

## How we work on it

- **Anything you can see gets mocked first.** Two to four options as screenshots from the real game, one recommended, then build only what was picked. Mocks live outside this folder.
- **Then it goes live.** Finished, tested work is pushed to `main` without asking, because it gets tried on a phone from the live page. So say what to look for on a phone.
- **Look at the screenshots yourself before calling it done**, at 390x780, 320x454 and sideways. The tests have passed with a headless crowd and with a camera pointing at the floor.
- **Write down why** in "Design decisions" when something is chosen or turned down, and in `SOUL.md` when it says something about taste.

## Files

No build step. Plain ES modules, served as static files. Three.js and Rapier load from jsDelivr, with versions pinned in the import map in `index.html`.

**The rules** (`sim.js` and `sim/`): **no DOM and no Three.js**, because they also run in Node for tests. The linter enforces this. Everyone, human or bot, is driven by the same input: `{x, z, kick, to, pow, fire, drop, dodge, way}`. Stick length sets the speed (`JOG` is a full jog, 1 is a sprint).

- `sim.js`: the arena, moves, hits, ball and match flow. Start here.
- `sim/rules.js`: shared numbers and small maths.
- `sim/items.js`: the characters you can draw, and the crates they come in.
- `sim/twists.js`: the house rules losers pick from, and which team each one lands on.
- `sim/bots.js`: how bots choose their input.
- `sim/lessons.js`: the tutorial, as steps that wait for you to do the thing.
- `sim/snapshot.js`: `save` and `load`.

**What you see and hear** (`game.js` and `view/`): reads the sim and reacts to `sim.events`. It never decides an outcome.

- `game.js`: starts everything and runs the loop.
- `view/setup.js`: loads the libraries. Holds shared state: `app` (what's on screen), `fx` (fading effects), `tune` (settings).
- `view/events.js`: how each sim event looks, sounds and feels. One function per event name.
- `view/scene.js` the renderer and helpers for building things, `arena.js` the court, the places and who's watching, `characters.js` models and animation, `items.js` how pickups look, `particles.js` bits and comic words, `markers.js` rings, lasers and drops, `camera.js`, `motion.js` smoothing between ticks, `hud.js`, `input.js`, `flick.js` how hard a flick was, `menus.js` every screen and the lobby, `player.js` the screen where you choose your name and looks, `lessons.js` the tutorial card, `looks.js` awards and the hats they unlock, `lineup.js` the end of a match, `paper.js` how the menus are drawn, `sound.js`, `ease.js` what slow phones give up, `update.js` getting new versions onto phones.

**The rest**

- `net.js`: online play.
- `p2p.js`: Trystero 0.27.0, bundled and minified. Don't edit it. To update: `npx esbuild node_modules/trystero/dist/index.mjs --bundle --minify --format=esm --outfile=p2p.js`
- `rapier.js`: the physics library without the 4 MB of text baked into it; the binary comes from the CDN. Don't edit it. After changing the Rapier version, run `node tools/slim-rapier.js`.
- `tools/logo.js`: draws the logo and the tab icon into `index.html`, and the logo into `docs/` for the readme. Run it after changing either: `node tools/logo.js`
- `tools/pictures.js`: retakes the readme's pictures, in `docs/`, from the real game. Run it when the look changes: `node tools/pictures.js`
- `tests/page.js`: opens the real page for the browser and stress tests, and the pictures.
- `config.js`: app ID and optional TURN relay, for the self-hosted version.

## Commands

- `npm start`: serve on port 8000
- `npm test`: slow phones, flicks at different touch rates, bot matches and every move, saving and loading, combat and house rules, every tutorial step, then a laggy online match with the host dropping out. About 25 seconds. Run it after any change to the sim or `net.js`.
- `npm run test:browser`: opens the real page in headless Chrome or Edge and goes through every menu, effect and camera. About 90 seconds, in two halves (`PART=menus` or `PART=play` runs one), and needs the internet. Run it after any change to `game.js`, `view/` or `index.html`. Add a folder name to get screenshots: `npm run test:browser -- <folder>`.
- `npm run test:stress`: hats, guns, hits, words and every twist at once. Fails if too much is drawn, or if anything is prepared for the first time mid-match. Run it after adding anything you can see.
- `npm run lint`: missing imports, leftovers, and browser code in the rules.
- `npm run check`: all of the above. Run it before pushing, because pushing to `main` puts the game live on GitHub Pages.
- `node tests/pace.js`: how long bot nights last, and how often each hit happens. Compare before and after tuning.
- `node tests/curses.js ice 30`: how much one curse or perk swings a match, over 30 minutes of bots.
- `npm run fingerprint`: hashes of three seeded matches. When refactoring the sim, run it before and after: the hashes must not change.

The online test runs in real time, so don't run it alongside the browser test. A busy computer makes it fail.

## Adding things

- **A character:** add it to the end of `sim/items.js` (`rare` if it's unfair), give it Fire moves in `FIRE_WITH` in `sim.js` (`spend` on the strong ones, `regain` on a risky one), and its look, sound, reel icon and help text in `view/items.js`. Give it a combo in `COMBOS`, with a pose in `animateChar` and a word in `special`, or it punches like everyone else. Crates, the reel, dropping, saving, button labels, the help screen and the dev menu's switch then work by themselves. Teach bots to use it in `sim/bots.js`. In code, a character is a player's `item`.
- **A move that's aimed with a flick:** make it an `act`, and add one line to `FLICK` in `sim.js`.
- **A move:** write a function in `sim.js` that emits an event, then give that event a function in `view/events.js`, and a pose in `animateChar`. If it's a new `act` kind, add it to the end of `ACTS` in `sim/snapshot.js`. Read "Two buttons, three speeds" below first.
- **A twist:** add it to the end of `sim/twists.js`, then use `on('id', team)` in `sim.js` where things should differ, or `applyTwists` if the world itself changes. Say how it reads to the other team in `THEIRS` in `view/hud.js`. Shared ones show on the court (`dressCourt` in `view/arena.js`), a curse shows on the players (`cursed` in `view/characters.js`). Then measure it with `tests/curses.js`. `tests/combat.test.js` plays all of them at once.
- **A tutorial step:** add it in `sim/lessons.js`, then teach `tests/lessons.test.js` to do it. The test plays every step, so an impossible one can't ship.
- **A skin tone, hair style or hair colour:** add it to the end of `SKINS`, `STYLES` or `TINTS` in `view/characters.js`. They're saved and sent as positions in the list, one digit each, so ten of each at most.
- **A place to play:** an entry at the end of `PLACES` in `view/arena.js`: colours, four boards, a floor and what's around it. On a phone held upright you mostly see the floor, so start there, in tones close to the court. The browser test visits the first four, so add yours to its list.
- **A hat:** an entry in `LOOKS` in `view/looks.js`, and what its card says in `CHARGES` in `view/lineup.js`. A new kind of award may need a new count in `STATS` in `sim/rules.js`.
- **A player or match field:** save and load it in `sim/snapshot.js`. `tests/save.test.js` fails if you forget.
- **A celebration:** a name at the end of `SOLO` or `DUO` in `sim/rules.js`, a pose in `PARTIES` in `view/characters.js`, and a tune in `TUNES` in `view/events.js`. If it moves you, add that to `party` in `sim.js`. Then update the count in `tests/combat.test.js`.
- **A setting:** `DEFAULTS` in `sim/rules.js`, `DEFS` in `view/menus.js`, and `RULES` in `view/setup.js` if it affects play, so guests follow the host's.

## Design decisions

- **Two buttons, three speeds.** An earlier version had four buttons with a different move for each stick direction (about 20 moves). It was confusing and the moves felt the same. Don't grow the move list; make moves hit harder instead.
- **Letting go of Kick is the kick, and it goes where you aim.** Flick the ball button, or hold it, drag and let go. A tap goes the way you're running or facing. What Kick did used to depend on your speed, your distance from goal and your exact angle, and it felt random: near goal and facing it, the button said Shoot only 44% of the time. Now `lineUp` in `sim.js` decides, and the arrow at your feet draws the same answer, so it can't say one thing and do another. White is where you point, yellow means it found your teammate or the goal, red is a cannon. The help is light on purpose (`snap` in `KICK`): too strong and the game is choosing for you again. A pass goes at the pace that reaches them, however hard it was flicked. When your teammate and the goal are both in line, a gentle flick passes and a hard one shoots.
- **Flick strength has limits.** Holding is what makes a cannon, never a hard flick, because people have to see it coming. The softest flick still goes somewhere, and past a certain speed it's just a full shot. The tutorial fits the range to your thumb from one gentle flick and one hard one (`fitRange` in `view/flick.js`), and it never changes while you play. The dev menu has a switch to turn strength off, to compare on a real phone.
- **Fire has the easy spot.** On touch, Fire is up and to the right, where the thumb rests, and bigger. Kick is below it and smaller, because it's pressed less. Phones show a fist and a ball, not "Fire" and "Kick", so the move name can be bigger: that's the part that changes. `fit` in `view/hud.js` sizes each name to the circle, on one line or two.
- **The stick starts wherever you touch** on the left, and stays there until you lift. It used to trail the thumb, and crept to the edge of the screen until you couldn't sprint that way. Near an edge, that direction takes a shorter push (`reach`). At rest it's a small faint ring, a hint about which side, not a place to aim for. A big fixed circle made people think they had to hit it.
- **Characters drop onto the court; you don't pick one.** Everyone starts as the same default player. A character changes the Fire moves and the model, and never Kick. You lose it by running out (see "Uses" below), or by being floored, which knocks it loose for anyone. The small icon in the corner by the buttons (`#drop`) shows who you are and how many uses are left, and is an empty ring when you're nobody. Hold it (`TOSS`) to get rid of them: they land behind you with their uses left. It used to be a long press on Kick, which nobody could find and which got in the way of kicking.
- **One dive, different endings.** Sprint and Fire is the same dive for everyone, so whoever is in the way always sees the same thing coming and the pace holds. Only the end differs (`ENDING` in `sim.js`): the luchador's elbow drop, the magician's blink, the cowboy's lasso. That gives each character three moves with nothing new to learn.
- **A dive warns, forgives and punishes.** Leaping from 4 metres it used to arrive in about 0.14 seconds, so nobody could react, and missing cost nothing. Now there's a short crouch with a "!" first (`DIVE.ready`), any dodge beats a dive for 0.4 seconds (`DIVE.slip`), and hitting nothing puts you on your face. The direction is settled at the crouch. Measured at a 0.25 second reaction from 2.5 to 7 metres: a dodge from standing works at 7 distances of 10, up from 4, and undodged dives land as often as before.
- **Mash to get up.** Each press on the floor takes 8% off what's left (`GET_UP`), and slows your slide, because you can't stand while sliding: without that, mashing after a tackle made you slower. Fast mashing cuts a tackle from 1.4 seconds to about 1.05, and a knockout from 2.5 to about 1.5. A swing at nothing just after getting up is forgiven, because that's the mashing.
- **Celebrations** (`SOLO` and `DUO` in `sim/rules.js`, poses in `PARTIES` in `view/characters.js`). The team that scored isn't blown over any more. Fire celebrates, and the scorer starts one on their own after 0.8 seconds. Within 5 metres a teammate gets pulled into a two-person one. They're in the rules, not just the view, so the other team can flatten you in the middle of it.
- **Crates** are drawn as see-through bubbles, folded from tracing paper. The first version was a solid spinning box, and it pulled too much attention from the game. Blue ones draw from the common characters. Gold ones draw from everyone, with a chance at a rare one, never a promise. The magician is the rare one: taking the ball from across the court is the most unfair thing in the game. The cowboy used to be, but his aimed shot takes timing and everyone sees it coming. He has three shots, down from six when he was rare. The result is decided on touch (`prize`), and the reel over your head only reveals it. Floored mid-spin, the crate pops back out. At most `MAX_LOOT` are in play at once, counting crates, reels, loose characters and worn ones, and anything lying around disappears after 16 seconds.
- **Uses.** Everyone gets three. The strong moves cost one (`spend`): either shot, any grab, lifting the ball, a swap. One risky move gives one back (`regain`), never past three: a parry that lands, a full lasso drag, a blink that steals the ball. Every kickoff takes one as well, so even someone who never gets floored has to change character. Before this the luchador had six and only throws counted, so he could walk around with the ball overhead forever for nothing. Charging only for the single strongest move was turned down, because it gives the cowboy endless hip shots. The last use lets you finish the move: `updatePlayer` takes the character off once you're standing.
- **Everyone has a combo, and it's the same three taps** (`COMBOS` in `sim/items.js`). Characters used to lose punching altogether. Now, jogging within arm's reach (`brawl` in `sim.js`), Fire starts their combo; further out it's their usual move, and standing it always is. Combos are free. The endings set up what each is good at: the cowboy's boot leaves them reeling at shooting distance, the suplex drops them close behind him, and ta-da puts the ball at the magician's feet. Any move of theirs that staggers someone close counts as the first hit (`opener`), so you can go combo, move, combo. A boot that sent people far away was tried first, but a haymaker already reaches the wall. It can't go round for ever: below 40 health the boot floors them (`BOOTED`), so the cowboy's best run is 1.4 seconds of staggering, and leaves 5 health. The magician has the best ending because he had nothing up close. The luchador has to be right up against someone to chop (`arm`, 1.6 metres against 2.6), so a lariat only needs a step of room. At 2.6 bots stopped throwing people altogether.
- **Rewards stay small.** Your combo is crayon tally marks beside the fight, with a red line through them for the finisher (`tally` in `view/particles.js`), and only you see yours. Numbered cards and a fighting-game counter in the corner were mocked too: more to look at, and they covered players. A use coming back makes the corner icon jump with a small +1 (`rewarded` in `view/hud.js`). A card flying home and three slots at your feet were turned down for the same reason: not too many things on the screen.
- **Luchador:** a parry standing, a lariat jogging. The parry slams whoever hits you, bounces bullets and catches a cannon; if nothing comes it counts as a miss. The lariat scoops up an opponent or the ball to throw, even into the goal, and a thrown ball or person floors whoever they hit. The grab used to be the standing move, but having to stop for it made it hard to land. Whoever is held can mash to get out. A bit slow.
- **Magician:** standing, float the ball from up to 11 metres away, even off someone's feet, then flick it anywhere. Jogging, swap places and take the ball. A dodge beats both. He can't move while it floats, and any hit drops it. Vanishing behind a double was the jogging move until swap took its place.
- **A flick is a dodge unless a move claims it.** Moves that want the flick and its direction go in `FLICK` in `sim.js`, by `act` kind, so it's never a whole character losing their dodge. `wantsFlick` tells `view/input.js` that a thumb already holding a button may flick too.
- **Punch, punch, haymaker.** Fire without an item. The first two stagger and only the third floors, so a fight takes commitment. Each landed punch opens a 0.6 second window for the next. Three misses in a row trips you: one rule covers both missing and spamming. A miss also costs breath (`MISS_COST`), and a hit is free, so mashing tires you out and combos don't.
- **Sprinting is deliberate and runs out.** People held sprint all the time, so Fire was always a tackle and combos never happened. On touch, the whole circle is a jog, and you push past the rim to a dashed ring to lock a sprint. About 2 seconds of breath (`stamina`), and once empty you must ease off before sprinting again. A combo never turns into a tackle, even with the stick at full.
- **Dodge is a flick, not a button.** On touch, flick anywhere with the thumb that isn't on the stick, Fire included, and you go the way you flicked (`way`). The stick still says where you're running, and that run carries on through the dodge and after it, so you can cut left without losing your charge. The first version made you lift the stick thumb, which nobody should have to do. A touch on a button waits up to 60 ms to rule out a flick before it counts as a press. On a keyboard, tap a direction twice (`ran` remembers a sprint through the tap). Hop from standing, step from a jog, roll from a sprint. Hits pass through you early on, which counts as a miss for them. It costs breath (a step 0.35, a roll 0.45) and has a cooldown, and without enough breath you just puff.
- **With the ball, a dodge costs three quarters of your breath** (`BALL_DODGE`), so you get one, then wait about two seconds, and after half a second of sprinting you can't. Before, dodging nonstop from kickoff was as fast as sprinting and reached the goal line 64% of the time against two scripted chasers; now it's about 1%. Against bots, a jog with perfectly timed dodges went from 80% to none. It still works 63% of the time when both chasers dive in and miss, and that's fine: one good dodge should beat two people who both committed. Also tested: a longer cooldown and getting the diver up sooner (neither helped), and the ball popping loose when you dodge a hit (it worked, but a good dodge should be rewarded). That last one is the backup if kickoffs still feel too easy.
- **"Not enough breath" is a red gap in your ring** (`updateLack` in `view/markers.js`). Asking for a dodge or a sprint you can't have turns the part you're missing red, with one small shake. The ring starts filling at the back left of your screen, so that gap is in front of your feet and not behind you, and it has a pale edge or it vanishes on the clay. It shrinks as your breath comes back, so it says why and how long, and mashing only keeps it lit. No sound or buzz, and only you see yours. It used to be the full out-of-breath puff on every press. Red used to be the breath you had left after running out; now it's the breath you're missing, except when you've got enough back but still have to ease off, when the whole ring goes red. A head shake and a red X were mocked too: the first didn't say why, and the second was one more thing on the screen.
- **One arrow for everything off screen**: a threat (red), then the ball, then a teammate when you have the ball. Measured on a phone in portrait: teammate off screen 25% of the time, nearest opponent 6%, ball almost never. Not worth a minimap.
- **Drop ball.** If the ball sits still for 4 seconds with no person holding it, it pops back into play. The one time it couldn't help, the ball was wedged in a hollow above the goal, so the walls are now solid all the way back and a ball outside the court returns to the middle.
- **Health makes hits add up.** Two full combos, or a tackle and a combo, is a knockout: the long knockdown, then back at full. It heals after 3 seconds without a hit, and carries over between goals. Numbers are in `DAMAGE` in `sim/rules.js`, and combos in `sim/items.js`.
- **A night is first to 3 rounds, a round is first to 3 goals.** Before this, matches lasted about 84 seconds and nothing carried over, so it got old in five minutes. The losing team picks one of three twists, and twists stay all night.
- **Twists even things up.** They used to hit everyone, so losing a round got you nothing. Now the pick is a curse on the winners or a perk for the losers, so the further ahead you are, the more you carry. At two rounds each, one shared rule is added for everybody, because all four sliding on ice together is too good to lose, and the ball can't belong to one team. Curses are weaker than the shared versions: on full ice, a cursed bot team let in 87% of the goals, and now it's about 63%. The rest measure between 44% and 55%, too close to call with bots.
- **The name is Walk It Off**, with (fuller contact soccer) under it so people can tell what it is. No Refs, Got the Ball and Ball Optional were the others; Studs Up is already a football game on Steam. The letters are folded from one strip of card, and the last F has a plaster on it.
- **Places are only for looks.** One is picked at random each match, never the same twice running, and the tutorial is always on the street. Online the host picks (`place` in `net.js`). A match opens with a 1.7 second look around (`OPENING`), up from a 0.9 second wait, because in play you barely see the stands on a phone. People who prefer reduced motion only get the name.
- **The crowd watches the ball.** Folded card like the players, every head turning together. Three judges mark the big hits: 9, 9 and 2.
- **The loading screen always moves.** The logo gets coloured in instead of a bar filling up: a window slides one way and the picture inside it the other. It's plain CSS at the top of the body in `index.html`, animating only position and opacity, so it keeps going while the phone is stuck preparing graphics. It offers another go after 15 seconds, or at once if something fails to load.
- **Menus go Play, Practice, Your player.** Play splits into single player and multiplayer. In a match there are only two icons: a question mark for help, and pause for resume, restart and quit. The dev menu (sliders, frame rate, frozen bots) is a small link inside pause. In the menus the pause icon turns into settings.
- **Folded card, in a shirt that's too big.** Rounder, glossier players with outlines, noses and big expressions were mocked up and turned down, because they looked like AI-made cartoon videos. So: flat facets, no outline, no mouth, level brows, and detail only on the shirt. `FOLDS` and `SHIRT` in `view/scene.js` are the shirt's shape, and `shirt` in `view/characters.js` paints it. The head drops into the collar when you're floored or rolling. The team owns the body (blue: sash, cream shorts; yellow: hoop, navy shorts) and the player owns the head. Garments sit on the shirt with `onShirt`.
- **Hats are folded too, and a bit wrong.** `folds` in `view/scene.js` wraps a strip of card into a tube: the top hat has been sat on, the traffic cone flops, the halo is on a stick. The ball's panels are each one flat piece. A paper fortune teller was mocked up for the crates and turned down.
- **Menus are crayon on sketchbook paper.** A chalk tactics board was mocked up too: darker, and the yellow buttons were harder to read. `view/paper.js` draws every box as a few wobbly SVG lines at its exact size, under one shared tile of paper-coloured specks. The mock made a picture of each button, and that took about 2 seconds over all the menus; this takes under a tenth. Boxes have no background colour in the CSS, so a new button needs a line in `WHAT`. Same wobble every time, so nothing jitters. The round Kick and Fire buttons stay plain.
- **A match ends in a police line-up** (`view/lineup.js`). It used to be boxes of text. Everyone stands against a height chart holding one award each, winners on a box, wearing the hat they won. No award gets you "Saw nothing. Did nothing." Online it stands above the lobby. The list in `.awards` is still there for screen readers. What it shows is fixed when the match ends (`ended` in `view/menus.js`), because online the sim keeps running behind it.
- **Your player is only paint.** Name, skin, hair and hat, saved in the browser and used everywhere, including the lobby, where the name is the same one. There's no way in from the end of a match, on purpose. Hats you haven't won can be tried on but come off again. Bots keep the four default looks. You're drawn far from the court (`STUDIO`), so nothing can get between you and the camera on a short screen.
- **Practice is a tutorial or messing around.** Nobody fights back in either, unless a step's `foe` says so. There's one tutorial, for what you can't play without: run, kick, fight, dodge. Characters had their own at first, but working them out mid-match is more fun. A step sets up the situation, shows one short sentence, and moves on once you've really done it.
- **Looks are cosmetic and saved in the browser** (`localStorage`, not an account) with a checksum. Edited saves unlock the secret Hackerman look. It's a joke, not security: don't ever put anything that matters behind it.
- **The aimed shot is timing, not luck.** The crosshair sways over the nearest opponent and passes the head quickly. Leg: faceplant, then a limp and no sprinting. Body: launched, ball pops loose. Head: instant knockout, hat flies off. The shooter can't move and the target can see it.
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
- Change the number in `ROOM` in `net.js` whenever saves or messages change shape, so people on an old cached version can't join a new match and break it.
- Messages may be lost, so each one carries the full current state. They must stay under 4096 bytes.
- There are two transports. Inside a Claude artifact, `window.claude.use('room')` relays messages. Anywhere else, Trystero connects browsers over WebRTC. Everything above that layer is shared.

The same files, minus `p2p.js` and `config.js`, also run as a Claude artifact. Its address is the `PAGE` constant in `view/menus.js`. When updating it, include the `sim/` and `view/` folders.

## Keeping it fast on phones

The target is 60 frames a second on an iPhone 11. The dev menu has a "Show frame rate" switch for checking on a real phone. It keeps the best and the slowest half second, with how long our own code took, so one screenshot tells you whether to look at the code or the drawing.

Reported on an iPhone 14 Pro: 15 to 19 frames a second after goals and in busy moments. Our own code isn't the cause as far as we can measure (no slower at a goal than in calm play, even slowed down six times). Cause not confirmed yet.

- **One mesh per body.** `jointed` in `view/scene.js` joins a player's parts into one skinned mesh, with the limb groups as bones. Four players take 16 draw calls, down from 56. Hiding a limb group does nothing, so anything that comes and goes (hair, hats, costumes) stays separate.
- **Few things drawn.** Each mesh is a separate instruction to the graphics chip. Call `fuse(group)` in `view/scene.js` once a group is built, and its meshes become one or two. A normal frame draws about 40 things; it was 179.
- **Nothing for the first time mid-match.** `warmUp()` in `view/camera.js` draws everything once behind the loading screen. Make models and textures at the start and hide them, or the first use will hitch.
- **Repaint page elements rarely.** The button rings move in 12 steps, because a gradient repainted every frame is slow on phones.
- **Slow devices** lose extras first (`app.lite`: fewer bits, shadows every other frame, a calmer crowd), then sharpness. See `view/ease.js`, which has no browser code so `tests/ease.test.js` can play any phone at it. Very slow frames count for more, because a goal is over in two seconds. It used to need nearly three seconds of them, and gave up for good on phones capped at 30 frames a second (Low Power Mode).
- **New versions arrive by themselves.** GitHub Pages lets browsers keep files for ten minutes, so `view/update.js` checks the deploy time when the page opens and when you come back to the front page, and reloads if there's something newer. It re-downloads the files on the preload list. The dev menu has "Get latest" to force it.
- **Every file is on the preload list** in `index.html`. The browser test fails if one is missing.
- The three.js address in the import map appears twice, because the compressed build asks for the uncompressed core.

## Next ideas

- On a real phone: is the white ring easy to see on the grey car park, does the opening look around get old, and is it still 60 frames a second in all four places? The slow spell after goals on an iPhone 14 Pro was reported before the players became one mesh each, and hasn't been checked since.
- More places. They're only for looks, so they're cheap to add.
- Test online play between real devices on different networks. So far it has only been tested in simulation.
- More characters: a karate kid with a charged kick to the leg, body or head, and a goalie with giant gloves.
- Bots almost never land a cannon knockdown or a headshot. Teach them, so people see those more.
