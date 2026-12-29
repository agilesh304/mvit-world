import { useEffect, useMemo, useRef, type FC } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { livePlayer } from '../controller/livePlayer';
import { MOUNT, mountGround } from '../ride/mount';
import { TRAFFIC } from '../ride/rideRules';
import { HIGHWAY_BUSES, PAINTS, SHIRTS, clearTraffic, createTraffic, disposeTraffic, placeVehicle, shadeGeometry, showTraffic } from '../ride/trafficMesh';
import { bikeLive, ownKind } from '../world/bicycle';
import { createFarPalmGeometry, createFarTreeGeometry, createNearTreeGeometry, createPalmGeometry } from '../world/foliage';
import { GeoBuilder, SURF } from '../world/geo';
import { inWalkable } from '../world/layout';
import { createFoliageMaterials, createGroundShadeMaterial, createSurfaceMaterial, sharedUniforms } from '../world/materials';
import { createFlow, stepFlow, type Flow } from './flow';
import { GLOW, createGlow, putGlow } from './glow';
import { LANE_BULBS, LANE_LAMPS, LANE_PARKED } from './lane';
import { outNow, outPlan, outside, runHud } from './outside';
import { CHUNK, CHUNKS, chunkSteps, takeLink } from './roadMesh';
import { printGeometry, printMaterial } from './prints';
import { roadGround } from './roadGround';
import { LAMPS, PLANTS, type Plant } from './roadside';
import { TOWN } from './town';
import { BESIDE, FINISH, LENGTH, SERVICE, SIDE_ROADS, VILLAGE, along, at, heightAt, type Along, type Spot } from './route';
import { runState, startRun, stepRun, type Run } from './run';

export interface HighwayLayerProps {
  /** Full: the woods twice as thick, the near trees further, more on the road */
  high: boolean;
  shadows: boolean;
}

