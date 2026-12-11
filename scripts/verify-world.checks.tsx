// Run through scripts/verify-world.mjs
import * as THREE from 'three';
import * as ReactStub from 'react';
import { CampusWorld } from '../src/core/world/CampusWorld';
import { clampToCanopies, duckBelowCanopies } from '../src/core/controller/canopyCamera';
import { BROADLEAF_CANOPY, CYPRESS_IN_PLANTERS, PALM_CANOPY, buildTreePlacements, liveCanopies } from '../src/core/world/foliage';
import {
  AUDITORIUM_SPEC, COMPOUND_WALL_PATHS, COURTYARD_SPEC, LAMP_POST_POSITIONS, LEFT_WING_COMPLEX, PARKING_LOT,
  PLAYER_SPAWN, ROAD_SPLINES,
} from '../src/core/world/layout';
import { buildWorldPalette, getCurrentISTHour } from '../src/core/world/palette';
import { getCourtyardRadialPaverTexture, refreshAllProceduralTextures } from '../src/core/world/textures';
import { defaultSeason } from '../src/seasons/default';

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// ---- Canvas stub: counts draw operations so the texture redraw path can be tested
const canvases: Array<{ width: number; height: number; ops: number; colors: Set<string> }> = [];
(globalThis as any).document = {
  createElement: () => {
    const rec: any = { width: 0, height: 0, ops: 0, colors: new Set<string>() };
    const ctx = new Proxy({} as any, {
      get: (_t, k) =>
        k === 'createLinearGradient' || k === 'createRadialGradient'
          ? () => ({ addColorStop() {} })
          : () => { if (k === 'fill' || k === 'fillRect') rec.ops++; },
      set: (_t, k, v) => { if (k === 'fillStyle' || k === 'strokeStyle') rec.colors.add(v); return true; },
    });
    rec.getContext = () => ctx;
    canvases.push(rec);
    return rec;
  },
};
const geometryErrors: string[] = [];
const origError = console.error;
console.error = (...a: any[]) => { geometryErrors.push(a.join(' ')); origError(...a); };

// ---- Build the scene
interface Node { mesh: THREE.Mesh; owner: string; props: any; collider: boolean; visible: boolean }
let nodes: Node[] = [];
const isInst = (n: Node) => (n.mesh as THREE.InstancedMesh).isInstancedMesh === true;
let nullGeometries = 0;

function elementToGeometry(props: any): THREE.BufferGeometry | null {
  const kids = [props.children].flat(Infinity).filter(Boolean);
  const g = kids.find((c: any) => typeof c.type === 'string' && /Geometry$/.test(c.type));
  return g ? new (THREE as any)[g.type[0].toUpperCase() + g.type.slice(1)](...(g.props.args ?? [])) : null;
}

function mount(el: any, parent: THREE.Object3D, owner: string, collider: boolean, visible: boolean): void {
  if (!el || typeof el !== 'object') return;
  if (Array.isArray(el)) { el.forEach((c) => mount(c, parent, owner, collider, visible)); return; }
  const { type, props } = el;
  if (typeof type === 'function') {
    const queue = (ReactStub as any).effects as Array<() => void>;
    const start = queue.length;
    const tree = type(props);
    const mine = queue.splice(start);
    mount(tree, parent, type.name || owner, collider, visible);
    mine.forEach((f) => f());
    return;
  }
  let obj: THREE.Object3D = parent;
  const shown = visible && props.visible !== false;
  if (type === 'mesh' || type === 'instancedMesh') {
    const given = type === 'mesh' ? props.geometry : props.args?.[0];
    const geo = given ?? elementToGeometry(props);
    if (!geo?.attributes?.position?.count) {
      nullGeometries++;
      console.log(`      broken geometry: <${type}> in ${owner}`);
      return;
    }
    const mesh = type === 'mesh' ? new THREE.Mesh(geo) : new THREE.InstancedMesh(geo, undefined as any, props.args[2]);
    nodes.push({ mesh, owner, props, collider, visible: shown });
    obj = mesh;
  } else if (type === 'group' || type === 'collider') {
    obj = new THREE.Group();
  } else if (type !== 'fragment' && type !== 'suspense') {
    return;
  }
  if (obj !== parent) {
    if (props.position) obj.position.set(...(props.position as [number, number, number]));
    if (props.rotation) obj.rotation.set(...(props.rotation as [number, number, number]));
    if (props.scale) obj.scale.set(...(props.scale as [number, number, number]));
    parent.add(obj);
    if (props.ref) props.ref.current = obj;
  }
  mount(props.children, obj, owner, collider || type === 'collider', shown);
}

