import { SURF } from '../geo';
import { NEWS_STANDS, STAND_POSTER, STAND_SIZE } from '../newsStands';
import type { CampusContext } from './context';
import { circle } from './terrain';

const CRIMSON = '#a3173a';
const STEEL = '#2b3238';
const NEWSPRINT = '#e4e3dc';

/** Painted steel newspaper racks: sloping shelf of folded papers, a stack below, masthead board on top (lettering: standSigns) */
export function buildNewsStands(ctx: CampusContext): void {
  const { width: W, depth: D, height: H } = STAND_SIZE;
  for (const { position: [x, y, z], rotationY, chunk } of NEWS_STANDS) {
    const b = ctx.chunks[chunk];
    b.push(x, y, z, rotationY);
    // Plinth and cabinet, open at the front
    b.mat(SURF.GLOSS, STEEL).box(0, 0, 0, W - 0.1, 0.1, D - 0.08, { top: false, back: false });
    b.mat(SURF.GLOSS, CRIMSON);
    b.box(0, 0.1, -0.02, W, 0.68, D - 0.06, { top: false });
    // Sloping shelf
    b.quad([-W / 2, 0.78, D / 2 - 0.05], [W / 2, 0.78, D / 2 - 0.05], [W / 2, 1.1, -D / 2 + 0.01], [-W / 2, 1.1, -D / 2 + 0.01]);
    b.quad([W / 2, 0.78, -D / 2 + 0.01], [-W / 2, 0.78, -D / 2 + 0.01], [-W / 2, 1.1, -D / 2 + 0.01], [W / 2, 1.1, -D / 2 + 0.01]);
    for (const s of [-1, 1]) {
      const n = b.vert([(s * W) / 2, 0.78, D / 2 - 0.05], [s, 0, 0], 0, 0);
      b.vert([(s * W) / 2, 1.1, -D / 2 + 0.01], [s, 0, 0], 0, 0);
      b.vert([(s * W) / 2, 0.78, -D / 2 + 0.01], [s, 0, 0], 0, 0);
      if (s > 0) b.tri(n, n + 2, n + 1);
      else b.tri(n, n + 1, n + 2);
    }
    b.mat(SURF.GLOSS, STEEL).box(0, 0.76, D / 2 - 0.03, W, 0.08, 0.04, { back: false, left: false, right: false });
    // Two papers side by side on the slope, a headline block and a picture on each
    const slope = (px: number, t: number): [number, number, number] => [px, 0.805 + 0.32 * t, D / 2 - 0.05 - (D - 0.06) * t];
    const onSlope = (x0: number, x1: number, t0: number, t1: number, colour: string, lift = 0) => {
      const q = [slope(x0, t0), slope(x1, t0), slope(x1, t1), slope(x0, t1)].map(([a, h, c]) => [a, h + lift, c + lift * 0.7] as const);
      b.mat(SURF.PAINT, colour).quad(q[0], q[1], q[2], q[3]);
    };
    for (const cx of [-0.2, 0.2]) {
      onSlope(cx - 0.17, cx + 0.17, 0.12, 0.92, NEWSPRINT);
      onSlope(cx - 0.14, cx + 0.14, 0.72, 0.84, '#22262a', 0.006);
      onSlope(cx - 0.14, cx + 0.02, 0.28, 0.62, cx < 0 ? '#c99a2e' : '#4a7d8c', 0.006);
    }
    // Front panel: a canary poster in a frame, as on a tea stall
    b.mat(SURF.PAINT, '#f0c51c').quad([-0.3, 0.2, D / 2 - 0.045], [0.3, 0.2, D / 2 - 0.045], [0.3, 0.68, D / 2 - 0.045], [-0.3, 0.68, D / 2 - 0.045]);
    b.mat(SURF.PAINT, '#1b1d1f');
    for (const [y0, w] of [[0.54, 0.24], [0.41, 0.2], [0.28, 0.24]]) b.quad([-w, y0, D / 2 - 0.038], [w, y0, D / 2 - 0.038], [w, y0 + 0.08, D / 2 - 0.038], [-w, y0 + 0.08, D / 2 - 0.038]);
    // Masthead board on two posts
    b.mat(SURF.GLOSS, STEEL);
    for (const px of [-0.36, 0.36]) b.box(px, 0.78, -0.17, 0.05, 0.66, 0.05, { top: false });
    b.mat(SURF.GLOSS, CRIMSON).box(0, 1.42, -0.15, W + 0.1, H - 1.42, 0.09, { bottom: true });
    // Over it the headline board (its print: campusScene.ts standSigns, painted by textures.ts setNewsFront)
    const { width: PW, y0: P0, y1: P1, rim } = STAND_POSTER;
    b.mat(SURF.PAINT, '#f0c51c').box(0, P0 - rim, -0.15, PW + 2 * rim, P1 - P0 + 2 * rim, 0.09, { bottom: true });
    b.pop();

    ctx.colliders.box('prop', x, z, W + 0.06, D, y - 0.05, y + P1 + rim, rotationY);
    ctx.shade.blob(x, z, 0.85, 0.5, y + 0.04, 8);
    ctx.pave(circle(x, z, 1.4, 8));
  }
}
