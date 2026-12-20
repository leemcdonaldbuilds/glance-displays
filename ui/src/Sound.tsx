// Sound outputs: switch between them, set how loud each is, and mark the few you care about.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, spring } from './bits';
import { invoke } from './live';

export interface SoundOut { id: string; name: string; default: boolean; volume?: number | null; muted?: boolean; /** Loudest it may go, 0 to 1. */ cap?: number }
/** What the user has said about an output: their own name for it, and how loud it may go. */
export interface SoundPref { name?: string; cap?: number }
export type SoundPrefs = Record<string, SoundPref>;

/** "Speakers (Realtek(R) Audio)" reads better as "Speakers" with the rest underneath. */
export function soundName(name: string): [string, string] {
  const m = name.match(/^(.*?)\s*\((.*)\)\s*$/);
  return m ? [m[1], m[2]] : [name, ''];
}
/** The name to show: the user's own if they gave one. */
export const niceName = (s: SoundOut, prefs?: SoundPrefs) => prefs?.[s.id]?.name?.trim() || soundName(s.name)[0];

const speaker = (v: number, muted?: boolean) => (muted || v === 0 ? 'E74F' : v < 0.34 ? 'E993' : v < 0.67 ? 'E994' : 'E995');

/**
 * One device's volume. It moves at once under the pointer and tells the system a little later,
 * so dragging stays smooth. `onDone` runs when the drag ends, to read the real value back.
 * With a cap, the slider stops there and the rest of the track is drawn as out of reach.
 */
export function Volume({ out, onDone, compact, label }: { out: SoundOut; onDone?: () => void; compact?: boolean; label?: string }) {
  const cap = out.cap && out.cap < 1 ? out.cap : 1;
  const [v, setV] = useState(Math.min(out.volume ?? 0, cap));
  const [muted, setMuted] = useState(!!out.muted);
  const [bump, setBump] = useState(0);
  const dragging = useRef(false);
  const timer = useRef<number>();
  useEffect(() => { if (!dragging.current) { setV(Math.min(out.volume ?? 0, cap)); setMuted(!!out.muted); } }, [out.volume, out.muted, cap]);

  if (out.volume == null) return compact ? null : <small className="novol">This device has no volume Glance can set</small>;
  const push = (want: number) => {
    const n = Math.max(0, Math.min(cap, want));
    if (want > cap + 0.004) setBump(b => b + 1); // tried to go past the limit: the marker gives a little shake
    setV(n);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => invoke('set_volume', { id: out.id, volume: n }).catch(() => {}), 30);
  };
  const mute = () => { const m = !muted; setMuted(m); invoke('set_muted', { id: out.id, muted: m }).catch(() => {}).then(() => onDone?.()); };
  const pct = Math.round(v * 100);
  const capPct = Math.round(cap * 100);
  const name = label ?? out.name;
  return (
    <div className={`vol ${muted ? 'muted' : ''} ${compact ? 'compact' : ''} ${cap < 1 ? 'capped' : ''}`}>
      <motion.button className="volbtn" whileTap={{ scale: 0.86 }} onClick={mute} title={muted ? 'Unmute' : 'Mute'} aria-label={muted ? `Unmute ${name}` : `Mute ${name}`} aria-pressed={muted}>
        <Icon g={speaker(v, muted)} size={15} />
      </motion.button>
      <span className="voltrack">
        <input
          type="range" min={0} max={100} value={pct} aria-label={`Volume of ${name}`} style={{ ['--v' as string]: `${pct}%`, ['--cap' as string]: `${capPct}%` }}
          onPointerDown={() => { dragging.current = true; }}
          onPointerUp={() => { dragging.current = false; window.setTimeout(() => onDone?.(), 80); }}
          onChange={e => push(Number(e.target.value) / 100)}
          onWheel={e => push(v + (e.deltaY < 0 ? 0.02 : -0.02))}
        />
        {cap < 1 && <i key={bump} className={`capmark ${bump ? 'bump' : ''}`} style={{ left: `calc(7px + (100% - 14px) * ${cap})` }} title={`Limited to ${capPct}`} />}
      </span>
      <output>{pct}</output>
    </div>
  );
}

interface MixerProps {
  sounds: SoundOut[];
  favs: string[];
  prefs: SoundPrefs;
  /** Show only favourites (the sidebar) or every output (settings). */
  only?: boolean;
  onFav: (id: string) => void;
  onUse: (out: SoundOut) => void;
  onPref?: (id: string, p: SoundPref) => void;
  onDone: () => void;
}

