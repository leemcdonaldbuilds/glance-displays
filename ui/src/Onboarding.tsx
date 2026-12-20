import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PRESENCE_LABEL, type Display, type Scene, type Share } from './data';
import { bbox, Dot, Logo, soft, spring, Thumb, Toggle } from './bits';

interface Props {
  displays: Display[];
  scenes: Scene[];
  onDisplays: (d: Display[]) => void;
  onDone: () => void;
}

const STEPS = ['Welcome', 'Displays', 'Sharing', 'Scenes', 'Suggestions', 'Ready'];

export default function Onboarding({ displays, scenes, onDisplays, onDone }: Props) {
  const [step, setStep] = useState(0);
  const [ping, setPing] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>(Object.fromEntries(scenes.map(s => [s.id, true])));
  const [rules, setRules] = useState({ tv: true, back: true, guard: true });
  const all = scenes.find(s => s.id === 'working-all')!;
  const b = bbox(all.layout, displays);
  const scale = 620 / b.w;

  const patch = (id: string, p: Partial<Display>) => onDisplays(displays.map(d => (d.id === id ? { ...d, ...p } : d)));
  const next = () => (step === STEPS.length - 1 ? onDone() : setStep(step + 1));

  return (
    <div className="onb">
      <div className="onb-top">
        <Logo />
        <div className="dots">
          {STEPS.map((s, i) => (
            <button key={s} className={i === step ? 'cur' : i < step ? 'done' : ''} onClick={() => i < step && setStep(i)} title={s}>
              {i === step && <motion.span layoutId="dot" className="pill" transition={spring} />}
            </button>
          ))}
        </div>
        <button className="ghost" onClick={onDone}>Skip setup</button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} className="onb-body" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={soft}>
          {step === 0 && (
            <div className="hero">
              <div className="hero-art">
                {displays.map((d, i) => (
                  <motion.div
                    key={d.id} className={`mini ${d.kind}`} style={{ ['--tint' as string]: d.tint, width: d.w * 0.045, height: d.h * 0.045 }}
                    initial={{ opacity: 0, y: 60, rotate: (i - 1.5) * 14, scale: 0.6 }}
                    animate={{ opacity: 1, y: [0, -6, 0], rotate: 0, scale: 1 }}
                    transition={{ delay: 0.15 + i * 0.12, ...soft, y: { delay: 0.9 + i * 0.3, duration: 3.2, repeat: Infinity, ease: 'easeInOut' } }}
                  />
                ))}
              </div>
              <h1>One click for every way you use your screens</h1>
              <p>Glance remembers your display layouts, switches between them from the tray, and notices when a screen turns on, turns off or moves to another computer.</p>
            </div>
          )}

          {step === 1 && (
            <>
              <h1>Meet your displays</h1>
              <p>This PC knows about {displays.length} displays. {displays.filter(d => d.presence === 'here').length} are showing it right now. Click one to flash its number on the real screen, and rename any of them.</p>
              <div className="lineup" style={{ height: b.h * scale + 20, width: 620 }}>
                {displays.map((d, i) => (
                  <motion.button
                    key={d.id} className={`mon ${d.kind} ${d.presence}`} style={{ ['--tint' as string]: d.tint, left: (all.layout[d.id].x - b.x) * scale, width: d.w * scale, height: d.h * scale }}
                    initial={{ opacity: 0, y: -80, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.1 + i * 0.14, ...soft }}
                    whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }}
                    onClick={() => { setPing(d.id); setTimeout(() => setPing(null), 1200); }}
                  >
                    <div className="screen">
                      <div className="wash" />
                      <AnimatePresence>
                        {ping === d.id && <motion.span className="bignum" initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 1.6, opacity: 0 }} transition={spring}>{i + 1}</motion.span>}
                      </AnimatePresence>
                      <span className="num">{i + 1}</span>
                    </div>
                    <div className="stand" />
                  </motion.button>
                ))}
              </div>
              <div className="cards four">
                {displays.map((d, i) => (
                  <motion.div key={d.id} className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.08 }}>
                    <input value={d.name} onChange={e => patch(d.id, { name: e.target.value })} aria-label={`Name for ${d.model}`} />
                    <small>{d.model} · {d.w} × {d.h}</small>
                    <small><Dot presence={d.presence} />{PRESENCE_LABEL[d.presence]}</small>
                  </motion.div>
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1>Do any of these also show another computer?</h1>
              <p>Tell Glance how each display gets shared, so it can tell "switched to the Mac" apart from "unplugged", and switch inputs for you where the monitor allows it.</p>
              <div className="cards four tall">
                {displays.map((d, i) => (
                  <motion.div key={d.id} className="card" style={{ ['--tint' as string]: d.tint }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
                    <b><i className={`ico ${d.kind}`} />{d.name}</b>
                    {([['none', 'Only this PC', 'Always connected here.'], ['input', "Monitor's input button", d.inputs ? 'Glance can press it for you.' : 'This display does not accept input commands.'], ['switchbox', 'A switch box or KVM', 'Glance watches for it coming and going.']] as [Share, string, string][]).map(([v, t, s]) => (
                      <button key={v} className={`opt ${d.share === v ? 'on' : ''}`} disabled={v === 'input' && !d.inputs} onClick={() => patch(d.id, { share: v })}>
                        {d.share === v && <motion.span layoutId={`opt-${d.id}`} className="optbg" transition={spring} />}
                        <span><b>{t}</b><small>{s}</small></span>
                      </button>
                    ))}
                  </motion.div>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1>We found your old layouts</h1>
              <p>These {scenes.length} came from Monitor Profile Switcher. Glance calls them scenes. Keep the ones you want, and your Alt + L shortcut comes along.</p>
              <div className="cards four">
                {scenes.map((s, i) => (
                  <motion.button key={s.id} className={`card pick ${picked[s.id] ? 'on' : ''}`} style={{ ['--tint' as string]: s.colour }}
                    initial={{ opacity: 0, y: 24, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: i * 0.09, ...soft }}
                    whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }} onClick={() => setPicked({ ...picked, [s.id]: !picked[s.id] })}>
                    <Thumb scene={s} displays={displays} width={150} height={64} />
                    <b>{s.name}</b>
                    <small>{displays.filter(d => s.layout[d.id].on).map(d => d.name).join(', ')}</small>
                    {s.hotkey && <kbd>{s.hotkey}</kbd>}
                    <motion.span className="tick" animate={{ scale: picked[s.id] ? 1 : 0 }} transition={spring}>✓</motion.span>
                  </motion.button>
                ))}
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <h1>Let Glance make suggestions</h1>
              <p>Glance never changes your screens behind your back. When something happens it asks, and you can tell it to stop asking.</p>
              <div className="rules">
                {([
                  ['tv', 'When the Living room TV turns on', 'Ask to switch to Gaming'],
                  ['back', 'When a shared monitor comes back to this PC', 'Ask to switch to the scene that uses it'],
                  ['guard', 'When Windows adds a display by itself', 'Put my current scene back and ask what to do'],
                ] as const).map(([k, when, then], i) => (
                  <motion.div key={k} className={`rule ${rules[k] ? 'on' : ''}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1, ...soft }}>
                    <span className="when">{when}</span>
                    <motion.span className="arrow" animate={{ x: rules[k] ? [0, 5, 0] : 0 }} transition={{ repeat: rules[k] ? Infinity : 0, duration: 1.6 }}>→</motion.span>
                    <span className="then">{then}</span>
                    <Toggle on={rules[k]} onChange={v => setRules({ ...rules, [k]: v })} label={when} />
                  </motion.div>
                ))}
              </div>
            </>
          )}

          {step === 5 && (
            <div className="hero">
              <motion.div className="traydemo" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={soft}>
                <span>⌃</span><span>🔊</span>
                <motion.span className="me" animate={{ scale: [1, 1.35, 1], y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 1.8 }}><Logo size={20} /></motion.span>
                <span>20:14</span>
              </motion.div>
              <h1>You're set. Glance lives in the tray.</h1>
              <p>Click the icon to switch scenes. Right-click it for quick actions such as sending the main monitor to the Mac. Open this window any time to arrange things.</p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="onb-foot">
        {step > 0 ? <button className="ghost" onClick={() => setStep(step - 1)}>Back</button> : <span />}
        <motion.button className="primary" whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} onClick={next}>
          {step === 0 ? 'Meet my displays' : step === STEPS.length - 1 ? 'Open Glance' : 'Continue'}
        </motion.button>
      </div>
    </div>
  );
}
