import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { StaticCollider } from 'bvhecctrl';
import type { ActivitySceneProps } from '../activities/types';
import { THIN_COLLIDER } from '../controller/viewModes';
import { requestShadowRedraw } from '../scene/shadowCasters';
import { createArenaScene } from './arenaScene';
import { arenaReady, type LeagueOptions } from './leagueState';
import { MatchScene } from './MatchScene';
import { BVH_OPTIONS } from '../world/bvhOptions';

/**
 * The arena, mounted inside the Canvas while a Ground League session runs (loaded on demand: React.lazy in groundLeague.tsx). The campus
 * sleeps meanwhile (CampusWorld `hibernate`). Its colliders join the player's world as two more StaticColliders: solid props, and
 * poles, nets and the barricade under THIN_COLLIDER so the follow camera looks past them. Phase 2A: the match runs on top (MatchScene).
 */
export default function ArenaWorld(props: ActivitySceneProps) {
  const { session } = props;
  const { highDetail = true, shadows = true } = (session.memory.options ?? {}) as Partial<LeagueOptions>;
  const scene = useMemo(() => createArenaScene({ highDetail, shadows }), [highDetail, shadows]);

  useEffect(() => {
    requestShadowRedraw(); // a new caster stands on the pitch: the cached map is drawn again
    arenaReady.set(true);
    return () => {
      arenaReady.set(false);
      scene.dispose();
    };
  }, [scene]);

  useFrame(({ clock }) => scene.tick(clock.elapsedTime));

  return (
    <group>
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName="league-arena">
        <mesh geometry={scene.geometry.collider} visible={false}>
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName={THIN_COLLIDER}>
        <mesh geometry={scene.geometry.thinCollider} visible={false}>
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      <primitive object={scene.group} />
      <MatchScene {...props} />
    </group>
  );
}
