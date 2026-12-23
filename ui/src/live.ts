// The join between the window and the real displays. Only used when running inside the app;
// in a plain browser the prototype data in data.ts is used.
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { portId, TINTS, type Display, type Placement, type Scene, type Wiring } from './data';
import { OS, PC, SELF, SYSTEM_FIRST } from './os';

export const LIVE = '__TAURI_INTERNALS__' in window;
export { invoke, listen };

interface RealDisplay { id: string; name: string; connector: string; active: boolean; primary: boolean; x: number; y: number; width: number; height: number; refresh_hz: number }
interface RealDdc { desktop_x: number; desktop_y: number; model: string | null; input: number | null; inputs: number[]; power: number | null }
export interface Snapshot {
  displays: RealDisplay[]; ddc: RealDdc[]; ddc_problem?: 'missing' | 'no-i2c' | 'access' | 'access-rule' | 'access-norule';
  /** Linux: the mode each display runs, in real pixels, as [id, width, height]. */
  modes?: [string, number, number][];
}

/** Which system the app is running on (os.ts decides). */
export const PLATFORM = OS;
export const ON_WINDOWS = OS === 'windows';
/** The system at the start of a sentence or in a title: "Windows", "macOS", "Your desktop". */
export const SYSTEM_TITLE = SYSTEM_FIRST;
/** What this computer is called in the middle of a sentence: "this PC", "this Mac", "this computer". */
export const THIS_PC = `this ${PC}`;
/** Settings saved by a Linux build before it called itself "This computer" name it 'This PC'.
 *  Shown the new way away from Windows. */
export const machineName = <T extends string | undefined>(name: T): T => (ON_WINDOWS || !name ? name : (name.replace(/\bThis PC\b/g, SELF) as T));

const INPUT_NAMES: Record<string, string> = { '01': 'VGA', '03': 'DVI', '04': 'DVI 2', '0F': 'DisplayPort', '10': 'DisplayPort 2', '11': 'HDMI', '12': 'HDMI 2', '1B': 'USB-C' };
const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const tidy = (name: string) => name.replace(/^DELL /, 'Dell ').trim() || 'Display';

/** Monitors Glance has sent to a socket nothing is drawn on, and which socket. Many go on talking to this
 *  computer from there, and without this note the socket would be taken for this computer's own. */
export type Sent = Record<string, string>;

/** Lay what Windows reports over what the user has already named and coloured. */
export function merge(known: Display[], snap: Snapshot, sent: Sent = {}): Display[] {
  const out: Display[] = [];
  for (const r of snap.displays) {
    const old = known.find(d => d.id === r.id);
    const ddc = r.active ? snap.ddc.find(m => m.desktop_x === r.x && m.desktop_y === r.y) : undefined;
    const now = ddc?.input != null ? hex(ddc.input) : undefined;
    let inputs = old?.inputs;
    if (ddc && ddc.inputs.length > 1) {
      inputs = ddc.inputs.map(code => {
        const c = hex(code);
        const before = old?.inputs?.find(i => i.code === c);
        // A socket known to belong to another computer keeps that name. Some monitors go on talking
        // to this PC while they show the other one, so "we can read it" does not mean "it is ours".
        const theirs = (i?: { machine?: string; via?: string }) => !!i?.machine && i.machine !== SELF && !i.via;
        const away = theirs(old?.inputs?.find(i => i.code === now)) || sent[r.id] === now;
        return { code: c, label: before?.label ?? INPUT_NAMES[c] ?? `Input ${c}`, via: before?.via, machine: before?.via ? before.machine : theirs(before) || away ? before?.machine : c === now ? SELF : undefined };
      });
    }
    const isTv = /tv|bravia|sony|lg |samsung/i.test(r.name) && r.connector === 'HDMI';
    out.push({
      id: r.id,
      name: old?.name ?? tidy(r.name),
      model: tidy(r.name),
      kind: old?.kind ?? (isTv ? 'tv' : 'monitor'),
      w: r.active ? r.width : old?.w ?? 1920,
      h: r.active ? r.height : old?.h ?? 1080,
      hz: r.active ? Math.round(r.refresh_hz) : old?.hz ?? 60,
      connector: r.connector,
      share: old?.share === 'switchbox' ? 'switchbox' : inputs && inputs.length > 1 ? 'input' : old?.share ?? 'none',
      inputs,
      // A monitor only says which input it is on while Windows is using it. When it can't be asked,
      // the last answer stands, or a monitor sent to the Mac would look like it had come home.
      input: now ?? old?.input,
      sure: now !== undefined,
      face: old?.face,
      faces: old?.faces,
      // Things Glance learned or was told about this display. They are not in what Windows reports, so carry them over.
      net: old?.net,
      mac: old?.mac,
      netPower: old?.netPower,
      tvKey: old?.tvKey,
      tvPort: old?.tvPort,
      defaults: old?.defaults,
      caps: old?.caps,
      presence: 'here',
      inUse: r.active,
      // 4 and 5 are the two "off" answers a monitor can give. Most stop answering when off. Some carry on.
      asleep: ddc?.power === 4 || ddc?.power === 5 || undefined,
      tint: old?.tint ?? TINTS[(known.length + out.length) % TINTS.length],
    });
  }
  // Displays we know but Windows cannot see: showing another computer, or off.
  for (const d of known) {
    if (!out.some(o => o.id === d.id)) out.push({ ...d, input: undefined, inUse: false, presence: d.share === 'none' ? 'off' : 'away' });
  }
  return out.sort((a, b) => known.findIndex(d => d.id === a.id) - known.findIndex(d => d.id === b.id));
}

