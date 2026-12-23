// Demo mode, for screenshots and for trying the interface without touching real screens.
//
// Open the page in a plain browser with ?demo=<name> and the real interface runs against a
// made-up desk: a stand-in for the Tauri bridge answers every command from the data below.
// Nothing here runs inside the app itself, where the real bridge already exists.
//
//   ?demo=home | wfh | tv | stream | dock     which desk (see DEMOS)
//   ?scene=<scene id>                         open that scene
//   ?view=machine:p-mac   the page for a linked computer (p-old runs an older Glance, p-off is away). &mtab=scenes opens one of its
//                     sections, &clash=1 has someone at that computer change a scene as you save
//   ?view=wiring | settings | connect | art | peek   open that screen (peek pins the cables preview)
//   ?page=<display id>                        open that monitor's own page
//   ?select=<display id>                      select that display on the map
//   ?lens=<scene id>                          on the wiring screen, show what that scene uses
//   ?away=<display id>,...                    those displays are showing another computer
//   ?tv=off                                   TVs answer "standby" when asked
//   ?old=1                                    pretend Monitor Profile Switcher profiles were found
//   ?upd=new | fail | slow                    what the check for a new version answers
//   ?first=1                                 start as on a new computer: the welcome, then setup. &asked=1 as if the installer asked its questions
//   ?todo=1 | none                            show the getting-started list, as someone who had Glance before it, or with nothing done
//   &phone=1                                  a phone opens its page three seconds after start
//   ?frame=0                                  leave out the pretend title bar
//   ?popup=menu | pill | confirm | identify   the small windows, drawn over a pretend desktop
//
// This file must not import live.ts: it has to run before live.ts decides whether it is in the app.
import { portId, type Display, type Mode, type Placement, type Scene, type Wiring } from './data';
import { SELF } from './os';
import { change, configOf, linkedBy, linkedNames, otherInputs, sharedScreens, stateOf, type Machine, type PeerState, type Setup } from './machines';

interface Sound { id: string; name: string; default: boolean; volume?: number }
type Look = 'code' | 'browser' | 'chat' | 'call' | 'sheet' | 'docs' | 'game' | 'film' | 'obs' | 'plain';
interface Demo {
  displays: Display[];
  scenes: Scene[];
  /** The scene the pretend desktop is in. */
  active: string;
  wiring: Wiring;
  sounds: Sound[];
  /** What each screen is pretending to show. */
  looks: Record<string, Look>;
  /** What the suggestion pill says in ?popup=pill. */
  toast?: { icon: string; title: string; label: string; scene: string };
  /** An older pill stacked above the suggestion in ?popup=pill. */
  older?: { icon: string; title: string; label: string; scene: string };
  /** Starred sound outputs, and apps with sound open for the per-app mixer. */
  favs?: string[];
  apps?: { id: string; name: string; default: boolean; volume: number; playing?: boolean }[];
}

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------
const modes = (w: number, h: number, rates: number[], smaller: [number, number][] = [[1920, 1080], [1280, 720]]): Mode[] =>
  [[w, h] as [number, number], ...smaller.filter(s => s[0] < w)].flatMap(([mw, mh], i) => (i ? [60] : rates).map(hz => ({ width: mw, height: mh, hz })));

function screen(id: string, name: string, model: string, w: number, h: number, rates: number[], connector: string, tint: string, more: Partial<Display> = {}): Display {
  return {
    id, name, model, kind: 'monitor', w, h, hz: rates[0], connector, share: more.inputs ? 'input' : 'none', presence: 'here', tint, face: 'screenshot',
    defaults: { mode: { width: w, height: h, hz: rates[0] }, scale: w > 3000 ? 150 : 100, rotation: 0 },
    caps: { modes: modes(w, h, rates), scales: [100, 125, 150, 175, 200] },
    ...more,
  };
}

/** A scene's layout: where the listed displays sit (the first is the main one), everything else off. */
function lay(all: Display[], on: Record<string, [number, number] | (Placement & { x: number; y: number })>): Record<string, Placement> {
  const out: Record<string, Placement> = {};
  let right = 8000;
  let first = true;
  for (const d of all) {
    const p = on[d.id];
    if (!p) { out[d.id] = { x: right, y: 0, on: false }; right += d.w; continue; }
    out[d.id] = Array.isArray(p) ? { x: p[0], y: p[1], on: true } : { ...p, on: true };
  }
  for (const id of Object.keys(on)) { if (first && out[id]) out[id].primary = true; first = false; }
  return out;
}
const pic = (name: string, glyph?: string): Scene['art'] => ({ kind: 'image', src: `/art/${name}.jpg`, glyph });
const scene = (id: string, name: string, layout: Record<string, Placement>, more: Partial<Scene> = {}): Scene => ({ id, name, icon: '', colour: '', layout, ...more });

// ---------------------------------------------------------------------------
// The desks
// ---------------------------------------------------------------------------
const DP = { code: '0F', label: 'DisplayPort' }, HDMI = { code: '11', label: 'HDMI' }, HDMI2 = { code: '12', label: 'HDMI 2' }, USBC = { code: '1B', label: 'USB-C' };

