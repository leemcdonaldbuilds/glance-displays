// The wiring screen: which computer is plugged into which socket on which monitor, directly
// or through a switch box or KVM. Drag from the dot on a computer or switch to a socket.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { faceStyle, G, Icon, Status } from './bits';
import { portId, type Display, type Machine, type Scene, type Wiring as W } from './data';

const KINDS: { kind: Machine['kind']; label: string; glyph: string }[] = [
  { kind: 'mac', label: 'Mac', glyph: 'E7F8' },
  { kind: 'pc', label: 'PC', glyph: 'E977' },
  { kind: 'laptop', label: 'Laptop', glyph: 'E7F8' },
  { kind: 'console', label: 'Console', glyph: 'E7FC' },
  { kind: 'other', label: 'Something else', glyph: 'E950' },
];
const glyphOf = (k: Machine['kind']) => KINDS.find(x => x.kind === k)?.glyph ?? 'E977';

type Pt = [number, number];

/** Points along a soft S-curve from a to b, leaving and arriving level. */
function sample(a: Pt, b: Pt, n = 56): Pt[] {
  const k = Math.max(36, Math.abs(b[0] - a[0]) * 0.5);
  const c1: Pt = [a[0] + k, a[1]], c2: Pt = [b[0] - k, b[1]];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1]] as Pt;
  });
}

/** Where two lines of points cross, as distances along the first one. */
function crossings(p: Pt[], q: Pt[]): number[] {
  const out: number[] = [];
  let along = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (let j = 0; j < q.length - 1; j++) {
      const [x3, y3] = q[j], [x4, y4] = q[j + 1];
      const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(den) < 1e-6) continue;
      const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den;
      const u = ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / den;
      // Cables that cross at a shallow angle run side by side for a while. A hop there looks like a knot, so leave it out.
      const steep = Math.abs(den) / (len * Math.hypot(x4 - x3, y4 - y3) || 1) > 0.4;
      if (steep && t >= 0 && t < 1 && u >= 0 && u < 1) out.push(along + t * len);
    }
    along += len;
  }
  return out;
}

