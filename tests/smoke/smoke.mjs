#!/usr/bin/env node
// Headless smoke test for the built game.
//
//   python3 tools/build.py && (cd tests/smoke && npm ci && npx playwright install chromium && node smoke.mjs)
//
// Serves dist/ with the production security headers, opens the game in headless Chromium, and fails if:
//   - the page throws, logs a console error, or a same-origin request fails (CSP violations count: they log errors),
//   - the #debug hook (core/54-debug.js) never appears,
//   - Free play cannot be started from the mode picker, or the game draws nothing once it runs,
//   - the hero does not move while W is held.
// It also records load timings, frame time and per-frame draw calls / triangles into smoke-result.json.
// Frame numbers are recorded, not gated: CI has no GPU (Chromium falls back to SwiftShader, a CPU renderer),
// so they track relative change between commits, not what a player sees.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const DIST = path.resolve(arg('dist', path.join(root, 'dist')));
const OUT = path.resolve(arg('out', path.join(here, 'out')));
const FRAMES = +arg('frames', 40);          // frames sampled after warm-up
const BOOT_TIMEOUT = +arg('boot-timeout', 90000);

// ---------- Static server with the production headers ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const prodHeaders = JSON.parse(fs.readFileSync(path.join(root, 'deploy', 'headers.json'), 'utf8'));
// HSTS and upgrade-insecure-requests only make sense over HTTPS; everything else is served as in production.
delete prodHeaders['Strict-Transport-Security'];
prodHeaders['Content-Security-Policy'] = prodHeaders['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(DIST, url.endsWith('/') ? url + 'index.html' : url);
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, prodHeaders); return res.end('not found');
    }
    res.writeHead(200, { ...prodHeaders, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

// ---------- Instrumentation injected before the game's own scripts ----------
// Counts WebGL draw calls and triangles, and the time spent inside requestAnimationFrame callbacks.
function instrument() {
  const mm = window.__mmSmoke = { draws: 0, tris: 0, cbMs: 0 };
  const TRIANGLES = 4;
  const wrap = (proto, name, countArg, instArg) => {
    const orig = proto[name]; if (!orig) return;
    proto[name] = function (...a) {
      mm.draws++;
      if (a[0] === TRIANGLES) mm.tris += (a[countArg] / 3) * (instArg != null ? a[instArg] : 1);
      return orig.apply(this, a);
    };
  };
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    wrap(C.prototype, 'drawArrays', 2); wrap(C.prototype, 'drawElements', 1);
    wrap(C.prototype, 'drawArraysInstanced', 2, 3); wrap(C.prototype, 'drawElementsInstanced', 1, 4);
  }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => { const s = performance.now(); try { cb(t); } finally { mm.cbMs += performance.now() - s; } });
}

