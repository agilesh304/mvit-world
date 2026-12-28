import type * as THREE from 'three';

/**
 * Who draws a frame: three straight to the canvas, or Cinema (cinemaPass.ts, a chunk of its own) while that is the graphics choice. The
 * selfie's shutter draws through here so that a photo looks like the screen, and the shader warm-up (BootCompile) compiles for the picture
 * the frame is really drawn into
 */
export interface FrameChain {
  readonly target: THREE.WebGLRenderTarget;
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void;
}
export const frame: { /** Cinema is picked, its chunk may still be on its way */ wanted: boolean; chain: FrameChain | null } = { wanted: false, chain: null };

export function drawFrame(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  if (frame.chain) frame.chain.render(gl, scene, camera);
  else gl.render(scene, camera);
}
