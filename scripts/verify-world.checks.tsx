// Run through scripts/verify-world.mjs
import * as THREE from 'three';
import { clampToCanopies, duckBelowCanopies, CANOPY_PADDING, MIN_CAMERA_DISTANCE } from '../src/core/controller/canopyCamera';
import { createAvatarMesh, createBlobMesh, getAvatarMaterial } from '../src/core/characters/avatarMesh';
import { MOCK_NPC_ROSTER, NPC_DRAW_DISTANCE, npcPose } from '../src/core/npcs/mockRoster';
import { SHADOW_STEP, aimSun, configureSunShadow } from '../src/core/scene/sun';
import { CAMPUS_ANCHORS } from '../src/core/world/anchors';
import { buildCampus } from '../src/core/world/build';
import { SIGN_WALL } from '../src/core/world/build/gate';
import { CampusWorld } from '../src/core/world/CampusWorld';
import { createCampusScene } from '../src/core/world/campusScene';
import {
  BROADLEAF_CANOPY, PALM_CANOPY, buildFoliagePlan, canopiesOf, createFarTreeGeometry, createNearTreeGeometry, createPalmGeometry,
  createTrunkCollider, distToSolid, inGateSightline, liveCanopies,
} from '../src/core/world/foliage';
import { pointInPolygon } from '../src/core/world/geo';
import {
  COMPOUND_WALL_PATHS, DISTRICTS, ENTRANCE_ARCH_SPEC, LAMP_POST_POSITIONS, MAIN_BLOCK_OUTLINE, PARKING_LOT, PLAYER_SPAWN, POND_SPEC,
  ROAD_SPLINES, WORLD_BOUNDS, detectDistrict, splinePoints,
} from '../src/core/world/layout';
import { sharedUniforms } from '../src/core/world/materials';
import { buildWorldPalette, getCurrentISTHour } from '../src/core/world/palette';
import { getFoliageAtlas, getNoiseTexture, getRailingTexture, getSurfaceArray } from '../src/core/world/surfaces';
import { getSignLetteringTexture, refreshAllProceduralTextures } from '../src/core/world/textures';
import { defaultSeason } from '../src/seasons/default';

const MAX_CALLS = 60;
const MAX_TRIS = 55_000;
/** Player body, its blob shadow, NPC bodies and their blob shadows */
const AVATAR_CALLS = 4;

let failures = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const list = (pts: ReadonlyArray<readonly number[]>, max = 6) =>
  pts.slice(0, max).map((p) => `(${p.map((n) => n.toFixed(1)).join(', ')})`).join(' ') + (pts.length > max ? ` +${pts.length - max} more` : '');
const num = (n: number) => Math.round(n).toLocaleString('en-US');

// ---- Canvas stub: counts draw operations so the texture redraw path can be tested
const canvases: Array<{ width: number; height: number; ops: number }> = [];
(globalThis as any).document = {
  createElement: () => {
    const rec: any = { width: 0, height: 0, ops: 0 };
    const ctx = new Proxy({} as any, {
      get: (_t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => { if (k === 'fillText' || k === 'fillRect') rec.ops++; }),
      set: () => true,
    });
    rec.getContext = () => ctx;
    canvases.push(rec);
    return rec;
  },
};
const errors: string[] = [];
const origError = console.error;
console.error = (...a: any[]) => { errors.push(a.join(' ')); origError(...a); };

const campus = buildCampus();
const { solids, context } = campus;
const day = buildWorldPalette('10:00');

