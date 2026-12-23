// The drawings on the "What next?" cards and in the to-do list. Each one plays a short movement
// while its card is pointed at or focused (see .gart in styles.css), and stands still otherwise.
import type { ReactNode } from 'react';
import type { TaskId } from './guide';

const Svg = ({ id, children }: { id: string; children: ReactNode }) => <svg className={`gart g-${id}`} viewBox="0 0 200 110" aria-hidden="true">{children}</svg>;
/** A screen on a stand, its feet at the bottom of the drawing. */
const Mon = ({ x, y, w, h, cls = 'a-screen', c = '', children }: { x: number; y: number; w: number; h: number; cls?: string; c?: string; children?: ReactNode }) => (
  <g className={c}>
    <rect x={x} y={y} width={w} height={h} rx="4" className={cls} />
    {children}
    <rect x={x + w / 2 - 6} y={y + h} width="12" height="6" className="a-stand" />
    <rect x={x + w / 2 - 12} y={y + h + 6} width="24" height="2.5" rx="1.2" className="a-stand" />
  </g>
);
const POINTER = 'M0 0 l0 18 l5 -4 l4 8 l3 -1.5 l-4 -8 l7 0 z';

export const GuideArt: Record<TaskId, ReactNode> = {
  screens: <Svg id="screens">
    <Mon x={18} y={34} w={70} h={42} c="m1"><text x="53" y="61" className="a-num">1</text></Mon>
    <Mon x={98} y={24} w={84} h={52} c="m2"><text x="140" y="56" className="a-num">2</text></Mon>
  </Svg>,
  // Two screens on the desk, and a third that slides in and lights up.
  scene: <Svg id="scene">
    <Mon x={16} y={38} w={62} h={38} c="m1" /><Mon x={84} y={30} w={72} h={46} c="m2" />
    <g className="m3"><rect x="162" y="38" width="30" height="38" rx="4" className="a-off" strokeDasharray="4 3" /><rect x="162" y="38" width="30" height="38" rx="4" className="a-screen lit" /></g>
    <g className="plus"><circle cx="177" cy="57" r="9" className="a-acc" /><path d="M177 52.5 v9 M172.5 57 h9" className="a-onacc" /></g>
  </Svg>,
  switch: <Svg id="switch">
    <Mon x={24} y={34} w={70} h={42} c="m1" /><Mon x={106} y={34} w={70} h={42} c="m2" />
    <path d={POINTER} className="a-pointer ptr" transform="translate(120 56)" />
  </Svg>,
  // The phone is tapped, a signal crosses, the screen lights.
  phone: <Svg id="phone">
    <rect x="28" y="14" width="44" height="82" rx="9" className="a-light a-edge" />
    <rect x="35" y="28" width="30" height="11" rx="3.5" className="a-acc tap" /><rect x="35" y="44" width="30" height="11" rx="3.5" className="a-onlight" /><rect x="35" y="60" width="30" height="11" rx="3.5" className="a-onlight" />
    <g className="waves"><path d="M82 46 q7 9 0 18" className="a-accline" /><path d="M89 40 q12 15 0 30" className="a-accline" /><path d="M96 34 q17 21 0 42" className="a-accline" /></g>
    <Mon x={116} y={32} w={68} h={42} cls="a-off" /><rect x="116" y="32" width="68" height="42" rx="4" className="a-screen lit" />
  </Svg>,
  // One screen, handed from the computer on the left to the one on the right.
  computer: <Svg id="computer">
    <g><rect x="12" y="34" width="24" height="46" rx="4" className="a-fill" /><circle cx="24" cy="70" r="2.5" className="a-acc" /><rect x="17" y="41" width="14" height="3" rx="1.5" className="a-dim" /></g>
    <g><rect x="152" y="46" width="40" height="26" rx="3" className="a-fill" /><path d="M146 78 h52 l-4 -5 h-44 z" className="a-dim" /></g>
    <path d="M40 57 h20 M132 57 h16" className="a-line" strokeDasharray="3 4" />
    <g className="hand"><Mon x={62} y={32} w={66} h={40} /><path d="M84 52 h22 M100 46 l6 6 l-6 6" className="a-accline" /></g>
  </Svg>,
  cables: <Svg id="cables">
    <rect x="14" y="18" width="42" height="28" rx="5" className="a-fill" /><rect x="14" y="64" width="42" height="28" rx="5" className="a-fill" />
    <Mon x={128} y={30} w={60} h={42} cls="a-off" />
    <path d="M56 32 C92 32 92 44 128 44" className="a-accline cable1" pathLength={1} /><path d="M56 78 C92 78 92 60 128 60" className="cable2" pathLength={1} />
    <circle cx="56" cy="32" r="4" className="a-acc" /><circle cx="56" cy="78" r="4" className="c2dot" /><circle cx="128" cy="44" r="4" className="a-acc" /><circle cx="128" cy="60" r="4" className="c2dot" />
  </Svg>,
  sound: <Svg id="sound">
    <path d="M62 44 h14 l18 -16 v54 l-18 -16 h-14 z" className="a-spk" />
    <g className="waves"><path d="M106 44 q8 11 0 22" className="a-accline" /><path d="M116 36 q15 19 0 38" className="a-accline" /></g>
    <path d="M152 34 l6 12.5 l13.5 2 l-9.8 9.5 l2.3 13.5 l-12 -6.4 l-12 6.4 l2.3 -13.5 l-9.8 -9.5 l13.5 -2 z" className="starshape" />
  </Svg>,
};
