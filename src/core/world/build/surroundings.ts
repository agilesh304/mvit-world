import { SURF, type P2, type P3 } from '../geo';
import { inWalkable } from '../layout';
import type { CampusContext } from './context';

/**
 * The distant surroundings (the campus drone clip): what lies past the walkable map, seen over the walls and from the Drone view. Open green
 * and khaki fields in a patchwork, a dark treeline of mango and coconut all round the horizon with palms standing proud of it, the long white
 * pitched-roof hall and an oval green pond beyond the north hostels, and a red-roofed rear block. The three square courtyard hostels across
 * the east road are already in `NEIGHBOURS`, and everything south of the campus (the avenue's big blocks, the village) is in south.ts.
 *
 * Everything goes into the ground chunk, which every view draws anyway (and Ground League's skyline shell keeps): **0 draw calls**, about a
 * thousand triangles, no colliders (nothing here can be reached). Pure numbers, so verify can check every piece stays outside the walkable map
 */
const CENTRE: P2 = [0, -45];

/** Field patches: centre, half sizes, turn, colour. Paddy green, sugarcane, fallow red earth and dry grass, like the clip */
export const FIELDS: Array<{ x: number; z: number; w: number; d: number; rot: number; colour: string }> = [
  { x: -150, z: -30, w: 38, d: 60, rot: 0.12, colour: '#6f9a3c' },
  { x: -150, z: -130, w: 42, d: 36, rot: -0.2, colour: '#8aa64a' },
  { x: -206, z: 140, w: 34, d: 34, rot: 0.1, colour: '#7d9440' },
  { x: 18, z: 272, w: 34, d: 24, rot: -0.08, colour: '#93a957' },
  { x: 160, z: 94, w: 28, d: 40, rot: 0.12, colour: '#6c943a' },
  { x: 175, z: -60, w: 40, d: 44, rot: -0.1, colour: '#a7a35b' },
  { x: 175, z: -200, w: 44, d: 34, rot: 0.18, colour: '#7aa043' },
  { x: 40, z: -260, w: 64, d: 30, rot: 0.05, colour: '#6d8a3f' },
  { x: -110, z: -240, w: 46, d: 40, rot: -0.3, colour: '#6f9a3c' },
  { x: -210, z: 20, w: 36, d: 70, rot: 0.04, colour: '#a59d5a' },
];

/** The long white pitched-roof hall, the oval green pond beside it and the red-roofed rear block (all beyond the north hostels) */
export const FAR_HALL = { x: -96, z: -36, length: 48, width: 17, wall: 6.5, ridge: 3.4 };
export const FAR_POND = { x: -98, z: -80, rx: 15, rz: 9 };
export const FAR_BLOCK = { x: -112, z: -128, w: 30, d: 22, floors: 3 };

/** The treeline's radius round the campus at angle `a`, and its height: a steady wobble so it never reads as a ring */
const treeR = (a: number) => 360 + Math.sin(a * 5) * 18 + Math.sin(a * 13 + 1.3) * 7;
/** On the west it keeps this side of the service road and the highway beside it (core/highway: verify holds the two apart), and lets the village road through */
export const WEST_LINE: readonly P2[] = [[-342, -430], [-346, -335], [-351, -240], [-357, -145], [-360, -50], [-346, 45], [-326, 140], [-306, 235], [-286, 330]];
const westAt = (z: number): number => {
  const i = Math.max(1, WEST_LINE.findIndex((q) => q[1] >= z));
  const [a, b] = [WEST_LINE[i - 1], WEST_LINE[i]];
  return a[0] + ((b[0] - a[0]) * Math.max(0, Math.min(1, (z - a[1]) / (b[1] - a[1]))));
};
const treeAt = (a: number, r = treeR(a)): P2 => {
  const [x, z] = [CENTRE[0] + Math.cos(a) * r, CENTRE[1] + Math.sin(a) * r];
  return [Math.max(x, westAt(z)), z];
};
/** Beside the service road it is a hedge, not a wall of trees: the campus shows over it as one rides past */
const lowAt = (a: number): number => {
  const [x, z] = [CENTRE[0] + Math.cos(a) * treeR(a), CENTRE[1] + Math.sin(a) * treeR(a)];
  // and where the village road runs close under it (z up to 260), or it stands there like a green cliff
  return x < westAt(z) + 4 ? 0.3 : x < -120 && z > 180 && z < 280 ? 0.34 : 1;
};
/** Where the village road goes out through it */
export const TREE_GAP = { z0: 150, z1: 190 } as const;
const inGap = ([x, z]: P2): boolean => x < 0 && z > TREE_GAP.z0 && z < TREE_GAP.z1;
const treeH = (a: number) => 9 + Math.sin(a * 23) * 2.2 + Math.sin(a * 61 + 0.7) * 1.4;