// ================================================================ React tree
console.log('\n== React tree ==');
const elements: Array<{ type: string; props: any; collider: boolean }> = [];
const walk = (el: any, collider: boolean): void => {
  if (!el || typeof el !== 'object') return;
  if (Array.isArray(el)) { el.forEach((c) => walk(c, collider)); return; }
  if (typeof el.type === 'function') { walk(el.type(el.props), collider); return; }
  elements.push({ type: el.type, props: el.props, collider });
  walk(el.props.children, collider || el.type === 'collider');
};
walk(
  <CampusWorld
    palette={day} season={defaultSeason} playerPosRef={{ current: { x: 0, y: 0, z: 0 } }}
    quality={{ lowSpec: false, dpr: [1, 1.15], shadows: true, highDetail: true, shadowMapSize: 2048, treeDensity: 1, isTouchDevice: false, isMobile: false, ultraPost: false }}
  />,
  false
);
const objects = elements.flatMap((e) => (e.type === 'primitive' ? [e.props.object as THREE.Object3D] : []));
let lights = elements.filter((e) => /light$/i.test(e.type)).length;
let pointLights = elements.filter((e) => /^(point|spot|rectArea)Light$/i.test(e.type)).length;
for (const o of objects) o.traverse((c: any) => { if (c.isLight) lights++; if (c.isPointLight || c.isSpotLight || c.isRectAreaLight) pointLights++; });
check('lighting is one hemisphere and one sun, no point lights', lights === 2 && pointLights === 0, `${lights} lights`);
const colliderMeshes = elements.filter((e) => e.collider && e.type === 'mesh');
check('campus and tree trunks are colliders and stay invisible', colliderMeshes.length === 2 && colliderMeshes.every((m) => m.props.visible === false && m.props.geometry?.attributes.position.count > 0));
check('the static campus is mounted', objects.some((o) => o.name === 'campus'));

// ================================================================ Geometry and budget
console.log('\n== Geometry and budget ==');
const meshesOf = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};
const trisOf = (m: THREE.Mesh) => {
  const g = m.geometry;
  const im = m as THREE.InstancedMesh;
  return ((g.index ? g.index.count : g.attributes.position.count) / 3) * (im.isInstancedMesh ? im.count : 1);
};
const low = createCampusScene({ highDetail: false, shadows: true, treeDensity: 0.65 });
const full = createCampusScene({ highDetail: true, shadows: true, treeDensity: 1 }); // last, so liveCanopies holds its trees
full.applyPalette(buildWorldPalette('00:30')); // night also shows the lamp pools: the dearest case
low.applyPalette(buildWorldPalette('00:30'));
const badGeometry: string[] = [];
let degenerate = 0;
let chunkTris = 0;
const [vA, vB, vC] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
for (const m of [...meshesOf(full.group), ...meshesOf(low.group)]) {
  const g = m.geometry;
  const im = m as THREE.InstancedMesh;
  const count = g.attributes.position?.count ?? 0;
  const finite = Object.values(g.attributes).every((a) => a.count === count && (a.array as Float32Array).every(Number.isFinite));
  const indexOk = !g.index || (g.index.array as Uint32Array).every((i) => i < count);
  const matricesOk = !im.isInstancedMesh || (im.instanceMatrix.array as Float32Array).every(Number.isFinite);
  if (!count || !finite || !indexOk || !matricesOk) badGeometry.push(m.name);
  if (!m.name.startsWith('chunk-')) continue;
  for (let i = 0; i < g.index!.count; i += 3) {
    vA.fromBufferAttribute(g.attributes.position, g.index!.getX(i));
    vB.fromBufferAttribute(g.attributes.position, g.index!.getX(i + 1)).sub(vA);
    vC.fromBufferAttribute(g.attributes.position, g.index!.getX(i + 2)).sub(vA);
    chunkTris++;
    if (vB.cross(vC).length() < 1e-9) degenerate++;
  }
}
check('every geometry is complete, finite and indexed in range', badGeometry.length === 0, badGeometry.join(', ') || `${meshesOf(full.group).length} meshes per tier`);
check('merged chunks waste no triangles on zero-area faces', degenerate / chunkTris < 0.01, `${degenerate} of ${num(chunkTris)}`);

