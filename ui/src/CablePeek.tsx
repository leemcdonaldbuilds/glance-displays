// The "Cables" chip on the map. Hovering it shows the whole wiring diagram, with the cables and
// screens this scene does not use faded, so what is and is not connected is clear at a glance.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  // The diagram is drawn full size, then shrunk as a whole until it fits inside the window.
  const card = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const el = card.current;
    if (!show || !el) return;
    const size = () => setFit(Math.min(1, (window.innerWidth - 32) / el.offsetWidth, (window.innerHeight - 32) / el.offsetHeight));
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    window.addEventListener('resize', size);
    return () => { ro.disconnect(); window.removeEventListener('resize', size); };
  }, [show, scene.id]);
  return (
    <div className="cablepeek" onPointerEnter={() => setShow(true)} onPointerLeave={() => setShow(document.body.classList.contains('showpeek'))}>
      <button className="chip" onClick={onOpen} onFocus={() => setShow(true)} onBlur={() => setShow(false)}><Icon g={G.swap} size={12} /> Cables</button>
      {/* The picture that appears on hover cannot be clicked, so the way in to change the cables sits beside the chip. */}
      <button className={`chip editlink ${show ? 'show' : ''}`} onClick={onOpen} tabIndex={show ? 0 : -1} title="Open Computers and cables">Edit cables <Icon g="E76C" size={10} /></button>
      {show && createPortal(
        <div className="peekcard" role="tooltip" ref={card} style={{ transform: `translate(-50%, -50%) scale(${fit})` }}>
          <Wiring key={scene.id} first={false} peek={scene.id} scale={fit} wiring={wiring} displays={displays} scenes={scenes} shots={shots} sounds={sounds} onChange={nothing} onDone={nothing} onMissing={nothing} />
          {/* At the foot, so the chips above the card never sit on top of it. */}
          <small>Cables and sound in {scene.name}. Faded means this scene does not use it. To change them, use Edit cables beside the chip.</small>
        </div>,
        document.body,
      )}
    </div>
  );
}
