import { SURF, type P2 } from '../geo';
import { ARCH_GATE, GATE_BAY, GATE_DOOR, GATE_HALF, GATE_SIDE, atGate } from '../south/avenue';
import type { CampusContext } from './context';

/** Its colours, from the drive-through: grey and white composite panels, an olive-grey roof, a pale terracotta (their photo of May 2025), glass full of sky */
const GREY = '#a3a69f';
const SILVER = '#dcdedb';
const ROOF = '#8d8777';
const CLAY = '#c98d72';
const GLASS = '#3fb3cf';
const STEEL = '#c3c8ca';

/**
 * The Sri Manakula Vinayagar Arch Gate. Its lettering (Medical College and Hospital, English over one way in, Tamil over the other) is in the signs'
 * mesh (southSigns.ts). In the gate's own frame: +x east, +z out to the main road
 */
export function archGate(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const G = ARCH_GATE;
  const D = G.depth;
  const [HEAD, LIP, TOP] = [6.1, 6.72, 7.5]; // over the glass; the white lip under the roof's slope; the roof's edge
  const mid = GATE_SIDE + G.side / 2;
  const [door0, door1] = [GATE_DOOR.x - GATE_DOOR.w / 2, GATE_DOOR.x + GATE_DOOR.w / 2];

  b.push(G.x, 0, G.z, G.rot);
  for (const s of [-1, 1]) {
    // the terracotta block, open below for people, with the three white lines across it and a white frame round the door
    b.mat(SURF.PANEL, CLAY, 1.3).box(s * mid, 2.78, 0, G.side, HEAD - 2.78, D, { top: false, bottom: true });
    b.box((s * (door1 + 0.1 + GATE_HALF)) / 2, 0, 0, GATE_HALF - door1 - 0.1, 2.78, D, { top: false });
    b.mat(SURF.PLASTER, '#ecebe4');
    for (const y of [4.1, 4.42, 4.74]) b.box(s * mid, y, 0, G.side + 0.08, 0.1, D + 0.1, { bottom: true });
    b.mat(SURF.PANEL, SILVER);
    for (const x of [door0 - 0.08, door1 + 0.08]) b.box(s * x, 0, 0, 0.16, 2.5, D + 0.22, { top: false });
    b.box(s * GATE_DOOR.x, 2.5, 0, GATE_DOOR.w + 0.32, 0.3, D + 0.22, { bottom: true });
    // the strip of glass beside it, and the white leg and lintel that frame the way for traffic
    b.mat(SURF.CURTAIN, GLASS, 3 + s).box((s * (GATE_BAY + G.leg + GATE_SIDE)) / 2, 0, 0, G.glass, HEAD, D - 0.2, { top: false, left: false, right: false });
    b.mat(SURF.PANEL, SILVER).box(s * (GATE_BAY + G.leg / 2), 0, 0, G.leg, G.clear, D + 0.7, { top: false });
    b.mat(SURF.PANEL, SILVER, 1.5).box((s * (1.2 + GATE_BAY + G.leg)) / 2, G.clear, 0, GATE_BAY + G.leg - 1.2, 0.36, D + 0.7, { bottom: true, left: s < 0, right: s > 0 });
    b.mat(SURF.LAMP, '#f3eee0');
    for (const x of [2.7, 4.6]) b.box(s * x, G.clear - 0.04, 0, 0.42, 0.04, 0.42, { bottom: true, top: false });
    // the glass over it: plain on the campus's side, the printed name over it on the road's
    b.mat(SURF.CURTAIN, GLASS, 7 + s).box((s * (1.2 + GATE_BAY + G.leg)) / 2, G.clear + 0.36, 0, GATE_BAY + G.leg - 1.2, HEAD - G.clear - 0.36, D - 0.2, { top: false, left: false, right: false });
  }

  // ---- The roof: a band with white brackets, a white lip, and a broad edge that slopes out and up all round
  b.mat(SURF.PANEL, ROOF, 1.45).box(0, HEAD, 0, GATE_HALF * 2 + 0.1, LIP - HEAD, D + 0.2, { top: false, bottom: true });
  b.mat(SURF.PLASTER, '#ecebe4');
  for (let x = 1.95; x < GATE_HALF; x += 1.42) for (const s of [-1, 1]) for (const f of [-1, 1]) {
    b.box(s * x, HEAD + 0.05, f * (D / 2 + 0.27), 0.22, 0.46, 0.34, { top: false, bottom: true, front: f > 0, back: f < 0 });
  }
  b.box(0, LIP, 0, GATE_HALF * 2 + 0.7, 0.1, D + 0.8, { bottom: true });
  const [x0, x1, z0, z1, y0] = [GATE_HALF + 0.35, GATE_HALF + 1.5, D / 2 + 0.4, D / 2 + 1.55, LIP + 0.1];
  b.mat(SURF.PANEL, ROOF, 1.55);
  b.quad([-x0, y0, z0], [x0, y0, z0], [x1, TOP, z1], [-x1, TOP, z1]).quad([x0, y0, -z0], [-x0, y0, -z0], [-x1, TOP, -z1], [x1, TOP, -z1]);
  b.quad([x0, y0, z0], [x0, y0, -z0], [x1, TOP, -z1], [x1, TOP, z1]).quad([-x0, y0, -z0], [-x0, y0, z0], [-x1, TOP, z1], [-x1, TOP, -z1]);
  b.mat(SURF.PLASTER, '#ecebe4').box(0, TOP, 0, x1 * 2, 0.12, z1 * 2);

  // ---- The middle pier: grey panels with short fins, its two ends sloping out as white fins with blue glass and a ladder of steel crosses between
  const [T, H, F, Z] = [7.15, G.pier / 2, G.foot, 3.0];
  const at = (y: number) => F - ((F - Z) * y) / T;
  b.mat(SURF.PANEL, GREY, 1.25);
  for (const s of [-1, 1]) b.quad([s * H, 0, s * F], [s * H, 0, -s * F], [s * H, T, -s * Z], [s * H, T, s * Z], [[0, 0], [F * 2, 0], [F + Z, T], [F - Z, T]]);
  b.poly([[-H, -Z], [H, -Z], [H, Z], [-H, Z]], T);
  b.mat(SURF.PAINT, '#e2e4e1');
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) {
    const y = 2.5 + (i % 4) * 0.98 + (i % 3) * 0.12;
    const z = -3 + i * 0.6;
    if (Math.abs(z) < at(y) - 0.7) b.box(s * (H + 0.05), y, z, 0.1, 0.07, 0.62, { left: s < 0, right: s > 0, bottom: true });
  }
  // the guard's window, on both ways through, and its counter
  for (const s of [-1, 1]) {
    b.mat(SURF.GLOSS, '#22282c').box(s * (H + 0.02), 1.02, 1.5, 0.06, 1.1, 1.7, { left: s < 0, right: s > 0 });
    b.mat(SURF.GLOSS, STEEL).box(s * (H + 0.14), 0.94, 1.5, 0.3, 0.07, 1.9, { bottom: true });
  }
  for (const f of [0, Math.PI]) {
    b.push(0, 0, 0, f);
    const [w0, w1, R] = [0.84, H + 0.04, 0.42];
    b.mat(SURF.PANEL, SILVER);
    for (const k of [-1, 1]) {
      const [l, r] = k > 0 ? [w0, w1] : [-w1, -w0];
      b.quad([l, 0, F + 0.05], [r, 0, F + 0.05], [r, T, Z + 0.05], [l, T, Z + 0.05]);
      b.quad([k * w0, 0, F + 0.05 - (k > 0 ? R : 0)], [k * w0, 0, F + 0.05 - (k > 0 ? 0 : R)], [k * w0, T, Z + 0.05 - (k > 0 ? 0 : R)], [k * w0, T, Z + 0.05 - (k > 0 ? R : 0)]);
    }
    b.mat(SURF.CURTAIN, '#46b4ea', 11).quad([-w0, 0, F - R], [w0, 0, F - R], [w0, T, Z - R], [-w0, T, Z - R]);
    b.mat(SURF.GLOSS, STEEL);
    for (let i = 0; i < 8; i++) {
      const [y, e] = [0.95 + i * 0.72, 0.95 + i * 0.72 + 0.64];
      b.bar([-w0, y, at(y) - 0.12], [w0, e, at(e) - 0.12], 0.07, 4).bar([w0, y, at(y) - 0.12], [-w0, e, at(e) - 0.12], 0.07, 4);
    }
    b.pop();
  }

  // ---- The steel gates, pushed back: one leaf along the pier, one along the white leg
  const leaf = (x: number, a: number, e: number) => {
    b.mat(SURF.GLOSS, STEEL);
    for (const y of [0.1, 0.62, 1.78]) b.bar([x, y, a], [x, y, e], 0.08, 4);
    for (const z of [a, e]) b.bar([x, 0.05, z], [x, 1.9, z], 0.09, 4);
    ctx.rails.mat(0, STEEL);
    ctx.railing([atGate(x, a), atGate(x, e)], 0.12, 1.66, 0.9);
    ctx.colliders.path('gate', [atGate(x, a), atGate(x, e)], 0.1, 0, 1.95);
  };
  for (const s of [-1, 1]) {
    leaf(s * (H + 0.2), -0.7, -4);
    leaf(s * (GATE_BAY - 0.06), -1.9, -4.3);
  }
  b.pop();

  // ---- What stops you
  const solid = (x: number, z: number, w: number, d: number, y0s: number, y1: number) => {
    const [wx, wz] = atGate(x, z);
    ctx.colliders.box('gate', wx, wz, w, d, y0s, y1, G.rot);
    if (y0s) return;
    const foot: P2[] = [atGate(x - w / 2, z - d / 2), atGate(x + w / 2, z - d / 2), atGate(x + w / 2, z + d / 2), atGate(x - w / 2, z + d / 2)];
    ctx.shade.skirt(foot, 0.8, 0.45, 0.075);
  };
  solid(0, 0, G.pier + 0.1, F * 2 + 0.1, 0, 2.2);
  solid(0, 0, G.pier + 0.1, (F + Z) * 0.98, 2.2, T);
  solid(0, 0, GATE_HALF * 2 + 1.4, D + 1.4, G.clear, TOP + 0.1);
  for (const s of [-1, 1]) {
    solid((s * (GATE_BAY + door0)) / 2, 0, door0 - GATE_BAY, D + 0.7, 0, G.clear);
    solid((s * (door1 + GATE_HALF)) / 2, 0, GATE_HALF - door1, D + 0.2, 0, G.clear);
    solid(s * GATE_DOOR.x, 0, GATE_DOOR.w + 0.3, D + 0.2, 2.5, G.clear);
  }
}
