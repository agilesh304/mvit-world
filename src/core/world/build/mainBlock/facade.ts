import { SURF, type P2 } from '../../geo';
import {
  A_WALLS, C_REAR, C_WALLS, FLOORS, LAYOUT, PLAIN_WALLS, STACK_S, WALL_TOP, Y8, YELLOW_S, curveAt, dist, floorY, lerp2, type Wall,
} from './footprint';
import { PAINT, WEATHER, type BlockKit } from './kit';
import { EYE } from './mainBlockOverrides';

const M = LAYOUT.windowModule;
const CURVE = LAYOUT.facades.C_curved_east;
const REVEAL = M.revealDepth;
/** How far the plain piers stand out of the wall (the pilasters' own projection is measured, this is by eye). A's grey one stands out much further */
const PIER_PROUD = 0.15;
/** Tall slot windows in some yellow pilasters: size by eye from the elevations, one to a floor */
const SLOT = { w: 0.35, y: 1.6, h: 1.05 } as const;
/** The A wing's last bay beside the tower stands about one storey over the roof line */
export const RAISED_TOP = LAYOUT.levels.wingRoofSlabY + LAYOUT.levels.floorToFloor;
const ALL = Array.from({ length: FLOORS }, (_, f) => f);

export interface WindowOptions {
  panes: 2 | 4;
  seed: number;
  floors?: readonly number[];
  /** the ledge runs this far past the window at each end; null leaves it to the caller */
  ledge?: number | null;
  /** the white bar in front of the glass, close up */
  bar?: boolean;
}

/**
 * The window module, used everywhere: sill, sliding window, white bar, dark ventilator strip, and a thin ledge that stands 0.6 m out of the
 * wall. The glass sits back in its reveal; white wall fills the rest up to the next sill
 */
