import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useEcctrlStore } from 'bvhecctrl';
import { sfx } from '../audio/sfx';
import { livePlayer } from '../controller/livePlayer';
import { COPY } from '../copy/dictionary';
import { selfieHidesOverlays } from '../selfie/selfie';
import { createPlayableMesh } from '../world/playableMesh';
import { ARREARS, ARREARS_ID, SHREDDER, SLIP_SETS, advanceArrears, arrearsTarget, newArrears, type ArrearsRun } from './arrears';
import { MAX_FRAME, pickRoute } from './mission';
import type { ActivityPlugin, ActivitySceneProps, ActivitySession } from './types';

const PUBLISH_SECONDS = 0.1;
const MARK = { slip: { ring: 1, colour: '#ff5fb0' }, shredder: { ring: 1.2, colour: '#2fc27a' } } as const;
const [G, L] = [COPY.general.arrears, COPY.local.arrears];

const _ray = new THREE.Raycaster();
const _from = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);

/** The run of a session, kept in its memory: App hands it PT Sir's catches */
export const arrearsOf = (session: ActivitySession): ArrearsRun => (session.memory.run ??= newArrears(pickRoute(ARREARS_ID, SLIP_SETS.length))) as ArrearsRun;

/**
 * Arrear Clearance on campus (arrears.ts): the slips and the shredder are marked by the campus's own rings (world/playableMesh.ts, one draw
 * call), which step aside while an activity runs, so this costs none of its own
 */
const ArrearsScene: React.FC<ActivitySceneProps> = ({ session, paused, playerPosRef, say, onFinish }) => {
  const rings = useMemo(() => createPlayableMesh(ARREARS.slips + 1), []);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const run = arrearsOf(session);
  const laid = useRef('');
  const sincePublish = useRef(PUBLISH_SECONDS);
  const ground = useRef<number[]>([]);
  useEffect(() => () => rings.dispose(), [rings]);

  useFrame(({ camera, clock }, delta) => {
    const player = playerPosRef.current;
    if (!paused) {
      const news = advanceArrears(run, Math.min(MAX_FRAME, delta), player);
      if (news?.type === 'slip') {
        const { id } = run.slips[news.i];
        const all = run.phase === 'shred';
        sfx.slipFound(run.held.length);
        sfx.buzz(20);
        say({ general: G.found(run.held.length, ARREARS.slips), local: L.found(run.held.length, ARREARS.slips) }, all ? { general: G.all, local: L.all } : { general: G.slips[id].line, local: L.slips[id].line });
        sincePublish.current = PUBLISH_SECONDS;
      } else if (news?.type === 'won') {
        sfx.shred();
        onFinish({ outcome: 'won', seconds: Math.round(run.elapsed * 10) / 10 });
        return;
      } else if (news?.type === 'lost') {
        onFinish({ outcome: 'lost', reason: run.reason ?? 'time' });
        return;
      }
    }
    // the marks, moved only when a slip is taken or put back
    const key = `${run.phase}|${run.held.join()}`;
    if (laid.current !== key) {
      const colliders = useEcctrlStore.getState().colliderMeshesArray;
      if (colliders.length) {
        laid.current = key;
        run.slips.forEach((s, i) => {
          _ray.set(_from.set(s.x, 2.2, s.z), _down);
          _ray.far = 4;
          ground.current[i] ??= _ray.intersectObjects(colliders, false)[0]?.point.y ?? 0.06;
          rings.place(i, { ...MARK.slip, x: s.x, z: s.z }, run.held.includes(i) ? -500 : ground.current[i]);
        });
        rings.place(ARREARS.slips, { ...MARK.shredder, x: SHREDDER.x, z: SHREDDER.z }, run.phase === 'shred' ? SHREDDER.y : -500);
      }
    }
    rings.mesh.visible = laid.current !== '' && !selfieHidesOverlays();
    rings.uniforms.uTime.value = still ? 0.6 : clock.elapsedTime % 3600;
    rings.uniforms.uPlayer.value.set(livePlayer.x, livePlayer.y, livePlayer.z);
    rings.uniforms.uEye.value.copy(camera.position);

    sincePublish.current += delta;
    if (sincePublish.current < PUBLISH_SECONDS) return;
    sincePublish.current = 0;
    const target = arrearsTarget(run, player);
    session.status.set({
      objective: run.phase === 'shred' ? { general: G.shredIt, local: L.shredIt } : { general: G.hunt, local: L.hunt },
      done: run.held.length,
      total: ARREARS.slips,
      secondsLeft: Math.max(0, ARREARS.seconds - run.elapsed),
      target: target && { x: target.x, z: target.z },
    });
  });

  return <primitive object={rings.mesh} visible={false} />;
};

/** On the Campus Board and at the reception while New Year is on (registry.ts `boardActivities`) */
export const arrearRun: ActivityPlugin = {
  id: ARREARS_ID,
  kind: 'errand',
  status: 'open',
  title: { general: G.title, local: L.title },
  pitch: { general: G.pitch, local: L.pitch },
  reward: { coins: 20, paidPerDay: 1 },
  timeLimit: ARREARS.seconds,
  Scene: ArrearsScene,
};
