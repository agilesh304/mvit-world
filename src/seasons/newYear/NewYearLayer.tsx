import React, { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { sfx } from '../../core/audio/sfx';
import { livePlayer } from '../../core/controller/livePlayer';
import { lookUp, skyLook } from '../../core/controller/skyLook';
import { PLAYER_REST_HEIGHT } from '../../core/characters/AvatarKit';
import { crowd } from '../../core/presence/campusNet';
import { NY_CHEERS, NY_CHEER_ACT, NY_CRACKER_ACT, NY_LANTERN_ACT, NY_WISHES } from '../../core/presence/crowd';
import { liveBody } from '../../core/presence/flair';
import { proxySky } from '../../core/scene/proxySky';
import { sharedUniforms } from '../../core/world/materials';
import { NEW_YEAR_SPHERE } from '../christmas/lights';
import { newYear, nyHere, nyLocal, nyMoment, nySparkler, type NyLaunch } from './bridge';
import { NY, SHELL_RISE, showShells, type Shell } from './schedule';
import { WORLD, proxyDim } from './world';
import { CRACKER, LANTERN, NY_POOLS, SlotPool, crackerSpot, nySpotAt } from './sky';

/** A burst this far off is no longer heard (world units) */
const HEARD = 170;
/** Sound travels about 286 units a second (343 m/s at 1.2 m a unit) */
const SOUND_SPEED = 286;
/** The sky look holds within this of the shows' middle (schedule.ts SHOW_SKY: the Red Tower to Central Park) */
const SKY_CORE = { x: 6, z: 6, r: 85 };
/** The ring's rainbow flash at midnight, seconds */
const FLASH = 8;
const ROCKET_RGB: Array<[number, number, number]> = [
  [1, 0.4, 0.42],
  [0.42, 0.7, 1],
  [0.5, 1, 0.6],
  [1, 0.85, 0.4],
  [0.9, 0.55, 1],
];

/** Chai Cheers' great rocket: gold, with a ring round it, and on Full a willow a breath later; as wide as a shell opens */
const MEGA: ReadonlyArray<{ rgb: [number, number, number]; look: number; after: number; up: number }> = [
  { rgb: [1, 0.8, 0.34], look: 0.99, after: 0, up: 0 },
  { rgb: [1, 0.36, 0.42], look: 1.99, after: 0.12, up: 0 },
  { rgb: [1, 0.9, 0.62], look: 2.99, after: 0.45, up: 2 },
];

const MEGA_AT = { beyond: 10, y: 17 } as const;
/** The stars while the fireworks are up, of the night's own */
const STARS_LOW = 0.12;

/** The tip of a sparkler held out in the right hand, from the soles and the body's yaw (forward is (-sin, -cos), right (cos, -sin)) */
export function sparklerTip(x: number, soles: number, z: number, yaw: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  out[0] = x + Math.cos(yaw) * 0.34 - Math.sin(yaw) * 0.42;
  out[1] = soles + 1.32;
  out[2] = z - Math.sin(yaw) * 0.34 - Math.cos(yaw) * 0.42;
  return out;
}

type V4 = THREE.Vector4;

/**
 * New Year in the sky and on the ground (docs/NEW_YEAR_PLAN.md): it drives the New Year instances of the Christmas fairy-lights mesh
 * (christmas/lights.ts) through their uniforms, so every effect here costs no draw call. The shows from the shared clock, the lanterns and
 * crackers this player lights (App asks, through bridge.ts) and the ones everybody near lights (their acts, polled from the crowd), the
 * sparklers in hand, the Red Tower's year and countdown ring, the booms, and the sky look while a show plays.
 */
const NewYearLayer: React.FC<{ lights: THREE.InstancedMesh; fast: boolean; reducedMotion?: boolean }> = ({ lights, fast, reducedMotion = false }) => {
  const u = (lights.material as THREE.ShaderMaterial).uniforms;
  const pools = useMemo(
    () => ({
      lantern: new SlotPool(fast ? NY_POOLS.lantern.fast : NY_POOLS.lantern.full),
      rocket: new SlotPool(fast ? NY_POOLS.rocket.fast : NY_POOLS.rocket.full),
      chakkar: new SlotPool(fast ? NY_POOLS.chakkar.fast : NY_POOLS.chakkar.full),
      pot: new SlotPool(fast ? NY_POOLS.pot.fast : NY_POOLS.pot.full),
    }),
    [fast]
  );
  const showSlots = fast ? NY_POOLS.shell.fast : NY_POOLS.shell.full;
  const sparklerSlots = fast ? NY_POOLS.sparkler.fast : NY_POOLS.sparkler.full;
  const state = useRef({
    live: false,
    phase: 'off' as string,
    showKey: -1,
    shells: [] as Shell[],
    boomed: -1,
    hold: false,
    flashAt: -1e9,
    heard: new Map<string, number>(),
    lit: new Map<string, number>(),
    stopHiss: null as null | (() => void),
  });
  const eye = useRef<THREE.Vector3 | null>(null);
  const tip: [number, number, number] = useMemo(() => [0, 0, 0], []);

  const launch = (kind: NyLaunch, x: number, y: number, z: number, own: boolean) => {
    const now = sharedUniforms.uTime.value;
    const near = Math.hypot(x - livePlayer.x, z - livePlayer.z);
    const g = Math.max(0, 1 - near / 60);
    if (kind === 'lantern') {
      const i = pools.lantern.claim(now, LANTERN.life);
      (u.uLantern.value[i] as V4).set(x, y, z, now);
      if (own) {
        sfx.lantern();
        lookUp(9);
      }
    } else if (kind === 'chakkar' || kind === 'pot') {
      const life = kind === 'chakkar' ? CRACKER.chakkar : CRACKER.pot;
      const i = pools[kind].claim(now, life);
      ((kind === 'chakkar' ? u.uChakkar : u.uPot).value[i] as V4).set(x, y, z, now);
      if (g > 0.05) sfx.hiss(life, (kind === 'chakkar' ? 0.05 : 0.06) * g, kind === 'chakkar' ? 3600 : 2400);
    } else if (kind === 'mega') {
      // not straight overhead, where nobody looking up would see it: a little beyond the glasses, seen from this screen's own lens
      const [dx, dz] = eye.current ? [x - eye.current.x, z - eye.current.z] : [0, 0];
      const d = Math.hypot(dx, dz) || 1;
      x += (dx / d) * MEGA_AT.beyond;
      z += (dz / d) * MEGA_AT.beyond;
      for (const b of MEGA.slice(0, pools.rocket.size)) {
        const slot = NY_POOLS.shell.full + pools.rocket.claim(now + b.after, SHELL_RISE + 3.6);
        (u.uShell.value[slot] as V4).set(x, y + MEGA_AT.y + b.up, z, now + b.after + SHELL_RISE);
        (u.uShellLook.value[slot] as V4).set(b.rgb[0], b.rgb[1], b.rgb[2], b.look);
      }
      sfx.rocketUp(Math.max(0.2, g));
      window.setTimeout(() => sfx.boom(Math.max(0, 1 - Math.hypot(near, CRACKER.rocketY) / HEARD), Math.hypot(near, CRACKER.rocketY) / SOUND_SPEED, true), SHELL_RISE * 1000);
      if (near < 40) lookUp(8);
    } else {
      const i = pools.rocket.claim(now, SHELL_RISE + 2.4);
      const slot = NY_POOLS.shell.full + i;
      const a = Math.random() * Math.PI * 2;
      (u.uShell.value[slot] as V4).set(x + Math.cos(a) * 1.5, y + CRACKER.rocketY + Math.random() * 4, z + Math.sin(a) * 1.5, now + SHELL_RISE);
      const rgb = ROCKET_RGB[Math.floor(Math.random() * ROCKET_RGB.length)];
      (u.uShellLook.value[slot] as V4).set(rgb[0], rgb[1], rgb[2], (Math.random() < 0.3 ? 1 : 0) + 0.6);
      sfx.rocketUp(Math.max(0.15, g));
      const far = Math.hypot(near, CRACKER.rocketY);
      window.setTimeout(() => sfx.boom(Math.max(0, 1 - far / HEARD) * 0.8, far / SOUND_SPEED), SHELL_RISE * 1000);
      if (own) lookUp(7);
    }
  };
  const sparkle = (on: boolean) => {
    const s = state.current;
    nyLocal.sparkler = on;
    nyLocal.sparklerAt = sharedUniforms.uTime.value;
    nySparkler.set(on);
    s.stopHiss?.();
    s.stopHiss = on ? sfx.hiss(CRACKER.sparkler, 0.022, 6200) : null;
  };
  const launchRef = useRef(launch);
  launchRef.current = launch;
  const sparkleRef = useRef(sparkle);
  sparkleRef.current = sparkle;
  useEffect(() => {
    newYear.launch = (kind, x, y, z, own) => launchRef.current(kind, x, y, z, own);
    newYear.sparkle = (on) => sparkleRef.current(on);
    return () => {
      newYear.launch = () => {};
      newYear.sparkle = () => {};
      if (nyLocal.sparkler) sparkleRef.current(false);
      skyLook.hold = false;
      proxySky.want = 0;
      nyHere.set(null);
      lights.boundingSphere = (lights.userData.strungSphere as THREE.Sphere | undefined)?.clone() ?? lights.boundingSphere;
    };
  }, [lights]);

  useFrame(({ camera }, delta) => {
    eye.current = camera.position;
    const s = state.current;
    const now = sharedUniforms.uTime.value;
    const m = nyMoment();
    const NYu = u.uNY.value as V4;

    // on and off: the instances only exist while the party is on; the mesh is culled against the whole sky then
    if (m.live !== s.live) {
      s.live = m.live;
      lights.boundingSphere = m.live ? NEW_YEAR_SPHERE.clone() : ((lights.userData.strungSphere as THREE.Sphere).clone());
      if (!m.live && nyLocal.sparkler) sparkle(false);
      if (!m.live) {
        s.hold = skyLook.hold = false;
        nyHere.set(null);
      }
    }
    if (m.phase !== s.phase) {
      if (m.phase === 'midnight' && (s.phase === 'countdown' || s.phase === 'eve')) {
        s.flashAt = now;
        newYear.news({ type: 'midnight' });
      }
      s.phase = m.phase;
    }
    NYu.set(m.live ? 1 : 0, m.phase === 'countdown' ? Math.min(NY.ring, m.secondsLeft) : -1, Math.max(0, 1 - (now - s.flashAt) / FLASH), reducedMotion ? 1 : 0);
    // by day the sky dims for the World Countdown (core/scene/proxySky.ts), and comes back after its show
    proxySky.want = m.world ? proxyDim(m.world.t) : 0;
    const up = m.live && (m.show !== null || (m.world !== null && m.world.t >= -WORLD.ten && m.world.t < WORLD.show) || (m.phase === 'countdown' && m.secondsLeft <= NY.ten) || (m.phase === 'midnight' && now - s.flashAt < 20));
    const stars = sharedUniforms.uStars;
    stars.value += ((up ? STARS_LOW : 1) - stars.value) * Math.min(1, delta * 1.6);
    if (!m.live) return;
    nyHere.set(livePlayer.y - PLAYER_REST_HEIGHT < 1.5 ? (nySpotAt(livePlayer.x, livePlayer.z)?.id ?? null) : null);

    // the show: shell k of it flies in show slot k mod N (a later one takes over a slot whose burst is fading)
    const show = m.show;
    const key = show ? show.start + (show.grand ? 1 : 0) : -1;
    if (key !== s.showKey) {
      s.showKey = key;
      s.shells = show ? showShells(show.start, show.grand) : [];
      s.boomed = -1;
      if (show) {
        // a show that is already well under way when the page opens is joined quietly
        const next = s.shells.findIndex((x) => x.launch + x.rise > m.showT);
        s.boomed = next < 0 ? s.shells.length - 1 : next - 1;
        if (m.showT < 6) newYear.news({ type: 'show', grand: show.grand, world: m.world !== null });
      }
    }
    const shells = s.shells;
    let last = -1;
    if (show) for (let k = 0; k < shells.length && shells[k].launch <= m.showT; k++) last = k;
    for (let j = 0; j < showSlots; j++) {
      const k = last < 0 ? -1 : last - ((((last - j) % showSlots) + showSlots) % showSlots);
      const S = u.uShell.value[j] as V4;
      if (k < 0) {
        S.w = -1e4;
        continue;
      }
      const x = shells[k];
      S.set(x.x, x.y, x.z, now - m.showT + x.launch + x.rise);
      (u.uShellLook.value[j] as V4).set(x.rgb[0], x.rgb[1], x.rgb[2], x.pattern + Math.min(9.9, x.size) / 10);
    }
    // the booms, as each one opens: at most two a frame, softer and later with distance
    let booms = 0;
    while (show && s.boomed + 1 < shells.length && shells[s.boomed + 1].launch + shells[s.boomed + 1].rise <= m.showT && booms < 2) {
      const x = shells[++s.boomed];
      const d = Math.hypot(x.x - livePlayer.x, x.y - livePlayer.y, x.z - livePlayer.z);
      if (m.showT - (x.launch + x.rise) < 0.5) sfx.boom(Math.pow(Math.max(0, 1 - d / HEARD), 1.4) * 0.85, d / SOUND_SPEED, x.pattern === 2 || (show.grand && x.launch > show.seconds - 25));
      booms++;
    }
    // the sky look: the follow camera looks up while a show plays or the year runs out
    // (only near the campus core, where the shows burst: someone standing still at the far parking lot keeps their view)
    const core = Math.hypot(livePlayer.x - SKY_CORE.x, livePlayer.z - SKY_CORE.z) < SKY_CORE.r;
    const hold = core && (!!show || (m.world !== null && m.world.t >= -WORLD.ten && m.world.t < 0) || m.phase === 'countdown' || (m.phase === 'midnight' && now - s.flashAt < 20));
    if (hold && !s.hold) lookUp();
    s.hold = skyLook.hold = hold;
    if (!show && last < 0) for (let j = 0; j < showSlots; j++) (u.uShell.value[j] as V4).w = -1e4;

    // everyone near: their lanterns and crackers as they send them (crowd.ts acts), lit where they stand
    for (const p of crowd.people.values()) {
      const before = s.heard.get(p.id);
      s.heard.set(p.id, p.saidAgo);
      if (!p.placed || p.away || p.saidAgo >= 1 || (before !== undefined && p.saidAgo >= before)) continue;
      const act = p.said;
      if (act >= NY_CHEER_ACT && act < NY_CHEER_ACT + NY_CHEERS) newYear.cheered(p.id, p.x, p.z);
      else if (act >= NY_LANTERN_ACT && act < NY_LANTERN_ACT + NY_WISHES) launch('lantern', p.x, p.y + LANTERN.from, p.z, false);
      else if (act === NY_CRACKER_ACT.chakkar || act === NY_CRACKER_ACT.pot || act === NY_CRACKER_ACT.rocket) {
        const at = crackerSpot(p.x, p.z, p.yaw, []) ?? [p.x - Math.sin(p.yaw) * CRACKER.ahead, p.z - Math.cos(p.yaw) * CRACKER.ahead];
        launch(act === NY_CRACKER_ACT.chakkar ? 'chakkar' : act === NY_CRACKER_ACT.pot ? 'pot' : 'rocket', at[0], p.y + 0.05, at[1], false);
      }
    }
    if (s.heard.size > crowd.people.size + 8) for (const id of s.heard.keys()) if (!crowd.people.has(id)) s.heard.delete(id);

    // sparklers in hand: this player's in slot 0, then whoever near holds one
    if (nyLocal.sparkler && now - nyLocal.sparklerAt > CRACKER.sparkler) sparkle(false);
    let slot = 0;
    const K = u.uSparkler.value as V4[];
    if (nyLocal.sparkler && liveBody.sit < 0.5) {
      sparklerTip(livePlayer.x, livePlayer.y - PLAYER_REST_HEIGHT, livePlayer.z, liveBody.yaw, tip);
      K[slot++].set(tip[0], tip[1], tip[2], nyLocal.sparklerAt);
    }
    for (const p of crowd.people.values()) {
      const on = p.sparkler && p.placed && !p.away && !p.sit;
      if (!on) {
        s.lit.delete(p.id);
        continue;
      }
      if (!s.lit.has(p.id)) s.lit.set(p.id, now);
      if (slot >= sparklerSlots) continue;
      sparklerTip(p.x, p.y, p.z, p.yaw, tip);
      // a remote one burns as long as they hold it: its clock restarts before the shader's 45 s run out
      const since = s.lit.get(p.id)!;
      K[slot++].set(tip[0], tip[1], tip[2], now - since > CRACKER.sparkler - 1 ? (s.lit.set(p.id, now), now) : since);
    }
    for (; slot < sparklerSlots; slot++) K[slot].w = -1;
  });

  return null;
};

export default NewYearLayer;
