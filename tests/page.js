// Opens the real page in headless Chrome or Edge, for the browser and stress tests. Needs the internet,
// because the libraries load from a CDN. Set CHROME_PATH if your browser is somewhere unusual.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const env = process.env;
const browser = [
  env.CHROME_PATH,
  ...[env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((d) => [
      join(d, 'Google/Chrome/Application/chrome.exe'),
      join(d, 'Microsoft/Edge/Application/msedge.exe'),
    ]),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((p) => p && existsSync(p));
assert(browser, 'no Chrome or Edge found: set CHROME_PATH');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

// shots: a folder for screenshots. Always call close(). site: set stamp to make the server date and cache
// files the way GitHub Pages does, and v to change what game.js says it is.
export async function openPage(shots) {
  const site = { stamp: 0, v: 0 };
  const server = createServer(async (req, res) => {
    const path = normalize(
      join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html')),
    );
    if (!path.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const data = await readFile(path);
      res
        .writeHead(200, {
          'content-type': TYPES[extname(path)] || 'application/octet-stream',
          ...(site.stamp
            ? { 'last-modified': new Date(site.stamp).toUTCString(), 'cache-control': 'max-age=600' }
            : {}),
        })
        .end(site.stamp && path.endsWith('game.js') ? data + `\nwindow.__v = ${site.v};` : data);
    } catch {
      res.writeHead(path.endsWith('favicon.ico') ? 204 : 404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;

  const profile = mkdtempSync(join(tmpdir(), 'soccer-test-'));
  const chrome = spawn(
    browser,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--mute-audio',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--window-size=900,600',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const closed = new Promise((r) => chrome.once('exit', r));
  let ws;
  const problems = [];
  const close = async () => {
    ws?.close();
    chrome.kill();
    await Promise.race([closed, wait(5000)]);
    server.close();
    server.closeAllConnections();
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      /* the browser may still hold a file; it is in the temp folder */
    }
  };
  try {
    const port = await new Promise((resolve, reject) => {
      let text = '';
      const t = setTimeout(() => reject(Error('the browser did not start: ' + text)), 15000);
      chrome.stderr.on('data', (d) => {
        text += d;
        const m = text.match(/ws:\/\/127\.0\.0\.1:(\d+)/);
        if (m) {
          clearTimeout(t);
          resolve(m[1]);
        }
      });
    });
    const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r, x) => {
      ws.onopen = r;
      ws.onerror = x;
    });
    let id = 0;
    const calls = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) {
        calls.get(m.id)(m);
        calls.delete(m.id);
      }
      if (m.method === 'Runtime.exceptionThrown') {
        problems.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        problems.push('console: ' + m.params.args.map((a) => a.description || a.value).join(' '));
      }
      if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
        problems.push(`${m.params.response.status} ${m.params.response.url}`);
      }
    };
    const cdp = (method, params = {}) =>
      new Promise((r, x) => {
        calls.set(++id, (m) => (m.error ? x(Error(m.error.message)) : r(m.result)));
        ws.send(JSON.stringify({ id, method, params }));
      });
    const run = async (code) => {
      const r = await cdp('Runtime.evaluate', {
        expression: `(async()=>{${code}})()`,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails) {
        throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      }
      return r.result.value;
    };
    const until = async (code, what) => {
      for (let i = 0; i < 150; i++) {
        if (await run(`return !!(${code})`)) {
          return;
        }
        await wait(100);
      }
      throw Error(`timed out waiting for ${what}. Page errors: ${problems.join('\n') || 'none'}`);
    };
    const click = (sel) => run(`document.querySelector('${sel}').click()`);
    const shot = async (name) => {
      if (shots) {
        writeFileSync(
          join(shots, name + '.png'),
          Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'),
        );
      }
    };
    const key = (type, code) =>
      run(`document.body.dispatchEvent(new KeyboardEvent('${type}',{code:'${code}',bubbles:true}))`);
    const phone = (on) =>
      on
        ? cdp('Emulation.setDeviceMetricsOverride', {
            width: 390,
            height: 780,
            deviceScaleFactor: 1,
            mobile: true,
          })
        : cdp('Emulation.clearDeviceMetricsOverride');
    const ready = () => until(`window.__game && !document.querySelector('#go').disabled`, 'the game to load');
    await Promise.all(['Runtime', 'Page', 'Network'].map((d) => cdp(d + '.enable')));
    return { url, cdp, run, until, click, shot, key, phone, ready, problems, close, site };
  } catch (e) {
    await close();
    throw e;
  }
}
