import { GeoBuilder, type P2 } from '../../geo';
import { DOORWAY, GROUND_GLASS, LAYOUT, TOWER_TURN, dist, lerp2 } from './footprint';
import { pushSite } from './kit';
import { PLAQUE_Z, noticeCases, plaqueAt } from './lobby';
import { LETTERING, artUv, type LobbyArt } from './lobbyAtlas';
import { BOARD, DESK_FRONT, EST, GLASS_LINES, HEIGHTS, LIFT_DOORS, LIFT_WALL, NAME_WALL, ROOM_WALLS, SIGNS, signEnds } from './lobbyPlan';
import type * as THREE from 'three';

/**
 * What is printed in the lobby, and its glass, as quads for the campus's one sign mesh (campusScene.ts): two more sheets there, no draw call.
 * Everything hangs a few millimetres off the thing it is printed on (lobby.ts)
 */
const E = LAYOUT.lobby;

type Uv = readonly [number, number, number, number];
const corners = ([u0, v0, u1, v1]: Uv) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const;

function build(draw: (b: GeoBuilder, on: (a: P2, e: P2, f: (len: number) => void) => void) => void): THREE.BufferGeometry {
  const b = new GeoBuilder();
  pushSite(b);
  draw(b, (a, e, f) => {
    b.push(a[0], HEIGHTS.floor, a[1], Math.atan2(-(e[1] - a[1]), e[0] - a[0]));
    f(dist(a, e));
    b.pop();
  });
  b.pop();
  const g = b.build();
  g.deleteAttribute('color');
  g.deleteAttribute('surf');
  return g;
}

export const lobbySigns = (): THREE.BufferGeometry => build((b, on) => {
  const print = (id: LobbyArt, x0: number, x1: number, y0: number, y1: number, z: number) =>
    b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], corners(artUv(id)));

  on(BOARD.a, BOARD.e, (len) => print('board', 0, len, 0.03, BOARD.h, 0.004));
  // the wing signs hang across their corridors, printed on both faces
  for (const [wing, s] of Object.entries(SIGNS)) {
    const [l, r] = signEnds(s);
    for (const [a, e] of [[l, r], [r, l]]) on(a, e, (len) => print(`sign${wing}` as LobbyArt, 0, len, s.h[0], s.h[1], 0.028));
  }
  on(NAME_WALL[0], NAME_WALL[1], () => {
    const { tv, framedPictures: pic } = E.nameWall;
    print('lettering', LETTERING.s[0], LETTERING.s[1], LETTERING.h[0], LETTERING.h[1], 0.03);
    print('tv', tv.s[0] + 0.026, tv.s[1] - 0.026, tv.h[0] + 0.026, tv.h[1] - 0.026, 0.084);
    print('picture', pic.s[0] + 0.05, pic.s[1] - 0.05, pic.h[0] + 0.05, pic.h[1] - 0.05, 0.044);
  });
  const [d0, d1] = [DESK_FRONT[2], DESK_FRONT[3]];
  on(d0, d1, (len) => print('reception', len * 0.36, len * 0.36 + 0.94, 0.72, 1.0, 0.06));
  on(LIFT_WALL[0], LIFT_WALL[1], () => {
    const xs = LIFT_DOORS.map((p) => dist(LIFT_WALL[0], p));
    const { head } = EST.lifts;
    xs.forEach((x, i) => print(i ? 'lift2' : 'lift1', x - 0.29, x + 0.29, head + 0.012, head + 0.307, 0.026));
    const mid = (xs[0] + xs[1]) / 2;
    // on the brass plates: the indicator on the pier between the doors, which stands 6 cm proud, a call button on the flat stone beside each
    print('indicator', mid - 0.13, mid + 0.13, 1.507, 1.689, 0.08);
    const p = EST.lifts.door / 2 + 0.17;
    for (const x of [xs[0] + p, xs[1] - p]) print('call', x - 0.054, x + 0.054, 1.245, 1.425, 0.015);
  });
  for (const w of ROOM_WALLS) {
    if (w.end) on(w.a, w.e, (len) => { const [x0, x1, y0, y1] = plaqueAt(len); print(`plate${w.end!}`, x0, x1, y0, y1, PLAQUE_Z + 0.003); });
    for (const [x0, x1, y0, y1] of noticeCases(w)) on(w.a, w.e, () => print('notices', x0, x1, y0, y1, 0.026));
  }
});

/** The entrance's glass, both faces: the panes between porch and lobby and the two leaves that stand open. Blended, so it comes last of all */
export const lobbyGlass = (): THREE.BufferGeometry => build((b, on) => {
  const [u0, v0, u1, v1] = artUv('glass');
  const pane = (a: P2, e: P2, y0: number, y1: number) => {
    for (const [p, q] of [[a, e], [e, a]]) on(p, q, (len) => b.quad([0, y0, 0], [len, y0, 0], [len, y1, 0], [0, y1, 0], corners([u0, v0 + ((v1 - v0) * y0) / HEIGHTS.soffit, u1, v0 + ((v1 - v0) * y1) / HEIGHTS.soffit])));
  };
  for (const l of Object.values(GLASS_LINES)) for (let i = 0; i < l.length - 1; i++) {
    // one sheet of glass about every 1.3 m
    const n = Math.max(1, Math.round(dist(l[i], l[i + 1]) / 1.3));
    for (let j = 0; j < n; j++) pane(lerp2(l[i], l[i + 1], j / n), lerp2(l[i], l[i + 1], (j + 1) / n), 0, HEIGHTS.soffit);
  }
  pane(GLASS_LINES.left[GLASS_LINES.left.length - 1], GLASS_LINES.right[0], HEIGHTS.door, HEIGHTS.soffit);
  const z = GROUND_GLASS.right[0][1];
  b.push(0, HEIGHTS.floor, 0, TOWER_TURN);
  for (const s of [-1, 1]) {
    const x = s * (DOORWAY.half + 0.04);
    for (const f of [-1, 1]) b.quad([x, 0.03, z + 0.52 - f * 0.48], [x, 0.03, z + 0.52 + f * 0.48], [x, HEIGHTS.door - 0.03, z + 0.52 + f * 0.48], [x, HEIGHTS.door - 0.03, z + 0.52 - f * 0.48], corners([u0, v0, u1, v0 + (v1 - v0) * 0.7]));
  }
  b.pop();
});
