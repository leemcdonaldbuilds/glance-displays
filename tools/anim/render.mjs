// Renders the animations in site/anim to files:
//   docs/img/anim/<name>.gif          for the README (720 px wide, 12.5 frames a second)
//   docs/img/anim/<name>.webp         animated WebP, sharper and smaller than the GIF
//   docs/img/anim/<name>-poster.png   one still frame
//   site/img/anim/<name>.webp and <name>-poster.webp   the same, for the site
//
//   node tools/anim/render.mjs              every scene
//   node tools/anim/render.mjs tray keep    only these
//   node tools/anim/render.mjs --frames     stop after the frames (target/anim-frames/<name>/)
//
// It serves site/ on a local port with the same Content-Security-Policy as netlify.toml,
// opens each scene in the Edge that is already installed, steps time with seek(t) and
// takes one screenshot a frame. tools/anim/assemble.py (Python with Pillow) then builds
// the GIF, the WebP and the poster.
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const site = join(root, 'site');
const framesRoot = join(root, 'target', 'anim-frames');

// name: the second shown in the poster
const SCENES = { tray: 2.4, keep: 0.9, map: 2.1, cables: 5.4, input: 1.4, suggestion: 2.2, phone: 1.5, devices: 3.25, together: 3.6 };
const FPS = 25;   // frames captured a second; the GIF uses every second one (GIF timing is in hundredths of a second, and 80 ms is exact)
const SCALE = 2;  // 1440 x 900 screenshots of a 720 x 450 stage

const EDGE = process.env.EDGE_PATH || [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/microsoft-edge', '/usr/bin/chromium', '/usr/bin/google-chrome'
].find(existsSync);

const args = process.argv.slice(2);
const framesOnly = args.includes('--frames');
const names = args.filter(a => !a.startsWith('--'));
const todo = names.length ? names : Object.keys(SCENES);
for (const name of todo) if (!(name in SCENES)) { console.error(`No scene called ${name}. There are: ${Object.keys(SCENES).join(', ')}`); process.exit(1); }
if (!EDGE) { console.error('Edge was not found. Set EDGE_PATH to a Chromium-based browser.'); process.exit(1); }

// The policy the real site sends, so a scene that breaks it fails here and not after a deploy.
const csp = /Content-Security-Policy = "([^"]+)"/.exec(readFileSync(join(root, 'netlify.toml'), 'utf8'))?.[1] ?? '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '');
  const file = join(site, path || 'index.html');
  if (!file.startsWith(site)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Security-Policy': csp.replace('; upgrade-insecure-requests', '') });
    res.end(body);
  } catch { res.writeHead(404).end('Not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none'] });
const jobs = [];
let problems = 0;
try {
  for (const name of todo) {
    const page = await browser.newPage();
    await page.setViewport({ width: 720, height: 450, deviceScaleFactor: SCALE });
    page.on('console', m => { if (m.type() === 'error') { problems++; console.error(`  [${name}] ${m.text()}`); } });
    page.on('pageerror', e => { problems++; console.error(`  [${name}] ${e.message}`); });
    await page.goto(`${base}/anim/${name}.html?t=0`, { waitUntil: 'load' });
    await page.waitForSelector('html[data-ga-ready]');
    const duration = await page.evaluate(() => window.GlanceAnim.players[0].duration);
    const count = Math.round(duration * FPS);
    const dir = join(framesRoot, name);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    for (let i = 0; i < count; i++) {
      await page.evaluate(t => window.GlanceAnim.players[0].seek(t), i / FPS);
      await page.screenshot({ path: join(dir, `${String(i).padStart(4, '0')}.png`) });
    }
    await page.close();
    console.log(`${name}: ${count} frames, ${duration} s`);
    jobs.push({ name, dir, fps: FPS, poster: Math.round(SCENES[name] * FPS) });
  }
} finally {
  await browser.close();
  server.close();
}
if (problems) { console.error(`${problems} page error(s). Nothing was assembled.`); process.exit(1); }
if (framesOnly) process.exit(0);

for (const job of jobs) {
  const run = spawnSync(process.env.PYTHON || 'python', [join(here, 'assemble.py'), job.name, job.dir, String(job.fps), String(job.poster), root], { stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status ?? 1);
}
