import * as THREE from 'three';

/**
 * What the recorder takes from each frame besides the picture: how far every pixel is, and which of them are the riders. Drawn at half the
 * film's size from the scene as it stands (each material's own vertex shader, so moving parts are where the picture has them), then packed
 * into an ordinary PNG: red and green the depth, log2(1 + metres-ish) over log2(1 + DEPTH_FAR) in 12 bits (R the high 8, G's high 4 the
 * low), blue the riders' mask. The finishing notebook reads it for its focus, fog, snow and motion blur (`scripts/reels/vfx.py`).
 */
export const DEPTH_FAR = 900;

export function createPasses(maskLayer: number) {
  const depthOf = () => {
    const d = new THREE.DepthTexture(1, 1, THREE.FloatType);
    d.minFilter = d.magFilter = THREE.NearestFilter;
    return new THREE.WebGLRenderTarget(1, 1, { depthTexture: d, depthBuffer: true });
  };
  const all = depthOf();
  const riders = depthOf();
  const packed = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { uAll: { value: all.depthTexture }, uRiders: { value: riders.depthTexture }, uNear: { value: 0.1 }, uFar: { value: 900 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform highp sampler2D uAll; uniform highp sampler2D uRiders; uniform float uNear; uniform float uFar;
      varying vec2 vUv;
      float metres(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
      void main() {
        float d = metres(texture2D(uAll, vUv).r);
        float r = texture2D(uRiders, vUv).r;
        float code = floor(clamp(log2(1.0 + d) / log2(1.0 + ${DEPTH_FAR.toFixed(1)}), 0.0, 1.0) * 4095.0 + 0.5);
        float high = floor(code / 16.0);
        float mask = r < 1.0 && metres(r) <= d * 1.004 + 0.01 ? 1.0 : 0.0;
        gl_FragColor = vec4(high / 255.0, (code - high * 16.0) * 16.0 / 255.0, mask, 1.0);
      }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  screen.frustumCulled = false;
  const flat = new THREE.Scene().add(screen);
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const paper = document.createElement('canvas');
  let bytes = new Uint8Array(0);

  return {
    /** The packed depth and mask of the scene as `camera` sees it now, `w` x `h`, as a PNG data URL */
    depth(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number): string {
      for (const t of [all, riders, packed]) if (t.width !== w || t.height !== h) t.setSize(w, h);
      const [target, layers, shadows, background] = [gl.getRenderTarget(), camera.layers.mask, gl.shadowMap.needsUpdate, scene.background];
      gl.setRenderTarget(all);
      gl.clear();
      gl.render(scene, camera);
      camera.layers.set(maskLayer);
      scene.background = null;
      gl.setRenderTarget(riders);
      gl.clear();
      gl.render(scene, camera);
      camera.layers.mask = layers;
      scene.background = background;
      material.uniforms.uNear.value = camera.near;
      material.uniforms.uFar.value = camera.far;
      gl.setRenderTarget(packed);
      gl.render(flat, eye);
      if (bytes.length !== w * h * 4) bytes = new Uint8Array(w * h * 4);
      gl.readRenderTargetPixels(packed, 0, 0, w, h, bytes);
      gl.setRenderTarget(target);
      gl.shadowMap.needsUpdate = shadows;
      // the target's rows run up from the bottom, a picture's down from the top
      const image = new ImageData(w, h);
      for (let y = 0; y < h; y++) image.data.set(bytes.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      paper.width = w;
      paper.height = h;
      paper.getContext('2d', { willReadFrequently: true })!.putImageData(image, 0, 0);
      return paper.toDataURL('image/png');
    },
    dispose() {
      for (const t of [all, riders, packed]) {
        t.depthTexture?.dispose();
        t.dispose();
      }
      material.dispose();
      screen.geometry.dispose();
    },
  };
}
