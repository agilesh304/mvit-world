import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { buildAvatarPartGeometries } from '../characters/AvatarKit';
import { MOCK_NPC_ROSTER, type CampusNPC } from './mockRoster';

interface CampusNPCsProps {
  nearestNpcId: string | null;
  selectedNpcId: string | null;
  isTouchDevice?: boolean;
  onSelectNpc: (npc: CampusNPC) => void;
  /** Mutable array updated every frame with each NPC's live [x, y, z] for proximity checks */
  livePositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export const CampusNPCs: React.FC<CampusNPCsProps> = ({
  nearestNpcId,
  selectedNpcId,
  isTouchDevice = false,
  onSelectNpc,
  livePositionsRef,
}) => {
  const count = MOCK_NPC_ROSTER.length;
  const torsoRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const armsRef = useRef<THREE.InstancedMesh>(null);
  const legsRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Shared articulated geometries from AvatarKit (5 draw calls total for all 12 NPCs)
  const avatarParts = useMemo(
    () => buildAvatarPartGeometries('#ffffff', 'crop', true, '#edc29f', '#231d1a', '#2c3442'),
    []
  );

  // Initialize per-instance colors once + expand bounding sphere for reliable raycasting
  useLayoutEffect(() => {
    const campusBoundsSphere = new THREE.Sphere(new THREE.Vector3(0, 1, -20), 120);
    if (legsRef.current) legsRef.current.boundingSphere = campusBoundsSphere.clone();
    if (armsRef.current) armsRef.current.boundingSphere = campusBoundsSphere.clone();
    if (torsoRef.current) torsoRef.current.boundingSphere = campusBoundsSphere.clone();
    if (headRef.current) headRef.current.boundingSphere = campusBoundsSphere.clone();

    MOCK_NPC_ROSTER.forEach((npc, i) => {
      _color.set(npc.shirtColor);
      torsoRef.current?.setColorAt(i, _color);
      armsRef.current?.setColorAt(i * 2, _color);
      armsRef.current?.setColorAt(i * 2 + 1, _color);
    });
    if (torsoRef.current?.instanceColor) torsoRef.current.instanceColor.needsUpdate = true;
    if (armsRef.current?.instanceColor) armsRef.current.instanceColor.needsUpdate = true;

    livePositionsRef.current = MOCK_NPC_ROSTER.map((npc) => ({
      npc,
      x: npc.homeAnchor[0],
      z: npc.homeAnchor[2],
    }));
  }, [livePositionsRef]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      const npc = MOCK_NPC_ROSTER[i];
      const isRoam = npc.roamRadius > 0.05;
      const ang = t * npc.roamSpeed + npc.phase;
      const x = npc.homeAnchor[0] + Math.cos(ang) * npc.roamRadius;
      const z = npc.homeAnchor[2] + Math.sin(ang * 0.85) * npc.roamRadius;
      const stride = isRoam ? Math.sin(t * 5.2 + npc.phase) * 0.42 : 0;
      const bob = isRoam
        ? Math.abs(Math.sin(t * 5.2 + npc.phase)) * 0.04
        : Math.sin(t * 2.0 + npc.phase) * 0.012;
      const yaw = isRoam ? Math.atan2(-Math.sin(ang), Math.cos(ang * 0.85)) : npc.phase;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);

      if (livePositionsRef.current[i]) {
        livePositionsRef.current[i].x = x;
        livePositionsRef.current[i].z = z;
      }

      // Torso + Collar + Backpack
      _dummy.position.set(x, 0.48 + bob, z);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      torsoRef.current?.setMatrixAt(i, _dummy.matrix);

      // Head + Hair
      _dummy.position.set(x, 1.0 + bob, z);
      _dummy.rotation.set(0, yaw + (isRoam ? 0 : Math.sin(t * 0.7 + npc.phase) * 0.14), 0);
      _dummy.updateMatrix();
      headRef.current?.setMatrixAt(i, _dummy.matrix);

      // Left & Right Arms (swinging opposite to legs)
      for (let side = 0; side < 2; side++) {
        const lx = side === 0 ? -0.24 : 0.24;
        const swing = side === 0 ? -stride * 0.8 : stride * 0.8;
        _dummy.position.set(x + lx * cosY, 0.9 + bob, z - lx * sinY);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.rotateX(swing);
        _dummy.updateMatrix();
        armsRef.current?.setMatrixAt(i * 2 + side, _dummy.matrix);
      }

      // Left & Right Legs + Sneakers
      for (let side = 0; side < 2; side++) {
        const lx = side === 0 ? -0.1 : 0.1;
        const swing = side === 0 ? stride : -stride;
        _dummy.position.set(x + lx * cosY, 0.46 + bob * 0.5, z - lx * sinY);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.rotateX(swing);
        _dummy.updateMatrix();
        legsRef.current?.setMatrixAt(i * 2 + side, _dummy.matrix);
      }

      // Ground contact shadow
      _dummy.position.set(x, 0.075, z);
      _dummy.rotation.set(-Math.PI / 2, 0, 0);
      _dummy.updateMatrix();
      shadowRef.current?.setMatrixAt(i, _dummy.matrix);
    }

