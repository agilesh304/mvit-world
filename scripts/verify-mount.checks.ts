/**
 * The free ride as it is heard and seen: how loud an engine is against its horn (rideMix.ts, on a phone's small speaker and on a bigger one), the cycle's bell,
 * and the four views, turned every way there is all over the campus. Part of `npm run verify`
 */
import * as THREE from 'three';
import type { CameraShot } from '../src/core/controller/cameraShot';
import { DRIVE_SPECS, newDrive, type MountId } from '../src/core/ride/drive';
import { mountGround } from '../src/core/ride/mount';
import { LENS, mountLens, newFeel, stepFeel } from '../src/core/ride/rideLens';
import { LOOK, MOUNT_VIEWS, nextMountView, resetLook, rideLook, stepLook, type MountView } from '../src/core/ride/rideLive';
import { MIX, engineLevel, engineTone } from '../src/core/ride/rideMix';
import { ENGINES, SYNTH_RATE, engineLoop, engineStart, hornSound, type EngineId } from '../src/core/ride/rideSynth';
import { STATIONS, STATION_IDS, campusRoads, nearestRoad, newSpot, spotAt } from '../src/core/ride/roads';
import { bikeLive } from '../src/core/world/bicycle';

type Check = (name: string, ok: boolean, detail?: string) => void;

// ---- the same filters the browser has, on plain numbers
function filter(x: Float32Array, b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): Float32Array {
  const out = new Float32Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    [x2, x1, y2, y1] = [x1, x[i], y1, y];
    out[i] = y;
  }
  return out;
}
const turn = (hz: number) => {
  const w = (2 * Math.PI * hz) / SYNTH_RATE;
  return { c: Math.cos(w), s: Math.sin(w) };
};
function highShelf(x: Float32Array, hz: number, gain: number): Float32Array {
  const A = Math.pow(10, gain / 40);
  const { c, s } = turn(hz);
  const q = 2 * Math.sqrt(A) * (s / 2) * Math.SQRT2;
  return filter(x, A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q), A + 1 - (A - 1) * c + q, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q);
}
function pass(x: Float32Array, hz: number, high: boolean): Float32Array {
  const { c, s } = turn(Math.min(hz, SYNTH_RATE * 0.45));
  const a = s / (2 * 0.707);
  const b = high ? (1 + c) / 2 : (1 - c) / 2;
  return filter(x, b, high ? -2 * b : 2 * b, b, 1 + a, -2 * c, 1 - a);
}
/** The loudest tenth of a second of it, dB */
function loudest(x: Float32Array): number {
  const w = Math.round(SYNTH_RATE / 10);
  let most = 0;
  for (let i = 0; i + w <= x.length; i += w >> 1) {
    let sum = 0;
    for (let j = i; j < i + w; j++) sum += x[j] * x[j];
    most = Math.max(most, Math.sqrt(sum / w));
  }
  return 20 * Math.log10(most + 1e-9);
}
const times = (x: Float32Array, g: number) => x.map((v) => v * g);

