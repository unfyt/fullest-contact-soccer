// The lists in index.html: every script the page loads straight away is on the preload list, every .css file is
// linked, and nothing on either list is gone.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
// Our own files that index.html links to. Addresses somewhere else have a colon in them
function linkedAs(kind) {
  const links = read('index.html').matchAll(new RegExp(`rel="${kind}" href="([^":]+)"`, 'g'));
  return [...links].map(([, file]) => file);
}
const listed = linkedAs('modulepreload');
const styles = linkedAs('stylesheet');

test('every file the page loads is on the preload list', () => {
  assert(loaded.length > 30, 'could not follow the imports');
  const missing = loaded.filter((file) => !listed.includes(file));
  assert.deepEqual(missing, [], 'add these to the preload list in index.html');
});

test('every .css file is linked', () => {
  const files = readdirSync(pathTo('view'), { recursive: true }).map((file) => file.replaceAll('\\', '/'));
  const written = files.filter((file) => file.endsWith('.css')).map((file) => 'view/' + file);
  assert(written.length > 5, 'could not find the .css files');
  const missing = written.filter((file) => !styles.includes(file));
  assert.deepEqual(missing, [], 'link these in index.html');
});

test('and everything index.html links to exists', () => {
  const gone = [...listed, ...styles].filter((file) => !existsSync(pathTo(file)));
  assert.deepEqual(gone, [], 'index.html links to these but they are gone');
});
