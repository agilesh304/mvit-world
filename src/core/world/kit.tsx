import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries as mergeGeometriesRaw } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Text, useTexture } from '@react-three/drei';
import type { WorldPalette } from './palette';
import {
  getApjPlazaTexture,
  getAsphaltTexture,
  getBackdropFacadeTexture,
  getContactAoTexture,
  getCorrugatedRoofMaps,
  getCourtyardRadialPaverTexture,
  getGateConcreteTexture,
  getParkingLotTexture,
  getSoffitRafterTexture,
  getSolarBankTexture,
  getTerracottaRoofTexture,
  getWindowMullionTexture,
} from './textures';
import {
  APJ_SPACE_SPEC,
  AUDITORIUM_SPEC,
  CENTRAL_CORE_SPEC,
  COMPOUND_WALL_PATHS,
  COURTYARD_SPEC,
  ENTRANCE_ARCH_SPEC,
  GAZEBO_SPEC,
  HOSTEL_BACKDROP_BLOCKS,
  LAMP_POST_POSITIONS,
  LEFT_STAIRWELL_LOCAL,
  LEFT_WING_COMPLEX,
  RIGHT_CRIMSON_STAIR_LOCAL,
  RIGHT_STAIRWELL_LOCAL,
  RIGHT_WING_COMPLEX,
  ROAD_SPLINES,
  ROTUNDA_SPEC,
  SATELLITE_CALIBRATION,
  SIDEWALK_SPLINES,
  SMVMCH_BACKDROP_BLOCKS,
} from './layout';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Null-safe merge. three's mergeGeometries returns `null` when indexed primitives (Circle/Box/Cylinder)
 * are mixed with non-indexed ones (spline ribbons), and a <mesh geometry={null}> makes the renderer throw
 * every frame, blanking the ENTIRE canvas. Normalize mixed inputs, and never hand `null` to a mesh.
 */
function mergeGeometries(parts: THREE.BufferGeometry[], useGroups = false): THREE.BufferGeometry {
  const mixed = parts.some((p) => p.index) && parts.some((p) => !p.index);
  const inputs = mixed ? parts.map((p) => (p.index ? p.toNonIndexed() : p)) : parts;
  const merged = mergeGeometriesRaw(inputs, useGroups) as THREE.BufferGeometry | null;
  if (mixed) inputs.forEach((g, i) => g !== parts[i] && g.dispose());
  if (!merged) {
    console.error('[kit] mergeGeometries failed (incompatible attributes); skipping this mesh.');
    return new THREE.BufferGeometry();
  }
  return merged;
}

function withVertexColor(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Build flat ribbon BufferGeometry along a 2D CatmullRom spline (normals +Y, zero Z-fighting) */
function buildSplineRibbonGeometry(
  points2D: [number, number][],
  width: number,
  y: number,
  samples: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points2D.map(([x, z]) => new THREE.Vector3(x, y, z)),
    false,
    'centripetal'
  );
  const pts = curve.getPoints(samples);
  const halfW = width / 2;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const leftPts: THREE.Vector3[] = [];
  const rightPts: THREE.Vector3[] = [];
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i < pts.length; i++) {
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(pts.length - 1, i + 1)];
    tangent.subVectors(pNext, pPrev).normalize();
    // (+tangent.z, 0, -tangent.x) gives true left so CCW triangles (l0, r0, l1) face +Y upward!
    side.set(tangent.z, 0, -tangent.x);

    leftPts.push(pts[i].clone().addScaledVector(side, halfW));
    rightPts.push(pts[i].clone().addScaledVector(side, -halfW));
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const l0 = leftPts[i];
    const r0 = rightPts[i];
    const l1 = leftPts[i + 1];
    const r1 = rightPts[i + 1];

    const u0 = i / (pts.length - 1);
    const u1 = (i + 1) / (pts.length - 1);

    // Triangle 1: l0, r0, l1 (CCW looking down +Y)
    positions.push(l0.x, y, l0.z, r0.x, y, r0.z, l1.x, y, l1.z);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(0, u0 * 6, 1, u0 * 6, 0, u1 * 6);

    // Triangle 2: r0, r1, l1
    positions.push(r0.x, y, r0.z, r1.x, y, r1.z, l1.x, y, l1.z);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(1, u0 * 6, 1, u1 * 6, 0, u1 * 6);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/** Sample a 2D polyline into uniform wall bay spans for dwarf walls, pillars, and railings */
function samplePolylineSpans(
  points: [number, number][],
  maxSpanLength = 4.2
): Array<{ x0: number; z0: number; x1: number; z1: number; cx: number; cz: number; len: number; rotY: number }> {
  const spans: Array<{
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    cx: number;
    cz: number;
    len: number;
    rotY: number;
  }> = [];

  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const segLen = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.round(segLen / maxSpanLength));
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const x0 = ax + (bx - ax) * t0;
      const z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1;
      const z1 = az + (bz - az) * t1;
      const dx = x1 - x0;
      const dz = z1 - z0;
      spans.push({
        x0,
        z0,
        x1,
        z1,
        cx: (x0 + x1) / 2,
        cz: (z0 + z1) / 2,
        len: Math.hypot(dx, dz),
        rotY: Math.atan2(-dz, dx),
      });
    }
  }
  return spans;
}

function createStripedLawnTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#74a84f' : '#5e9140';
    ctx.fillRect(i * sw, 0, sw, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStoneSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2a2b2e';
  ctx.fillRect(0, 0, 1024, 320);

  const rand = mulberry32(417);
  for (let y = 0; y < 320; y += 24) {
    let x = 0;
    while (x < 1024) {
      const w = 85 + rand() * 130;
      const v = 36 + Math.round(rand() * 14);
      ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
      ctx.fillRect(x + 2, y + 2, w - 4, 20);
      x += w;
    }
  }

  // Generous 96px left/right margins so zero characters are ever clipped
  ctx.fillStyle = 'rgba(16, 18, 22, 0.5)';
  ctx.fillRect(96, 48, 832, 224);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
  ctx.font = '700 44px "Space Grotesk", "DM Sans", sans-serif';
  ctx.fillText('MANAKULA VINAYAGAR', 514, 124, 800);
  ctx.font = '700 38px "Space Grotesk", "DM Sans", sans-serif';
  ctx.fillText('INSTITUTE OF TECHNOLOGY', 514, 186, 800);

  const grad = ctx.createLinearGradient(0, 90, 0, 220);
  grad.addColorStop(0, '#f4f6f9');
  grad.addColorStop(0.55, '#dce1e8');
  grad.addColorStop(1, '#b6bec9');
  ctx.fillStyle = grad;
  ctx.font = '700 44px "Space Grotesk", "DM Sans", sans-serif';
  ctx.fillText('MANAKULA VINAYAGAR', 512, 120, 800);
  ctx.font = '700 38px "Space Grotesk", "DM Sans", sans-serif';
  ctx.fillText('INSTITUTE OF TECHNOLOGY', 512, 182, 800);

  ctx.fillStyle = '#9e1f2c';
  ctx.fillRect(292, 228, 440, 7);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLightPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255, 214, 138, 0.56)');
  grad.addColorStop(0.45, 'rgba(255, 198, 108, 0.24)');
  grad.addColorStop(1, 'rgba(255, 188, 90, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Mounted ONLY when ?debug=map is active to calibrate footprint against satellite imagery */
export const SatelliteCalibrationPlane: React.FC = () => {
  const texture = useTexture(SATELLITE_CALIBRATION.url);
  texture.colorSpace = THREE.SRGBColorSpace;

  return (
    <mesh
      position={SATELLITE_CALIBRATION.position}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={5}
    >
      <planeGeometry args={[SATELLITE_CALIBRATION.width, SATELLITE_CALIBRATION.depth]} />
      <meshBasicMaterial map={texture} transparent opacity={0.45} depthWrite={false} />
    </mesh>
  );
};

export const SkyDome: React.FC<{ palette: WorldPalette }> = ({ palette }) => {
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color(palette.skyTop) },
      uHorizon: { value: new THREE.Color(palette.skyHorizon) },
    }),
    []
  );

  useLayoutEffect(() => {
    uniforms.uTop.value.set(palette.skyTop);
    uniforms.uHorizon.value.set(palette.skyHorizon);
  }, [palette.skyTop, palette.skyHorizon, uniforms]);

  return (
    <mesh scale={[720, 720, 720]} frustumCulled={false}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vWorldPos;
          void main() {
            vWorldPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          varying vec3 vWorldPos;
          void main() {
            float h = clamp(normalize(vWorldPos).y * 1.45 + 0.08, 0.0, 1.0);
            vec3 col = mix(uHorizon, uTop, pow(h, 0.72));
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};

export const CourtyardAndAPJ: React.FC<{ palette: WorldPalette; shadows: boolean }> = ({
  palette,
  shadows,
}) => {
  const [cx, cy, cz] = COURTYARD_SPEC.center;
  const [px, py, pz] = APJ_SPACE_SPEC.secondPlazaCenter;

  const stoneDiscsRef = useRef<THREE.InstancedMesh>(null);
  const benchRef = useRef<THREE.InstancedMesh>(null);

  const courtyardRadialTex = useMemo(() => getCourtyardRadialPaverTexture(), []);
  const apjPlazaTex = useMemo(() => getApjPlazaTexture(), []);
  const stripedLawnTex = useMemo(() => createStripedLawnTexture(), []);

  // Merged Concrete-and-Teak Bench geometry (1 InstancedMesh draw call for all 8 benches)
  const benchGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, hex: string) => {
      const vg = withVertexColor(g, hex);
      vg.translate(x, y, z);
      parts.push(vg);
    };
    add(new THREE.BoxGeometry(0.18, 0.34, 0.44), -0.58, 0.17, 0, '#c9c3b8');
    add(new THREE.BoxGeometry(0.18, 0.34, 0.44), 0.58, 0.17, 0, '#c9c3b8');
    add(new THREE.BoxGeometry(1.66, 0.1, 0.54), 0, 0.39, 0, '#9b6a44');
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // MVIT Notice Board & Directional Signpost near Courtyard-to-APJ walkway (1 merged draw call)
  const noticeBoardGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, hex: string) => {
      const vg = withVertexColor(g, hex);
      vg.translate(x, y, z);
      parts.push(vg);
    };
    add(new THREE.BoxGeometry(0.12, 2.0, 0.12), -0.95, 1.0, 0, '#4a4f58');
    add(new THREE.BoxGeometry(0.12, 2.0, 0.12), 0.95, 1.0, 0, '#4a4f58');
    add(new THREE.BoxGeometry(2.1, 1.15, 0.12), 0, 1.48, 0, '#9c2932');
    add(new THREE.BoxGeometry(1.88, 0.92, 0.15), 0, 1.48, 0.01, '#f4efe4');
    add(new THREE.BoxGeometry(2.22, 0.12, 0.24), 0, 2.1, 0, '#d9d4c7');
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // Sweeping APJ Space Sandstone-Terracotta Paved Plaza connecting Courtyard +X rim smoothly around 2nd Plaza
  const apjTerraceGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(6.5, 9.8);
    shape.quadraticCurveTo(14.0, 10.6, 22.8, 9.4);
    shape.quadraticCurveTo(29.8, 7.6, 30.2, 1.8);
    shape.quadraticCurveTo(29.4, -4.4, 23.0, -6.2);
    shape.quadraticCurveTo(16.2, -5.8, 10.2, -5.2);
    shape.quadraticCurveTo(7.4, -1.8, 6.5, 9.8);

    const geo = new THREE.ShapeGeometry(shape, 24);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  // Elongated Trapezoidal Planter Island + 3 Circular Stone Tree Rings + Ornamental Shrubs (1 merged draw call)
  const apjPlanterGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    // Trapezoidal planter curb (#e8e4dc) & lush lawn bed (#6ca04d) centered along x: +9.5..+19.0, z: +1.5..-1.2
    const outer = new THREE.Shape();
    outer.moveTo(-4.8, -1.35);
    outer.lineTo(4.8, -0.95);
    outer.lineTo(4.8, 0.95);
    outer.lineTo(-4.8, 1.35);
    outer.closePath();

    const curbGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.32, bevelEnabled: false });
    curbGeo.rotateX(-Math.PI / 2);
    parts.push(withVertexColor(curbGeo, '#e8e4dc'));

    const inner = new THREE.Shape();
    inner.moveTo(-4.45, -1.03);
    inner.lineTo(4.45, -0.65);
    inner.lineTo(4.45, 0.65);
    inner.lineTo(-4.45, 1.03);
    inner.closePath();
    const lawnGeo = new THREE.ShapeGeometry(inner, 4);
    lawnGeo.rotateX(-Math.PI / 2);
    lawnGeo.translate(0, 0.33, 0);
    parts.push(withVertexColor(lawnGeo, '#6ca04d'));

    // 3 evenly spaced circular stone tree rings + compact ornamental shrubs
    for (const rx of [-2.9, 0, 2.9]) {
      const ring = new THREE.CylinderGeometry(0.85, 0.9, 0.14, 12);
      ring.translate(rx, 0.38, 0);
      parts.push(withVertexColor(ring, '#dcd8cf'));

      const shrub = new THREE.IcosahedronGeometry(0.68, 0);
      shrub.scale(1, 0.85, 1);
      shrub.translate(rx, 0.72, 0);
      parts.push(withVertexColor(shrub, '#4f863d'));
    }

    const merged = mergeGeometries(parts, false);
    merged.rotateY(0.18);
    merged.translate(14.25, 0, 0.15);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // 4 Concentric Stepped Curved Concrete Amphitheater Seating Arcs + Curved Footpaths + Courtyard-Rotunda Walkway (1 mesh)
  const apjStepsAndPathsGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const startAng = -0.96; // ~ -55 deg
    const endAng = 1.13; // ~ +65 deg

    // 4 stepped amphitheater seating arcs hugging +Z/+X east arc of 2nd Plaza (r=4.8..7.6)
    for (let tier = 0; tier < 4; tier++) {
      const rIn = 4.8 + tier * 0.7;
      const rOut = rIn + 0.68;
      const arc = new THREE.Shape();
      const segs = 16;
      for (let i = 0; i <= segs; i++) {
        const a = startAng + (endAng - startAng) * (i / segs);
        const x = Math.cos(a) * rOut;
        const y = Math.sin(a) * rOut;
        if (i === 0) arc.moveTo(x, y);
        else arc.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const a = startAng + (endAng - startAng) * (i / segs);
        arc.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      arc.closePath();

      const treadH = (tier + 1) * 0.24;
      const extr = new THREE.ExtrudeGeometry(arc, { depth: treadH, bevelEnabled: false });
      extr.rotateX(-Math.PI / 2);
      const colored = withVertexColor(extr, tier % 2 === 0 ? '#d5d1c9' : '#c9c4bb');
      colored.translate(px, 0.02, pz);
      parts.push(colored);
    }

    // Curved concrete footpaths leading outward from APJ Space & Courtyard-to-Rotunda walkway
    const pathA = buildSplineRibbonGeometry(
      [
        [18.5, 4.0],
        [24.0, 4.2],
        [29.5, 3.2],
        [33.5, 0.5],
      ],
      1.2,
      0.048,
      14
    );
    parts.push(withVertexColor(pathA, '#dcd8cf'));

    const pathB = buildSplineRibbonGeometry(
      [
        [15.0, 9.5],
        [22.5, 10.2],
        [29.5, 8.8],
      ],
      1.15,
      0.048,
      12
    );
    parts.push(withVertexColor(pathB, '#dcd8cf'));

    const rotundaWalk = withVertexColor(new THREE.BoxGeometry(5.2, 0.05, 5.2), palette.courtyardStone);
    rotundaWalk.translate(0, 0.036, -8.5);
    parts.push(rotundaWalk);

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, [px, pz, palette.courtyardStone]);

  // 2 Curved Striped-Lawn Terraces flowing outward from APJ amphitheater steps toward compound wall (1 mesh)
  const apjLawnsGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const lawn1 = new THREE.Shape();
    lawn1.moveTo(18.5, -5.2);
    lawn1.quadraticCurveTo(25.0, -7.8, 32.0, -6.5);
    lawn1.quadraticCurveTo(34.5, -3.5, 33.0, -0.2);
    lawn1.quadraticCurveTo(26.5, -3.5, 18.5, -5.2);
    const g1 = new THREE.ShapeGeometry(lawn1, 14);
    g1.rotateX(-Math.PI / 2);
    g1.translate(0, 0.038, 0);
    parts.push(g1);

    const lawn2 = new THREE.Shape();
    lawn2.moveTo(15.5, -8.5);
    lawn2.quadraticCurveTo(23.5, -10.8, 31.2, -9.2);
    lawn2.quadraticCurveTo(30.0, -6.8, 22.0, -7.4);
    lawn2.quadraticCurveTo(17.5, -7.6, 15.5, -8.5);
    const g2 = new THREE.ShapeGeometry(lawn2, 12);
    g2.rotateX(-Math.PI / 2);
    g2.translate(0, 0.038, 0);
    parts.push(g2);

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // 4 Continuous Curved Manicured Box-Hedge Arcs around Buddha Ring (N/S/E/W 1.4m openings, 1 draw call)
  const courtyardHedgeArcsGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const innerR = 4.35;
    const outerR = 5.18;
    const gapHalfAng = 0.145; // ~1.4m wide paved openings at N, S, E, W
    const quadCenters = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];

    for (const midAng of quadCenters) {
      const aStart = midAng - Math.PI * 0.25 + gapHalfAng;
      const aEnd = midAng + Math.PI * 0.25 - gapHalfAng;
      const shape = new THREE.Shape();
      const segs = 10;
      for (let i = 0; i <= segs; i++) {
        const a = aStart + (aEnd - aStart) * (i / segs);
        const x = Math.cos(a) * outerR;
        const y = Math.sin(a) * outerR;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const a = aStart + (aEnd - aStart) * (i / segs);
        shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
      }
      shape.closePath();

      const baseGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false });
      baseGeo.rotateX(-Math.PI / 2);
      baseGeo.translate(0, 0.24, 0);
      parts.push(withVertexColor(baseGeo, '#3b6129'));

      const topGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.54, bevelEnabled: false });
      topGeo.rotateX(-Math.PI / 2);
      topGeo.translate(0, 0.48, 0);
      parts.push(withVertexColor(topGeo, '#56883c'));
    }

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // Merged stylized seated grey stone Buddha statue + terracotta garland
  const buddhaGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const addPart = (geo: THREE.BufferGeometry, x: number, y: number, z: number, hex = '#c4beb5') => {
      const g = withVertexColor(geo, hex);
      g.translate(x, y, z);
      parts.push(g);
    };

    addPart(new THREE.CylinderGeometry(1.08, 1.22, 0.24, 12), 0, 0.12, 0);
    const legs = new THREE.CylinderGeometry(0.7, 0.9, 0.38, 10);
    legs.scale(1.15, 1, 0.85);
    addPart(legs, 0, 0.39, 0);
    addPart(new THREE.BoxGeometry(0.44, 0.18, 0.32), 0, 0.51, 0.42);
    addPart(new THREE.CylinderGeometry(0.39, 0.52, 0.72, 10), 0, 0.9, -0.02);
    const shoulders = new THREE.SphereGeometry(0.43, 8, 6);
    shoulders.scale(1.22, 0.48, 0.76);
    addPart(shoulders, 0, 1.2, -0.02);
    addPart(new THREE.SphereGeometry(0.3, 10, 8), 0, 1.6, 0.03);
    addPart(new THREE.SphereGeometry(0.13, 8, 6), 0, 1.9, 0.01);

    const garland = new THREE.TorusGeometry(0.22, 0.05, 6, 12);
    garland.rotateX(0.45);
    addPart(garland, 0, 1.11, 0.3, palette.terracotta);

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, [palette.terracotta]);

  useLayoutEffect(() => {
    if (stoneDiscsRef.current) {
      const discs: Array<{ pos: [number, number, number]; r: number; h: number; color: string }> = [
        // Courtyard outer stone curb + inner planter curb + manicured grass + turquoise basin + stepped granite plinth
        { pos: [cx, cy + 0.055, cz], r: COURTYARD_SPEC.outerRadius + 0.18, h: 0.05, color: palette.courtyardCurb },
        { pos: [cx, cy + 0.17, cz], r: COURTYARD_SPEC.planterOuterRadius + 0.18, h: 0.34, color: '#e0dcd4' },
        { pos: [cx, cy + 0.19, cz], r: COURTYARD_SPEC.planterOuterRadius - 0.16, h: 0.28, color: '#74a654' },
        { pos: [cx, cy + 0.31, cz], r: COURTYARD_SPEC.monumentRadius + 0.35, h: 0.14, color: '#7da9b5' },
        { pos: [cx, cy + 0.36, cz], r: COURTYARD_SPEC.monumentRadius, h: 0.24, color: '#9c9790' },
        { pos: [cx, cy + 0.58, cz], r: 1.62, h: 0.32, color: '#bdb7ae' },
        // 2nd Circular Plaza (#dec7a3) + inner terracotta medallion ring (#b87659)
        { pos: [px, py + 0.048, pz], r: APJ_SPACE_SPEC.secondPlazaRadius, h: 0.06, color: '#dec7a3' },
        { pos: [px, py + 0.064, pz], r: 1.45, h: 0.06, color: '#b87659' },
        // Curved dark-granite Rotunda entrance steps
        { pos: [0, 0.09, -9.2], r: 4.1, h: 0.18, color: '#585c63' },
        { pos: [0, 0.18, -9.8], r: 3.6, h: 0.18, color: '#6b7078' },
      ];

      discs.forEach((d, i) => {
        _dummy.position.set(...d.pos);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(d.r, d.h, d.r);
        _dummy.updateMatrix();
        stoneDiscsRef.current?.setMatrixAt(i, _dummy.matrix);
        _color.set(d.color);
        stoneDiscsRef.current?.setColorAt(i, _color);
      });
      stoneDiscsRef.current.instanceMatrix.needsUpdate = true;
      if (stoneDiscsRef.current.instanceColor) stoneDiscsRef.current.instanceColor.needsUpdate = true;
    }

    // 4 benches around Courtyard outer sandstone ring + 4 benches along APJ paved plaza edge
    const benchTransforms: Array<[number, number, number]> = [
      [cx - 8.2, cz - 4.8, 1.05],
      [cx - 8.2, cz + 4.8, 2.08],
      [cx + 8.2, cz - 4.8, -1.05],
      [cx + 8.2, cz + 4.8, -2.08],
      [13.8, -4.8, 0.15],
      [18.8, -4.8, -0.15],
      [21.2, 2.4, 0.45],
      [18.2, 6.2, -0.18],
    ];

    benchTransforms.forEach(([bx, bz, rotY], i) => {
      _dummy.position.set(bx, 0.04, bz);
      _dummy.rotation.set(0, rotY, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      benchRef.current?.setMatrixAt(i, _dummy.matrix);
    });
    if (benchRef.current) benchRef.current.instanceMatrix.needsUpdate = true;
  }, [cx, cy, cz, px, py, pz, palette.courtyardCurb]);

  return (
    <group>
      {/* Concentric + Radial Sandstone-Terracotta Brick Circular Courtyard (CircleGeometry 0..1 UVs) */}
      <mesh position={[cx, cy + 0.062, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={shadows}>
        <circleGeometry args={[COURTYARD_SPEC.outerRadius, 48]} />
        <meshStandardMaterial map={courtyardRadialTex} color="#ffffff" roughness={0.88} />
      </mesh>

      {/* Sweeping APJ Space Sandstone-Terracotta Paved Plaza */}
      <mesh geometry={apjTerraceGeo} position={[0, 0.035, 0]} receiveShadow={shadows}>
        <meshStandardMaterial map={apjPlazaTex} color="#ffffff" roughness={0.86} />
      </mesh>

      {/* 2 Curved Striped-Lawn Terraces */}
      <mesh geometry={apjLawnsGeo} receiveShadow={shadows}>
        <meshStandardMaterial map={stripedLawnTex} roughness={0.92} />
      </mesh>

      {/* 4 Stepped Amphitheater Seating Arcs + Concrete Footpaths + Rotunda Walkway */}
      <mesh geometry={apjStepsAndPathsGeo} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors roughness={0.86} />
      </mesh>

      {/* Elongated Trapezoidal Planter Island + 3 Stone Tree Rings & Shrubs */}
      <mesh geometry={apjPlanterGeo} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors roughness={0.88} />
      </mesh>

      {/* Curbs, Rings, Basin, Plinth, 2nd Plaza & Rotunda Steps */}
      <instancedMesh ref={stoneDiscsRef} args={[undefined, undefined, 10]} receiveShadow={shadows}>
        <cylinderGeometry args={[1, 1, 1, 24]} />
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>

      {/* 4 Continuous Curved Manicured Box-Hedge Arcs around Buddha Ring */}
      <mesh
        position={[cx, cy, cz]}
        geometry={courtyardHedgeArcsGeo}
        castShadow={shadows}
        receiveShadow={shadows}
      >
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>

      {/* Seated Grey Stone Buddha Statue + Terracotta Garland facing +Z */}
      <mesh position={[cx, cy + 0.72, cz]} geometry={buddhaGeo} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors roughness={0.76} />
      </mesh>

      {/* 8 Concrete-and-Teak Campus Benches (1 draw call) */}
      <instancedMesh ref={benchRef} args={[benchGeo, undefined, 8]} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors roughness={0.8} />
      </instancedMesh>

      {/* MVIT Notice Board & Directional Signpost */}
      <mesh
        geometry={noticeBoardGeo}
        position={[11.2, 0.04, 4.4]}
        rotation={[0, -0.58, 0]}
        receiveShadow={shadows}
      >
        <meshStandardMaterial vertexColors roughness={0.75} />
      </mesh>
    </group>
  );
};

export const MainAcademicBlock: React.FC<{ palette: WorldPalette; shadows: boolean }> = ({
  palette,
  shadows,
}) => {
  const [rx, ry, rz] = ROTUNDA_SPEC.position;
  const windowMullionTex = useMemo(() => getWindowMullionTexture(), []);
  const rotundaGlassTex = useMemo(() => {
    const t = getWindowMullionTexture().clone();
    t.repeat.set(7, 4);
    t.needsUpdate = true;
    return t;
  }, []);
  const solarBankTex = useMemo(() => getSolarBankTexture(), []);
  const terracottaRoofTex = useMemo(() => getTerracottaRoofTexture(), []);
  const parkingLotTex = useMemo(() => getParkingLotTexture(), []);
  const contactAoTex = useMemo(() => getContactAoTexture(), []);

  // Flat-Top Crimson Rotunda Roof Slab + Recessed Top Drum + Overhanging Steel Halo Ring (Fix 1)
  const rotundaFlatTopGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    // Recessed glazed top penthouse drum (r=3.05, h=1.6) directly above 4th floor crimson band
    const drum = withVertexColor(new THREE.CylinderGeometry(3.05, 3.05, 1.6, 20), palette.rotundaGlass);
    drum.translate(0, 13.55, 0);
    parts.push(drum);

    // Flat crimson circular roof slab (r=3.45, thickness=0.45, top at y=14.8m)
    const roofSlab = withVertexColor(new THREE.CylinderGeometry(3.45, 3.45, 0.45, 22), '#9c2932');
    roofSlab.translate(0, 14.575, 0);
    parts.push(roofSlab);

    // Flat recessed dark-grey/terracotta roof center
    const roofCenter = withVertexColor(new THREE.CylinderGeometry(2.95, 2.95, 0.06, 20), '#565a62');
    roofCenter.translate(0, 14.81, 0);
    parts.push(roofCenter);

    // Overhanging open circular steel halo ring (r=4.35, tube=0.09) at y=14.55m held by 8 radial struts
    const halo = withVertexColor(new THREE.TorusGeometry(4.35, 0.09, 6, 28), '#cfd4dc');
    halo.rotateX(Math.PI / 2);
    halo.translate(0, 14.55, 0);
    parts.push(halo);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const strutLen = 4.35 - 3.35;
      const strut = new THREE.BoxGeometry(strutLen, 0.08, 0.08);
      strut.translate((3.35 + 4.35) / 2, 0, 0);
      strut.rotateY(ang);
      const coloredStrut = withVertexColor(strut, '#cfd4dc');
      coloredStrut.translate(0, 14.55, 0);
      parts.push(coloredStrut);
    }

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, [palette.rotundaGlass]);

  // Merged 1-draw-call rooftop architectural details (Central Core penthouse, 3 utility boxes, roof-access stair strip)
  const rooftopDetailsGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, hex: string) => {
      const vg = withVertexColor(g, hex);
      vg.translate(x, y, z);
      parts.push(vg);
    };

    const ph = CENTRAL_CORE_SPEC.penthouse;
    const [px, , pz] = ph.position;
    add(new THREE.BoxGeometry(ph.width, ph.height, ph.depth), px, 11.75 + ph.height / 2, pz, '#f3ede2');
    add(new THREE.BoxGeometry(ph.width + 0.24, 0.18, ph.depth + 0.24), px, 11.75 + ph.height + 0.09, pz, '#cb8e6c');
    add(new THREE.BoxGeometry(0.95, 1.55, 0.12), px, 11.75 + 0.78, pz + ph.depth / 2 + 0.04, '#363b44');

    // Roof-access stair strip connecting Central Core roof down to wing terraces
    for (let s = 0; s < 5; s++) {
      add(new THREE.BoxGeometry(1.4, 0.14, 0.35), px - 2.4, 11.82 + s * 0.1, pz + 2.8 - s * 0.35, '#d5cec2');
    }

    // 3 compact concrete AC / skylight utility boxes on upper wing roofs (world-transformed)
    const boxDefs: Array<{ wx: number; wz: number; rotY: number; w: number; d: number }> = [
      { wx: 15.2, wz: -20.5, rotY: -0.28, w: 1.8, d: 1.4 },
      { wx: 21.0, wz: -28.0, rotY: -0.28, w: 2.1, d: 1.6 },
      { wx: -13.5, wz: -23.0, rotY: 0.66, w: 1.7, d: 1.4 },
    ];
    for (const bd of boxDefs) {
      const g = withVertexColor(new THREE.BoxGeometry(bd.w, 0.75, bd.d), '#dcd6cb');
      g.rotateY(bd.rotY);
      g.translate(bd.wx, 11.75 + 0.375, bd.wz);
      parts.push(g);
    }

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // Merged Rear Parking Lot border curb & drive apron (in LEFT_WING_COMPLEX local coordinates)
  const parkingCurbGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string) => {
      const vg = withVertexColor(new THREE.BoxGeometry(w, h, d), hex);
      vg.translate(x, y, z);
      parts.push(vg);
    };
    // Raised light-concrete border curbs around parking pocket (lx: -22.3..-13.3, lz: -20.4..-9.0)
    add(0.28, 0.14, 11.6, -22.3, 0.07, -14.7, '#dcd8cf');
    add(9.2, 0.14, 0.28, -17.8, 0.07, -20.4, '#dcd8cf');
    // Drive apron connecting parking pocket smoothly toward SW outer road
    add(3.6, 0.03, 5.5, -20.2, 0.018, -22.8, '#585d66');
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // Proportionate 60%-Scale Parked Car Geometry (2.75 x 1.25 x 1.05m, < 500 tris total for 10 cars)
  const { carChassisGeo, carCabinGeo } = useMemo(() => {
    const body = new THREE.BoxGeometry(2.75, 0.48, 1.25);
    body.translate(0, 0.3, 0);

    const cabinParts: THREE.BufferGeometry[] = [];
    const roof = withVertexColor(new THREE.BoxGeometry(1.52, 0.38, 1.06), '#2c3947');
    roof.translate(-0.1, 0.72, 0);
    cabinParts.push(roof);

    const shadow = withVertexColor(new THREE.PlaneGeometry(3.0, 1.55), '#1b1815');
    shadow.rotateX(-Math.PI / 2);
    shadow.translate(0, 0.052, 0);
    cabinParts.push(shadow);

    const cabinMerged = mergeGeometries(cabinParts, false);
    cabinParts.forEach((p) => p.dispose());
    return { carChassisGeo: body, carCabinGeo: cabinMerged };
  }, []);

  const {
    wingMatrices,
    roofMatrices,
    solarMatrices,
    unlitWindowMatrices,
    litWindowMatrices,
    pilasterMatrices,
    pergolaMatrices,
    crimsonMatrices,
    contactAoMatrices,
    carMatrices,
  } = useMemo(() => {
    const wings: THREE.Matrix4[] = [];
    const roofs: THREE.Matrix4[] = [];
    const solar: THREE.Matrix4[] = [];
    const unlitWin: THREE.Matrix4[] = [];
    const litWin: THREE.Matrix4[] = [];
    const pilasters: THREE.Matrix4[] = [];
    const pergola: THREE.Matrix4[] = [];
    const crimson: THREE.Matrix4[] = [];
    const ao: THREE.Matrix4[] = [];
    const cars: THREE.Matrix4[] = [];

    const groupBasis = new THREE.Object3D();
    const localObj = new THREE.Object3D();
    const rand = mulberry32(2026);

    const pushTo = (
      arr: THREE.Matrix4[],
      px: number,
      py: number,
      pz: number,
      sx: number,
      sy: number,
      sz: number,
      rxL = 0,
      ryL = 0,
      rzL = 0
    ) => {
      localObj.position.set(px, py, pz);
      localObj.rotation.set(rxL, ryL, rzL);
      localObj.scale.set(sx, sy, sz);
      localObj.updateMatrix();
      arr.push(groupBasis.matrixWorld.clone().multiply(localObj.matrix));
    };

    const addSolarSubBank = (
      cx: number,
      czStart: number,
      czEnd: number,
      width: number,
      rowPitch = 1.42
    ) => {
      const span = Math.abs(czEnd - czStart);
      const count = Math.max(2, Math.floor(span / rowPitch) + 1);
      for (let i = 0; i < count; i++) {
        const lz = czStart + (czEnd - czStart) * (i / Math.max(1, count - 1));
        pushTo(solar, cx, 12.05, lz, width, 0.08, 0.95, 0.16, 0, 0);
      }
    };

    const addWindowBand = (
      cx: number,
      cz: number,
      span: number,
      bays: number,
      isXAligned: boolean
    ) => {
      const baySpacing = span / bays;
      for (let floor = 0; floor < 4; floor++) {
        const wy = 1.85 + floor * 2.75;
        for (let b = 0; b < bays; b++) {
          const offset = cx + (b - (bays - 1) / 2) * baySpacing;
          if (isXAligned) {
            pushTo(rand() < 0.3 ? litWin : unlitWin, offset, wy, cz, baySpacing * 0.82, 0.98, 0.14);
          } else {
            pushTo(rand() < 0.3 ? litWin : unlitWin, cx, wy, cz + (b - (bays - 1) / 2) * baySpacing, 0.14, 0.98, baySpacing * 0.82);
          }
        }
      }
    };

    // ==================== A. LEFT WING COMPLEX (+0.66 rad) ====================
    groupBasis.position.set(...LEFT_WING_COMPLEX.position);
    groupBasis.rotation.set(0, LEFT_WING_COMPLEX.rotationY, 0);
    groupBasis.updateMatrixWorld(true);

    for (const box of LEFT_WING_COMPLEX.boxes) {
      pushTo(wings, box.cx, 11.75 / 2, box.cz, box.width, 11.75, box.depth);
      pushTo(roofs, box.cx, 11.76, box.cz, box.width - 0.5, 0.06, box.depth - 0.5);
      pushTo(ao, box.cx, 0.045, box.cz, box.width + 2.2, box.depth + 2.2, 1, -Math.PI / 2, 0, 0);
    }

    // Ivory Perimeter Parapet Walls strictly along OUTER edges of LeftWingComplex (y: 11.75 -> 12.42)
    pushTo(wings, -10.0, 12.08, -0.21, 24.0, 0.68, 0.42); // Front outer parapet
    pushTo(wings, -17.5, 12.08, -8.79, 9.0, 0.68, 0.42); // Back of front bar (outer left)
    pushTo(wings, -21.79, 12.08, -4.5, 0.42, 0.68, 9.0); // Far -X end parapet
    pushTo(wings, -12.79, 12.08, -16.0, 0.42, 0.68, 15.0); // Rear return outer -X
    pushTo(wings, -7.0, 12.08, -23.29, 12.0, 0.68, 0.42); // Rear return far -Z
    pushTo(wings, -1.21, 12.08, -16.0, 0.42, 0.68, 15.0); // Rear return inner +X

    // High-Density Slim Tilted Photovoltaic Solar Strips (Left Wing Complex)
    addSolarSubBank(-16.2, -1.6, -7.2, 8.6);
    addSolarSubBank(-6.4, -1.6, -7.2, 7.6);
    addSolarSubBank(-9.6, -10.5, -21.5, 4.4);
    addSolarSubBank(-4.4, -10.5, -21.5, 4.4);

    // 10 Ordered 60%-Scale Parked Cars in 2 facing stall rows with wide 3.8m central drive aisle
    const carSlots: Array<[number, number, number]> = [
      [-14.7, -10.8, 0.02],
      [-14.7, -12.7, -0.02],
      [-14.7, -14.6, 0.01],
      [-14.7, -16.5, -0.02],
      [-14.7, -18.4, 0.03],
      [-20.8, -10.9, 3.13],
      [-20.8, -12.8, 3.16],
      [-20.8, -14.7, 3.12],
      [-20.8, -16.6, 3.15],
      [-20.8, -18.5, 3.13],
    ];
    for (const [cxL, czL, yawL] of carSlots) {
      pushTo(cars, cxL, 0, czL, 1, 1, 1, 0, yawL, 0);
    }

    // Front Facade (lz = 0, facing +Z toward Courtyard & Gate):
    // 2 bays immediately left of Rotunda stay PURE WHITE (lx: [-8.5, 0]); yellow pilasters on outer bays [-21.0, -8.5]
    addWindowBand(-4.25, 0.04, 7.6, 2, true);
    addWindowBand(-14.75, 0.04, 12.2, 4, true);
    // Back/side windows (lz = -9.0 & Rear L-Return outer faces)
    addWindowBand(-17.5, -9.04, 8.0, 2, true);
    addWindowBand(-13.04, -16.0, 13.0, 3, false);
    addWindowBand(-0.96, -16.0, 13.0, 3, false);
    addWindowBand(-7.0, -23.54, 10.4, 3, true);

    // 3D Concrete Sunshade Ledges (Chajjas) on Left Wing Front (lz = 0.24) & Rear Auditorium-Facing Walls
    for (let floor = 0; floor < 4; floor++) {
      const wy = 1.85 + floor * 2.75 + 0.58;
      pushTo(pergola, -10.5, wy, 0.24, 21.0, 0.14, 0.44);
      pushTo(pergola, -7.0, wy, -23.72, 11.4, 0.14, 0.42);
      pushTo(pergola, -13.22, wy, -16.0, 0.42, 0.14, 14.2);
    }

    // Yellow Vertical Pilasters starting ONLY after the 2 pure-white inner bays (lx <= -10.3) + Rear Auditorium-Facing Pilasters
    const leftPilasterXs = [-20.8, -17.3, -13.8, -10.3];
    for (const px of leftPilasterXs) {
      pushTo(pilasters, px, 6.0, 0.16, 0.72, 12.1, 0.36);
      if (px < -13.0) {
        pushTo(pilasters, px, 6.0, -9.16, 0.72, 12.1, 0.36);
      }
    }
    for (const px of [-11.5, -7.0, -2.5]) {
      pushTo(pilasters, px, 6.0, -23.66, 0.72, 12.1, 0.36);
    }
    for (const pz of [-20.5, -16.0, -11.5]) {
      pushTo(pilasters, -13.16, 6.0, pz, 0.36, 12.1, 0.72);
    }

    // White Rooftop Open Pergola Beams anchored on short vertical parapet posts (never floating!)
    for (let i = 0; i < 7; i++) {
      const bx = -20.5 + i * 3.1;
      pushTo(pergola, bx, 13.5, -1.15, 0.22, 0.22, 2.5);
      pushTo(pergola, bx, 12.95, -0.22, 0.24, 1.15, 0.24); // Solid vertical parapet support post
    }
    pushTo(pergola, -11.2, 13.5, -0.18, 19.2, 0.24, 0.24);

    // ==================== B. RIGHT WING COMPLEX (-0.28 rad) ====================
    groupBasis.position.set(...RIGHT_WING_COMPLEX.position);
    groupBasis.rotation.set(0, RIGHT_WING_COMPLEX.rotationY, 0);
    groupBasis.updateMatrixWorld(true);

    for (const box of RIGHT_WING_COMPLEX.boxes) {
      pushTo(wings, box.cx, 11.75 / 2, box.cz, box.width, 11.75, box.depth);
      pushTo(roofs, box.cx, 11.76, box.cz, box.width - 0.5, 0.06, box.depth - 0.5);
      pushTo(ao, box.cx, 0.045, box.cz, box.width + 2.2, box.depth + 2.2, 1, -Math.PI / 2, 0, 0);
    }

    // Ivory Perimeter Parapet Walls strictly along OUTER edges of RightWingComplex (y: 11.75 -> 12.42)
    pushTo(wings, 13.0, 12.08, -0.21, 30.0, 0.68, 0.42); // Front outer parapet
    pushTo(wings, 27.79, 12.08, -4.75, 0.42, 0.68, 9.5); // Far +X end parapet
    pushTo(wings, 26.79, 12.08, -16.75, 0.42, 0.68, 15.5); // Deep rear outer +X
    pushTo(wings, 20.0, 12.08, -24.29, 14.0, 0.68, 0.42); // Deep rear far -Z
    pushTo(wings, 13.21, 12.08, -19.8, 0.42, 0.68, 9.0); // Deep rear inner -X step
    pushTo(wings, 6.5, 12.08, -15.29, 13.0, 0.68, 0.42); // Inner rear -Z
    pushTo(wings, 0.21, 12.08, -12.25, 0.42, 0.68, 6.5); // Inner rear -X

    // High-Density Slim Tilted Photovoltaic Solar Strips (Right Wing Complex)
    addSolarSubBank(7.8, -1.6, -7.8, 9.4);
    addSolarSubBank(20.6, -1.6, -7.8, 10.6);
    addSolarSubBank(6.5, -10.2, -13.8, 9.6);
    addSolarSubBank(20.0, -10.8, -22.6, 11.0);

    // Front Facade (lz = 0, facing +Z across APJ Space & Gate):
    // Inner bays lx: [+1.0, +7.5] pure warm white + 4 ribbon windows; Outer bays lx: [+7.5, +27.0] yellow pilasters
    addWindowBand(4.25, 0.04, 6.2, 2, true);
    addWindowBand(11.0, 0.04, 5.8, 2, true);
    addWindowBand(22.2, 0.04, 9.2, 3, true);
    // Rear & side ribbon windows
    addWindowBand(6.5, -15.54, 11.0, 3, true);
    addWindowBand(20.0, -24.54, 12.0, 3, true);
    addWindowBand(27.04, -16.75, 13.0, 3, false);

    // 3D Concrete Sunshade Ledges (Chajjas) on Right Wing Front (lz = 0.24) & Rear Auditorium-Facing Walls
    for (let floor = 0; floor < 4; floor++) {
      const wy = 1.85 + floor * 2.75 + 0.58;
      pushTo(pergola, 13.8, wy, 0.24, 26.2, 0.14, 0.44);
      pushTo(pergola, 6.5, wy, -15.72, 12.4, 0.14, 0.42);
      pushTo(pergola, 20.0, wy, -24.72, 13.4, 0.14, 0.42);
    }

    // Yellow Vertical Pilasters on Outer Bays + Rear Auditorium-Facing Walls
    const rightPilasterXs = [7.8, 11.2, 13.8, 17.2, 20.5, 23.8, 27.0];
    for (const px of rightPilasterXs) {
      pushTo(pilasters, px, 6.1, 0.16, 0.72, 12.4, 0.36);
    }
    for (const px of [2.5, 6.5, 10.5]) {
      pushTo(pilasters, px, 6.0, -15.66, 0.72, 12.1, 0.36);
    }
    for (const px of [15.0, 20.0, 25.0]) {
      pushTo(pilasters, px, 6.0, -24.66, 0.72, 12.1, 0.36);
    }

    // Protruding Crimson External Stair Core (cx = +15.5, cz = +1.0, width = 3.2, depth = 2.0)
    const scx = RIGHT_CRIMSON_STAIR_LOCAL.cx;
    const scz = RIGHT_CRIMSON_STAIR_LOCAL.cz;
    pushTo(crimson, scx - 1.35, 5.9, scz, 0.45, 11.6, 2.0);
    pushTo(crimson, scx + 1.35, 5.9, scz, 0.45, 11.6, 2.0);
    for (const sy of [2.75, 5.5, 8.25, 11.0]) {
      pushTo(crimson, scx, sy, scz + 0.08, 3.2, 0.68, 2.05);
    }

    // White Arched Rooftop Pergola directly above Crimson Stair Core
    pushTo(pergola, scx - 1.25, 13.35, 0.04, 0.26, 1.25, 0.28);
    pushTo(pergola, scx + 1.25, 13.35, 0.04, 0.26, 1.25, 0.28);
    pushTo(pergola, scx, 14.0, 0.04, 2.8, 0.28, 0.32);

    // ==================== C. CENTRAL CORE BLOCK + COMPACT ROTUNDA + AO ====================
    groupBasis.position.set(0, 0, 0);
    groupBasis.rotation.set(0, 0, 0);
    groupBasis.updateMatrixWorld(true);

    // Solid Central Lobby Core Block directly behind compact Rotunda (zero grass gap)
    const [ccx, , ccz] = CENTRAL_CORE_SPEC.position;
    pushTo(wings, ccx, 11.75 / 2, ccz, CENTRAL_CORE_SPEC.width, 11.75, CENTRAL_CORE_SPEC.depth);
    pushTo(roofs, ccx, 11.76, ccz, CENTRAL_CORE_SPEC.width - 0.5, 0.06, CENTRAL_CORE_SPEC.depth - 0.5);
    pushTo(wings, ccx, 12.08, ccz - CENTRAL_CORE_SPEC.depth / 2 + 0.21, CENTRAL_CORE_SPEC.width, 0.68, 0.42);
    pushTo(ao, ccx, 0.045, ccz, CENTRAL_CORE_SPEC.width + 2.2, CENTRAL_CORE_SPEC.depth + 2.2, 1, -Math.PI / 2, 0, 0);
    addWindowBand(ccx, ccz - CENTRAL_CORE_SPEC.depth / 2 - 0.04, CENTRAL_CORE_SPEC.width - 2.0, 3, true);

    // 2 compact 2-row solar patches beside Central Core penthouse
    addSolarSubBank(ccx + 3.4, ccz - 1.2, ccz + 1.2, 3.2, 1.42);
    addSolarSubBank(ccx - 4.2, ccz - 2.8, ccz - 0.4, 2.8, 1.42);

    const ribAngles = [0.36, -0.36, 0.96, -0.96];
    ribAngles.forEach((ang, i) => {
      pushTo(
        crimson,
        rx + Math.sin(ang) * ROTUNDA_SPEC.radius,
        ROTUNDA_SPEC.height / 2,
        rz + Math.cos(ang) * ROTUNDA_SPEC.radius,
        i < 2 ? 0.44 : 0.34,
        ROTUNDA_SPEC.height + 0.1,
        i < 2 ? 0.44 : 0.34,
        0,
        ang,
        0
      );
    });
    // Sign fascia on front (+Z) of entrance canopy
    pushTo(crimson, rx, 3.65, rz + 5.75, 4.4, 0.68, 0.22);
    // Soft contact AO under Rotunda plinth
    pushTo(ao, rx, 0.048, rz, 9.2, 9.2, 1, -Math.PI / 2, 0, 0);

    return {
      wingMatrices: wings,
      roofMatrices: roofs,
      solarMatrices: solar,
      unlitWindowMatrices: unlitWin,
      litWindowMatrices: litWin,
      pilasterMatrices: pilasters,
      pergolaMatrices: pergola,
      crimsonMatrices: crimson,
      contactAoMatrices: ao,
      carMatrices: cars,
    };
  }, [rx, rz]);

  // Merged 1-draw-call flush stairwell corner turret builder with 4 stacked horizontal open-balcony cutouts + handrails
  const buildTurretGeo = (cxL: number, czL: number, radius: number, height: number, slitDir: -1 | 1) => {
    const parts: THREE.BufferGeometry[] = [];
    const cyl = withVertexColor(new THREE.CylinderGeometry(radius, radius, height - 0.5, 14), palette.wallCream);
    cyl.translate(cxL, (height - 0.5) / 2, czL);
    parts.push(cyl);

    const cap = withVertexColor(new THREE.CylinderGeometry(radius - 0.16, radius - 0.16, 0.08, 14), '#cb8e6c');
    cap.translate(cxL, height - 0.48, czL);
    parts.push(cap);

    const lip = withVertexColor(new THREE.TorusGeometry(radius - 0.08, 0.18, 6, 14), palette.wallCream);
    lip.rotateX(Math.PI / 2);
    lip.translate(cxL, height - 0.32, czL);
    parts.push(lip);

    // 4 stacked recessed dark horizontal open-balcony cutouts + crisp thin white handrail bars
    for (let floor = 0; floor < 4; floor++) {
      const fy = 1.9 + floor * 2.7;
      const cutout = withVertexColor(new THREE.BoxGeometry(0.24, 1.15, 1.35), '#262b33');
      cutout.translate(cxL + slitDir * (radius - 0.06), fy, czL);
      parts.push(cutout);

      const rail = withVertexColor(new THREE.BoxGeometry(0.08, 0.1, 1.4), palette.wallCream);
      rail.translate(cxL + slitDir * (radius + 0.04), fy - 0.38, czL);
      parts.push(rail);
    }

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  };

  const leftTurretGeo = useMemo(
    () =>
      buildTurretGeo(
        LEFT_STAIRWELL_LOCAL.cx,
        LEFT_STAIRWELL_LOCAL.cz,
        LEFT_STAIRWELL_LOCAL.radius,
        LEFT_STAIRWELL_LOCAL.height,
        -1
      ),
    [palette.wallCream]
  );

  const rightTurretGeo = useMemo(
    () =>
      buildTurretGeo(
        RIGHT_STAIRWELL_LOCAL.cx,
        RIGHT_STAIRWELL_LOCAL.cz,
        RIGHT_STAIRWELL_LOCAL.radius,
        RIGHT_STAIRWELL_LOCAL.height,
        1
      ),
    [palette.wallCream]
  );

  const wingBodyRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);
  const solarRef = useRef<THREE.InstancedMesh>(null);
  const windowUnlitRef = useRef<THREE.InstancedMesh>(null);
  const windowLitRef = useRef<THREE.InstancedMesh>(null);
  const pilasterRef = useRef<THREE.InstancedMesh>(null);
  const pergolaRef = useRef<THREE.InstancedMesh>(null);
  const rotundaDiscsRef = useRef<THREE.InstancedMesh>(null);
  const crimsonRef = useRef<THREE.InstancedMesh>(null);
  const contactAoRef = useRef<THREE.InstancedMesh>(null);
  const carChassisRef = useRef<THREE.InstancedMesh>(null);
  const carCabinRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const applyMatrices = (ref: React.RefObject<THREE.InstancedMesh | null>, mats: THREE.Matrix4[]) => {
      if (!ref.current) return;
      mats.forEach((m, i) => ref.current!.setMatrixAt(i, m));
      ref.current.instanceMatrix.needsUpdate = true;
    };

    applyMatrices(wingBodyRef, wingMatrices);
    applyMatrices(roofRef, roofMatrices);
    applyMatrices(solarRef, solarMatrices);
    applyMatrices(windowUnlitRef, unlitWindowMatrices);
    applyMatrices(windowLitRef, litWindowMatrices);
    applyMatrices(pilasterRef, pilasterMatrices);
    applyMatrices(pergolaRef, pergolaMatrices);
    applyMatrices(crimsonRef, crimsonMatrices);
    applyMatrices(contactAoRef, contactAoMatrices);
    applyMatrices(carChassisRef, carMatrices);
    applyMatrices(carCabinRef, carMatrices);

    if (carChassisRef.current) {
      const paints = ['#f1f1ef', '#c5cbd2', '#495059', '#8c3038', '#31485e', '#d9d4c9', '#5f6670', '#e6e2da'];
      carMatrices.forEach((_, i) => {
        _color.set(paints[i % paints.length]);
        carChassisRef.current?.setColorAt(i, _color);
      });
      if (carChassisRef.current.instanceColor) carChassisRef.current.instanceColor.needsUpdate = true;
    }

    // Pattern 1: 5 bold crimson horizontal spandrels + sleek curved entrance canopy + 2 thick round columns
    const discSpecs: Array<{ pos: [number, number, number]; r: number; h: number }> = [
      { pos: [rx, 2.8, rz], r: ROTUNDA_SPEC.radius + 0.14, h: 0.46 },
      { pos: [rx, 5.7, rz], r: ROTUNDA_SPEC.radius + 0.14, h: 0.46 },
      { pos: [rx, 8.6, rz], r: ROTUNDA_SPEC.radius + 0.14, h: 0.46 },
      { pos: [rx, 11.5, rz], r: ROTUNDA_SPEC.radius + 0.14, h: 0.46 },
      { pos: [rx, 14.2, rz], r: ROTUNDA_SPEC.radius + 0.16, h: 0.56 },
      // Sleek curved crimson ground-floor entrance canopy projecting toward +Z Courtyard
      { pos: [rx, 3.05, rz + 2.35], r: 3.6, h: 0.3 },
      // 2 thick round crimson columns supporting entrance canopy
      { pos: [rx - 1.55, 1.52, rz + 4.3], r: 0.26, h: 2.9 },
      { pos: [rx + 1.55, 1.52, rz + 4.3], r: 0.26, h: 2.9 },
    ];
    discSpecs.forEach((d, i) => {
      _dummy.position.set(...d.pos);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(d.r, d.h, d.r);
      _dummy.updateMatrix();
      rotundaDiscsRef.current?.setMatrixAt(i, _dummy.matrix);
    });
    if (rotundaDiscsRef.current) rotundaDiscsRef.current.instanceMatrix.needsUpdate = true;
  }, [
    wingMatrices,
    roofMatrices,
    solarMatrices,
    unlitWindowMatrices,
    litWindowMatrices,
    pilasterMatrices,
    pergolaMatrices,
    crimsonMatrices,
    contactAoMatrices,
    carMatrices,
    rx,
    rz,
  ]);

  return (
    <group>
      {/* Compact 5-Story Curved Glass Rotunda + Flat Crimson Roof + Open Steel Halo at (0, 0, -12.6) */}
      <group position={[rx, ry, rz]}>
        <mesh position={[0, 12.75 / 2, 0]} castShadow={shadows} receiveShadow={shadows}>
          <cylinderGeometry args={[ROTUNDA_SPEC.radius - 0.14, ROTUNDA_SPEC.radius - 0.14, 12.75, 22]} />
          <meshStandardMaterial
            map={rotundaGlassTex}
            color="#ffffff"
            emissive={palette.rotundaGlassEmissive}
            emissiveIntensity={palette.isNight ? 0.65 : 0.12}
            roughness={0.22}
            metalness={0.35}
          />
        </mesh>

        <mesh geometry={rotundaFlatTopGeo}>
          <meshStandardMaterial vertexColors roughness={0.48} metalness={0.28} />
        </mesh>

        <Text
          position={[0, 3.65, 5.9]}
          fontSize={0.36}
          color="#fffaf0"
          anchorX="center"
          anchorY="middle"
        >
          MVIT · MAIN BLOCK
        </Text>
      </group>

      {/* Flush Rounded Ivory Stairwell Turrets on BOTH Outer Wing Ends + Rear Parking Lot */}
      <group position={LEFT_WING_COMPLEX.position} rotation={[0, LEFT_WING_COMPLEX.rotationY, 0]}>
        <mesh geometry={leftTurretGeo} castShadow={shadows} receiveShadow={shadows}>
          <meshStandardMaterial vertexColors roughness={0.84} />
        </mesh>
        {/* Rear Left-Wing Parking Lot Asphalt + Stalls + Border Curb */}
        <mesh position={[-17.8, 0.035, -14.7]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={shadows}>
          <planeGeometry args={[9.0, 11.2]} />
          <meshStandardMaterial map={parkingLotTex} roughness={0.9} />
        </mesh>
        <mesh geometry={parkingCurbGeo} receiveShadow={shadows}>
          <meshStandardMaterial vertexColors roughness={0.88} />
        </mesh>
      </group>

      <group position={RIGHT_WING_COMPLEX.position} rotation={[0, RIGHT_WING_COMPLEX.rotationY, 0]}>
        <mesh geometry={rightTurretGeo} castShadow={shadows} receiveShadow={shadows}>
          <meshStandardMaterial vertexColors roughness={0.84} />
        </mesh>
      </group>

      {/* Unified Left/Right Academic Wings, Central Core Block & Ivory Perimeter Parapets */}
      <instancedMesh
        ref={wingBodyRef}
        args={[undefined, undefined, wingMatrices.length]}
        castShadow={shadows}
        receiveShadow={shadows}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={palette.wallCream} roughness={0.84} />
      </instancedMesh>

      {/* Recessed Warm Terracotta Roof Terraces */}
      <instancedMesh ref={roofRef} args={[undefined, undefined, roofMatrices.length]} receiveShadow={shadows}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={terracottaRoofTex} color="#ffffff" roughness={0.9} />
      </instancedMesh>

      {/* Merged Central Core Penthouse, AC Utility Boxes & Roof-Access Stair Strip (1 draw call) */}
      <mesh geometry={rooftopDetailsGeo} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors roughness={0.86} />
      </mesh>

      {/* Crimson Rotunda Spandrels, Canopy & Columns */}
      <instancedMesh ref={rotundaDiscsRef} args={[undefined, undefined, 8]}>
        <cylinderGeometry args={[1, 1, 1, 20]} />
        <meshStandardMaterial color={palette.rotundaCrimson} roughness={0.58} />
      </instancedMesh>

      {/* Crimson Rotunda Piers + Right-Wing External Stair Core + Sign Plaque */}
      <instancedMesh ref={crimsonRef} args={[undefined, undefined, crimsonMatrices.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={palette.rotundaCrimson} roughness={0.6} />
      </instancedMesh>

      {/* High-Density Slim Tilted Photovoltaic Solar Strips (1 InstancedMesh) */}
      <instancedMesh ref={solarRef} args={[undefined, undefined, solarMatrices.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={solarBankTex} color="#ffffff" roughness={0.25} metalness={0.45} />
      </instancedMesh>

      {/* 8 Stylized Low-Poly Parked Cars in Rear Parking Lot (2 InstancedMeshes) */}
      <instancedMesh ref={carChassisRef} args={[carChassisGeo, undefined, carMatrices.length]}>
        <meshStandardMaterial roughness={0.48} metalness={0.22} />
      </instancedMesh>
      <instancedMesh ref={carCabinRef} args={[carCabinGeo, undefined, carMatrices.length]}>
        <meshStandardMaterial vertexColors roughness={0.35} />
      </instancedMesh>

      {/* Medium Blue-Grey Ribbon Windows with Crisp #c8cdd2 Aluminum Mullions */}
      <instancedMesh ref={windowUnlitRef} args={[undefined, undefined, unlitWindowMatrices.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={windowMullionTex}
          color="#ffffff"
          roughness={0.22}
          metalness={0.35}
        />
      </instancedMesh>

      <instancedMesh ref={windowLitRef} args={[undefined, undefined, litWindowMatrices.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={windowMullionTex}
          color="#ffffff"
          emissive={palette.windowEmissive}
          emissiveIntensity={palette.windowEmissiveIntensity}
          roughness={0.22}
          metalness={0.35}
        />
      </instancedMesh>

      {/* Ochre-Yellow Vertical Pilasters */}
      <instancedMesh ref={pilasterRef} args={[undefined, undefined, pilasterMatrices.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={palette.wallPilasterYellow} roughness={0.65} />
      </instancedMesh>

      {/* 3D Concrete Sunshade Ledges (Chajjas) + Left Pergola + Right Roof Arch */}
      <instancedMesh ref={pergolaRef} args={[undefined, undefined, pergolaMatrices.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={palette.wallCream} roughness={0.78} />
      </instancedMesh>

      {/* Soft Contact-AO Strips along Main Block Base (0 post-processing cost) */}
      <instancedMesh ref={contactAoRef} args={[undefined, undefined, contactAoMatrices.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={contactAoTex} transparent opacity={0.65} depthWrite={false} />
      </instancedMesh>
    </group>
  );
};

export const AuditoriumAndOpenGround: React.FC<{ palette: WorldPalette; shadows: boolean }> = ({
  palette,
  shadows,
}) => {
  const corrugatedMaps = useMemo(() => getCorrugatedRoofMaps(), []);
  const soffitTex = useMemo(() => getSoffitRafterTexture(), []);
  const hostelFacadeTex = useMemo(() => getBackdropFacadeTexture('hostel'), []);
  const smvmchFacadeTex = useMemo(() => getBackdropFacadeTexture('smvmch'), []);

  // Merge 3 Square Hostels + SMVMCH walls & hipped roofs into 3 draw calls with crisp facade window grids
  const { hostelWallGeo, smvmchWallGeo, backdropRoofGeo } = useMemo(() => {
    const hostelWalls: THREE.BufferGeometry[] = [];
    const smvmchWalls: THREE.BufferGeometry[] = [];
    const roofs: THREE.BufferGeometry[] = [];

    for (const blk of HOSTEL_BACKDROP_BLOCKS) {
      const [bx, , bz] = blk.center;
      const s = blk.size;
      const h = blk.height;
      const t = 3.4;
      const half = s / 2 - t / 2;
      const sides: Array<{ dx: number; dz: number; w: number; d: number }> = [
        { dx: 0, dz: -half, w: s, d: t },
        { dx: 0, dz: half, w: s, d: t },
        { dx: -half, dz: 0, w: t, d: s - t * 2 },
        { dx: half, dz: 0, w: t, d: s - t * 2 },
      ];
      for (const sd of sides) {
        const wg = new THREE.BoxGeometry(sd.w, h, sd.d);
        wg.translate(bx + sd.dx, h / 2, bz + sd.dz);
        hostelWalls.push(wg);

        // Clean overhanging hipped roof eave + terracotta roof cap
        const eave = withVertexColor(new THREE.BoxGeometry(sd.w + 0.9, 0.32, sd.d + 0.9), '#e5dfd2');
        eave.translate(bx + sd.dx, h + 0.16, bz + sd.dz);
        roofs.push(eave);

        const rg = withVertexColor(new THREE.BoxGeometry(sd.w + 0.55, 0.95, sd.d + 0.55), '#8c4836');
        rg.translate(bx + sd.dx, h + 0.78, bz + sd.dz);
        roofs.push(rg);
      }
    }

    for (const blk of SMVMCH_BACKDROP_BLOCKS) {
      const [bx, , bz] = blk.center;
      const wg = new THREE.BoxGeometry(blk.width, blk.height, blk.depth);
      wg.translate(bx, blk.height / 2, bz);
      smvmchWalls.push(wg);

      const eave = withVertexColor(new THREE.BoxGeometry(blk.width + 1.1, 0.36, blk.depth + 1.1), '#e5dfd2');
      eave.translate(bx, blk.height + 0.18, bz);
      roofs.push(eave);

      const rg = new THREE.ConeGeometry(Math.max(blk.width, blk.depth) * 0.74, 3.2, 4);
      rg.rotateY(Math.PI / 4);
      rg.scale(blk.width / Math.max(blk.width, blk.depth), 1, blk.depth / Math.max(blk.width, blk.depth));
      const coloredRoof = withVertexColor(rg, '#3e7b82');
      coloredRoof.translate(bx, blk.height + 1.75, bz);
      roofs.push(coloredRoof);
    }

    const hw = mergeGeometries(hostelWalls, false);
    const sw = mergeGeometries(smvmchWalls, false);
    const mr = mergeGeometries(roofs, false);
    hostelWalls.forEach((p) => p.dispose());
    smvmchWalls.forEach((p) => p.dispose());
    roofs.forEach((p) => p.dispose());
    return { hostelWallGeo: hw, smvmchWallGeo: sw, backdropRoofGeo: mr };
  }, []);

  // Module 2: Exact Hooded Barrel Roof Profile, Recessed Cream/Olive Inner Hall, Collinear Box-Trusses, Rectangular Box Hedges & NW Clearing
  const { northSolidsGeo, corrugatedRoofGeo, soffitGeo, auditoriumTrussGeo } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const trussParts: THREE.BufferGeometry[] = [];
    const [ax, , az] = AUDITORIUM_SPEC.position;
    const roofLen = AUDITORIUM_SPEC.width; // 30.0m (-15..+15)
    const hallLen = AUDITORIUM_SPEC.hallLength; // 26.8m (-13.4..+13.4, inset 1.6m inside both open ends)
    const d = AUDITORIUM_SPEC.depth; // 11.2m (-5.6..+5.6)
    const h = AUDITORIUM_SPEC.wallHeight; // 5.8m

    // 1. Recessed Cream-and-Olive Inner Hall (strictly centered under overhanging roof)
    const plinth = withVertexColor(new THREE.BoxGeometry(hallLen + 0.3, 0.45, d + 0.3), '#b9b4aa');
    plinth.translate(ax, 0.225, az);
    parts.push(plinth);

    const creamBody = withVertexColor(new THREE.BoxGeometry(hallLen, h - 0.6, d), '#e6e2d5');
    creamBody.translate(ax, (h - 0.6) / 2, az);
    parts.push(creamBody);

    const oliveFrieze = withVertexColor(new THREE.BoxGeometry(hallLen + 0.14, 0.65, d + 0.14), '#7a9b40');
    oliveFrieze.translate(ax, h - 0.325, az);
    parts.push(oliveFrieze);

    // 11 vertical olive-green concrete structural pilasters aligned directly under the 11 blue ribs
    const step = (roofLen - 0.6) / 10; // 2.94m (-14.7..+14.7)
    for (let i = 0; i < 11; i++) {
      const px = THREE.MathUtils.clamp(ax - 14.7 + i * step, ax - hallLen / 2 + 0.3, ax + hallLen / 2 - 0.3);
      for (const side of [-1, 1]) {
        const pil = withVertexColor(new THREE.BoxGeometry(0.55, h, 0.24), '#7a9b40');
        pil.translate(px, h / 2, az + side * (d / 2 + 0.08));
        parts.push(pil);
      }
    }

    // Wide recessed dark mullioned hall windows (y=1.6..3.2) + upper clerestory band (y=3.6..4.5) + 2 entry stairs
    for (let i = 0; i < 9; i++) {
      const wx = ax - hallLen / 2 + 1.5 + i * (hallLen - 3.0) / 8;
      for (const side of [-1, 1]) {
        const lowWin = withVertexColor(new THREE.BoxGeometry(2.15, 1.55, 0.12), '#2e3c4a');
        lowWin.translate(wx, 2.4, az + side * (d / 2 + 0.04));
        parts.push(lowWin);
        const clerestory = withVertexColor(new THREE.BoxGeometry(2.35, 0.85, 0.12), '#2b3642');
        clerestory.translate(wx, 4.05, az + side * (d / 2 + 0.04));
        parts.push(clerestory);
      }
    }
    for (const sx of [ax - 6.5, ax + 6.5]) {
      const stair = withVertexColor(new THREE.BoxGeometry(2.2, 0.45, 0.9), '#c8c3b8');
      stair.translate(sx, 0.225, az + d / 2 + 0.55);
      parts.push(stair);
    }

    // 2. Open-Ended Hooded Barrel Roof Cross-Section (-7.85, 4.65) -> (0, 11.25) -> (+7.85, 4.65)
    const profile: Array<[number, number]> = [
      [-7.85, 4.65],
      [-6.85, 7.25],
      [-5.75, 9.55],
      [-3.8, 10.85],
      [0, 11.25],
      [3.8, 10.85],
      [5.75, 9.55],
      [6.85, 7.25],
      [7.85, 4.65],
    ];

    const loftProfile = (x0: number, x1: number, radialOffset: number, withColorHex?: string) => {
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      const segs = profile.length - 1;
      for (let i = 0; i <= segs; i++) {
        const [pz, py] = profile[i];
        const nz = pz;
        const ny = py - 4.65;
        const nLen = Math.hypot(nz, ny) || 1;
        const oz = pz + (nz / nLen) * radialOffset;
        const oy = py + (ny / nLen) * radialOffset;
        const u = i / segs;
        pos.push(ax + x0, oy, az + oz, ax + x1, oy, az + oz);
        uvs.push(0, u * 2, (x1 - x0) / 4, u * 2);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const dIdx = a + 3;
        idx.push(a, b, c, b, dIdx, c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return withColorHex ? withVertexColor(g, withColorHex) : g;
    };

    const corrugatedRoofGeo = loftProfile(-roofLen / 2, roofLen / 2, 0);
    // Textured metallic grey-slate underside soffit with dark purlin/rafter lines
    const soffitGeo = loftProfile(-roofLen / 2, roofLen / 2, -0.14);

    // 11 Thick Royal-Blue Arched Structural Ribs (#244d9c) + thin white clamp bands at y ~ 7.3m
    for (let i = 0; i < 11; i++) {
      const rx = -14.7 + i * step;
      parts.push(loftProfile(rx - 0.29, rx + 0.29, 0.22, palette.auditoriumBlueRib));
      for (const side of [-1, 1]) {
        const clamp = withVertexColor(new THREE.BoxGeometry(0.64, 0.22, 0.44), '#f2f0ea');
        clamp.translate(ax + rx, 7.3, az + side * 6.95);
        parts.push(clamp);
      }
    }

    // 3. Collinear Structural Steel Box-Truss Legs continuing directly from (z=±7.85, y=4.65) to footing (z=±9.65, y=0)
    const dir = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();

    const addBar = (a: THREE.Vector3, b: THREE.Vector3, thickness: number, hex: string) => {
      dir.subVectors(b, a);
      const len = dir.length();
      if (len < 0.01) return;
      mid.addVectors(a, b).multiplyScalar(0.5);
      quat.setFromUnitVectors(up, dir.clone().normalize());
      const bar = withVertexColor(new THREE.BoxGeometry(thickness, len, thickness), hex);
      bar.applyQuaternion(quat);
      bar.translate(mid.x, mid.y, mid.z);
      trussParts.push(bar);
    };

    for (let i = 0; i < 11; i++) {
      const rx = ax - 14.7 + i * step;
      for (const side of [-1, 1]) {
        const zTop = az + side * 7.85;
        const zBot = az + side * 9.65;
        const chordOff = 0.21;
        const tA = new THREE.Vector3(rx, 4.65, zTop - chordOff);
        const bA = new THREE.Vector3(rx, 0.16, zBot - chordOff);
        const tB = new THREE.Vector3(rx, 4.65, zTop + chordOff);
        const bB = new THREE.Vector3(rx, 0.16, zBot + chordOff);
        addBar(tA, bA, 0.1, '#5b636e');
        addBar(tB, bB, 0.1, '#5b636e');

        for (let k = 0; k < 5; k++) {
          const u0 = k / 5;
          const u1 = (k + 1) / 5;
          const p0 = k % 2 === 0 ? new THREE.Vector3().lerpVectors(tA, bA, u0) : new THREE.Vector3().lerpVectors(tB, bB, u0);
          const p1 = k % 2 === 0 ? new THREE.Vector3().lerpVectors(tB, bB, u1) : new THREE.Vector3().lerpVectors(tA, bA, u1);
          addBar(p0, p1, 0.065, '#6e7682');
        }

        const pad = withVertexColor(new THREE.BoxGeometry(0.8, 0.35, 0.8), '#c9c4ba');
        pad.translate(rx, 0.175, zBot);
        trussParts.push(pad);
      }
    }

    // Warm terracotta-brick pedestrian verge along +Z road-facing side under trusses
    const verge = withVertexColor(new THREE.BoxGeometry(roofLen, 0.05, 3.2), '#c98e6d');
    verge.translate(ax, 0.025, az + d / 2 + 2.4);
    parts.push(verge);

    // 10 Crisp Rectangular Trimmed Box Hedges neatly tucked between each pair of +Z truss footings
    for (let i = 0; i < 10; i++) {
      const hx = ax - 14.7 + (i + 0.5) * step;
      const hedge = withVertexColor(new THREE.BoxGeometry(2.05, 0.78, 0.92), '#4c7e38');
      hedge.translate(hx, 0.39, az + 9.65);
      parts.push(hedge);
    }

    // 4. Organic NW meadow clearing behind Auditorium
    const meadow = new THREE.Shape();
    meadow.moveTo(-29, 53);
    meadow.quadraticCurveTo(-32, 62, -31, 74);
    meadow.quadraticCurveTo(-28, 86, -18, 87);
    meadow.quadraticCurveTo(-10, 84, -8, 72);
    meadow.quadraticCurveTo(-7, 60, -13, 52);
    meadow.quadraticCurveTo(-21, 48, -29, 53);

    const meadowGeo = new THREE.ShapeGeometry(meadow, 18);
    meadowGeo.rotateX(-Math.PI / 2);
    const coloredMeadow = withVertexColor(meadowGeo, '#78b058');
    coloredMeadow.translate(0, 0.036, 0);
    parts.push(coloredMeadow);

    const edgeGeo = new THREE.ShapeGeometry(meadow, 18);
    edgeGeo.rotateX(-Math.PI / 2);
    edgeGeo.scale(1.07, 1, 1.06);
    const coloredEdge = withVertexColor(edgeGeo, '#6c9f52');
    coloredEdge.translate(1.2, 0.022, 4.0);
    parts.push(coloredEdge);

    const mergedSolids = mergeGeometries(parts, false);
    const mergedTrusses = mergeGeometries(trussParts, false);
    parts.forEach((p) => p.dispose());
    trussParts.forEach((p) => p.dispose());
    return { northSolidsGeo: mergedSolids, corrugatedRoofGeo, soffitGeo, auditoriumTrussGeo: mergedTrusses };
  }, [palette.auditoriumBlueRib]);

  return (
    <group>
      {/* Merged Auditorium Recessed Cream/Olive Hall, Blue Ribs, Brick Verge, Box Hedges & NW Clearing */}
      <mesh geometry={northSolidsGeo} castShadow={shadows} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors roughness={0.86} side={THREE.DoubleSide} />
      </mesh>

      {/* Open-Ended Corrugated Off-White Hooded Barrel Roof */}
      <mesh geometry={corrugatedRoofGeo} castShadow={shadows} receiveShadow={shadows}>
        <meshStandardMaterial
          map={corrugatedMaps.map}
          bumpMap={corrugatedMaps.bumpMap}
          bumpScale={0.02}
          roughness={0.68}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Metallic Grey-Slate Underside Rafter Soffit (visible under open hood) */}
      <mesh geometry={soffitGeo} receiveShadow={shadows}>
        <meshStandardMaterial
          map={soffitTex}
          color="#ffffff"
          roughness={0.78}
          emissive="#222833"
          emissiveIntensity={0.35}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 22 Collinear Steel Box-Truss Legs + Concrete Footings (1 draw call) */}
      <mesh geometry={auditoriumTrussGeo} castShadow={shadows} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors roughness={0.5} metalness={0.45} />
      </mesh>

      {/* Merged Hostels + SMVMCH Backdrop Facades & Hipped Roofs (3 draw calls total) */}
      <mesh geometry={hostelWallGeo}>
        <meshStandardMaterial map={hostelFacadeTex} roughness={0.88} />
      </mesh>
      <mesh geometry={smvmchWallGeo}>
        <meshStandardMaterial map={smvmchFacadeTex} roughness={0.88} />
      </mesh>
      <mesh geometry={backdropRoofGeo}>
        <meshStandardMaterial vertexColors roughness={0.84} />
      </mesh>
    </group>
  );
};

export const RoadNetworkAndLamps: React.FC<{ palette: WorldPalette; shadows: boolean }> = ({
  palette,
  shadows,
}) => {
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const lightPoolRef = useRef<THREE.InstancedMesh>(null);

  const poolTex = useMemo(() => createLightPoolTexture(), []);
  const asphaltTex = useMemo(() => getAsphaltTexture(), []);
  const sidewalkTex = useMemo(() => getApjPlazaTexture(), []);

  // Stylized Yellow MVIT College Bus parked neatly along curved SW outer road (1 merged draw call)
  const busGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, hex: string) => {
      const vg = withVertexColor(g, hex);
      vg.translate(x, y, z);
      parts.push(vg);
    };
    // Main yellow bus body + roof + crimson stripe
    add(new THREE.BoxGeometry(6.8, 2.15, 2.35), 0, 1.48, 0, '#ebbd2f');
    add(new THREE.BoxGeometry(6.5, 0.18, 2.2), 0, 2.6, 0, '#f4f1ea');
    add(new THREE.BoxGeometry(6.84, 0.24, 2.38), 0, 1.05, 0, '#9c2932');
    // Tinted side windows & front windshield
    add(new THREE.BoxGeometry(5.6, 0.72, 2.38), -0.25, 1.85, 0, '#2e4559');
    add(new THREE.BoxGeometry(0.14, 0.85, 2.05), 3.36, 1.82, 0, '#2e4559');
    // 4 wheels + bumpers
    for (const wx of [-2.05, 2.05]) {
      for (const wz of [-1.08, 1.08]) {
        const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
        wheel.rotateX(Math.PI / 2);
        add(wheel, wx, 0.42, wz, '#23262b');
      }
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // Layer wider light-grey curb underlay (y=0.032) underneath continuous charcoal asphalt (y=0.052) so T-junctions stay clean!
  const { roadGeo, curbGeo, sidewalkGeo } = useMemo(() => {
    const roadParts: THREE.BufferGeometry[] = [];
    const curbParts: THREE.BufferGeometry[] = [];
    const walkParts: THREE.BufferGeometry[] = [];

    for (const sp of ROAD_SPLINES) {
      roadParts.push(buildSplineRibbonGeometry(sp.points, sp.width, 0.052, sp.samples));
      curbParts.push(buildSplineRibbonGeometry(sp.points, sp.width + 0.76, 0.032, sp.samples));
    }

    // NW road cul-de-sac turnaround bulb & 2 concrete bollards at [-31.0, -86.0]
    const culRoad = new THREE.CircleGeometry(4.35, 24);
    culRoad.rotateX(-Math.PI / 2);
    culRoad.translate(-31.0, 0.052, -86.0);
    roadParts.push(culRoad);

    const culCurb = new THREE.CircleGeometry(4.85, 24);
    culCurb.rotateX(-Math.PI / 2);
    culCurb.translate(-31.0, 0.032, -86.0);
    curbParts.push(culCurb);

    for (const bx of [-32.5, -29.5]) {
      const bollard = new THREE.CylinderGeometry(0.15, 0.17, 0.75, 8);
      bollard.translate(bx, 0.375, -90.4);
      curbParts.push(bollard);
    }

    for (const sw of SIDEWALK_SPLINES) {
      walkParts.push(buildSplineRibbonGeometry(sw, 1.5, 0.038, 20));
    }

    const mr = mergeGeometries(roadParts, false);
    const mc = mergeGeometries(curbParts, false);
    const mw = mergeGeometries(walkParts, false);
    roadParts.forEach((p) => p.dispose());
    curbParts.forEach((p) => p.dispose());
    walkParts.forEach((p) => p.dispose());
    return { roadGeo: mr, curbGeo: mc, sidewalkGeo: mw };
  }, []);

  const poolPositions = useMemo(() => {
    const pts: Array<[number, number, number]> = LAMP_POST_POSITIONS.map(([x, , z]) => [x, 0.095, z]);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      pts.push([Math.cos(ang) * 6.5, 0.095, Math.sin(ang) * 6.5]);
    }
    return pts;
  }, []);

  useLayoutEffect(() => {
    LAMP_POST_POSITIONS.forEach(([x, y, z], i) => {
      _dummy.position.set(x, y + 2.15, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      poleRef.current?.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(x, y + 4.35, z);
      _dummy.updateMatrix();
      bulbRef.current?.setMatrixAt(i, _dummy.matrix);
    });
    if (poleRef.current) poleRef.current.instanceMatrix.needsUpdate = true;
    if (bulbRef.current) bulbRef.current.instanceMatrix.needsUpdate = true;

    poolPositions.forEach(([x, y, z], i) => {
      const radius = i < LAMP_POST_POSITIONS.length ? 4.8 : 3.2;
      _dummy.position.set(x, y, z);
      _dummy.rotation.set(-Math.PI / 2, 0, 0);
      _dummy.scale.set(radius, radius, 1);
      _dummy.updateMatrix();
      lightPoolRef.current?.setMatrixAt(i, _dummy.matrix);
    });
    if (lightPoolRef.current) lightPoolRef.current.instanceMatrix.needsUpdate = true;
  }, [poolPositions]);

  const showNightPools = palette.isNight || palette.lampBulbIntensity > 0.35;

  return (
    <group>
      {/* Sun-Washed Slate Asphalt Roads (y=0.052) cleanly above Light-Grey Curb Underlay (y=0.032) */}
      <mesh geometry={curbGeo} receiveShadow={shadows}>
        <meshStandardMaterial color={palette.curb} roughness={0.86} />
      </mesh>
      <mesh geometry={roadGeo} receiveShadow={shadows}>
        <meshStandardMaterial
          map={asphaltTex}
          color="#ffffff"
          roughness={0.88}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Warm Terracotta Brick Sidewalk outside Compound Wall along Gate Approach */}
      <mesh geometry={sidewalkGeo} receiveShadow={shadows}>
        <meshStandardMaterial map={sidewalkTex} color="#ffffff" roughness={0.88} />
      </mesh>

      {/* Stylized MVIT Yellow College Bus parked neatly along straight outer SW road shoulder */}
      <mesh
        geometry={busGeo}
        position={[-18.0, 0.03, 24.8]}
        rotation={[0, 0.08, 0]}
        receiveShadow={shadows}
      >
        <meshStandardMaterial vertexColors roughness={0.55} />
      </mesh>

      <instancedMesh ref={poleRef} args={[undefined, undefined, LAMP_POST_POSITIONS.length]}>
        <cylinderGeometry args={[0.075, 0.11, 4.3, 8]} />
        <meshStandardMaterial color={palette.lampPole} roughness={0.6} />
      </instancedMesh>

      <instancedMesh ref={bulbRef} args={[undefined, undefined, LAMP_POST_POSITIONS.length]}>
        <sphereGeometry args={[0.22, 10, 8]} />
        <meshStandardMaterial
          color="#fff6e0"
          emissive={palette.lampBulbEmissive}
          emissiveIntensity={palette.lampBulbIntensity}
          roughness={0.3}
        />
      </instancedMesh>

      <instancedMesh
        ref={lightPoolRef}
        args={[undefined, undefined, poolPositions.length]}
        visible={showNightPools}
        frustumCulled={false}
      >
        <circleGeometry args={[1, 18]} />
        <meshBasicMaterial
          map={poolTex}
          transparent
          opacity={palette.isNight ? 0.92 : 0.45}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </instancedMesh>
    </group>
  );
};

export const EntranceAndGazebo: React.FC<{ palette: WorldPalette; shadows: boolean }> = ({
  palette,
  shadows,
}) => {
  const [gx, gy, gz] = GAZEBO_SPEC.position;
  const [ex, ey, ez] = ENTRANCE_ARCH_SPEC.position;
  const postRef = useRef<THREE.InstancedMesh>(null);
  const brickAndCrimsonRef = useRef<THREE.InstancedMesh>(null);
  const compoundConcreteRef = useRef<THREE.InstancedMesh>(null);
  const compoundIronRef = useRef<THREE.InstancedMesh>(null);

  const gateConcreteTex = useMemo(() => getGateConcreteTexture(), []);
  const stoneSignTex = useMemo(() => createStoneSignTexture(), []);
  const cabinWindowTex = useMemo(() => getWindowMullionTexture(), []);
  const signMaterials = useMemo(() => {
    const charcoal = new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: 0.86 });
    const frontSign = new THREE.MeshStandardMaterial({ map: stoneSignTex, roughness: 0.82 });
    return [charcoal, charcoal, charcoal, charcoal, frontSign, charcoal];
  }, [stoneSignTex]);

  const wallSpans = useMemo(() => {
    return [
      ...samplePolylineSpans(COMPOUND_WALL_PATHS.left, 4.2),
      ...samplePolylineSpans(COMPOUND_WALL_PATHS.right, 4.2),
    ];
  }, []);

  const pillarPoints = useMemo(() => {
    const pts: Array<[number, number]> = [];
    for (const path of [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right]) {
      const spans = samplePolylineSpans(path, 4.2);
      spans.forEach((sp, i) => {
        if (i === 0) pts.push([sp.x0, sp.z0]);
        pts.push([sp.x1, sp.z1]);
      });
    }
    return pts;
  }, []);

  const slateGateGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      g.translate(x, y, z);
      parts.push(g);
    };

    addBox(0.95, 4.4, 0.95, -3.85, 2.2, 0);
    addBox(0.95, 4.4, 0.95, 3.85, 2.2, 0);
    addBox(ENTRANCE_ARCH_SPEC.width + 0.3, 1.05, 1.1, 0, 4.15, 0);
    addBox(2.0, 2.5, 2.1, -5.2, 1.25, -0.3);

    const shape = new THREE.Shape();
    const mw = 3.2;
    const mh = 4.6;
    shape.moveTo(-mw / 2, 0);
    shape.lineTo(mw / 2, 0);
    shape.lineTo(mw / 2, mh);
    shape.lineTo(-mw / 2, mh);
    shape.closePath();

    const hole = new THREE.Path();
    hole.absarc(0, 2.75, 0.68, 0, Math.PI * 2, true);
    shape.holes.push(hole);

    const monolith = new THREE.ExtrudeGeometry(shape, { depth: 0.85, bevelEnabled: false, curveSegments: 20 }).toNonIndexed();
    // Normalize ExtrudeGeometry UVs into [0..1] so concrete panel-joint seams tile cleanly
    const uvAttr = monolith.attributes.uv;
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setXY(i, (uvAttr.getX(i) + 1.6) / 3.2, uvAttr.getY(i) / 4.6);
      }
    }
    monolith.translate(5.95, 0, -0.15);
    parts.push(monolith);

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  const gazeboRoofAndWallGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];

    const plinth = new THREE.CylinderGeometry(GAZEBO_SPEC.radius, GAZEBO_SPEC.radius + 0.3, 0.3, 20).toNonIndexed();
    plinth.translate(0, 0.15, 0);
    parts.push(plinth);

    const rim = new THREE.CylinderGeometry(GAZEBO_SPEC.radius - 0.15, GAZEBO_SPEC.radius, 0.28, 20).toNonIndexed();
    rim.translate(0, 3.08, 0);
    parts.push(rim);

    const dome = new THREE.SphereGeometry(2.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52).toNonIndexed();
    dome.translate(0, 3.22, 0);
    parts.push(dome);

    const finial = new THREE.CylinderGeometry(0.06, 0.16, 0.45, 8).toNonIndexed();
    finial.translate(0, 5.42, 0);
    parts.push(finial);

    const wall = new THREE.CylinderGeometry(4.4, 4.5, 0.65, 14, 1, false, Math.PI * 0.55, Math.PI * 0.6).toNonIndexed();
    wall.translate(0, 0.32, 0);
    parts.push(wall);

    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  // Total black iron instances: 2 rails + 4 pickets per wall span + 12 gate bars
  const totalIronCount = wallSpans.length * 6 + 12;
  const totalConcreteCount = wallSpans.length + pillarPoints.length;

  useLayoutEffect(() => {
    if (postRef.current) {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.2;
        _dummy.position.set(gx + Math.cos(ang) * 1.95, gy + 1.65, gz + Math.sin(ang) * 1.95);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        postRef.current.setMatrixAt(i, _dummy.matrix);
      }
      postRef.current.instanceMatrix.needsUpdate = true;
    }

    if (brickAndCrimsonRef.current) {
      let idx = 0;
      _color.set('#963b33');
      for (let a = 0; a < 5; a++) {
        const theta = Math.PI * 0.6 + a * 0.3;
        const r = 4.3;
        const px = gx + Math.cos(theta) * r;
        const pz = gz + Math.sin(theta) * r;
        const rotY = -theta + Math.PI / 2;

        const frameBasis = new THREE.Object3D();
        frameBasis.position.set(px, gy, pz);
        frameBasis.rotation.set(0, rotY, 0);
        frameBasis.updateMatrixWorld(true);

        const local = new THREE.Object3D();
        const segs: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [
          { pos: [-0.72, 1.55, 0], scale: [0.34, 3.1, 0.42] },
          { pos: [0.72, 1.55, 0], scale: [0.34, 3.1, 0.42] },
          { pos: [0, 3.22, 0], scale: [1.85, 0.36, 0.46] },
        ];
        for (const s of segs) {
          local.position.set(...s.pos);
          local.scale.set(...s.scale);
          local.updateMatrix();
          brickAndCrimsonRef.current.setMatrixAt(idx, frameBasis.matrixWorld.clone().multiply(local.matrix));
          brickAndCrimsonRef.current.setColorAt(idx, _color);
          idx++;
        }
      }

      const gateBasis = new THREE.Object3D();
      gateBasis.position.set(ex, ey, ez);
      gateBasis.rotation.set(0, ENTRANCE_ARCH_SPEC.rotationY, 0);
      gateBasis.updateMatrixWorld(true);
      const local = new THREE.Object3D();
      _color.set(palette.rotundaCrimson);

      const crimsonParts: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [
        { pos: [0, 3.55, 0], scale: [ENTRANCE_ARCH_SPEC.width - 1.5, 0.18, 1.16] },
        { pos: [-3.28, 1.8, 0], scale: [0.16, 3.5, 1.02] },
        { pos: [3.28, 1.8, 0], scale: [0.16, 3.5, 1.02] },
        // Slim dark-red roof fascia lip on Gate's left security cabin
        { pos: [-5.2, 2.46, -0.3], scale: [2.14, 0.16, 2.24] },
      ];
      crimsonParts.forEach((p) => {
        local.position.set(...p.pos);
        local.scale.set(...p.scale);
        local.updateMatrix();
        brickAndCrimsonRef.current?.setMatrixAt(idx, gateBasis.matrixWorld.clone().multiply(local.matrix));
        brickAndCrimsonRef.current?.setColorAt(idx, _color);
        idx++;
      });

      brickAndCrimsonRef.current.instanceMatrix.needsUpdate = true;
      if (brickAndCrimsonRef.current.instanceColor) {
        brickAndCrimsonRef.current.instanceColor.needsUpdate = true;
      }
    }

    // Continuous Compound Wall Dwarf Base + Stone Pillars (1 InstancedMesh)
    if (compoundConcreteRef.current) {
      let cIdx = 0;
      for (const sp of wallSpans) {
        _dummy.position.set(sp.cx, 0.325, sp.cz);
        _dummy.rotation.set(0, sp.rotY, 0);
        _dummy.scale.set(sp.len + 0.1, 0.65, 0.28);
        _dummy.updateMatrix();
        compoundConcreteRef.current.setMatrixAt(cIdx++, _dummy.matrix);
      }
      for (const [px, pz] of pillarPoints) {
        _dummy.position.set(px, 0.825, pz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(0.38, 1.65, 0.38);
        _dummy.updateMatrix();
        compoundConcreteRef.current.setMatrixAt(cIdx++, _dummy.matrix);
      }
      compoundConcreteRef.current.instanceMatrix.needsUpdate = true;
    }

    // Continuous Black Wrought-Iron Railings + Slightly-Open Gate Leaf Bars (1 InstancedMesh)
    if (compoundIronRef.current) {
      let iIdx = 0;
      const spanBasis = new THREE.Object3D();
      const local = new THREE.Object3D();

      for (const sp of wallSpans) {
        spanBasis.position.set(sp.cx, 0, sp.cz);
        spanBasis.rotation.set(0, sp.rotY, 0);
        spanBasis.updateMatrixWorld(true);

        // Top rail + bottom rail
        for (const ry of [0.76, 1.52]) {
          local.position.set(0, ry, 0);
          local.rotation.set(0, 0, 0);
          local.scale.set(sp.len, 0.055, 0.055);
          local.updateMatrix();
          compoundIronRef.current.setMatrixAt(iIdx++, spanBasis.matrixWorld.clone().multiply(local.matrix));
        }

        // 4 vertical pickets per bay
        for (let p = 0; p < 4; p++) {
          const px = ((p + 0.5) / 4 - 0.5) * (sp.len - 0.5);
          local.position.set(px, 1.12, 0);
          local.scale.set(0.045, 0.86, 0.045);
          local.updateMatrix();
          compoundIronRef.current.setMatrixAt(iIdx++, spanBasis.matrixWorld.clone().multiply(local.matrix));
        }
      }

      const leaves: Array<{ hingeX: number; angle: number; dir: number }> = [
        { hingeX: -3.2, angle: 1.43, dir: 1 },
        { hingeX: 3.2, angle: -1.43, dir: -1 },
      ];
      for (const leaf of leaves) {
        const leafBasis = new THREE.Object3D();
        leafBasis.position.set(ex + leaf.hingeX, ey, ez);
        leafBasis.rotation.set(0, leaf.angle, 0);
        leafBasis.updateMatrixWorld(true);

        for (let b = 0; b < 5; b++) {
          local.position.set(leaf.dir * (0.25 + b * 0.48), 1.15, 0);
          local.rotation.set(0, 0, 0);
          local.scale.set(0.06, 2.1, 0.06);
          local.updateMatrix();
          compoundIronRef.current.setMatrixAt(iIdx++, leafBasis.matrixWorld.clone().multiply(local.matrix));
        }
        local.position.set(leaf.dir * 1.2, 2.1, 0);
        local.scale.set(2.4, 0.08, 0.08);
        local.updateMatrix();
        compoundIronRef.current.setMatrixAt(iIdx++, leafBasis.matrixWorld.clone().multiply(local.matrix));
      }

      compoundIronRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [gx, gy, gz, ex, ey, ez, palette.rotundaCrimson, wallSpans, pillarPoints]);

  return (
    <group>
      {/* SW Domed Gazebo Pavilion */}
      <mesh position={[gx, gy, gz]} geometry={gazeboRoofAndWallGeo} receiveShadow={shadows}>
        <meshStandardMaterial color="#e8c7a9" roughness={0.78} />
      </mesh>
      <instancedMesh ref={postRef} args={[undefined, undefined, 6]}>
        <cylinderGeometry args={[0.12, 0.14, 3.0, 8]} />
        <meshStandardMaterial color={palette.wallCream} roughness={0.8} />
      </instancedMesh>

      {/* 5 SW Red-Brick Portal Frames + Gate Crimson Trims */}
      <instancedMesh ref={brickAndCrimsonRef} args={[undefined, undefined, 19]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.74} />
      </instancedMesh>

      {/* Pattern 9: Continuous Compound Dwarf Wall & Stone Pillars (1 draw call) */}
      <instancedMesh ref={compoundConcreteRef} args={[undefined, undefined, totalConcreteCount]} receiveShadow={shadows}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#848990" roughness={0.86} />
      </instancedMesh>

      {/* Pattern 9: Black Wrought-Iron Railings + Slightly-Open Gate Bars (1 draw call) */}
      <instancedMesh ref={compoundIronRef} args={[undefined, undefined, totalIronCount]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#23262b" roughness={0.58} metalness={0.42} />
      </instancedMesh>

      {/* MVIT Main Gate Assembly at (0, 0, +13.0) */}
      <group position={[ex, ey, ez]} rotation={[0, ENTRANCE_ARCH_SPEC.rotationY, 0]}>
        <mesh geometry={slateGateGeo} castShadow={shadows} receiveShadow={shadows}>
          <meshStandardMaterial map={gateConcreteTex} color="#ffffff" roughness={0.76} />
        </mesh>

        {/* Left Security Cabin Mullioned Guard Windows (+Z approach & +X passage) */}
        <mesh position={[-5.2, 1.55, 0.77]}>
          <boxGeometry args={[1.15, 0.85, 0.08]} />
          <meshStandardMaterial map={cabinWindowTex} roughness={0.22} metalness={0.35} />
        </mesh>
        <mesh position={[-4.18, 1.55, -0.3]}>
          <boxGeometry args={[0.08, 0.85, 1.05]} />
          <meshStandardMaterial map={cabinWindowTex} roughness={0.22} metalness={0.35} />
        </mesh>

        <mesh position={[6.6, 1.0, 1.6]} material={signMaterials} castShadow={shadows} receiveShadow={shadows}>
          <boxGeometry args={[6.6, 2.0, 0.55]} />
        </mesh>
      </group>
    </group>
  );
};

export const liveTreePositions: Array<{ x: number; z: number; s: number }> = [];

export const FoliageAndPerimeter: React.FC<{
  palette: WorldPalette;
  shadows: boolean;
  treeDensity: number;
}> = ({ palette, shadows, treeDensity }) => {
  const { trees, shrubs } = useMemo(() => {
    const rand = mulberry32(42069);
    const list: Array<{ x: number; z: number; s: number; shade: number }> = [];
    const shrubList: Array<{ x: number; z: number; s: number }> = [];

    // Gate & Main Block walkway accent shrubs (Auditorium box hedges are crisp BoxGeometry in northSolidsGeo)
    for (const [sx, sz] of [
      [-5.2, 14.8],
      [-6.5, 14.9],
      [4.9, 14.8],
      [9.4, 14.9],
      [-5.6, -9.8],
      [5.6, -9.8],
    ]) {
      shrubList.push({ x: sx, z: sz, s: 0.78 });
    }

    // Helper to spawn lush overlapping natural groves (0 extra draw calls)
    const addGrove = (cx: number, cz: number, count: number, spread: number) => {
      for (let g = 0; g < count; g++) {
        const ang = rand() * Math.PI * 2;
        const dist = (0.15 + rand() * 0.85) * spread;
        const gx = cx + Math.cos(ang) * dist;
        const gz = cz + Math.sin(ang) * dist;
        // Keep X = -7.5..+7.5 Gate Sightline open on the South side
        if (gz > 18 && Math.abs(gx) < 7.6) continue;
        list.push({
          x: gx,
          z: gz,
          s: 0.85 + rand() * 0.6, // 0.85..1.45 natural height/crown variation
          shade: Math.floor(rand() * 3),
        });
      }
    };

    // ~135 clustered broadleaf trees filling real campus green zones (40 tris/tree => ~5,400 tris total)
    const groveCenters: Array<[number, number, number, number]> = [
      // Dense curved grove belt between APJ terraced lawn and +Z/East compound wall
      [25.5, 11.2, Math.round(5 * treeDensity), 3.6],
      [31.5, 9.2, Math.round(5 * treeDensity), 3.4],
      [34.2, 2.2, Math.round(5 * treeDensity), 3.4],
      [34.8, -5.8, Math.round(5 * treeDensity), 3.4],
      // Lush back-buffer belt between Main Block rear wall & back service road (z ~ -33..-37)
      [-22.0, -34.0, Math.round(4 * treeDensity), 3.8],
      [-8.0, -34.5, Math.round(4 * treeDensity), 3.8],
      [8.0, -34.5, Math.round(4 * treeDensity), 3.8],
      [24.0, -34.5, Math.round(4 * treeDensity), 3.8],
      // South buffer between MVIT & SMVMCH (framing X=0 Gate avenue)
      [-26, 28, Math.round(4 * treeDensity), 5.5],
      [-15, 29, Math.round(4 * treeDensity), 5.2],
      [15, 29, Math.round(4 * treeDensity), 5.2],
      [27, 29, Math.round(4 * treeDensity), 5.5],
      [38, 28, Math.round(3 * treeDensity), 5.0],
      [-20, 40, Math.round(4 * treeDensity), 6.5],
      [20, 42, Math.round(4 * treeDensity), 6.5],
      // East road outside APJ Space (framing Hostels border)
      [45, 16, Math.round(3 * treeDensity), 4.2],
      [46, 2, Math.round(3 * treeDensity), 4.0],
      [46, -14, Math.round(3 * treeDensity), 4.0],
      [46, -30, Math.round(3 * treeDensity), 4.0],
      [46, -48, Math.round(3 * treeDensity), 4.2],
      [46, -68, Math.round(3 * treeDensity), 4.5],
      // Behind Auditorium & framing NW Open Green Ground
      [8, -64, Math.round(4 * treeDensity), 5.2],
      [22, -64, Math.round(4 * treeDensity), 5.2],
      [33, -64, Math.round(3 * treeDensity), 4.8],
      [16, -78, Math.round(4 * treeDensity), 5.8],
      [-5, -62, Math.round(3 * treeDensity), 3.6],
      [-5, -78, Math.round(3 * treeDensity), 3.6],
      [-37, -58, Math.round(3 * treeDensity), 4.2],
      [-37, -76, Math.round(3 * treeDensity), 4.2],
      [-31, -94, Math.round(4 * treeDensity), 4.2],
      [-20, -92, Math.round(4 * treeDensity), 5.5],
      // West border & SW Gazebo / Rear Parking perimeter
      [-39, 18, Math.round(4 * treeDensity), 4.5],
      [-38, 0, Math.round(4 * treeDensity), 4.5],
      [-38, -20, Math.round(4 * treeDensity), 4.5],
      [-39, -38, Math.round(4 * treeDensity), 4.5],
    ];
    groveCenters.forEach(([cx, cz, cnt, sp]) => addGrove(cx, cz, Math.max(2, cnt), sp));

    // Curated campus accent trees (courtyard pockets, SW gazebo, APJ edges)
    const accents: Array<[number, number, number, number]> = [
      [-10.5, -2.0, 0.96, 0],
      [-14.5, 6.2, 1.04, 1],
      [11.5, 9.2, 0.98, 2],
      [-28.0, -25.0, 1.18, 2],
      [-4.0, -45.5, 1.12, 0],
      [34.5, -45.0, 1.1, 2],
    ];
    accents.forEach(([x, z, s, shade]) => list.push({ x, z, s, shade }));

    return { trees: list, shrubs: shrubList };
  }, [treeDensity]);

  useLayoutEffect(() => {
    liveTreePositions.length = 0;
    for (const t of trees) {
      liveTreePositions.push({ x: t.x, z: t.z, s: t.s });
    }
  }, [trees]);

  // Keep palm trees strictly tucked inside back/side green belts (ZERO in Courtyard or on road verge!)
  const palmPositions = useMemo<Array<[number, number, number]>>(
    () => [
      [-14.5, 0, -35.6],
      [-6.5, 0, -35.6],
      [1.5, 0, -35.6],
      [9.5, 0, -35.6],
      [17.5, 0, -35.6],
      [25.5, 0, -35.6],
      [33.5, 0, -35.6],
      [36.5, 0, -24.0],
      [36.5, 0, -14.0],
      [-31.0, 0, -16.0],
    ],
    []
  );

  // Slim vertical pencil-cypress / Ashoka trees along the white Main Block facade planter beds (Fix 4)
  const cypressPositions = useMemo<Array<[number, number, number]>>(
    () => [
      [-6.8, 0, -8.8],
      [-9.2, 0, -6.2],
      [-11.8, 0, -3.5],
      [-14.5, 0, -0.8],
      [6.8, 0, -11.4],
      [10.2, 0, -10.5],
      [13.6, 0, -9.6],
      [21.2, 0, -7.5],
      [24.6, 0, -6.6],
    ],
    []
  );

  // Stylized low-poly 6-frond radial star Palm Canopy (< 900 tris total for 10 palms)
  const palmCanopyGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const frond = new THREE.ConeGeometry(0.45, 2.2, 4);
      frond.scale(0.65, 1, 0.25);
      frond.rotateZ(-1.18);
      frond.translate(0.95, -0.15, 0);
      frond.rotateY(ang);
      parts.push(frond);
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const shrubRef = useRef<THREE.InstancedMesh>(null);
  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCanopyRef = useRef<THREE.InstancedMesh>(null);
  const cypressRef = useRef<THREE.InstancedMesh>(null);
  const windTimeRef = useRef({ value: 0 });

  // Low-poly 2-blob canopy geometry (detail=0, 40 tris/tree) with upward-biased smooth normals
  const canopyGeo = useMemo(() => {
    const blobs: Array<{ r: number; x: number; y: number; z: number }> = [
      { r: 1.42, x: 0, y: 0, z: 0 },
      { r: 1.05, x: 0.42, y: 0.56, z: -0.25 },
    ];
    const parts: THREE.BufferGeometry[] = [];
    for (const b of blobs) {
      const g = new THREE.IcosahedronGeometry(b.r, 0);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n = 1 + 0.08 * Math.sin(vx * 3.7 + vy * 2.9 + vz * 4.1);
        pos.setXYZ(i, vx * n + b.x, vy * n * 0.86 + b.y, vz * n + b.z);
      }
      g.computeVertexNormals();
      const norm = g.attributes.normal;
      for (let i = 0; i < norm.count; i++) {
        const nx = norm.getX(i);
        const ny = norm.getY(i);
        const nz = norm.getZ(i);
        // Upward-biased normals (45% toward +Y) for warm Ghibli/peopleofcity canopy shading
        const bx = nx * 0.55;
        const by = ny * 0.55 + 0.45;
        const bz = nz * 0.55;
        const len = Math.hypot(bx, by, bz) || 1;
        norm.setXYZ(i, bx / len, by / len, bz / len);
      }
      parts.push(g);
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return merged;
  }, []);

  const canopyMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.0 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windTimeRef.current;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wPhase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.25;
          float sway = sin(uTime * 1.45 + wPhase) * 0.075 * max(0.0, position.y + 0.8);
          transformed.x += sway;
          transformed.z += sway * 0.6;`
        );
    };
    mat.customProgramCacheKey = () => 'mvit-canopy-wind-v1';
    return mat;
  }, []);

  useFrame((_, delta) => {
    windTimeRef.current.value += Math.min(delta, 0.05);
  });

  useLayoutEffect(() => {
    const shades = [
      palette.treeFoliageA,
      palette.treeFoliageB,
      palette.treeFoliageC,
      '#5f964c',
    ];

    trees.forEach((t, i) => {
      _dummy.position.set(t.x, 1.25 * t.s, t.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(t.s, t.s, t.s);
      _dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(t.x, 3.05 * t.s, t.z);
      _dummy.rotation.set(0, i * 1.13, 0);
      _dummy.scale.set(1.05 * t.s, 0.96 * t.s, 1.05 * t.s);
      _dummy.updateMatrix();
      canopyRef.current?.setMatrixAt(i, _dummy.matrix);

      _color.set(shades[(t.shade + (i % 2)) % shades.length]);
      canopyRef.current?.setColorAt(i, _color);
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (canopyRef.current) {
      canopyRef.current.instanceMatrix.needsUpdate = true;
      if (canopyRef.current.instanceColor) canopyRef.current.instanceColor.needsUpdate = true;
    }

    shrubs.forEach((s, i) => {
      _dummy.position.set(s.x, 0.34, s.z);
      _dummy.rotation.set(0, i * 0.5, 0);
      _dummy.scale.set(0.65 * s.s, 0.45 * s.s, 0.65 * s.s);
      _dummy.updateMatrix();
      shrubRef.current?.setMatrixAt(i, _dummy.matrix);
      _color.set(palette.grassTrim);
      shrubRef.current?.setColorAt(i, _color);
    });
    if (shrubRef.current) {
      shrubRef.current.instanceMatrix.needsUpdate = true;
      if (shrubRef.current.instanceColor) shrubRef.current.instanceColor.needsUpdate = true;
    }

    palmPositions.forEach(([px, py, pz], i) => {
      const tilt = ((i % 3) - 1) * 0.06;
      _dummy.position.set(px, py + 2.35, pz);
      _dummy.rotation.set(tilt, i * 0.9, tilt * 0.5);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      palmTrunkRef.current?.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(px, py + 4.7, pz);
      _dummy.rotation.set(0, i * 0.85, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      palmCanopyRef.current?.setMatrixAt(i, _dummy.matrix);
    });
    if (palmTrunkRef.current) palmTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (palmCanopyRef.current) palmCanopyRef.current.instanceMatrix.needsUpdate = true;

    cypressPositions.forEach(([cxP, cyP, czP], i) => {
      _dummy.position.set(cxP, cyP + 1.6, czP);
      _dummy.rotation.set(0, i * 0.5, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      cypressRef.current?.setMatrixAt(i, _dummy.matrix);
    });
    if (cypressRef.current) cypressRef.current.instanceMatrix.needsUpdate = true;
  }, [trees, shrubs, palmPositions, cypressPositions, palette.treeFoliageA, palette.treeFoliageB, palette.treeFoliageC, palette.grassTrim]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, trees.length]}>
        <cylinderGeometry args={[0.14, 0.24, 2.5, 5]} />
        <meshStandardMaterial color={palette.treeTrunk} roughness={0.92} />
      </instancedMesh>

      <instancedMesh
        ref={canopyRef}
        args={[canopyGeo, canopyMat, trees.length]}
        castShadow={shadows}
        receiveShadow={shadows}
      />

      <instancedMesh ref={shrubRef} args={[undefined, undefined, shrubs.length]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>

      {/* 10 Stylized Low-Poly Palm Trees */}
      <instancedMesh ref={palmTrunkRef} args={[undefined, undefined, palmPositions.length]}>
        <cylinderGeometry args={[0.09, 0.16, 4.7, 5]} />
        <meshStandardMaterial color="#82664e" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={palmCanopyRef} args={[palmCanopyGeo, undefined, palmPositions.length]}>
        <meshStandardMaterial color="#4c8c3f" roughness={0.82} />
      </instancedMesh>

      {/* 9 Slim Vertical Pencil-Cypress / Ashoka Trees along White Main Block Facade */}
      <instancedMesh ref={cypressRef} args={[undefined, undefined, cypressPositions.length]}>
        <coneGeometry args={[0.32, 3.2, 6]} />
        <meshStandardMaterial color="#396331" roughness={0.86} />
      </instancedMesh>
    </group>
  );
};
