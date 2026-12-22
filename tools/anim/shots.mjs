// Pictures that need a click, or a stand-in for the PC, to take. docs/take-screenshots.sh runs this.
// Everything shown is made up: the interface runs on the demo desk (ui/src/demo.ts), the phone page
// on the answers below, and the QR code holds a dummy link.
//
//   node tools/anim/shots.mjs                every one
//   node tools/anim/shots.mjs phone code     only these
//
// Needs the dev server (npm run dev in ui/) and npm install in tools/anim.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'docs', 'img');
const ui = 'http://localhost:5273/?theme=dark&';
const EDGE = process.env.EDGE_PATH || ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(existsSync);

/* ---- the phone page, as the app would send it ---- */
const src = f => readFileSync(join(root, 'ui', 'src', f), 'utf8');
const block = (text, from) => { const i = text.indexOf(from); return text.slice(i, text.indexOf('\n}', i) + 2) + '\n'; };
const css = src('styles.css');
const page = readFileSync(join(root, 'ui', 'src-tauri', 'src', 'remote.html'), 'utf8').replace(/__PAGE__/g, 'demo')
  .replace('/*COLOURS*/', () => block(css, ':root {') + block(css, ':root[data-theme="light"] {'))
  .replace('{/*ICONS*/}', () => block(src('icons.ts'), 'ICON_PATHS: Record<string, string> = {').split('= ').slice(1).join('= '));
const art = { everyday: 'work-1', focus: 'focus-1', couch: 'gaming-1', film: 'film-1', desk: 'code-1' };
const DP = { code: '0F', label: 'DisplayPort' }, C = { code: '1B', label: 'USB-C' }, HDMI = { code: '11', label: 'HDMI' };
const at = { main: [0, 0, 3840, 2160], side: [3840, 360, 2560, 1440], tv: [0, 0, 3840, 2160], tall: [0, 0, 1440, 2560], lap: [1440, 900, 1920, 1200] };
const layout = (all, on) => Object.fromEntries(all.map(k => [k, { x: k === 'tv' && on.length > 1 ? -3840 : at[k][0], y: at[k][1], on: on.includes(k), primary: k === on[0] }]));
const desk = on => layout(['main', 'side', 'tv'], on), away = on => layout(['tall', 'lap'], on);
const screen = (id, name, tint, more) => ({ id, name, tint, w: at[id][2], h: at[id][3], presence: 'here', using: true, sure: true, power: true, ...more });
const homePc = {
  name: 'Home PC', version: '0.2.4', os: 'windows', can: ['config', 'sound', 'inputs'],
  scenes: [
    { id: 'everyday', name: 'Everyday', active: true, layout: desk(['main', 'side']), pic: { v: '1' } },
    { id: 'focus', name: 'Focus', active: false, layout: desk(['main']), pic: { v: '1' } },
    { id: 'couch', name: 'Couch', active: false, layout: desk(['tv']), pic: { v: '1', glyph: 'E7FC' } },
    { id: 'film', name: 'Film night', active: false, layout: desk(['tv']), pic: { v: '1' } },
    { id: 'all', name: 'All three', active: false, layout: desk(['main', 'side', 'tv']), art: { kind: 'layout' } }],
  displays: [
    screen('main', 'Main monitor', '#4cc2ff', { input: '0F', inputs: [{ ...DP, machine: 'This PC' }, { ...HDMI, machine: 'Work laptop', linked: true }] }),
    screen('side', 'Side monitor', '#6ccb5f', { presence: 'away', using: false, input: '1B', inputs: [{ ...DP, machine: 'This PC' }, { ...C, machine: 'Work laptop', linked: true }] }),
    screen('tv', 'Living room TV', '#f7894a', { kind: 'tv', presence: 'off', using: false })],
  sounds: [{ id: 'a', name: 'Speakers', default: true, volume: 0.42 }, { id: 'b', name: 'Living room TV', default: false, volume: 0.3 }],
};
const laptop = {
  name: 'Work laptop', version: '0.2.4', os: 'windows', can: ['config', 'sound', 'inputs'],
  scenes: [
    { id: 'desk', name: 'At the desk', active: true, layout: away(['tall', 'lap']), pic: { v: '1' } },
    { id: 'just', name: 'Just the laptop', active: false, layout: away(['lap']), art: { kind: 'layout' } }],
  displays: [screen('tall', 'Tall monitor', '#f7894a', { input: '0F', inputs: [{ ...DP, machine: 'This PC' }, { ...HDMI, machine: 'Home PC', linked: true }] }), screen('lap', 'Laptop screen', '#c0c0c0', { power: false })],
  sounds: [{ id: 'a', name: 'Headset', default: true, volume: 0.5 }],
};
const pc = createServer((q, r) => {
  const path = q.url.split('?')[0];
  const send = (code, body, type = 'application/json') => { r.writeHead(code, { 'Content-Type': type, 'X-Glance-Page': 'demo' }); r.end(body); };
  const picture = /^\/api\/(?:peer\/lap\/)?art\/(\w+)$/.exec(path)?.[1];
  if (path === '/') return send(200, page, 'text/html; charset=utf-8');
  if (path === '/api/state') return send(200, JSON.stringify(homePc));
  if (path === '/api/peers') return send(200, JSON.stringify({ peers: [{ id: 'lap', name: 'Work laptop' }] }));
  if (path === '/api/peer/lap/state') return send(200, JSON.stringify(laptop));
  if (art[picture]) return send(200, readFileSync(join(root, 'ui', 'public', 'art', `${art[picture]}.jpg`)), 'image/jpeg');
  send(404, 'Not found', 'text/plain');
});
await new Promise(done => pc.listen(0, '127.0.0.1', done));
const phone = `http://127.0.0.1:${pc.address().port}/#dummy`;