/** The layout Windows is using right now, in the shape scenes use. */
export function currentLayout(snap: Snapshot): Record<string, Placement> {
  const layout: Record<string, Placement> = {};
  let right = Math.max(0, ...snap.displays.filter(d => d.active).map(d => d.x + d.width));
  for (const d of snap.displays) {
    if (d.active) layout[d.id] = { x: d.x, y: d.y, on: true, primary: d.primary || undefined };
    else { layout[d.id] = { x: right, y: 0, on: false }; right += 1920; }
  }
  return layout;
}

/** Every scene needs a spot for every display, including ones that turned up later. */
export function fill(scenes: Scene[], displays: Display[]): Scene[] {
  return scenes.map(s => {
    const missing = displays.filter(d => !s.layout[d.id]);
    if (!missing.length) return s;
    const layout = { ...s.layout };
    let right = Math.max(0, ...displays.filter(d => layout[d.id]).map(d => layout[d.id].x + d.w));
    for (const d of missing) { layout[d.id] = { x: right, y: 0, on: false }; right += d.w; }
    return { ...s, layout };
  });
}

/** First run: one scene, matching what the screens are doing right now. People add the rest themselves. */
export function firstScenes(_displays: Display[], snap: Snapshot): Scene[] {
  return [{ id: 'all', name: 'Current', icon: '', colour: '', layout: currentLayout(snap) }];
}

const onIds = (layout: Record<string, Placement>, among: string[]) => among.filter(id => layout[id]?.on).sort().join('|');

/** Which scene, if any, matches what Windows is doing now. Only displays Windows can see count. */
export function matching(scenes: Scene[], snap: Snapshot): string {
  const seen = snap.displays.map(d => d.id);
  const now = currentLayout(snap);
  const same = (s: Scene) => onIds(s.layout, seen) === onIds(now, seen);
  const exact = (s: Scene) => same(s) && seen.every(id => !now[id].on || (s.layout[id].x - origin(s).x === now[id].x && s.layout[id].y - origin(s).y === now[id].y));
  // A scene that sets a resolution only counts as on while the screens really run at it. After a
  // change is undone, or the desktop puts back its own settings at login, it no longer is.
  const sized = (s: Scene) => modesFit(s, snap);
  // A scene left on Default resolution fits whatever the screens run at, so it would also match
  // while a scene that sets a resolution is on. The scene that says more about what is on screen
  // wins; among equals, the first in the list.
  const says = (s: Scene) => seen.filter(id => now[id]?.on && s.layout[id]?.on && s.layout[id].mode).length;
  const best = (list: Scene[]) => list.reduce<Scene | undefined>((a, s) => (!a || says(s) > says(a) ? s : a), undefined);
  return (best(scenes.filter(s => exact(s) && sized(s))) ?? best(scenes.filter(s => same(s) && sized(s))))?.id ?? '';
}

/** Whether every display a scene gives a resolution to is running at it now. Linux says which
 *  mode each display runs, and that settles it. Otherwise, sizes from Wayland desktops are in
 *  scaled units, so a mode counts as running when it is the reported size times one scale for
 *  both sides. That alone could not tell 1920 by 1200 at 200% from 1280 by 800 at 133%, and
 *  marked the wrong scene live. */
