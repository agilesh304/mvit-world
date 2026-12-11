// Run through scripts/verify-world.mjs
import * as THREE from 'three';
import { clampToCanopies, duckBelowCanopies, CANOPY_PADDING, MIN_CAMERA_DISTANCE } from '../src/core/controller/canopyCamera';
import { createAvatarMesh, createBlobMesh, getAvatarMaterial } from '../src/core/characters/avatarMesh';
import {
  CAMERA_MODES, FRONT_SIDESTEPS, VIEW_BLEND_SECONDS, VIEW_MODES, ViewRig, eyeDirection, moveInCameraFrame, nextCameraMode, parseCameraMode, viewPosition,
  type CameraMode,
} from '../src/core/controller/viewModes';
import { MOCK_NPC_ROSTER, npcInView, npcPose } from '../src/core/npcs/mockRoster';
import { SHADOW_STEP, aimSun, configureSunShadow } from '../src/core/scene/sun';
import { CAMPUS_ANCHORS } from '../src/core/world/anchors';
import { buildCampus } from '../src/core/world/build';
import { SIGN_WALL } from '../src/core/world/build/gate';
import { AUD } from '../src/core/world/build/auditorium';
import { CampusWorld } from '../src/core/world/CampusWorld';
import { createCampusScene } from '../src/core/world/campusScene';
import {
  BROADLEAF_CANOPY, PALM_CANOPY, buildFoliagePlan, canopiesOf, createFarPalmGeometry, createFarTreeGeometry, createNearTreeGeometry, createPalmGeometry,
  createTrunkCollider, distToSolid, inGateSightline, liveCanopies,
} from '../src/core/world/foliage';
import { pointInPolygon } from '../src/core/world/geo';
import {
  APJ_DECK_Y, APJ_SPACE_SPEC, AUDITORIUM_SPEC, apjPoint, COMPOUND_WALL_PATHS, DISTRICTS, ENTRANCE_ARCH_SPEC, LAMP_POST_POSITIONS, MAIN_BLOCK_OUTLINE, PARKING_LOT, PLAYER_SPAWN, POND_SPEC,
  ROAD_SPLINES, WORLD_BOUNDS, detectDistrict, splinePoints,
} from '../src/core/world/layout';
import { sharedUniforms } from '../src/core/world/materials';
import { buildWorldPalette, getCurrentISTHour } from '../src/core/world/palette';
import { getFoliageAtlas, getNoiseTexture, getRailingTexture, getSurfaceArray } from '../src/core/world/surfaces';
import { getDiningSignTexture, getNewsTexture, getSignLetteringTexture, refreshAllProceduralTextures } from '../src/core/world/textures';
import { defaultSeason } from '../src/seasons/default';
import { STAR_SITE, createStarGeometry, isStarUp } from '../src/seasons/teaser/star';
import { COPY, type Copy } from '../src/core/copy/dictionary';
import editionFile from '../src/core/data/editions.json';
import { selectPaper, type EditionFile } from '../src/core/data/newsFeed';
import { daysBetween, isPressDay, msToNextPress, pressDay } from '../src/core/data/pressDay';
import {
  ATTENDANCE_FLOOR, BRIEFING_COINS, BRIEFING_GOAL, briefingDoneOn, currentAttendance, currentStreak, emptyProgress, parseProgress, readStory, votePoll, weekProgress,
  type ProgressEvent,
} from '../src/core/data/progressRules';
import { LocalProgressRepository } from '../src/core/data/progressStore';
import { createNewsFlags, poseNewsFlags } from '../src/core/world/NewsStandLayer';
import { NEWS_STANDS, SMALL_CANTEEN_SITE, STAND_REACH, standNear } from '../src/core/world/newsStands';

const MAX_CALLS = 60;
const MAX_TRIS = 55_000;
/** Player body, its blob shadow, NPC bodies and their blob shadows */
const AVATAR_CALLS = 4;