function buildScene(treeDensity: number, time: string) {
  nodes = [];
  nullGeometries = 0;
  const root = new THREE.Group();
  const quality: any = { lowSpec: false, shadows: true, shadowMapSize: 1024, treeDensity, ultraPost: false };
  mount(
    <CampusWorld palette={buildWorldPalette(time)} quality={quality} season={defaultSeason} playerPosRef={{ current: { x: 0, y: 0, z: 0 } }} />,
    root, 'CampusWorld', false, true
  );
  root.updateMatrixWorld(true);
}
buildScene(1, '15:30');

// ---- Geometry helpers on the REAL meshes
type Tri = [number, number, number, number, number, number];
const v = new THREE.Vector3();
function footprint(mesh: THREE.Mesh, keep: (y: number) => boolean = () => true): Tri[] {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const p = g.attributes.position;
  const tris: Tri[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const t: number[] = [];
    let ok = true;
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(p, i + k).applyMatrix4(mesh.matrixWorld);
      t.push(v.x, v.z);
      ok &&= keep(v.y);
    }
    if (ok && Math.abs((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])) > 1e-6) tris.push(t as Tri);
  }
  return tris;
}
const inside = (tris: Tri[], x: number, z: number) =>
  tris.some(([ax, az, bx, bz, cx, cz]) => {
    const a = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    const b = (cx - bx) * (z - bz) - (cz - bz) * (x - bx);
    const c = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
    return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
  });
const ring = (x: number, z: number, r: number) =>
  [[x, z], ...Array.from({ length: 12 }, (_, i) => [x + Math.cos((i * Math.PI) / 6) * r, z + Math.sin((i * Math.PI) / 6) * r])];
const touches = (tris: Tri[], x: number, z: number, r: number) => ring(x, z, r).some(([a, b]) => inside(tris, a, b));
const of = (owner: string) => nodes.filter((n) => n.owner === owner);
const instances = (n: Node) => {
  const im = n.mesh as THREE.InstancedMesh;
  return Array.from({ length: im.count }, (_, i) => {
    const m = new THREE.Matrix4();
    im.getMatrixAt(i, m);
    return m.premultiply(im.matrixWorld);
  });
};

const roadMeshes = of('RoadNetworkAndLamps').filter((n) => !isInst(n));
const [curbNode, roadNode, sidewalkNode] = roadMeshes;
const road = footprint(roadNode.mesh);
const curb = footprint(curbNode.mesh, (y) => y < 0.1);
const sidewalk = footprint(sidewalkNode.mesh);
const block = of('MainAcademicBlock');
const parkingPad = block.find((n) => n.mesh.geometry.type === 'PlaneGeometry' && !isInst(n))!;
const parkingCurb = block[block.indexOf(parkingPad) + 1];
const parking = [...footprint(parkingPad.mesh), ...footprint(parkingCurb.mesh)];
const courtyardApj = of('CourtyardAndAPJ');
const brick = courtyardApj.find((n) => n.mesh.geometry.type === 'CircleGeometry')!;
const courtyard = footprint(brick.mesh);
const terrace = footprint(courtyardApj.find((n) => n.mesh.geometry.type === 'ShapeGeometry')!.mesh);
const stepsAndPaths = footprint(courtyardApj[courtyardApj.indexOf(brick) + 3].mesh);
const colliders = nodes.filter((n) => n.collider && !n.visible);

console.log('\n== Geometry ==');
check('merged/instanced geometries are valid', nullGeometries === 0 && geometryErrors.length === 0, `${nodes.length} meshes, ${nullGeometries} broken`);
let badMatrices = 0;
for (const n of nodes) if (isInst(n)) for (const m of instances(n)) if (!m.elements.every(Number.isFinite) || Math.abs(m.determinant()) < 1e-12) badMatrices++;
check('instance matrices are finite and non-zero', badMatrices === 0, `${badMatrices} bad`);
check('probe points land where expected', inside(road, 0, 19) && inside(courtyard, 3, 3) && inside(terrace, 12, 0) && inside(sidewalk, 12, 15.6) && !inside(road, 0, 0));
const drawn = nodes.filter((n) => n.visible);
const tris = drawn.reduce((s, n) => {
  const g = n.mesh.geometry;
  return s + ((g.index ? g.index.count : g.attributes.position.count) / 3) * ((n.mesh as THREE.InstancedMesh).count ?? 1);
}, 0);
console.log(`INFO  static world, nothing culled, main pass only: ${drawn.length} meshes, ${Math.round(tris).toLocaleString()} triangles`);

