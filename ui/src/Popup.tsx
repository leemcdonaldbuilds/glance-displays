// The two small windows that live by the tray: the menu you get from clicking the icon,
// and the pill that suggests things. They hold no state of their own; the main window
// tells them what to show and they send clicks back.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { emit } from '@tauri-apps/api/event';
import { G, Icon, SceneArt, soft } from './bits';
import { keys } from './os';
import { MachineMenu, MachineRow, Monitors } from './Menu';
import type { Machine, Others, Shared } from './machines';
import { invoke, listen, LIVE, PLATFORM } from './live';
import type { Display, Scene } from './data';
import { AppMixer, soundName, Volume, type SoundOut } from './Sound';

export interface UiState {
  scenes: Scene[];
  displays: Display[];
  /** Monitors that other computers use too: where each one is and where it can go. */
  shared?: Shared[];
  /** Each monitor's sockets with no linked computer on them. */
  others?: Others[];
  /** Linked computers and what they are doing. Never their links, which hold their keys. */
  machines?: Machine[];
  active: string;
  /** Per scene id: what would not work if it were started now. */
  troubles?: Record<string, string[]>;
  /** The pills in the corner, oldest first. The newest sits nearest the tray. */
  toasts: { id: number; icon: string; title: string; busy?: boolean; action?: { label: string; scene: string } }[];
  confirm: { scene: string } | null;
  /** Starred sound outputs, for the tray menu. */
  sound?: SoundOut[];
  /** Apps with sound open, when the per-app mixer is switched on. */
  apps?: SoundOut[];
}
export type UiAction =
  | { do: 'start'; scene: string; remote?: boolean } | { do: 'power'; display: string; on: boolean } | { do: 'keep' } | { do: 'back' } | { do: 'dismiss'; id?: number }
  | { do: 'input'; display: string; code: string; remote?: boolean }
  | { do: 'sound'; id: string } | { do: 'nudge' }
  | { do: 'peer-scene'; peer: string; scene: string } | { do: 'peer-input'; peer: string; display: string; code: string } | { do: 'peer-open'; peer: string }
  | { do: 'volume'; id: string; volume: number } | { do: 'mute'; id: string; muted: boolean };

const send = (a: UiAction) => emit('ui-action', a);

function Count({ from }: { from: number }) {
  const [n, setN] = useState(from);
  useEffect(() => { const t = setInterval(() => setN(v => Math.max(0, v - 1)), 1000); return () => clearInterval(t); }, []);
  return <i>{n}</i>;
}

