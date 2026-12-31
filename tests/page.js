// Opens the real page in headless Chrome or Edge, for the browser and stress tests and the readme's pictures.
// Needs the internet, because the libraries load from a CDN. Set CHROME_PATH if your browser is somewhere
// unusual.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The graphics card draws the page, which takes a tenth of the processor time that drawing without one does.
// Without one we know how to ask for, or with SOFTWARE=1, the processor draws it. That's slow enough that only
// one page can run at a time
const GRAPHICS = { win32: 'd3d11', darwin: 'metal' }[process.platform];
export const DRAWS_IN_SOFTWARE = !!process.env.SOFTWARE || !GRAPHICS;

// shotsFolder: where to put screenshots, if you want them. Always call close()
export async function openPage(shotsFolder) {
  const site = { stamp: 0, version: 0 };
  const server = await serve(site);
  const browser = startBrowser();
  const problems = []; // everything the page has complained about
  let connection;

  async function close() {
    // Asked nicely, it closes everything it started and lets go of its files. That cuts us off, so no answer
    connection?.cdp('Browser.close').catch(() => {});
    await browser.close();
    connection?.close();
    server.close();
    server.closeAllConnections();
  }
  try {
    connection = await connect(await browser.findPage(), problems);
    const url = `http://127.0.0.1:${server.address().port}/`;
    return { url, site, problems, close, ...createControls({ url, shotsFolder, problems, ...connection }) };
  } catch (error) {
    await close();
    throw error;
  }
}

