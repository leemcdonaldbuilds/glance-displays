import { motion } from 'framer-motion';
import type { Display, Placement, Scene } from './data';
import { statusOf } from './data';
import { ICON_PATHS } from './icons';
import { OS } from './os';

// Fluent-style motion: quick, decelerating, no bounce.
export const spring = { type: 'spring', stiffness: 560, damping: 46 } as const;
export const soft = { type: 'tween', duration: 0.28, ease: [0.1, 0.9, 0.2, 1] } as const;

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
            key={d.id} rx={2.5} fill={d.tint} fillOpacity={p.primary ? 1 : 0.6}
            initial={false}
            animate={{ x: ox + (p.x - b.x) * s + 1, y: oy + (p.y - b.y) * s + 1, width: d.w * s - 2, height: d.h * s - 2 }}
            transition={soft}
          />
        );
      })}
    </svg>
  );
}

/** The picture that stands for a scene: layout preview, icon or the user's own image. */
export function SceneArt({ scene, displays, width = 92, height = 44, fill }: { scene: Scene; displays: Display[]; width?: number; height?: number; fill?: boolean }) {
  const art = scene.art ?? { kind: 'layout' };
  // fill: take up the whole frame it sits in, edge to edge, whatever size that is.
  if (fill) return (
    <span className="artfill" style={art.kind === 'image' ? { backgroundImage: `url("${art.src}")` } : undefined}>
      {art.kind === 'image' && art.glyph && <i className="shade" />}
      {art.kind === 'layout' ? <Thumb scene={scene} displays={displays} width={width} height={height} /> : art.glyph && <Icon g={art.glyph} size={Math.round(height * 0.42)} />}
    </span>
  );
  if (art.kind === 'image' && art.glyph) return (
    <span className="thumb art mixed" style={{ width, height, backgroundImage: `url("${art.src}")` }}><Icon g={art.glyph} size={Math.round(height * 0.5)} /></span>
  );
  if (art.kind === 'image') return <img className="thumb art" src={art.src} width={width} height={height} alt="" />;
  if (art.kind === 'icon') return <span className="thumb art" style={{ width, height }}><Icon g={art.glyph} size={Math.round(height * 0.5)} /></span>;
  return <Thumb scene={scene} displays={displays} width={width} height={height} />;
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

/**
 * An eased gradient: many stops placed along a smoothstep curve, so the colour
 * fades without the hard band a two-stop gradient shows on dark backgrounds.
 */
export function eased(angle: number, from: string, to: string, steps = 9) {
  const stops = Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    const e = t * t * (3 - 2 * t);
    return `color-mix(in oklab, ${from} ${((1 - e) * 100).toFixed(1)}%, ${to}) ${(t * 100).toFixed(1)}%`;
  });
  return `linear-gradient(${angle}deg, ${stops.join(', ')})`;
}

/** CSS for how a display is drawn: its picture if it has one, otherwise a slow-moving gradient in its colour. */
export function faceStyle(d: Display): Record<string, string> {
  const src = d.face && d.face !== 'gradient' ? d.faces?.[d.face] : undefined;
  if (src) return { '--tint': d.tint, '--face': `url("${src}") center / cover no-repeat` };
  return {
    '--tint': d.tint,
    '--face': `${eased(125, `color-mix(in oklab, ${d.tint} 80%, #fff)`, 'transparent', 7)}, ${eased(300, `color-mix(in oklab, ${d.tint} 55%, #000)`, '#1b1b1b')}`,
  };
}
export const hasPicture = (d: Display) => !!(d.face && d.face !== 'gradient' && d.faces?.[d.face]);

/** An icon, named by its code in Segoe Fluent Icons, the icon font Windows 11 ships with.
 *  Windows draws the glyph from that font. No other system has the font, so there the same
 *  icon is drawn from a shape in icons.ts. */
export function Icon({ g, size }: { g: string; size?: number }) {
  const style = size ? { fontSize: size } : undefined;
  // Windows has the font. An icon with no shape yet comes from Glance Icons, the font's stand-in (styles.css).
  if (OS === 'windows' || !ICON_PATHS[g]) return <span className="fi" style={style} aria-hidden>{String.fromCodePoint(parseInt(g, 16))}</span>;
  // The shapes sit inside a 20 by 20 box with a margin. Leaving the margin out makes them the size the glyphs are.
  return <svg className="fi" style={style} viewBox="2 2 16 16" width="1em" height="1em" fill="currentColor" aria-hidden><path d={ICON_PATHS[g]} /></svg>;
}
export const G = { power: 'E7E8', add: 'E710', check: 'E73E', close: 'E8BB', star: 'E735', tv: 'E7F4', game: 'E7FC', swap: 'E8AB', min: 'E921', max: 'E922', next: 'E72A', up: 'E70E', sound: 'E767', more: 'E712' };

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="3" y="8" width="26" height="16" rx="3" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
      <rect x="16" y="8" width="2.5" height="16" fill="var(--accent)" />
      <rect x="11" y="26.5" width="10" height="2.5" rx="1.25" fill="var(--accent)" />
    </svg>
  );
}

/** Coloured dot and words for a display's state. */
export function Status({ d }: { d: Display }) {
  const s = statusOf(d, '__TAURI_INTERNALS__' in window);
  return <><span className={`dot ${s.tone}`} />{s.label}</>;
}
