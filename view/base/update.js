// Getting new versions onto phones. GitHub Pages lets browsers keep each file for ten minutes, so after a
// push a refresh can show the old game, or a mix of old and new files. It also stamps every file with the
// time of the deploy, so we compare that with the last one we loaded, and if it's newer, download our own
// files again and reload.
import { $, app, go, store } from './setup.js';

const KEY = 'fcs-build'; // where we remember which version we loaded
const inArtifact = !!window.claude; // there, updates are handled for us
const isOurs = (address) => address.startsWith(location.origin);

function ourFiles() {
  const links = document.querySelectorAll('link[rel=modulepreload], link[rel=stylesheet]');
  const linked = [...links].map((link) => link.href);
  return [location.pathname, 'game.js', 'p2p.js', 'config.js', ...linked.filter(isOurs)];
}

// When the live version was deployed, or 0 if we can't tell
async function latest() {
  if (inArtifact) {
    return 0;
  }
  try {
    const answer = await fetch('game.js?' + Date.now(), {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    return (answer.ok && Date.parse(answer.headers.get('last-modified'))) || 0;
  } catch {
    return 0;
  }
}
const asked = latest(); // while everything else loads, so nobody waits for it

async function fetchAndReload(version) {
  const download = async (file) => {
    // 'reload' also replaces the browser's saved copy
    const answer = await fetch(file, { cache: 'reload' });
    return answer.arrayBuffer();
  };
  await Promise.all(ourFiles().map(download));
  // Before reloading, so it can never go round in circles
  if (version) {
    store.set(KEY, version);
  }
  location.reload();
}

// True if a newer version is on its way in and the page is about to reload
export async function updating(asking = asked) {
  const live = await asking;
  const ours = store.get(KEY);
  if (!live) {
    return false;
  }
  // The first time, there's nothing to compare with. If any file came out of the browser's cache, it could be
  // an old one.
  const upToDate = ours ? live <= ours : !anyFromCache();
  if (upToDate) {
    if (!ours) {
      store.set(KEY, live);
    }
    showVersion();
    return false;
  }
  go.disabled = true;
  window.loading.again('Getting the new version');
  try {
    await fetchAndReload(live);
    return true;
  } catch {
    go.disabled = false;
    window.loading.done();
    return false;
  }
}

function anyFromCache() {
  const files = performance.getEntriesByType('resource');
  return files.some((file) => isOurs(file.name) && /\.(js|css)$/.test(file.name) && !file.transferSize);
}

// ---------- In the dev menu ----------
function showVersion() {
  const version = store.get(KEY);
  if (!version) {
    $('version').textContent = 'Game version';
    return;
  }
  const format = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  $('version').textContent = 'Version from ' + new Date(version).toLocaleString([], format);
}
showVersion();

$('update').onclick = async () => {
  const button = $('update');
  button.disabled = true;
  button.textContent = 'Updating';
  try {
    await fetchAndReload(await latest());
  } catch {
    button.textContent = 'No connection';
    setTimeout(() => {
      button.textContent = 'Get latest';
      button.disabled = false;
    }, 2000);
  }
};

// Phones keep pages open for days, so look again whenever you come back to the front page. Never in a match
// or a lobby.
document.addEventListener('visibilitychange', () => {
  const onFrontPage = !app.playing && !app.net && !$('home').hidden;
  if (!document.hidden && onFrontPage && !go.disabled) {
    updating(latest());
  }
});