/** One output: its name, a star, switch-to, volume, and in settings a place to rename and limit it. */
function Row({ s, fav, only, prefs, onFav, onUse, onPref, onDone }: { s: SoundOut; fav: boolean } & Omit<MixerProps, 'sounds' | 'favs'>) {
  const [edit, setEdit] = useState(false);
  const [, rest] = soundName(s.name);
  const pref = prefs[s.id] ?? {};
  const shown = niceName(s, prefs);
  const renamed = !!pref.name?.trim();
  const cap = pref.cap && pref.cap < 1 ? pref.cap : 1;
  return (
    <motion.div layout="position" className={`mix ${s.default ? 'on' : ''}`} transition={spring}>
      <div className="mixtop">
        <button className="mixuse" onClick={() => !s.default && onUse(s)} title={s.default ? 'Sound is playing through this' : `Play sound through ${shown}`}>
          <span className="mixdot">{s.default && <motion.i layoutId={only ? 'mixdot-side' : 'mixdot-all'} transition={spring} />}</span>
          <span className="mixname"><b>{shown}</b><small>{renamed ? soundName(s.name)[0] + (rest ? `, ${rest}` : '') : rest}</small></span>
        </button>
        {cap < 1 && <span className="capchip" title="The loudest this output can go">Max {Math.round(cap * 100)}</span>}
        {!only && onPref && (
          <motion.button className={`star edit ${edit ? 'open' : ''}`} whileTap={{ scale: 0.86 }} onClick={() => setEdit(!edit)} title="Rename, or limit how loud it goes" aria-expanded={edit} aria-label={`Rename or limit ${shown}`}>
            <Icon g="E70F" size={14} />
          </motion.button>
        )}
        {!only && (
          <motion.button className={`star ${fav ? 'on' : ''}`} whileTap={{ scale: 0.8, rotate: -18 }} onClick={() => onFav(s.id)} title={fav ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={fav} aria-label={`Favourite ${shown}`}>
            <Icon g={fav ? 'E735' : 'E734'} size={15} />
          </motion.button>
        )}
      </div>
      <Volume out={{ ...s, cap }} onDone={onDone} label={shown} />
      <AnimatePresence initial={false}>
        {edit && onPref && (
          <motion.div className="mixedit" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }}>
            <label><span>Your name for it</span><input value={pref.name ?? ''} placeholder={soundName(s.name)[0]} onChange={e => onPref(s.id, { ...pref, name: e.target.value })} aria-label={`Your name for ${s.name}`} /></label>
            <label><span>Loudest it can go</span>
              <span className="caprow">
                <input type="range" min={10} max={100} step={5} value={Math.round(cap * 100)} style={{ ['--v' as string]: `${((cap * 100 - 10) / 90) * 100}%` }} onChange={e => { const n = Number(e.target.value) / 100; onPref(s.id, { ...pref, cap: n >= 1 ? undefined : n }); }} aria-label={`Loudest ${shown} can go`} />
                <output>{cap < 1 ? Math.round(cap * 100) : 'No limit'}</output>
              </span>
            </label>
            <small>{cap < 1 ? `The slider stops at ${Math.round(cap * 100)}. If something else turns this output up further, Glance turns it back down within a few seconds.` : 'Drag left to stop this output going above a level you choose. Handy for a TV or headphones.'}</small>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/**
 * Sidebar: just the starred outputs. Settings: starred first, then the rest gathered by the
 * device they belong to, so nine channels of one mixer fold into a single line.
 */
export function Mixer({ sounds, favs, only, ...rest }: MixerProps) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const row = (s: SoundOut) => <Row key={s.id} s={s} fav={favs.includes(s.id)} only={only} {...rest} />;
  const starred = sounds.filter(s => favs.includes(s.id));
  if (only) return <div className="mixer only">{starred.map(row)}</div>;

  const others = sounds.filter(s => !favs.includes(s.id));
  const groups = new Map<string, SoundOut[]>();
  for (const s of others) { const g = soundName(s.name)[1] || 'Other outputs'; groups.set(g, [...(groups.get(g) ?? []), s]); }
  return (
    <div className="mixer">
      {starred.length > 0 && <><div className="mixgroup static"><Icon g="E735" size={13} /><b>Starred</b><small>{starred.length}</small></div>{starred.map(row)}</>}
      {[...groups].map(([name, list]) => {
        // A long group starts folded unless sound is playing through one of them.
        const isOpen = open[name] ?? (list.length <= 2 || list.some(s => s.default));
        return (
          <div key={name} className="mixfold">
            <button className="mixgroup" onClick={() => setOpen({ ...open, [name]: !isOpen })} aria-expanded={isOpen}>
              <motion.span animate={{ rotate: isOpen ? 90 : 0 }} transition={spring} className="chev"><Icon g="E76C" size={11} /></motion.span>
              <b>{name}</b><small>{list.length === 1 ? '1 output' : `${list.length} outputs`}</small>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && <motion.div className="mixlist" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}>{list.map(row)}</motion.div>}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
