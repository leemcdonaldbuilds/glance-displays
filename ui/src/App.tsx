import React, { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { DISPLAYS, SCENE_GLYPHS, SCENES, TINTS, type Display, type Presence, type Scene } from './data';
import { emit } from '@tauri-apps/api/event';
import { register, unregisterAll } from '@tauri-apps/plugin-global-shortcut';
import { disable as autoOff, enable as autoOn, isEnabled as autoIs } from '@tauri-apps/plugin-autostart';
import type { UiAction, UiState } from './Popup';
import { sizedIn, tuningFor } from './live';
import CablePeek from './CablePeek';
import type { Mode, Placement } from './data';
import { settle } from './bits';
import { autoWire, forget, fromPeer, importOld, labelFromWiring, showingOther, startWiring, type Sent, type Told } from './live';
import WiringView from './Wiring';
import type { Wiring } from './data';
import { currentLayout, fill, firstScenes, invoke, listen, LIVE, machineName, matching, merge, modesFit, ON_WINDOWS, PLATFORM, SYSTEM_TITLE, targets, THIS_PC, type Snapshot } from './live';
import { Dot, faceStyle, G, Icon, Logo, SceneArt, setUsed, soft, spring, Thumb, Toggle, Status } from './bits';
import Stage from './Stage';
import Onboarding from './Onboarding';
import Tour, { Mascot } from './Tour';
import { Screens, Steps, Welcome, WhatNext } from './Welcome';
import SceneBuilder from './SceneBuilder';
import Todo from './Todo';
import { achieved, remaining, startGuide, tick, type Guide, type TaskId } from './guide';
import { AppMixer, Mixer, niceName, type SoundOut, type SoundPref, type SoundPrefs } from './Sound';
import { Art, Choice, Demo } from './Choice';
import { change, configOf, homeSocket, isSelf, linkedBy, linkedNames, otherInputs, sharedScreens, stateOf, twin, type Machine, type Others, type PeerState, type Setup, type Shared } from './machines';
import { ArtDialog, InScene, PlacementEditor, TintPicker, useRecorder } from './editors';
import MachinePage from './Machine';
import { phonePics } from './phonePics';
import { ownPicture } from './ownPicture';
import NetworkPage, { type NetTab } from './Network';
import { MachineMenu, machineGlyph, machineStatus } from './Menu';
import { createPortal } from 'react-dom';
import Celebrate, { type Party } from './Celebrate';
import { keys, OS, PC, SELF, SYSTEM, SYSTEM_FIRST, TRAY, TRAY_MENU, WHERE_GLANCE_IS } from './os';

/** A volume for each app only exists on Windows, so the choice and the mixer are left out elsewhere. */
const MIX_OK = OS === 'windows';

interface Suggestion {
  id: number;
  icon: string;
  title: string;
  body: string;
  actions: { label: string; scene?: string; primary?: boolean }[];
  /** Work is under way: the pill shows a spinner and stays until it is replaced. */
  busy?: boolean;
}

/** Counts down once a second, for the "go back" safety net. */
function Count({ from }: { from: number }) {
  const [n, setN] = useState(from);
  useEffect(() => { const t = setInterval(() => setN(v => Math.max(0, v - 1)), 1000); return () => clearInterval(t); }, []);
  return <i>{n}</i>;
}

type ApplyState = null | { phase: 'applying' | 'confirm'; scene: string; previous: string };

const RESOLUTIONS: Record<string, string[]> = {
  main: ['3440 × 1440', '2560 × 1080', '1920 × 1080'],
  tv: ['3840 × 2160', '1920 × 1080', '1280 × 720'],
};

/** Another computer running Glance. Its link holds its address and key. */
interface Peer { id: string; name: string; link: string }
interface PeerNow { ok: boolean; why?: string; state: PeerState }
const UNKNOWN: PeerState = { scenes: [], displays: [] };
type SetTab = 'general' | 'desk' | 'sound' | 'backup' | 'about';
const SETTABS: { id: SetTab; name: string; icon: string; about: string }[] = [
  { id: 'general', name: 'General', icon: 'E713', about: 'How Glance looks and when it runs.' },
  { id: 'desk', name: 'Your desk', icon: 'E7F4', about: 'Your screens, your computers and what is plugged into what.' },
  { id: 'sound', name: 'Sound', icon: 'E767', about: `Every sound output on this ${PC}. Star the ones you use.` },
  { id: 'backup', name: 'Backups', icon: 'E74E', about: 'Keep a copy of your scenes, names, cables and settings, or start again from nothing.' },
  { id: 'about', name: 'About', icon: 'E946', about: '' },
];

/** One line in settings: an icon, what it is, and its control. With onClick the whole row is a button. */
function SetRow({ icon, title, text, onClick, children }: { icon: string; title: string; text?: string; onClick?: () => void; children?: React.ReactNode }) {
  const inner = <><span className="rowicon"><Icon g={icon} size={18} /></span><span className="rowtext"><b>{title}</b>{text && <small>{text}</small>}</span>{children}{onClick && <Icon g="E76C" />}</>;
  return onClick ? <button className="row rowbtn seticon" onClick={onClick}>{inner}</button> : <label className="row seticon">{inner}</label>;
}

/** A menu that opens beside something in the window. It looks like the tray menu because it is one: same frame, same rows. */
function Fly({ at, onClose, children }: { at: { x: number; y: number }; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(at.y);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setTop(Math.max(8, Math.min(at.y, window.innerHeight - el.offsetHeight - 8)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [at.y]);
  useEffect(() => {
    // A click on the row that opened it closes it through that row, so it is left out here.
    const away = (e: PointerEvent) => { const t = e.target as Element; if (!box.current?.contains(t) && !t.closest?.('.peer.open')) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key); };
  }, []); // eslint-disable-line
  return createPortal(<div ref={box} className="flybox" role="menu" style={{ left: at.x, top }}><div className="tray">{children}</div></div>, document.body);
}

export default function App() {
  const params = new URLSearchParams(location.search);
  const [view, setView] = useState<'onboarding' | 'main' | 'connect' | 'wiring' | 'settings' | 'welcome' | 'tour' | 'yours' | 'next' | 'build' | 'machine' | 'network'>(LIVE || params.get('view') === 'main' ? 'main' : 'onboarding');
  const [displays, setDisplays] = useState<Display[]>(LIVE ? [] : DISPLAYS);
  const [scenes, setScenes] = useState<Scene[]>(LIVE ? [] : SCENES);
  const [active, setActive] = useState(LIVE ? '' : 'working');
  const [ready, setReady] = useState(!LIVE);
  const [wiring, setWiring] = useState<Wiring>({ machines: [], switches: [], links: [] });
  const [firstRun, setFirstRun] = useState(false);
  const [asked, setAsked] = useState(false); // the Windows installer already asked the three first-run questions
  const [wantAuto, setWantAuto] = useState(true); // first-run answer to starting at sign-in, applied when that page is left
  const [party, setParty] = useState<Party | null>(null); // a short celebration, for the few moments that earn one
  const cheer = (title: string, text?: string) => setParty({ id: Date.now(), title, text });
  const cheerRef = useRef(cheer);
  const [hideImport, setHideImport] = useState(false);
  // The getting-started list: what is done, left out or hidden. Saved with everything else.
  const [guide, setGuide] = useState<Guide>({ done: [], skipped: [], hidden: true });
  const ticksSeen = useRef<TaskId[]>([]); // what has been shown as ticked, so a tick plays once and where it can be seen
  const finished = (...ids: TaskId[]) => setGuide(g => tick(g, ids));
  const [coach, setCoach] = useState(false); // the Switch button glows, for someone who has just made a scene
  const [sounds, setSounds] = useState<SoundOut[]>([]);
  const [setTab, setSetTab] = useState<SetTab>('general');
  const setTabRef = useRef(setSetTab);
  const [version, setVersion] = useState('');
  useEffect(() => { if (LIVE) import('@tauri-apps/api/app').then(m => m.getVersion()).then(setVersion).catch(() => {}); }, []);
  const [favs, setFavs] = useState<string[]>([]);
  // Other computers running Glance that this one has been given the link for.
  const [peers, setPeers] = useState<Peer[]>([]);
  const [peerNow, setPeerNow] = useState<Record<string, PeerNow>>({});
  const [machineId, setMachineId] = useState(''); // the linked computer whose page is open
  const [netTab, setNetTab] = useState<NetTab>('phone');
  const netFrom = useRef<'main' | 'settings' | 'next'>('main'); // where Done on the network page goes back to
  const openNetwork = (tab: NetTab, from: 'main' | 'settings' | 'next' = 'main') => { setPeerOpen(null); netFrom.current = from; setNetTab(tab); setView('network'); };
  const openMachine = (id: string) => { setPeerOpen(null); setMachineId(id); setView('machine'); };
  const [peerOpen, setPeerOpen] = useState<{ id: string; x: number; y: number } | null>(null); // the linked computer whose menu is open, and where
  const [found, setFound] = useState<{ name: string; address: string }[] | null>(null); // computers answering on the network; null while looking
  const [pairing, setPairing] = useState<{ name: string; address: string; pin: string; busy?: boolean } | null>(null); // typing the other computer's PIN here
  const [showPin, setShowPin] = useState<{ pin: string; from: string } | null>(null); // this computer's PIN, for typing over there
  const [soundPrefs, setSoundPrefs] = useState<SoundPrefs>({}); // the user's own names and loudness limits, by output id
  const setSoundPref = (id: string, p: SoundPref) => setSoundPrefs(all => ({ ...all, [id]: p })); // sound outputs the user starred, by id
  const [askTvs, setAskTvs] = useState(true); // may Glance ask TVs on the home network whether they are on
  const [open, setOpen] = useState(LIVE ? '' : params.get('scene') ?? 'working');
  const [selected, setSelected] = useState<string | null>(params.get('display'));
  const [apply, setApply] = useState<ApplyState>(null);
  const applyNow = useRef(apply);
  applyNow.current = apply;
  const turn = useRef(0); // counts changes and undos, so a change that finishes late is not taken as on screen
  const looks = useRef(0); // counts checks after an undo, so only the latest one counts
  // Set when the screens could not be covered with the "keep or go back" question, so this window asks instead.
  const [askHere, setAskHere] = useState(false);
  useEffect(() => { if (!apply) setAskHere(false); }, [apply]);
  // The pills in the corner, oldest first. A question or a job in progress stays put when something
  // new arrives. A plain message gives way to the next one, unless it has only just appeared.
  const [pills, setPills] = useState<Suggestion[]>([]);
  const born = useRef<Record<number, number>>({});
  const toast = pills[pills.length - 1] ?? null;
  const setToast = (t: Suggestion | null) => setPills(list => {
    if (!t) return [];
    const now = Date.now();
    if (list.some(p => p.id === t.id)) { if (!t.busy) born.current[t.id] = now; return list.map(p => (p.id === t.id ? t : p)); }
    born.current[t.id] = now;
    return [...list.filter(p => p.busy || p.actions.length > 0 || now - (born.current[p.id] ?? 0) < 1500), t].slice(-3);
  });
  const dropPill = (id?: number) => setPills(list => (id == null ? list.slice(0, -1) : list.filter(p => p.id !== id)));
  const [tray, setTray] = useState(params.has('tray'));
  const [guard, setGuard] = useState(true);
  const [identify, setIdentify] = useState<string | null>(null);
  // New versions. Glance only says one exists and opens its page; it never downloads or installs.
  const [checkUpdates, setCheckUpdates] = useState(true);
  const [tvPair, setTvPair] = useState<{ id: string; pin: string } | null>(null); // a TV is showing a PIN and waiting for it to be typed
  const [appMix, setAppMix] = useState(false); // show a volume for each app that has sound open
  const [apps, setApps] = useState<SoundOut[]>([]);
  const [updateSeen, setUpdateSeen] = useState(''); // the version the pill has already announced, so it is not announced twice
  const [update, setUpdate] = useState<{ version: string; url: string; published: string | null } | null>(null);
  const UPDATE_NOW = 'glance:install'; // likewise, for the button that installs it
  const [selfUpdate, setSelfUpdate] = useState(false); // whether this copy can replace itself, or only point at the download page
  const [updating, setUpdating] = useState<number | null>(null); // per cent downloaded while an update installs
  useEffect(() => {
    if (!LIVE) return;
    invoke<boolean>('can_self_update').then(setSelfUpdate).catch(() => {});
    const off = listen<number>('update-progress', e => setUpdating(e.payload));
    return () => { off.then(f => f()); };
  }, []);
  const installUpdate = () => {
    if (updating !== null) return;
    setToast(null); setUpdating(0); setSetTab('about'); setView('settings');
    invoke('install_update').catch(e => { setUpdating(null); say(String(e)); });
  };
  // How the last look for a new version went, for the line in Settings, About.
  const [looked, setLooked] = useState<{ state: 'asking' } | { state: 'done'; at: number } | { state: 'failed'; why: string } | null>(null);
  /** Ask GitHub now. Resolves false when it could not be asked. Rust writes the reason to the log. */
  const lookForUpdate = (byHand = false) => {
    if (byHand) setLooked({ state: 'asking' });
    return invoke<typeof update>('check_update')
      .then(u => { setUpdate(u); setLooked({ state: 'done', at: Date.now() }); return true; })
      .catch(e => { setLooked({ state: 'failed', why: String(e) }); return false; });
  };
  const UPDATE_PAGE = 'glance:update'; // stands in for a scene id, so the pill's one button can open the release page
  const seeUpdate = () => { setToast(null); if (update) invoke('open_release', { url: update.url }).catch(e => say(String(e))); };
  useEffect(() => {
    if (!LIVE || !ready || !checkUpdates) { setUpdate(null); return; }
    // One look after start-up has settled, then one a day. A look that fails (offline, GitHub busy)
    // is tried again after 5 minutes, then 10, 20 and 40, and hourly from there until one works.
    let timer = 0;
    let wait = 5 * 60 * 1000;
    let over = false;
    const look = () => { lookForUpdate().then(ok => {
      if (over) return;
      timer = window.setTimeout(look, ok ? 24 * 60 * 60 * 1000 : wait);
      wait = ok ? 5 * 60 * 1000 : Math.min(wait * 2, 60 * 60 * 1000);
    }); };
    timer = window.setTimeout(look, 20000);
    return () => { over = true; clearTimeout(timer); };
  }, [ready, checkUpdates]);
  useEffect(() => {
    if (!update || update.version === updateSeen) return;
    // Remembered straight away: whether the pill is clicked, closed or missed, it does not come back for this version.
    setUpdateSeen(update.version);
    setToast({ id: Date.now(), icon: G.up, title: `Glance ${update.version} is out`, body: '', actions: selfUpdate ? [{ label: 'Update and restart', scene: UPDATE_NOW, primary: true }, { label: "See what's new", scene: UPDATE_PAGE }, { label: 'Later' }] : [{ label: "See what's new", scene: UPDATE_PAGE, primary: true }, { label: 'Later' }] });
  }, [update]); // eslint-disable-line

  const scene = (scenes.find(s => s.id === open) ?? scenes[0])!;
  /** A monitor's own settings page, opened from the list on the left. Not tied to any scene. */
  const [page, setPage] = useState<string | null>(null);
  const [pending, setPending] = useState(false); // the live scene has changes not yet on the screens
  const display = displays.find(d => d.id === (page ?? selected)) ?? null;

  const patchScene = (id: string, p: Partial<Scene>) => setScenes(list => list.map(s => (s.id === id ? { ...s, ...p } : s)));
  const patchDisplay = (id: string, p: Partial<Display>) => setDisplays(list => list.map(d => (d.id === id ? { ...d, ...p } : d)));

  const UNDO_SECONDS = 15;
  // Sound follows the scene. The device in use before is remembered so "Go back" can restore it.
  const soundBefore = useRef<{ id: string; name: string } | null>(null);
  const sound = (s: Scene) => {
    if (!s.audio) { soundBefore.current = null; return; }
    invoke<{ id: string; name: string; default: boolean }[]>('audio_devices')
      .then(list => { const d = list.find(x => x.default); soundBefore.current = d ? { id: d.id, name: d.name } : null; })
      .catch(() => {})
      .then(() => invoke('set_audio', { id: s.audio!.id, name: s.audio!.name }))
      .catch(e => say(String(e)));
  };
  /** `sure` skips the keep-or-go-back question, for the phone remote where nobody is at the screen to answer it. */
  /** What a scene would do to the screens right now. A scene kept with the same result before needs no question. */
  const proof = (s: Scene, ds: Display[]) => JSON.stringify([targets(s, ds), tuningFor(s, ds)]);
  // What the live scene asked of the screens when they last took it. When the scene has been
  // changed since (a screen dragged, turned off, given another size), the screens have not
  // followed yet, and the button at the top offers to apply the changes.
  const [settled, setSettledProof] = useState('');
  const settledBefore = useRef('');
  // The layout that goes with it, so changes made since can be thrown away.
  const settledLayout = useRef<{ now: Scene['layout'] | null; before: Scene['layout'] | null }>({ now: null, before: null });
  const markSettled = (s: Scene | undefined, ds: Display[]) => { setSettledProof(s ? proof(s, ds) : ''); settledLayout.current.now = s ? structuredClone(s.layout) : null; };
  const unsettle = () => { setSettledProof(settledBefore.current); settledLayout.current.now = settledLayout.current.before; };
  /** Add a line to the log beside the settings, for working out afterwards what happened. */
  const logIt = (text: string) => { if (LIVE) invoke('note', { text }).catch(() => {}); };
  const hereIds = displays.filter(d => d.presence === 'here').map(d => d.id).join('|');
  // A screen that comes or goes changes what the scene can ask for without anyone editing it, so start counting again.
  useEffect(() => { markSettled(scenes.find(x => x.id === active), displays); }, [active, hereIds]); // eslint-disable-line
  const discard = () => {
    const was = LIVE ? settledLayout.current.now : SCENES.find(s => s.id === scene?.id)?.layout;
    if (scene && was) patchScene(scene.id, { layout: { ...scene.layout, ...structuredClone(was) } });
  };
  const dirty = useMemo(() => {
    if (!scene) return false;
    if (!LIVE) return JSON.stringify(scene.layout) !== JSON.stringify(SCENES.find(s => s.id === scene.id)?.layout);
    return active === scene.id && settled !== '' && proof(scene, displays) !== settled;
  }, [scene, active, settled, displays]); // eslint-disable-line
  /** Switch a TV over the network and say how it went. Resolves true when the TV agreed. */
  const tvSwitch = (d: Display, on: boolean) =>
    invoke<string>('tv_switch', { host: d.net, on, mac: d.mac ?? null, key: d.tvKey ?? null })
      .then(() => { asleep.current = { ...asleep.current, [d.id]: !on }; return true; })
      .catch(e => { say(`${d.name}: ${String(e)}`); return false; });
  /** Scenes that leave a TV out can switch it off, where its owner chose "on and off". */
  const tvsOff = (s: Scene) => displays.filter(d => d.kind === 'tv' && d.net && d.netPower === 'both' && !s.layout[d.id]?.on && d.presence !== 'off').forEach(d => { tvSwitch(d, false); });

  // Screens a scene wants but can't have right now, which Glance could fetch: a TV it may wake,
  // or a monitor that is showing another computer and takes input commands.
  const BRING = 'glance:bring:'; // stands in for a scene id, so the pill's one button can say yes
  // The socket wired straight to this computer, or failing that one a switch box feeds it through.
  const mySocket = homeSocket;
  const fetchable = (s: Scene) => displays.filter(d => s.layout[d.id]?.on && (
    (d.kind === 'tv' && !!d.net && !!d.netPower && (d.presence === 'off' || (d.presence === 'away' && !!d.tvKey && !!d.tvPort))) || (d.kind !== 'tv' && d.presence === 'away' && !!mySocket(d)) || sleeping(d)));
  /** A monitor that says it is switched off and still answers, so it can be switched on from here. */
  const sleeping = (d: Display) => d.kind !== 'tv' && d.presence === 'here' && !!d.asleep;
  /** Wake a TV if it is off, then put it on this computer's socket where Glance knows which that is. */
  const tvFetch = async (d: Display) => {
    // Always ask, whatever Glance last heard: the TV may have gone to standby seconds ago. It answers at once if it is already on.
    const ok = await tvSwitch(d, true);
    if (ok && d.tvKey && d.tvPort) {
      const input = () => invoke('tv_input', { host: d.net, port: d.tvPort, key: d.tvKey });
      // A TV that has just woken can refuse for a moment, so give it one more go.
      await input().catch(() => new Promise(r => setTimeout(r, 2500)).then(input)).catch(e => say(`${d.name}: ${String(e)}`));
    }
    return ok;
  };
  /** Ask, in the corner, whether to fetch them. No answer means no. The scene has already started without them. */
  const offerMissing = (s: Scene) => {
    const need = fetchable(s);
    if (!need.length) return;
    const what = need.map(d => (d.presence === 'off' || sleeping(d) ? `${d.name} is off` : d.kind === 'tv' ? `${d.name} is on another input` : `${d.name} is on ${(i => i?.machine ?? i?.label ?? 'another computer')(d.inputs?.find(i => i.code === d.input))}`)).join(' and ');
    quiet.current = Date.now() + 17000; // no other suggestion may push this question off the screen
    // One message, not two: this question also says the scene started without them.
    setTimeout(() => setToast({ id: Date.now(), icon: G.swap, title: `${what}. Bring ${need.length > 1 ? 'them' : 'it'} back for ${s.name}?`, body: '', actions: [{ label: 'Bring back', scene: BRING + s.id, primary: true }, { label: 'No' }] }), 500);
  };
  /** Look at the screens afresh, monitors included, and take in what is found. */
  const lookAgain = async (): Promise<Display[]> => {
    const snap = await invoke<Snapshot>('snapshot', { quick: false });
    onSnap.current(snap);
    return seen(latest.current.displays, snap);
  };
  // Screens being sent or fetched, each with the pill that reports on it, so news about the
  // screen lands in that pill and does not open a second one.
  const moving = useRef<Record<string, { pill: number; back: boolean; told?: boolean }>>({});
  const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
  /** The linked computer that can still talk to this monitor, if there is one. */
  const holder = (d: { id: string }) => {
    const t = Object.values(heard.current).map(says => says[d.id]).find(t => t?.theirs);
    const p = t && peers.find(x => x.id === t.from);
    return p ? { peer: p, theirs: t!.theirs! } : undefined;
  };
  /** Can this monitor be fetched, and who does it? A monitor only takes orders over a live cable.
   *  Many drop the cable to the computer they are not showing, and then only the computer that has
   *  the monitor can hand it over. */
  const reach = (d: { id: string; name: string; sure?: boolean }): { ok: boolean; through?: string; hint?: string } => {
    const h = holder(d);
    if (d.sure) return { ok: true };
    if (h) return { ok: true, through: h.peer.name };
    // Still plugged in as far as the system can tell, and the scene in use wants it: starting the scene again wakes it.
    if (snapRef.current?.displays.some(x => x.id === d.id) && scenes.find(s => s.id === active)?.layout[d.id]?.on) return { ok: true };
    return { ok: false, hint: "It does not answer this computer, and no linked computer has it. Its own input button will bring it back" };
  };
  /** Monitors sent to a socket nothing is drawn on. Kept with the settings, or a restart would take that socket for this computer's own. */
  const [sent, setSent] = useState<Sent>({});
  const sentRef = useRef(sent);
  const noteSent = (next: Sent) => { sentRef.current = next; setSent(next); };
  useEffect(() => { // forgotten once the monitor is seen somewhere else
    const over = displays.filter(d => sentRef.current[d.id] && d.sure && d.input && d.input !== sentRef.current[d.id] && !moving.current[d.id]);
    if (over.length) noteSent(Object.fromEntries(Object.entries(sentRef.current).filter(([id]) => !over.some(d => d.id === id))));
  }, [displays]);
  /** Put a monitor on another computer's socket, then check that it went. */
  const pushScreen = (d: Display, machine: string | undefined, code: string) => {
    const pill = Date.now();
    const inp = d.inputs?.find(i => i.code === code);
    const to = inp?.via ? `its ${inp.label} socket` : machine ?? inp?.label ?? 'that input';
    const end = (title: string, icon = G.swap) => { delete moving.current[d.id]; setToast({ id: pill, icon, title, body: '', actions: [] }); };
    moving.current[d.id] = { pill, back: false };
    if (inp && !inp.machine) noteSent({ ...sentRef.current, [d.id]: code });
    quiet.current = 0;
    setToast({ id: pill, icon: G.swap, title: `Sending ${d.name} to ${to}`, body: '', actions: [], busy: true });
    (async () => {
      await invoke('set_input', { id: d.id, code: parseInt(code, 16) });
      // Believe it at once. The checks below correct this if the monitor says otherwise.
      setDisplays(list => list.map(x => { if (x.id !== d.id) return x; const y = { ...x, input: code }; return showingOther(y, wiringRef.current, sentRef.current) ? { ...y, presence: 'away' as const, inUse: false } : y; }));
      // The system often says nothing when a monitor changes input, so look for ourselves once it has settled.
      for (const ms of [2000, 4000, 5000]) {
        await pause(ms);
        const list = await lookAgain().catch(() => null);
        if (!list) continue; // the check itself failed, which says nothing about the monitor
        const now = list.find(x => x.id === d.id);
        // A monitor that has stopped answering has let go of this computer, which is what leaving looks like.
        if (!now?.sure || now.input === code) { end(inp?.via ? `${d.name} is on ${to}. ${inp.via} decides which computer shows there` : `${d.name} is on ${to}`); return; }
      }
      end(`Glance could not see ${d.name} go to ${to}. Look at the monitor itself`, 'E7BA');
    })().catch(e => end(`${d.name}: ${String(e)}`, 'E7BA'));
  };
  /** Bring a monitor back to this computer, by whichever road works, and say how it went. */
  const fetchScreen = (d: Display, code: string) => {
    const pill = Date.now();
    const step = (title: string) => setToast({ id: pill, icon: G.swap, title, body: '', actions: [], busy: true });
    const h = holder(d);
    moving.current[d.id] = { pill, back: true };
    quiet.current = 0;
    logIt(`bringing back ${d.name}: ${d.sure ? 'it still answers this computer' : h ? `asking ${h.peer.name}, which has it` : 'by starting the scene again'}`);
    const home = async (tries: number) => {
      for (let i = 0; i < tries; i++) {
        await pause(2500);
        askPeersRef.current(); // what the other computer says about the monitor is part of the answer
        if ((await lookAgain().catch(() => [] as Display[])).find(x => x.id === d.id)?.presence === 'here') return true;
      }
      return false;
    };
    (async () => {
      let why = '';
      if (d.sure) {
        step(`Bringing back ${d.name}`);
        why = await invoke('set_input', { id: d.id, code: parseInt(code, 16) }).then(() => '').catch(e => String(e));
        if (!why && await home(h ? 2 : 4)) return true;
      }
      if (h) {
        step(`Asking ${h.peer.name} to hand ${d.name} back`);
        why = await invoke('peer_input', { link: h.peer.link, display: h.theirs, input: code }).then(() => '').catch(e => `${h.peer.name}: ${String(e)}`);
        if (!why && await home(5)) return true;
      } else if (!d.sure) {
        delete moving.current[d.id];
        bringBack(latest.current.active); // this has a pill of its own
        return null;
      }
      return why || `${d.name} did not come back. Its own input button will do it`;
    })().then(r => {
      const told = moving.current[d.id]?.told;
      delete moving.current[d.id];
      if (r === null) dropPill(pill);
      else if (r !== true) setToast({ id: pill, icon: 'E7BA', title: r, body: '', actions: [] });
      else if (!told) setToast({ id: pill, icon: G.tv, title: `${d.name} is back on this ${PC}`, body: '', actions: [] });
    });
  };
  const [fetching, setFetching] = useState<string[]>([]); // screens being brought back right now
  const backNote = useRef(''); // what to say once the scene has started again with them
  /** Fetch the screens a scene wants and start it again with them. `sure` when nobody is there to ask. */
  const bringBack = (id: string, sure = false) => {
    const s = scenes.find(x => x.id === id);
    if (!s) return;
    const need = fetchable(s);
    if (!need.length) return;
    logIt(`bringing back ${need.map(d => d.name).join(', ')} for "${s.name}"${sure ? ', without asking because the scene was started from somewhere else' : ''}`);
    const names = (list: Display[]) => list.map(d => d.name).join(' and ');
    // One pill for the whole job. Its words change as the work moves on, and it spins until the end.
    const job = Date.now();
    const step = (title: string) => setToast({ id: job, icon: G.swap, title, body: '', actions: [], busy: true });
    step(`Bringing back ${names(need)}`);
    setFetching(need.map(d => d.id));
    quiet.current = Date.now() + 40000;
    const sleepers = need.filter(sleeping);
    const monitors = need.filter(d => d.kind !== 'tv' && !sleepers.includes(d));
    let failed: Display[] = [];
    (async () => {
      const tvs = Promise.all(need.filter(d => d.kind === 'tv').map(tvFetch));
      if (sleepers.length) {
        step(`Turning on ${names(sleepers)}`);
        for (const d of sleepers) await invoke('set_power', { id: d.id, on: true }).then(() => patchDisplay(d.id, { asleep: undefined })).catch(() => { failed.push(d); });
        await new Promise(r => setTimeout(r, 3000));
      }
      if (monitors.length) {
        // A monitor the scene started without is switched off in Windows, and a monitor only takes
        // input commands over a live connection. So turn its picture back on first, then ask.
        const asHere = displays.map(d => (monitors.includes(d) ? { ...d, presence: 'here' as const } : d));
        step(`Waking ${names(monitors)}`);
        await invoke('apply', { targets: targets(s, asHere), tuning: tuningFor(s, asHere), revertAfter: null }).catch(() => {});
        await new Promise(r => setTimeout(r, 4000));
        step(`Switching ${names(monitors)} to this computer`);
        // Ask, then check what the monitor says it is showing, and ask again if it has not moved.
        for (let go = 0; go < 3; go++) {
          const left = go === 0 ? monitors : await invoke<Snapshot>('snapshot', { quick: false }).then(snap => { const now = merge(displays, snap); return monitors.filter(d => now.find(x => x.id === d.id)?.input !== mySocket(d)!.code); }).catch(() => monitors);
          if (!left.length) break;
          if (go === 2) {
            // They do not take orders from here. A linked computer that has one can still send it over.
            const handed = await Promise.all(left.map(d => { const h = holder(d); return h ? invoke('peer_input', { link: h.peer.link, display: h.theirs, input: mySocket(d)!.code }).then(() => true).catch(() => false) : false; }));
            failed = [...failed, ...left.filter((_, i) => !handed[i])];
            break;
          }
          for (const d of left) await invoke('set_input', { id: d.id, code: parseInt(mySocket(d)!.code, 16) }).catch(() => {});
          await new Promise(r => setTimeout(r, 3500));
        }
      }
      const woke = await tvs;
      const tvList = need.filter(d => d.kind === 'tv');
      failed = [...failed, ...tvList.filter((_, i) => !woke[i])];
      const back = need.filter(d => !failed.includes(d));
      setFetching([]);
      if (!back.length) { dropPill(job); say(`${names(failed)} did not come back. ${failed.length > 1 ? 'Their' : 'Its'} own input button will do it.`); return; }
      step(`Starting ${s.name} with ${names(back)}`);
      backNote.current = failed.length ? `${names(back)} is back, ${names(failed)} did not answer` : `${names(back)} ${back.length > 1 ? 'are' : 'is'} back. ${s.name} is on`;
      await new Promise(r => setTimeout(r, 3000)); // screens take a moment to show this PC again
      const snap = await invoke<Snapshot>('snapshot', { quick: false }).catch(() => null);
      if (snap) { snapRef.current = snap; onSnap.current(snap); }
      setTimeout(() => startRef.current(id, sure, true), 300); // start the scene again, now with them
    })();
  };

  const start = (id: string, sure = false, woken = false) => {
    if (id.startsWith(BRING)) { bringBack(id.slice(BRING.length)); return; }
    const note = woken ? backNote.current : '';
    backNote.current = '';
    setToast(null);
    setTray(false);
    setOpen(id);
    // Started while the last change still asks "keep or go back" (tray, shortcut, `glance --scene`):
    // going back returns to where that one would have, as the app does.
    const previous = apply ? apply.previous : active;
    const known = LIVE && !sure && (() => { const s = scenes.find(x => x.id === id); if (!s) return false; const p = proof(s, displays); return s.proven === p || !!s.provenAll?.includes(p); })();
    logIt(`start "${scenes.find(x => x.id === id)?.name ?? '?'}"${id === active ? ', the scene already in use' : ''}: ${sure ? 'no question, the asker was sure' : known ? 'no question, this layout was kept before' : 'a layout not kept before, so it asks'}${woken ? ', after waking a screen' : ''}`);
    if (LIVE && (sure || known)) {
      const s = scenes.find(x => x.id === id);
      if (!s) return;
      // Started from a phone or another computer, with none of its screens here yet: fetch them first.
      if (sure && !woken && !targets(s, displays).length && fetchable(s).length) { bringBack(id, true); return; }
      quiet.current = Date.now() + 6000;
      turn.current++;
      invoke('apply', { targets: targets(s, displays), tuning: tuningFor(s, displays), revertAfter: null }).then(() => { setActive(id); markSettled(s, displays); sound(s); tvsOff(s); const ask = !woken && fetchable(s).length > 0; if (note) say(note); else if (known && !ask) say(`Switched to ${s.name}`);
        // Nobody may be at this computer when the scene was started from a phone or another one,
        // so there is no point asking. Fetch every screen the scene wants that can be fetched.
        if (ask && sure) bringBack(id, true); else if (ask) offerMissing(s);
      }).catch(e => say(String(e)));
      return;
    }
    if (LIVE) {
      const s0 = scenes.find(x => x.id === id);
      if (s0 && !targets(s0, displays).length) { say(`${s0.name} can't start: none of its screens are connected`); if (!woken) offerMissing(s0); return; }
    }
    setApply({ phase: 'applying', scene: id, previous });
    if (LIVE) {
      const s = scenes.find(x => x.id === id)!;
      const missing = troubles(s);
      if (missing.length && (woken || !fetchable(s).length)) setTimeout(() => say(`${s.name} started without ${missing.length === 1 ? missing[0].split(' is ')[0] : `${missing.length} screens`}`), 400);
      quiet.current = Date.now() + 6000;
      setPending(false);
      const mine = ++turn.current;
      settledBefore.current = settled;
      settledLayout.current.before = settledLayout.current.now;
      invoke('apply', { targets: targets(s, displays), tuning: tuningFor(s, displays), revertAfter: UNDO_SECONDS })
        // Gone back, or started another, before this one finished: this one is not on screen.
        .then(() => { if (turn.current !== mine) return; sound(s); tvsOff(s); setActive(id); markSettled(s, displays); setApply({ phase: 'confirm', scene: id, previous }); if (!woken) offerMissing(s); })
        .catch(e => { if (turn.current === mine) setApply(null); say(String(e)); });
    }
  };
  const say = (title: string) => setToast({ id: Date.now(), icon: G.tv, title, body: '', actions: [] });
  const keepIt = () => {
    const kept = apply && latest.current.scenes.find(x => x.id === apply.scene);
    if (LIVE && kept) { const p = proof(kept, latest.current.displays); patchScene(kept.id, { proven: p, provenAll: [p, ...(kept.provenAll ?? (kept.proven ? [kept.proven] : [])).filter(x => x !== p)].slice(0, 8) }); }
    if (LIVE) invoke('keep').catch(e => say(String(e))); setApply(null); setTune(t => t + 1);
  };
  const goBack = () => {
    if (!apply) return;
    turn.current++;
    if (LIVE) { quiet.current = Date.now() + 6000; invoke('revert').catch(e => say(String(e))); if (soundBefore.current) invoke('set_audio', soundBefore.current).catch(() => {}); }
    // Going back from changes to the scene that was already live: the screens are as they were, the scene is still changed.
    if (apply.previous === apply.scene) unsettle();
    setActive(apply.previous); setOpen(apply.previous); setApply(null); setTimeout(() => setTune(t => t + 1), 1500);
    resync();
  };
  /** Once a change has been undone, look at what the screens really show, rather than trusting
   *  that the layout from before came back exactly. Only the latest look counts, and none while
   *  another change is under way: with several changes undone in a row, a look from an earlier
   *  one could catch the screens part way and mark the wrong scene live. A second look, after
   *  the screens have had time to settle, puts right a first one that came too soon. */
  const resync = () => {
    if (!LIVE) return;
    const mine = ++looks.current;
    const look = () => invoke<Snapshot>('snapshot', { quick: true }).then(snap => {
      if (looks.current !== mine || applyNow.current) return;
      snapRef.current = snap;
      setDisplays(d => seen(d, snap));
      setActive(matching(latest.current.scenes, snap));
    }).catch(() => {});
    setTimeout(look, 2500);
    setTimeout(look, 7000);
  };
  const resyncRef = useRef(resync);
  resyncRef.current = resync;

  // ---- the real thing: load what the user saved, read the displays, listen for changes ----
  const latest = useRef({ displays, scenes, active, guard });
  latest.current = { displays, scenes, active, guard };
  const quiet = useRef(0); // ignore display changes we caused ourselves until this time

  const snapRef = useRef<Snapshot | null>(null);
  const asleep = useRef<Record<string, boolean>>({});
  const tvElsewhere = useRef<Record<string, boolean>>({}); // TVs that are on but showing something other than this computer
  /** What Windows reports, corrected by what the TVs themselves say: one in standby counts as switched off. */
  const wiringRef = useRef(wiring);
  const heard = useRef<Record<string, Record<string, Told>>>({}); // the same, by the computer that said it
  const told = useRef<Record<string, Told>>({}); // what linked computers say about screens this one shares with them
  wiringRef.current = wiring;
  /** A monitor on another computer's socket counts as away, even if Windows still thinks it has it. */
  const seen = (known: Display[], snap: Snapshot) => merge(known, snap, sentRef.current).map(d => fromPeer(d, wiringRef.current, told.current[d.id])).map(d => (asleep.current[d.id] ? { ...d, presence: 'off' as const, inUse: false } : showingOther(d, wiringRef.current, sentRef.current) || (d.kind === 'tv' && ((d.presence === 'off' && asleep.current[d.id] === false) || tvElsewhere.current[d.id])) ? { ...d, presence: 'away' as const, inUse: false } : d));
  const [ddcProblem, setDdcProblem] = useState<Snapshot['ddc_problem']>(undefined);
  const onSnapshot = (snap: Snapshot) => {
    snapRef.current = snap;
    setDdcProblem(snap.ddc_problem);
    const was = latest.current;
    // A TV that says it is in standby counts as switched off, whatever Windows believes.
    const next = seen(was.displays, snap);
    const list = fill(was.scenes, next);
    setDisplays(next);
    setScenes(list);
    const ours = Date.now() < quiet.current;
    const current = list.find(s => s.id === was.active);
    const appeared = next.filter(d => d.presence === 'here' && was.displays.find(o => o.id === d.id)?.presence !== 'here');
    const gone = next.filter(d => d.presence !== 'here' && was.displays.find(o => o.id === d.id)?.presence === 'here');
    const here = next.filter(d => d.presence === 'here').map(d => d.id);
    const fits = (s: Scene) => next.every(d => !s.layout[d.id].on || here.includes(d.id));
    const best = (uses?: string) => list.filter(s => fits(s) && s.id !== was.active && (!uses || s.layout[uses].on))
      .sort((a, b) => Object.values(b.layout).filter(p => p.on).length - Object.values(a.layout).filter(p => p.on).length)[0];
    const called = (ids: string[]) => ids.map(id => next.find(d => d.id === id)?.name ?? '?').join(', ') || 'none';
    const inUse = snap.displays.filter(d => d.active).map(d => d.id);
    const saw = `screens changed. In use: ${called(inUse)}. Connected: ${called(here)}. Scene in use: ${current ? `"${current.name}", which wants ${called(here.filter(id => current.layout[id]?.on))}` : 'none'}`;
    if (ours) { logIt(`${saw}. Left alone, Glance caused it`); setActive(a => a || matching(list, snap)); return; }

    // Windows likes to add a display to the desktop the moment it appears. Put things back.
    const now = currentLayout(snap);
    const drifted = current && here.some(id => !!now[id]?.on !== !!current.layout[id]?.on);
    if (was.guard && current && drifted && fits(current)) {
      logIt(`${saw}. Not what the scene wants, so "Hold my layout" puts it back`);
      quiet.current = Date.now() + 6000;
      invoke('apply', { targets: targets(current, next), revertAfter: null }).catch(() => {});
    } else if (!current || drifted || !modesFit(current, snap)) {
      const now = matching(list, snap);
      logIt(`${saw}. ${drifted ? 'Not what the scene wants, and it is not put back' : current ? 'The scene\'s resolutions changed' : 'No scene was in use'}. Scene in use is now ${now ? `"${list.find(s => s.id === now)?.name}"` : 'none'}`);
      setActive(now);
    } else {
      logIt(`${saw}. Nothing to do`);
    }

    const d = appeared[0] ?? gone[0];
    if (!d) return;
    if (appeared.length) {
      const s = best(d.id);
      const job = moving.current[d.id];
      if (job && !job.back) return; // sent away and seen for a moment on its way out
      if (job) job.told = true;
      setToast({ id: job?.pill ?? Date.now(), icon: d.kind === 'tv' ? G.game : G.tv, title: d.kind === 'tv' ? `${d.name} just turned on` : `${d.name} is back on ${THIS_PC}`, body: '', actions: s ? [{ label: `Switch to ${s.name}`, scene: s.id, primary: true }] : [] });
    } else if (current?.layout[d.id]?.on && !moving.current[d.id]) {
      const s = best();
      setToast({ id: Date.now(), icon: G.swap, title: `${d.name} ${d.presence === 'off' ? 'was switched off' : 'went away'}`, body: '', actions: s ? [{ label: `Switch to ${s.name}`, scene: s.id, primary: true }] : [] });
    }
  };

  useEffect(() => {
    if (!LIVE) return;
    let stop: (() => void)[] = [];
    let gone = false; // this ended before the listeners below were in place, so they must not stay
    (async () => {
      const saved = JSON.parse((await invoke<string | null>('load_state')) ?? 'null') as { displays: Display[]; scenes: Scene[]; guard: boolean; wiring?: Wiring; hideImport?: boolean; askTvs?: boolean; favs?: string[]; peers?: Peer[]; soundPrefs?: SoundPrefs; appMix?: boolean; checkUpdates?: boolean; updateSeen?: string; sent?: Sent; guide?: Guide } | null;
      // If the displays can't be read (a missing tool, say), still open, empty, and say why,
      // rather than leaving a blank window.
      const snap = await invoke<Snapshot>('snapshot', { quick: true }).catch(e => { say(String(e)); return { displays: [], ddc: [] } as Snapshot; });
      snapRef.current = snap;
      noteSent(saved?.sent ?? {});
      const map = saved?.wiring;
      const ds = merge(saved?.displays ?? [], snap, sentRef.current).map(d => (map && sentRef.current[d.id] && showingOther(d, map, sentRef.current) ? { ...d, presence: 'away' as const, inUse: false } : d));
      const sc = fill(saved?.scenes?.length ? saved.scenes : firstScenes(ds, snap), ds);
      const now = matching(sc, snap);
      setDisplays(ds); setScenes(sc); setGuard(saved?.guard ?? true); setActive(now); setOpen(now || sc[0].id);
      setWiring(startWiring(saved?.wiring, ds));
      setHideImport(!!saved?.hideImport);
      setAskTvs(saved?.askTvs !== false);
      setFavs(saved?.favs ?? []);
      setPeers(saved?.peers ?? []);
      setSoundPrefs(saved?.soundPrefs ?? {});
      setCheckUpdates(saved?.checkUpdates !== false);
      setAppMix(!!saved?.appMix);
      setUpdateSeen(saved?.updateSeen ?? '');
      const list = saved ? startGuide(saved.guide, { scenes: sc, peers: saved.peers ?? [], wiring: saved.wiring ?? { machines: [], switches: [], links: [] }, favs: saved.favs ?? [] }) : { done: [], skipped: [], open: true };
      ticksSeen.current = list.done;
      setGuide(list);
      if (!saved) {
        setFirstRun(true); setView('welcome');
        // The Windows installer asks three things. Apply the answers once.
        const picked = JSON.parse((await invoke<string | null>('install_choices').catch(() => null)) ?? 'null') as { autostart?: boolean; hold?: boolean; updates?: boolean } | null;
        if (picked) {
          setAsked(true);
          setGuard(picked.hold !== false);
          setCheckUpdates(picked.updates !== false);
          if (picked.autostart) autoOn().then(() => { setAuto(true); invoke('autostart_tidy'); }).catch(() => {});
        }
      }
      setReady(true);
      stop = [
        await listen<Snapshot>('displays', e => onSnapshot(e.payload)),
        await listen('reverted', () => { logIt('the screens went back because nobody answered'); turn.current++; setApply(a => { if (a) { if (a.previous === a.scene) unsettle(); setActive(a.previous); setOpen(a.previous); } return null; }); setTune(t => t + 1); resyncRef.current(); }),
        await listen('confirm-fallback', () => setAskHere(true)),
        // Linux, at login: the app is putting back the layout kept last time. That is not a change to undo.
        await listen('layout-restoring', () => { quiet.current = Date.now() + 8000; }),
        await listen('layout-restored', () => resyncRef.current()),
        await listen<string>('tray-scene', e => startRef.current(e.payload)),
        await listen('ui-hello', () => { tell.current(); loadSoundRef.current(); }), // the tray menu asks each time it opens, so volumes are fresh
        await listen('tray-identify', () => identifyAllRef.current()), // Linux tray menu: Identify screens
        await listen<string>('show-view', e => { if (e.payload === 'peek') { document.body.classList.add('showpeek'); window.dispatchEvent(new Event('glance-peek')); } else if (e.payload === 'art') setArtOpen(true); else if (e.payload === 'party') cheerRef.current("You're all set", WHERE_GLANCE_IS); else if (e.payload === 'mix') { setAppMix(true); setTabRef.current('sound'); setView('settings'); } else if (e.payload === 'page') setPage(latest.current.displays[0]?.id ?? null); else if (e.payload === 'light' || e.payload === 'dark' || e.payload === 'system') setThemeRef.current(e.payload); else if (e.payload.startsWith('network')) { setNetTab((e.payload.split(':')[1] as NetTab) || 'phone'); setView('network'); } else if (e.payload.startsWith('settings:')) { setTabRef.current(e.payload.slice(9) as SetTab); setView('settings'); } else if (e.payload.startsWith('machine:')) { setMachineId(e.payload.slice(8)); setView('machine'); } else setView(e.payload as 'wiring'); }), // 'peek' pins the cables card open, for checking how it looks
        await listen<UiAction>('ui-action', e => act.current(e.payload)),
        await listen('phone-seen', () => phoneSeenRef.current()),
        await listen<{ id: number; what: string; body: unknown }>('remote-ask', e => answerRef.current(e.payload)),
      ];
      if (gone) { stop.forEach(f => f()); return; }
      // Started as `glance --scene <name>`: switch once everything is loaded.
      const asked = await invoke<string | null>('launch_scene').catch(() => null);
      if (asked) setTimeout(() => act.current({ do: 'start', scene: asked }), 300);
      // Asking the monitors about their inputs is slow, so it happens after the window is up.
      const full = await invoke<Snapshot>('snapshot', { quick: false });
      snapRef.current = full;
      setDdcProblem(full.ddc_problem);
      setDisplays(d => seen(d, full));
    })().catch(e => say(String(e)));
    return () => { gone = true; stop.forEach(f => f()); };
  }, []); // eslint-disable-line

  // Sending and bringing back belong to linked computers. Without one, a monitor's own page still
  // switches its input, which is all that can be done from here anyway.
  const linked = linkedBy(peers.length ? linkedNames(peers.map(p => ({ name: p.name, displays: peerNow[p.id]?.state.displays ?? [] })), displays, wiring.machines) : new Set());
  const shared = LIVE && peers.length > 0 ? sharedScreens(displays, reach, linked) : [];
  // The rest of a monitor's sockets are its own business, linked computers or not.
  const others = LIVE ? otherInputs(displays, linked, SELF) : [];
  const machinesRef = useRef<Machine[]>([]);
  // The tray menu and the pop-up are separate small windows. Tell them what to show.
  const confirming = apply?.phase === 'confirm';
  const tell = useRef(() => {});
  tell.current = () => {
    const state: UiState = { scenes, displays, active, shared, others, machines: machinesRef.current, troubles: Object.fromEntries(scenes.map(s => [s.id, troubles(s)])), confirm: null, sound: sounds.filter(x => favs.includes(x.id)).map(x => ({ ...x, name: niceName(x, soundPrefs), cap: soundPrefs[x.id]?.cap })), apps: appMix ? apps : [], toasts: pills.map(p => { const first = p.actions.find(a => a.primary && a.scene); return { id: p.id, icon: p.icon, title: p.title, busy: p.busy, action: first ? { label: first.label, scene: first.scene! } : undefined }; }) };
    emit('ui-state', state).catch(e => invoke('note', { text: `tell failed ${e}` }));
  };
  const act = useRef((_: UiAction) => {});
  act.current = a => {
    const byName = (v: string) => displays.find(x => x.id === v) ?? displays.find(x => x.name.toLowerCase() === v.toLowerCase()) ?? displays.find(x => x.name.toLowerCase().includes(v.toLowerCase()));
    if (a.do === 'start' && a.scene === UPDATE_NOW) installUpdate();
    else if (a.do === 'start' && a.scene === UPDATE_PAGE) seeUpdate();
    else if (a.do === 'start' && a.scene.startsWith(BRING)) start(a.scene);
    else if (a.do === 'start') { const s = scenes.find(x => x.id === a.scene) ?? scenes.find(x => x.name.toLowerCase() === a.scene.toLowerCase()); if (s) start(s.id, !!a.remote); }
    else if (a.do === 'power') { const d = byName(a.display); if (d && d.kind === 'tv' && d.net && d.netPower) tvSwitch(d, a.on); else if (d) {
        invoke('set_power', { id: d.id, on: a.on }).then(() => {
          // Believe it at once, so the phone can offer the way back. Asking the monitor again corrects this.
          patchDisplay(d.id, { asleep: !a.on || undefined });
          say(`${d.name} is turning ${a.on ? 'on' : 'off'}`);
          [3000, 9000].forEach(ms => setTimeout(() => invoke<Snapshot>('snapshot', { quick: false }).then(snap => onSnap.current(snap)).catch(() => {}), ms));
        }).catch(e => say(String(e)));
      }
    }
    else if (a.do === 'keep') keepIt();
    else if (a.do === 'back') goBack();
    else if (a.do === 'dismiss') dropPill(a.id);
    else if (a.do === 'nudge') askPeersRef.current();
    else if (a.do === 'peer-scene' || a.do === 'peer-input') {
      const p = peers.find(x => x.id === a.peer);
      if (p && a.do === 'peer-input') peerMove(p, a.display, a.code);
      else if (p && a.do === 'peer-scene') { const sc = peerNow[p.id]?.state.scenes.find(x => x.id === a.scene); if (sc) peerScene(p, sc); }
    }
    else if (a.do === 'peer-open') { if (peers.some(p => p.id === a.peer)) openMachine(a.peer); }
    else if (a.do === 'volume' || a.do === 'mute') {
      const out = sounds.find(x => x.id === a.id);
      if (out) (a.do === 'volume' ? invoke('set_volume', { id: out.id, volume: Math.min(a.volume, soundPrefs[out.id]?.cap ?? 1) }) : invoke('set_muted', { id: out.id, muted: a.muted })).then(() => loadSoundRef.current()).catch(() => {});
    }
    else if (a.do === 'sound') { const out = sounds.find(x => x.id === a.id); if (out) useSoundRef.current(out); }
    else if (a.do === 'input') {
      const d = byName(a.display);
      const want = a.code.toLowerCase();
      const inp = d?.inputs?.find(i => i.code.toLowerCase() === want) ?? d?.inputs?.find(i => i.machine?.toLowerCase() === want) ?? d?.inputs?.find(i => i.label.toLowerCase() === want);
      if (d && inp) sendInput(d, inp.machine ?? inp.label, inp.code);
    }
  };
  useEffect(() => {
    if (!LIVE || !ready) return;
    tell.current();
  }, [scenes, displays, active, pills, ready, sounds, favs, soundPrefs, apps, appMix, JSON.stringify([shared, others])]);
  // Showing the pill takes the keyboard from the tray menu, which closes it. So only touch the
  // pill when the pill itself changes, not every time a volume is read.
  useEffect(() => {
    if (!LIVE || !ready || PLATFORM === 'linux') return;
    invoke('popup_show', { label: 'pill', show: pills.length > 0 });
  }, [pills.length > 0, ready]);
  // Linux: a Wayland desktop will not let the pill window sit by the tray, so each pill goes out
  // as one of the desktop's own notifications instead, with the same words and the same button.
  const notified = useRef<Record<number, string>>({});
  useEffect(() => {
    if (!LIVE || !ready || PLATFORM !== 'linux') return;
    const was = notified.current;
    const now: Record<number, string> = {};
    for (const p of pills) {
      const first = p.actions.find(a => a.primary && a.scene);
      const action = first ? [first.label, first.scene!] : null;
      const key = JSON.stringify([p.title, action, !!p.busy]);
      now[p.id] = key;
      if (was[p.id] !== key) invoke('notify', { id: p.id, title: p.title, action, busy: !!p.busy }).catch(e => invoke('note', { text: `notify failed ${e}` }));
    }
    for (const id of Object.keys(was).map(Number)) if (!(id in now)) invoke('notify_close', { id }).catch(() => {});
    notified.current = now;
  }, [pills, ready]);
  // After a change, every screen asks "keep or go back" in large letters.
  useEffect(() => {
    if (!LIVE) return;
    // The app itself puts the question up once the screens have settled; this only clears it.
    if (!confirming) invoke('confirm_hide');
  }, [confirming]);

  // Resolution, refresh rate, rotation and scale of the display being looked at.
  interface Tuning { current: Mode; modes: Mode[]; rotation: number; scale: number | null; scale_recommended: number | null; scales: number[] }
  const [tuning, setTuning] = useState<Tuning | null>(null);
  const [tune, setTune] = useState(0); // bump to read the settings again
  useEffect(() => {
    setTuning(null);
    if (!LIVE || !display) return;
    const id = display.id;
    let stale = false;
    const trying = apply !== null;
    invoke<Tuning>('display_settings', { id }).then(t => {
      if (stale) return;
      setTuning(t);
      // Remember what the display offers, and what it normally runs at, for when it is off.
      setDisplays(list => list.map(d => {
        if (d.id !== id) return d;
        const caps = { modes: t.modes, scales: t.scales };
        const overridden = scenes.find(x => x.id === active)?.layout[id];
        const plain = !overridden?.mode && overridden?.scale == null && overridden?.rotation == null;
        // Not while a change is waiting to be kept: that setting may yet be undone.
        const defaults = d.defaults ?? (plain && !trying ? { mode: t.current, scale: t.scale ?? undefined, rotation: t.rotation } : undefined);
        return JSON.stringify(d.caps) === JSON.stringify(caps) && d.defaults === defaults ? d : { ...d, caps, defaults };
      }));
    }).catch(() => {});
    return () => { stale = true; };
  }, [display?.id, tune, active]);
  const setMode = (mode: Mode, rotation: number) => {
    if (!display) return;
    if (page) patchDisplay(display.id, { defaults: { ...display.defaults, mode, rotation } });
    quiet.current = Date.now() + 6000;
    invoke('set_mode', { id: display.id, mode, rotation, revertAfter: UNDO_SECONDS })
      .then(() => { setApply({ phase: 'confirm', scene: active, previous: active }); setTune(t => t + 1); })
      .catch(e => say(String(e)));
  };
  const setScale = (percent: number) => {
    if (!display) return;
    if (page) patchDisplay(display.id, { defaults: { ...display.defaults, scale: percent } });
    invoke('set_scale', { id: display.id, percent }).then(() => setTune(t => t + 1)).catch(e => say(String(e)));
  };

  // Small pictures of what each screen is showing, refreshed while the window is in view.
  const [shots, setShots] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!LIVE || !ready) return;
    const grab = () => { if (document.visibilityState === 'visible') invoke<[string, string][] | null>('thumbnails').then(list => {
      if (!list) return; // the window is hidden, so nothing was copied
      setShots(old => (list.length === Object.keys(old).length && list.every(([id, src]) => old[id] === src) ? old : Object.fromEntries(list)));
    }).catch(() => {}); };
    grab();
    const t = setInterval(grab, 4000);
    window.addEventListener('focus', grab); // opened from the tray: the last pictures are old
    return () => { clearInterval(t); window.removeEventListener('focus', grab); };
  }, [ready]);
  const shown = useMemo(() => displays.map(d => (shots[d.id] && d.inUse ? { ...d, faces: { ...d.faces, screenshot: shots[d.id] } } : d)), [displays, shots]);

  // Phone, Stream Deck and Home Assistant control.
  const [remote, setRemote] = useState<{ on: boolean; link: string | null; address: string | null }>({ on: false, link: null, address: null });
  // The name other computers see this one by: the name given to this computer on the cables page.
  // On Linux the computer's own name stands in until the user gives one.
  const [host, setHost] = useState('');
  useEffect(() => { if (LIVE && OS === 'linux') invoke<string>('host_name').then(setHost).catch(() => {}); }, []);
  const selfName = wiring.machines.find(m => m.self)?.name;
  const netName = OS === 'linux' && (!selfName || isSelf(selfName)) ? host || 'This computer' : selfName ?? 'This computer';
  useEffect(() => { if (LIVE) invoke<typeof remote>('remote_info').then(setRemote).catch(() => {}); }, []);

  const mixRef = useRef(appMix);
  mixRef.current = appMix;
  const loadSound = () => {
    invoke<SoundOut[]>('audio_devices').then(list => setSounds(old => (JSON.stringify(old) === JSON.stringify(list) ? old : list))).catch(() => {});
    if (mixRef.current) invoke<SoundOut[]>('audio_apps').then(list => setApps(old => (JSON.stringify(old) === JSON.stringify(list) ? old : list))).catch(() => {});
  };
  const loadSoundRef = useRef(loadSound);
  loadSoundRef.current = loadSound;
  // Apps come and go, so their list is read every few seconds while the mixer is switched on.
  useEffect(() => {
    if (!LIVE || !ready) return;
    if (!appMix) { setApps([]); return; }
    loadSoundRef.current();
    const t = setInterval(() => loadSoundRef.current(), 3000);
    return () => clearInterval(t);
  }, [appMix, ready]);
  /** Send sound to another output. The list changes at once and is then read back for real. */
  const useSound = (out: SoundOut) => {
    setSounds(list => list.map(x => ({ ...x, default: x.id === out.id })));
    invoke('set_audio', { id: out.id, name: out.name }).catch(e => say(String(e))).then(loadSound);
  };
  const useSoundRef = useRef(useSound);
  useSoundRef.current = useSound;
  // Linux: the tray menu shows which output is in use and its volume, and nothing tells Glance
  // when they change elsewhere, so they are read every few seconds.
  useEffect(() => {
    if (!LIVE || !ready || PLATFORM !== 'linux') return;
    const t = setInterval(() => loadSoundRef.current(), 6000);
    return () => clearInterval(t);
  }, [ready]);
  // Loudness limits. Anything found above its limit is turned back down, and while any limit
  // is set the levels are read every few seconds so a change made elsewhere is caught.
  const caps = Object.entries(soundPrefs).filter(([, p]) => p.cap && p.cap < 1);
  useEffect(() => {
    for (const s of sounds) {
      const cap = soundPrefs[s.id]?.cap;
      if (cap && cap < 1 && s.volume != null && s.volume > cap + 0.005) invoke('set_volume', { id: s.id, volume: cap }).then(() => loadSoundRef.current()).catch(() => {});
    }
  }, [sounds, soundPrefs]);
  useEffect(() => {
    if (!LIVE || !ready || caps.length === 0) return;
    const t = setInterval(() => loadSoundRef.current(), 4000);
    return () => clearInterval(t);
  }, [ready, caps.length]);
  // Backups: copies of the settings file in Documents\Glance backups.
  const [backups, setBackups] = useState<{ name: string; when: number; size: number }[]>([]);
  const [spareOpen, setSpareOpen] = useState<string | null>(null); // the monitor whose sockets with nothing plugged in are showing
  const [sure, setSure] = useState<string | null>(null); // which restore or reset is waiting for a second click
  const loadBackups = () => { invoke<typeof backups>('backup_list').then(setBackups).catch(() => {}); };
  useEffect(() => { if (LIVE && view === 'settings' && setTab === 'backup') { loadBackups(); setSure(null); } }, [view, setTab]);
  const stamp = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  /** Write what is on screen now to disk, then copy it. Without the write, the last change could be missing. */
  const backupNow = async (label: string) => {
    await invoke('save_state', { json: JSON.stringify({ displays, scenes, guard, wiring, hideImport, askTvs, favs, peers, soundPrefs, checkUpdates, updateSeen, appMix, sent, guide }) });
    return invoke<string>('backup_save', { name: `glance-${label}-${stamp()}.json` });
  };
  const saveBackup = () => backupNow('backup').then(() => { say('Backup saved'); loadBackups(); }).catch(e => say(String(e)));
  const restoreBackup = (name: string) => backupNow('before-restore').then(() => invoke('backup_restore', { name })).then(() => location.reload()).catch(e => say(String(e)));
  const startFresh = () => backupNow('before-reset').then(() => invoke('state_reset')).then(() => location.reload()).catch(e => say(String(e)));
  // Screens are matched by model, and only when each computer has exactly one of that model, so two
  // identical monitors are never mixed up.
  const hear = (peer: string, name: string, theirs: { id?: string; model?: string; input?: string; sure?: boolean; using?: boolean }[]) => {
    const says: Record<string, Told> = {};
    for (const t of theirs) {
      const mine = twin(t, theirs, latest.current.displays);
      if (mine && (t.sure || t.using)) says[mine.id] = { peer: name, input: t.sure ? t.input : undefined, using: !!t.using, from: peer, theirs: t.id };
    }
    heard.current = { ...heard.current, [peer]: says };
    const all = Object.assign({}, ...Object.values(heard.current)) as Record<string, Told>;
    if (JSON.stringify(all) === JSON.stringify(told.current)) return;
    told.current = all;
    if (snapRef.current) onSnap.current(snapRef.current);
  };
  // When something about this computer's screens changes, tell the linked computers to ask again now.
  const news = JSON.stringify([active, displays.map(d => [d.id, d.presence, d.input, d.inUse])]);
  useEffect(() => {
    if (!LIVE || !ready || peers.length === 0) return;
    const t = setTimeout(() => peers.forEach(p => { invoke('peer_nudge', { link: p.link }).catch(() => {}); }), 1500);
    return () => clearTimeout(t);
  }, [news, ready, peers.length]);
  // A computer that is unlinked takes everything about it along: what it said about shared monitors,
  // its open menu and its page.
  const linkedIds = peers.map(p => p.id).join();
  useEffect(() => {
    if (!LIVE || !ready) return;
    const still = (id: string) => peers.some(p => p.id === id);
    const gone = Object.keys(heard.current).filter(id => !still(id));
    if (gone.length) {
      heard.current = Object.fromEntries(Object.entries(heard.current).filter(([id]) => still(id)));
      told.current = Object.assign({}, ...Object.values(heard.current));
      if (snapRef.current) onSnap.current(snapRef.current);
    }
    setPeerNow(all => (Object.keys(all).every(still) ? all : Object.fromEntries(Object.entries(all).filter(([id]) => still(id)))));
    setPeerOpen(o => (o && !still(o.id) ? null : o));
    if (view === 'machine' && !still(machineId)) setView('main');
  }, [linkedIds, ready, view]); // eslint-disable-line
  const readState = (json: string): PeerState => { const st = JSON.parse(json) as Partial<PeerState>; return { ...st, scenes: st.scenes ?? [], displays: st.displays ?? [] }; };
  // Ask each linked computer what it is doing: now, every 15 seconds, and when this window is looked at again.
  const askPeers = (list: Peer[] = peers) => {
    for (const p of list) {
      invoke<string>('peer_state', { link: p.link })
        .then(json => {
          if (!peersRef.current.some(x => x.id === p.id)) return; // unlinked while it was answering
          const st = readState(json);
          hear(p.id, st.name ?? p.name, st.displays);
          setPeerNow(all => ({ ...all, [p.id]: { ok: true, state: st } }));
          if (st.name && st.name !== p.name) setPeers(ps => ps.map(x => (x.id === p.id ? { ...x, name: st.name! } : x)));
        })
        .catch(e => { if (!peersRef.current.some(x => x.id === p.id)) return; hear(p.id, p.name, []); setPeerNow(all => ({ ...all, [p.id]: { ok: false, why: String(e), state: all[p.id]?.state ?? UNKNOWN } })); });
    }
  };
  const peersRef = useRef(peers);
  peersRef.current = peers;
  const askPeersRef = useRef(askPeers);
  askPeersRef.current = askPeers;
  useEffect(() => {
    if (!LIVE || !ready || peers.length === 0) return;
    askPeersRef.current();
    const t = setInterval(() => askPeersRef.current(), 15000);
    const look = () => askPeersRef.current();
    window.addEventListener('focus', look);
    return () => { clearInterval(t); window.removeEventListener('focus', look); };
  }, [ready, peers.length]);
  const findPeers = () => { setFound(null); invoke<{ name: string; address: string }[]>('peers_find').then(setFound).catch(() => setFound([])); };
  useEffect(() => { if (LIVE && view === 'network' && netTab === 'computers') { findPeers(); setPairing(null); } }, [view, netTab]);
  // The address can change while Glance runs, so read it again each time the page opens.
  useEffect(() => { if (LIVE && view === 'network') invoke<typeof remote>('remote_info').then(setRemote).catch(() => {}); }, [view]);
  const addPeer = (name: string, link: string) => {
    const base = link.split('/#')[0];
    setPeers(ps => [...ps.filter(p => p.link.split('/#')[0] !== base), { id: `p-${Date.now()}`, name: name || 'Another computer', link }]); // pairing again replaces the old link
  };
  const startPair = (f: { name: string; address: string }) => {
    setPairing({ ...f, pin: '' });
    invoke('peer_pair_start', { address: f.address }).catch(e => { setPairing(null); say(String(e)); });
  };
  const finishPair = () => {
    if (!pairing || pairing.pin.length !== 6 || pairing.busy) return;
    const p = pairing;
    setPairing({ ...p, busy: true });
    invoke<string>('peer_pair_finish', { address: p.address, pin: p.pin })
      .then(link => { addPeer(p.name, link); setPairing(null); cheer(`Linked to ${p.name}`, remote.on ? 'Each computer can now switch the other.' : 'It is in the sidebar now, under Other computers.'); })
      .catch(e => { const why = String(e); if (why.includes('run out')) setPairing(null); else setPairing({ ...p, pin: '', busy: false }); say(why); });
  };
  // The other half: this computer was asked to show a PIN, or the other one has just typed it.
  useEffect(() => {
    if (!LIVE) return;
    const a = listen<{ pin: string; from: string } | null>('pair-pin', e => setShowPin(e.payload));
    const b = listen<{ name: string; link: string | null }>('peer-paired', e => {
      setShowPin(null);
      if (e.payload.link) addPeer(e.payload.name, e.payload.link);
      cheerRef.current(`Linked to ${e.payload.name || 'the other computer'}`, e.payload.link ? 'Each computer can now switch the other.' : 'That computer can now switch scenes here.');
    });
    return () => { a.then(f => f()); b.then(f => f()); };
  }, []);
  useEffect(() => { if (!showPin) return; const t = setTimeout(() => setShowPin(null), 120000); return () => clearTimeout(t); }, [showPin]);
  const linkPeer = (link: string): Promise<boolean> => {
    if (remote.address && link.startsWith(remote.address + '/')) { say("That is this computer's own link. Paste the one from the other computer"); return Promise.resolve(false); }
    if (peers.some(p => p.link === link)) { say('That computer is already linked'); return Promise.resolve(false); }
    return invoke<string>('peer_state', { link })
      .then(json => {
        const st = readState(json);
        const p: Peer = { id: `p-${Date.now()}`, name: st.name || 'Another computer', link };
        setPeers(ps => [...ps, p]);
        setPeerNow(all => ({ ...all, [p.id]: { ok: true, state: st } }));
        cheer(`Linked to ${p.name}`, 'It is in the sidebar now, under Other computers.');
        return true;
      })
      .catch(e => { say(String(e) === 'Not reachable' ? 'Could not reach that computer. Is Glance running on it?' : String(e)); return false; });
  };
  const peerNowRef = useRef(peerNow);
  peerNowRef.current = peerNow;
  /** Start a scene on a linked computer and report how that went. It fetches the screens it needs by itself. */
  const peerScene = (p: Peer, scene: { id: string; name: string }) => {
    const pill = Date.now();
    const end = (title: string, icon = 'E7F8') => setToast({ id: pill, icon, title, body: '', actions: [] });
    setToast({ id: pill, icon: 'E7F8', title: `Switching ${p.name} to ${scene.name}`, body: '', actions: [], busy: true });
    // Show it as chosen at once, then ask again for what really happened.
    setPeerNow(all => (all[p.id] ? { ...all, [p.id]: { ...all[p.id], state: { ...all[p.id].state, scenes: all[p.id].state.scenes.map(x => ({ ...x, active: x.id === scene.id })) } } } : all));
    (async () => {
      await invoke('peer_scene', { link: p.link, scene: scene.id });
      for (let i = 0; i < 5; i++) {
        await pause(2500);
        const st = readState(await invoke<string>('peer_state', { link: p.link }));
        if (st.scenes.find(x => x.id === scene.id)?.active) { askPeersRef.current(); end(`${p.name} is on ${scene.name}`); return; }
      }
      askPeersRef.current();
      end(`${p.name} has not switched to ${scene.name}. Look at its own screen`, 'E7BA');
    })().catch(e => { askPeersRef.current(); end(`${p.name}: ${String(e)}`, 'E7BA'); });
  };
  /** Move one of a linked computer's monitors. If the monitor is showing this computer, this one
   *  does the sending, because it has the live cable. Otherwise the other computer is asked to. */
  const peerMove = (p: Peer, display: string, code: string) => {
    const st = peerNowRef.current[p.id]?.state;
    const theirs = st?.displays.find(d => d.id === display);
    const inp = theirs?.inputs?.find(i => i.code === code);
    if (!st || !theirs || !inp) return;
    const mine = twin(theirs, st.displays, displays);
    if (theirs.presence !== 'here' && mine?.sure && mine.presence === 'here' && mine.inputs?.some(i => i.code === code)) { pushScreen(mine, isSelf(inp.machine) ? p.name : inp.machine, code); return; }
    const to = inp.via ? `its ${inp.label} socket` : isSelf(inp.machine) ? p.name : inp.machine ?? inp.label;
    const pill = Date.now();
    const end = (title: string, icon = G.swap) => setToast({ id: pill, icon, title, body: '', actions: [] });
    setToast({ id: pill, icon: G.swap, title: `Sending ${theirs.name} to ${to}`, body: '', actions: [], busy: true });
    (async () => {
      await invoke('peer_input', { link: p.link, display, input: code });
      for (let i = 0; i < 6; i++) {
        await pause(2500);
        const d = readState(await invoke<string>('peer_state', { link: p.link })).displays.find(x => x.id === display);
        const there = isSelf(inp.machine) ? d?.presence === 'here' : d?.presence === 'away' || d?.input === code;
        if (there) { askPeersRef.current(); end(`${theirs.name} is on ${to}`); return; }
      }
      askPeersRef.current();
      end(`${theirs.name} did not go to ${to}. Its own input button will do it`, 'E7BA');
    })().catch(e => { askPeersRef.current(); end(`${p.name}: ${String(e)}`, 'E7BA'); });
  };
  /** Linked computers as the menus and pages show them. */
  const machines: Machine[] = peers.map(p => {
    const now = peerNow[p.id];
    const state = now?.state ?? UNKNOWN;
    // It says itself which sockets have a computer linked to it. An older Glance does not, so there every named one counts.
    const knows = !!state.can?.includes('inputs');
    const byName = linkedBy(new Set([wiring.machines.find(m => m.self)?.name ?? '', ...peers.filter(x => x.id !== p.id).map(x => x.name)].map(n => n.toLowerCase())));
    return { id: p.id, name: p.name, ok: now?.ok, why: now?.why, state, others: knows ? otherInputs(state.displays, byName, p.name) : [], shared: sharedScreens(state.displays, d => {
      const mine = twin(state.displays.find(x => x.id === d.id) ?? {}, state.displays, displays);
      if (mine?.sure && mine.presence === 'here') return { ok: true, through: SELF };
      return d.input ? { ok: true } : { ok: false, hint: `It does not answer ${p.name}. Its own input button will bring it back` };
    }, knows ? byName : undefined) };
  });
  machinesRef.current = machines;
  const machineNews = JSON.stringify(machines);
  useEffect(() => { if (LIVE && ready) tell.current(); }, [machineNews, ready]);
  const toggleFav = (id: string) => setFavs(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]));
  useEffect(() => { if (LIVE && ready) loadSound(); }, [ready, open, active]);

  /** What would not work if this scene were started now. Empty when all is well. */
  const troubles = (s: Scene): string[] => {
    if (!LIVE) return [];
    return displays.filter(d => s.layout[d.id]?.on && d.presence !== 'here').map(d => {
      const box = wiring.links.find(l => l.to.startsWith(d.id + '::') && wiring.switches.some(x => x.id === l.from));
      const boxName = box && wiring.switches.find(x => x.id === box.from)?.name;
      const other = d.inputs?.find(i => i.machine && i.machine !== SELF && !i.via)?.machine;
      if (d.presence === 'off') return `${d.name} is switched off`;
      return boxName ? `${d.name} is not on this ${PC}. Press ${boxName} over to this ${PC}` : other ? `${d.name} is not showing this ${PC}. It may be on the ${other}` : `${d.name} is off or unplugged`;
    });
  };

  const [artOpen, setArtOpen] = useState(false);
  const [theme, setThemeState] = useState(() => localStorage.getItem('glance-theme') ?? 'system');
  const setTheme = (t: string) => {
    localStorage.setItem('glance-theme', t);
    setThemeState(t);
    const light = t === 'light' || (t === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    // The title bar is drawn by Windows, so tell it too. null means follow the system.
    if (LIVE) import('@tauri-apps/api/window').then(w => w.getCurrentWindow().setTheme(t === 'system' ? null : (t as 'light' | 'dark'))).catch(() => {});
  };
  useEffect(() => { if (LIVE && theme !== 'system') setTheme(theme); }, []);
  const setThemeRef = useRef(setTheme);
  setThemeRef.current = setTheme;
  // The miniature of the real desktop. Screens the live scene wants but can't have right now are
  // drawn too, as empty outlines that say why on hover.
  const desk = LIVE ? (() => {
    const items: { id: string; x: number; y: number; w: number; h: number; src: string; tint: string; why?: string }[] = [];
    for (const r of (snapRef.current?.displays ?? []).filter(r => r.active)) {
      const d = displays.find(x => x.id === r.id);
      const gone = !!d && d.presence !== 'here';
      if (!gone && !shots[r.id]) continue;
      items.push({ id: r.id, x: r.x, y: r.y, w: r.width, h: r.height, src: gone ? '' : shots[r.id], tint: d?.tint ?? '#888', why: gone ? `${d!.name} is switched off` : undefined });
    }
    const live = scenes.find(x => x.id === active);
    if (live && items.length) {
      const why = troubles(live);
      for (const d of displays) {
        const p = live.layout[d.id];
        if (!p?.on || items.some(i => i.id === d.id)) continue;
        const sz = sizedIn(p, d);
        // Where the scene puts it, unless Windows has closed the gap and something else is there now.
        const clash = items.some(i => p.x < i.x + i.w && p.x + sz.w > i.x && p.y < i.y + i.h && p.y + sz.h > i.y);
        const x = clash ? Math.max(...items.map(i => i.x + i.w)) : p.x;
        items.push({ id: d.id, x, y: clash ? 0 : p.y, w: sz.w, h: sz.h, src: '', tint: d.tint, why: why.find(t => t.startsWith(d.name)) ?? `${d.name} is not connected` });
      }
    }
    return items;
  })() : [];

  const deleteScene = () => {
    const rest = scenes.filter(s => s.id !== scene.id);
    if (!rest.length) return;
    setScenes(rest); setOpen(rest[0].id); if (active === scene.id) setActive('');
  };
  /** A name no other scene has, so `glance --scene <name>` and the phone remote always know which one is meant. */
  const uniqueName = (name: string, except?: string) => {
    const taken = (n: string) => scenes.some(s => s.id !== except && s.name.trim().toLowerCase() === n.trim().toLowerCase());
    if (!taken(name)) return name;
    let i = 2;
    while (taken(`${name} ${i}`)) i++;
    return `${name} ${i}`;
  };
  /** When a name has been typed: tidy it, and if another scene has it already, number this one. */
  const settleName = (id: string) => {
    const s = scenes.find(x => x.id === id);
    if (!s) return;
    const typed = s.name.trim() || 'Scene';
    const name = uniqueName(typed, id);
    if (name === s.name) return;
    patchScene(id, { name });
    if (name !== typed) say(`There is already a scene called ${typed}, so this one is ${name}`);
  };
  const deleteDisplay = (d: Display) => {
    const r = forget(d.id, displays, scenes);
    setSelected(null); setDisplays(r.displays); setScenes(r.scenes);
    if (!r.scenes.some(s => s.id === open)) setOpen(r.scenes[0]?.id ?? '');
  };

  // Keyboard shortcuts that work from anywhere. Stored as "Alt + L", registered as "Alt+L".
  const [recording, setRecording] = useState(false);
  const hotkeys = scenes.map(s => `${s.id}=${s.hotkey ?? ''}`).join(',');
  const [keyTrouble, setKeyTrouble] = useState<Record<string, boolean>>({}); // scenes whose shortcut could not be set
  const [wayland, setWayland] = useState(false);
  useEffect(() => { if (LIVE) invoke<string>('session').then(k => setWayland(k === 'wayland')).catch(() => {}); }, []);
  useEffect(() => {
    if (!LIVE || !ready) return;
    let stale = false;
    (async () => {
      await unregisterAll().catch(() => {});
      const trouble: Record<string, boolean> = {};
      for (const s of scenes) {
        if (!s.hotkey || stale || recording) continue; // while a new one is being chosen, the old ones must not fire
        await register(s.hotkey.replace(/ /g, ''), e => { if (e.state === 'Pressed') { logIt(`shortcut ${s.hotkey} pressed`); startRef.current(s.id); } })
          .catch(e => { trouble[s.id] = true; logIt(`shortcut ${s.hotkey}: ${e}`); say(ON_WINDOWS || OS === 'mac' ? `${keys(s.hotkey!)} is already used by another app` : `Glance couldn't set ${s.hotkey} as a shortcut`); });
      }
      if (!stale) setKeyTrouble(trouble);
    })();
    return () => { stale = true; };
  }, [hotkeys, ready, recording]); // eslint-disable-line
  useRecorder(recording, hotkey => patchScene(scene.id, { hotkey }), () => setRecording(false));

  const [auto, setAuto] = useState(false);
  useEffect(() => { if (LIVE) autoIs().then(setAuto).catch(() => {}); }, []);
  const toggleAuto = (on: boolean) => { setAuto(on); (on ? autoOn().then(() => invoke('autostart_tidy')) : autoOff()).catch(e => { setAuto(!on); say(String(e)); }); };

  // Profiles from Monitor Profile Switcher that are not scenes here yet.
  const [old, setOld] = useState<[string, string][]>([]);
  useEffect(() => { if (LIVE) invoke<[string, string][]>('old_profiles').then(setOld).catch(() => {}); }, []);
  const oldLeft = old.filter(([name]) => !scenes.some(s => s.name.toLowerCase() === name.toLowerCase()));
  const bringOld = () => {
    const r = importOld(old, displays, scenes);
    setDisplays(r.displays); setScenes(r.scenes);
    say(r.added ? `Brought in ${r.added} ${r.added === 1 ? 'scene' : 'scenes'}` : 'Nothing new to bring in');
  };

  const identifyOn = (d: Display) => {
    setIdentify(d.id); setTimeout(() => setIdentify(null), 1600);
    const r = snapRef.current?.displays.find(x => x.id === d.id);
    if (LIVE && r?.active) invoke('identify', { x: r.x, y: r.y, w: r.width, h: r.height, n: String(displays.filter(x => x.presence === 'here').indexOf(d) + 1), name: d.name, tint: d.tint });
    else if (LIVE) say(`${d.name} is not showing ${THIS_PC} right now`);
  };
    
  /** Every screen in use shows its number at once (the Linux tray menu's Identify screens). */
  const identifyAll = () => {
    const here = displays.filter(d => d.presence === 'here');
    here.forEach((d, i) => {
      const r = snapRef.current?.displays.find(x => x.id === d.id);
      if (LIVE && r?.active) invoke('identify', { x: r.x, y: r.y, w: r.width, h: r.height, n: String(i + 1), name: d.name, tint: d.tint, slot: i }).catch(() => {});
    });
  };
  const identifyAllRef = useRef(identifyAll);
  identifyAllRef.current = identifyAll;

  // Linux: a tray icon there can only show the desktop's own menu, so the menu gets what the
  // pop-up shows elsewhere: scenes, starred outputs, the volume, input switching. The app only
  // rebuilds it when something it shows has changed.
  useEffect(() => {
    if (!LIVE || !ready || PLATFORM !== 'linux') return;
    const t = setTimeout(() => {
      const cur = sounds.find(x => x.default);
      // The same rows as the pop-up's (Menu.tsx): send and bring back, then the quiet other inputs.
      const moves = (list: Shared[]) => list.flatMap(x => [
        ...x.stops.map(st => ({ display: x.id, code: st.code, label: st.via ? `Switch ${x.name} to ${st.label}` : `Send ${x.name} to ${st.to}` })),
        ...(x.back ? [{ display: x.id, code: x.back.code, label: `Bring ${x.name} back` }] : []),
      ]);
      const rest = (list: Others[]) => list.flatMap(o => o.sockets.map(k => ({ display: o.id, code: k.code, label: `${o.name}: ${k.name}`, now: k.now })));
      const machines = machinesRef.current.map(m => ({
        id: m.id, name: m.name, status: machineStatus(m), ok: !!m.ok,
        scenes: m.state.scenes.map(x => ({ id: x.id, name: x.name, active: !!x.active })),
        inputs: moves(m.shared), others: rest(m.others),
      }));
      invoke('tray_menu', { state: {
        scenes: scenes.map(s => ({ id: s.id, name: s.name, active: s.id === active })),
        sound: sounds.filter(x => favs.includes(x.id)).map(x => ({ id: x.id, name: niceName(x, soundPrefs), default: x.default })),
        volume: cur ? { id: cur.id, name: niceName(cur, soundPrefs), volume: cur.volume ?? null, muted: !!cur.muted, cap: soundPrefs[cur.id]?.cap ?? null } : null,
        inputs: moves(shared),
        others: rest(others),
        machines,
        identify: displays.some(d => d.presence === 'here' && d.inUse),
      } }).catch(e => invoke('note', { text: `tray menu: ${e}` }));
    }, 250);
    return () => clearTimeout(t);
  }, [scenes, active, ready, sounds, favs, soundPrefs, displays, JSON.stringify([shared, others, machinesRef.current])]); // eslint-disable-line


  // This computer's setup, as linked computers may see it.
  const setup: Setup = { scenes, displays, settings: { guard, askTvs, checkUpdates }, sound: { favs, prefs: soundPrefs }, wiring, outputs: sounds };
  const setupRef = useRef(setup);
  setupRef.current = setup;
  // A linked computer has opened this one's page and wants to read the setup or change it.
  const answerRef = useRef((_: { id: number; what: string; body: unknown }) => {});
  answerRef.current = q => {
    const send = (code: number, body: string) => { invoke('remote_answer', { id: q.id, code, body }).catch(() => {}); };
    if (!ready || firstRun) return send(503, 'Glance is still being set up there');
    if (q.what === 'config') return send(200, JSON.stringify(configOf(setupRef.current)));
    const r = change(setupRef.current, q.body);
    if (r.code === 422) return send(422, r.why);
    if (r.code === 409) return send(409, JSON.stringify({ clashes: r.clashes }));
    const was = setupRef.current, now = r.setup;
    setupRef.current = now; // the next change may arrive before this one is drawn
    if (now.scenes !== was.scenes) {
      setScenes(now.scenes);
      if (!now.scenes.some(s => s.id === open)) setOpen(now.scenes[0].id);
      if (active && !now.scenes.some(s => s.id === active)) setActive('');
      const at = (list: Scene[]) => JSON.stringify(list.find(s => s.id === active)?.layout);
      if (active && at(now.scenes) !== at(was.scenes)) setPending(true);
    }
    if (now.displays !== was.displays) setDisplays(now.displays);
    if (now.settings !== was.settings) { setGuard(now.settings.guard); setAskTvs(now.settings.askTvs); setCheckUpdates(now.settings.checkUpdates); }
    if (now.sound !== was.sound) { setFavs(now.sound.favs); setSoundPrefs(now.sound.prefs); }
    if (now.wiring !== was.wiring) setWiring(now.wiring);
    send(200, '{"ok":true}');
    say('Another computer changed the setup here');
  };
  // The phone page reaches linked computers through this one, so the network side needs the list.
  useEffect(() => { if (LIVE && ready) invoke('remote_peers', { list: peers }).catch(() => {}); }, [peers, ready]);
  // Small copies of the scene pictures for the phone page. What this computer says about itself only
  // mentions a picture once the network side has it.
  const [pics, setPics] = useState<Record<string, string>>({});
  const picsSent = useRef('[]');
  useEffect(() => {
    if (!LIVE || !ready) return;
    let on = true;
    phonePics(scenes).then(async list => {
      const now = JSON.stringify(list.map(p => [p.scene, p.v]));
      if (!on || now === picsSent.current) return;
      await invoke('remote_art', { list: list.map(p => ({ scene: p.scene, bytes: p.bytes })) });
      picsSent.current = now;
      setPics(Object.fromEntries(list.map(p => [p.scene, p.v])));
    }).catch(() => {});
    return () => { on = false; };
  }, [scenes, ready]);
  // Save names, colours and scenes a moment after they change, and keep the tray menu in step.
  // Much of what brings this on (a volume, news from a linked computer) is not saved, so the file
  // is only written when it would say something else.
  const written = useRef('');
  useEffect(() => {
    if (!LIVE || !ready) return;
    const t = setTimeout(() => {
      // Nothing is saved until setup is finished, so quitting half way starts it again next time.
      const json = JSON.stringify({ displays, scenes, guard, wiring, hideImport, askTvs, favs, peers, soundPrefs, checkUpdates, updateSeen, appMix, sent, guide });
      if (!firstRun && json !== written.current) { written.current = json; invoke('save_state', { json }).catch(e => { written.current = ''; logIt(`the settings could not be saved: ${e}`); }); }
      if (PLATFORM !== 'linux') invoke('set_tray', { scenes: scenes.map(s => ({ id: s.id, name: s.name, active: s.id === active })) });
      invoke('remote_state', { json: JSON.stringify(stateOf(setup, { name: netName, version, os: OS, active, linked }, pics)) });
    }, 400);
    return () => clearTimeout(t);
  }, [displays, scenes, guard, active, ready, wiring, hideImport, askTvs, favs, peers, soundPrefs, checkUpdates, updateSeen, appMix, firstRun, guide, version, sounds, pics, sent, machineNews, netName]);

  // Keep the wiring and the displays in step: this PC's cables follow what we can see, and the
  // sockets take their names ("Mac") from the cables.
  useEffect(() => {
    if (!LIVE || !ready || !wiring.machines.length) return;
    const w = autoWire(wiring, displays);
    if (w !== wiring) { setWiring(w); return; }
    const ds = labelFromWiring(displays, wiring);
    if (ds.some((d, i) => d !== displays[i])) setDisplays(ds);
  }, [displays, wiring, ready]);


  // TVs: find each one on the network once, then keep asking whether it is on.
  const onSnap = useRef(onSnapshot);
  onSnap.current = onSnapshot;
  const tvs = displays.filter(d => d.kind === 'tv').map(d => `${d.id}|${d.net ?? '?'}|${d.mac ? 1 : 0}`).join(',');
  useEffect(() => {
    if (!LIVE || !ready) return;
    if (!askTvs) {
      // Turned off: forget what the TVs said and go back to what Windows reports.
      asleep.current = {};
      if (snapRef.current) onSnap.current(snapRef.current);
      return;
    }
    const list = latest.current.displays.filter(d => d.kind === 'tv');
    const lost = list.filter(d => d.net === undefined);
    if (lost.length) {
      invoke<string[]>('find_tvs').then(found => {
        const free = found.filter(h => !latest.current.displays.some(d => d.net === h));
        lost.forEach((d, i) => patchDisplay(d.id, { net: free[i] ?? '' }));
      }).catch(() => {});
    }
    // A pass from pairing runs out after a couple of weeks, so swap it for a new one each time Glance starts.
    list.filter(d => d.net && d.tvKey?.startsWith('auth=')).forEach(d => { invoke<string | null>('tv_renew', { host: d.net, key: d.tvKey }).then(k => { if (k) patchDisplay(d.id, { tvKey: k }); }).catch(() => {}); });
    // Learn how to wake each TV while it can be reached. It is only ever asked on the home network.
    list.filter(d => d.net && !d.mac).forEach(d => { invoke<string>('tv_wake_info', { host: d.net }).then(mac => patchDisplay(d.id, { mac })).catch(() => {}); });
    const ask = () => list.filter(d => d.net).forEach(d => {
      invoke<string>('tv_power', { host: d.net }).then(status => {
        const off = status !== 'active';
        // A paired TV also says which socket it is showing, so "on, but not on this computer" can be told apart.
        const tv = latest.current.displays.find(x => x.id === d.id);
        if (!off && tv?.tvKey && tv.tvPort) invoke<number | null>('tv_showing', { host: d.net, key: tv.tvKey }).then(port => {
          const other = port != null && port !== tv.tvPort;
          if (!!tvElsewhere.current[d.id] === other) return;
          tvElsewhere.current = { ...tvElsewhere.current, [d.id]: other };
          if (snapRef.current) onSnap.current(snapRef.current);
        }).catch(() => {});
        else if (off && tvElsewhere.current[d.id]) tvElsewhere.current = { ...tvElsewhere.current, [d.id]: false };
        const first = !(d.id in asleep.current);
        if (!first && asleep.current[d.id] === off) return;
        asleep.current = { ...asleep.current, [d.id]: off };
        // The first answer after starting only sets the scene. Later changes are news worth a suggestion.
        if (first) { if (off) setDisplays(list => list.map(x => (x.id === d.id ? { ...x, presence: 'off' as const, inUse: false } : x))); }
        else if (snapRef.current) onSnap.current(snapRef.current);
      }).catch(() => {}); // no answer tells us nothing, so leave things as they are
    });
    ask();
    const t = setInterval(ask, 8000);
    return () => clearInterval(t);
  }, [ready, tvs, askTvs]);

  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    if (!apply || LIVE) return;
    if (apply.phase === 'applying') {
      const t = setTimeout(() => { setActive(apply.scene); setApply({ ...apply, phase: 'confirm' }); }, 750);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => { setActive(apply.previous); setOpen(apply.previous); setApply(null); }, 10000);
    return () => clearTimeout(t);
  }, [apply]);

  // ---- prototype only: pretend the hardware did something ----
  const present = (list: Display[]) => list.filter(d => d.presence === 'here').map(d => d.id);
  const bestScene = (list: Display[]) => {
    const here = present(list);
    return scenes
      .filter(s => list.every(d => !s.layout[d.id].on || here.includes(d.id)))
      .sort((a, b) => Object.values(b.layout).filter(p => p.on).length - Object.values(a.layout).filter(p => p.on).length)[0];
  };
  const simulate = (id: string, presence: Presence) => {
    const d = displays.find(x => x.id === id)!;
    const next = displays.map(x => (x.id === id ? { ...x, presence } : x));
    setDisplays(next);
    const best = bestScene(next);
    const uses = (s?: Scene) => !!s && s.layout[id].on;
    let s: Suggestion;
    if (id === 'tv' && presence === 'here') {
      s = { id: Date.now(), icon: G.game, title: `${d.name} just turned on`, body: guard ? `${SYSTEM_FIRST} tried to add it to your desktop. Glance kept your layout as it was.` : 'Want to play on it?', actions: [{ label: 'Switch to Gaming', scene: 'gaming', primary: true }, { label: 'Not now' }] };
    } else if (presence === 'here') {
      s = uses(best) && best.id !== active
        ? { id: Date.now(), icon: G.tv, title: `${d.name} is showing this ${PC} again`, body: `${best.name} uses the displays you have right now.`, actions: [{ label: `Switch to ${best.name}`, scene: best.id, primary: true }, { label: 'Not now' }] }
        : { id: Date.now(), icon: G.add, title: `${d.name} is showing this ${PC} again`, body: 'None of your scenes use exactly these displays.', actions: [{ label: 'Make a scene from this', primary: true }, { label: 'Leave it off' }] };
    } else {
      const activeScene = scenes.find(x => x.id === active)!;
      if (!activeScene.layout[id].on) { setToast(null); return; }
      s = { id: Date.now(), icon: presence === 'off' ? G.power : G.swap, title: presence === 'off' ? `${d.name} turned off` : `${d.name} switched to another computer`, body: best ? `${best.name} fits the displays that are left.` : 'No scene fits what is left.', actions: best ? [{ label: `Switch to ${best.name}`, scene: best.id, primary: true }, { label: `Stay on ${activeScene.name}` }] : [{ label: 'OK', primary: true }] };
    }
    setToast(s);
  };

  // ?sim=tv fires one fake event on load, for screenshots
  useEffect(() => { if (params.get('sim') === 'tv') simulate('tv', 'here'); }, []); // eslint-disable-line

  useEffect(() => {
    if (!pills.length) return;
    // Each pill leaves on its own clock: 14 seconds for a message or a question, longer for a job that is stuck.
    const ends = (p: Suggestion) => (born.current[p.id] ?? Date.now()) + (p.busy ? 90000 : p.actions.length ? 14000 : 8000);
    const t = setTimeout(() => setPills(list => list.filter(p => ends(p) > Date.now())), Math.max(50, Math.min(...pills.map(ends)) - Date.now()));
    return () => clearTimeout(t);
  }, [pills]);

  const sendInput = (d: Display, machine?: string, code?: string) => {
    if (LIVE) {
      if (!code || (code === d.input && d.presence === 'here')) return; // already showing that
      if (moving.current[d.id]) return; // on its way already
      if (d.presence === 'away' && code === mySocket(d)?.code) fetchScreen(d, code); else pushScreen(d, machine, code);
      return;
    }
    if (machine === SELF) patchDisplay(d.id, { presence: 'here' });
    else simulate(d.id, 'away');
  };

  // ---- getting started ----
  // Items tick themselves when the setup shows they are done, wherever that was done from.
  const facts = achieved({ scenes, peers, wiring, favs }).join();
  useEffect(() => { if (LIVE && ready && facts) finished(...(facts.split(',') as TaskId[])); }, [facts, ready]);
  const phoneSeenRef = useRef(() => {});
  phoneSeenRef.current = () => {
    if (guide.done.includes('phone')) return;
    finished('phone');
    // Only celebrated in front of someone who is setting it up. A phone linked long ago just gets its tick.
    if (view === 'network' && netTab === 'phone') cheer('Your phone is connected', 'Press a scene on it and watch your screens follow.');
  };
  // Where Done goes on a page that an item opened. Opened any other way, each goes where it always did.
  const wiringBack = useRef<'settings' | 'main' | 'next'>('settings');
  const screensBack = useRef<'wiring' | 'main' | 'next'>('wiring');
  const settingsBack = useRef<'main' | 'next'>('main');
  const buildBack = useRef<'main' | 'next'>('main');
  useEffect(() => {
    if (view === 'main' || view === 'settings') { wiringBack.current = 'settings'; screensBack.current = 'wiring'; }
    if (view === 'main') settingsBack.current = 'main';
  }, [view]);
  useEffect(() => { if (!coach) return; const t = setTimeout(() => setCoach(false), 12000); return () => clearTimeout(t); }, [coach]);
  const openTask = (id: TaskId) => {
    const from = view === 'next' ? 'next' as const : 'main' as const;
    setPage(null); setSelected(null);
    if (id === 'phone' || id === 'computer') openNetwork(id === 'phone' ? 'phone' : 'computers', from);
    else if (id === 'cables') { wiringBack.current = from; setView('wiring'); }
    else if (id === 'screens') { screensBack.current = from; setView('connect'); }
    else if (id === 'sound') { settingsBack.current = from; setSetTab('sound'); setView('settings'); }
    // There is nothing to switch to until there is a second scene.
    else if (id === 'scene' || scenes.length < 2) { buildBack.current = from; setView('build'); }
    else { const other = scenes.find(s => s.id !== active && !troubles(s).length) ?? scenes.find(s => s.id !== active) ?? scenes[0]; setOpen(other.id); setView('main'); setCoach(true); }
  };
  /** Setup is over, however far it got: from here on everything is saved. */
  const endSetup = (to: 'main' | 'next') => { setFirstRun(false); setView(to); };

  if (!ready || !scene) return <div className="backdrop live" />;

  // The same three picture choices appear in Settings and on the first-run page.
  const bootChoice = (on: boolean, set: (v: boolean) => void) => (
    <Choice name="boot" icon="E7E8" title={OS === 'mac' ? 'When you log in' : 'When you sign in'} value={on ? 'on' : 'off'} onChange={v => set(v === 'on')} options={[
                      { id: 'on', title: 'Glance starts by itself', text: `It waits in the ${TRAY} with no window, so shortcuts and suggestions work straight away`, art: Art.bootOn },
                      { id: 'off', title: 'Only when I open it', text: 'Nothing runs until you start Glance yourself', art: Art.bootOff },
                    ]} />
  );
  const holdChoice = (
    <Choice name="hold" icon="E72E" title="When a screen turns on or is plugged in" value={guard ? 'on' : 'off'} onChange={v => setGuard(v === 'on')} options={[
                      { id: 'off', title: `${SYSTEM_FIRST} adds it`, text: `The new screen joins your desktop at once, as ${SYSTEM} normally does`, art: Art.holdOff },
                      { id: 'on', title: 'Hold my layout', text: 'Glance puts your scene back and asks what you want to do with the new screen', art: Art.holdOn },
                    ]} />
  );
  const updChoice = (
    <Choice name="upd" icon="E895" title="New versions" value={checkUpdates ? 'on' : 'off'} onChange={v => setCheckUpdates(v === 'on')} options={[
                      { id: 'on', title: 'Tell me', text: 'Glance asks GitHub once a day and sends nothing about you. It installs a new version only when you press the button', art: Art.updOn },
                      { id: 'off', title: "Don't check", text: 'Glance never contacts GitHub', art: Art.updOff },
                    ]} />
  );

  return (
    <div className={`backdrop ${LIVE ? 'live' : ''}`}>
      <motion.div className="window" layout transition={soft}>
        {!LIVE && <div className="titlebar"><Logo size={16} /><span>Glance</span><span className="grow" /><i><Icon g={G.min} /></i><i><Icon g={G.max} /></i><i className="x"><Icon g={G.close} /></i></div>}
        <>
          {view === 'onboarding' ? (
            <motion.div key="onb" className="fill" exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.25 }}>
              <Onboarding displays={displays} scenes={scenes} onDisplays={setDisplays} onDone={() => setView('main')} />
            </motion.div>
          ) : view === 'tour' ? (
            <motion.div key="tour" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <Tour first={firstRun} onDone={() => setView(firstRun ? (asked ? 'connect' : 'yours') : 'settings')} last={firstRun ? (asked ? 'Find my screens' : 'Next') : 'Done'} />
            </motion.div>
          ) : view === 'welcome' ? (
            <motion.div key="welcome" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <Welcome onSetup={() => setView(asked ? 'connect' : 'yours')} onTour={() => setView('tour')} onSkip={() => endSetup('main')} />
            </motion.div>
          ) : view === 'next' ? (
            <motion.div key="next" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <WhatNext guide={guide} seen={ticksSeen} onOpen={openTask} onDone={() => { cheer("You're all set", WHERE_GLANCE_IS); setView('main'); }} />
            </motion.div>
          ) : view === 'build' ? (
            <motion.div key="build" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <SceneBuilder displays={displays} from={scene.layout} onCancel={() => setView(buildBack.current)} onCreate={s => {
                const id = `scene-${Date.now()}`, name = uniqueName(s.name);
                setScenes([...scenes, { ...s, id, name, icon: '', colour: '#d9a441' }]);
                setOpen(id); setSelected(null); setPage(null); setView('main'); setCoach(true);
                if (!guide.done.includes('scene')) cheer('Your first scene', `Press Switch to ${name} to try it.`);
              }} />
            </motion.div>
          ) : view === 'yours' ? (
            <motion.div key="yours" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <div className="yours">
                <Steps at={1} />
                <div className="prefs-head"><Mascot pose="point" size={64} /><div><h2>Make it yours</h2><p>Three choices before Glance looks for your screens. You can change all of them later in Settings.</p></div></div>
                {bootChoice(wantAuto, setWantAuto)}
                {holdChoice}
                {updChoice}
                <div className="yours-foot"><button className="primary" onClick={() => { if (wantAuto !== auto) toggleAuto(wantAuto); setAsked(true); setView('connect'); }}>Find my screens</button></div>
              </div>
            </motion.div>
          ) : view === 'network' ? (
            <motion.div key="network" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <NetworkPage tab={netTab} onTab={setNetTab} onDone={() => setView(netFrom.current)} say={say}
                info={remote} onRemote={(on, newKey = false) => invoke<typeof remote>('remote_set', { on, newKeyToo: newKey }).then(setRemote).catch(e => say(String(e)))}
                machines={machines} onOpen={openMachine} onUnlink={id => { const p = peers.find(x => x.id === id); setPeers(ps => ps.filter(x => x.id !== id)); if (p) say(`${p.name} unlinked`); }}
                found={found && found.filter(f => !peers.some(p => p.link.includes(`//${f.address}:`)))} onFind={findPeers}
                pairing={pairing} onPair={startPair} onPin={pin => setPairing(p => p && { ...p, pin })} onFinish={finishPair} onCancel={() => setPairing(null)} onPaste={linkPeer}
                askTvs={askTvs} onAskTvs={setAskTvs} />
            </motion.div>
          ) : view === 'machine' && machines.some(m => m.id === machineId) ? (
            <motion.div key={`machine-${machineId}`} className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              {(() => {
                const m = machines.find(x => x.id === machineId)!, p = peers.find(x => x.id === machineId)!;
                const tell = (r: Promise<unknown>) => { r.then(() => setTimeout(() => askPeersRef.current(), 400)).catch(e => say(`${p.name}: ${String(e)}`)); };
                return <MachinePage m={m} say={say} onDone={() => setView('main')}
                  onScene={id => { const sc = m.state.scenes.find(x => x.id === id); if (sc) peerScene(p, sc); }}
                  onMove={(d, code) => peerMove(p, d, code)}
                  onPower={(d, on) => { tell(invoke('peer_power', { link: p.link, display: d, on })); setTimeout(() => askPeersRef.current(), 4000); }}
                  onSound={body => tell(invoke('peer_sound', { link: p.link, body }))}
                  read={async () => JSON.parse(await invoke<string>('peer_config', { link: p.link }))}
                  write={async changes => { const r = await invoke<{ code: number; body: { clashes?: string[] } }>('peer_change', { link: p.link, changes }); askPeersRef.current(); return r.code === 200 ? [] : r.body.clashes ?? ['?']; }} />;
              })()}
            </motion.div>
          ) : view === 'connect' ? (
            <motion.div key="connect" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <Screens displays={displays} layout={snapRef.current ? currentLayout(snapRef.current) : scene.layout} first={firstRun} onPatch={patchDisplay} onIdentify={identifyOn}
                onNext={() => { finished('screens'); if (firstRun) endSetup('next'); else setView(screensBack.current); }} />
            </motion.div>
          ) : view === 'settings' ? (
            <motion.div key="settings" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <div className="prefs">
                <nav className="prefs-nav" aria-label="Settings sections">
                  <div className="prefs-title"><h1>Settings</h1></div>
                  {SETTABS.map(t => (
                    <button key={t.id} className={setTab === t.id ? 'on' : ''} onClick={() => setSetTab(t.id)} aria-current={setTab === t.id}>
                      {setTab === t.id && <motion.span layoutId="prefs-bg" className="prefs-bg" transition={spring} />}
                      <Icon g={t.icon} size={16} /><span>{t.name}</span>
                      {t.id === 'about' && update && <i className="newdot" title={`Glance ${update.version} is out`} />}
                    </button>
                  ))}
                  <button onClick={() => openNetwork('phone', 'settings')} title="Phone control, linked computers and TVs on the network"><Icon g="E701" size={16} /><span>Phone and network</span><span className="grow" /><Icon g="E76C" size={10} /></button>
                  <span className="grow" />
                  <button className="primary" onClick={() => setView(settingsBack.current)}>Done</button>
                </nav>
                <motion.section key={setTab} className="prefs-body" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={soft}>
                  <header className="prefs-head">
                    {setTab === 'about' ? <Mascot pose="wave" size={128} bob /> : <span className="prefs-icon"><Icon g={SETTABS.find(t => t.id === setTab)!.icon} size={26} /></span>}
                    <div><h2>{setTab === 'about' ? 'Glance' : SETTABS.find(t => t.id === setTab)!.name}</h2><p>{setTab === 'about' ? `Version ${version || '0.1.0'}. Free and open source, under the MIT licence.` : SETTABS.find(t => t.id === setTab)!.about}</p></div>
                  </header>

                  {setTab === 'general' && <>
                    <Choice name="theme" icon="E790" title="Colours" text="How Glance itself looks" value={theme} onChange={setTheme} options={[
                      { id: 'system', title: `Match ${SYSTEM}`, text: `Light or dark, whichever ${SYSTEM} is using`, art: Art.system },
                      { id: 'light', title: 'Light', text: 'Always light', art: Art.light },
                      { id: 'dark', title: 'Dark', text: 'Always dark', art: Art.dark },
                    ]} />
                    {LIVE && bootChoice(auto, toggleAuto)}
                    {holdChoice}
                    <SetRow icon="E7BE" title="Take the tour again" text="A minute on what Glance does" onClick={() => setView('tour')} />
                    <SetRow icon="E73E" title="Getting started list" text={guide.hidden ? 'Show it in the sidebar again' : remaining(guide).length ? `${remaining(guide).length} left to try, in the sidebar` : 'Everything on it is done'} onClick={() => { setGuide(g => ({ ...g, hidden: false, open: true })); setView('main'); }} />
                  </>}

                  {setTab === 'desk' && <>
                    <Demo anim="cables" title="Why draw your cables?" points={['Glance can name things properly, such as "Send Left monitor to the Work laptop"', 'It can tell a screen that is off from one that is showing another computer', 'Each scene shows which cables and which sound output it uses']} />
                    <SetRow icon="E8CE" title="Computers and cables" text="Which computer is plugged into which socket, with switch boxes and KVMs" onClick={() => setView('wiring')} />
                    <SetRow icon="E721" title="Find a missing screen" text={`Plug everything into this ${PC} so Glance can learn it`} onClick={() => setView('connect')} />
                    {old.length > 0 && <SetRow icon="E8B5" title="Monitor Profile Switcher" text={oldLeft.length ? `${oldLeft.length} of its profiles are not scenes here yet` : 'All of its profiles are scenes here already'}>{oldLeft.length > 0 && <button className="btn" onClick={bringOld}>Bring in</button>}</SetRow>}
                    <h4>Your screens</h4>
                    <div className="prefs-screens">
                      {displays.map(d => (
                        <button key={d.id} className={`pscreen ${d.presence}`} style={{ ['--tint' as string]: d.tint }} onClick={() => { setView('main'); setPage(d.id); }} title={`Open ${d.name}'s settings`}>
                          <i className={`ico ${d.kind}`} style={{ borderColor: d.tint, background: d.tint + '40' }} />
                          <span><b>{d.name}</b><small><Status d={d} /></small></span>
                        </button>
                      ))}
                    </div>
                  </>}

                  {setTab === 'sound' && <>
                    {MIX_OK && <Choice name="mix" icon="E9E9" title="A volume for each app" text="Like the Windows volume mixer, in the main window and the tray menu. Windows only for now" value={appMix ? 'on' : 'off'} onChange={v => setAppMix(v === 'on')} options={[
                      { id: 'off', title: 'Just the outputs', text: 'One volume for each speaker, TV or headset', art: Art.mixOff },
                      { id: 'on', title: 'Each app too', text: 'Turn one app down or mute it without touching the rest', art: Art.mixOn },
                    ]} />}
                    {MIX_OK && appMix && (apps.length > 0 ? <AppMixer apps={apps} onDone={loadSound} wide /> : <p className="note">No app has sound open right now. Play something and it appears here.</p>)}
                    {sounds.length > 0
                      ? <><p className="note">Starred outputs appear in the main window and the {TRAY_MENU}, where you can switch between them and set their volume. The pencil renames an output or limits how loud it can go. {favs.length ? `${favs.length} starred.` : 'None starred yet.'}</p>
                        <Mixer sounds={sounds} favs={favs} prefs={soundPrefs} onFav={toggleFav} onUse={useSound} onPref={setSoundPref} onDone={loadSound} /></>
                      : <p className="note">Glance could not find any sound outputs on this computer.</p>}
                  </>}

                  {setTab === 'backup' && <>
                    <SetRow icon="E74E" title="Save a backup now" text="Scenes, screen names and colours, cables, sound favourites and settings, in one file"><button className="btn" onClick={saveBackup}>Save backup</button></SetRow>
                    <SetRow icon="E838" title="Where backups are kept" text="Documents, in a folder called Glance backups. Copy a file from there to keep it elsewhere or move it to another computer."><button className="btn" onClick={() => invoke('backup_folder').catch(e => say(String(e)))}>Open folder</button></SetRow>
                    <h4>Your backups</h4>
                    {backups.length === 0 && <p className="note">None yet. Glance also saves one by itself before you restore a backup or start fresh.</p>}
                    <div className="backups">
                      {backups.map(b => {
                        const kind = b.name.includes('before-reset') ? 'Saved before starting fresh' : b.name.includes('before-restore') ? 'Saved before a restore' : 'Saved by you';
                        return (
                          <div key={b.name} className="row seticon">
                            <span className="rowicon"><Icon g={kind === 'Saved by you' ? 'E74E' : 'E81C'} size={15} /></span>
                            <span className="rowtext"><b>{new Date(b.when).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b><small>{kind}</small></span>
                            {sure === b.name
                              ? <><button className="btn" onClick={() => setSure(null)}>Cancel</button><button className="btn danger" onClick={() => restoreBackup(b.name)}>Replace my setup</button></>
                              : <button className="btn" onClick={() => setSure(b.name)}>Restore</button>}
                          </div>
                        );
                      })}
                    </div>
                    <h4>Start fresh</h4>
                    <div className="fresh">
                      <Mascot pose="point" size={64} />
                      <span className="rowtext"><b>See Glance as a new user would</b><small>Glance saves a backup, forgets everything, and runs the tour and first-time setup again. Restore the backup from here to get your setup back.</small></span>
                      {sure === 'reset'
                        ? <><button className="btn" onClick={() => setSure(null)}>Cancel</button><button className="btn danger" onClick={startFresh}>Forget and restart setup</button></>
                        : <button className="btn" onClick={() => setSure('reset')}>Start fresh</button>}
                    </div>
                    <p className="note">A backup holds the keys to linked computers and a paired TV's pass, so keep it somewhere private. Not in it: the light or dark choice, and the key phones use to reach this {PC}. Screens are matched by the socket they are plugged into, so a backup fits the {PC} it came from best.</p>
                  </>}

                  {setTab === 'about' && <>
                    {update && <SetRow icon="E896" title={`Glance ${update.version} is out`} text={`${update.published ? `Published ${new Date(update.published).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. ` : ''}${selfUpdate ? 'Glance downloads it, checks it came from this project, installs it and starts again.' : 'This copy was not installed by the Glance installer, so update it the way you installed it.'}`}>
                      {updating !== null
                        ? <span className="updbar" role="progressbar" aria-valuenow={updating} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${updating}%` }} /><b>{updating < 100 ? `Downloading ${updating}%` : 'Installing'}</b></span>
                        : <><button className="btn" onClick={seeUpdate}>See what's new</button>{selfUpdate && <button className="primary" onClick={installUpdate}>Update and restart</button>}</>}
                    </SetRow>}
                    {!update && <SetRow icon={looked?.state === 'failed' ? 'E7BA' : looked?.state === 'done' ? G.check : 'E72C'}
                      title={looked?.state === 'asking' ? 'Checking for a new version' : looked?.state === 'done' ? "You're up to date" : looked?.state === 'failed' ? 'Could not check for a new version' : 'Check for a new version'}
                      text={looked?.state === 'asking' ? 'Asking GitHub' : looked?.state === 'done' ? `Glance ${version} is the newest. Checked at ${new Date(looked.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : looked?.state === 'failed' ? `${looked.why}.${checkUpdates ? ' Glance tries again by itself in a few minutes.' : ''}` : 'Ask GitHub now and see the answer here'}>
                      <button className="btn" disabled={looked?.state === 'asking'} onClick={() => lookForUpdate(true)}>{looked?.state === 'asking' ? <><span className="spin small" /> Checking</> : looked?.state === 'failed' ? 'Try again' : 'Check now'}</button>
                    </SetRow>}
                    {updChoice}
                    <SetRow icon="E943" title="Source code" text="github.com/leemcdonaldbuilds/glance-displays"><button className="btn" onClick={() => { navigator.clipboard.writeText('https://github.com/leemcdonaldbuilds/glance-displays'); say('Address copied'); }}>Copy address</button></SetRow>
                    <p className="note">Glance has no account and no telemetry. Your scenes and settings stay in one file on this {PC}. The robot was drawn with PixelLab.</p>
                  </>}
                </motion.section>
              </div>
            </motion.div>
          ) : view === 'wiring' ? (
            <motion.div key="wiring" className="fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={soft}>
              <WiringView wiring={wiring} displays={displays} shots={shots} scenes={scenes} sounds={sounds} onChange={setWiring} first={wiringBack.current === 'next'} onMissing={() => setView('connect')} onDone={() => setView(wiringBack.current)} />
            </motion.div>
          ) : (
            <motion.div key="main" className="fill main" initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} transition={soft}>
              {/* ---------- scenes ---------- */}
              <aside className="side">
                <div className="side-title">Scenes{LIVE && <button className="gear" onClick={() => openNetwork('phone')} title="Phone and network" aria-label="Phone and network"><Icon g="E8EA" /></button>}{LIVE && <button className="gear" onClick={() => setView('settings')} title="Settings" aria-label="Settings"><Icon g="E713" /></button>}</div>
                <LayoutGroup>
                  {scenes.map(s => (
                    <motion.button key={s.id} className={`scene ${open === s.id ? 'open' : ''}`} style={{ ['--tint' as string]: s.colour }} onClick={() => { setOpen(s.id); setSelected(null); setPage(null); }} whileTap={{ scale: 0.985 }}>
                      {open === s.id && <motion.span layoutId="scene-bg" className="scene-bg" transition={spring} />}
                      <SceneArt scene={s} displays={displays} />
                      <span className="scene-text">
                        <b>{s.name}</b>
                        <small>{Object.values(s.layout).filter(p => p.on).length === 1 ? '1 display' : `${Object.values(s.layout).filter(p => p.on).length} displays`}{s.hotkey ? ` · ${keys(s.hotkey)}` : ''}</small>
                      </span>
                      {active === s.id ? <motion.span layoutId="live" className="livepill" transition={spring}>Live</motion.span> : troubles(s).length > 0 && <span className="warn" title={troubles(s).join('\n')}><Icon g="E7BA" size={14} /></span>}
                    </motion.button>
                  ))}
                </LayoutGroup>
                <button className="scene add" onClick={() => { buildBack.current = 'main'; setView('build'); }}><Icon g={G.add} /> New scene</button>

                {LIVE && oldLeft.length > 0 && !hideImport && <div className="nudge">
                  <span>Bring in {oldLeft.length} {oldLeft.length === 1 ? 'profile' : 'profiles'} from Monitor Profile Switcher?</span>
                  <button className="btn" onClick={bringOld}>Bring in</button>
                  <button className="btn" onClick={() => setHideImport(true)}>Don't ask again</button>
                </div>}

                <div className="side-title">Right now</div>

                {displays.map(d => (
                  <button key={d.id} className={`now ${page === d.id ? 'open' : ''}`} onClick={() => setPage(d.id)}>
                    <span className={`nowshot ${d.inUse && d.presence === 'here' ? 'live' : 'idle'}`} style={{ ['--tint' as string]: d.tint, height: Math.max(24, Math.min(44, Math.round((52 * d.h) / d.w))) }}>
                      {d.inUse && d.presence === 'here' && shots[d.id] ? <img src={shots[d.id]} alt="" draggable={false} /> : <Icon g={d.presence === 'off' ? 'E7E8' : d.presence === 'away' ? 'E8AB' : d.kind === 'tv' ? 'E7F4' : 'E7F8'} size={13} />}
                    </span><span><b>{d.name}</b><small><Status d={d} /></small></span>
                  </button>
                ))}

                {LIVE && peers.length > 0 && <>
                  <div className="side-title">Other computers<button className="gear" onClick={() => openNetwork('computers')} title="Link or unlink computers" aria-label="Link or unlink computers"><Icon g="E712" /></button></div>
                  {machines.map(m => {
                    const isOpen = peerOpen?.id === m.id;
                    return (
                      <div key={m.id} className={`peer ${isOpen ? 'open' : ''} ${m.ok === false ? 'down' : ''}`}>
                        <button className="now" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setPeerOpen(isOpen ? null : { id: m.id, x: r.right + 4, y: r.top - 8 }); }} aria-haspopup="menu" aria-expanded={isOpen}>
                          <span className="peericon"><Icon g={machineGlyph(m)} size={15} /></span>
                          <span><b>{m.name}</b><small><i className={`dot ${m.ok ? 'ok' : ''}`} />{machineStatus(m)}</small></span>
                          <span className="chev"><Icon g="E76C" size={11} /></span>
                        </button>
                      </div>
                    );
                  })}
                </>}

                {LIVE && <>
                  <div className="side-title">Sound<button className="gear" onClick={() => { setSetTab('sound'); setView('settings'); }} title="All sound outputs" aria-label="All sound outputs"><Icon g="E712" /></button></div>
                  {favs.some(id => sounds.some(x => x.id === id))
                    ? <Mixer only sounds={sounds} favs={favs} prefs={soundPrefs} onFav={toggleFav} onUse={useSound} onDone={loadSound} />
                    : <button className="soundhint" onClick={() => { setSetTab('sound'); setView('settings'); }}><Icon g="E734" size={14} /><span>Star the outputs you use in Settings. They show here and in the {TRAY_MENU}, with their volume.</span></button>}
                  {MIX_OK && appMix && apps.length > 0 && <AppMixer apps={apps} onDone={loadSound} />}
                </>}
                {LIVE && !guide.hidden && <Todo guide={guide} seen={ticksSeen} onOpen={openTask} onChange={p => setGuide(g => ({ ...g, ...p }))} onAllDone={() => cheer('That is the whole list', WHERE_GLANCE_IS)} />}
              </aside>

              {/* ---------- stage ---------- */}
              {!page && <section className="centre">
                <header>
                  <input className="title" style={{ width: `${Math.max(6, scene.name.length * 1.15 + 2)}ch` }} value={scene.name} onChange={e => patchScene(scene.id, { name: e.target.value })} onBlur={() => settleName(scene.id)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} title={scene.name} aria-label="Scene name" />
                  <span className="sub">{active === scene.id ? (dirty && LIVE ? 'Changed here. Your screens have not followed yet.' : 'This is what your screens are doing now') : 'Preview. Your screens have not changed yet.'}</span>
                  <span className="grow" />
                  {dirty && <motion.span className="edited" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>Edited</motion.span>}
                  {dirty && !apply && <button className="btn" onClick={discard}>Discard changes</button>}
                  <motion.button className={`primary ${coach && active !== scene.id ? 'coach' : ''}`} disabled={!!apply || (active === scene.id && !dirty)} whileTap={{ scale: 0.97 }} onClick={() => { setCoach(false); start(scene.id); }}>
                    <>
                      <motion.span key={apply?.phase === 'applying' ? 'a' : active === scene.id && !dirty ? 'b' : 'c'} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.15 }}>
                        {apply?.phase === 'applying' ? 'Switching…' : active === scene.id && !dirty ? <><Icon g={G.check} /> Live</> : active === scene.id && LIVE ? 'Apply changes' : `Switch to ${scene.name}`}
                      </motion.span>
                    </>
                  </motion.button>
                </header>
                <Stage busy={fetching} scene={scene} displays={shown.map(d => ({ ...d, ...sizedIn(scene.layout[d.id], d) }))} desk={desk} corner={LIVE && wiring.machines.length > 0 ? <CablePeek scene={scene} displays={displays} wiring={wiring} shots={shots} scenes={scenes} sounds={sounds} onOpen={() => setView('wiring')} /> : undefined} selected={selected} identify={identify} flash={apply?.phase === 'applying'} onSelect={setSelected} onLayout={layout => patchScene(scene.id, { layout })} />
                <AnimatePresence>
                  {(!LIVE || askHere) && apply?.phase === 'confirm' && (
                    <motion.div className="pill confirm" initial={{ y: 16, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 16, opacity: 0, scale: 0.96 }} transition={soft}>
                      <span>Keep this layout?</span>
                      <button className="yes" onClick={keepIt}>Keep</button>
                      <button onClick={goBack}>Go back <Count from={LIVE ? UNDO_SECONDS : 10} /></button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>}

              {/* ---------- inspector ---------- */}
              <>
                {display ? (
                  <motion.aside key={display.id + (page ? ':page' : '')} className={`insp ${page ? 'page' : ''}`} style={{ ['--tint' as string]: display.tint }} initial={{ x: 16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.16 }}>
                    {page && <button className="ghost back" onClick={() => setPage(null)}><Icon g="E72B" /> Back to scenes</button>}
                    <div className="insp-head"><i className={`ico big ${display.kind}`} style={{ borderColor: display.tint, background: display.tint + '40' }} /><div className="namefield"><small>Name</small><input value={display.name} onChange={e => patchDisplay(display.id, { name: e.target.value })} aria-label="Display name" /><small>{display.model} · {display.connector}</small></div></div>
                    <div className="status"><Status d={display} /><span className="grow" />
                      {LIVE && display.kind !== 'tv' && display.presence === 'here' && (display.sure || display.asleep) && <button className="btn" onClick={() => act.current({ do: 'power', display: display.id, on: !!display.asleep })}>{display.asleep ? 'Turn on' : 'Turn off'}</button>}
                      <button className="btn" onClick={() => identifyOn(display)}>Identify</button></div>
                    {page && <>
                    {display.presence === 'off' && <div className="sleeper"><Mascot pose="sleep" size={64} /><span>This screen is switched off. Scenes that use it will say so before you switch.</span></div>}
                    <h4>Looks like</h4>
                    <div className="faces">
                      {(['gradient', 'wallpaper', 'screenshot', 'image'] as const).map(f => {
                        const src = f === 'gradient' ? undefined : f === 'screenshot' ? shots[display.id] ?? display.faces?.[f] : display.faces?.[f];
                        const label = { gradient: 'Colour', wallpaper: 'Wallpaper', screenshot: 'Screenshot', image: 'Picture' }[f];
                        const pick = () => patchDisplay(display.id, { face: f });
                        if (f === 'image') return (
                          <label key={f} className={(display.face ?? 'gradient') === f ? 'on' : ''}>
                            <span className="swatchface" style={src ? { background: `url("${src}") center / cover` } : undefined}>{!src && <Icon g={G.add} />}</span><small>{label}</small>
                            <input type="file" accept="image/*" hidden onChange={e => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              ownPicture(file).then(image => patchDisplay(display.id, { face: 'image', faces: { ...display.faces, image } })).catch(() => {});
                            }} />
                          </label>
                        );
                        return (
                          <button key={f} disabled={f !== 'gradient' && !src} className={(display.face ?? 'gradient') === f ? 'on' : ''} onClick={pick} title={f !== 'gradient' && !src ? `Available when this display is showing this ${PC}` : undefined}>
                            <span className="swatchface" style={f === 'gradient' ? { background: faceStyle({ ...display, face: 'gradient' })['--face'] } : src ? { background: `url("${src}") center / cover` } : undefined} /><small>{label}</small>
                          </button>
                        );
                      })}
                    </div>
                    <h4>Colour</h4>
                    <TintPicker value={display.tint} onChange={tint => patchDisplay(display.id, { tint })} />

                    </>}
                    {!page && <>
                    <h4>In {scene.name}</h4>
                    <InScene scene={scene} displays={displays} display={display} onLayout={layout => patchScene(scene.id, { layout })} />
                    {LIVE && <>
                        <PlacementEditor scene={scene} displays={displays} display={display} onLayout={layout => { patchScene(scene.id, { layout }); if (active === scene.id) setPending(true); }} />
                        {pending && active === scene.id && <button className="primary wide" onClick={() => start(scene.id)}>Apply to my screens now</button>}
                        <button className="btn wide" onClick={() => setPage(display.id)}>Monitor settings</button>
                    </>}
                    </>}
                    {page && <>
                    {LIVE && display.kind === 'tv' && <>
                      <h4>Switched on or off</h4>
                      <p className="note">Many TVs stay connected to the {PC} when they are off, so {SYSTEM} can't tell. Glance asks the TV itself over your home network. Sony TVs answer; others may not.</p>
                      <label className="row"><span>TV's network address</span><input className="textin" value={display.net ?? ''} placeholder="Looking…" onChange={e => patchDisplay(display.id, { net: e.target.value.trim() })} aria-label="TV network address" /></label>
                      <p className="note">{display.net ? (display.presence === 'off' ? 'The TV says it is off.' : 'The TV is answering.') : display.net === '' ? 'No TV answered. Type its address here if you know it.' : ''}</p>
                      {display.net && <>
                        <Choice name="tvpower" icon="E7E8" title="When a scene uses this TV" text={display.mac ? 'Glance knows how to wake this TV' : 'Glance has not learned how to wake this TV yet. Switch it on once with its remote'} value={display.netPower ?? 'none'} onChange={v => patchDisplay(display.id, { netPower: v === 'none' ? undefined : v })} options={[
                          { id: 'none', title: "I'll use the remote", text: 'Glance never switches the TV. A scene that needs it warns you while it is off', art: Art.tvNone },
                          { id: 'on', title: 'Offer to switch it on', text: 'When a scene needs the TV and it is off, Glance asks in the corner and wakes it if you say yes', art: Art.tvOn },
                          { id: 'both', title: 'On and off', text: 'It also switches the TV off when you move to a scene without it', art: Art.tvBoth },
                        ]} />
                        {display.netPower && <>
                          <p className="note">Waking needs the TV's own setting for it switched on. Sony calls it Remote start, LG calls it Mobile TV On, and Samsung has it under network standby. The TV must be on the same network as this computer.</p>
                          <div className="row"><span>{display.tvKey ? 'Paired with this TV' : 'Pair with this TV'}</span><span className="rowbtns">
                            {tvPair?.id === display.id
                              ? <><input className="textin pinin" inputMode="numeric" maxLength={4} placeholder="PIN" autoFocus value={tvPair.pin} onChange={e => setTvPair({ id: display.id, pin: e.target.value.replace(/\D/g, '') })} aria-label="The four digits on the TV" />
                                <button className="btn" disabled={tvPair.pin.length !== 4} onClick={() => invoke<string>('tv_pair_finish', { host: display.net, pin: tvPair.pin }).then(k => { patchDisplay(display.id, { tvKey: k }); setTvPair(null); say(`Paired with ${display.name}`); }).catch(e => say(String(e)))}>Pair</button>
                                <button className="btn" onClick={() => setTvPair(null)}>Cancel</button></>
                              : display.tvKey
                                ? <button className="btn" onClick={() => patchDisplay(display.id, { tvKey: undefined })}>Forget</button>
                                : <button className="btn" onClick={() => invoke<string | null>('tv_pair_start', { host: display.net }).then(k => { if (k) { patchDisplay(display.id, { tvKey: k }); say(`Paired with ${display.name}`); } else setTvPair({ id: display.id, pin: '' }); }).catch(e => say(String(e)))}>Show a PIN on the TV</button>}
                          </span></div>
                          <p className="note">{display.tvKey ? 'The TV now takes switching on, switching off and input changes from Glance.' : tvPair?.id === display.id ? 'Type the four digits the TV is showing.' : 'Switch the TV on first. It shows four digits, you type them here once, and from then on it takes power and input commands from Glance. This works with Sony TVs. The pass it gives is kept in Glance\'s settings on this computer.'}</p>
                          <label className="row"><span>This computer is plugged into the TV's</span><select value={display.tvPort ?? ''} onChange={e => patchDisplay(display.id, { tvPort: Number(e.target.value) || undefined })} aria-label="Which HDMI socket on the TV"><option value="">Not sure</option>{[1, 2, 3, 4].map(n => <option key={n} value={n}>HDMI {n}</option>)}</select></label>
                          <p className="note">Once paired, and with the socket chosen, Glance can also put the TV back on this computer when it is showing something else.</p>
                          <div className="row"><span>Try it</span><span className="rowbtns"><button className="btn" onClick={() => tvFetch(display).then(ok => { if (ok) say(`${display.name} is on`); })}>Switch on now</button>{display.netPower === 'both' && <button className="btn" onClick={() => tvSwitch(display, false).then(ok => { if (ok) say(`${display.name} is switching off`); })}>Switch off now</button>}</span></div>
                        </>}
                      </>}
                    </>}
                    <h4>Usual settings</h4>
                    <p className="note">How this monitor normally runs. A scene can ask for something different while it is on.</p>
                    {LIVE ? (tuning ? (() => {
                      // While the live scene sets its own resolution or rotation, the screen shows that, not
                      // its usual settings. Show the usual ones then, and change only what it goes back to.
                      const live = scenes.find(x => x.id === active);
                      const over = live?.layout[display.id];
                      const usual = display.defaults;
                      const held = !!live && !!over?.on && (!!over.mode || over.rotation != null) && !!usual?.mode;
                      const mode = held ? usual!.mode! : tuning.current;
                      const rot = held ? usual!.rotation ?? tuning.rotation : tuning.rotation;
                      const pick = (m: Mode, r: number) => {
                        if (!held) { setMode(m, r); return; }
                        patchDisplay(display.id, { defaults: { ...usual, mode: m, rotation: r } });
                        say(`Saved. ${display.name} uses this in scenes that leave it on Default`);
                      };
                      return <>
                      {held && <p className="note">{live!.name} sets its own {over!.mode ? 'resolution' : 'rotation'} for {display.name}, so this shows what it goes back to in other scenes.</p>}
                      <label className="row"><span>Resolution</span><select value={`${mode.width}x${mode.height}`} onChange={e => { const [w, h] = e.target.value.split('x').map(Number); const best = tuning.modes.filter(m => m.width === w && m.height === h); pick(best.find(m => m.hz === mode.hz) ?? best[0], rot); }}>
                        {[...new Set(tuning.modes.map(m => `${m.width}x${m.height}`))].map(r => <option key={r} value={r}>{r.replace('x', ' × ')}</option>)}
                      </select></label>
                      <label className="row"><span>Refresh rate</span><select value={mode.hz} onChange={e => pick({ ...mode, hz: Number(e.target.value) }, rot)}>
                        {tuning.modes.filter(m => m.width === mode.width && m.height === mode.height).map(m => <option key={m.hz} value={m.hz}>{m.hz} Hz</option>)}
                      </select></label>
                      {tuning.scale != null && <label className="row"><span>Scale</span><select value={tuning.scale} onChange={e => setScale(Number(e.target.value))}>
                        {tuning.scales.map(p => <option key={p} value={p}>{p}%{p === tuning.scale_recommended ? ' (recommended)' : ''}</option>)}
                      </select></label>}
                      <label className="row"><span>Rotation</span><select value={rot} onChange={e => pick(mode, Number(e.target.value))}>
                        <option value={0}>Landscape</option><option value={90}>Portrait</option><option value={180}>Landscape, flipped</option><option value={270}>Portrait, flipped</option>
                      </select></label>
                    </>; })() : <p className="note">{display.presence === 'here' ? `Turn this display on${OS === 'linux' ? '' : ` in ${SYSTEM}`} (switch to a scene that uses it) to change its resolution, refresh rate, scale and rotation.` : `Resolution and the rest can be changed when this display is showing ${THIS_PC}.`}</p>) : <><label className="row"><span>Resolution</span><select defaultValue={`${display.w} × ${display.h}`}>{(RESOLUTIONS[display.id] ?? [`${display.w} × ${display.h}`, '1920 × 1080']).map(r => <option key={r}>{r}</option>)}</select></label>
                    <label className="row"><span>Refresh rate</span><select defaultValue="60 Hz">{(display.kind === 'tv' ? ['120 Hz', '60 Hz'] : ['60 Hz']).map(r => <option key={r}>{r}</option>)}</select></label></>}

                    <h4>Sharing</h4>
                    {display.share === 'input' && display.inputs ? (
                      <>
                        <p className="note">Glance can press this monitor's input button for you.</p>
                        {(() => {
                          const showing = (inp: NonNullable<Display['inputs']>[number]) => (LIVE ? display.presence !== 'off' && inp.code === display.input : inp.machine === SELF ? display.presence === 'here' : inp.machine === 'Mac' && display.presence === 'away');
                          // Sockets with a computer on them come first and lead with its name. The rest stay out of the way.
                          const known = display.inputs.filter(i => i.machine || showing(i));
                          const spare = known.length ? display.inputs.filter(i => !known.includes(i)) : [];
                          const row = (inp: NonNullable<Display['inputs']>[number]) => {
                            const here = showing(inp);
                            const socket = inp.via ? `${inp.label}, through ${inp.via}` : inp.label;
                            return (
                              <motion.div role="button" tabIndex={0} key={inp.code} className={`inrow ${here ? 'on' : ''}`} onClick={() => sendInput(display, inp.machine, inp.code)}>
                                {here && <motion.span layoutId={`inp-${display.id}`} className="optbg" transition={spring} />}
                                <span>{inp.machine ? <><b>{machineName(inp.machine)}</b><small>{socket}</small></> : <><b>{inp.label}</b><small>{here ? 'Glance has not been told what is plugged in here' : 'Nothing plugged in'}</small></>}</span>
                                <em>{here ? 'Showing' : 'Switch'}</em>
                              </motion.div>
                            );
                          };
                          const open = spareOpen === display.id;
                          return (
                            <>
                              <div className="inputs">{(known.length ? known : display.inputs).map(row)}</div>
                              {spare.length > 0 && <button className="linkish" aria-expanded={open} onClick={() => setSpareOpen(open ? null : display.id)}>{open ? 'Hide the other sockets' : `${spare.length === 1 ? '1 more socket' : `${spare.length} more sockets`} with nothing plugged in`}</button>}
                              {open && spare.length > 0 && <div className="inputs spare">{spare.map(row)}</div>}
                              <p className="note">{known.some(i => i.machine) ? 'Something plugged into another socket, or one of these wrong?' : 'Glance does not know what is plugged into these sockets yet.'} <button className="link" onClick={() => { setSelected(null); setView('wiring'); }}>Set it in Computers and cables</button></p>
                            </>
                          );
                        })()}
                        {display.inputs.some(i => i.via) && <p className="note caution"><Icon g="E7BA" size={13} />{(() => { const b = display.inputs.find(i => i.via)!; return `The ${b.label} socket is fed through ${b.via}. That box picks which computer shows there, so changing this monitor's input may not get you the computer you want. Use the button on ${b.via} for that.`; })()}</p>}
                        {!LIVE && <label className="row"><span>Bring it to this {PC} when {scene.name} starts</span><Toggle on={scene.layout[display.id].on} onChange={() => {}} label={`Bring to this ${PC}`} /></label>}
                      </>
                    ) : display.share === 'switchbox' ? (
                      <p className="note">This display goes through a switch box. Glance can't press that button, but it notices when the display comes and goes and suggests a scene.</p>
                    ) : display.kind === 'tv' ? (
                      <p className="note">Glance can't change this TV's input. TVs don't accept that over the display cable. It can turn the TV's picture on and off {OS === 'linux' ? '' : ` in ${SYSTEM}`}{display.net ? ', it asks the TV over your network whether it is switched on, and it can switch the TV on for a scene if you allow that on the TV\'s page' : ''}.</p>
                    ) : display.inUse && ddcProblem ? <DdcHelp problem={ddcProblem} />
                    : <p className="note">{display.inUse
                      ? "Glance can't switch this screen's input. It didn't answer when asked which inputs it has. Some monitors have this turned off in their own menu, where it is usually called DDC/CI. Others have a single input, or don't support it at all."
                      : 'Glance finds out whether it can switch this screen the first time the screen is in use.'}</p>}
                    {LIVE && display.presence !== 'here' && <button className="btn danger" onClick={() => deleteDisplay(display)}>Forget this display</button>}
                    </>}
                  </motion.aside>
                ) : (
                  <motion.aside key="none" className="insp empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.16 }}>
                    <button className="bigart" onClick={() => setArtOpen(true)} title="Change the picture or icon">
                      <SceneArt scene={scene} displays={displays} width={220} height={110} fill />
                      <span><Icon g="E70F" size={12} /> Change picture or icon</span>
                    </button>
                    <label className="namefield"><small>Scene name</small><input value={scene.name} onChange={e => patchScene(scene.id, { name: e.target.value })} onBlur={() => settleName(scene.id)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label="Scene name" /></label>
                    <p className="note">Click a display on the map to change what it does in this scene.</p>
                    {LIVE && <>
                      <h4>Sound</h4>
                      <label className="row stack"><span>Play sound through</span><select className="widesel" value={scene.audio?.id ?? ''} onFocus={loadSound} onChange={e => { const d = sounds.find(x => x.id === e.target.value); patchScene(scene.id, { audio: d ? { id: d.id, name: d.name } : undefined }); if (d && active === scene.id) invoke('set_audio', { id: d.id, name: d.name }).catch(er => say(String(er))); }}>
                        <option value="">Leave as it is</option>
                        {scene.audio && !sounds.some(x => x.id === scene.audio!.id) && <option value={scene.audio.id}>{scene.audio.name} (not available now)</option>}
                        {sounds.map(d => <option key={d.id} value={d.id}>{soundPrefs[d.id]?.name?.trim() ? `${soundPrefs[d.id].name} (${d.name})` : d.name}</option>)}
                      </select></label>
                    </>}
                    <h4>Behaviour</h4>
                    <div className="row"><span>Shortcut</span>{LIVE
                      ? <button className={`btn keys ${recording ? 'rec' : ''}`} onClick={() => setRecording(r => !r)}>{recording ? 'Press keys…' : scene.hotkey ? keys(scene.hotkey) : 'Set'}</button>
                      : <kbd>{scene.hotkey ? keys(scene.hotkey) : 'None'}</kbd>}</div>
                    {LIVE && scene.hotkey && keyTrouble[scene.id] && <p className="note">Glance couldn't set {keys(scene.hotkey)} as a shortcut. {ON_WINDOWS ? 'Another app may be using it.' : 'Another app may be using it, or the desktop may not allow it.'}</p>}
                    {LIVE && wayland && <p className="note">On Wayland, shortcuts set here may not work, and on GNOME they don't. Instead, add a shortcut in your desktop's keyboard settings that runs:<code className="cmd">glance --scene "{scene.name}"</code></p>}
                    {LIVE && scenes.length > 1 && (sure === `scene:${scene.id}`
                      ? <div className="sureask"><p>Delete {scene.name}?</p><div className="pair"><button className="btn" onClick={() => setSure(null)}>Cancel</button><button className="btn danger" onClick={() => { setSure(null); deleteScene(); }}>Delete</button></div></div>
                      : <button className="btn danger" onClick={() => setSure(`scene:${scene.id}`)}>Delete this scene</button>)}
                    {!LIVE && <label className="row"><span>Suggest when its displays appear</span><Toggle on onChange={() => {}} label="Suggest" /></label>}
                  </motion.aside>
                )}
              </>
            </motion.div>
          )}
        </>
      </motion.div>

      {/* ---------- suggestion pop-up ---------- */}
      {artOpen && scene && <ArtDialog scene={scene} displays={displays} where={`In the scene list and the ${TRAY_MENU}.`} onArt={art => patchScene(scene.id, { art })} onClose={() => setArtOpen(false)} />}
      <AnimatePresence>
        {!LIVE && toast && (
          <motion.div key={toast.id} className={`pill toast ${toast.actions.some(a => a.primary && a.scene) ? 'ask' : ''}`} title={toast.body} initial={{ y: 16, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 16, opacity: 0, scale: 0.96 }} transition={soft}>
            {toast.actions.some(a => a.primary && a.scene) && <svg className="ants" aria-hidden><rect x="0" y="0" width="100%" height="100%" rx="20" /></svg>}
            <Icon g={toast.icon} />
            <span>{toast.title}</span>
            {toast.actions.filter(a => a.primary).map(a => (
              <button key={a.label} className="yes" onClick={() => (a.scene ? start(a.scene) : setToast(null))}>{a.label}</button>
            ))}
            <button className="x" onClick={() => setToast(null)} aria-label="Dismiss"><Icon g={G.close} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- tray menu ---------- */}
      <AnimatePresence>
        {tray && (
          <motion.div className="tray" initial={{ y: 30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0, scale: 0.96 }} transition={spring}>
            {scenes.map((s, i) => (
              <motion.button key={s.id} className={active === s.id ? 'on' : ''} style={{ ['--tint' as string]: s.colour }} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ x: 4 }} onClick={() => start(s.id)}>
                <SceneArt scene={s} displays={displays} width={64} height={30} /><b>{s.name}</b>{s.hotkey && <kbd>{keys(s.hotkey)}</kbd>}{active === s.id && <em><Icon g={G.check} /></em>}
              </motion.button>
            ))}
            <hr />
            {displays.filter(d => d.share === 'input' && d.presence === 'here').map(d => (
              <button key={d.id} className="plain" onClick={() => { setTray(false); simulate(d.id, 'away'); }}><Icon g={G.swap} /> Send {d.name} to the Mac</button>
            ))}
            <button className="plain" onClick={() => { setTray(false); setView('main'); }}>Open Glance</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- prototype controls ---------- */}
      {!LIVE && <div className="proto">
        <b>Prototype controls</b>
        <button onClick={() => simulate('tv', displays.find(d => d.id === 'tv')!.presence === 'here' ? 'off' : 'here')}>TV {displays.find(d => d.id === 'tv')!.presence === 'here' ? 'turns off' : 'turns on'}</button>
        <button onClick={() => simulate('left', displays.find(d => d.id === 'left')!.presence === 'here' ? 'away' : 'here')}>Left monitor {displays.find(d => d.id === 'left')!.presence === 'here' ? 'goes to Mac' : `comes to this ${PC}`}</button>
        <button onClick={() => simulate('main', displays.find(d => d.id === 'main')!.presence === 'here' ? 'away' : 'here')}>Main monitor {displays.find(d => d.id === 'main')!.presence === 'here' ? 'goes to Mac' : 'comes back'}</button>
        <button onClick={() => setTray(!tray)}>Tray menu</button>
        <button onClick={() => setView(view === 'main' ? 'onboarding' : 'main')}>{view === 'main' ? 'Replay setup' : 'Skip to app'}</button>
      </div>}
      <AnimatePresence>
        {showPin && (
          <motion.div className="party pinshow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            <motion.div className="party-card" role="alertdialog" aria-label="Pairing PIN" initial={{ scale: 0.86, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.94 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
              <Mascot pose="point" size={96} />
              <b>{showPin.from} wants to link</b>
              <span>Type this on {showPin.from}</span>
              <div className="pindigits" aria-label={showPin.pin.split('').join(' ')}>{showPin.pin.split('').map((d, i) => <motion.i key={i} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.05 * i, type: 'spring', stiffness: 420, damping: 22 }}>{d}</motion.i>)}</div>
              <small>If you did not start this on another computer, press Cancel. The PIN lasts two minutes.</small>
              <button className="btn" onClick={() => setShowPin(null)}>Cancel</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {(() => {
        const m = machines.find(x => x.id === peerOpen?.id);
        const p = m && peers.find(x => x.id === m.id);
        return m && p && view === 'main' && <Fly at={peerOpen!} onClose={() => setPeerOpen(null)}>
          <MachineMenu m={m} onScene={id => { setPeerOpen(null); peerScene(p, m.state.scenes.find(x => x.id === id)!); }} onMove={(d, code) => { setPeerOpen(null); peerMove(p, d, code); }} onOpen={() => openMachine(m.id)} />
        </Fly>;
      })()}
      <AnimatePresence>{party && <Celebrate key={party.id} party={party} onDone={() => setParty(null)} />}</AnimatePresence>
    </div>
  );
}

