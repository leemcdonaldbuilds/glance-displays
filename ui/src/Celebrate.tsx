// A short celebration for the few moments that deserve one: the robot dances, confetti falls,
// and it clears itself. Used sparingly so it stays a treat.
import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

export interface Party { id: number; title: string; text?: string }

// The robot's own colours, plus the accent. Square pieces, to match the pixel art.
const COLOURS = ['#4cc2ff', '#f0705a', '#ffd166', '#6ccb5f', '#ffffff', '#36c2b4'];
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || calm()) return;
    const w = (c.width = c.offsetWidth), h = (c.height = c.offsetHeight);
    const ctx = c.getContext('2d')!;
    // Two bursts from the lower corners, aimed up and inwards, then a light fall from the top.
    const bits = Array.from({ length: 180 }, (_, i) => {
      const left = i % 2 === 0, rain = i >= 120;
      const angle = (left ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9;
      const speed = 9 + Math.random() * 11;
      return {
        x: rain ? Math.random() * w : left ? 0 : w, y: rain ? -20 - Math.random() * h * 0.5 : h * 0.86,
        vx: rain ? (Math.random() - 0.5) * 1.5 : Math.cos(angle) * speed, vy: rain ? 1 + Math.random() * 2 : Math.sin(angle) * speed,
        size: 6 + Math.floor(Math.random() * 4) * 2, colour: COLOURS[i % COLOURS.length], flip: Math.random() * 6, spin: 0.1 + Math.random() * 0.25,
      };
    });
    let frame = 0, raf = 0;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      frame++;
      for (const b of bits) {
        b.vy += 0.32; b.vx *= 0.985; b.vy = Math.min(b.vy, 7);
        b.x += b.vx; b.y += b.vy; b.flip += b.spin;
        ctx.globalAlpha = Math.max(0, Math.min(1, (190 - frame) / 40));
        ctx.fillStyle = b.colour;
        // A piece turning over is drawn as a square that gets thinner and fatter. Positions snap to 2 px.
        const tall = Math.max(2, Math.round((b.size * Math.abs(Math.cos(b.flip))) / 2) * 2);
        ctx.fillRect(Math.round(b.x / 2) * 2, Math.round(b.y / 2) * 2, b.size, tall);
      }
      if (frame < 190) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="confetti" aria-hidden />;
}

/** The robot doing his eight-frame dance. He stands still, cheering, for people who ask for less motion. */
export function Dancer({ size = 128 }: { size?: number }) {
  return (
    <span className="dancer" style={{ width: size, height: size }} aria-hidden>
      <picture>
        <source srcSet="/mascot/cheer.webp" type="image/webp" media="(prefers-reduced-motion: no-preference)" />
        <img src="/mascot/cheer.png" width={size} height={size} alt="" draggable={false} />
      </picture>
      <i className="dancer-shadow" />
    </span>
  );
}

export default function Celebrate({ party, onDone }: { party: Party; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, calm() ? 2600 : 3800);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') onDone(); };
    window.addEventListener('keydown', key);
    return () => { clearTimeout(t); window.removeEventListener('keydown', key); };
  }, [party.id]);
  return (
    <motion.div className="party" role="status" onClick={onDone} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <Confetti />
      <motion.div className="party-card" initial={{ scale: 0.8, y: 24 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.92, y: 10 }} transition={{ type: 'spring', stiffness: 380, damping: 22 }}>
        <Dancer />
        <b>{party.title}</b>
        {party.text && <span>{party.text}</span>}
      </motion.div>
    </motion.div>
  );
}
