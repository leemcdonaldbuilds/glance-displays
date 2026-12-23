// The page for everything that uses the home network: the phone page, linked computers, and how
// Glance is reached. The main window owns the pairing itself; this shows it and passes clicks back.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { encode } from 'uqr';
import { Icon, soft, spring } from './bits';
import { Art, Choice, Demo } from './Choice';
import type { Machine } from './machines';
import { machineGlyph, machineStatus } from './Menu';
import { NETWORK_ASK, NETWORK_ASK_EACH, OS, PC, SYSTEM } from './os';

export interface RemoteInfo { on: boolean; link: string | null; address: string | null }
export interface Found { name: string; address: string }
export type NetTab = 'phone' | 'computers' | 'network';
const TABS: { id: NetTab; name: string; icon: string; about: string }[] = [
  { id: 'phone', name: 'Phone', icon: 'E8EA', about: `Run this ${PC} from a phone, with nothing to install on it.` },
  { id: 'computers', name: 'Computers', icon: 'E7F8', about: 'Link your other computers, so each can see and switch the other.' },
  { id: 'network', name: 'Network', icon: 'E701', about: `How devices at home reach this ${PC}, and how Glance asks about TVs.` },
];

interface Props {
  tab: NetTab; onTab: (t: NetTab) => void; onDone: () => void; say: (t: string) => void;
  info: RemoteInfo;
  /** Switch phone control on or off, or keep it on and make a new key. */
  onRemote: (on: boolean, newKey?: boolean) => Promise<void>;
  machines: Machine[]; onOpen: (id: string) => void; onUnlink: (id: string) => void;
  /** Computers answering on the network and not linked yet. null while looking. */
  found: Found[] | null; onFind: () => void;
  pairing: (Found & { pin: string; busy?: boolean }) | null; onPair: (f: Found) => void; onPin: (pin: string) => void; onFinish: () => void; onCancel: () => void;
  /** Link by pasting. True once it is linked. */
  onPaste: (link: string) => Promise<boolean>;
  askTvs: boolean; onAskTvs: (on: boolean) => void;
}

/** The phone link as a QR code, drawn here and sent nowhere. It holds the key, so it is only made
 *  while it is on show. Always black on white with a white edge, or cameras struggle in dark mode. */
export function Code({ link }: { link: string }) {
  const { data, size } = encode(link, { ecc: 'M', border: 4 });
  const d = data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="Code that opens Glance on your phone"><rect width={size} height={size} fill="#fff" /><path d={d} fill="#000" /></svg>;
}

/** What a device can and cannot do, one plain line each. */
function Can({ yes, no }: { yes: string[]; no: string[] }) {
  return <ul className="can">
    {yes.map(t => <li key={t}><Icon g="E73E" size={12} />{t}</li>)}
    {no.map(t => <li key={t} className="no"><Icon g="E8BB" size={10} />{t}</li>)}
  </ul>;
}

export default function NetworkPage(p: Props) {
  const about = TABS.find(t => t.id === p.tab)!;
  return (
    <div className="prefs network">
      <nav className="prefs-nav" aria-label="Phone and network sections">
        <div className="prefs-title"><h1>Phone and network</h1></div>
        {TABS.map(t => (
          <button key={t.id} className={p.tab === t.id ? 'on' : ''} onClick={() => p.onTab(t.id)} aria-current={p.tab === t.id}>
            {p.tab === t.id && <motion.span layoutId="net-bg" className="prefs-bg" transition={spring} />}
            <Icon g={t.icon} size={16} /><span>{t.name}</span>
          </button>
        ))}
        <span className="grow" />
        <button className="primary" onClick={p.onDone}>Done</button>
      </nav>
      <motion.section key={p.tab} className="prefs-body" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={soft}>
        <header className="prefs-head"><span className="prefs-icon"><Icon g={about.icon} size={26} /></span><div><h2>{about.name}</h2><p>{about.about}</p></div></header>
        {p.tab === 'phone' ? <Phone {...p} /> : p.tab === 'computers' ? <Computers {...p} /> : <Network {...p} />}
      </motion.section>
    </div>
  );
}