export function modesFit(scene: Scene, snap: Snapshot): boolean {
  return snap.displays.every(d => {
    const p = scene.layout[d.id];
    if (!d.active || !p?.on || !p.mode || !d.width || !d.height) return true;
    const real = snap.modes?.find(m => m[0] === d.id);
    if (real) return p.mode.width === real[1] && p.mode.height === real[2];
    const fits = (w: number, h: number) => { const rx = w / d.width, ry = h / d.height; return Math.abs(rx - ry) < 0.02 && rx > 0.99 && rx < 4.01; };
    const { width: w, height: h } = p.mode;
    if (p.rotation === 90 || p.rotation === 270) return fits(h, w);
    if (p.rotation === 0 || p.rotation === 180) return fits(w, h);
    return fits(w, h) || fits(h, w);
  });
}
const origin = (s: Scene) => Object.values(s.layout).find(p => p.on && p.primary) ?? Object.values(s.layout).find(p => p.on) ?? { x: 0, y: 0 };

/** What to send to Windows for a scene: only displays that are connected. */
export function targets(scene: Scene, displays: Display[]) {
  const usable = displays.filter(d => d.presence === 'here' && scene.layout[d.id]?.on);
  const primary = usable.find(d => scene.layout[d.id].primary) ?? usable[0];
  return usable.map(d => ({ id: d.id, x: scene.layout[d.id].x, y: scene.layout[d.id].y, primary: d.id === primary.id, width: null, height: null }));
}

/** Monitor Profile Switcher stores text as base64 of four-byte characters. */
const utf32 = (b64: string) => { const raw = atob(b64.trim()); let out = ''; for (let i = 0; i + 3 < raw.length; i += 4) out += String.fromCodePoint(raw.charCodeAt(i) | (raw.charCodeAt(i + 1) << 8) | (raw.charCodeAt(i + 2) << 16)); return out.replace(/\0+$/, ''); };

