import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { DISPLAYS, PRESENCE_LABEL, SCENE_GLYPHS, SCENES, TINTS, type Display, type Presence, type Scene } from './data';
import { Dot, faceStyle, G, Icon, Logo, SceneArt, setUsed, soft, spring, Thumb, Toggle } from './bits';
import Stage from './Stage';
import Onboarding from './Onboarding';

interface Suggestion {
  id: number;
  icon: string;
  title: string;
  body: string;
  actions: { label: string; scene?: string; primary?: boolean }[];
}

type ApplyState = null | { phase: 'applying' | 'confirm'; scene: string; previous: string };

const RESOLUTIONS: Record<string, string[]> = {
  main: ['3440 × 1440', '2560 × 1080', '1920 × 1080'],
  tv: ['3840 × 2160', '1920 × 1080', '1280 × 720'],
};

export default function App() {
  const params = new URLSearchParams(location.search);
  const [view, setView] = useState<'onboarding' | 'main'>(params.get('view') === 'main' ? 'main' : 'onboarding');
  const [displays, setDisplays] = useState<Display[]>(DISPLAYS);
  const [scenes, setScenes] = useState<Scene[]>(SCENES);
  const [active, setActive] = useState('working');
  const [open, setOpen] = useState(params.get('scene') ?? 'working');
  const [selected, setSelected] = useState<string | null>(params.get('display'));
  const [apply, setApply] = useState<ApplyState>(null);
  const [toast, setToast] = useState<Suggestion | null>(null);
  const [tray, setTray] = useState(params.has('tray'));
  const [guard, setGuard] = useState(true);
  const [identify, setIdentify] = useState<string | null>(null);

  const scene = scenes.find(s => s.id === open)!;
  const display = displays.find(d => d.id === selected) ?? null;
  const dirty = useMemo(() => JSON.stringify(scene.layout) !== JSON.stringify(SCENES.find(s => s.id === scene.id)?.layout), [scene]);

  const patchScene = (id: string, p: Partial<Scene>) => setScenes(list => list.map(s => (s.id === id ? { ...s, ...p } : s)));
  const patchDisplay = (id: string, p: Partial<Display>) => setDisplays(list => list.map(d => (d.id === id ? { ...d, ...p } : d)));

  const start = (id: string) => {
    setToast(null);
    setTray(false);
    setOpen(id);
    setApply({ phase: 'applying', scene: id, previous: active });
  };

  useEffect(() => {
    if (!apply) return;
    if (apply.phase === 'applying') {
      const t = setTimeout(() => { setActive(apply.scene); setApply({ ...apply, phase: 'confirm' }); }, 750);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => { setActive(apply.previous); setOpen(apply.previous); setApply(null); }, 10000);
    return () => clearTimeout(t);
  }, [apply]);

  // ---- prototype only: pretend the hardware did something ----
  const present = (list: Display[]) => list.filter(d => d.presence === 'here').map(d => d.id);
  const bestScene = (list: Display[]) => {
    const here = present(list);
    return scenes
      .filter(s => list.every(d => !s.layout[d.id].on || here.includes(d.id)))
      .sort((a, b) => Object.values(b.layout).filter(p => p.on).length - Object.values(a.layout).filter(p => p.on).length)[0];
  };
  const simulate = (id: string, presence: Presence) => {
    const d = displays.find(x => x.id === id)!;
    const next = displays.map(x => (x.id === id ? { ...x, presence } : x));
    setDisplays(next);
    const best = bestScene(next);
    const uses = (s?: Scene) => !!s && s.layout[id].on;
    let s: Suggestion;
    if (id === 'tv' && presence === 'here') {
      s = { id: Date.now(), icon: G.game, title: `${d.name} just turned on`, body: guard ? 'Windows tried to add it to your desktop. Glance kept your layout as it was.' : 'Want to play on it?', actions: [{ label: 'Switch to Gaming', scene: 'gaming', primary: true }, { label: 'Not now' }] };
    } else if (presence === 'here') {
      s = uses(best) && best.id !== active
        ? { id: Date.now(), icon: G.tv, title: `${d.name} is showing this PC again`, body: `${best.name} uses the displays you have right now.`, actions: [{ label: `Switch to ${best.name}`, scene: best.id, primary: true }, { label: 'Not now' }] }
        : { id: Date.now(), icon: G.add, title: `${d.name} is showing this PC again`, body: 'None of your scenes use exactly these displays.', actions: [{ label: 'Make a scene from this', primary: true }, { label: 'Leave it off' }] };
    } else {
      const activeScene = scenes.find(x => x.id === active)!;
      if (!activeScene.layout[id].on) { setToast(null); return; }
      s = { id: Date.now(), icon: presence === 'off' ? G.power : G.swap, title: presence === 'off' ? `${d.name} turned off` : `${d.name} switched to another computer`, body: best ? `${best.name} fits the displays that are left.` : 'No scene fits what is left.', actions: best ? [{ label: `Switch to ${best.name}`, scene: best.id, primary: true }, { label: `Stay on ${activeScene.name}` }] : [{ label: 'OK', primary: true }] };
    }
    setToast(s);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 14000);
    return () => clearTimeout(t);
  }, [toast]);

  const sendInput = (d: Display, machine?: string) => {
    if (machine === 'This PC') patchDisplay(d.id, { presence: 'here' });
    else simulate(d.id, 'away');
  };

  return (
    <div className="backdrop">
      <motion.div className="window" layout transition={soft}>
        <div className="titlebar"><Logo size={16} /><span>Glance</span><span className="grow" /><i><Icon g={G.min} /></i><i><Icon g={G.max} /></i><i className="x"><Icon g={G.close} /></i></div>
        <AnimatePresence mode="wait">
          {view === 'onboarding' ? (
            <motion.div key="onb" className="fill" exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.25 }}>
              <Onboarding displays={displays} scenes={scenes} onDisplays={setDisplays} onDone={() => setView('main')} />
            </motion.div>
          ) : (
            <motion.div key="main" className="fill main" initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} transition={soft}>
              {/* ---------- scenes ---------- */}
              <aside className="side">
                <div className="side-title">Scenes</div>
                <LayoutGroup>
                  {scenes.map(s => (
                    <motion.button key={s.id} className={`scene ${open === s.id ? 'open' : ''}`} style={{ ['--tint' as string]: s.colour }} onClick={() => { setOpen(s.id); setSelected(null); }} whileTap={{ scale: 0.985 }}>
                      {open === s.id && <motion.span layoutId="scene-bg" className="scene-bg" transition={spring} />}
                      <SceneArt scene={s} displays={displays} />
                      <span className="scene-text">
                        <b>{s.name}</b>
                        <small>{Object.values(s.layout).filter(p => p.on).length === 1 ? '1 display' : `${Object.values(s.layout).filter(p => p.on).length} displays`}{s.hotkey ? ` · ${s.hotkey}` : ''}</small>
                      </span>
                      {active === s.id && <motion.span layoutId="live" className="livepill" transition={spring}>Live</motion.span>}
                    </motion.button>
                  ))}
                </LayoutGroup>
                <button className="scene add" onClick={() => {
                  const id = `scene-${Date.now()}`;
                  setScenes([...scenes, { ...scene, id, name: 'New scene', icon: '＋', colour: '#d9a441', hotkey: undefined }]);
                  setOpen(id);
                }}><Icon g={G.add} /> New scene from this one</button>

                <div className="side-title">Right now</div>
                {displays.map(d => (
                  <button key={d.id} className="now" onClick={() => setSelected(d.id)}>
                    <i className="swatch" style={{ background: d.tint }} /><span><b>{d.name}</b><small><Dot presence={d.presence} />{PRESENCE_LABEL[d.presence]}</small></span>
                  </button>
                ))}
                <label className="guard"><span><b>Hold my layout</b><small>Stop Windows adding displays by itself</small></span><Toggle on={guard} onChange={setGuard} label="Hold my layout" /></label>
              </aside>

              {/* ---------- stage ---------- */}
              <section className="centre">
                <header>
                  <input className="title" value={scene.name} onChange={e => patchScene(scene.id, { name: e.target.value })} aria-label="Scene name" />
                  <span className="sub">{active === scene.id ? 'This is what your screens are doing now' : 'Preview. Your screens have not changed yet.'}</span>
                  <span className="grow" />
                  {dirty && <motion.span className="edited" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>Edited</motion.span>}
                  <motion.button className="primary" disabled={!!apply || (active === scene.id && !dirty)} whileTap={{ scale: 0.97 }} onClick={() => start(scene.id)}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={apply?.phase === 'applying' ? 'a' : active === scene.id && !dirty ? 'b' : 'c'} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} transition={{ duration: 0.15 }}>
                        {apply?.phase === 'applying' ? 'Switching…' : active === scene.id && !dirty ? <><Icon g={G.check} /> Live</> : `Switch to ${scene.name}`}
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                </header>
                <Stage scene={scene} displays={displays} selected={selected} identify={identify} flash={apply?.phase === 'applying'} onSelect={setSelected} onLayout={layout => patchScene(scene.id, { layout })} />
                <AnimatePresence>
                  {apply?.phase === 'confirm' && (
                    <motion.div className="confirm" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={spring}>
                      <span><b>Can you see everything?</b> Going back in 10 seconds if you don't answer.</span>
                      <button className="btn" onClick={() => { setActive(apply.previous); setOpen(apply.previous); setApply(null); }}>Go back</button>
                      <button className="primary" onClick={() => setApply(null)}>Keep it</button>
                      <motion.i initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: 10, ease: 'linear' }} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>

              {/* ---------- inspector ---------- */}
              <AnimatePresence mode="wait">
                {display ? (
                  <motion.aside key={display.id} className="insp" style={{ ['--tint' as string]: display.tint }} initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 30, opacity: 0 }} transition={{ duration: 0.18 }}>
                    <div className="insp-head"><i className={`ico big ${display.kind}`} style={{ borderColor: display.tint, background: display.tint + '40' }} /><div><input value={display.name} onChange={e => patchDisplay(display.id, { name: e.target.value })} aria-label="Display name" /><small>{display.model} · {display.connector}</small></div></div>
                    <div className="status"><Dot presence={display.presence} />{PRESENCE_LABEL[display.presence]}<span className="grow" /><button className="btn" onClick={() => { setIdentify(display.id); setTimeout(() => setIdentify(null), 1600); }}>Identify</button></div>
                    <h4>Looks like</h4>
                    <div className="faces">
                      {(['gradient', 'wallpaper', 'screenshot', 'image'] as const).map(f => {
                        const src = f === 'gradient' ? undefined : display.faces?.[f];
                        const label = { gradient: 'Colour', wallpaper: 'Wallpaper', screenshot: 'Screenshot', image: 'Picture' }[f];
                        const pick = () => patchDisplay(display.id, { face: f });
                        if (f === 'image') return (
                          <label key={f} className={(display.face ?? 'gradient') === f ? 'on' : ''}>
                            <span className="swatchface" style={src ? { background: `url("${src}") center / cover` } : undefined}>{!src && <Icon g={G.add} />}</span><small>{label}</small>
                            <input type="file" accept="image/*" hidden onChange={e => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const r = new FileReader();
                              r.onload = () => patchDisplay(display.id, { face: 'image', faces: { ...display.faces, image: String(r.result) } });
                              r.readAsDataURL(file);
                            }} />
                          </label>
                        );
                        return (
                          <button key={f} disabled={f !== 'gradient' && !src} className={(display.face ?? 'gradient') === f ? 'on' : ''} onClick={pick} title={f !== 'gradient' && !src ? 'Available when this display is showing this PC' : undefined}>
                            <span className="swatchface" style={f === 'gradient' ? { background: faceStyle({ ...display, face: 'gradient' })['--face'] } : src ? { background: `url("${src}") center / cover` } : undefined} /><small>{label}</small>
                          </button>
                        );
                      })}
                    </div>
                    <h4>Colour</h4>
                    <div className="swatches" role="radiogroup" aria-label="Display colour">
                      {TINTS.map(c => (
                        <motion.button key={c} role="radio" aria-checked={display.tint === c} aria-label={c} style={{ background: c }} whileTap={{ scale: 0.9 }} onClick={() => patchDisplay(display.id, { tint: c })}>
                          {display.tint === c && <motion.span layoutId="swatch-ring" transition={spring} />}
                        </motion.button>
                      ))}
                    </div>

                    <h4>In {scene.name}</h4>
                    <label className="row"><span>Use this display</span><Toggle on={scene.layout[display.id].on} label="Use this display" onChange={v => { const next = setUsed(scene.layout, displays, display.id, v); if (next) patchScene(scene.id, { layout: next }); }} /></label>
                    <label className="row"><span>Main display</span><Toggle on={!!scene.layout[display.id].primary} label="Main display" onChange={v => {
                      if (!v || !scene.layout[display.id].on) return;
                      const p = scene.layout[display.id];
                      const layout = Object.fromEntries(Object.entries(scene.layout).map(([k, q]) => [k, { ...q, primary: k === display.id, x: q.on ? q.x - p.x : q.x, y: q.on ? q.y - p.y : q.y }]));
                      patchScene(scene.id, { layout });
                    }} /></label>
                    <label className="row"><span>Resolution</span><select defaultValue={`${display.w} × ${display.h}`}>{(RESOLUTIONS[display.id] ?? [`${display.w} × ${display.h}`, '1920 × 1080']).map(r => <option key={r}>{r}</option>)}</select></label>
                    <label className="row"><span>Refresh rate</span><select defaultValue="60 Hz">{(display.kind === 'tv' ? ['120 Hz', '60 Hz'] : ['60 Hz']).map(r => <option key={r}>{r}</option>)}</select></label>

                    <h4>Sharing</h4>
                    {display.share === 'input' && display.inputs ? (
                      <>
                        <p className="note">Glance can press this monitor's input button for you.</p>
                        <div className="inputs">
                          {display.inputs.map(inp => {
                            const here = inp.machine === 'This PC' ? display.presence === 'here' : inp.machine === 'Mac' && display.presence === 'away';
                            return (
                              <motion.button key={inp.code} className={here ? 'on' : ''} whileHover={{ x: 3 }} whileTap={{ scale: 0.97 }} onClick={() => sendInput(display, inp.machine)}>
                                {here && <motion.span layoutId={`inp-${display.id}`} className="optbg" transition={spring} />}
                                <span><b>{inp.label}</b>{inp.machine && <small>{inp.machine}</small>}</span>
                                <em>{here ? 'Showing' : 'Switch'}</em>
                              </motion.button>
                            );
                          })}
                        </div>
                        <label className="row"><span>Bring it to this PC when {scene.name} starts</span><Toggle on={scene.layout[display.id].on} onChange={() => {}} label="Bring to this PC" /></label>
                      </>
                    ) : display.share === 'switchbox' ? (
                      <p className="note">This display goes through a switch box. Glance can't press that button, but it notices when the display comes and goes and suggests a scene.</p>
                    ) : display.kind === 'tv' ? (
                      <p className="note">Only connected to this PC. Glance notices when the TV turns on or off and suggests a scene.</p>
                    ) : <p className="note">Only connected to this PC.</p>}
                  </motion.aside>
                ) : (
                  <motion.aside key="none" className="insp empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <SceneArt scene={scene} displays={displays} width={180} height={80} />
                    <b>{scene.name}</b>
                    <p className="note">Click a display to change its settings, input, colour or name.</p>
                    <h4>Icon</h4>
                    <p className="note">What stands for this scene in the list and the tray menu.</p>
                    <div className="arts">
                      <button className={(scene.art?.kind ?? 'layout') === 'layout' ? 'on' : ''} title="Layout preview" onClick={() => patchScene(scene.id, { art: { kind: 'layout' } })}><Thumb scene={scene} displays={displays} width={40} height={22} /></button>
                      {SCENE_GLYPHS.map(g => (
                        <button key={g} className={scene.art?.kind === 'icon' && scene.art.glyph === g ? 'on' : ''} onClick={() => patchScene(scene.id, { art: { kind: 'icon', glyph: g } })}><Icon g={g} size={18} /></button>
                      ))}
                      {scene.art?.kind === 'image' && <button className="on"><img src={scene.art.src} alt="" /></button>}
                    </div>
                    <label className="btn pickfile">Choose a picture…
                      <input type="file" accept="image/*" hidden onChange={e => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const r = new FileReader();
                        r.onload = () => patchScene(scene.id, { art: { kind: 'image', src: String(r.result) } });
                        r.readAsDataURL(f);
                      }} />
                    </label>
                    <h4>Behaviour</h4>
                    <label className="row"><span>Shortcut</span><kbd>{scene.hotkey ?? 'None'}</kbd></label>
                    <label className="row"><span>Suggest when its displays appear</span><Toggle on onChange={() => {}} label="Suggest" /></label>
                  </motion.aside>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ---------- suggestion pop-up ---------- */}
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} className="toast" initial={{ x: 420, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 420, opacity: 0 }} transition={spring}>
            <div className="toast-head"><Logo size={16} /><span>Glance</span><span className="grow" /><button className="close" onClick={() => setToast(null)} aria-label="Dismiss"><Icon g={G.close} /></button></div>
            <motion.span className="toast-icon" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1, ...soft }}><Icon g={toast.icon} /></motion.span>
            <div className="toast-body">
              <b>{toast.title}</b>
              <p>{toast.body}</p>
              <div className="toast-actions">
                {toast.actions.map(a => (
                  <motion.button key={a.label} className={a.primary ? 'primary' : 'btn'} whileTap={{ scale: 0.97 }} onClick={() => (a.scene ? start(a.scene) : setToast(null))}>{a.label}</motion.button>
                ))}
              </div>
              <button className="link" onClick={() => setToast(null)}>Always do this without asking</button>
            </div>
            <motion.i initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: 14, ease: 'linear' }} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- tray menu ---------- */}
      <AnimatePresence>
        {tray && (
          <motion.div className="tray" initial={{ y: 30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0, scale: 0.96 }} transition={spring}>
            {scenes.map((s, i) => (
              <motion.button key={s.id} className={active === s.id ? 'on' : ''} style={{ ['--tint' as string]: s.colour }} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} whileHover={{ x: 4 }} onClick={() => start(s.id)}>
                <SceneArt scene={s} displays={displays} width={64} height={30} /><b>{s.name}</b>{s.hotkey && <kbd>{s.hotkey}</kbd>}{active === s.id && <em><Icon g={G.check} /></em>}
              </motion.button>
            ))}
            <hr />
            {displays.filter(d => d.share === 'input' && d.presence === 'here').map(d => (
              <button key={d.id} className="plain" onClick={() => { setTray(false); simulate(d.id, 'away'); }}><Icon g={G.swap} /> Send {d.name} to the Mac</button>
            ))}
            <button className="plain" onClick={() => { setTray(false); setView('main'); }}>Open Glance</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- prototype controls ---------- */}
      <div className="proto">
        <b>Prototype controls</b>
        <button onClick={() => simulate('tv', displays.find(d => d.id === 'tv')!.presence === 'here' ? 'off' : 'here')}>TV {displays.find(d => d.id === 'tv')!.presence === 'here' ? 'turns off' : 'turns on'}</button>
        <button onClick={() => simulate('left', displays.find(d => d.id === 'left')!.presence === 'here' ? 'away' : 'here')}>Left monitor {displays.find(d => d.id === 'left')!.presence === 'here' ? 'goes to Mac' : 'comes to this PC'}</button>
        <button onClick={() => simulate('main', displays.find(d => d.id === 'main')!.presence === 'here' ? 'away' : 'here')}>Main monitor {displays.find(d => d.id === 'main')!.presence === 'here' ? 'goes to Mac' : 'comes back'}</button>
        <button onClick={() => setTray(!tray)}>Tray menu</button>
        <button onClick={() => setView(view === 'main' ? 'onboarding' : 'main')}>{view === 'main' ? 'Replay setup' : 'Skip to app'}</button>
      </div>
    </div>
  );
}
