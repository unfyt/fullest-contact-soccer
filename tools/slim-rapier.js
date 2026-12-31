// Makes rapier.js: the physics library without the 4 MB of WebAssembly text baked into it. The page fetches
// the real binary from the CDN instead, which is about 300 KB less to download and compiles while it arrives.
// Run after changing the Rapier version in package.json and index.html: node tools/slim-rapier.js
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../node_modules/@dimforge/rapier3d-compat/', import.meta.url);
const { version } = JSON.parse(readFileSync(new URL('package.json', dir)));
const wasm = `https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@${version}/dist/rapier_wasm3d_bg.wasm`;
const full = readFileSync(new URL('dist/rapier.mjs', dir), 'utf8');
const found = [...full.matchAll(/\w+\.toByteArray\("([A-Za-z0-9+/=]{100000,})"\)\.buffer/g)];
assert.equal(found.length, 1, 'Rapier is packaged differently now, so this script needs another look');
const online = Buffer.from(await (await fetch(wasm)).arrayBuffer());
assert(
  online.equals(Buffer.from(found[0][1], 'base64')),
  'the binary on the CDN is not the one in the package',
);
assert(
  readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes(wasm),
  `index.html should preload ${wasm}`,
);
writeFileSync(
  new URL('../rapier.js', import.meta.url),
  `// Rapier ${version}, https://rapier.rs, Apache-2.0 (LICENSE-rapier.txt). Made by tools/slim-rapier.js, so don't edit it.\n` +
    full.replace(found[0][0], () => `new URL("${wasm}")`).replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n'),
);
console.log(`rapier.js written for ${version}`);
