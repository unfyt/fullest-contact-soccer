// Picks which tests to run, and runs what it can at the same time.
//   node tests/run.js                    only what your changes could break, since the last push (npm run quick)
//   node tests/run.js all                everything (npm run check)
//   node tests/run.js rules              everything that doesn't open the page (npm test)
//   node tests/run.js coach page:touch   just these
// Add "list" to see what it would run. A file nobody has listed in TOUCHES runs everything, so forgetting one
// is slow, never unsafe.
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// ---------- The tests ----------
// Every tests/<name>.test.js that doesn't open the page
const RULES = readdirSync(new URL('.', import.meta.url))
  .filter((file) => file.endsWith('.test.js'))
  .map((file) => file.replace('.test.js', ''))
  .filter((name) => !['browser', 'stress'].includes(name));
// Tests that are somebody else's program
const TOOLS = {
  lint: ['node_modules/eslint/bin/eslint.js', '.'],
  format: ['node_modules/prettier/bin/prettier.cjs', '--check', '.'],
};
// tests/page/<name>.js, all run by tests/browser.test.js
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
  [/^net(\.js|\/\w+\.js)$/, ['net', 'page:online']],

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
    /^view\/(court\/(arena|pitch|places|stands)|feel\/(camera|closeup|draw|impact))\.js$/,
    ['page:menus', 'page:effects', 'page:ending', 'page:touch', 'page:twists', 'stress'],
  ],
  [
    /^view\/screens\/(menus|pages|match|friends|lobby|results|settings|help|paper|crayon|player)\.js$/,
    ['page:menus', 'page:ending', 'page:characters', 'page:twists', 'page:online'],
  ],
  [/^view\/(players\/looks|screens\/lineup)\.js$/, ['page:menus', 'page:ending', 'page:online', 'stress']],
  [/^view\/screens\/lessons\.js$/, ['lessons', 'page:menus']],
  [/^view\/controls\/\w+\.js$/, ['flick', 'page:menus', 'page:touch', 'page:characters']],
  [
    /^view\/screens\/(hud|pick|arrow|frames)\.js$/,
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

// Runs a program to the end. onText is given what it prints as it comes
function runProgram(args, { env = {}, onText = () => {} } = {}) {
  return new Promise((resolve) => {
    const program = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env } });
    let output = '';
    for (const stream of [program.stdout, program.stderr]) {
      stream.setEncoding('utf8');
      stream.on('data', (text) => {
        output += text;
        onText(text);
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

const asTest = (file) => ['--test-reporter=spec', file];
async function runOne(name) {
  const began = Date.now();
  const { isOk, output } = await runProgram(TOOLS[name] || asTest(`tests/${name}.test.js`));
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

// All in one browser, so they're one program. It takes a while, so each part is reported as it ends
async function runPages(names) {
  let unread = '';
  function reportParts(text) {
    unread += text;
    const lines = unread.split('\n');
    unread = lines.pop();
    for (const line of lines) {
      const part = line.match(/^(✔|✖) (page:\w+) \((\d+)[\d.]*ms\)/);
      if (!part) {
        continue;
      }
      const [, mark, name, ms] = part;
      const isOk = mark === '✔';
      // Whatever failed is listed again at the end
      if (isOk || !failed.includes(name)) {
        report(isOk, name, (ms / 1000).toFixed(1) + ' s');
      }
      if (!isOk && !failed.includes(name)) {
        failed.push(name);
      }
    }
  }
  const PART = names.map((name) => name.replace('page:', '')).join();
  const { isOk, output } = await runProgram(asTest('tests/browser.test.js'), {
    env: { PART },
    onText: reportParts,
  });
  if (!isOk) {
    if (!failed.length) {
      failed.push('the page');
    }
    printFailure(output);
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

async function runAll() {
  const began = Date.now();
  const pages = tests.filter((name) => PAGE.includes(name));
  // Net plays in real time and the page draws in software, so they never share the computer. Net goes first,
  // because it's the longest
  const quick = tests
    .filter((name) => name !== 'stress' && !PAGE.includes(name))
    .sort((a, b) => (b === 'net') - (a === 'net'));

  await runSideBySide(quick, Math.max(1, Math.min(8, availableParallelism() - 2)));
  if (failed.length && tests.length > quick.length) {
    console.log('Skipped the page tests until those are fixed.');
  }
  if (!failed.length && pages.length) {
    await runPages(pages);
  }
  if (!failed.length && chosen.has('stress')) {
    await runOne('stress');
  }

  if (failed.length) {
    console.log(`\n${failed.length} failed: ${failed.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log(`\nAll ${tests.length} ok in ${since(began)}`);
  }
}
