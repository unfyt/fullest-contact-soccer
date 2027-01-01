// Picks which tests to run, and runs what it can at the same time.
//   node tests/run.js                    only what your changes could break, since the last push (npm run quick)
//   node tests/run.js all                everything (npm run check)
//   node tests/run.js rules              everything that doesn't open the page (npm test)
//   node tests/run.js coach page:touch   just these
// Add "list" to see what it would run. A file nobody has listed in TOUCHES runs everything, so forgetting one
// is slow, never unsafe.
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DRAWS_IN_SOFTWARE } from './page.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// ---------- The tests ----------
// Every tests/<name>.test.js that doesn't open the page
const RULES = readdirSync(new URL('.', import.meta.url))
  .filter((file) => file.endsWith('.test.js'))
  .map((file) => file.replace('.test.js', ''))
  .filter((name) => !['browser', 'stress'].includes(name));
// Tests that are somebody else's program. They remember which files were fine, and skip those until they change
const remember = (tool) => [
  '--cache',
  '--cache-strategy=content',
  `--cache-location=node_modules/.cache/${tool}/checked`,
];
const TOOLS = {
  lint: ['node_modules/eslint/bin/eslint.js', '.', ...remember('eslint')],
  format: ['node_modules/prettier/bin/prettier.cjs', '--check', '.', ...remember('prettier')],
};
// tests/page/<name>.js, run by tests/browser.test.js
const PAGE = [
  'page:menus',
  'page:effects',
  'page:ending',
  'page:characters',
  'page:match',
  'page:touch',
  'page:twists',
  'page:updates',
  'page:online',
  'page:strangers',
];
const ALL = [...Object.keys(TOOLS), ...RULES, ...PAGE, 'stress'];

