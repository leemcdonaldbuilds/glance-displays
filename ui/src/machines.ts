// What linked computers tell each other, and the rules for changing one from another.
//
// Everything here is plain working out: no window, no network, no React. The main window uses it
// to say what this computer is doing and to check changes sent to it. Another Glance uses it to
// read that. Only types are imported, so the tests can run it on its own (test/machines.test.ts).
import type { Display, Placement, Scene, Wiring } from './data';

// ---------------------------------------------------------------------------
// What a computer says about itself, on /api/state. Everything with a question mark is missing
// from Glance 0.2.3 and older.
// ---------------------------------------------------------------------------
export type Input = NonNullable<Display['inputs']>[number];
export interface PeerDisplay { id: string; name: string; model?: string; kind?: 'monitor' | 'tv'; tint?: string; w?: number; h?: number; presence: Display['presence']; input?: string; sure?: boolean; using?: boolean; asleep?: boolean; power?: boolean; inputs?: (Input & { /** A computer linked to that one is on this socket. */ linked?: boolean })[] }
export interface PeerScene { id: string; name: string; active: boolean; hotkey?: string; art?: Scene['art']; layout?: Scene['layout']; /** It has a picture ready at /api/art/<id>. `v` changes with the picture, `glyph` is the icon on top of it. */ pic?: { v: string; glyph?: string } }
export interface PeerSound { id: string; name: string; default: boolean; volume?: number | null; muted?: boolean; cap?: number }
export interface PeerState { name?: string; version?: string; os?: string; /** What this version can do beyond scenes, inputs and power. */ can?: string[]; /** Changes whenever the setup does. */ rev?: string; scenes: PeerScene[]; displays: PeerDisplay[]; sounds?: PeerSound[] }

/** A linked computer as the window and the tray menu show it. Never holds its link, which contains its key. */
export interface Machine { id: string; name: string; /** undefined while it has not answered yet. */ ok?: boolean; why?: string; state: PeerState; /** Per screen of theirs: whether "Bring back" can work, and through whom. */ shared: Shared[]; /** Their sockets with no linked computer on them. */ others: Others[] }
export const able = (m: Pick<Machine, 'state'>, what: string) => !!m.state.can?.includes(what);
/** 'inputs': says which sockets have a linked computer on them, and can be sent to one with nothing on it
 *  without taking that socket for its own. */
export const ABILITIES = ['config', 'sound', 'inputs'];

/** Each computer calls itself "This PC", "This Mac" or (Linux) "This computer" in its own list of what is plugged in. */
export const isSelf = (machine?: string) => /^This (PC|Mac|computer)$/.test(machine ?? '');

// ---------------------------------------------------------------------------
// Screens two computers share: where each one is, and where it can go
// ---------------------------------------------------------------------------
/** One place a screen can be put. `via` means a switch box sits between, and the box picks the computer. */
export interface Stop { code: string; to: string; label: string; via?: string }
export interface Shared {
  id: string; name: string; tint: string; place: 'here' | 'away' | 'lost' | 'off'; status: string;
  /** The computer it is showing, while it is away. */
  at?: string;
  stops: Stop[];
  back?: { code: string; /** The linked computer that will be asked to hand it over. */ through?: string };
  /** Why it cannot be fetched from here. */
  hint?: string;
}
type Movable = Pick<Display, 'id' | 'name' | 'presence'> & { kind?: string; tint?: string; inputs?: Display['inputs']; input?: string; asleep?: boolean; sure?: boolean; inUse?: boolean; using?: boolean };

/** The socket this computer is on: one wired straight to it, or failing that one a switch box feeds. */
export const homeSocket = (d: { inputs?: Display['inputs'] }) => d.inputs?.find(i => isSelf(i.machine)) ?? d.inputs?.find(i => i.via && i.machine?.split(' or ').some(isSelf));

export type IsLinked = (i: Input & { linked?: boolean }) => boolean;
const others = (i: Input) => !!i.machine && !isSelf(i.machine);

/** The names in this computer's own cable drawing that are linked computers, in lower case. A linked
 *  computer may be drawn under another name, so a monitor both of them have settles it: the socket it calls
 *  its own is the one it is on. If one still cannot be told apart, every computer in the drawing counts,
 *  which keeps its button where people look for it. */
