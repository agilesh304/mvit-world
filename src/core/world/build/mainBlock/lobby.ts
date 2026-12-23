import { SURF, pointInPolygon, type GeoBuilder, type P2, type P3 } from '../../geo';
import type { CampusContext } from '../context';
import { LAYOUT, dist, lerp2, lobby, offsetLine, toCampus } from './footprint';
import { pushSite, sheet, type BlockKit } from './kit';
import {
  BENCHES, BENCH_STEP, BOARD, CORRIDORS, DESK_BACK, DESK_FRONT, EST, FINISH, GLASS_LINES, GROUND_OUTLINE, HEIGHTS, INNER_COLUMNS, LAMPS, LIFT_DOORS, LIFT_HALL, LIFT_WALL, NAME_WALL, RING, ROOM, ROOM_WALLS,
  SIGNS, SLATS, VOID_OUTLINE, along, balconyEdge, signEnds, underBalcony, voidEdge, type RoomWall,
} from './lobbyPlan';
import { LEVELS } from './tower';

/**
 * The ground floor lobby, three storeys high, with the mouths of the three corridors and the two lifts, built twice from the same plan:
 *
 * - the *shell* (`full` false): floor, lines, ring, walls, balconies, desk, benches. It goes into the main block's own mesh, so what you see
 *   through the glass from the courtyard costs no draw call at all
 * - the *room* (`full` true), with everything close up as well: its own chunk, drawn only once you walk in (campusScene.ts), in place of the shell
 *
 * Both have the same walls in the same colours, so nothing jumps when one takes over from the other. Every surface is lit by the lobby's own lamps
 * in the shader (`SURF.INDOOR`, lobbyShade.ts): the sun never has to reach in here
 *
 * The colours are matched by eye to the film (stills at 1:10, 1:28, 1:35, 6:39, 6:49, 8:45), as paint under this light. The JSON's hex codes were
 * read off a diagram and glow
 */
const E = LAYOUT.lobby;
const { under: U, corridor: K, top: T, soffit: S, storey: F } = HEIGHTS;
const [APRON, APRON_TOP] = [E.heights.L1_apronBottom, E.heights.L1_apronTop];
const [SLOT0, SLOT1] = E.heights.L1_slot;
const RAIL = E.heights.L1_railTop;
const STRIPES = [[0.95, 0.985], [1.2, 1.35]] as const;

export const INK = {
  white: '#ece8df', yellow: '#ecba38', floor: '#c9c3b8', corridorFloor: '#cfc0a2', ceiling: '#f2f1ec', stripe: '#4a5058', skirting: '#594d44',
  orange: '#f27a30', orangeDeep: '#d45f24', rail: '#1c1d1f', column: '#889fb6', line: '#35332f', ring: '#383530', desk: '#3a3d42', bench: '#45474b',
  slats: '#73859b', board: '#6c8092', granite: '#836a58', steel: '#999f98', brass: '#c2a066', wood: '#b9772f', cream: '#e6dcc3', tan: '#b99b72', light: '#ffffff', red: '#b3221b', dark: '#191a1d',
  grey: '#a7a49d',
} as const;
/** The terrazzo lies this much over the lobby's level, in metres; lines and ring a few millimetres over that */
export const LOBBY_FLOOR = 0.004;
/** The painted squares on the name wall, by the JSON's names for them */
const SQUARES = { beige: '#d6c8b4', orange: '#e8963a', blue: '#a5c3dc' } as const;

const inBoth = (b: GeoBuilder, draw: () => void) => {
  pushSite(b, HEIGHTS.floor);
  draw();
  b.pop();
};

/** What the room keeps in a builder of its own: the polished `floor`, for the material that lets the room's mirror image through; `outdoors`, what that image
 * shows past the doors; `slight`, the thin things (rails, wires, posts) which Fast's mirror image leaves out */
