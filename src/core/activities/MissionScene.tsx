import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { advanceRun, newRun, pickRoute, type MissionRun, type MissionSpec, type MissionStep } from './mission';
import type { ActivityPlugin, ActivitySceneProps } from './types';
import { selfieHidesOverlays } from '../selfie/selfie';

const BEACON_HEIGHT = 16;
const PUBLISH_SECONDS = 0.1;
/** An errand costs this much freshness for every stretch on your feet */
const TIRE = { every: 10, by: 1.5 };

/** Column of light that fades towards the top, with a ring at its foot: one draw call, about 80 triangles */
export function createBeacon(): THREE.Mesh {
  const SEG = 12;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color('#f0c51c');
  const strip = (r0: number, y0: number, a0: number, r1: number, y1: number, a1: number) => {
    const base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const t = (i / SEG) * Math.PI * 2;
      pos.push(Math.cos(t) * r0, y0, Math.sin(t) * r0, Math.cos(t) * r1, y1, Math.sin(t) * r1);
      col.push(c.r, c.g, c.b, a0, c.r, c.g, c.b, a1);
      if (i < SEG) idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2, base + i * 2 + 3, base + i * 2 + 2);
    }
  };
  strip(0.5, 0.1, 0.5, 0.5, BEACON_HEIGHT, 0);
  strip(0.7, 0.14, 0, 1.15, 0.14, 0.85);
  strip(1.15, 0.14, 0.85, 1.3, 0.14, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'activity-beacon';
  mesh.renderOrder = 8;
  return mesh;
}

/** Runs any MissionSpec: beacon on the next target, clock, hand-overs and the result */
const MissionScene: React.FC<ActivitySceneProps & { spec: MissionSpec; onStep?: (step: MissionStep) => void }> = ({ spec, onStep, session, paused, playerPosRef, liveNpcPositionsRef, say, tire, onFinish }) => {
  const beacon = useMemo(createBeacon, []);
  const run = (session.memory.run ??= newRun()) as MissionRun;
  const sincePublish = useRef(PUBLISH_SECONDS); // the first frame already tells the HUD where to go

  useEffect(
    () => () => {
      beacon.geometry.dispose();
      (beacon.material as THREE.Material).dispose();
    },
    [beacon]
  );

  useFrame(({ clock }, delta) => {
    if (run.phase !== 'running') {
      beacon.visible = false;
      return;
    }
    const locate = () => {
      const t = spec.steps[run.step]?.target;
      if (!t) return null;
      if ('at' in t) return { x: t.at[0], z: t.at[1], y: 0 };
      const live = liveNpcPositionsRef.current.find((l) => l.npc.id === t.npcId);
      return live ? { x: live.x, z: live.z, y: live.npc.homeAnchor[1] } : null;
    };
    let target = locate();
    if (!paused) {
      const before = run.elapsed;
      const arrived = advanceRun(spec, run, delta, playerPosRef.current, target);
      if (Math.floor(run.elapsed / TIRE.every) > Math.floor(before / TIRE.every)) tire(TIRE.by);
      if (arrived) {
        if (arrived.arrived) say(arrived.arrived.title, arrived.arrived.body);
        onStep?.(arrived);
        target = locate();
        sincePublish.current = PUBLISH_SECONDS;
      }
    }
    // Something to find shows no beacon and no arrow
    if (spec.steps[run.step]?.hidden) target = null;
    beacon.visible = target !== null && !selfieHidesOverlays();
    if (target) {
      const wide = 1 + Math.sin(clock.elapsedTime * 3) * 0.07;
      beacon.position.set(target.x, target.y, target.z);
      beacon.scale.set(wide, 1, wide);
    }
    sincePublish.current += delta;
    if (sincePublish.current >= PUBLISH_SECONDS) {
      sincePublish.current = 0;
      session.status.set({
        objective: spec.steps[Math.min(run.step, spec.steps.length - 1)].objective,
        done: run.step,
        total: spec.steps.length,
        secondsLeft: Math.max(0, spec.seconds - run.elapsed),
        target: target && { x: target.x, z: target.z },
      });
    }
    const phase = run.phase as MissionRun['phase']; // advanceRun may have just changed it
    if (phase === 'won') onFinish({ outcome: 'won', seconds: Math.round(run.elapsed * 10) / 10 });
    else if (phase === 'lost') onFinish({ outcome: 'lost', reason: run.reason ?? 'time' });
  });

  return <primitive object={beacon} visible={false} />;
};

/** The route a session plays: picked once at its start, kept in its memory so that a remount (Android tab resume) keeps it too */
export function routeOf(session: { plugin: { id: string }; memory: Record<string, unknown> }, count: number): number {
  if (typeof session.memory.route !== 'number') session.memory.route = pickRoute(session.plugin.id, count);
  return session.memory.route as number;
}

/**
 * A whole errand from data: give it steps and a time limit, get a plugin for the registry. Several specs are routes: each run plays one,
 * never the same one twice in a row. `onStep` hears every step that is done
 */
export function createMission(
  def: Omit<ActivityPlugin, 'kind' | 'status' | 'Scene' | 'timeLimit'> & { spec: MissionSpec | readonly MissionSpec[]; onStep?: (step: MissionStep) => void }
): ActivityPlugin {
  const { spec, onStep, ...plugin } = def;
  const routes = Array.isArray(spec) ? spec : [spec as MissionSpec];
  const longest = Math.max(...routes.map((r) => r.seconds));
  return {
    ...plugin,
    kind: 'errand',
    status: 'open',
    timeLimit: longest,
    Scene: (props) => <MissionScene {...props} spec={routes[routeOf(props.session, routes.length)]} onStep={onStep} />,
  };
}
