import type { P2 } from '../geo';
import type { BuildingSpec } from '../layout';
import { HOSPITAL, atHospital } from './avenue';

/**
 * The rest of the surroundings, placed by hand (docs/surroundings-spec): **no OpenStreetMap data in here** (that is osmRoads.ts). Positions were
 * read off the satellite picture the campus was measured on; sizes are the picture's, heights are by eye. Two kinds:
 * - `SOUTH_BLOCKS`: the big buildings as plain blocks, each at its real place and size. The hospital's front on the avenue is built on two of them
 *   (build/southHospital.ts), the college's on a block the campus already had (build/southCollege.ts)
 * - the simple country around them: village houses and shops over the main road, walls, lanes, the eastern pond, trees
 */
const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const drum = (x: number, z: number, r: number, n = 14): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r]);
const TILE = '#b06a58';
const CREAM = '#ece6da';
/** the hospital's pale blue-violet end walls */
const VIOLET = '#aab4d8';

/**
 * The SMVMCH hospital block (west of the avenue) and the SMV Super Speciality Hospital (its own long building, further west, behind the lane) are two
 * different buildings (the user, 26 Dec 2026); the great canopy of the drive-through is the first one's (the satellite picture). Then the medical college's ring and south wing, whose north and west wings the campus already had
 * (`OTHER_BLOCKS`), and the staff blocks east of it
 */
export const SOUTH_BLOCKS: BuildingSpec[] = [
  { id: 'hospital-front', pts: [[-76, 70], [-46.5, 70], [-46.5, 87.5], atHospital(HOSPITAL.half, -HOSPITAL.deep), atHospital(-HOSPITAL.half, -HOSPITAL.deep), [-76, 123]], floors: 5, wall: CREAM, accent: VIOLET, well: [-62.5, 95.5, 11], roof: TILE },
  // white with blue strips and a cream stair tower: what you see first on your left as you come in by the Arch Gate
  { id: 'hospital-wing', pts: rect(-67, 127, -53.4, 141), floors: 5, wall: '#f3f2ee', accent: '#5f7fd0', roof: TILE, pergola: true },
  { id: 'hospital-rear', pts: rect(-112, 68, -82, 118), floors: 5, wall: CREAM, accent: VIOLET, well: [-97, 93, 11], roof: TILE },
  { id: 'hospital-link', pts: rect(-82.4, 80, -75.6, 108), floors: 4, wall: '#f1eee6', accent: VIOLET, roof: '#cfc9bc' },
  { id: 'hospital-north', pts: rect(-80, 47.5, -64, 70), floors: 4, wall: CREAM, accent: VIOLET, roof: TILE },
  { id: 'hospital-south', pts: rect(-85, 118, -69, 148), floors: 4, wall: CREAM, accent: VIOLET, roof: TILE },
  { id: 'super-speciality', pts: rect(-155, 60, -129.4, 150), floors: 4, wall: '#f0ebe0', accent: '#5f86b8', roof: '#b4573f' },
  { id: 'college-ring', pts: drum(41, 98, 10.6), floors: 4, wall: '#efe4dc', accent: '#c98d85', roof: TILE },
  { id: 'college-south', pts: [[24, 106], [50, 105], [62, 110], [63, 118], [52, 127], [24, 134]], floors: 4, wall: '#f3ebe6', accent: '#e3c8bd', roof: TILE },
  { id: 'staff-c', pts: rect(82, 77, 116, 97.5), floors: 4, wall: '#edd8d0', accent: '#c98d80', roof: TILE },
  { id: 'staff-d', pts: rect(85, 111, 118, 128), floors: 3, wall: '#edd8d0', accent: '#c98d80', roof: TILE },
];

/** What stood where the hospital really is until now: two plain blocks. The first trees were rolled round them, and still are (foliage.ts) */
export const FORMER_BLOCKS: P2[][] = [
  [[-58, 47], [-55.4, 54], [-54.6, 63], [-55.4, 72], [-58, 80], [-76, 80], [-76, 47]],
  rect(-100, 44, -76, 88),
];

/** The middle of the main road, read off the satellite picture: what is built along it is set out on this */
const ROAD: P2[] = [[-200, 197], [-154, 199], [-104, 197.4], [-43, 187], [46, 172], [95, 163.6], [164, 152.2]];
export function streetAt(x: number): { z: number; rot: number } {
  const i = Math.min(ROAD.length - 1, Math.max(1, ROAD.findIndex((p) => p[0] >= x)));
  const [a, b] = [ROAD[i - 1], ROAD[i]];
  return { z: a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]), rot: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) };
}

export interface House {
  x: number;
  z: number;
  /** its front looks this way (three.js rotation.y of a box whose front is +z) */
  rot: number;
  w: number;
  d: number;
  floors: 1 | 2 | 3;
  wall: string;
  trim: string;
  kind: 'house' | 'shop' | 'tiled';
}
const WALLS = ['#e9dcc3', '#d9e3da', '#c3dae3', '#efd6bd', '#e6c8c6', '#f1ebdd', '#cddcc6', '#e6d08e', '#dcd3e6'];
const TRIMS = ['#7a4a35', '#2f5d7c', '#3f6b4a', '#8a2f2f', '#4b5157'];
const house = (i: number, x: number, z: number, rot: number, w: number, d: number, floors: House['floors'], kind: House['kind']): House => ({
  x, z, rot, w, d, floors, kind, wall: WALLS[(i * 5 + 2) % WALLS.length], trim: TRIMS[(i * 3 + 1) % TRIMS.length],
});

