import React, { Suspense, useMemo } from 'react';
import { StaticCollider } from 'bvhecctrl';
import type { QualitySettings } from '../perf/quality';
import type { SeasonPlugin } from '../../seasons/types';
import { Lookdev } from '../scene/Lookdev';
import { CAMPUS_ANCHORS } from './anchors';
import type { WorldPalette } from './palette';
import { getGrassNoiseTexture } from './textures';
import {
  AUDITORIUM_SPEC,
  CENTRAL_CORE_SPEC,
  COMPOUND_WALL_PATHS,
  COURTYARD_SPEC,
  ENTRANCE_ARCH_SPEC,
  GAZEBO_SPEC,
  LEFT_STAIRWELL_LOCAL,
  LEFT_WING_COMPLEX,
  RIGHT_CRIMSON_STAIR_LOCAL,
  RIGHT_STAIRWELL_LOCAL,
  RIGHT_WING_COMPLEX,
  ROTUNDA_SPEC,
  WORLD_BOUNDS,
} from './layout';
import {
  AuditoriumAndOpenGround,
  CourtyardAndAPJ,
  EntranceAndGazebo,
  FoliageAndPerimeter,
  MainAcademicBlock,
  RoadNetworkAndLamps,
  SatelliteCalibrationPlane,
  SkyDome,
} from './kit';

interface CampusWorldProps {
  palette: WorldPalette;
  quality: QualitySettings;
  season: SeasonPlugin;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  showSatelliteOverlay?: boolean;
}

