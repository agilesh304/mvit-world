import { SURF, type P2, type P3 } from '../../geo';
import { LAYOUT, STACK_DOOR, STACK_S, WALL_TOP, YELLOW_S, curveAt, offWall } from './footprint';
import { PAINT, type BlockKit } from './kit';
import { EYE } from './mainBlockOverrides';

const S = LAYOUT.maroonStack;
const LV = LAYOUT.levels;
const W = S.width;
const PITCH = LV.floorToFloor;
/** The front face leans out: how far it stands from the wall at height y */
export const stackDepth = (y: number): number => S.projectionAtBottom + ((y - S.bottomY) / (S.topY - S.bottomY)) * (S.projectionAtTop - S.projectionAtBottom);

/**
 * The maroon stack beside Y3: solid bands with open balconies between them on floors 1 to 4, open to the front and to the tower, closed on the
 * north side. Its foot hangs clear of the ground over a dark doorway you can walk into
 */
function buildStack(k: BlockKit): void {
  const { core: b } = k;
  const [a, e] = [curveAt(STACK_S - W / 2), curveAt(STACK_S + W / 2)];
  k.onWall(a, e, (len) => {
    const front = (x: number, y: number): P3 => [x, y, stackDepth(y)];
    const dark = '#38131c';
    const bands = [...S.openLevels.map((_, i) => [S.bottomY + i * PITCH, S.bottomY + i * PITCH + S.bandHeight]), [S.bottomY + S.openLevels.length * PITCH, S.topY]];
    const T = 0.16; // parapet thickness
    for (const [y0, y1] of bands) {
      const [d0, d1] = [stackDepth(y0), stackDepth(y1)];
      b.mat(SURF.PANEL, PAINT.maroon, 0.85);
      b.quad(front(0, y0), front(len, y0), front(len, y1), front(0, y1), [[0, y0], [len, y0], [len, y1], [0, y1]]);
      b.quad([0, y0, 0], front(0, y0), front(0, y1), [0, y1, 0], [[0, y0], [d0, y0], [d1, y1], [0, y1]]);
      b.mat(SURF.PAINT, '#6a1827').quad([0, y0, 0], [len, y0, 0], [len, y0, d0], [0, y0, d0]);
      // the parapet's top edge, and the balcony's dark floor behind it (seen from the drone)
      b.mat(SURF.PAINT, PAINT.maroon).quad([0, y1, d1], [len, y1, d1], [len, y1, d1 - T], [0, y1, d1 - T]);
      b.quad([0, y1, d1 - T], [T, y1, d1 - T], [T, y1, 0], [0, y1, 0]);
      b.mat(SURF.PAINT, y1 === S.topY ? '#7a2032' : dark).quad([T, y1 - 0.02, d1 - T], [len, y1 - 0.02, d1 - T], [len, y1 - 0.02, 0], [T, y1 - 0.02, 0]);
    }
    // the closed north side, one leaning sheet
    b.mat(SURF.PANEL, PAINT.maroon, 0.85);
    b.quad(front(len, S.bottomY), [len, S.bottomY, 0], [len, S.topY, 0], front(len, S.topY), [[0, S.bottomY], [stackDepth(S.bottomY), S.bottomY], [stackDepth(S.topY), S.topY], [0, S.topY]]);
    b.mat(SURF.PAINT, '#54121f').quad([len - T, S.bottomY, 0], [len - T, S.bottomY, stackDepth(S.bottomY)], [len - T, S.topY, stackDepth(S.topY)], [len - T, S.topY, 0]);
    // the two front corner posts lean with it
    b.mat(SURF.PAINT, PAINT.maroon);
    for (const x of [0.19, len - 0.19]) b.bar([x, S.bottomY, stackDepth(S.bottomY) - 0.19], [x, S.topY, stackDepth(S.topY) - 0.19], 0.52, 4);
    // what you see through the openings: the building's own wall in the stack's shade, a yellow strip and a window on every balcony
    S.openLevels.forEach((f, i) => {
      const y = S.bottomY + i * PITCH + S.bandHeight;
      const h = PITCH - S.bandHeight;
      b.mat(SURF.PLASTER, '#a9a6a0').quadShaded([0, y, 0.02], [len, y, 0.02], [len, y + h, 0.02], [0, y + h, 0.02], [0.95, 0.8, 0.5, 0.62]);
      b.mat(SURF.PLASTER, PAINT.yellow).quadShaded([0.95, y, 0.035], [1.6, y, 0.035], [1.6, y + h, 0.035], [0.95, y + h, 0.035], [0.95, 0.9, 0.55, 0.6]);
      b.mat(SURF.WINDOW, '#ffffff', 900 + f).quad([1.7, y, 0.035], [len - 0.25, y, 0.035], [len - 0.25, y + 1.45, 0.035], [1.7, y + 1.45, 0.035], [[0, 0], [1.32, 0], [1.32, 0.66], [0, 0.66]]);
      for (const h of [0.22, 0.5]) {
        const z = stackDepth(y + h) - 0.12;
        k.bar(h > 0.4 ? 1 : 2, PAINT.steel, [0.3, y + h, z], [len - 0.3, y + h, z], 0.06);
        k.bar(2, PAINT.steel, [0.1, y + h, 0.05], [0.1, y + h, z - 0.2], 0.06);
      }
    });

    // ---- Under it: the wall round the dark doorway, and the doorway itself
    const c = len / 2;
    const { half, depth, head } = STACK_DOOR;
    b.mat(SURF.PLASTER, PAINT.white);
    b.quad([0, 0, 0], [c - half, 0, 0], [c - half, S.bottomY, 0], [0, S.bottomY, 0]);
    b.quad([c + half, 0, 0], [len, 0, 0], [len, S.bottomY, 0], [c + half, S.bottomY, 0]);
    b.quad([c - half, head, 0], [c + half, head, 0], [c + half, S.bottomY, 0], [c - half, S.bottomY, 0]);
    b.mat(SURF.PLASTER, '#4d5157');
    b.quad([c - half, 0, 0], [c - half, 0, -depth], [c - half, head, -depth], [c - half, head, 0]);
    b.quad([c + half, 0, -depth], [c + half, 0, 0], [c + half, head, 0], [c + half, head, -depth]);
    b.mat(SURF.PLASTER, '#33373d').quad([c - half, 0, -depth], [c + half, 0, -depth], [c + half, head, -depth], [c - half, head, -depth]);
    b.poly([[c - half, 0], [c + half, 0], [c + half, -depth], [c - half, -depth]], head, [], true);
    b.mat(SURF.CONCRETE, '#8a8580').poly([[c - half, 0], [c + half, 0], [c + half, -depth], [c - half, -depth]], 0.1);
    k.solid('building', [[0, 0], [len, 0], [len, stackDepth(S.bottomY) + 0.1], [0, stackDepth(S.bottomY) + 0.1]], S.bottomY, S.topY);
  });
  // its wall above the stack
  k.onWall(a, e, (len) => {
    b.mat(SURF.PLASTER, PAINT.white).quad([0, S.topY - 0.3, 0.01], [len, S.topY - 0.3, 0.01], [len, WALL_TOP, 0.01], [0, WALL_TOP, 0.01]);
  });
}

