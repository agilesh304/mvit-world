import { SURF, type ColliderTag, type GeoBuilder } from '../geo';
import { HOSPITAL, atHospital } from '../south/avenue';
import type { CampusContext } from './context';
import { motorbike, wheel } from './props';
import { arcRoof, arcSheet, bush, disc, pane, potted, rails } from './southKit';

/**
 * Its place, length and the canopy's outline from the satellite pictures; the rest from the drone's picture of the front and the drive-through: bands of vivid blue glass that step out over cream panels, between two grey portal fins a middle
 * of pale pink cladding round one tall blue window under a steel hood, black granite with white lines, and one enormous dark canopy before it all
 */
const CREAM = '#ece4d0';
const CLADDING = '#dcbfa9';
const STEEL = '#7f868c';
const BLUE = '#0c74dc';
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
  const { half: L, deep: S, floor: Y, rise, run, steps, ends } = HOSPITAL;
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

  // ---- The face of the building behind it: its two wings run on over the yards either side of the deck
  const W = -S + 0.3;
  const [ax, out, C] = [HOSPITAL.axis, HOSPITAL.portal, -S + HOSPITAL.face];
  ribbonWing(b, ax + out, ends[1], W, 0, [ends[1] - 14.4, ends[1] - 0.4]);
  ribbonWing(b, ends[0], ax - out, W, 0, [ends[0] + 0.4, ends[0] + 14.4]);
  // dark windows and glass doors on the yards
  for (const [x, w, y0, h] of [[19.4, 3.4, 0, 1.95], [24.4, 2.4, 0.8, 1.05], [29, 2.4, 0.8, 1.05], [-19.6, 2.4, 0.8, 1.05], [-24, 3.4, 0, 1.95]]) { b.mat(SURF.GLOSS, '#232a30'); pane(b, x, y0, w, h, W + 0.09); }
  middle(b, ax, C, Y);
  for (const s of [-1, 1]) solid('building', ax + s * out - 0.45, ax + s * out + 0.45, -S, C + 1.5, 0, 4.5);

  // ---- Under the canopy: glass doors, dark windows, notice boards; at the north end a smaller way in, shrubs along the wall
  b.mat(SURF.CURTAIN, '#ffffff', 41);
  pane(b, ax, Y, 5.2, 2.5, C + 0.05);
  b.mat(SURF.GLOSS, '#8f9599').box(ax, Y + 2.5, C + 0.09, 5.5, 0.14, 0.3, { bottom: true });
  for (const x of [ax - 5.2, ax + 5.2]) { b.mat(SURF.GLOSS, '#232a30'); pane(b, x, Y + 0.95, 2.2, 1.3, C + 0.04); }
  [['#2b6cb0', -13.6], ['#b8364a', -9.4]].forEach(([c, x]) => { b.mat(SURF.PAINT, c as string); pane(b, x as number, Y + 1, 1.1, 1.5, W + 0.09); });
  b.mat(SURF.CURTAIN, '#ffffff', 43);
  pane(b, 12.4, Y, 2.3, 2.3, W + 0.1);
  b.mat(SURF.PANEL, '#6b7075', 0).box(12.4, Y + 2.36, W + 0.75, 3.2, 0.16, 1.5, { bottom: true, back: false });
  for (const [x, c] of [[8.9, '#6a9a3a'], [9.8, '#5c8a34'], [10.6, '#76a43e'], [14.2, '#5c8a34'], [15.1, '#6a9a3a']] as const) bush(b, x, Y, W + 0.5, 0.36, 0.52, c);

  canopy(b);
  solid('building', -14, 11.4, -S, 0.4, 4.5, 6);
  solid('building', -16.6, 14.4, -S, 2.3, 5.9, 6.6);
  solid('building', -L, L, -S, -S + 0.9, 0, 4.5);
  // ---- The columns: steel-clad, wider at the head
  b.mat(SURF.PANEL, '#b9b8b1');
  for (const [x, z] of [[-10.4, -0.62], [-5.4, -0.62], [-0.4, -0.62], [7.6, -0.62], [-10.4, -6], [-5.4, -6], [-0.9, -6], [7.4, -6]]) {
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
  corner(ctx);
}

/** One of the front's two wings from x0 to x1, standing on y0 (the satellite: 22 long each, a violet hipped roof over its outer end): five bands of blue glass, each a hand further out than the one below, cream panels sloping out between
 * them, a steel band on top with thin curved fins and white rails, and set back on the roof (`store`: from where to where) a top storey with white studs */