export function windowBay(k: BlockKit, x0: number, x1: number, o: WindowOptions): void {
  const { core: b, fine } = k;
  const d = -REVEAL;
  const w = x1 - x0;
  const u = o.panes * 0.66;
  const floors = o.floors ?? ALL;
  const wall = (y0: number, y1: number, k0: number) =>
    b.mat(SURF.PLASTER, PAINT.white, WEATHER.ledges).quadShaded([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], [k0, k0, 1, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  wall(0, floorY(floors[0]) + M.sill, 1);
  floors.forEach((f, i) => {
    const sill = floorY(f) + M.sill;
    const bar = sill + M.windowHeight;
    const vent = bar + M.transomBar;
    const head = floorY(f) + M.ledgeBottom;
    b.mat(SURF.WINDOW, '#ffffff', o.seed + f * 7.31);
    // the shader's own bar and ventilator begin at 0.685 of its height: split there, so they fall where they were measured
    b.quad([x0, sill, d], [x1, sill, d], [x1, bar, d], [x0, bar, d], [[0, 0], [u, 0], [u, 0.684], [0, 0.684]]);
    b.quad([x0, bar, d], [x1, bar, d], [x1, head, d], [x0, head, d], [[0, 0.686], [u, 0.686], [u, 1], [0, 1]]);
    b.mat(SURF.PLASTER, PAINT.white).quadShaded([x0, sill, 0], [x1, sill, 0], [x1, sill, d], [x0, sill, d], [1, 1, 0.7, 0.7]);
    wall(head, i === floors.length - 1 ? WALL_TOP : floorY(floors[i + 1]) + M.sill, 0.84);
    if (o.bar !== false) {
      fine.mat(SURF.PAINT, PAINT.white).box((x0 + x1) / 2, bar, d + 0.06, w, vent - bar, 0.12, { back: false, left: false, right: false, bottom: true });
      fine.box((x0 + x1) / 2, sill, d + 0.03, 0.09, M.windowHeight, 0.06, { back: false, top: false });
    }
    if (o.ledge !== null) ledge(k, x0 - (o.ledge ?? 0), x1 + (o.ledge ?? 0), f);
  });
}

/** The thin white ledge over one floor's windows */
export function ledge(k: BlockKit, x0: number, x1: number, f: number): void {
  k.box(0, PAINT.white, (x0 + x1) / 2, floorY(f) + M.ledgeBottom, (M.ledgeProjection - REVEAL) / 2, x1 - x0, M.ledgeThickness, M.ledgeProjection + REVEAL);
}

/** A stretch of plain wall, pier or pilaster: it closes the reveals beside it, and its sides darken into the corner */
export function solidBay(k: BlockKit, x0: number, x1: number, colour: string, proud = 0, o: { top?: number; back?: number } = {}): void {
  const top = o.top ?? WALL_TOP;
  const d = -(o.back ?? REVEAL);
  const b = k.core.mat(SURF.PLASTER, colour, WEATHER.plain);
  b.quad([x0, 0, proud], [x1, 0, proud], [x1, top, proud], [x0, top, proud], [[x0, 0], [x1, 0], [x1, top], [x0, top]]);
  b.quadShaded([x1, 0, proud], [x1, 0, d], [x1, top, d], [x1, top, proud], [1, 0.74, 0.74, 1]);
  b.quadShaded([x0, 0, d], [x0, 0, proud], [x0, top, proud], [x0, top, d], [0.74, 1, 1, 0.74]);
  if (proud > 0) b.quad([x0, top, proud], [x1, top, proud], [x1, top, d], [x0, top, d]);
  if (o.back) b.quad([x1, 0, d], [x0, 0, d], [x0, top, d], [x1, top, d]);
}

/** A yellow pilaster from the ground past the roof, with slot windows on the floors named */
export function pilaster(k: BlockKit, x0: number, x1: number, slots: readonly number[] = [], back?: number, proud: number = CURVE.pilasterProjection): void {
  solidBay(k, x0, x1, PAINT.yellow, proud, { back });
  const c = (x0 + x1) / 2;
  for (const f of slots) {
    const y = floorY(f) + SLOT.y;
    k.core.mat(SURF.PAINT, '#2e2917').quad([c - SLOT.w / 2, y, proud + 0.012], [c + SLOT.w / 2, y, proud + 0.012], [c + SLOT.w / 2, y + SLOT.h, proud + 0.012], [c - SLOT.w / 2, y + SLOT.h, proud + 0.012]);
    k.fine.mat(SURF.PAINT, '#f0d06a').box(c, y - 0.07, proud + 0.04, SLOT.w + 0.12, 0.07, 0.08, { back: false, bottom: true });
  }
  // a white coping, where the pergola's posts and the roof frame stand
  if (proud > 0.1) k.box(1, PAINT.white, c, WALL_TOP, proud / 2 - 0.05, x1 - x0 + 0.16, 0.12, proud + 0.26);
  k.solidBox('building', c, proud / 2 - 0.1, x1 - x0, proud + 0.2, 0, WALL_TOP);
}

/** One small window to a floor in a blank wall */
function punched(k: BlockKit, c: number, w: number, y: number, h: number, seed: number, floors: readonly number[] = ALL): void {
  for (const f of floors) {
    const [y0, y1] = [floorY(f) + y, floorY(f) + y + h];
    k.core.mat(SURF.WINDOW, '#ffffff', seed + f * 3.7).quad([c - w / 2, y0, 0.012], [c + w / 2, y0, 0.012], [c + w / 2, y1, 0.012], [c - w / 2, y1, 0.012], [[0, 0], [1.32, 0], [1.32, 0.66], [0, 0.66]]);
    k.fine.mat(SURF.PLASTER, PAINT.white).box(c, y0 - 0.08, 0.05, w + 0.16, 0.08, 0.1, { back: false, bottom: true }).box(c, y1, 0.05, w + 0.16, 0.08, 0.1, { back: false, bottom: true });
  }
}

/** Dark louvre: a flat ribbed strip on the wall */
function louvre(k: BlockKit, x0: number, x1: number, y0: number, y1: number): void {
  k.core.mat(SURF.RIBBED, '#4a4f55').quad([x0, y0, 0.014], [x1, y0, 0.014], [x1, y1, 0.014], [x0, y1, 0.014], [[0, x0], [0, x1], [y1 - y0, x1], [y1 - y0, x0]]);
}

/** The white stair bay: one small upright window per floor, a ledge across, and a little louvre under both of its ends */
function stairBay(k: BlockKit, x0: number, x1: number, seed: number): void {
  solidBay(k, x0, x1, PAINT.white);
  punched(k, (x0 + x1) / 2, 0.8, 1.1, 1.4, seed);
  for (const f of ALL) {
    ledge(k, x0, x1, f);
    const y = floorY(f) + M.ledgeBottom;
    louvre(k, x0 + 0.12, x0 + 0.72, y - 0.5, y - 0.1);
    louvre(k, x1 - 0.72, x1 - 0.12, y - 0.5, y - 0.1);
  }
}

type Sequence = ReadonlyArray<ReadonlyArray<string | number>>;
interface RowOptions {
  seed: number;
  /** where the row begins along the wall */
  from?: number;
  /** floors with a slot window, by the number of the yellow pilaster (0 = first from the left) */
  slots?: Record<number, readonly number[]>;
  /** the first pilaster is the side of the one round the corner: it lies flush in this wall */
  flushCorner?: boolean;
  /** how far the grey pier stands out, where it is more than a hand's width */
  pier?: number;
  /** only these floors have windows in the bay at this index */
  floors?: Record<number, readonly number[]>;
  /** drawn as the sequence's plain wall */
  skip?: readonly string[];
}

/** A façade as the JSON writes it: a sequence of [kind, width], left to right. Returns where each module landed */
export function row(k: BlockKit, seq: Sequence, o: RowOptions): Array<{ kind: string; x0: number; x1: number }> {
  let x = o.from ?? 0;
  let yellow = 0;
  return seq.map(([kind, width], i) => {
    const x0 = x;
    x += width as number;
    const seed = o.seed + i * 13.7;
    switch (kind) {
      case 'window': windowBay(k, x0, x, { panes: 4, seed, floors: o.floors?.[i] }); break;
      case 'windowSmall': windowBay(k, x0, x, { panes: 2, seed }); break;
      case 'yellow': pilaster(k, x0, x, o.slots?.[yellow++], undefined, i === 0 && o.flushCorner ? 0.02 : undefined); break;
      case 'greyPier':
        solidBay(k, x0, x, PAINT.grey, o.pier ?? PIER_PROUD);
        if (o.pier) k.solidBox('building', (x0 + x) / 2, o.pier / 2 - 0.1, x - x0, o.pier + 0.2, 0, WALL_TOP);
        break;
      case 'whitePier': solidBay(k, x0, x, PAINT.white, PIER_PROUD); break;
      case 'post': solidBay(k, x0, x, PAINT.white, 0.06); break;
      case 'stairBay_smallWindow': stairBay(k, x0, x, seed); break;
      default: solidBay(k, x0, x, PAINT.white);
    }
    return { kind: kind as string, x0, x1: x };
  });
}

const on = (k: BlockKit, w: Wall, draw: (length: number) => void) => k.onWall(w.a, w.e, draw);

/** C, courtyard side: recess, white section, grey return, the 95 m curve with Y1 to Y7, the fold, Y8 and the blank gable */
function buildC(k: BlockKit): void {
  on(k, C_WALLS.recess, (len) => {
    solidBay(k, 0, len, PAINT.white);
    for (const f of ALL) if (f > 0) ledge(k, 0, len, f);
    louvre(k, 0.4, len - 0.4, floorY(1) + 2.1, floorY(1) + 2.8); // the one long louvre, on the first floor
  });
  on(k, C_WALLS.white, (len) => {
    // the sequence starts in the recess and ends with the return: what is left of the first and the last lies round their corners
    const face = (LAYOUT.facades.C_white_section.sequence as Sequence).filter(([kind]) => kind !== 'blankRecess' && kind !== 'greyReturnToY1');
    const from = len - face.reduce((s, [, w]) => s + (w as number), 0);
    solidBay(k, 0, from, PAINT.white);
    row(k, face, { seed: 101, from });
  });
  on(k, C_WALLS.greyReturn, (len) => solidBay(k, 0, len, PAINT.grey));

  const half = CURVE.pilasterWidth / 2;
  const slots = (i: number) => (CURVE.slotWindowsOn.includes(`Y${i + 1}`) ? ALL : []);
  // the last one closes the curve, and is wider
  const right = (i: number) => (i === YELLOW_S.length - 1 ? EYE.lastPilaster - half : half);
  YELLOW_S.forEach((s, i) => k.onWall(curveAt(s - half), curveAt(s + right(i)), (len) => pilaster(k, 0, len, slots(i))));
  const stack = [STACK_S - LAYOUT.maroonStack.width / 2, STACK_S + LAYOUT.maroonStack.width / 2];
  const bay = (a: P2, e: P2, seed: number) => k.onWall(a, e, (len) => windowBay(k, 0, len, { panes: 4, seed }));
  for (let i = 0; i < YELLOW_S.length - 1; i++) {
    // the stack stands hard against Y3; a full window bay follows it before Y4
    const from = Math.max(YELLOW_S[i] + half, i === 2 ? stack[1] : 0);
    bay(curveAt(from), curveAt(YELLOW_S[i + 1] - half), 200 + i * 11);
  }
  const y7 = curveAt(YELLOW_S[6]);
  const fold = dist(y7, Y8);
  const past = (s: number) => lerp2(y7, Y8, s / fold);
  bay(past(half), past(fold - half), 277);
  k.onWall(past(fold - half), past(fold + half), (len) => pilaster(k, 0, len, slots(7), 1.0));
  on(k, C_WALLS.gable, (len) => {
    solidBay(k, 0, len, PAINT.white);
    if (len > 3) punched(k, len * 0.55, 1.0, 1.1, 1.1, 281);
  });
}

/** A, courtyard side and the end face */
function buildA(k: BlockKit): void {
  const F = LAYOUT.facades;
  // the one slot window: top floor, on the first yellow after the grey pier (the second of the wall)
  on(k, A_WALLS.outer, () => row(k, F.A_courtyard_outer.sequence as Sequence, { seed: 11, slots: { 1: [FLOORS - 1] }, flushCorner: true, pier: EYE.greyPier }));
  on(k, A_WALLS.step, (len) => solidBay(k, 0, len, PAINT.white));
  on(k, A_WALLS.inner, () => {
    const seq = F.A_courtyard_inner.sequence as Sequence;
    const last = seq.length - 2;
    const placed = row(k, seq, { seed: 41, floors: { [last]: ALL.slice(1) } });
    // beside the tower the wall goes on up past the roof
    const [x0, x1] = [placed[last].x0, placed[last + 1].x1];
    k.core.mat(SURF.PLASTER, PAINT.white).box((x0 + x1) / 2, WALL_TOP, -2.25, x1 - x0, RAISED_TOP - WALL_TOP, 4.5);
    k.solidBox('building', (x0 + x1) / 2, -2.25, x1 - x0, 4.5, WALL_TOP, RAISED_TOP);
  });
  on(k, A_WALLS.end, () => row(k, F.A_end_southeast.sequence as Sequence, { seed: 71 }));
  // the wall that stands back beside the turret: a small square window to a floor, and a dark service door at its foot
  on(k, A_WALLS.nook, (len) => {
    solidBay(k, 0, len, PAINT.white);
    punched(k, len - 1.1, 1.2, 1.1, 1.25, 81, ALL.slice(1));
    k.core.mat(SURF.PAINT, '#23262a').quad([len - 0.95, 0, 0.014], [len - 0.1, 0, 0.014], [len - 0.1, 2.2, 0.014], [len - 0.95, 2.2, 0.014]);
  });
  k.onWall(A_WALLS.nook.e, A_WALLS.end.a, (len) => solidBay(k, 0, len, PAINT.white));
}

/**
 * TODO: verify B facade. Nobody has photographed B from the ground, nor the back of A: these are neutral placeholders, the plain white
 * window module between piers about 4.5 m apart (Section 8 of the spec: nothing invented here)
 */
function buildPlainWalls(k: BlockKit): void {
  const PITCH = 4.5;
  PLAIN_WALLS.forEach((w, i) => on(k, w, (len) => {
    const n = Math.round(len / PITCH);
    if (len < 3 || n < 1) {
      solidBay(k, 0, len, PAINT.white);
      return;
    }
    const bay = len / n;
    const pier = 0.55;
    solidBay(k, 0, pier, PAINT.white);
    for (let j = 0; j < n; j++) {
      const x = j * bay;
      windowBay(k, x + pier, x + bay - pier, { panes: 4, seed: 300 + i * 17 + j * 5.3, ledge: null, bar: false });
      solidBay(k, x + bay - pier, x + bay + (j < n - 1 ? pier : 0), PAINT.white);
    }
    for (const f of ALL) ledge(k, 0.1, len - 0.1, f);
  }));
}

/** C's rear in stretches between the back gate, the shaft and the corners: a pier at both ends of each and `n` even bays between; too short for that, one window */
const REAR_STRETCHES = (() => {
  const { width, pitch } = EYE.rearPier;
  const { backGate: gate, shaft } = EYE;
  const stretch = (wall: Wall, from: number, to: number, step: number, seed: number) => ({ wall, from, to, seed, n: Math.round((to - from - width) / step) });
  const whole = (wall: Wall, step: number, seed: number) => stretch(wall, 0, dist(wall.a, wall.e), step, seed);
  const { long, side, end, north } = C_REAR;
  return [
    stretch(long, 0, gate.s, pitch.long, 341), stretch(long, gate.s + gate.width, shaft.s, pitch.long, 353),
    stretch(long, shaft.s + shaft.width, dist(long.a, long.e), pitch.long, 367), whole(side, pitch.side, 379), whole(end, pitch.end, 391), whole(north, pitch.north, 401),
  ];
})();

/**
 * C's rear, from the balcony photo: broad white piers from the ground to the parapet, windows set back between them under their ledges, an air
 * conditioner here and there. The long wall is broken by the back gate (backGate.ts) and by the blind shaft beside it
 */
function buildRear(k: BlockKit): void {
  const { width: pier, proud } = EYE.rearPier;
  const { shaft } = EYE;
  for (const { wall, from, to, n, seed } of REAR_STRETCHES) on(k, wall, () => {
    if (n < 1) {
      solidBay(k, from, from + 0.3, PAINT.white);
      windowBay(k, from + 0.3, to - 0.3, { panes: 2, seed });
      solidBay(k, to - 0.3, to, PAINT.white);
      return;
    }
    const bay = (to - from - pier) / n;
    for (let j = 0; j <= n; j++) {
      const x = from + j * bay;
      solidBay(k, x, x + pier, PAINT.white, proud);
      if (j === n) break;
      windowBay(k, x + pier, x + bay, { panes: bay - pier > 2.6 ? 4 : 2, seed: seed + j * 5.3 });
      const f = (j * 3 + Math.floor(seed)) % 7;
      if (f > 0 && f < FLOORS) k.box(2, '#d5d8da', x + pier + 0.75, floorY(f) + 0.12, 0.24, 0.85, 0.62, 0.36);
    }
  });
  on(k, C_REAR.long, () => {
    solidBay(k, shaft.s, shaft.s + shaft.width, PAINT.white, shaft.proud);
    const [w, h] = shaft.slit;
    const c = shaft.s + shaft.width * 0.6;
    for (const f of ALL) k.core.mat(SURF.PAINT, '#2f343a').quad([c - w / 2, floorY(f) + 1.2, shaft.proud + 0.012], [c + w / 2, floorY(f) + 1.2, shaft.proud + 0.012], [c + w / 2, floorY(f) + 1.2 + h, shaft.proud + 0.012], [c - w / 2, floorY(f) + 1.2 + h, shaft.proud + 0.012]);
  });
}

/** The piers and the shaft stop you too (index.ts builds these `later`: no tree moves for them) */
export function rearSolids(k: BlockKit): void {
  const { width: pier, proud } = EYE.rearPier;
  for (const { wall, from, to, n } of REAR_STRETCHES) if (n > 0) on(k, wall, () => {
    for (let j = 0; j <= n; j++) k.solidBox('prop', from + (j * (to - from - pier)) / n + pier / 2, proud / 2 - 0.1, pier, proud + 0.2, 0, WALL_TOP);
  });
  const { s, width, proud: out } = EYE.shaft;
  on(k, C_REAR.long, () => k.solidBox('prop', s + width / 2, out / 2 - 0.1, width, out + 0.2, 0, WALL_TOP));
}

export function buildFacades(k: BlockKit): void {
  buildC(k);
  buildRear(k);
  buildA(k);
  buildPlainWalls(k);
}
