import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { StaticCollider } from 'bvhecctrl';
import { livePlayer } from '../controller/livePlayer';
import { updateDetailView } from '../perf/detailZones';
import type { QualitySettings } from '../perf/quality';
import { onShadowRefresh } from '../scene/shadowCasters';
import type { SeasonPlugin } from '../../seasons/types';
import { THIN_COLLIDER } from '../controller/viewModes';
import { Lookdev } from '../scene/Lookdev';
import { ProxyBlend, proxySky } from '../scene/proxySky';
import { CAMPUS_ANCHORS } from './anchors';
import { buildCampus } from './build';
import { createCampusScene, type CampusShell } from './campusScene';
import { createTrunkCollider } from './foliage';
import { SATELLITE_CALIBRATION } from './layout';
import { sharedUniforms } from './materials';
import { BVH_OPTIONS } from './bvhOptions';
import type { WorldPalette } from './palette';

interface CampusWorldProps {
  palette: WorldPalette;
  quality: QualitySettings;
  season: SeasonPlugin;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  /** Bumped by ContextRecovery to redraw the shadow map after the GPU lost its memory */
  envVersion?: number;
  showSatelliteOverlay?: boolean;
  /** Drone view: skyline zones stay drawn however far (perf/detailZones.ts) */
  drone?: boolean;
  /**
   * A scene of its own has the screen (Ground League, a classroom): the campus sleeps. Only the shell named stays drawn (campusScene.ts
   * `CAMPUS_SHELLS`: `skyline` round the Sports Ground, `indoor` nothing), the season's layers unmount, and the sun's shadow square is
   * pinned to `shadowPin` (when given) instead of following the player
   */
  hibernate?: CampusShell | null;
  shadowPin?: { x: number; z: number; half: number } | null;
}

/** Frames between looks at whether another of the lobby's meshes can go to the GPU */
const WARM_EVERY = 5;

/** ?debug=map: the satellite photo laid over the plan it was measured from */
const SatelliteCalibrationPlane: React.FC = () => {
  const map = useTexture(SATELLITE_CALIBRATION.url);
  return (
    <mesh position={SATELLITE_CALIBRATION.position} rotation={[-Math.PI / 2, 0, 0]} renderOrder={20}>
      <planeGeometry args={[SATELLITE_CALIBRATION.width, SATELLITE_CALIBRATION.depth]} />
      <meshBasicMaterial map={map} transparent opacity={0.55} depthTest={false} toneMapped={false} />
    </mesh>
  );
};

export const CampusWorld: React.FC<CampusWorldProps> = ({
  palette,
  quality,
  season,
  playerPosRef,
  envVersion = 0,
  showSatelliteOverlay = false,
  drone = false,
  hibernate = null,
  shadowPin = null,
}) => {
  const { PropsLayer, VfxLayer, Interactables } = season;
  const { highDetail, shadows, treeDensity } = quality;
  const scene = useMemo(() => createCampusScene({ highDetail, shadows, treeDensity }), [highDetail, shadows, treeDensity]);
  const { collider, thinCollider } = useMemo(() => buildCampus(), []);
  const trunks = useMemo(() => createTrunkCollider(scene.plan), [scene]);

  useMemo(() => scene.applyPalette(palette), [scene, palette]);
  useEffect(() => () => scene.dispose(), [scene]);
  useEffect(() => onShadowRefresh(scene.refreshShadows), [scene]);
  useEffect(() => {
    scene.setHibernate(hibernate);
  }, [scene, hibernate]);
  // out on the highway the season stays where it is, out of sight, so that it is there at once on the way back
  const seasonal = hibernate === null || hibernate === 'road';

  // The daytime sky dimmed for a World Countdown (scene/proxySky.ts), only over the campus itself: a scene of its own keeps its own light
  const root = useThree((s) => s.scene);
  // The distance fading into the horizon. On the scene itself: three looks for fog nowhere else (as a child of the group below, where it was
  // until December 2026, it did nothing at all). One object for good, so no shader is compiled again for it
  const air = useMemo(() => new THREE.FogExp2('#000000', 0), []);
  useLayoutEffect(() => {
    air.color.set(palette.skyHorizon);
    air.density = palette.fogDensity;
    root.fog = air;
    return () => {
      if (root.fog === air) root.fog = null;
    };
  }, [root, air, palette]);
  const proxy = useMemo(() => new ProxyBlend(palette, season.palettePatch), [scene, palette, season]);
  useEffect(
    () => () => {
      proxySky.live = null;
    },
    [proxy]
  );
  useFrame(() => {
    const p = proxy.step(hibernate === null ? proxySky.want : 0);
    if (!p) return;
    scene.applyPalette(p);
    const fog = root.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.set(p.skyHorizon);
      fog.density = p.fogDensity;
    }
    proxySky.live = proxy.on ? p : null;
    proxySky.version++;
  });

  const warming = useRef<{ scene: typeof scene | null; frame: number }>({ scene: null, frame: 0 });
  // Before every other frame callback (priority -1): the view every detail zone reads this frame
  useFrame(({ camera }) => updateDetailView(camera, livePlayer, !highDetail, drone), -1);
  useFrame(({ clock, camera }) => {
    sharedUniforms.uTime.value = clock.elapsedTime;
    scene.updateDetail(camera.position);
    const w = warming.current;
    if (w.scene !== scene) warming.current = { scene, frame: 0 };
    else if (w.frame >= 0 && ++w.frame % WARM_EVERY === 0 && !scene.warm()) w.frame = -1;
  });

  return (
    <group>
      <Lookdev palette={palette} quality={quality} playerPosRef={playerPosRef} version={envVersion} pin={shadowPin} />

      {/* Ground, buildings, fences and props in one BVH, emitted by the same builders as the visible geometry */}
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName="campus-static-world">
        <mesh geometry={collider} visible={false}>
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>

      {/* Steel posts and truss legs: solid for the player, ignored by the camera (see THIN_COLLIDER in viewModes.ts) */}
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName={THIN_COLLIDER}>
        <mesh geometry={thinCollider} visible={false}>
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>

      <StaticCollider key={treeDensity} BVHOptions={BVH_OPTIONS} bvhName="campus-tree-trunks">
        <mesh geometry={trunks} visible={false}>
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>

      <primitive object={scene.group} />

      {showSatelliteOverlay && (
        <Suspense fallback={null}>
          <SatelliteCalibrationPlane />
        </Suspense>
      )}

      <group visible={hibernate !== 'road'}>
        {seasonal && PropsLayer && <PropsLayer anchors={CAMPUS_ANCHORS} highDetail={highDetail} />}
        {seasonal && VfxLayer && <VfxLayer anchors={CAMPUS_ANCHORS} />}
        {seasonal && Interactables && <Interactables anchors={CAMPUS_ANCHORS} />}
      </group>
    </group>
  );
};
