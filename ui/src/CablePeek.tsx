// The "Cables" chip on the map. Hovering it shows the whole wiring diagram, with the cables and
// screens this scene does not use faded, so what is and is not connected is clear at a glance.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Display, Scene, Wiring as W } from './data';
import { G, Icon } from './bits';
import Wiring from './Wiring';

interface Props {
  scene: Scene; displays: Display[]; wiring: W; scenes: Scene[];
  shots: Record<string, string>;
  sounds: { id: string; name: string; default: boolean }[];
  onOpen: () => void;
}

export default function CablePeek({ scene, displays, wiring, scenes, shots, sounds, onOpen }: Props) {
  const [show, setShow] = useState(() => document.body.classList.contains('showpeek'));
  // Lets a test switch pin the preview open so it can be looked at without a mouse.
  useEffect(() => { const pin = () => setShow(true); window.addEventListener('glance-peek', pin); return () => window.removeEventListener('glance-peek', pin); }, []);
  const nothing = () => {};
  return (
    <div className="cablepeek" onPointerEnter={() => setShow(true)} onPointerLeave={() => setShow(document.body.classList.contains('showpeek'))}>
      <button className="chip" onClick={onOpen} onFocus={() => setShow(true)} onBlur={() => setShow(false)}><Icon g={G.swap} size={12} /> Cables</button>
      {show && createPortal(
        <div className="peekcard" role="tooltip">
          <small>Cables and sound in {scene.name}. Faded means this scene does not use it. Click the chip to edit.</small>
          <Wiring key={scene.id} first={false} peek={scene.id} wiring={wiring} displays={displays} scenes={scenes} shots={shots} sounds={sounds} onChange={nothing} onDone={nothing} onMissing={nothing} />
        </div>,
        document.body,
      )}
    </div>
  );
}
