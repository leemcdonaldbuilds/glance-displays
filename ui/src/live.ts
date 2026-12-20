// The join between the window and the real displays. Only used when running inside the app;
// in a plain browser the prototype data in data.ts is used.
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { TINTS, type Display, type Placement, type Scene } from './data';

export const LIVE = '__TAURI_INTERNALS__' in window;
export { invoke, listen };

interface RealDisplay { id: string; name: string; connector: string; active: boolean; primary: boolean; x: number; y: number; width: number; height: number; refresh_hz: number }
interface RealDdc { desktop_x: number; desktop_y: number; model: string | null; input: number | null; inputs: number[]; power: number | null }
export interface Snapshot { displays: RealDisplay[]; ddc: RealDdc[] }

const INPUT_NAMES: Record<string, string> = { '01': 'VGA', '03': 'DVI', '04': 'DVI 2', '0F': 'DisplayPort', '10': 'DisplayPort 2', '11': 'HDMI', '12': 'HDMI 2', '1B': 'USB-C' };
const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const tidy = (name: string) => name.replace(/^DELL /, 'Dell ').trim() || 'Display';

/** Lay what Windows reports over what the user has already named and coloured. */
export function merge(known: Display[], snap: Snapshot): Display[] {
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
        // The input it is on while we can talk to it must be this PC.
        return { code: c, label: before?.label ?? INPUT_NAMES[c] ?? `Input ${c}`, machine: c === now ? 'This PC' : before?.machine === 'This PC' ? undefined : before?.machine };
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
      input: now ?? (snap.ddc.length ? undefined : old?.input),
      face: old?.face,
      faces: old?.faces,
      presence: 'here',
      inUse: r.active,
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

/** First run: start from what is on the desk right now, plus one scene per single display. */
export function firstScenes(displays: Display[], snap: Snapshot): Scene[] {
  const now = currentLayout(snap);
  const on = displays.filter(d => now[d.id]?.on);
  const scenes: Scene[] = [{ id: 'all', name: on.length > 1 ? 'Everything' : on[0]?.name ?? 'My screens', icon: '', colour: '', layout: now }];
  if (on.length > 1) {
    for (const d of on) {
      const layout: Record<string, Placement> = {};
      for (const o of displays) layout[o.id] = o.id === d.id ? { x: 0, y: 0, on: true, primary: true } : { ...now[o.id], on: false, primary: undefined };
      scenes.push({ id: `only-${scenes.length}`, name: `Just ${d.name}`, icon: '', colour: '', layout });
    }
  }
  return scenes;
}

const onIds = (layout: Record<string, Placement>, among: string[]) => among.filter(id => layout[id]?.on).sort().join('|');

/** Which scene, if any, matches what Windows is doing now. Only displays Windows can see count. */
export function matching(scenes: Scene[], snap: Snapshot): string {
  const seen = snap.displays.map(d => d.id);
  const now = currentLayout(snap);
  const same = (s: Scene) => onIds(s.layout, seen) === onIds(now, seen);
  const exact = (s: Scene) => same(s) && seen.every(id => !now[id].on || (s.layout[id].x - origin(s).x === now[id].x && s.layout[id].y - origin(s).y === now[id].y));
  return (scenes.find(exact) ?? scenes.find(same))?.id ?? '';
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
