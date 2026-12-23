// The page for a linked computer: what it is doing now, and its setup, which can be changed from
// here. Edits are made on a copy and sent together with Save, because the other computer may be
// in use. If someone changed the same thing there meanwhile, the page asks which version to keep.
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { G, Icon, SceneArt, soft, spring, Status } from './bits';
import { Art, Choice } from './Choice';
import { SCENE_GLYPHS, type Display, type Placement, type Scene } from './data';
import { ArtDialog, InScene, ModeRows, PlacementEditor, TintPicker, useRecorder } from './editors';
import { sizedIn } from './live';
import { able, carry, changesOf, draftOf, drawable, keyOf, mark, pictureOf, saved, yieldTo, type Change, type Config, type Draft, type Machine, type PubScene } from './machines';
import { machineGlyph, machineStatus, MoveRow, OtherInputs } from './Menu';
import { keys } from './os';
import { Mixer, soundName, SoundVia, Volume } from './Sound';
import Stage from './Stage';
import Wiring from './Wiring';

type Tab = 'now' | 'scenes' | 'screens' | 'sound' | 'cables' | 'behaviour';
const TABS: { id: Tab; name: string; icon: string; about: string }[] = [
  { id: 'now', name: 'Now', icon: 'E7F4', about: '' },
  { id: 'scenes', name: 'Scenes', icon: 'E9E9', about: 'Which screens each scene uses, and how they are laid out.' },
  { id: 'screens', name: 'Monitors', icon: 'E977', about: 'Names, colours and the settings each screen normally runs with.' },
  { id: 'sound', name: 'Sound', icon: 'E767', about: 'Star the outputs worth having in its tray menu, name them and limit how loud they go.' },
  { id: 'cables', name: 'Cables', icon: 'E8CE', about: '' },
  { id: 'behaviour', name: 'Behaviour', icon: 'E713', about: 'What Glance does by itself on that computer.' },
];
const SYSTEMS: Record<string, string> = { windows: 'Windows', mac: 'macOS', linux: 'Linux' };

interface Props {
  m: Machine;
  say: (t: string) => void;
  onDone: () => void;
  onScene: (id: string) => void;
  onMove: (display: string, code: string) => void;
  onPower: (display: string, on: boolean) => void;
  onSound: (body: { id: string; use?: boolean; volume?: number; muted?: boolean }) => void;
  read: () => Promise<Config>;
  /** Sends the changes. Answers with the parts that clash; none means everything was taken. */
  write: (changes: Change[]) => Promise<string[]>;
}

