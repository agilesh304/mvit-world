import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { ActivitySceneProps } from '../activities/types';
import { useStore } from '../activities/store';
import { cameraShot } from '../controller/cameraShot';
import { sfx } from '../audio/sfx';
import { createClassroomScene } from './classroomScene';
import { BACK_ROW, BENCH, BOARD_SCREEN, DIGITAL_BOARD, deskZ, seatZ, toWorld } from './classroomLayout';
import { classPose, classReady, classView, type ClassOptions } from './classroomState';
import { classShot } from './framing';

/** Tap targets in the door's view: never drawn (their material is off), only hit */
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });

/**
 * The classroom, mounted inside the Canvas while its session runs (loaded on demand: React.lazy in classroom.tsx). The campus sleeps with
 * nothing kept (`hibernate: 'indoor'`) and the player waits at the Main Block's doors (`immersive`): this borrows the camera. The first
 * framing is snapped (behind the curtain), every later one glides: door to board, door to bench, a lean at the bench. Leaving cuts back.
 */
export default function ClassroomWorld({ session }: ActivitySceneProps) {
  const { highDetail = true, touch = false } = (session.memory.options ?? {}) as Partial<ClassOptions>;
  const scene = useMemo(() => createClassroomScene({ highDetail }), [highDetail]);
  const size = useThree((s) => s.size);
  const view = useStore(classView);
  const pose = useStore(classPose);
  const first = useRef(true);
  const frames = useRef(0);

  useEffect(
    () => () => {
      classReady.set(false);
      cameraShot.cutOut = true;
      cameraShot.current = null;
      classView.set('door');
      classPose.set('up');
      scene.dispose();
    },
    [scene]
  );

  // the camera for this view, pose and screen; a phone turning round re-frames at once
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const shot = classShot(view, aspect, touch, pose);
    cameraShot.current = {
      position: new THREE.Vector3(...toWorld(shot.position.toArray() as [number, number, number])),
      quaternion: shot.quaternion.clone(),
      fov: shot.fov,
      showsPlayer: false,
      snap: first.current,
    };
    first.current = false;
  }, [view, pose, size.width, size.height, touch]);

  // ready once the room has been drawn from the camera a couple of times: the curtain may open
  useFrame(() => {
    if (frames.current < 3 && ++frames.current === 3) classReady.set(true);
  });

  const pick = (to: 'board' | 'bench') => (e: ThreeEvent<PointerEvent>) => {
    if (classView.get() !== 'door') return;
    e.stopPropagation();
    sfx.unlock();
    sfx.tagged();
    classView.set(to);
  };
  const hover = (on: boolean) => () => {
    document.body.style.cursor = on && classView.get() === 'door' ? 'pointer' : '';
  };
  useEffect(() => () => void (document.body.style.cursor = ''), []);

  const benchAt = toWorld([BENCH.columns[1], 0.5, (deskZ(BACK_ROW) + seatZ(BACK_ROW)) / 2]);
  return (
    <group>
      <primitive object={scene.group} />
      <mesh
        position={toWorld([BOARD_SCREEN[0] - 0.05, BOARD_SCREEN[1], BOARD_SCREEN[2]])}
        material={hitMaterial}
        onPointerDown={pick('board')}
        onPointerOver={hover(true)}
        onPointerOut={hover(false)}
      >
        <boxGeometry args={[0.2, DIGITAL_BOARD.h + 0.2, DIGITAL_BOARD.w + 0.2]} />
      </mesh>
      <mesh position={benchAt} material={hitMaterial} onPointerDown={pick('bench')} onPointerOver={hover(true)} onPointerOut={hover(false)}>
        <boxGeometry args={[BENCH.width + 0.2, 1.1, 1.3]} />
      </mesh>
    </group>
  );
}