export function linkedNames(peers: { name: string; displays: PeerDisplay[] }[], mine: Display[], machines: Wiring['machines']): Set<string> {
  const names = new Set<string>();
  let lost = false;
  for (const p of peers) {
    names.add(p.name.toLowerCase());
    let placed = machines.some(m => !m.self && m.name.toLowerCase() === p.name.toLowerCase());
    for (const t of p.displays) {
      const code = homeSocket(t)?.code;
      const inp = code && twin(t, p.displays, mine)?.inputs?.find(i => i.code === code);
      if (inp && others(inp) && !inp.via) { names.add(inp.machine!.toLowerCase()); placed = true; }
    }
    lost ||= !placed;
  }
  if (lost) for (const m of machines) if (!m.self && ['pc', 'mac', 'laptop'].includes(m.kind)) names.add(m.name.toLowerCase());
  return names;
}
/** Is a linked computer on this socket? A switch box can put one of several there. */
export const linkedBy = (names: Set<string>): IsLinked => i => !!i.linked || (others(i) && i.machine!.split(' or ').some(m => names.has(m.toLowerCase())));

/** A socket for the quiet "Other inputs" list. */
export interface Socket { code: string; name: string; detail?: string; /** The monitor is showing it. */ now: boolean }
export interface Others { id: string; name: string; /** No send or bring back row above it, so it has to say which monitor it is. */ alone: boolean; sockets: Socket[] }

/** Each monitor's own sockets that no linked computer is on: bare ones, and ones with something that is only
 *  drawn. Left out when the monitor cannot be told to change input right now. `own` is what to call
 *  the computer the monitors belong to, listed only when there is no Bring back button to do its job. */
export function otherInputs(displays: Movable[], linked: IsLinked, own: string): Others[] {
  return displays.flatMap(d => {
    if (d.kind === 'tv' || !d.inputs || d.presence === 'off' || d.asleep) return [];
    if (!d.sure && !(d.presence === 'here' && (d.inUse || d.using))) return []; // it only takes orders over a live cable
    const home = homeSocket(d);
    const mine = (i: Input) => isSelf(i.machine) || i === home;
    const alone = !d.inputs.some(i => !mine(i) && linked(i));
    const free = d.inputs.filter(i => !mine(i) && !linked(i));
    if (!free.length) return [];
    return [{
      id: d.id, name: d.name, alone,
      sockets: d.inputs.filter(i => free.includes(i) || (alone && mine(i))).map(i => {
        const socket = i.via ? `${i.label}, through ${i.via}` : i.label;
        return { code: i.code, name: isSelf(i.machine) ? own : i.machine ?? socket, detail: i.machine ? socket : undefined, now: i.code === d.input };
      }),
    }];
  });
}

export function sharedScreens(displays: Movable[], reach: (d: Movable) => { ok: boolean; through?: string; hint?: string }, linked: IsLinked = () => true): Shared[] {
  return displays.filter(d => d.kind !== 'tv' && d.inputs?.some(i => others(i) && linked(i))).map(d => {
    const base = { id: d.id, name: d.name, tint: d.tint ?? '#c0c0c0', stops: [] as Stop[] };
    if (d.presence === 'off' || (d.presence === 'here' && d.asleep)) return { ...base, place: 'off' as const, status: 'Switched off' };
    if (d.presence === 'here') {
      const stops = d.inputs!.filter(i => others(i) && linked(i) && i.code !== d.input).map(i => ({ code: i.code, to: i.machine!, label: i.label, via: i.via ?? undefined }));
      return { ...base, place: 'here' as const, status: d.inUse || d.using ? 'In use' : 'Connected, not in use', stops };
    }
    const on = d.inputs!.find(i => i.code === d.input);
    const at = on?.machine ?? on?.label; // a socket nothing is drawn on is known by its label
    const away = !!at && !isSelf(at);
    const home = homeSocket(d);
    const r = home ? reach(d) : { ok: false, hint: 'Glance does not know which socket this computer is on. Set it in Computers and cables' };
    return { ...base, place: away ? 'away' as const : 'lost' as const, at: away ? at : undefined, status: away ? `Showing ${at}` : 'Not connected', back: r.ok ? { code: home!.code, through: r.through } : undefined, hint: r.ok ? undefined : r.hint };
  });
}