// ---------- What a change to each file could break ----------
// The first line that matches counts. Lint, format and files always run
const CHARACTERS = ['characters', 'cowboy', 'luchador', 'magician', 'coach', 'crates'];
const FIGHTING = ['combat', 'dodge', 'celebrate', ...CHARACTERS];
const WHOLE_MATCHES = ['sim', 'save'];
const TOUCHES = [
  [/\.(md|txt|png|jpg|svg)$|^docs\/|^tools\/|^\.git|^LICENSE/, []],

  // The rules
  [/^sim\/items\.js$/, ['moves', ...FIGHTING, 'lessons', ...WHOLE_MATCHES, 'page:characters']],
  [/^sim\/characters\/(coach|fans)\.js$/, ['moves', 'coach', ...WHOLE_MATCHES, 'page:characters']],
  [/^sim\/characters\//, ['moves', ...CHARACTERS, ...WHOLE_MATCHES, 'page:characters']],
  [/^sim\/crowd\.js$/, ['crowd', 'moves', ...WHOLE_MATCHES, 'page:match']],
  [/^sim\/bots\.js$/, ['combat', 'sim', 'lessons', 'page:match']],
  [/^sim\/twists\.js$/, ['twists', ...WHOLE_MATCHES, 'page:twists']],
  [/^sim\/lessons\.js$/, ['lessons', 'page:menus']],
  [/^sim\/arena\.js$/, ['kicking', ...CHARACTERS, 'twists', ...WHOLE_MATCHES, 'page:match']],
  [
    /^sim\/ball\.js$/,
    ['kicking', 'moves', ...FIGHTING, 'crowd', 'twists', ...WHOLE_MATCHES, 'lessons', 'net', 'page:match'],
  ],
  [
    /^sim\/match\.js$/,
    [...FIGHTING, 'crowd', 'twists', ...WHOLE_MATCHES, 'lessons', 'net', 'page:match', 'page:online'],
  ],
  [/^(sim|sim\/(player|player\/\w+|rules|snapshot))\.js$/, [...RULES, 'page:match']],
  [/^net(\.js|\/\w+\.js)$/, ['net', 'strangers', 'page:online', 'page:strangers']],

  // What you see and hear
  [/^view\/(players\/items|court\/fans)\.js$/, ['page:characters', 'page:effects', 'stress']],
  [/^view\/players\/poses\.js$/, ['moves', 'page:characters', 'page:effects', 'page:ending', 'stress']],
  [
    /^view\/players\/(ball|body|loose|ragdoll|characters)\.js$/,
    ['page:characters', 'page:effects', 'page:ending', 'stress'],
  ],
  [/^view\/court\/markers\.js$/, ['page:characters', 'page:effects', 'page:touch', 'stress']],
  [/^view\/court\/particles\.js$/, ['page:effects', 'stress']],
  [/^view\/(feel\/events|feel\/sound|court\/crowd)\.js$/, ['page:effects', 'page:match', 'stress']],
  [
    /^view\/(court\/(arena|pitch|places|stands)|feel\/(camera|closeup|draw|impact))\.(js|css)$/,
    ['page:menus', 'page:effects', 'page:ending', 'page:touch', 'page:twists', 'stress'],
  ],
  [
    /^view\/screens\/(menus|pages|match|friends|strangers|lobby|results|settings|sheets|help|paper|crayon|player)\.(js|css)$/,
    ['page:menus', 'page:ending', 'page:characters', 'page:twists', 'page:online', 'page:strangers'],
  ],
  [
    /^view\/(players\/looks|screens\/lineup)\.(js|css)$/,
    ['page:menus', 'page:ending', 'page:online', 'stress'],
  ],
  [/^view\/screens\/lessons\.(js|css)$/, ['lessons', 'page:menus']],
  [/^view\/controls\/\w+\.(js|css)$/, ['flick', 'page:menus', 'page:touch', 'page:characters']],
  [
    /^view\/screens\/(hud|pick|arrow|frames)\.(js|css)$/,
    ['page:characters', 'page:touch', 'page:twists', 'page:effects', 'page:online'],
  ],
  [/^view\/base\/motion\.js$/, ['page:match', 'page:online', 'page:characters']],
  [/^view\/base\/ease\.js$/, ['ease', 'page:match']],
  [/^view\/base\/update\.js$/, ['page:updates']],

  // The tests themselves. Changing one runs that one: see testsFor
  [/^tests\/(fingerprint|curses|pace|worth|share)\.js$/, []],
  [/^\.prettier/, []],
  [/^tests\/script\.js$/, ['moves']],
  [/^tests\/arena\.js$/, ['twists', 'sim']],
  [/^tests\/(duel|test|random)\.js$/, RULES],
  [/^tests\/(page|page\/start)\.js$/, [...PAGE, 'stress']],
  [/^tests\/browser\.test\.js$/, PAGE],
];

function testsFor(file) {
  const listed = TOUCHES.find(([files]) => files.test(file));
  if (listed) {
    return listed[1];
  }
  const own = file.replace(/^tests\/page\/(\w+)\.js$/, 'page:$1').replace(/^tests\/(\w+)\.test\.js$/, '$1');
  return ALL.includes(own) ? [own] : ALL;
}

// ---------- Choosing ----------
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', cwd: ROOT }).split('\n').filter(Boolean);

// Not pushed yet, whether or not it's committed
function findChanged() {
  let from = 'HEAD';
  try {
    [from] = git('merge-base', 'HEAD', 'origin/main');
  } catch {
    console.log('No origin/main to compare with, so only uncommitted changes count.');
  }
  const edited = git('diff', '--name-only', '--no-renames', from);
  const added = git('ls-files', '--others', '--exclude-standard');
  return [...new Set([...edited, ...added])];
}

function chooseFromChanges() {
  const files = findChanged();
  if (!files.length) {
    console.log('Nothing has changed since the last push.');
    return [];
  }
  const chosen = ['lint', 'format', 'files'];
  for (const file of files) {
    const tests = testsFor(file);
    const summary = tests === ALL ? 'everything' : tests.join(', ') || 'nothing to test';
    console.log(`${file}: ${summary}`);
    chosen.push(...tests);
  }
  return chosen;
}

function chooseByName(names) {
  const groups = { all: ALL, rules: RULES, page: PAGE };
  const chosen = names.flatMap((name) => groups[name] || name);
  const unknown = chosen.filter((name) => !ALL.includes(name));
  if (unknown.length) {
    console.error(`No test called ${unknown.join(', ')}. There's ${ALL.join(', ')}`);
    process.exit(1);
  }
  return chosen;
}

// ---------- Running ----------
const failed = [];
const since = (began) => ((Date.now() - began) / 1000).toFixed(1) + ' s';
const report = (isOk, name, time) => console.log(`${isOk ? 'ok    ' : 'FAILED'} ${name.padEnd(16)} ${time}`);

// Runs a program to the end
function runProgram(args, env = {}) {
  return new Promise((resolve) => {
    const program = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env } });
    let output = '';
    for (const stream of [program.stdout, program.stderr]) {
      stream.setEncoding('utf8');
      stream.on('data', (text) => {
        output += text;
      });
    }
    program.on('close', (code) => resolve({ isOk: code === 0, output }));
  });
}