/* ---- the pictures: address, size, sharpness, and the words on what to press first ---- */
const SHOTS = {
  'tray-menu': { url: `${ui}demo=home&popup=menu&tv=off`, size: [480, 1060] },
  'tray-computer': { url: `${ui}demo=home&popup=menu&tv=off`, size: [420, 640], press: '.machrow' },
  computer: { url: `${ui}still=1&demo=home&view=machine:p-mac&mtab=scenes`, size: [1240, 860] },
  code: { url: `${ui}still=1&demo=home&view=network:phone`, size: [1240, 900], press: '.qrcover' },
  phone: { url: phone, size: [390, 844], scale: 2 },
};
const names = process.argv.slice(2);
// The tray menu grows with the screen, so this one is tall enough to show all of it.
const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--hide-scrollbars', '--window-size=1600,1500', '--screen-info={1600x1500}'] });
let bad = 0;
try {
  for (const name of names.length ? names : Object.keys(SHOTS)) {
    const s = SHOTS[name];
    const p = await browser.newPage();
    p.on('pageerror', e => { bad++; console.error(`  [${name}] ${e.message}`); });
    await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await p.setViewport({ width: s.size[0], height: s.size[1], deviceScaleFactor: s.scale ?? 1 });
    await p.goto(s.url, { waitUntil: 'load' });
    await new Promise(done => setTimeout(done, 2000));
    if (s.press) {
      await p.evaluate(what => {
        const el = what.startsWith('.') ? document.querySelector(what) : [...document.querySelectorAll('button')].find(b => b.textContent.includes(what));
        if (!el) throw new Error(`nothing to press for ${what}`);
        el.click();
      }, s.press);
      await new Promise(done => setTimeout(done, 1200));
    }
    await p.screenshot({ path: join(out, `${name}.png`) });
    await p.close();
    console.log(`${name}.png`);
  }
} finally { await browser.close(); pc.close(); }
process.exit(bad ? 1 : 0);