console.log('\n== Courtyard ==');
const discs = instances(courtyardApj.find((n) => isInst(n) && n.mesh.geometry.type === 'CylinderGeometry')!);
const coveringTops = discs
  .map((m) => ({ r: new THREE.Vector3().setFromMatrixColumn(m, 0).length(), top: m.elements[13] + new THREE.Vector3().setFromMatrixColumn(m, 1).length() / 2, d: Math.hypot(m.elements[12], m.elements[14]) }))
  .filter((d) => d.d < 0.01 && d.r > COURTYARD_SPEC.planterOuterRadius + 0.5);
check('no solid disc covers the brick circle', coveringTops.every((d) => d.top < 0.062), `curb top y=${coveringTops.map((d) => d.top.toFixed(3))}, bricks y=${brick.mesh.position.y}`);
const tex = getCourtyardRadialPaverTexture();
const brickCanvas = tex.image as any;
check('brick texture is applied with warm brick + mortar tones', brickCanvas.width === 1024 && ['#d69e70', '#c48558', '#7c5236'].every((c) => brickCanvas.colors.has(c)));

console.log('\n== Compound fence ==');
const centerlines = ROAD_SPLINES.map((r) => ({
  half: r.width / 2,
  pts: new THREE.CatmullRomCurve3(r.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getPoints(600),
}));
const roadClearance = (x: number, z: number) =>
  Math.min(...centerlines.map((r) => Math.min(...r.pts.map((p) => Math.hypot(p.x - x, p.z - z))) - r.half));
let fenceMin = Infinity;
let onRoad = 0;
let onWalk = 0;
let walkGap = 0;
for (const path of [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right]) {
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i];
    const [x1, z1] = path[i + 1];
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.1);
    for (let k = 0; k <= steps; k++) {
      const x = x0 + ((x1 - x0) * k) / steps;
      const z = z0 + ((z1 - z0) * k) / steps;
      fenceMin = Math.min(fenceMin, roadClearance(x, z));
      if (touches(road, x, z, 0.19) || touches(curb, x, z, 0.19)) onRoad++;
      if (inside(sidewalk, x, z)) onWalk++;
    }
  }
}
check('no fence point touches road asphalt or curb', onRoad === 0, `${onRoad} crossings`);
check('fence stays >= 1.6m from the asphalt edge', fenceMin >= 1.6, `min ${fenceMin.toFixed(2)}m`);
check('brick sidewalk stays outside the fence', onWalk === 0, `${onWalk} crossings`);
const fenceInst = of('EntranceAndGazebo').filter((n) => isInst(n) && n.mesh.geometry.type === 'BoxGeometry');
const fenceTouchesArch = instances(fenceInst[0]).slice(0, 15).some((m) =>
  [COMPOUND_WALL_PATHS.left].some((p) => p.slice(1).some(([x, z], i) => {
    const [a, b] = p[i];
    for (let t = 0; t <= 1; t += 0.05) if (Math.hypot(a + (x - a) * t - m.elements[12], b + (z - b) * t - m.elements[14]) < 0.5) return true;
    return false;
  })));
