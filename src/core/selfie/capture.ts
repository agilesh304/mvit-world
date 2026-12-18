import { useEffect, type FC } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { livePlayer } from '../controller/livePlayer';
import { SELFIE, selfieCamera, type SelfieShot } from './selfie';

/**
 * The shutter. No `preserveDrawingBuffer` (that would copy the whole picture every frame, and switching it needs a new canvas and every
 * shader again): the frame is drawn once more and copied into a 2D canvas in the same task, before the browser composites and clears it.
 * On a phone on Smooth the drawing buffer is small (950 x 426, less once AdaptiveResolution steps down), so that one frame is drawn at a
 * higher pixel ratio, up to `LONG_EDGE` on the long side, and set back at once: one slow frame, under the flash.
 * Not through a render target: three tone-maps and converts to sRGB only on the way to the screen, so the colours would come out wrong.
 */
const LONG_EDGE = 1920;
/** and never past this many pixels (iOS keeps canvases on a tight memory budget) */
const MAX_PIXELS = 2_300_000;
const MAX_RATIO = 3;

const _size = new THREE.Vector2();
const _face = new THREE.Vector3();

export function captureFrame(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): SelfieShot | null {
  const ratio = gl.getPixelRatio();
  gl.getSize(_size);
  const long = Math.max(_size.x, _size.y);
  if (!(long > 0)) return null;
  let want = Math.min(MAX_RATIO, Math.max(ratio, LONG_EDGE / long));
  want = Math.min(want, Math.sqrt(MAX_PIXELS / Math.max(1, _size.x * _size.y)));
  const raise = want > ratio * 1.02;
  const out = document.createElement('canvas');
  try {
    if (raise) gl.setPixelRatio(want);
    gl.render(scene, camera);
    const from = gl.domElement;
    out.width = from.width;
    out.height = from.height;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(from, 0, 0);
  } catch {
    return null;
  } finally {
    if (raise) gl.setPixelRatio(ratio);
  }
  // where the face is in the picture: the crops (square, story) keep it in
  _face.set(livePlayer.x, livePlayer.y + SELFIE.head, livePlayer.z).project(camera);
  const face = {
    x: Number.isFinite(_face.x) ? THREE.MathUtils.clamp((_face.x + 1) / 2, 0, 1) : 0.5,
    y: Number.isFinite(_face.y) ? THREE.MathUtils.clamp((1 - _face.y) / 2, 0, 1) : 0.4,
  };
  return { canvas: out, face };
}

/** Inside the Canvas: lends the HUD the renderer, the scene and the camera for the shutter */
export const SelfieShutter: FC = () => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const take = () => captureFrame(gl, scene, camera);
    selfieCamera.capture = take;
    return () => {
      if (selfieCamera.capture === take) selfieCamera.capture = null;
    };
  }, [gl, scene, camera]);
  return null;
};