/** What to do on Linux when no monitor can be asked about its inputs because of this computer, not the monitor. */
function DdcHelp({ problem }: { problem: NonNullable<Snapshot['ddc_problem']> }) {
  if (problem === 'missing') return <p className="note">Glance talks to monitors through a program called ddcutil, which isn't installed. Install it, then reopen Glance:<code className="cmd">sudo apt install ddcutil</code><code className="cmd">sudo dnf install ddcutil</code></p>;
  const groups = <><code className="cmd">sudo usermod -aG i2c $USER</code>Then log out and back in. </>;
  if (problem === 'no-i2c') return <p className="note">Glance can't reach any monitor's controls because the i2c-dev kernel module isn't loaded. Load it now and at every start:<code className="cmd">sudo modprobe i2c-dev</code><code className="cmd">echo i2c-dev | sudo tee /etc/modules-load.d/i2c-dev.conf</code>If your user isn't in the i2c group yet, add it too:{groups}</p>;
  // Fedora and others have no i2c group: whoever is at the screen gets the devices through a udev rule.
  if (problem === 'access-rule') return <p className="note">Glance isn't allowed to talk to the monitors yet. This system lets whoever is at the screen use them through a rule that came with ddcutil, which starts working after a restart. Restart the computer, then open Glance again.</p>;
  if (problem === 'access-norule') return <p className="note">Glance isn't allowed to talk to the monitors. This system has no i2c group, so let whoever is at the screen use them with a udev rule:<code className="cmd">echo 'KERNEL=="i2c-[0-9]*", TAG+="uaccess"' | sudo tee /etc/udev/rules.d/60-glance-i2c.rules</code>Then restart the computer.</p>;
  return <p className="note">Glance isn't allowed to talk to the monitors. Add your user to the i2c group:{groups}</p>;
}