export function buildSurroundings(ctx: CampusContext): void {
  const g = ctx.chunks.ground;
  // fields, a hair above the landscape and under every road
  for (const f of FIELDS) {
    const [c, s] = [Math.cos(f.rot), Math.sin(f.rot)];
    const corner = (u: number, v: number): P2 => [f.x + u * c + v * s, f.z - u * s + v * c];
    g.mat(SURF.GRASS, f.colour).poly([corner(-f.w, -f.d), corner(f.w, -f.d), corner(f.w, f.d), corner(-f.w, f.d)], 0.006);
  }

  // the treeline: one wavy band all round, seen from inside (both faces, it is thin), with a darker foot
  const N = 72;
  for (let i = 0; i < N; i++) {
    const [a0, a1] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
    const p = (a: number, y: number): P3 => { const [x, z] = treeAt(a); return [x, y, z]; };
    if (inGap(treeAt((a0 + a1) / 2)) || inGap(treeAt(a0)) || inGap(treeAt(a1))) continue;
    g.mat(SURF.LEAF, i % 3 ? '#35562a' : '#2f4f27');
    const q: [P3, P3, P3, P3] = [p(a0, 0), p(a1, 0), p(a1, treeH(a1) * lowAt(a1)), p(a0, treeH(a0) * lowAt(a0))];
    g.quad(q[0], q[1], q[2], q[3]).quad(q[3], q[2], q[1], q[0]);
  }
  // the woods run up to it on the north and the east: two more bands in front of it, lower and lighter, each its own waves (the balcony clips)
  for (const [r0, h0, hex] of [[300, 9, '#456b30'], [232, 7.5, '#4f7636']] as const) for (let i = 0; i < 30; i++) {
    const at = (k: number, y: (a: number) => number): P3 => {
      const a = -Math.PI * 0.86 + (k / 30) * Math.PI * 1.02;
      const r = r0 + Math.sin(a * 9 + r0) * 10;
      return [CENTRE[0] + Math.cos(a) * r, y(a), CENTRE[1] + Math.sin(a) * r];
    };
    const crest = (a: number) => h0 + Math.sin(a * 31 + r0) * 1.5 + Math.sin(a * 53) * 1.1;
    g.mat(SURF.LEAF, hex);
    const q: [P3, P3, P3, P3] = [at(i, () => 0), at(i + 1, () => 0), at(i + 1, crest), at(i, crest)];
    g.quad(q[0], q[1], q[2], q[3]).quad(q[3], q[2], q[1], q[0]);
  }
  // coconut palms standing proud of the treeline: a slim trunk and a crown of five fronds each
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + Math.sin(i * 3.7) * 0.05;
    const r = treeR(a) - 14 - (i % 3) * 5;
    const [x, z] = treeAt(a, r);
    if (inGap([x, z])) continue;
    const h = 14 + (i % 4) * 1.6;
    g.mat(SURF.PAINT, '#6d5a45').bar([x, 0, z], [x + 0.6, h, z + 0.3], 0.5, 3);
    g.mat(SURF.LEAF, '#3d6b2c');
    for (let k = 0; k < 5; k++) {
      const t = (k / 5) * Math.PI * 2 + i;
      const tip: P3 = [x + 0.6 + Math.cos(t) * 4.2, h - 1.6, z + 0.3 + Math.sin(t) * 4.2];
      const side: P3 = [-Math.sin(t) * 0.9, 0, Math.cos(t) * 0.9];
      const top: P3 = [x + 0.6, h + 0.3, z + 0.3];
      g.quad(top, [tip[0] + side[0], tip[1], tip[2] + side[2]], tip, [tip[0] - side[0], tip[1], tip[2] - side[2]]);
      g.quad([tip[0] - side[0], tip[1], tip[2] - side[2]], tip, [tip[0] + side[0], tip[1], tip[2] + side[2]], top);
    }
  }

  // the long white hall: walls, a pitched white roof with a darker ridge, and gables
  const H = FAR_HALL;
  const [hx, hz, hl, hw] = [H.x, H.z, H.length / 2, H.width / 2];
  g.mat(SURF.PLASTER, '#e9e7e1').box(hx, 0, hz, H.width, H.wall, H.length, { bottom: false, top: false });
  g.mat(SURF.CONCRETE, '#f3f3f0');
  const ridge = H.wall + H.ridge;
  for (const s of [-1, 1]) {
    const [eave, top]: [number, number] = [hx + s * (hw + 0.8), hx];
    const q: [P3, P3, P3, P3] = [[eave, H.wall - 0.3, hz - hl - 0.8], [eave, H.wall - 0.3, hz + hl + 0.8], [top, ridge, hz + hl + 0.8], [top, ridge, hz - hl - 0.8]];
    if (s > 0) g.quad(q[1], q[0], q[3], q[2]);
    else g.quad(q[0], q[1], q[2], q[3]);
  }
  g.mat(SURF.PLASTER, '#dedbd3');
  for (const s of [-1, 1]) {
    const z = hz + s * hl;
    const tri: [P3, P3, P3] = [[hx - hw, H.wall, z], [hx + hw, H.wall, z], [hx, ridge, z]];
    if (s > 0) g.quad(tri[0], tri[1], tri[2], tri[2]);
    else g.quad(tri[1], tri[0], tri[2], tri[2]);
  }
  g.mat(SURF.PAINT, '#9aa3a8').bar([hx, ridge + 0.05, hz - hl - 0.8], [hx, ridge + 0.05, hz + hl + 0.8], 0.35, 3);

  // the oval pond: green water with a dusty rim
  const P = FAR_POND;
  const oval = (rx: number, rz: number, n = 24): P2[] => Array.from({ length: n }, (_, k) => [P.x + Math.cos((k / n) * Math.PI * 2) * rx, P.z + Math.sin((k / n) * Math.PI * 2) * rz]);
  g.mat(SURF.EARTH, '#a38f68').poly(oval(P.rx + 2.2, P.rz + 2.2), 0.01);
  g.mat(SURF.GLOSS, '#5f8f6a').poly(oval(P.rx, P.rz), 0.03);

  // the rear block: three storeys of white with a red tiled roof
  const B = FAR_BLOCK;
  g.mat(SURF.PLASTER, '#efebe3').box(B.x, 0, B.z, B.w, B.floors * 3.4, B.d, { bottom: false, top: false });
  g.mat(SURF.CONCRETE, '#b5553f').box(B.x, B.floors * 3.4, B.z, B.w + 0.6, 0.5, B.d + 0.6, { bottom: false });
}

/** Every piece's own points (for verify): all of them must lie outside the walkable map */
export function surroundingsPoints(): P2[] {
  const pts: P2[] = FIELDS.map((f) => [f.x, f.z]);
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    pts.push([FAR_HALL.x + (dx * FAR_HALL.width) / 2, FAR_HALL.z + (dz * FAR_HALL.length) / 2]);
    pts.push([FAR_BLOCK.x + (dx * FAR_BLOCK.w) / 2, FAR_BLOCK.z + (dz * FAR_BLOCK.d) / 2]);
    pts.push([FAR_POND.x + dx * FAR_POND.rx, FAR_POND.z + dz * FAR_POND.rz]);
  }
  return pts;
}
export const surroundingsOutside = (): boolean => surroundingsPoints().every(([x, z]) => !inWalkable(x, z));
