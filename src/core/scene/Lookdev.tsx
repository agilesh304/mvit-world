import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { EffectComposer, N8AO, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { WorldPalette } from '../world/palette';
import type { QualitySettings } from '../perf/quality';
import { proxySky } from './proxySky';
import { refreshShadowCasters, takeShadowRequest } from './shadowCasters';
import { SHADOW_STEP, SHADOW_STEP_SMOOTH, aimSun, configureSunShadow } from './sun';

interface LookdevProps {
  palette: WorldPalette;
  quality: QualitySettings;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  /** Changes when the GPU contents were lost, so the cached shadow map must be drawn again */
  version: number;
  /** A fixed square for the shadow map (Ground League's pitch) instead of the player's neighbourhood: drawn once, sharper */
  pin?: { x: number; z: number; half: number } | null;
}

/** Two lights: one hemisphere, one sun (or moon) whose shadow map is cached until the player walks on */
export const Lookdev: React.FC<LookdevProps> = ({ palette, quality, playerPosRef, version, pin = null }) => {
  const sun = useMemo(() => new THREE.DirectionalLight(), []);
  const cell = useRef('');
  const hemi = useRef<THREE.HemisphereLight>(null);
  /** the proxy sky last put on the two lights (proxySky.ts) */
  const dimmed = useRef(proxySky.version);

  useEffect(() => {
    sun.color.set(palette.sunColor);
    sun.intensity = palette.sunIntensity;
    sun.castShadow = quality.shadows;
    sun.shadow.map?.dispose();
    sun.shadow.map = null; // a new size needs a new render target
    configureSunShadow(sun, quality.shadowMapSize, pin?.half);
    cell.current = '';
    dimmed.current = proxySky.live ? -1 : proxySky.version;
  }, [sun, palette, quality.shadows, quality.shadowMapSize, quality.highDetail, quality.treeDensity, version, pin]);

  useEffect(() => () => sun.dispose(), [sun]);

  useFrame(() => {
    if (dimmed.current !== proxySky.version && hemi.current) {
      dimmed.current = proxySky.version;
      const p = proxySky.live ?? palette;
      sun.color.set(p.sunColor);
      sun.intensity = p.sunIntensity;
      hemi.current.color.set(p.hemiSky);
      hemi.current.groundColor.set(p.hemiGround);
      hemi.current.intensity = p.hemiIntensity;
    }
    const { x, z } = pin ?? playerPosRef.current;
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    // a pinned square (Ground League) never moves; Smooth redraws less often (sun.ts SHADOW_STEP_SMOOTH)
    const step = quality.lowSpec && !pin ? SHADOW_STEP_SMOOTH : SHADOW_STEP;
    const next = `${Math.round(x / step)},${Math.round(z / step)}`;
    if (!takeShadowRequest() && next === cell.current) return;
    cell.current = next;
    aimSun(sun, palette, x, z, step);
    sun.shadow.updateMatrices(sun);
    refreshShadowCasters(sun.shadow.camera); // trees inside the sun's square, before the map is drawn
    sun.shadow.needsUpdate = true;
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={[palette.hemiSky, palette.hemiGround, palette.hemiIntensity]} />
      <primitive object={sun} />
      <primitive object={sun.target} />

      {/* ?ultra=1 on desktop only */}
      {quality.ultraPost && (
        <EffectComposer multisampling={0}>
          <N8AO halfRes aoRadius={1.35} intensity={1.4} distanceFalloff={0.8} color="#2b2620" />
          <Bloom mipmapBlur luminanceThreshold={1.0} intensity={0.35} />
          <Vignette offset={0.28} darkness={0.28} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
};