/** The same screen as another computer knows it. Matched by model, and only when each side has
 *  exactly one of that model, so two identical monitors are never mixed up. */
export function twin<T extends { model?: string; kind?: string }>(theirs: { model?: string }, theirList: { model?: string }[], mine: T[]): T | undefined {
  if (!theirs.model || theirList.filter(x => x.model === theirs.model).length !== 1) return undefined;
  const same = mine.filter(d => d.kind !== 'tv' && d.model === theirs.model);
  return same.length === 1 ? same[0] : undefined;
}

// ---------------------------------------------------------------------------
// The setup, as another computer may see and change it
// ---------------------------------------------------------------------------
export interface PubScene { id: string; name: string; hotkey?: string; art?: Scene['art']; audio?: Scene['audio']; layout: Scene['layout'] }
export interface PubDisplay { id: string; name: string; tint: string; defaults?: Display['defaults']; netPower?: Display['netPower'] }
export interface PubSettings { guard: boolean; askTvs: boolean; checkUpdates: boolean }
export interface PubSound { favs: string[]; prefs: Record<string, { name?: string; cap?: number }> }
/** Every part carries a mark of what it said when it was read. A change has to quote it back. */
export interface Item<T> { rev: string; value: T }
export interface Config {
  rev: string;
  scenes: Item<PubScene>[]; displays: Item<PubDisplay>[]; settings: Item<PubSettings>; sound: Item<PubSound>; wiring: Item<Wiring>;
  /** For drawing only: what each screen is and offers, and every sound output. */
  screens: Pick<Display, 'id' | 'model' | 'kind' | 'connector' | 'w' | 'h' | 'hz' | 'caps' | 'inputs' | 'share'>[];
  outputs: PeerSound[];
}
export interface Setup { scenes: Scene[]; displays: Display[]; settings: PubSettings; sound: PubSound; wiring: Wiring; outputs: PeerSound[] }
export type Kind = 'scene' | 'display' | 'settings' | 'sound' | 'wiring';
/** One change. `rev` is the mark the part had when it was read, or null for a scene that is new.
 *  `value` null deletes the scene. */
export interface Change { what: Kind; id?: string; rev: string | null; value: unknown }