/** A desk with two monitors and a TV in the next room. The one the README opens with. */
function home(): Demo {
  const displays = [
    screen('main', 'Main monitor', 'LG 32GQ950', 3840, 2160, [144, 120, 60], 'DisplayPort', '#4cc2ff', { input: '0F', inputs: [{ ...DP, machine: SELF }, { ...HDMI, machine: 'Work laptop' }, { ...HDMI2, machine: 'Console', via: 'HDMI switch' }] }),
    screen('side', 'Side monitor', 'Dell S2722DC', 2560, 1440, [75, 60], 'DisplayPort', '#6ccb5f', { input: '0F', inputs: [{ ...DP, machine: SELF }, { ...USBC, machine: 'Work laptop' }, HDMI] }),
    screen('tv', 'Living room TV', 'Sony Bravia XR', 3840, 2160, [60, 120], 'HDMI', '#f7894a', { kind: 'tv', net: '192.168.0.42', defaults: { mode: { width: 3840, height: 2160, hz: 60 }, scale: 200, rotation: 0 } }),
  ];
  const tvSound = { id: 'snd-tv', name: 'Sony Bravia XR (NVIDIA High Definition Audio)' };
  return {
    displays,
    active: 'everyday',
    scenes: [
      scene('everyday', 'Everyday', lay(displays, { main: [0, 0], side: [3840, 720] }), { art: pic('work-1'), hotkey: 'Alt + 1', audio: { id: 'snd-spk', name: 'Speakers (USB Audio DAC)' } }),
      scene('focus', 'Focus', lay(displays, { main: [0, 0] }), { art: pic('focus-3'), hotkey: 'Alt + 2' }),
      scene('couch', 'Couch', lay(displays, { tv: { x: 0, y: 0, on: true, mode: { width: 3840, height: 2160, hz: 120 } } }), { art: pic('gaming-3', 'E7FC'), hotkey: 'Alt + 3', audio: tvSound }),
      scene('film', 'Film night', lay(displays, { tv: [0, 0] }), { art: pic('film-3'), audio: tvSound }),
      scene('all', 'All three', lay(displays, { main: [0, 0], side: [3840, 720], tv: [-3840, 0] })),
    ],
    wiring: {
      machines: [{ id: 'self', name: 'Home PC', kind: 'pc', self: true }, { id: 'm-laptop', name: 'Work laptop', kind: 'laptop' }, { id: 'm-console', name: 'Console', kind: 'console' }],
      switches: [{ id: 's-hdmi', name: 'HDMI switch' }],
      links: [{ from: 'm-laptop', to: portId('main', '11') }, { from: 'm-console', to: 's-hdmi' }, { from: 's-hdmi', to: portId('main', '12') }, { from: 'm-laptop', to: portId('side', '1B') }, { from: 'self', to: portId('tv', ''), auto: true }],
    },
    sounds: [{ id: 'snd-spk', name: 'Speakers (USB Audio DAC)', default: true, volume: 0.42 }, { ...tvSound, default: false, volume: 0.3 }, { id: 'snd-head', name: 'Headset (Wireless headset)', default: false, volume: 0.6 }],
    favs: ['snd-spk', 'snd-tv'],
    apps: [{ id: 'app-music', name: 'Music', default: false, volume: 0.55, playing: true }, { id: 'app-browser', name: 'Browser', default: false, volume: 0.8 }, { id: 'app-chat', name: 'Voice chat', default: false, volume: 0.7, playing: true }],
    looks: { main: 'code', side: 'browser', tv: 'game' },
    toast: { icon: 'E7FC', title: 'Living room TV just turned on', label: 'Switch to Couch', scene: 'couch' },
    older: { icon: 'E8AB', title: 'Side monitor is on the Work laptop. Bring it back for Everyday?', label: 'Bring back', scene: 'everyday' },
  };
}

/** Working from home: one desk, a home PC and a work laptop. One monitor has two inputs, the other goes through a KVM. */
function wfh(): Demo {
  const displays = [
    screen('left', 'Left monitor', 'Dell U2723QE', 3840, 2160, [60], 'DisplayPort', '#4cc2ff', { input: '0F', inputs: [{ ...DP, machine: SELF }, { ...USBC, machine: 'Work laptop' }, HDMI] }),
    screen('right', 'Right monitor', 'BenQ GW2780', 1920, 1080, [60], 'HDMI', '#8e8cd8', { share: 'switchbox' }),
  ];
  const head = { id: 'snd-head', name: 'Headset (USB headset)' };
  return {
    displays,
    active: 'two',
    scenes: [
      scene('two', 'Two screens', lay(displays, { left: [0, 0], right: [3840, 540] }), { art: pic('work-2'), hotkey: 'Alt + 1' }),
      scene('one', 'One big screen', lay(displays, { left: [0, 0] }), { art: pic('focus-3'), hotkey: 'Alt + 2' }),
      scene('call', 'Video call', lay(displays, { right: [0, 0], left: [-3840, -540] }), { art: pic('calls-1'), audio: head }),
      scene('lent', 'Laptop has the left', lay(displays, { right: [0, 0] }), { art: pic('work-3', 'E7F4'), hotkey: 'Alt + 3' }),
    ],
    wiring: {
      machines: [{ id: 'self', name: 'Home PC', kind: 'pc', self: true }, { id: 'm-laptop', name: 'Work laptop', kind: 'laptop' }],
      switches: [{ id: 's-kvm', name: 'Desk KVM' }],
      links: [{ from: 'm-laptop', to: portId('left', '1B') }, { from: 'self', to: 's-kvm', auto: true }, { from: 'm-laptop', to: 's-kvm' }, { from: 's-kvm', to: portId('right', '') }],
    },
    sounds: [{ id: 'snd-spk', name: 'Speakers (Realtek Audio)', default: true }, { ...head, default: false }],
    looks: { left: 'sheet', right: 'call' },
    toast: { icon: 'E8AB', title: 'Right monitor went away', label: 'Switch to One big screen', scene: 'one' },
  };
}

/** A gaming PC at a desk, with a long HDMI cable to the TV in the living room. */
function tv(): Demo {
  const displays = [
    screen('desk', 'Desk monitor', 'LG 27GP850', 2560, 1440, [165, 144, 60], 'DisplayPort', '#4cc2ff', { input: '0F', inputs: [{ ...DP, machine: SELF }, { ...HDMI, machine: 'Console' }, HDMI2] }),
    screen('tv', 'Living room TV', 'Sony Bravia XR', 3840, 2160, [60, 120], 'HDMI', '#f7894a', { kind: 'tv', net: '192.168.0.42', defaults: { mode: { width: 3840, height: 2160, hz: 60 }, scale: 200, rotation: 0 } }),
  ];
  const tvSound = { id: 'snd-tv', name: 'Sony Bravia XR (NVIDIA High Definition Audio)' };
  return {
    displays,
    active: 'couch',
    scenes: [
      scene('desk', 'At the desk', lay(displays, { desk: [0, 0] }), { art: pic('gaming-2'), hotkey: 'Alt + D', audio: { id: 'snd-head', name: 'Headset (Wireless headset)' } }),
      scene('couch', 'Couch', lay(displays, { tv: { x: 0, y: 0, on: true, mode: { width: 3840, height: 2160, hz: 120 } } }), { art: pic('couch-1', 'E7FC'), hotkey: 'Alt + C', audio: tvSound }),
      scene('film', 'Film night', lay(displays, { tv: [0, 0] }), { art: pic('film-2'), hotkey: 'Alt + F', audio: tvSound }),
      scene('both', 'Desk and TV', lay(displays, { desk: [0, 0], tv: [2560, -360] }), { art: { kind: 'layout' } }),
    ],
    wiring: {
      machines: [{ id: 'self', name: 'Gaming PC', kind: 'pc', self: true }, { id: 'm-console', name: 'Console', kind: 'console' }],
      switches: [],
      links: [{ from: 'm-console', to: portId('desk', '11') }, { from: 'self', to: portId('desk', '0F'), auto: true }],
    },
    sounds: [{ ...tvSound, default: true }, { id: 'snd-head', name: 'Headset (Wireless headset)', default: false }, { id: 'snd-spk', name: 'Speakers (Realtek Audio)', default: false }],
    looks: { desk: 'browser', tv: 'game' },
    toast: { icon: 'E7FC', title: 'Living room TV just turned on', label: 'Switch to Couch', scene: 'couch' },
  };
}

