// Picks which tests to run, and runs what it can at the same time.
//   node tests/run.js only what your changes could break, since the last push (npm run quick)
//   node tests/run.js all everything (npm run check)
//   node tests/run.js rules everything that doesn't open the page (npm test)
//   node tests/run.js coach page:touch just these
// Add "list" to see what it would run. A file nobody has listed in TOUCHES runs everything, so forgetting one
// is slow, never unsafe.
import { execFileSync, spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const RULES = [
  'ease',
  'flick',
  'files',
  'moves',
  'combat',
  'characters',
  'coach',
  'kicking',
  'crowd',
  'twists',
  'sim',
  'save',
  'lessons',
  'net',
];
// Tests that are somebody else's program
const TOOLS = {
  lint: ['node_modules/eslint/bin/eslint.js', '.'],
  format: ['node_modules/prettier/bin/prettier.cjs', '--check', '.'],
};
const PAGE = [
  'menus',
  'effects',
  'ending',
  'characters',
  'match',
  'touch',
  'twists',
  'updates',
  'online',
].map((p) => 'page:' + p);
const ALL = ['lint', 'format', ...RULES, ...PAGE, 'stress'];
// What a change to each file could break. The first line that matches counts. Lint, format and files always run
const TOUCHES = [
  [/\.(md|txt|png|jpg|svg)$|^docs\/|^tools\/|^\.git|^LICENSE/, []],
  [
    /^sim\/items\.js$/,
    ['moves', 'characters', 'coach', 'combat', 'lessons', 'sim', 'save', 'page:characters'],
  ],
  [/^sim\/characters\/(coach|fans)\.js$/, ['moves', 'coach', 'sim', 'save', 'page:characters']],
  [/^sim\/characters\//, ['moves', 'characters', 'sim', 'save', 'page:characters']],
  [/^sim\/crowd\.js$/, ['crowd', 'moves', 'sim', 'save', 'page:match']],
  [/^sim\/bots\.js$/, ['combat', 'sim', 'lessons', 'page:match']],
  [/^sim\/twists\.js$/, ['twists', 'sim', 'save', 'page:twists']],
  [/^sim\/lessons\.js$/, ['lessons', 'page:menus']],
  [/^sim\/arena\.js$/, ['kicking', 'characters', 'twists', 'sim', 'save', 'page:match']],
  [
    /^sim\/ball\.js$/,
    [
      'kicking',
      'moves',
      'combat',
      'characters',
      'coach',
      'crowd',
      'twists',
      'sim',
      'save',
      'lessons',
      'net',
      'page:match',
    ],
  ],
  [
    /^sim\/match\.js$/,
    ['combat', 'characters', 'crowd', 'twists', 'sim', 'save', 'lessons', 'net', 'page:match', 'page:online'],
  ],
  [/^(sim|sim\/(player|player\/\w+|rules|snapshot))\.js$/, [...RULES, 'page:match']],
  [/^net(\.js|\/\w+\.js)$/, ['net', 'page:online']],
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
  [/^tests\/(fingerprint|curses|pace|worth)\.js$/, []],
  [/^\.prettier/, []],
  [/^tests\/script\.js$/, ['moves']],
  [/^tests\/duel\.js$/, ['moves', 'combat', 'characters', 'coach', 'kicking', 'crowd', 'twists']],
  [/^tests\/page\.js$/, [...PAGE, 'stress']],
  [/^tests\/browser\.test\.js$/, PAGE],
];
const touched = (f) =>
  TOUCHES.find(([re]) => re.test(f))?.[1] ||
  (RULES.concat('stress').find((t) => f === `tests/${t}.test.js`) ? [f.slice(6, -8)] : ALL);

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', cwd: ROOT }).split('\n').filter(Boolean);
const ROOT = fileURLToPath(new URL('..', import.meta.url));
// not pushed yet, whether or not it's committed
function changed() {
  let from = 'HEAD';
  try {
    [from] = git('merge-base', 'HEAD', 'origin/main');
  } catch {
    console.log('No origin/main to compare with, so only uncommitted changes count.');
  }
  return [
    ...new Set([
      ...git('diff', '--name-only', '--no-renames', from),
      ...git('ls-files', '--others', '--exclude-standard'),
    ]),
  ];
}

const asked = process.argv.slice(2);
const list = asked.includes('list');
const names = asked.filter((a) => a !== 'list');
let todo;
if (!names.length) {
  const files = changed();
  const why = files.map((f) => [f, touched(f)]);
  todo = new Set(why.length ? ['lint', 'format', 'files', ...why.flatMap(([, t]) => t)] : []);
  for (const [f, t] of why) {
    console.log(`${f}: ${t === ALL ? 'everything' : t.join(', ') || 'nothing to test'}`);
  }
  if (!files.length) {
    console.log('Nothing has changed since the last push.');
  }
} else {
  todo = new Set(names.flatMap((n) => (n === 'all' ? ALL : n === 'rules' ? RULES : n === 'page' ? PAGE : n)));
}
const unknown = [...todo].filter((t) => !ALL.includes(t));
if (unknown.length) {
  console.error(`No test called ${unknown.join(', ')}. There's ${ALL.join(', ')}`);
  process.exit(1);
}
const run = ALL.filter((t) => todo.has(t));
if (list) {
  console.log('\nWould run: ' + run.join(', '));
  process.exit(0);
}

const failed = [];
const began = Date.now();
const secs = (t) => ((Date.now() - t) / 1000).toFixed(1) + ' s';
const one = (name) =>
  new Promise((done) => {
    const t = Date.now();
    const args = TOOLS[name] || [`tests/${name}.test.js`];
    const p = spawn(process.execPath, args, { cwd: ROOT });
    let out = '';
    for (const s of [p.stdout, p.stderr]) {
      s.on('data', (d) => {
        out += d;
      });
    }
    p.on('close', (code) => {
      console.log(`${code ? 'FAILED' : 'ok    '} ${name.padEnd(16)} ${secs(t)}`);
      if (code) {
        failed.push(name);
        console.log(out.trimEnd());
      }
      done();
    });
  });
const pages = (parts) =>
  new Promise((done) =>
    spawn(process.execPath, ['tests/browser.test.js'], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env, PART: parts.join() },
    }).on('close', (code) => {
      if (code) {
        failed.push('the page');
      }
      done();
    }),
  );
async function together(tests, n) {
  const left = [...tests];
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (left.length) {
        await one(left.shift());
      }
    }),
  );
}
// Net plays in real time and the page draws in software, so they never share the computer. Net goes first,
// because it's the longest
const quick = run
  .filter((t) => t !== 'stress' && !t.startsWith('page:'))
  .sort((a, b) => (b === 'net') - (a === 'net'));
const parts = run.filter((t) => t.startsWith('page:')).map((t) => t.slice(5));
await together(quick, Math.max(1, Math.min(8, availableParallelism() - 2)));
if (failed.length && run.length > quick.length) {
  console.log('Skipped the page tests until those are fixed.');
}
if (!failed.length && parts.length) {
  await pages(parts);
}
if (!failed.length && todo.has('stress')) {
  await one('stress');
}
console.log(
  failed.length
    ? `\n${failed.length} failed: ${failed.join(', ')}`
    : `\nAll ${run.length} ok in ${secs(began)}`,
);
process.exitCode = failed.length ? 1 : 0;
