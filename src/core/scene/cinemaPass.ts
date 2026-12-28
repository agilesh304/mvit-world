import * as THREE from 'three';
import { CINE } from '../../teaser/cine';
import { sharedUniforms } from '../world/materials';
import type { FrameChain } from './frame';

/**
 * Cinema, the third graphics choice (a computer's, picked by hand): the frame is drawn once into a wide-range picture and finished in four
 * full-screen passes, so a frame stays within the campus's 60 draw calls: contact shade from the depth (half size), the bright parts taken out
 * and spread (a quarter, then an eighth), and the last one, which lays shade, low mist, glow, a trace of blur as the camera turns, ACES film
 * tones, a soft vignette and a grain of dither over the picture. Smooth and High never load a line of it
 */
export const CINEMA_PASSES = 4;

const FULL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DEPTH_GLSL = /* glsl */ `
  uniform sampler2D tDepth;
  uniform mat4 uProjInv;
  uniform mat4 uProj;
  vec3 viewAt(vec2 uv) {
    vec4 p = uProjInv * vec4(vec3(uv, texture(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERTEX, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

export class CinemaChain implements FrameChain {
  readonly target: THREE.WebGLRenderTarget;
  private readonly ao = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false });
  private readonly bright = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly glow = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly stage = new THREE.Scene();
  private readonly aoPass: THREE.ShaderMaterial;
  private readonly brightPass: THREE.ShaderMaterial;
  private readonly glowPass: THREE.ShaderMaterial;
  private readonly lastPass: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2();
  private readonly before = new THREE.Matrix4();
  private readonly now = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly wasAt = new THREE.Vector3();
  private seen = false;

  constructor(private readonly blur: number) {
    const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: depth });
    const lens = { tDepth: { value: depth }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() } };
    this.aoPass = pass({ ...lens, uTexel: { value: new THREE.Vector2() } }, /* glsl */ `
      varying vec2 vUv;
      uniform vec2 uTexel;
      ${DEPTH_GLSL}
      void main() {
        vec3 p = viewAt(vUv);
        if (p.z < -110.0) { gl_FragColor = vec4(1.0, p.z, 0.0, 1.0); return; }
        // the surface's own slope, off the nearer neighbour on each side so that edges stay clean
        vec3 r = viewAt(vUv + vec2(uTexel.x, 0.0)) - p;
        vec3 l = p - viewAt(vUv - vec2(uTexel.x, 0.0));
        vec3 u = viewAt(vUv + vec2(0.0, uTexel.y)) - p;
        vec3 d = p - viewAt(vUv - vec2(0.0, uTexel.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float turn = grain(gl_FragCoord.xy) * 6.2832;
        float reach = min(0.85 * uProj[1][1] * 0.5 / -p.z, 0.16);
        vec2 span = reach * vec2(uTexel.y == 0.0 ? 1.0 : uTexel.x / uTexel.y, 1.0);
        float shade = 0.0;
        for (int i = 0; i < 10; i++) {
          float k = (float(i) + 0.5) / 10.0;
          float a = turn + float(i) * 2.39996;
          vec3 v = viewAt(vUv + vec2(cos(a), sin(a)) * span * sqrt(k)) - p;
          float vv = dot(v, v);
          shade += max(dot(v, n) - 0.012 + 0.0012 * p.z, 0.0) / (vv + 0.05) * smoothstep(1.7, 0.4, vv);
        }
        gl_FragColor = vec4(max(0.0, 1.0 - shade * 0.115), p.z, 0.0, 1.0);
      }`);
    this.brightPass = pass({ tScene: { value: this.target.texture }, uTexel: { value: new THREE.Vector2() } }, /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tScene;
      uniform vec2 uTexel;
      vec3 over(vec2 at) {
        vec3 c = clamp(texture(tScene, at).rgb, 0.0, 24.0);
        float l = max(c.r, max(c.g, c.b));
        // each tap by its own strength, so one hot pixel never flickers
        return c * smoothstep(0.85, 1.7, l) / (1.0 + l * 0.35);
      }
      void main() {
        vec3 c = over(vUv + uTexel * vec2(-1.0, -1.0)) + over(vUv + uTexel * vec2(1.0, -1.0)) + over(vUv + uTexel * vec2(-1.0, 1.0)) + over(vUv + uTexel * vec2(1.0, 1.0));
        gl_FragColor = vec4(c * 0.25, 1.0);
      }`);
    this.glowPass = pass({ tBright: { value: this.bright.texture }, uTexel: { value: new THREE.Vector2() } }, /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tBright;
      uniform vec2 uTexel;
      void main() {
        vec3 c = texture(tBright, vUv).rgb * 0.7;
        float w = 0.7;
        for (int i = 1; i < 25; i++) {
          float k = float(i) / 25.0;
          float a = float(i) * 2.39996;
          float g = exp(-k * 2.2);
          c += texture(tBright, vUv + vec2(cos(a), sin(a)) * sqrt(k) * 15.0 * uTexel).rgb * g;
          w += g;
        }
        gl_FragColor = vec4(c / w, 1.0);
      }`);
    this.lastPass = pass(
      {
        ...lens,
        tScene: { value: this.target.texture },
        tAo: { value: this.ao.texture },
        tBright: { value: this.bright.texture },
        tGlow: { value: this.glow.texture },
        uAoTexel: { value: new THREE.Vector2() },
        uCamWorld: { value: new THREE.Matrix4() },
        uBefore: { value: this.before },
        uBlur: { value: 0 },
        uSkyHorizon: sharedUniforms.uSkyHorizon,
        uSunDir: sharedUniforms.uSunDir,
        uHaze: sharedUniforms.uHaze,
        uNight: sharedUniforms.uNight,
      },
      /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tScene;
      uniform sampler2D tAo;
      uniform sampler2D tBright;
      uniform sampler2D tGlow;
      uniform vec2 uAoTexel;
      uniform mat4 uCamWorld;
      uniform mat4 uBefore;
      uniform float uBlur;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform float uHaze;
      uniform float uNight;
      ${DEPTH_GLSL}
      void main() {
        vec3 p = viewAt(vUv);
        vec3 c = clamp(texture(tScene, vUv).rgb, 0.0, 40.0);
        vec3 world = (uCamWorld * vec4(p, 1.0)).xyz;
        float g = grain(gl_FragCoord.xy);
        if (uBlur > 0.0) {
          // where this spot stood on the last frame: the campus smears as the camera turns, whoever stands close to it does not
          vec4 q = uBefore * vec4(world, 1.0);
          vec2 move = (vUv - (q.xy / q.w * 0.5 + 0.5)) * uBlur * smoothstep(5.5, 10.0, -p.z);
          move *= min(1.0, 0.022 / max(length(move), 1e-5));
          if (dot(move, move) > 1e-7) {
            float n = 1.0;
            for (int i = 0; i < 6; i++) {
              vec2 at = vUv + move * ((float(i) + g) / 6.0 - 0.5);
              float near = step(5.5, -viewAt(at).z);
              c += clamp(texture(tScene, at).rgb, 0.0, 40.0) * near;
              n += near;
            }
            c /= n;
          }
        }
        float far = -p.z;
        if (far < 850.0) {
          float shade = 0.0;
          float w = 1e-4;
          for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
            vec2 s = texture(tAo, vUv + (vec2(x, y) - 0.5) * uAoTexel).rg;
            float k = 1.0 / (0.02 + abs(s.g - p.z) * 6.0 / (1.0 + far * 0.12));
            shade += s.r * k;
            w += k;
          }
          shade = mix(1.0, shade / w, exp(-far * 0.018));
          c *= mix(vec3(1.0), vec3(shade, shade, pow(shade, 0.92)), 0.9);
          ${CINE ? '' : `// low mist along the ray, thicker by the ground and warmer towards the sun
          vec3 ray = world - uCamWorld[3].xyz;
          float air = max(0.5 * (world.y + uCamWorld[3].y), 0.0);
          float mist = (0.12 + 0.5 * uHaze) * (1.0 - exp(-far * 0.0065 * exp(-air / 15.0)));
          c = mix(c, uSkyHorizon * (1.0 + vec3(1.0, 0.62, 0.28) * pow(max(dot(normalize(ray), uSunDir), 0.0), 5.0) * uHaze), mist);`}
        }
        c += texture(tBright, vUv).rgb * 0.1 + texture(tGlow, vUv).rgb * mix(0.3, 0.42, uNight);
        vec2 e = vUv - 0.5;
        c *= 1.0 - 0.42 * smoothstep(0.16, 0.62, dot(e, e) * 1.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (g - 0.5) / 255.0;
      }`
    );
    // tone mapping belongs to the picture's way to the screen, not to the passes in between
    for (const m of [this.aoPass, this.brightPass, this.glowPass]) m.toneMapped = false;
    this.tri.frustumCulled = false;
    this.stage.add(this.tri);
  }

  private fit(w: number, h: number): void {
    if (this.target.width === w && this.target.height === h) return;
    const part = (n: number) => [Math.max(1, Math.round(w / n)), Math.max(1, Math.round(h / n))] as const;
    this.target.setSize(w, h);
    this.ao.setSize(...part(2));
    this.bright.setSize(...part(4));
    this.glow.setSize(...part(8));
    (this.aoPass.uniforms.uTexel.value as THREE.Vector2).set(1 / w, 1 / h);
    (this.brightPass.uniforms.uTexel.value as THREE.Vector2).set(1 / w, 1 / h);
    (this.glowPass.uniforms.uTexel.value as THREE.Vector2).set(4 / w, 4 / h);
    (this.lastPass.uniforms.uAoTexel.value as THREE.Vector2).set(2 / w, 2 / h);
  }

  private draw(gl: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.tri.material = m;
    gl.setRenderTarget(to);
    gl.render(this.stage, this.flat);
  }

  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    gl.getDrawingBufferSize(this.size);
    this.fit(this.size.x, this.size.y);
    // the whole frame counted together, not its last pass alone
    const { autoReset } = gl.info;
    gl.info.autoReset = false;
    gl.info.reset();
    try {
      gl.setRenderTarget(this.target);
      gl.render(scene, camera);
      const u = this.lastPass.uniforms;
      (u.uProj.value as THREE.Matrix4).copy(camera.projectionMatrix);
      (u.uProjInv.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
      (u.uCamWorld.value as THREE.Matrix4).copy(camera.matrixWorld);
      this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.eye.setFromMatrixPosition(camera.matrixWorld);
      // a cut or a jump across the campus is not a movement
      u.uBlur.value = this.seen && this.eye.distanceToSquared(this.wasAt) < 9 ? this.blur : 0;
      this.draw(gl, this.aoPass, this.ao);
      this.draw(gl, this.brightPass, this.bright);
      this.draw(gl, this.glowPass, this.glow);
      this.draw(gl, this.lastPass, null);
      this.before.copy(this.now);
      this.wasAt.copy(this.eye);
      this.seen = true;
    } finally {
      gl.setRenderTarget(null);
      gl.info.autoReset = autoReset;
    }
  }

  dispose(): void {
    this.target.depthTexture?.dispose();
    for (const t of [this.target, this.ao, this.bright, this.glow]) t.dispose();
    for (const m of [this.aoPass, this.brightPass, this.glowPass, this.lastPass]) m.dispose();
    this.tri.geometry.dispose();
  }
}
