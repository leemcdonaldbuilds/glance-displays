// A small read-only picture of the cables a scene uses, shown when the "Cables" chip on the map is hovered.
import { portId, type Display, type Scene, type Wiring } from './data';
import { G, Icon } from './bits';

interface Props { scene: Scene; displays: Display[]; wiring: Wiring; onOpen: () => void }

export default function CablePeek({ scene, displays, wiring, onOpen }: Props) {
  const on = displays.filter(d => scene.layout[d.id]?.on);
  const self = wiring.machines.find(m => m.self);
  const fromSelf = (port: string) => {
    const link = wiring.links.find(l => l.to === port);
    if (!link) return null;
    if (link.from === 'self') return { via: undefined as string | undefined };
    const box = wiring.switches.find(s => s.id === link.from);
    return box && wiring.links.some(l => l.from === 'self' && l.to === box.id) ? { via: box.name } : null;
  };
  // For each screen in the scene: the socket this PC reaches it on, and any switch on the way.
  const rows = on.map(d => {
    const ports = d.inputs?.length ? d.inputs.map(i => ({ code: i.code, label: i.label })) : [{ code: '', label: d.connector }];
    const hit = ports.map(p => ({ p, f: fromSelf(portId(d.id, p.code)) })).find(x => x.f);
    return { d, socket: hit?.p.label, via: hit?.f?.via, ready: d.presence === 'here' };
  });
  const H = 44, top = 8, height = Math.max(rows.length, 1) * H + top * 2;
  const mid = height / 2;
  return (
    <div className="cablepeek">
      <button className="chip" onClick={onOpen}><Icon g={G.swap} size={12} /> Cables</button>
      <div className="peekcard" role="tooltip">
        <small>Cables {scene.name} uses</small>
        <div className="peekrows" style={{ height }}>
          <svg width="100%" height={height} viewBox={`0 0 100 ${height}`} preserveAspectRatio="none">
            {rows.map((r, i) => {
              const y = top + i * H + H / 2;
              return <path key={r.d.id} d={`M0,${mid} C50,${mid} 50,${y} 100,${y}`} stroke={r.socket ? r.d.tint : '#ffffff40'} strokeDasharray={r.socket ? undefined : '3 4'} vectorEffect="non-scaling-stroke" />;
            })}
          </svg>
          <span className="pc" style={{ top: mid }}><Icon g="E977" size={16} /><b>{self?.name ?? 'This PC'}</b></span>
          {rows.map((r, i) => (
            <span key={r.d.id} className="scr" style={{ top: top + i * H + H / 2, ['--tint' as string]: r.d.tint }}>
              <b>{r.d.name}</b>
              <em>{!r.ready ? 'Not connected right now' : r.socket ? `${r.socket}${r.via ? `, through ${r.via}` : ''}` : 'No cable drawn from this PC'}</em>
            </span>
          ))}
        </div>
        <small className="snd"><Icon g="E767" size={12} /> Sound: {scene.audio ? scene.audio.name.replace(/ \(.*\)$/, '') : 'left as it is'}</small>
        <small className="more">Click to open Computers and cables</small>
      </div>
    </div>
  );
}
