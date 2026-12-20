import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PRESENCE_LABEL, type Display, type Scene } from './data';
import { bbox, Dot, faceStyle, G, hasPicture, Icon, settle, setUsed, spring } from './bits';

interface Props {
  scene: Scene;
  displays: Display[];
  selected: string | null;
  flash: boolean;
  identify: string | null;
  onSelect: (id: string | null) => void;
  onLayout: (layout: Scene['layout']) => void;
}

export default function Stage({ scene, displays, selected, flash, identify, onSelect, onLayout }: Props) {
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

  const b = bbox(scene.layout, displays);
  const liveScale = Math.min((size.w * 0.92) / b.w, (size.h * 0.6) / b.h, 0.16);
  const scale = drag?.scale ?? liveScale;
  const ox = drag?.ox ?? (size.w - b.w * scale) / 2 - b.x * scale;
  const oy = drag?.oy ?? (size.h - b.h * scale) / 2 - b.y * scale - 8;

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

  const on = displays.filter(d => scene.layout[d.id].on);
  const shelf = displays.filter(d => !scene.layout[d.id].on);

  const toggle = (id: string, value: boolean) => {
    const next = setUsed(scene.layout, displays, id, value);
    if (next) onLayout(next);
    onSelect(id);
  };

  return (
    <div className="stage" ref={ref} onPointerDown={e => { if (e.target === e.currentTarget) onSelect(null); }}>
      <div className="grid" />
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
              className={`mon ${d.kind} ${selected === d.id ? 'sel' : ''} ${dragging ? 'drag' : ''} ${d.presence} ${hasPicture(d) ? 'pic' : ''}`}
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
                {p.primary && <span className="star" title="Main display"><Icon g={G.star} /></span>}
                <div className="label">
                  <b>{d.name}</b>
                  <span>{d.w} × {d.h} · {d.hz} Hz</span>
                </div>
                <div className="live"><Dot presence={d.presence} />{PRESENCE_LABEL[d.presence]}</div>
                <button className="power" title="Leave this display out of the scene" onPointerDown={e => e.stopPropagation()} onClick={() => toggle(d.id, false)}><Icon g={G.power} /></button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      <div className="shelf">
        <AnimatePresence>
          {shelf.length > 0 && <motion.span key="t" className="shelf-title" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>Not used in this scene</motion.span>}
          {shelf.map(d => (
            <motion.button
              key={d.id} layout className={`chip ${selected === d.id ? 'sel' : ''}`} style={{ ['--tint' as string]: d.tint }}
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -30, scale: 0.8 }} transition={spring}
              whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}
              onClick={() => toggle(d.id, true)} title="Add to this scene"
            >
              <i className={d.kind} style={{ borderColor: d.tint, background: d.tint + '40' }} />
              <span><b>{d.name}</b><small><Dot presence={d.presence} />{PRESENCE_LABEL[d.presence]}</small></span>
              <em><Icon g={G.add} /></em>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
      <div className="hint">Drag displays to arrange them. They snap together like in Windows.</div>
    </div>
  );
}