// ---------- What a test can do with the page ----------
function createControls({ url, shotsFolder, problems, cdp }) {
  // Runs code in the page and returns the result. Either a function, which can't use anything from outside it
  // except the arguments you pass, or the inside of one as text
  async function run(code, ...args) {
    const isFunction = typeof code === 'function';
    const given = args.map((arg) => JSON.stringify(arg)).join();
    const { result, exceptionDetails } = await cdp('Runtime.evaluate', {
      expression: isFunction ? `(${code})(${given})` : `(async()=>{${code}})()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw Error(exceptionDetails.exception?.description || exceptionDetails.text);
    }
    return result.value;
  }

  // Waits up to 15 seconds for something to be true. what: for the message if it never is
  async function until(condition, what, ...args) {
    const code = typeof condition === 'function' ? condition : `return !!(${condition})`;
    const giveUp = performance.now() + 15000;
    while (performance.now() < giveUp) {
      if (await run(code, ...args)) {
        return;
      }
      await wait(30);
    }
    throw Error(`timed out waiting for ${what}. Page errors: ${problems.join('\n') || 'none'}`);
  }

  // ---------- Getting there ----------
  const ready = () => until(`window.__game && !document.querySelector('#go').disabled`, 'the game to load');
  // A page with something after the ? is a different one, so there's no mistaking the old page for it
  async function reload(search) {
    await cdp('Page.navigate', { url: url + search });
    await until((wanted) => location.search === wanted && !!window.__game, 'the page to reload', search);
    await ready();
  }
  // As someone sees it on their first visit
  async function open() {
    await resetSize();
    await cdp('Storage.clearDataForOrigin', { origin: url.slice(0, -1), storageTypes: 'local_storage' });
    await cdp('Page.navigate', { url });
    await ready();
    await wait(300);
  }

  // ---------- Looking ----------
  const text = (selector) => run((wanted) => document.querySelector(wanted).textContent, selector);
  const isHidden = (selector) => run((wanted) => document.querySelector(wanted).hidden, selector);
  const hasClass = (selector, name) =>
    run((wanted, className) => document.querySelector(wanted).classList.contains(className), selector, name);
  // Buttons whose words stick out, by what they say
  const buttonsTooSmall = (page) =>
    run((selector) => {
      const buttons = [...document.querySelectorAll(selector + ' button')];
      const tooSmall = buttons.filter(
        (button) => button.offsetWidth && button.scrollWidth > button.clientWidth,
      );
      return tooSmall.map((button) => button.textContent);
    }, page);
  async function shot(name) {
    if (shotsFolder) {
      const { data } = await cdp('Page.captureScreenshot');
      writeFileSync(join(shotsFolder, name + '.png'), Buffer.from(data, 'base64'));
    }
  }
  const resize = (width, height) =>
    cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
  const resetSize = () => cdp('Emulation.clearDeviceMetricsOverride');

  // ---------- Pressing ----------
  const click = (selector) => run((wanted) => document.querySelector(wanted).click(), selector);
  async function clickAll(...selectors) {
    for (const selector of selectors) {
      await click(selector);
    }
  }
  const key = (type, code) =>
    run(
      (eventType, eventCode) =>
        document.body.dispatchEvent(new KeyboardEvent(eventType, { code: eventCode, bubbles: true })),
      type,
      code,
    );
  // A thumb on something, all in one go so the timing is right. steps: ['down', x, y], ['move', x, y],
  // ['up', x, y], ['slide', x, y, ms] to move there smoothly, ['wait', ms]. finger: which thumb it is
  const touch = (selector, steps, finger = 9) => run(sendTouches, selector, steps, finger);

  return {
    cdp,
    run,
    until,
    ready,
    reload,
    open,
    text,
    isHidden,
    hasClass,
    buttonsTooSmall,
    shot,
    resize,
    resetSize,
    click,
    clickAll,
    key,
    touch,
  };
}

// Runs in the page
async function sendTouches(selector, steps, pointerId) {
  const element = document.querySelector(selector);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let at = { x: 0, y: 0 };
  function send(type, x, y) {
    at = { x, y };
    const place = { clientX: x, clientY: y };
    element.dispatchEvent(
      new PointerEvent(type, { pointerId, pointerType: 'touch', bubbles: true, ...place }),
    );
  }
  async function slide(x, y, ms) {
    const from = at;
    const began = performance.now();
    let share = 0;
    while (share < 1) {
      await pause(8);
      share = Math.min(1, (performance.now() - began) / ms);
      send('pointermove', from.x + (x - from.x) * share, from.y + (y - from.y) * share);
    }
  }
  for (const [does, ...numbers] of steps) {
    if (does === 'wait') {
      await pause(...numbers);
    } else if (does === 'slide') {
      await slide(...numbers);
    } else {
      send('pointer' + does, ...numbers);
    }
  }
}

// ---------- The website ----------
// site: set stamp to make the server date and cache files the way GitHub Pages does, and version to change what
// game.js says it is
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
async function serve(site) {
  const server = createServer(async (request, response) => {
    const asked = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const path = normalize(join(ROOT, asked.replace(/\/$/, '/index.html')));
    if (!path.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const data = await readFile(path);
      const headers = { 'content-type': TYPES[extname(path)] || 'application/octet-stream' };
      if (site.stamp) {
        headers['last-modified'] = new Date(site.stamp).toUTCString();
        headers['cache-control'] = 'max-age=600';
      }
      const isStamped = site.stamp && path.endsWith('game.js');
      response.writeHead(200, headers);
      response.end(isStamped ? data + `\nwindow.__version = ${site.version};` : data);
    } catch {
      response.writeHead(path.endsWith('favicon.ico') ? 204 : 404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

// ---------- The browser ----------
function findBrowser() {
  const { env } = process;
  const windowsFolders = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
  const places = [
    env.CHROME_PATH,
    ...windowsFolders.flatMap((folder) => [
      join(folder, 'Google/Chrome/Application/chrome.exe'),
      join(folder, 'Microsoft/Edge/Application/msedge.exe'),
    ]),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const found = places.find((path) => path && existsSync(path));
  assert(found, 'no Chrome or Edge found: set CHROME_PATH');
  return found;
}

function startBrowser() {
  const profile = mkdtempSync(join(tmpdir(), 'soccer-test-'));
  const browser = spawn(
    findBrowser(),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      ...(DRAWS_IN_SOFTWARE
        ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        : [`--use-angle=${GRAPHICS}`]),
      '--window-size=900,600',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const closed = new Promise((resolve) => browser.once('exit', resolve));

  // It says which port to talk to it on once it's up
  const findPort = () =>
    new Promise((resolve, reject) => {
      let said = '';
      const giveUp = setTimeout(() => reject(Error('the browser did not start: ' + said)), 15000);
      browser.stderr.on('data', (data) => {
        said += data;
        const port = said.match(/ws:\/\/127\.0\.0\.1:(\d+)/)?.[1];
        if (port) {
          clearTimeout(giveUp);
          resolve(port);
        }
      });
    });
  return {
    async findPage() {
      const response = await fetch(`http://127.0.0.1:${await findPort()}/json`);
      const tabs = await response.json();
      return tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl;
    },
    async close() {
      const isClosed = await Promise.race([closed.then(() => true), wait(3000)]);
      if (!isClosed) {
        browser.kill();
        await Promise.race([closed, wait(3000)]);
      }
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      } catch {
        /* the browser may still hold a file; it is in the temp folder */
      }
    },
  };
}

// cdp(method, params) asks the browser for something, in the Chrome DevTools Protocol
async function connect(address, problems) {
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const waiting = new Map();
  let lastId = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      waiting.get(message.id)(message);
      waiting.delete(message.id);
    } else {
      const problem = findProblem(message);
      if (problem) {
        problems.push(problem);
      }
    }
  };
  const cdp = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      waiting.set(id, ({ error, result }) => (error ? reject(Error(error.message)) : resolve(result)));
      socket.send(JSON.stringify({ id, method, params }));
    });
  await Promise.all(['Runtime', 'Page', 'Network'].map((domain) => cdp(domain + '.enable')));
  return { cdp, close: () => socket.close() };
}

// An error, something logged as one, or a file that isn't there
function findProblem({ method, params }) {
  if (method === 'Runtime.exceptionThrown') {
    const { exception, text } = params.exceptionDetails;
    return exception?.description || text;
  }
  if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
    return 'console: ' + params.args.map((arg) => arg.description || arg.value).join(' ');
  }
  if (method === 'Network.responseReceived' && params.response.status >= 400) {
    return `${params.response.status} ${params.response.url}`;
  }
  return null;
}
