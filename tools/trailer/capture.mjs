// Records the real Glance interface in demo mode (made-up desks, nothing touches real screens)
// as frame sequences, by driving the React app in headless Edge and saving its screencast.
//   node capture.mjs [clip ...]      needs the Vite dev server: cd ui && npm run dev
// Frames go to tools/trailer/capture/<clip>/NNNNN.jpg with times.json (seconds from the start).
import { mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const BASE = process.env.GLANCE_DEV || 'http://localhost:5273';
const EDGE = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Demo pictures use a few purple tones; the trailer has no purple, so swap them for blues and teals
// in the drawn screen pictures and turn the purple photos towards blue. Only in this recording.
const PURPLES = { '#8e8cd8': '#4cc2ff', '#5a4bb0': '#2f7fa8', '#e0a8e8': '#9fd6ea', '#c3a6ff': '#7fb7e6', '#b3a6f0': '#9fd0ea', '#8a4f9e': '#3d6f8f',
  '#4a2f5e': '#1f3f5a', '#402a4f': '#1f3550', '#2b2350': '#16324f', '#2a1f4f': '#143447', '#2a1c3f': '#16324f', '#160f26': '#14161c', '#8f3f63': '#a8703f', '#ee5fb7': '#f7894a' };
function prepare(purples) {
  const enc = window.encodeURIComponent;
  window.encodeURIComponent = s => {
    if (typeof s === 'string' && s.startsWith('<svg')) for (const [a, b] of Object.entries(purples)) s = s.split(a).join(b);
    return enc(s);
  };
  addEventListener('DOMContentLoaded', () => {
    document.documentElement.style.zoom = '1.5';
    const css = document.createElement('style');
    css.textContent = `img[src*="gaming-"] { filter: hue-rotate(-75deg) saturate(.85); }
      #fakecursor { position: fixed; left: 0; top: 0; width: 22px; height: 28px; z-index: 99999; pointer-events: none; }
      #fakecursor.touch { width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; background: rgb(255 255 255 / 40%); border: 2px solid #fff; }`;
    document.head.appendChild(css);
    const c = document.createElement('div');
    c.id = 'fakecursor';
    if (!location.href.startsWith('file:')) c.innerHTML = '<svg viewBox="0 0 18 22" width="22" height="28"><path d="M2 1.5v16.2l4.3-3.9 2.9 6.6 2.6-1.1-2.9-6.5h5.9z" fill="#fff" stroke="#000" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    else c.className = 'touch';
    c.style.transform = 'translate(-100px,-100px)';
    document.body.appendChild(c);
    addEventListener('mousemove', e => { c.style.transform = `translate(${e.clientX - 2}px,${e.clientY - 2}px)`; }, true);
  });
}

async function glide(page, from, to, ms = 700) {
  const steps = Math.max(2, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps, e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    await page.mouse.move(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e);
    await sleep(16);
  }
  return to;
}
const centre = async (page, sel, text, last) => page.evaluate((sel, text, last) => {
  const all = [...document.querySelectorAll(sel)].filter(e => !text || e.textContent.includes(text));
  const el = last ? all.at(-1) : all[0];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const z = window.__z ?? (window.__z = (document.documentElement.getBoundingClientRect().width / document.documentElement.clientWidth) || 1);
  return [r.left + r.width / 2, r.top + r.height / 2];
}, sel, text, !!last);
async function click(page, at, sel, text, ms, last) {
  const to = await centre(page, sel, text, last);
  if (!to) throw new Error(`nothing matches ${sel} ${text ?? ''}`);
  at = await glide(page, at, to, ms);
  await sleep(150);
  await page.mouse.down(); await sleep(90); await page.mouse.up();
  return at;
}

// The phone page is served by the app itself (ui/src-tauri/src/remote.html). As in
// docs/take-screenshots.sh it is opened from a file with a made-up PC answering.
async function phonePage() {
  const state = {
    scenes: [['Everyday', true], ['Focus'], ['Couch'], ['Film night'], ['All three']].map(([name, active], i) => ({ id: String(i), name, active: !!active })),
    displays: [
      { id: 'main', name: 'Main monitor', tint: '#4cc2ff', presence: 'here', input: '0F', inputs: [{ code: '0F', label: 'DisplayPort', machine: 'This PC' }, { code: '11', label: 'HDMI', machine: 'Work laptop' }] },
      { id: 'side', name: 'Side monitor', tint: '#6ccb5f', presence: 'here', input: '0F', inputs: [{ code: '0F', label: 'DisplayPort', machine: 'This PC' }, { code: '1B', label: 'USB-C', machine: 'Work laptop' }] },
      { id: 'tv', name: 'Living room TV', tint: '#f7894a', presence: 'here' },
    ],
  };
  // a tap makes the tapped scene the active one, as the PC would
  const fake = `<script>window.fetch = async (url, o) => { const b = o && o.body ? JSON.parse(o.body) : null; const s = ${JSON.stringify(state)}; if (b && b.scene != null) window.__on = b.scene; if (window.__on) s.scenes.forEach(x => x.active = x.id === window.__on); return { ok: true, status: 200, json: async () => s }; };</script>`;
  const page = (await readFile(join(root, 'ui', 'src-tauri', 'src', 'remote.html'), 'utf8')).replace('<script>', fake + '<script>');
  const file = join(tmpdir(), 'glance-trailer-phone.html');
  await writeFile(file, page);
  return pathToFileURL(file).href;
}

const CLIPS = {
  // The tray menu over a pretend desktop: hover down the scenes, then pick Couch.
  tray: { q: 'demo=home&popup=menu', run: async p => {
    let at = [640, 200];
    for (const name of ['Everyday', 'Focus']) { at = await glide(p, at, await centre(p, 'button', name), 600); await sleep(450); }
    at = await click(p, at, 'button', 'Couch', 600);
    await sleep(1500);
  } },
  // Pick Couch in the main window and make it live: monitors off, TV on.
  switch: { q: 'demo=home', run: async p => {
    let at = await glide(p, [900, 600], [700, 560], 300);
    await sleep(400);
    at = await click(p, at, '.side button.scene', 'Couch', 900);
    await sleep(900);
    at = await click(p, at, 'button.primary', '', 800);
    await sleep(2200);
  } },
  // A monitor's own page: send it to the work laptop; the HDMI switch note sits below.
  send: { q: 'demo=home&page=main', run: async p => {
    await p.evaluate(() => { const s = [...document.querySelectorAll('h1,h2,h3,h4,div,span')].find(e => e.textContent.trim() === 'Sharing'); s?.scrollIntoView({ block: 'start' }); });
    await sleep(500);
    let at = await glide(p, [1100, 700], [900, 600], 300);
    const row = await p.evaluate(() => {
      const em = [...document.querySelectorAll('em')].find(e => e.textContent === 'Switch' && e.parentElement.textContent.includes('Work laptop'));
      const r = em.parentElement.getBoundingClientRect(); return [r.left + r.width * .5, r.top + r.height / 2];
    });
    at = await glide(p, at, row, 1000); await sleep(150); await p.mouse.down(); await sleep(90); await p.mouse.up();
    await sleep(2500);
    at = await glide(p, at, (await centre(p, 'div,p', 'HDMI switch', true)) ?? at, 900);
    await sleep(2500);
  } },
  // Computers and cables, then what Couch uses.
  cables: { q: 'demo=home&view=wiring', run: async p => {
    let at = await glide(p, [200, 700], [420, 300], 900);
    await sleep(700);
    at = await glide(p, at, [900, 420], 1200);
    await sleep(2500);
  } },
  // The TV desk: pick Couch, select the TV.
  tv: { q: 'demo=tv&scene=desk', run: async p => {
    let at = await glide(p, [900, 650], [700, 600], 300);
    await sleep(300);
    at = await click(p, at, '.side button.scene', 'Couch', 800);
    await sleep(700);
    at = await click(p, at, '.stage .mon', 'Living room TV', 700);
    await sleep(2200);
  } },
  // The phone page: tap Couch.
  phone: { url: phonePage, size: [430, 860], run: async p => {
    let at = await glide(p, [330, 760], [300, 600], 300);
    await sleep(400);
    at = await click(p, at, 'button', 'Couch', 800);
    await sleep(2200);
  } },
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CLIPS);
const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files'] });
try {
  for (const name of names) {
    const clip = CLIPS[name];
    const [w, h] = clip.size ?? [1280, 800];
    const page = await browser.newPage();
    await page.setViewport({ width: Math.round(w * 1.5), height: Math.round(h * 1.5), deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(prepare, PURPLES);
    // A few scene photos are purple or pink: show other photos from the same set in their place.
    const SWAP = { 'gaming-1': 'work-3', 'gaming-2': 'work-3', 'gaming-3': 'couch-1', 'work-1': 'work-3', 'film-3': 'film-1' };
    await page.setRequestInterception(true);
    page.on('request', r => {
      const m = /\/art\/([a-z]+-\d)\.jpg/.exec(r.url());
      if (m && SWAP[m[1]]) r.continue({ url: r.url().replace(m[1], SWAP[m[1]]) });
      else r.continue();
    });
    page.on('pageerror', e => console.error(`  [${name}] ${e.message}`));
    await page.goto(clip.url ? await clip.url() : `${BASE}/?theme=dark&frame=0&${clip.q}`, { waitUntil: 'networkidle0' });
    await sleep(1800);
    await page.mouse.move(-50, -50);
    const dir = join(here, 'capture', name);
    await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
    const cdp = await page.createCDPSession();
    const times = []; const writes = []; let t0 = null;
    cdp.on('Page.screencastFrame', f => {
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      const ts = f.metadata.timestamp; if (t0 === null) t0 = ts;
      writes.push(writeFile(join(dir, `${String(times.length).padStart(5, '0')}.jpg`), Buffer.from(f.data, 'base64')));
      times.push(+(ts - t0).toFixed(3));
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: w * 1.5, maxHeight: h * 1.5, everyNthFrame: 1 });
    await sleep(400);
    await clip.run(page);
    await sleep(200);
    await cdp.send('Page.stopScreencast');
    await Promise.all(writes);
    await writeFile(join(dir, 'times.json'), JSON.stringify(times));
    console.log(`${name}: ${times.length} frames over ${times.at(-1)} s`);
    await page.close();
  }
} finally { await browser.close(); }