/** Shops and houses along the far side of the main road, west to east: [x, width, depth, storeys, kind]. The gaps are the mouths of the lanes */
const FAR_SIDE: Array<[number, number, number, House['floors'], House['kind']]> = [
  [-172, 11, 9, 1, 'tiled'], [-143, 10, 9, 2, 'house'], [-131, 9, 9, 1, 'shop'], [-109, 10, 9, 2, 'house'], [-98.5, 9, 9, 1, 'tiled'],
  [-77, 10, 9, 2, 'shop'], [-66, 9, 9, 1, 'tiled'], [-31.6, 13, 8, 2, 'house'],
  [-12.6, 8, 9, 2, 'shop'], [6, 9, 9, 1, 'tiled'], [30.4, 8.4, 9, 2, 'house'], [39.2, 6.6, 9, 1, 'shop'],
  [55, 9.6, 9, 1, 'tiled'], [66, 9.6, 9, 2, 'house'], [78, 10, 9, 1, 'shop'], [88, 7, 9, 1, 'tiled'], [106, 10, 9, 2, 'house'], [118, 10, 9, 1, 'tiled'], [131, 10, 9, 2, 'house'], [146, 10, 9, 1, 'tiled'],
];
/** Lanes on the picture that OpenStreetMap does not have, and the odd ends that join its lanes to the campus's own roads */
export const SHELL_LANES: Array<{ path: P2[]; width: number; surface: 'lane' | 'path' }> = [
  { path: [[-20.4, 184], [-19.6, 214], [-17.6, 246]], width: 3.2, surface: 'lane' },
  { path: [[-4.6, 181.4], [-3.4, 206], [-1, 240]], width: 3, surface: 'lane' },
  { path: [[-122.3, 43], [-118.4, 37.4], [-109, 35]], width: 4, surface: 'lane' },
  // from the college's drive round the south of it to the avenue's wall
  { path: [[57.6, 130.4], [40, 139.4], [10, 141.4], [-14, 139], [-26.2, 136.6]], width: 2.6, surface: 'path' },
  // the lane south of the hospital
  { path: [[-50.4, 152.6], [-74, 153.2], [-104, 151.8], [-125, 149]], width: 3.4, surface: 'lane' },
];
/** Lanes with houses down both sides: a point of the lane near the main road and one further in */
const LANE_ROWS: Array<[P2, P2]> = [
  [[-154, 199], [-145, 255]], [[-120, 198], [-112, 251]], [[-88, 195], [-79, 249]], [[-20.4, 184], [-17.6, 246]], [[-4.6, 181.4], [-1, 240]], [[46, 172], [56, 230]], [[95, 164], [112, 224]],
];
const ROWS = [20, 32, 44];

/** The village over the main road, front row first */
export const VILLAGE: House[] = (() => {
  const out: House[] = FAR_SIDE.map(([x, w, d, floors, kind], i) => {
    const { z, rot } = streetAt(x);
    const back = 6.2 + d / 2 + (i % 3) * 0.7;
    // the front looks back over the road, at the campus
    return house(i, x + Math.sin(rot) * back, z + Math.cos(rot) * back, rot + Math.PI, w, d, floors, kind);
  });
  LANE_ROWS.forEach(([a, b], l) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uz] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    ROWS.forEach((s, r) => {
      for (const side of [-1, 1]) {
        const i = l * 7 + r * 2 + (side > 0 ? 1 : 0);
        // the two lanes by the gate share the ground between them: one row there. And none where another road crosses the rows
        if ((l === 3 && side < 0) || (r === 0 && i % 5 === 3) || (r === 2 && (l === 1 || l === 2)) || (r === 1 && l === 6 && side > 0)) continue;
        const d = 7 + (i % 3) * 0.6;
        const off = side * (2.9 + d / 2 + (i % 2) * 0.5);
        out.push(house(i + 40, a[0] + ux * (s + 3) - uz * off, a[1] + uz * (s + 3) + ux * off, Math.atan2(uz * side, -ux * side), 8.2 + (i % 4) * 0.7, d, i % 4 === 1 ? 2 : 1, i % 3 === 0 ? 'tiled' : 'house'));
      }
    });
  });
  // three on the campus's side, past the end of the wall
  [[101, 9], [112, 10], [124, 9]].forEach(([x, w], i) => {
    const { z, rot } = streetAt(x);
    out.push(house(i + 90, x, z - 10.6, rot, w, 8.4, i === 1 ? 2 : 1, i ? 'house' : 'shop'));
  });
  return out;
})();

