import * as THREE from 'three';

/**
 * Everything small that moves in Last Bench Dodge, in ONE instanced draw call (`class-dodge-fx`): the chalk and the duster in flight,
 * each throw's telegraph (a dotted arc from the hand to where it lands, filling in through the wind-up, coloured by kind), the chalk
 * puffs, the Notebook Cover in the hero's hands, and the lecturers' soft contact shadows on the podium (the room has no shadow pass).
 *
 * One unit box per instance, unlit (the telegraphs must read in any light), with a colour and an alpha each: alpha below zero draws the
 * box's top as a soft round blob of that strength (a contact shadow), above zero as solid. Drawn after the room, no depth write.
 */
export const FX_MAX = 96;

const vertex = /* glsl */ `
attribute vec3 iColor;
attribute float iAlpha;
varying vec3 vColor;
varying float vAlpha;
varying vec2 vUv;
void main() {
  vColor = iColor;
  vAlpha = iAlpha;
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const fragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying vec2 vUv;
void main() {
  float a = vAlpha;
  if (a < 0.0) a = -a * (1.0 - smoothstep(0.12, 0.5, length(vUv - 0.5)));
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class DodgeFx {
  readonly mesh: THREE.InstancedMesh;
  private readonly colour: THREE.InstancedBufferAttribute;
  private readonly alpha: THREE.InstancedBufferAttribute;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor() {
    const g = new THREE.BoxGeometry(1, 1, 1);
    this.colour = new THREE.InstancedBufferAttribute(new Float32Array(FX_MAX * 3), 3);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(FX_MAX), 1);
    this.colour.setUsage(THREE.DynamicDrawUsage);
    this.alpha.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iColor', this.colour);
    g.setAttribute('iAlpha', this.alpha);
    const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false });
    material.name = 'class-dodge-fx';
    this.mesh = new THREE.InstancedMesh(g, material, FX_MAX);
    this.mesh.name = 'class-dodge-fx';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.count = 0;
  }

  begin(): void {
    this.n = 0;
  }

  /** A box at `at` (world), sized `size`, turned by Euler angles, in a colour; alpha < 0: a soft blob of that strength */
  add(at: THREE.Vector3Like, size: readonly [number, number, number], colour: THREE.ColorRepresentation, alpha = 1, rot: readonly [number, number, number] = [0, 0, 0]): void {
    if (this.n >= FX_MAX) return;
    this.m.compose(this.p.set(at.x, at.y, at.z), this.q.setFromEuler(this.e.set(rot[0], rot[1], rot[2])), this.s.set(size[0], size[1], size[2]));
    this.mesh.setMatrixAt(this.n, this.m);
    this.c.set(colour);
    this.colour.setXYZ(this.n, this.c.r, this.c.g, this.c.b);
    this.alpha.setX(this.n, alpha);
    this.n++;
  }

  /** Same, from a matrix (a piece held in a posed hand) */
  addMatrix(m: THREE.Matrix4, colour: THREE.ColorRepresentation, alpha = 1): void {
    if (this.n >= FX_MAX) return;
    this.mesh.setMatrixAt(this.n, m);
    this.c.set(colour);
    this.colour.setXYZ(this.n, this.c.r, this.c.g, this.c.b);
    this.alpha.setX(this.n, alpha);
    this.n++;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.colour.needsUpdate = true;
    this.alpha.needsUpdate = true;
    this.mesh.visible = this.n > 0;
  }

  get count(): number {
    return this.n;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

/** The telegraphs' colours, by kind: the lob in the HUD's gold, a straight in chalk white, the duster in crimson */
export const FX_COLOURS = { lob: '#f0c040', straight: '#f6f4ee', duster: '#ff3d5a', chalk: '#f6f4ee', duster0: '#8a6236', felt: '#3b4148', puff: '#ffffff', notebook: '#24407a', page: '#f2efe6', shadow: '#000000' } as const;