check('fence clears the gazebo brick arches', !fenceTouchesArch);
const boxOf = (n: Node) => {
  n.mesh.geometry.computeBoundingBox();
  return { inv: n.mesh.matrixWorld.clone().invert(), box: n.mesh.geometry.boundingBox! };
};
const boxes = colliders.map((n) => ({ n, ...boxOf(n), world: new THREE.Box3().setFromObject(n.mesh) }));
const blockedAt = (x: number, y: number, z: number) => boxes.some((b) => b.box.containsPoint(v.set(x, y, z).applyMatrix4(b.inv)));
let gaps = 0;
for (const path of [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right]) {
  for (let i = 0; i < path.length - 1; i++) for (let t = 0; t <= 1; t += 0.02)
    if (!blockedAt(path[i][0] + (path[i + 1][0] - path[i][0]) * t, 4.15, path[i][1] + (path[i + 1][1] - path[i][1]) * t)) gaps++;
}
check('fence collider is continuous and 4.2m tall', gaps === 0, `${gaps} gaps`);
// Walk the gate line: from the left fence start to the right fence start only the 6.4m gate opening may be passable
let passable = 0;
for (let x = -10; x <= 13; x += 0.05) {
  let open = true;
  for (let z = 11.5; z <= 16.2; z += 0.05) if (blockedAt(x, 1.0, z)) { open = false; break; }
  if (open) passable += 0.05;
}
check('only the gate itself is open between cabin and sign wall', passable > 6 && passable < 6.8, `${passable.toFixed(1)}m opening`);
check('spawn point is free', !blockedAt(...PLAYER_SPAWN.position));

console.log('\n== Parking lot ==');
const L = LEFT_WING_COMPLEX;
const toWorld = (lx: number, lz: number) => {
  const c = Math.cos(L.rotationY);
  const s = Math.sin(L.rotationY);
  return [L.position[0] + lx * c + lz * s, L.position[2] - lx * s + lz * c] as const;
};
const chassis = block.find((n) => isInst(n) && (n.mesh.geometry as any).parameters?.width === PARKING_LOT.carLength)!;
let carOnRoad = 0;
let carOffPad = 0;
let carWall = Infinity;
for (const m of instances(chassis)) {
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    v.set((a * PARKING_LOT.carLength) / 2, 0, (b * PARKING_LOT.carWidth) / 2).applyMatrix4(m);
    if (inside(road, v.x, v.z)) carOnRoad++;
    if (!inside(parking, v.x, v.z)) carOffPad++;
    const dx = v.x - L.position[0];
    const dz = v.z - L.position[2];
    carWall = Math.min(carWall, -13.34 - (dx * Math.cos(L.rotationY) - dz * Math.sin(L.rotationY)));
  }
}
check('cars stand on the pad, not on the road', carOnRoad === 0 && carOffPad === 0, `${instances(chassis).length} cars`);
check('cars clear the yellow pilasters by ~0.7m', carWall > 0.65, `${carWall.toFixed(2)}m`);
let aisle = 0;
for (let lx = -23; lx <= -13.2; lx += 0.02) { const [x, z] = toWorld(lx, -14.7); if (!blockedAt(x, 2.5, z)) aisle += 0.02; }
check('central aisle is 3.8m wide between 2.6m colliders', Math.abs(aisle - 3.8) < 0.1, `${aisle.toFixed(2)}m`);

console.log('\n== Auditorium ==');
const aud = of('AuditoriumAndOpenGround');
const truss = new THREE.Box3().setFromObject(aud[3].mesh);
const solids = aud[0].mesh.geometry.attributes.position;
let hedgeZ = -Infinity;
for (let i = 0; i < solids.count; i++) if (solids.getY(i) > 0.3 && solids.getX(i) > -2 && solids.getX(i) < 30) hedgeZ = Math.max(hedgeZ, solids.getZ(i));
const [ax, , az] = AUDITORIUM_SPEC.position;
const audCollider = boxes.find((b) => Math.abs(b.n.mesh.position.x - ax) < 0.01 && Math.abs(b.n.mesh.position.z - az) < 0.01)!;
const colliderZ = audCollider.world.max.z;
const curbZ = -41.5 - 2.6 - 0.38;
console.log(`INFO  truss footings z=${truss.max.z.toFixed(2)}, hedges z=${hedgeZ.toFixed(2)}, collider z=${colliderZ.toFixed(2)}, curb z=${curbZ.toFixed(2)}`);
check('collider covers trusses and hedges', colliderZ >= hedgeZ && colliderZ >= truss.max.z && truss.max.x <= ax + 15.2 && truss.min.x >= ax - 15.2);
check('service road is unobstructed', colliderZ <= curbZ && hedgeZ <= curbZ);
let roadBlocked = 0;
for (const r of centerlines) for (const p of r.pts) for (const off of [-0.45, 0, 0.45]) {
  if (p.z < -90 || p.x > 39) continue; // outside the playable bounds
  if (blockedAt(p.x, 1.0, p.z + off)) roadBlocked++;
}
check('no collider stands on a road centerline', roadBlocked === 0, `${roadBlocked} blocked`);

