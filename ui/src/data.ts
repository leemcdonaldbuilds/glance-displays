// Prototype data. It mirrors the real setup read from this PC on 19 Dec 2026:
// the four Monitor Profile Switcher profiles and what the monitors report over DDC/CI.
// The Rust backend will replace this file with live data.
import { PC, SELF } from './os';

export type Share = 'none' | 'input' | 'switchbox';
export type Presence = 'here' | 'away' | 'off';

export interface Display {
  id: string;
  name: string;
  model: string;
  kind: 'monitor' | 'tv';
  w: number;
  h: number;
  hz: number;
  connector: string;
  share: Share;                 // does it also show another computer, and how
  /** `via` names the switch box or KVM a socket is fed through. The box, not the monitor, then picks the computer. */
  inputs?: { code: string; label: string; machine?: string; via?: string }[];
  /** The input it is on right now, when the monitor will tell us. */
  input?: string;
  /** What the display looks like in the app: a living gradient in its colour, its wallpaper, a screenshot, or a chosen picture. */
  face?: 'gradient' | 'wallpaper' | 'screenshot' | 'image';
  faces?: { wallpaper?: string; screenshot?: string; image?: string };
  /** A TV's address on the home network, so Glance can ask it whether it is switched on. Empty string: looked, none found. */
  net?: string;
  /** A TV's hardware address, learned from the TV, for waking it over the network. */
  mac?: string;
  /** May Glance switch this TV over the network: on when a scene needs it, or on and off. Missing: never. */
  netPower?: 'on' | 'both';
  /** The key the owner set on the TV, which some TVs want before they will switch off. */
  tvKey?: string;
  /** True while this computer can ask the monitor itself which input it is on. Otherwise `input` is the last answer. */
  sure?: boolean;
  /** Which of the TV's HDMI sockets this computer is plugged into, so Glance can switch the TV to it. */
  tvPort?: number;
  /** How the display is normally run. Scenes use these unless they say otherwise. */
  defaults?: { mode?: Mode; scale?: number; rotation?: number };
  /** What the display offers, remembered from the last time it was on. */
  caps?: { modes: Mode[]; scales: number[] };
  /** Part of the Windows desktop right now. A display can be connected without being in use. */
  inUse?: boolean;
  /** The monitor says it is switched off, and still answers, so it can be switched on again from here. */
  asleep?: boolean;
  presence: Presence;           // here = showing this PC, away = showing something else, off = powered down
  tint: string;
}

export interface Mode { width: number; height: number; hz: number }
/** Where a display sits in a scene. mode, scale and rotation are only set when this scene wants
 *  something other than the display's own defaults. */
export interface Placement { x: number; y: number; on: boolean; primary?: boolean; mode?: Mode; scale?: number; rotation?: number }

export interface Scene {
  id: string;
  name: string;
  icon: string;
  colour: string;
  /** What stands for the scene in lists: its layout preview, an icon, or a picture the user chose. */
  art?: { kind: 'layout' } | { kind: 'icon'; glyph: string } | { kind: 'image'; src: string; glyph?: string };
  hotkey?: string;
  /** Set when the user has kept this exact layout before, so it can be switched to without asking again. */
  proven?: string;
  /** Every result of this scene the user has kept. A scene has several when screens come and go. */
  provenAll?: string[];
  /** Where sound should go while this scene is on. */
  audio?: { id: string; name: string };
  layout: Record<string, Placement>;
}

export const DISPLAYS: Display[] = [
  {
    id: 'left', name: 'Left monitor', model: 'Dell S2721DS', kind: 'monitor', w: 2560, h: 1440, hz: 60,
    connector: 'DisplayPort', share: 'switchbox', presence: 'away', tint: '#8e8cd8',
  },
  {
    id: 'main', name: 'Main ultrawide', model: 'Dell P3421W', kind: 'monitor', w: 3440, h: 1440, hz: 60,
    connector: 'USB-C', share: 'input', presence: 'here', tint: '#4cc2ff',
    face: 'wallpaper', faces: { wallpaper: '/faces/main-wallpaper.jpg', screenshot: '/faces/main-screenshot.jpg' },
    inputs: [
      { code: '1B', label: 'USB-C', machine: SELF },
      { code: '0F', label: 'DisplayPort', machine: 'Mac' },
      { code: '11', label: 'HDMI' },
    ],
  },
  {
    id: 'right', name: 'Right monitor', model: 'Dell U2515H', kind: 'monitor', w: 2560, h: 1440, hz: 60,
    connector: 'DisplayPort', share: 'input', presence: 'here', tint: '#6ccb5f',
    faces: { wallpaper: '/faces/right-wallpaper.jpg', screenshot: '/faces/right-screenshot.jpg' },
    inputs: [
      { code: '0F', label: 'DisplayPort', machine: SELF },
      { code: '10', label: 'Mini DisplayPort', machine: 'Mac' },
      { code: '11', label: 'HDMI 1' },
      { code: '12', label: 'HDMI 2' },
    ],
  },
  {
    id: 'tv', name: 'Living room TV', model: 'Sony TV', kind: 'tv', w: 1920, h: 1080, hz: 60,
    connector: 'HDMI', share: 'none', presence: 'off', tint: '#f7894a',
  },
];