/** Calls and triangles the renderer would submit from this camera, with three's own bounding-sphere culling */
function cost(group: THREE.Group, cam: THREE.Camera, shadowPass = false) {
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  let calls = 0;
  let tris = 0;
  for (const m of meshesOf(group)) {
    if (!m.visible || (shadowPass && !m.castShadow) || (m.frustumCulled && !frustum.intersectsObject(m))) continue;
    calls++;
    tris += trisOf(m);
  }
  return { calls, tris };
}
const avatarTris = trisOf(createAvatarMesh([MOCK_NPC_ROSTER[0].look])) + trisOf(createBlobMesh(1));
const pose = { x: 0, z: 0, yaw: 0, stride: 0, phase: 0 };
const sun = new THREE.DirectionalLight();
configureSunShadow(sun, 2048);
const stops: Array<{ name: string; p: readonly [number, number, number] }> = [{ name: 'spawn', p: PLAYER_SPAWN.position }, ...DISTRICTS.map((d) => ({ name: d.label, p: d.teleportPos }))];
// and a grid over the whole map, because the dearest view is not always at a destination
for (let x = WORLD_BOUNDS.minX + 6; x < WORLD_BOUNDS.maxX; x += 10) for (let z = WORLD_BOUNDS.minZ + 6; z < WORLD_BOUNDS.maxZ; z += 10) stops.push({ name: `(${x}, ${z})`, p: [x, 0.9, z] });
for (const [tier, scene] of [['full detail', full], ['low-spec', low]] as const) {
  const worst = { calls: 0, tris: 0, at: '' };
  const refresh = { calls: 0, tris: 0 };
  for (const { name, p: [x, , z] } of stops) {
    aimSun(sun, day, x, z);
    sun.shadow.updateMatrices(sun);
    const shadow = cost(scene.group, sun.shadow.camera, true);
    for (let yaw = 0; yaw < 16; yaw++) for (const dist of [8.5, 40, 115]) {
      const a = (yaw / 16) * Math.PI * 2;
      const cam = new THREE.PerspectiveCamera(46, 2.2, 0.25, 900);
      cam.position.set(x + Math.sin(a) * dist, dist > 10 ? dist * 0.7 : 3.8, z + Math.cos(a) * dist);
      cam.lookAt(x, 2, z);
      cam.updateMatrixWorld();
      const near = MOCK_NPC_ROSTER.filter((n) => {
        npcPose(n, 0, pose);
        return Math.hypot(pose.x - cam.position.x, cam.position.y, pose.z - cam.position.z) < NPC_DRAW_DISTANCE;
      }).length;
      const c = cost(scene.group, cam);
      const calls = c.calls + AVATAR_CALLS;
      const tris = c.tris + (near + 1) * avatarTris;
      if (tris > worst.tris) Object.assign(worst, { tris, at: name });
      worst.calls = Math.max(worst.calls, calls);
      refresh.calls = Math.max(refresh.calls, calls + shadow.calls);
      refresh.tris = Math.max(refresh.tris, tris + shadow.tris);
    }
  }
  check(`${tier}: worst view stays within ${MAX_CALLS} calls and ${num(MAX_TRIS)} triangles`, worst.calls <= MAX_CALLS && worst.tris < MAX_TRIS, `${worst.calls} calls, ${num(worst.tris)} triangles at ${worst.at}`);
  check(`${tier}: calls also fit on a frame that redraws the shadow map`, refresh.calls <= MAX_CALLS, `${refresh.calls} calls, ${num(refresh.tris)} triangles, one frame per ${SHADOW_STEP} units walked`);
}