    if (torsoRef.current) torsoRef.current.instanceMatrix.needsUpdate = true;
    if (headRef.current) headRef.current.instanceMatrix.needsUpdate = true;
    if (armsRef.current) armsRef.current.instanceMatrix.needsUpdate = true;
    if (legsRef.current) legsRef.current.instanceMatrix.needsUpdate = true;
    if (shadowRef.current) shadowRef.current.instanceMatrix.needsUpdate = true;
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number') {
      const obj = e.object as THREE.InstancedMesh;
      const idx = obj.count === count * 2 ? Math.floor(e.instanceId / 2) : e.instanceId;
      if (MOCK_NPC_ROSTER[idx]) onSelectNpc(MOCK_NPC_ROSTER[idx]);
    }
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (typeof e.instanceId === 'number') {
      const obj = e.object as THREE.InstancedMesh;
      const idx = obj.count === count * 2 ? Math.floor(e.instanceId / 2) : e.instanceId;
      setHoveredIdx(idx);
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    setHoveredIdx(null);
    document.body.style.cursor = 'auto';
  };

  const highlightedNpcs = useMemo(() => {
    const out: Array<{ npc: CampusNPC; isNearest: boolean }> = [];
    MOCK_NPC_ROSTER.forEach((npc, idx) => {
      const isNearest = npc.id === nearestNpcId;
      const isHovered = idx === hoveredIdx;
      const isSelected = npc.id === selectedNpcId;
      if (isNearest || isHovered || isSelected) {
        out.push({ npc, isNearest });
      }
    });
    return out;
  }, [nearestNpcId, hoveredIdx, selectedNpcId]);

  return (
    <group>
      {/* Articulated Legs + Sneakers */}
      <instancedMesh
        ref={legsRef}
        args={[avatarParts.legGeo, undefined, count * 2]}
        frustumCulled={false}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial vertexColors roughness={0.82} />
      </instancedMesh>

      {/* Articulated Arms */}
      <instancedMesh
        ref={armsRef}
        args={[avatarParts.armGeo, undefined, count * 2]}
        frustumCulled={false}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial vertexColors roughness={0.76} />
      </instancedMesh>

      {/* Torso + Collar + Backpack */}
      <instancedMesh
        ref={torsoRef}
        args={[avatarParts.torsoGeo, undefined, count]}
        frustumCulled={false}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial vertexColors roughness={0.76} />
      </instancedMesh>

      {/* Rounded Head + Hair */}
      <instancedMesh
        ref={headRef}
        args={[avatarParts.headGeo, undefined, count]}
        frustumCulled={false}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial vertexColors roughness={0.72} />
      </instancedMesh>

      {/* Ground Contact Shadows */}
      <instancedMesh ref={shadowRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <circleGeometry args={[0.38, 12]} />
        <meshBasicMaterial color="#1d1814" transparent opacity={0.24} depthWrite={false} />
      </instancedMesh>

      {/* Compact peopleofcity Floating Nameplate for Nearest / Hovered NPC */}
      {selectedNpcId === null &&
        highlightedNpcs.map(({ npc, isNearest }) => {
          const liveIdx = MOCK_NPC_ROSTER.findIndex((n) => n.id === npc.id);
          const pos = livePositionsRef.current[liveIdx];
          const x = pos ? pos.x : npc.homeAnchor[0];
          const z = pos ? pos.z : npc.homeAnchor[2];
          const compactMobile =
            isTouchDevice || (typeof window !== 'undefined' && window.innerWidth < 640);

          return (
            <Html
              key={npc.id}
              position={[x, 1.85, z]}
              center
              distanceFactor={16}
              zIndexRange={[10, 0]}
            >
              <button
                type="button"
                data-ui-control="true"
                onClick={() => onSelectNpc(npc)}
                className={`pointer-events-auto flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/60 bg-[#fcf9f4]/92 font-medium text-[#1f1c18] shadow-md backdrop-blur-md transition hover:scale-105 ${
                  compactMobile ? 'max-w-[150px] truncate px-2.5 py-1 text-xs' : 'px-2.5 py-1 text-[11px]'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: npc.shirtColor }}
                />
                <span className="truncate font-semibold">{npc.name.split(' ')[0]}</span>
                <span className="shrink-0 text-[10px] text-[#6d655c]">· {npc.dept}</span>
                {!compactMobile && (
                  <span className="max-w-[130px] truncate text-[10px] italic text-[#8a7f73]">
                    “{npc.quote}”
                  </span>
                )}
                {isNearest && !isTouchDevice && (
                  <span className="ml-0.5 rounded bg-[#9c2932] px-1 py-0.5 text-[9px] font-bold text-white">
                    E
                  </span>
                )}
              </button>
            </Html>
          );
        })}
    </group>
  );
};
