import { useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

/** Frames after mount before the first pass: every layer has mounted, the lights and fog are set */
const FIRST_FRAME = 3;
/** Then a look for meshes added since, this often (frames) */
const CHECK_EVERY = 60;

const isDrawn = (o: THREE.Object3D): boolean => (o as THREE.Mesh).isMesh === true || (o as THREE.Points).isPoints === true || (o as THREE.Line).isLine === true;

/**
 * Compiles every material in the scene up front, so no shader is compiled mid-walk when something first comes into view (a phone stalls
 * 100-400 ms on the building shader). three's `compile` gathers the lights from visible objects but walks **every** mesh, hidden ones
 * included (a zone-gated layer such as Oru Kal's stone and marks, or the Christmas decor out of reach), so nothing is unhidden here.
 * After the first pass, meshes added later (a layer mounting, a remote player's hero) are compiled on their own as they appear.
 * `compileAsync` lets drivers with KHR_parallel_shader_compile finish in the background.
 */
export const BootCompile: React.FC = () => {
  const { gl, scene, camera } = useThree();
  const st = useMemo(() => ({ frame: 0, seen: new WeakSet<THREE.Object3D>() }), []);

  useFrame(() => {
    st.frame++;
    if (st.frame < FIRST_FRAME || (st.frame > FIRST_FRAME && st.frame % CHECK_EVERY !== 0)) return;
    const fresh: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (!isDrawn(o) || st.seen.has(o)) return;
      st.seen.add(o);
      fresh.push(o);
    });
    if (!fresh.length) return;
    try {
      if (st.frame === FIRST_FRAME) void gl.compileAsync(scene, camera);
      else for (const o of fresh) void gl.compileAsync(o, camera, scene);
    } catch (e) {
      console.warn('BootCompile: precompile failed, shaders compile on first sight instead', e);
    }
  }, -1e5);

  return null;
};