function Phone({ info, onRemote, machines, say }: Props) {
  const [sure, setSure] = useState(false);
  // On show only while someone is looking: leaving the page unmounts this, and hiding the window counts too.
  const [code, setCode] = useState(false);
  useEffect(() => { if (!info.on) { setSure(false); setCode(false); } }, [info.on]);
  useEffect(() => {
    const away = () => { if (document.hidden) setCode(false); };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, []);
  const names = machines.length > 1 ? 'your linked computers' : machines[0]?.name;
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  return <>
    <Choice name="remote" icon="E8EA" title="Phone control" text="Also lets a Stream Deck, Home Assistant and linked computers in" value={info.on ? 'on' : 'off'} onChange={v => onRemote(v === 'on')} options={[
      { id: 'on', title: 'On', text: `Devices at home that have the link can control this ${PC}`, art: Art.phoneOn },
      { id: 'off', title: 'Off', text: 'Glance refuses everything that asks over the network', art: Art.phoneOff },
    ]} />
    {info.on && !info.link && <div className="machnote"><Icon g="E7BA" size={16} /><span><b>No home network found</b><small>Connect this {PC} to the same network as the phone, then come back here.</small></span></div>}
    {info.on && info.link && <>
      <h4>Open it on your phone</h4>
      <div className="phonelink">
        {code ? <Code link={info.link} /> : <button className="qrcover" onClick={() => setCode(true)}><Icon g="E8EA" size={26} /><b>Show code</b><small>Keep it out of photos and screen shares</small></button>}
        <div className="phonelink-text">
          <p>{code ? 'Point the phone camera at the code and open the link it finds.' : 'Show the code and scan it with the phone camera, or copy the link and send it over.'} The phone has to be on the same Wi-Fi.</p>
          <div className="linkbtns">
            {code && <button className="btn" onClick={() => setCode(false)}>Hide code</button>}
            <button className="btn" onClick={() => { navigator.clipboard.writeText(info.link!); say('Link copied. Open it on your phone'); }}><Icon g="E8C8" size={14} /> Copy link</button>
            <button className="btn" onClick={() => setSure(true)} disabled={sure}><Icon g="E72C" size={14} /> New key</button>
          </div>
          <small>The code and the link hold the key to this {PC}, so keep them to your own devices. Address: {info.address?.replace('http://', '')}</small>
        </div>
      </div>
      {sure && <div className="machnote ask"><Icon g="E7BA" size={16} />
        <span><b>Make a new key?</b><small>Every phone, Stream Deck and shortcut stops working until it gets the new link.{names && ` ${cap(names)} can no longer control this ${PC} until you pair again.`}</small></span>
        <button className="btn" onClick={() => setSure(false)}>Cancel</button>
        <button className="btn" onClick={() => { setSure(false); onRemote(true, true).then(() => say('New key made. Old links no longer work')); }}>Make a new key</button>
      </div>}
      <h4>What a phone with the link can do</h4>
      <Can yes={['Start scenes, change the sound, and turn monitors and TVs on or off', machines.length ? `Send monitors, and do the same on ${names}` : 'See which scene and monitors are in use', `Read and change Glance's setup on this ${PC}, and show your scene pictures`]}
        no={['See your screens, files or anything outside Glance', 'Reach this computer from outside your home network']} />
    </>}
  </>;
}

function Computers({ info, machines, onOpen, onUnlink, found, onFind, pairing, onPair, onPin, onFinish, onCancel, onPaste }: Props) {
  const [sure, setSure] = useState<string | null>(null);
  const [paste, setPaste] = useState(false);
  const [link, setLink] = useState('');
  const send = () => { if (link.trim()) onPaste(link.trim()).then(ok => { if (ok) { setLink(''); setPaste(false); } }); };
  return <>
    {!info.on && <div className="machnote"><Icon g="E7BA" size={16} /><span><b>Phone control is off</b><small>You can still link to another computer, but none can link to this one or see it until it is on.</small></span></div>}
    {machines.length > 0 && <>
      <h4>Linked</h4>
      <div className="machlist">
        {machines.map(m => sure === m.id
          ? <div key={m.id} className="machnote ask"><span><b>Unlink {m.name}?</b><small>It goes from this {PC}. To stop {m.name} controlling this {PC} as well, unlink there too, or make a new key under Phone.</small></span><button className="btn" onClick={() => setSure(null)}>Cancel</button><button className="btn" onClick={() => { setSure(null); onUnlink(m.id); }}>Unlink</button></div>
          : <div key={m.id} className={`netrow ${m.ok === false ? 'down' : ''}`}>
            <span className="machicon"><Icon g={machineGlyph(m)} size={15} /></span>
            <span className="grow"><b>{m.name}</b><small><i className={`dot ${m.ok ? 'ok' : ''}`} />{machineStatus(m)}{m.state.scenes.length > 0 && ` · Glance ${m.state.version ?? '0.2.3 or older'}`}</small></span>
            <button className="btn" onClick={() => onOpen(m.id)}>Open</button>
            <button className="btn" onClick={() => setSure(m.id)}>Unlink</button>
          </div>)}
      </div>
    </>}
    <h4>{machines.length ? 'Link another' : 'Link a computer'}</h4>
    <div className="finder">
      <div className="finder-head"><b>{found === null ? 'Looking on your network' : found.length ? 'Found on your network' : 'No other computers found'}</b>{found === null ? <span className="spin" /> : <button className="btn" onClick={onFind}><Icon g="E72C" size={13} /> Look again</button>}</div>
      {found !== null && !found.length && <small>Glance has to be open on the other computer, with phone control on, on the same network. {NETWORK_ASK_EACH}</small>}
      {(found ?? []).map(f => (
        <div key={f.address} className="row seticon">
          <span className="rowicon"><Icon g="E7F8" size={15} /></span>
          <span className="rowtext"><b>{f.name}</b><small>{f.address}</small></span>
          {pairing?.address === f.address ? (
            <span className="pinentry">
              <small>Type the 6 digits showing on {f.name}</small>
              <input autoFocus inputMode="numeric" maxLength={6} value={pairing.pin} placeholder="000000" aria-label={`PIN showing on ${f.name}`} onChange={e => onPin(e.target.value.replace(/\D/g, '').slice(0, 6))} onKeyDown={e => { if (e.key === 'Enter') onFinish(); if (e.key === 'Escape') onCancel(); }} />
              <button className="primary" disabled={pairing.pin.length !== 6 || pairing.busy} onClick={onFinish}>Link</button>
              <button className="btn" onClick={onCancel}>Cancel</button>
            </span>
          ) : <button className="primary" onClick={() => onPair(f)}>Pair</button>}
        </div>
      ))}
    </div>
    <button className="linkish" onClick={() => setPaste(!paste)} aria-expanded={paste}>{paste ? 'Hide' : 'Not found? Paste its link instead'}</button>
    {paste && <div className="linkrow">
      <input value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(); }} placeholder="http://192.168.1.50:7420/#..." aria-label="Link from the other computer" spellCheck={false} />
      <button className="primary" onClick={send} disabled={!link.trim()}>Link</button>
    </div>}
    <h4>What a linked computer can do</h4>
    <Can yes={['See which scene, monitors and sound are in use', 'Start scenes, and send or bring back monitors you share', "Change the other one's Glance setup from its page"]}
      no={['See your screens or files', "Link by itself. It needs the 6 digits from the other computer's screen, or its link"]} />
  </>;
}

