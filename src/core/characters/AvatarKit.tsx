import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createAvatarMesh, createBlobMesh, setAvatarFade, setAvatarLook, setAvatarSit, setAvatarStride, type AvatarLook, type AvatarStyle } from './avatarMesh';

/** The capsule's centre floats this far above the ground when standing */
export const PLAYER_REST_HEIGHT = 0.825;

interface StudentAvatarProps {
  accentColor: string;
  style: AvatarStyle;
  /** the college ID round the neck */
  lanyard: boolean;
  isMovingRef: React.MutableRefObject<boolean>;
  isRunningRef: React.MutableRefObject<boolean>;
  /** 0..1 of the full walking speed: a stroll takes shorter, slower steps */
  paceRef: React.MutableRefObject<number>;
  /** 1 = solid, 0 = gone: the camera is at the player's own head. Below 0 the ground shadow goes too */
  fadeRef: React.MutableRefObject<number>;
  /** 0 standing .. 1 sitting */
  sitRef: React.MutableRefObject<number>;
}

const IDENTITY = new THREE.Matrix4();

/** The player's own student: the same model as the NPCs, posed from the controller state */
/** What the player's own student wears */
export function playerLook(shirt: string, style: AvatarStyle, lanyard: boolean): AvatarLook {
  return {
    shirt,
    trouser: style === 'girl' ? '#3a3346' : '#2c3442',
    hair: '#231d1a',
    skin: '#c98f68',
    hairStyle: style === 'girl' ? 'wavy' : style === 'neutral' ? 'crop' : 'part',
    backpack: true,
    kurta: style === 'girl',
    lanyard,
  };
}

export const StudentAvatar: React.FC<StudentAvatarProps> = ({ accentColor, style, lanyard, isMovingRef, isRunningRef, paceRef, fadeRef, sitRef }) => {
  const { body, blob } = useMemo(() => {
    const mesh = createAvatarMesh([playerLook(accentColor, style, false)]);
    mesh.setMatrixAt(0, IDENTITY);
    mesh.name = 'player-avatar';
    mesh.frustumCulled = false;
    const shadow = createBlobMesh(1);
    shadow.setMatrixAt(0, IDENTITY);
    shadow.frustumCulled = false;
    return { body: mesh, blob: shadow };
  }, [accentColor, style]);

  // Clipping the ID on or off changes one bit of the look, not the mesh
  useEffect(() => setAvatarLook(body, 0, playerLook(accentColor, style, lanyard), 0), [body, accentColor, style, lanyard]);

  useEffect(
    () => () => {
      body.dispose();
      blob.dispose();
      blob.geometry.dispose();
      (blob.material as THREE.Material).dispose();
    },
    [body, blob]
  );

  const state = useMemo(() => ({ phase: 0, amount: 0 }), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = isMovingRef.current ? (isRunningRef.current ? 1.25 : 0.85 * (0.45 + 0.55 * paceRef.current)) : 0;
    state.amount += (target - state.amount) * (1 - Math.exp(-11 * dt));
    state.phase += dt * (isRunningRef.current ? 11.5 : 8 * (0.5 + 0.5 * paceRef.current));
    setAvatarStride(body, 0, state.phase, state.amount);
    setAvatarFade(body, 0, Math.max(0, fadeRef.current));
    setAvatarSit(body, 0, sitRef.current);
    blob.visible = fadeRef.current >= 0 && sitRef.current < 0.5; // a bench has a shadow of its own
    body.visible = fadeRef.current > 0.1; // the screen-door pattern only in passing, never as a lasting look
  });

  return (
    <group position={[0, -PLAYER_REST_HEIGHT, 0]}>
      <primitive object={body} />
      <primitive object={blob} position={[0, 0.02, 0]} />
    </group>
  );
};
