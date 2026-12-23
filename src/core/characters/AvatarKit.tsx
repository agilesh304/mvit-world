import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SEATED_LIFT, carryHand, carryArm, raisedArm, raisedTilt, createAvatarMesh, createBlobMesh, setAvatarCarry, setAvatarFade, setAvatarLean, setAvatarLook, setAvatarShirt, setAvatarSit, setAvatarStride, setAvatarWave, type AvatarLook, type AvatarStyle } from './avatarMesh';
import { useStore } from '../activities/store';
import { emoteNow, greetMove, liveBody, playerEmote, playerWear, santaHat, waveNow } from '../presence/flair';
import { emoteKind, stepEmoteShow } from '../presence/emotes';
import { newOldEmote, oldEmote } from './emotePose';
import { GREET_HAND, greetHandMotion, type GreetShow } from '../presence/greet';
import { myGreeting } from '../presence/greetHere';
import { carry, carryPose, stepCarry } from '../canteen/carry';
import { createHeldSnackMesh, heldSnackGeometry } from '../canteen/heldSnack';
import { livePlayer, liveView } from '../controller/livePlayer';
import type { SnackId } from '../canteen/snacks';
import { leagueAim, leagueBody } from '../league/leagueLive';
import { GEAR_KIND, createGearMaterial, getGearGeometry, setGear, viewmodelMatrix } from '../league/gearMesh';
import { SPLASH } from '../league/leagueRules';
import { HERO_KICK_SECONDS, createHeroRig, heldKick, heroActions, heroArmLength, heroEnabled, heroFace, heroHand, heroShoulderP, poseHero, type HeroDressing, type HeroPose } from './heroRig';
import { Locomotion, type Mood } from '../avatar/gait';
import { instancedLook } from '../avatar/crowdLook';
import { myLook } from '../avatar/myLook';
import { defaultLook, type AvatarLookSpec } from '../avatar/spec';
import { crowd } from '../presence/campusNet';
import { ptSight } from '../world/ptSight';
import { WEAR_MASK } from '../data/wardrobe';
import { CARD, cardRig, snapMode } from '../selfie/postcard';
import { SELFIE, SELFIE_POSES, selfieArmTarget, selfieOn, selfiePose, selfieRig } from '../selfie/selfie';
import { loungeWarmth } from '../world/vipCorner';
import { BIKE, bikeLive } from '../world/bicycle';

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
/** Ducked in Ground League: thighs level, so the body drops by the thigh's length */
const CROUCH_DROP = 0.3;
/**
 * Procedural locomotion (Ground League, and the landing everywhere):
 * - the arm hangs and swings with the walk; it snaps up to the aim for a splash or the zoom and comes down again right after (`raisedArm`)
 * - strafing turns the legs up to `hipTurn` towards the step while the chest keeps facing the aim; backing off runs the stride backwards
 * - the upper body bends with the aim (`aimLean` of the pitch) and into a sprint (`sprintLean`)
 * - a drop of more than `landFrom` units a second lands with a knee bend for `landSeconds`
 */
export const LOCOMOTION = { armUp: 22, armDown: 7, hipTurn: 0.72, aimLean: 0.28, sprintLean: 0.14, landFrom: 3.2, landSeconds: 0.32, landDrop: 0.085, landBend: 0.34 } as const;
/** Selfie Mode: the lens and the P shoulder in the hero's own frame, and where the phone hand aims (scratch) */
const _lens = new THREE.Vector3();
const _lensQ = new THREE.Quaternion();
const _bodyQ = new THREE.Quaternion();
const _shoulder = new THREE.Vector3();
const _phoneHand = new THREE.Vector3();
const _greetHand = new THREE.Vector3();
const _oldEmote = newOldEmote();
const _greet: GreetShow = { kind: null, amount: 0, together: false, t: 0, partner: null };
/** Selfie Mode's phone shows in the hand while it comes up and goes down; past this much of the way the lens is the phone, and it folds away
 *  (it would fill the picture) */
