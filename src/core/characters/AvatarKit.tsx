import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type HairStyle = 'crop' | 'part' | 'bun' | 'wavy';

function toColoredGeo(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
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

/** Build shared articulated student geometries (head+hair, torso+collar+backpack, arm, leg+shoe) */
export function buildAvatarPartGeometries(
  shirtHex: string,
  hairStyle: HairStyle = 'part',
  hasBackpack = true,
  skinHex = '#edc29f',
  hairHex = '#231d1a',
  trouserHex = '#2c3442'
): {
  torsoGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  armGeo: THREE.BufferGeometry;
  legGeo: THREE.BufferGeometry;
} {
  // 1. Torso + Collar + Optional Backpack (low-poly 7 segments)
  const torsoParts: THREE.BufferGeometry[] = [];
  const chest = new THREE.CylinderGeometry(0.18, 0.21, 0.46, 7);
  chest.scale(1.12, 1, 0.78);
  chest.translate(0, 0.24, 0);
  torsoParts.push(toColoredGeo(chest, shirtHex));

  const collar = new THREE.CylinderGeometry(0.085, 0.105, 0.07, 7);
  collar.translate(0, 0.49, 0);
  torsoParts.push(toColoredGeo(collar, '#f2ede4'));

  if (hasBackpack) {
    const pack = new THREE.BoxGeometry(0.28, 0.34, 0.14);
    pack.translate(0, 0.25, -0.19);
    torsoParts.push(toColoredGeo(pack, '#38404d'));
    const strapL = new THREE.BoxGeometry(0.05, 0.34, 0.04);
    strapL.translate(-0.1, 0.26, 0.12);
    torsoParts.push(toColoredGeo(strapL, '#38404d'));
    const strapR = strapL.clone();
    strapR.translate(0.2, 0, 0);
    torsoParts.push(toColoredGeo(strapR, '#38404d'));
  }

  const torsoGeo = mergeGeometries(torsoParts, false);
  torsoParts.forEach((p) => p.dispose());

  // 2. Neck + Rounded Head + Hair Style Variant (low-poly 8 segments)
  const headParts: THREE.BufferGeometry[] = [];
  const neck = new THREE.CylinderGeometry(0.058, 0.068, 0.1, 6);
  neck.translate(0, -0.02, 0);
  headParts.push(toColoredGeo(neck, skinHex));

  const skull = new THREE.SphereGeometry(0.185, 8, 6);
  skull.scale(0.96, 1.04, 0.96);
  skull.translate(0, 0.16, 0);
  headParts.push(toColoredGeo(skull, skinHex));

  const cap = new THREE.SphereGeometry(0.196, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
  cap.translate(0, 0.19, -0.015);
  headParts.push(toColoredGeo(cap, hairHex));

  if (hairStyle === 'part') {
    const bang = new THREE.BoxGeometry(0.24, 0.07, 0.12);
    bang.rotateZ(-0.18);
    bang.translate(-0.03, 0.28, 0.12);
    headParts.push(toColoredGeo(bang, hairHex));
  } else if (hairStyle === 'bun') {
    const bun = new THREE.SphereGeometry(0.085, 7, 5);
    bun.translate(0, 0.3, -0.18);
    headParts.push(toColoredGeo(bun, hairHex));
  } else if (hairStyle === 'wavy') {
    const back = new THREE.CylinderGeometry(0.18, 0.19, 0.18, 7, 1, false, Math.PI * 0.65, Math.PI * 1.7);
    back.translate(0, 0.12, -0.03);
    headParts.push(toColoredGeo(back, hairHex));
  }

  const headGeo = mergeGeometries(headParts, false);
  headParts.forEach((p) => p.dispose());

  // 3. Articulated Arm (pivoted at shoulder y=0)
  const armParts: THREE.BufferGeometry[] = [];
  const sleeve = new THREE.CylinderGeometry(0.052, 0.048, 0.28, 6);
  sleeve.translate(0, -0.14, 0);
  armParts.push(toColoredGeo(sleeve, shirtHex));
  const hand = new THREE.SphereGeometry(0.048, 6, 5);
  hand.translate(0, -0.3, 0);
  armParts.push(toColoredGeo(hand, skinHex));
  const armGeo = mergeGeometries(armParts, false);
  armParts.forEach((p) => p.dispose());

  // 4. Articulated Leg + Sneaker Shoe (pivoted at hip y=0)
  const legParts: THREE.BufferGeometry[] = [];
  const trouser = new THREE.CylinderGeometry(0.068, 0.056, 0.36, 6);
  trouser.translate(0, -0.18, 0);
  legParts.push(toColoredGeo(trouser, trouserHex));
  const shoe = new THREE.BoxGeometry(0.12, 0.08, 0.2);
  shoe.translate(0, -0.39, 0.035);
  legParts.push(toColoredGeo(shoe, '#f2ede4'));
  const sole = new THREE.BoxGeometry(0.126, 0.025, 0.206);
  sole.translate(0, -0.43, 0.035);
  legParts.push(toColoredGeo(sole, '#2b2d33'));
  const legGeo = mergeGeometries(legParts, false);
  legParts.forEach((p) => p.dispose());

  return { torsoGeo, headGeo, armGeo, legGeo };
}

interface StudentAvatarProps {
  accentColor: string;
  hairStyle?: HairStyle;
  hasBackpack?: boolean;
  isMovingRef: React.MutableRefObject<boolean>;
  isRunningRef: React.MutableRefObject<boolean>;
}

export const StudentAvatar: React.FC<StudentAvatarProps> = ({
  accentColor,
  hairStyle = 'part',
  hasBackpack = true,
  isMovingRef,
  isRunningRef,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Mesh>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const leftLegRef = useRef<THREE.Mesh>(null);
  const rightLegRef = useRef<THREE.Mesh>(null);

  const parts = useMemo(
    () => buildAvatarPartGeometries(accentColor, hairStyle, hasBackpack),
    [accentColor, hairStyle, hasBackpack]
  );

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();
    const moving = isMovingRef.current;
    const freq = isRunningRef.current ? 12.5 : 8.2;

    const legSwing = moving ? Math.sin(t * freq) * 0.55 : 0;
    const armSwing = moving ? -Math.sin(t * freq) * 0.45 : Math.sin(t * 1.8) * 0.03;

    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, legSwing, 12 * dt);
      rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, -legSwing, 12 * dt);
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, armSwing, 12 * dt);
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, -armSwing, 12 * dt);
    }
    if (rootRef.current) {
      const bob = moving ? Math.abs(Math.sin(t * freq)) * 0.055 : Math.sin(t * 2.2) * 0.014;
      rootRef.current.position.y = bob;
    }
    if (headRef.current) {
      const idleLook = moving ? 0 : Math.sin(t * 0.75) * 0.14;
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, idleLook, 4 * dt);
    }
  });

  return (
    <group>
      <group ref={rootRef}>
        {/* Torso + Collar + Backpack */}
        <mesh geometry={parts.torsoGeo} castShadow>
          <meshStandardMaterial vertexColors roughness={0.76} />
        </mesh>

        {/* Rounded Head + Hair Cap */}
        <mesh ref={headRef} position={[0, 0.52, 0]} geometry={parts.headGeo}>
          <meshStandardMaterial vertexColors roughness={0.72} />
        </mesh>

        {/* Left & Right Articulated Arms */}
        <mesh ref={leftArmRef} position={[-0.24, 0.42, 0]} geometry={parts.armGeo}>
          <meshStandardMaterial vertexColors roughness={0.76} />
        </mesh>
        <mesh ref={rightArmRef} position={[0.24, 0.42, 0]} geometry={parts.armGeo}>
          <meshStandardMaterial vertexColors roughness={0.76} />
        </mesh>

        {/* Left & Right Articulated Legs + Sneakers */}
        <mesh ref={leftLegRef} position={[-0.1, -0.02, 0]} geometry={parts.legGeo}>
          <meshStandardMaterial vertexColors roughness={0.82} />
        </mesh>
        <mesh ref={rightLegRef} position={[0.1, -0.02, 0]} geometry={parts.legGeo}>
          <meshStandardMaterial vertexColors roughness={0.82} />
        </mesh>
      </group>

      {/* Soft Grounded Contact Shadow */}
      <mesh position={[0, -0.47, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 16]} />
        <meshBasicMaterial color="#1d1814" transparent opacity={0.26} depthWrite={false} />
      </mesh>
    </group>
  );
};
