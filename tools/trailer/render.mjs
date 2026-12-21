// Renders trailer frames with headless Edge, one screenshot a frame, time stepped with seekTrailer(t).
//   node render.mjs --cut main --w 1920 --h 1080 --fps 30 --out <dir>
//   node render.mjs --cut main --still 12.5 --out still.png      one frame
// Serves site/ (anim scenes, images), docs/img and this folder on a local port.
import { createServer } from 'node:http';
import { readFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const opt = { cut: 'main', w: '1920', h: '1080', fps: '30', out: join(root, 'target', 'trailer-frames') };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1];
const W = +opt.w, H = +opt.h, FPS = +opt.fps;

const EDGE = process.env.EDGE_PATH || ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json' };
function pick(path) {
  if (path.startsWith('anim/') || path.startsWith('img/')) return [join(root, 'site'), path];
  if (path.startsWith('docs/img/')) return [join(root, 'docs', 'img'), path.slice(9)];
  return [here, path];
}
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/\\/g, '/').replace(/^\/+/, '');
  const [base, rel] = pick(path || 'trailer.html');
  const file = join(base, rel);
  if (!file.startsWith(base)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404).end('Not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/trailer.html?cut=${opt.cut}&w=${W}&h=${H}&nocap=${opt.nocap ?? 0}`;

const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none'] });
let problems = 0;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error') { problems++; console.error(m.text()); } });
  page.on('pageerror', e => { problems++; console.error(e.message); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.trailerReady === true);
  await page.evaluate(() => document.fonts.ready);
  const clip = { x: 0, y: 0, width: W, height: H };
  if (opt.still) {
    for (const s of opt.still.split(',')) {
      await page.evaluate(t => window.seekTrailer(t), +s);
      const out = opt.still.includes(',') ? opt.out.replace(/\.png$/, `-${s}.png`) : opt.out;
      await page.screenshot({ path: out, clip });
    }
  } else {
    const duration = await page.evaluate(() => window.trailerDuration);
    const count = Math.round(duration * FPS);
    await rm(opt.out, { recursive: true, force: true });
    await mkdir(opt.out, { recursive: true });
    for (let i = 0; i < count; i++) {
      await page.evaluate(t => window.seekTrailer(t), i / FPS);
      await page.screenshot({ path: join(opt.out, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 93, clip });
      if (i % 150 === 0) console.log(`${opt.cut} ${W}x${H}: ${i}/${count}`);
    }
    console.log(`${count} frames, ${duration} s`);
  }
} finally { await browser.close(); server.close(); }
if (problems) { console.error(`${problems} page error(s)`); process.exit(1); }
