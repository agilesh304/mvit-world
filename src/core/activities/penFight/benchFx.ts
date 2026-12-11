import * as THREE from 'three';

const MAX_TRIS = 700;

/** Everything flat that comes and goes on the slab (shadows, arrow, dust): rebuilt each frame into one mesh, so it is always one draw call */
export class BenchFx {
  readonly mesh: THREE.Mesh;
  private readonly pos = new THREE.BufferAttribute(new Float32Array(MAX_TRIS * 9), 3);
  private readonly col = new THREE.BufferAttribute(new Float32Array(MAX_TRIS * 12), 4);
  private n = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos.setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', this.col.setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.4);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.name = 'pen-fight-fx';
    this.mesh.renderOrder = 8;
  }

  begin(): void {
    this.n = 0;
  }

  private v(x: number, y: number, z: number, c: THREE.Color, a: number): void {
    this.pos.setXYZ(this.n, x, y, z);
    this.col.setXYZW(this.n, c.r, c.g, c.b, a);
    this.n++;
  }

  /** Corners [x, z] on height y with an alpha each */
  quad(p: ReadonlyArray<readonly [number, number]>, y: number, c: THREE.Color, a: readonly [number, number, number, number]): void {
    if (this.n + 6 > MAX_TRIS * 3) return;
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(p[i][0], y, p[i][1], c, a[i]);
  }

  /** Straight band from (x0, z0) to (x1, z1) */
  line(x0: number, z0: number, x1: number, z1: number, width: number, y: number, c: THREE.Color, a0: number, a1 = a0): void {
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < 1e-5) return;
    const [nx, nz] = [(-(z1 - z0) / l) * width * 0.5, ((x1 - x0) / l) * width * 0.5];
    this.quad([[x0 + nx, z0 + nz], [x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz]], y, c, [a0, a0, a1, a1]);
  }

  /** Rounded bar around a pen, from `inner` to `outer` away from its axis, with an alpha at each rim */
  halo(x: number, z: number, angle: number, half: number, inner: number, outer: number, y: number, c: THREE.Color, aIn: number, aOut: number): void {
    const SEG = 20;
    const [ax, az] = [Math.cos(angle), -Math.sin(angle)];
    const at = (i: number, r: number): [number, number] => {
      const t = (i / SEG) * Math.PI * 2;
      const [u, w] = [Math.cos(t) * r + Math.sign(Math.cos(t)) * half * (Math.abs(Math.cos(t)) < 1e-6 ? 0 : 1), Math.sin(t) * r];
      return [x + ax * u - az * w, z + az * u + ax * w];
    };
    for (let i = 0; i < SEG; i++) this.quad([at(i, inner), at(i, outer), at(i + 1, outer), at(i + 1, inner)], y, c, [aIn, aOut, aOut, aIn]);
  }

  end(): void {
    this.mesh.geometry.setDrawRange(0, this.n);
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.pos.clearUpdateRanges();
    this.pos.addUpdateRange(0, this.n * 3);
    this.pos.needsUpdate = true;
    this.col.clearUpdateRanges();
    this.col.addUpdateRange(0, this.n * 4);
    this.col.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
