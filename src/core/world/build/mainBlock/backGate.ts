import { SURF, type P3 } from '../../geo';
import type { CampusContext } from '../context';
import { C_REAR, LAYOUT, WALL_TOP, backGate, floorY, toCampus } from './footprint';
import { PAINT, WEATHER, type BlockKit } from './kit';
import { EYE } from './mainBlockOverrides';

const G = EYE.backGate;
const [W, D] = [G.width, G.depth];
const DECK = LAYOUT.levels.plinthY;
/** Thickness of its parapets */
const T = 0.16;
/** The red of the rear tower, fresher than the maroon of the front */
export const RED = '#a8434c';
const SHADE = '#6d2a33';
const OPEN = [1, 2, 3, 4];
/** Two steps up to the porch, then the porch itself: height of each, and how far out it reaches */
const STEPS = [[DECK / 3, D + G.tread * 2], [(DECK * 2) / 3, D + G.tread]] as const;

/**
 * The Main Block's back gate, across the avenue from the auditorium: a red tower of balconies, one to a floor, open on three sides between two square
 * posts, over a raised porch with the doors. Its measurements, and which of them are guesses, are in mainBlockOverrides.ts (EYE.backGate)
 */
export function buildBackGate(k: BlockKit): void {
  const { core: b } = k;
  k.onWall(C_REAR.long.a, C_REAR.long.e, () => k.at(G.s, 0, 0, 0, () => {
    /** The three open sides, left to right from outside: along from its left end, and out through its face */
    const sides: ReadonlyArray<{ len: number; at: (s: number, y: number, inn: number) => P3 }> = [
      { len: D, at: (s, y, inn) => [inn, y, s] },
      { len: W, at: (s, y, inn) => [s, y, D - inn] },
      { len: D, at: (s, y, inn) => [W - inn, y, D - s] },
    ];
    // ---- The red bands: a parapet below every opening, a lintel above it, the last one up to the roof
    const cuts = [G.foot, ...OPEN.flatMap((f) => [floorY(f) + G.sill, floorY(f) + G.head]), G.top];
    for (let i = 0; i < cuts.length; i += 2) {
      const [y0, y1] = [cuts[i], cuts[i + 1]];
      for (const { len, at } of sides) {
        b.mat(SURF.PLASTER, RED, WEATHER.plain).quad(at(0, y0, 0), at(len, y0, 0), at(len, y1, 0), at(0, y1, 0), [[0, y0], [len, y0], [len, y1], [0, y1]]);
        b.mat(SURF.PAINT, SHADE).quad(at(len, y0, T), at(0, y0, T), at(0, y1, T), at(len, y1, T));
        b.mat(SURF.PAINT, RED).quad(at(0, y1, 0), at(len, y1, 0), at(len, y1, T), at(0, y1, T));
        b.mat(SURF.PAINT, SHADE).quad(at(0, y0, T), at(len, y0, T), at(len, y0, 0), at(0, y0, 0));
      }
    }
    // ---- Its two posts, in the openings and down to the porch, and a jamb where the sides meet the wall
    const post = (x: number, z: number, w: number, d: number, y0: number, y1: number, back = true) => b.mat(SURF.PLASTER, RED, WEATHER.plain).box(x, y0, z, w, y1 - y0, d, { top: false, back });
    const c = G.corner;
    for (const x of [c / 2, W - c / 2]) {
      post(x, D - c / 2, c, c, DECK, G.foot);
      for (const f of OPEN) {
        post(x, D - c / 2, c, c, floorY(f) + G.sill, floorY(f) + G.head);
        post(x < W / 2 ? T / 2 : W - T / 2, 0.15, T, 0.3, floorY(f) + G.sill, floorY(f) + G.head, false);
      }
    }
    // ---- Every balcony: its floor, the ceiling over it, rails, and the building's own wall in its shade with a door and a window
    for (const f of OPEN) {
      const y = floorY(f);
      b.mat(SURF.CONCRETE, '#8f867c').poly([[0, 0], [W, 0], [W, D], [0, D]], y);
      for (const [i, h] of [0.16, 0.32, 0.48].entries()) {
        const r = y + G.sill + h;
        const z = D - T / 2;
        k.bar(i === 1 ? 1 : 2, PAINT.steel, [c, r, z], [W - c, r, z], 0.05);
        for (const x of [T / 2, W - T / 2]) k.bar(i === 1 ? 1 : 2, PAINT.steel, [x, r, 0.3], [x, r, D - c], 0.05);
      }
      const top = floorY(f + 1) - 0.25;
      b.mat(SURF.PLASTER, '#cfc7b7').quadShaded([0, y, 0.015], [W, y, 0.015], [W, top, 0.015], [0, top, 0.015], [0.9, 0.9, 0.55, 0.55]);
      b.mat(SURF.PAINT, '#3d3a36').quad([0.35, y, 0.03], [1.45, y, 0.03], [1.45, y + 2.15, 0.03], [0.35, y + 2.15, 0.03]);
      b.mat(SURF.WINDOW, '#ffffff', 960 + f * 3.1).quad([1.85, y + 0.95, 0.03], [W - 0.3, y + 0.95, 0.03], [W - 0.3, y + 2.35, 0.03], [1.85, y + 2.35, 0.03], [[0, 0], [1.32, 0], [1.32, 0.66], [0, 0.66]]);
    }
    for (const y of [G.foot + 0.1, ...OPEN.slice(1).map((f) => floorY(f) - 0.25), floorY(OPEN.length + 1) - 0.25]) b.mat(SURF.PAINT, '#bdb4a6').poly([[0, 0], [W, 0], [W, D], [0, D]], y, [], true);
    // the roof, brown screed inside its pink rim (the satellite picture)
    b.mat(SURF.ROOF, PAINT.screed).poly([[0, 0], [W, 0], [W, D], [0, D]], G.top - 0.55);
    b.mat(SURF.PLASTER, PAINT.white).quad([0, G.top - 0.3, 0.01], [W, G.top - 0.3, 0.01], [W, WALL_TOP, 0.01], [0, WALL_TOP, 0.01]);

    // ---- Under it: the porch and its steps, then the wall with the doors
    b.mat(SURF.CONCRETE, '#a9a39a').box(W / 2, 0, D / 2, W, DECK, D, { back: false, top: false });
    b.mat(SURF.PAVER, '#b9aa95').poly([[0, 0], [W, 0], [W, D], [0, D]], DECK);
    for (const [y, z] of STEPS) b.mat(SURF.CONCRETE, '#b4aea4').box(W / 2, 0, (D + z) / 2, W, y, z - D, { back: false });
    const m = W / 2;
    const { half, head, light } = G.door;
    const [d0, d1] = [DECK + head, DECK + head + light];
    b.mat(SURF.PLASTER, '#ded8cb');
    const wall = (x0: number, x1: number, y0: number, y1: number, k0 = 1, k1 = 0.8) => b.quadShaded([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], [k0, k0, k1, k1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    wall(0, m - half, 0, floorY(1));
    wall(m + half, W, 0, floorY(1));
    wall(m - half, m + half, d1, floorY(1), 0.82);
    // a steel frame, two glazed leaves with their push bars, the light over them
    b.mat(SURF.PAINT, '#4f5a63');
    for (const x of [m - half - 0.06, m + half + 0.06]) b.box(x, DECK, 0.05, 0.14, head + light, 0.18, { back: false });
    b.box(m, d0 - 0.05, 0.05, half * 2, 0.1, 0.16, { back: false, bottom: true }).box(m, d1, 0.05, half * 2 + 0.26, 0.12, 0.18, { back: false, bottom: true });
    for (const s of [-1, 1]) {
      const x = m + s * half * 0.5;
      b.mat(SURF.PAINT, '#75818b').quad([x - half / 2, DECK, 0], [x + half / 2, DECK, 0], [x + half / 2, d0, 0], [x - half / 2, d0, 0]);
      b.mat(SURF.CURTAIN, PAINT.glassDark, 5).quad([x - half / 2 + 0.13, DECK + 0.95, 0.012], [x + half / 2 - 0.13, DECK + 0.95, 0.012], [x + half / 2 - 0.13, d0 - 0.16, 0.012], [x - half / 2 + 0.13, d0 - 0.16, 0.012], [[0, 0], [0.9, 0], [0.9, 1.3], [0, 1.3]]);
      k.bar(2, PAINT.steel, [x - half / 2 + 0.1, DECK + 0.86, 0.07], [x + half / 2 - 0.1, DECK + 0.86, 0.07], 0.05);
    }
    b.mat(SURF.CURTAIN, PAINT.glassDark, 6).quad([m - half, d0, 0], [m + half, d0, 0], [m + half, d1, 0], [m - half, d1, 0], [[0, 0], [1.8, 0], [1.8, 0.5], [0, 0.5]]);
    b.mat(SURF.LAMP, '#fff2d4').box(m, d1 + 0.3, 0.1, 0.9, 0.12, 0.16, { bottom: true, back: false });
  }));
}

/** What stops you there: the porch and its steps under your feet, the two posts, the balconies over your head. `later`: no tree of the campus moves for it */
export function backGateSolids(k: BlockKit, ctx: CampusContext): void {
  k.onWall(C_REAR.long.a, C_REAR.long.e, () => k.at(G.s, 0, 0, 0, () => {
    k.solidBox('low', W / 2, D / 2, W, D, 0, DECK);
    for (const [y, z] of STEPS) k.solidBox('low', W / 2, (D + z) / 2, W, z - D, 0, y);
    const c = G.corner;
    for (const x of [c / 2, W - c / 2]) k.solidBox('prop', x, D - c / 2, c, c, 0, G.foot);
    k.solidBox('prop', W / 2, D / 2, W, D, G.foot, G.top);
  }));
  const at = (x: number, z: number) => toCampus(backGate(x, z));
  ctx.pave([at(-0.4, 0), at(-0.4, STEPS[0][1] + 0.4), at(W + 0.4, STEPS[0][1] + 0.4), at(W + 0.4, 0)]);
  ctx.shade.skirt([at(0, 0), at(0, STEPS[0][1]), at(W, STEPS[0][1]), at(W, 0)], 0.9, 0.5, 0.05, false);
}