export interface LobbyApart { floor: GeoBuilder; outdoors: GeoBuilder; slight: GeoBuilder }
export function drawLobby(b: GeoBuilder, full: boolean, apart: LobbyApart | null = null): void {
  const ground = apart?.floor ?? b;
  if (apart) for (const g of Object.values(apart)) pushSite(g, HEIGHTS.floor);
  inBoth(b, () => {
    const ink = (hex: string, finish = 0) => b.mat(SURF.INDOOR, hex, finish);
    /** Into the builder of slight things; not from inside a wall's frame */
    const slight = (draw: () => void) => {
      const was = b;
      if (apart) b = apart.slight;
      draw();
      b = was;
    };
    /** A wall's frame: +x along it, left to right as you face it, +z out of it towards you */
    const on = (a: P2, e: P2, draw: (len: number) => void) => {
      b.push(a[0], 0, a[1], Math.atan2(-(e[1] - a[1]), e[0] - a[0]));
      draw(dist(a, e));
      b.pop();
    };
    const plate = (x0: number, x1: number, y0: number, y1: number, z = 0) => b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
    const facet = (p: P3, q: P3, m: P3) => {
      const [ux, uy, uz, vx, vy, vz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], m[0] - p[0], m[1] - p[1], m[2] - p[2]];
      const n: P3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      b.tri(b.vert(p, n, p[0], p[1]), b.vert(q, n, q[0], q[1]), b.vert(m, n, m[0], m[1]));
    };
    const seg = full ? 14 : 8;
    const edge = balconyEdge(seg);
    const below = underBalcony(seg);
    const open = voidEdge(seg);

    /** The same wall paint darkened towards some corners: the soft shadow of whatever hangs there */
    const shade = (x0: number, x1: number, y0: number, y1: number, k: readonly [number, number, number, number], z = 0.003) =>
      b.quadShaded([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], k);
    /** Under and beside a thing on the wall, as the lamps over it throw it */
    const shadowOf = (x0: number, x1: number, y0: number, y1: number, d: number, colour: string) => {
      ink(colour);
      shade(x0 - d * 0.4, x1 + d * 0.4, y0 - d * 1.5, y0, [1, 1, 0.5, 0.5]);
      shade(x0 - d, x0, y0, y1, [1, 0.62, 0.8, 1]);
      shade(x1, x1 + d, y0, y1, [0.62, 1, 1, 0.8]);
    };

    // ---------------------------------------------------------------- Floor: terrazzo, the circuit lines, the dark ring and its arms. The highest first:
    // where the floor is blended over the room's mirror image, each spot of it is drawn once
    const stone = (hex: string, finish: number) => ground.mat(SURF.INDOOR, hex, finish);
    const strip = (path: readonly P2[], width: number, y: number) => {
      const [l, r] = [offsetLine(path, -width / 2), offsetLine(path, width / 2)];
      for (let i = 0; i < path.length - 1; i++) ground.quad([r[i][0], y, r[i][1]], [r[i + 1][0], y, r[i + 1][1]], [l[i + 1][0], y, l[i + 1][1]], [l[i][0], y, l[i][1]]);
    };
    stone(INK.ring, FINISH.granite).ring(RING.centre[0], RING.centre[1], RING.inner, RING.outer, 0.01, full ? 64 : 32);
    stone(INK.line, FINISH.granite);
    for (const p of E.floorLines.paths) strip(p.map((q) => lobby([q[0], q[1]])), E.floorLines.width, 0.009);
    for (const arm of E.ring.arms) strip(arm.map((q) => lobby([q[0], q[1]])), E.ring.armWidth, 0.008);
    // its tiles run with the lobby's axis, and with each corridor's own past its mouth
    const o = lobby([0, 0]);
    const [ex, ez] = [lobby([1, 0]), lobby([0, 1])].map((p): P2 => [p[0] - o[0], p[1] - o[1]]);
    const laid = (x: number, z: number): P2 => [(x - o[0]) * ex[0] + (z - o[1]) * ex[1], (x - o[0]) * ez[0] + (z - o[1]) * ez[1]];
    stone(INK.floor, FINISH.terrazzo).poly(open, LOBBY_FLOOR, [], false, laid).poly(below, LOBBY_FLOOR, [], false, laid);
    stone(INK.corridorFloor, FINISH.terrazzo);
    for (const [id, c] of Object.entries(CORRIDORS)) ground.poly(c, LOBBY_FLOOR, [], false, (x, z) => along(id as keyof typeof CORRIDORS, [x, z]));

    // ---------------------------------------------------------------- Ceilings, the glowing ring over the ring in the floor, the lamps
    ink(INK.ceiling).poly(below, U, [], true);
    for (const c of Object.values(CORRIDORS)) b.poly(c, K, [], true);
    const [h0, , h3, h4] = LIFT_HALL;
    if (full) {
      ink(INK.ceiling, FINISH.tiles).poly(LIFT_HALL, U - 0.02, [], true, (x, z) => along('B', [x, z]));
      // a plain beam between the tiles and the lobby's flat ceiling
      on(h4, h3, (len) => ink(INK.ceiling).box(len / 2, U - 0.2, 0, len, 0.2, 0.3, { bottom: true, top: false }));
    }
    // over each corridor's mouth the ceiling steps down
    ink(INK.ceiling);
    for (const c of Object.values(CORRIDORS)) sheet(b, [c[0], c[3]], K, U);
    const hoop = (r0: number, r1: number, y0: number, y1: number, n: number) => {
      const [cx, cz] = RING.centre;
      const at = (r: number, i: number, h: number): P3 => [cx + Math.cos((i / n) * 2 * Math.PI) * r, h, cz + Math.sin((i / n) * 2 * Math.PI) * r];
      const out = (i: number, s: number): P3 => [Math.cos((i / n) * 2 * Math.PI) * s, 0, Math.sin((i / n) * 2 * Math.PI) * s];
      for (let i = 0; i < n; i++) {
        b.quad(at(r0, i, y0), at(r1, i, y0), at(r1, i + 1, y0), at(r0, i + 1, y0));
        if (y1 <= y0) continue;
        b.quad(at(r1, i + 1, y0), at(r1, i, y0), at(r1, i, y1), at(r1, i + 1, y1), undefined, [out(i + 1, 1), out(i, 1), out(i, 1), out(i + 1, 1)]);
        b.quad(at(r0, i, y0), at(r0, i + 1, y0), at(r0, i + 1, y1), at(r0, i, y1), undefined, [out(i, -1), out(i + 1, -1), out(i + 1, -1), out(i, -1)]);
      }
    };
    // a dropped white hoop with the light let into its underside
    const round = full ? 56 : 28;
    ink(INK.ceiling);
    hoop(RING.inner - 0.22, RING.outer + 0.22, U - 0.13, U, round);
    ink(INK.light, FINISH.light);
    hoop(RING.inner + 0.16, RING.outer - 0.16, U - 0.134, U - 0.134, round);
    const unit = (a: P2, e: P2): P2 => { const l = dist(a, e); return [(e[0] - a[0]) / l, (e[1] - a[1]) / l]; };
    const [du, dv] = [unit(h4, h3), unit(h4, h0)];
    for (const l of LAMPS) {
      if (!full && l.panel) continue;
      const [[ux, uz], [vx, vz]] = l.panel ? [du, dv] : [[1, 0], [0, 1]];
      const lens = (r: number, y: number) => {
        const p = (s: number, t: number): P3 => [l.at[0] + (ux * s + vx * t) * r, y, l.at[1] + (uz * s + vz * t) * r];
        const turned = ux * vz - uz * vx > 0;
        const c = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)];
        const uv: [P2, P2, P2, P2] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        if (turned) b.quad(c[0], c[1], c[2], c[3], uv);
        else b.quad(c[3], c[2], c[1], c[0], uv);
      };
      if (l.panel) {
        ink('#b9bcbd', FINISH.satin);
        lens(l.half + 0.02, l.y - 0.004);
        ink(INK.light, FINISH.light);
        lens(l.half - 0.02, l.y - 0.007);
      } else {
        ink(INK.ceiling, FINISH.downlight);
        lens(l.half, l.y - 0.006);
      }
    }

    // ---------------------------------------------------------------- Walls
    /** Yellow: the thick dark stripe at waist height and the thin one under it, in one piece from corner to corner, and a dark skirting */
    const yellow = (len: number, plain = false) => {
      if (len < 0.15) return;
      ink(INK.stripe, FINISH.satin);
      if (!plain) for (const [y0, y1] of STRIPES) plate(-0.006, len + 0.006, y0, y1, 0.006); // as much longer as it stands proud: outer corners close
      skirting(len, plain ? '#8d7650' : INK.skirting);
    };
    const skirting = (len: number, colour: string, h = 0.12) => {
      ink(colour, FINISH.satin);
      const z = 0.016;
      plate(-z, len + z, 0, h, z);
      if (full) b.quad([-z, h, z], [len + z, h, z], [len, h + 0.012, 0.001], [0, h + 0.012, 0.001]);
    };
    const wall = (w: RoomWall) => on(w.a, w.e, (len) => {
      if (w.kind === 'granite') return liftWall(len);
      const flat = w.kind === 'yellow' ? INK.yellow : w.kind === 'end' ? INK.cream : w.kind === 'grey' ? INK.grey : INK.white;
      ink(w.kind === 'door' ? INK.white : flat);
      plate(0, len, 0, w.top + 0.02); // a finger past its ceiling, so no light shows along the edge
      if (w.kind === 'yellow') yellow(len, w.plain);
      if (w.kind === 'name') nameWall(len);
      if (w.kind === 'door') {
        const h = E.darkDoor.height;
        ink('#2b211c', FINISH.satin);
        plate(0.08, len - 0.08, 0, h, 0.01);
        if (full) {
          ink('#6d6a66', FINISH.satin).box(len / 2, h, 0.03, len, 0.08, 0.06, { bottom: true });
          for (const x of [0.04, len - 0.04]) b.box(x, 0, 0.03, 0.08, h, 0.06, { top: false });
          ink(INK.steel, FINISH.steel).box(len - 0.24, 1.0, 0.04, 0.12, 0.03, 0.05, { bottom: true });
        }
      }
      if (w.kind === 'white') skirting(len, '#b9b2a6', 0.1);
      if (w.kind === 'grey') skirting(len, INK.skirting);
      if (w.kind === 'end') closedDoors(len);
      if (w.id === 'office') glazing(len - EST.glazed.back - EST.glazed.w, len - EST.glazed.back, EST.doors.head + 0.18, [[len - EST.glazed.back - 0.98, len - EST.glazed.back - 0.06]]);
      if (!full) return;
      if (w.kind === 'grey') extinguisher(len / 2);
      if (w.id === 'B') serviceWindow(len - EST.serviceWindow.s);
      for (const c of noticeCases(w)) noticeCase(c);
    });
    // The glazed partitions of the ground floor (8:45): dark brown frames, frosted glass over cream panels
    const FRAME = '#40291f';
    /** From x0 to x1 and `top` high, with door leaves where `leaves` says; `over`: a strip of glass above the doors' heads */
    const glazing = (x0: number, x1: number, top: number, leaves: ReadonlyArray<readonly [number, number]>, over = false) => {
      const { head: H, rail: R } = EST.doors;
      const head = over ? H : top - 0.08;
      const across = (x: number) => (x - x0) / (x1 - x0);
      const glass = (a: number, e: number, y0: number, y1: number) => {
        ink('#f1efe6', FINISH.frosted).quad([a, y0, 0.014], [e, y0, 0.014], [e, y1, 0.014], [a, y1, 0.014], [[across(a), y0], [across(e), y0], [across(e), y1], [across(a), y1]]);
      };
      ink(FRAME, FINISH.satin);
      plate(x0, x1, 0, top, 0.008);
      // what stands beside the leaves: a window over a panel
      const edges = [x0, ...leaves.flat(), x1];
      for (let i = 0; i < edges.length; i += 2) {
        const [a, e] = [edges[i] + 0.06, edges[i + 1] - 0.06];
        if (e - a < 0.1) continue;
        glass(a, e, R + 0.04, head - 0.04);
        ink(INK.cream, FINISH.satin);
        plate(a, e, 0.12, R - 0.04, 0.014);
      }
      if (over) glass(x0 + 0.06, x1 - 0.06, H + 0.05, top - 0.07);
      for (const [a, e] of leaves) {
        glass(a + 0.07, e - 0.07, R + 0.09, head - 0.09);
        ink(INK.cream, FINISH.satin);
        plate(a + 0.07, e - 0.07, 0.24, R - 0.07, 0.014);
        // a maroon push rail across the leaf, a steel plate at its foot
        ink('#74232b', FINISH.satin);
        plate(a + 0.02, e - 0.02, R - 0.06, R + 0.08, 0.03);
        ink('#a9aeb0', FINISH.steel);
        plate(a + 0.03, e - 0.03, 0.03, 0.22, 0.03);
      }
      if (!full) return;
      ink(FRAME, FINISH.satin);
      const post = (x: number, w: number, d: number, y1 = head) => b.box(x, 0, d / 2, w, y1, d, { top: false, back: false });
      for (const x of [x0 + 0.03, x1 - 0.03]) post(x, 0.06, 0.07, top);
      b.box((x0 + x1) / 2, top - 0.07, 0.035, x1 - x0, 0.07, 0.07, { bottom: true, back: false });
      if (over) b.box((x0 + x1) / 2, H - 0.03, 0.035, x1 - x0, 0.07, 0.07, { bottom: true, back: false });
      for (const [a, e] of leaves) for (const x of [a + 0.03, e - 0.03]) post(x, 0.056, 0.045);
    };
    /** The end of a corridor: a pair of closed doors with frosted glass, fixed glass beside and over them, long steel handles, and a small framed plate that
     *  names the wing (lobbySigns.ts prints it) */
    const closedDoors = (len: number) => {
      const { w, top } = EST.doors;
      const c = len / 2;
      glazing(0, len, top, [[c - w / 2, c - 0.004], [c + 0.004, c + w / 2]], true);
      if (!full) return;
      for (const x of [c - 0.13, c + 0.13]) {
        ink('#c9cdce', FINISH.steel).bar([x, 0.78, 0.1], [x, 1.62, 0.1], 0.034, 6);
        for (const y of [0.86, 1.54]) b.box(x, y, 0.06, 0.02, 0.02, 0.08, { back: false, bottom: true });
      }
      const [x0, x1, y0, y1] = plaqueAt(len);
      ink('#8f9497', FINISH.steel).box(c, y0 - 0.015, PLAQUE_Z / 2, x1 - x0 + 0.03, y1 - y0 + 0.03, PLAQUE_Z, { bottom: true, back: false });
    };
    /** A red bottle on its hook, left of the dark door */
    const extinguisher = (x: number) => {
      shadowOf(x - 0.08, x + 0.08, 0.55, 1.0, 0.07, INK.grey);
      ink(INK.red, FINISH.satin).cyl(x, 0.55, 0.1, 0.085, 0.085, 0.42, 8, { top: false }).cyl(x, 0.97, 0.1, 0.085, 0.03, 0.09, 8);
      ink(INK.dark).cyl(x, 1.06, 0.1, 0.025, 0.025, 0.08, 6).bar([x, 1.1, 0.1], [x - 0.11, 0.8, 0.17], 0.025);
    };
    const frame = (x0: number, x1: number, y0: number, y1: number, w: number, d: number) => {
      const [cx, cw] = [(x0 + x1) / 2, x1 - x0];
      b.box(cx, y1, d / 2, cw + 2 * w, w, d, { bottom: true, back: false }).box(cx, y0 - w, d / 2, cw + 2 * w, w, d, { bottom: true, back: false });
      for (const x of [x0 - w / 2, x1 + w / 2]) b.box(x, y0, d / 2, w, y1 - y0, d, { top: false, back: false });
    };
    const serviceWindow = (x: number) => {
      const { w, h: [y0, y1] } = EST.serviceWindow;
      shadowOf(x - w / 2 - 0.07, x + w / 2 + 0.07, y0 - 0.12, y1, 0.12, INK.yellow);
      ink('#232a33', FINISH.granite);
      plate(x - w / 2, x + w / 2, y0, y1, 0.014);
      ink('#8a8f92', FINISH.satin);
      frame(x - w / 2, x + w / 2, y0, y1, 0.06, 0.06);
      b.box(x, y0, 0.03, 0.03, y1 - y0, 0.03, { top: false, back: false });
      ink('#7b5232', FINISH.satin).box(x, y0 - 0.12, 0.13, w + 0.3, 0.05, 0.26, { bottom: true, back: false });
    };
    /** A glazed case for notices: deep brushed aluminium round a pale board, its own shadow on the wall */
    const noticeCase = ([x0, x1, y0, y1]: readonly [number, number, number, number]) => {
      shadowOf(x0 - 0.05, x1 + 0.05, y0 - 0.05, y1, 0.13, INK.yellow);
      ink('#c9c4b6');
      plate(x0, x1, y0, y1, 0.02);
      ink('#c3c8cb', FINISH.steel);
      frame(x0, x1, y0, y1, 0.045, 0.085);
    };

    const nameWall = (len: number) => {
      const { squares, squareModule: m, tv, framedPictures: pic } = E.nameWall;
      for (const q of squares as ReadonlyArray<{ c: string; s: number; h: number; hh?: number }>) {
        ink(SQUARES[q.c as keyof typeof SQUARES]);
        plate(q.s, q.s + m, q.h, q.h + (q.hh ?? m), q.c === 'beige' ? 0.006 : 0.012);
      }
      if (full) for (const { s: [x0, x1], h: [y0, y1] } of [tv, pic]) shadowOf(x0, x1, y0, y1, 0.14, INK.white);
      ink(INK.dark, FINISH.satin);
      b.box((tv.s[0] + tv.s[1]) / 2, tv.h[0], 0.04, tv.s[1] - tv.s[0], tv.h[1] - tv.h[0], 0.08, { bottom: true, back: false });
      ink('#6a4a2c', FINISH.satin);
      b.box((pic.s[0] + pic.s[1]) / 2, pic.h[0], 0.02, pic.s[1] - pic.s[0], pic.h[1] - pic.h[0], 0.04, { bottom: true, back: false });
      skirting(len, '#b9b2a6', 0.1);
      if (!full) return;
      // a thin steel lip round the screen
      ink(INK.steel, FINISH.steel);
      frame(tv.s[0] + 0.012, tv.s[1] - 0.012, tv.h[0] + 0.012, tv.h[1] - 0.012, 0.012, 0.086);
    };

    /** Brown granite round the two lifts, a black band framing the pair: the left one shut, the right one standing open on its wooden cabin */
    const liftWall = (len: number) => {
      const { door: w, head, depth, jamb, panel, pier } = EST.lifts;
      const xs = LIFT_DOORS.map((p) => dist(LIFT_WALL[0], p));
      ink(INK.granite, FINISH.stone);
      if (!full) {
        plate(0, len, 0, U);
        ink(INK.steel, FINISH.steel);
        for (const x of xs) plate(x - w / 2, x + w / 2, 0, head, 0.02);
        return;
      }
      // the openings are cut 0.2 m deep into the stone; the wall between them stands a hand's width proud
      const [DEEP, PROUD] = [0.2, 0.06];
      const [p0, p1] = [(xs[0] + xs[1] - pier) / 2, (xs[0] + xs[1] + pier) / 2];
      plate(0, xs[0] - w / 2, 0, head);
      plate(xs[1] + w / 2, len, 0, head);
      plate(xs[0] + w / 2, p0, 0, head);
      plate(p1, xs[1] - w / 2, 0, head);
      plate(0, len, head, U);
      b.box((p0 + p1) / 2, 0, PROUD / 2, p1 - p0, U, PROUD, { top: false, back: false });
      // a soft shade in the corner beside the proud stone
      shade(p0 - 0.1, p0, 0, head, [1, 0.55, 0.55, 1]);
      shade(p1, p1 + 0.1, 0, head, [0.55, 1, 1, 0.55]);
      // the black band: over both doors and close down their outer sides, then out along the wall as the yellow walls' stripes do
      ink('#2a2726', FINISH.granite);
      const [l, r, y0, t] = [xs[0] - w / 2 - 0.17, xs[1] + w / 2 + 0.17, head + 0.03, 0.18];
      const band = (x0: number, x1: number, a: number, e: number, z = 0) => b.box((x0 + x1) / 2, a, z + 0.006, x1 - x0, e - a, 0.012, { bottom: true, back: false });
      band(l, p0, y0, y0 + t);
      band(p1, r, y0, y0 + t);
      band(p0, p1, y0, y0 + t, PROUD);
      band(l, l + 0.14, STRIPES[1][1], y0);
      band(r - 0.14, r, STRIPES[1][1], y0);
      for (const [a, e] of STRIPES) {
        band(0, l + 0.14, a, e);
        band(r - 0.14, len, a, e);
      }
      band(xs[0] + w / 2, p0, STRIPES[0][0], STRIPES[0][1]);
      band(p1, xs[1] - w / 2, STRIPES[0][0], STRIPES[0][1]);
      band(p0, p1, STRIPES[0][0], STRIPES[0][1], PROUD);
      ink(INK.skirting, FINISH.granite);
      band(0, xs[0] - w / 2, 0, 0.1);
      band(xs[1] + w / 2, len, 0, 0.1);
      band(p0, p1, 0, 0.1, PROUD);
      xs.forEach((x, i) => {
        const [x0, x1] = [x - w / 2, x + w / 2];
        // the cut through the stone, dark at its back
        ink(INK.granite, FINISH.stone);
        b.quadShaded([x0, 0, 0], [x0, 0, -DEEP], [x0, head, -DEEP], [x0, head, 0], [0.9, 0.5, 0.42, 0.8]).quadShaded([x1, 0, -DEEP], [x1, 0, 0], [x1, head, 0], [x1, head, -DEEP], [0.5, 0.9, 0.8, 0.42]);
        b.quadShaded([x0, head, -DEEP], [x1, head, -DEEP], [x1, head, 0], [x0, head, 0], [0.4, 0.4, 0.75, 0.75]);
        // the steel frame at the back of it, its inner edge turned in
        const [f0, f1, fh] = [x0 + jamb, x1 - jamb, head - panel];
        ink(INK.steel, FINISH.steel);
        plate(x0, f0, 0, head, -DEEP + 0.04);
        plate(f1, x1, 0, head, -DEEP + 0.04);
        plate(f0, f1, fh, head, -DEEP + 0.04);
        // the maker's small plate over the doors
        ink('#d5d8d4', FINISH.satin);
        plate(x - 0.075, x + 0.075, fh + 0.07, fh + 0.16, -DEEP + 0.044);
        ink('#5b605b', FINISH.steel);
        b.quad([f0, 0, -DEEP + 0.04], [f0, 0, -DEEP - 0.03], [f0, fh, -DEEP - 0.03], [f0, fh, -DEEP + 0.04]).quad([f1, 0, -DEEP - 0.03], [f1, 0, -DEEP + 0.04], [f1, fh, -DEEP + 0.04], [f1, fh, -DEEP - 0.03]);
        b.quad([f0, fh, -DEEP - 0.03], [f1, fh, -DEEP - 0.03], [f1, fh, -DEEP + 0.04], [f0, fh, -DEEP + 0.04]);
        // a dark granite threshold, and the grooved steel sill the doors run in
        ink('#26231f', FINISH.granite).quad([x0, 0.004, 0], [x1, 0.004, 0], [x1, 0.004, -DEEP + 0.04], [x0, 0.004, -DEEP + 0.04]);
        ink('#7d807c', FINISH.steel).quad([x0, 0.006, -DEEP + 0.04], [x1, 0.006, -DEEP + 0.04], [x1, 0.006, -DEEP - 0.06], [x0, 0.006, -DEEP - 0.06]);
        const z = -DEEP - 0.03;
        if (!i) {
          ink('#b4b9b4', FINISH.steel);
          for (const [d0, d1] of [[f0, x - 0.004], [x + 0.004, f1]]) {
            plate(d0, d1, 0.012, fh, z);
            // the folded edge of the leaf
            ink('#686d69', FINISH.steel);
            plate(d0 === f0 ? d1 - 0.018 : d0, d0 === f0 ? d1 : d0 + 0.018, 0.012, fh, z + 0.001);
            ink('#b4b9b4', FINISH.steel);
          }
          ink('#0b0b0c');
          plate(x - 0.005, x + 0.005, 0, fh, z - 0.001);
          return;
        }
        // the cabin: varnished wood in panels, steel strips between them, a steel rail, a lit ceiling
        const back = -DEEP - depth;
        const [c0, c1] = [f0 - 0.06, f1 + 0.06];
        ink('#3a302b').quad([c0, 0.003, z], [c1, 0.003, z], [c1, 0.003, back], [c0, 0.003, back]);
        const n = 3;
        for (let j = 0; j < n; j++) {
          const [p, q] = [c0 + ((c1 - c0) * j) / n, c0 + ((c1 - c0) * (j + 1)) / n];
          const [z0, z1] = [z + ((back - z) * j) / n, z + ((back - z) * (j + 1)) / n];
          ink(j % 2 ? '#c08036' : INK.wood, FINISH.wood);
          plate(p, q, 0, head, back);
          b.quad([c0, 0, z0], [c0, 0, z1], [c0, head, z1], [c0, head, z0]).quad([c1, 0, z1], [c1, 0, z0], [c1, head, z0], [c1, head, z1]);
          ink('#b9bcb6', FINISH.wood);
          if (j) plate(p - 0.022, p + 0.022, 0, head, back + 0.004);
          if (j) b.quad([c0 + 0.004, 0, z0 + 0.022], [c0 + 0.004, 0, z0 - 0.022], [c0 + 0.004, head, z0 - 0.022], [c0 + 0.004, head, z0 + 0.022]).quad([c1 - 0.004, 0, z0 - 0.022], [c1 - 0.004, 0, z0 + 0.022], [c1 - 0.004, head, z0 + 0.022], [c1 - 0.004, head, z0 - 0.022]);
        }
        ink('#4a443d', FINISH.wood);
        plate(c0, c1, 0, 0.12, back + 0.006);
        ink('#d8dcd9', FINISH.wood).box((c0 + c1) / 2, 0.88, back + 0.07, c1 - c0 - 0.12, 0.045, 0.03, { bottom: true });
        ink(INK.light, FINISH.light).quad([c0, head - 0.002, back], [c1, head - 0.002, back], [c1, head - 0.002, z], [c0, head - 0.002, z]);
      });
      // the brass plates: the two floors' indicator between the doors, and a call button beside each
      ink(INK.brass, FINISH.steel);
      const mid = (xs[0] + xs[1]) / 2;
      b.box(mid, 1.28, PROUD + 0.008, 0.36, 0.46, 0.016, { bottom: true, back: false });
      ink('#0c0c0e');
      plate(mid - 0.135, mid + 0.135, 1.5, 1.695, PROUD + 0.0165);
      ink(INK.brass, FINISH.steel);
      for (const c of [xs[0] + w / 2 + 0.17, xs[1] - w / 2 - 0.17]) b.box(c, 1.2, 0.006, 0.15, 0.27, 0.012, { bottom: true, back: false });
    };
    for (const w of ROOM_WALLS) wall(w);

    // ---------------------------------------------------------------- Over the glass: the tower's own windows from the inside, daylight in them
    const front = [...[...GLASS_LINES.right].reverse(), ...[...GLASS_LINES.left].reverse()];
    if (apart) sheet(apart.outdoors.mat(SURF.INDOOR, INK.light, FINISH.outdoors), front, 0, S);
    const cuts = [S, ...LEVELS.slice(0, 2).flatMap((l) => l.y.map((y) => y - HEIGHTS.floor)), T];
    for (let i = 0; i < cuts.length - 1; i++) {
      if (i % 2) ink('#ffffff', FINISH.daylight);
      else ink(INK.white);
      sheet(b, front, cuts[i], cuts[i + 1], { v: i % 2 ? [0, 1] : undefined });
    }

    // ---------------------------------------------------------------- The two balconies, and what you can see of the storeys behind them
    const rear: P2[] = [edge[0], ...[...below.slice(edge.length)].reverse(), NAME_WALL[0]];
    /** The balcony's cladding between two heights: flat along the straight run, smoothly round where it curves about the ring */
    const clad = (y0: number, y1: number) => {
      const bend = edge.slice(2, -1);
      const u = sheet(b, edge.slice(0, 3), y0, y1);
      const v = sheet(b, bend, y0, y1, { u0: u, centre: RING.centre });
      sheet(b, [bend[bend.length - 1], edge[edge.length - 1]], y0, y1, { u0: v });
    };
    for (const f of [0, 1]) {
      const y = f * F;
      ink(INK.orange, FINISH.panel);
      clad(APRON + y, SLOT0 + y);
      clad(SLOT1 + y, APRON_TOP + y);
      const inner = offsetLine(edge, -E.balcony.apronThickness);
      const ledge = (h: number, up: boolean) => {
        if (up) for (let i = 0; i < edge.length - 1; i++) b.quad([edge[i][0], h, edge[i][1]], [edge[i + 1][0], h, edge[i + 1][1]], [inner[i + 1][0], h, inner[i + 1][1]], [inner[i][0], h, inner[i][1]]);
        else for (let i = 0; i < edge.length - 1; i++) b.quad([inner[i][0], h, inner[i][1]], [inner[i + 1][0], h, inner[i + 1][1]], [edge[i + 1][0], h, edge[i + 1][1]], [edge[i][0], h, edge[i][1]]);
      };
      const line = offsetLine(edge, -E.balcony.apronThickness / 2);
      if (full) {
        // the slot is a real gap, as deep as the parapet is thick: a lit sill, a dark head, and a black rail running through it
        ink(INK.orangeDeep, FINISH.panel);
        ledge(APRON_TOP + y, true);
        ledge(SLOT0 + y, true);
        ink('#6b2a10', FINISH.panel);
        ledge(SLOT1 + y, false);
        ink(INK.rail, FINISH.satin);
        for (let i = 0; i < line.length - 1; i++) b.bar([line[i][0], SLOT0 + y + 0.07, line[i][1]], [line[i + 1][0], SLOT0 + y + 0.07, line[i + 1][1]], 0.035);
      } else {
        ink('#3a2017');
        sheet(b, edge, SLOT0 + y, SLOT1 + y);
      }
      // the thin black rail on its posts, a satin steel line along its top
      slight(() => {
        ink(INK.rail, FINISH.satin);
        for (let i = 0; i < line.length - 1; i++) {
          const [p, q] = [line[i], line[i + 1]];
          b.bar([p[0], RAIL + y - 0.02, p[1]], [q[0], RAIL + y - 0.02, q[1]], 0.045);
          if (!full) continue;
          const n = Math.max(1, Math.round(dist(p, q) / 0.75));
          for (let j = 0; j < n; j++) { const [x, z] = lerp2(p, q, j / n); b.bar([x, APRON_TOP + y, z], [x, RAIL + y - 0.03, z], 0.025); }
        }
      });
      // the corridor behind it: cream over tan, no door that nobody has measured
      const [y0, y1] = [F * (f + 1), f ? T : U + F];
      ink(INK.tan);
      sheet(b, rear, y0, y0 + 1.25);
      ink(INK.cream);
      sheet(b, rear, y0 + 1.25, y1);
      ink(INK.ceiling).poly(below, y1, [], true);
    }
    ink(INK.ceiling).poly(open, T, [], true);
    ink(INK.light, FINISH.light);
    for (const y of [U + F, T]) for (let r = -7; r <= 6; r += 2.6) for (let i = y === T ? 3 : 17; i <= 26; i += 3.4) {
      if (!full && y !== T) continue;
      const [p, q] = [lobby([r, i]), lobby([r + 1.2, i])];
      const over = y === T ? ROOM : below;
      if (![p, q].every(([x, z]) => pointInPolygon(x, z, over))) continue;
      const [l, m] = [offsetLine([p, q], 0.06), offsetLine([p, q], -0.06)];
      b.quad([l[0][0], y - 0.03, l[0][1]], [m[0][0], y - 0.03, m[0][1]], [m[1][0], y - 0.03, m[1][1]], [l[1][0], y - 0.03, l[1][1]]);
    }

    // ---------------------------------------------------------------- Columns through all three storeys, in an orange collar where the balcony meets them
    const r = E.innerColumns.diameter / 2;
    for (const [x, z] of INNER_COLUMNS) {
      const n = full ? 26 : 14;
      ink(INK.column, FINISH.satin).cyl(x, 0, z, r, r, T, n, { top: false });
      ink(INK.white, FINISH.satin).cyl(x, 0, z, r + 0.02, r + 0.02, 0.1, n);
      ink(INK.orange, FINISH.panel);
      // a finger lower than the ceiling it stands out of, or the two undersides flicker
      for (const f of [0, 1]) b.cyl(x, APRON + f * F - 0.02, z, r + 0.12, r + 0.12, APRON_TOP - APRON + 0.02, n, { bottom: true });
    }

    // ---------------------------------------------------------------- The reception desk: faceted black fronts over a set-back foot
    const { height: H, toeRecessBelow: TOE } = E.receptionDesk;
    const foot = offsetLine(DESK_FRONT, -0.14);
    // a warm light strip hidden under the front's edge shines down the board behind it and out over the floor
    ink(INK.light, FINISH.glow);
    sheet(b, foot, 0, TOE + 0.02);
    for (let i = 0; i < DESK_FRONT.length - 1; i++) {
      const [a, e] = [DESK_FRONT[i], DESK_FRONT[i + 1]];
      const n = full ? Math.max(1, Math.round(dist(a, e) / 1.3)) : 1;
      on(a, e, (len) => {
        for (let j = 0; j < n; j++) {
          const [x0, x1] = [(len * j) / n, (len * (j + 1)) / n];
          // each panel folded along its diagonal, now one way and now the other: the two halves catch the light differently
          const [m, z] = [(x0 + x1) / 2, full ? 0.045 : 0];
          const mid: P3 = [m, (TOE + H) / 2 + (j % 2 ? 0.12 : -0.12), z];
          const c: P3[] = [[x0, TOE, 0], [x1, TOE, 0], [x1, H - 0.05, 0], [x0, H - 0.05, 0]];
          ink(j % 2 ? '#33363a' : INK.desk, FINISH.granite);
          if (!full) b.quad(c[0], c[1], c[2], c[3]);
          else for (let k = 0; k < 4; k++) facet(c[k], c[(k + 1) % 4], mid);
        }
        ink('#54585e', FINISH.granite);
        b.quad([0, H - 0.05, 0.012], [len, H - 0.05, 0.012], [len, H - 0.012, 0.012], [0, H - 0.012, 0.012]);
        // its top edge ground off at an angle, where it catches the lamps
        ink('#74787e', FINISH.granite);
        b.quad([0, H - 0.012, 0.012], [len, H - 0.012, 0.012], [len, H, 0], [0, H, 0]);
        ink('#1d1e21', FINISH.granite);
        if (full) b.quad([0, TOE, -0.14], [len, TOE, -0.14], [len, TOE, 0], [0, TOE, 0]);
      });
    }
    const top = [...DESK_FRONT, ...[...DESK_BACK].reverse()];
    ink('#45494f', FINISH.granite).poly(top, H);
    ink(INK.desk, FINISH.granite);
    sheet(b, [DESK_FRONT[DESK_FRONT.length - 1], DESK_BACK[DESK_BACK.length - 1]], 0, H);
    sheet(b, [DESK_BACK[0], DESK_FRONT[0]], 0, H);
    if (full) sheet(b, [...DESK_BACK].reverse(), 0, H);

    // ---------------------------------------------------------------- Benches: solid faceted blocks over a small dark gap
    for (const bench of BENCHES) {
      const h = E.benches.height;
      const n = bench.length;
      const c: P2 = [bench.reduce((s, p) => s + p[0], 0) / n, bench.reduce((s, p) => s + p[1], 0) / n];
      const inset = (d: number) => bench.map((p) => lerp2(p, c, d / dist(p, c)));
      const line = full ? inset(0.05) : bench;
      if (full) ink(INK.dark).walls(line, 0, 0.07);
      ink(INK.bench, FINISH.granite);
      if (full) {
        const ccw = bench.reduce((s, p, i) => { const q = bench[(i + n - 1) % n]; return s + q[1] * p[0] - p[1] * q[0]; }, 0) > 0;
        const [lo, hi] = ccw ? [bench, line] : [[...bench].reverse(), [...line].reverse()];
        b.walls(bench, 0.07, h - 0.05);
        ink('#6a6d72', FINISH.granite); // the bevel
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          b.quad([lo[i][0], h - 0.05, lo[i][1]], [lo[j][0], h - 0.05, lo[j][1]], [hi[j][0], h, hi[j][1]], [hi[i][0], h, hi[i][1]]);
        }
        ink('#4e5156', FINISH.granite).poly(line, h);
      } else b.walls(bench, 0, h).poly(bench, h);
    }

    // the raised step along the back of one of them, where you can lean
    ink(INK.bench, FINISH.granite).walls(BENCH_STEP, E.benches.height, EST.benchStep.h);
    ink('#54575c', FINISH.granite).poly(BENCH_STEP, EST.benchStep.h);

    // ---------------------------------------------------------------- The slat screen under the left balcony: broken rows of blue-grey slats on slim posts
    on(SLATS[1], SLATS[0], (len) => {
      const [rows, h, deep] = [21, E.slatScreen.height, 0.06];
      const pitch = (h - 0.12) / rows;
      const high = pitch * 0.72;
      for (let i = 0; i < rows; i++) {
        const y = i * pitch + 0.08;
        const rand = (k: number) => { const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
        if (!full) {
          ink(INK.slats, FINISH.satin).quad([0, y, 0], [len, y, 0], [len, y + high, 0], [0, y + high, 0]);
          continue;
        }
        let x = rand(0) > 0.6 ? rand(1) * 0.3 : 0.03;
        for (let k = 1; x < len - 0.1; k++) {
          const w = Math.min(len - 0.03 - x, 0.4 + rand(k) * 0.95);
          ink(rand(k + 9) > 0.62 ? '#8294a9' : INK.slats, FINISH.satin).box(x + w / 2, y, 0, w, high, deep, { bottom: true });
          x += w + (rand(k + 4) > 0.72 ? 0.16 + rand(k + 2) * 0.3 : 0.035);
        }
      }
    });
    // what holds it: flat steel posts behind, rails at its foot and its head, plates screwed to the floor
    if (full) slight(() => on(SLATS[1], SLATS[0], (len) => {
      ink('#5c6b7f', FINISH.satin);
      const n = Math.round(len / 1.25);
      for (let j = 0; j <= n; j++) b.box(0.03 + ((len - 0.06) * j) / n, 0, -0.05, 0.05, U, 0.045, { top: false }).box(0.03 + ((len - 0.06) * j) / n, 0, -0.05, 0.13, 0.014, 0.13);
      for (const y of [0.03, E.slatScreen.height - 0.045]) b.box(len / 2, y, 0, len, 0.045, 0.075, { bottom: true });
    }));

    // ---------------------------------------------------------------- The directory board
    on(BOARD.a, BOARD.e, (len) => {
      ink(INK.board, FINISH.satin).box(len / 2, 0.03, -BOARD.thick / 2, len, BOARD.h - 0.03, BOARD.thick);
      ink('#a9aeb2', FINISH.steel);
      for (const x of [-0.012, len + 0.012]) b.box(x, 0.03, -BOARD.thick / 2, 0.024, BOARD.h - 0.018, BOARD.thick + 0.012);
      if (full) b.box(len / 2, BOARD.h, -BOARD.thick / 2, len, 0.012, BOARD.thick + 0.012);
      ink(INK.dark, FINISH.satin).box(len / 2, 0, -BOARD.thick / 2, len + 0.08, 0.03, BOARD.thick + 0.08);
    });

    // ---------------------------------------------------------------- The wing signs' boards, on two wires each (the print is lobbySigns.ts's)
    if (full) slight(() => Object.values(SIGNS).forEach((s) => {
      const [l, r] = signEnds(s);
      on(l, r, (len) => {
        ink('#b4b9bc', FINISH.steel).box(len / 2, s.h[0] - 0.014, 0, len + 0.028, s.h[1] - s.h[0] + 0.028, 0.05, { bottom: true });
        for (const x of [0.16, 0.84]) b.bar([len * x, s.h[1], 0], [len * x, U, 0], 0.014).box(len * x, U - 0.012, 0, 0.06, 0.012, 0.06, { bottom: true, top: false });
      });
    }));
  });
  if (apart) for (const g of Object.values(apart)) g.pop();
}

