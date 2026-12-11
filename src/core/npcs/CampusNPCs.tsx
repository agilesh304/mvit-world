import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { createAvatarMesh, createBlobMesh, setAvatarLook, setAvatarStride, setAvatarWave } from '../characters/avatarMesh';
import { useCopy } from '../copy/VibeContext';
import { Greeter, isGreeted } from './greeter';
import { CHALLENGER_ID, MOCK_NPC_ROSTER, npcInView, npcPose, type CampusNPC, type NpcPose } from './mockRoster';

interface CampusNPCsProps {
  /** The student named on the "Talk to ..." button. The button already says who it is, so they get no name plate on top of it */
  talkNpcId: string | null;
  selectedNpcId: string | null;
  isTouchDevice?: boolean;
  onSelectNpc: (npc: CampusNPC) => void;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  /** `invite`: the friend at the pen fight bench waves and calls. `quiet`: waves without the bubble. `away`: the rival has taken their place */
  challenger: 'invite' | 'quiet' | 'idle' | 'away';
  /** Mutable array updated every frame with each NPC's live [x, z] for proximity checks */
  livePositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
}

const CALLER = MOCK_NPC_ROSTER.find((n) => n.id === CHALLENGER_ID);

const _dummy = new THREE.Object3D();
const _frustum = new THREE.Frustum();
const _viewProjection = new THREE.Matrix4();
const _pose: NpcPose = { x: 0, z: 0, yaw: 0, stride: 0, phase: 0 };

export const CampusNPCs: React.FC<CampusNPCsProps> = ({
  talkNpcId,
  selectedNpcId,
  isTouchDevice = false,
  onSelectNpc,
  livePositionsRef,
  playerPosRef,
  challenger,
}) => {
  const copy = useCopy();
  const calm = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const greeter = useMemo(() => new Greeter(), []);
  /** The player is near enough to be called over. Looked up a few times a second */
  const [greeted, setGreeted] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const plateRef = useRef<THREE.Group>(null);

  /** instance slot -> roster index */
  const slots = useMemo(() => MOCK_NPC_ROSTER.map((_, i) => i), []);
  const { bodies, blobs } = useMemo(() => {
    const mesh = createAvatarMesh(MOCK_NPC_ROSTER.map((n) => n.look));
    const shadow = createBlobMesh(MOCK_NPC_ROSTER.length);
    // Instances move every frame: one campus-sized sphere instead of recomputing bounds for culling and raycasts
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(4, 1, -44), 130);
    shadow.frustumCulled = false;
    return { bodies: mesh, blobs: shadow };
  }, []);

  useEffect(() => {
    livePositionsRef.current = MOCK_NPC_ROSTER.map((npc) => ({ npc, x: npc.homeAnchor[0], z: npc.homeAnchor[2] }));
  }, [livePositionsRef]);

  useEffect(
    () => () => {
      bodies.dispose();
      blobs.dispose();
      blobs.geometry.dispose();
      (blobs.material as THREE.Material).dispose();
    },
    [bodies, blobs]
  );

  useFrame(({ clock, camera }, delta) => {
    const t = clock.getElapsedTime();
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const player = playerPosRef.current;
    greeter.update(delta, challenger === 'invite' || challenger === 'quiet' ? player : null, calm);
    const near = isGreeted(player.x, player.z);
    if (near !== greeted) setGreeted(near);
    let slot = 0; // only students in the picture occupy instance slots, so the others cost nothing
    MOCK_NPC_ROSTER.forEach((npc, i) => {
      npcPose(npc, t, _pose);
      const calling = npc.id === CHALLENGER_ID;
      if (calling) _pose.yaw = greeter.yaw;
      const live = livePositionsRef.current[i];
      if (live) {
        live.x = _pose.x;
        live.z = _pose.z;
      }
      if (calling && challenger === 'away') return;
      if (!npcInView(npc, _pose.x, _pose.z, camera.position, _frustum)) return;
      if (slots[slot] !== i) {
        slots[slot] = i;
        setAvatarLook(bodies, slot, npc.look, i * 1.7);
      }
      _dummy.position.set(_pose.x, npc.homeAnchor[1] + 0.06, _pose.z);
      _dummy.rotation.set(0, _pose.yaw, 0);
      _dummy.updateMatrix();
      bodies.setMatrixAt(slot, _dummy.matrix);
      setAvatarStride(bodies, slot, _pose.phase, _pose.stride);
      setAvatarWave(bodies, slot, calling ? greeter.wave : 0);
      _dummy.position.y = npc.homeAnchor[1] + 0.085;
      _dummy.updateMatrix();
      blobs.setMatrixAt(slot, _dummy.matrix);
      slot++;
    });
    bodies.count = slot;
    blobs.count = slot;
    bodies.instanceMatrix.needsUpdate = true;
    blobs.instanceMatrix.needsUpdate = true;

    const plate = plateRef.current;
    if (plate && highlighted) {
      const live = livePositionsRef.current[highlighted.index];
      if (live) plate.position.set(live.x, highlighted.npc.homeAnchor[1] + 1.85, live.z);
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const npc = typeof e.instanceId === 'number' ? MOCK_NPC_ROSTER[slots[e.instanceId]] : undefined;
    if (npc) onSelectNpc(npc);
  };
  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId !== 'number' || e.pointerType === 'touch') return; // a finger never hovers, and would leave the plate behind
    setHoveredIdx(slots[e.instanceId]);
    document.body.style.cursor = 'pointer';
  };
  const handlePointerOut = () => {
    setHoveredIdx(null);
    document.body.style.cursor = 'auto';
  };

  // A name plate for the student under the pointer
  const highlighted = useMemo(() => {
    if (hoveredIdx === null || selectedNpcId !== null || MOCK_NPC_ROSTER[hoveredIdx].id === talkNpcId) return null;
    return { npc: MOCK_NPC_ROSTER[hoveredIdx], index: hoveredIdx };
  }, [hoveredIdx, talkNpcId, selectedNpcId]);

  const compact = isTouchDevice || (typeof window !== 'undefined' && window.innerWidth < 640);

  return (
    <group>
      <primitive object={bodies} onClick={handleClick} onPointerOver={handlePointerOver} onPointerOut={handlePointerOut} />
      <primitive object={blobs} />

      {CALLER && challenger === 'invite' && greeted && (
        <group position={[CALLER.homeAnchor[0], CALLER.homeAnchor[1] + 2.0, CALLER.homeAnchor[2]]}>
          <Html center zIndexRange={[8, 0]}>
            <button type="button" data-ui-control="true" onClick={() => onSelectNpc(CALLER)} className="call-bubble pointer-events-auto">
              {copy.penFight.invite}
            </button>
          </Html>
        </group>
      )}

      {highlighted && (
        <group ref={plateRef} position={[highlighted.npc.homeAnchor[0], highlighted.npc.homeAnchor[1] + 1.85, highlighted.npc.homeAnchor[2]]}>
          <Html center distanceFactor={compact ? undefined : 11} zIndexRange={[10, 0]}>
            <button
              type="button"
              data-ui-control="true"
              onClick={() => onSelectNpc(highlighted.npc)}
              className="name-plate pointer-events-auto"
            >
              <span className="name-plate-dot" style={{ backgroundColor: highlighted.npc.look.shirt }} />
              <span className="font-semibold">{highlighted.npc.name.split(' ')[0]}</span>
              <span className="opacity-65">{highlighted.npc.dept}</span>
            </button>
          </Html>
        </group>
      )}
    </group>
  );
};
