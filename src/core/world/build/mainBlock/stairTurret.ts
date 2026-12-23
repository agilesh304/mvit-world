import { SURF, type P2 } from '../../geo';
import { FLOORS, LAYOUT, TURRETS, floorY, wing } from './footprint';
import { PAINT, sheet, shelf, type BlockKit } from './kit';
import { EYE } from './mainBlockOverrides';

const RISE = LAYOUT.levels.floorToFloor;
/** Curved solid band at each level, standing proud of the shell */
const BAND = { h: 1.15, out: 0.3 } as const;
/** Openings: half their width (radians of the shell), their height, how far left the porthole sits and how far the band wraps on past it. A's own are in
 *  EYE.turretA: its top one is taller, with one more band over it */
interface Openings { half: number; h: number; top: number; porthole: number; wrap: number; crown?: P2 }
const OPEN: Openings = { half: 0.54, h: 2.5, top: 2.5, porthole: 0.36, wrap: 1.0 };
const OPEN_A: Openings = { ...OPEN, half: EYE.turretA.half, top: EYE.turretA.top, porthole: EYE.turretA.porthole, wrap: 1.45, crown: EYE.turretA.crown };
/** They belong to the stair's half-landings, so they sit this far above the wing's own floors: the top one ends just over the roof line */
const LANDING = 1.6;

/**
 * An open stair turret at the far corner of each wing: a white shell, open to the stair on every floor, a round porthole beside each opening and
 * a curved solid band under both. `out` is the way the openings look
 */
function turret(k: BlockKit, p: P2, r: number, top: number, out: number, o: Openings): void {
  const { core: b, fine } = k;
  const arc = (rr: number, a0: number, a1: number, seg: number): P2[] => Array.from({ length: seg + 1 }, (_, i): P2 => {
    const a = a0 + ((a1 - a0) * i) / seg;
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  });
  k.at(p[0], 0, p[1], 0, () => {
    // seen from outside, left to right is falling angle (x = cos, z = sin)
    const [oL, oR] = [out + o.half, out - o.half];
    const high = (f: number) => (f === FLOORS - 1 ? o.top : o.h);
    const open = arc(r, oL, oR, 5);
    const closed = arc(r, oR, oL - Math.PI * 2, 16);
    const centre: P2 = [0, 0];
    b.mat(SURF.PLASTER, PAINT.white);
    sheet(b, closed, 0, top, { centre });
    const floors = Array.from({ length: FLOORS }, (_, f) => floorY(f) + LANDING);
    // between the openings the shell is closed: from each head to the next sill
    let from = 0;
    floors.forEach((y, f) => {
      const sill = y + BAND.h;
      sheet(b, open, from, sill, { centre });
      from = sill + high(f);
    });
    sheet(b, open, from, top, { centre });
    // the dark well behind, its stair, and the reveal of each opening
    const well = arc(r - 0.55, oL + 0.1, oR - 0.1, 4);
    const band = (y: number, y1: number) => {
      const [w0, w1] = [oL + o.wrap, oR - 0.12];
      const [face, wall] = [arc(r + BAND.out, w0, w1, 8), arc(r - 0.02, w0, w1, 8)];
      b.mat(SURF.PLASTER, PAINT.white);
      sheet(b, face, y, y1, { centre });
      shelf(b, wall, face, y1, true);
      shelf(b, wall, face, y, false);
      b.quad([wall[0][0], y, wall[0][1]], [face[0][0], y, face[0][1]], [face[0][0], y1, face[0][1]], [wall[0][0], y1, wall[0][1]]);
      b.quad([face[8][0], y, face[8][1]], [wall[8][0], y, wall[8][1]], [wall[8][0], y1, wall[8][1]], [face[8][0], y1, face[8][1]]);
    };
    if (o.crown) band(...o.crown);
    floors.forEach((y, f) => {
      const [y0, y1] = [y + BAND.h, y + BAND.h + high(f)];
      b.mat(SURF.PAINT, '#24282d');
      sheet(b, well, y0 - 0.3, y1 + 0.3);
      b.mat(SURF.PLASTER, '#c4c8ce');
      const back = arc(r - 0.55, oL, oR, 5);
      shelf(b, back, open, y0, true);
      shelf(b, back, open, y1, false);
      b.quad([open[0][0], y0, open[0][1]], [back[0][0], y0, back[0][1]], [back[0][0], y1, back[0][1]], [open[0][0], y1, open[0][1]]);
      b.quad([back[5][0], y0, back[5][1]], [open[5][0], y0, open[5][1]], [open[5][0], y1, open[5][1]], [back[5][0], y1, back[5][1]]);
      // one flight of the stair climbs across the opening
      fine.mat(SURF.CONCRETE, '#8f949a');
      const flight = arc(r - 0.42, oL, oR, 5);
      for (let i = 0; i < 5; i++) {
        const [a, c] = [flight[i], flight[i + 1]];
        const [ya, yc] = [y0 + (i / 5) * (RISE / 2), y0 + ((i + 1) / 5) * (RISE / 2)];
        fine.quad([a[0], ya - 0.12, a[1]], [c[0], yc - 0.12, c[1]], [c[0], yc + 0.16, c[1]], [a[0], ya + 0.16, a[1]]);
      }
      // the curved band: a solid balcony front that wraps on to the left, past the porthole
      band(y, y + BAND.h);
      // the round porthole beside the opening
      const a = oL + o.porthole;
      k.at(Math.cos(a) * (r + 0.015), y + 2.55, Math.sin(a) * (r + 0.015), Math.PI / 2 - a, () => {
        const disc = (g: typeof b, rr: number, z: number, seg: number) => {
          for (let i = 0; i < seg; i += 2) {
            const at = (j: number) => [Math.cos((j / seg) * 2 * Math.PI) * rr, Math.sin((j / seg) * 2 * Math.PI) * rr, z] as const;
            g.quad([0, 0, z], at(i), at(i + 1), at((i + 2) % seg));
          }
        };
        disc(fine.mat(SURF.PAINT, '#b9bfc7'), 0.42, 0.02, 12);
        disc(b.mat(SURF.PAINT, '#3d4650'), 0.33, 0.035, 12);
      });
    });
    b.mat(SURF.PLASTER, PAINT.white).poly(arc(r, 0, Math.PI * 2 * (15 / 16), 15), top);
    k.solid('building', arc(r + 0.04, 0, Math.PI * 2 * (11 / 12), 11), 0, top);
  });
}

export function buildStairTurrets(k: BlockKit): void {
  for (const t of TURRETS) {
    // A's openings look past its end face towards the gazebo (the 2017 photo, through `matchCamera2017`).
    // TODO: verify B's and C's turrets: only their places and heights are measured, so theirs just look outwards past the far corner
    const w = LAYOUT.wings[t.wing].stairTurret;
    const [u, v] = t.wing === 'A' ? [1, -Math.tan((EYE.turretA.off * Math.PI) / 180)] : t.wing === 'B' ? [2, 1.4] : [2, -0.6];
    const [near, far] = [wing(t.wing, [w.u, w.v]), wing(t.wing, [w.u + u, w.v + v])];
    turret(k, t.p, t.r, t.top, Math.atan2(far[1] - near[1], far[0] - near[0]), t.wing === 'A' ? OPEN_A : OPEN);
  }
}
