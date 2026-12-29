import { GeoBuilder, SURF, type P2, type P3 } from '../geo';
import { AUD, slopeY } from './auditorium';
import { AUDITORIUM_SPEC, BLUE_SHEDS, ENTRANCE_ARCH_SPEC, FLOOR_H, HOSTEL_BLOCKS, OTHER_BLOCKS, POND_SPEC } from '../layout';
import { packColor } from './neighbours';

/**
 * What the campus leaves on the horizon while it is not drawn: from down the avenue (south/avenue.ts SOUTH_SWAP) the courtyard, the auditorium, the
 * east blocks and the pond are gone, and these few plain boxes stand in their places, at their own size and colours, in the same mesh as the main
 * block's far massing. No draw call of their own; never drawn from the campus itself
 */
export function buildSkyline(): GeoBuilder {
  const b = new GeoBuilder();
  // the east blocks (the `neighboursEast` chunk)
  const mid = (pts: readonly P2[], k: 0 | 1) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2;
  for (const s of [...HOSTEL_BLOCKS, ...OTHER_BLOCKS].filter((s) => mid(s.pts, 1) <= 21 && mid(s.pts, 0) > 40)) {
    const h = s.floors * FLOOR_H;
    b.mat(SURF.FACADE, s.wall, packColor(s.accent)).walls(s.pts, 0, h);
    b.mat(SURF.PLASTER, '#f0ede6').walls(s.pts, h, h + 0.85);
    b.mat(SURF.ROOF, s.roof).poly(s.pts, h + 0.8);
  }
  for (const [x, z, w, d, h] of BLUE_SHEDS.filter(([x]) => x > 40)) b.mat(SURF.RIBBED, '#3b97d2').box(x, 0, z, w, h + 1, d);
  // the auditorium
  const [ax, , az] = AUDITORIUM_SPEC.position;
  const [aw, ad] = AUDITORIUM_SPEC.colliderSize;
  const ah = AUDITORIUM_SPEC.wallHeight * AUDITORIUM_SPEC.scale;
  b.mat(SURF.PLASTER, '#e9e3d6').box(ax, 0, az, aw, ah, ad, { top: false });
  // its roof falls from the avenue side to the back (build/auditorium.ts)
  const [rx, z0, z1, y0, y1] = [aw / 2 + 0.7, az - ad / 2 + 0.6, az + ad / 2 - 0.7, slopeY(AUD.rearZ) * AUDITORIUM_SPEC.scale, slopeY(6.4) * AUDITORIUM_SPEC.scale];
  b.mat(SURF.RIBBED, '#cfcdc6').quad([ax - rx, y1, z1], [ax + rx, y1, z1], [ax + rx, y0, z0], [ax - rx, y0, z0]);
  b.mat(SURF.PLASTER, '#c3c2c6').quad([ax - rx, ah, z1], [ax + rx, ah, z1], [ax + rx, y1, z1], [ax - rx, y1, z1]);
  for (const s of [-1, 1]) b.quad(...([[ax + s * rx, ah, s > 0 ? z1 : z0], [ax + s * rx, ah, s > 0 ? z0 : z1], [ax + s * rx, s > 0 ? y0 : y1, s > 0 ? z0 : z1], [ax + s * rx, s > 0 ? y1 : y0, s > 0 ? z1 : z0]] as [P3, P3, P3, P3]));
  // the Main Gate: its two piers and the lintel, grey round a crimson frame
  const G = ENTRANCE_ARCH_SPEC;
  const post = (G.width - G.opening) / 2;
  b.mat(SURF.PLASTER, '#b9bfc3');
  for (const s of [-1, 1]) b.box(s * (G.width - post) * 0.5, 0, G.position[2], post, G.height, 1.25);
  b.box(0, G.height - 0.95, G.position[2], G.width, 0.95, 1.25, { bottom: true });
  // still water over the campus pond's bed
  b.mat(SURF.GLOSS, '#8ba15f').poly(POND_SPEC.shore, -0.3);
  return b;
}
