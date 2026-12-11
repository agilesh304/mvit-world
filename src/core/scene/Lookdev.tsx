import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, N8AO, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { WorldPalette } from '../world/palette';
import type { QualitySettings } from '../perf/quality';

interface LookdevProps {
  palette: WorldPalette;
  quality: QualitySettings;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  envVersion: number;
}

const SHADOW_FRUSTUM_HALF = 36;

const BakedEnvironment = React.memo<{ intensity: number }>(({ intensity }) => (
  <Environment resolution={256} frames={1} environmentIntensity={intensity}>
    <Lightformer
      form="rect"
      intensity={2.2}
      color="#fff4de"
      scale={[18, 18, 1]}
      position={[8, 14, 10]}
      rotation={[Math.PI / 2, 0, 0]}
    />
    <Lightformer
      form="ring"
      intensity={1.35}
      color="#9ac8f0"
      scale={[26, 26, 1]}
      position={[0, 8, 0]}
      rotation={[Math.PI / 2, 0, 0]}
    />
    <Lightformer
      form="rect"
      intensity={0.85}
      color="#dcc49e"
      scale={[24, 24, 1]}
      position={[0, -6, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
    />
  </Environment>
));

export const Lookdev: React.FC<LookdevProps> = ({ palette, quality, playerPosRef, envVersion }) => {
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const targetObj = useMemo(() => new THREE.Object3D(), []);
  const enablePost = quality.ultraPost;

  useFrame(() => {
    const light = dirLightRef.current;
    if (!light) return;

    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;
    const texelSize = (SHADOW_FRUSTUM_HALF * 2) / Math.max(512, quality.shadowMapSize);
    const sx = Math.round(px / texelSize) * texelSize;
    const sz = Math.round(pz / texelSize) * texelSize;

    targetObj.position.set(sx, 0, sz);
    targetObj.updateMatrixWorld();

    light.position.set(
      sx + palette.sunPosition[0],
      palette.sunPosition[1],
      sz + palette.sunPosition[2]
    );
    light.target = targetObj;
  });

  return (
    <>
      {/* Zero-download baked IBL via Lightformers (frames=1 => baked once per envVersion) */}
      <BakedEnvironment key={envVersion} intensity={palette.isNight ? 0.22 : 0.32} />

      {/* Strict 2-Light Budget: 1 HemisphereLight + 1 Player-Following DirectionalLight */}
      <hemisphereLight
        args={[palette.hemiSky, palette.hemiGround, palette.hemiIntensity]}
      />
      <primitive object={targetObj} />
      <directionalLight
        ref={dirLightRef}
        position={palette.sunPosition}
        color={palette.sunColor}
        intensity={palette.sunIntensity}
        castShadow={quality.shadows}
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
        shadow-camera-near={5}
        shadow-camera-far={200}
        shadow-camera-left={-SHADOW_FRUSTUM_HALF}
        shadow-camera-right={SHADOW_FRUSTUM_HALF}
        shadow-camera-top={SHADOW_FRUSTUM_HALF}
        shadow-camera-bottom={-SHADOW_FRUSTUM_HALF}
      />

      {/* Tiered Post-Processing: Desktop High Quality / Auto-Off on Mobile & Low-Spec */}
      {enablePost && (
        <EffectComposer multisampling={0}>
          <N8AO
            halfRes
            aoRadius={1.35}
            intensity={1.55}
            distanceFalloff={0.8}
            color="#2b2620"
          />
          <Bloom mipmapBlur luminanceThreshold={1.08} intensity={0.32} />
          <Vignette offset={0.28} darkness={0.28} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
};
