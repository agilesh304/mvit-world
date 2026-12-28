import { useEffect, type FC } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { drawFrame } from '../scene/frame';
import { livePlayer } from '../controller/livePlayer';
import { SELFIE, cardLens, selfieCamera, selfieRig, type CardShot, type SelfieShot } from './selfie';
import { CARD_FORMATS, CARD_SIZE, cardView } from './postcard';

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
    drawFrame(gl, scene, camera);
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

const _lensPos = new THREE.Vector3();
const _lensLook = new THREE.Vector3();
const _lensQuat = new THREE.Quaternion();
/**
 * The postcard's shutter: the drawing buffer is set to each finished size in turn (never the page's layout), the frame drawn through a lens of
 * that shape at the very spot the live one stands, and copied. Two frames, then the screen's own size again, all under the flash
 */
export function captureCard(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): CardShot | null {
  if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera || !selfieRig.lensOk) return null;
  const ratio = gl.getPixelRatio();
  gl.getSize(_size);
  const [w0, h0] = [_size.x, _size.y];
  if (!(w0 > 0 && h0 > 0)) return null;
  const shots: Partial<CardShot> = {};
  const lens = new THREE.PerspectiveCamera(50, 1, 0.06, (camera as THREE.PerspectiveCamera).far);
  lens.layers.mask = camera.layers.mask;
  try {
    for (const format of CARD_FORMATS) {
      const { width, height } = CARD_SIZE[format];
      cardLens(_lensPos, _lensLook, selfieRig.head, selfieRig.yaw, selfieRig.pitch, selfieRig.reachNow, format, _lensQuat);
      lens.position.copy(_lensPos);
      lens.quaternion.copy(_lensQuat);
      lens.fov = cardView(format).fov;
      lens.aspect = width / height;
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld(true);
      gl.setDrawingBufferSize(width, height, 1);
      drawFrame(gl, scene, lens);
      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(gl.domElement, 0, 0, width, height);
      shots[format] = out;
    }
  } catch {
    return null;
  } finally {
    gl.setDrawingBufferSize(w0, h0, ratio);
  }
  return shots as CardShot;
}

/** Inside the Canvas: lends the HUD the renderer, the scene and the camera for the shutter */
export const SelfieShutter: FC = () => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const take = () => captureFrame(gl, scene, camera);
    const card = () => captureCard(gl, scene, camera);
    selfieCamera.capture = take;
    selfieCamera.card = card;
    return () => {
      if (selfieCamera.capture === take) selfieCamera.capture = null;
      if (selfieCamera.card === card) selfieCamera.card = null;
    };
  }, [gl, scene, camera]);
  return null;
};