// ================================================================ Shader patches
console.log('\n== Shader patches ==');
{
  const missing: string[] = [];
  const materials = new Set<THREE.Material>([getAvatarMaterial()]);
  for (const m of meshesOf(full.group)) {
    materials.add(m.material as THREE.Material);
    if (m.customDepthMaterial) materials.add(m.customDepthMaterial);
  }
  const replace = String.prototype.replace;
  let patched = 0;
  for (const mat of materials) {
    if (mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) continue;
    const kind = mat as any;
    const lib = kind.isMeshDepthMaterial ? THREE.ShaderLib.depth : kind.isMeshStandardMaterial ? THREE.ShaderLib.standard : kind.isMeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.lambert;
    patched++;
    // A replace() whose target is gone does nothing and says nothing, so listen in on every call the hook makes
    String.prototype.replace = function (this: string, pattern: any, value: any) {
      if (typeof pattern === 'string' && !this.includes(pattern)) missing.push(`${mat.name || mat.type}: ${pattern.slice(0, 40)}`);
      return replace.call(this, pattern, value);
    } as any;
    try {
      mat.onBeforeCompile({ uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as any, null as any);
    } finally {
      String.prototype.replace = replace;
    }
  }
  check('every onBeforeCompile hook finds its place in this three.js version', patched >= 4 && missing.length === 0, missing.join('; ') || `${patched} patched materials`);
}

// ================================================================ Walking
console.log('\n== Walking and collisions ==');
const BODY = 0.32;
const trunks = canopiesOf(full.plan);
/** Solids that stop a person: steps up to 0.5 can be climbed, beams above head height walked under */
const blocking = solids.filter((s) => s.tag !== 'ground' && s.y1 > 0.5 && s.y0 < 1.6);
const hitAt = (x: number, z: number, r = BODY): string | null => {
  const s = blocking.find((b) => distToSolid(x, z, b) < r);
  if (s) return s.tag;
  return trunks.some((t) => Math.hypot(t.x - x, t.z - z) < t.trunkR + r) ? 'tree' : null;
};
check('collider mesh is complete', (campus.collider.attributes.position.array as Float32Array).every(Number.isFinite) && campus.collider.index!.count > 3000, `${solids.length} solids, ${trunks.length} trunks, ${num(campus.collider.index!.count / 3)} triangles`);
check('trunk collider and follow camera know the same trees', createTrunkCollider(full.plan).index!.count > 0 && liveCanopies.length === trunks.length);
check('spawn is free', hitAt(PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2], 0.8) === null);
const badTeleports = DISTRICTS.filter((d) => hitAt(d.teleportPos[0], d.teleportPos[2], 0.6)).map((d) => `${d.label}: ${hitAt(d.teleportPos[0], d.teleportPos[2], 0.6)}`);
check('every teleport lands on free ground', badTeleports.length === 0, badTeleports.join(', ') || `${DISTRICTS.length} destinations`);
const wrongDistrict = DISTRICTS.filter((d) => detectDistrict(d.teleportPos[0], d.teleportPos[2]).id !== d.id).map((d) => d.label);
check('every teleport is recognised as its own district', wrongDistrict.length === 0, wrongDistrict.join(', '));

// Flood fill from the spawn: every place a player could walk to
const STEP = 0.4;
const { minX, maxX, minZ, maxZ } = WORLD_BOUNDS;
const key = (i: number, j: number) => `${i},${j}`;
const reached = new Map<string, readonly [number, number]>();
{
  const start = [Math.round(PLAYER_SPAWN.position[0] / STEP), Math.round(PLAYER_SPAWN.position[2] / STEP)] as const;
  const queue: Array<readonly [number, number]> = [start];
  reached.set(key(...start), [start[0] * STEP, start[1] * STEP]);
  while (queue.length) {
    const [i, j] = queue.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      const k = key(a, b);
      const x = a * STEP;
      const z = b * STEP;
      if (reached.has(k) || x < minX - 4 || x > maxX + 4 || z < minZ - 4 || z > maxZ + 4 || hitAt(x, z)) continue;
      reached.set(k, [x, z]);
      queue.push([a, b]);
    }
  }
}
const walkable = [...reached.values()];
const unreachable = DISTRICTS.filter((d) => !walkable.some(([x, z]) => Math.hypot(x - d.teleportPos[0], z - d.teleportPos[2]) < 0.8)).map((d) => d.label);
check('every destination can be walked to from the gate', unreachable.length === 0, unreachable.join(', ') || `${num(walkable.length * STEP * STEP)} square units of walkable ground`);
const escaped = walkable.filter(([x, z]) => x < minX - 1 || x > maxX + 1 || z < minZ - 1 || z > maxZ + 1);
check('nobody can walk off the map', escaped.length === 0, list(escaped));
const trespassing = walkable.filter(([x, z]) => pointInPolygon(x, z, MAIN_BLOCK_OUTLINE) || pointInPolygon(x, z, POND_SPEC.shore));
check('no route leads into the main block or the pond', trespassing.length === 0, list(trespassing));