let failures = 0;
const pending: Promise<void>[] = [];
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
check('campus, slim posts, tree trunks and the December star are colliders and stay invisible', colliderMeshes.length === 3 + (isStarUp() ? 1 : 0) && colliderMeshes.every((m) => m.props.visible === false && (m.props.geometry?.attributes.position.count > 0 || m.props.position)));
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
// Mounted beside the static campus: the NEW EDITION flags, and the star in December
const flags = createNewsFlags();
const extras = new THREE.Group();
const star = new THREE.Mesh(createStarGeometry());
star.name = 'courtyard-star';
extras.add(flags, star);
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
    let shadow = { calls: 0, tris: 0 };
    // dist 0 is the view from the eyes, with its wider lens
    for (const dist of [0, 8.5, 40, 62, 115]) for (let yaw = 0; yaw < 16; yaw++) {
      const a = (yaw / 16) * Math.PI * 2;
      const cam = new THREE.PerspectiveCamera(dist ? 46 : VIEW_MODES.first.fov[0], 2.2, 0.25, 900);
      cam.position.set(x + Math.sin(a) * dist, dist > 10 ? dist * 0.7 : dist ? 3.8 : 1.35, z + Math.cos(a) * dist);
      if (dist) cam.lookAt(x, 2, z);
      else cam.lookAt(x - Math.sin(a), 1.35, z - Math.cos(a));
      cam.updateMatrixWorld();
      scene.updateDetail(cam.position);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const near = MOCK_NPC_ROSTER.filter((n) => {
        npcPose(n, 0, pose);
        return npcInView(n, pose.x, pose.z, cam.position, frustum);
      }).length;
      const c = cost(scene.group, cam);
      const x2 = cost(extras, cam);
      const calls = c.calls + x2.calls + AVATAR_CALLS;
      const tris = c.tris + x2.tris + (near + 1) * avatarTris;
      if (tris > worst.tris) Object.assign(worst, { tris, at: name });
      worst.calls = Math.max(worst.calls, calls);
      if (!yaw) shadow = cost(scene.group, sun.shadow.camera, true); // follows the tree detail at this distance
      refresh.calls = Math.max(refresh.calls, calls + shadow.calls);
      refresh.tris = Math.max(refresh.tris, tris + shadow.tris);
    }
  }
  check(`${tier}: worst view stays within ${MAX_CALLS} calls and ${num(MAX_TRIS)} triangles`, worst.calls <= MAX_CALLS && worst.tris < MAX_TRIS, `${worst.calls} calls, ${num(worst.tris)} triangles at ${worst.at}`);
  check(`${tier}: calls also fit on a frame that redraws the shadow map`, refresh.calls <= MAX_CALLS, `${refresh.calls} calls, ${num(refresh.tris)} triangles, one frame per ${SHADOW_STEP} units walked`);
}