export const PHONE_HIDE = 0.85;
/** How long the phone's screen and flash light up after a shutter press, seconds */
export const SHUTTER_FLASH = 0.4;
const _toBody = new THREE.Matrix4();
/** Past this share of a kick (the foot is through the ball), a new press starts the next kick */
const KICK_AGAIN = 0.6;
const _fwd = new THREE.Vector3();
/** In the hand, seen over the shoulder, the gear reads a little larger than life (the corner view from the eyes keeps its own size) */
const GEAR_HAND_SCALE = 1.25;
const _jersey = new THREE.Color();
const _splash = new THREE.Color();

/** For shots: `?gait=walk|run|sprint&phase=N` holds the hero mid-stride at that phase (a frame of the motion, the body standing still) */
const SHOT_GAIT = (() => {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search);
  const gait = { walk: { amount: 0.85, speed: 3.6 }, run: { amount: 1.25, speed: 7 }, sprint: { amount: 1.25, speed: 10.2 } }[q.get('gait') ?? ''];
  const phase = Number(q.get('phase'));
  return gait ? { ...gait, phase: Number.isFinite(phase) ? phase : 0 } : null;
})();

/** For shots: `?hat=1` puts the Santa hat on (in play it comes with a catch at the Christmas tree) */
const SHOT_HAT = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('hat') === '1';
/** For shots: `?wear=7` dresses the hero in the wardrobe's bits (1 cap, 2 backpack, 4 glasses) whatever the saved progress says */
const SHOT_WEAR = typeof window !== 'undefined' ? Number(new URLSearchParams(window.location.search).get('wear')) & WEAR_MASK || 0 : 0;

/** What a student wears on the old instanced body (`?hero=0`): their look as far as it can show it */
export function playerLook(shirt: string, style: AvatarStyle, lanyard: boolean, hat = false, look: AvatarLookSpec | null = null): AvatarLook {
  return instancedLook(look ?? defaultLook(style), shirt, hat, lanyard);
}

/** What the player's head turns to: PT Sir on their heels (a glance over the shoulder now and then), else the nearest other player */
export const GAZE = { near: 4.5, wide: 1.9, every: 0.2, glance: 0.75, glanceEvery: 2.6 } as const;
const _gaze = { yaw: 0, pitch: 0 };
function gazeAt(x: number, z: number, y = 0): { yaw: number; pitch: number } {
  const dx = x - livePlayer.x;
  const dz = z - livePlayer.z;
  const a = Math.atan2(dx, dz) - liveBody.yaw;
  _gaze.yaw = Math.atan2(Math.sin(a), Math.cos(a));
  _gaze.pitch = -Math.atan2(y, Math.max(0.6, Math.hypot(dx, dz)));
  return _gaze;
}
/** The nearest other player ahead or beside, within GAZE.near: their id, or null */
function nearestFace(): string | null {
  let best: string | null = null;
  let bestD: number = GAZE.near;
  for (const p of crowd.people.values()) {
    if (!p.placed || p.away) continue;
    const d = Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z);
    if (d < bestD && d > 0.3 && Math.abs(gazeAt(p.x, p.z).yaw) < GAZE.wide) {
      best = p.id;
      bestD = d;
    }
  }
  return best;
}

