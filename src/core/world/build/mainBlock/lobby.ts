import { SURF, pointInPolygon, type GeoBuilder, type P2, type P3 } from '../../geo';
import type { CampusContext } from '../context';
import { LAYOUT, dist, lerp2, lobby, offsetLine, toCampus } from './footprint';
import { pushSite, sheet, type BlockKit } from './kit';
import {
  BENCHES, BOARD, CORRIDORS, DESK_BACK, DESK_FRONT, EST, GLASS_LINES, GROUND_OUTLINE, HEIGHTS, INNER_COLUMNS, LIFT_DOORS, LIFT_HALL, LIFT_WALL, NAME_WALL, RING, ROOM, ROOM_WALLS,
  SIGNS, SLATS, VOID_OUTLINE, balconyEdge, signEnds, underBalcony, voidEdge, type RoomWall,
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
 * in the shader (`SURF.INDOOR`): the sun never has to reach in here
 */
const E = LAYOUT.lobby;
const { under: U, corridor: K, top: T, soffit: S, storey: F } = HEIGHTS;
const [APRON, APRON_TOP] = [E.heights.L1_apronBottom, E.heights.L1_apronTop];
const [SLOT0, SLOT1] = E.heights.L1_slot;
const RAIL = E.heights.L1_railTop;
const STRIPES = [[0.95, 0.975], [1.2, 1.35]] as const;

/** How a surface answers the lamps (`seed` of SURF.INDOOR) */
export const FINISH = { matt: 0, terrazzo: 1, granite: 2, light: 3, stone: 4, daylight: 5, tiles: 6 } as const;
export const INK = {
  white: '#f3f2ee', yellow: E.palette.yellowWall, floor: E.palette.floor, corridorFloor: '#d8cfba', ceiling: E.palette.ceiling, stripe: '#474b53', skirting: '#7d7166',
  orange: E.balcony.colour, orangeDeep: '#d9683f', rail: '#17181a', column: E.innerColumns.colour, line: E.floorLines.colour, ring: '#26282c', desk: E.receptionDesk.colour, bench: E.benches.colour,
  slats: E.slatScreen.colour, board: '#5d7390', granite: '#7a5e4e', steel: '#6d776f', wood: '#c08a45', cream: '#e6dcc3', tan: '#c9ad84', light: '#ffffff', red: '#c22a22', dark: '#14161a', grey: '#a7a49d',
} as const;

const inBoth = (b: GeoBuilder, draw: () => void) => {
  pushSite(b, HEIGHTS.floor);
  draw();
  b.pop();
};

export function drawLobby(b: GeoBuilder, full: boolean): void {
  inBoth(b, () => {
    const ink = (hex: string, finish = 0) => b.mat(SURF.INDOOR, hex, finish);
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

    // ---------------------------------------------------------------- Floor: terrazzo, the circuit lines, the dark ring and its arms
    ink(INK.floor, FINISH.terrazzo).poly(open, 0.004).poly(below, 0.004);
    ink(INK.corridorFloor, FINISH.terrazzo);
    for (const c of Object.values(CORRIDORS)) b.poly(c, 0.004);
    ink(INK.line, FINISH.granite);
    const strip = (path: readonly P2[], width: number, y: number) => {
      const [l, r] = [offsetLine(path, -width / 2), offsetLine(path, width / 2)];
      for (let i = 0; i < path.length - 1; i++) b.quad([r[i][0], y, r[i][1]], [r[i + 1][0], y, r[i + 1][1]], [l[i + 1][0], y, l[i + 1][1]], [l[i][0], y, l[i][1]]);
    };
    for (const p of E.floorLines.paths) strip(p.map((q) => lobby([q[0], q[1]])), E.floorLines.width, 0.009);
    ink(INK.ring, FINISH.granite).ring(RING.centre[0], RING.centre[1], RING.inner, RING.outer, 0.01, full ? 48 : 24);
    for (const arm of E.ring.arms) strip(arm.map((q) => lobby([q[0], q[1]])), E.ring.armWidth, 0.008);

    // ---------------------------------------------------------------- Ceilings, the glowing ring over the ring in the floor, the lamps
    ink(INK.ceiling).poly(below, U, [], true);
    for (const c of Object.values(CORRIDORS)) b.poly(c, K, [], true);
    if (full) {
      ink(INK.ceiling, FINISH.tiles).poly(LIFT_HALL, U - 0.02, [], true);
      // a plain beam between the tiles and the lobby's flat ceiling
      const [p, q] = [LIFT_HALL[4], LIFT_HALL[3]];
      on(p, q, (len) => ink(INK.ceiling).box(len / 2, U - 0.2, 0, len, 0.2, 0.3, { bottom: true, top: false }));
    }
    // over each corridor's mouth the ceiling steps down
    ink(INK.ceiling);
    for (const c of Object.values(CORRIDORS)) sheet(b, [c[0], c[3]], K, U);
    const glow = (r0: number, r1: number, y: number, drop: number, n: number) => {
      const [cx, cz] = RING.centre;
      const at = (r: number, i: number, h: number): P3 => [cx + Math.cos((i / n) * 2 * Math.PI) * r, h, cz + Math.sin((i / n) * 2 * Math.PI) * r];
      for (let i = 0; i < n; i++) {
        b.quad(at(r0, i, y - drop), at(r1, i, y - drop), at(r1, i + 1, y - drop), at(r0, i + 1, y - drop));
        if (!drop) continue;
        b.quad(at(r1, i + 1, y - drop), at(r1, i, y - drop), at(r1, i, y), at(r1, i + 1, y));
        b.quad(at(r0, i, y - drop), at(r0, i + 1, y - drop), at(r0, i + 1, y), at(r0, i, y));
      }
    };
    ink(INK.light, FINISH.light);
    glow(RING.inner + 0.12, RING.outer - 0.12, U, full ? 0.07 : 0.02, full ? 48 : 24);
    if (full) {
      const lamp = (p: P2, y: number, r = 0.09) => b.quad([p[0] - r, y, p[1] - r], [p[0] + r, y, p[1] - r], [p[0] + r, y, p[1] + r], [p[0] - r, y, p[1] + r]);
      for (const c of Object.values(CORRIDORS)) {
        const [a, e] = [lerp2(c[0], c[3], 0.5), lerp2(c[1], c[2], 0.5)];
        const n = Math.max(1, Math.round(dist(a, e) / 2));
        for (let i = 0; i < n; i++) lamp(lerp2(a, e, (i + 0.5) / n), K - 0.006);
      }
      for (let r = -10; r <= 5; r += 2) for (let i = 13; i <= 31; i += 2) {
        const p = lobby([r, i]);
        const clear = (q: P2) => pointInPolygon(q[0], q[1], below) && !pointInPolygon(q[0], q[1], LIFT_HALL);
        if (dist(p, RING.centre) > 3.5 && [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([x, z]) => clear([p[0] + x, p[1] + z]))) lamp(p, U - 0.006);
      }
      // square light panels in the lift hall's tiled ceiling
      const [h0, h1, h2, h3] = LIFT_HALL;
      for (const s of [0.28, 0.72]) for (const t of [0.3, 0.66]) lamp(lerp2(lerp2(h0, h1, t), lerp2(h3, h2, t), s), U - 0.028, 0.28);
    }

    // ---------------------------------------------------------------- Walls
    /** Yellow: the thick dark stripe at waist height in long dashes with three ticks between them, the thin one under it, a brown skirting */
    const yellow = (len: number, from = 0, to = len) => {
      if (to - from < 0.15) return;
      ink(INK.stripe);
      plate(from, to, STRIPES[0][0], STRIPES[0][1], 0.006);
      const [y0, y1] = STRIPES[1];
      if (!full) plate(from, to, y0, y1, 0.006);
      else for (let x = from; x < to; x += 3) {
        plate(x, Math.min(to, x + 2.4), y0, y1, 0.006);
        for (let j = 0; j < 3; j++) if (x + 2.62 + j * 0.13 < to) plate(x + 2.55 + j * 0.13, x + 2.62 + j * 0.13, y0, y1, 0.006);
      }
      if (full) ink(INK.skirting).quad([from, 0, 0.012], [to, 0, 0.012], [to, 0.12, 0.012], [from, 0.12, 0.012]);
    };
    const wall = (w: RoomWall) => on(w.a, w.e, (len) => {
      if (w.kind === 'granite') return liftWall(len);
      const flat = w.kind === 'yellow' ? INK.yellow : w.kind === 'end' ? INK.cream : w.kind === 'grey' ? INK.grey : INK.white;
      ink(w.kind === 'door' ? INK.white : flat);
      plate(0, len, 0, w.top);
      if (w.kind === 'yellow') yellow(len);
      if (w.kind === 'name') nameWall(len);
      if (w.kind === 'door') {
        const h = E.darkDoor.height;
        ink('#2c2522');
        plate(0.08, len - 0.08, 0, h, 0.01);
        if (full) {
          ink(INK.stripe).box(len / 2, h, 0.03, len, 0.08, 0.06, { bottom: true });
          for (const x of [0.04, len - 0.04]) b.box(x, 0, 0.03, 0.08, h, 0.06, { top: false });
          ink(INK.steel).box(len - 0.24, 1.0, 0.04, 0.12, 0.03, 0.05, { bottom: true });
        }
      }
      if (!full) return;
      if (w.kind === 'white') { ink('#d9d6cf'); plate(0, len, 0, 0.1, 0.012); }
      // the closed end of a corridor: a plain partition with a trim. The board on it (lobbySigns.ts) says it opens later
      if (w.kind === 'end') { ink(INK.stripe); plate(0, len, 0, 0.12, 0.012); ink('#cfc4a8'); plate(0, len, K - 0.12, K, 0.012); }
      if (w.kind === 'grey') extinguisher(len / 2);
      if (w.id === 'B') serviceWindow(len - EST.serviceWindow.s);
      for (const c of noticeCases(w)) noticeCase(c);
    });
    /** A red bottle on its hook, left of the dark door */
    const extinguisher = (x: number) => {
      ink(INK.red).cyl(x, 0.55, 0.1, 0.085, 0.085, 0.42, 8, { top: false }).cyl(x, 0.97, 0.1, 0.085, 0.03, 0.09, 8);
      ink(INK.dark).cyl(x, 1.06, 0.1, 0.025, 0.025, 0.08, 6).bar([x, 1.1, 0.1], [x - 0.11, 0.8, 0.17], 0.025);
    };
    const frame = (x0: number, x1: number, y0: number, y1: number, w: number, d: number) => {
      const [cx, cw] = [(x0 + x1) / 2, x1 - x0];
      b.box(cx, y1, d / 2, cw + 2 * w, w, d, { bottom: true, back: false }).box(cx, y0 - w, d / 2, cw + 2 * w, w, d, { bottom: true, back: false });
      for (const x of [x0 - w / 2, x1 + w / 2]) b.box(x, y0, d / 2, w, y1 - y0, d, { top: false, back: false });
    };
    const serviceWindow = (x: number) => {
      const { w, h: [y0, y1] } = EST.serviceWindow;
      ink('#1c2430', FINISH.granite);
      plate(x - w / 2, x + w / 2, y0, y1, 0.014);
      ink(INK.white);
      frame(x - w / 2, x + w / 2, y0, y1, 0.07, 0.05);
      b.box(x, y0 - 0.12, 0.11, w + 0.3, 0.05, 0.22, { bottom: true, back: false });
    };
    const noticeCase = ([x0, x1, y0, y1]: readonly [number, number, number, number]) => {
      ink('#2b302f');
      plate(x0, x1, y0, y1, 0.02);
      ink('#cfd4d6');
      frame(x0, x1, y0, y1, 0.05, 0.07);
    };

    const nameWall = (len: number) => {
      const { squares, squareModule: m, colours, tv, framedPictures: pic } = E.nameWall;
      for (const q of squares as ReadonlyArray<{ c: string; s: number; h: number; hh?: number }>) {
        ink(colours[q.c as keyof typeof colours]);
        plate(q.s, q.s + m, q.h, q.h + (q.hh ?? m), q.c === 'beige' ? 0.006 : 0.012);
      }
      ink(INK.dark);
      b.box((tv.s[0] + tv.s[1]) / 2, tv.h[0], 0.04, tv.s[1] - tv.s[0], tv.h[1] - tv.h[0], 0.08, { bottom: true, back: false });
      b.box((pic.s[0] + pic.s[1]) / 2, pic.h[0], 0.02, pic.s[1] - pic.s[0], pic.h[1] - pic.h[0], 0.04, { bottom: true, back: false });
      if (full) { ink('#d9d6cf'); plate(0, len, 0, 0.1, 0.012); }
    };

    /** Brown granite round the two lifts, a black band framing the pair: the left one shut, the right one standing open on its wooden cabin */
    const liftWall = (len: number) => {
      const { door: w, head, depth } = EST.lifts;
      const xs = LIFT_DOORS.map((p) => dist(LIFT_WALL[0], p));
      ink(INK.granite, FINISH.stone);
      if (!full) {
        plate(0, len, 0, U);
        ink(INK.steel);
        for (const x of xs) plate(x - w / 2, x + w / 2, 0, head, 0.02);
        return;
      }
      plate(0, xs[0] - w / 2, 0, head);
      plate(xs[0] + w / 2, xs[1] - w / 2, 0, head);
      plate(xs[1] + w / 2, len, 0, head);
      plate(0, len, head, U);
      ink(INK.dark, FINISH.granite);
      const [l, r, top, t] = [xs[0] - w / 2 - 0.5, xs[1] + w / 2 + 0.5, head + 0.62, 0.13];
      plate(l, r, top - 0.42, top - 0.42 + 0.2, 0.008);
      plate(l, l + t, STRIPES[1][1], top - 0.42, 0.008);
      plate(r - t, r, STRIPES[1][1], top - 0.42, 0.008);
      // the walls' two stripes run on across the granite, round the doors
      for (const [y0, y1] of [STRIPES[1], [STRIPES[0][0], STRIPES[0][0] + 0.04]]) {
        plate(0, l + t, y0, y1, 0.008);
        plate(r - t, len, y0, y1, 0.008);
        if (y0 < 1) plate(xs[0] + w / 2 + 0.1, xs[1] - w / 2 - 0.1, y0, y1, 0.008);
      }
      xs.forEach((x, i) => {
        const [x0, x1] = [x - w / 2, x + w / 2];
        ink(INK.steel);
        frame(x0 + 0.05, x1 - 0.05, 0.001, head - 0.05, 0.09, 0.05);
        // the lining of the opening
        const back = i ? -depth : -0.12;
        b.quad([x0, 0, 0], [x0, 0, -0.12], [x0, head, -0.12], [x0, head, 0]).quad([x1, 0, -0.12], [x1, 0, 0], [x1, head, 0], [x1, head, -0.12]);
        b.quad([x0, head, -0.12], [x1, head, -0.12], [x1, head, 0], [x0, head, 0]);
        ink('#3a3d3c', FINISH.granite).quad([x0, 0.004, 0], [x1, 0.004, 0], [x1, 0.004, back], [x0, 0.004, back]);
        if (!i) {
          ink('#7b857d');
          plate(x0, x - 0.006, 0, head, -0.12);
          plate(x + 0.006, x1, 0, head, -0.12);
          ink(INK.dark);
          plate(x - 0.006, x + 0.006, 0, head, -0.121);
          return;
        }
        // the cabin: wood panels with a dark joint, a steel rail, a lit ceiling
        const n = 3;
        for (let j = 0; j < n; j++) {
          ink(j % 2 ? '#cc9750' : INK.wood);
          const [p, q] = [x0 + (w * j) / n, x0 + (w * (j + 1)) / n];
          plate(p + 0.008, q - 0.008, 0, head, back);
          const [z0, z1] = [back * (j / n) - 0.12 * (1 - j / n), back * ((j + 1) / n) - 0.12 * (1 - (j + 1) / n)];
          b.quad([x0, 0, z0], [x0, 0, z1], [x0, head, z1], [x0, head, z0]).quad([x1, 0, z1], [x1, 0, z0], [x1, head, z0], [x1, head, z1]);
        }
        ink(INK.dark);
        plate(x0, x1, 0, head, back - 0.004);
        ink('#d8dcd9').box(x, 0.88, back + 0.06, w - 0.12, 0.05, 0.03, { bottom: true });
        ink(INK.light, FINISH.light).quad([x0, head - 0.002, back], [x1, head - 0.002, back], [x1, head - 0.002, -0.12], [x0, head - 0.002, -0.12]);
      });
    };
    for (const w of ROOM_WALLS) wall(w);

    // ---------------------------------------------------------------- Over the glass: the tower's own windows from the inside, daylight in them
    const front = [...[...GLASS_LINES.right].reverse(), ...[...GLASS_LINES.left].reverse()];
    const cuts = [S, ...LEVELS.slice(0, 2).flatMap((l) => l.y.map((y) => y - HEIGHTS.floor)), T];
    for (let i = 0; i < cuts.length - 1; i++) {
      if (i % 2) ink('#ffffff', FINISH.daylight);
      else ink(INK.white);
      sheet(b, front, cuts[i], cuts[i + 1], { v: i % 2 ? [0, 1] : undefined });
    }

    // ---------------------------------------------------------------- The two balconies, and what you can see of the storeys behind them
    const rear: P2[] = [edge[0], ...[...below.slice(edge.length)].reverse(), NAME_WALL[0]];
    for (const f of [0, 1]) {
      const y = f * F;
      ink(INK.orange);
      sheet(b, edge, APRON + y, SLOT0 + y);
      sheet(b, edge, SLOT1 + y, APRON_TOP + y);
      ink('#3d2018');
      sheet(b, edge, SLOT0 + y, SLOT1 + y);
      const inner = offsetLine(edge, -E.balcony.apronThickness);
      if (full) {
        ink(INK.orangeDeep);
        for (let i = 0; i < edge.length - 1; i++) b.quad([edge[i][0], APRON_TOP + y, edge[i][1]], [edge[i + 1][0], APRON_TOP + y, edge[i + 1][1]], [inner[i + 1][0], APRON_TOP + y, inner[i + 1][1]], [inner[i][0], APRON_TOP + y, inner[i][1]]);
      }
      // the thin black rail on its posts
      ink(INK.rail);
      const line = offsetLine(edge, -E.balcony.apronThickness / 2);
      for (let i = 0; i < line.length - 1; i++) {
        const [p, q] = [line[i], line[i + 1]];
        b.bar([p[0], RAIL + y - 0.02, p[1]], [q[0], RAIL + y - 0.02, q[1]], 0.045);
        if (!full) continue;
        const n = Math.max(1, Math.round(dist(p, q) / 0.75));
        for (let j = 0; j < n; j++) { const [x, z] = lerp2(p, q, j / n); b.bar([x, APRON_TOP + y, z], [x, RAIL + y - 0.03, z], 0.025); }
      }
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
      const n = full ? 18 : 10;
      ink(INK.column).cyl(x, 0, z, r, r, T, n, { top: false });
      ink(INK.white).cyl(x, 0, z, r + 0.02, r + 0.02, 0.1, n);
      ink(INK.orangeDeep);
      // a finger lower than the ceiling it stands out of, or the two undersides flicker
      for (const f of [0, 1]) b.cyl(x, APRON + f * F - 0.02, z, r + 0.12, r + 0.12, APRON_TOP - APRON + 0.02, n, { bottom: true });
    }

    // ---------------------------------------------------------------- The reception desk: faceted black fronts over a set-back foot
    const { height: H, toeRecessBelow: TOE } = E.receptionDesk;
    const foot = offsetLine(DESK_FRONT, -0.14);
    ink(INK.dark);
    sheet(b, foot, 0, TOE);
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
          ink(j % 2 ? '#33363b' : INK.desk, FINISH.granite);
          if (!full) b.quad(c[0], c[1], c[2], c[3]);
          else for (let k = 0; k < 4; k++) facet(c[k], c[(k + 1) % 4], mid);
        }
        ink('#40444a', FINISH.granite);
        plate(0, len, H - 0.05, H, 0.012);
      });
    }
    const top = [...DESK_FRONT, ...[...DESK_BACK].reverse()];
    ink('#3a3e44', FINISH.granite).poly(top, H);
    ink(INK.desk);
    sheet(b, [DESK_FRONT[DESK_FRONT.length - 1], DESK_BACK[DESK_BACK.length - 1]], 0, H);
    sheet(b, [DESK_BACK[0], DESK_FRONT[0]], 0, H);
    if (full) sheet(b, [...DESK_BACK].reverse(), 0, H);

    // ---------------------------------------------------------------- Benches: solid faceted blocks over a small dark gap
    for (const bench of BENCHES) {
      const h = E.benches.height;
      const n = bench.length;
      const c: P2 = [bench.reduce((s, p) => s + p[0], 0) / n, bench.reduce((s, p) => s + p[1], 0) / n];
      const inset = (d: number) => bench.map((p) => lerp2(p, c, d / dist(p, c)));
      const line = full ? inset(0.07) : bench;
      if (full) ink(INK.dark).walls(line, 0, 0.07);
      ink(INK.bench, FINISH.granite);
      if (full) {
        const ccw = bench.reduce((s, p, i) => { const q = bench[(i + n - 1) % n]; return s + q[1] * p[0] - p[1] * q[0]; }, 0) > 0;
        const [lo, hi] = ccw ? [bench, line] : [[...bench].reverse(), [...line].reverse()];
        b.walls(bench, 0.07, h - 0.07);
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          b.quad([lo[i][0], h - 0.07, lo[i][1]], [lo[j][0], h - 0.07, lo[j][1]], [hi[j][0], h, hi[j][1]], [hi[i][0], h, hi[i][1]]);
        }
        b.poly(line, h);
      } else b.walls(bench, 0, h).poly(bench, h);
    }

    // ---------------------------------------------------------------- The slat screen under the left balcony: broken rows of blue-grey slats on slim posts
    on(SLATS[1], SLATS[0], (len) => {
      const [rows, h] = [17, E.slatScreen.height];
      const pitch = h / rows;
      for (let i = 0; i < rows; i++) {
        const y = i * pitch + 0.05;
        const rand = (k: number) => { const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
        if (!full) {
          ink(INK.slats).quad([0, y, 0], [len, y, 0], [len, y + 0.125, 0], [0, y + 0.125, 0]);
          continue;
        }
        let x = rand(0) * 0.35;
        for (let k = 1; x < len - 0.12; k++) {
          const w = Math.min(len - x, 0.55 + rand(k) * 0.75);
          ink(rand(k + 9) > 0.6 ? '#8ea1ba' : INK.slats).box(x + w / 2, y, 0, w, 0.125, 0.05, { bottom: true });
          x += w + 0.03 + rand(k + 4) * 0.1;
        }
      }
      if (!full) return;
      ink('#7f8fa6');
      for (let j = 0; j <= 4; j++) b.box(0.03 + ((len - 0.06) * j) / 4, 0, -0.045, 0.045, h, 0.04, { back: true });
    });

    // ---------------------------------------------------------------- The directory board
    on(BOARD.a, BOARD.e, (len) => {
      ink(INK.board).box(len / 2, 0.02, -BOARD.thick / 2, len, BOARD.h - 0.02, BOARD.thick);
      ink(INK.dark).box(len / 2, 0, -BOARD.thick / 2, len + 0.04, 0.03, BOARD.thick + 0.04);
    });

    // ---------------------------------------------------------------- The wing signs' boards, on two wires each (the print is lobbySigns.ts's)
    if (full) for (const s of Object.values(SIGNS)) {
      const [l, r] = signEnds(s);
      on(l, r, (len) => {
        ink('#e9e7e0').box(len / 2, s.h[0], 0, len, s.h[1] - s.h[0], 0.04, { bottom: true });
        ink(INK.stripe);
        for (const x of [0.16, 0.84]) b.bar([len * x, s.h[1], 0], [len * x, U, 0], 0.012);
      });
    }
  });
}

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
  const r = E.innerColumns.diameter / 2 + 0.02;
  for (const [x, z] of INNER_COLUMNS) k.solid('prop', Array.from({ length: 8 }, (_, i): P2 => [x + Math.cos((i / 8) * 2 * Math.PI) * r, z + Math.sin((i / 8) * 2 * Math.PI) * r]), base, base + T, true);
  slab(SLATS[1], SLATS[0], base, base + E.slatScreen.height, 0.12, true);
  k.onWall(BOARD.a, BOARD.e, (len) => k.solidBox('prop', len / 2, -BOARD.thick / 2, len, BOARD.thick, base, base + BOARD.h));
  ctx.pave(ROOM.map(toCampus));
}