/**
 * C's roof frame: thin white posts on the pilasters carry one beam. Nearly level from Y1 to the stack, a round arch over the stack, then it
 * climbs steadily to the north end
 */
function buildRoofFrame(k: BlockKit): void {
  const BEAM = { w: 0.4, h: 0.46 };
  const half = BEAM.h / 2;
  const { s: middle, half: R, deep, thick } = EYE.arch;
  const [s0, s1] = [middle - R + thick / 2, middle + R - thick / 2];
  const y1 = LV.pergolaC_beamY_at_Y1 - half;
  const y7 = LV.pergolaC_beamY_at_Y7 - half;
  const dip = y1 - 0.25; // a touch lower where it meets the arch
  const at = (s: number, y: number): P3 => { const p = offWall(curveAt(s - 0.05), curveAt(s + 0.05), 0.05, 0.2); return [p[0], y, p[1]]; };
  const beamY = (s: number) => (s <= s0 ? y1 + ((dip - y1) * s) / s0 : dip + ((y7 - dip) * (s - s1)) / (YELLOW_S[6] - s1));
  const span = (cuts: number[]) => cuts.slice(1).forEach((s, i) => k.bar(0, PAINT.pergola, at(cuts[i], beamY(cuts[i])), at(s, beamY(s)), BEAM.w, BEAM.h));
  span([-0.4, YELLOW_S[1], s0 + 0.1]);
  span([s1 - 0.1, YELLOW_S[3], YELLOW_S[4], YELLOW_S[5], YELLOW_S[6] + 0.35]);
  YELLOW_S.forEach((s, i) => {
    if (i === 2) return; // Y3 stands under the arch's own leg
    const p = at(s, 0);
    const n = curveAt(s);
    k.at(p[0], 0, p[2], Math.atan2(p[0] - n[0], p[2] - n[1]), () => k.box(0, PAINT.pergola, 0, WALL_TOP, 0, 0.42, beamY(s) - WALL_TOP, 0.36));
  });
  // the arch: two legs and a round head, one flat white ribbon as deep as a walkway
  const cy = LV.pergolaC_archTopY - R;
  k.onWall(curveAt(middle - R), curveAt(middle + R), (w) => {
    const N = 14;
    const [z0, z1] = [0.1 - deep / 2, 0.1 + deep / 2];
    const hoop = (r: number): P2[] => [[w / 2 - r, WALL_TOP], ...Array.from({ length: N + 1 }, (_, i): P2 => [w / 2 - Math.cos((i / N) * Math.PI) * r, cy + Math.sin((i / N) * Math.PI) * r]), [w / 2 + r, WALL_TOP]];
    const [outer, inner] = [hoop(R), hoop(R - thick)];
    const b = k.core.mat(SURF.PAINT, PAINT.pergola);
    for (let i = 0; i < outer.length - 1; i++) {
      const [[ax, ay], [bx, by], [cx, cz], [dx, dy]] = [outer[i], outer[i + 1], inner[i + 1], inner[i]];
      b.quad([dx, dy, z1], [cx, cz, z1], [bx, by, z1], [ax, ay, z1]);
      b.quad([ax, ay, z0], [bx, by, z0], [cx, cz, z0], [dx, dy, z0]);
      b.quad([ax, ay, z1], [bx, by, z1], [bx, by, z0], [ax, ay, z0]);
      b.quad([dx, dy, z0], [cx, cz, z0], [cx, cz, z1], [dx, dy, z1]);
    }
  });
}

export function buildMaroonStack(k: BlockKit): void {
  buildStack(k);
  buildRoofFrame(k);
}
