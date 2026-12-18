import * as THREE from 'three';
import type { ZoneSpec } from '../../perf/detailZones';
import { COURSE, HOME, START, STONE } from './rules';

/**
 * What Oru Kal draws: two draw calls, both only near the stone (`stoneZone`).
 * - `oru-kal-stone`: the stone, a lump of red laterite. Warm orange-red against the grey-beige concrete, with a little glow of its own
 *   so it still reads at dusk.
 * - `oru-kal-marks`: everything flat on the road, in one mesh: the chalk cross at the start, the chalk rings at home, and, following the
 *   stone (`aFollow`, moved by `uStone` in the shader), its ground shadow and a yellow ring round it that says "this one" from afar.
 */

/** The avenue's concrete (terrain.ts: the third road ribbon, 0.05 + 2 x 0.004) */
export const ROAD_Y = 0.058;
/** The course as a sphere: the marks' bounds for frustum culling (their moving parts are placed in the shader) */
const COURSE_SPHERE = { x: (COURSE.minX + COURSE.maxX) / 2, z: COURSE.z, radius: (COURSE.maxX - COURSE.minX) / 2 + 2 };
/**
 * Both meshes are drawn while the camera is near the **stone** (Full, Fast): StoneLayer moves the zone with it. Its chalk is drawn then too,
 * which is when it matters (the cross under a stone waiting on it, the ring ahead of one on its way home)
 */
export const stoneZone = (): ZoneSpec => ({ x: START.x, y: 0.4, z: START.z, radius: 2.5, reach: [34, 24] });
/** How flat the chip is (its height over its width), and its centre over the road when it lies still */
const CHIP = { long: 1.3, flat: 0.42 } as const;
export const STONE_LIFT = STONE.radius * CHIP.flat;

/** Bright, saturated laterite: it pops on the beige-grey concrete by colour, since it is small */
const LATERITE = ['#d9582b', '#e46a30', '#c84b22', '#ec7a3c', '#d35f2c'];

/** A flat, irregular chip: about 80 triangles, flat-shaded facets, seeded so it is the same stone every visit */
export function createStoneMesh(): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(STONE.radius, 1);
  const pos = g.attributes.position;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // the same jitter for every copy of a corner (the polyhedron repeats them per face), so the facets close
  const moved = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    let m = moved.get(key);
    if (!m) {
      const k = 0.78 + rnd() * 0.34;
      m = [pos.getX(i) * k * CHIP.long, pos.getY(i) * (0.85 + rnd() * 0.3) * CHIP.flat, pos.getZ(i) * k];
      moved.set(key, m);
    }
    pos.setXYZ(i, m[0], m[1], m[2]);
  }
  // a colour per facet, lighter on top where the sun dried it
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let f = 0; f < pos.count; f += 3) {
    c.set(LATERITE[Math.floor(rnd() * LATERITE.length)]);
    const top = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3 / STONE.radius;
    c.offsetHSL(0, 0, top * 0.2);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: new THREE.Color('#5c1c06') });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'oru-kal-stone';
  mesh.position.set(START.x, ROAD_Y + STONE_LIFT, START.z);
  return mesh;
}

/** The marks' uniforms: the stone's x, z, the ring's strength, and the chevron over the stone (its height, its strength) */
export interface MarksUniforms {
  uStone: { value: THREE.Vector2 };
  uRing: { value: number };
  uMark: { value: THREE.Vector2 };
}
/**
 * The chevron's height over the road: just over the stone, so it points at it rather than at the road beyond. It is drawn in front of
 * everything (its depth is the near plane), so a stone at the feet, behind the body from the follow camera, still shows where it is
 */
export const MARK_HEIGHT = 0.42;