/** Draw a line of points, with a small hop over each crossing so it is clear the cables do not join. */
function withHops(p: Pt[], hops: number[], r = 6): string {
  const lens = [0];
  for (let i = 1; i < p.length; i++) lens.push(lens[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const total = lens[lens.length - 1];
  const at = (d: number): Pt => {
    const i = Math.min(p.length - 2, Math.max(0, lens.findIndex(l => l > d) - 1));
    const f = (d - lens[i]) / Math.max(1e-6, lens[i + 1] - lens[i]);
    return [p[i][0] + (p[i + 1][0] - p[i][0]) * f, p[i][1] + (p[i + 1][1] - p[i][1]) * f];
  };
  // Hops too near an end, or too near each other, would look like knots.
  const keep: number[] = [];
  for (const h of [...hops].sort((a, b) => a - b)) if (h > 22 && h < total - 22 && (!keep.length || h - keep[keep.length - 1] > r * 3)) keep.push(h);
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  let i = 1;
  for (const h of keep) {
    while (i < p.length && lens[i] < h - r) { d += ` L${p[i][0].toFixed(1)},${p[i][1].toFixed(1)}`; i++; }
    const a = at(h - r), b = at(h + r);
    d += ` L${a[0].toFixed(1)},${a[1].toFixed(1)} A${r},${r} 0 0 1 ${b[0].toFixed(1)},${b[1].toFixed(1)}`;
    while (i < p.length && lens[i] <= h + r) i++;
  }
  for (; i < p.length; i++) d += ` L${p[i][0].toFixed(1)},${p[i][1].toFixed(1)}`;
  return d;
}

interface Props {
  wiring: W;
  displays: Display[];
  onChange: (w: W) => void;
  onDone: () => void;
  first: boolean;
  /** Go back to the screen that asks for every monitor to be plugged into this PC. */
  onMissing: () => void;
  /** Small pictures of what each screen in use is showing, by display id. */
  shots?: Record<string, string>;
  scenes?: Scene[];
  /** Places sound can come out of, with the one in use marked. */
  sounds?: { id: string; name: string; default: boolean }[];
}

export default function Wiring({ wiring, displays, onChange, onDone, first, onMissing, shots = {}, scenes = [], sounds = [] }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [spots, setSpots] = useState<Record<string, { out?: [number, number]; in?: [number, number] }>>({});
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null);
  const [adding, setAdding] = useState(false);
  // '' shows every cable; a scene id shows which cables and which sound device that scene uses.
  const [lens, setLens] = useState('');
  const scene = scenes.find(x => x.id === lens);
  const usedPort = (d: Display) => portId(d.id, d.inputs?.length ? (d.inputs.find(i => wiring.links.some(l => l.to === portId(d.id, i.code) && (l.from === 'self' || wiring.links.some(m => m.from === 'self' && m.to === l.from))))?.code ?? d.input ?? '') : '');
  const livePorts = scene ? displays.filter(d => scene.layout[d.id]?.on).map(usedPort) : [];
  const liveLink = (l: { from: string; to: string }) => !scene || (livePorts.includes(l.to) && (l.from === 'self' || wiring.links.some(m => m.from === 'self' && m.to === l.from))) || (l.from === 'self' && wiring.links.some(m => m.from === l.to && livePorts.includes(m.to)));
  const squash = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
  const soundOf = (d: Display) => sounds.find(x => squash(x.name).startsWith(squash(d.model))) ?? sounds.find(x => squash(x.name).includes(squash(d.model).replace(/^dell /, '')));
  const speakers = sounds.filter(x => !displays.some(d => soundOf(d)?.id === x.id));
  const playing = (id: string) => (scene ? scene.audio?.id === id : sounds.find(x => x.default)?.id === id);

  // Where every dot is, so the cables can be drawn between them.
  const [blocks, setBlocks] = useState<{ l: number; t: number; r: number; b: number }[]>([]);
  const measure = () => {
    const root = box.current;
    if (!root) return;
    const r0 = root.getBoundingClientRect();
    const next: typeof spots = {};
    root.querySelectorAll<HTMLElement>('[data-out],[data-in]').forEach(el => {
      const r = el.getBoundingClientRect();
      const at: [number, number] = [r.left + r.width / 2 - r0.left + root.scrollLeft, r.top + r.height / 2 - r0.top + root.scrollTop];
      const id = el.dataset.out ?? el.dataset.in!;
      next[id] = { ...next[id], [el.dataset.out ? 'out' : 'in']: at };
    });
    setSpots(next);
    // Where the switch boxes are, so cables that have nothing to do with them can go round.
    setBlocks([...root.querySelectorAll<HTMLElement>('.node.sw')].map(el => {
      const r = el.getBoundingClientRect();
      return { l: r.left - r0.left + root.scrollLeft, t: r.top - r0.top + root.scrollTop, r: r.right - r0.left + root.scrollLeft, b: r.bottom - r0.top + root.scrollTop };
    }));
  };
  useLayoutEffect(measure, [wiring, displays]);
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

  // Soft curves. Cables from one box fan out in the order of where they are going, which keeps
  // crossings rare; where two do cross, the later one hops over.
  const routes = (() => {
    const lines: { key: string; pts: Pt[]; from: string; to: string }[] = [];
    let detours = 0;
    for (const from of [...new Set(wiring.links.map(l => l.from))]) {
      const start = spots[from]?.out;
      if (!start) continue;
      const mine = wiring.links.filter(l => l.from === from && spots[l.to]?.in).sort((p, q) => spots[p.to].in![1] - spots[q.to].in![1]);
      mine.forEach((l, n) => {
        const a: Pt = [start[0], start[1] + (n - (mine.length - 1) / 2) * 6], b = spots[l.to].in!;
        let pts = sample(a, b);
        const hit = blocks.filter(k => pts.some(p => p[0] > k.l - 8 && p[0] < k.r + 8 && p[1] > k.t - 8 && p[1] < k.b + 8));
        if (hit.length && !isSwitch(l.to) && !isSwitch(l.from)) {
          // Go over or under the switch boxes, whichever is less of a detour.
          const top = Math.min(...hit.map(k => k.t)), bottom = Math.max(...hit.map(k => k.b));
          const mid = (a[1] + b[1]) / 2, lane = 16 + detours++ * 8;
          // Under the boxes when heading below them, over when heading above, so the cable never doubles back.
          const y = b[1] > bottom ? bottom + lane : b[1] < top ? top - lane : Math.abs(mid - top) <= Math.abs(mid - bottom) ? top - lane : bottom + lane;
          const x = (Math.min(...hit.map(k => k.l)) + Math.max(...hit.map(k => k.r))) / 2;
          pts = [...sample(a, [x, y], 30), ...sample([x, y], b, 30).slice(1)];
        }
        lines.push({ key: l.from + '>' + l.to, from: l.from, to: l.to, pts });
      });
    }
    const out: Record<string, string> = {};
    lines.forEach((line, n) => {
      const hops = lines.slice(0, n).filter(o => o.from !== line.from && o.to !== line.to).flatMap(o => crossings(line.pts, o.pts));
      out[line.key] = withHops(line.pts, hops);
    });
    return out;
  })();

  const curve = (a: Pt, b: Pt) => withHops(sample(a, b), []);
  const tintOf = (to: string) => displays.find(d => to.startsWith(d.id + '::'))?.tint ?? '#9a9a9a';
  const canDrop = (to: string) => !!drag && ((isMachine(drag.from) && (isSwitch(to) || to.includes('::'))) || (isSwitch(drag.from) && to.includes('::')));

  const addMachine = (kind: Machine['kind'], label: string) => {
    const n = wiring.machines.filter(m => m.kind === kind).length;
    onChange({ ...wiring, machines: [...wiring.machines, { id: `m-${Date.now()}`, name: n ? `${label} ${n + 1}` : label, kind }] });
    setAdding(false);
  };
  const addSwitch = () => onChange({ ...wiring, switches: [...wiring.switches, { id: `s-${Date.now()}`, name: wiring.switches.length ? `Switch ${wiring.switches.length + 1}` : 'Switch' }] });
  const remove = (id: string) => onChange({ machines: wiring.machines.filter(m => m.id !== id), switches: wiring.switches.filter(s => s.id !== id), links: wiring.links.filter(l => l.from !== id && l.to !== id) });

  return (
    <div className="wiring">
      <header>
        <div>
          <h1>{first ? 'What is plugged into what?' : 'Computers and cables'}</h1>
          <p>Drag from the dot on a computer to a socket on a monitor. Add a switch if a monitor goes through a push-button box or KVM. Click a cable to remove it.</p>
        </div>
        {scenes.length > 0 && <label className="lens">Show<select value={lens} onChange={e => setLens(e.target.value)}>
          <option value="">Every cable</option>
          {scenes.map(x => <option key={x.id} value={x.id}>What {x.name} uses</option>)}
        </select></label>}
        <button className="btn" onClick={onMissing}>A screen is missing</button>
        <button className="primary" onClick={onDone}>{first ? 'Looks right' : 'Done'}</button>
      </header>

      <div className={`wires ${drag ? 'dragging' : ''}`} ref={box}>
        <svg className="cables">
          {wiring.links.map(l => {
            const a = spots[l.from]?.out, b = spots[l.to]?.in;
            if (!a || !b) return null;
            const d = routes[l.from + '>' + l.to] ?? curve(a, b);
            return (
              <g key={l.from + '>' + l.to} className={`cable ${liveLink(l) ? '' : 'idle'}`} onClick={() => onChange({ ...wiring, links: wiring.links.filter(x => x !== l) })}>
                <title>Click to remove this cable</title>
                <path className="hit" d={d} />
                <path d={d} stroke={l.to.includes('::') ? tintOf(l.to) : '#9a9a9a'} />
              </g>
            );
          })}
          {drag && spots[drag.from]?.out && <path className="loose" d={curve(spots[drag.from].out!, [drag.x, drag.y])} />}
        </svg>

        <div className="col">
          <small className="colhead">Computers</small>
          {wiring.machines.map(m => (
            <div key={m.id} className={`node ${m.self ? 'self' : ''}`}>
              <Icon g={m.self ? 'E977' : glyphOf(m.kind)} size={20} />
              <span className="grow">
                {m.self && <em className="thispc">This PC</em>}
                {<input value={m.name} placeholder={m.self ? 'Name this PC' : 'Name'} onChange={e => onChange({ ...wiring, machines: wiring.machines.map(x => (x.id === m.id ? { ...x, name: e.target.value } : x)) })} aria-label="Computer name" />}
                <small>{m.self ? 'Its cables are worked out for you' : 'Drag from the dot'}</small>
              </span>
              {!m.self && <button className="del" onClick={() => remove(m.id)} aria-label={`Remove ${m.name}`}><Icon g={G.close} size={9} /></button>}
              <i className="plug out" data-out={m.id} onPointerDown={begin(m.id)} />
            </div>
          ))}
          {adding ? (
            <div className="addrow">{KINDS.map(k => <button key={k.kind} className="btn" onClick={() => addMachine(k.kind, k.label)}>{k.label}</button>)}</div>
          ) : (
            <button className="ghost addbtn" onClick={() => setAdding(true)}><Icon g={G.add} /> Add a computer</button>
          )}
        </div>

        <div className="col mid">
          <small className="colhead">Switches and KVMs</small>
          {wiring.switches.map(s => (
            <div key={s.id} className={`node sw ${canDrop(s.id) ? 'droppable' : ''}`} data-drop={s.id}>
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
          <button className="ghost addbtn" onClick={addSwitch}><Icon g={G.add} /> Add a switch</button>
        </div>

        <div className="col">
          <small className="colhead">Screens</small>
          {displays.map(d => {
            const ports = d.inputs?.length ? d.inputs.map(i => ({ code: i.code, label: i.label })) : [{ code: '', label: d.connector }];
            return (
              <div key={d.id} className={`node screen ${scene && !scene.layout[d.id]?.on ? 'idle' : ''}`} style={{ ['--tint' as string]: d.tint }}>
                <div className="screenhead">
                  <span className={`peek ${shots[d.id] && d.inUse ? 'pic' : ''}`} style={{ ...faceStyle({ ...d, face: 'gradient' }), width: Math.round((40 * d.w) / d.h) }}>
                    {shots[d.id] && d.inUse ? <img src={shots[d.id]} alt="" /> : <span className="face" />}
                  </span>
                  <span className="grow"><b>{d.name}</b><small>{scene ? (scene.layout[d.id]?.on ? (scene.layout[d.id].primary ? 'On, main display' : 'On') : 'Off in this scene') : <Status d={d} />}</small></span>
                  {soundOf(d) && <span className={`spk ${playing(soundOf(d)!.id) ? 'on' : ''}`} title={playing(soundOf(d)!.id) ? 'Sound plays through this screen' : 'This screen can play sound'}><Icon g="E767" size={14} />{playing(soundOf(d)!.id) && 'Sound'}</span>}
                </div>
                {ports.map(p => {
                  const id = portId(d.id, p.code);
                  const fed = wiring.links.find(l => l.to === id);
                  return (
                    <div key={p.code} className={`port ${canDrop(id) ? 'droppable' : ''} ${fed ? 'fed' : ''} ${d.inUse && (d.input === p.code || !d.inputs?.length) ? 'now' : ''}`} data-drop={id}>
                      <i className="plug in" data-in={id} />
                      <span>{p.label}</span>
                      {d.inUse && (d.input === p.code || !d.inputs?.length) ? <em className="livenow">Showing now</em> : fed ? <em>Plugged in</em> : null}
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
          <h1>Plug every screen into this PC</h1>
          <p>Switch each monitor's input to this PC, press any switch box over to this PC, and turn the TV on. Glance needs to see each screen once to learn it. After this you can send them back.</p>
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