console.log('\n== Trees ==');
const foliage = of('FoliageAndPerimeter');
// Buildings are the tall colliders; fences (4.2m) and world-boundary walls (2m) are checked separately
const buildings = boxes.filter((b) => b.world.max.y > 5);
const inBuilding = (x: number, z: number) => buildings.some((b) => b.box.containsPoint(v.set(x, 2, z).applyMatrix4(b.inv)));
const fmt = (pts: ReadonlyArray<readonly number[]>) => pts.map((p) => `(${p.map((n) => n.toFixed(1)).join(', ')})`).join(' ');
for (const density of [1, 0.78, 0.65]) {
  const trees = buildTreePlacements(density);
  const hits = { road: 0, parking: 0, courtyard: 0, apj: 0, walkway: 0, building: 0 };
  for (const t of trees) {
    const r = 0.24 * t.s;
    if (touches(road, t.x, t.z, r) || touches(curb, t.x, t.z, r)) hits.road++;
    if (touches(parking, t.x, t.z, r)) hits.parking++;
    if (touches(courtyard, t.x, t.z, r)) hits.courtyard++;
    if (touches(terrace, t.x, t.z, r)) hits.apj++;
    if (touches(stepsAndPaths, t.x, t.z, r) || touches(sidewalk, t.x, t.z, r)) hits.walkway++;
    if (ring(t.x, t.z, 1.4 * t.s).some(([x, z]) => inBuilding(x, z))) hits.building++;
  }
  check(`broadleaf trees clear, density ${density}`, Object.values(hits).every((n) => n === 0), `${trees.length} trees, ${JSON.stringify(hits)}`);
}
const trunkPositions = (i: number) => instances(foliage[i]).map((m) => [m.elements[12], m.elements[14]] as const);
const palms = trunkPositions(3);
const cypress = trunkPositions(5);
const palmHits = palms.filter(([x, z]) => [road, curb, parking, courtyard, terrace].some((t) => touches(t, x, z, 0.3)) || ring(x, z, 1.0).some(([a, b]) => inBuilding(a, b)));
check('palm trees clear of roads, parking, paving and buildings', palmHits.length === 0, `${palms.length} palms${palmHits.length ? `, bad: ${fmt(palmHits)}` : ''}`);
const planted = (x: number, z: number) => CYPRESS_IN_PLANTERS.some(([a, , b]) => a === x && b === z);
const cypressHits = cypress.map(([x, z]) => [+x.toFixed(4), +z.toFixed(4)]).filter(([x, z]) => [road, curb, parking, courtyard].some((t) => touches(t, x, z, 0.32)) || (!planted(x, z) && touches(terrace, x, z, 0.32)) || ring(x, z, 0.32).some(([a, b]) => inBuilding(a, b)));
check('cypresses clear (3 on APJ paving are in raised planters)', cypressHits.length === 0, `${cypress.length} cypresses${cypressHits.length ? `, bad: ${fmt(cypressHits)}` : ''}`);
const lampsOnRoad = LAMP_POST_POSITIONS.filter(([x, , z]) => touches(road, x, z, 0.11));
check('lamp posts are off the asphalt', lampsOnRoad.length === 0, `${LAMP_POST_POSITIONS.length} lamps${lampsOnRoad.length ? `, bad: ${fmt(lampsOnRoad)}` : ''}`);

