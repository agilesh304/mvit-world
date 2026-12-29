/**
 * The highway outside the arch (core/highway): how long it is, that it joins the campus with no gap, a whole ride from the bike's stand to Thiruvandarkoil on
 * the very rules the page uses, who else is on the road, what is drawn of it and what is said. Part of `npm run verify`
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { BONE } from '../src/core/avatar/skeleton';
import { createFigureRig, poseFigure } from '../src/core/avatar/rig';
import { HERO_BONE, createHeroRig, poseHero, type HeroPose } from '../src/core/characters/heroRig';
import { COPY } from '../src/core/copy/dictionary';
import { createFlow, hereAt, newHere, stepFlow } from '../src/core/highway/flow';
import { outside } from '../src/core/highway/outside';
import { CHUNK, CHUNKS, linkGeometry, roadChunk } from '../src/core/highway/roadMesh';
import { roadGround } from '../src/core/highway/roadGround';
import { clearOfRoads, inCampus } from '../src/core/highway/clear';
import { GLOW, createGlow, putGlow } from '../src/core/highway/glow';
import { LAMPS, PLANTS, POSTS } from '../src/core/highway/roadside';
import { TOWN } from '../src/core/highway/town';
import { ENDS, FINISH, JUNCTION, LEGS, OPENINGS, PER_METRE, PLACES, ROAD, SERVICE, TOTAL, VILLAGE, along, at, heightAt, onBeside, offRoad, placeOnWay, sOf, sideLimit, wayAt } from '../src/core/highway/route';
import { SURF } from '../src/core/world/geo';
import { startRun, stepRun } from '../src/core/highway/run';
import type { MountId } from '../src/core/ride/drive';
import { HEAD_ON_MOTO } from '../src/core/ride/helmet';
import { mountGround, mountUp, stepMount } from '../src/core/ride/mount';
import { releaseRide, rideInput } from '../src/core/ride/rideLive';
import { SEATS, bikeLive, standBike } from '../src/core/world/bicycle';

type Check = (name: string, ok: boolean, detail?: string) => void;
type P2 = readonly [number, number];
const km = (units: number) => (units / PER_METRE / 1000).toFixed(2);
const all = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? all(`${dir}/${f}`) : /\.tsx?$/.test(f) ? [`${dir}/${f}`] : []));

export function highwayChecks(check: Check): void {
  console.log('\n== The highway: from the arch to Thiruvandarkoil ==');
  const [ground, before] = [roadGround(), outside.ground];

  {
    const metres = TOTAL / PER_METRE;
    const onService = (LEGS.service - LEGS.village) / PER_METRE;
    const order = PLACES.every((p, i) => i === 0 || p.at > PLACES[i - 1].at);
    // the way counts up from the gate to the finish with no jump back and none ahead
    let [worst, last] = [0, -1];
    for (let s = sOf(-352); s < FINISH; s += 6) {
      const p = at(s, at(s).gap + 1.4);
      const w = wayAt(p.x, p.z);
      if (last >= 0) worst = Math.max(worst, Math.abs(w - last - 6));
      last = w;
    }
    check('the ride is as long as the real one: from the arch through the village, some 700 m of service road, then NH332 to the old temple at Thiruvandarkoil, the places in their order',
      metres > 4700 && metres < 5050 && onService > 550 && onService < 850 && order && PLACES[PLACES.length - 1].id === 'thiruvandarkoil' && worst < 3, `${km(TOTAL)} km, ${onService.toFixed(0)} m of it service road; ${PLACES.map((p) => `${p.id} at ${km(p.at)}`).join(', ')}; steps ${worst.toFixed(1)} off`);
  }

  {
    // the arrow on the sign: to the right out of the gate, to the right again at the junction, round to the left at the hairpin, and about when you are the wrong way round
    const dial = (way: number, yaw?: number, speed = 6) => {
      const run = startRun();
      const p = placeOnWay(way, { x: 0, z: 0 });
      const q = placeOnWay(way + 2, { x: 0, z: 0 });
      const me = way < 0 ? { x: -38.5, z: 188 } : p;
      stepRun(run, { ...me, yaw: yaw ?? Math.atan2(q.x - p.x, q.z - p.z), speed }, 1 / 60, []);
      return run.turn;
    };
    const round = Array.from({ length: Math.floor(TOTAL / 40) }, (_, i) => i * 40 + 5).filter((w) => Math.abs(wayAt(...((p) => [p.x, p.z] as const)(placeOnWay(w, { x: 0, z: 0 }))) - w) > 4);
    const said = { gate: dial(-1, 0), junction: dial(LEGS.village - 8), hairpin: dial(LEGS.service - 16), road: dial(LEGS.service + 900, undefined, 26), back: dial(LEGS.service + 900, ((p, q) => Math.atan2(p.x - q.x, p.z - q.z))(placeOnWay(LEGS.service + 900, { x: 0, z: 0 }), placeOnWay(LEGS.service + 902, { x: 0, z: 0 }))) };
    check('the arrow on the sign shows the way: right out of the gate, right at the junction, left onto the highway, straight on along it, and about face for whoever rides back',
      said.gate > 30 && said.gate < 110 && said.junction > 30 && said.junction < 120 && said.hairpin < -30 && Math.abs(said.road) <= 10 && Math.abs(said.back) > 160 && !round.length, `${JSON.stringify(said)}${round.length ? `; lost at ${round.slice(0, 4).join()}` : ''}`);
  }

  {
    // the way out: shut while there is no road behind it, open once there is, and never for anyone on foot (`feet`: "nobody can walk off the map")
    const faults: string[] = [];
    const line: P2[] = [[-37.6, 180], [-38, 184], [-38.4, 188], [-38.8, 192]];
    outside.ground = null;
    const met = (x: number, z: number) => mountGround().walls(x, z, 0.35, []);
    if (![184.5, 185, 185.6].every((z) => met(-38, z) > 0)) faults.push('open onto nothing');
    outside.ground = ground;
    for (const [x, z] of line) if (met(x, z)) faults.push(`shut at ${x}, ${z}`);
    // paved, level enough and with nothing in the way, all along
    const g = mountGround();
    let [steep, h] = [0, 0];
    const walk = (x: number, z: number, step: number) => {
      const y = g.height(x, z);
      if (!Number.isFinite(y) || !g.paved(x, z)) faults.push(`no road at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      if (!g.free(x, z, 0.5)) faults.push(`something stands on the road at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      if (step) steep = Math.max(steep, Math.abs(y - h) / step);
      h = y;
    };
    for (let s = sOf(-352); s < ENDS.to - 6; s += 3) for (const side of [1, -1]) for (const lane of [1.4, 4]) {
      const p = at(s, side * (at(s).gap + lane - 1.36));
      walk(p.x, p.z, 0);
    }
    for (let s = sOf(-352); s < ENDS.to; s += 2) {
      const p = at(s, at(s).gap + 1.4);
      walk(p.x, p.z, s === sOf(-352) ? 0 : 2);
    }
    for (const r of [VILLAGE, SERVICE]) for (let i = 1; i < r.path.length; i++) {
      const [a, b] = [r.path[i - 1], r.path[i]];
      const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (x < -46 && z > -350 && x > -330 && z < JUNCTION[1] + 20) walk(x, z, 0);
    }
    if (steep > 0.09) faults.push(`a climb of ${(steep * 100).toFixed(0)}%`);
    check('it really joins the campus: the way out is shut till the road is laid and open after, and from there on both carriageways, the village road and the service road are paved, free and climb no more than a road does',
      faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `steepest ${(steep * 100).toFixed(1)}%, up to ${Math.max(...Array.from({ length: 900 }, (_, i) => heightAt((i / 900) * ENDS.to))).toFixed(1)} high over the crossings`);
  }

  // ---- both sides of the road: over at every gap in the middle, along the far carriageway either way, and back
  {
    const faults: string[] = [];
    let crossed = 0;
    const g = mountGround();
    const drive = (tx: number, tz: number, near: number, cap: number): boolean => {
      const { me } = bikeLive;
      for (let k = 0; k < 60 * 14; k++) {
        if (Math.hypot(tx - me.x, tz - me.z) < near) return true;
        const want = Math.atan2(tx - me.x, tz - me.z);
        const e = Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw));
        const v = Math.hypot(me.vx, me.vz);
        const top = Math.max(4, cap - Math.abs(e) * 8);
        Object.assign(rideInput, { steer: Math.max(-1, Math.min(1, -e * 2.6)), gas: v < top ? 1 : 0, brake: v > top + 1.5 ? 1 : 0, boost: false });
        stepMount(1 / 60);
        if (!Number.isFinite(me.x)) return false;
      }
      return false;
    };
    for (const o of OPENINGS) {
      for (const side of [1, -1]) {
        const gap = at(o.s).gap;
        // up to the gap in the inner lane, over it, on along the other side the way one was going, and that way's end is on tar
        const start = at(o.s - side * 34, side * (gap + 1.4));
        const towards = at(o.s - side * 30, side * (gap + 1.4));
        Object.assign(bikeLive, { bike: 6, on: true, gliding: false });
        Object.assign(bikeLive.pose, { x: start.x, z: start.z, yaw: Math.atan2(towards.x - start.x, towards.z - start.z) });
        mountUp();
        const via: Array<[number, number, number, number]> = [
          [-side * 9, side * (gap + 1.2), 2.6, 9],
          [side * 1, 0, 2.4, 5],
          [side * 9, -side * (gap + 1.6), 3, 6],
          [side * 40, -side * (gap + 1.4), 4, 14],
        ];
        for (const [ds, d, near, cap] of via) {
          const p = at(o.s + ds, d);
          if (!g.free(p.x, p.z, 0.5) || !g.paved(p.x, p.z)) faults.push(`the gap at ${o.s.toFixed(0)} is shut at ${ds}, ${d.toFixed(1)}`);
          if (!drive(p.x, p.z, near, cap)) {
            faults.push(`not over at ${o.s.toFixed(0)} from side ${side}: stuck near ${bikeLive.me.x.toFixed(0)}, ${bikeLive.me.z.toFixed(0)}`);
            break;
          }
        }
        crossed++;
      }
    }
    // and nowhere else: between two gaps the divider holds
    for (let i = 1; i < OPENINGS.length; i++) {
      const p = at((OPENINGS[i - 1].s + OPENINGS[i].s) / 2, 0);
      if (!g.walls(p.x, p.z, 0.35, [])) faults.push(`no divider at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    }
    releaseRide();
    check('at every gap in the middle one can ride across, from either side, and on along the other carriageway; between the gaps the divider holds', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `${crossed} crossings at ${OPENINGS.length} gaps`);
  }

  // ---- upright: AUTO is there and only there, and the brake lets go of it
  {
    const css = readFileSync('src/index.css', 'utf8').replace(/\r\n/g, '\n');
    const pad = readFileSync('src/ui/ride/RideControls.tsx', 'utf8');
    const off = css.indexOf('.ride-pedal.ride-pedal-auto {\n  display: none;');
    const on = css.indexOf('  .mount-over .ride-pedal-auto {\n    display: grid;');
    check('the switch that holds the throttle shows on an upright phone only, and the brake lets go of it', off > 0 && on > off && css.lastIndexOf('@media', on) === css.lastIndexOf('@media (orientation: portrait)', on) && /on\.includes\('brake'\) && going\.current\) keepGoing\(false\)/.test(pad));
  }

  // ---- the headlight: narrow at the lamp, wide and further off ahead of it, whichever way the bike points
  {
    const layer = readFileSync('src/core/highway/HighwayLayer.tsx', 'utf8');
    const m = layer.match(/BEAM = \{ mid: ([\d.]+), long: ([\d.]+), wide: ([\d.]+) \}/);
    const call = layer.match(/putGlow\(glow, GLOW\.beam, me\.x \+ fx \* BEAM\.mid[^;]*;/)?.[0] ?? '';
    const [mid, long, wide] = (m ?? []).slice(1).map(Number);
    let worst = Infinity;
    for (const yaw of [0, 0.9, 2.4, -1.7]) {
      const glow = createGlow();
      putGlow(glow, GLOW.beam, Math.sin(yaw) * mid, 0, Math.cos(yaw) * mid, wide, long, yaw, 0, 1, 1, 1);
      const mat = new THREE.Matrix4();
      glow.mesh.getMatrixAt(0, mat);
      const ahead = (z: number) => { const v = new THREE.Vector3(0, 0, z).applyMatrix4(mat); return v.x * Math.sin(yaw) + v.z * Math.cos(yaw); };
      // the shader draws z -1 as the lamp's end
      worst = Math.min(worst, ahead(-1) > 0.2 && ahead(-1) < 2 ? ahead(1) - ahead(-1) : -1);
      glow.mesh.geometry.dispose();
    }
    const shader = readFileSync('src/core/highway/glow.ts', 'utf8');
    const drawn = /float t = vAt\.y \* 0\.5 \+ 0\.5;/.test(shader) && /pow\(1\.0 - t/.test(shader) && /0\.1 \+ 0\.9 \* t/.test(shader);
    check('the headlight shines ahead: its narrow, bright end at the lamp and its wide end down the road, whichever way the bike points', worst > 20 && drawn && !!call && !/me\.yaw \+ Math\.PI/.test(call), `${worst.toFixed(1)} units of road lit ahead`);
  }

  // ---- a whole ride, by a rider who only has the bars, the throttle and the brake
  {
    const targets: P2[] = [[-37.4, 181], [-38, 186], [-38.4, 191], ...VILLAGE.path.filter((p) => p[0] < -46 && p[0] > -331)];
    const from = offRoad(SERVICE, ...JUNCTION).at;
    SERVICE.path.forEach((p, i) => void (SERVICE.cum[i] > from + 6 && p[1] > -352 && targets.push(p)));
    const s0 = sOf(-366);
    for (const [ds, d] of [[-2, 12], [-3, 9], [6, 6]]) {
      const p = at(s0 + ds, d);
      targets.push([p.x, p.z]);
    }
    const faults: string[] = [];
    const said: string[] = [];
    let [most, bumped, close, sudden] = [0, 0, 0, Infinity];
    for (const [seed, traffic] of [[1, false], [2, true], [4, true]] as const) {
      const stand = standBike(6);
      Object.assign(bikeLive, { bike: 6, on: true, gliding: false });
      Object.assign(bikeLive.pose, { x: stand.x, z: stand.z, yaw: stand.yaw });
      mountUp();
      const { me } = bikeLive;
      const flow = createFlow(seed);
      const run = startRun();
      const here = newHere();
      const known = new Set<number>();
      let [i, t, off, stuck, lane, jump, laps] = [0, 0, 0, 0, 1, 0, 0];
      const places: string[] = [];
      while (!run.done && t < 420) {
        let [tx, tz] = [0, 0];
        if (i < targets.length) {
          [tx, tz] = targets[i];
          if (Math.hypot(tx - me.x, tz - me.z) < (i < 3 ? 1.6 : 4.5)) {
            i++;
            continue;
          }
        } else {
          hereAt(me.x, me.z, here);
          const room = (o: number) => Math.min(999, ...flow.goers.filter((g) => g.road === 'highway' && g.way === 1 && Math.abs(g.off - o) < 1.5).map((g) => g.s - here.hs).filter((d) => d > -5));
          const [a, b] = [room(1.36), room(-1.36)];
          if (lane === 1 && a < 30 && b > a + 8) lane = -1;
          else if (lane === -1 && (a > 45 || (b < 20 && a > b + 8))) lane = 1;
          const ahead = here.hs + 9 + me.speed * 0.5;
          const p = at(ahead, at(ahead).gap + 1.36 * lane);
          [tx, tz] = [p.x, p.z];
        }
        const want = Math.atan2(tx - me.x, tz - me.z);
        const e = Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw));
        const v = Math.hypot(me.vx, me.vz);
        const cap = i < targets.length ? Math.max(5, 15 - Math.abs(e) * 18) : 28;
        const held = i >= targets.length && flow.goers.some((g) => g.way === 1 && g.s > here.hs && g.s - here.hs < 4 + (v - g.v) * 1.1 && Math.abs(here.hd - here.gap - g.off) < 1.3);
        Object.assign(rideInput, { steer: Math.max(-1, Math.min(1, -e * 2.6)), gas: v < cap && !held ? 1 : 0, brake: v > cap + 2 || held ? 1 : 0, boost: i >= targets.length && !held && bikeLive.boost > 0.4 });
        const was = [me.x, me.z];
        stepMount(1 / 60);
        if (traffic) {
          stepFlow(flow, me, 'moto', false, 1 / 60, bikeLive.news);
          most = Math.max(most, flow.goers.length);
          for (const g of flow.goers) {
            if (![g.x, g.y, g.z, g.yaw, g.v].every(Number.isFinite)) faults.push('a vehicle that is nowhere');
            // nobody appears before your eyes
            if (!known.has(g.id)) {
              known.add(g.id);
              if (t > 1) sudden = Math.min(sudden, Math.hypot(g.x - me.x, g.z - me.z));
            }
          }
          if (Math.round(t * 60) % 10 === 0) for (const a of flow.goers) for (const b of flow.goers) if (a.id < b.id && a.road === b.road && a.way === b.way && Math.abs(a.s - b.s) < 3 && Math.abs(a.off - b.off) < 0.7) laps++;
        }
        stepRun(run, me, 1 / 60, bikeLive.news);
        for (const n of bikeLive.news.splice(0)) {
          if (n.kind === 'place') places.push(n.id);
          else if (n.kind === 'bump') bumped++;
          else if (n.kind === 'near') close++;
        }
        t += 1 / 60;
        jump = Math.max(jump, Math.hypot(me.x - was[0], me.z - was[1]));
        if (!mountGround().paved(me.x, me.z)) off += 1 / 60;
        stuck = Math.abs(me.speed) < 0.5 ? stuck + 1 / 60 : 0;
        if (stuck > 12 || !Number.isFinite(me.x)) {
          faults.push(`stuck at ${me.x.toFixed(0)}, ${me.z.toFixed(0)}`);
          break;
        }
      }
      if (!run.done) faults.push(`never there (${km(run.at)} km)`);
      else if (!run.fair) faults.push('a ride from the gate does not count');
      if (places.join() !== PLACES.slice(0, -1).map((p) => p.id).join()) faults.push(`says ${places.join()}`);
      if (off > 0.5) faults.push(`${off.toFixed(1)} s off the road`);
      if (jump > 0.8) faults.push(`a jump of ${jump.toFixed(1)}`);
      if (laps) faults.push(`${laps} times one vehicle inside another`);
      said.push(`${traffic ? 'with traffic' : 'empty'} ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
    }
    if (most < 10 || most > 17 || close < 2) faults.push(`${most} on the road, ${close} close passes`);
    if (sudden < 30) faults.push(`someone appears ${sudden.toFixed(0)} units off`);
    check('the whole way can be ridden, from the bike\'s stand inside the arch to Thiruvandarkoil, with no load, jump or wall between: each place said once, the clock stopped at the end, others on the road who never appear before your eyes or stand in one another',
      faults.length === 0, [...new Set(faults)].slice(0, 5).join('; ') || `${said.join(', ')}; up to ${most} on the road, the nearest comes in ${sudden.toFixed(0)} units off; ${close} close passes, ${bumped} bumps`);

    // a ride that began half way is no best (test links set one down there)
    const half = startRun();
    const p = at(FINISH - 40, at(FINISH - 40).gap + 1.4);
    const end = at(FINISH + 3, at(FINISH + 3).gap + 1.4);
    stepRun(half, { ...p, speed: 5 }, 30, []);
    stepRun(half, { ...end, speed: 5 }, 1, []);
    check('only a ride from the arch can be a best time', !!half.done && !half.done.newBest && half.fair === false);
  }

  {
    // what is drawn: piece by piece, and nothing growing on the road
    const faults: string[] = [];
    let [tris, most, plain] = [0, 0, 0];
    for (let k = 0; k < CHUNKS; k++) {
      const lean = roadChunk(k, false);
      plain += (lean.index ? lean.index.count : lean.attributes.position.count) / 3;
      lean.dispose();
      const g = roadChunk(k);
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (!(g.attributes.position.array as Float32Array).every(Number.isFinite)) faults.push(`piece ${k} is broken`);
      tris += n;
      most = Math.max(most, n);
      g.dispose();
    }
    const link = linkGeometry();
    if (!(link.attributes.position.array as Float32Array).every(Number.isFinite)) faults.push('the link is broken');
    link.dispose();
    if (most > 9000 || tris / CHUNKS > 4200) faults.push(`${(tris / CHUNKS).toFixed(0)} triangles a piece, up to ${most}`);
    if (plain > tris * 0.9) faults.push(`Fast is ${((plain / tris) * 100).toFixed(0)}% of Full`);
    for (const h of TOWN.houses) if (!clearOfRoads(h.x, h.z, 1)) faults.push(`a shop on a road at ${h.x.toFixed(0)}, ${h.z.toFixed(0)}`);
    // (a sign's post may stand on the very edge of the tar beside it, never where wheels go)
    const wheels = (p: { x: number; z: number; s: number }): boolean => {
      const { d } = along(p.x, p.z);
      return Math.abs(Math.abs(d) - at(p.s).gap) < ROAD.half || (onBeside(p.s, d - 0.75) && onBeside(p.s, d + 0.75)) || offRoad(SERVICE, p.x, p.z).off < ROAD.service - 0.45 || offRoad(VILLAGE, p.x, p.z).off < ROAD.village;
    };
    for (const p of POSTS) if (wheels(p)) faults.push(`a post on a road at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    // (those by the village road stand nearer to it, in the campus's own country, but past where a rider can get)
    for (const p of [...PLANTS.trees, ...PLANTS.palms]) if (p.lane ? offRoad(VILLAGE, p.x, p.z).off < 7.4 || roadGround().room(p.x, p.z) > -0.4 : !clearOfRoads(p.x, p.z, 0.9) || inCampus(p.x, p.z)) faults.push(`a tree on the road or in the campus at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    if (!LAMPS.length || LAMPS.some((s) => s < ENDS.from || s > ENDS.to)) faults.push('the lamps');
    check('what is drawn of it is whole and light, and no tree stands on a road', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `${CHUNKS} pieces of ${(tris / CHUNKS).toFixed(0)} triangles, at most ${most}, Fast ${((plain / tris) * 100).toFixed(0)}% of it; ${TOWN.houses.length} shops and houses, ${PLANTS.trees.length} trees, ${PLANTS.palms.length} palms, ${LAMPS.length} lamps`);
  }

  {
    // what the owner saw on his phone: no black bars behind the yellow railing, no bare sand between the slabs and the shops
    const faults: string[] = [];
    const paint = readFileSync('src/core/world/materials.ts', 'utf8');
    if (!/if \(kind == 1\) dark \*= 1\.0 - smoothstep/.test(paint)) faults.push('the barriers are striped to the top');
    if (!/vMapUv\.y < \$\{[^}]*RAILING[^}]*\}\) diffuseColor\.rgb = vec3/.test(readFileSync('src/core/highway/prints.ts', 'utf8'))) faults.push('the railing thins out into black');
    // from the slabs' edge to the footpath the ground is laid without a gap, on both sides, in the middle of a village
    const s = OPENINGS[1].s - 30;
    const g = roadChunk(Math.floor(s / CHUNK));
    const [p, uv, surf] = [g.attributes.position, g.attributes.uv, g.attributes.surf];
    for (const w of [1, -1]) {
      let [near, far, shoulder] = [Infinity, 0, Infinity];
      for (let i = 0; i < p.count; i++) {
        if (surf.getX(i) !== SURF.SLAB || Math.round(surf.getY(i)) !== 2) continue;
        const q = along(p.getX(i), p.getZ(i));
        if (q.d * w < 0 || Math.abs(q.s - s) > 25) continue;
        const off = Math.abs(q.d) - at(q.s).gap - ROAD.half;
        if (uv.getX(i) < 8) shoulder = Math.min(shoulder, off);
        else [near, far] = [Math.min(near, off), Math.max(far, Math.abs(q.d))];
      }
      if (!(shoulder < 0 && near < 2.7 && far > sideLimit(s, w) + 0.3)) faults.push(`side ${w}: from ${shoulder.toFixed(1)}, ${near.toFixed(1)} to ${far.toFixed(1)}`);
    }
    g.dispose();
    check('through a village a tar shoulder, grass and a paved strip fill the way from the slabs to the shops; the yellow railing and the barrier behind it have no black bars', faults.length === 0, faults.join('; '));
  }

  {
    // the other riders' helmets are drawn with the machines: they sit where the heads really are
    const pose: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false, ride: 1, rideCrank: 0, rideSteer: 0, rideKind: 'moto' };
    const [og, figure] = [createHeroRig(), createFigureRig()];
    poseHero(og, pose);
    poseFigure(figure, pose);
    const off = ([[og, HERO_BONE.head, HEAD_ON_MOTO.og], [figure, BONE.head, HEAD_ON_MOTO.figure]] as const).map(([rig, bone, want]) => {
      rig.mesh.updateMatrixWorld(true);
      const at3 = rig.bones[bone].getWorldPosition(new THREE.Vector3());
      return Math.hypot(at3.x, at3.y - want.y, at3.z - SEATS.moto.back - want.z);
    });
    og.dispose();
    figure.dispose();
    check('the others\' helmets sit on their heads', Math.max(...off) < 0.02, `${off.map((o) => (o * 100).toFixed(1)).join(' and ')} cm off`);
  }

  {
    // the page: the road is a file of its own, fetched near the gate; the campus's own code knows only whether it is there
    const faults: string[] = [];
    const app = readFileSync('src/App.tsx', 'utf8');
    const prepare = readFileSync('src/core/highway/prepare.ts', 'utf8');
    if (!prepare.includes("import('./HighwayLayer')") || /^import (?!type)/m.test(prepare)) faults.push('not loaded by itself');
    // walking past the scooter by the Main Gate must not lay five kilometres of road (it stopped a phone for half a second)
    if (/\[bikeHere\]/.test(app) && /loadHighway[\s\S]{0,40}\n  \}, \[bikeHere\]/.test(app)) faults.push('laid for whoever only walks past a scooter');
    for (const f of all('src').filter((q) => !q.includes('/highway/'))) for (const [line, from] of readFileSync(f, 'utf8').matchAll(/^import .*from '[^']*\/highway\/(\w+)';/gm)) if (from !== 'outside' && from !== 'prepare' && !line.startsWith('import type')) faults.push(`${f} pulls in ${from}`);
    // only on the motorbike is a helmet worn, and always there
    const kinds: MountId[] = ['cycle', 'scooter', 'auto', 'moto'];
    if (!/helmetOn\.set\(ownKind\(\) === 'moto'\)/.test(app) || kinds.length !== 4) faults.push('the helmet');
    // the map data: OpenStreetMap's, under its own licence, kept by itself
    const osm = JSON.parse(readFileSync('src/core/data/osm/highway-roads.json', 'utf8')) as { attribution: string; licence: string };
    if (!/OpenStreetMap/.test(osm.attribution) || !/ODbL/.test(osm.licence)) faults.push('the map data does not say whose it is');
    for (const [name, c] of Object.entries(COPY)) {
      const h = c.ride.highway;
      const words = [h.plate.title, h.plate.line, h.walk.title, h.walk.body, h.slip, h.home, h.sure, h.chain(3), h.best('3:12'), h.km(1500), h.card.line('3:12'), h.card.newBest, h.card.near(1), h.card.near(4), h.card.top(110), h.card.on, ...PLACES.flatMap((p) => [h.places[p.id], h.reached[p.id]]), c.hud.spots['ride-moto'], c.hud.spots['ride-home']];
      if (words.some((w) => !w?.trim() || w.length > 125)) faults.push(`${name}: a word is missing or too long`);
      if (h.sure.length > 22 || h.home.length > 20) faults.push(`${name}: the way home does not fit its button`);
    }
    const [a, b] = Object.values(COPY).map((c) => c.ride.highway);
    if (a.walk.body === b.walk.body || a.sure === b.sure) faults.push('one voice for both');
    check('the road is fetched by itself and the campus carries none of it; a helmet on every motorbike ride; OpenStreetMap credited with its data; every word of it in both voices', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; '));
  }

  releaseRide();
  Object.assign(bikeLive, { on: false, gliding: false, bike: -1, boost: 1, boosting: false, inside: false });
  bikeLive.news.length = 0;
  outside.ground = before;
}