function ribbonWing(b: GeoBuilder, x0: number, x1: number, z: number, y0: number, store?: readonly [number, number]): void {
  const w = x1 - x0;
  const m = (x0 + x1) / 2;
  const [first, pitch, glass, step] = [2.1, 2.52, 1.2, 0.26];
  const line: Array<readonly [number, number]> = [[y0, z + 0.05]]; // the wing's section: height, how far out
  b.mat(SURF.PANEL, CREAM, 1.7);
  pane(b, m, y0, w, first - y0, z + 0.05);
  for (let k = 0; k < 5; k++) {
    const [y, at] = [first + k * pitch, z + 0.05 + k * step];
    const [up, next] = k < 4 ? [y + pitch, at + step] : [y + glass + 0.42, at + 0.1];
    b.mat(SURF.CURTAIN, BLUE, 21 + k + (x0 > 0 ? 0 : 9));
    pane(b, m, y, w, glass, at);
    b.mat(SURF.PANEL, CREAM, 0.85).quad([x0, y + glass, at], [x1, y + glass, at], [x1, up, next], [x0, up, next], [[x0, 0], [x1, 0], [x1, 1], [x0, 1]]);
    line.push([y, at], [y + glass, at], [up, next]);
  }
  const [yTop, zTop] = line[line.length - 1];
  const crown = 14.75; // over the parapet of the block behind
  b.mat(SURF.PANEL, '#8d949a', 1.7).box(m, yTop, zTop - 1, w, crown - yTop, 2.1, { bottom: true });
  for (const s of [-1, 1]) {
    const x = s < 0 ? x0 : x1;
    b.mat(SURF.PANEL, CREAM, 0);
    for (let i = 0; i < line.length - 1; i++) {
      const [[ya, za], [ye, ze]] = [line[i], line[i + 1]];
      if (s > 0) b.quad([x, ya, za], [x, ya, z - 0.4], [x, ye, z - 0.4], [x, ye, ze]);
      else b.quad([x, ya, z - 0.4], [x, ya, za], [x, ye, ze], [x, ye, z - 0.4]);
    }
  }
  // the trellis: fins that curve up and back, two rails through them
  const n = Math.max(3, Math.round(w / 1.25));
  b.mat(SURF.GLOSS, '#7b8288');
  for (let i = 0; i <= n; i++) {
    const x = x0 + 0.12 + ((w - 0.24) * i) / n;
    b.bar([x, crown - 0.1, zTop + 0.75], [x, crown + 0.5, zTop - 0.1], 0.15, 4).bar([x, crown + 0.5, zTop - 0.1], [x, crown + 0.75, zTop - 1.2], 0.15, 4);
  }
  b.mat(SURF.GLOSS, '#eceeec');
  for (const [y, at] of [[crown + 0.28, zTop + 0.4], [crown + 0.72, zTop - 0.5]]) b.bar([x0, y, at], [x1, y, at], 0.07, 4);
  if (!store) return;
  const [a, e] = store;
  b.mat(SURF.PANEL, CREAM, 1.5).box((a + e) / 2, 13.75, z - 2.7, e - a, 2.95, 4, {});
  b.mat(SURF.PLASTER, '#ffffff');
  for (let x = a + 0.9; x < e - 0.3; x += 1.55) disc(b, x, 15.75, 0, 0.26, z - 0.68, 4);
  b.mat(SURF.PLASTER, '#b6b9e0').hipRoof((a + e) / 2, 16.7, z - 2, e - a + 0.8, 5.8, 1.1);
}

/** Between the wings: the two portal fins with a square hole at the top, pink cladding with a round window each side, and the tall window under its hood */
function middle(b: GeoBuilder, ax: number, z: number, y0: number): void {
  const { portal: out } = HOSPITAL;
  const [glass, louvre, top, half] = [2.5, 4.35, 13.75, 4.75];
  const over = (x: number, y: number, rise: number) => y + rise * (1 - ((x - ax) / half) ** 2);
  const boards = (x: number, w: number, y: number, h: number) => b.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], [[y, 0], [y, w], [y + h, w], [y + h, 0]]);
  for (const s of [-1, 1]) {
    const [c, w] = [ax + (s * (louvre + out - 0.4)) / 2, out - 0.4 - louvre];
    b.mat(SURF.PANEL, CLADDING, 0.42);
    boards(c, w, y0, 12.7 - y0);
    b.mat(SURF.PANEL, '#e6d3c2', 0);
    pane(b, c, 12.7, w, top - 12.7, z);
    b.mat(SURF.PLASTER, '#f3f0ea').box(c, top, z - 0.35, w, 0.2, 0.9, { bottom: true });
    b.mat(SURF.PLASTER, '#a98d79').box(c, 12.62, z + 0.02, w, 0.08, 0.06, { back: false });
    b.mat(SURF.PLASTER, '#ffffff');
    for (let i = 0; i < 3; i++) disc(b, c + (i - 1) * 0.98, 13.2, 0, 0.3, z + 0.03, 4);
    b.mat(SURF.PLASTER, '#8f7f74');
    disc(b, c, 11.5, 0.44, 0.54, z + 0.03, 14);
    b.mat(SURF.CURTAIN, BLUE, 35);
    disc(b, c, 11.5, 0, 0.45, z + 0.02, 14);
    b.mat(SURF.PANEL, '#90969b', 0.2);
    boards(ax + (s * (glass + louvre)) / 2, louvre - glass, y0, 13.2 - y0);
    // the fin: a post, and at its head a square frame open to the sky behind
    const x = ax + s * out;
    b.mat(SURF.PANEL, STEEL, 0).box(x, y0, z + 0.45, 0.8, 13 - y0, 2.1);
    for (const at of [z - 0.42, z + 1.32]) b.box(x, 13, at, 0.8, 1.35, 0.36, { top: false });
    b.box(x, 14.35, z + 0.45, 0.8, 0.5, 2.1, { bottom: true });
  }
  b.mat(SURF.CURTAIN, BLUE, 31);
  pane(b, ax, 4.4, glass * 2, 8.6, z + 0.06);
  arcSheet(b, ax - glass, ax + glass, () => 13, (x) => over(x, 13, 1.5), z + 0.06, 8);
  b.mat(SURF.PANEL, '#90969b', 0.2);
  for (const s of [-1, 1]) arcSheet(b, ax + (s < 0 ? -louvre : glass), ax + (s < 0 ? -glass : louvre), () => 13.2, (x) => over(x, 13, 1.5), z, 3);
  // the hood, a shallow arc of steel sheet over the glass and its louvres
  const bow = (y: number, rise: number) => Array.from({ length: 13 }, (_, i) => { const x = ax - half + (half * i) / 6; return [x, over(x, y, rise)] as const; });
  b.mat(SURF.PANEL, '#6c747a', 0.95);
  arcSheet(b, ax - half, ax + half, (x) => over(x, 13, 1.5), (x) => over(x, 14, 1.7), z + 1.1, 12);
  arcRoof(b, bow(14, 1.7), z - 3, z + 1.1);
  arcRoof(b, bow(13, 1.5), z, z + 1.1, true);
  for (const s of [-1, 1]) b.box(ax + s * (half - 0.02), 13, z - 0.95, 0.04, 1, 4.1, { front: false, back: false, bottom: true });
}

