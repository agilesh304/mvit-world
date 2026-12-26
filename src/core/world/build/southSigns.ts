import * as THREE from 'three';
import { GeoBuilder, type P2 } from '../geo';
import { ARCH_GATE, COLLEGE, GATE_SIDE, HOSPITAL, atHospital, besideAvenue } from '../south/avenue';
import { SHOP_FRONTS, shopAt } from '../south/shell';
import { SOUTH_ART, SOUTH_SHEET } from '../south/signArt';
import { YARD } from '../south/yard';

/** The blue pylon on the island between the gate's two ways out: THANK YOU to whoever leaves. Its board is drawn in south.ts */
export const THANKS_BOARD = { x: -41.6, z: 180.2, rot: Math.PI - 0.3, w: 1.36, y0: 0.9, h: 4.6 } as const;

/** The medical college's orange and white board at the north end of its plaza, seen from both ways down the avenue. Drawn in south.ts */
export const MEDICAL_BOARD = { x: -20.4, z: 70.2, rot: 0, w: 1.1 } as const;
/** WAY TO: at the tip of the palms' lawn, where the forecourt narrows to the avenue: it faces whoever comes in by the gate (the drive-through) */
export const WAY_BOARD = (() => { const [x, z] = besideAvenue(135.2, -5.9); return { x, z, rot: -0.14 } as const; })();

/** The printed faces of everything named south of the junction, a hair in front of the boards they are on: part of the campus's one signs' mesh */
export function southSigns(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const face = (art: keyof typeof SOUTH_ART, x: number, y: number, w: number, h: number, z: number) => {
    const [u, v, pw, ph] = SOUTH_ART[art].map((n) => n / SOUTH_SHEET);
    const [u0, u1, v0, v1] = [u + 0.0008, u + pw - 0.0008, 1 - v - ph + 0.0008, 1 - v - 0.0008];
    const uv: [P2, P2, P2, P2] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    b.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], uv);
  };
  const at = (x: number, z: number, rot: number, draw: () => void) => { b.push(x, 0, z, rot); draw(); b.pop(); };

  // the gate's name, over the way in on the left as you come (English) and over the other (Tamil): the whole band of glass
  const G = ARCH_GATE;
  const [g0, g1] = [G.pier / 2 + 0.06, GATE_SIDE];
  const [y0, y1] = [G.clear + 0.36, 6.1];
  at(G.x, G.z, G.rot, () => {
    face('gateEnglish', -(g0 + g1) / 2, y0, g1 - g0, y1 - y0, G.depth / 2 - 0.08);
    face('gateTamil', (g0 + g1) / 2, y0, g1 - g0, y1 - y0, G.depth / 2 - 0.08);
  });
  at(HOSPITAL.x, HOSPITAL.z, HOSPITAL.rot, () => face('hospital', HOSPITAL.axis, HOSPITAL.floor + 2.68, 6.4, 0.45, -HOSPITAL.deep + HOSPITAL.face + 0.1));
  at(COLLEGE.x, COLLEGE.z, COLLEGE.rot, () => face('college', 0, 3.44, 4.2, 0.36, 0.39));
  // over the canteen's open front, towards the globe
  const C = YARD.canteen;
  at(C.board.x, C.z0, Math.PI, () => face('nandhini', 0, C.board.y, C.board.w, C.board.h, 0.11));
  const M = MEDICAL_BOARD;
  for (const turn of [0, Math.PI]) at(M.x, M.z, M.rot + turn, () => face('medical', 0, 3.42, M.w - 0.04, 0.54, 0.11));

  const [px, pz] = atHospital(-HOSPITAL.half - 1.5, -1);
  for (const turn of [0, Math.PI]) at(px, pz, turn, () => face('pylon', 0, 0.97, 0.96, 4.46, 0.11));
  at(WAY_BOARD.x, WAY_BOARD.z, WAY_BOARD.rot, () => face('wayTo', 0, 0.52, 1.26, 4.36, 0.1));
  const T = THANKS_BOARD;
  at(T.x, T.z, T.rot, () => face('thanks', 0, T.y0 + 0.02, T.w - 0.04, T.h - 0.04, 0.1));

  for (const s of SHOP_FRONTS) {
    const p = shopAt(s);
    const f = s.d / 2;
    at(p.x, p.z, p.rot, () => {
      if (s.id === 'rusi') {
        face('rusi', 0.6, s.h + 0.7, 4.9, 1.3, f - 0.68);
        face('rusiRoof', 0.6, s.h + 2.06, 6.4, 0.93, f - 0.7);
      } else face('melting', 0, 3.14, 4.2, 1.4, f + 0.24);
    });
  }
  const g = b.build();
  g.deleteAttribute('color');
  g.deleteAttribute('surf');
  return g;
}
