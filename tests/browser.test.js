// Opens the real page in headless Chrome or Edge: every menu, every effect, aiming, both cameras, and an online lobby.
// Fails on any page error. Needs the internet, because Three.js and Rapier load from a CDN.
// Usage: node tests/browser.test.js [folder for screenshots]. Set CHROME_PATH if your browser is somewhere unusual.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SHOTS = process.argv[2];
const wait = ms => new Promise(r => setTimeout(r, ms));
const env = process.env, browser = [
  env.CHROME_PATH, ...[env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(d => [join(d, 'Google/Chrome/Application/chrome.exe'), join(d, 'Microsoft/Edge/Application/msedge.exe')]),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(p => p && existsSync(p));
assert(browser, 'no Chrome or Edge found: set CHROME_PATH');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html')));
  if (!path.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) { res.writeHead(403).end(); return; }
  try { const data = await readFile(path); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(data); } catch { res.writeHead(path.endsWith('favicon.ico') ? 204 : 404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const profile = mkdtempSync(join(tmpdir(), 'soccer-test-'));
const chrome = spawn(browser, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=900,600', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const closed = new Promise(r => chrome.once('exit', r));
let ws;
const problems = [];

try {
  const port = await new Promise((resolve, reject) => {
    let text = ''; const t = setTimeout(() => reject(Error('the browser did not start: ' + text)), 15000);
    chrome.stderr.on('data', d => { text += d; const m = text.match(/ws:\/\/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
  });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  let id = 0; const calls = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { calls.get(m.id)(m); calls.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('console: ' + m.params.args.map(a => a.description || a.value).join(' '));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) problems.push(`${m.params.response.status} ${m.params.response.url}`);
  };
  const cdp = (method, params = {}) => new Promise((r, x) => { calls.set(++id, m => (m.error ? x(Error(m.error.message)) : r(m.result))); ws.send(JSON.stringify({ id, method, params })); });
  const run = async code => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const until = async (code, what) => { for (let i = 0; i < 150; i++) { if (await run(`return !!(${code})`)) return; await wait(100); } throw Error(`timed out waiting for ${what}. Page errors: ${problems.join('\n') || 'none'}`); };
  const click = sel => run(`document.querySelector('${sel}').click()`);
  const shot = async name => { if (SHOTS) writeFileSync(join(SHOTS, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64')); };
  const key = (type, code) => run(`document.body.dispatchEvent(new KeyboardEvent('${type}',{code:'${code}',bubbles:true}))`);
  const phone = on => (on ? cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 1, mobile: true }) : cdp('Emulation.clearDeviceMetricsOverride'));
  const ready = () => until(`window.__game && !document.querySelector('#go').disabled`, 'the game to load');
  await Promise.all(['Runtime', 'Page', 'Network'].map(d => cdp(d + '.enable')));

  // Menus, then practice with the gun
  await cdp('Page.navigate', { url }); await ready(); await wait(500); await shot('home');
  await click('#menuMoves'); assert(await run(`return !document.querySelector('#moves').hidden && document.querySelectorAll('#list section').length > 4`), 'the help sheet should open'); await shot('help');
  await click('#moves .shut'); await click('#tuneBtn'); assert(await run(`return document.querySelectorAll('#sliders input').length > 4`), 'the sliders should be there'); await click('#freeze'); assert(await run(`return __game.sim.tune.freeze === 1 && document.querySelector('#freeze').textContent === 'On'`), 'bots should freeze'); await shot('tune'); await click('#freeze'); assert(await run(`return !__game.sim.tune.freeze`), 'and unfreeze'); await click('#tune .shut');
  await click('#practice'); await until(`__game.sim.phase === 'play'`, 'kickoff');
  await wait(300); await shot('practice');
  const z = await run(`return __game.sim.players[0].body.translation().z`);
  await key('keydown', 'KeyW'); await wait(700); await key('keyup', 'KeyW');
  assert(await run(`return __game.sim.players[0].body.translation().z`) < z - 0.5, 'W should run up the pitch');
  await wait(300); await key('keydown', 'KeyK'); await until(`!document.querySelector('#scope').hidden`, 'the aiming close-up'); await wait(200); await shot('aim');
  await key('keyup', 'KeyK'); await until(`__game.sim.players[0].state !== 'aim'`, 'the shot');

  // Every effect the sim can ask for, from both cameras
  const EVENTS = [...['haymaker', 'ko', 'trip', 'tackle', 'cannon', 'head', 'body', 'leg', 'goal'].map(kind => ({ type: 'hit', kind, victim: 2, by: 0, dx: 0, dz: -1, power: 9 })), ...['pass', 'shot', 'strike', 'cannon', 'header'].map(kind => ({ type: 'kick', kind, by: 0, c: 0.6, dx: 0, dz: -1 })),
    ...['call', 'item', 'empty', 'windup', 'lunge', 'dive', 'flop', 'sprint', 'skid', 'step', 'roll', 'ole', 'puffed', 'dropball', 'aim', 'ping', 'spark', 'whistle', 'up', 'tell', 'touch', 'drop'].map(type => ({ type, by: 0 })),
    { type: 'pickup', by: 0, item: 'gun' },     { type: 'shot', by: 0, dx: 0, dz: -1 }, ...['miss', 'head'].map(zone => ({ type: 'aimshot', by: 0, zone, dx: 0, dz: -1, tx: 1, ty: 1, tz: 2 })), ...[-1, 0, 1].map(n => ({ type: 'stun', victim: 0, by: 2, dx: 0, dz: 1, n })), { type: 'round', team: 1 }, { type: 'twist', id: 'ice' }, { type: 'goal', team: 0, by: 0 }, { type: 'goal', team: 1, by: 0, own: true }];
  for (const view of ['top', 'side']) {
    for (const e of EVENTS) await run(`__game.sim.events.push(${JSON.stringify({ x: 1, y: 1, z: 2, ...e })}); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
    await wait(250); await shot(view); await run(`document.querySelector('#view').click()`);
  }
  await run(`__game.sim.rounds = [3, 1]; Object.assign(__game.sim.players[0].stats, { floored: 9, kos: 4 }); __game.sim.events.push({type:'over',x:0,y:0,z:0})`); await until(`document.querySelector('#title').textContent === 'You won'`, 'the result screen');
  assert(await run(`return document.querySelector('#home .awards .new')?.textContent.includes('Bandages')`), 'an award should unlock a look'); await shot('awards'); await phone(true); await wait(300); await shot('awards-phone'); await phone(false);
  await click('#looksBtn'); await run(`[...document.querySelectorAll('#lookList button')].find(b => b.textContent.includes('Crown')).click()`); await shot('looks'); await click('#looks .shut');

  // A real match against bots, drawn for a few seconds
  await click('#go'); await until(`__game.sim.phase === 'play'`, 'kickoff'); const tick = await run(`return __game.sim.tick`); await wait(3000); await shot('match');
  assert(await run(`return __game.sim.tick`) > tick + 30, 'the match should keep running');

  // On a phone: a full push jogs, a push past the rim locks into a sprint, easing off lets go
  const touch = (type, x) => run(`document.querySelector('#game').dispatchEvent(new PointerEvent('${type}', { pointerId: 7, pointerType: 'touch', clientX: ${x}, clientY: 400, bubbles: true }))`);
  const speed = async () => { await wait(150); return run(`const i = __game.sim.players[0].input; return Math.hypot(i.x, i.z)`); };
  await until(`__game.sim.phase === 'play'`, 'play'); await touch('pointerdown', 200); await touch('pointermove', 270); const jog = await speed(); assert(jog > 0.6 && jog < 0.75, `a full push should jog, got ${jog}`);
  await run(`__game.sim.players[0].wind = 1; __game.sim.players[0].spent = 0`); await touch('pointermove', 292); assert(await run(`return document.querySelector('#stick').classList.contains('run')`), 'pushing further should lock'); await shot('sprint');
  await touch('pointermove', 250); await wait(50); assert(await run(`return !document.querySelector('#stick').classList.contains('run')`), 'easing off should let go'); await touch('pointerup', 250);

  // Flick with the other thumb to dodge, on the court or on a button, without pressing it. Or tap a key twice.
  const dodged = () => until(`['step', 'roll'].includes(__game.sim.players[0].act?.kind) || __game.sim.players[0].cdDodge > 0`, 'a dodge');
  const fresh = () => run(`await new Promise(r => { const t = setInterval(() => { const p = __game.sim.players[0]; if (__game.sim.phase === 'play' && p.state === 'up' && !p.cdDodge && !p.slow) { clearInterval(t); r(); } }, 5); }); Object.assign(__game.sim.players[0], { wind: 1, spent: 0, limp: 0 })`);
  const other = (sel, moves) => run(`const el = document.querySelector('${sel}'), f = (t, x) => el.dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: x, clientY: 300, bubbles: true })); f('pointerdown', 700); ${moves}`);
  await touch('pointerdown', 200); await touch('pointermove', 250);
  for (const sel of ['#game', '#fire', '#kick']) {
    await fresh(); await run(`window.__pressed = 0; const s = __game.sim, step = window.__step ??= s.step; s.step = () => { const i = s.players[0].input; if (i.fire || i.kick) window.__pressed++; step(); }`);
    await other(sel, `f('pointermove', 712); f('pointermove', 735); f('pointerup', 740)`); await dodged(); assert.equal(await run(`return __pressed`), 0, `flicking on ${sel} should not press it`);
    assert.equal(await run(`return document.querySelector('#stick').style.left !== ''`), true, 'the stick should stay held');
  }
  for (const [name, moves] of [['a quick tap', `f('pointerup', 701)`], ['a hold', `await new Promise(r => setTimeout(r, 150)); f('pointerup', 702)`]]) {
    await fresh(); await run(`window.__pressed = 0`); await other('#fire', moves); await wait(150); assert(await run(`return __pressed > 0 && !__game.sim.players[0].cdDodge`), `${name} should press Fire`);
  }
  await touch('pointerup', 250); await run(`__game.sim.step = window.__step`);
  await fresh(); await run(`for (const t of ['keydown', 'keyup', 'keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code: 'KeyA', bubbles: true }))`); await dodged();

  await fresh(); await run(`const p = __game.sim.players[0]; p.ran = 0.4; for (const t of ['keydown', 'keyup', 'keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code: 'KeyD', bubbles: true })); await new Promise(r => { const t = setInterval(() => { if (p.act?.kind === 'roll' && p.act.t < 0.27) { clearInterval(t); r(); } }, 4); setTimeout(r, 1500); })`); await shot('roll');
  await run(`const s = __game.sim; s.owner = null; s.ball.setTranslation({ x: 0, y: 0.5, z: -15 }, true); s.players[0].body.setTranslation({ x: 0, y: 0.9, z: 14 }, true); s.players[0].wind = 0.4`); await until(`!document.querySelector('#ballArrow').hidden`, 'the arrow'); await shot('arrow');

  // Lose a round, pick a twist, then see every twist at once
  await run(`const s = __game.sim; s.score = [0, 3]; s.first = 0; s.phase = 'goal'; s.timer = 0; s.players[2].hp = 40; s.players[0].hp = 70`); await until(`!document.querySelector('#pick').hidden`, 'the twist cards'); await wait(1200); await shot('pick'); await phone(true); await wait(900); await shot('pick-phone'); await phone(false);
  await click('#choices button:nth-child(2)'); await until(`__game.sim.twists.length === 1 && document.querySelector('#rules').children.length === 1`, 'the twist to stick');
  await run(`const s = __game.sim; s.twists = ['ice', 'ball', 'moon', 'fists', 'armed', 'goals']; s.load(s.save()); s.players[2].hp = 40; s.players[0].hp = 70`); await wait(2200); await shot('twists'); await run(`const { dress } = await import('/view/looks.js'), { chars } = await import('/view/characters.js'); ['bandage', 'cone', 'hackerman', 'halo'].forEach((id, i) => { dress(chars[i], id); }); const s = __game.sim; s.twists = []; s.load(s.save()); s.newMatch(); s.players.forEach((p, i) => { p.human = true; p.item = null; p.face = 0; p.body.setTranslation({ x: i * 1.7 - 2.5, y: 0.9, z: 5 }, true); }); s.remote = true; s.phase = 'goal'`); await wait(300); await shot('hats'); await click('#quit');

  // Editing your saved looks gets you caught
  await run(`const k = 'fcs-looks', s = JSON.parse(localStorage.getItem(k)); s.won.push('halo'); localStorage.setItem(k, JSON.stringify(s))`);
  await cdp('Page.navigate', { url: url + '?edited' }); await until(`location.search === '?edited' && window.__game`, 'the page to reload'); await ready(); assert(await run(`return document.querySelector('#toast').textContent.includes('hackerman')`), 'editing should be noticed'); await wait(400); await shot('hackerman');
  await cdp('Page.navigate', { url: url + '?again' }); await until(`location.search === '?again' && window.__game`, 'the page to reload'); await ready(); assert(!(await run(`return document.querySelector('#toast').textContent.includes('hackerman')`)), 'but only once');

  // Hosting an online match, over a pretend room with nobody else in it
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.claude={use:async()=>({join:async()=>({peers:()=>[{peer:'a',sameTab:true,presence:{}}],onPeers(){},presence:async()=>{},connected:()=>true,leave:async()=>{}})})}` });
  await cdp('Page.navigate', { url: url + '?online' }); await until(`location.search === '?online' && window.__game`, 'the page to reload'); await ready(); await click('#friends'); await click('#make'); await until(`!document.querySelector('#lobby').hidden`, 'the lobby');
  assert(await run(`return document.querySelector('#seats').textContent.includes('(you)')`), 'you should have a seat'); await shot('lobby');
  await click('#startNet'); await until(`__game.net.st === 'play' && __game.sim.phase === 'play'`, 'the online kickoff'); await wait(500); await shot('online');
  await click('#quit'); assert(await run(`return !__game.net && !document.querySelector('#home').hidden`), 'leaving should go home');
  assert.deepEqual(problems, [], 'the page should not report any errors');
  console.log('browser ok: menus, effects, aiming, both cameras, a match and an online lobby');
} finally {
  ws?.close(); chrome.kill(); await Promise.race([closed, wait(5000)]); server.close();
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* the browser may still hold a file; it is in the temp folder */ }
}
