import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { DetailZone, tagZone } from '../perf/detailZones';
import { SMALL_CANTEEN_SITE, atCanteen } from './newsStands';
import { CAMPUS_BOARD, CANTEEN_COUNTER } from './spots';

const TAP_DISTANCE = 16;
const STEAM_DISTANCE = 20;
const [SX, SY, SZ] = SMALL_CANTEEN_SITE.position;

/** Three soft puffs that rise from the boiler and the tea glasses: one draw call, six triangles, no texture */
export function createSteam(): THREE.InstancedMesh {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([0, 0.37, 0.71]), 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aStart;
      uniform float uTime;
      varying vec2 vP;
      varying float vLife;
      void main() {
        vP = position.xy * 2.0;
        vLife = fract(uTime * 0.32 + aStart);
        vec4 centre = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        centre.xy += vec2(sin(uTime * 1.3 + aStart * 9.0) * 0.05 * vLife, vLife * 0.5) + position.xy * mix(0.12, 0.34, vLife);
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP;
      varying float vLife;
      void main() {
        float soft = max(0.0, 1.0 - length(vP));
        gl_FragColor = vec4(vec3(0.96, 0.95, 0.92), soft * soft * 0.34 * smoothstep(0.0, 0.2, vLife) * (1.0 - vLife));
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, 3);
  const m = new THREE.Matrix4();
  [[1.22, 0.6, 0.38], [1.18, 0.6, 0.4], [0.88, 0.12, 0.43]].forEach(([x, y, z], i) => {
    const [wx, wz] = atCanteen(x, z);
    mesh.setMatrixAt(i, m.makeTranslation(wx, SY + CANTEEN_COUNTER.height + y, wz));
  });
  mesh.name = 'canteen-steam';
  mesh.renderOrder = 8;
  mesh.computeBoundingSphere();
  // the puffs are gone a short walk away: measured on the ground, as before
  return tagZone(mesh, { x: SX, y: 2, z: SZ, radius: 1, reach: STEAM_DISTANCE });
}

const Steam: React.FC = () => {
  const steam = useMemo(createSteam, []);
  const zone = useMemo(() => new DetailZone(steam.userData.zone), [steam]);
  useEffect(
    () => () => {
      steam.geometry.dispose();
      (steam.material as THREE.Material).dispose();
      steam.dispose();
    },
    [steam]
  );
  useFrame(({ clock }) => {
    steam.visible = zone.update().drawn;
    if (steam.visible) (steam.material as THREE.ShaderMaterial).uniforms.uTime.value = clock.elapsedTime;
  });
  return <primitive object={steam} />;
};

interface CanteenLayerProps {
  /** Full detail only: steam over the tea */
  steam: boolean;
  onCanteen: () => void;
  onBoard: () => void;
}

/** The live part of the canteen: steam and tap targets. The stall itself belongs to the static campus (build/canteen.ts) */
export const CanteenLayer: React.FC<CanteenLayerProps> = ({ steam, onCanteen, onBoard }) => {
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const press = useRef<(open: () => void) => (e: ThreeEvent<MouseEvent>) => void>((open) => (e) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return; // a camera drag, or a tap from across the avenue
    e.stopPropagation();
    open();
  }).current;
  const [bx, by, bz] = CAMPUS_BOARD.position;
  return (
    <group>
      {steam && !still && <Steam />}
      <mesh visible={false} position={[SX, SY + 1.4, SZ]} rotation={[0, SMALL_CANTEEN_SITE.rotationY, 0]} onClick={press(onCanteen)}>
        <boxGeometry args={[SMALL_CANTEEN_SITE.width, 2.8, SMALL_CANTEEN_SITE.depth]} />
      </mesh>
      <mesh visible={false} position={[bx, by + 1.45, bz + 0.1]} onClick={press(onBoard)}>
        <boxGeometry args={[CAMPUS_BOARD.width + 0.2, 1.6, 0.3]} />
      </mesh>
    </group>
  );
};
