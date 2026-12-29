/**
 * South of the junction (core/world/south, build/south.ts, build/skyline.ts), played by `npm run verify` (scripts/verify-world.checks.tsx calls it and
 * counts the avenue's draw calls in its own sweep of the map): the avenue walked end to end and stopped at the barricades, the hospital's steps and
 * deck and the college's plaza and portico with it, the swap between the two halves of the world and its band, OpenStreetMap's credit, and that
 * nothing of the surroundings costs a draw call or asks a server for anything.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { COPY } from '../src/core/copy/dictionary';
import OSM from '../src/core/data/osm/surroundings-roads.json';
import { detailView, zoneDrawn, type ZoneSpec } from '../src/core/perf/detailZones';
import { WALKS, avenueRoute } from '../src/core/world/build/south';
import { southSigns } from '../src/core/world/build/southSigns';
import { UNSEEN_FROM_SOUTH, createCampusScene } from '../src/core/world/campusScene';
import { pointInPolygon, type P2, type Solid } from '../src/core/world/geo';
import { AVENUE_ANNEX, PARK_SPEC, ROAD_SPLINES, splinePoints } from '../src/core/world/layout';
import {
  ARCH_GATE, AVENUE_LINE, AVENUE_YARD, BARRICADES, COLLEGE, GATE_BAY, GATE_DOOR, GATE_HALF, GATE_ISLAND, HOSPITAL, KERBS, KERB_AT, KERB_H, PLAZA, SIDE_MOUTHS, SOUTH_SWAP, SUNKEN_GARDEN, TEMPLE, atCollege, atGate, atHospital, avenueAt,
  avenueTrees, besideAvenue, isSouth,
} from '../src/core/world/south/avenue';
import { AVENUE_WAY, OSM_CREDIT, OSM_LINK, OSM_ROADS, OSM_WAYS, mainRoadZ, osmLine } from '../src/core/world/south/osmRoads';
import { ROUND_GARDEN, SHELL_LANES, SOUTH_BLOCKS, shellFootprints, streetAt } from '../src/core/world/south/shell';
import { SOUTH_ART, SOUTH_SHEET } from '../src/core/world/south/signArt';
import { SOON_HOLD, SOON_IDS, SOON_SPOTS, soonDistance, soonNear } from '../src/core/world/south/soonSpots';
import { YARD, YARD_WALKS } from '../src/core/world/south/yard';
import { CLASS_DOOR_SPOT } from '../src/core/classroom/classroomLayout';
import { SPOTS } from '../src/core/world/spots';
import { TEASE_SPOTS } from '../src/core/world/teases';
import { MapPanel } from '../src/ui/CampusMap';

type Check = (name: string, ok: boolean, detail?: string) => void;
type Season = 'ordinary' | 'christmas' | 'newYear' | 'pongal';
/** The dearest frame in each part of the map: a shadow redraw, PT Sir, Biscuit, the rings and seven other players counted */
export type AreaCalls = Record<'Fast' | 'Full', Record<'mvit' | 'avenue', Record<Season, number>>>;
type Scene = ReturnType<typeof createCampusScene>;

/** The user's ceilings, everywhere you can walk and in every season */
const CEILING = { Fast: 50, Full: 55 } as const;
/** Meshes in the static campus, each tier: as many as before there was anything south of the junction */
const CAMPUS_MESHES = { Full: 28, Fast: 27 } as const;

const off = (x: number, z: number, line: readonly P2[]): number => {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return d;
};
/** Round a footprint, a point every 0.8 */
const rim = (pts: readonly P2[]): P2[] =>
  pts.flatMap((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8));
    return Array.from({ length: n }, (_, k): P2 => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
const filesIn = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(path.join(dir, e.name)) : [path.join(dir, e.name).replace(/\\/g, '/')]));
/** Every text a tree of elements would show (plain components only; hooks are the stub's) */
const textsOf = (node: unknown): string[] => {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(textsOf);
  const el = node as { type?: unknown; props?: { children?: unknown } } | null;
  return el && typeof el === 'object' && el.props ? textsOf(el.props.children) : [];
};

