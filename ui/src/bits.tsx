import { motion } from 'framer-motion';
import type { Display, Placement, Scene } from './data';

export const spring = { type: 'spring', stiffness: 420, damping: 34, mass: 0.9 } as const;
export const soft = { type: 'spring', stiffness: 260, damping: 28 } as const;

export function bbox(layout: Record<string, Placement>, displays: Display[], ids?: string[]) {
  const on = displays.filter(d => (ids ? ids.includes(d.id) : layout[d.id]?.on));
  if (!on.length) return { x: 0, y: 0, w: 1920, h: 1080 };
  const x0 = Math.min(...on.map(d => layout[d.id].x));
  const y0 = Math.min(...on.map(d => layout[d.id].y));
  const x1 = Math.max(...on.map(d => layout[d.id].x + d.w));
  const y1 = Math.max(...on.map(d => layout[d.id].y + d.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Snap a dragged display against the others, keep it touching and not overlapping, primary at 0,0. */
export function settle(layout: Record<string, Placement>, displays: Display[], id: string, x: number, y: number) {
  const me = displays.find(d => d.id === id)!;
  const others = displays.filter(d => d.id !== id && layout[d.id].on);
  if (!others.length) return { ...layout, [id]: { ...layout[id], x: 0, y: 0 } };
  let best = { x, y, cost: Infinity };
  for (const o of others) {
    const p = layout[o.id];
    const ys = [p.y, p.y + o.h - me.h, p.y + (o.h - me.h) / 2];
    const xs = [p.x, p.x + o.w - me.w, p.x + (o.w - me.w) / 2];
    const clampY = Math.max(p.y - me.h + 120, Math.min(p.y + o.h - 120, y));
    const clampX = Math.max(p.x - me.w + 120, Math.min(p.x + o.w - 120, x));
    const near = (v: number, list: number[]) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    const snapY = Math.abs(near(clampY, ys) - clampY) < 220 ? near(clampY, ys) : clampY;
    const snapX = Math.abs(near(clampX, xs) - clampX) < 220 ? near(clampX, xs) : clampX;
    const cands = [
      { x: p.x - me.w, y: snapY }, { x: p.x + o.w, y: snapY },
      { x: snapX, y: p.y - me.h }, { x: snapX, y: p.y + o.h },
    ];
    for (const c of cands) {
      const hit = others.some(q => {
        const r = layout[q.id];
        return c.x < r.x + q.w && c.x + me.w > r.x && c.y < r.y + q.h && c.y + me.h > r.y;
      });
      const cost = Math.hypot(c.x - x, c.y - y) + (hit ? 1e7 : 0);
      if (cost < best.cost) best = { ...c, cost };
    }
  }
  const next: Record<string, Placement> = { ...layout, [id]: { ...layout[id], x: Math.round(best.x), y: Math.round(best.y) } };
  const prim = displays.find(d => next[d.id].on && next[d.id].primary) ?? displays.find(d => next[d.id].on)!;
  const ox = next[prim.id].x, oy = next[prim.id].y;
  for (const d of displays) if (next[d.id].on) next[d.id] = { ...next[d.id], x: next[d.id].x - ox, y: next[d.id].y - oy };
  return next;
}

/** Add a display to a scene or take it out. Returns null when that would leave the scene empty. */
export function setUsed(layout: Record<string, Placement>, displays: Display[], id: string, value: boolean) {
  const next = { ...layout, [id]: { ...layout[id], on: value } };
  const others = displays.filter(d => d.id !== id && next[d.id].on);
  if (value) {
    if (!others.length) return { ...next, [id]: { ...next[id], x: 0, y: 0, primary: true } };
    const right = Math.max(...others.map(d => next[d.id].x + d.w));
    return settle(next, displays, id, layout[id].x >= 0 ? right : -1e5, 0);
  }
  if (!others.length) return null;
  if (next[id].primary) {
    next[id] = { ...next[id], primary: false };
    next[others[0].id] = { ...next[others[0].id], primary: true };
  }
  const anchor = others.find(d => next[d.id].primary) ?? others[0];
  return settle(next, displays, anchor.id, next[anchor.id].x, next[anchor.id].y);
}

export function Thumb({ scene, displays, width = 92, height = 44 }: { scene: Scene; displays: Display[]; width?: number; height?: number }) {
  const b = bbox(scene.layout, displays);
  const s = Math.min((width - 6) / b.w, (height - 6) / b.h);
  const ox = (width - b.w * s) / 2, oy = (height - b.h * s) / 2;
  return (
    <svg width={width} height={height} className="thumb" aria-hidden>
      {displays.filter(d => scene.layout[d.id].on).map(d => {
        const p = scene.layout[d.id];
        return (
          <motion.rect
            key={d.id} rx={2.5} fill={d.tint} fillOpacity={p.primary ? 0.95 : 0.55} stroke="rgba(255,255,255,.35)" strokeWidth={0.75}
            initial={false}
            animate={{ x: ox + (p.x - b.x) * s + 1, y: oy + (p.y - b.y) * s + 1, width: d.w * s - 2, height: d.h * s - 2 }}
            transition={soft}
          />
        );
      })}
    </svg>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <motion.span layout transition={spring} className="knob" />
    </button>
  );
}

export function Dot({ presence }: { presence: Display['presence'] }) {
  return <span className={`dot ${presence}`} />;
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="2" y="9" width="12" height="14" rx="3" fill="#5b8def" />
      <rect x="11" y="5" width="19" height="14" rx="3" fill="#f5c04a" />
      <rect x="15" y="17" width="12" height="10" rx="3" fill="#36c2b4" />
    </svg>
  );
}