// What you see is what you bump into: geometry at body height sits on a collider, and every collider on geometry
{
  const all: Array<[number, number, number]> = [];
  for (const [id, g] of [...Object.entries(campus.chunks), ['rails', campus.rails] as const]) {
    if (id === 'ground') continue;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) all.push([p.getX(i), p.getY(i), p.getZ(i)]);
  }
  const solidWalls = solids.filter((s) => s.tag !== 'ground' && s.tag !== 'bounds' && s.y1 > 0.5);
  const atBodyHeight = all.filter(([x, y, z]) => y > 0.7 && y < 1.9 && x > minX && x < maxX && z > minZ && z < maxZ);
  const ghosts = atBodyHeight.filter(([x, , z]) => !solidWalls.some((s) => distToSolid(x, z, s) < 0.45)); // pilasters stand 0.44 proud
  check('no visible wall, prop or fence can be walked through', ghosts.length === 0, list(ghosts) || `${num(atBodyHeight.length)} vertices at body height`);
  const invisible = solidWalls.filter((s) => s.tag !== 'water' && !all.some(([x, y, z]) => y > 0.15 && distToSolid(x, z, s) < 0.45));
  check('no invisible walls', invisible.length === 0, invisible.map((s) => `${s.tag} ${list([s.pts[0]])}`).slice(0, 6).join(' '));
}

const npcHits: string[] = [];
const npcCrowding: string[] = [];
for (const npc of MOCK_NPC_ROSTER) {
  for (let t = 0; t < 240; t += 0.5) {
    npcPose(npc, t, pose);
    const hit = hitAt(pose.x, pose.z, 0.2);
    if (hit) {
      npcHits.push(`${npc.name}: ${hit} at ${pose.x.toFixed(1)}, ${pose.z.toFixed(1)}`);
      break;
    }
  }
  for (const d of DISTRICTS) {
    if (Math.hypot(npc.homeAnchor[0] - d.teleportPos[0], npc.homeAnchor[2] - d.teleportPos[2]) - npc.roamRadius < 0.8) npcCrowding.push(`${npc.name} at ${d.label}`);
  }
}
check('students never walk through walls, props or trees', npcHits.length === 0, npcHits.join('; ') || `${MOCK_NPC_ROSTER.length} students over 4 minutes`);
check('nobody stands on a teleport spot', npcCrowding.length === 0, npcCrowding.join('; '));

