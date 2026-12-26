import { SURF, type ColliderTag, type GeoBuilder } from '../geo';
import { AVENUE_WALLS, HOSPITAL, SECTION, atHospital, avenueAt, avenueSide, besideAvenue } from '../south/avenue';
import type { CampusContext } from './context';
import { car, motorbike, wheel } from './props';
import { arcRoof, arcSheet, arch, pane, potted, rails } from './southKit';

/** From the drive-through: cream panels and bands of blue glass, black granite with white lines, and one enormous dark canopy over it all */
const CREAM = '#e9e0cc';
const STONE = '#96999a';
const BLUE = '#3292d2';
const NIGHT = '#22384e';
const SOFFIT = '#d8d0bf';
const CANOPY = '#5b5f62';
/** The granite of the block's steps: a stone of the texture array (materials.ts), not plain gloss */
const GRANITE = 1;

/**
 * The front of the SMVMCH Hospital Block on the avenue. You can walk up either flight of steps and stand under the canopy among the columns; the doors
 * are shut. Its name is in the signs' mesh (southSigns.ts). In the front's own frame: +x north along it, +z out to the avenue
 */
export function hospitalFront(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const { half: L, deep: S, floor: Y, rise, run, steps } = HOSPITAL;
  const solid = (tag: ColliderTag, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => {
    const [x, z] = atHospital((x0 + x1) / 2, (z0 + z1) / 2);
    ctx.colliders.box(tag, x, z, x1 - x0, z1 - z0, y0, y1, HOSPITAL.rot);
  };
  const flight = Math.round(Y / rise) - 1; // treads below the deck
  const lip = flight * run; // how far the deck's edge is cut back at the steps
  /** the stretches of the deck's edge between the steps */
  const fronts: Array<readonly [number, number]> = [[steps[0][1], steps[1][0]], [steps[1][1], L]];

  b.push(HOSPITAL.x, 0, HOSPITAL.z, HOSPITAL.rot);
  // ---- The deck, its black edge with the white lines, the steps cut into it
  b.mat(SURF.PAVER, '#aca598').poly([[-L, -S], [L, -S], [L, -lip], [-L, -lip]], Y);
  solid('low', -L, L, -S, -lip, 0, Y);
  for (const [a, e] of fronts) {
    const [m, w] = [(a + e) / 2, e - a];
    b.mat(SURF.PAVER, '#aca598').poly([[a, -lip], [e, -lip], [e, 0], [a, 0]], Y);
    b.mat(SURF.GLOSS, '#1b1d20', GRANITE).box(m, 0, -lip / 2, w, Y, lip, { top: false, back: false });
    b.mat(SURF.PLASTER, '#dedcd5');
    for (const y of [0.17, 0.43, 0.69]) b.box(m, y, -lip / 2, w + 0.04, 0.07, lip + 0.04, { back: false, top: false });
    b.mat(SURF.GLOSS, '#2b2e32', GRANITE).box(m, Y, -0.14, w + 0.06, 0.06, 0.34);
    solid('low', a, e, -0.9, 0, 0, Y + 0.68);
  }
  for (const [a, e] of steps) {
    for (let k = 0; k <= flight; k++) {
      const front = -k * run;
      b.mat(SURF.GLOSS, '#34373b', GRANITE).quad([a, k * rise, front], [e, k * rise, front], [e, (k + 1) * rise, front], [a, (k + 1) * rise, front]);
      if (k === flight) break;
      b.mat(SURF.GLOSS, '#484c51', GRANITE).poly([[a, front - run], [e, front - run], [e, front], [a, front]], (k + 1) * rise);
      solid('low', a, e, -lip, front, 0, (k + 1) * rise);
    }
  }
  // hedges in the edge where the columns stand, steel rails where the ambulance does
  b.mat(SURF.LEAF, '#587f36');
  for (const [a, e] of [[-11.3, -9.4], [-1.6, 0.8], [6.8, 11.4]]) b.box((a + e) / 2, Y, -0.6, e - a, 0.5, 0.5);
  for (const [a, e] of [[-9.3, -1.7], [11.5, 15.9]]) {
    b.mat(SURF.GLOSS, '#c3c8ca');
    rails(b, [a, Y, -0.2], [e, Y, -0.2], [0.2, 0.36, 0.52]);
  }

  // ---- The face of the building behind it
  const W = -S + 0.3; // its cream panels
  const roof = 13.9;
  b.mat(SURF.PANEL, CREAM, 1.7).quad([-L, Y, W], [L, Y, W], [L, roof, W], [-L, roof, W]);
  for (const [a, e] of [[-L, -7], [3.4, 11.4]]) {
    [[5.5, BLUE], [8.3, NIGHT], [11, BLUE]].forEach(([y, colour], i) => { b.mat(SURF.CURTAIN, colour as string, 21 + i); pane(b, (a + e) / 2, y as number, e - a, 1.35, W + 0.05); });
    b.mat(SURF.PLASTER, '#efece2').box((a + e) / 2, roof, W - 0.2, e - a + 0.4, 0.22, 3, { bottom: true });
  }
  // curved fins stand along the roof's edge on the north side
  b.mat(SURF.GLOSS, '#c9cdd0');
  for (let i = 0; i < 6; i++) b.box(4.2 + i * 1.35, roof + 0.22, W + 0.5, 0.08, 0.62 + 0.1 * i, 2.2);
  // two stone piers and between them the tall blue window with its round head, under a dark hood
  const [ax, ar, ay] = [-1.8, 2.7, 12.2];
  b.mat(SURF.PANEL, STONE, 0.9);
  for (const x of [ax - ar - 1.4, ax + ar + 1.4]) b.box(x, Y, W + 0.3, 1.9, roof + 0.9 - Y, 1.1, { back: false });
  b.mat(SURF.CURTAIN, BLUE, 31);
  pane(b, ax, 4.6, ar * 2, ay - 4.6, W + 0.12);
  arcSheet(b, ax - ar, ax + ar, () => ay, (x) => ay + Math.sqrt(Math.max(0, ar * ar - (x - ax) * (x - ax))), W + 0.12, 10);
  const hood = arch(ax, ay, ar + 0.5, 10);
  b.mat(SURF.PANEL, '#42464a', 1.1);
  arcRoof(b, hood, W - 1, W + 1.3);
  arcRoof(b, arch(ax, ay, ar, 10), W, W + 1.3, true);
  arcSheet(b, ax - ar - 0.5, ax + ar + 0.5, (x) => { const d = ar * ar - (x - ax) * (x - ax); return ay + (d > 0 ? Math.sqrt(d) : 0); }, (x) => ay + Math.sqrt(Math.max(0, (ar + 0.5) ** 2 - (x - ax) ** 2)), W + 1.3, 14);
  // the cream corner tower at the north end, a slot of glass down it and a flat hat on top
  b.mat(SURF.PANEL, CREAM, 1.5).box(13.7, Y, W + 0.2, 4.6, 15.4 - Y, 1.2, { back: false });
  b.box(13.7, roof, W - 1.6, 4.6, 15.4 - roof, 2.6, { front: false });
  b.mat(SURF.CURTAIN, BLUE, 33);
  pane(b, 12.5, 4.8, 0.9, 9.4, W + 0.83);
  b.mat(SURF.PLASTER, '#efece2').box(13.7, 15.4, W - 0.6, 6, 0.26, 4.6, { bottom: true });

  // ---- Under the canopy: glass doors, dark windows, notice boards
  b.mat(SURF.CURTAIN, '#ffffff', 41);
  pane(b, ax, Y, 5.2, 2.5, W + 0.1);
  b.mat(SURF.GLOSS, '#8f9599').box(ax, Y + 2.5, W + 0.14, 5.5, 0.14, 0.3, { bottom: true });
  for (const x of [-13.4, -9.6, 5.4, 9]) { b.mat(SURF.GLOSS, '#232a30'); pane(b, x, Y + 0.95, 2.2, 1.3, W + 0.04); }
  [['#2b6cb0', -7.3], ['#b8364a', 7.2]].forEach(([c, x]) => { b.mat(SURF.PAINT, c as string); pane(b, x as number, Y + 1, 1.1, 1.5, W + 0.05); });

  canopy(b);
  solid('building', -14, 10.8, -S, 1, 4.5, 6);
  solid('building', -17.5, 13.4, -S, 3.4, 5.9, 6.6);
  solid('building', -L, L, -S, -S + 0.9, 0, 4.5);
  // ---- The columns: steel-clad, wider at the head
  b.mat(SURF.PANEL, '#b9b8b1');
  for (const [x, z] of [[-10.4, -0.62], [-5.4, -0.62], [-0.4, -0.62], [7.6, -0.62], [-10.4, -5.6], [-5.4, -5.6], [3.6, -5.6], [9.6, -5.6]]) {
    b.cyl(x, Y, z, 0.34, 0.62, 4.5 - Y, 8, { top: false });
    ctx.colliders.cyl('prop', ...atHospital(x, z), 0.42, 0, 4.5, 8);
  }

  // ---- An ambulance waits at the doors; scooters stand along the wall outside
  b.push(-6.6, Y, -3.1, Math.PI / 2);
  ambulance(b);
  b.pop();
  solid('car', -8.7, -4.5, -4, -2.2, 0, Y + 1.7);
  ['#eceef0', '#1d1f22', '#8e1b1b', '#eceef0', '#22406e'].forEach((c, i) => {
    b.push(8.2 + i * 0.86, 0.05, 0.86, Math.PI - 0.25);
    motorbike(b, c);
    b.pop();
  });
  solid('car', 7.8, 12, 0.2, 1.55, 0, 1.1);
  for (const [x, i] of [[-11.1, 0], [0.55, 1], [7, 2]]) {
    potted(b, x, 0.42, i, 0.05, i === 1 ? '#2f8f8a' : undefined);
    ctx.colliders.cyl('prop', ...atHospital(x, 0.42), 0.24, 0, 1.2, 6);
  }
  b.pop();

  // the deck's two ends: granite, a steel railing on it
  for (const s of [-1, 1]) {
    const end = [atHospital(s * L, 0), atHospital(s * L, -S)];
    b.mat(SURF.GLOSS, '#1b1d20', GRANITE).wallAlong(end, 0.26, 0, Y + 0.05);
    ctx.rails.mat(0, '#9aa1a5');
    ctx.railing(end, Y + 0.05, 0.95);
    ctx.colliders.path('fence', end, 0.26, 0, 4.4);
  }
  ctx.shade.skirt([atHospital(L, 0), atHospital(L, -S), atHospital(-L, -S), atHospital(-L, 0)], 1.1, 0.5, 0.07);
  lawn(ctx);
}

/** The dark canopy: a flat cream ceiling, and round it a deep edge that slopes out and up, highest at its south corner over the avenue */
function canopy(b: GeoBuilder): void {
  const back = -HOSPITAL.deep + 0.3;
  const [x0, x1, z1, y] = [-14, 10.8, 0.9, 4.5];
  const [SF, NF, NB, SB] = [[-17.6, 7, 3.5], [13.5, 5.9, 3.5], [13.5, 5.7, back], [-17.6, 6.4, back]] as const;
  b.mat(SURF.PLASTER, SOFFIT).poly([[x0, back], [x1, back], [x1, z1], [x0, z1]], y, [], true);
  b.mat(SURF.LAMP, '#f6efdc');
  for (const x of [-11.5, -7, -2.5, 2, 6.5]) for (const z of [-5.4, -1.7]) b.box(x, y - 0.03, z, 0.9, 0.03, 0.34, { bottom: true, top: false });
  b.mat(SURF.PANEL, CANOPY, 1.75);
  b.quad([x0, y, z1], [x1, y, z1], NF, SF);
  b.quad([x0, y, back], [x0, y, z1], SF, SB);
  b.quad([x1, y, z1], [x1, y, back], NB, NF);
  const up = (p: readonly [number, number, number]) => [p[0], p[1] + 0.16, p[2]] as const;
  b.mat(SURF.PANEL, '#777b7e');
  b.quad(SF, NF, up(NF), up(SF)).quad(SB, SF, up(SF), up(SB)).quad(NF, NB, up(NB), up(NF));
  b.quad(up(SF), up(NF), up(NB), up(SB));
}

/** Nose towards +z, on the deck: white over blue, a pink line, blue lamps */
function ambulance(b: GeoBuilder): void {
  const [w, l] = [1.5, 3.7];
  b.mat(SURF.GLOSS, '#f3f4f4').box(0, 0.62, -0.25, w, 1.02, l - 0.5, { bottom: true });
  b.quad([-w / 2, 1.06, l / 2], [w / 2, 1.06, l / 2], [w / 2, 1.64, l / 2 - 0.5], [-w / 2, 1.64, l / 2 - 0.5]);
  b.mat(SURF.GLOSS, '#2f6db5').box(0, 0.24, 0, w, 0.62, l, { bottom: true });
  b.mat(SURF.PAINT, '#d8487c').box(0, 0.86, -0.02, w + 0.02, 0.09, l - 0.1, { top: false });
  b.mat(SURF.GLOSS, '#1d242a');
  b.quad([-w / 2 + 0.1, 1.09, l / 2 + 0.005], [w / 2 - 0.1, 1.09, l / 2 + 0.005], [w / 2 - 0.1, 1.55, l / 2 - 0.41], [-w / 2 + 0.1, 1.55, l / 2 - 0.41]);
  for (const s of [-1, 1]) for (const [z, d] of [[0.9, 0.7], [-0.9, 1.3]]) b.box(s * (w / 2 + 0.005), 1.12, z, 0.02, 0.4, d, { front: false, back: false, top: false, left: s < 0, right: s > 0 });
  b.box(0, 1.1, -l / 2 - 0.005, 1.2, 0.42, 0.02, { front: false, top: false, left: false, right: false });
  b.mat(SURF.LAMP, '#4aa0ff').box(0, 1.64, 0.75, 1.1, 0.14, 0.26);
  for (const s of [-1, 1]) for (const z of [-1.1, 1.15]) wheel(b, s * (w / 2 - 0.1), z, 0.3, 0.2, s, 8);
}

/** South of the canopy: the raised lawn with the palms behind its low grey wall, the red and white pylon, and the wing with the cream stair tower */
function lawn(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const g = ctx.chunks.ground;
  const wall = AVENUE_WALLS.lawn;
  b.mat(SURF.PLASTER, '#a9aaa6').wallAlong(wall, 0.3, 0, 0.72);
  b.mat(SURF.CONCRETE, '#c4c2bb').wallAlong(wall, 0.42, 0.72, 0.08);
  ctx.colliders.path('low', wall, 0.36, 0, 0.9);
  ctx.thin.path('fence', wall, 0.36, 0, 4); // you stay on the footpath; the camera sees over
  ctx.shade.skirt(wall, 0.7, 0.35, 0.065, false);
  const back = avenueSide(-SECTION.wall - 4.4, 127, 153, 6.5);
  g.mat(SURF.GRASS, '#6f9636').poly([...wall.slice(0, -1), ...[...back].reverse()], 0.62);
  b.mat(SURF.LEAF, '#587f36').wallAlong(back, 0.5, 0, 1.2);
  ctx.colliders.path('low', back, 0.5, 0, 1.2);
  g.mat(SURF.PAVER, '#b7afa2').poly([...back, [-54, 153], [-53.6, 124]], 0.03);

  // The red and white pylon stands at the foot of the steps
  const [px, pz] = atHospital(-HOSPITAL.half - 1.5, -1);
  b.push(px, 0, pz, avenueAt(125).heading);
  b.mat(SURF.CONCRETE, '#8b8c8a').box(0, 0, 0, 1.3, 0.95, 0.7);
  b.mat(SURF.GLOSS, '#d9502f').box(0, 0.95, 0, 0.98, 4.5, 0.2);
  b.pop();
  ctx.colliders.box('prop', px, pz, 1.3, 0.7, 0, 5.4, avenueAt(125).heading);

  // the wing's stair tower, a grid of white beams beside it, and two white cars before it
  const [tx, tz, th] = [-52.6, 142.2, 16.2];
  b.mat(SURF.PANEL, CREAM, 1.6).box(tx, 0, tz, 4.6, th, 4.2, { top: false });
  ctx.colliders.box('building', tx, tz, 4.6, 4.2, 0, th);
  b.mat(SURF.CURTAIN, '#4f7fd6', 37);
  b.push(tx, 0, tz, Math.PI / 2);
  pane(b, 0.9, 2, 0.9, 11.6, 2.33);
  b.pop();
  b.mat(SURF.PLASTER, '#cfc4ae').box(tx, th, tz, 6.2, 0.3, 5.8, { bottom: true }).hipRoof(tx, th + 0.3, tz, 6.2, 5.8, 0.9);
  ctx.shade.skirt([[tx - 2.3, tz - 2.1], [tx + 2.3, tz - 2.1], [tx + 2.3, tz + 2.1], [tx - 2.3, tz + 2.1]], 1.2, 0.45, 0.058);
  for (const [x, z, rot] of [[-49.9, 133.6, 1.75], [-50.4, 137.4, 1.55]]) {
    b.push(x, 0.04, z, rot);
    car(b, '#eceef0');
    b.pop();
    ctx.colliders.box('car', x, z, 1.5, 3.4, 0, 1.4, rot);
  }

  // The blue board that shows the way, by the gate
  const [wx, wz] = besideAvenue(151.6, -SECTION.wall - 1.9);
  b.push(wx, 0, wz, avenueAt(151.6).heading + 0.5);
  b.mat(SURF.GLOSS, '#2f62ab').box(0, 0.5, 0, 1.3, 4.4, 0.18);
  b.pop();
}