function Network({ info, askTvs, onAskTvs }: Props) {
  const where = info.address?.replace(/^http:\/\//, '').split(':');
  return <>
    <h4>This {PC}</h4>
    <dl className="facts">
      <div><dt>Address</dt><dd>{where?.[0] ?? 'No home network found'}</dd></div>
      <div><dt>Port</dt><dd>{where?.[1] ?? '7420'}<small>Phones, linked computers and other devices</small></dd></div>
      <div><dt>Search port</dt><dd>7421<small>Computers use it to find each other</small></dd></div>
      <div><dt>Phone control</dt><dd>{info.on ? 'On' : 'Off'}</dd></div>
    </dl>
    <p className="note">This is the address on your home network, even while a VPN is on. Some VPNs block devices at home, and then a phone cannot connect until the VPN is off. {NETWORK_ASK}</p>
    {OS === 'linux' && <p className="note">With firewalld (Fedora and others):<code className="cmd">sudo firewall-cmd --permanent --add-port=7420/tcp --add-port=7421/udp && sudo firewall-cmd --reload</code>With ufw (Ubuntu and others):<code className="cmd">sudo ufw allow 7420/tcp && sudo ufw allow 7421/udp</code></p>}
    <Demo anim="suggestion" title="What knowing about the TV gets you" points={['When the TV turns on, Glance offers your TV scene', 'Scenes that need the TV warn you while it is off', 'Sound can follow the scene to the TV and back']} />
    <Choice name="tv" icon="E7F4" title="How Glance knows a TV is off" value={askTvs ? 'on' : 'off'} onChange={v => onAskTvs(v === 'on')} options={[
      { id: 'on', title: 'Ask the TV', text: 'Glance asks the TV over your network, so a TV in standby shows as switched off', art: Art.tvAsk },
      { id: 'off', title: 'Go by the cable', text: `A TV in standby keeps looking connected, as it does to ${SYSTEM}`, art: Art.tvTrust },
    ]} />
    <p className="note">The first time, Glance tries each address on your network once to find the TV. The TV has to be on the same network as this {PC}, with network control left on in its own settings. Asking works with Sony TVs today. Switching a TV on for a scene works with most network TVs, and you allow it on each TV's own page. A TV that is on Wi-Fi only when awake, or another make, will just show as connected.</p>
  </>;
}