// ================================================================ Layout
console.log('\n== Layout ==');
const roads = ROAD_SPLINES.map((r) => ({ half: r.width / 2, pts: splinePoints(r.points, 400) }));
const roadClearance = (x: number, z: number) => Math.min(...roads.map((r) => Math.min(...r.pts.map((p) => Math.hypot(p[0] - x, p[1] - z))) - r.half));
const inMap = (x: number, z: number) => x > minX + 1 && x < maxX - 1 && z > minZ + 1 && z < maxZ - 1;
const onRoad = roads.flatMap((r) => r.pts.filter(([x, z]) => inMap(x, z) && hitAt(x, z, 0.6)));
check('roads are clear along their centre lines', onRoad.length === 0, list(onRoad));
let fenceMin = Infinity;
const gaps: number[][] = [];
for (const path of [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right]) {
  for (let i = 0; i < path.length - 1; i++) for (let t = 0; t <= 1; t += 0.02) {
    const x = path[i][0] + (path[i + 1][0] - path[i][0]) * t;
    const z = path[i][1] + (path[i + 1][1] - path[i][1]) * t;
    fenceMin = Math.min(fenceMin, roadClearance(x, z));
    if (!solids.some((s) => (s.tag === 'fence' || s.tag === 'gate' || s.tag === 'building') && s.y1 >= 2 && distToSolid(x, z, s) === 0)) gaps.push([x, z]);
  }
}
check('compound wall keeps off the roads', fenceMin > 0.3, `nearest ${fenceMin.toFixed(2)} units from the asphalt`);
check('compound wall collider has no gaps', gaps.length === 0, list(gaps));
let opening = 0;
for (let x = -10; x <= 12.5; x += 0.05) {
  let open = true;
  for (let z = 10.6; z <= 16 && open; z += 0.1) open = !blocking.some((s) => distToSolid(x, z, s) === 0);
  if (open) opening += 0.05;
}
check('the gate is the only way through the front wall', opening > 4.5 && opening <= ENTRANCE_ARCH_SPEC.opening + 0.1, `${opening.toFixed(1)} units wide between the open leaves`);
check('sign wall stands beside the gate, not across it', SIGN_WALL.x - SIGN_WALL.width / 2 > ENTRANCE_ARCH_SPEC.width / 2);
const strayCars = PARKING_LOT.cars.filter(([x, z]) => !pointInPolygon(x, z, PARKING_LOT.outline) || roadClearance(x, z) < 1.5 || solids.some((s) => s.tag === 'building' && distToSolid(x, z, s) < 0.8));
check('parked cars stand in the car park', strayCars.length === 0, list(strayCars) || `${PARKING_LOT.cars.length} cars`);
const badLamps = LAMP_POST_POSITIONS.filter(([x, , z]) => roadClearance(x, z) < 0.2 || solids.some((s) => (s.tag === 'building' || s.tag === 'fence') && distToSolid(x, z, s) < 0.15));
check('lamp posts stand clear of asphalt, walls and fences', badLamps.length === 0, list(badLamps) || `${LAMP_POST_POSITIONS.length} lamps`);
const buried = CAMPUS_ANCHORS.FACADE_BANNER_SLOTS.filter((b) => solids.some((s) => s.tag === 'building' && b.position[1] < s.y1 && pointInPolygon(b.position[0], b.position[2], s.pts)));
check('season anchors are finite and banners hang outside the walls', !JSON.stringify(CAMPUS_ANCHORS).includes('null') && buried.length === 0, buried.map((b) => b.id).join(', '));

// ================================================================ Trees
console.log('\n== Trees ==');
const buildings = solids.filter((s) => s.tag === 'building' || s.tag === 'auditorium');
for (const density of [1, 0.78, 0.65]) {
  const plan = buildFoliagePlan(context, density);
  const bad = { paving: 0, road: 0, building: 0, sightline: 0, pond: 0 };
  const trees = [...plan.near, ...plan.far].map((p) => ({ ...p, crown: 1.9 * p.s })).concat(plan.palms.map((p) => ({ ...p, crown: 0.9 * p.s })));
  for (const t of trees) {
    if (context.isPaved(t.x, t.z, 0.28)) bad.paving++;
    if (roadClearance(t.x, t.z) < 0.2) bad.road++;
    if (buildings.some((s) => distToSolid(t.x, t.z, s) < t.crown)) bad.building++;
    if (inGateSightline(t.x, t.z)) bad.sightline++;
    if (pointInPolygon(t.x, t.z, POND_SPEC.shore)) bad.pond++;
  }
  const clear = Object.values(bad).every((n) => n === 0);
  check(`trees clear of everything at density ${density}`, clear, `${plan.near.length} near, ${plan.far.length} far, ${plan.palms.length} palms${clear ? '' : ` ${JSON.stringify(bad)}`}`);
}