/** The player's own student, posed from the controller's state */
export const StudentAvatar: React.FC<StudentAvatarProps> = ({ accentColor, style, lanyard, isMovingRef, isRunningRef, paceRef, fadeRef, sitRef }) => {
  const saved = useStore(myLook);
  const look = useMemo(() => saved ?? defaultLook(style), [saved, style]);
  const { body, blob } = useMemo(() => {
    const mesh = createAvatarMesh([playerLook('#7fb9c6', 'boy', false)]);
    mesh.setMatrixAt(0, IDENTITY);
    mesh.name = 'player-avatar';
    mesh.frustumCulled = false;
    const shadow = createBlobMesh(1);
    shadow.setMatrixAt(0, IDENTITY);
    shadow.frustumCulled = false;
    return { body: mesh, blob: shadow };
  }, []);

  // The articulated avatar (heroRig.ts), whatever the look: one draw call. `?hero=0` keeps the old body. The instanced body above is still
  // posed (cheap, never drawn then), so every channel stays as it was if the hero is switched off
  const hero = useMemo(() => (heroEnabled() ? createHeroRig() : null), []);
  useEffect(() => () => hero?.dispose(), [hero]);
  /** its own momentum: the stride, the lean, the lag of a turn, the give of the knees, the eyes (avatar/gait.ts) */
  const walk = useMemo(() => new Locomotion(0.6), []);
  const gaze = useMemo(() => ({ next: 0, who: null as string | null }), []);
  const heroPose = useMemo<HeroPose>(() => ({ phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0.6, steady: false }), []);
  const kick = useMemo(() => ({ t: -1, seen: heroActions.kick, hold: heldKick() }), []);
  const shutter = useMemo(() => ({ seen: selfieRig.shots, at: -1e9 }), []);
  // K kicks with every look (Oru Kal's stone listens to the same count); only the hero swings a leg, the old body lunges
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'KeyK' || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (selfieOn.get()) return; // posing for a selfie
      heroActions.kick++;
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);

  // Clipping the ID on or off changes one bit of the look, not the mesh; so does the Santa hat
  const hat = useStore(santaHat) || SHOT_HAT;
  const wear = useStore(playerWear) | SHOT_WEAR;
  useEffect(() => {
    setAvatarLook(body, 0, playerLook(accentColor, style, lanyard, hat, look), 0);
  }, [body, accentColor, style, lanyard, hat, look]);
  // the hero is dressed when something changes (a new mesh, a new texture), never in a frame's own time
  useLayoutEffect(() => {
    const d: HeroDressing = { look, style, shirt: accentColor, wear, hat, cap: accentColor, id: lanyard };
    hero?.dress(d);
  }, [hero, look, style, accentColor, wear, hat, lanyard]);

  // The snack in the hand (canteen/carry.ts): placed on the palm every frame from the same numbers that pose the arm, so it never lags
  const held = useMemo(createHeldSnackMesh, []);
  const heldId = useRef<SnackId | null>(null);
  useEffect(() => () => (held.material as THREE.Material).dispose(), [held]);
  // From the eyes the body is gone, but the snack peeks into the lower right corner: placed against the camera at draw time, when the
  // camera has its final place for the frame (no lag, no extra draw call: it is the same mesh)
  const peek = useMemo(() => ({ on: false, arm: 0 }), []);
  useEffect(() => {
    const local = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const rot = new THREE.Quaternion();
    const tilt = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    held.onBeforeRender = (_r, _s, camera) => {
      const lens = camera as THREE.PerspectiveCamera;
      if (!peek.on || !lens.isPerspectiveCamera) return;
      const a = carryArm(peek.arm);
      const depth = 0.55;
      const halfH = depth * Math.tan(THREE.MathUtils.degToRad(lens.fov / 2));
      const halfW = halfH * lens.aspect;
      const out = 1 - a.hold; // taking it: it rises from below
      const give = Math.min(1, Math.max(0, peek.arm - 2.5)); // giving: down and away
      // to the lips: to the middle and down out of the picture, tipped
      pos.set(
        Math.min(0.3, halfW * 0.7) * (1 - a.mouth) * (1 - give * 0.5),
        -halfH * (0.96 + 0.6 * out + 0.6 * a.mouth + 0.7 * give),
        -depth - 0.15 * give
      );
      rot.setFromEuler(tilt.set(0.12 - 0.9 * a.mouth, -0.35, 0));
      local.compose(pos, rot, one);
      held.matrixWorld.multiplyMatrices(lens.matrixWorld, local);
    };
    return () => {
      held.onBeforeRender = () => {};
    };
  }, [held, peek]);

  useEffect(
    () => () => {
      body.dispose();
      blob.dispose();
      blob.geometry.dispose();
      (blob.material as THREE.Material).dispose();
    },
    [body, blob]
  );

  // Ground League: the splash kit in the right hand (core/league/gearMesh.ts), and in the corner of the picture from the eyes, like a snack
  const gear = useMemo(() => {
    const mesh = new THREE.Mesh(getGearGeometry(), createGearMaterial(false));
    mesh.name = 'player-gear';
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }, []);
  useEffect(() => () => (gear.material as THREE.Material).dispose(), [gear]);
  const gearPeek = useMemo(() => ({ on: false, raise: 0 }), []);
  useEffect(() => {
    const local = new THREE.Matrix4();
    gear.onBeforeRender = (_r, _s, camera) => {
      const lens = camera as THREE.PerspectiveCamera;
      if (!gearPeek.on || !lens.isPerspectiveCamera) return;
      // small, in the lower right corner (gearMesh.ts VIEWMODEL; verify holds it under 12% of the screen)
      gear.matrixWorld.multiplyMatrices(lens.matrixWorld, viewmodelMatrix(local, lens.fov, lens.aspect, 1 - gearPeek.raise));
    };
    return () => {
      gear.onBeforeRender = () => {};
    };
  }, [gear, gearPeek]);
  const body3 = useRef<THREE.Group>(null);
  const league = useMemo(() => ({ crouch: 0, down: 0, tinted: false, raise: 0, packed: false, hip: 0, lean: 0, back: 0 }), []);
  /** the feet as last seen, the drop under way, and the landing's knee bend (seconds since, and how hard) */
  const motion = useMemo(() => ({ x: NaN, y: NaN, z: NaN, fall: 0, land: 9, hard: 0 }), []);

  const state = useMemo(() => ({ phase: 0, amount: 0 }), []);
  useFrame((frame, delta) => {
    const dt = Math.min(delta, 0.05);
    const lg = leagueBody.on;
    // where the body went this frame, in its own frame (+Z ahead, +X to its side)
    let side = 0;
    let ahead = 0;
    if (dt > 0 && Number.isFinite(motion.x) && body3.current?.parent) {
      const dx = (livePlayer.x - motion.x) / dt;
      const dz = (livePlayer.z - motion.z) / dt;
      const vy = (livePlayer.y - motion.y) / dt;
      body3.current.parent.getWorldDirection(_fwd);
      if (Math.hypot(dx, dz) < 30) {
        ahead = dx * _fwd.x + dz * _fwd.z;
        side = dx * _fwd.z - dz * _fwd.x;
      }
      // a real drop (off a step, a jump coming down) ends in a knee bend; a teleport is never one
      if (vy < -LOCOMOTION.landFrom && vy > -40) motion.fall = Math.max(motion.fall, -vy);
      else if (vy > -0.6 && motion.fall > 0) {
        motion.hard = Math.min(1, motion.fall / 9);
        motion.land = 0;
        motion.fall = 0;
      }
    }
    motion.x = livePlayer.x;
    motion.y = livePlayer.y;
    motion.z = livePlayer.z;
    motion.land += dt;
    const landing = motion.land < LOCOMOTION.landSeconds ? Math.sin((Math.PI * motion.land) / LOCOMOTION.landSeconds) * motion.hard : 0;

    const pace = Math.min(16, Math.hypot(side, ahead));
    // on a cycle (world/bicycle.ts): up onto the saddle and down off it in about a third of a second; the legs pedal instead of striding
    bikeLive.amount += ((bikeLive.on && !lg ? 1 : 0) - bikeLive.amount) * (1 - Math.exp(-11 * dt));
    const ride = bikeLive.amount < 0.005 ? 0 : bikeLive.amount;
    // stepping in to a partner for a move together (presence/greet.ts) is a walk too
    const target = ride > 0.5 ? 0 : isMovingRef.current ? (isRunningRef.current ? 1.25 : 0.85 * (0.45 + 0.55 * paceRef.current)) : greetMove.stepping ? 0.85 : 0;
    state.amount += (target - state.amount) * (1 - Math.exp(-11 * dt));
    // in a match the body faces the aim: backing off steps backwards, a strafe turns the legs towards it
    const moving = Math.hypot(side, ahead) > 0.4;
    const backing = lg && moving && ahead < -0.35 * Math.abs(side) ? 1 : 0;
    league.back += (backing - league.back) * (1 - Math.exp(-10 * dt));
    let hip = 0;
    if (lg && moving) {
      const turn = backing ? Math.atan2(-side, -ahead) : Math.atan2(side, Math.max(0, ahead));
      hip = Math.max(-LOCOMOTION.hipTurn, Math.min(LOCOMOTION.hipTurn, turn));
    }
    league.hip += (hip - league.hip) * (1 - Math.exp(-9 * dt));
    state.phase += dt * (isRunningRef.current ? 11.5 : 7 * (0.5 + 0.5 * paceRef.current)) * (league.back > 0.5 ? -1 : 1);
    setAvatarStride(body, 0, state.phase, state.amount);
    stepCarry(carry, dt);
    const hand = carryPose(carry);
    // Ground League: ducked or kneeling, the gear in the hand instead of a snack, the jersey taking the other team's colour
    league.crouch += ((lg ? (leagueBody.down ? 1 : leagueBody.crouch) : 0) - league.crouch) * (1 - Math.exp(-14 * dt));
    league.down += ((lg && leagueBody.down ? 1 : 0) - league.down) * (1 - Math.exp(-8 * dt));
    // (the hero's own knees give on a landing, its feet stay down: gait.ts `dip`)
    const ducked = Math.max(sitRef.current, league.crouch, hero ? 0 : LOCOMOTION.landBend * landing);
    // the old body has no pedals to reach: it sits, lifted to the saddle as onto a bench
    const oldRide = hero ? 0 : ride;
    // the aiming arm: up quickly, down gently (MatchScene keeps it up a moment after the last splash)
    const raiseGoal = lg && leagueBody.arm > 3 && !leagueBody.down ? 1 : 0;
    league.raise += (raiseGoal - league.raise) * (1 - Math.exp(-(raiseGoal > league.raise ? LOCOMOTION.armUp : LOCOMOTION.armDown) * dt));
    const arm = raisedArm(league.raise);
    // ducked, the arm is held out from the lower `offer` pose: the crouch already lifts it
    const leagueArm = leagueBody.down ? 2 : league.crouch > 0.5 ? Math.min(arm, 3.5) : arm;
    // a wave (presence/flair.ts) borrows the arm, and the snack in it, for two seconds
    // a move together (presence/greet.ts): the right hand out to the partner's; a selfie guest waves
    const greet = myGreeting(_greet);
    const greetArm = !lg && (greet.kind === 'shake' || greet.kind === 'bump') ? greet.amount : 0;
    // a quick reaction (presence/emotes.ts): on foot only, and let go of as it began to walk
    const show = playerEmote.show;
    stepEmoteShow(show, lg || ride > 0.02 || sitRef.current > 0.05 ? 0 : emoteNow(), playerEmote.turn, dt);
    const reacting = emoteKind(show.code);
    const old = hero ? null : oldEmote(show.code, show.t, show.w, _oldEmote);
    const wave = lg ? 0 : Math.max(waveNow(), greet.kind === 'selfie' ? greet.amount : 0, reacting === 'wave' ? show.w : 0, old ? old.wave : 0);
    // Selfie Mode (core/selfie): the hero raises the phone and poses; the old body only has the wave to offer
    // (a standoff's picture is of the standoff: nobody lets go of their pose for it)
    const selfie = lg || cardRig.group ? 0 : selfieRig.shown * selfieRig.shown * (3 - 2 * selfieRig.shown);
    const pose = SELFIE_POSES.indexOf(selfiePose.get());
    const card = snapMode.get() === 'card';
    if (!hero && selfie > 0.5 && pose === 1) setAvatarWave(body, 0, selfie);
    else if (wave > 0) setAvatarWave(body, 0, wave);
    // the old body greets with the arm it has: held out in front
    else if (!hero && greetArm > 0.05) setAvatarCarry(body, 0, 2.5 + greetArm);
    else if (old && old.carry > 0.05) setAvatarCarry(body, 0, old.carry);
    else setAvatarCarry(body, 0, lg ? leagueArm : hand.arm);
    liveBody.sit = sitRef.current;
    if (body3.current?.parent) {
      body3.current.parent.getWorldDirection(_fwd);
      liveBody.yaw = Math.atan2(_fwd.x, _fwd.z);
    }
    // the upper body bends with the aim and into a sprint (a match only: the channel is the idle phase's otherwise)
    const leanGoal = lg && !leagueBody.down ? LOCOMOTION.aimLean * Math.max(-0.9, Math.min(1.1, leagueAim.aimPitch)) * (1 - league.crouch * 0.5) + (isRunningRef.current && ahead > 1 ? LOCOMOTION.sprintLean : 0) : 0;
    league.lean += (leanGoal - league.lean) * (1 - Math.exp(-10 * dt));
    if (lg || old) {
      setAvatarLean(body, 0, old ? old.lean : league.lean, old ? 0 : league.hip);
      league.packed = true;
      if (old?.stride) setAvatarStride(body, 0, old.stride.phase, Math.max(state.amount, old.stride.amount));
    } else if (league.packed) {
      league.packed = false;
      league.lean = league.hip = 0;
      setAvatarLean(body, 0, null);
    }
    const drop = CROUCH_DROP * (lg ? league.crouch : 0);
    leagueBody.crouchShown = drop / CROUCH_DROP;
    const dip = hero ? 0 : LOCOMOTION.landDrop * landing;
    if (body3.current) {
      body3.current.position.y = -PLAYER_REST_HEIGHT - drop - dip + (BIKE.saddle[1] + SEATED_LIFT) * oldRide + (old ? old.hop : 0);
      body3.current.rotation.x = 0.38 * league.down;
      // and leans with the bike into a turn, about the line where its wheels meet the ground
      body3.current.rotation.z = -bikeLive.roll * ride;
    }
    blob.position.y = 0.02 + drop + dip; // the shadow stays on the ground
    if (lg) {
      _jersey.set(leagueBody.jersey).lerp(_splash.set(leagueBody.splash), Math.min(0.85, leagueBody.soak * 0.85));
      setAvatarShirt(body, 0, _jersey.r, _jersey.g, _jersey.b);
      league.tinted = true;
    } else if (league.tinted) {
      league.tinted = false;
      setAvatarLook(body, 0, playerLook(accentColor, style, lanyard, hat, look), 0);
    }
    // a kick: asked for (K, heroKick()) when free to (not in a match, not on a seat), or held still for a shot (`?kick=`). A press in the
    // kick's follow-through starts the next one, so a dribble never waits for the leg to come down
    if (heroActions.kick !== kick.seen) {
      kick.seen = heroActions.kick;
      if (!lg && sitRef.current < 0.1 && (kick.t < 0 || kick.t > KICK_AGAIN)) kick.t = 0;
    }
    if (kick.t >= 0) {
      kick.t += dt / HERO_KICK_SECONDS;
      if (kick.t >= 1) kick.t = -1;
    }
    if (!hero && body3.current && kick.t >= 0) {
      // the old body has no legs to swing: a little dip and lean back through the kick
      const k = Math.sin(Math.PI * kick.t);
      body3.current.position.y -= 0.05 * k;
      body3.current.rotation.x -= 0.1 * k;
    }
    if (hero) {
      // ---- momentum: the stride turns by the ground really covered, so a planted foot stays where it was put
      const afoot = ride < 0.5 && sitRef.current < 0.3;
      const chased = ptSight.state !== 'off';
      const now = frame.clock.elapsedTime;
      if (now >= gaze.next) {
        gaze.next = now + GAZE.every;
        gaze.who = lg ? null : nearestFace();
      }
      // PT Sir first (a look over the shoulder, eyes ahead again), then whoever stands near
      const friend = gaze.who ? crowd.people.get(gaze.who) : undefined;
      const glance = chased && (ptSight.state === 'spotted' || now % GAZE.glanceEvery < GAZE.glance);
      const at = glance ? gazeAt(ptSight.x, ptSight.z) : !chased && friend && pace < 6 ? gazeAt(friend.x, friend.z, friend.y + PLAYER_REST_HEIGHT - livePlayer.y) : null;
      const mood: Mood = ptSight.state === 'spotted' ? 'startled' : chased || lg ? 'focus' : 'normal';
      const m = walk.step(dt, { speed: afoot ? pace : 0, yaw: liveBody.yaw, moving: afoot && pace > 0.35, back: league.back > 0.5, grounded: liveBody.grounded || !afoot, look: at, mood });
      Object.assign(heroPose, {
        motion: m,
        phase: m.phase,
        amount: 0.85 * m.amount,
        speed: m.speed,
        sit: ducked,
        seat: sitRef.current,
        arm: lg ? leagueArm : hand.arm,
        wave,
        lean: lg ? league.lean : 0,
        hip: lg ? league.hip : 0,
        kick: kick.hold ?? Math.max(0, kick.t),
        time: frame.clock.elapsedTime,
        steady: lg,
        selfie,
        selfiePose: pose,
        selfiePitch: selfieRig.pitch,
        selfieHand: null,
        // a postcard: no phone, both arms free, the head turned to the lens in front
        selfieFree: card,
        selfieTurn: card ? CARD.side : undefined,
        greet: greetArm,
        greetHand: null,
        ride,
        rideCrank: bikeLive.ride.crank,
        rideSteer: bikeLive.ride.steer,
        emote: show.code,
        emoteW: show.w,
        emoteT: show.t,
      });
      if (greetArm > 0 && greet.kind && greet.kind !== 'selfie') {
        const hand = GREET_HAND[greet.kind];
        const go = greetHandMotion(greet.kind, greet.together, greet.t);
        heroPose.greetHand = _greetHand.set(hand.x, hand.y + go.dy, hand.z + go.dz);
      }
      // the phone arm runs out of the picture's bottom edge, to the hand that is holding the lens (selfie.ts)
      const group = body3.current;
      if (selfie > 0 && !card && selfieRig.lensOk && group) {
        group.updateWorldMatrix(true, false);
        _toBody.copy(group.matrixWorld).invert();
        _lens.copy(selfieRig.lens).applyMatrix4(_toBody);
        _lensQ.copy(group.getWorldQuaternion(_bodyQ).invert()).multiply(selfieRig.quat);
        heroPose.selfieHand = selfieArmTarget(_phoneHand, _lens, _lensQ, selfieRig.aspect, heroShoulderP(_shoulder), heroArmLength());
      }
      if (SHOT_GAIT) Object.assign(heroPose, SHOT_GAIT, { motion: null });
      poseHero(hero, heroPose);
      const u = hero.uniforms;
      heroFace(u, m, show.w > 0.3 || selfie > 0.3 || greetArm > 0.4 || greet.kind === 'selfie');
      u.uFade.value = Math.max(0, fadeRef.current);
      u.uTint.value = lg ? 1 : 0;
      if (lg) u.uShirt.value.copy(_jersey);
      // under the gazebo's lamp after dark (Sheru Bhai's lounge) the hero is lit warm too: the shader scales its night warmth by it
      u.uWarm.value = lg ? 0 : 0.45 * loungeWarmth(livePlayer.x, livePlayer.z);
      // the selfie's phone in the hand on its way up and down (at the top the lens is the phone), on the stick if it is out, and a flash
      // of the screen at each shutter press
      u.uPhone.value = !card && selfie > 0.3 && selfieRig.shown < PHONE_HIDE ? 1 : 0;
      u.uStick.value = selfieRig.reach > (SELFIE.reach.arm + SELFIE.reach.stick) / 2 ? 1 : 0;
      if (selfieRig.shots !== shutter.seen) {
        shutter.seen = selfieRig.shots;
        shutter.at = frame.clock.elapsedTime;
      }
      u.uShutter.value = Math.max(0, 1 - (frame.clock.elapsedTime - shutter.at) / SHUTTER_FLASH);
      hero.mesh.visible = fadeRef.current > 0.1;
    }
    gearPeek.on = lg && !leagueBody.down && liveView.eyes > 0.6 && fadeRef.current >= 0 && fadeRef.current <= 0.1;
    gearPeek.raise = league.raise;
    gear.visible = lg && !leagueBody.down && (fadeRef.current > 0.1 || gearPeek.on);
    if (gear.visible) {
      setGear(gear.material as THREE.MeshLambertMaterial, GEAR_KIND[leagueBody.gear], leagueBody.pull * league.raise, SPLASH[leagueBody.team]);
      if (!gearPeek.on) {
        const lean = lg ? league.lean : 0;
        if (hero) heroHand(hero, gear.position);
        else carryHand(gear.position, leagueArm, state.phase, state.amount, ducked, lean);
        // the piece points where the arm does: level along the aim when raised, down along the leg when lowered, bent with the body
        gear.rotation.set(lean + raisedTilt(league.raise), 0, 0);
        gear.scale.setScalar(GEAR_HAND_SCALE);
      } else gear.scale.setScalar(1);
    }
    if (carry.id && carry.id !== heldId.current) {
      heldId.current = carry.id;
      held.geometry = heldSnackGeometry(carry.id);
    }
    // out of the eyes (body gone, not a scene's shot): in the corner of the picture instead of the hand
    peek.on = !lg && hand.shown && carry.id !== null && liveView.eyes > 0.6 && fadeRef.current >= 0 && fadeRef.current <= 0.1;
    peek.arm = hand.arm;
    // the snack waits out of sight while that hand holds the phone (the lens: nothing of it in the picture), and through a postcard's poses
    held.visible = !lg && hand.shown && carry.id !== null && selfie < 0.05 && show.w === 0 && (peek.on || (fadeRef.current > 0.1 && wave === 0));
    if (held.visible && !peek.on) {
      if (hero) heroHand(hero, held.position);
      else carryHand(held.position, hand.arm, state.phase, state.amount, sitRef.current);
      held.position.z += 0.012; // in the fingers, not inside the palm
      held.rotation.set(-0.9 * carryArm(hand.arm).mouth, 0, 0); // tipped to the lips
    }
    setAvatarFade(body, 0, Math.max(0, fadeRef.current));
    setAvatarSit(body, 0, Math.max(ducked, 0.85 * oldRide));
    blob.visible = fadeRef.current >= 0 && sitRef.current < 0.5; // a bench has a shadow of its own
    body.visible = fadeRef.current > 0.1; // the screen-door pattern only in passing, never as a lasting look
  });

  return (
    <group position={[0, -PLAYER_REST_HEIGHT, 0]} ref={body3}>
      <primitive object={hero ? hero.mesh : body} />
      <primitive object={blob} position={[0, 0.02, 0]} />
      <primitive object={held} />
      <primitive object={gear} />
    </group>
  );
};
