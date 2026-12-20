// Sound outputs: switch between them, set how loud each is, and mark the few you care about.
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon, spring } from './bits';
import { invoke } from './live';

export interface SoundOut { id: string; name: string; default: boolean; volume?: number | null; muted?: boolean }

/** "Speakers (Realtek(R) Audio)" reads better as "Speakers" with the rest underneath. */
export function soundName(name: string): [string, string] {
  const m = name.match(/^(.*?)\s*\((.*)\)\s*$/);
  return m ? [m[1], m[2]] : [name, ''];
}

const speaker = (v: number, muted?: boolean) => (muted || v === 0 ? 'E74F' : v < 0.34 ? 'E993' : v < 0.67 ? 'E994' : 'E995');

/**
 * One device's volume. It moves at once under the pointer and tells the system a little later,
 * so dragging stays smooth. `onDone` runs when the drag ends, to read the real value back.
 */
export function Volume({ out, onDone, compact }: { out: SoundOut; onDone?: () => void; compact?: boolean }) {
  const [v, setV] = useState(out.volume ?? 0);
  const [muted, setMuted] = useState(!!out.muted);
  const dragging = useRef(false);
  const timer = useRef<number>();
  useEffect(() => { if (!dragging.current) { setV(out.volume ?? 0); setMuted(!!out.muted); } }, [out.volume, out.muted]);

  if (out.volume == null) return compact ? null : <small className="novol">This device has no volume Glance can set</small>;
  const push = (n: number) => {
    setV(n);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => invoke('set_volume', { id: out.id, volume: n }).catch(() => {}), 30);
  };
  const mute = () => { const m = !muted; setMuted(m); invoke('set_muted', { id: out.id, muted: m }).catch(() => {}).then(() => onDone?.()); };
  const pct = Math.round(v * 100);
  return (
    <div className={`vol ${muted ? 'muted' : ''} ${compact ? 'compact' : ''}`}>
      <motion.button className="volbtn" whileTap={{ scale: 0.86 }} onClick={mute} title={muted ? 'Unmute' : 'Mute'} aria-label={muted ? `Unmute ${out.name}` : `Mute ${out.name}`} aria-pressed={muted}>
        <Icon g={speaker(v, muted)} size={15} />
      </motion.button>
      <input
        type="range" min={0} max={100} value={pct} aria-label={`Volume of ${out.name}`} style={{ ['--v' as string]: `${pct}%` }}
        onPointerDown={() => { dragging.current = true; }}
        onPointerUp={() => { dragging.current = false; window.setTimeout(() => onDone?.(), 80); }}
        onChange={e => push(Number(e.target.value) / 100)}
        onWheel={e => push(Math.max(0, Math.min(1, v + (e.deltaY < 0 ? 0.02 : -0.02))))}
      />
      <output>{pct}</output>
    </div>
  );
}

interface MixerProps {
  sounds: SoundOut[];
  favs: string[];
  /** Show only favourites (the sidebar and tray) or every output (settings). */
  only?: boolean;
  onFav: (id: string) => void;
  onUse: (out: SoundOut) => void;
  onDone: () => void;
}

/** Every output, favourites first, each with a star, a switch-to button and a volume slider. */
export function Mixer({ sounds, favs, only, onFav, onUse, onDone }: MixerProps) {
  const list = sounds.filter(s => !only || favs.includes(s.id)).sort((a, b) => Number(favs.includes(b.id)) - Number(favs.includes(a.id)));
  return (
    <div className={`mixer ${only ? 'only' : ''}`}>
      {list.map(s => {
        const [main, rest] = soundName(s.name);
        const fav = favs.includes(s.id);
        return (
          <motion.div layout="position" key={s.id} className={`mix ${s.default ? 'on' : ''}`} transition={spring}>
            <div className="mixtop">
              <button className="mixuse" onClick={() => !s.default && onUse(s)} title={s.default ? 'Sound is playing through this' : `Play sound through ${main}`}>
                <span className="mixdot">{s.default && <motion.i layoutId={only ? 'mixdot-side' : 'mixdot-all'} transition={spring} />}</span>
                <span className="mixname"><b>{main}</b>{rest && <small>{rest}</small>}</span>
              </button>
              {!only && (
                <motion.button className={`star ${fav ? 'on' : ''}`} whileTap={{ scale: 0.8, rotate: -18 }} onClick={() => onFav(s.id)} title={fav ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={fav} aria-label={`Favourite ${main}`}>
                  <Icon g={fav ? 'E735' : 'E734'} size={15} />
                </motion.button>
              )}
            </div>
            <Volume out={s} onDone={onDone} />
          </motion.div>
        );
      })}
    </div>
  );
}
