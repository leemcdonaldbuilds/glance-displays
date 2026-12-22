// The editors for a scene and a screen. The main window uses them on this computer's own setup,
// and the page for a linked computer uses the same ones on that computer's.
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon, SceneArt, settle, setUsed, spring, Thumb, Toggle } from './bits';
import { SCENE_GLYPHS, TINTS, type Display, type Mode, type Placement, type Scene } from './data';
import { sizedIn } from './live';
import { OS } from './os';

type Tuning = Pick<Placement, 'mode' | 'scale' | 'rotation'>;
const TURN: Record<number, string> = { 0: 'Landscape', 90: 'Portrait', 180: 'Landscape, flipped', 270: 'Portrait, flipped' };

/** Resolution, refresh rate, scale and rotation, each of which can be left on Default. */
export function ModeRows({ value, display, usual = {}, onChange }: { value: Tuning; display: Display; /** What Default stands for. */ usual?: Tuning; onChange: (change: Partial<Tuning>) => void }) {
  const caps = display.caps;
  const size = (m?: Mode) => (m ? `${m.width} × ${m.height}` : `${display.w} × ${display.h}`);
  const sizes = caps ? [...new Set(caps.modes.map(m => `${m.width}x${m.height}`))] : [];
  const rates = value.mode && caps ? caps.modes.filter(m => m.width === value.mode!.width && m.height === value.mode!.height) : [];
  return <>
    <label className="row"><span>Resolution</span><select value={value.mode ? `${value.mode.width}x${value.mode.height}` : ''} disabled={!caps} onChange={e => {
      if (!e.target.value) return onChange({ mode: undefined });
      const [w, h] = e.target.value.split('x').map(Number);
      const fits = caps!.modes.filter(m => m.width === w && m.height === h);
      onChange({ mode: fits.find(m => m.hz === (value.mode?.hz ?? usual.mode?.hz ?? display.hz)) ?? fits[0] });
    }}>
      <option value="">Default ({size(usual.mode)})</option>
      {sizes.map(r => <option key={r} value={r}>{r.replace('x', ' × ')}</option>)}
    </select></label>
    {value.mode && <label className="row"><span>Refresh rate</span><select value={value.mode.hz} onChange={e => onChange({ mode: { ...value.mode!, hz: Number(e.target.value) } })}>
      {rates.map(m => <option key={m.hz} value={m.hz}>{m.hz} Hz</option>)}
    </select></label>}
    <label className="row"><span>Scale</span><select value={value.scale ?? ''} disabled={!caps} onChange={e => onChange({ scale: e.target.value ? Number(e.target.value) : undefined })}>
      <option value="">Default{usual.scale ? ` (${usual.scale}%)` : ''}</option>
      {(caps?.scales ?? []).map(x => <option key={x} value={x}>{x}%</option>)}
    </select></label>
    <label className="row"><span>Rotation</span><select value={value.rotation ?? ''} onChange={e => onChange({ rotation: e.target.value === '' ? undefined : Number(e.target.value) })}>
      <option value="">Default ({TURN[usual.rotation ?? 0]})</option>
      {[0, 90, 180, 270].map(r => <option key={r} value={r}>{TURN[r]}</option>)}
    </select></label>
    {!caps && <p className="note">Glance learns what this display offers the first time it is in use. Until then these stay on Default.</p>}
  </>;
}

/** What one screen does in one scene: used or not, main or not. */
export function InScene({ scene, displays, display, onLayout }: { scene: Scene; displays: Display[]; display: Display; onLayout: (l: Scene['layout']) => void }) {
  const p = scene.layout[display.id];
  return <>
    <label className="row"><span>Use this display</span><Toggle on={p.on} label="Use this display" onChange={v => { const next = setUsed(scene.layout, displays, display.id, v); if (next) onLayout(next); }} /></label>
    <label className="row"><span>Main display</span><Toggle on={!!p.primary} label="Main display" onChange={v => {
      if (!v || !p.on) return;
      onLayout(Object.fromEntries(Object.entries(scene.layout).map(([k, q]) => [k, { ...q, primary: k === display.id, x: q.on ? q.x - p.x : q.x, y: q.on ? q.y - p.y : q.y }])));
    }} /></label>
  </>;
}

/** How one screen runs in one scene. */
export function PlacementEditor({ scene, displays, display, onLayout }: { scene: Scene; displays: Display[]; display: Display; onLayout: (l: Scene['layout']) => void }) {
  const p = scene.layout[display.id];
  return <>
    <p className="note">Left on Default, this scene uses the monitor's usual settings. Pick something else to have {scene.name} change it.</p>
    <ModeRows value={p} display={display} usual={display.defaults} onChange={change => {
      let layout: Record<string, Placement> = { ...scene.layout, [display.id]: { ...p, ...change } };
      // A new size changes what sits next to what, so snap this display back against its neighbours.
      if (p.on) layout = settle(layout, displays.map(d => ({ ...d, ...sizedIn(layout[d.id], d) })), display.id, p.x, p.y);
      onLayout(layout);
    }} />
  </>;
}

