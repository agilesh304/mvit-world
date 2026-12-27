import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { StaticCollider } from 'bvhecctrl';
import { useStore } from '../../core/activities/store';
import { sfx } from '../../core/audio/sfx';
import { livePlayer } from '../../core/controller/livePlayer';
import { useCopy } from '../../core/copy/VibeContext';
import { treeChit } from '../../core/presence/chit';
import { DetailZone, detailView, tagZone, type ZoneSpec } from '../../core/perf/detailZones';
import { SHADOW_LAYER, requestShadowRedraw } from '../../core/scene/shadowCasters';
import type { CampusAnchors } from '../../core/world/anchors';
import { createSurfaceMaterial, sharedUniforms } from '../../core/world/materials';
import { festive, festivePlace, type TreasureKind } from '../festive';
import type { SeasonPlugin } from '../types';
import { BVH_OPTIONS } from '../../core/world/bvhOptions';
import { standSolids } from '../../core/world/extraSolids';
import { createDecorGeometry } from './decor';
import { createFairyLights, fairyBulbs } from './lights';
import { LANTERNS, TREE, TREE_TAP_DISTANCE } from './site';
import { CATCH, newTreasure, stepTreasure, type Treasure } from './treasure';
import SleighLayer from './SleighLayer';
import NewYearLayer from '../newYear/NewYearLayer';
import { nyMeshYear, nyPhase } from '../newYear/bridge';

/**
 * Decor and lights are campus-wide, so they are drawn whenever the campus core is in reach, and always from the drone: the festive
 * glow is the point of an aerial picture (perf/detailZones.ts). The reach covers the whole avenue down to the main road on both tiers, so the lit
 * roof and the star never go out behind you on the way. Two draw calls in view, one in the shadow pass (the tree)
 */
export const CHRISTMAS_ZONE: ZoneSpec = { x: 12, y: 6, z: -4, radius: 45, reach: 165, skyline: true };
/** Around the tree: its name, the passing chime and the tap */
const TREE_ZONE: ZoneSpec = { x: TREE.x, y: 3, z: TREE.z, radius: 2, reach: 14 };
/** A tap keeps every bulb on for this long, by day too */
const BOOST_SECONDS = 9;
const WISH_SECONDS = 4.2;
/** The action button offers the star this close to the tree; the festive card stays up a little farther out */
const AT_TREE = 3.1;
const BY_TREE = 8;
/** The tree drops treasures only with someone this near */
const DROP_REACH = 12;

/**
 * `highDetail`: the campus's tier, so the decor shares the campus's compiled building shader instead of compiling the other variant, and
 * Fast draws only New Year's Fast slots. `newYear`: the year New Year's instances spell (0: none; seasons/newYear/bridge.ts nyMeshYear)
 */
export function createChristmasMeshes(
  anchors: Pick<CampusAnchors, 'MAIN_ROOF_EDGE'>,
  highDetail = false,
  newYear = 0
): { decor: THREE.Mesh; lights: THREE.InstancedMesh } {
  const decor = new THREE.Mesh(createDecorGeometry(), createSurfaceMaterial(highDetail));
  decor.name = 'christmas-decor';
  decor.matrixAutoUpdate = false;
  decor.castShadow = true;
  decor.receiveShadow = true;
  decor.layers.enable(SHADOW_LAYER); // the tree casts on the plaza: the one extra call of the shadow pass
  const lights = createFairyLights(fairyBulbs(anchors), { fast: !highDetail, year: newYear || undefined });
  lights.matrixAutoUpdate = false;
  return { decor: tagZone(decor, CHRISTMAS_ZONE), lights: tagZone(lights, CHRISTMAS_ZONE) };
}

