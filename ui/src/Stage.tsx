import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Display, Scene } from './data';
import { bbox, faceStyle, G, hasPicture, Icon, settle, setUsed, spring, Status } from './bits';
import { OS } from './os';

interface Props {
  scene: Scene;
  displays: Display[];
  selected: string | null;
  flash: boolean;
  identify: string | null;
  /** Screens Glance is fetching right now. They get a moving dashed edge. */
  busy?: string[];
  /** The real desktop right now, with a small picture of each screen, for the miniature in the corner. */
  desk?: { id: string; x: number; y: number; w: number; h: number; src: string; tint: string; why?: string }[];
  /** Something small to sit in the top left corner of the map. */
  corner?: React.ReactNode;
  onSelect: (id: string | null) => void;
  onLayout: (layout: Scene['layout']) => void;
}

export default function Stage({ scene, displays, selected, flash, identify, busy = [], desk = [], corner, onSelect, onLayout }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 420 });
  const [drag, setDrag] = useState<{ id: string; sx: number; sy: number; dx: number; dy: number; scale: number; ox: number; oy: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const on = displays.filter(d => scene.layout[d.id].on);
  const shelf = displays.filter(d => !scene.layout[d.id].on);

  const b = bbox(scene.layout, displays);
  const room = shelf.length ? 132 : 0; // the strip of unused displays along the bottom
  const liveScale = Math.min((size.w * 0.92) / b.w, ((size.h - room) * 0.62) / b.h, 0.16);
  const scale = drag?.scale ?? liveScale;
  const ox = drag?.ox ?? (size.w - b.w * scale) / 2 - b.x * scale;
  const oy = drag?.oy ?? (size.h - room - b.h * scale) / 2 - b.y * scale;

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => setDrag(d => d && { ...d, dx: e.clientX - d.sx, dy: e.clientY - d.sy });
    const up = () => {
      setDrag(d => {
        if (d && Math.hypot(d.dx, d.dy) > 5) {
          const p = scene.layout[d.id];
          onLayout(settle(scene.layout, displays, d.id, p.x + d.dx / d.scale, p.y + d.dy / d.scale));
        }
        return null;
      });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [drag?.id]); // eslint-disable-line


  const toggle = (id: string, value: boolean) => {
    const next = setUsed(scene.layout, displays, id, value);
    if (next) onLayout(next);
    onSelect(id);
  };

  return (
    <div className="stage" ref={ref} onPointerDown={e => { if (e.target === e.currentTarget) onSelect(null); }}>
      <div className="grid" />
      {corner}
      <div className="desk" style={{ top: oy + (b.y + b.h) * scale + 26 }} />
      <AnimatePresence>
        {on.map((d, i) => {
          const p = scene.layout[d.id];
          const dragging = drag?.id === d.id;
          const left = ox + p.x * scale + (dragging ? drag.dx : 0);
          const top = oy + p.y * scale + (dragging ? drag.dy : 0);
          return (
            <motion.div
              key={d.id}
              className={`mon ${d.kind} ${selected === d.id ? 'sel' : ''} ${dragging ? 'drag' : ''} ${d.presence} ${hasPicture(d) ? 'pic' : ''} ${busy.includes(d.id) ? 'fetching' : ''}`}
              style={{ ...faceStyle(d), ['--delay' as string]: `${-i * 5}s`, zIndex: dragging ? 5 : selected === d.id ? 3 : 1 }}
              initial={{ opacity: 0, scale: 0.6, left, top, width: d.w * scale, height: d.h * scale }}
              animate={{ opacity: 1, scale: dragging ? 1.02 : 1, left, top, width: d.w * scale, height: d.h * scale }}
              exit={{ opacity: 0, scale: 0.5, y: 60 }}
              transition={dragging ? { duration: 0 } : spring}
              whileHover={dragging ? undefined : { y: -2 }}
              onPointerDown={e => {
                e.preventDefault();
                onSelect(d.id);
                setDrag({ id: d.id, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, scale: liveScale, ox, oy });
              }}
            >
              <div className="screen">
                <div className="face" />
                <motion.div className="wash" animate={flash ? { opacity: [0, 0.45, 0] } : { opacity: 0 }} transition={{ duration: 0.7 }} />
                <AnimatePresence>
                  {identify === d.id && <motion.span className="bignum" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>{i + 1}</motion.span>}
                </AnimatePresence>
                <span className="num"><i />{i + 1}</span>
                {p.primary && <span className="mainbadge" title={OS === 'mac' ? 'macOS opens new windows on the main display' : OS === 'windows' ? 'Windows puts the taskbar and new windows on the main display' : 'New windows open on the main display'}>Main</span>}
                <div className="label">
                  <b>{d.name}</b>
                  <span>{d.w} × {d.h} · {d.hz} Hz</span>
                </div>
                <div className="live"><Status d={d} /></div>
                {d.presence !== 'here' && <span className="offbadge" title={d.presence === 'off' ? `${d.name} is switched off` : `${d.name} is not connected`}>{d.presence === 'off' ? 'Off' : 'Away'}</span>}
                <button className="power" title="Take out of this scene" aria-label={`Take ${d.name} out of this scene`} onPointerDown={e => e.stopPropagation()} onClick={() => toggle(d.id, false)}><Icon g={G.close} size={10} /></button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {desk.length > 0 && (() => {
        const x0 = Math.min(...desk.map(d => d.x)), y0 = Math.min(...desk.map(d => d.y));
        // As wide as the map can spare, and never so tall it crowds the displays below.
        const mw = Math.max(240, Math.min(640, size.w * 0.42, (size.h * 0.3 * (Math.max(...desk.map(d => d.x + d.w)) - x0)) / (Math.max(...desk.map(d => d.y + d.h)) - y0)));
        const k = mw / (Math.max(...desk.map(d => d.x + d.w)) - x0);
        return (
          <div className="minidesk">
            <small>Right now</small>
            <div style={{ width: mw, height: (Math.max(...desk.map(d => d.y + d.h)) - y0) * k }}>
              {desk.map(d => (
                <i key={d.id} className={d.src ? '' : 'gone'} title={d.why ?? 'What this screen is showing right now'} style={{ ['--tint' as string]: d.tint, left: (d.x - x0) * k + 1, top: (d.y - y0) * k, width: d.w * k - 2, height: d.h * k, backgroundImage: d.src ? `url("${d.src}")` : undefined }}>
                  {!d.src && <Icon g={/switched off/.test(d.why ?? '') ? G.power : 'E7BA'} size={Math.max(12, Math.min(22, d.h * k * 0.4))} />}
                </i>
              ))}
            </div>
          </div>
        );
      })()}

      <AnimatePresence>
        {shelf.length > 0 && (
          <motion.div key="shelf" className="shelf" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.18 }}>
            <span className="shelf-title">Not in this scene</span>
            <div className="shelf-list">
              <AnimatePresence>
                {shelf.map((d, i) => (
                  <motion.button
                    key={d.id} layout className={`tile ${selected === d.id ? 'sel' : ''} ${d.presence}`} style={{ ...faceStyle({ ...d, face: 'gradient' }), ['--delay' as string]: `${-i * 5}s` }}
                    initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8, y: -24 }} transition={spring}
                    whileTap={{ scale: 0.97 }} onClick={() => toggle(d.id, true)} title={`Add ${d.name} to this scene`}
                  >
                    <span className="tile-screen" style={{ width: Math.min(84, Math.round((40 * d.w) / d.h)) }}><span className="face" /><em><Icon g={G.add} /></em></span>
                    <b>{d.name}</b>
                    <small><Status d={d} /></small>
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {shelf.length === 0 && <div className="hint">Drag displays to arrange them. They snap together{OS === 'mac' ? ' like in System Settings' : OS === 'windows' ? ' like in Windows' : ''}.</div>}
    </div>
  );
}