/** The dark canopy: a flat cream ceiling, and round it a deep edge that slopes out and up, highest at its south corner over the avenue's kerb. From above it is brown, with a broad pale rim */
function canopy(b: GeoBuilder): void {
  const back = -HOSPITAL.deep + 0.3;
  const [x0, x1, z1, y] = [-14, 11.4, 0.3, 4.5];
  // to the north it runs out to a long point (the drone's picture)
  const [SF, NF, NB, SB] = [[-16.6, 7, 2.4], [14.6, 6.1, 2.2], [13, 5.6, back], [-16.6, 6.4, back]] as const;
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
  b.mat(SURF.PLASTER, '#d9d6cc').quad(up(SF), up(NF), up(NB), up(SB));
  // the brown sheets inside the rim: a point of the roof `s` along and `t` back, a hair over it
  const on = (s: number, t: number) => { const m = (i: 0 | 1 | 2) => (1 - t) * (SF[i] + (NF[i] - SF[i]) * s) + t * (SB[i] + (NB[i] - SB[i]) * s); return [m(0), m(1) + 0.24, m(2)] as const; };
  for (const [s0, s1, c] of [[0.05, 0.36, '#8a4a3c'], [0.36, 0.48, '#4b4543'], [0.48, 0.93, '#5d4c47']] as const) b.mat(SURF.RIBBED, c).quad(on(s0, 0.12), on(s1, 0.12), on(s1, 0.98), on(s0, 0.98));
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

/** South of the canopy: the red and white pylon at the foot of the steps, and at the front's corner over the forecourt the cream stair tower */
function corner(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const [px, pz] = atHospital(-HOSPITAL.half - 1.5, -1);
  b.push(px, 0, pz, 0);
  b.mat(SURF.CONCRETE, '#8b8c8a').box(0, 0, 0, 1.3, 0.95, 0.7);
  b.mat(SURF.GLOSS, '#d9502f').box(0, 0.95, 0, 0.98, 4.5, 0.2);
  b.pop();
  ctx.colliders.box('prop', px, pz, 1.3, 0.7, 0, 5.4);

  const [tx, tz, th] = [-49, 130.2, 16.2];
  b.mat(SURF.PANEL, CREAM, 1.6).box(tx, 0, tz, 4.6, th, 4.4, { top: false });
  ctx.colliders.box('building', tx, tz, 4.6, 4.4, 0, th);
  b.mat(SURF.CURTAIN, '#4f7fd6', 37);
  b.push(tx, 0, tz, 0);
  pane(b, -0.9, 2, 0.9, 11.6, 2.23);
  b.pop();
  b.mat(SURF.PLASTER, '#cfc4ae').box(tx, th, tz, 6.4, 0.3, 6, { bottom: true }).hipRoof(tx, th + 0.3, tz, 6.4, 6, 0.9);
  ctx.shade.skirt([[tx - 2.3, tz - 2.2], [tx + 2.3, tz - 2.2], [tx + 2.3, tz + 2.2], [tx - 2.3, tz + 2.2]], 1.2, 0.45, 0.058);
}