const off = (x = 0): Placement => ({ x, y: 0, on: false });

export const SCENES: Scene[] = [
  {
    id: 'normal', name: 'Normal', icon: '◐', colour: '#36c2b4', hotkey: 'Alt + L',
    layout: { left: off(-2560), main: { x: 0, y: 0, on: true, primary: true }, right: off(3440), tv: off(6000) },
  },
  {
    id: 'working', name: 'Working', icon: '◧', colour: '#9ccf5a',
    layout: { left: off(-2560), main: { x: 0, y: 0, on: true, primary: true }, right: { x: 3440, y: 0, on: true }, tv: off(6000) },
  },
  {
    id: 'working-all', name: 'Working All', icon: '▦', colour: '#5b8def',
    layout: {
      left: { x: -2560, y: 0, on: true }, main: { x: 0, y: 0, on: true, primary: true },
      right: { x: 3440, y: 0, on: true }, tv: { x: 6000, y: 0, on: true },
    },
  },
  {
    id: 'gaming', name: 'Gaming', icon: '▶', colour: '#ef7b5a', art: { kind: 'icon', glyph: 'E7FC' },
    layout: { left: off(-2560), main: off(0), right: off(3440), tv: { x: 0, y: 0, on: true, primary: true } },
  },
];

/** Colours offered for a display: the Windows accent palette, so they sit well in dark and light. */
export const TINTS = ['#4cc2ff', '#6ccb5f', '#f7894a', '#8e8cd8', '#fce100', '#ee5fb7', '#00cc6a', '#ff6767', '#00b7c3', '#c0c0c0'];
export const SCENE_GLYPHS = ['E7FC', 'E7F4', 'E821', 'E80F', 'E768', 'E714', 'E708', 'E8D6'];

export const PRESENCE_LABEL: Record<Presence, string> = {
  here: `Showing this ${PC}`,
  away: 'Showing another computer',
  off: 'Turned off',
};

/** Plain words for where a display stands. In the app "here" only means Windows can see it. */
export function statusOf(d: Display, live: boolean): { label: string; tone: 'on' | 'idle' | 'away' | 'off' } {
  if (!live) return { label: PRESENCE_LABEL[d.presence], tone: d.presence === 'here' ? 'on' : d.presence === 'away' ? 'away' : 'off' };
  if (d.presence === 'off') return { label: 'Switched off', tone: 'off' };
  if (d.presence === 'away' && d.kind === 'tv') return { label: 'On, showing another input', tone: 'away' };
  if (d.presence === 'away' && d.input) return { label: `Showing ${(i => i?.machine ?? i?.label ?? 'another computer')(d.inputs?.find(i => i.code === d.input))}`, tone: 'away' };
  if (d.presence !== 'here') return { label: 'Not connected', tone: 'off' };
  if (d.asleep) return { label: 'Switched off', tone: 'off' };
  return d.inUse ? { label: 'In use', tone: 'on' } : { label: 'Connected, not in use', tone: 'idle' };
}

// ---- wiring: which computer is plugged into which socket, directly or through a switch ----
export interface Machine { id: string; name: string; kind: 'pc' | 'mac' | 'laptop' | 'console' | 'other'; self?: boolean }
export interface SwitchBox { id: string; name: string }
/** A cable. Ends are a machine id, a switch id, or a socket (see portId). `auto` cables are ones Glance worked out. */
export interface Link { from: string; to: string; auto?: boolean }
export interface Wiring { machines: Machine[]; switches: SwitchBox[]; links: Link[]; /** How far each box has been dragged from its usual spot. */ places?: Record<string, { x: number; y: number }> }
/** A socket on a display. Displays that do not list their inputs have one socket with an empty code. */
export const portId = (displayId: string, code: string) => `${displayId}::${code}`;
