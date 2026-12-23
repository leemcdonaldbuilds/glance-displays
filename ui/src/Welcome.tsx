// The first run: hello, your screens, and what to do next. Everything after the screens is optional,
// and whatever is left waits in the to-do list in the sidebar (Todo.tsx).
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig, type MotionStyle } from 'framer-motion';
import type { Display, Placement } from './data';
import { bbox, faceStyle, G, Icon, spring, Status } from './bits';
import { TintPicker } from './editors';
import { counted, SCREEN_TIPS, TASKS, type Guide, type TaskId } from './guide';
import { GuideArt } from './guideArt';
import { Mascot } from './Tour';
import { useTicks } from './Todo';
import { PC, TRAY } from './os';

const pop = { type: 'spring', stiffness: 420, damping: 24 } as const;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Where you are in the first run. */
export function Steps({ at }: { at: number }) {
  return (
    <ol className="steps" aria-label="Setup">
      {['Hello', 'Your choices', 'Your screens', 'What next?'].map((s, i) => (
        <li key={s} className={i === at ? 'cur' : i < at ? 'done' : ''} aria-current={i === at ? 'step' : undefined}>
          <i>{i < at ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...pop, delay: 0.15 }}><Icon g={G.check} size={10} /></motion.span> : i + 1}</i><span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

// ---- hello: a small desk to play with ----
type Spot = { x: number; y: number; w: number; h: number; on: boolean };
const PLAY: { name: string; icon: string; says: string; desk: [Spot, Spot, Spot] }[] = [
  { name: 'Work', icon: 'E821', says: 'Both monitors on, the TV off.', desk: [{ x: 40, y: 74, w: 170, h: 102, on: true }, { x: 218, y: 62, w: 196, h: 114, on: true }, { x: 440, y: 112, w: 90, h: 54, on: false }] },
  { name: 'Focus', icon: 'E708', says: 'One monitor, nothing beside it.', desk: [{ x: 34, y: 112, w: 90, h: 54, on: false }, { x: 162, y: 38, w: 246, h: 140, on: true }, { x: 446, y: 112, w: 90, h: 54, on: false }] },
  { name: 'Film night', icon: 'E768', says: 'Only the TV, with the sound sent to it.', desk: [{ x: 30, y: 116, w: 80, h: 48, on: false }, { x: 118, y: 116, w: 80, h: 48, on: false }, { x: 226, y: 22, w: 306, h: 160, on: true }] },
];
const PLAY_TINTS = ['#6ccb5f', '#4cc2ff', '#f7894a'];

export function Welcome({ onSetup, onTour, onSkip }: { onSetup: () => void; onTour: () => void; onSkip: () => void }) {
  const [at, setAt] = useState(0);
  const [mine, setMine] = useState(false); // someone pressed one, so it stops moving by itself
  useEffect(() => {
    if (mine || calm()) return;
    const t = setInterval(() => setAt(a => (a + 1) % PLAY.length), 2600);
    return () => clearInterval(t);
  }, [mine]);
  return (
    <MotionConfig reducedMotion="user">
      <div className="hello">
        <div className="hello-top"><Steps at={0} /><button className="ghost" onClick={onSkip}>Skip setup</button></div>
        <div className="hello-body">
          <div className="hello-text">
            <Mascot pose={mine ? 'cheer' : 'wave'} size={128} bob />
            <h1>Hello. Glance looks after your screens.</h1>
            <p>Each way you use them is a <b>scene</b>. Pick a scene and every screen moves, turns on or turns off to match.</p>
            <div className="hello-go">
              <button className="primary big" onClick={onSetup}>Set up my screens <Icon g={G.next} size={14} /></button>
              <button className="btn big" onClick={onTour}>Show me around first</button>
            </div>
          </div>
          <div className="play">
            <div className="play-desk">
              {PLAY[at].desk.map((s, i) => (
                <motion.span key={i} className={`play-mon ${s.on ? 'on' : ''}`} style={{ ['--tint' as string]: PLAY_TINTS[i] }} initial={false} animate={{ x: s.x, y: s.y, width: s.w, height: s.h }} transition={{ type: 'spring', stiffness: 210, damping: 24, delay: i * 0.05 }}>
                  <i />
                </motion.span>
              ))}
              <span className="play-floor" />
            </div>
            <div className="play-btns" role="group" aria-label="Try a scene">
              {PLAY.map((p, i) => (
                <button key={p.name} className={i === at ? 'on' : ''} aria-pressed={i === at} onClick={() => { setMine(true); setAt(i); }}>
                  {i === at && <motion.span layoutId="play-on" className="play-on" transition={spring} />}
                  <Icon g={p.icon} size={16} /><b>{p.name}</b>
                </button>
              ))}
            </div>
            <p aria-live="polite">{mine ? PLAY[at].says : `Try it. In Glance these buttons live in the ${TRAY}.`}</p>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}

// ---- your screens: find them, name them, colour them ----
const W = 780, H = 220;

export function Screens({ displays, layout, first, onPatch, onIdentify, onNext }: {
  displays: Display[];
  /** Where the system has each screen right now. */
  layout: Record<string, Placement>;
  first: boolean;
  onPatch: (id: string, p: Partial<Display>) => void;
  onIdentify: (d: Display) => void;
  onNext: () => void;
}) {
  const here = displays.filter(d => d.presence === 'here');
  const placed = here.filter(d => layout[d.id]?.on), waiting = here.filter(d => !layout[d.id]?.on);
  const [picked, setPicked] = useState('');
  const [ping, setPing] = useState<{ id: string; n: number } | null>(null);
  const [tips, setTips] = useState(false);
  const d = here.find(x => x.id === picked) ?? placed[0] ?? here[0];
  const b = bbox(layout, placed);
  const k = Math.min(W / b.w, H / b.h);
  const flash = (x: Display) => { setPicked(x.id); setPing({ id: x.id, n: Date.now() }); onIdentify(x); };
  useEffect(() => { if (!ping) return; const t = setTimeout(() => setPing(null), 1300); return () => clearTimeout(t); }, [ping]);
  const number = (x: Display) => here.indexOf(x) + 1;
  // Names to pick with one press. One that another screen has already is left out.
  const names = ['Main', 'Left', 'Right', 'Laptop', 'TV'].filter(n => !displays.some(x => x.id !== d?.id && x.name.trim().toLowerCase() === n.toLowerCase()));
  const card = (x: Display, i: number, style: MotionStyle) => (
    <motion.button key={x.id} className={`mon ${x.kind} ${d?.id === x.id ? 'sel' : ''}`} style={{ ...faceStyle({ ...x, face: 'gradient' }), ['--delay' as string]: `${-i * 5}s`, ...style }}
      initial={{ opacity: 0, y: -36, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ ...pop, delay: i * 0.09 }}
      whileHover={{ y: -4 }} whileTap={{ scale: 0.96 }} onClick={() => flash(x)} aria-pressed={d?.id === x.id} aria-label={`${x.name}. Press to flash its number on the real screen`}>
      <span className="screen"><span className="face" />
        <AnimatePresence>{ping?.id === x.id && <motion.span key={ping.n} className="bignum" initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 1.5, opacity: 0 }} transition={pop}>{number(x)}</motion.span>}</AnimatePresence>
        <span className="num">{number(x)}</span><span className="label"><b>{x.name}</b></span>
      </span>
    </motion.button>
  );
  return (
    <MotionConfig reducedMotion="user">
      <div className="hello screens">
        <div className="hello-top">{first ? <Steps at={2} /> : <span />}<span className="finding"><span className="radar" /><motion.b key={here.length} initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={pop}>{here.length}</motion.b> {here.length === 1 ? 'screen' : 'screens'} found. New ones appear by themselves.</span></div>
        <div className="screens-body">
          <h1>Are these your screens?</h1>
          <p>Press one to flash its number on the real thing, then give it a name you would say out loud.</p>
          <div className="lineup-wrap" style={{ height: H + 20 }}>
            <div className="lineup" style={{ width: b.w * k, height: b.h * k }}>
              <AnimatePresence>{placed.map((x, i) => card(x, i, { left: (layout[x.id].x - b.x) * k, top: (layout[x.id].y - b.y) * k, width: x.w * k, height: x.h * k }))}</AnimatePresence>
            </div>
          </div>
          {waiting.length > 0 && <div className="waiting"><small>Connected, but not in use</small>{waiting.map((x, i) => card(x, placed.length + i, { width: 132, height: 74 }))}</div>}
          <AnimatePresence mode="wait" initial={false}>
            {d && <motion.div key={d.id} className="nameit" style={{ ['--tint' as string]: d.tint }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.14 }}>
              <span className="nameit-n">{number(d)}</span>
              <div className="nameit-name">
                <input value={d.name} onChange={e => onPatch(d.id, { name: e.target.value })} onFocus={e => e.currentTarget.select()} onBlur={() => { if (d.name !== d.name.trim() || !d.name.trim()) onPatch(d.id, { name: d.name.trim() || d.model }); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label={`Name for ${d.model}`} spellCheck={false} />
                <small>{d.model} · {d.w} × {d.h} · {d.connector} · <Status d={d} /></small>
                <div className="namechips">{names.map(n => <motion.button key={n} className={d.name === n ? 'on' : ''} whileTap={{ scale: 0.92 }} onClick={() => onPatch(d.id, { name: n })}>{n}</motion.button>)}</div>
              </div>
              <div className="nameit-tint"><small>Its colour in Glance</small><TintPicker value={d.tint} onChange={tint => onPatch(d.id, { tint })} /></div>
            </motion.div>}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {tips && <motion.ul className="tips" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}>
              {SCREEN_TIPS.map(t => <li key={t.text}><Icon g={t.icon} size={16} />{t.text}</li>)}
            </motion.ul>}
          </AnimatePresence>
        </div>
        <div className="hello-foot">
          <button className="ghost" aria-expanded={tips} onClick={() => setTips(!tips)}>{tips ? 'Hide the tips' : 'One is missing'}</button>
          <button className="primary big" disabled={!here.length} onClick={onNext}>{first ? <>These are right <Icon g={G.next} size={14} /></> : 'Done'}</button>
        </div>
      </div>
    </MotionConfig>
  );
}

// ---- what next: pick any, or none ----
const NEXT: { id: TaskId; go: string }[] = [
  { id: 'scene', go: 'Build one' }, { id: 'phone', go: 'Connect it' }, { id: 'computer', go: 'Link it' }, { id: 'cables', go: 'Draw them' }, { id: 'sound', go: 'Pick them' },
];

export function WhatNext({ guide, seen, onOpen, onDone }: { guide: Guide; seen: React.MutableRefObject<TaskId[]>; onOpen: (id: TaskId) => void; onDone: () => void }) {
  const { shown, fresh } = useTicks(guide.done, seen);
  const did = NEXT.filter(n => shown.includes(n.id)).length;
  const say = did === 0 ? 'Your screens are ready. What next?' : did === NEXT.length ? 'That is everything.' : 'Done. Anything else?';
  return (
    <MotionConfig reducedMotion="user">
      <div className="hello next">
        <div className="hello-top"><Steps at={3} /><span /></div>
        <div className="next-body">
          <div className="next-head">
            <Mascot key={did} pose={did ? 'cheer' : 'point'} size={64} />
            <div><h1>{say}</h1><p>All of these are optional. Do any you like now. The rest wait in a list in the sidebar.</p></div>
          </div>
          <div className="next-cards">
            {NEXT.map((n, i) => {
              const t = TASKS.find(x => x.id === n.id)!, ok = shown.includes(n.id);
              return (
                <motion.button key={n.id} className={`next-card c-${n.id} ${ok ? 'done' : ''} ${fresh === n.id ? 'ticked' : ''}`} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ ...pop, delay: 0.05 + i * 0.06 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }} onClick={() => onOpen(n.id)}>
                  <span className="next-art">{GuideArt[n.id]}</span>
                  <span className="next-text"><b>{t.title}</b><small>{t.text}</small></span>
                  <span className="next-go">{ok ? 'Done' : n.go}{!ok && <Icon g={G.next} size={12} />}</span>
                  {ok && <motion.i className="next-tick" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={pop}><Icon g={G.check} size={14} /></motion.i>}
                </motion.button>
              );
            })}
          </div>
        </div>
        <div className="hello-foot"><small>{counted(guide).filter(t => guide.done.includes(t.id)).length} of {counted(guide).length} done</small><button className="primary big" onClick={onDone}>{did ? 'Open Glance' : 'Skip these, open Glance'}</button></div>
      </div>
    </MotionConfig>
  );
}
