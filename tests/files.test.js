// The preload list in index.html: every file the page loads straight away is on it, and nothing on it is gone.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from './test.js';

const pathTo = (file) => fileURLToPath(new URL('../' + file, import.meta.url));
const read = (file) => readFileSync(pathTo(file), 'utf8');

// The file itself, everything it imports, everything those import, and so on
function followImports(file, found = new Set()) {
  if (found.has(file)) {
    return found;
  }
  found.add(file);
  for (const [, imported] of read(file).matchAll(/(?:from|import) '(\.[^']+\.js)'/g)) {
    followImports(posix.join(posix.dirname(file), imported), found);
  }
  return found;
}
const loaded = [...followImports('game.js')];
const listed = [...read('index.html').matchAll(/rel="modulepreload" href="([^":]+)"/g)].map(
  ([, file]) => file,
);

test('every file the page loads is on the preload list', () => {
  assert(loaded.length > 30, 'could not follow the imports');
  const missing = loaded.filter((file) => !listed.includes(file));
  assert.deepEqual(missing, [], 'add these to the preload list in index.html');
});

test('and everything on the list exists', () => {
  const gone = listed.filter((file) => !existsSync(pathTo(file)));
  assert.deepEqual(gone, [], 'these are on the preload list but gone');
});