// ================================================================ Camera
console.log('\n== Follow camera ==');
{
  // Furthest opaque texel of the leaf cluster from the card centre, as a fraction of half the card
  const { data, width, height } = getFoliageAtlas().image as unknown as { data: Uint8Array; width: number; height: number };
  let leafR = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width / 2; x++) {
    if (data[(y * width + x) * 4 + 3] > 128) leafR = Math.max(leafR, Math.hypot((x + 0.5) / (width / 4) - 1, (y + 0.5) / (height / 2) - 1));
  }
  const reach = (g: THREE.BufferGeometry, cy: number) => {
    const { position: p, leaf } = g.attributes;
    let max = 0;
    for (let i = 0; i < p.count; i++) {
      const kind = leaf.getZ(i);
      if (kind < 0.5) continue; // trunk and limbs
      const card = kind < 1.5 ? (Math.hypot(leaf.getX(i), leaf.getY(i)) / Math.SQRT2) * leafR : 0;
      max = Math.max(max, Math.hypot(p.getX(i), p.getY(i) - cy, p.getZ(i)) + card);
    }
    return max;
  };
  const tree = Math.max(reach(createNearTreeGeometry(), BROADLEAF_CANOPY.y), reach(createFarTreeGeometry(), BROADLEAF_CANOPY.y));
  const palm = reach(createPalmGeometry(), PALM_CANOPY.y);
  check('padded canopy spheres enclose the drawn leaves', tree <= BROADLEAF_CANOPY.r + CANOPY_PADDING && palm <= PALM_CANOPY.r + CANOPY_PADDING, `trees ${tree.toFixed(2)} in ${BROADLEAF_CANOPY.r} + ${CANOPY_PADDING}, palms ${palm.toFixed(2)} in ${PALM_CANOPY.r} + ${CANOPY_PADDING}`);
}
const origin = new THREE.Vector3();
const dir = new THREE.Vector3();
/** Sets origin and dir to the follow camera's ray; returns its full length */
const boom = (x: number, z: number, yaw: number, pitch: number, dist: number): number => {
  const feet = 0.9;
  origin.set(x, feet + 1.15, z);
  dir.set(x + Math.sin(yaw) * Math.cos(pitch) * dist, feet + Math.sin(pitch) * dist + 1.5, z + Math.cos(yaw) * Math.cos(pitch) * dist).sub(origin);
  const length = dir.length();
  dir.divideScalar(length);
  return length;
};
let views = 0;
let insideCanopy = 0;
let tooClose = 0;
for (const tree of trunks) for (let a = 0; a < 8; a++) for (const r of [0.6, 1.5, 3, 6]) for (let yaw = 0; yaw < 8; yaw++)
  for (const [pitch, dist] of [[0.1, 5.2], [0.14, 10.5], [0.16, 8.5], [0.5, 8], [0.12, 34]]) {
    const length = boom(tree.x + Math.cos((a * Math.PI) / 4) * r, tree.z + Math.sin((a * Math.PI) / 4) * r, (yaw * Math.PI) / 4, pitch, dist);
    const t = clampToCanopies(origin, dir, length, trunks, dist < 28);
    const cam = origin.clone().addScaledVector(dir, t);
    if (t < length) cam.y = duckBelowCanopies(cam, trunks, 0.9 + 0.3);
    views++;
    if (t < MIN_CAMERA_DISTANCE - 1e-6) tooClose++;
    if (trunks.some((c) => Math.hypot(cam.x - c.x, cam.y - c.y, cam.z - c.z) < c.r)) insideCanopy++;
  }
