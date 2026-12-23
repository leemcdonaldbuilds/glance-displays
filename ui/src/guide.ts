// The "Getting started" list: what is on it, and how Glance knows each item is done.
// An item ticks itself from what is really set up, so doing it any other way counts too.
import type { Display, Placement, Scene, Wiring } from './data';
import { setUsed } from './bits';
import { PC, SYSTEM, TRAY_MENU } from './os';

export type TaskId = 'screens' | 'scene' | 'switch' | 'phone' | 'computer' | 'cables' | 'sound';

/** Saved with the settings. Once done, an item stays done, even if the scene is later deleted. */
export interface Guide { done: TaskId[]; skipped: TaskId[]; hidden?: boolean; open?: boolean }

export interface Task { id: TaskId; title: string; text: string; icon: string }
export const TASKS: Task[] = [
  { id: 'screens', title: 'Check your screens', text: 'Give each one a name and a colour you will recognise.', icon: 'E7F4' },
  { id: 'scene', title: 'Build your first scene', text: 'Pick which screens are on for work, a game or a film.', icon: 'E710' },
  { id: 'switch', title: 'Switch to it', text: 'If you do not like it, Glance puts your screens back.', icon: 'E8AB' },
  { id: 'phone', title: 'Connect your phone', text: `Scan a code, then run this ${PC} from the sofa. Nothing to install.`, icon: 'E8EA' },
  { id: 'computer', title: 'Link another computer', text: 'Send monitors between them, and switch either one from the other.', icon: 'E977' },
  { id: 'cables', title: 'Draw your cables', text: 'Glance can then say which computer a monitor is showing.', icon: 'E8CE' },
  { id: 'sound', title: 'Star your speakers', text: `Their volume then sits in the sidebar and the ${TRAY_MENU}.`, icon: 'E767' },
];
export const task = (id: TaskId) => TASKS.find(t => t.id === id)!;

export interface Facts { scenes: Scene[]; peers: unknown[]; wiring: Wiring; favs: string[] }

/** What the setup itself shows has been done. Checking the screens and connecting a phone leave
 *  nothing behind in the settings, so App says when those happen. */
export function achieved({ scenes, peers, wiring, favs }: Facts): TaskId[] {
  const out: TaskId[] = [];
  if (scenes.length > 1) out.push('scene');
  // "Proven" is a layout the user switched to and kept. With one scene there is nothing to switch to.
  if (scenes.length > 1 && scenes.some(s => s.proven || s.provenAll?.length)) out.push('switch');
  if (peers.length) out.push('computer');
  if (wiring.machines.some(m => !m.self && wiring.links.some(l => l.from === m.id))) out.push('cables');
  if (favs.length) out.push('sound');
  return out;
}

export const tick = (g: Guide, ids: TaskId[]): Guide => {
  const fresh = ids.filter(id => !g.done.includes(id));
  return fresh.length ? { ...g, done: [...g.done, ...fresh], skipped: g.skipped.filter(id => !fresh.includes(id)) } : g;
};
export const remaining = (g: Guide) => TASKS.filter(t => !g.done.includes(t.id) && !g.skipped.includes(t.id));
export const counted = (g: Guide) => TASKS.filter(t => !g.skipped.includes(t.id));

/** The list as Glance starts. Someone who set Glance up before the list existed gets it folded
 *  away, with everything they already have ticked, or not at all when nothing is left. */
export function startGuide(saved: Guide | undefined, facts: Facts): Guide {
  if (saved) return tick({ ...saved, done: saved.done ?? [], skipped: saved.skipped ?? [] }, achieved(facts));
  const g = tick({ done: ['screens'], skipped: [], open: false }, achieved(facts));
  return remaining(g).length ? g : { ...g, hidden: true };
}

// ---- building a scene ----
export interface Idea { id: string; name: string; icon: string; pic: string; screens: (all: Display[], main: string) => string[] }
const tvs = (all: Display[]) => all.filter(d => d.kind === 'tv').map(d => d.id);
const monitors = (all: Display[]) => all.filter(d => d.kind !== 'tv').map(d => d.id);
const or = (list: string[], main: string) => (list.length ? list : [main]);
/** What people use screens for, with the screens each one probably wants. */
export const IDEAS: Idea[] = [
  { id: 'work', name: 'Work', icon: 'E821', pic: '/art/work-1.jpg', screens: (all, main) => or(monitors(all), main) },
  { id: 'focus', name: 'Focus', icon: 'E708', pic: '/art/focus-1.jpg', screens: (_, main) => [main] },
  { id: 'gaming', name: 'Gaming', icon: 'E7FC', pic: '/art/gaming-1.jpg', screens: (all, main) => or(tvs(all), main) },
  { id: 'film', name: 'Film night', icon: 'E768', pic: '/art/film-1.jpg', screens: (all, main) => or(tvs(all), main) },
  { id: 'calls', name: 'Calls', icon: 'E714', pic: '/art/calls-1.jpg', screens: (all, main) => or(monitors(all).slice(0, 2), main) },
];

/** The same layout with exactly these displays in use. */
export function withOnly(layout: Record<string, Placement>, displays: Display[], ids: string[]): Record<string, Placement> {
  const want = displays.filter(d => ids.includes(d.id));
  if (!want.length) return layout;
  let next = layout;
  for (const d of want) if (!next[d.id].on) next = setUsed(next, displays, d.id, true) ?? next;
  for (const d of displays) if (!ids.includes(d.id) && next[d.id].on) next = setUsed(next, displays, d.id, false) ?? next;
  return next;
}
export const mainOf = (layout: Record<string, Placement>, displays: Display[]) => (displays.find(d => layout[d.id]?.on && layout[d.id].primary) ?? displays.find(d => layout[d.id]?.on) ?? displays[0])?.id ?? '';

export const HIDE_HINT = `Settings, General brings it back.`;
export const SCREEN_TIPS = [
  { icon: 'E7E8', text: 'Turn it on, TVs too' },
  { icon: 'E8AB', text: `Switch its input to this ${PC}` },
  { icon: 'E950', text: `Press any switch box or KVM over to this ${PC}` },
  { icon: 'E8CE', text: `Check ${SYSTEM} can see it` },
];
