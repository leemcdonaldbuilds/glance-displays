// The two small windows that live by the tray: the menu you get from clicking the icon,
// and the pill that suggests things. They hold no state of their own; the main window
// tells them what to show and they send clicks back.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { emit } from '@tauri-apps/api/event';
import { G, Icon, SceneArt, soft } from './bits';
import { invoke, listen } from './live';
import type { Display, Scene } from './data';

export interface UiState {
  scenes: Scene[];
  displays: Display[];
  active: string;
  toast: { id: number; icon: string; title: string; action?: { label: string; scene: string } } | null;
  confirm: { scene: string } | null;
}
export type UiAction =
  | { do: 'start'; scene: string } | { do: 'keep' } | { do: 'back' } | { do: 'dismiss' }
  | { do: 'input'; display: string; code: string };

const send = (a: UiAction) => emit('ui-action', a);

function Count({ from }: { from: number }) {
  const [n, setN] = useState(from);
  useEffect(() => { const t = setInterval(() => setN(v => Math.max(0, v - 1)), 1000); return () => clearInterval(t); }, []);
  return <i>{n}</i>;
}

export default function Popup({ kind }: { kind: 'menu' | 'pill' }) {
  const [ui, setUi] = useState<UiState | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.classList.add('popup');
    let got = false;
    const un = listen<UiState>('ui-state', e => { got = true; setUi(e.payload); });
    // The main window may still be starting, so keep asking until it answers.
    const ask = setInterval(() => { if (got) clearInterval(ask); else emit('ui-hello').catch(e => invoke('note', { text: `${kind} hello failed ${e}` })); }, 400);
    window.addEventListener('error', e => invoke('note', { text: `${kind} error ${e.message}` }));
    return () => { clearInterval(ask); un.then(f => f()); };
  }, []);

  // Keep the window exactly as big as what is in it.
  useEffect(() => {
    if (!box.current) return;
    const fit = () => { const r = box.current!.getBoundingClientRect(); if (r.width > 20 && r.height > 20) invoke('popup_fit', { label: kind, w: Math.ceil(r.width), h: Math.ceil(r.height) }); };
    const ro = new ResizeObserver(fit);
    ro.observe(box.current);
    fit();
    return () => ro.disconnect();
  }, [kind, ui === null]);

  if (!ui) return <div ref={box} className="popbox" />;
  const hide = () => invoke('popup_show', { label: 'menu', show: false });

  if (kind === 'menu') {
    const others = ui.displays.filter(d => d.presence === 'here').flatMap(d => (d.inputs ?? []).filter(i => i.machine && i.machine !== 'This PC' && i.code !== d.input).map(i => ({ d, i })));
    return (
      <div ref={box} className="popbox">
        <div className="tray">
          {ui.scenes.map(s => (
            <button key={s.id} className={ui.active === s.id ? 'on' : ''} onClick={() => { hide(); if (ui.active !== s.id) send({ do: 'start', scene: s.id }); }}>
              <SceneArt scene={s} displays={ui.displays} width={64} height={30} /><b>{s.name}</b>{s.hotkey && <kbd>{s.hotkey}</kbd>}{ui.active === s.id && <em><Icon g={G.check} /></em>}
            </button>
          ))}
          <hr />
          {others.map(({ d, i }) => (
            <button key={d.id + i.code} className="plain" onClick={() => { hide(); send({ do: 'input', display: d.id, code: i.code }); }}><Icon g={G.swap} /><b>Send {d.name} to the {i.machine}</b></button>
          ))}
          <button className="plain" onClick={() => { hide(); invoke('open_main'); }}><b>Open Glance</b></button>
          <button className="plain" onClick={() => invoke('quit')}><b>Quit</b></button>
        </div>
      </div>
    );
  }

  return (
    <div ref={box} className="popbox">
      <AnimatePresence mode="wait">
        {ui.confirm ? (
          <motion.div key="confirm" className="pill" initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={soft}>
            <span>Keep this layout?</span>
            <button className="yes" onClick={() => send({ do: 'keep' })}>Keep</button>
            <button onClick={() => send({ do: 'back' })}>Go back <Count from={10} /></button>
          </motion.div>
        ) : ui.toast ? (
          <motion.div key={ui.toast.id} className="pill" initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={soft}>
            <Icon g={ui.toast.icon} />
            <span>{ui.toast.title}</span>
            {ui.toast.action && <button className="yes" onClick={() => send({ do: 'start', scene: ui.toast!.action!.scene })}>{ui.toast.action.label}</button>}
            <button className="x" onClick={() => send({ do: 'dismiss' })} aria-label="Dismiss"><Icon g={G.close} /></button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Fills one real monitor for a moment: its number, its name, and a glow round the edge in its colour. */
export function Identify() {
  const q = new URLSearchParams(location.search);
  useEffect(() => { document.documentElement.classList.add('popup'); }, []);
  return (
    <motion.div className="identify" style={{ ['--tint' as string]: q.get('tint') ?? '#4cc2ff' }} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 2.4, times: [0, 0.08, 0.8, 1] }}>
      <motion.div className="idcard" initial={{ scale: 0.9 }} animate={{ scale: 1 }} transition={soft}>
        <b>{q.get('n')}</b>
        <span>{q.get('name')}</span>
      </motion.div>
    </motion.div>
  );
}
