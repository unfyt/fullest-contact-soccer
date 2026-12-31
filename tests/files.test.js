// Every file the page loads straight away is on the preload list in index.html, and nothing on the list is
// missing.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const read = (f) => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const loaded = new Set();
const visit = (f) => {
  if (loaded.has(f)) {
    return;
  }
  loaded.add(f);
  for (const [, to] of read(f).matchAll(/(?:from|import) '(\.[^']+\.js)'/g)) {
    visit(posix.join(posix.dirname(f), to));
  }
};
visit('game.js');
const listed = [...read('index.html').matchAll(/rel="modulepreload" href="([^":]+)"/g)].map((m) => m[1]);
assert(loaded.size > 30, 'could not follow the imports');
assert.deepEqual(
  [...loaded].filter((f) => !listed.includes(f)),
  [],
  'add these to the preload list in index.html',
);
assert.deepEqual(
  listed.filter((f) => !existsSync(fileURLToPath(new URL('../' + f, import.meta.url)))),
  [],
  'these are on the preload list but gone',
);
console.log(`files ok: ${loaded.size} files`);