console.log('\n== Canopy camera ==');
const maxFromSphere = (geo: THREE.BufferGeometry, sy: number, sxz: number, yOff: number, cy: number) => {
  const p = geo.attributes.position;
  let max = 0;
  for (let i = 0; i < p.count; i++) max = Math.max(max, Math.hypot(p.getX(i) * sxz, p.getY(i) * sy + yOff - cy, p.getZ(i) * sxz));
  return max;
};
const leafR = maxFromSphere(foliage[1].mesh.geometry, 0.96, 1.05, 3.05, BROADLEAF_CANOPY.y);
const palmR = maxFromSphere(foliage[4].mesh.geometry, 1, 1, 4.7, PALM_CANOPY.y);
check('canopy spheres enclose the rendered leaves', leafR <= BROADLEAF_CANOPY.r && palmR <= PALM_CANOPY.r, `leaves ${leafR.toFixed(2)}/${BROADLEAF_CANOPY.r}, palms ${palmR.toFixed(2)}/${PALM_CANOPY.r}`);
let cams = 0;
let insideCanopy = 0;
let tooClose = 0;
const o = new THREE.Vector3();
const d = new THREE.Vector3();
for (const tree of liveCanopies) for (let a = 0; a < 8; a++) for (const rad of [0.4, 1.5, 3, 6]) for (let yaw = 0; yaw < 8; yaw++)
  for (const [pitch, dist] of [[0.1, 5.2], [0.18, 16.5], [0.18, 12.5], [0.5, 8], [0.12, 34]]) {
    const px = tree.x + Math.cos((a * Math.PI) / 4) * rad;
    const pz = tree.z + Math.sin((a * Math.PI) / 4) * rad;
    const feet = 0.5;
    o.set(px, feet + 1.15, pz);
    d.set(px + Math.sin((yaw * Math.PI) / 4) * Math.cos(pitch) * dist, feet + Math.sin(pitch) * dist + 1.5, pz + Math.cos((yaw * Math.PI) / 4) * Math.cos(pitch) * dist).sub(o);
    const full = d.length();
    d.divideScalar(full);
    const t = clampToCanopies(o, d, full, liveCanopies, dist < 28);
    const cam = o.clone().addScaledVector(d, t);
    if (t < full) cam.y = duckBelowCanopies(cam, liveCanopies, feet + 0.3);
    cams++;
    if (t < 1.35 - 1e-6) tooClose++;
    if (liveCanopies.some((c) => Math.hypot(cam.x - c.x, cam.y - c.y, cam.z - c.z) < c.r)) insideCanopy++;
  }
check('camera never rests inside a canopy', insideCanopy === 0, `${insideCanopy} of ${cams} simulated views`);
check('camera keeps >= 1.35m boom', tooClose === 0);

console.log('\n== Lighting ==');
const istDate = (h: number, m: number) => new Date(Date.UTC(2026, 11, 11, h, m) - 5.5 * 3600e3);
const luma = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
for (const [h, m, night] of [[0, 0, true], [0, 30, true], [0, 59, true], [11, 44, false], [15, 30, false], [20, 30, true]] as const) {
  const label = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const clock = getCurrentISTHour(istDate(h, m)); // the real-clock path, where the bug was
  const p = buildWorldPalette(clock.label.slice(0, 5));
  const nums = Object.values(p).flat().filter((x) => typeof x === 'number') as number[];
  const ok =
    Math.abs(clock.hourFloat - (h + m / 60)) < 1e-9 && clock.label === `${label} IST` && nums.every(Number.isFinite) && p.isNight === night &&
    (night ? luma(p.skyTop) < 0.2 && p.windowEmissiveIntensity > 0.5 && p.lampBulbIntensity > 1.5 : luma(p.skyTop) > 0.4 && p.windowEmissiveIntensity === 0 && p.sunIntensity > 1.5);
  check(`${label} IST is ${night ? 'night' : 'day'}`, ok, `sky ${p.skyTop}, windows ${p.windowEmissiveIntensity.toFixed(2)}, lamps ${p.lampBulbIntensity.toFixed(2)}`);
}
buildScene(1, '00:30');
const pool = of('RoadNetworkAndLamps').find((n) => n.mesh.geometry.type === 'CircleGeometry')!;
check('streetlamp pools are visible at 00:30', pool.visible);

console.log('\n== Texture recovery ==');
const before = canvases.map((c) => c.ops);
const version = tex.version;
canvases.forEach((c) => { c.ops = 0; c.width = 0; });
refreshAllProceduralTextures();
check('every procedural canvas redraws fully on resume', canvases.every((c, i) => c.ops === before[i] && c.width > 0 && c.ops > 0), `${canvases.length} canvases`);
check('refreshed textures are queued for GPU upload', tex.version > version);
check('texture sizes stay mobile-safe', canvases.every((c) => c.width <= 1024 && c.height <= 1024) && canvases.filter((c) => c.width > 512).length === 2, 'courtyard disc and gate sign are the only ones > 512');

console.log(`\n${failures ? `${failures} CHECK(S) FAILED` : 'ALL CHECKS PASSED'}`);
if (failures) process.exitCode = 1;