export function TintPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Display colour">
      {TINTS.map(c => (
        <motion.button key={c} role="radio" aria-checked={value === c} aria-label={c} style={{ background: c }} whileTap={{ scale: 0.9 }} onClick={() => onChange(c)}>
          {value === c && <motion.span layoutId="swatch-ring" transition={spring} />}
        </motion.button>
      ))}
    </div>
  );
}

/** The picture or icon that stands for a scene. `owner` names the linked computer the scene is on. */
export function ArtDialog({ scene, displays, where, owner, onArt, onClose }: { scene: Scene; displays: Display[]; where: string; owner?: string; onArt: (a: Scene['art']) => void; onClose: () => void }) {
  const [pictures, setPictures] = useState<{ use: string; label: string; src: string; by: string }[]>([]);
  useEffect(() => { fetch('/art/index.json').then(r => r.json()).then(setPictures).catch(() => {}); }, []);
  const a = scene.art;
  const glyph = a && a.kind !== 'layout' ? a.glyph : undefined;
  return (
    <div className="modal" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modalcard" role="dialog" aria-label="Picture and icon">
        <header>
          <SceneArt scene={scene} displays={displays} width={128} height={64} />
          <div><h2>How {scene.name} looks</h2><p className="note">{where} Pick a picture, an icon, or both.</p></div>
          <button className="primary" onClick={onClose}>Done</button>
        </header>
        <div className="modalbody">
          <h4>Icon</h4>
          <div className="arts wide">
            <button className={(a?.kind ?? 'layout') === 'layout' ? 'on' : ''} title="Layout preview, no picture or icon" onClick={() => onArt({ kind: 'layout' })}><Thumb scene={scene} displays={displays} width={40} height={22} /></button>
            {SCENE_GLYPHS.map(g => {
              const on = glyph === g;
              // On a picture, an icon sits on top of it. Click it again to take it off.
              return <button key={g} className={on ? 'on' : ''} onClick={() => onArt(a?.kind === 'image' ? { ...a, glyph: on ? undefined : g } : { kind: 'icon', glyph: g })}><Icon g={g} size={18} /></button>;
            })}
          </div>
          {a?.kind === 'image' && <p className="note">{glyph ? 'The icon sits over the picture. Click the icon again for the picture alone.' : 'Pick an icon to put it over the picture.'}</p>}
          <h4>Picture</h4>
          <div className="arts pics">
            {pictures.map(p => (
              <button key={p.src} className={a?.kind === 'image' && a.src === p.src ? 'on' : ''} title={`${p.label}. Photo by ${p.by} on Unsplash`} onClick={() => onArt({ kind: 'image', src: p.src, glyph })}><img src={p.src} alt={p.label} /></button>
            ))}
          </div>
          <h4>Your own</h4>
          {owner ? <p className="note">A picture from your files has to be chosen on {owner} itself.</p> : <label className="btn pickfile">Use my own picture…
            <input type="file" accept="image/*" hidden onChange={e => {
              const f = e.target.files?.[0];
              if (!f) return;
              const rd = new FileReader();
              rd.onload = () => onArt({ kind: 'image', src: String(rd.result), glyph });
              rd.readAsDataURL(f);
            }} />
          </label>}
        </div>
      </div>
    </div>
  );
}

/** Read a shortcut from a key press. `clear` is Backspace or Delete, `stop` is Escape, and null
 *  means keep listening. A Mac has a fourth key to hold, Command, and there Shift alone is not
 *  enough: Shift and a letter is just a capital. */
export function hotkeyFrom(e: KeyboardEvent, os: string = OS): string | 'clear' | 'stop' | null {
  if (e.key === 'Escape') return 'stop';
  if (e.key === 'Backspace' || e.key === 'Delete') return 'clear';
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', os === 'mac' && e.metaKey && 'Cmd'].filter(Boolean);
  if (!mods.length || (os === 'mac' && mods.every(m => m === 'Shift'))) return null; // a bare key would fire while typing
  const key = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.code;
  return [...mods, key].join(' + ');
}

/** Listen for a shortcut while `on`. On the whole window, because on a Mac a button does not take the keyboard when it is clicked. */
export function useRecorder(on: boolean, got: (hotkey: string | undefined) => void, stop: () => void, os?: string) {
  const now = useRef({ got, stop, os });
  now.current = { got, stop, os };
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const k = hotkeyFrom(e, now.current.os);
      if (!k) return;
      if (k !== 'stop') now.current.got(k === 'clear' ? undefined : k);
      now.current.stop();
    };
    const away = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.('.keys')) now.current.stop(); };
    const left = () => now.current.stop();
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('blur', left);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('pointerdown', away, true); window.removeEventListener('blur', left); };
  }, [on]);
}