{
  const near = meshesOf(full.group).find((m) => m.name === 'trees-near') as THREE.InstancedMesh;
  const far = meshesOf(full.group).filter((m) => m.name.startsWith('trees-far')) as THREE.InstancedMesh[];
  const total = full.plan.near.length + full.plan.far.length;
  const counts: number[] = [];
  let lost = 0;
  for (const [x, z] of [[0, 15], [30, -7], [25, -61], [-40, -30], [300, 300]]) {
    full.updateDetail(new THREE.Vector3(x, 2, z));
    counts.push(near.count);
    if (near.count + far.reduce((n, m) => n + m.count, 0) !== total) lost++;
  }
  full.updateDetail(new THREE.Vector3(NaN, 2, 0));
  check('trees swap detail with distance and none go missing', lost === 0 && counts[4] === 0 && counts[0] > 0, `${counts.join(', ')} of ${total} in full detail`);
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
/** Solids by 4-unit cell, so a flood fill over the whole map stays quick */
const CELL = 4;
const solidGrid = new Map<string, typeof solids>();
for (const s of solids) {
  const xs = s.pts.map((p) => p[0]);
  const zs = s.pts.map((p) => p[1]);
  for (let i = Math.floor((Math.min(...xs) - 1) / CELL); i <= Math.floor((Math.max(...xs) + 1) / CELL); i++)
    for (let j = Math.floor((Math.min(...zs) - 1) / CELL); j <= Math.floor((Math.max(...zs) + 1) / CELL); j++) {
      const k = `${i},${j}`;
      solidGrid.set(k, [...(solidGrid.get(k) ?? []), s]);
    }
}
const solidsNear = (x: number, z: number) => solidGrid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
/** `feet`: height of the ground the person stands on; `rise`: highest step they take */
const hitAt = (x: number, z: number, r = BODY, feet = 0, rise = 0.5): string | null => {
  const s = solidsNear(x, z).find((b) => b.tag !== 'ground' && b.y1 > feet + rise && b.y0 < feet + 1.6 && distToSolid(x, z, b) < r);
  if (s) return s.tag;
  return trunks.some((t) => Math.hypot(t.x - x, t.z - z) < t.trunkR + r) ? 'tree' : null;
};
check('collider mesh is complete', (campus.collider.attributes.position.array as Float32Array).every(Number.isFinite) && campus.collider.index!.count > 3000, `${solids.length} solids, ${trunks.length} trunks, ${num(campus.collider.index!.count / 3)} triangles`);
check('trunk collider and follow camera know the same trees', createTrunkCollider(full.plan).index!.count > 0 && liveCanopies.length === trunks.length);
check('spawn is free', hitAt(PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2], 0.8) === null);
const CAPSULE_REST = 0.825;
const badTeleports = DISTRICTS.filter((d) => hitAt(d.teleportPos[0], d.teleportPos[2], 0.6, Math.max(0, d.teleportPos[1] - CAPSULE_REST))).map((d) => `${d.label}: ${hitAt(d.teleportPos[0], d.teleportPos[2], 0.6, Math.max(0, d.teleportPos[1] - CAPSULE_REST))}`);
check('every teleport lands on free ground', badTeleports.length === 0, badTeleports.join(', ') || `${DISTRICTS.length} destinations`);
const wrongDistrict = DISTRICTS.filter((d) => detectDistrict(d.teleportPos[0], d.teleportPos[2]).id !== d.id).map((d) => d.label);
check('every teleport is recognised as its own district', wrongDistrict.length === 0, wrongDistrict.join(', '));

// Flood fill from the spawn: every place a player could walk to
const STEP = 0.4;
const RISE = 0.3; // stairs and kerbs; anything taller has to be walked round or jumped
/** Height of the floor here for someone whose feet are at `feet` */
const floorAt = (x: number, z: number, feet: number) =>
  solidsNear(x, z).reduce((y, s) => (s.y1 > y && s.y1 <= feet + RISE && distToSolid(x, z, s) === 0 ? s.y1 : y), 0);
