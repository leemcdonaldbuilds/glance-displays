// The wiring screen: which computer is plugged into which socket on which monitor, directly
// or through a switch box or KVM. Drag from the dot on a computer or switch to a socket.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { faceStyle, G, Icon, Status } from './bits';
import { PC, SELF } from './os';
import { portId, type Display, type Machine, type Scene, type Wiring as W } from './data';
import { machineName } from './live';

const KINDS: { kind: Machine['kind']; label: string; glyph: string }[] = [
  { kind: 'mac', label: 'Mac', glyph: 'E7F8' },
  { kind: 'pc', label: 'PC', glyph: 'E977' },
  { kind: 'laptop', label: 'Laptop', glyph: 'E7F8' },
  { kind: 'console', label: 'Console', glyph: 'E7FC' },
  { kind: 'other', label: 'Something else', glyph: 'E950' },
];
const glyphOf = (k: Machine['kind']) => KINDS.find(x => x.kind === k)?.glyph ?? 'E977';

type Pt = [number, number];

interface Props {
  wiring: W;
  displays: Display[];
  onChange: (w: W) => void;
  onDone?: () => void;
  first: boolean;
  /** Go back to the screen that asks for every monitor to be plugged into this PC. */
  onMissing?: () => void;
  /** Set when this is a linked computer's plan: its name, to use in place of "This PC". */
  owner?: string;
  /** Small pictures of what each screen in use is showing, by display id. */
  shots?: Record<string, string>;
  scenes?: Scene[];
  /** Places sound can come out of, with the one in use marked. */
  sounds?: { id: string; name: string; default: boolean }[];
  /** Show the diagram only, for this scene id, with nothing to click. Used by the cables preview. */
  peek?: string;
  /** How much the preview has been shrunk to fit the window. */
  scale?: number;
}

