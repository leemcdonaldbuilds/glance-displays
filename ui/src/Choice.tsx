// Settings you choose by picture. Each option is a small drawing of what you get, so the
// choice says what will happen instead of asking you to trust a switch.
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { Icon, spring } from './bits';
import { PLATFORM } from './live';

export interface Option<T extends string> { id: T; title: string; text: string; art: ReactNode; disabled?: boolean }

export function Choice<T extends string>({ name, icon, title, text, value, options, onChange }: {
  /** Unique per setting: it keeps each setting's sliding highlight separate. */
  name: string; icon: string; title: string; text?: string; value: T; options: Option<T>[]; onChange: (v: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend><span className="rowicon"><Icon g={icon} size={18} /></span><span className="rowtext"><b>{title}</b>{text && <small>{text}</small>}</span></legend>
      <div className="choice-opts" role="radiogroup" aria-label={title} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(o => {
          const on = o.id === value;
          return (
            <motion.button key={o.id} type="button" role="radio" aria-checked={on} disabled={o.disabled} className={`opt-card ${on ? 'on' : ''}`} whileTap={o.disabled ? undefined : { scale: 0.98 }} onClick={() => !on && !o.disabled && onChange(o.id)}>
              {on && <motion.span layoutId={`choice-${name}`} className="opt-ring" transition={spring} />}
              <span className="opt-art">{o.art}</span>
              <span className="opt-text"><b>{o.title}</b><small>{o.text}</small></span>
              <span className="opt-mark">{on && <motion.i initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}><Icon g="E73E" size={11} /></motion.i>}</span>
            </motion.button>
          );
        })}
      </div>
    </fieldset>
  );
}

// ---- the drawings. 120 by 72, drawn with the theme's own colours through CSS classes. ----
const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 120 72" aria-hidden="true">{children}</svg>;
const Win = ({ x = 22, dark, half }: { x?: number; dark?: boolean; half?: boolean }) => (
  <g>
    <rect x={x} y="12" width="76" height="48" rx="5" className={dark ? 'a-dark' : 'a-light'} />
    {half && <path d={`M${x + 76 - 5} 12 a5 5 0 0 1 5 5 v38 a5 5 0 0 1 -5 5 h-49 z`} className="a-dark" />}
    <rect x={x + 6} y="19" width="16" height="3" rx="1.5" className="a-acc" />
    <rect x={x + 6} y="27" width="20" height="3" rx="1.5" className={dark ? 'a-ondark' : 'a-onlight'} />
    <rect x={x + 6} y="34" width="14" height="3" rx="1.5" className={dark ? 'a-ondark' : 'a-onlight'} />
    <rect x={x + 34} y="19" width="36" height="34" rx="3" className={dark || half ? 'a-ondark' : 'a-onlight'} />
  </g>
);
const Mon = ({ x, y = 16, w = 40, lit, dashed, tint }: { x: number; y?: number; w?: number; lit?: boolean; dashed?: boolean; tint?: string }) => (
  <g>
    <rect x={x} y={y} width={w} height={w * 0.62} rx="3" className={lit ? 'a-screen' : 'a-off'} strokeDasharray={dashed ? '3 3' : undefined} style={lit && tint ? { fill: tint } : undefined} />
    <rect x={x + w / 2 - 5} y={y + w * 0.62} width="10" height="4" className="a-stand" />
    <rect x={x + w / 2 - 9} y={y + w * 0.62 + 4} width="18" height="2" rx="1" className="a-stand" />
  </g>
);
// The Windows taskbar, with the Glance icon by the clock. Other systems get a plain screen with a
// panel along the top instead, which is close enough to all of them.
const Bar = ({ glance }: { glance: boolean }) => (PLATFORM === 'linux' ? <Panel glance={glance} /> : (
  <g>
    <rect x="10" y="44" width="100" height="16" rx="4" className="a-fill" />
    <rect x="16" y="49" width="6" height="6" rx="1.5" className="a-dim" /><rect x="26" y="49" width="6" height="6" rx="1.5" className="a-dim" /><rect x="36" y="49" width="6" height="6" rx="1.5" className="a-dim" />
    <rect x="94" y="50" width="10" height="4" rx="2" className="a-dim" />
    {glance ? <><rect x="78" y="47" width="10" height="10" rx="2.5" className="a-acc" /><circle cx="83" cy="30" r="9" className="a-accline" /><path d="M83 25 v6 M79.5 27.5 a5 5 0 1 0 7 0" className="a-accline" /></> : <rect x="78" y="48" width="8" height="8" rx="2" className="a-ghost" strokeDasharray="2 2" />}
  </g>
));
const Panel = ({ glance }: { glance: boolean }) => (
  <g>
    <rect x="14" y="10" width="92" height="52" rx="4" className="a-off" />
    <rect x="14" y="10" width="92" height="9" rx="2" className="a-fill" />
    <rect x="88" y="13" width="12" height="3" rx="1.5" className="a-dim" />
    {glance ? <><rect x="77" y="12" width="6" height="6" rx="1.5" className="a-acc" /><circle cx="80" cy="40" r="9" className="a-accline" /><path d="M80 35 v6 M76.5 37.5 a5 5 0 1 0 7 0" className="a-accline" /></> : <rect x="77" y="12" width="6" height="6" rx="1.5" className="a-ghost" strokeDasharray="2 2" />}
  </g>
);