/** A streamer: the game in the middle, chat on a monitor turned on its side, the stream controls to the right. */
function stream(): Demo {
  const displays = [
    screen('game', 'Gameplay monitor', 'LG 27GR95QE', 2560, 1440, [240, 120, 60], 'DisplayPort', '#ee5fb7', { input: '0F', inputs: [{ ...DP, machine: SELF }, { ...HDMI, machine: 'Console' }, HDMI2] }),
    screen('chat', 'Chat monitor', 'Dell P2422H', 1920, 1080, [60], 'DisplayPort', '#00b7c3', { defaults: { mode: { width: 1920, height: 1080, hz: 60 }, scale: 100, rotation: 90 } }),
    screen('top', 'Stream controls', 'Dell P2422H', 1920, 1080, [60], 'HDMI', '#fce100'),
  ];
  const mix = { id: 'snd-mix', name: 'Line out (Audio interface)' };
  return {
    displays,
    active: 'live',
    scenes: [
      scene('live', 'Going live', lay(displays, { game: [0, 0], chat: [-1080, -480], top: [2560, 360] }), { art: pic('create-2', 'E714'), hotkey: 'Alt + L', audio: mix }),
      scene('play', 'Just playing', lay(displays, { game: [0, 0] }), { art: pic('gaming-1'), hotkey: 'Alt + P' }),
      scene('edit', 'Editing', lay(displays, { game: [0, 0], top: [2560, 180] }), { art: pic('create-3'), audio: mix }),
      scene('sim', 'Sim racing', lay(displays, { game: [0, 0], chat: { x: -1920, y: 180, on: true, rotation: 0 }, top: [2560, 180] }), { art: pic('sim-1') }),
    ],
    wiring: {
      machines: [{ id: 'self', name: 'Streaming PC', kind: 'pc', self: true }, { id: 'm-console', name: 'Console', kind: 'console' }],
      switches: [],
      links: [{ from: 'm-console', to: portId('game', '11') }],
    },
    sounds: [{ ...mix, default: true }, { id: 'snd-head', name: 'Headphones (Audio interface)', default: false }],
    looks: { game: 'game', chat: 'chat', top: 'obs' },
    toast: { icon: 'E7F4', title: 'Chat monitor is back on this PC', label: 'Switch to Going live', scene: 'live' },
  };
}

/** A laptop that spends the day on a dock with two monitors and the evening on the sofa. */
function dock(): Demo {
  const displays = [
    screen('left', 'Left monitor', 'Dell P2723D', 2560, 1440, [60], 'DisplayPort', '#4cc2ff', { input: '0F', inputs: [{ ...DP, machine: SELF }, HDMI] }),
    screen('right', 'Right monitor', 'Dell P2723D', 2560, 1440, [60], 'DisplayPort', '#6ccb5f', { input: '0F', inputs: [{ ...DP, machine: SELF }, { ...HDMI, machine: 'Mini PC' }] }),
    screen('lid', 'Laptop screen', 'Built-in display', 2560, 1600, [120, 60], 'Internal', '#c0c0c0', { defaults: { mode: { width: 2560, height: 1600, hz: 120 }, scale: 150, rotation: 0 } }),
  ];
  const dockOut = { id: 'snd-dock', name: 'Speakers (USB-C dock)' };
  return {
    displays,
    active: 'docked',
    scenes: [
      scene('docked', 'Docked', lay(displays, { left: [0, 0], right: [2560, 0] }), { art: pic('code-1'), hotkey: 'Alt + 1', audio: dockOut }),
      scene('open', 'Lid open', lay(displays, { left: [0, 0], right: [2560, 0], lid: [1280, 1440] }), { art: pic('focus-2'), hotkey: 'Alt + 2', audio: dockOut }),
      scene('calls', 'On a call', lay(displays, { lid: [0, 0], left: [0, -1440] }), { art: pic('calls-2'), audio: { id: 'snd-lap', name: 'Speakers (Laptop)' } }),
      scene('away', 'Away from the desk', lay(displays, { lid: [0, 0] }), { art: pic('couch-2'), hotkey: 'Alt + 3' }),
    ],
    wiring: {
      machines: [{ id: 'self', name: 'Laptop', kind: 'laptop', self: true }, { id: 'm-mini', name: 'Mini PC', kind: 'pc' }],
      switches: [],
      links: [{ from: 'm-mini', to: portId('right', '11') }, { from: 'self', to: portId('lid', ''), auto: true }],
    },
    sounds: [{ ...dockOut, default: true }, { id: 'snd-lap', name: 'Speakers (Laptop)', default: false }],
    looks: { left: 'code', right: 'docs', lid: 'plain' },
    toast: { icon: 'E7F4', title: 'Left monitor is back on this PC', label: 'Switch to Docked', scene: 'docked' },
  };
}

