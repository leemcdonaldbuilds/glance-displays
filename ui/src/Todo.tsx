// The to-do list at the foot of the sidebar. It folds away, any item can be left out, and the whole
// list can be hidden. What is on it, and what counts as done, is in guide.ts.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { G, Icon } from './bits';
import { counted, HIDE_HINT, remaining, TASKS, type Guide, type TaskId } from './guide';
import { GuideArt } from './guideArt';
import { Mascot } from './Tour';

const pop = { type: 'spring', stiffness: 460, damping: 26 } as const;

/** Items done while the list was out of sight are ticked in front of you when it comes back, not before.
 *  `seen` outlives the list: it holds what has been shown as ticked so far. */
export function useTicks(done: TaskId[], seen: MutableRefObject<TaskId[]>, onTick?: () => void) {
  const [shown, setShown] = useState(seen.current);
  const [fresh, setFresh] = useState<TaskId | null>(null);
  const tell = useRef(onTick);
  tell.current = onTick;
  const next = done.find(id => !shown.includes(id));
  useEffect(() => {
    if (!next) return;
    const t = setTimeout(() => { seen.current = [...seen.current, next]; setShown(seen.current); setFresh(next); tell.current?.(); }, 450);
    return () => clearTimeout(t);
  }, [next]); // eslint-disable-line
  useEffect(() => { if (!fresh) return; const t = setTimeout(() => setFresh(null), 1200); return () => clearTimeout(t); }, [fresh]);
  return { shown, fresh };
}

/** Eight square sparks, to match the confetti. */
const Burst = () => <span className="burst" aria-hidden>{Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return <motion.i key={i} initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * 20, y: Math.sin(a) * 20, opacity: 0, scale: 0.4 }} transition={{ duration: 0.6, ease: 'easeOut' }} />;
})}</span>;

function Ring({ at, of }: { at: number; of: number }) {
  return (
    <span className="ring" role="img" aria-label={`${at} of ${of} done`}>
      <svg viewBox="0 0 36 36" aria-hidden><circle cx="18" cy="18" r="15" className="track" /><circle cx="18" cy="18" r="15" className="fillring" pathLength={1} style={{ strokeDashoffset: of ? 1 - at / of : 0 }} /></svg>
      <motion.b key={at} initial={{ scale: 1.5 }} animate={{ scale: 1 }} transition={pop}>{at}</motion.b>
    </span>
  );
}

export default function Todo({ guide, seen, onOpen, onChange, onAllDone }: {
  guide: Guide; seen: MutableRefObject<TaskId[]>;
  onOpen: (id: TaskId) => void; onChange: (p: Partial<Guide>) => void;
  /** The last item has just been ticked. */
  onAllDone: () => void;
}) {
  const left = remaining(guide);
  const { shown, fresh } = useTicks(guide.done, seen, () => { if (!left.length && TASKS.every(t => guide.skipped.includes(t.id) || seen.current.includes(t.id))) onAllDone(); });
  const list = counted(guide);
  const at = list.filter(t => shown.includes(t.id)).length;
  const next = list.find(t => !shown.includes(t.id));
  const open = !!guide.open && !!next;
  return (
    <MotionConfig reducedMotion="user">
      <section className={`todo ${open ? 'open' : ''}`} aria-label="Getting started">
        {next ? (
          <button className="todo-head" aria-expanded={open} onClick={() => onChange({ open: !open })}>
            <Ring at={at} of={list.length} />
            <span className="todo-text"><b>Getting started</b><small>{open ? `${at} of ${list.length} done` : `Next: ${next.title}`}</small></span>
            <motion.span className="todo-chev" animate={{ rotate: open ? 180 : 0 }} transition={pop}><Icon g={G.up} size={12} /></motion.span>
          </button>
        ) : (
          <motion.div className="todo-head all" initial={{ scale: 0.94 }} animate={{ scale: 1 }} transition={pop}>
            <Mascot pose="cheer" size={64} /><span className="todo-text"><b>All done</b><small>Nothing left on the list.</small></span>
            <button className="btn" onClick={() => onChange({ hidden: true })}>Close</button>
          </motion.div>
        )}
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="list" className="todo-list" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}>
              <ul>
                <AnimatePresence initial={false}>
                  {list.map(t => {
                    const ok = shown.includes(t.id), cur = t.id === next?.id;
                    return (
                      <motion.li key={t.id} layout="position" className={`${ok ? 'done' : ''} ${cur ? 'cur' : ''} ${fresh === t.id ? 'ticked' : ''}`} exit={{ opacity: 0, x: -24, height: 0 }} transition={{ duration: 0.2 }}>
                        <button className="todo-go" onClick={() => onOpen(t.id)} title={cur ? undefined : t.text}>
                          <span className="todo-check">
                            <svg viewBox="0 0 20 20" aria-hidden><path d="M5.5 10.4 l3 3 l6 -6.5" pathLength={1} /></svg>
                            {fresh === t.id && <Burst />}
                          </span>
                          <span className="todo-text"><b>{t.title}</b>{cur && <span className="todo-more"><small>{t.text}</small><span className="todo-art">{GuideArt[t.id]}</span></span>}</span>
                          {ok && <span className="sr">, done</span>}
                        </button>
                        {!ok && <button className="todo-skip" onClick={() => onChange({ skipped: [...guide.skipped, t.id] })} title="Not for me" aria-label={`Leave out: ${t.title}`}><Icon g={G.close} size={9} /></button>}
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
              <div className="todo-foot">
                {guide.skipped.length > 0 ? <button onClick={() => onChange({ skipped: [] })}>Bring back {guide.skipped.length} left out</button> : <span />}
                <button onClick={() => onChange({ hidden: true })} title={HIDE_HINT}>Hide this list</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </MotionConfig>
  );
}
