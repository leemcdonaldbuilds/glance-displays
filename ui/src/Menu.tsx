// The rows Glance's own menus are made of. The menu by the tray and the menu that opens from a
// linked computer in the main window are both built from these, so they cannot drift apart.
import { G, Icon } from './bits';
import type { Shared } from './machines';

/** One screen that computers share: where it is now, and the button that moves it.
 *  Sending and bringing back are the same row, with the arrow pointing the other way. */
export function MoveRow({ s, onMove, disabled }: { s: Shared; onMove: (code: string) => void; disabled?: boolean }) {
  return (
    <div className={`moverow ${s.place}`} style={{ ['--tint' as string]: s.tint }}>
      <span className="movemon" aria-hidden>{s.place !== 'here' && <Icon g={s.place === 'off' ? G.power : s.place === 'away' ? G.swap : 'E7BA'} size={11} />}</span>
      <span className="movetext"><b title={s.name}>{s.name}</b><small title={s.hint ?? s.status}>{s.status}</small></span>
      <span className="movebtns">
        {s.stops.map(x => (
          <button key={x.code} className="movebtn" disabled={disabled} onClick={() => onMove(x.code)} title={x.via ? `Switch ${s.name} to ${x.label}. ${x.via} picks which computer shows there` : `Send ${s.name} to ${x.to}`}>
            <span>{x.via ? `Switch to ${x.label}` : `Send to ${x.to}`}</span><Icon g="E72A" size={11} />
          </button>
        ))}
        {s.back && <button className="movebtn back" disabled={disabled} onClick={() => onMove(s.back!.code)} title={s.back.through ? `${s.back.through} will hand ${s.name} back` : `Bring ${s.name} back`}><Icon g="E72B" size={11} /><span>Bring back</span></button>}
      </span>
      {s.hint && <p className="movehint">{s.hint}</p>}
    </div>
  );
}
