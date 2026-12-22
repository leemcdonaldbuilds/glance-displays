// The rows Glance's own menus are made of. The menu by the tray and the menu that opens from a
// linked computer in the main window are both built from these, so they cannot drift apart.
import { useEffect, useState } from 'react';
import { G, Icon, SceneArt } from './bits';
import { keys } from './os';
import { pictureOf, type Machine, type Others, type Shared } from './machines';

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
        {s.back && <button className="movebtn bring" disabled={disabled} onClick={() => onMove(s.back!.code)} title={s.back.through ? `${s.back.through} will hand ${s.name} back` : `Bring ${s.name} back`}><Icon g="E72B" size={11} /><span>Bring back</span></button>}
      </span>
      {s.hint && <p className="movehint">{s.hint}</p>}
    </div>
  );
}

/** A monitor's sockets with no linked computer on them. Closed until asked for, and quiet: sending
 *  a monitor there is rare, and nothing on the other end can send it back. */
export function OtherInputs({ o, onMove, disabled }: { o: Others; onMove: (code: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  // The tray menu is hidden and not closed, so it would still be open the next time.
  useEffect(() => { const shut = () => setOpen(false); window.addEventListener('blur', shut); return () => window.removeEventListener('blur', shut); }, []);
  return (
    <div className={`otherin ${o.alone ? 'alone' : ''}`}>
      <button className="othertop" aria-expanded={open} onClick={() => setOpen(!open)}><span>{o.alone ? `Other inputs on ${o.name}` : 'Other inputs'}</span><Icon g="E76C" size={10} /></button>
      {open && <>
        {o.sockets.map(s => (
          <button key={s.code} className="otherrow" disabled={disabled} aria-current={s.now || undefined} onClick={() => { if (!s.now) onMove(s.code); }} title={s.now ? `${o.name} is on this input` : `Switch ${o.name} to ${s.name}`}>
            <span>{s.name}{s.detail && <small>{s.detail}</small>}</span>{s.now && <em>In use<Icon g={G.check} size={11} /></em>}
          </button>
        ))}
        <p>{BACK_BY_HAND}</p>
      </>}
    </div>
  );
}
/** The phone page says the same (remote.html). */
const BACK_BY_HAND = "If it does not come back from here, use the monitor's own input button.";

/** What a linked computer is up to, in a few words. */
export function machineStatus(m: Machine): string {
  if (m.ok === undefined) return 'Asking';
  if (!m.ok) return m.why ?? 'Not reachable';
  const on = m.state.scenes.find(s => s.active);
  return on ? `Using ${on.name}` : 'Running, no scene in use';
}
export const machineGlyph = (m: Machine) => (m.state.os === 'windows' || m.state.os === 'linux' ? 'E977' : 'E7F8');

/** The line that stands for a linked computer in a menu. It opens to that computer's own menu. */
export function MachineRow({ m, onOpen }: { m: Machine; onOpen: () => void }) {
  return (
    <button className={`machrow ${m.ok === false ? 'down' : ''}`} onClick={onOpen} aria-haspopup="menu">
      <span className="machicon"><Icon g={machineGlyph(m)} size={15} /></span>
      <span className="grow"><b>{m.name}</b><small><i className={`dot ${m.ok ? 'ok' : ''}`} />{machineStatus(m)}</small></span>
      <Icon g="E76C" size={11} />
    </button>
  );
}

/** A linked computer's own menu: its scenes, then the monitors it shares, laid out like the menu for this computer. */
/** The monitor part of a menu: each shared monitor with its quiet row under it, then the quiet rows of the rest. */
export function Monitors({ shared, others, onMove, disabled, before, after }: { shared: Shared[]; others: Others[]; onMove: (display: string, code: string) => void; disabled?: boolean; before?: JSX.Element; after?: JSX.Element }) {
  if (!shared.length && !others.length) return null;
  const quiet = (o: Others) => <OtherInputs key={`o-${o.id}`} o={o} disabled={disabled} onMove={code => onMove(o.id, code)} />;
  return <>
    {before}
    {shared.length > 0 && <small className="menuhead">Shared monitors</small>}
    {shared.map(s => <div key={s.id}><MoveRow s={s} disabled={disabled} onMove={code => onMove(s.id, code)} />{others.filter(o => o.id === s.id).map(quiet)}</div>)}
    {others.filter(o => !shared.some(s => s.id === o.id)).map(quiet)}
    {after}
  </>;
}
export function MachineMenu({ m, onBack, onScene, onMove, onOpen }: { m: Machine; onBack?: () => void; onOpen: () => void; onScene: (id: string) => void; onMove: (display: string, code: string) => void }) {
  return (
    <>
      <div className="machhead">
        {onBack && <button className="machback" onClick={onBack} aria-label="Back to this computer" title="Back"><Icon g="E72B" size={14} /></button>}
        {!onBack && <span className="machicon"><Icon g={machineGlyph(m)} size={15} /></span>}
        <span className="grow"><b>{m.name}</b><small><i className={`dot ${m.ok ? 'ok' : ''}`} />{machineStatus(m)}</small></span>
      </div>
      <hr />
      {m.state.scenes.map(s => {
        const pic = pictureOf(s, m.state.displays);
        return (
          <button key={s.id} className={s.active ? 'on' : ''} disabled={!m.ok} onClick={() => { if (!s.active) onScene(s.id); }}>
            {pic ? <SceneArt scene={pic.scene} displays={pic.displays} width={88} height={46} /> : <span className="thumb art noart" style={{ width: 44, height: 30 }}><Icon g={G.tv} size={15} /></span>}
            <span className="grow"><b>{s.name}</b>{s.hotkey && <small>{keys(s.hotkey, m.state.os)}</small>}</span>
            {s.active && <em><Icon g={G.check} /></em>}
          </button>
        );
      })}
      {m.state.scenes.length === 0 && <small className="menuhead">{m.ok === false ? `Open Glance on ${m.name} to see its scenes` : 'No scenes on that computer yet'}</small>}
      <Monitors shared={m.shared} others={m.others} disabled={!m.ok} onMove={onMove} before={<hr />} />
      <hr />
      <button className="plain" onClick={onOpen}><b>Open {m.name}</b></button>
    </>
  );
}
