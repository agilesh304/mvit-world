import { SURF, type P2, type P3 } from '../../geo';
import { A_WALLS, LAYOUT, PROW, ROOF_Y, WALL_TOP, dist } from './footprint';
import { PAINT, type BlockKit } from './kit';
import { EYE } from './mainBlockOverrides';

const P = LAYOUT.pergolaA;
const [BEAM_W, BEAM_H] = P.beam;

/** A stout post that narrows towards the top */
function post(k: BlockKit, x: number, y0: number, z: number): void {
  k.core.mat(SURF.PAINT, PAINT.pergola).cyl(x, y0, z, EYE.post.foot, EYE.post.head, P.undersideY - y0, 4, { top: false, flat: true, phase: Math.PI / 4 });
}

/**
 * A's roof pergola: two long beams with close cross slats, 3.2 m over the wall top, along the courtyard side, round the corner and along the end
 * face, where its posts stand on the three pilasters. It stops at a white triangular fin where the wall steps back
 */
export function buildPergola(k: BlockKit): void {
  const { outer, end, step } = A_WALLS;
  const midY = (P.undersideY + P.topY) / 2;
  const run = (a: P2, e: P2, from: number, to: number, back0: number, back1: number, stations?: readonly number[]) => k.onWall(a, e, () => {
    const beam = (x0: number, x1: number, z: number) => k.bar(0, PAINT.pergola, [x0, midY, z], [x1, midY, z], BEAM_W, BEAM_H);
    beam(from, to, -BEAM_W / 2);
    beam(back0, back1, -P.depth + BEAM_W / 2);
    const n = Math.round((back1 - back0) / P.slatSpacing);
    for (let i = 0; i <= n; i++) {
      const x = back0 + ((back1 - back0) * i) / n;
      k.box(1, PAINT.pergola, x, midY - 0.05, -P.depth / 2, 0.12, 0.26, P.depth - BEAM_W);
    }
    const posts = Math.round((back1 - back0) / P.postSpacing);
    const at = stations ?? Array.from({ length: posts + 1 }, (_, i) => back0 + ((back1 - back0) * i) / posts);
    at.forEach((x, i) => {
      post(k, x, WALL_TOP, -BEAM_W / 2);
      if (stations ? x < back1 : i > 0) post(k, x, ROOF_Y, -P.depth + BEAM_W / 2);
    });
  });
  const length = dist(outer.a, outer.e);
  // the courtyard side runs from the corner to the step; the end face from the corner back towards the turret
  run(outer.a, outer.e, -0.1, length, P.depth - BEAM_W, length - 0.3);
  const endLength = dist(end.a, end.e);
  let s = 0;
  const pilasters = (LAYOUT.facades.A_end_southeast.sequence as Array<[string, number]>).flatMap(([kind, w]) => { s += w; return kind === 'yellow' ? [s - w / 2] : []; });
  run(end.a, end.e, endLength - P.wrapsEndFace, endLength + 0.1, endLength - P.wrapsEndFace, endLength - P.depth + BEAM_W, pilasters);
  // the slats of the square where the two runs meet; the end face's last post stands at the corner
  k.onWall(outer.a, outer.e, () => {
    for (let x = 0.9; x < P.depth - BEAM_W; x += P.slatSpacing) k.box(1, PAINT.pergola, x, midY - 0.05, -P.depth / 2, 0.12, 0.26, P.depth - BEAM_W);
  });
  // the fin: an upright white triangle along the step, tall at the front
  k.onWall(step.a, step.e, () => {
    const [t, y, l] = [0.2, 25.2, P.depth];
    const f = (x: number, h: number, z: number): P3 => [x, h, z];
    const b = k.core.mat(SURF.PAINT, PAINT.pergola);
    b.quad(f(0, WALL_TOP, 0.02), f(l, WALL_TOP, 0.02), f(0, y, 0.02), f(0, y, 0.02));
    b.quad(f(l, WALL_TOP, -t), f(0, WALL_TOP, -t), f(0, y, -t), f(0, y, -t));
    b.quad(f(0, WALL_TOP, -t), f(0, WALL_TOP, 0.02), f(0, y, 0.02), f(0, y, -t));
    b.quad(f(0, y, 0.02), f(l, WALL_TOP, 0.02), f(l, WALL_TOP, -t), f(0, y, -t));
  });
}

/** The one-storey maroon prow that wraps A's outer corner and comes to an angled point, with dark windows on its two long faces */
export function buildProw(k: BlockKit): void {
  const { core: b, fine } = k;
  const top = LAYOUT.maroonProw.topY;
  const [back, point, shoulder, tip] = PROW;
  const face = (a: P2, e: P2, windows: Array<[number, number]>) => k.onWall(a, e, (len) => {
    b.mat(SURF.PANEL, PAINT.maroon, 1.2).quad([0, 0, 0], [len, 0, 0], [len, top, 0], [0, top, 0]);
    for (const [t0, t1] of windows) {
      const [x0, x1] = [t0 * len, t1 * len];
      b.mat(SURF.CURTAIN, PAINT.glassDark, t0 * 40).quad([x0, 0.75, 0.012], [x1, 0.75, 0.012], [x1, 3.1, 0.012], [x0, 3.1, 0.012], [[0, 0], [Math.round((x1 - x0) / 1.2) * 0.92, 0], [Math.round((x1 - x0) / 1.2) * 0.92, 2.74], [0, 2.74]]);
      fine.mat(SURF.PAINT, '#5e1523').box((x0 + x1) / 2, 3.1, 0.12, x1 - x0 + 0.3, 0.14, 0.24, { back: false, bottom: true });
    }
  });
  // left to right as you look at it: along the end face, then round the point along the courtyard side
  face(back, point, [[0.12, 0.36], [0.46, 0.68], [0.76, 0.94]]);
  face(point, shoulder, [[0.12, 0.86]]);
  face(shoulder, tip, [[0.1, 0.62]]);
  b.mat(SURF.PAINT, '#74202f').poly(PROW, top);
  k.solid('building', PROW, 0, top);
}