export default function Wiring({ wiring, displays, onChange, onDone, first, onMissing, shots = {}, scenes = [], sounds = [], peek, owner, scale = 1 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [spots, setSpots] = useState<Record<string, { out?: [number, number]; in?: [number, number] }>>({});
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null);
  const [adding, setAdding] = useState(false);
  // '' shows every cable; a scene id shows which cables and which sound device that scene uses.
  const [lens, setLens] = useState(peek ?? '');
  const scene = scenes.find(x => x.id === lens);
  const usedPort = (d: Display) => portId(d.id, d.inputs?.length ? (d.inputs.find(i => wiring.links.some(l => l.to === portId(d.id, i.code) && (l.from === 'self' || wiring.links.some(m => m.from === 'self' && m.to === l.from))))?.code ?? d.input ?? '') : '');
  const livePorts = scene ? displays.filter(d => scene.layout[d.id]?.on).map(usedPort) : [];
  const liveLink = (l: { from: string; to: string }) => !scene || (livePorts.includes(l.to) && (l.from === 'self' || wiring.links.some(m => m.from === 'self' && m.to === l.from))) || (l.from === 'self' && wiring.links.some(m => m.from === l.to && livePorts.includes(m.to)));
  const squash = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
  const soundOf = (d: Display) => sounds.find(x => squash(x.name).startsWith(squash(d.model))) ?? sounds.find(x => squash(x.name).includes(squash(d.model).replace(/^dell /, '')));
  const speakers = sounds.filter(x => !displays.some(d => soundOf(d)?.id === x.id));
  const playing = (id: string) => (scene ? scene.audio?.id === id : sounds.find(x => x.default)?.id === id);

  // Where every dot is, so the cables can be drawn between them.
  // Boxes can be dragged to wherever keeps the cables clear. Where each was left is saved with the wiring.
  const [moving, setMoving] = useState<{ id: string; x: number; y: number; sx: number; sy: number; ox: number; oy: number; lo: [number, number]; hi: [number, number] } | null>(null);
  const movingNow = useRef(moving);
  movingNow.current = moving;
  const latest = useRef({ wiring, onChange });
  latest.current = { wiring, onChange };
  const placed = (id: string): React.CSSProperties | undefined => {
    const p = moving?.id === id ? moving : wiring.places?.[id];
    return p ? { transform: `translate(${p.x}px, ${p.y}px)`, zIndex: moving?.id === id ? 3 : undefined } : undefined;
  };
  const grab = (id: string) => (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('input, button, select, .plug')) return;
    const p = wiring.places?.[id] ?? { x: 0, y: 0 };
    // How far it may go before it would leave the panel.
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), root = box.current!, b = root.getBoundingClientRect();
    const left = b.left - root.scrollLeft, top = b.top - root.scrollTop, pad = 6;
    const lo: [number, number] = [left + pad - (r.left - p.x), top + pad - (r.top - p.y)];
    const hi: [number, number] = [left + Math.max(root.scrollWidth, root.clientWidth) - pad - (r.right - p.x), top + Math.max(root.scrollHeight, root.clientHeight) - pad - (r.bottom - p.y)];
    setMoving({ id, x: p.x, y: p.y, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, lo, hi });
  };
  useEffect(() => {
    if (!moving) return;
    const move = (e: PointerEvent) => setMoving(m => m && { ...m, x: Math.min(m.hi[0], Math.max(m.lo[0], m.ox + e.clientX - m.sx)), y: Math.min(m.hi[1], Math.max(m.lo[1], m.oy + e.clientY - m.sy)) });
    const up = () => {
      const m = movingNow.current, { wiring: w, onChange: change } = latest.current;
      if (m && (m.x !== m.ox || m.y !== m.oy)) change({ ...w, places: { ...w.places, [m.id]: { x: Math.round(m.x), y: Math.round(m.y) } } });
      setMoving(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [moving?.id]);
  const measure = () => {
    const root = box.current;
    if (!root) return;
    const r0 = root.getBoundingClientRect();
    const k = r0.width / root.offsetWidth || 1; // the preview draws this smaller than life
    const next: typeof spots = {};
    root.querySelectorAll<HTMLElement>('[data-out],[data-in]').forEach(el => {
      const r = el.getBoundingClientRect();
      const at: [number, number] = [(r.left + r.width / 2 - r0.left) / k + root.scrollLeft, (r.top + r.height / 2 - r0.top) / k + root.scrollTop];
      const id = el.dataset.out ?? el.dataset.in!;
      next[id] = { ...next[id], [el.dataset.out ? 'out' : 'in']: at };
    });
    setSpots(next);
  };
  useLayoutEffect(measure, [wiring, displays, moving?.x, moving?.y, scale]);
  // Boxes left outside the panel by an older version are pulled back in, once.
  useLayoutEffect(() => {
    const root = box.current;
    if (!root || peek || owner || !wiring.places) return;
    const b = root.getBoundingClientRect();
    let places = wiring.places;
    root.querySelectorAll<HTMLElement>('[data-node]').forEach(el => {
      const p = places[el.dataset.node!];
      if (!p) return;
      const r = el.getBoundingClientRect();
      const dx = r.left < b.left - root.scrollLeft + 6 ? b.left - root.scrollLeft + 6 - r.left : 0, dy = r.top < b.top - root.scrollTop + 6 ? b.top - root.scrollTop + 6 - r.top : 0;
      if (dx || dy) places = { ...places, [el.dataset.node!]: { x: Math.round(p.x + dx), y: Math.round(p.y + dy) } };
    });
    if (places !== wiring.places) onChange({ ...wiring, places });
  }, []);
  useEffect(() => {
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const isSwitch = (id: string) => wiring.switches.some(s => s.id === id);
  const isMachine = (id: string) => wiring.machines.some(m => m.id === id);

  const connect = (from: string, to: string) => {
    if (from === to) return;
    const ok = (isMachine(from) && (isSwitch(to) || to.includes('::'))) || (isSwitch(from) && to.includes('::'));
    if (!ok) return;
    // One cable per socket; a switch can take many computers.
    const links = wiring.links.filter(l => !(l.from === from && l.to === to) && !(to.includes('::') && l.to === to));
    onChange({ ...wiring, links: [...links, { from, to }] });
  };

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); setDrag(d => d && { ...d, x: e.clientX - r.left + box.current!.scrollLeft, y: e.clientY - r.top + box.current!.scrollTop }); };
    const up = (e: PointerEvent) => {
      const target = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-drop]');
      if (target) connect(drag.from, target.dataset.drop!);
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [drag?.from]); // eslint-disable-line

  const begin = (from: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    const r = box.current!.getBoundingClientRect();
    setDrag({ from, x: e.clientX - r.left + box.current!.scrollLeft, y: e.clientY - r.top + box.current!.scrollTop });
  };

  const curve = (a: Pt, b: Pt) => { const k = Math.max(40, Math.abs(b[0] - a[0]) / 2); return `M${a[0]},${a[1]} C${a[0] + k},${a[1]} ${b[0] - k},${b[1]} ${b[0]},${b[1]}`; };
  const tintOf = (to: string) => displays.find(d => to.startsWith(d.id + '::'))?.tint ?? '#9a9a9a';
  const canDrop = (to: string) => !!drag && ((isMachine(drag.from) && (isSwitch(to) || to.includes('::'))) || (isSwitch(drag.from) && to.includes('::')));

  const addMachine = (kind: Machine['kind'], label: string) => {
    const n = wiring.machines.filter(m => m.kind === kind).length;
    onChange({ ...wiring, machines: [...wiring.machines, { id: `m-${Date.now()}`, name: n ? `${label} ${n + 1}` : label, kind }] });
    setAdding(false);
  };
  const addSwitch = () => onChange({ ...wiring, switches: [...wiring.switches, { id: `s-${Date.now()}`, name: wiring.switches.length ? `Switch ${wiring.switches.length + 1}` : 'Switch' }] });
  const remove = (id: string) => onChange({ ...wiring, machines: wiring.machines.filter(m => m.id !== id), switches: wiring.switches.filter(s => s.id !== id), links: wiring.links.filter(l => l.from !== id && l.to !== id) });

  return (
    <div className={`wiring ${peek ? 'readonly' : ''}`}>
      {!peek && <header>
        <div>
          <h1>{first ? 'What is plugged into what?' : 'Computers and cables'}</h1>
          <p>Drag from the dot on a computer to a socket on a monitor. Add a switch if a monitor goes through a push-button box or KVM. Click a cable to remove it. Drag any box to move it out of the way.</p>
        </div>
        {scenes.length > 0 && <label className="lens">Show<select value={lens} onChange={e => setLens(e.target.value)}>
          <option value="">Every cable</option>
          {scenes.map(x => <option key={x.id} value={x.id}>What {x.name} uses</option>)}
        </select></label>}
        {wiring.places && Object.keys(wiring.places).length > 0 && <button className="btn" onClick={() => onChange({ ...wiring, places: undefined })}>Line everything up</button>}
        {onMissing && <button className="btn" onClick={onMissing}>A screen is missing</button>}
        {onDone && <button className="primary" onClick={onDone}>{first ? 'Looks right' : 'Done'}</button>}
      </header>}

      {!peek && <div className="wirebar">
        {adding ? <>
          <span>What kind of computer?</span>
          {KINDS.map(k => <button key={k.kind} className="btn" onClick={() => addMachine(k.kind, k.label)}><Icon g={k.glyph} size={14} /> {k.label}</button>)}
          <button className="ghost" onClick={() => setAdding(false)}>Cancel</button>
        </> : <>
          <button className="addgo" onClick={() => setAdding(true)}><Icon g={G.add} size={12} /> Add a computer</button>
          <button className="addgo" onClick={addSwitch}><Icon g={G.add} size={12} /> Add a switch or KVM</button>
        </>}
      </div>}
      <div className={`wires ${drag ? 'dragging' : ''}`} ref={box}>
        <svg className="cables">
          {wiring.links.map(l => {
            const a = spots[l.from]?.out, b = spots[l.to]?.in;
            if (!a || !b) return null;
            const d = curve(a, b);
            return (
              <g key={l.from + '>' + l.to} className={`cable ${liveLink(l) ? '' : 'idle'}`} onClick={() => onChange({ ...wiring, links: wiring.links.filter(x => x !== l) })}>
                <title>Click to remove this cable</title>
                <path className="hit" d={d} />
                <path className="edge" d={d} />
                <path d={d} stroke={l.to.includes('::') ? tintOf(l.to) : '#9a9a9a'} />
              </g>
            );
          })}
          {drag && spots[drag.from]?.out && <path className="loose" d={curve(spots[drag.from].out!, [drag.x, drag.y])} />}
        </svg>

        <div className="col">
          <small className="colhead">Computers</small>
          {wiring.machines.map(m => (
            <div key={m.id} data-node={m.id} className={`node ${m.self ? 'self' : ''}`} style={placed(m.id)} onPointerDown={grab(m.id)}>
              <Icon g={m.self ? 'E977' : glyphOf(m.kind)} size={20} />
              <span className="grow">
                {m.self && <em className="thispc">{owner ?? SELF}</em>}
                {<input value={m.self && !owner ? machineName(m.name) : m.name} placeholder={m.self ? `Name this ${PC}` : 'Name'} onChange={e => onChange({ ...wiring, machines: wiring.machines.map(x => (x.id === m.id ? { ...x, name: e.target.value } : x)) })} aria-label="Computer name" />}
                <small>{m.self ? 'Its cables are worked out for you' : 'Drag from the dot'}</small>
              </span>
              {!m.self && <button className="del" onClick={() => remove(m.id)} aria-label={`Remove ${m.name}`}><Icon g={G.close} size={9} /></button>}
              <i className="plug out" data-out={m.id} onPointerDown={begin(m.id)} />
            </div>
          ))}
        </div>

        <div className="col mid">
          {wiring.switches.map(s => (
            <div key={s.id} className={`node sw ${canDrop(s.id) ? 'droppable' : ''}`} data-drop={s.id} data-node={s.id} style={placed(s.id)} onPointerDown={grab(s.id)}>
              <i className="plug in" data-in={s.id} />
              <Icon g="E8AB" size={18} />
              <span className="grow">
                <input value={s.name} onChange={e => onChange({ ...wiring, switches: wiring.switches.map(x => (x.id === s.id ? { ...x, name: e.target.value } : x)) })} aria-label="Switch name" />
                <small>{wiring.links.filter(l => l.to === s.id).length || 'No'} in · {wiring.links.filter(l => l.from === s.id).length || 'none'} out</small>
              </span>
              <button className="del" onClick={() => remove(s.id)} aria-label={`Remove ${s.name}`}><Icon g={G.close} size={9} /></button>
              <i className="plug out" data-out={s.id} onPointerDown={begin(s.id)} />
            </div>
          ))}
        </div>

        <div className="col">
          <small className="colhead">Screens</small>
          {displays.map(d => {
            const ports = d.inputs?.length ? d.inputs.map(i => ({ code: i.code, label: i.label })) : [{ code: '', label: d.connector }];
            return (
              <div key={d.id} className={`node screen ${scene && !scene.layout[d.id]?.on ? 'idle' : ''}`} data-node={d.id} style={{ ['--tint' as string]: d.tint, ...placed(d.id) }} onPointerDown={grab(d.id)}>
                <div className="screenhead">
                  <span className={`peek ${shots[d.id] && d.inUse ? 'pic' : ''}`} style={{ ...faceStyle({ ...d, face: 'gradient' }), width: Math.round((40 * d.w) / d.h) }}>
                    {shots[d.id] && d.inUse ? <img src={shots[d.id]} alt="" /> : <span className="face" />}
                  </span>
                  <span className="grow"><b>{d.name}</b><small>{scene && d.presence === 'here' ? (scene.layout[d.id]?.on ? (scene.layout[d.id].primary ? 'In this scene, main display' : 'In this scene') : 'Not used in this scene') : <Status d={d} />}</small></span>
                  {soundOf(d) && <span className={`spk ${playing(soundOf(d)!.id) ? 'on' : ''}`} title={playing(soundOf(d)!.id) ? 'Sound plays through this screen' : 'This screen can play sound'}><Icon g="E767" size={14} />{playing(soundOf(d)!.id) && 'Sound'}</span>}
                </div>
                {!d.inputs?.length && d.inUse && <small className="noswitch" title={`This screen does not accept input commands from the ${PC}, so its input has to be changed on the screen itself or with a switch box.`}>Glance can't switch this one's input</small>}
                {ports.map(p => {
                  const id = portId(d.id, p.code);
                  const fed = wiring.links.find(l => l.to === id);
                  return (
                    <div key={p.code} className={`port ${canDrop(id) ? 'droppable' : ''} ${fed ? 'fed' : ''} ${d.inUse && (d.input === p.code || !d.inputs?.length) ? 'now' : ''}`} data-drop={id}>
                      <i className="plug in" data-in={id} />
                      <span>{p.label}</span>
                      {d.inUse && (d.input === p.code || !d.inputs?.length) ? <em className="livenow">Showing now</em> : fed ? <em>{d.presence === 'off' ? 'Plugged in, switched off' : 'Plugged in'}</em> : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {sounds.length > 0 && <div className="soundrow">
        <small className="colhead">{scene ? `Sound in ${scene.name}` : 'Sound'}{scene && !scene.audio ? ': left as it is' : ''}</small>
        {speakers.map(x => <span key={x.id} className={`spk chip ${playing(x.id) ? 'on' : ''}`}><Icon g="E767" size={14} />{x.name.replace(/ \(.*\)$/, '')}</span>)}
      </div>}
    </div>
  );
}

/** The holding screen before wiring: get every screen visible to this PC once, so Glance can learn them. */
export function Connect({ displays, onNext, onIdentify }: { displays: Display[]; onNext: () => void; onIdentify: (d: Display) => void }) {
  const seen = displays.filter(d => d.presence === 'here');
  return (
    <div className="wiring connect">
      <header>
        <div>
          <h1>Plug every screen into this {PC}</h1>
          <p>Switch each monitor's input to this {PC}, press any switch box over to this {PC}, and turn the TV on. Glance needs to see each screen once to learn it. After this you can send them back.</p>
        </div>
        <button className="primary" disabled={!seen.length} onClick={onNext}>That's all of them</button>
      </header>
      <div className="found">
        <small className="colhead">{seen.length === 1 ? '1 screen found so far' : `${seen.length} screens found so far`}. This list updates by itself.</small>
        {seen.map((d, i) => (
          <div key={d.id} className="node screen" style={{ ['--tint' as string]: d.tint }}>
            <div className="screenhead"><i className="sw" /><b>{i + 1}. {d.name}</b><small>{d.w} × {d.h} · {d.connector}{d.inputs?.length ? ` · ${d.inputs.length} sockets` : ''}</small>
              <button className="btn" onClick={() => onIdentify(d)}>Identify</button></div>
          </div>
        ))}
      </div>
    </div>
  );
}