export function mountFeelChecks(check: Check): void {
  console.log('\n== The free ride: heard and seen ==');
  {
    const faults: string[] = [];
    const said: string[] = [];
    for (const small of [true, false]) {
      const shelf = small ? MIX.shelf.small : MIX.shelf.big;
      // a phone's speaker has nothing under some 350 Hz
      const heard = (x: Float32Array) => loudest(small ? pass(pass(x, 350, true), 350, true) : x);
      const horn = (id: MountId) => heard(pass(times(hornSound(id), MIX.horn[id]), 9000, false));
      const engine = (id: EngineId, rate: number, gas: number, rev: number) => heard(highShelf(pass(times(engineLoop(id, rate), engineLevel(id, gas, rev)), engineTone(gas, rev), false), MIX.shelf.hz, shelf));
      for (const id of ['scooter', 'auto', 'moto'] as const) {
        const { loops } = ENGINES[id];
        const [idle, flat, own] = [engine(id, loops[0], 0, 0), engine(id, loops[loops.length - 1], 1, 1), horn(id)];
        const kick = heard(highShelf(times(engineStart(id), MIX.start), MIX.shelf.hz, shelf));
        if (own - flat < 9) faults.push(`${id}, ${small ? 'phone' : 'speakers'}: the horn only ${(own - flat).toFixed(1)} dB over the engine flat out`);
        if (flat > (small ? -22 : -18.5) || kick > (small ? -18 : -16)) faults.push(`${id}, ${small ? 'phone' : 'speakers'}: the engine at ${flat.toFixed(1)} dB, kicked awake at ${kick.toFixed(1)}`);
        if (idle < -44 || idle > flat - 1.5) faults.push(`${id}, ${small ? 'phone' : 'speakers'}: idles at ${idle.toFixed(1)} dB, flat out ${flat.toFixed(1)}`);
        if (small) said.push(`${id} on a phone: idle ${idle.toFixed(0)}, flat out ${flat.toFixed(0)}, horn ${own.toFixed(0)} dB`);
      }
      const bell = horn('cycle');
      if (small) said.push(`the cycle's bell ${bell.toFixed(0)}`);
      if (Math.abs(bell - (horn('scooter') + horn('auto')) / 2) > 4) faults.push(`the bell at ${bell.toFixed(1)} dB, the horns at ${horn('scooter').toFixed(1)} and ${horn('auto').toFixed(1)}`);
    }
    // the bell itself: two rings, whole, no click at its end
    const x = hornSound('cycle');
    const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    if (!x.every(Number.isFinite) || peak > 0.96 || Math.abs(x[0]) + Math.abs(x[x.length - 1]) > 0.02) faults.push(`the bell: peak ${peak.toFixed(2)}`);
    // (nothing the game plays may overload the speaker: everything goes out at half)
    for (const id of ['cycle', 'scooter', 'auto', 'moto'] as const) if (hornSound(id).reduce((m, v) => Math.max(m, Math.abs(v)), 0) * MIX.horn[id] * 0.5 > 0.75) faults.push(`${id}: the horn overloads`);
    if (!(MIX.hush.engine < 0.6 && MIX.hush.music > 0.4)) faults.push('nothing steps back for the horn');
    check('an engine is company, not the whole song: the horn is at least 9 dB over it flat out, and the cycle\'s bell as loud as the horns, on a phone\'s small speaker and on bigger ones', faults.length === 0, faults.slice(0, 3).join('; ') || said.join('; '));
  }

  // ---- the views
  {
    const faults = new Set<string>();
    const s: CameraShot = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 60, cut: true };
    const net = campusRoads();
    const view3 = new THREE.PerspectiveCamera(60, 1.6, 0.12, 400);
    const at = new THREE.Vector3();
    bikeLive.bike = -1;
    const ground = mountGround();
    let seen = 0;
    let asked = 0;
    const ways = new Set<string>();
    const places = new Set<string>();
    if (MOUNT_VIEWS.length !== 4 || new Set(MOUNT_VIEWS.map((_, i) => MOUNT_VIEWS.reduce<MountView>((v, __, j) => (j < i ? nextMountView(v) : v), 'chase'))).size !== 4) faults.add('the button does not go round all four');
    for (const kind of Object.keys(DRIVE_SPECS) as MountId[])
      for (const id of STATION_IDS) {
        const near = nearestRoad(net, ...STATIONS[id]);
        places.add(`${near.road} ${near.s.toFixed(0)}`);
        const road = spotAt(net.roads[near.road], near.s, newSpot());
        const d = newDrive(road.x, road.z, road.yaw);
        for (const view of MOUNT_VIEWS)
          for (const tall of [false, true])
            for (const [yaw, pitch, zoom] of [[0, 0, 1], [Math.PI, 0, 1], [Math.PI / 2, 0.5, 1], [-Math.PI / 2, -0.7, 2], [2.5, 9, 9], [-9, -9, 0.01], [0, 1.1, 1]] as const) {
              const f = newFeel();
              stepFeel(f, d, 1 / 60, { boosting: false, calm: true });
              Object.assign(rideLook, { yaw, pitch, zoom, held: true });
              stepLook(view, 0, 1 / 60);
              for (let i = 0; i < (view === 'first' ? 1 : 22); i++) mountLens(view, s, f, d, kind, ground, 1 / 9, { tall, calm: true, look: rideLook });
              const where = `${view}, ${kind} at ${id}, turned ${yaw.toFixed(1)} and ${pitch}`;
              const { x, y, z } = s.position;
              if (![x, y, z, s.quaternion.x, s.quaternion.w, s.fov].every(Number.isFinite)) {
                faults.add(`${where}: no picture`);
                continue;
              }
              if (y < 0.3 || y > 100) faults.add(`${where}: the lens ${y.toFixed(1)} high`);
              if (view !== 'drone' && !ground.free(x, z, 0.05, y)) faults.add(`${where}: the lens stands in a wall`);
              if (view === 'first') continue;
              // whoever rides is in the picture, unless the hand has turned it up to the sky
              view3.aspect = tall ? 0.5 : 1.8;
              view3.fov = s.fov;
              view3.position.copy(s.position);
              view3.quaternion.copy(s.quaternion);
              view3.updateProjectionMatrix();
              view3.updateMatrixWorld(true);
              at.set(d.x, 1, d.z).project(view3);
              if (pitch < 0.6) {
                asked++;
                if (Math.abs(at.x) < 0.95 && Math.abs(at.y) < 0.95 && at.z < 1) seen++;
                else faults.add(`${where}: the rider is out of the picture (${at.x.toFixed(2)}, ${at.y.toFixed(2)})`);
              }
              const round = Math.round(Math.atan2(x - d.x, z - d.z) / (Math.PI / 4));
              ways.add(`${view} ${round}`);
            }
      }
    // nobody's hand on it: from in front it looks into the face, from behind along the road
    const d = newDrive(0, 34, 0);
    for (const [view, side] of [['chase', -1], ['front', 1], ['drone', -1]] as const) {
      const f = newFeel();
      stepFeel(f, d, 1 / 60, { boosting: false, calm: true });
      for (let i = 0; i < 60; i++) mountLens(view, s, f, d, 'scooter', { ...ground, free: () => true }, 1 / 20, { tall: false, calm: true, look: { yaw: 0, pitch: 0, zoom: 1 } });
      if (Math.sign(s.position.z - 34) !== side || Math.abs(s.position.x) > (view === 'front' ? 1.2 : 0.01)) faults.add(`${view}: it stands on the wrong side`);
      if (view === 'chase' && (Math.abs(s.position.y - LENS.chase.up) > 0.02 || Math.abs(34 - s.position.z - LENS.chase.back) > 0.02)) faults.add(`from behind it is not where the 8:25 Rush has it: ${s.position.toArray().map((v) => v.toFixed(2)).join(', ')}`);
    }
    check('the free ride has all four views of the campus (behind, over the bars, in front, from above), each turning all the way round, up and down, near and far, at every stop on every vehicle: never in a wall or the ground, the rider in the picture', faults.size === 0 && ways.size >= 3 * 4 && places.size === STATION_IDS.length, [...faults].slice(0, 3).join('; ') || `${asked} pictures at ${places.size} places, from ${ways.size} sides`);
  }
  // ---- where the hand leaves it
  {
    const faults: string[] = [];
    const ride = (view: MountView, speed: number, seconds: number, held = false) => {
      Object.assign(rideLook, { yaw: 2, pitch: 0.4, zoom: 1.5, held, quiet: 0 });
      for (let t = 0; t < seconds; t += 1 / 60) stepLook(view, speed, 1 / 60);
      return { ...rideLook };
    };
    for (const view of MOUNT_VIEWS) {
      if (Math.abs(ride(view, 0, 30).yaw - 2) > 1e-6) faults.push(`${view}: standing still it turned away by itself`);
      if (Math.abs(ride(view, 9, 30, true).yaw - 2) > 1e-6) faults.push(`${view}: it pulled against the hand`);
      if (Math.abs(ride(view, 9, LOOK.stay - 0.1).yaw - 2) > 1e-6) faults.push(`${view}: it did not stay a moment`);
      const later = ride(view, 9, LOOK.stay + 5);
      const road = view === 'first' || view === 'chase';
      if (road ? Math.abs(later.yaw) > 0.02 : Math.abs(later.yaw - 2) > 1e-6) faults.push(`${view}: riding on it stands at ${later.yaw.toFixed(2)}`);
      if (view !== 'first' && Math.abs(later.zoom - 1.5) > 1e-6) faults.push(`${view}: it changed how far off it stands`);
    }
    // a hand that has gone round one and a half times comes back the short way
    Object.assign(rideLook, { yaw: 3 * Math.PI + 0.2, pitch: 0, zoom: 1, held: false, quiet: LOOK.stay + 1 });
    stepLook('chase', 9, 1 / 60);
    if (Math.abs(rideLook.yaw) > Math.PI) faults.push('it unwinds the long way round');
    Object.assign(rideLook, { yaw: NaN, pitch: NaN, zoom: NaN });
    stepLook('chase', 9, 1 / 60);
    if (![rideLook.yaw, rideLook.pitch, rideLook.zoom].every(Number.isFinite)) faults.push('a broken look stays broken');
    resetLook();
    rideLook.held = false;
    check('a look about stays where the hand leaves it: for good standing still, in front and from above, and riding on from behind or over the bars for a few seconds, then gently back to the road the short way', faults.length === 0, faults.slice(0, 3).join('; '));
  }
}
