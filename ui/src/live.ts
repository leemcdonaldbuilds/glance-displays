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
      tint: old?.tint ?? TINTS[(known.length + out.length) % TINTS.length],
    });
  }
  // Displays we know but Windows cannot see: showing another computer, or off.
  for (const d of known) {
    if (!out.some(o => o.id === d.id)) out.push({ ...d, input: undefined, presence: d.share === 'none' ? 'off' : 'away' });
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