/** Chalk on the road, plus the stone's shadow and ring (one draw call, about 300 triangles) */
export function createStoneMarks(): { mesh: THREE.Mesh; uniforms: MarksUniforms } {
  const pos: number[] = [];
  const col: number[] = [];
  const follow: number[] = [];
  const idx: number[] = [];
  const CHALK = new THREE.Color('#f4f1e8');
  const RING = new THREE.Color('#ffd23a');
  const SHADOW = new THREE.Color('#1c1712');
  const quad = (pts: Array<[number, number]>, y: number, c: THREE.Color, a: number, f: number) => {
    const b = pos.length / 3;
    for (const [x, z] of pts) {
      pos.push(x, y, z);
      col.push(c.r, c.g, c.b, a);
      follow.push(f);
    }
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  /** a flat band from (x0, z0) to (x1, z1) */
  const bar = (x0: number, z0: number, x1: number, z1: number, w: number, y: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0) || 1;
    const nx = (-(z1 - z0) / l) * (w / 2);
    const nz = ((x1 - x0) / l) * (w / 2);
    quad([[x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz]], y, CHALK, 0.78, 0);
  };
  /** a ring between r0 and r1 round (cx, cz), alpha a0 inside and a1 outside */
  const ring = (cx: number, cz: number, r0: number, r1: number, y: number, c: THREE.Color, a0: number, a1: number, f: number, seg = 40) => {
    const b = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      pos.push(cx + Math.cos(t) * r0, y, cz + Math.sin(t) * r0, cx + Math.cos(t) * r1, y, cz + Math.sin(t) * r1);
      col.push(c.r, c.g, c.b, a0, c.r, c.g, c.b, a1);
      follow.push(f, f);
      if (i < seg) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2, b + i * 2 + 3, b + i * 2 + 2);
    }
  };
  const y = ROAD_Y + 0.012;
  // the start: a chalk cross, and a line across the road behind it
  bar(START.x - 0.45, START.z - 0.45, START.x + 0.45, START.z + 0.45, 0.09, y);
  bar(START.x - 0.45, START.z + 0.45, START.x + 0.45, START.z - 0.45, 0.09, y);
  bar(START.x - 1.6, COURSE.z - COURSE.half + 0.3, START.x - 1.6, COURSE.z + COURSE.half - 0.3, 0.1, y);
  // home: the ring the stone must stop in, a small bull's eye, and a chalk arrow pointing in
  ring(HOME.x, HOME.z, HOME.r - 0.1, HOME.r, y, CHALK, 0.8, 0.8, 0, 48);
  ring(HOME.x, HOME.z, 0.32, 0.4, y, CHALK, 0.75, 0.75, 0, 24);
  bar(HOME.x - HOME.r - 2.4, HOME.z, HOME.x - HOME.r - 0.5, HOME.z, 0.09, y);
  bar(HOME.x - HOME.r - 0.5, HOME.z, HOME.x - HOME.r - 0.95, HOME.z + 0.4, 0.09, y);
  bar(HOME.x - HOME.r - 0.5, HOME.z, HOME.x - HOME.r - 0.95, HOME.z - 0.4, 0.09, y);
  // following the stone (centred on 0, 0): the shadow, soft at its rim, then the yellow ring, soft both sides
  ring(0, 0, 0, STONE.radius * 1.5, y + 0.004, SHADOW, 0.55, 0, 1, 16);
  ring(0, 0, 0.19, 0.24, y + 0.006, RING, 0, 1, 2, 24);
  ring(0, 0, 0.24, 0.3, y + 0.006, RING, 1, 0, 2, 24);
  // the chevron over the stone, pointing down at it: a dark rim, the yellow in front (x, y in view space, z its depth nudge; aFollow 3)
  const chevron = (w: number, h: number, dz: number, c: THREE.Color, a: number) => {
    const b = pos.length / 3;
    pos.push(-w, h, dz, w, h, dz, 0, 0, dz, -w * 0.45, h, dz, w * 0.45, h, dz, 0, h * 0.45, dz);
    for (let k = 0; k < 6; k++) {
      col.push(c.r, c.g, c.b, a);
      follow.push(3);
    }
    // the outline triangle less a notch on top, so it reads as a chevron, not a flag
    idx.push(b, b + 3, b + 5, b + 5, b + 2, b, b + 4, b + 1, b + 2, b + 2, b + 5, b + 4);
  };
  chevron(0.1, 0.13, 0, SHADOW, 0.75);
  chevron(0.075, 0.1, 0.008, RING, 1);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setAttribute('aFollow', new THREE.Float32BufferAttribute(follow, 1));
  g.setIndex(idx);
  // the parts that follow the stone sit at the origin in the buffer: the bounds are the course's
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(COURSE_SPHERE.x, 0, COURSE_SPHERE.z), COURSE_SPHERE.radius);
  const uniforms: MarksUniforms = { uStone: { value: new THREE.Vector2(START.x, START.z) }, uRing: { value: 0.6 }, uMark: { value: new THREE.Vector2(MARK_HEIGHT, 0) } };
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFollow;\nuniform vec2 uStone;\nuniform float uRing;\nuniform vec2 uMark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aFollow > 0.5) { transformed.x += uStone.x; transformed.z += uStone.y; }')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR_ALPHA\nif (aFollow > 2.5) vColor.a *= uMark.y;\nelse if (aFollow > 1.5) vColor.a *= uRing;\n#endif')
      // the chevron faces the camera: its corners are offsets in view space round the point over the stone
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nif (aFollow > 2.5) {\n  mvPosition = modelViewMatrix * vec4(uStone.x, uMark.x, uStone.y, 1.0);\n  mvPosition.xyz += position;\n  gl_Position = projectionMatrix * mvPosition;\n  gl_Position.z = (-0.99 - position.z) * gl_Position.w; // on the near plane: in front of the legs that hide the stone\n}'
      );
  };
  material.customProgramCacheKey = () => 'oru-kal-marks';
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'oru-kal-marks';
  mesh.renderOrder = 2;
  return { mesh, uniforms };
}