/** The same thing always gives the same text, whatever order its fields were set in. */
function steady(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(steady).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter(k => (v as Record<string, unknown>)[k] != null).map(k => `${JSON.stringify(k)}:${steady((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
export function mark(v: unknown): string {
  let a = 2166136261, b = 5381;
  for (const c of steady(v)) { const n = c.codePointAt(0)!; a = Math.imul(a ^ n, 16777619) >>> 0; b = (Math.imul(b, 33) + n) >>> 0; }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
const item = <T>(value: T): Item<T> => ({ rev: mark(value), value });

const OWN = 'own-picture'; // stands in for a picture the owner chose from their files, which is not part of the setup sent over the network. A phone gets a small copy, see phonePics.ts
const bundled = (src: string) => /^\/art\/[\w-]+\.jpg$/.test(src);
const pubArt = (a: Scene['art']): Scene['art'] => (a?.kind === 'image' && !bundled(a.src) ? { ...a, src: OWN } : a);
export const drawable = (a: Scene['art']): Scene['art'] => (a?.kind === 'image' && !bundled(a.src) ? { kind: 'icon', glyph: a.glyph ?? 'E7F4' } : a);
export const pubScene = (s: Scene): PubScene => ({ id: s.id, name: s.name, hotkey: s.hotkey, art: pubArt(s.art), audio: s.audio, layout: s.layout });
/** Leaves out everything that is this computer's own business: a TV's pass, network addresses, pictures of screens. */
export const pubDisplay = (d: Display): PubDisplay => ({ id: d.id, name: d.name, tint: d.tint, defaults: d.defaults, netPower: d.netPower });

export function configOf(s: Setup): Config {
  const parts = {
    scenes: s.scenes.map(x => item(pubScene(x))), displays: s.displays.map(x => item(pubDisplay(x))),
    settings: item(s.settings), sound: item(s.sound), wiring: item(s.wiring),
  };
  return {
    rev: mark([parts.scenes.map(x => x.rev), parts.displays.map(x => x.rev), parts.settings.rev, parts.sound.rev, parts.wiring.rev]), ...parts,
    screens: s.displays.map(d => ({ id: d.id, model: d.model, kind: d.kind, connector: d.connector, w: d.w, h: d.h, hz: d.hz, caps: d.caps, inputs: d.inputs, share: d.share })),
    outputs: s.outputs,
  };
}

/** What this computer publishes about itself. The phone page and every linked computer read it. */
export function stateOf(s: Setup, now: { name: string; version: string; os: string; active: string; linked?: IsLinked }, pics: Record<string, string> = {}): PeerState {
  const starred = s.outputs.filter(o => s.sound.favs.includes(o.id) || o.default);
  return {
    name: now.name, version: now.version, os: now.os, can: ABILITIES, rev: configOf(s).rev,
    scenes: s.scenes.map(x => ({ id: x.id, name: x.name, active: x.id === now.active, hotkey: x.hotkey, art: drawable(x.art), layout: Object.fromEntries(Object.entries(x.layout).map(([id, p]) => [id, { x: p.x, y: p.y, on: p.on, primary: p.primary }])), ...(pics[x.id] && x.art?.kind === 'image' ? { pic: { v: pics[x.id], glyph: x.art.glyph } } : {}) })),
    displays: s.displays.map(d => ({ id: d.id, name: d.name, model: d.model, kind: d.kind, tint: d.tint, w: d.w, h: d.h, presence: d.presence, input: d.input, sure: !!d.sure, using: d.presence === 'here' && !!d.inUse, asleep: !!d.asleep, power: d.kind === 'tv' ? !!(d.net && d.netPower) : d.presence === 'here' && !!(d.sure || d.asleep), inputs: d.inputs?.map(i => (now.linked?.(i) ? { ...i, linked: true } : i)) })),
    sounds: starred.map(o => ({ id: o.id, name: s.sound.prefs[o.id]?.name?.trim() || o.name, default: o.default, volume: o.volume, muted: o.muted, cap: s.sound.prefs[o.id]?.cap })),
  };
}
/** A linked computer's scene and screens in the shape the drawing code wants. Null from an older Glance, which does not send layouts. */
export function pictureOf(sc: PeerScene, displays: PeerDisplay[]): { scene: Scene; displays: Display[] } | null {
  if (!sc.layout) return null;
  const ds = displays.filter(d => d.w && d.h && sc.layout![d.id]);
  if (!ds.length) return null;
  return { scene: { id: sc.id, name: sc.name, icon: '', colour: '', art: sc.art ?? undefined, layout: sc.layout }, displays: ds.map(d => ({ ...d, model: d.model ?? '', kind: d.kind ?? 'monitor', w: d.w!, h: d.h!, hz: 60, connector: '', share: 'none', tint: d.tint ?? '#c0c0c0', inUse: d.using })) };
}

// ---- checking what was sent -------------------------------------------------
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && !/[\u0000-\u001f]/.test(v);
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const turn = (v: unknown) => v === 0 || v === 90 || v === 180 || v === 270;
class Bad extends Error {}
const need = (ok: boolean, why: string) => { if (!ok) throw new Bad(why); };

function readMode(v: unknown) {
  if (v == null) return undefined;
  need(obj(v) && num(v.width, 320, 16384) && num(v.height, 200, 16384) && num(v.hz, 1, 1000), 'That is not a screen size');
  const m = v as { width: number; height: number; hz: number };
  return { width: m.width, height: m.height, hz: m.hz };
}
function readTuning(v: Record<string, unknown>) {
  need(v.scale == null || num(v.scale, 50, 500), 'That is not a scale');
  need(v.rotation == null || turn(v.rotation), 'That is not a rotation');
  const out: { mode?: { width: number; height: number; hz: number }; scale?: number; rotation?: number } = {};
  const mode = readMode(v.mode);
  if (mode) out.mode = mode;
  if (v.scale != null) out.scale = v.scale as number;
  if (v.rotation != null) out.rotation = v.rotation as number;
  return out;
}
function readScene(v: unknown, id: string, old: Scene | undefined, s: Setup): Scene {
  need(obj(v) && text(v.name, 60) && !!(v.name as string).trim(), 'A scene needs a name');
  const p = v as Record<string, unknown>;
  need(obj(p.layout), 'A scene needs a layout');
  const layout: Record<string, Placement> = {};
  for (const d of s.displays) {
    const q = (p.layout as Record<string, unknown>)[d.id];
    if (q == null) { layout[d.id] = old?.layout[d.id] ?? { x: 0, y: 0, on: false }; continue; }
    need(obj(q) && num(q.x, -1e6, 1e6) && num(q.y, -1e6, 1e6) && typeof q.on === 'boolean', 'That layout is not one Glance understands');
    const r = q as Record<string, unknown>;
    layout[d.id] = { x: Math.round(r.x as number), y: Math.round(r.y as number), on: r.on as boolean, ...(r.primary === true ? { primary: true } : {}), ...readTuning(r) };
  }
  need(Object.values(layout).some(q => q.on), 'A scene needs at least one screen');
  need(p.hotkey == null || (text(p.hotkey, 40) && /^((Ctrl|Alt|Shift|Cmd) \+ )+[A-Za-z0-9]+$/.test(p.hotkey as string)), 'That is not a shortcut');
  let art = old?.art;
  const a = p.art as Record<string, unknown> | null | undefined;
  if (a == null) art = undefined;
  else {
    need(obj(a) && (a.kind === 'layout' || a.kind === 'icon' || a.kind === 'image') && (a.glyph == null || (text(a.glyph, 4) && /^[EF][0-9A-F]{3}$/.test(a.glyph as string))), 'That is not a picture Glance knows');
    const glyph = (a.glyph as string | undefined) ?? undefined;
    if (a.kind === 'layout') art = { kind: 'layout' };
    else if (a.kind === 'icon') { need(!!glyph, 'That is not an icon'); art = { kind: 'icon', glyph: glyph! }; }
    else if (a.src === OWN) { need(old?.art?.kind === 'image', 'That picture is only on the other computer'); art = { kind: 'image', src: (old!.art as { src: string }).src, ...(glyph ? { glyph } : {}) }; }
    else { need(typeof a.src === 'string' && bundled(a.src), 'That is not a picture Glance knows'); art = { kind: 'image', src: a.src as string, ...(glyph ? { glyph } : {}) }; }
  }
  let audio: Scene['audio'];
  if (p.audio != null) { const u = p.audio as Record<string, unknown>; need(obj(u) && text(u.id, 400) && text(u.name, 200), 'That is not a sound output'); audio = { id: u.id as string, name: u.name as string }; }
  return { icon: '', colour: '', ...old, id, name: (p.name as string).trim(), hotkey: (p.hotkey as string | null) ?? undefined, art, audio, layout };
}
function readDisplay(v: unknown, old: Display): Display {
  need(obj(v) && text(v.name, 60) && !!(v.name as string).trim() && typeof v.tint === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.tint), 'A screen needs a name and a colour');
  const p = v as Record<string, unknown>;
  need(p.defaults == null || obj(p.defaults), 'Those are not screen settings');
  need(p.netPower == null || p.netPower === 'on' || p.netPower === 'both', 'That is not a choice for a TV');
  return { ...old, name: (p.name as string).trim(), tint: p.tint as string, defaults: p.defaults == null ? undefined : readTuning(p.defaults as Record<string, unknown>), netPower: old.kind === 'tv' ? (p.netPower as Display['netPower']) ?? undefined : old.netPower };
}
function readSettings(v: unknown): PubSettings {
  need(obj(v) && [v.guard, v.askTvs, v.checkUpdates].every(x => typeof x === 'boolean'), 'Those are not settings');
  const p = v as unknown as PubSettings;
  return { guard: p.guard, askTvs: p.askTvs, checkUpdates: p.checkUpdates };
}
function readSound(v: unknown): PubSound {
  need(obj(v) && Array.isArray(v.favs) && v.favs.length <= 200 && v.favs.every(f => text(f, 400)) && obj(v.prefs) && Object.keys(v.prefs).length <= 200, 'Those are not sound settings');
  const prefs: PubSound['prefs'] = {};
  for (const [id, p] of Object.entries((v as { prefs: Record<string, unknown> }).prefs)) {
    need(text(id, 400) && obj(p) && (p.name == null || text(p.name, 60)) && (p.cap == null || num(p.cap, 0.05, 1)), 'Those are not sound settings');
    const q = p as { name?: string; cap?: number };
    prefs[id] = { ...(q.name != null ? { name: q.name } : {}), ...(q.cap != null ? { cap: q.cap } : {}) };
  }
  return { favs: [...(v as { favs: string[] }).favs], prefs };
}
function readWiring(v: unknown): Wiring {
  const bad = 'That is not a cable plan';
  need(obj(v) && Array.isArray(v.machines) && Array.isArray(v.switches) && Array.isArray(v.links) && v.machines.length <= 40 && v.switches.length <= 40 && v.links.length <= 400, bad);
  const p = v as unknown as Wiring;
  need(p.machines.filter(m => m?.self).length === 1, bad);
  const machines = p.machines.map(m => { need(obj(m) && text(m.id, 80) && text(m.name, 60) && ['pc', 'mac', 'laptop', 'console', 'other'].includes(m.kind as string), bad); return { id: m.id, name: m.name, kind: m.kind, ...(m.self ? { self: true } : {}) }; });
  const switches = p.switches.map(m => { need(obj(m) && text(m.id, 80) && text(m.name, 60), bad); return { id: m.id, name: m.name }; });
  const links = p.links.map(l => { need(obj(l) && text(l.from, 500) && text(l.to, 500), bad); return { from: l.from, to: l.to, ...(l.auto ? { auto: true } : {}) }; });
  const places: NonNullable<Wiring['places']> = {};
  for (const [k, q] of Object.entries(p.places ?? {})) { need(text(k, 500) && obj(q) && num(q.x, -1e5, 1e5) && num(q.y, -1e5, 1e5), bad); places[k] = { x: q.x as number, y: q.y as number }; }
  return { machines, switches, links, ...(p.places ? { places } : {}) };
}

export type Outcome = { code: 200; setup: Setup } | { code: 409; clashes: string[] } | { code: 422; why: string };
export const keyOf = (c: { what: Kind; id?: string }) => (c.id ? `${c.what}:${c.id}` : c.what);

/**
 * Make the changes another computer asked for, or none of them. Each one names the mark of the
 * part it was made from. If that part has changed since, by hand here or from a third computer,
 * nothing is changed and the answer names the parts that clash.
 */
export function change(s: Setup, asked: unknown): Outcome {
  if (!Array.isArray(asked) || !asked.length || asked.length > 200 || !asked.every(c => obj(c) && typeof c.what === 'string')) return { code: 422, why: 'Glance did not understand that change' };
  const list = asked as Change[];
  const now = configOf(s);
  const revOf = (c: Change): string | null | undefined =>
    c.what === 'scene' ? now.scenes.find(x => x.value.id === c.id)?.rev ?? null : c.what === 'display' ? now.displays.find(x => x.value.id === c.id)?.rev ?? null
    : c.what === 'settings' || c.what === 'sound' || c.what === 'wiring' ? now[c.what].rev : undefined;
  if (list.some(c => revOf(c) === undefined)) return { code: 422, why: 'Glance did not understand that change' };
  const clashes = list.filter(c => revOf(c) !== (c.rev ?? null)).map(keyOf);
  if (clashes.length) return { code: 409, clashes };
  try {
    let out = { ...s };
    for (const c of list) {
      if (c.what === 'scene') {
        need(text(c.id, 80) && !!c.id, 'That scene has no id');
        const old = out.scenes.find(x => x.id === c.id);
        if (c.value === null) out = { ...out, scenes: out.scenes.filter(x => x.id !== c.id) };
        else { const next = readScene(c.value, c.id!, old, out); out = { ...out, scenes: old ? out.scenes.map(x => (x === old ? next : x)) : [...out.scenes, next] }; }
      } else if (c.what === 'display') {
        const old = out.displays.find(x => x.id === c.id);
        need(!!old, 'That screen is not known there');
        const next = readDisplay(c.value, old!);
        out = { ...out, displays: out.displays.map(x => (x === old ? next : x)) };
      } else if (c.what === 'settings') out = { ...out, settings: readSettings(c.value) };
      else if (c.what === 'sound') out = { ...out, sound: readSound(c.value) };
      else out = { ...out, wiring: readWiring(c.value) };
    }
    need(out.scenes.length > 0 && out.scenes.length <= 100, 'A computer needs at least one scene');
    return { code: 200, setup: out };
  } catch (e) {
    if (e instanceof Bad) return { code: 422, why: e.message };
    throw e;
  }
}

// ---------------------------------------------------------------------------
// The other side: editing a copy of a linked computer's setup
// ---------------------------------------------------------------------------
export interface Draft { scenes: PubScene[]; displays: PubDisplay[]; settings: PubSettings; sound: PubSound; wiring: Wiring }
export const draftOf = (c: Config): Draft => ({ scenes: c.scenes.map(x => x.value), displays: c.displays.map(x => x.value), settings: c.settings.value, sound: c.sound.value, wiring: c.wiring.value });

const partsOf = (c: Config) => new Map<string, Item<unknown>>([
  ...c.scenes.map(x => [`scene:${x.value.id}`, x] as const), ...c.displays.map(x => [`display:${x.value.id}`, x] as const),
  ['settings', c.settings], ['sound', c.sound], ['wiring', c.wiring],
]);

/** What was edited, as changes to send. */
export function changesOf(base: Config, d: Draft): Change[] {
  const parts = partsOf(base);
  const out: Change[] = [];
  const look = (what: Kind, id: string | undefined, value: unknown) => {
    const was = parts.get(keyOf({ what, id }));
    if (!was || was.rev !== mark(value)) out.push({ what, id, rev: was?.rev ?? null, value });
  };
  d.scenes.forEach(s => look('scene', s.id, s));
  base.scenes.filter(s => !d.scenes.some(x => x.id === s.value.id)).forEach(s => out.push({ what: 'scene', id: s.value.id, rev: s.rev, value: null }));
  d.displays.forEach(x => look('display', x.id, x));
  look('settings', undefined, d.settings);
  look('sound', undefined, d.sound);
  look('wiring', undefined, d.wiring);
  return out;
}

function lay(d: Draft, list: Change[]): Draft {
  let out = { ...d };
  for (const c of list) {
    if (c.what === 'scene') {
      const v = c.value as PubScene | null;
      out = { ...out, scenes: !v ? out.scenes.filter(x => x.id !== c.id) : out.scenes.some(x => x.id === c.id) ? out.scenes.map(x => (x.id === c.id ? v : x)) : [...out.scenes, v] };
    } else if (c.what === 'display') out = { ...out, displays: out.displays.map(x => (x.id === c.id ? (c.value as PubDisplay) : x)) };
    else out = { ...out, [c.what]: c.value };
  }
  return out;
}

/** The setup changed over there while it was being edited here. Carry the edits over to the new
 *  copy, and name the parts both sides changed, which only a person can settle. */
export function carry(base: Config, d: Draft, fresh: Config): { draft: Draft; clashes: string[] } {
  const now = partsOf(fresh);
  const mine = changesOf(base, d);
  const clashes = mine.filter(c => { const t = now.get(keyOf(c)); return (t?.rev ?? null) !== c.rev && (t ? t.rev !== mark(c.value) : c.value !== null); }).map(keyOf);
  return { draft: lay(draftOf(fresh), mine), clashes };
}
/** The edits in `sent` were taken over there. What it now holds may be written a little differently
 *  (it tidies what it stores), so that is no clash. Only edits made since they were sent remain. */
export function saved(sent: Draft, d: Draft, fresh: Config): Draft {
  if (d === sent) return draftOf(fresh);
  const then: Config = { ...fresh, scenes: sent.scenes.map(x => item(x)), displays: sent.displays.map(x => item(x)), settings: item(sent.settings), sound: item(sent.sound), wiring: item(sent.wiring) };
  return lay(draftOf(fresh), changesOf(then, d));
}
/** Give up the edits to these parts and take what the other computer has. */
export function yieldTo(base: Config, d: Draft, keys: string[]): Draft {
  return lay(draftOf(base), changesOf(base, d).filter(c => !keys.includes(keyOf(c))));
}