/** The latest fortune pulled, a star bobbing among the boughs (HTML, so no draw call). A tap reads it, another tap folds it up */
const PinnedChit: React.FC = () => {
  const t = useCopy().festive;
  const chit = useStore(treeChit);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [chit]);
  if (!chit) return null;
  return (
    <Html center position={[TREE.x, 3.2, TREE.z]} zIndexRange={[9, 0]}>
      <button type="button" data-ui-control="true" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`wish-pin pointer-events-auto ${open ? 'wish-pin-open' : ''}`}>
        <span className="wish-pin-name">★ {t.pinned(chit.name)}</span>
        {open && <span className="wish-pin-text">“{t.chits[chit.n](chit.name, chit.dept)}”</span>}
      </button>
    </Html>
  );
};

const ChristmasCampus: React.FC<{ anchors: CampusAnchors; highDetail?: boolean }> = ({ anchors, highDetail = false }) => {
  const copy = useCopy();
  // New Year inside Christmas: only when Supabase's switches (or `?season=christmas&newyear=1`) hold the two on together
  useStore(nyPhase);
  const year = nyMeshYear();
  const { decor, lights } = useMemo(() => createChristmasMeshes(anchors, highDetail, year), [anchors, highDetail, year]);
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const campus = useMemo(() => new DetailZone(CHRISTMAS_ZONE), []);
  const tree = useMemo(() => new DetailZone(TREE_ZONE), []);
  const [near, setNear] = useState(false);
  const [wish, setWish] = useState<number | null>(null);
  const state = useRef({ near: false, chimed: false, boost: 0, wishes: 0, wishUntil: 0, next: CATCH.first as number, rest: 0, drops: 0 });
  const treasure = useRef<Treasure | null>(null);
  const uniforms = (lights.material as THREE.ShaderMaterial).uniforms;

  useEffect(() => {
    requestShadowRedraw(); // the cached map has no tree yet
    return () => {
      decor.geometry.dispose();
      (decor.material as THREE.Material).dispose();
      lights.geometry.dispose();
      (lights.material as THREE.Material).dispose();
      lights.dispose();
      requestShadowRedraw();
    };
  }, [decor, lights]);

  useFrame((_, delta) => {
    const s = state.current;
    decor.visible = lights.visible = campus.update().drawn;
    // the tap's boost fades out over its last two seconds
    s.boost = Math.max(0, s.boost - delta);
    uniforms.uBoost.value = Math.min(1, s.boost / 2);
    if (s.wishUntil && sharedUniforms.uTime.value > s.wishUntil) {
      s.wishUntil = 0;
      setWish(null);
    }
    // the name over the tree, and one soft bell as you walk up after dark
    const now = tree.update().drawn && !detailView.drone; // no name tag over the aerial picture
    if (now !== s.near) {
      s.near = now;
      setNear(now);
    }
    const toTree = Math.hypot(livePlayer.x - TREE.x, livePlayer.z - TREE.z);
    if (toTree > 16) s.chimed = false;
    else if (!s.chimed && toTree < 9 && sharedUniforms.uNight.value > 0.3) {
      s.chimed = true;
      sfx.chime(1);
    }
    festivePlace.set(toTree < AT_TREE && livePlayer.y < 3 ? 'at' : toTree < BY_TREE ? 'by' : 'away');

    // the instant catch: after dark one comes down now and then, a bell brings one at once
    s.rest = Math.max(0, s.rest - delta);
    const t = treasure.current;
    if (!t) {
      if (toTree < DROP_REACH && sharedUniforms.uNight.value > 0.3 && (s.next -= delta) <= 0) release();
      return;
    }
    const end = stepTreasure(t, Math.min(delta, 0.1), livePlayer);
    const drop = uniforms.uDrop.value as THREE.Vector4;
    if (!end) return void drop.set(t.x, t.y, t.z, t.kind === 'star' ? 3 : 4);
    treasure.current = null;
    drop.w = 0;
    s.next = CATCH.every;
    s.rest = CATCH.rest;
    if (end === 'caught') {
      (uniforms.uBurst.value as THREE.Vector4).set(t.x, t.y, t.z, sharedUniforms.uTime.value);
      sfx.chime(3);
      sfx.coins();
      sfx.buzz(30);
      festive.news({ type: 'caught', kind: t.kind });
    }
  });

  /** A treasure leaves the canopy: a star, then a cake, in turn */
  const release = () => {
    const s = state.current;
    const kind: TreasureKind = s.drops % 2 ? 'cake' : 'star';
    treasure.current = newTreasure(kind, livePlayer.x, livePlayer.z, s.drops % 4 < 2 ? 1 : -1);
    s.drops++;
    sfx.chime(1);
    festive.news({ type: 'drop', kind });
  };

  /** A wish star lit: the bell, the canopy's ripple, gold rising from the star. `quiet`: a friend's star, no coins and no treasure */
  const light = (quiet = false, at?: THREE.Vector3) => {
    const s = state.current;
    const now = sharedUniforms.uTime.value;
    uniforms.uWave.value = now;
    const from = uniforms.uWaveAt.value as THREE.Vector3;
    if (at) from.copy(at);
    else from.set(TREE.x, TREE.starY, TREE.z);
    (uniforms.uBurst.value as THREE.Vector4).set(TREE.x, TREE.starY, TREE.z, now);
    s.boost = BOOST_SECONDS;
    sfx.chime(5);
    sfx.buzz(18);
    s.wishUntil = now + WISH_SECONDS;
    setWish(s.wishes++ % copy.festive.wishes.length);
    if (quiet) return;
    festive.news({ type: 'lit' });
    if (!treasure.current && s.rest <= 0) release();
  };
  const lightRef = useRef(light);
  lightRef.current = light;
  useEffect(() => {
    festive.light = (quiet) => lightRef.current(quiet);
    return () => {
      festive.light = () => {};
      festivePlace.set('away');
    };
  }, []);

  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.distance > TREE_TAP_DISTANCE) return; // a drag, or a tap from too far
    e.stopPropagation();
    // from across the plaza the tap only lights the canopy; the wish star is lit at the tree
    light(festivePlace.get() === 'away', e.point);
  };

  const courtyard = LANTERNS.find((l) => l.id === 'courtyard')!;
  const { collider: C } = TREE;
  // whatever drives about the campus stops at them too
  useEffect(() => {
    const [c, s] = [Math.cos(courtyard.rotationY) * 0.4, Math.sin(courtyard.rotationY) * 0.4];
    return standSolids([{ x: TREE.x, z: TREE.z, r: C.r }, { x: courtyard.at[0] + c, z: courtyard.at[2] - s, r: 0.35 }, { x: courtyard.at[0] - c, z: courtyard.at[2] + s, r: 0.35 }]);
  }, [courtyard, C]);
  return (
    <group>
      <primitive object={decor} onClick={tap} />
      <primitive object={lights} />
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName="christmas-tree">
        <mesh visible={false} position={[TREE.x, (C.y0 + C.y1) / 2, TREE.z]}>
          <cylinderGeometry args={[C.r, C.r, C.y1 - C.y0, 10]} />
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName="christmas-courtyard-star">
        <mesh visible={false} position={[courtyard.at[0], 1, courtyard.at[2]]} rotation={[0, courtyard.rotationY, 0]}>
          <boxGeometry args={[1.3, 2, 0.6]} />
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      <SleighLayer highDetail={highDetail} />
      {lights.userData.newYear?.year > 0 && <NewYearLayer lights={lights} fast={!highDetail} reducedMotion={calm} />}
      {near && <PinnedChit />}
      {(near || wish !== null) && (
        <Html center position={[TREE.x, TREE.starY + 0.9, TREE.z]} zIndexRange={[9, 0]} pointerEvents="none">
          <span className="name-plate">{wish !== null ? copy.festive.wishes[wish] : `${copy.festive.tree} · ${copy.festive.treeHint}`}</span>
        </Html>
      )}
    </group>
  );
};

export const christmasSeason: SeasonPlugin = {
  id: 'christmas',
  label: 'Pondicherry Christmas',
  PropsLayer: ChristmasCampus,
};