export default function Popup({ kind }: { kind: 'menu' | 'pill' }) {
  const [ui, setUi] = useState<UiState | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [into, setInto] = useState<string | null>(null); // the linked computer whose menu is showing in place of this one

  useEffect(() => {
    document.documentElement.classList.add('popup', `popup-${kind}`);
    const tabbed = (e: KeyboardEvent) => { if (e.key === 'Tab') document.documentElement.dataset.keys = '1'; };
    const pointed = () => { delete document.documentElement.dataset.keys; };
    window.addEventListener('keydown', tabbed);
    window.addEventListener('pointerdown', pointed);
    let got = false;
    const un = listen<UiState>('ui-state', e => { got = true; setUi(e.payload); });
    // The main window may still be starting, so keep asking until it answers.
    const ask = setInterval(() => { if (got) clearInterval(ask); else emit('ui-hello').catch(e => invoke('note', { text: `${kind} hello failed ${e}` })); }, 400);
    window.addEventListener('error', e => invoke('note', { text: `${kind} error ${e.message}` }));
    // Each time the menu opens, ask again: volumes may have changed elsewhere.
    if (kind === 'menu') window.addEventListener('focus', () => { emit('ui-hello').catch(() => {}); });
    // And it always opens on this computer, wherever it was left.
    if (kind === 'menu') window.addEventListener('blur', () => setInto(null));
    // Linux opens it as Quick controls, from the tray menu: Esc puts it away, as a menu would.
    const escaped = (e: KeyboardEvent) => { if (e.key === 'Escape') invoke('popup_show', { label: 'menu', show: false }); };
    if (kind === 'menu' && PLATFORM === 'linux') window.addEventListener('keydown', escaped);
    return () => { clearInterval(ask); un.then(f => f()); window.removeEventListener('keydown', tabbed); window.removeEventListener('pointerdown', pointed); window.removeEventListener('keydown', escaped); };
  }, []);

  // Keep the window exactly as big as what is in it.
  useEffect(() => {
    if (!box.current) return;
    let last = '';
    const fit = () => {
      // Never taller than the screen: a long menu scrolls. availHeight leaves out the taskbar.
      box.current!.style.setProperty('--room', `${screen.availHeight - 40}px`);
      const r = box.current!.getBoundingClientRect();
      const size = `${Math.ceil(r.width)}x${Math.ceil(r.height)}`;
      if (r.width <= 20 || r.height <= 20 || size === last) return; // same size again: nothing to do
      last = size;
      invoke('popup_fit', { label: kind, w: Math.ceil(r.width), h: Math.ceil(r.height) });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(box.current);
    fit();
    return () => ro.disconnect();
  }, [kind, ui === null, into && ui?.machines?.some(m => m.id === into)]);

  if (!ui) return <div ref={box} className="popbox" />;
  const hide = () => invoke('popup_show', { label: 'menu', show: false });

  if (kind === 'menu') {
    const other = ui.machines?.find(m => m.id === into);
    if (other) return (
      <div ref={box} className="popbox">
        <div className="tray" key={other.id}>
          <MachineMenu m={other} onBack={() => setInto(null)} onOpen={() => { hide(); send({ do: 'peer-open', peer: other.id }); invoke('open_main'); }}
            onScene={scene => { hide(); send({ do: 'peer-scene', peer: other.id, scene }); }}
            onMove={(display, code) => { hide(); send({ do: 'peer-input', peer: other.id, display, code }); }} />
        </div>
      </div>
    );
    return (
      <div ref={box} className="popbox">
        <div className="tray">
          {ui.scenes.map(s => (
            <button key={s.id} className={ui.active === s.id ? 'on' : ''} onClick={() => { hide(); if (ui.active !== s.id) send({ do: 'start', scene: s.id }); }}>
              <SceneArt scene={s} displays={ui.displays} width={88} height={46} />
              <span className="grow"><b>{s.name}</b>{(ui.troubles?.[s.id]?.length ?? 0) > 0 && ui.active !== s.id ? <small className="warnline"><Icon g="E7BA" size={12} />{ui.troubles![s.id][0]}{ui.troubles![s.id].length > 1 ? ` (+${ui.troubles![s.id].length - 1} more)` : ''}</small> : s.hotkey && <small>{keys(s.hotkey)}</small>}</span>
              {ui.active === s.id && <em><Icon g={G.check} /></em>}
            </button>
          ))}
          {(ui.sound?.length ?? 0) > 0 && <>
            <hr />
            {ui.sound!.map(o => (
              <div key={o.id} className={`traysound ${o.default ? 'on' : ''}`}>
                <button className="plain" onClick={() => { if (!o.default) send({ do: 'sound', id: o.id }); }} title={o.default ? 'Sound is playing through this' : 'Play sound through this'}>
                  <span className="mixdot">{o.default && <motion.i layoutId="traydot" transition={soft} />}</span>
                  <b>{soundName(o.name)[0]}</b>{o.cap && o.cap < 1 && <small className="capchip">Max {Math.round(o.cap * 100)}</small>}
                  {o.default && <em><Icon g={G.check} /></em>}
                </button>
                <Volume out={o} compact onDone={() => { emit('ui-hello').catch(() => {}); }} />
              </div>
            ))}
          </>}
          {(ui.apps?.length ?? 0) > 0 && <><hr /><AppMixer apps={ui.apps!} onDone={() => { emit('ui-hello').catch(() => {}); }} /></>}
          <hr />
          <Monitors shared={ui.shared ?? []} others={ui.others ?? []} after={<hr />} onMove={(display, code) => { hide(); send({ do: 'input', display, code }); }} />
          {(ui.machines?.length ?? 0) > 0 && <>
            <small className="menuhead">Other computers</small>
            {ui.machines!.map(m => <MachineRow key={m.id} m={m} onOpen={() => setInto(m.id)} />)}
            <hr />
          </>}
          <button className="plain" onClick={() => { hide(); invoke('open_main'); }}><b>Open Glance</b></button>
          <button className="plain" onClick={() => invoke('quit')}><b>Quit</b></button>
        </div>
      </div>
    );
  }

  return (
    <div ref={box} className="popbox">
      <div className="pills">
        <AnimatePresence initial={false}>
          {ui.toasts.map((t, i) => (
            <motion.div key={t.id} layout className={`pill ${i < ui.toasts.length - 1 ? 'older' : ''} ${t.action ? 'ask' : ''}`} initial={{ y: 12, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.16 } }} transition={soft}>
              {/* A pill that waits for an answer has a moving edge, so it is not taken for one that only tells. */}
              {t.action && <svg className="ants" aria-hidden><rect x="0" y="0" width="100%" height="100%" rx="20" /></svg>}
              {/* The ring and the icon swap in place, and so do the words, so a pill that changes does not jump. */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={t.busy ? 'busy' : t.icon} className="pillmark" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.12 }}>
                  {t.busy ? <i className="busy" aria-hidden /> : <Icon g={t.icon} />}
                </motion.span>
              </AnimatePresence>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={t.title} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: 0.14 }}>{t.title}</motion.span>
              </AnimatePresence>
              {t.action && <button className="yes" onClick={() => send({ do: 'start', scene: t.action!.scene })}>{t.action.label}</button>}
              {t.busy ? <span className="pillend" /> : <button className="x" onClick={() => send({ do: 'dismiss', id: t.id })} aria-label="Dismiss"><Icon g={G.close} /></button>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * The app shows an overlay's window only once its page has drawn, so a slow computer never shows
 * an empty sheet first. This tells the app the page is drawn, and turns true once the window is
 * on screen, which is when any animation should start.
 */
function useShown() {
  const [shown, setShown] = useState(!LIVE);
  useEffect(() => {
    if (!LIVE) return;
    let done = false;
    const go = () => { if (!done) { done = true; setShown(true); } };
    // After React has put the page in place, so the first picture on screen is the real one.
    const ask = setTimeout(() => { invoke('overlay_ready').then(go, go); }, 0);
    const late = setTimeout(go, 7000); // in case the app never answers
    return () => { clearTimeout(ask); clearTimeout(late); };
  }, []);
  return shown;
}

/**
 * Turns true once the page has been drawn with its window on screen, and tells the app, which
 * keeps the window up from then. A window can appear a while before its first picture does
 * (Linux without a graphics card, a large screen), and a number that started fading as its
 * window appeared could be gone before it was ever seen. The second animation frame after the
 * window is shown comes once the first picture has been put on screen.
 */
function usePainted(shown: boolean) {
  const [painted, setPainted] = useState(!LIVE);
  useEffect(() => {
    if (!LIVE || !shown) return;
    let done = false;
    let frame = 0;
    const go = () => { if (!done) { done = true; setPainted(true); invoke('overlay_painted').catch(() => {}); } };
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(go); });
    const late = setTimeout(go, 3000); // in case frames never come
    return () => { cancelAnimationFrame(frame); clearTimeout(late); };
  }, [shown]);
  return painted;
}

/** On Linux, where pages can draw slowly, an overlay starts fully drawn instead of fading in, so
 *  the window never appears before what is in it. Elsewhere it fades in as it always has. */
const FADE_IN = PLATFORM !== 'linux';

/** Fills one real monitor for a moment: its number, its name, and a glow round the edge in its colour. */
export function Identify() {
  const q = new URLSearchParams(location.search);
  useEffect(() => { document.documentElement.classList.add('popup'); }, []);
  const shown = usePainted(useShown());
  const from = FADE_IN ? 0 : 1;
  return (
    <motion.div className="identify" style={{ ['--tint' as string]: q.get('tint') ?? '#4cc2ff' }} initial={{ opacity: from }} animate={shown ? { opacity: [from, 1, 1, 0] } : { opacity: from }} transition={shown ? { duration: 2.4, times: [0, 0.08, 0.8, 1] } : { duration: 0 }}>
      <motion.div className="idcard" initial={{ scale: FADE_IN ? 0.9 : 1 }} animate={{ scale: shown || !FADE_IN ? 1 : 0.9 }} transition={soft}>
        <b>{q.get('n')}</b>
        <span>{q.get('name')}</span>
      </motion.div>
    </motion.div>
  );
}

/** Covers a whole screen after a change: keep it, or go back. Too big to miss. */
export function Confirm() {
  // One shared end time from the app, so every screen shows the same number.
  const [until, setUntil] = useState(0);
  const [left, setLeft] = useState(0);
  const [total, setTotal] = useState(15);
  useEffect(() => {
    document.documentElement.classList.add('popup');
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter') send({ do: 'keep' }); if (e.key === 'Escape') send({ do: 'back' }); };
    window.addEventListener('keydown', key);
    let end = 0;
    const t = setInterval(async () => {
      if (!end) { end = await invoke<number>('confirm_deadline'); if (end) { setUntil(end); setTotal(Math.max(1, (end - Date.now()) / 1000)); } }
      if (end) setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    }, 200);
    return () => { window.removeEventListener('keydown', key); clearInterval(t); };
  }, []);
  const shown = useShown();
  const start = FADE_IN ? { opacity: 0, scale: 0.94, y: 12 } : { opacity: 1, scale: 1, y: 0 };
  return (
    <motion.div className="confirmscreen" initial={{ opacity: start.opacity }} animate={{ opacity: shown ? 1 : start.opacity }} transition={{ duration: 0.2 }}>
      <motion.div className="confirmcard" initial={{ scale: start.scale, y: start.y }} animate={shown ? { scale: 1, y: 0 } : { scale: start.scale, y: start.y }} transition={soft}>
        <h2>Keep this?</h2>
        <p>{until ? <>Your screens go back to how they were in <i>{left}</i> {left === 1 ? 'second' : 'seconds'}.</> : 'Your screens go back to how they were unless you keep this.'}</p>
        <div className="confirmbtns">
          <button className="keep" autoFocus onClick={() => send({ do: 'keep' })}>Keep it<small>Enter</small></button>
          <button className="back" onClick={() => send({ do: 'back' })}>Go back<small>Esc</small></button>
        </div>
        {until > 0 && <motion.i key={until} initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: total, ease: 'linear' }} />}
      </motion.div>
    </motion.div>
  );
}