export const Art = {
  system: <Svg><Win half /></Svg>,
  light: <Svg><Win /></Svg>,
  dark: <Svg><Win dark /></Svg>,
  bootOn: <Svg><Bar glance /></Svg>,
  bootOff: <Svg><Bar glance={false} /><path d="M50 14 l0 18 l5 -4 l4 8 l3 -1.5 l-4 -8 l7 0 z" className="a-pointer" /></Svg>,
  holdOff: <Svg><Mon x={12} lit /><Mon x={66} lit tint="var(--accent)" /><path d="M54 28 h8 M59 25 l3 3 l-3 3" className="a-accline" /></Svg>,
  holdOn: <Svg><Mon x={12} lit /><Mon x={66} dashed /><rect x="80" y="26" width="12" height="9" rx="2" className="a-acc" /><path d="M82.5 26 v-3 a3.5 3.5 0 0 1 7 0 v3" className="a-accline" /></Svg>,
  phoneOn: <Svg><rect x="18" y="8" width="30" height="56" rx="6" className="a-light a-edge" /><rect x="23" y="18" width="20" height="6" rx="2" className="a-acc" /><rect x="23" y="28" width="20" height="6" rx="2" className="a-onlight" /><rect x="23" y="38" width="20" height="6" rx="2" className="a-onlight" /><path d="M56 30 q6 6 0 12 M61 25 q11 11 0 22" className="a-accline" /><Mon x={74} y={22} w={34} lit /></Svg>,
  phoneOff: <Svg><rect x="18" y="8" width="30" height="56" rx="6" className="a-off" /><rect x="23" y="18" width="20" height="6" rx="2" className="a-dim" /><rect x="23" y="28" width="20" height="6" rx="2" className="a-dim" /><Mon x={74} y={22} w={34} lit /><path d="M54 36 h12" className="a-line" strokeDasharray="2 3" /></Svg>,
  tvNone: <Svg><Mon x={34} y={20} w={52} /><rect x="92" y="26" width="9" height="22" rx="3" className="a-fill" /><circle cx="96.5" cy="31" r="1.8" className="a-acc" /></Svg>,
  tvOn: <Svg><Mon x={34} y={20} w={52} lit /><path d="M60 31 v6 M55.5 34 a6 6 0 1 0 9 0" className="a-accline a-thick" /></Svg>,
  tvBoth: <Svg><Mon x={12} y={20} w={44} lit /><path d="M34 31 v6 M29.5 34 a6 6 0 1 0 9 0" className="a-accline a-thick" /><Mon x={64} y={20} w={44} /><path d="M86 31 v6 M81.5 34 a6 6 0 1 0 9 0" className="a-line a-thick" /></Svg>,
  tvAsk: <Svg><Mon x={34} y={22} w={52} lit /><path d="M52 14 q8 -8 16 0 M56 18 q4 -4 8 0" className="a-accline" /><circle cx="60" cy="38" r="5" className="a-acc" /><path d="M60 35.5 v2.5" className="a-white" /></Svg>,
  tvTrust: <Svg><Mon x={34} y={18} w={52} lit /><path d="M60 56 v8 M56 64 h8" className="a-line" /><rect x="55" y="60" width="10" height="5" rx="1" className="a-dim" /></Svg>,
  updOn: <Svg><rect x="38" y="16" width="44" height="40" rx="8" className="a-fill" /><path d="M60 26 v18 M52 37 l8 8 l8 -8" className="a-accline a-thick" /><circle cx="82" cy="18" r="6" className="a-acc" /></Svg>,
  mixOff: <Svg><path d="M34 36 h52" className="a-line a-thick" /><circle cx="66" cy="36" r="4.5" className="a-acc" /></Svg>,
  mixOn: <Svg><path d="M34 22 h52" className="a-line a-thick" /><circle cx="72" cy="22" r="4.5" className="a-acc" /><path d="M34 36 h52" className="a-line a-thick" /><circle cx="48" cy="36" r="4.5" className="a-acc" /><path d="M34 50 h52" className="a-line a-thick" /><circle cx="62" cy="50" r="4.5" className="a-acc" /></Svg>,
  updOff: <Svg><rect x="38" y="16" width="44" height="40" rx="8" className="a-fill" /><path d="M52 36 h16" className="a-line a-thick" /></Svg>,
};

/** Drawings with a Windows taskbar along the bottom, which other systems have cropped off. */
const TASKBAR = ['phone', 'suggestion', 'tray', 'input'];

/** A short looping drawing of a feature in use, with what it lets you do. For features that need showing, not describing. */
export function Demo({ anim, title, points }: { anim: string; title: string; points: string[] }) {
  return (
    <div className="demo">
      <span className={`demo-anim ${PLATFORM === 'linux' && TASKBAR.includes(anim) ? 'notaskbar' : ''}`}><img src={`/anim/${anim}.webp`} alt="" draggable={false} loading="lazy" /></span>
      <span className="demo-text"><b>{title}</b><ul>{points.map(p => <li key={p}>{p}</li>)}</ul><small>Drawn to show how it works. Not a recording.</small></span>
    </div>
  );
}
