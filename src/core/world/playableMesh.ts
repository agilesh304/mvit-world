import * as THREE from 'three';
import type { Playable } from './playables';

/**
 * The rings where something can be played: a line on the ground, a slow ripple running out of it, a low glow that stands on it and a small
 * diamond over it, for all of them in one instanced mesh. One draw call, about 170 triangles each. The glow and the diamond step back as the
 * player comes close (the thing itself is in front of them then), and the whole mark fades out in the distance
 */
const SEG = 28;
const BEAM = 2.6;
export const MARK_HEIGHT = 2.9;

/** `aPart`: 0 the ring, 1 the ripple, 2 the glow, 3 the diamond; `aFade`: the paint's strength there */
export function playableGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const part: number[] = [];
  const fade: number[] = [];
  const idx: number[] = [];
  const strip = (kind: number, r0: number, y0: number, a0: number, r1: number, y1: number, a1: number, seg = SEG) => {
    const base = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(t) * r0, y0, Math.sin(t) * r0, Math.cos(t) * r1, y1, Math.sin(t) * r1);
      part.push(kind, kind);
      fade.push(a0, a1);
      if (i < seg) idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2, base + i * 2 + 3, base + i * 2 + 2);
    }
  };
  // radius 1 is the ring's own: the instance scales it
  strip(0, 0.9, 0, 0, 0.94, 0, 1);
  strip(0, 0.94, 0, 1, 1, 0, 1);
  strip(0, 1, 0, 1, 1.04, 0, 0);
  strip(1, 0.86, 0, 0, 1, 0, 1);
  strip(2, 0.97, 0, 0.42, 0.97, 1, 0, 20);
  // the diamond: two pyramids round the mark's height, its own size whatever the ring's (the shader undoes the scale)
  strip(3, 0, -0.17, 1, 0.11, 0, 1, 4);
  strip(3, 0.11, 0, 1, 0, 0.17, 0.8, 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  g.setIndex(idx);
  return g;
}

const VERT = /* glsl */ `
  attribute float aPart;
  attribute float aFade;
  uniform float uTime;
  uniform vec3 uPlayer;
  uniform vec3 uEye;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec3 at = instanceMatrix[3].xyz;
    float ring = length(instanceMatrix[0].xyz);
    float beat = fract(uTime * 0.42 + at.x * 0.13);
    float near = smoothstep(1.6, 6.5, distance(uPlayer.xz, at.xz));
    float far = 1.0 - smoothstep(70.0, 105.0, distance(uEye.xz, at.xz));
    vec3 p = position;
    float a = aFade;
    if (aPart < 0.5) {
      p.xz *= ring;
      a *= 0.92;
    } else if (aPart < 1.5) {
      p.xz *= ring * mix(1.0, 1.55, beat);
      a *= (1.0 - beat) * 0.6;
    } else if (aPart < 2.5) {
      p.xz *= ring;
      p.y *= ${BEAM.toFixed(2)};
      a *= near * (0.8 + 0.2 * sin(uTime * 2.2 + at.z));
    } else {
      float s = uTime * 1.1;
      p.xz = mat2(cos(s), -sin(s), sin(s), cos(s)) * p.xz;
      // a little larger far away, so it stays a mark and not a speck
      p *= 1.0 + 1.6 * smoothstep(14.0, 60.0, distance(uEye, at));
      p.y += ${MARK_HEIGHT.toFixed(2)} + 0.08 * sin(uTime * 2.0 + at.x);
      a *= mix(0.0, 0.95, near);
    }
    vColor = instanceColor * (aPart > 2.5 ? 0.82 + 0.3 * step(0.0, position.y) : 1.0);
    vAlpha = a * far;
    gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.0);
  }
`;
const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.004) discard;
    gl_FragColor = vec4(vColor, vAlpha);
    #include <colorspace_fragment>
  }
`;

export interface PlayableMesh {
  mesh: THREE.InstancedMesh;
  uniforms: { uTime: { value: number }; uPlayer: { value: THREE.Vector3 }; uEye: { value: THREE.Vector3 } };
  /** puts a mark on the ground at height `y` */
  place(i: number, p: Pick<Playable, 'x' | 'z' | 'ring' | 'colour'>, y: number): void;
  dispose(): void;
}

export function createPlayableMesh(count: number): PlayableMesh {
  const uniforms = { uTime: { value: 0 }, uPlayer: { value: new THREE.Vector3(0, 0, 1e4) }, uEye: { value: new THREE.Vector3() } };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
  const mesh = new THREE.InstancedMesh(playableGeometry(), material, count);
  mesh.name = 'playable-rings';
  mesh.renderOrder = 7;
  mesh.frustumCulled = false; // they stand all over the campus
  const colour = new THREE.Color();
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, m.makeTranslation(0, -500, 0));
    mesh.setColorAt(i, colour.set('#ffffff'));
  }
  return {
    mesh,
    uniforms,
    place(i, p, y) {
      mesh.setMatrixAt(i, m.makeScale(p.ring, 1, p.ring).setPosition(p.x, y + 0.05, p.z));
      mesh.setColorAt(i, colour.set(p.colour));
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