/** The two shops everybody knows: RUSI's ice-cream parlour opposite the gate, on your right as you leave (the drive-through), and the café to its east */
export const SHOP_FRONTS: Array<{ id: 'rusi' | 'melting-mouth'; x: number; w: number; d: number; h: number; wall: string; board: string; awning: string }> = [
  { id: 'rusi', x: -47.6, w: 13.4, d: 9, h: 3.6, wall: '#ece4cf', board: '#1f93c4', awning: '#93a8a8' },
  { id: 'melting-mouth', x: 18.6, w: 10.4, d: 9, h: 4.4, wall: '#e8c9c0', board: '#7c2f3c', awning: '#c98d5f' },
];
/** Their middle, set back from the road */
export function shopAt(s: { x: number; d: number }): { x: number; z: number; rot: number } {
  const { z, rot } = streetAt(s.x);
  const back = 6.4 + s.d / 2;
  return { x: s.x + Math.sin(rot) * back, z: z + Math.cos(rot) * back, rot: rot + Math.PI };
}

/** The cream compound wall along the campus's side of the main road, both ways from the gate's planters */
const along = (x0: number, x1: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n; return [x, streetAt(x).z - 5.4]; });
export const ROAD_WALLS: P2[][] = [[[-51.9, 183.2], ...along(-55, -122, 6)], [[-20.4, 178], ...along(-17, 92, 8)]];
/** Light poles along the far side: x */
export const POLES = [-140, -112, -84, -58.4, -23.6, 2, 26, 50, 74, 100, 126];

/** The pond east of the hostels, and its bank */
export const EAST_POND: P2[] = [[114.8, 6], [118, -5], [130, -9.6], [149, -11.2], [166, -10], [176, -3], [178.4, 9], [175, 23], [163, 30], [146, 31.4], [128, 31.6], [117.4, 26]];
/** The round garden between the avenue and the college */
export const ROUND_GARDEN = { x: -5, z: 121, r: 8.6 };

/** Plain clumps of trees [x, z, size], solid low shapes in the ground's own mesh: no leaf cards, so nothing to blend on a phone */
export const CLUMPS: Array<[number, number, number]> = [
  // the belt between the main road and the hospital
  [-71, 171, 1.7], [-79, 162, 1.4], [-89, 172, 1.8], [-99, 164, 1.6], [-110, 173, 1.7], [-120, 164, 1.5], [-133, 176, 1.8], [-147, 166, 1.6], [-160, 178, 1.7], [-101, 181, 1.4],
  // and between it and the college
  [0, 162, 1.7], [11, 152, 1.6], [22, 158, 1.8], [33, 150, 1.6], [45, 154, 1.7], [56, 146, 1.6], [68, 150, 1.8], [80, 142, 1.6], [92, 146, 1.5], [18, 167, 1.4],
  // the college's garden, seen over the avenue's wall
  [10, 108, 1.4], [-13, 108.6, 1.2], [-19.4, 113, 1.3], [14, 118, 1.5], [6, 131, 1.5], [16, 128, 1.3], [67, 89, 1.3], [74, 128, 1.4], [122, 118, 1.6], [128, 104, 1.7], [130, 88, 1.6], [132, 70, 1.7], [122, 52, 1.6], [134, 46, 1.8],
  // round the pond
  [108, 16, 1.5], [109, -8, 1.6], [150, 40, 1.8], [166, 39, 1.6], [124, -20, 1.6], [142, -22, 1.8],
  // west of the hospitals
  [-168, 98, 1.6], [-172, 122, 1.8], [-166, 146, 1.7], [-182, 108, 1.7], [-118, 126, 1.3], [-92, 128, 1.4], [-101, 137, 1.6], [-115, 142, 1.5],
  // the village
  [-164, 214, 1.5], [-134, 226, 1.6], [-101, 222, 1.7], [-66, 214, 1.6], [-56, 228, 1.8], [-40, 212, 1.5], [-36, 236, 1.8], [-62, 252, 1.7], [22, 204, 1.6], [30, 222, 1.8], [14, 236, 1.7], [76, 190, 1.7], [82, 212, 1.8], [128, 184, 1.7], [140, 206, 1.8], [160, 176, 1.6],
];

/** Every upright piece's corners (verify: nobody can walk to one, none stands on a road, no two houses share their ground) */
export function shellFootprints(): Array<{ id: string; pts: P2[] }> {
  const turned = (x: number, z: number, rot: number, w: number, d: number): P2[] => {
    const [c, s] = [Math.cos(rot), Math.sin(rot)];
    return ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as const).map(([u, v]): P2 => [x + u * c + v * s, z - u * s + v * c]);
  };
  return [
    ...SOUTH_BLOCKS.map((b) => ({ id: b.id, pts: b.pts })),
    ...VILLAGE.map((h, i) => ({ id: `house-${i}`, pts: turned(h.x, h.z, h.rot, h.w, h.d) })),
    ...SHOP_FRONTS.map((s) => { const at = shopAt(s); return { id: s.id, pts: turned(at.x, at.z, at.rot, s.w, s.d) }; }),
    { id: 'east-pond', pts: EAST_POND },
  ];
}