const { minX, maxX, minZ, maxZ } = WORLD_BOUNDS;
const key = (i: number, j: number) => `${i},${j}`;
const reached = new Map<string, readonly [number, number, number]>();
{
  const start = [Math.round(PLAYER_SPAWN.position[0] / STEP), Math.round(PLAYER_SPAWN.position[2] / STEP)] as const;
  const queue: Array<readonly [number, number, number]> = [[...start, 0]];
  reached.set(`${key(...start)},0`, [start[0] * STEP, start[1] * STEP, 0]);
  while (queue.length) {
    const [i, j, feet] = queue.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      const x = a * STEP;
      const z = b * STEP;
      if (x < minX - 4 || x > maxX + 4 || z < minZ - 4 || z > maxZ + 4 || hitAt(x, z, BODY, feet) || hitAt(x, z, 1e-6, feet, RISE)) continue; // a body spans two treads at once
      const y = floorAt(x, z, feet);
      const k = `${key(a, b)},${Math.round(y * 12)}`;
      if (reached.has(k)) continue;
      reached.set(k, [x, z, y]);
      queue.push([a, b, y]);
    }
  }
}
const walkable = [...reached.values()];
const unreachable = DISTRICTS.filter((d) => !walkable.some(([x, z]) => Math.hypot(x - d.teleportPos[0], z - d.teleportPos[2]) < 0.8)).map((d) => d.label);
check('every destination can be walked to from the gate', unreachable.length === 0, unreachable.join(', ') || `${num(walkable.length * STEP * STEP)} square units of walkable ground`);
{
  const C = APJ_SPACE_SPEC;
  const rad = Math.PI / 180;
  const standAt = (x: number, z: number, y: number, r = 0.45) => walkable.some((p) => Math.abs(p[2] - y) < 0.06 && Math.hypot(p[0] - x, p[1] - z) < r);
  const missed: string[] = [];
  for (let a = C.a0 / rad + 5; a <= C.a1 / rad - 5; a += 5) {
    if (!standAt(...apjPoint((C.frames.inner + C.frames.outer) / 2, a * rad), APJ_DECK_Y)) missed.push(`deck under the frames at ${a.toFixed(0)}`);
    if (!standAt(...apjPoint((C.lawn[0] + C.lawn[1]) / 2, a * rad), C.lawnLevel, 0.6)) missed.push(`lawn at ${a.toFixed(0)}`);
  }
  check('APJ Space: deck under the black frames and striped lawn can be walked end to end', missed.length === 0, missed.slice(0, 6).join(', '));
  const { position: [ax, , az], scale: s } = AUDITORIUM_SPEC;
  const v = AUD.veranda;
  const gap: string[] = [];
  for (let x = -13; x <= 13; x += 1) if (!standAt(ax + x * s, az + ((v.wallZ + v.floorZ) / 2) * s, v.floorY * s, 0.6)) gap.push((ax + x * s).toFixed(0));
  check('auditorium: the shaded veranda can be walked from end to end', gap.length === 0, gap.length ? `blocked at x ${gap.join(', ')}` : '');
}
{
  const dist = (p: readonly [number, number, number], q: readonly [number, number, number]) => Math.hypot(p[0] - q[0], p[2] - q[1]);
  const far = NEWS_STANDS.filter((s) => !walkable.some((p) => dist(s.position, p) < STAND_REACH - 0.8 && Math.abs(p[2] - s.position[1]) < 0.15)).map((s) => s.id);
  check('every news stand can be reached on foot and opens its own paper', far.length === 0 && NEWS_STANDS.length === 3 && NEWS_STANDS.every((s) => standNear(s.position[0] + 1, s.position[2] + 1)?.id === s.id) && standNear(0, 15.4) === null, far.join(', '));
  // Room to stand and read, right in front of the rack
  const tight = NEWS_STANDS.filter((s) => hitAt(s.position[0] + Math.sin(s.rotationY) * 1.1, s.position[2] + Math.cos(s.rotationY) * 1.1, BODY, s.position[1])).map((s) => s.id);
  check('nothing stands in front of a news stand', tight.length === 0, tight.join(', '));

  const C = SMALL_CANTEEN_SITE;
  const inWay = new Set<string>();
  let floorless = 0;
  for (let u = -C.width / 2; u <= C.width / 2; u += 0.1) for (let v = -C.depth / 2; v <= C.depth / 2; v += 0.1) {
    const [x, z] = [C.position[0] + u, C.position[2] + v];
    const hit = hitAt(x, z, 1e-6, C.position[1], 0.05);
    if (hit) inWay.add(`${hit} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    if (Math.abs(floorAt(x, z, C.position[1]) - C.position[1]) > 0.02) floorless++;
  }
  const veranda = NEWS_STANDS.find((s) => s.id === 'veranda')!;
  const gap = Math.abs(veranda.position[0] - C.position[0]) - C.width / 2;
  check('the Small Canteen site beside the veranda stand is level and empty', inWay.size === 0 && floorless === 0 && gap > 0.4 && gap < 1.5, [...inWay].slice(0, 3).join('; ') || `${C.width} x ${C.depth}, ${gap.toFixed(2)} from the stand`);

  const { x, z } = STAR_SITE;
  const crowd = MOCK_NPC_ROSTER.filter((n) => Math.hypot(n.homeAnchor[0] - x, n.homeAnchor[2] - z) < n.roamRadius + 1).length;
  check('the December star stands clear and only in December', hitAt(x, z, 0.85) === null && crowd === 0 && isStarUp(new Date('2026-12-11T06:00:00Z')) && !isStarUp(new Date('2026-12-27T06:00:00Z')) && !isStarUp(new Date('2026-11-30T06:00:00Z')), hitAt(x, z, 0.85) ?? `${trisOf(star)} triangles`);

  const cam = new THREE.PerspectiveCamera();
  cam.position.set(0, 3, 10);
  poseNewsFlags(flags, cam, 1.3, false);
  check('NEW EDITION flags are finite and shrink away in the distance', (flags.instanceMatrix.array as Float32Array).every(Number.isFinite) && flags.instanceMatrix.array[32] === 0 && flags.instanceMatrix.array[0] > 0.5);
}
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
    const hit = hitAt(pose.x, pose.z, 0.2, npc.homeAnchor[1]);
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
  const palm = Math.max(reach(createPalmGeometry(), PALM_CANOPY.y), reach(createFarPalmGeometry(), PALM_CANOPY.y));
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

// ================================================================ View modes
console.log('\n== View modes ==');
{
  const order: CameraMode[] = ['third'];
  while (order.length < 5) order.push(nextCameraMode(order[order.length - 1]));
  check('V runs through all four views and back', order.join() === [...CAMERA_MODES, 'third'].join() && parseCameraMode('nonsense') === 'third' && parseCameraMode('first') === 'first');

  const target = new THREE.Vector3(3, 0.825, -4);
  const prev = new THREE.Vector3();
  const now = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let bad = 0;
  let jump = 0;
  let blends = 0;
  for (const from of CAMERA_MODES) for (const to of CAMERA_MODES) for (const cutShort of [1, 0.4]) {
    if (from === to) continue;
    blends++;
    const rig = new ViewRig(from);
    rig.update(0.016, 1.6);
    rig.setMode(to);
    viewPosition(prev, target, 0.7, rig.params);
    const span = Math.max(VIEW_MODES[from].dist, VIEW_MODES[to].dist, 1);
    for (let t = 0; t < VIEW_BLEND_SECONDS * 2.2; t += 1 / 60) {
      if (cutShort < 1 && t < VIEW_BLEND_SECONDS * cutShort && t + 1 / 60 >= VIEW_BLEND_SECONDS * cutShort) rig.setMode(nextCameraMode(to)); // pressed again halfway
      const p = rig.update(1 / 60, 1.6);
      viewPosition(now, target, 0.7, p);
      eyeDirection(eye, 0.7, p);
      if (![now.x, now.y, now.z, eye.x, eye.y, eye.z, p.fov].every(Number.isFinite) || Math.abs(eye.length() - 1) > 1e-6 || p.fov < 40 || p.fov > 75 || now.y < target.y - 0.4) bad++;
      jump = Math.max(jump, now.distanceTo(prev) / Math.max(span, rig.mode === 'drone' ? 62 : 1));
      prev.copy(now);
    }
    if (!rig.settled) bad++;
  }
  check('every change of view is finite and without a jump, also when interrupted', bad === 0 && jump < 0.12, `${blends} blends, largest step ${(jump * 100).toFixed(1)}% of the distance`);

  const rig = new ViewRig('third');
  rig.addPitch(NaN);
  rig.addZoom(NaN);
  rig.setMode('first');
  rig.update(NaN, NaN);
  rig.addPitch(99);
  for (let i = 0; i < 90; i++) rig.update(1 / 60, 0.5);
  check('bad input never reaches the camera', Object.values(rig.params).every(Number.isFinite) && rig.params.pitch === VIEW_MODES.first.pitchRange[1] && rig.params.fov === VIEW_MODES.first.fov[1]);

  // Eyes: inside the body capsule, so walls keep their distance
  viewPosition(now, target, 1.1, rig.params);
  check('first person looks out of the head, inside the body capsule', Math.hypot(now.x - target.x, now.z - target.z) < 1e-6 && Math.abs(now.y - target.y - 0.525) < 1e-6);

  // Forward means the heading in every view; in front view left and right follow the picture
  const out = { x: 0, y: 0 };
  let off = 0;
  for (let h = 0; h < 12; h++) for (let c = 0; c < 12; c++) {
    const yaw = (h / 12) * Math.PI * 2;
    const cam = (c / 12) * Math.PI * 2;
    const look = new THREE.Vector3(-Math.sin(cam) * 0.4, -0.9, -Math.cos(cam) * 0.4); // steep, as from the drone
    for (const [x, y] of [[0, 1], [1, 0], [-0.6, 0.6]]) {
      moveInCameraFrame(out, x, y, yaw, look, false);
      // back to the world through the camera's own axes
      const wx = -Math.sin(cam) * out.y + Math.cos(cam) * out.x;
      const wz = -Math.cos(cam) * out.y - Math.sin(cam) * out.x;
      off = Math.max(off, Math.hypot(wx - (-Math.sin(yaw) * y + Math.cos(yaw) * x), wz - (-Math.cos(yaw) * y - Math.sin(yaw) * x)));
    }
  }
  moveInCameraFrame(out, 1, 0, 0, new THREE.Vector3(0, 0, 1), true); // heading -Z, camera in front looking +Z
  check('forward follows the heading in every view', off < 1e-9 && Math.abs(out.x - 1) < 1e-9 && Math.abs(out.y) < 1e-9);

  // Front view: room for the camera, after a sidestep if need be, wherever a visitor arrives
  const world = new THREE.Mesh(campus.collider, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const front = new ViewRig('front').update(0, 1.6);
  const tight: string[] = [];
  for (const d of [{ label: 'Spawn', teleportPos: PLAYER_SPAWN.position, teleportYaw: PLAYER_SPAWN.yaw }, ...DISTRICTS]) {
    target.set(...d.teleportPos);
    const best = Math.max(...FRONT_SIDESTEPS.map((side) => {
      viewPosition(now, target, d.teleportYaw + side, front);
      origin.set(target.x, target.y + front.lift, target.z);
      dir.subVectors(now, origin);
      const length = dir.length();
      dir.divideScalar(length);
      const hit = new THREE.Raycaster(origin, dir, 0, length).intersectObject(world)[0]?.distance ?? Infinity;
      return Math.min(hit, clampToCanopies(origin, dir, length, trunks, true), length);
    }));
    if (best < 2.5) tight.push(`${d.label} ${best.toFixed(1)}`);
  }
  check('front view finds room at every arrival', tight.length === 0, tight.join(', '));
}

// ================================================================ The MVIT Daily
console.log('\n== The MVIT Daily ==');
{
  const file = editionFile as unknown as EditionFile;
  const bad: string[] = [];
  const say = (ok: boolean, what: string) => { if (!ok) bad.push(what); };
  const both = (t: { general: string; local: string }, where: string) => say(Boolean(t?.general?.trim() && t?.local?.trim()) && t.general !== t.local, `${where} needs two voices`);
  const pollOk = (p: EditionFile['spareTopics'][number]) => { both(p.question, p.id); say(p.options.length >= 2 && new Set(p.options.map((o) => o.id)).size === p.options.length, `${p.id} options`); };
  for (const e of file.editions) {
    say(isPressDay(e.date) && e.stories.length === 5, `${e.date}: five stories`);
    for (const s of e.stories) {
      const words = s.summary.split(/\s+/).length;
      say(words >= 50 && words <= 60, `${s.id}: ${words} words`);
      say(s.source.url.startsWith('https://') && isPressDay(s.source.published) && s.source.published <= e.date, `${s.id}: source`);
      say(s.localTake.trim().length > 20, `${s.id}: local take`);
      say(s.category in COPY.general.daily.categories, `${s.id}: category`);
      both(s.headline, s.id);
    }
    for (const n of e.notices) { both(n.title, n.id); both(n.body, n.id); say(!n.until || isPressDay(n.until), `${n.id}: until`); }
    pollOk(e.poll);
  }
  file.spareTopics.forEach(pollOk);
  const ids = file.editions.flatMap((e) => e.stories.map((s) => s.id));
  say(new Set(ids).size === ids.length && new Set(file.editions.map((e) => e.date)).size === file.editions.length, 'ids are unique');
  check('every edition is complete, sourced and written in both voices', bad.length === 0, bad.join('; ') || `${file.editions.length} edition, ${ids.length} stories`);

  const first = file.editions[0].date;
  const later = selectPaper(file, '2027-03-01');
  const next = selectPaper(file, '2027-03-02');
  check('a day without a new edition says so, drops old notices and still brings a new poll',
    selectPaper(file, first).isToday && !later.isToday && later.edition.notices.every((n) => !n.until) && later.poll.id !== next.poll.id && later.poll.question.general !== next.poll.question.general && selectPaper(file, '2020-01-01').edition.date === [...file.editions].map((e) => e.date).sort()[0]);

  const at = (iso: string) => new Date(`${iso}+05:30`);
  check('the paper turns over at 7:00 AM IST', pressDay(at('2026-12-11T06:59:59')) === '2026-12-10' && pressDay(at('2026-12-11T07:00:00')) === '2026-12-11' && pressDay(at('2027-01-01T00:30:00')) === '2026-12-31' && msToNextPress(at('2026-12-11T06:59:00')) === 60_000 && msToNextPress(at('2026-12-11T07:00:00')) === 24 * 3600e3 && daysBetween('2026-12-31', '2027-01-01') === 1);

  // Two weeks of reading, with every reward counted
  let p = emptyProgress();
  let events: ProgressEvent[] = [];
  const dayAt = (n: number) => new Date(Date.UTC(2026, 11, 11 + n)).toISOString().slice(0, 10);
  const brief = (day: string, stories = BRIEFING_GOAL) => {
    events = [];
    for (let i = 0; i < stories; i++) for (let twice = 0; twice < 2; twice++) {
      const r = readStory(p, day, `${day}-${i}`);
      p = r.next;
      events.push(...r.events);
    }
  };
  brief(dayAt(0), BRIEFING_GOAL - 1);
  const notYet = p.coins === 0 && !briefingDoneOn(p, dayAt(0)) && events.length === 0;
  brief(dayAt(0), 5);
  const once = p.coins === BRIEFING_COINS && p.attendance === ATTENDANCE_FLOOR + 5 && events.filter((e) => e.type === 'briefing-done').length === 1 && Boolean(p.milestones['press-badge']);
  check('three headlines pay 50 coins and 5% attendance, once a day', notYet && once && !briefingDoneOn(p, dayAt(1)), `${p.coins} coins, ${p.attendance}%`);
  for (let n = 1; n < 7; n++) brief(dayAt(n));
  const week = currentStreak(p, dayAt(6)) === 7 && weekProgress(p, dayAt(6)) === 7 && p.milestones['reader-glasses'] === dayAt(6) && p.attendance === 100 && Boolean(p.milestones['gold-lanyard']);
  brief(dayAt(7));
  check('seven days in a row complete the reader week, then a new week starts', week && weekProgress(p, dayAt(7)) === 1 && p.attendance === 100 && p.coins === 8 * BRIEFING_COINS);
  const missed = currentStreak(p, dayAt(8)) === 8 && currentStreak(p, dayAt(10)) === 0 && currentAttendance(p, dayAt(10)) === 90 && currentAttendance(p, dayAt(60)) === ATTENDANCE_FLOOR;
  const before = p;
  brief(dayAt(2));
  check('missed days end the streak, attendance never drops below 75%, and a clock set back pays nothing', missed && p === before);

  const voted = votePoll(p, 'poll', 'a');
  const again = votePoll(voted.next, 'poll', 'b');
  check('one vote per poll', voted.next.pollVotes.poll === 'a' && again.next === voted.next && again.events.length === 0);

  const damaged = [null, 7, 'x', [], { coins: -5, attendance: 'NaN', streak: { count: 9, lastDay: 'never' }, today: { day: '2026-12-11', storyIds: [1, 'a', 'a'] }, pollVotes: { a: 1 }, milestones: { 'press-badge': true } }, { coins: Infinity, attendance: 900 }].map(parseProgress);
  const valid = damaged.every((d) => Number.isFinite(d.coins) && d.coins >= 0 && d.attendance >= ATTENDANCE_FLOOR && d.attendance <= 100 && d.streak.count === 0 && Object.keys(d.milestones).length === 0);
  check('damaged saves are repaired and good ones survive unchanged', valid && damaged[4].today.storyIds.join() === 'a' && JSON.stringify(parseProgress(JSON.parse(JSON.stringify(voted.next)))) === JSON.stringify(voted.next));

  const box = new Map<string, string>();
  const store = new LocalProgressRepository(() => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v) }));
  const blocked = new LocalProgressRepository(() => { throw new Error('storage is blocked'); });
  const saved = voted.next;
  pending.push(
    store.save(saved).then(() => store.load()).then(async (back) => {
      box.set([...box.keys()][0], '{broken');
      check('progress store: saves, loads, and starts fresh when storage is broken or blocked', JSON.stringify(back) === JSON.stringify(saved) && (await store.load()).coins === 0 && (await blocked.load()).coins === 0);
    })
  );

  // Every text exists in both voices
  const gaps: string[] = [];
  const leaves = (c: unknown, path: string, out: Map<string, unknown>) => {
    if (c && typeof c === 'object') Object.entries(c).forEach(([k, v]) => leaves(v, `${path}.${k}`, out));
    else out.set(path, c);
    return out;
  };
  const texts = (c: Copy) => leaves(c, '', new Map());
  const [general, local] = [texts(COPY.general), texts(COPY.local)];
  for (const [k, v] of [...general, ...local]) if (typeof v === 'string' && !v.trim()) gaps.push(`${k} is empty`);
  for (const k of general.keys()) if (!local.has(k)) gaps.push(`local${k}`);
  for (const n of MOCK_NPC_ROSTER) if (!COPY.general.npcs[n.id] || COPY.general.npcs[n.id].quote === COPY.local.npcs[n.id]?.quote) gaps.push(n.id);
  check('every student and every label speaks both General and Local', gaps.length === 0, gaps.join(', ') || `${general.size} texts, ${MOCK_NPC_ROSTER.length} students`);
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
const textures: THREE.Texture[] = [getSurfaceArray(512), getSurfaceArray(256), getNoiseTexture(), getFoliageAtlas(), getRailingTexture(), getSignLetteringTexture(), getDiningSignTexture(), getNewsTexture()];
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

Promise.all(pending).then(() => {
  console.log(`\n${failures ? `${failures} CHECK(S) FAILED` : 'ALL CHECKS PASSED'}`);
  if (failures) process.exitCode = 1;
});
