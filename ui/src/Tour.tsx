import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { soft, spring } from './bits';
import { OS, PC, TRAY } from './os';

const MOVES = ['wave', 'sleep', 'cheer', 'point'];

/** The robot. Drawn at 128 px, so whole multiples keep their sharp pixels. Any other size is scaled smoothly, because sharp scaling drops rows of pixels.
 *  Each pose has a moving version, which people who ask for less motion never get. */
export function Mascot({ pose = 'wave', size = 128, bob = false, still = false }: { pose?: 'wave' | 'point' | 'sleep' | 'cheer'; size?: number; bob?: boolean; still?: boolean }) {
  const img = <img className={`mascot ${bob ? 'bob' : ''} ${size % 128 ? 'small' : ''}`} src={`/mascot/${pose}.png`} width={size} height={size} alt="" draggable={false} />;
  if (still || !MOVES.includes(pose)) return img;
  return (
    <picture>
      <source srcSet={`/mascot/${pose}.webp`} type="image/webp" media="(prefers-reduced-motion: no-preference)" />
      {img}
    </picture>
  );
}

interface Slide { title: string; text: string; anim?: string; pose?: 'wave' | 'point' | 'sleep' | 'cheer' }

const SLIDES: Slide[] = [
  { title: 'Hello. Glance looks after your screens.', text: `It saves each way you use your displays as a scene, and switches between them from the ${TRAY}. This takes about a minute.`, pose: 'wave' },
  // The drawing shows the Windows taskbar, so Linux gets the words and the robot instead.
  OS !== 'linux'
    ? { title: `One click from the ${TRAY}`, text: `Click the Glance icon ${OS === 'mac' ? 'in the menu bar' : 'by the clock'} and pick a scene. Every display moves, turns on or turns off to match. Each scene can have a keyboard shortcut too.`, anim: 'tray' }
    : { title: 'One click from the tray', text: 'Click the Glance icon in the system tray or top bar and pick a scene. Every display moves, turns on or turns off to match. Each scene can have a keyboard shortcut too.', pose: 'point' },
  { title: 'A new layout asks before it stays', text: 'The first time you try a layout, Glance asks whether to keep it. If the screen went black and you can\'t answer, it puts everything back after 15 seconds.', anim: 'keep' },
  { title: 'Tell it what is plugged into what', text: 'Draw your computers, switch boxes and cables once. Glance can then send a monitor to another computer for you, or tell you which button to press.', anim: 'cables' },
  { title: 'It notices when things change', text: 'When a TV turns on or a monitor comes back from another computer, Glance offers the scene that fits. It never changes your screens without asking.', anim: 'suggestion' },
  { title: 'Or press it on your phone', text: `Scan a code and your phone gets the same buttons, with nothing to install. Other computers running Glance can be linked too, and pass monitors between them.`, anim: 'phone' },
  { title: 'Now let\'s find your screens', text: `Next, Glance looks at what is connected to this ${PC}. Plug in and switch on everything you use here, even the ones you only use sometimes.`, pose: 'point' },
];

/** A walk through what the app does. In the first run the welcome page has already said hello. Taken
 *  again from Settings, the screens were found long ago, so the last slide is left out. */
export default function Tour({ onDone, first = false, last = 'Find my screens' }: { onDone: () => void; first?: boolean; last?: string }) {
  const slides = first ? SLIDES.slice(1) : SLIDES.slice(0, -1);
  const [step, setStep] = useState(0);
  const s = slides[step];
  const end = step === slides.length - 1;
  const go = (n: number) => setStep(Math.max(0, Math.min(slides.length - 1, n)));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') { if (end) onDone(); else go(step + 1); }
      if (e.key === 'ArrowLeft') go(step - 1);
      if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <div className="tour">
      <div className="tour-top">
        <div className="tourdots">
          {slides.map((x, i) => (
            <button key={x.title} className={i === step ? 'cur' : i < step ? 'done' : ''} onClick={() => go(i)} title={x.title} aria-label={`Step ${i + 1} of ${slides.length}`}>
              {i === step && <motion.span layoutId="tourdot" className="on" transition={spring} />}
            </button>
          ))}
        </div>
        <button className="ghost" onClick={onDone}>Skip the tour</button>
      </div>

      <motion.div key={step} className={`tour-body ${s.anim ? 'withanim' : 'solo'}`} initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} transition={soft}>
        {s.anim ? (
          <div className={`tour-anim ${OS === 'linux' && ['suggestion', 'phone', 'tray', 'input'].includes(s.anim) ? 'notaskbar' : ''}`}>
            {/* Drawn animations, not recordings. If the file is missing the frame just stays empty. */}
            <img src={`/anim/${s.anim}.webp`} alt="" draggable={false} onError={e => { (e.currentTarget.parentElement as HTMLElement).classList.add('missing'); }} />
          </div>
        ) : (
          <motion.div initial={{ scale: 0.8, y: 12 }} animate={{ scale: 1, y: 0 }} transition={spring}>
            <Mascot pose={s.pose} size={256} bob />
          </motion.div>
        )}
        <div className="tour-text">
          <h1>{s.title}</h1>
          <p>{s.text}</p>
          {s.anim && <small>Drawn to show how it works. Not a recording.</small>}
        </div>
      </motion.div>

      <div className="tour-foot">
        {step > 0 ? <button className="ghost" onClick={() => go(step - 1)}>Back</button> : <span />}
        <motion.button className="primary" whileTap={{ scale: 0.97 }} onClick={() => (end ? onDone() : go(step + 1))}>
          {step === 0 && !first ? 'Show me around' : end ? last : 'Next'}
        </motion.button>
      </div>
    </div>
  );
}
