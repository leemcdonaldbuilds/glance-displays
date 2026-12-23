// A quick way to make a scene: say what it is for, press the screens you want, done. The finer
// points (where each screen sits, its resolution, sound, a shortcut) are on the scene's own page.
import { useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import type { Display, Placement, Scene } from './data';
import { bbox, faceStyle, G, Icon, setUsed, spring } from './bits';
import { IDEAS, mainOf, withOnly, type Idea } from './guide';

const W = 760, H = 210, SHELF = 62;
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export default function SceneBuilder({ displays, from, onCreate, onCancel }: { displays: Display[]; from: Record<string, Placement>; onCreate: (s: Pick<Scene, 'name' | 'layout' | 'art'>) => void; onCancel: () => void }) {
  const [layout, setLayout] = useState(from);
  const [idea, setIdea] = useState<Idea | null>(null);
  const [name, setName] = useState('');
  const [named, setNamed] = useState(false); // typed by hand, so an idea no longer changes it
  const [nudge, setNudge] = useState<{ id: string; n: number } | null>(null);
  const main = mainOf(from, displays);
  const on = displays.filter(d => layout[d.id].on), off = displays.filter(d => !layout[d.id].on);
  const b = bbox(layout, displays);
  const k = Math.min(W / b.w, H / b.h);
  const left = (W - b.w * k) / 2, top = (H - b.h * k) / 2;

  const choose = (i: Idea) => { setIdea(i); if (!named) setName(i.name); setLayout(l => withOnly(l, displays, i.screens(displays, main))); };
  const press = (d: Display) => {
    const next = setUsed(layout, displays, d.id, !layout[d.id].on);
    // The last screen stays: a scene with none would leave nothing to look at.
    if (next) setLayout(next); else setNudge({ id: d.id, n: Date.now() });
  };
  /** Screens in use sit where the scene has them. The others wait in a row underneath, and glide between the two. */
  const spot = (d: Display) => {
    const p = layout[d.id];
    if (p.on) return { x: left + (p.x - b.x) * k, y: top + (p.y - b.y) * k, width: d.w * k, height: d.h * k };
    const step = 112, i = off.indexOf(d);
    return { x: (W - off.length * step + 12) / 2 + i * step, y: H + 26, width: 100, height: SHELF - 6 };
  };
  const create = () => onCreate({ name: name.trim() || 'New scene', layout, art: idea ? { kind: 'image', src: idea.pic, glyph: idea.icon } : undefined });

  return (
    <MotionConfig reducedMotion="user">
      <div className="hello builder">
        <div className="hello-top"><h1>Build a scene</h1><button className="ghost" onClick={onCancel}>Cancel</button></div>
        <div className="builder-body">
          <h4>What is it for?</h4>
          <div className="ideas" role="radiogroup" aria-label="What is it for?">
            {IDEAS.map((i, n) => (
              <motion.button key={i.id} role="radio" aria-checked={idea?.id === i.id} className={`idea ${idea?.id === i.id ? 'on' : ''}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.04, type: 'spring', stiffness: 420, damping: 26 }} whileHover={{ y: -3 }} whileTap={{ scale: 0.96 }} onClick={() => choose(i)}>
                <span className="idea-pic" style={{ backgroundImage: `url("${i.pic}")` }}><Icon g={i.icon} size={22} /></span><b>{i.name}</b>
                {idea?.id === i.id && <motion.span layoutId="idea-ring" className="idea-ring" transition={spring} />}
              </motion.button>
            ))}
          </div>
          <h4>Which screens are on?</h4>
          <div className="bdesk"><div className="bdesk-in" style={{ width: W, height: H + SHELF + 28 }}>
            <AnimatePresence>{off.length > 0 && <motion.span className="bdesk-off" style={{ top: H + 8 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>Off in this scene</motion.span>}</AnimatePresence>
            {displays.map((d, i) => {
              const lit = layout[d.id].on;
              return (
                <motion.button key={d.id} className={`mon bmon ${d.kind} ${lit ? '' : 'out'}`} style={{ ...faceStyle({ ...d, face: 'gradient' }), ['--delay' as string]: `${-i * 5}s`, left: 0, top: 0 }} aria-pressed={lit} aria-label={`${d.name}, ${lit ? 'on' : 'off'} in this scene`}
                  initial={false} animate={spot(d)} transition={{ type: 'spring', stiffness: 260, damping: 26 }} whileTap={{ scale: 0.95 }} onClick={() => press(d)}>
                  <motion.span key={nudge?.id === d.id ? nudge.n : 0} className="screen" animate={nudge?.id === d.id ? { x: [0, -6, 6, -4, 4, 0] } : undefined} transition={{ duration: 0.35 }}><span className="face" /><span className="label"><b>{d.name}</b></span><em><Icon g={lit ? G.power : G.add} size={14} /></em></motion.span>
                </motion.button>
              );
            })}
          </div></div>
          <p className="bsay" aria-live="polite">{nudge && on.length === 1 && on[0].id === nudge.id ? 'A scene needs at least one screen. Press another one first.' : `${list(on.map(d => d.name))} on.${off.length ? ` ${list(off.map(d => d.name))} off.` : ''}`}</p>
        </div>
        <div className="hello-foot">
          <label className="bname"><small>Call it</small><input value={name} placeholder="New scene" onChange={e => { setName(e.target.value); setNamed(!!e.target.value); }} onKeyDown={e => { if (e.key === 'Enter') create(); }} aria-label="Scene name" /></label>
          <span className="bnote">Your screens do not change until you switch to it.</span>
          <button className="primary big" onClick={create}>Create scene</button>
        </div>
      </div>
    </MotionConfig>
  );
}