export const CampusWorld: React.FC<CampusWorldProps> = ({
  palette,
  quality,
  season,
  playerPosRef,
  showSatelliteOverlay = false,
}) => {
  const { PropsLayer, VfxLayer, Interactables } = season;
  const grassTex = useMemo(() => getGrassNoiseTexture(), []);
  const worldW = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX;
  const worldD = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ;
  const centerX = (WORLD_BOUNDS.maxX + WORLD_BOUNDS.minX) / 2;
  const centerZ = (WORLD_BOUNDS.maxZ + WORLD_BOUNDS.minZ) / 2;

  const compoundWallColliders = useMemo(() => {
    const segs: Array<{ cx: number; cz: number; len: number; rotY: number }> = [];
    for (const path of [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right]) {
      for (let i = 0; i < path.length - 1; i++) {
        const [x0, z0] = path[i];
        const [x1, z1] = path[i + 1];
        const dx = x1 - x0;
        const dz = z1 - z0;
        segs.push({
          cx: (x0 + x1) / 2,
          cz: (z0 + z1) / 2,
          len: Math.hypot(dx, dz) + 0.3,
          rotY: Math.atan2(-dz, dx),
        });
      }
    }
    return segs;
  }, []);

  return (
    <group>
      {/* Atmospheric Sky, Horizon-Synced FogExp2 & Lookdev Pipeline */}
      <SkyDome palette={palette} />
      <fogExp2 attach="fog" args={[palette.skyHorizon, palette.fogDensity]} />
      <Lookdev palette={palette} quality={quality} playerPosRef={playerPosRef} />

      {/* BVH Static Colliders: 600m Circular Ground + Solid Envelopes + Continuous Compound Wall */}
      <StaticCollider bvhName="campus-static-world">
        <mesh position={[0, -0.25, 0]} receiveShadow={quality.shadows}>
          <cylinderGeometry args={[600, 600, 0.5, 64]} />
          <meshStandardMaterial
            map={grassTex}
            color="#ffffff"
            roughness={0.94}
            metalness={0.0}
          />
        </mesh>

        {/* Outer World Boundary Colliders */}
        <mesh visible={false} position={[centerX, 1.0, WORLD_BOUNDS.minZ]}>
          <boxGeometry args={[worldW, 2.0, 0.8]} />
          <meshBasicMaterial />
        </mesh>
        <mesh visible={false} position={[centerX, 1.0, WORLD_BOUNDS.maxZ]}>
          <boxGeometry args={[worldW, 2.0, 0.8]} />
          <meshBasicMaterial />
        </mesh>
        <mesh visible={false} position={[WORLD_BOUNDS.minX, 1.0, centerZ]}>
          <boxGeometry args={[0.8, 2.0, worldD]} />
          <meshBasicMaterial />
        </mesh>
        <mesh visible={false} position={[WORLD_BOUNDS.maxX, 1.0, centerZ]}>
          <boxGeometry args={[0.8, 2.0, worldD]} />
          <meshBasicMaterial />
        </mesh>

        {/* Continuous Compound Wall Colliders (forces entry through the open Gate!) */}
        {compoundWallColliders.map((seg, i) => (
          <mesh
            key={`cw-${i}`}
            visible={false}
            position={[seg.cx, 0.9, seg.cz]}
            rotation={[0, seg.rotY, 0]}
          >
            <boxGeometry args={[seg.len, 1.8, 0.45]} />
            <meshBasicMaterial />
          </mesh>
        ))}

        {/* Courtyard Buddha Plinth Collider */}
        <mesh
          visible={false}
          position={[COURTYARD_SPEC.center[0], 1.1, COURTYARD_SPEC.center[2]]}
        >
          <cylinderGeometry
            args={[COURTYARD_SPEC.monumentRadius + 0.2, COURTYARD_SPEC.monumentRadius + 0.2, 2.2, 12]}
          />
          <meshBasicMaterial />
        </mesh>

        {/* Central Crimson Rotunda Collider */}
        <mesh
          visible={false}
          position={[ROTUNDA_SPEC.position[0], ROTUNDA_SPEC.height / 2, ROTUNDA_SPEC.position[2]]}
        >
          <cylinderGeometry
            args={[ROTUNDA_SPEC.radius + 0.35, ROTUNDA_SPEC.radius + 0.35, ROTUNDA_SPEC.height, 14]}
          />
          <meshBasicMaterial />
        </mesh>

        {/* Solid Central Lobby Core Block Collider */}
        <mesh
          visible={false}
          position={[
            CENTRAL_CORE_SPEC.position[0],
            CENTRAL_CORE_SPEC.height / 2,
            CENTRAL_CORE_SPEC.position[2],
          ]}
        >
          <boxGeometry
            args={[CENTRAL_CORE_SPEC.width + 0.4, CENTRAL_CORE_SPEC.height, CENTRAL_CORE_SPEC.depth + 0.4]}
          />
          <meshBasicMaterial />
        </mesh>

        {/* Unified LeftWingComplex & Integrated Stairwell Colliders */}
        <group position={LEFT_WING_COMPLEX.position} rotation={[0, LEFT_WING_COMPLEX.rotationY, 0]}>
          {LEFT_WING_COMPLEX.boxes.map((b) => (
            <mesh key={`col-${b.id}`} visible={false} position={[b.cx, b.height / 2, b.cz]}>
              <boxGeometry args={[b.width + 0.4, b.height, b.depth + 0.4]} />
              <meshBasicMaterial />
            </mesh>
          ))}
          <mesh
            visible={false}
            position={[LEFT_STAIRWELL_LOCAL.cx, LEFT_STAIRWELL_LOCAL.height / 2, LEFT_STAIRWELL_LOCAL.cz]}
          >
            <cylinderGeometry
              args={[LEFT_STAIRWELL_LOCAL.radius + 0.2, LEFT_STAIRWELL_LOCAL.radius + 0.2, LEFT_STAIRWELL_LOCAL.height, 10]}
            />
            <meshBasicMaterial />
          </mesh>
        </group>

        {/* Unified RightWingComplex & Protruding Crimson Stair Core Colliders */}
        <group position={RIGHT_WING_COMPLEX.position} rotation={[0, RIGHT_WING_COMPLEX.rotationY, 0]}>
          {RIGHT_WING_COMPLEX.boxes.map((b) => (
            <mesh key={`col-${b.id}`} visible={false} position={[b.cx, b.height / 2, b.cz]}>
              <boxGeometry args={[b.width + 0.4, b.height, b.depth + 0.4]} />
              <meshBasicMaterial />
            </mesh>
          ))}
          <mesh
            visible={false}
            position={[RIGHT_CRIMSON_STAIR_LOCAL.cx, RIGHT_CRIMSON_STAIR_LOCAL.height / 2, RIGHT_CRIMSON_STAIR_LOCAL.cz]}
          >
            <boxGeometry
              args={[
                RIGHT_CRIMSON_STAIR_LOCAL.width + 0.4,
                RIGHT_CRIMSON_STAIR_LOCAL.height,
                RIGHT_CRIMSON_STAIR_LOCAL.depth + 0.4,
              ]}
            />
            <meshBasicMaterial />
          </mesh>
          <mesh
            visible={false}
            position={[RIGHT_STAIRWELL_LOCAL.cx, RIGHT_STAIRWELL_LOCAL.height / 2, RIGHT_STAIRWELL_LOCAL.cz]}
          >
            <cylinderGeometry
              args={[RIGHT_STAIRWELL_LOCAL.radius + 0.2, RIGHT_STAIRWELL_LOCAL.radius + 0.2, RIGHT_STAIRWELL_LOCAL.height, 10]}
            />
            <meshBasicMaterial />
          </mesh>
        </group>

        {/* Rebuilt MVIT Auditorium Collider (30 x 19m footprint) */}
        <mesh
          visible={false}
          position={[
            AUDITORIUM_SPEC.position[0],
            AUDITORIUM_SPEC.wallHeight / 2,
            AUDITORIUM_SPEC.position[2],
          ]}
        >
          <boxGeometry
            args={[AUDITORIUM_SPEC.width, AUDITORIUM_SPEC.wallHeight + 2, 19.0]}
          />
          <meshBasicMaterial />
        </mesh>

        {/* SW Domed Gazebo Plinth Collider */}
        <mesh visible={false} position={[GAZEBO_SPEC.position[0], 1.2, GAZEBO_SPEC.position[2]]}>
          <cylinderGeometry args={[GAZEBO_SPEC.radius, GAZEBO_SPEC.radius, 2.4, 10]} />
          <meshBasicMaterial />
        </mesh>

        {/* MVIT Main Gate Colliders (central X=-3.2..+3.2 stays open to walk through!) */}
        <group position={ENTRANCE_ARCH_SPEC.position} rotation={[0, ENTRANCE_ARCH_SPEC.rotationY, 0]}>
          <mesh visible={false} position={[-3.85, 2.2, 0]}>
            <boxGeometry args={[1.05, 4.4, 1.05]} />
            <meshBasicMaterial />
          </mesh>
          <mesh visible={false} position={[3.85, 2.2, 0]}>
            <boxGeometry args={[1.05, 4.4, 1.05]} />
            <meshBasicMaterial />
          </mesh>
          <mesh visible={false} position={[-5.2, 1.25, -0.3]}>
            <boxGeometry args={[2.1, 2.5, 2.2]} />
            <meshBasicMaterial />
          </mesh>
          <mesh visible={false} position={[5.95, 2.3, 0.42]}>
            <boxGeometry args={[3.3, 4.6, 0.9]} />
            <meshBasicMaterial />
          </mesh>
          <mesh visible={false} position={[6.6, 1.0, 1.6]}>
            <boxGeometry args={[6.7, 2.0, 0.65]} />
            <meshBasicMaterial />
          </mesh>
        </group>
      </StaticCollider>

      {/* Canonical MVIT Campus Architectural Kit */}
      <CourtyardAndAPJ palette={palette} shadows={quality.shadows} />
      <MainAcademicBlock palette={palette} shadows={quality.shadows} />
      <AuditoriumAndOpenGround palette={palette} shadows={quality.shadows} />
      <RoadNetworkAndLamps palette={palette} shadows={quality.shadows} />
      <EntranceAndGazebo palette={palette} shadows={quality.shadows} />
      <FoliageAndPerimeter
        palette={palette}
        shadows={quality.shadows}
        treeDensity={quality.treeDensity}
      />

      {/* ?debug=map Ghost Satellite Calibration Overlay (ONLY mounted when ?debug=map) */}
      {showSatelliteOverlay && (
        <Suspense fallback={null}>
          <SatelliteCalibrationPlane />
        </Suspense>
      )}

      {/* Pluggable Season Layers (Sprints 2-4 drop in here cleanly) */}
      {PropsLayer && <PropsLayer anchors={CAMPUS_ANCHORS} />}
      {VfxLayer && <VfxLayer anchors={CAMPUS_ANCHORS} />}
      {Interactables && <Interactables anchors={CAMPUS_ANCHORS} />}
    </group>
  );
};