/** The small plate over a corridor's closed doors: across their wall and up, in metres, and how far its frame stands out */
export const PLAQUE_Z = 0.09;
export const plaqueAt = (len: number): readonly [number, number, number, number] => {
  const { w, h } = EST.plaque;
  const y = (EST.doors.head + EST.doors.top) / 2;
  return [(len - w) / 2, (len + w) / 2, y - h / 2, y + h / 2];
};

/** Glass cases on the wall behind A's corridor (`yellowWallA`: two notice boards): along the wall, up, in metres */
export function noticeCases(w: RoomWall): ReadonlyArray<readonly [number, number, number, number]> {
  const len = dist(w.a, w.e);
  return w.id === 'notices' ? [0.27, 0.73].map((s) => [len * s - 0.6, len * s + 0.6, 1.5, 2.4] as const) : [];
}

/** Everything that stops you in there, the block's own walls with the lobby cut out of them included */
export function lobbySolids(k: BlockKit, ctx: CampusContext): void {
  const base = HEIGHTS.floor;
  const canopy = LAYOUT.tower.canopy.undersideY;
  k.solid('building', GROUND_OUTLINE, 0, canopy);
  k.solid('building', VOID_OUTLINE, canopy, base + T);
  // a hair over the drawn floor, its lines and its ring: the soft shadow under your feet lies on top of them
  k.solid('ground', ROOM, 0, base + 0.03);
  // ceilings: the follow camera stays under them
  k.solid('building', underBalcony(6), base + U, canopy + 0.01);
  for (const c of Object.values(CORRIDORS)) k.solid('building', c, base + K, canopy + 0.01);
  // glass stops you, but not the camera behind you
  const slab = (a: P2, e: P2, y0: number, y1: number, thick: number, thin: boolean) => k.onWall(a, e, (len) => k.solidBox('building', len / 2, 0, len, thick, y0, y1, thin));
  for (const l of Object.values(GLASS_LINES)) for (let i = 0; i < l.length - 1; i++) slab(l[i], l[i + 1], 0, canopy, 0.1, true);
  const H = E.receptionDesk.height;
  for (let i = 0; i < DESK_FRONT.length - 1; i++) k.solid('prop', [DESK_FRONT[i], DESK_FRONT[i + 1], DESK_BACK[i + 1], DESK_BACK[i]], base, base + H);
  for (const bench of BENCHES) k.solid('prop', bench, base, base + E.benches.height);
  k.solid('prop', BENCH_STEP, base, base + EST.benchStep.h);
  const r = E.innerColumns.diameter / 2 + 0.02;
  for (const [x, z] of INNER_COLUMNS) k.solid('prop', Array.from({ length: 8 }, (_, i): P2 => [x + Math.cos((i / 8) * 2 * Math.PI) * r, z + Math.sin((i / 8) * 2 * Math.PI) * r]), base, base + T, true);
  slab(SLATS[1], SLATS[0], base, base + E.slatScreen.height, 0.12, true);
  k.onWall(BOARD.a, BOARD.e, (len) => k.solidBox('prop', len / 2, -BOARD.thick / 2, len, BOARD.thick, base, base + BOARD.h));
  ctx.pave(ROOM.map(toCampus));
}