export function southChecks(
  check: Check,
  w: {
    full: Scene;
    low: Scene;
    walkable: ReadonlyArray<readonly [number, number, number]>;
    solids: readonly Solid[];
    trunks: number;
    areas: AreaCalls;
    lobby: Record<'Fast' | 'Full', number>;
    zoned: readonly THREE.Object3D[];
    season: readonly THREE.Object3D[];
  }
): void {
  const { from, to } = BARRICADES;
  /** How far past the line of the barricades (negative: on the avenue's side) */
  const past = (x: number, z: number): number => {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return ((z - from[1]) * (to[0] - from[0]) - (x - from[0]) * (to[1] - from[1])) / l;
  };

  // ---- walking
  const south = w.walkable.filter(([, z]) => z > 67);
  {
    const stand = (x: number, z: number) => south.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.45) || (z <= 67 && w.walkable.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.45));
    /** a point every 1.2 along a way */
    const along = (path: readonly P2[]): P2[] => path.flatMap((a, i) => {
      const e = path[i + 1];
      const n = e ? Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 1.2) : 1;
      return Array.from({ length: n }, (_, k): P2 => (e ? [a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n] : a));
    });
    const route = avenueRoute();
    const walks = Object.values(WALKS).flatMap(along);
    const shut = [...route, ...walks].filter(([x, z]) => !stand(x, z));
    const G = ARCH_GATE;
    const ways = [-1, 1].flatMap((s) => [G.pier / 2 + G.bay / 2, GATE_DOOR.x].map((x) => atGate(s * x, 0)));
    const closed = ways.filter(([x, z]) => !stand(x, z));
    const mouth = BARRICADES.gaps.flatMap(([a, e]) => [0.25, 0.5, 0.75].map((k): P2 => { const t = a + (e - a) * k; return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - 1.2]; })).filter(([x, z]) => !stand(x, z));
    check('it can all be walked from the junction to the barricades: the avenue, its brick footpath, the hospital\'s two yards, the forecourt and the temple\'s paving, both ways for traffic and both for people through the Arch Gate, and both ways out to the main road',
      shut.length === 0 && closed.length === 0 && mouth.length === 0,
      [...shut, ...closed, ...mouth].slice(0, 6).map(([x, z]) => `(${x.toFixed(1)}, ${z.toFixed(1)})`).join(' ') || `${route.length} points of the road and ${walks.length} of ${Object.keys(WALKS).join(', ')}; ${Math.round(south.length * 0.16)} square units in all`);

    const out = south.filter(([x, z]) => (z > 73 && !pointInPolygon(x, z, AVENUE_YARD)) || past(x, z) > -0.4);
    const low = w.solids.filter((s) => s.tag === 'fence' && s.pts.some(([x, z]) => z > 70 && x < AVENUE_ANNEX.maxX + 1) && s.y1 < 3.9);
    const furthest = Math.max(...south.map(([, z]) => z));
    check('and nobody gets out of it: no spot behind the walls, past the planters or beyond the barricades can be stood on, and every one of those stops is too high to jump',
      out.length === 0 && low.length === 0 && furthest < AVENUE_ANNEX.maxZ - 1,
      out.length || low.length ? `${out.length} spots outside (${out.slice(0, 3).map(([x, z]) => `${x.toFixed(0)}, ${z.toFixed(0)}`).join('; ')}), ${low.length} low stops` : `the furthest spot is z ${furthest.toFixed(1)}, the main road's middle z ${mainRoadZ(-43.4).toFixed(1)}`);
  }
  {
    const H = HOSPITAL;
    const stand = ([x, z]: P2, y: number) => south.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.45 && Math.abs(p[2] - y) < 0.06);
    // up the middle of each flight, tread by tread, then the deck between the columns to the doors
    const flight = Math.round(H.floor / H.rise) - 1;
    const climb = H.steps.flatMap(([a, e]) => Array.from({ length: flight }, (_, k) => ({ p: atHospital((a + e) / 2, -(k + 0.5) * H.run), y: (k + 1) * H.rise })));
    const missed = climb.filter((c) => !south.some((p) => Math.hypot(p[0] - c.p[0], p[1] - c.p[1]) < 0.6 && Math.abs(p[2] - c.y) < H.rise + 0.01));
    const deck = [-14, 1.6, 5.6, 12].map((x) => atHospital(x, -4)).filter((p) => !stand(p, H.floor));
    const under = w.solids.filter((s) => s.y0 > H.floor && s.y0 < H.floor + 3 && s.pts.some(([x, z]) => pointInPolygon(x, z, [atHospital(-H.half, -H.deep), atHospital(H.half, -H.deep), atHospital(H.half, 0), atHospital(-H.half, 0)])));
    check('both flights of granite steps go up to the hospital\'s deck, and you can stand among the columns before its doors, with the canopy 3.5 over you',
      missed.length === 0 && deck.length === 0 && under.length === 0, `${climb.length - missed.length} of ${climb.length} treads, ${4 - deck.length} of 4 places on the deck at ${H.floor}`);

    const F = PLAZA.fountain;
    const round = Array.from({ length: 12 }, (_, i): P2 => [F.x + (F.r + 0.8) * Math.cos((i * Math.PI) / 6), F.z + (F.r + 0.8) * Math.sin((i * Math.PI) / 6)]).filter((p) => !stand(p, PLAZA.floor));
    const lotus = PLAZA.beds.filter((o) => o.kind === 'lotus');
    const wet = south.filter(([x, z]) => Math.hypot(x - F.x, z - F.z) < F.r - 0.2 || PLAZA.ponds.some((o) => o.parts.some((q) => pointInPolygon(x, z, q))) || lotus.some((o) => Math.hypot(x - o.x, z - o.z) < o.r - 0.4)).length;
    const C = COLLEGE;
    const near = (p: P2, y: number, d = 0.6) => south.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < d && Math.abs(q[2] - y) < 0.09);
    const up = [-1, 1].flatMap((s) => [0.16, 0.32, 0.48].map((y, j) => ({ p: atCollege((s * (C.steps[0] + C.steps[1])) / 2, C.porch + (2.5 - j) * C.run), y }))).filter((t) => !near(t.p, t.y));
    const terrace = ([[-6.4, C.porch - 0.7], [0, C.porch - 0.7], [6.4, C.porch - 0.7], [-10.8, 3], [13, 3]] as const).map(([x, z]) => atCollege(x, z)).filter((p) => !near(p, C.floor));
    check('the college\'s plaza is open from the avenue: all the way round its pond on the raised floor and into none of its five waters, then up both flights of granite to the terrace, under the white portico and past both wings\' doors',
      round.length === 0 && wet === 0 && up.length === 0 && terrace.length === 0, `${12 - round.length} of 12 round the pond, ${wet} spots in the water, ${6 - up.length} of 6 treads, ${5 - terrace.length} of 5 places on the terrace`);

    // ---- the globe's yard (south/yard.ts): where the user has Nandhini Canteen, straight across from the globe
    {
      const Y = YARD;
      const [gx, , gz] = PARK_SPEC.statue;
      const any = (x: number, z: number) => w.walkable.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.45);
      const ways = Object.entries(YARD_WALKS).flatMap(([name, path]) => path.flatMap((a, i) => {
        const e = path[i + 1] ?? a;
        const n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1]) / 1.2));
        return Array.from({ length: n }, (_, k): P2 => [a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n]);
      }).filter(([x, z]) => !any(x, z)).map(([x, z]) => `${name} (${x.toFixed(1)}, ${z.toFixed(1)})`));
      const C = Y.canteen;
      // from beside the globe to the counter nothing stands in the way of your eyes
      const from: P2 = [gx + 2, gz + 5.2];
      const inWay = [C.x0 + 2, (C.x0 + C.x1) / 2].flatMap((x) => {
        const to: P2 = [x, C.counter[0] - 0.2];
        return Array.from({ length: 60 }, (_, i): P2 => [from[0] + ((to[0] - from[0]) * i) / 60, from[1] + ((to[1] - from[1]) * i) / 60])
          .filter(([px, pz]) => w.solids.some((s) => s.y0 < 1.5 && s.y1 > 1.5 && pointInPolygon(px, pz, s.pts)));
      });
      const behind = w.walkable.filter(([x, z]) => x > 0 && x < 36 && z > Y.wall - 0.1);
      check('Nandhini Canteen is straight across from the globe, open towards it: you walk from the globe over the bricks to its counter with nothing in the way, in from the park road, and round into the court behind the terracotta frame, no further',
        ways.length === 0 && inWay.length === 0 && behind.length === 0 && gx > C.x0 - 1.5 && gx < C.x1 && C.z0 > gz && Y.wall - gz < 24,
        [...ways, ...inWay.map(([x, z]) => `in the way at (${x.toFixed(1)}, ${z.toFixed(1)})`), ...behind.slice(0, 3).map(([x, z]) => `behind the wall at (${x.toFixed(1)}, ${z.toFixed(1)})`)].slice(0, 5).join('; ') || `${(C.z0 - gz).toFixed(1)} units from the middle of the globe to its floor`);

      const T = TEMPLE;
      const hall = ([[T.x0 + 1.2, 158.3], [-28, 158.2], [-25, 160.2], [-27.4, 160.2], [T.x0 + 0.9, 154]] as const).filter(([x, z]) => !stand([x, z], T.floor));
      const shrine = south.filter(([x, z]) => x > T.shrine.x0 && x < T.shrine.x1 && z > T.shrine.z0 && z < T.shrine.z1);
      check('the temple is open: you step up between its pillars into the hall and round the shrine, whose doors stay shut', hall.length === 0 && shrine.length === 0, hall.map(([x, z]) => `(${x}, ${z})`).join(' ') || `the hall's floor is at ${T.floor}`);
    }

    // the two roads that leave the forecourt: open to the boom, shut there
    const mouths = ([[1, SIDE_MOUTHS.east], [-1, SIDE_MOUTHS.west]] as const).map(([s, [a, e]]) => {
      const m: P2 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2];
      const out = (o: number): P2 => [m[0] + s * o, m[1]];
      return { open: [-3, -1.6, -0.9].every((o) => near(out(o), 0.07, 0.45)), shut: ![0.9, 2, 4].some((o) => south.some((q) => Math.hypot(q[0] - out(o)[0], q[1] - out(o)[1]) < 0.45)) };
    });
    const kerbs = KERBS.filter(({ side, z0, z1 }) => ![0.3, 0.4, 0.5, 0.6, 0.7].some((t) => { const z = z0 + (z1 - z0) * t; return near(besideAvenue(z, side * KERB_AT), KERB_H, 0.5); }));
    check('the two side roads open off the forecourt where the map has them, each shut by its booms, and the kerb along the avenue is a step anybody takes',
      mouths.every((m) => m.open && m.shut) && kerbs.length === 0, mouths.map((m, i) => `${i ? 'west' : 'east'} ${m.open ? 'open' : 'closed'} to the boom and ${m.shut ? 'shut' : 'open'} past it`).join(', ') + `, ${KERBS.length - kerbs.length} of ${KERBS.length} kerbs stepped on`);
  }

  // ---- "Building in progress": what is not finished says so (south/soonSpots.ts, ui/SoonNotice.tsx)
  {
    const faults: string[] = [];
    for (const [i, s] of SOON_SPOTS.entries()) {
      const name = `${s.id}${SOON_SPOTS.findIndex((o) => o.id === s.id) === i ? '' : ' (2)'}`;
      const here = w.walkable.filter(([x, z]) => soonNear(x, z) === s);
      if (here.length < 20) faults.push(`${name} shows on ${here.length} spots only`);
      const nearest = Math.min(...here.map(([x, z]) => soonDistance(s, x, z)));
      if (nearest > s.reach - 1) faults.push(`${name} can only be come ${nearest.toFixed(1)} near`);
      // whatever else answers there has the place to itself
      for (const [x, z] of here) {
        const other = SPOTS.find((q) => Math.hypot(q.x - x, q.z - z) < q.reach)?.action ?? TEASE_SPOTS.find((q) => Math.hypot(q.x - x, q.z - z) < q.reach)?.tease.card ?? (Math.hypot(CLASS_DOOR_SPOT.x - x, CLASS_DOOR_SPOT.z - z) < 4.5 ? 'the Main Block' : null);
        if (other) faults.push(`${name} covers ${other}`);
      }
      // pacing at its edge
      const edge = w.walkable.find(([x, z]) => Math.abs(soonDistance(s, x, z) - s.reach) < 0.3 && soonNear(x, z) !== null);
      if (edge && soonNear(edge[0], edge[1], s) !== s) faults.push(`${name} blinks at its edge`);
    }
    for (const id of SOON_IDS) if (!SOON_SPOTS.some((s) => s.id === id)) faults.push(`${id} is nowhere`);
    for (const a of SOON_SPOTS) for (const b of SOON_SPOTS) if (a !== b && w.walkable.some(([x, z]) => soonDistance(a, x, z) < a.reach + SOON_HOLD && soonDistance(b, x, z) < b.reach)) faults.push(`${a.id} holds on into ${b.id}`);
    const quiet = avenueRoute().filter(([x, z]) => z < 176 && soonNear(x, z));
    if (quiet.length) faults.push(`one shows in the middle of the avenue at z ${quiet[0][1].toFixed(0)}`);
    check('every shut door, boom, wall and barricade of the surroundings says "Building in progress" as you come near, clear of everything else that answers, without blinking at its edge, and none shows on the open road',
      faults.length === 0, [...new Set(faults)].slice(0, 6).join('; ') || `${SOON_SPOTS.length} places, ${SOON_IDS.length} notices`);

    const words: string[] = [];
    for (const [voice, c] of Object.entries(COPY)) {
      for (const id of SOON_IDS) { const { title, body } = c.soon.places[id]; if (!title.trim() || title.length > 28 || !body.trim() || body.length > 100) words.push(`${voice}: ${id}`); }
      if (!c.soon.tag.trim() || c.soon.tag.length > 36 || c.soon.hype.length !== COPY.general.soon.hype.length || c.soon.hype.some((l) => !l.trim() || l.length > 44)) words.push(`${voice}: the tag or the hype lines`);
      if (SOON_IDS.some((id) => c.soon.places[id].body === COPY[voice === 'general' ? 'local' : 'general'].soon.places[id].body)) words.push(`${voice}: a line is the same in both voices`);
    }
    const [ui, app, css] = ['src/ui/SoonNotice.tsx', 'src/App.tsx', 'src/index.css'].map((f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
    const parts = [ui, readFileSync('src/core/world/south/soonSpots.ts', 'utf8')];
    check('the notices speak in both voices, fit a phone, take no touches, leave by themselves, and have no vote or request in them',
      words.length === 0 && parts.every((f) => !/castHype|HypeVote|VOTE|fetch\(|setTimeout|setInterval|onClick/.test(f)) && /\.soon-notice \{\n  pointer-events: none;\n  animation: [^;]*soon-out 420ms ease-in 9s forwards;/.test(css) &&
      (app.match(/<SoonNotice /g) ?? []).length === 1 && /\{roaming && soonSpot && !teaseSpot && !atMainBlock && !indoors && [^\n]*!hudHidden && !cutOn && !selfieMode && [^\n]*<SoonNotice /.test(app),
      words.join('; ') || `${SOON_IDS.length} places and ${COPY.general.soon.hype.length} hype lines in each voice`);
  }

  // ---- the trees: leaf cards are what a phone's GPU pays for
  {
    const rows = [1, 0.65].map((d) => avenueTrees(d));
    const gap = Math.min(...rows.flatMap((r) => r.flatMap((a, i) => r.slice(i + 1).filter((b) => Math.sign(b.x - avenueAt(b.z).x) === Math.sign(a.x - avenueAt(a.z).x)).map((b) => Math.hypot(a.x - b.x, a.z - b.z)))));
    const planted = [w.full, w.low].map((s, i) => rows[i].filter((t) => [...s.plan.near, ...s.plan.far].some((p) => Math.hypot(p.x - t.x, p.z - t.z) < 0.01)).length);
    const all = [w.full, w.low].map((s) => [...s.plan.near, ...s.plan.far].filter((p) => p.z > 66).length);
    check('its trees stay few, and none stands under the hospital\'s canopy or before the fountain: at most 14 on Full and 8 on Fast, 10 units apart or more, every one planted, and Fast has fewer in the whole south',
      planted[0] === rows[0].length && planted[1] === rows[1].length && rows[0].length >= 10 && rows[0].length <= 14 && rows[1].length >= 6 && rows[1].length <= 8 && gap >= 10 && all[1] < all[0]
      && rows[0].every((t) => { const [a, b] = [Math.cos(HOSPITAL.rot), Math.sin(HOSPITAL.rot)]; const [dx, dz] = [t.x - HOSPITAL.x, t.z - HOSPITAL.z]; return Math.abs(dx * a - dz * b) > HOSPITAL.half || dx * b + dz * a > 6; })
      && rows[0].every((t) => Math.hypot(t.x - PLAZA.fountain.x, t.z - PLAZA.fountain.z) > 6 && !(t.x < PLAZA.fountain.x && t.x > avenueAt(t.z).x && Math.abs(t.z - PLAZA.fountain.z) < 6)),
      `${planted[0]} of ${rows[0].length} on Full, ${planted[1]} of ${rows[1].length} on Fast, ${gap.toFixed(1)} apart at least; ${all[0]} and ${all[1]} south of the park road`);
  }

  // ---- the swap
  {
    // up and down on foot, turning at each end: the camera is behind you, so it swings from one side of you to the other
    const jog = (at: number, reach: number, boom: number, laps: number): number => {
      let was = isSouth(at - boom, at, false);
      let changes = 0;
      for (let l = 0; l < laps * 2; l++) for (let i = 0; i <= 40; i++) {
        const down = l % 2 === 0;
        const z = at + reach * (down ? i / 40 : 1 - i / 40);
        const is = isSouth(z + (down ? -boom : boom), z, was);
        if (is !== was) changes++;
        was = is;
      }
      return changes;
    };
    let most = 0;
    for (let at = 40; at < 176; at += 0.5) for (const reach of [2, 5, 8]) for (const boom of [0, 5.2, 12.5]) most = Math.max(most, jog(at, reach, boom, 5));
    let near = 0;
    for (let z = 15; z <= 78; z += 0.5) for (const boom of [-12.5, 0, 12.5]) if (isSouth(z + boom, z, false) || (z < SOUTH_SWAP.leave - 1 && isSouth(z + boom, z, true))) near++;
    const walk = (zs: number[]) => {
      let was = false;
      const at: number[] = [];
      for (const [i, z] of zs.entries()) {
        const is = isSouth(z - 5.2 * Math.sign((zs[i + 1] ?? z) - z || 1), z, was);
        if (is !== was) at.push(z);
        was = is;
      }
      return at;
    };
    const there = Array.from({ length: 260 }, (_, i) => 50 + i * 0.5);
    const trip = walk([...there, ...[...there].reverse()]);
    check('the two halves of the world swap once on the way down and once on the way back, 10 units apart, and jogging up to 8 units to and fro anywhere (turning round, any zoom) swaps at most once',
      SOUTH_SWAP.enter - SOUTH_SWAP.leave >= 8 && SOUTH_SWAP.enter - SOUTH_SWAP.leave <= 12 && trip.length === 2 && trip[0] - trip[1] >= 9 && most <= 1,
      `down at z ${trip[0]}, back at z ${trip[1]}; ${most} change at most in 5 laps`);
    check('nothing swaps near the inner gate, the Black Steps or the junction, and a drone over the campus keeps the campus whole however far down the avenue its player stands',
      near === 0 && !isSouth(40, 150, false) && !isSouth(60, 170, true) && isSouth(150, 160, false), `${near} spots up to z 78`);
  }
  for (const [tier, scene] of [['Full', w.full], ['Fast', w.low]] as const) {
    /** What is put away in the south and never by its own distance (the canteen's stall and the parked cars also have reaches of their own) */
    const whole = UNSEEN_FROM_SOUTH.filter((n) => n !== 'chunk-vehicles' && n !== 'chunk-canteen');
    const block = scene.group.children.find((o) => o.name === 'chunk-mainBlock') as THREE.Mesh;
    const look = (cameraZ: number, z: number) => {
      const { x } = avenueAt(Math.max(60, z));
      Object.assign(detailView, { drone: false, fast: tier === 'Fast', frustum: null });
      detailView.focus.set(x, 0.9, z);
      scene.updateDetail(new THREE.Vector3(x, 3, cameraZ));
      const on = new Set(scene.group.children.filter((o) => o.visible).map((o) => o.name));
      return { on, all: whole.every((n) => on.has(n)), none: UNSEEN_FROM_SOUTH.every((n) => !on.has(n)), block: block.geometry };
    };
    // [camera z, your z, down the avenue?]: down, turned round in the band, back; the one before each decides inside the band
    const trip: Array<[number, number, boolean]> = [[20, 24, false], [70, 74, false], [91, 96, false], [93, 98, true], [130, 135, true], [174, 179, true], [130, 125, true], [96, 91, true], [83, 88, true], [92, 86, false], [82, 78, false], [91, 96, false]];
    const seen = trip.map(([c, z, away]) => ({ z, away, ...look(c, z) }));
    const wrong = seen.filter((q) => (q.away ? !q.none : !q.all)).map((q) => `z ${q.z}`);
    const kept = ['chunk-ground', 'chunk-props', 'chunk-mainBlock', 'signs', 'railings', 'trees-far', 'palms-far', 'sky', 'contact-shade'];
    const gone = seen.flatMap((q) => kept.filter((n) => !q.on.has(n)).map((n) => `${n} at z ${q.z}`));
    // the skyline: one geometry all the way down, which is no other view's, light, and taller than the massing's own part of it alone
    const skylines = new Set(seen.filter((q) => q.away).map((q) => q.block));
    const others = new Set(seen.filter((q) => !q.away).map((q) => q.block));
    const [skyline] = skylines;
    const tris = Math.min(skyline.index!.count, skyline.drawRange.count) / 3;
    look(20, 24);
    check(`${tier}: down the avenue MVIT's courtyard, auditorium, canteen, parking, east blocks and pond are not drawn, the Main Block is its far massing with the skyline of the rest, and all of it is back on the way home`,
      wrong.length === 0 && gone.length === 0 && skylines.size === 1 && !others.has(skyline) && tris > 1000 && tris < 2600,
      `${UNSEEN_FROM_SOUTH.length} meshes put away, ${Math.round(tris)} triangles of skyline${wrong.length ? `; wrong at ${wrong.join(', ')}` : ''}${gone.length ? `; gone: ${gone.slice(0, 4).join()}` : ''}`);
  }
  {
    const cams = avenueRoute().flatMap(([x, z]) => [-12.5, 0, 12.5].map((b) => new THREE.Vector3(x, 3, z + b)));
    const drawn = (o: THREE.Object3D, camera: THREE.Vector3, fast: boolean) => zoneDrawn(o.userData.zone as ZoneSpec, { camera, focus: camera, drone: false, fast });
    const far = cams.filter((c) => c.z > SOUTH_SWAP.enter + SOUTH_SWAP.follow);
    const busy = w.zoned.filter((o) => o.userData.zone && far.some((c) => drawn(o, c, false) || drawn(o, c, true))).map((o) => o.name);
    check('nobody at MVIT is drawn from down the avenue: guards, Sheru Bhai and his lounge, West Parking, the canteen\'s steam and the pen bench all sleep', busy.length === 0 && w.zoned.filter((o) => o.userData.zone).length >= 6, busy.join(', ') || `${w.zoned.length} meshes`);
    const dark = w.season.flatMap((o) => cams.filter((c) => !drawn(o, c, true) || !drawn(o, c, false)));
    check('the season\'s lights, the star and New Year\'s sky stay up over the whole avenue on both tiers: they never go out behind you, nor pop back on the way home', dark.length === 0 && w.season.length === 2, dark.length ? `dark from z ${Math.min(...dark.map((c) => c.z)).toFixed(0)}` : `${cams.length} cameras down to z ${Math.max(...cams.map((c) => c.z)).toFixed(0)}`);
  }

  // ---- the satellite pictures: where the user's own four of 26 Dec 2026 have things, read off by hand once and kept here, so that nothing drifts again
  {
    const mid = (pts: readonly P2[]): P2 => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
    const block = (id: string) => mid(SOUTH_BLOCKS.find((b) => b.id === id)!.pts);
    const road = (z: number): P2 => [avenueAt(z).x, z];
    const H = HOSPITAL;
    /** what, where the plan has it, where the pictures have it, how far apart at most */
    const places: ReadonlyArray<readonly [string, P2, P2, number]> = [
      ['the avenue by the plaza', road(83), [-25.6, 83], 1.2], ['the canopy\'s edge on the avenue', atHospital(-1, 2.3), [-28.9, 101.3], 1.2], ['the hospital\'s north end', atHospital(H.ends[1], -H.deep), [-40, 68], 1.5],
      ['its south end', atHospital(H.ends[0], -H.deep), [-41.6, 127.6], 1.5], ['the avenue where it opens', road(136), [-32.5, 136], 1.6], ['the temple', [(TEMPLE.x0 + TEMPLE.x1) / 2, (TEMPLE.z0 + TEMPLE.z1) / 2], [-27.5, 155.7], 1.2],
      ['the Arch Gate', [ARCH_GATE.x, ARCH_GATE.z], [-40.6, 168.8], 1], ['the planter before it', [GATE_ISLAND.x, GATE_ISLAND.z], [-41.1, 163.1], 1.2], ['the sunken garden', [SUNKEN_GARDEN.x, SUNKEN_GARDEN.z], [-55.4, 142.8], 1.5],
      ['the plaza\'s pond', [PLAZA.fountain.x, PLAZA.fountain.z], [-14.3, 84.4], 1], ['the college\'s portico', atCollege(0, COLLEGE.porch), [-4.5, 84.7], 1.2], ['the garden\'s round bed', [ROUND_GARDEN.x, ROUND_GARDEN.z], [6.6, 122.5], 1.5], ['the college\'s ring', block('college-ring'), [40.3, 82.9], 1.5],
      ['the Super Speciality Hospital', block('super-speciality'), [-144.4, 107.4], 3], ['the globe', [PARK_SPEC.statue[0], PARK_SPEC.statue[2]], [6.4, 47.7], 3],
      ['the rose tower', [(YARD.tower.x0 + YARD.tower.x1) / 2, YARD.tower.z0], [4, 63.4], 1], ['Nandhini Canteen', [(YARD.canteen.x0 + YARD.canteen.x1) / 2, YARD.wall], [10.8, 67.5], 1], ['the terracotta frame\'s corner', [YARD.frame.x, YARD.frame.z], [21.2, 59.9], 1], ['the main road at the gate', [-43, streetAt(-43).z], [-43, 190.9], 1], ['the main road by the college', [36, streetAt(36).z], [36, 175.3], 1.5], ['the main road far west', [-116, streetAt(-116).z], [-116, 198.1], 2.5],
    ];
    const far = places.map(([name, a, b, most]) => ({ name, d: Math.hypot(a[0] - b[0], a[1] - b[1]), most })).filter((p) => p.d > p.most);
    const width = GATE_HALF * 2;
    check('everything outside stands where the user\'s satellite pictures have it: the avenue, the canopy, both ends of the hospital, the temple, the gate, the gardens, the college\'s portico, plaza and ring, the globe, Nandhini Canteen and the frame, the main road',
      far.length === 0 && width > 14 && width < 18 && GATE_BAY > 5, far.map((p) => `${p.name} ${p.d.toFixed(1)} off`).join('; ') || `${places.length} places, ${Math.max(...places.map(([, a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]))).toFixed(1)} units off at most`);
  }

  // ---- OpenStreetMap
  {
    // (its first point is still the campus's own west road)
    const main = AVENUE_LINE.map(([x, z]) => off(x, z, osmLine(AVENUE_WAY)));
    const street = Array.from({ length: 31 }, (_, i) => -150 + i * 10).map((x) => Math.abs(mainRoadZ(x) - streetAt(x).z));
    check('the baked roads lie where the campus has them: the avenue set by hand runs along OpenStreetMap\'s, and so does the main road the village stands on',
      Math.max(...main.slice(1)) < 6 && Math.max(...street) < 2 && OSM_WAYS.length === 15 && OSM_WAYS.every((q) => q.nodes.length > 1 && q.nodes.every(([lon, lat]) => Math.abs(lon - 79.627) < 0.05 && Math.abs(lat - 11.9223) < 0.05)),
      `${Math.max(...main.slice(1)).toFixed(1)} and ${Math.max(...street).toFixed(1)} units apart at most, ${OSM_WAYS.length} ways, ${OSM_WAYS.reduce((n, q) => n + q.nodes.length, 0)} points`);

    const title = readFileSync('src/ui/title/TitleScreen.tsx', 'utf8');
    const onTitle = title.indexOf('<span className="title-osm">{OSM_CREDIT}</span>');
    const nothing = () => undefined;
    const map = textsOf(MapPanel({ playerPosRef: { current: { x: 0, y: 1, z: 20 } }, headingDeg: 0, currentId: 'entrance', session: null, plays: [], onTravel: nothing, onClose: nothing }));
    const lines = [COPY.general, COPY.local].map((t) => t.title.credits.lines.filter((l) => l.includes(OSM_CREDIT)).length);
    check(`"${OSM_CREDIT}" is on the title screen itself, in the credits in both voices with its link, and under the campus map`,
      OSM_CREDIT === '© OpenStreetMap contributors' && OSM_LINK === 'https://www.openstreetmap.org/copyright' && onTitle > 0 && onTitle < title.indexOf('{panel && panel') && lines.join() === '1,1' && /href=\{OSM_LINK\}/.test(title) && map.includes(OSM_CREDIT),
      `credits ${lines.join('/')}, map ${map.includes(OSM_CREDIT)}`);

    const own = [...filesIn('src'), ...filesIn('functions'), 'index.html'].filter((f) => /\.(tsx?|jsx?|json|html|css|mjs)$/.test(f));
    const naming = own.filter((f) => /openstreetmap\.org|overpass|osm\.org|nominatim|mapbox|maptiler|tiles?\.[a-z]+\.(org|com)/i.test(readFileSync(f, 'utf8')));
    const reader = readFileSync('src/core/world/south/osmRoads.ts', 'utf8');
    const south = ['src/core/world/south/shell.ts', 'src/core/world/south/avenue.ts'].map((f) => readFileSync(f, 'utf8'));
    check('no page asks a map server for anything: the roads are a file in the repo, its only addresses are the credit and the licence, and what was placed by hand is kept in files of its own, with no OpenStreetMap data in them',
      naming.sort().join() === 'src/core/data/osm/highway-roads.json,src/core/data/osm/surroundings-roads.json' && !/fetch\(|XMLHttp|import\(/.test(reader) && OSM.licence.includes('ODbL') && south.every((s) => !/^import .*(osmRoads|data\/osm)/m.test(s)) && !/^import .*(shell|avenue)'/m.test(reader),
      naming.join(', '));
  }

  // ---- what stands round the avenue
  {
    const feet = shellFootprints();
    const roads = [...OSM_ROADS.map((r) => ({ path: r.path, half: r.width / 2 })), ...SHELL_LANES.map((l) => ({ path: l.path, half: l.width / 2 })), ...ROAD_SPLINES.map((r) => ({ path: splinePoints(r.points, 60) as P2[], half: r.width / 2 }))];
    const faults: string[] = [];
    for (const f of feet) {
      const edge = rim(f.pts);
      if (roads.some((r) => edge.some(([x, z]) => off(x, z, r.path) < r.half + 0.2))) faults.push(`${f.id} stands on a road`);
      if (south.some(([x, z]) => pointInPolygon(x, z, f.pts))) faults.push(`${f.id} can be walked into`);
      if (/^(house|rusi|melting)/.test(f.id)) for (const g of feet) if (g.id > f.id && rim(g.pts).some(([x, z]) => pointInPolygon(x, z, f.pts))) faults.push(`${f.id} in ${g.id}`);
    }
    check('no house, shop or hospital block stands on a road, in another house or where anybody can walk', faults.length === 0, faults.slice(0, 5).join('; ') || `${feet.length} footprints, ${roads.length} roads and lanes`);

    const bad: string[] = [];
    for (const [tier, scene] of [['Full', w.full], ['Fast', w.low]] as const) {
      const meshes: THREE.Mesh[] = [];
      scene.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      if (meshes.length !== CAMPUS_MESHES[tier]) bad.push(`${tier}: ${meshes.length} meshes`);
      const reaches = (name: string, z: number) => {
        const p = meshes.find((m) => m.name === name)!.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) if (p.getZ(i) > z && p.getY(i) > 2) return true;
        return false;
      };
      if (!reaches('chunk-ground', 200)) bad.push(`${tier}: no village in the ground's mesh`);
      if (!reaches('chunk-props', 155)) bad.push(`${tier}: no Arch Gate in the props' mesh`);
    }
    const code = ['south/avenue.ts', 'south/shell.ts', 'south/osmRoads.ts', 'south/signArt.ts', 'build/south.ts', 'build/southForecourt.ts', 'build/southKit.ts', 'build/southGate.ts', 'build/southHospital.ts', 'build/southCollege.ts', 'build/southSigns.ts', 'build/skyline.ts'].map((f) => readFileSync(`src/core/world/${f}`, 'utf8')).join('\n');
    check('the surroundings add no mesh and no material: the village is part of the ground\'s mesh, the blocks and the Arch Gate of the props\', their names of the signs\', and the campus has as many meshes as before',
      bad.length === 0 && !/new THREE\.(Mesh|InstancedMesh)|Texture\(|Material\(/.test(code), bad.join('; ') || `${CAMPUS_MESHES.Full} meshes on Full, ${CAMPUS_MESHES.Fast} on Fast, ${w.trunks} trunks in the world`);

    // the names: one sheet, its pictures apart from each other, every one of them on a board
    const art = Object.entries(SOUTH_ART);
    const clash = art.flatMap(([a, [x, y, aw, ah]], i) => [...(x < 0 || y < 0 || x + aw > SOUTH_SHEET || y + ah > SOUTH_SHEET ? [a] : []), ...art.slice(i + 1).filter(([, [u, v, bw, bh]]) => x < u + bw && u < x + aw && y < v + bh && v < y + ah).map(([b]) => `${a} over ${b}`)]);
    const uv = southSigns().attributes.uv;
    const used = new Set(Array.from({ length: uv.count / 4 }, (_, q) => {
      const [u, v] = [0, 1, 2, 3].reduce(([a, b], k) => [a + uv.getX(q * 4 + k) / 4, b + uv.getY(q * 4 + k) / 4], [0, 0]);
      return art.find(([, [x, y, aw, ah]]) => u * SOUTH_SHEET > x && u * SOUTH_SHEET < x + aw && (1 - v) * SOUTH_SHEET > y && (1 - v) * SOUTH_SHEET < y + ah)?.[0];
    }));
    const print = readFileSync('src/core/world/textures.ts', 'utf8');
    const names = ['MANAKULA', 'VINAYAGAR', 'விநாயகர்', 'SMVMCH  HOSPITAL BLOCK', 'SRI MANAKULA VINAYAGAR MEDICAL COLLEGE', 'MEDICAL COLLEGE', 'மருத்துவக் கல்லூரி', 'NANDHINI CANTEEN', 'RUSI', 'ருசி பாலகம்', 'ஐஸ் பார்லர்'].filter((n) => !print.includes(n));
    check('the Arch Gate, the hospital, the college, RUSI and the rest carry their real names, all on one sheet, half its size on a phone',
      clash.length === 0 && used.size === art.length && !used.has(undefined) && names.length === 0 && /getSouthSignTexture\(\)[^]{0,80}isHandheld\(\) \? 0\.5 : 1/.test(print), [...clash, ...names].join(', ') || `${art.length} pictures, ${uv.count / 4} boards`);
  }

  // ---- the ceilings, place by place
  {
    const seasons: Season[] = ['ordinary', 'christmas', 'newYear', 'pongal'];
    const over = (['Fast', 'Full'] as const).flatMap((t) => [
      ...(['mvit', 'avenue'] as const).flatMap((a) => seasons.filter((s) => !(w.areas[t][a][s] > 0 && w.areas[t][a][s] <= CEILING[t])).map((s) => `${t} ${a} ${s} ${w.areas[t][a][s]}`)),
      ...(w.lobby[t] > 0 && w.lobby[t] <= CEILING[t] ? [] : [`${t} lobby ${w.lobby[t]}`]),
    ]);
    const both = (a: 'mvit' | 'avenue') => seasons.map((s) => `${s} ${w.areas.Fast[a][s]}/${w.areas.Full[a][s]}`).join(', ');
    check(`every frame stays within ${CEILING.Fast} draw calls on Fast and ${CEILING.Full} on Full in all three places and every season, a shadow redraw and seven other players counted`,
      over.length === 0, over.join('; ') || `Fast/Full. MVIT: ${both('mvit')}. Avenue: ${both('avenue')}. Lobby, any season: ${w.lobby.Fast}/${w.lobby.Full}`);
  }
}