// ---- the computers linked to the home desk ----
/** One that shares the side monitor and the main one, kept as a full setup so it can be changed from here. */
function macSetup(): Setup & { name: string; active: string } {
  const displays = [
    { ...screen('m-side', 'Side monitor', 'Dell S2722DC', 2560, 1440, [75, 60], 'USB-C', '#6ccb5f', { input: '0F', inputs: [{ ...DP, machine: 'Home PC' }, { ...USBC, machine: 'This Mac' }, HDMI] }), presence: 'away' as const, inUse: false },
    { ...screen('m-tall', 'Tall monitor', 'Dell U2415', 1920, 1200, [60], 'DisplayPort', '#f7894a', { input: '0F', inputs: [{ ...DP, machine: 'This Mac' }, { ...HDMI, machine: 'Home PC' }, HDMI2] }), inUse: true, sure: true },
    { ...screen('m-lid', 'Laptop screen', 'Built-in display', 2560, 1600, [120, 60], 'Internal', '#c0c0c0'), inUse: true },
  ];
  return {
    name: 'Work laptop', active: 'desk', displays,
    scenes: [
      scene('desk', 'At the desk', lay(displays, { 'm-tall': [0, 0], 'm-lid': [-2560, 0] }), { art: pic('work-3'), hotkey: 'Cmd + Shift + 1', audio: { id: 'mac-spk', name: 'MacBook Speakers' } }),
      scene('both', 'Both monitors', lay(displays, { 'm-side': [0, 0], 'm-tall': [2560, 120] }), { hotkey: 'Cmd + Shift + 2' }),
      scene('lap', 'Just the laptop', lay(displays, { 'm-lid': [0, 0] }), { art: pic('couch-2') }),
    ],
    settings: { guard: true, askTvs: false, checkUpdates: true },
    sound: { favs: ['mac-spk', 'mac-amp'], prefs: { 'mac-amp': { name: 'Desk amp' } } },
    wiring: { machines: [{ id: 'self', name: 'Work laptop', kind: 'mac', self: true }, { id: 'm-pc', name: 'Home PC', kind: 'pc' }], switches: [], links: [{ from: 'self', to: portId('m-side', '1B') }, { from: 'm-pc', to: portId('m-side', '0F') }, { from: 'self', to: portId('m-tall', '0F') }, { from: 'm-pc', to: portId('m-tall', '11') }] },
    outputs: [{ id: 'mac-spk', name: 'MacBook Speakers', default: true, volume: 0.5 }, { id: 'mac-amp', name: 'USB Amplifier', default: false, volume: 0.35 }, { id: 'mac-hdmi', name: 'Dell U2415', default: false, volume: null }],
  };
}
const DEMO_PEERS = [{ id: 'p-mac', name: 'Work laptop', link: 'http://192.168.0.21:7420/#demo' }, { id: 'p-old', name: 'Studio Mac', link: 'http://192.168.0.22:7420/#demo' }, { id: 'p-off', name: 'Mini PC', link: 'http://192.168.0.23:7420/#demo' }];
/** Glance 0.2.3 says only this much about itself. */
const OLD_STATE: PeerState = { name: 'Studio Mac', scenes: [{ id: 'a', name: 'Editing', active: true }, { id: 'b', name: 'Everything on', active: false }], displays: [{ id: 'x', name: 'Studio display', model: 'LG 27UP850', presence: 'here', using: true, sure: true, input: '1B', tint: '#00b7c3', inputs: [{ ...USBC, machine: 'This Mac' }, { ...HDMI, machine: 'Home PC' }] }] };

const DEMOS: Record<string, () => Demo> = { home, wfh, tv, stream, dock };

// ---------------------------------------------------------------------------
// Pretend screenshots: a drawing of a desktop, so no real screen ever appears in a picture
// ---------------------------------------------------------------------------
function rng(seed: number) { let s = seed * 2654435761 % 4294967296; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }
const PAPER: Record<string, [string, string, string]> = {
  code: ['#16324f', '#3a6ea5', '#7fb7e6'], browser: ['#254b3a', '#3f8f6b', '#a6d9b8'], chat: ['#2b2350', '#5a4bb0', '#b3a6f0'], call: ['#402a4f', '#8a4f9e', '#e0a8e8'],
  sheet: ['#1f3f5a', '#2f7fa8', '#9fd6ea'], docs: ['#4a3423', '#a8703f', '#f0c79a'], obs: ['#3a2130', '#8f3f63', '#e69ab8'], plain: ['#1f3550', '#4a78b0', '#c4dcf5'], game: ['#000', '#000', '#000'], film: ['#000', '#000', '#000'],
};