// What a failed test printed, without the parts that passed, the totals, and Node talking about itself
const NOISE = [
  /^\s*✔/,
  /^\s*▶/,
  /^ℹ /,
  /^test at /,
  /^\s+at .*(node:|<anonymous>|Promise\.all|tests[/\\]test\.js)/,
  /^\s+(generatedMessage|code|operator): /,
];
function printFailure(output) {
  const isWorthReading = (line) => !NOISE.some((noise) => noise.test(line));
  console.log(output.split('\n').filter(isWorthReading).join('\n').trimEnd());
}

// Node keeps making the physics faster in the background, and won't stop until that's finished. It's only worth
// it for a test that plays for hours
const PLAYS_FOR_HOURS = ['sim'];
const DONT_OPTIMISE = '--liftoff-only';

function start(name) {
  if (TOOLS[name]) {
    return runProgram(TOOLS[name]);
  }
  const isPage = name.startsWith('page:');
  const file = isPage ? 'browser' : name;
  const env = isPage ? { PART: name.replace('page:', '') } : {};
  const speed = PLAYS_FOR_HOURS.includes(name) ? [] : [DONT_OPTIMISE];
  return runProgram([...speed, '--test-reporter=spec', `tests/${file}.test.js`], env);
}

async function runOne(name) {
  const began = Date.now();
  const { isOk, output } = await start(name);
  report(isOk, name, since(began));
  if (!isOk) {
    failed.push(name);
    printFailure(output);
  }
}

async function runSideBySide(names, howMany) {
  const left = [...names];
  const worker = async () => {
    while (left.length) {
      await runOne(left.shift());
    }
  };
  await Promise.all(Array.from({ length: howMany }, worker));
}

// Started first, so nothing long is left on its own at the end. The slowest is last
const SLOWEST = ['page:touch', 'page:effects', 'stress'];
// Few enough at once that you can keep using the computer
const PROGRAMS_AT_ONCE = 3;
const BROWSERS_AT_ONCE = 3;

async function runAll() {
  const began = Date.now();
  const isPage = (name) => PAGE.includes(name) || name === 'stress';
  const pages = tests.filter(isPage).sort((a, b) => SLOWEST.indexOf(b) - SLOWEST.indexOf(a));
  const others = tests.filter((name) => !isPage(name) && name !== 'net');
  // Net plays in real time, so it takes a while but hardly any work
  const net = tests.filter((name) => name === 'net');
  const runOthers = () => Promise.all([runSideBySide(net, 1), runSideBySide(others, PROGRAMS_AT_ONCE)]);

  if (!DRAWS_IN_SOFTWARE) {
    await Promise.all([runOthers(), runSideBySide(pages, BROWSERS_AT_ONCE)]);
  } else {
    // Drawing takes the whole computer, so one page at a time and nothing next to it
    await runOthers();
    if (failed.length && pages.length) {
      console.log('Skipped the page tests until those are fixed.');
    } else {
      await runSideBySide(pages, 1);
    }
  }

  if (failed.length) {
    console.log(`\n${failed.length} failed: ${failed.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${tests.length} ok in ${since(began)}`);
  }
}

// ---------- Go ----------
const asked = process.argv.slice(2);
const isOnlyListing = asked.includes('list');
const names = asked.filter((word) => word !== 'list');
const chosen = new Set(names.length ? chooseByName(names) : chooseFromChanges());
const tests = ALL.filter((name) => chosen.has(name));

if (isOnlyListing) {
  console.log('\nWould run: ' + tests.join(', '));
} else {
  await runAll();
}