check('camera never rests inside a canopy', insideCanopy === 0, `${insideCanopy} of ${num(views)} simulated views`);
check('camera keeps its minimum distance to the player', tooClose === 0);
{
  const world = new THREE.Mesh(campus.collider, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const arrivals = [
    { name: 'Spawn', p: PLAYER_SPAWN.position, yaw: PLAYER_SPAWN.yaw, dist: 10.5, pitch: 0.14 },
    ...DISTRICTS.map((d) => ({ name: d.label, p: d.teleportPos, yaw: d.teleportYaw, dist: 8.5, pitch: 0.16 })),
  ];
  const cramped: string[] = [];
  for (const { name, p, yaw, dist, pitch } of arrivals) {
    const length = boom(p[0], p[2], yaw, pitch, dist);
    const hit = new THREE.Raycaster(origin, dir, 0, length).intersectObject(world)[0]?.distance ?? Infinity;
    const free = Math.min(hit, clampToCanopies(origin, dir, length, trunks, true));
    if (free < 5) cramped.push(`${name} ${free.toFixed(1)}`);
  }
  check('every arrival view has room behind the player', cramped.length === 0, cramped.join(', ') || `${arrivals.length} views`);
}

// ================================================================ Lighting
console.log('\n== Lighting ==');
const istDate = (h: number, m: number) => new Date(Date.UTC(2026, 11, 11, h, m) - 5.5 * 3600e3);
const hhmm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const luma = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
for (const [h, m, night] of [[0, 0, true], [0, 30, true], [0, 59, true], [3, 15, true], [7, 0, false], [11, 44, false], [15, 30, false], [17, 30, false], [20, 30, true], [23, 59, true]] as const) {
  const label = hhmm(h, m);
  const clock = getCurrentISTHour(istDate(h, m)); // the real clock path, not the ?time= override
  const p = buildWorldPalette(clock.label.slice(0, 5));
  const numbers = Object.values(p).flat().filter((x) => typeof x === 'number') as number[];
  const ok =
    Math.abs(clock.hourFloat - (h + m / 60)) < 1e-9 && clock.label === `${label} IST` && numbers.every(Number.isFinite) && p.isNight === night &&
    (night
      ? p.nightFactor === 1 && luma(p.skyTop) < 0.25 && p.windowEmissiveIntensity > 0.5 && p.lampBulbIntensity > 1.5
      : p.nightFactor === 0 && luma(p.skyTop) > 0.25 && p.sunIntensity > 1);
  check(`${label} IST is ${night ? 'night' : 'day'}`, ok, `sky ${p.skyTop}, sun ${p.sunIntensity.toFixed(2)}, windows ${p.windowEmissiveIntensity.toFixed(2)}, lamps ${p.lampBulbIntensity.toFixed(2)}`);
}
let badMinutes = 0;
for (let minute = 0; minute < 1440; minute++) {
  const p = buildWorldPalette(hhmm(Math.floor(minute / 60), minute % 60));
  if (!p.sunPosition.every(Number.isFinite) || p.sunPosition[1] <= 5 || !(p.sunIntensity > 0) || !(p.hemiIntensity > 0) || !(p.nightFactor >= 0 && p.nightFactor <= 1)) badMinutes++;
}
check('all 1,440 minutes of the day give valid light', badMinutes === 0, `${badMinutes} bad`);
const pools = meshesOf(full.group).find((m) => m.name === 'lamp-pools')!;
const sign = meshesOf(full.group).find((m) => m.name === 'sign-lettering')!.material as THREE.MeshLambertMaterial;
full.applyPalette(buildWorldPalette('00:30'));
const litAtNight = pools.visible && sign.emissiveIntensity > 0.5 && sharedUniforms.uNight.value === 1;
full.applyPalette(buildWorldPalette('12:00'));
check('lamps and sign light up at 00:30 and are off at noon', litAtNight && !pools.visible && sign.emissiveIntensity === 0);

// ================================================================ Texture recovery
console.log('\n== Texture recovery ==');
const textures: THREE.Texture[] = [getSurfaceArray(512), getSurfaceArray(256), getNoiseTexture(), getFoliageAtlas(), getRailingTexture(), getSignLetteringTexture()];
const versions = textures.map((t) => t.version);
const opsBefore = canvases.map((c) => c.ops);
canvases.forEach((c) => { c.ops = 0; c.width = 0; });
refreshAllProceduralTextures();
check('canvases are redrawn after a tab resume', canvases.length > 0 && canvases.every((c, i) => c.ops === opsBefore[i] && c.ops > 0 && c.width > 0), `${canvases.length} canvas`);
check('every procedural texture is uploaded again', textures.every((t, i) => t.version > versions[i]), `${textures.length} textures`);
const megabytes = (t: THREE.Texture) => {
  const i = t.image as any;
  return (i.width * i.height * (i.depth ?? 1) * 4 * 1.34) / 1e6; // RGBA8 with mip chain
};
check('textures stay within 1024 px and 24 MB per tier', textures.every((t) => (t.image as any).width <= 1024) && megabytes(textures[0]) < 24, `surfaces: full ${megabytes(textures[0]).toFixed(1)} MB, low-spec ${megabytes(textures[1]).toFixed(1)} MB`);
check('nothing logged an error', errors.length === 0, errors[0]);

console.log(`\n${failures ? `${failures} CHECK(S) FAILED` : 'ALL CHECKS PASSED'}`);
if (failures) process.exitCode = 1;