const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1) : null; };

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error(`no ${DIST}/index.html: run python3 tools/build.py first`);
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const errors = [], warnings = [];
  const fail = msg => errors.push(msg);

  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(instrument);
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  page.on('console', m => {
    const text = m.text();
    if (m.type() === 'error') fail(`console error: ${text}`);
    else if (m.type() === 'warning' && !/GL Driver Message|GPU stall due to ReadPixels/.test(text)) warnings.push(text);
  });
  page.on('requestfailed', r => { if (r.url().startsWith(base)) fail(`request failed: ${r.url()} (${r.failure()?.errorText})`); });
  page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) fail(`HTTP ${r.status()}: ${r.url()}`); });

  const result = { ok: false, when: new Date().toISOString(), commit: process.env.GITHUB_SHA || null };
  try {
    const t0 = Date.now();
    await page.goto(`${base}/#debug`, { waitUntil: 'load', timeout: BOOT_TIMEOUT });
    await page.waitForFunction(() => window.MM_DEBUG && window.MM_DEBUG.G, null, { timeout: BOOT_TIMEOUT });
    const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd }; });
    result.load = { domContentLoadedMs: Math.round(nav.dcl), loadMs: Math.round(nav.load), debugReadyMs: Date.now() - t0 };
    result.renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });

    // Mode picker (core/55-save.js): pick Free play, which skips the story intro
    if (await page.evaluate(() => MM_DEBUG.G.menu)) {
      await page.keyboard.press('2');
      await page.waitForFunction(() => !MM_DEBUG.G.menu, null, { timeout: 15000 }).catch(() => fail('Free play did not start from the mode picker'));
    }
    result.state = await page.evaluate(() => ({ mode: MM_DEBUG.G.mode, state: MM_DEBUG.G.state, world: MM_DEBUG.G.world }));

    // Warm up (shader compiles, model decodes), then sample frames
    await page.waitForTimeout(3000);
    const samples = await page.evaluate(n => new Promise(resolve => {
      const mm = window.__mmSmoke, out = []; let prev = null;
      const tick = t => {
        if (prev) out.push({ dt: t - prev.t, draws: mm.draws - prev.draws, tris: mm.tris - prev.tris, cb: mm.cbMs - prev.cb });
        prev = { t, draws: mm.draws, tris: mm.tris, cb: mm.cbMs };
        if (out.length < n) requestAnimationFrame(tick); else resolve(out);
      };
      requestAnimationFrame(tick);
    }), FRAMES);
    const col = k => samples.map(s => s[k]);
    result.frames = {
      sampled: samples.length,
      intervalMs: { median: pct(col('dt'), 0.5), p95: pct(col('dt'), 0.95) },
      scriptMs: { median: pct(col('cb'), 0.5), p95: pct(col('cb'), 0.95) },
      drawCalls: { median: pct(col('draws'), 0.5), max: Math.max(...col('draws')) },
      triangles: { median: pct(col('tris'), 0.5), max: Math.max(...col('tris')) },
    };
    if (!(result.frames.drawCalls.median > 0)) fail('the game drew nothing once running');
    result.heapMB = await page.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null);

    // Input reaches the hero: hold W and check she moved
    const before = await page.evaluate(() => MM_DEBUG.player.position.toArray());
    await page.keyboard.down('w'); await page.waitForTimeout(2500); await page.keyboard.up('w');
    const after = await page.evaluate(() => MM_DEBUG.player.position.toArray());
    result.moved = +Math.hypot(after[0] - before[0], after[2] - before[2]).toFixed(2);
    if (!(result.moved > 0.05)) fail(`hero did not move while W was held (moved ${result.moved})`);

    await page.screenshot({ path: path.join(OUT, 'smoke.png') });
  } catch (e) {
    fail(`smoke test aborted: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: path.join(OUT, 'smoke.png') }).catch(() => {});
  } finally {
    await browser.close(); server.close();
  }

  result.errors = errors; result.warnings = [...new Set(warnings)].slice(0, 20); result.ok = errors.length === 0;
  fs.writeFileSync(path.join(OUT, 'smoke-result.json'), JSON.stringify(result, null, 2) + '\n');
  report(result);
  process.exit(result.ok ? 0 : 1);
}

function report(r) {
  const f = r.frames || {};
  const rows = [
    ['Result', r.ok ? 'pass' : `FAIL (${r.errors.length} error${r.errors.length === 1 ? '' : 's'})`],
    ['Renderer', r.renderer || '?'],
    ['Load event / debug hook ready', r.load ? `${r.load.loadMs} ms / ${r.load.debugReadyMs} ms` : '?'],
    ['Frame interval median / p95', f.intervalMs ? `${f.intervalMs.median} / ${f.intervalMs.p95} ms` : '?'],
    ['Script time per frame median / p95', f.scriptMs ? `${f.scriptMs.median} / ${f.scriptMs.p95} ms` : '?'],
    ['Draw calls per frame median / max', f.drawCalls ? `${f.drawCalls.median} / ${f.drawCalls.max}` : '?'],
    ['Triangles per frame median / max', f.triangles ? `${Math.round(f.triangles.median).toLocaleString('en')} / ${Math.round(f.triangles.max).toLocaleString('en')}` : '?'],
    ['JS heap', r.heapMB != null ? `${r.heapMB} MB` : '?'],
    ['Hero moved (W held 2.5 s)', r.moved != null ? `${r.moved} units` : '?'],
  ];
  const md = ['## Game smoke test', '', '| | |', '|---|---|', ...rows.map(([k, v]) => `| ${k} | ${v} |`), '',
    ...(r.errors.length ? ['### Errors', '', ...r.errors.map(e => `- ${e.replace(/\n/g, ' ')}`), ''] : []),
    '_Frame numbers come from a CPU renderer (no GPU in CI): compare them between commits, not with real devices._', ''].join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
}

main().catch(e => { console.error(e); process.exit(1); });