/** How far along the road is laid before and behind you: past that the haze has it */
const SEEN = 430;
/** What stands parked by the shops is there from so near */
const PARKED_SEEN = 95;
const VEHICLES = 30;
/** The rider's own beam on the road: from just before the front wheel (`mid` - `long`) out to where it is lost, and half as wide there as this */
export const BEAM = { mid: 14.2, long: 13.2, wide: 5.6 } as const;
/** So far from its middle nothing of the campus is left in the haze; and back again, nearer */
const GONE = [640, 600] as const;
const MIDDLE = [-20, 90] as const;
/** The traffic about the gate is there before you are */
const NEAR_GATE = 140;
const LEAVES = ['#5d7f38', '#6b8a3d', '#54753a', '#7a8f45'] as const;
const LAND = 900;
const _a: Along = { s: 0, d: 0 };
const _p: Spot = { x: 0, z: 0, yaw: 0, gap: 0, y: 0 };
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** For the minimap: a point every so often is plenty at its size */
function planOf() {
  const line = (pts: ReadonlyArray<readonly [number, number]>): string => pts.map(([x, z], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${z.toFixed(1)}`).join('');
  const middle = (w: number) => line(Array.from({ length: Math.ceil(LENGTH / 24) }, (_, i): [number, number] => {
    const p = at(i * 24, 0, _p);
    at(i * 24, w * p.gap, _p);
    return [_p.x, _p.z];
  }));
  const f = at(FINISH, at(FINISH, 0, _p).gap, _p);
  return { highway: middle(1) + middle(-1), lanes: [VILLAGE.path, SERVICE.path, ...BESIDE, ...SIDE_ROADS.map((r) => r.path)].map(line).join(''), finish: [f.x, f.z] as const };
}

/**
 * The road out of the campus while somebody rides near it (App mounts it, its own chunk): the land under it, the pieces of the highway about you, its trees,
 * whoever else is on it, the lights after dark, and the run against the clock. It opens the gate (`outside.ground`) once the road behind it is laid. Steps
 * between the machine (BikeLayer.tsx, -2) and its picture (MountScene.tsx, -1), so a bus is where it is drawn when you meet it
 */
/** Whether a vehicle stands between the camera and the rider it follows (one queued behind you): it is left out of the picture until it is out of the way */
const blocks = (g: { x: number; y: number; z: number; yaw: number; kind: string }, size: { width: number; length: number }, eye: THREE.Vector3, me: { x: number; z: number; yf: number; yr: number }): boolean => {
  if (Math.abs(g.x - me.x) > 14 || Math.abs(g.z - me.z) > 14) return false;
  const [sin, cos] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const top = g.kind === 'bus' || g.kind === 'lorry' ? 3.4 : 1.9;
  let [from, to] = [0, 0.92];
  // the line of sight against the vehicle's box, side by side, end by end, floor to roof
  const within = (a: number, b: number, half: number): boolean => {
    if (Math.abs(b - a) < 1e-6) return Math.abs(a) < half;
    const [p, q] = [(-half - a) / (b - a), (half - a) / (b - a)];
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
    return from < to;
  };
  const [ex, ez, mx, mz] = [eye.x - g.x, eye.z - g.z, me.x - g.x, me.z - g.z];
  return (
    within(ex * cos - ez * sin, mx * cos - mz * sin, size.width / 2 + 0.3) &&
    within(ex * sin + ez * cos, mx * sin + mz * cos, size.length / 2 + 0.5) &&
    within(eye.y - g.y - top / 2, (me.yf + me.yr) / 2 + 1.1 - g.y - top / 2, top / 2 + 0.2)
  );
};

const HighwayLayer: FC<HighwayLayerProps> = ({ high, shadows }) => {
  const made = useMemo(() => {
    const ground = createSurfaceMaterial(high, 'road');
    const group = new THREE.Group();
    group.name = 'highway';
    const mesh = (g: THREE.BufferGeometry, name: string) => {
      const m = new THREE.Mesh(g, ground);
      m.name = name;
      m.receiveShadow = shadows;
      m.matrixAutoUpdate = false;
      group.add(m);
      return m;
    };
    // the land, a square that comes along; under the campus's own by a hand
    const b = new GeoBuilder();
    b.mat(SURF.GRASS, '#75834a').quad([-1, 0, 1], [1, 0, 1], [1, 0, -1], [-1, 0, -1]);
    const land = mesh(b.build(), 'highway-land');
    land.frustumCulled = false;
    const link = mesh(takeLink(high), 'highway-link');
    const prints = new THREE.Mesh(printGeometry(), printMaterial());
    prints.name = 'highway-prints';
    prints.matrixAutoUpdate = false;
    prints.renderOrder = 3;
    group.add(prints);
    const leaf = createFoliageMaterials(high);
    leaf.depth.dispose();
    const plants = (name: string, g: THREE.BufferGeometry, max: number) => {
      const m = new THREE.InstancedMesh(g, leaf.material, max);
      m.name = name;
      m.receiveShadow = shadows;
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      group.add(m);
      return m;
    };
    const trees = [plants('highway-trees-near', createNearTreeGeometry(), 40), plants('highway-trees-far', createFarTreeGeometry(), 140)] as const;
    const palms = [plants('highway-palms-near', createPalmGeometry(), 40), plants('highway-palms-far', createFarPalmGeometry(), 110)] as const;
    const shade = new THREE.InstancedMesh(shadeGeometry(), createGroundShadeMaterial(true), 80);
    shade.name = 'highway-shade';
    shade.frustumCulled = false;
    shade.count = 0;
    group.add(shade);
    const traffic = createTraffic(createGroundShadeMaterial(true), shadows, VEHICLES);
    group.add(traffic.group);
    const glow = createGlow();
    group.add(glow.mesh);
    return { group, ground, land, link, prints, leaf: leaf.material, trees, palms, shade, traffic, glow, mesh };
  }, [high, shadows]);
  const chunks = useRef(new Map<number, THREE.Mesh>());
  /** the piece being laid */
  const work = useRef<{ k: number; steps: ReturnType<typeof chunkSteps> } | null>(null);
  const state = useRef<{ flow: Flow | null; run: Run | null; hudAt: number; landAt: THREE.Vector2; plantsAt: THREE.Vector3 }>({ flow: null, run: null, hudAt: 0, landAt: new THREE.Vector2(NaN, NaN), plantsAt: new THREE.Vector3(NaN, 0, 0) });

  useEffect(() => {
    const laid = chunks.current;
    const s = state.current;
    s.landAt.set(NaN, NaN);
    outPlan.set(planOf());
    s.plantsAt.set(NaN, 0, 0);
    return () => {
      outside.ground = null;
      outside.out = false;
      outNow.set(0);
      outPlan.set(null);
      runHud.set(null);
      for (const m of laid.values()) m.geometry.dispose();
      laid.clear();
      work.current = null;
      made.land.geometry.dispose();
      made.link.geometry.dispose();
      made.prints.geometry.dispose();
      made.prints.material.dispose();
      for (const m of [...made.trees, ...made.palms]) {
        m.geometry.dispose();
        m.dispose();
      }
      (made.shade.material as THREE.Material).dispose();
      made.shade.dispose();
      disposeTraffic(made.traffic);
      made.glow.mesh.geometry.dispose();
      (made.glow.mesh.material as THREE.Material).dispose();
      made.glow.mesh.dispose();
      made.leaf.dispose();
      made.ground.dispose();
    };
  }, [made]);

  // ---- everybody on the road, and the run
  useFrame((_, delta) => {
    const dt = Math.min(Number.isFinite(delta) ? delta : 0, 0.05);
    const s = state.current;
    const { me, news } = bikeLive;
    const riding = bikeLive.on && !bikeLive.gliding;
    const kind = ownKind();
    // past the gate, or back inside it
    const was = outside.out;
    if (!riding) outside.out = bikeLive.on && was;
    else if (!was) outside.out = outside.ground !== null && me.z > 184 && !inWalkable(me.x, me.z);
    else if (inWalkable(me.x, me.z, 1)) outside.out = false;
    if (outside.out && !s.run) s.run = startRun();
    if (!outside.out) s.run = null;
    const far = Math.hypot(me.x - MIDDLE[0], me.z - MIDDLE[1]);
    const stage = !outside.out ? 0 : far > GONE[outNow.get() === 2 ? 1 : 0] ? 2 : 1;
    outNow.set(stage);

    const about = riding && (outside.out || me.z > NEAR_GATE);
    if (!about) s.flow = null;
    else {
      s.flow ??= createFlow(Math.floor(Math.random() * 1e9), high ? [9, 5, 3] : [7, 3, 2]);
      const horn = news.some((e) => e.kind === 'horn');
      const from = news.length;
      const near = s.flow.near;
      const gain = stepFlow(s.flow, me, kind, horn, dt, news);
      if (gain > 0) bikeLive.boost = Math.min(1, bikeLive.boost + gain);
      if (s.run) {
        s.run.near += s.flow.near - near;
        stepRun(s.run, me, dt, news);
      }
      if (news.length > MOUNT.news && news.length > from) news.splice(0, news.length - MOUNT.news);
    }
    s.hudAt += dt;
    if (!s.run) {
      if (runHud.get()) runHud.set(null);
    } else if (s.hudAt > 0.12) {
      s.hudAt = 0;
      const f = s.flow;
      const next = runState(s.run, f?.chain ?? 0, f ? Math.max(0, f.chainLeft / 6.5) : 0, (f?.slip ?? 0) > 0.4);
      const shown = runHud.get();
      if (!shown || (Object.keys(next) as Array<keyof typeof next>).some((k) => !Object.is(next[k], shown[k]))) runHud.set(next);
    }
  }, -1.5);

  // ---- the picture
  useFrame(({ camera, clock }) => {
    const s = state.current;
    const { x, z } = bikeLive.on ? bikeLive.me : livePlayer;
    along(x, z, _a);
    const here = _a.s;
    // the road: what is missing nearest first, a few thousandths of a second of it a frame; the gate opens when it lies there
    const laid = chunks.current;
    let want = -1;
    let job = work.current;
    let gap = Infinity;
    for (let k = Math.max(0, Math.floor((here - SEEN) / CHUNK)); k < CHUNKS && k * CHUNK < here + SEEN; k++) {
      const d = Math.abs((k + 0.5) * CHUNK - here);
      if (!laid.has(k) && d < gap) [want, gap] = [k, d];
    }
    if (!job && want >= 0) job = { k: want, steps: chunkSteps(want, high) };
    if (job) {
      const until = performance.now() + (outside.ground ? 2.5 : 7);
      do {
        const step = job.steps.next();
        if (!step.done) continue;
        laid.set(job.k, made.mesh(step.value, `highway-${job.k}`));
        job = null;
      } while (job && performance.now() < until);
      work.current = job;
    } else if (!outside.ground) outside.ground = roadGround();
    for (const [k, m] of laid) if (Math.abs((k + 0.5) * CHUNK - here) > SEEN + CHUNK * 1.2) {
      made.group.remove(m);
      m.geometry.dispose();
      laid.delete(k);
    }
    // the land
    const { landAt, plantsAt } = s;
    if (!(Math.hypot(camera.position.x - landAt.x, camera.position.z - landAt.y) < 60)) {
      landAt.set(camera.position.x, camera.position.z);
      const { position, uv } = made.land.geometry.attributes;
      for (let i = 0; i < 4; i++) {
        const [px, pz] = [landAt.x + (i === 1 || i === 2 ? LAND : -LAND), landAt.y + (i < 2 ? LAND : -LAND)];
        position.setXYZ(i, px, -0.04, pz);
        uv.setXY(i, px, -pz);
      }
      position.needsUpdate = uv.needsUpdate = true;
    }
    // the trees about: the whole model near the lens, forty triangles further off
    if (!(plantsAt.distanceTo(camera.position) < 7)) {
      plantsAt.copy(camera.position);
      let shaded = 0;
      for (const [list, [near, distant], tall] of [[PLANTS.trees, made.trees, 4], [PLANTS.palms, made.palms, 5]] as const) {
        near.count = distant.count = 0;
        const put = (m: THREE.InstancedMesh, p: Plant) => {
          if (m.count >= m.instanceMatrix.count) return;
          const i = m.count++;
          m.setMatrixAt(i, _m.compose(_v.set(p.x, -0.03, p.z), _q.setFromAxisAngle(UP, p.turn), _s.setScalar(p.scale)));
          m.setColorAt(i, _c.set(LEAVES[Math.floor(p.tint * LEAVES.length)]).multiplyScalar(1.3));
        };
        let [lo, hi] = [0, list.length];
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if (list[m].s < here - SEEN) lo = m + 1;
          else hi = m;
        }
        for (let i = lo; i < list.length && list[i].s < here + SEEN; i++) {
          const p = list[i];
          if (!high && p.tint > 0.55) continue;
          const d = Math.hypot(p.x - camera.position.x, tall - camera.position.y, p.z - camera.position.z);
          put(d < (high ? 36 : 22) ? near : distant, p);
          if (d < 75 && shaded < 80) made.shade.setMatrixAt(shaded++, _m.compose(_v.set(p.x, 0.03, p.z), _q.identity(), _s.set(3.1 * p.scale, 1, 3.1 * p.scale)));
        }
        for (const m of [near, distant]) {
          m.visible = m.count > 0;
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
      }
      made.shade.count = shaded;
      made.shade.visible = shaded > 0;
      made.shade.instanceMatrix.needsUpdate = true;
    }
    // whoever is on the road
    const t = clock.elapsedTime;
    const { traffic, glow } = made;
    const night = sharedUniforms.uNight.value as number;
    glow.mesh.count = 0;
    clearTraffic(traffic);
    for (const g of s.flow?.goers ?? []) {
      const size = TRAFFIC[g.kind];
      const two = g.kind === 'scooter' || g.kind === 'bike' || g.kind === 'cycle';
      if (bikeLive.on && blocks(g, size, camera.position, bikeLive.me)) continue;
      const roll = (two ? Math.sin(t * 1.3 + g.phase) * 0.04 : 0) + (g.shaken < 1 ? Math.sin(g.shaken * 22) * 0.09 * (1 - g.shaken) : 0);
      const scale = g.scale * Math.min(1, g.age / 0.5);
      const paints = g.kind === 'bus' ? HIGHWAY_BUSES : PAINTS[g.kind];
      placeVehicle(traffic, g.kind, g.x, g.y + 0.035, g.z, g.yaw, roll, g.pitch, scale, paints[g.paint % paints.length], SHIRTS[g.shirt], size.width, size.length, g.y + 0.02);
      if (night > 0.05 && g.kind !== 'cycle' && scale > 0.5) {
        const [fx, fz] = [Math.sin(g.yaw), Math.cos(g.yaw)];
        const front = fx * (camera.position.x - g.x) + fz * (camera.position.z - g.z);
        if (front < size.length / 2) continue;
        const h = g.y + (g.kind === 'bus' || g.kind === 'lorry' ? 0.75 : g.kind === 'car' ? 0.52 : 0.78);
        for (const w of two || g.kind === 'auto' ? [0] : [-0.34, 0.34]) putGlow(glow, GLOW.halo, g.x + fx * (size.length / 2 + 0.05) + fz * w * size.width, h, g.z + fz * (size.length / 2 + 0.05) - fx * w * size.width, 0.85, 1, 0, 0, 0.9, 0.82, 0.62);
      }
    }
    for (const q of TOWN.parked) {
      if (Math.abs(q.s - here) > PARKED_SEEN || (!high && q.kind === 'lorry')) continue;
      const size = TRAFFIC[q.kind];
      placeVehicle(traffic, q.kind, q.x, 0.18, q.z, q.yaw, 0, 0, 1, PAINTS[q.kind][q.paint], SHIRTS[q.paint], size.width, size.length, 0.18);
    }
    if (x > -300 && z > 100) for (const q of LANE_PARKED) {
      if (Math.abs(q.x - x) > PARKED_SEEN) continue;
      const size = TRAFFIC[q.kind];
      placeVehicle(traffic, q.kind, q.x, 0.02, q.z, q.yaw, 0, 0, 1, PAINTS[q.kind][q.paint], SHIRTS[q.paint], size.width, size.length, 0.02);
    }
    showTraffic(traffic);
    // after dark: your beam, and the lamps by the villages
    if (night > 0.05) {
      if (bikeLive.on && ownKind() !== 'cycle' && bikeLive.me.fall <= 0) {
        const { me } = bikeLive;
        const [fx, fz] = [Math.sin(me.yaw), Math.cos(me.yaw)];
        const g = mountGround();
        const [y0, y1] = [(me.yf + me.yr) / 2, g.height(me.x + fx * 15, me.z + fz * 15)];
        // its narrow end at the lamp, the wide one down the road, lying on the climb it shines up
        putGlow(glow, GLOW.beam, me.x + fx * BEAM.mid, y0 + ((y1 - y0) * BEAM.mid) / 15 + 0.12, me.z + fz * BEAM.mid, BEAM.wide, BEAM.long, me.yaw, -Math.atan2(y1 - y0, 15), 0.62, 0.57, 0.45);
      }
      if (x > -380 && z > 60 && z < 330) {
        for (const q of LANE_LAMPS) {
          if (Math.abs(q.x - x) > 150) continue;
          putGlow(glow, GLOW.halo, q.head[0], 6.18, q.head[1], 1.3, 1, 0, 0, 1, 0.86, 0.62);
          putGlow(glow, GLOW.pool, q.head[0], 0.09, q.head[1], 7.5, 7.5, 0, 0, 0.17, 0.13, 0.08);
        }
        for (const q of LANE_BULBS) {
          if (Math.abs(q.x - x) > 90) continue;
          putGlow(glow, GLOW.halo, q.x, q.y, q.z, 0.8, 1, 0, 0, 1, 0.74, 0.4);
          putGlow(glow, GLOW.pool, q.x, 0.1, q.z, 3.4, 3.4, 0, 0, 0.32, 0.2, 0.09);
        }
      }
      for (const q of LAMPS) {
        if (Math.abs(q - here) > 190) continue;
        const y = heightAt(q);
        for (const w of [1, -1]) {
          at(q, w * 2.1, _p);
          putGlow(glow, GLOW.halo, _p.x, y + 6.9, _p.z, 1.5, 1, 0, 0, 0.95, 0.7, 0.4);
          at(q, w * 4.2, _p);
          putGlow(glow, GLOW.pool, _p.x, y + 0.08, _p.z, 7.5, 7.5, _p.yaw, -Math.atan2(heightAt(q + 4) - heightAt(q - 4), 8), 0.3, 0.21, 0.11);
        }
      }
    }
    glow.mesh.visible = glow.mesh.count > 0;
    if (glow.mesh.visible) glow.mesh.instanceMatrix.needsUpdate = glow.kind.needsUpdate = true;
  }, -0.5);

  return <primitive object={made.group} />;
};
export default HighwayLayer;
