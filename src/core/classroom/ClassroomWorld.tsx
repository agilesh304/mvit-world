import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { ActivitySceneProps } from '../activities/types';
import { useStore } from '../activities/store';
import { cameraShot } from '../controller/cameraShot';
import { sfx } from '../audio/sfx';
import { createClassroomScene } from './classroomScene';
import { SKIN } from './buildClassroom';
import { BACK_ROW, BENCH, BOARD_SCREEN, CLASS_ORIGIN, DIGITAL_BOARD, deskZ, inRoom, seatZ, toWorld } from './classroomLayout';
import { classDuel, classKnock, classPose, classReady, classSettled, classThrower, classView, type ClassOptions } from './classroomState';
import { classShot, knockoutShot, throwerShot } from './framing';
import { DodgeLayer } from './DodgeLayer';

/** `?dodge=bot`: the perfect bot plays Last Bench Dodge (shots and demos) */
const DODGE_BOT = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('dodge') === 'bot';

/** Tap targets in the door's view: never drawn (their material is off), only hit */
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
/** Behind everything while the room is up: the building's dark, never the page's pale sky */
const INDOOR_CLEAR = new THREE.Color(SKIN);
/** A glide counts as arrived (the Concept card may fade in) this close to its shot: metres, and radians of turn */
export const SETTLED = { metres: 0.08, radians: 0.035 } as const;
/** Frames drawn from inside the walls before the curtain may open */
const READY_FRAMES = 3;

const _local = new THREE.Vector3();
const _origin = new THREE.Vector3(...CLASS_ORIGIN);

/**
 * The classroom, mounted inside the Canvas while its session runs (loaded on demand: React.lazy in classroom.tsx). The campus sleeps with
 * nothing kept (`hibernate: 'indoor'`) and the player waits at the Main Block's doors (`immersive`): this borrows the camera. The first
 * framing is snapped (behind the curtain), every later one glides: door to board, door to bench, a lean at the bench. Leaving cuts back.
 */
export default function ClassroomWorld({ session }: ActivitySceneProps) {
  const { highDetail = true, touch = false, shirt = '#2d6a9f', lanyard = false } = (session.memory.options ?? {}) as Partial<ClassOptions>;
  const scene = useMemo(() => createClassroomScene({ highDetail }), [highDetail]);
  const size = useThree((s) => s.size);
  const three = useThree((s) => s.scene);
  const view = useStore(classView);
  const pose = useStore(classPose);
  const knock = useStore(classKnock);
  const thrower = useStore(classThrower);
  const inDuel = !!(session.memory.options as Partial<ClassOptions> | undefined)?.duel;
  const wasThrower = useRef(thrower);
  const wasKnock = useRef(knock);
  const frames = useRef(0);
  const target = useRef<{ position: THREE.Vector3; quaternion: THREE.Quaternion } | null>(null);

  // the building's dark behind the room (R3F's canvas is see-through: without this the page's colour shows past any gap)
  useEffect(() => {
    const was = three.background;
    three.background = INDOOR_CLEAR;
    return () => void (three.background = was);
  }, [three]);

  useEffect(
    () => () => {
      classReady.set(false);
      classSettled.set(false);
      frames.current = 0;
      cameraShot.cutOut = true;
      cameraShot.current = null;
      // (the view is left as it is: App sets it on every way in, and React's development double run must not undo `?class=`)
      classPose.set('up');
      scene.dispose();
    },
    [scene]
  );

  // the camera for this view, pose and screen; a phone turning round re-frames at once. Until the curtain may open every shot is a cut
  // (`cut` + `snap`): the lens never glides in from the campus, whatever order React runs this in (StrictMode runs it twice in dev)
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    // the knockout's slow tumble from the aisle, else the view's own shot
    // a duel's thrower: from the lecturer's side, down the room at the rival on the back bench
    const shot = knock && view === 'bench' ? knockoutShot(aspect, touch) : thrower && view === 'bench' ? throwerShot(aspect, touch) : classShot(view, aspect, touch, pose, inDuel);
    // the roles swapping cut from one end of the room to the other (never a glide through the lecturer)
    // and the thrower's lens cuts to the knockout too (from the far end of the room a glide would miss the fall)
    const swapped = wasThrower.current !== thrower || (wasKnock.current !== knock && wasThrower.current && thrower);
    wasThrower.current = thrower;
    wasKnock.current = knock;
    const behind = !classReady.get() || swapped;
    const position = new THREE.Vector3(...toWorld(shot.position.toArray() as [number, number, number]));
    cameraShot.current = { position, quaternion: shot.quaternion.clone(), fov: shot.fov, showsPlayer: false, cut: behind, snap: behind };
    target.current = { position, quaternion: shot.quaternion.clone() };
    classSettled.set(behind);
  }, [view, pose, knock, thrower, inDuel, size.width, size.height, touch]);

  useFrame(({ camera }) => {
    const local = _local.copy(camera.position).sub(_origin);
    const inside = inRoom([local.x, local.y, local.z], 0.05);
    // ready once the room has been drawn a few times from inside its walls: only then may the curtain open
    if (!classReady.get()) {
      frames.current = inside ? frames.current + 1 : 0;
      if (frames.current >= READY_FRAMES) classReady.set(true);
    }
    // the glide has (nearly) arrived: the overlay's cards wait for this, so nothing floats across the room mid-glide
    const t = target.current;
    if (t && !classSettled.get() && camera.position.distanceTo(t.position) < SETTLED.metres && camera.quaternion.angleTo(t.quaternion) < SETTLED.radians)
      classSettled.set(true);
  });

  const pick = (to: 'board' | 'bench') => (e: ThreeEvent<PointerEvent>) => {
    if (classView.get() !== 'door' || classDuel(session.memory)) return;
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
      <DodgeLayer geometry={scene.geometry} memory={session.memory as { dodge?: null }} shirt={shirt} lanyard={lanyard} bot={DODGE_BOT} duel={classDuel(session.memory)} />
      <mesh
        position={toWorld([BOARD_SCREEN[0], BOARD_SCREEN[1], BOARD_SCREEN[2] + 0.05])}
        material={hitMaterial}
        onPointerDown={pick('board')}
        onPointerOver={hover(true)}
        onPointerOut={hover(false)}
      >
        <boxGeometry args={[DIGITAL_BOARD.w + 0.2, DIGITAL_BOARD.h + 0.2, 0.2]} />
      </mesh>
      <mesh position={benchAt} material={hitMaterial} onPointerDown={pick('bench')} onPointerOver={hover(true)} onPointerOut={hover(false)}>
        <boxGeometry args={[BENCH.width + 0.2, 1.1, 1.3]} />
      </mesh>
    </group>
  );
}