function draw(look: Look, w: number, h: number, seed = 1): string {
  const u = Math.min(w, h) / 180, W = Math.round(w / u), H = Math.round(h / u);
  const r = rng(seed + look.length);
  const [c1, c2, c3] = PAPER[look];
  const rect = (x: number, y: number, rw: number, rh: number, fill: string, rx = 0, extra = '') => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, rw).toFixed(1)}" height="${Math.max(0, rh).toFixed(1)}" fill="${fill}"${rx ? ` rx="${rx}"` : ''} ${extra}/>`;
  const lines = (x: number, y: number, lw: number, lh: number, colours: string[], gap = 5, indent = false) => {
    let out = '';
    for (let yy = y; yy < y + lh - 2; yy += gap) {
      let xx = x + (indent ? Math.floor(r() * 3) * 6 : 0);
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n && xx < x + lw - 8; i++) { const len = Math.min(x + lw - xx, 8 + r() * lw * 0.3); out += rect(xx, yy, len, 2, colours[Math.floor(r() * colours.length)], 1); xx += len + 3; }
    }
    return out;
  };
  const win = (x: number, y: number, ww: number, wh: number, dark: boolean, body: string) =>
    `<g filter="url(#sh)">${rect(x, y, ww, wh, dark ? '#1e1f24' : '#f6f6f4', 3)}</g>${rect(x, y, ww, 8, dark ? '#2a2c33' : '#e4e4e1', 3)}${rect(x, y + 5, ww, 3, dark ? '#2a2c33' : '#e4e4e1')}` +
    [0, 1, 2].map(i => `<circle cx="${x + ww - 5 - i * 6}" cy="${y + 4}" r="1.4" fill="${dark ? '#666b78' : '#a9a9a4'}"/>`).join('') + body;
  const landscape = (x: number, y: number, lw: number, lh: number, dusk: boolean) =>
    `<svg x="${x}" y="${y}" width="${lw}" height="${lh}" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">` +
    `<rect width="320" height="180" fill="url(#${dusk ? 'dusk' : 'sky'})"/><circle cx="${dusk ? 228 : 92}" cy="${dusk ? 96 : 52}" r="${dusk ? 26 : 16}" fill="${dusk ? '#ffd9a0' : '#fff6d8'}" opacity=".92"/>` +
    `<path d="M0 130 L46 82 L84 116 L132 62 L186 120 L226 90 L276 128 L320 100 L320 180 L0 180Z" fill="${dusk ? '#4a2f5e' : '#3d6f8f'}"/>` +
    `<path d="M0 150 L60 118 L118 146 L176 112 L240 150 L290 128 L320 142 L320 180 L0 180Z" fill="${dusk ? '#2a1c3f' : '#24506b'}"/>` +
    `<path d="M0 166 Q80 146 160 162 T320 156 L320 180 L0 180Z" fill="${dusk ? '#160f26' : '#143447'}"/></svg>`;

  let body = '';
  const m = 10, top = 8, bottom = H - 20;
  if (look === 'game') {
    body = landscape(0, 0, W, H, false) + rect(8, H - 16, 70, 5, '#00000066', 2) + rect(8, H - 16, 48, 5, '#6ccb5f', 2) + rect(8, H - 9, 50, 3, '#00000066', 1.5) + rect(8, H - 9, 22, 3, '#4cc2ff', 1.5) +
      `<circle cx="${W - 24}" cy="24" r="15" fill="#0000005c" stroke="#ffffffb0" stroke-width="1"/><path d="M${W - 24} 15 l4 12 l-4 -3 l-4 3z" fill="#fff"/>` +
      [0, 1, 2, 3].map(i => rect(W / 2 - 34 + i * 18, H - 20, 14, 14, i === 1 ? '#ffffffd0' : '#00000070', 2, 'stroke="#ffffff90" stroke-width=".6"')).join('');
  } else if (look === 'film') {
    body = rect(0, 0, W, H, '#000') + landscape(0, H * 0.12, W, H * 0.76, true) + rect(W * 0.08, H * 0.82, W * 0.84, 1.5, '#ffffff50', 1) + rect(W * 0.08, H * 0.82, W * 0.3, 1.5, '#fff', 1);
  } else {
    body = `<rect width="${W}" height="${H}" fill="url(#wall)"/><circle cx="${W * 0.78}" cy="${H * 0.25}" r="${H * 0.55}" fill="${c3}" opacity=".22"/><circle cx="${W * 0.2}" cy="${H * 0.95}" r="${H * 0.5}" fill="${c2}" opacity=".5"/>`;
    const ww = W - m * 2, wh = bottom - top;
    if (look === 'code') {
      const split = W > 260 ? ww * 0.6 : ww;
      body += win(m, top, split, wh, true, rect(m, top + 8, 22, wh - 8, '#25272e') + lines(m + 3, top + 14, 16, wh - 20, ['#5b6070'], 5) + lines(m + 28, top + 14, split - 34, wh - 18, ['#7fb7e6', '#c3a6ff', '#9ad18b', '#e6c07b', '#8b93a6'], 5, true));
      if (W > 260) body += win(m + split + 6, top + 12, ww - split - 6, wh - 30, true, lines(m + split + 11, top + 26, ww - split - 18, wh - 48, ['#9ad18b', '#8b93a6', '#8b93a6'], 5));
    } else if (look === 'browser') {
      const cards = Math.max(2, Math.round(ww / 80));
      body += win(m, top, ww, wh, false, rect(m + 6, top + 11, ww - 12, 6, '#fff', 3, 'stroke="#d4d4d0" stroke-width=".5"') + rect(m + 8, top + 22, ww - 16, wh * 0.3, c2, 2) + rect(m + 14, top + 28, ww * 0.3, 4, '#ffffffe0', 2) + rect(m + 14, top + 35, ww * 0.2, 2.5, '#ffffffa0', 1) +
        Array.from({ length: cards }, (_, i) => { const cw = (ww - 16 - (cards - 1) * 5) / cards, cx = m + 8 + i * (cw + 5), cy = top + 26 + wh * 0.3; return rect(cx, cy, cw, wh * 0.26, '#e9e9e5', 2) + rect(cx + 4, cy + wh * 0.26 + 4, cw * 0.7, 2.5, '#8d8d88', 1) + rect(cx + 4, cy + wh * 0.26 + 9, cw * 0.45, 2, '#bdbdb8', 1); }).join(''));
    } else if (look === 'chat') {
      let rows = '';
      for (let y = top + 14; y < top + wh - 22; y += 15) { const hue = ['#ee5fb7', '#4cc2ff', '#6ccb5f', '#fce100', '#f7894a', '#8e8cd8'][Math.floor(r() * 6)]; rows += `<circle cx="${m + 9}" cy="${y + 4}" r="3.5" fill="${hue}"/>` + rect(m + 16, y, 18 + r() * 20, 2.5, hue, 1) + rect(m + 16, y + 5, (ww - 26) * (0.4 + r() * 0.6), 2.5, '#9aa0b0', 1); }
      body += win(m, top, ww, wh, true, rows + rect(m + 5, top + wh - 14, ww - 10, 9, '#2f323b', 4));
    } else if (look === 'call') {
      const cols = W > 260 ? 3 : 2, gw = (ww - 10 - (cols - 1) * 4) / cols, gh = (wh - 30 - 4) / 2;
      let tiles = '';
      for (let i = 0; i < cols * 2; i++) { const x = m + 5 + (i % cols) * (gw + 4), y = top + 13 + Math.floor(i / cols) * (gh + 4), hue = ['#5a4bb0', '#3f8f6b', '#a8703f', '#3a6ea5', '#8f3f63', '#6b6f2f'][i % 6]; tiles += rect(x, y, gw, gh, hue, 2) + `<circle cx="${x + gw / 2}" cy="${y + gh * 0.4}" r="${gh * 0.17}" fill="#ffffffc8"/><path d="M${x + gw / 2 - gh * 0.3} ${y + gh} q${gh * 0.3} ${-gh * 0.62} ${gh * 0.6} 0z" fill="#ffffffc8"/>`; }
      body += win(m, top, ww, wh, true, tiles + `<circle cx="${m + ww / 2 - 9}" cy="${top + wh - 7}" r="3.5" fill="#4a4e5a"/><circle cx="${m + ww / 2}" cy="${top + wh - 7}" r="3.5" fill="#4a4e5a"/><circle cx="${m + ww / 2 + 9}" cy="${top + wh - 7}" r="3.5" fill="#e0443a"/>`);
    } else if (look === 'sheet') {
      let grid = rect(m, top + 8, ww, 7, '#1f7a4a');
      for (let y = top + 22; y < top + wh - 2; y += 7) grid += rect(m, y, ww, 0.4, '#cfcfca');
      for (let x = m + 16; x < m + ww - 4; x += 30) grid += rect(x, top + 15, 0.4, wh - 15, '#cfcfca') + lines(x + 3, top + 24.5, 22, wh - 28, ['#6f6f6a', '#6f6f6a', '#1f7a4a'], 7);
      const cx = m + ww * 0.62, cy = top + wh * 0.3, cw = ww * 0.32, ch = wh * 0.46;
      grid += W > 260 ? rect(cx, cy, cw, ch, '#fff', 2, 'stroke="#cfcfca" stroke-width=".5"') + [0.5, 0.75, 0.4, 0.9, 0.65, 0.8].map((v, i) => rect(cx + 6 + i * (cw - 12) / 6, cy + ch - 5 - v * (ch - 14), (cw - 12) / 6 - 3, v * (ch - 14), i % 2 ? '#2f7fa8' : '#1f7a4a', 1)).join('') : '';
      body += win(m, top, ww, wh, false, grid);
    } else if (look === 'docs') {
      const pw = Math.min(ww * 0.62, 150), px = m + (ww - pw) / 2;
      body += win(m, top, ww, wh, false, rect(m, top + 8, ww, 8, '#ecece9') + rect(px, top + 21, pw, wh - 21, '#fff', 1, 'stroke="#dcdcd8" stroke-width=".5"') + rect(px + 10, top + 30, pw * 0.5, 4, '#33332f', 1) + lines(px + 10, top + 42, pw - 20, wh - 46, ['#8d8d88'], 5));
    } else if (look === 'obs') {
      const pv = wh * 0.56;
      body += win(m, top, ww, wh, true, landscape(m + 6, top + 13, ww * 0.62, pv, false) + rect(m + 10 + ww * 0.62, top + 13, ww * 0.38 - 16, pv, '#16171b', 2) + lines(m + 14 + ww * 0.62, top + 18, ww * 0.38 - 24, pv - 8, ['#8b93a6', '#ee5fb7'], 6) +
        [0, 1, 2].map(i => rect(m + 6, top + 19 + pv + i * 8, ww * 0.5, 4, '#16171b', 2) + rect(m + 6, top + 19 + pv + i * 8, ww * 0.5 * [0.7, 0.45, 0.6][i], 4, ['#6ccb5f', '#fce100', '#6ccb5f'][i], 2)).join('') +
        rect(m + ww - 46, top + 21 + pv, 40, 9, '#c42b1c', 2) + rect(m + ww - 46, top + 33 + pv, 40, 9, '#2f323b', 2));
    } else {
      body += [0, 1, 2].map(i => rect(8, 8 + i * 18, 10, 10, '#ffffffb8', 2) + rect(6, 20 + i * 18, 14, 1.6, '#ffffffc0', 1)).join('');
    }
    // the taskbar
    body += rect(0, H - 12, W, 12, '#14161ce0') + [0, 1, 2, 3, 4, 5].map(i => rect(W / 2 - 27 + i * 9, H - 9, 6, 6, ['#4cc2ff', '#f6f6f4', '#e6c07b', '#6ccb5f', '#ee5fb7', '#8e8cd8'][i], 1.5)).join('') + rect(W - 22, H - 8, 16, 1.6, '#ffffffb0', 1) + rect(W - 18, H - 5, 12, 1.6, '#ffffff80', 1);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="0 0 ${W} ${H}"><defs>` +
    `<linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>` +
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7fc4"/><stop offset=".6" stop-color="#9fd0ea"/><stop offset="1" stop-color="#e8f1d8"/></linearGradient>' +
    '<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1f4f"/><stop offset=".55" stop-color="#c2567a"/><stop offset="1" stop-color="#f5b36b"/></linearGradient>' +
    '<filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity=".35"/></filter>' +
    `</defs>${body}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// ---------------------------------------------------------------------------
// The stand-in bridge
// ---------------------------------------------------------------------------
function install(demo: Demo, q: URLSearchParams) {
  // ?away=side is a monitor on another computer. ?away=side:11 says which socket, and it still answers from there.
  const awayOn = Object.fromEntries((q.get('away') ?? '').split(',').filter(Boolean).map(a => a.split(':')));
  const away = new Set(Object.keys(awayOn)); // showing another computer: this PC cannot see them
  const tvOff = q.get('tv') === 'off';
  const byId = (id: string) => demo.displays.find(d => d.id === id)!;
  let layout: Record<string, Placement> = demo.scenes.find(s => s.id === demo.active)!.layout;
  const using = (id: string) => !!layout[id]?.on && !away.has(id) && !(tvOff && byId(id).kind === 'tv');

  /** The size a display has on the desktop, after resolution and rotation. */
  const sized = (d: Display) => {
    const p = layout[d.id];
    const mode = p?.mode ?? d.defaults?.mode ?? { width: d.w, height: d.h, hz: d.hz };
    const turned = [90, 270].includes(p?.rotation ?? d.defaults?.rotation ?? 0);
    return { w: turned ? mode.height : mode.width, h: turned ? mode.width : mode.height, hz: mode.hz };
  };
  const snapshot = (quick: boolean) => {
    const seen = demo.displays.filter(d => !away.has(d.id));
    return {
      displays: seen.map(d => { const s = sized(d), p = layout[d.id]; return { id: d.id, name: d.model, connector: d.connector, active: using(d.id), primary: using(d.id) && !!p.primary, x: using(d.id) ? p.x : 0, y: using(d.id) ? p.y : 0, width: s.w, height: s.h, refresh_hz: s.hz }; }),
      ddc: quick ? [] : seen.filter(d => using(d.id) && d.inputs).map(d => ({ desktop_x: layout[d.id].x, desktop_y: layout[d.id].y, model: d.model, input: parseInt(d.input ?? d.inputs![0].code, 16), inputs: d.inputs!.map(i => parseInt(i.code, 16)), power: 1 })),
    };
  };

  // Events: the page listens through the bridge, and the bridge can speak to the page.
  const callbacks = new Map<number, (v: unknown) => void>();
  const listeners: Record<string, number[]> = {};
  let nextId = 1;
  const fire = (event: string, payload?: unknown) => (listeners[event] ?? []).forEach(id => callbacks.get(id)?.({ event, id, payload }));
  const popup = q.get('popup');

  const troubles = (s: Scene) => demo.displays.filter(d => s.layout[d.id]?.on && (away.has(d.id) || (tvOff && d.kind === 'tv'))).map(d => {
    if (d.kind === 'tv') return `${d.name} is switched off`;
    const box = demo.wiring.links.find(l => l.to.startsWith(d.id + '::') && demo.wiring.switches.some(x => x.id === l.from));
    const other = d.inputs?.find(i => i.machine && i.machine !== SELF)?.machine;
    return box ? `${d.name} is not on this PC. Press ${demo.wiring.switches.find(x => x.id === box.from)!.name} over to this PC` : other ? `${d.name} is not showing this PC. It may be on the ${other}` : `${d.name} is off or unplugged`;
  });
  // The pretend linked computers. ?peers=0 leaves them out.
  const linked = q.get('peers') === '0' || demo.active !== 'everyday' ? [] : DEMO_PEERS;
  let mac = macSetup();
  // ?clash=1 is someone at the laptop changing a scene the moment before a save from here arrives.
  let clash = q.get('clash') === '1';
  const macState = () => stateOf(mac, { name: mac.name, version: '0.3.0', os: 'mac', active: mac.active, linked: linkedBy(new Set(['home pc'])) });
  const answer = (link: string): PeerState => { if (link.includes('.21:')) return macState(); if (link.includes('.22:')) return OLD_STATE; throw 'Not reachable'; };
  const theirs = linkedBy(new Set(['home pc']));
  const machines = (): Machine[] => linked.map(p => { try { const state = answer(p.link); return { id: p.id, name: p.name, ok: true, state, shared: sharedScreens(state.displays, () => ({ ok: true }), state.can ? theirs : undefined), others: state.can ? otherInputs(state.displays, theirs, p.name) : [] }; } catch (e) { return { id: p.id, name: p.name, ok: false, why: String(e), state: { scenes: [], displays: [] }, shared: [], others: [] }; } });
  const nowOn = () => demo.displays.map(d => ({ ...d, inUse: using(d.id), sure: using(d.id) || !!awayOn[d.id], presence: away.has(d.id) ? 'away' as const : 'here' as const, input: away.has(d.id) ? awayOn[d.id] ?? d.inputs?.find(i => i.machine && i.machine !== SELF)?.code : d.input }));
  const linkedTo = () => linkedBy(linked.length ? linkedNames([{ name: 'Work laptop', displays: [] }], demo.displays, demo.wiring.machines) : new Set());
  /** What the main window would tell the small windows. */
  const uiState = () => ({
    scenes: demo.scenes,
    displays: demo.displays.map(d => ({ ...d, inUse: using(d.id), presence: away.has(d.id) ? 'away' : tvOff && d.kind === 'tv' ? 'off' : 'here' })),
    active: demo.active,
    machines: machines(),
shared: !linked.length ? [] : sharedScreens(nowOn(), () => ({ ok: true, through: 'Work laptop' }), linkedTo()),
    others: otherInputs(nowOn(), linkedTo(), SELF),
    troubles: Object.fromEntries(demo.scenes.map(s => [s.id, troubles(s)])),
    confirm: null,
    toasts: popup === 'pill' ? [demo.older, demo.toast].filter(t => !!t).map((t, i) => ({ id: i + 1, icon: t!.icon, title: t!.title, action: { label: t!.label, scene: t!.scene } })) : [],
    sound: demo.sounds.filter(x => demo.favs?.includes(x.id)),
    apps: demo.apps ?? [],
  });

  const first = q.get('first') === '1';
  // Pictures of the main window leave the list out unless they ask for it.
  const guide = q.get('todo') === '1' ? undefined : q.get('todo') === 'none' ? { done: ['screens'], skipped: [], open: true } : { done: [], skipped: [], hidden: true };
  if (q.get('phone') === '1') setTimeout(() => fire('phone-seen'), 3000);
  const commands: Record<string, (a: any) => unknown> = {
    install_choices: () => (q.get('asked') === '1' ? JSON.stringify({ autostart: false, hold: true, updates: true }) : null),
    load_state: () => first ? null : JSON.stringify({ guide, displays: demo.displays, scenes: demo.scenes, guard: true, wiring: demo.wiring, hideImport: false, askTvs: true, favs: demo.favs ?? [], peers: linked, appMix: !!demo.apps, ...(q.get('todo') === 'none' ? { scenes: [{ ...demo.scenes[0], name: 'Current' }], peers: [], favs: [], wiring: undefined } : {}) }),
    snapshot: a => snapshot(!!a?.quick),
    thumbnails: () => demo.displays.filter(d => using(d.id)).map((d, i) => { const s = sized(d); return [d.id, draw(demo.looks[d.id] ?? 'plain', s.w, s.h, i + 1)]; }),
    display_settings: a => {
      const d = byId(a.id);
      if (!d || !using(d.id)) throw 'This display is not in use';
      const p = layout[d.id];
      return { current: p.mode ?? d.defaults!.mode, modes: d.caps!.modes, rotation: p.rotation ?? d.defaults!.rotation ?? 0, scale: p.scale ?? d.defaults!.scale ?? 100, scale_recommended: d.defaults!.scale ?? 100, scales: d.caps!.scales };
    },
    audio_devices: () => demo.sounds,
    audio_apps: () => demo.apps ?? [],
    audio_app_icon: () => null,
    set_audio: a => { demo.sounds = demo.sounds.map(s => ({ ...s, default: s.id === a.id })); },
    remote_info: () => ({ on: true, link: 'http://192.168.0.20:7420/#demo-key-not-a-real-one-00000000', address: 'http://192.168.0.20:7420' }),
    peers_find: () => new Promise(r => setTimeout(() => r([{ name: 'Kitchen PC', address: '192.168.0.24' }, ...linked.map(p => ({ name: p.name, address: p.link.slice(7).split(':')[0] }))]), 300)),
    remote_art: a => { (window as unknown as { phonePics: unknown }).phonePics = a.list; return null; },
    remote_state: a => { (window as unknown as { phoneState: unknown }).phoneState = a.json; return null; },
    remote_set: a => ({ on: !!a.on, link: a.on ? 'http://192.168.0.20:7420/#demo-key-not-a-real-one-00000000' : null, address: 'http://192.168.0.20:7420' }),
    old_profiles: () => (q.has('old') ? [['Presentation', ''], ['Guests', '']] : []),
    // ?upd=new | fail | slow: what the check for a new version says. Left out, this is the newest.
    check_update: () => { const u = q.get('upd'); if (u === 'fail') throw "GitHub can't be reached from this computer right now"; if (u === 'slow') return new Promise(() => {}); return u === 'new' ? { version: '9.0.0', url: '', published: '2026-12-22T10:00:00Z' } : null; },
    can_self_update: () => true,
    'plugin:app|version': () => '0.3.0',
    peer_state: a => new Promise((yes, no) => setTimeout(() => { try { yes(JSON.stringify(answer(a.link))); } catch (e) { no(e); } }, 120)),
    peer_scene: a => { if (a.link.includes('.21:')) mac.active = a.scene; else OLD_STATE.scenes = OLD_STATE.scenes.map(x => ({ ...x, active: x.id === a.scene })); },
    peer_input: a => { mac.displays = mac.displays.map(d => (d.id === a.display ? { ...d, input: a.input, presence: d.inputs?.find(i => i.code === a.input)?.machine === 'This Mac' ? 'here' as const : 'away' as const } : d)); },
    peer_power: a => { mac.displays = mac.displays.map(d => (d.id === a.display ? { ...d, asleep: !a.on || undefined } : d)); },
    peer_sound: a => { const b = a.body; mac.outputs = mac.outputs.map(o => ({ ...o, ...(b.use ? { default: o.id === b.id } : o.id !== b.id ? {} : b.volume != null ? { volume: b.volume } : { muted: b.muted }) })); },
    peer_config: () => JSON.stringify(configOf(mac)),
    peer_change: a => {
      if (clash) { clash = false; mac.scenes = mac.scenes.map((s, i) => (i ? s : { ...s, name: 'Desk, evenings' })); }
      const r = change(mac, JSON.parse(JSON.stringify(a.changes)));
      if (r.code === 422) throw r.why;
      if (r.code === 409) return { code: 409, body: { clashes: r.clashes } };
      mac = { ...mac, ...r.setup };
      return { code: 200, body: { ok: true } };
    },
    find_tvs: () => [],
    tv_power: () => (tvOff ? 'standby' : 'active'),
    confirm_deadline: () => Date.now() + 15000,
    // Changing the layout: the pretend desktop follows, and the keep-or-go-back question answers itself.
    apply: a => {
      const next: Record<string, Placement> = {};
      const wanted = demo.scenes.find(s => (a.targets as { id: string }[]).every(t => s.layout[t.id]?.on) && Object.values(s.layout).filter(p => p.on).length === a.targets.length);
      for (const d of demo.displays) { const t = (a.targets as { id: string; x: number; y: number; primary: boolean }[]).find(x => x.id === d.id); next[d.id] = t ? { ...wanted?.layout[d.id], x: t.x, y: t.y, on: true, primary: t.primary } : { x: 0, y: 0, on: false }; }
      layout = next;
      setTimeout(() => fire('displays', snapshot(false)), 60);
      if (a.revertAfter) setTimeout(() => fire('ui-action', { do: 'keep' }), 500);
    },
    set_input: a => { const d = byId(a.id); const code = Number(a.code).toString(16).toUpperCase().padStart(2, '0'); if (d.inputs?.find(i => i.code === code)?.machine === SELF) away.delete(a.id); else away.add(a.id); setTimeout(() => fire('displays', snapshot(false)), 300); },
    'plugin:event|listen': a => { (listeners[a.event] ??= []).push(a.handler); return a.handler; },
    'plugin:event|unlisten': a => { listeners[a.event] = (listeners[a.event] ?? []).filter(id => id !== a.eventId); },
    'plugin:event|emit': a => { if (a.event === 'ui-hello') setTimeout(() => fire('ui-state', uiState()), 0); else fire(a.event, a.payload); },
    'plugin:autostart|is_enabled': () => true,
  };

  Object.assign(window, {
    __TAURI_INTERNALS__: {
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
      transformCallback: (cb: (v: unknown) => void) => { const id = nextId++; callbacks.set(id, cb); return id; },
      unregisterCallback: (id: number) => callbacks.delete(id),
      // Anything not listed above (saving, the tray, shortcuts, the log) is accepted and does nothing.
      invoke: async (cmd: string, args: unknown) => (commands[cmd] ? commands[cmd](args ?? {}) : null),
      convertFileSrc: (path: string) => path,
    },
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: (event: string, id: number) => { listeners[event] = (listeners[event] ?? []).filter(x => x !== id); } },
  });

  // ---- dressing for pictures ----
  const css = document.createElement('style');
  const wall = draw('plain', 1280, 800, 3);
  css.textContent = `
    .demobar { position: fixed; inset: 0 0 auto 0; height: 32px; z-index: 60; display: flex; align-items: center; gap: 8px; padding-left: 12px; font-size: 12px; background: var(--mica); color: var(--text); }
    .demobar span { flex: 1; } .demobar i { width: 46px; height: 32px; display: grid; place-items: center; font-size: 10px; }
    html.demoframe #root { height: calc(100% - 32px); margin-top: 32px; }
    html.demoframe .modal { top: 32px; }
    html.popup.demopop, html.popup.demopop body { background: url("${wall}") center / cover no-repeat; width: 100%; }
    html.popup.demopop.corner #root { position: fixed; right: 4px; bottom: 50px; }
  `;
  document.head.appendChild(css);
  if (popup) {
    document.documentElement.classList.add('demopop');
    if (popup === 'menu' || popup === 'pill') document.documentElement.classList.add('corner');
    return;
  }
  if (q.get('frame') !== '0') {
    document.documentElement.classList.add('demoframe');
    const bar = document.createElement('div');
    bar.className = 'demobar';
    bar.innerHTML = '<svg width="16" height="16" viewBox="0 0 32 32"><rect x="3" y="8" width="26" height="16" rx="3" fill="none" stroke="var(--accent)" stroke-width="2.5"/><rect x="16" y="8" width="2.5" height="16" fill="var(--accent)"/><rect x="11" y="26.5" width="10" height="2.5" rx="1.25" fill="var(--accent)"/></svg><span>Glance</span><i class="fi">\uE921</i><i class="fi">\uE922</i><i class="fi">\uE8BB</i>';
    document.body.appendChild(bar);
  }

  // ---- getting to a screen without a mouse ----
  const until = (test: () => unknown, then: () => void, tries = 200) => { if (test()) then(); else if (tries > 0) setTimeout(() => until(test, then, tries - 1), 25); };
  const find = <T extends Element>(sel: string) => document.querySelector<T>(sel);
  until(() => find('.side .scene') && listeners['show-view'], () => {
    const steps: (() => void)[] = [];
    const sceneAt = demo.scenes.findIndex(s => s.id === q.get('scene'));
    if (sceneAt >= 0) steps.push(() => document.querySelectorAll<HTMLElement>('.side button.scene:not(.add)')[sceneAt]?.click());
    const pageAt = demo.displays.findIndex(d => d.id === q.get('page'));
    if (pageAt >= 0) steps.push(() => document.querySelectorAll<HTMLElement>('.side button.now')[pageAt]?.click());
    const shownScene = demo.scenes[sceneAt] ?? demo.scenes.find(s => s.id === demo.active)!;
    const monAt = demo.displays.filter(d => shownScene.layout[d.id].on).findIndex(d => d.id === q.get('select'));
    if (monAt >= 0) steps.push(() => {
      [...document.querySelectorAll<HTMLElement>('.stage .mon')].find(el => el.querySelector('.label b')?.textContent === byId(q.get('select')!).name)?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      window.dispatchEvent(new PointerEvent('pointerup'));
    });
    if (q.get('view')) steps.push(() => fire('show-view', q.get('view')));
    if (q.get('lens')) steps.push(() => until(() => find('.lens select'), () => {
      const el = find<HTMLSelectElement>('.lens select')!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, q.get('lens'));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }));
    steps.forEach((step, i) => setTimeout(step, 150 * (i + 1)));
  });
}

const q = new URLSearchParams(location.search);
const pick = DEMOS[q.get('demo') ?? ''];
if (pick && !('__TAURI_INTERNALS__' in window)) install(pick(), q);
