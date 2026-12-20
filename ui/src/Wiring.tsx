// The wiring screen: which computer is plugged into which socket on which monitor, directly
// or through a switch box or KVM. Drag from the dot on a computer or switch to a socket.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { faceStyle, G, Icon, Status } from './bits';
import { portId, type Display, type Machine, type Wiring as W } from './data';

const KINDS: { kind: Machine['kind']; label: string; glyph: string }[] = [
  { kind: 'mac', label: 'Mac', glyph: 'E7F8' },
  { kind: 'pc', label: 'PC', glyph: 'E977' },
  { kind: 'laptop', label: 'Laptop', glyph: 'E7F8' },
  { kind: 'console', label: 'Console', glyph: 'E7FC' },
  { kind: 'other', label: 'Something else', glyph: 'E950' },
];
const glyphOf = (k: Machine['kind']) => KINDS.find(x => x.kind === k)?.glyph ?? 'E977';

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
}

export default function Wiring({ wiring, displays, onChange, onDone, first, onMissing, shots = {} }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [spots, setSpots] = useState<Record<string, { out?: [number, number]; in?: [number, number] }>>({});
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null);
  const [adding, setAdding] = useState(false);

  // Where every dot is, so the cables can be drawn between them.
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

  // Tidy cables: each leaves its computer on its own level, runs to its own lane, turns once,
  // and arrives level with its socket. Lanes are ordered so cables from one box never cross.
  const routes = (() => {
    const out: Record<string, string> = {};
    const round = (pts: [number, number][]) => {
      let d = `M${pts[0][0]},${pts[0][1]}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
        const r = Math.min(10, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2);
        const a = [x - Math.sign(x - px) * r, y - Math.sign(y - py) * r], b = [x + Math.sign(nx - x) * r, y + Math.sign(ny - y) * r];
        d += ` L${a[0]},${a[1]} Q${x},${y} ${b[0]},${b[1]}`;
      }
      const last = pts[pts.length - 1];
      return d + ` L${last[0]},${last[1]}`;
    };
    const sources = [...new Set(wiring.links.map(l => l.from))];
    for (const from of sources) {
      const start = spots[from]?.out;
      if (!start) continue;
      const mine = wiring.links.filter(l => l.from === from && spots[l.to]?.in).sort((p, q) => spots[p.to].in![1] - spots[q.to].in![1]);
      const gap = 7;
      const endX = Math.min(...mine.map(l => spots[l.to].in![0]));
      const down = mine.filter(l => spots[l.to].in![1] > start[1] + 4);
      const up = mine.filter(l => spots[l.to].in![1] < start[1] - 4).reverse(); // nearest first
      const lanes = Math.max(down.length, up.length, 1);
      const firstLane = start[0] + Math.max(28, (endX - start[0]) * 0.45 - (lanes * 12) / 2);
      mine.forEach((l, i) => {
        const end = spots[l.to].in!;
        const y0 = start[1] + (i - (mine.length - 1) / 2) * gap;
        const k = down.indexOf(l) >= 0 ? down.length - 1 - down.indexOf(l) : up.indexOf(l) >= 0 ? up.length - 1 - up.indexOf(l) : 0;
        const x = firstLane + k * 12;
        out[l.from + '>' + l.to] = Math.abs(end[1] - y0) < 3 ? `M${start[0]},${y0} L${end[0]},${end[1]}` : round([[start[0], y0], [x, y0], [x, end[1]], end]);
      });
    }
    return out;
  })();

  const curve = (a: [number, number], b: [number, number]) => { const k = Math.max(40, (b[0] - a[0]) / 2); return `M${a[0]},${a[1]} C${a[0] + k},${a[1]} ${b[0] - k},${b[1]} ${b[0]},${b[1]}`; };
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
              <g key={l.from + '>' + l.to} className="cable" onClick={() => onChange({ ...wiring, links: wiring.links.filter(x => x !== l) })}>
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
              <div key={d.id} className="node screen" style={{ ['--tint' as string]: d.tint }}>
                <div className="screenhead">
                  <span className={`peek ${shots[d.id] && d.inUse ? 'pic' : ''}`} style={{ ...faceStyle({ ...d, face: 'gradient' }), width: Math.round((40 * d.w) / d.h) }}>
                    {shots[d.id] && d.inUse ? <img src={shots[d.id]} alt="" /> : <span className="face" />}
                  </span>
                  <span className="grow"><b>{d.name}</b><small><Status d={d} /></small></span>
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