export default function MachinePage({ m, say, onDone, onScene, onMove, onPower, onSound, read, write }: Props) {
  const [tab, setTab] = useState<Tab>((new URLSearchParams(location.search).get('mtab') as Tab) || 'now');
  const [base, setBase] = useState<Config | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [why, setWhy] = useState(''); // why the setup could not be read
  const [clashes, setClashes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [again, setAgain] = useState<string | null>(null); // the scene in use there, when its saved layout is newer than its screens
  const canEdit = able(m, 'config');

  const now = useRef({ base, draft, clashes });
  now.current = { base, draft, clashes };
  /** Take in a fresh copy of the setup, with any edits made here carried over to it. */
  const take = (fresh: Config) => {
    const { base: b, draft: d, clashes: old } = now.current;
    if (!b || !d) { setBase(fresh); setDraft(draftOf(fresh)); return; }
    const r = carry(b, d, fresh);
    setBase(fresh); setDraft(r.draft);
    // A clash nobody has settled stays, for as long as the edit does.
    const edited = changesOf(fresh, r.draft).map(keyOf);
    setClashes([...new Set([...old.filter(k => edited.includes(k)), ...r.clashes])]);
  };
  const load = () => read().then(c => { setWhy(''); take(c); }).catch(e => setWhy(String(e)));
  // The other computer says when its setup changes, so this copy is never old for long.
  const rev = m.state.rev;
  const busy = useRef(false); // a save reads the setup again by itself when it is done
  useEffect(() => { if (canEdit && m.ok && !busy.current && (!now.current.base || now.current.base.rev !== rev)) load(); }, [canEdit, m.ok, rev]); // eslint-disable-line

  const changes = base && draft ? changesOf(base, draft) : [];
  const save = async () => {
    if (!draft || !base) return;
    setSaving(true);
    busy.current = true;
    const sent = draft;
    const live = m.state.scenes.find(s => s.active)?.id;
    const moved = changes.some(c => c.what === 'scene' && c.id === live && c.value && mark((c.value as PubScene).layout) !== mark(base.scenes.find(s => s.value.id === live)?.value.layout));
    try {
      const clash = await write(changes);
      const fresh = await read();
      if (clash.length) { take(fresh); setClashes(clash); }
      else {
        say(`Saved to ${m.name}`);
        setAgain(moved ? live! : null);
        setBase(fresh); setDraft(saved(sent, now.current.draft!, fresh)); setClashes([]);
      }
    } catch (e) { say(`${m.name}: ${String(e)}`); }
    busy.current = false;
    setSaving(false);
  };
  const nameOf = (key: string) => {
    const [what, id] = [key.split(':')[0], key.slice(key.indexOf(':') + 1)];
    if (what === 'scene') return draft?.scenes.find(s => s.id === id)?.name ?? base?.scenes.find(s => s.value.id === id)?.value.name ?? 'A deleted scene';
    if (what === 'display') return draft?.displays.find(d => d.id === id)?.name ?? 'A monitor';
    return { sound: 'The sound settings', wiring: 'The cable plan', settings: 'Behaviour' }[what] ?? 'Something';
  };

  // Its screens and scenes in the shape the drawing and editing code takes.
  const displays: Display[] = base && draft ? base.screens.map(s => {
    const d = draft.displays.find(x => x.id === s.id), st = m.state.displays.find(x => x.id === s.id);
    return { ...s, name: d?.name ?? s.model, tint: d?.tint ?? '#c0c0c0', defaults: d?.defaults ?? undefined, netPower: d?.netPower ?? undefined, presence: st?.presence ?? 'off', input: st?.input, inUse: !!st?.using, asleep: st?.asleep } as Display;
  }) : [];
  const full = (s: PubScene): Scene => ({ icon: '', colour: '', ...s, art: drawable(s.art ?? undefined), hotkey: s.hotkey ?? undefined, audio: s.audio ?? undefined, layout: Object.fromEntries(displays.map(d => [d.id, s.layout[d.id] ?? { x: 0, y: 0, on: false }])) as Record<string, Placement> });
  const edit = (d: Partial<Draft>) => setDraft(x => x && { ...x, ...d });
  const about = TABS.find(t => t.id === tab)!;

  const settle = clashes.length > 0 && (
    <div className="machnote ask">
      <Icon g="E7BA" size={16} />
      <span><b>{clashes.map(nameOf).join(', ')} {clashes.length === 1 && !/s$/.test(nameOf(clashes[0]) + (clashes[0] === 'sound' ? 's' : '')) ? 'was' : 'were'} also changed on {m.name}</b><small>Your version and the one there are different. Choose which to keep.</small></span>
      <button className="btn" onClick={() => { if (base && draft) setDraft(yieldTo(base, draft, clashes)); setClashes([]); }}>Use theirs</button>
      <button className="btn" onClick={() => setClashes([])}>Keep mine</button>
    </div>
  );

  return (
    <div className="prefs machine">
      <nav className="prefs-nav" aria-label={`${m.name} sections`}>
        <div className="machtitle"><span className="machicon"><Icon g={machineGlyph(m)} size={16} /></span><span><h1>{m.name}</h1><small><i className={`dot ${m.ok ? 'ok' : ''}`} />{m.ok ? 'Online' : m.ok === false ? 'Offline' : 'Asking'}</small></span></div>
        {TABS.map(t => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id}>
            {tab === t.id && <motion.span layoutId="mach-bg" className="prefs-bg" transition={spring} />}
            <Icon g={t.icon} size={16} /><span>{t.name}</span>
          </button>
        ))}
        <span className="grow" />
        <button className="primary" onClick={() => (changes.length ? setLeaving(true) : onDone())}>Done</button>
      </nav>
      <div className="machmain">
        <motion.section key={tab} className={`prefs-body ${canEdit && base && (tab === 'scenes' || tab === 'cables') ? 'wide' : ''} ${canEdit && base && tab === 'cables' ? 'plan' : ''}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={soft}>
          {tab === 'now' ? <Now {...{ m, onScene, onMove, onPower, onSound }} />
          : !canEdit || !base || !draft ? <>
            <header className="prefs-head"><span className="prefs-icon"><Icon g={about.icon} size={26} /></span><div><h2>{about.name}</h2>{about.about && <p>{about.about}</p>}</div></header>
            {m.ok && !canEdit
              ? <div className="machnote"><Icon g="E895" size={16} /><span><b>Update Glance on {m.name}</b><small>Its version does not let another computer see or change this. Its scenes and monitors still work from the Now page.</small></span></div>
              : <div className="machnote"><Icon g={m.ok && !why ? 'E895' : 'E7BA'} size={16} /><span><b>{m.ok ? why || 'Reading its setup' : `${m.name} is not answering`}</b>{!m.ok && <small>Its setup can be changed when it is on, with Glance open.</small>}</span>{m.ok && why && <button className="btn" onClick={load}>Try again</button>}</div>}
          </> : <>
            {tab !== 'cables' && <header className="prefs-head"><span className="prefs-icon"><Icon g={about.icon} size={26} /></span><div><h2>{about.name}</h2><p>{about.about}</p></div></header>}
            {tab === 'scenes' && <Scenes {...{ m, base, draft, displays, full, edit }} />}
            {tab === 'screens' && <Screens {...{ m, draft, displays, edit }} />}
            {tab === 'sound' && <SoundVia.Provider value={onSound}>
              <Mixer sounds={base.outputs.map(o => ({ ...o, ...m.state.sounds?.find(x => x.id === o.id), name: o.name, cap: draft.sound.prefs[o.id]?.cap }))} favs={draft.sound.favs} prefs={draft.sound.prefs}
                onFav={id => edit({ sound: { ...draft.sound, favs: draft.sound.favs.includes(id) ? draft.sound.favs.filter(x => x !== id) : [...draft.sound.favs, id] } })}
                onUse={o => onSound({ id: o.id, use: true })} onPref={(id, p) => edit({ sound: { ...draft.sound, prefs: { ...draft.sound.prefs, [id]: p } } })} onDone={() => {}} />
              <p className="note">Volume and which output is in use change on {m.name} at once. Stars, names and limits wait for Save.</p>
            </SoundVia.Provider>}
            {tab === 'cables' && <Wiring wiring={draft.wiring} displays={displays} scenes={draft.scenes.map(full)} onChange={wiring => edit({ wiring })} first={false} owner={m.name} />}
            {tab === 'behaviour' && <Behaviour {...{ m, draft, edit }} />}
          </>}
        </motion.section>
        {(settle || changes.length > 0 || again) && <motion.div className="machbar" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={soft}>
          {settle || (leaving && changes.length > 0 ? <div className="machnote ask"><span><b>Leave without saving?</b><small>Your changes have not been sent to {m.name}.</small></span><button className="btn" onClick={() => setLeaving(false)}>Stay</button><button className="btn" onClick={onDone}>Leave</button></div>
          : changes.length > 0 ? <div className="machnote ask"><span><b>{changes.length === 1 ? '1 change' : `${changes.length} changes`} not on {m.name} yet</b><small>{[...new Set(changes.map(c => nameOf(keyOf(c))))].slice(0, 4).join(', ')}{!m.ok && `. ${m.name} is not answering`}</small></span><button className="btn" disabled={saving} onClick={() => { setDraft(draftOf(base!)); }}>Discard</button><button className="primary" disabled={saving || !m.ok} onClick={save}>{saving ? 'Saving' : `Save to ${m.name}`}</button></div>
          : <div className="machnote ask"><span><b>Saved. Its screens still have the old layout</b><small>{m.state.scenes.find(s => s.id === again)?.name} is in use there. Start it again to use the new one.</small></span><button className="btn" onClick={() => setAgain(null)}>Later</button><button className="primary" onClick={() => { onScene(again!); setAgain(null); }}>Start it again</button></div>)}
        </motion.div>}
      </div>
    </div>
  );
}

// ---- what it is doing now ------------------------------------------------------
function Now({ m, onScene, onMove, onPower, onSound }: Pick<Props, 'm' | 'onScene' | 'onMove' | 'onPower' | 'onSound'>) {
  const st = m.state;
  const rest = st.displays.filter(d => !m.shared.some(s => s.id === d.id));
  const old = !st.can;
  const quiet = (id: string) => m.others.filter(o => o.id === id).map(o => <OtherInputs key={o.id} o={{ ...o, alone: false }} disabled={!m.ok} onMove={code => onMove(id, code)} />);
  return <>
    <header className="prefs-head"><span className="prefs-icon"><Icon g={machineGlyph(m)} size={26} /></span><div><h2>{machineStatus(m)}</h2>
      <p>{m.ok ? 'Online' : m.ok === false ? (st.scenes.length ? 'This is how it was when it last answered' : 'Check that it is on, with Glance open and phone control on') : 'Asking what it is doing'}{st.scenes.length > 0 && ` · Glance ${st.version ?? '0.2.3 or older'}`}{st.os ? ` · ${SYSTEMS[st.os] ?? st.os}` : ''}</p></div></header>
    {m.ok && old && <div className="machnote"><Icon g="E895" size={16} /><span><b>Update Glance on {m.name}</b><small>Then its sound shows here, and you can change its setup from this page. Scenes and monitors work already.</small></span></div>}
    <h4>Scenes</h4>
    <div className="machscenes">
      {st.scenes.map(s => {
        const pic = pictureOf(s, st.displays);
        return (
          <button key={s.id} className={s.active ? 'on' : ''} disabled={!m.ok} onClick={() => { if (!s.active) onScene(s.id); }} title={s.active ? 'In use now' : `Switch ${m.name} to ${s.name}`}>
            <span className="machart">{pic ? <SceneArt scene={pic.scene} displays={pic.displays} width={150} height={76} fill /> : <Icon g={G.tv} size={22} />}</span>
            <span className="machname"><b>{s.name}</b>{s.active ? <small><i className="dot ok" />In use</small> : s.hotkey && <small>{keys(s.hotkey, st.os)}</small>}</span>
          </button>
        );
      })}
      {!st.scenes.length && <p className="note">{m.ok ? 'No scenes yet.' : 'Its scenes show here once it answers.'}</p>}
    </div>
    <h4>Monitors</h4>
    <div className="machlist">
      {m.shared.map(s => <div key={s.id}><MoveRow s={s} disabled={!m.ok} onMove={code => onMove(s.id, code)} />{quiet(s.id)}</div>)}
      {rest.map(d => (
        <div key={d.id}><div className={`moverow ${d.presence === 'here' ? 'here' : 'off'}`} style={{ ['--tint' as string]: d.tint ?? '#c0c0c0' }}>
          <span className="movemon" aria-hidden>{d.presence !== 'here' && <Icon g={d.presence === 'off' ? G.power : G.swap} size={11} />}</span>
          <span className="movetext"><b>{d.name}</b><small>{d.presence !== 'here' ? 'Not connected' : d.asleep ? 'Switched off' : d.using ? 'In use' : 'Connected, not in use'}</small></span>
          {d.power && <span className="movebtns"><button className="movebtn" disabled={!m.ok} onClick={() => onPower(d.id, !!d.asleep || d.presence === 'off')}><span>{d.asleep || d.presence === 'off' ? 'Turn on' : 'Turn off'}</span></button></span>}
        </div>{quiet(d.id)}</div>
      ))}
      {!st.displays.length && <p className="note">Nothing to show yet.</p>}
    </div>
    {able(m, 'sound') && <>
      <h4>Sound</h4>
      <SoundVia.Provider value={onSound}>
        <div className="machlist">
          {st.sounds?.map(s => (
            <div key={s.id} className={`machsound ${s.default ? 'on' : ''}`}>
              <button className="ghost" role="radio" aria-checked={s.default} disabled={!m.ok} onClick={() => { if (!s.default) onSound({ id: s.id, use: true }); }}><i className={`radio ${s.default ? 'on' : ''}`} /><b>{soundName(s.name)[0]}</b></button>
              <Volume out={{ ...s, volume: s.volume ?? null, cap: s.cap ?? undefined }} />
            </div>
          ))}
        </div>
      </SoundVia.Provider>
    </>}
  </>;
}

// ---- its scenes ----------------------------------------------------------------
type Editing = { m: Machine; draft: Draft; displays: Display[]; edit: (d: Partial<Draft>) => void };
function Scenes({ m, base, draft, displays, full, edit }: Editing & { base: Config; full: (s: PubScene) => Scene }) {
  const [open, setOpen] = useState(m.state.scenes.find(s => s.active)?.id ?? draft.scenes[0]?.id);
  const [selected, setSelected] = useState<string | null>(null);
  const [art, setArt] = useState(false);
  const [recording, setRecording] = useState(false);
  const [sure, setSure] = useState(false);
  const raw = draft.scenes.find(s => s.id === open) ?? draft.scenes[0];
  const patch = (p: Partial<PubScene>) => edit({ scenes: draft.scenes.map(s => (s.id === raw.id ? { ...s, ...p } : s)) });
  useRecorder(recording, hotkey => patch({ hotkey }), () => setRecording(false), m.state.os);
  if (!raw) return null;
  const scene = full(raw);
  const drawn = displays.map(d => ({ ...d, ...sizedIn(scene.layout[d.id], d) }));
  const display = displays.find(d => d.id === selected);
  const add = () => {
    const id = `s-${Date.now()}`;
    const names = draft.scenes.map(s => s.name);
    let name = `${raw.name} copy`;
    for (let n = 2; names.includes(name); n++) name = `${raw.name} copy ${n}`;
    edit({ scenes: [...draft.scenes, { ...raw, id, name, hotkey: undefined, art: { kind: 'icon', glyph: SCENE_GLYPHS[0] } }] });
    setOpen(id); setSelected(null);
  };
  return <>
    <div className="machstrip" role="tablist" aria-label="Scenes">
      {draft.scenes.map(s => { const f = full(s); return (
        <button key={s.id} role="tab" aria-selected={s.id === raw.id} className={s.id === raw.id ? 'on' : ''} onClick={() => { setOpen(s.id); setSelected(null); setSure(false); }}>
          <SceneArt scene={f} displays={displays} width={56} height={30} /><span><b>{s.name}</b>{m.state.scenes.find(x => x.id === s.id)?.active && <small><i className="dot ok" />In use</small>}</span>
        </button>
      ); })}
      <button className="add" onClick={add} title={`A new scene that starts as a copy of ${raw.name}`}><Icon g={G.add} size={12} /> New scene from this one</button>
    </div>
    <div className="machedit">
      <div className="machstage"><Stage scene={scene} displays={drawn} selected={selected} flash={false} identify={null} onSelect={setSelected} onLayout={layout => patch({ layout })} /></div>
      <aside className="insp">
        {display ? <>
          <div className="machsel"><i className={`ico ${display.kind}`} style={{ borderColor: display.tint, background: display.tint + '40' }} /><span><b>{display.name}</b><small><Status d={display} /></small></span><button className="ghost" onClick={() => setSelected(null)} aria-label="Back to the scene" title="Back to the scene"><Icon g={G.close} size={11} /></button></div>
          <h4>In {scene.name}</h4>
          <InScene scene={scene} displays={displays} display={display} onLayout={layout => patch({ layout })} />
          <PlacementEditor scene={scene} displays={displays} display={display} onLayout={layout => patch({ layout })} />
        </> : <>
          <label className="namefield"><small>Scene name</small><input value={raw.name} maxLength={60} onChange={e => patch({ name: e.target.value })} aria-label="Scene name" /></label>
          <p className="note">Click a display on the map to change what it does in this scene.</p>
          <div className="row"><span>Picture or icon</span><button className="btn" onClick={() => setArt(true)}>Change</button></div>
          <div className="row"><span>Shortcut</span><button className={`btn keys ${recording ? 'rec' : ''}`} onClick={() => setRecording(r => !r)}>{recording ? 'Press keys…' : raw.hotkey ? keys(raw.hotkey, m.state.os) : 'Set'}</button></div>
          <label className="row stack"><span>Play sound through</span><select className="widesel" value={raw.audio?.id ?? ''} onChange={e => { const o = base.outputs.find(x => x.id === e.target.value); patch({ audio: o ? { id: o.id, name: o.name } : undefined }); }}>
            <option value="">Leave as it is</option>
            {raw.audio && !base.outputs.some(o => o.id === raw.audio!.id) && <option value={raw.audio.id}>{raw.audio.name} (not available now)</option>}
            {base.outputs.map(o => <option key={o.id} value={o.id}>{draft.sound.prefs[o.id]?.name?.trim() || o.name}</option>)}
          </select></label>
          {draft.scenes.length > 1 && (sure
            ? <div className="sureask"><p>Delete {raw.name}? It goes when you save.</p><div className="pair"><button className="btn" onClick={() => setSure(false)}>Cancel</button><button className="btn danger" onClick={() => { setSure(false); edit({ scenes: draft.scenes.filter(s => s.id !== raw.id) }); }}>Delete</button></div></div>
            : <button className="btn danger" onClick={() => setSure(true)}>Delete this scene</button>)}
        </>}
      </aside>
    </div>
    {art && <ArtDialog scene={scene} displays={displays} owner={m.name} where={`In the lists on ${m.name}.`} onArt={a => patch({ art: a })} onClose={() => setArt(false)} />}
  </>;
}

// ---- its screens ---------------------------------------------------------------
function Screens({ m, draft, displays, edit }: Editing) {
  const [open, setOpen] = useState(displays[0]?.id);
  const d = displays.find(x => x.id === open) ?? displays[0];
  if (!d) return <p className="note">{m.name} has not seen any screens yet.</p>;
  const mine = draft.displays.find(x => x.id === d.id)!;
  const patch = (p: Partial<typeof mine>) => edit({ displays: draft.displays.map(x => (x.id === d.id ? { ...x, ...p } : x)) });
  return <>
    <div className="prefs-screens">
      {displays.map(x => (
        <button key={x.id} className={`pscreen ${x.presence} ${x.id === d.id ? 'sel' : ''}`} style={{ ['--tint' as string]: x.tint }} onClick={() => setOpen(x.id)} aria-pressed={x.id === d.id}>
          <i className={`ico ${x.kind}`} style={{ borderColor: x.tint, background: x.tint + '40' }} /><span><b>{x.name}</b><small><Status d={x} /></small></span>
        </button>
      ))}
    </div>
    <div className="insp machscreen">
      <label className="namefield"><small>Name</small><input value={mine.name} maxLength={60} onChange={e => patch({ name: e.target.value })} aria-label="Display name" /><small>{d.model} · {d.connector}</small></label>
      <h4>Colour</h4>
      <TintPicker value={d.tint} onChange={tint => patch({ tint })} />
      <h4>Usual settings</h4>
      <p className="note">What scenes use for this screen unless they say otherwise. It takes effect the next time a scene starts.</p>
      <ModeRows value={mine.defaults ?? {}} display={d} onChange={c => { const next = { ...mine.defaults, ...c }; patch({ defaults: Object.values(next).some(v => v != null) ? next : undefined }); }} />
      {d.kind === 'tv' && <Choice name="mtv" icon="E7E8" title="When a scene uses this TV" value={mine.netPower ?? 'none'} onChange={v => patch({ netPower: v === 'none' ? undefined : v })} options={[
        { id: 'none', title: "I'll use the remote", text: 'Glance never switches the TV', art: Art.tvNone },
        { id: 'on', title: 'Offer to switch it on', text: 'When a scene needs the TV and it is off', art: Art.tvOn },
        { id: 'both', title: 'On and off', text: 'Also off, when you move to a scene without it', art: Art.tvBoth },
      ]} />}
    </div>
  </>;
}

// ---- what it does by itself ------------------------------------------------------
function Behaviour({ m, draft, edit }: Pick<Editing, 'm' | 'draft' | 'edit'>) {
  const s = draft.settings;
  const set = (p: Partial<typeof s>) => edit({ settings: { ...s, ...p } });
  const system = SYSTEMS[m.state.os ?? ''] ?? 'The system';
  return <>
    <Choice name="mhold" icon="E72E" title="When a screen turns on or is plugged in" value={s.guard ? 'on' : 'off'} onChange={v => set({ guard: v === 'on' })} options={[
      { id: 'off', title: `${system} adds it`, text: 'The new screen joins the desktop at once', art: Art.holdOff },
      { id: 'on', title: 'Hold the layout', text: 'Glance puts the scene back and asks what to do with the new screen', art: Art.holdOn },
    ]} />
    <Choice name="mtvs" icon="E7F4" title="How Glance knows a TV is off" value={s.askTvs ? 'on' : 'off'} onChange={v => set({ askTvs: v === 'on' })} options={[
      { id: 'on', title: 'Ask the TV', text: 'Over the network, so a TV in standby shows as switched off', art: Art.tvAsk },
      { id: 'off', title: 'Go by the cable', text: 'A TV in standby keeps looking connected', art: Art.tvTrust },
    ]} />
    <Choice name="mupd" icon="E895" title="New versions" value={s.checkUpdates ? 'on' : 'off'} onChange={v => set({ checkUpdates: v === 'on' })} options={[
      { id: 'on', title: 'Tell me', text: `Glance asks GitHub once a day and shows a new version on ${m.name}`, art: Art.updOn },
      { id: 'off', title: "Don't check", text: 'Glance never contacts GitHub', art: Art.updOff },
    ]} />
    <p className="note">Starting with the computer, light or dark, phone control and pairing a TV can only be changed on {m.name} itself.</p>
  </>;
}