/** Turn Monitor Profile Switcher profiles into scenes, adding any displays we have not met yet (a TV that is off, say). */
export function importOld(files: [string, string][], displays: Display[], scenes: Scene[]): { displays: Display[]; scenes: Scene[]; added: number } {
  const ds = [...displays];
  const out = [...scenes];
  let added = 0;
  for (const [name, xml] of files) {
    if (out.some(s => s.name.toLowerCase() === name.toLowerCase())) continue;
    const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, ''), 'text/xml');
    const modes = [...doc.querySelectorAll('modeInfoArray > modeInfo')];
    const extra = [...doc.querySelectorAll('additionalInfo > MonitorAdditionalInfo')];
    const num = (el: Element | null | undefined, sel: string) => Number(el?.querySelector(sel)?.textContent ?? 0);
    const layout: Record<string, Placement> = {};
    for (const path of doc.querySelectorAll('pathInfoArray > DisplayConfigPathInfo')) {
      const src = modes[num(path, 'sourceInfo > modeInfoIdx')];
      const info = extra[num(path, 'targetInfo > modeInfoIdx')];
      const id = utf32(info?.querySelector('monitorDevicePath')?.textContent ?? '');
      if (!id || !src) continue;
      const [x, y, w, h] = [num(src, 'position > x'), num(src, 'position > y'), num(src, 'width'), num(src, 'height')];
      layout[id] = { x, y, on: true, primary: x === 0 && y === 0 ? true : undefined };
      // A TV can report a different hardware id on the same socket (other picture mode, new firmware).
      // Same socket and same model name means it is the same screen.
      const model0 = tidy(utf32(info.querySelector('monitorFriendlyDevice')?.textContent ?? ''));
      const twin = ds.find(d => d.id.toLowerCase() !== id.toLowerCase() && socket(d.id) === socket(id) && d.model === model0);
      if (twin && !ds.some(d => d.id.toLowerCase() === id.toLowerCase())) {
        layout[twin.id] = layout[id];
        delete layout[id];
        continue;
      }
      if (!ds.some(d => d.id.toLowerCase() === id.toLowerCase())) {
        const model = tidy(utf32(info.querySelector('monitorFriendlyDevice')?.textContent ?? ''));
        const tech = path.querySelector('targetInfo > outputTechnology')?.textContent ?? '';
        const tv = /tv/i.test(model);
        ds.push({ id, name: tv ? 'TV' : model, model, kind: tv ? 'tv' : 'monitor', w, h, hz: 60, connector: /hdmi/i.test(tech) ? 'HDMI' : /displayport/i.test(tech) ? 'DisplayPort' : 'Other', share: 'none', presence: 'off', tint: TINTS[ds.length % TINTS.length] });
      }
    }
    // ids can differ in letter case between tools; use the one we already know
    for (const id of Object.keys(layout)) {
      const known = ds.find(d => d.id.toLowerCase() === id.toLowerCase())?.id ?? id;
      if (known !== id) { layout[known] = layout[id]; delete layout[id]; }
    }
    if (!Object.keys(layout).length) continue;
    out.push({ id: `old-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, icon: '', colour: '', layout });
    added++;
  }
  return { displays: ds, scenes: fill(out, ds), added };
}

const socket = (id: string) => /UID\d+/i.exec(id)?.[0].toUpperCase() ?? id;

/** Remove a display the user no longer has. If another entry is the same screen under a new
 *  hardware id (same socket, same model), scenes that used the old one move to it. */
export function forget(id: string, displays: Display[], scenes: Scene[]): { displays: Display[]; scenes: Scene[] } {
  const gone = displays.find(d => d.id === id);
  const twin = gone && displays.find(d => d.id !== id && socket(d.id) === socket(id) && d.model === gone.model);
  return {
    displays: displays.filter(d => d.id !== id),
    scenes: scenes.map(s => {
      const { [id]: old, ...layout } = s.layout;
      if (twin && old?.on && !layout[twin.id]?.on) layout[twin.id] = old;
      return { ...s, layout };
    }).filter(s => Object.values(s.layout).some(p => p.on)),
  };
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

/** Start a wiring plan, carrying over anything the user already said about a socket ("Mac"). */
export function startWiring(saved: Wiring | undefined, displays: Display[]): Wiring {
  if (saved?.machines?.some(m => m.self)) return saved;
  const w: Wiring = { machines: [{ id: 'self', name: SELF, kind: OS === 'mac' ? 'mac' : 'pc', self: true }], switches: [], links: [] };
  for (const d of displays) for (const i of d.inputs ?? []) {
    if (!i.machine || i.machine === SELF || i.via) continue;
    let m = w.machines.find(x => x.name === i.machine);
    if (!m) { m = { id: `m-${w.machines.length}`, name: i.machine, kind: /mac/i.test(i.machine) ? 'mac' : /laptop/i.test(i.machine) ? 'laptop' : /console/i.test(i.machine) ? 'console' : 'other' }; w.machines.push(m); }
    w.links.push({ from: m.id, to: portId(d.id, i.code) });
  }
  return w;
}

/** Computers that can reach a socket, straight or through a switch. */
function feeding(w: Wiring, port: string): { ids: string[]; via?: string } {
  const link = w.links.find(l => l.to === port);
  if (!link) return { ids: [] };
  const sw = w.switches.find(s => s.id === link.from);
  return sw ? { ids: w.links.filter(l => l.to === sw.id).map(l => l.from), via: sw.name } : { ids: [link.from] };
}

/** Keep this PC's own cables right: the socket a screen in use is on must lead to this PC.
 *  Cables the user drew are left alone; only Glance's own guesses are moved or added. */
export function autoWire(w: Wiring, displays: Display[]): Wiring {
  let links = w.links;
  for (const d of displays) {
    if (!d.inUse || (d.inputs?.length && !d.input)) continue;
    const now = portId(d.id, d.inputs?.length ? d.input! : '');
    // An earlier guess for this screen on another socket is out of date (the cable was moved).
    links = links.filter(l => !(l.auto && l.to.startsWith(d.id + '::') && l.to !== now));
    const cable = links.find(l => l.to === now);
    const box = cable && w.switches.find(s => s.id === cable.from);
    if (box) {
      // The socket is fed by a switch, so this PC must be one of the things on that switch.
      if (!links.some(l => l.from === 'self' && l.to === box.id)) links = [...links, { from: 'self', to: box.id, auto: true }];
    } else if (!cable) {
      links = [...links, { from: 'self', to: now, auto: true }];
    }
  }
  return JSON.stringify(links) === JSON.stringify(w.links) ? w : { ...w, links };
}

/** Is this monitor showing another computer while still answering this one? True when the socket
 *  it is on is cabled to someone else and not to this PC, or Glance sent it to a bare one. */
export function showingOther(d: Display, w: Wiring, sent: Sent = {}): boolean {
  if (!d.inputs?.length || !d.input) return false;
  const f = feeding(w, portId(d.id, d.input));
  if (sent[d.id] === d.input && !f.ids.includes('self')) return true;
  return !f.ids.includes('self') && f.ids.some(x => x !== 'self');
}

/** What a linked computer says about a screen both computers share. */
export interface Told { peer: string; input?: string; using: boolean; /** Our id for the linked computer, and its own id for the screen. */ from?: string; theirs?: string }

/**
 * Use a linked computer's word for a monitor this one can't ask. If the other computer read the
 * input itself, that is the answer. If it only says "I am using it", the monitor is on whichever
 * socket the cable map gives to that computer.
 */
export function fromPeer(d: Display, w: Wiring, told?: Told): Display {
  if (!told || d.sure || !d.inputs?.length) return d;
  if (told.input && d.inputs.some(i => i.code === told.input)) return told.input === d.input ? d : { ...d, input: told.input };
  if (!told.using) return d;
  const theirs = d.inputs.filter(i => { const f = feeding(w, portId(d.id, i.code)); return f.ids.length > 0 && !f.ids.includes('self'); });
  const named = theirs.filter(i => feeding(w, portId(d.id, i.code)).ids.some(id => w.machines.find(m => m.id === id)?.name.toLowerCase() === told.peer.toLowerCase()));
  const pick = named.length === 1 ? named[0] : theirs.length === 1 ? theirs[0] : undefined;
  return pick && pick.code !== d.input ? { ...d, input: pick.code } : d;
}

/** Write the wiring onto the displays, so menus can say "Send to the Mac" and know what is shared. */
export function labelFromWiring(displays: Display[], w: Wiring): Display[] {
  const name = (id: string) => w.machines.find(m => m.id === id)?.name;
  return displays.map(d => {
    const boxed = (d.inputs?.length ? d.inputs.map(i => i.code) : ['']).some(c => feeding(w, portId(d.id, c)).via);
    const inputs = d.inputs?.map(i => {
      const f = feeding(w, portId(d.id, i.code));
      const others = f.ids.filter(x => x !== 'self').map(name).filter(Boolean) as string[];
      // Through a switch box the socket carries whichever computer the box has picked, this one included.
      const boxNames = f.via ? [...(f.ids.includes('self') ? [SELF] : []), ...others].join(' or ') || undefined : undefined;
      const machine = f.via ? boxNames : d.inUse && i.code === d.input && !others.length ? SELF : others.length ? others.join(' or ') : f.ids.includes('self') ? SELF : undefined;
      return machine === (i.machine ?? undefined) && f.via === (i.via ?? undefined) ? i : { ...i, machine, via: f.via }; // null and missing are the same thing here
    });
    const share: Display['share'] = !d.inputs?.length && boxed ? 'switchbox' : inputs && inputs.length > 1 ? 'input' : boxed ? 'switchbox' : 'none';
    const same = share === d.share && (inputs ?? []).every((i, n) => i === d.inputs![n]);
    return same ? d : { ...d, inputs, share };
  });
}

/** The size a display has in a scene, after the scene's own resolution and rotation. */
export function sizedIn(p: Placement | undefined, d: Display): { w: number; h: number; hz: number } {
  const mode = p?.mode ?? d.defaults?.mode;
  const turned = [90, 270].includes(p?.rotation ?? d.defaults?.rotation ?? 0);
  const [w, h] = mode ? [mode.width, mode.height] : [d.w, d.h];
  return turned ? { w: h, h: w, hz: mode?.hz ?? d.hz } : { w, h, hz: mode?.hz ?? d.hz };
}

/** Resolution, rotation and text size to set for each display when a scene starts. */
export function tuningFor(scene: Scene, displays: Display[]) {
  return displays.filter(d => d.presence === 'here' && scene.layout[d.id]?.on).map(d => {
    const p = scene.layout[d.id];
    return { id: d.id, mode: p.mode ?? d.defaults?.mode ?? null, rotation: p.rotation ?? d.defaults?.rotation ?? null, scale: p.scale ?? d.defaults?.scale ?? null };
  });
}
