import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { refreshAllProceduralTextures } from '../world/textures';

interface ContextRecoveryProps {
  /** Re-bake the environment map (its GPU-only contents cannot be re-uploaded) */
  onRebakeEnvironment: () => void;
  /** Last resort: the browser never gave the WebGL context back, so mount a fresh <Canvas> */
  onContextUnrecoverable: () => void;
}

/** How long the browser gets to restore a lost context while the page is visible */
const RESTORE_GRACE_MS = 1500;

const MAP_SLOTS = ['map', 'bumpMap', 'roughnessMap', 'emissiveMap'] as const;

function reuploadSceneTextures(scene: THREE.Scene): void {
  const textures = new Set<THREE.Texture>();
  scene.traverse((obj) => {
    const material = (obj as THREE.Mesh).material;
    if (!material) return;
    for (const mat of Array.isArray(material) ? material : [material]) {
      const slots = mat as THREE.Material & Partial<Record<(typeof MAP_SLOTS)[number], THREE.Texture | null>>;
      for (const slot of MAP_SLOTS) {
        const tex = slots[slot];
        if (tex?.image) textures.add(tex);
      }
      mat.needsUpdate = true;
    }
  });
  textures.forEach((tex) => {
    tex.needsUpdate = true;
  });
}

/** Restores textures and lighting when Android Chrome purges GPU memory of a backgrounded tab */
export const ContextRecovery: React.FC<ContextRecoveryProps> = ({
  onRebakeEnvironment,
  onContextUnrecoverable,
}) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    const canvas = gl.domElement;
    let wasHidden = document.visibilityState === 'hidden';
    let graceTimer: ReturnType<typeof setTimeout> | undefined;

    const isLost = () => gl.getContext().isContextLost();

    const refresh = () => {
      refreshAllProceduralTextures();
      reuploadSceneTextures(scene);
      onRebakeEnvironment();
    };

    const remountIfStillLost = () => {
      clearTimeout(graceTimer);
      graceTimer = setTimeout(() => {
        if (document.visibilityState === 'visible' && isLost()) onContextUnrecoverable();
      }, RESTORE_GRACE_MS);
    };

    const onLost = (e: Event) => {
      e.preventDefault(); // tells the browser we want the context back
      if (document.visibilityState === 'visible') remountIfStillLost();
    };

    const onRestored = () => {
      clearTimeout(graceTimer);
      gl.resetState();
      refresh();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        wasHidden = true;
        clearTimeout(graceTimer);
        return;
      }
      if (!wasHidden) return;
      wasHidden = false;
      // A lost context is refreshed by onRestored once it is back
      if (isLost()) remountIfStillLost();
      else refresh();
    };

    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(graceTimer);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [gl, scene, onRebakeEnvironment, onContextUnrecoverable]);

  return null;
};
