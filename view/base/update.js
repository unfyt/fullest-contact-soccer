// Getting new versions onto phones. GitHub Pages lets browsers keep each file for ten minutes, so after a
// push a refresh can show the old game, or a mix of old and new files. It also stamps every file with the
// time of the deploy, so we compare that with the last one we loaded, and if it's newer, download our own
// files again and reload.
import { $, app, go, store } from './setup.js';

// inside a Claude artifact, updates are handled for us
const KEY = 'fcs-build';
const here = !window.claude;
const files = () => [
  location.pathname,
  'game.js',
  'p2p.js',
  'config.js',
  ...[...document.querySelectorAll('link[rel=modulepreload]')]
    .map((l) => l.href)
    .filter((u) => u.startsWith(location.origin)),
];
// when the live version was deployed, or 0 if we can't tell
async function latest() {
  if (!here) {
    return 0;
  }
  try {
    const r = await fetch('game.js?' + Date.now(), {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    return (r.ok && Date.parse(r.headers.get('last-modified'))) || 0;
  } catch {
    return 0;
  }
}
// cache: 'reload' also replaces the browser's saved copy
async function fetchAll(stamp) {
  await Promise.all(files().map((f) => fetch(f, { cache: 'reload' }).then((r) => r.arrayBuffer())));
  // before reloading, so it can never go round in circles
  if (stamp) {
    store.set(KEY, stamp);
  }
  location.reload();
}
const asked = latest(); // while everything else loads, so nobody waits for it

// True if a newer version is on its way in and the page is about to reload
export async function updating(stamp = asked) {
  const now = await stamp;
  const had = store.get(KEY);
  if (!now) {
    return false;
  }
  // The first time, there's nothing to compare with. If any file came out of the browser's cache, it could be
  // an old one.
  const cached = performance
    .getEntriesByType('resource')
    .some((r) => r.name.startsWith(location.origin) && r.name.endsWith('.js') && !r.transferSize);
  if (had ? now <= had : !cached) {
    if (!had) {
      store.set(KEY, now);
    }
    showVersion();
    return false;
  }
  go.disabled = true;
  window.loading.again('Getting the new version');
  try {
    await fetchAll(now);
    return true;
  } catch {
    go.disabled = false;
    window.loading.done();
    return false;
  }
}
function showVersion() {
  const t = store.get(KEY);
  $('version').textContent = t
    ? 'Version from ' +
      new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : 'Game version';
}
showVersion();

$('update').onclick = async () => {
  const b = $('update');
  b.disabled = true;
  b.textContent = 'Updating';
  try {
    await fetchAll(await latest());
  } catch {
    b.textContent = 'No connection';
    setTimeout(() => {
      b.textContent = 'Get latest';
      b.disabled = false;
    }, 2000);
  }
};
// Phones keep pages open for days, so look again whenever you come back to the front page. Never in a match
// or a lobby.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !app.playing && !app.net && !$('home').hidden && !go.disabled) {
    updating(latest());
  }
});
