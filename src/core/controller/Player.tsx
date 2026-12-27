import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { KeyboardControls, useKeyboardControls } from '@react-three/drei';
import { livePlayer, liveView } from './livePlayer';
import BVHEcctrl, {
  characterStatus,
  useEcctrlStore,
  type BVHEcctrlApi,
} from 'bvhecctrl';
import { PLAYER_REST_HEIGHT, StudentAvatar } from '../characters/AvatarKit';
import type { AvatarStyle } from '../characters/avatarMesh';
import { SEATED_LIFT } from '../characters/avatarMesh';
import { mobileControlState } from './MobileControls';
import { thumbStick, walkPace } from './sprintStick';
import { runsByKey } from './runToggle';
import { JUMP, PLAYER_MOTION, jumpFor, jumpKeep, jumpRate } from './motion';
import { WalkFeel } from './walkFeel';
import { sfx } from '../audio/sfx';
import { PLAYER_SPAWN, clampWalkable, inWalkable } from '../world/layout';
import { liveCanopies, liveShrubs } from '../world/foliage';
import { standSpot, type Seat } from '../world/seats';
import { ShotBlend, cameraShot } from './cameraShot';
import { MIN_CAMERA_DISTANCE, clampToCanopies, duckBelowCanopies } from './canopyCamera';
import { TurnFollow } from './turnFollow';
import { SKY_LOOK, skyLook, skyLookWanted } from './skyLook';
import { FRONT_SIDESTEPS, THIN_COLLIDER, ViewRig, aimHeight, bodyFadeAt, eyeDirection, moveInCameraFrame, skyTilt, viewAim, viewPosition, VIEW_MODES, type CameraMode, type ViewParams } from './viewModes';
import type { CampusNPC } from '../npcs/mockRoster';
import { useStore } from '../activities/store';
import { leagueAim, leagueBody, leagueInput, leagueMove, lookBy } from '../league/leagueLive';
import { DASH, FEEL, dash, handFeel, newDash, startDash, stepDash, stepHands } from '../league/combatFeel';
import { TITLE_POSE, titleStage } from '../scenic/titleShot';
import { lookStage } from '../scenic/lookStage';
import { CINE } from '../../teaser/cine';
import { TPS, clampPitch, newTpsFrame, settleLens, springArm, tpsCamera, type RayFn } from '../league/tpsCamera';
import { SELFIE, cardLens, selfieDrag, selfieFacing, selfieFov, selfieLens, selfieOn, selfieRig, selfieZoom } from '../selfie/selfie';
import { CARD, CARD_GROUP, STAND_VIEW, bearingScore, cardBearing, cardFormat, cardRig, guideFov, landmarkInView, landmarks, roomPast, snapMode, standLens, standView, type SnapMode } from '../selfie/postcard';
import { greetMove } from '../presence/flair';
import { GREET } from '../presence/greet';
import { crowd } from '../presence/campusNet';
import { SPACE, holdApart, keepOut, newSqueeze, squeezeStep, steerAround, touching } from '../presence/personalSpace';
import { RIDER, bikeLive, bikeRoll, driveBike, stepRide } from '../world/bicycle';
import { CARRIER, HOP, bikeUnder, carrierSeat, pairWith, pillionLive, solidOthers, stepOffSpot } from '../presence/pillion';
import type { LivePerson } from '../presence/crowd';
import { rideLive } from '../ride/rideLive';
import { flightAt, newSleighPose, seatPlace, sleighLive, sleighNow, stepOffSpot as sleighStepOff, PAD as SLEIGH_PAD } from '../../seasons/christmas/sleighRide';

export interface TeleportCommand {
  position: [number, number, number];
  yaw: number;
  nonce: number;
  /** The camera goes there at once instead of flying across the campus */
  snap?: boolean;
}

interface PlayerProps {
  cameraMode: CameraMode;
  accentColor: string;
  avatarStyle: AvatarStyle;
  /** the college ID is worn */
  lanyard: boolean;
  /** Snack boosts: multipliers on speed and jump, 1 = none (limits in canteen/snacks.ts) */
  speedBoost: number;
  jumpBoost: number;
  spawned: boolean;
  teleportCmd: TeleportCommand | null;
  /** The bench the player sits on */
  seat: Seat | null;
  /** On a cycle (world/bicycle.ts `bikeLive`): the stick steers the bike, the bike sets the pace */
  riding: boolean;
  /** They moved or jumped: the host takes the seat away */
  onStandUp: () => void;
  /** Last known position: the player resumes here if the Canvas has to be remounted */
  resumePositionRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  liveNpcPositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
  onNearestNpcChange: (npc: CampusNPC | null) => void;
  onPlayerMove?: (x: number, y: number, z: number, headingDeg: number) => void;
}

/** Far enough back on arrival to take in the gate, the sign and the rotunda */
const SPAWN_CAMERA_DISTANCE = 10.5;
const TELEPORT_CAMERA_DISTANCE = 8.5;
/** Radians per pixel. A finger has a phone's width to turn in, a mouse a whole desk */
const LOOK_SPEED = { touch: 0.0086, mouse: 0.0065 };
/** A finger may tremble this far before a tap on a student counts as a look around */
const LOOK_SLOP = 4;
/** How strongly the camera follows a turn. From the eyes only the thumb stick turns you: A and D stay a sidestep there */
const FOLLOW = { third: 1, firstTouch: 0.62 };
/** Sprinting in the follow view: the camera eases this much further back and the lens widens by this many degrees */
const SPRINT_CAMERA = { back: 0.7, fov: 3.5 };
/** A post or pillar closer than this to the lens would fill the picture, so the camera comes in front of it; one further off hides a sliver */
const POST_NEAR_LENS = 1.8;
/** The spring arm lets out again at this rate (per second) once the wall or post is out of the way; it pulls in at once */
const ARM_RELEASE = 3.5;
/** Seconds to sit down and to get up */
const SIT_SECONDS = { down: 0.7, up: 0.35 };

/** The controller gets its input from setMovement() only, so its own key bindings are switched off */
const NO_KEYS: [] = [];

const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _camRaycaster = new THREE.Raycaster();
const _overRay = new THREE.Vector3();
const _overOrigin = new THREE.Vector3();
const _eyeDir = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _move = { x: 0, y: 0 };
const _turn = new THREE.Quaternion();
const _hopTrim = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _seatPos = new THREE.Vector3();
const _sightBlockers: THREE.Mesh[] = [];
const _posts: THREE.Mesh[] = [];
const _space = { x: 0, z: 0 };
/** the bodies solid to this player this frame: everyone but the one they ride doubles with (presence/pillion.ts) */
const _solid: LivePerson[] = [];
const _bikeAt = { x: 0, z: 0 };
const _offAt = { x: 0, z: 0 };
const _sleighPose = newSleighPose();
const _sleighTilt = new THREE.Euler(0, 0, 0, 'YXZ');
const _steer = { x: 0, z: 0 };
const _camAhead = new THREE.Vector3();
const _keptVel = new THREE.Vector3();
const _rideVel = new THREE.Vector3();
/** Getting on: the body glides onto the saddle at this pace (units a second); getting off it steps this far to the bike's left */
const RIDE_STEP = { pace: 3.2, off: 0.62 };
/** Two players on the very same spot (both just arrived at the gate) part along this screen's own bearing: the other's differs */
const SPACE_TIE = Math.random() * Math.PI * 2;
const _view: ViewParams = { yawOffset: 0, pitch: 0, dist: 0, lift: 0, eyes: 0, fov: 46, shoulder: 0, ahead: 0 };
const _right = new THREE.Vector3();
const _lowTarget = new THREE.Vector3();
/** Ducked in Ground League, the camera comes down by this much with the body */
const CROUCH_CAMERA = 0.34;
/** Ground League's shooter camera (tpsCamera.ts): its frame, the colliders it sweeps, and the look straight down the aim on arrival */
const _tps = newTpsFrame();
const _tpsBlockers: THREE.Object3D[] = [];
const _tpsOrigin = new THREE.Vector3();
const _tpsDir = new THREE.Vector3();
const TPS_START_PITCH = 0.06;
/** `?look=N`: the Follow camera's pitch after a staged move, radians, negative looks up (the shots of the canopy) */
const START_LOOK = (() => {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search);
  const n = Number(q.get('look'));
  return q.has('look') && Number.isFinite(n) ? Math.max(VIEW_MODES.third.pitchRange[0], Math.min(VIEW_MODES.third.pitchRange[1], n)) : null;
})();
/** `?orbit=N`: for shots, the camera swung N radians round the player (front, side, three-quarter rear of the hero) */
const SHOT_ORBIT = (() => {
  if (typeof window === 'undefined') return 0;
  const n = Number(new URLSearchParams(window.location.search).get('orbit'));
  return Number.isFinite(n) ? n : 0;
})();
/** `?view=drone&zoom=N&dpitch=N`: for shots from above, the drone's distance and pitch on arrival */
const SHOT_DRONE = (() => {
  if (typeof window === 'undefined') return { zoom: 0, pitch: 0 };
  const q = new URLSearchParams(window.location.search);
  const [zoom, pitch] = [Number(q.get('zoom')), Number(q.get('dpitch'))];
  return { zoom: Number.isFinite(zoom) ? zoom : 0, pitch: Number.isFinite(pitch) ? pitch : 0 };
})();
/** `?shotfov=N&shotaim=N`: for close-up shots (the hero's neck), a narrower lens and the aim's height above the capsule centre */
const SHOT_LENS = (() => {
  if (typeof window === 'undefined') return { fov: 0, aim: null as number | null };
  const q = new URLSearchParams(window.location.search);
  const [fov, aim] = [Number(q.get('shotfov')), Number(q.get('shotaim'))];
  return { fov: Number.isFinite(fov) && fov > 1 ? fov : 0, aim: q.has('shotaim') && Number.isFinite(aim) ? aim : null };
})();
const _tpsLocal = new THREE.Ray();
/** Selfie Mode: the face, the lens and where it looks, and the blend's own camera */
const _selfieHead = new THREE.Vector3();
const _selfiePos = new THREE.Vector3();
const _selfieLook = new THREE.Vector3();
const _selfieQuat = new THREE.Quaternion();
const _tpsInverse = new THREE.Matrix4();
const _tpsHit = new THREE.Vector3();
type BvhFirst = { raycastFirst: (ray: THREE.Ray, side: THREE.Side, near: number, far: number) => { point: THREE.Vector3 } | null };
/**
 * Both faces count: the colliders are one-sided (bvhecctrl's default material), so a one-sided ray from under the ramp's deck or from inside a
 * prop would see nothing there and put the lens through it
 */
const tpsRay: RayFn = (ox, oy, oz, dx, dy, dz, far) => {
  if (!_tpsBlockers.length || !(far > 0)) return Infinity;
  _tpsOrigin.set(ox, oy, oz);
  _tpsDir.set(dx, dy, dz);
  let best = Infinity;
  for (const m of _tpsBlockers) {
    const bvh = ((m as THREE.Mesh).geometry as (THREE.BufferGeometry & { boundsTree?: unknown }) | undefined)?.boundsTree as BvhFirst | undefined;
    if (!bvh || (m as THREE.InstancedMesh).isInstancedMesh) {
      _camRaycaster.set(_tpsOrigin, _tpsDir);
      _camRaycaster.far = far;
      best = Math.min(best, _camRaycaster.intersectObject(m, false)[0]?.distance ?? Infinity);
      continue;
    }
    _tpsLocal.set(_tpsOrigin, _tpsDir).applyMatrix4(_tpsInverse.copy(m.matrixWorld).invert());
    const hit = bvh.raycastFirst(_tpsLocal, THREE.DoubleSide, 0, Infinity);
    if (!hit) continue;
    const t = _tpsHit.copy(hit.point).applyMatrix4(m.matrixWorld).distanceTo(_tpsOrigin);
    if (t <= far) best = Math.min(best, t);
  }
  return best;
};

/** Reduced motion asked for: the eye camera neither bobs nor widens; footsteps still sound */
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

const isFiniteVec3 = (v: THREE.Vector3) =>
  Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

export const Player: React.FC<PlayerProps> = ({
  cameraMode,
  accentColor,
  avatarStyle,
  lanyard,
  speedBoost,
  jumpBoost,
  spawned,
  teleportCmd,
  seat,
  riding,
  onStandUp,
  resumePositionRef,
  liveNpcPositionsRef,
  onNearestNpcChange,
  onPlayerMove,
}) => {
  const hasColliders = useEcctrlStore((s) => s.colliderMeshesArray.length > 0);
  /** Ground League: frozen (countdown, kneeling, the end card), ducked, the gear's pace */
  const league = useStore(leagueMove);
  const ecctrlRef = useRef<BVHEcctrlApi | null>(null);
  const isMovingRef = useRef(false);
  const isRunningRef = useRef(false);
  /** Share of the walking speed the thumb asks for */
  const [pace, setPace] = useState(1);
  // The jump is worked out for this screen's frame rate (motion.ts): measured as it plays, to the nearest 5 Hz, then left alone
  const [jumpHz, setJumpHz] = useState(60);
  const jumpTune = useMemo(() => jumpFor(jumpHz), [jumpHz]);
  const hop = useRef({ fps: 60, since: 0, grounded: true });
  const paceRef = useRef(1);

  const { camera, gl } = useThree();
  const camYaw = useRef<number>(PLAYER_SPAWN.yaw);
  const [rig] = useState(() => {
    const r = new ViewRig(cameraMode, SPAWN_CAMERA_DISTANCE);
    // `?view=drone&zoom=N&dpitch=N`: for shots, the drone's distance and pitch (radians, down) to start from
    if (cameraMode === 'drone' && SHOT_DRONE.zoom) r.addZoom(SHOT_DRONE.zoom - VIEW_MODES.drone.dist);
    if (cameraMode === 'drone' && SHOT_DRONE.pitch) r.addPitch(SHOT_DRONE.pitch - VIEW_MODES.drone.pitch);
    return r;
  });
  const frontSide = useRef({ goal: 0, now: 0 });
  const bodyFade = useRef(1);
  const [, getKeys] = useKeyboardControls();
  const startPosition = useRef<[number, number, number]>([
    resumePositionRef.current.x,
    resumePositionRef.current.y,
    resumePositionRef.current.z,
  ]);
  const smoothTarget = useRef(new THREE.Vector3(...startPosition.current));
  const lookY = useRef(2.75);
  const isDragging = useRef(false);
  const cameraPointerIdRef = useRef<number | null>(null);
  const cameraPointerKind = useRef<string>('mouse');
  const lastPointer = useRef({ x: 0, y: 0 });
  const lookTravel = useRef(0);
  const [follow] = useState(() => new TurnFollow());
  const [shot] = useState(() => new ShotBlend());
  /** The player's own camera position while a shot is on top of it */
  const ownCamera = useRef(new THREE.Vector3(NaN, 0, 0));
  const lastPos = useRef(new THREE.Vector3(...startPosition.current));
  const speed = useRef(0);
  /** pressing into someone with no way round: the doorway rule (presence/personalSpace.ts) */
  const squeeze = useRef(newSqueeze());
  const snap = useRef(false);
  const lastNearestId = useRef<string | null>(null);
  /** On the way to a bench, on it, or getting up. `armed`: the stick that led here has been let go, so moving it again means "get up" */
  const sitting = useRef<{ seat: Seat | null; leaving: boolean; t: number; armed: boolean; from: THREE.Vector3 }>({ seat: null, leaving: false, t: 0, armed: false, from: new THREE.Vector3() });
  const sitAmount = useRef(0);
  /** A cycle: the glide onto the saddle (the bike stands still meanwhile), the step off to its side, and how long it has pushed against a wall */
  const rideGlide = useRef<{ x: number; z: number; t: number } | null>(null);
  const stepOff = useRef<{ x: number; z: number; t: number } | null>(null);
  const rideBlocked = useRef(0);
  const ridingRef = useRef(riding);
  /** On somebody's back seat (presence/pillion.ts): picked up here, the glide onto the carrier from where the player stood, and the bike's heading
   *  last frame (the view turns with it) */
  const backSeat = useRef({ on: false, t: 0, from: new THREE.Vector3(), yaw: NaN });
  /** On Santa's sleigh (seasons/christmas/sleighRide.ts), the same way: the glide onto the seat, the sleigh's heading last frame, the seat */
  const onSleigh = useRef({ on: false, t: 0, from: new THREE.Vector3(), yaw: NaN, seat: 0 });
  /** Under the Campus Ride's camera (core/ride), out of sight */
  const onRide = useRef(false);
  /** The controller rests while we place the body ourselves: benches are solid, and it would push the player off */
  const [held, setHeld] = useState(seat !== null);
  const uiTickAccum = useRef(0);
  /** The walk as felt from the eyes (walkFeel.ts), and what it added to the camera last frame, taken off again first thing */
  const [calm] = useState(reducedMotion);
  const [feel] = useState(() => new WalkFeel(calm ? 0 : 1));
  /** 0..1, how much of a sprint the follow camera shows (further back, wider) */
  const sprintView = useRef(0);
  /** Spring arm: the boom length the walls and posts allow, let out gently once they are out of the way */
  const arm = useRef(Infinity);
  const bobApplied = useRef(new THREE.Vector3());
  const feelFov = useRef(0);
  const lastYaw = useRef<number>(PLAYER_SPAWN.yaw);
  const moved = useRef(0);
  /** Ground League: the aim's pitch, how far into Eyes and into the zoom the shooter camera is, and its spring arm */
  const aimPitch = useRef(TPS_START_PITCH);
  const combatEyes = useRef(cameraMode === 'first' ? 1 : 0);
  const combatZoom = useRef(0);
  const combatArm = useRef(Infinity);
  /** the spring arm's speed, and the aim still to turn (a hand's movement is spread over a few frames) */
  const combatArmVel = useRef(0);
  const aimLeft = useRef({ yaw: 0, pitch: 0 });
  const wasCombat = useRef(false);
  const wasTitle = useRef(false);
  /** Selfie Mode: on last frame, and the lens's distance as it eases to the goal (walls shorten it at once) */
  const wasSelfie = useRef<SnapMode | null>(null);
  const selfieReachNow = useRef<number>(SELFIE.reach.arm);
  /** a standoff's lens: the bearing it comes round to (null: there, or the player is looking round for themselves) */
  const standGoal = useRef<number | null>(null);
  const wasStanding = useRef(false);

  // Pointer orbit & scroll zoom on WebGL canvas (strict pointerId isolation from mobile UI controls)
  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-ui-control="true"], button, input')) return;
      if (cameraPointerIdRef.current !== null || cameraShot.current) return;
      cameraPointerIdRef.current = e.pointerId;
      cameraPointerKind.current = e.pointerType;
      isDragging.current = true;
      lookTravel.current = 0;
      lastPointer.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging.current || e.pointerId !== cameraPointerIdRef.current) return;
      const dx = e.clientX - lastPointer.current.x;
      const dy = e.clientY - lastPointer.current.y;
      lastPointer.current = { x: e.clientX, y: e.clientY };
      // Selfie Mode: the drag frames the picture (selfie.ts)
      if (selfieOn.get()) {
        selfieDrag(dx, dy, e.pointerType === 'touch');
        return;
      }
      // Ground League aims through the shooter camera; a locked mouse aims by its own movement (MatchScene), never by a drag
      if (leagueAim.on) {
        if (document.pointerLockElement !== dom) lookBy(dx, dy, e.pointerType === 'touch' ? 'touch' : 'drag');
        return;
      }
      const turn = e.pointerType === 'touch' ? LOOK_SPEED.touch : LOOK_SPEED.mouse;
      camYaw.current -= dx * turn;
      rig.addPitch(dy * turn * 0.77);
      lookTravel.current += Math.hypot(dx, dy);
      if (lookTravel.current > LOOK_SLOP) follow.look();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== cameraPointerIdRef.current) return;
      cameraPointerIdRef.current = null;
      isDragging.current = false;
    };
    const onWheel = (e: WheelEvent) => {
      // in a match the wheel picks the gear (MatchScene); in Selfie Mode it stretches the arm out to the stick
      if (selfieOn.get()) selfieZoom(e.deltaY * 0.0025);
      else if (!cameraShot.current && !leagueAim.on) rig.addZoom(e.deltaY * 0.02);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl.domElement, rig, follow]);

  useEffect(() => {
    rig.setMode(cameraMode);
  }, [rig, cameraMode]);

  // Arrive with your back to the camera, looking at the campus
  useEffect(() => {
    ecctrlRef.current?.model?.rotation.set(0, PLAYER_SPAWN.yaw + Math.PI, 0);
  }, [hasColliders]);

  // Sit down and stand up. A remounted Canvas (Android tab resume) finds the player on the bench again
  useEffect(() => {
    const s = sitting.current;
    const group = ecctrlRef.current?.group;
    if (!group || seat === (s.leaving ? null : s.seat)) return;
    s.from.copy(group.position);
    if (seat) {
      Object.assign(s, { seat, leaving: false, t: 0, armed: false });
      setHeld(true);
    } else Object.assign(s, { leaving: true, t: 1 });
  }, [seat, hasColliders]);

  // Instant travel from the campus map
  useEffect(() => {
    if (!teleportCmd || !ecctrlRef.current?.group) return;
    stepOff.current = null;
    rideGlide.current = null;
    backSeat.current.on = pillionLive.on;
    onSleigh.current.on = sleighLive.on;
    onRide.current = rideLive.on;
    sitting.current.seat = null;
    sitting.current.leaving = false;
    setHeld(false);
    ecctrlRef.current.group.position.set(...teleportCmd.position);
    ecctrlRef.current.resetLinVel();
    smoothTarget.current.set(...teleportCmd.position);
    camYaw.current = teleportCmd.yaw;
    ecctrlRef.current.model?.rotation.set(0, teleportCmd.yaw + Math.PI, 0); // back to the camera
    lastPos.current.set(...teleportCmd.position);
    // Map travel arrives wide and settles in once you walk; a snap move (staging, a scene) puts you straight into the follow framing
    if (teleportCmd.snap) rig.resetFollow(START_LOOK ?? VIEW_MODES.third.pitch, VIEW_MODES.third.dist);
    else rig.resetFollow(0.16, TELEPORT_CAMERA_DISTANCE);
    snap.current = teleportCmd.snap === true;
    arm.current = Infinity;
    combatArm.current = Infinity;
    aimLeft.current = { yaw: 0, pitch: 0 };
    aimPitch.current = clampPitch(leagueAim.startPitch);
    leagueAim.yaw = leagueAim.pitch = 0;
    feel.reset();
  }, [teleportCmd, rig, feel]);

  useFrame(({ size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const h = hop.current;
    if (delta > 1e-3 && delta < 0.25) h.fps += (1 / delta - h.fps) * 0.05;
    h.since += delta;
    if (h.since > 1) {
      h.since = 0;
      const hz = jumpRate(h.fps);
      if (hz !== jumpHz && Math.abs(h.fps - jumpHz) > 4) setJumpHz(hz); // a little either side is the same screen
    }
    const group = ecctrlRef.current?.group;
    const pos = group ? group.position : smoothTarget.current;
    // Last frame's step bob came on top of the camera: take it off before anything reads the camera
    if (isFiniteVec3(camera.position) && isFiniteVec3(bobApplied.current)) camera.position.sub(bobApplied.current);
    bobApplied.current.set(0, 0, 0);

    // Soft safety clamp within campus perimeter
    if (group) {
      if (!sleighLive.on && !rideLive.on && (!inWalkable(pos.x, pos.z, 1.2) || pos.y < -3)) {
        [pos.x, pos.z] = clampWalkable(pos.x, pos.z, 1.5);
        if (pos.y < -3) {
          pos.set(...PLAYER_SPAWN.position);
          ecctrlRef.current?.resetLinVel();
        }
      }
    }

    const s = sitting.current;
    if (group && s.seat) {
      s.t = THREE.MathUtils.clamp(s.t + (s.leaving ? -dt / SIT_SECONDS.up : dt / SIT_SECONDS.down), 0, 1);
      const k = s.t * s.t * (3 - 2 * s.t);
      if (s.leaving) {
        const [x, y, z] = standSpot(s.seat);
        group.position.lerpVectors(_seatPos.set(x, y + PLAYER_REST_HEIGHT + 0.02, z), s.from, k);
      } else group.position.lerpVectors(s.from, _seatPos.set(s.seat.x, s.seat.top + SEATED_LIFT + PLAYER_REST_HEIGHT, s.seat.z), k);
      ecctrlRef.current?.model?.quaternion.slerp(_turn.setFromAxisAngle(_up, s.seat.yaw), 1 - Math.exp(-10 * dt));
      // and the view they come back to looks the same way
      const off = s.seat.yaw + Math.PI - camYaw.current;
      camYaw.current += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-4 * dt));
      if (s.leaving && s.t === 0) {
        s.seat = null;
        s.leaving = false;
        ecctrlRef.current?.resetLinVel();
        setHeld(false);
      }
    }
    sitAmount.current += (((s.seat && !s.leaving) || pillionLive.on || sleighLive.on ? 1 : 0) - sitAmount.current) * (1 - Math.exp(-9 * dt));

    // One camera for every view, with BVH wall collision when in street-level range
    // (one NaN would otherwise stick in these lerped values forever and blank the view)
    if (!Number.isFinite(camYaw.current)) camYaw.current = PLAYER_SPAWN.yaw;
    if ((shot.amount > 0 || selfieRig.shown > 0 || standView.k > 0) && isFiniteVec3(ownCamera.current)) camera.position.copy(ownCamera.current);

    // Keys and thumb stick, length 0..1
    const keys = getKeys();
    const steersByKey = Boolean(keys.forward || keys.backward || keys.leftward || keys.rightward);
    if (steersByKey && thumbStick.locked) thumbStick.release();
    let moveX = thumbStick.x + (keys.rightward ? 1 : 0) - (keys.leftward ? 1 : 0);
    let moveY = thumbStick.y + (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
    // Selfie Mode holds the player still: the stick and the keys are off, the drag frames the picture
    const selfieMode = selfieOn.get() && !leagueBody.on;
    // on a back seat the rider steers: the stick rests (Dismount, the camera, a selfie and the reactions still work)
    if (league.frozen || selfieMode || pillionLive.on || sleighLive.on) moveX = moveY = 0;
    const push = Math.hypot(moveX, moveY);
    if (push > 1) {
      moveX /= push;
      moveY /= push;
    }
    // Letting go keeps the last pace, or slowing down would show as a change of step
    const wantedPace = steersByKey || thumbStick.run ? 1 : push > 0 ? walkPace(push) : paceRef.current;
    if (wantedPace !== paceRef.current) {
      paceRef.current = wantedPace;
      setPace(wantedPace);
    }

    // A move together (presence/greet.ts): step in to the partner, at a brisk walk. A push of the stick or a key is the player's own
    // again: the greeting is dropped
    greetMove.stepping = false;
    if (greetMove.on && group && (s.seat || riding || pillionLive.on || sleighLive.on || leagueBody.on || push > 0.2 || mobileControlState.jump || keys.jump)) {
      greetMove.on = false;
      greetMove.left = push > 0.2 || mobileControlState.jump || Boolean(keys.jump);
    } else if (greetMove.on && group && greetMove.walk && spawned) {
      const dx = greetMove.x - pos.x;
      const dz = greetMove.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.02 && d < GREET.reach + 1) {
        const step = Math.min(d, GREET.step * dt) / d;
        pos.x += dx * step;
        pos.z += dz * step;
        greetMove.stepping = d > 0.12;
      }
    }

    // On and off a cycle, picked up here (a frame can come between App's change and an effect): onto the saddle behind the bike's middle,
    // facing its way; off, a step to its left (the side stand's side)
    if (group && riding !== ridingRef.current) {
      ridingRef.current = riding;
      const { x, z, yaw } = bikeLive.pose;
      if (riding) {
        rideGlide.current = { x: x - Math.sin(yaw) * RIDER.back, z: z - Math.cos(yaw) * RIDER.back, t: 0 };
        stepOff.current = null;
        Object.assign(bikeLive.drive, { heading: yaw, speed: 0, turn: 0, pedalling: false });
        greetMove.on = false;
      } else {
        rideGlide.current = null;
        // a trip by the map has moved the body already: no step then
        const near = Math.hypot(pos.x - x, pos.z - z) < 1.5;
        stepOff.current = near ? { x: pos.x + Math.cos(yaw) * RIDE_STEP.off, z: pos.z - Math.sin(yaw) * RIDE_STEP.off, t: 0 } : null;
      }
      ecctrlRef.current?.resetLinVel();
      rideBlocked.current = 0;
    }
    // ---- On a cycle (world/bicycle.ts): first the body glides onto the saddle, the bike standing still; then the stick steers the bike's
    // heading (no faster than it can turn at its speed) and the bike sets the pace: its own velocity, the controller only carrying it over
    // the ground and against the walls (its own acceleration is switched off while riding)
    if (riding && group && spawned) {
      const d = bikeLive.drive;
      const glide = rideGlide.current;
      if (glide) {
        const dx = glide.x - pos.x;
        const dz = glide.z - pos.z;
        const dist = Math.hypot(dx, dz);
        const step = Math.min(dist, RIDE_STEP.pace * dt);
        if (dist > 1e-3) {
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
        }
        glide.t += dt;
        if (dist < 0.02 || glide.t > 0.6) rideGlide.current = null;
        ecctrlRef.current?.resetLinVel();
      } else {
        const side = cameraMode === 'front' ? -moveX : moveX;
        const wx = -Math.sin(camYaw.current) * moveY + Math.cos(camYaw.current) * side;
        const wz = -Math.cos(camYaw.current) * moveY - Math.sin(camYaw.current) * side;
        driveBike(d, dt, Math.atan2(wx, wz), push, thumbStick.run || runsByKey(Boolean(keys.run)));
        // into a wall the bike stops: the ground it really covered against what it was asked to (the controller steps at most 1/45 s a frame)
        const expected = d.speed * Math.min(1, 1 / 45 / Math.max(dt, 1e-3));
        rideBlocked.current = d.speed > 1 && speed.current < 0.35 * expected ? rideBlocked.current + dt : 0;
        if (rideBlocked.current > 0.25) {
          d.speed = Math.max(0, speed.current);
          rideBlocked.current = 0;
        }
        ecctrlRef.current?.setLinVel(_rideVel.set(Math.sin(d.heading) * d.speed, characterStatus.linvel.y, Math.cos(d.heading) * d.speed));
        const b = bikeLive.pose;
        b.x = pos.x + Math.sin(d.heading) * RIDER.back;
        b.y = pos.y - PLAYER_REST_HEIGHT;
        b.z = pos.z + Math.cos(d.heading) * RIDER.back;
        b.yaw = d.heading;
      }
      stepRide(bikeLive.ride, dt, glide ? 0 : d.speed, glide ? 0 : d.turn, d.pedalling);
      bikeLive.roll += (bikeRoll(glide ? 0 : d.turn, d.speed) - bikeLive.roll) * (1 - Math.exp(-6 * dt));
    } else if (stepOff.current && group && spawned) {
      // off the cycle: a step to its side, unless the stick takes over
      const o = stepOff.current;
      const dx = o.x - pos.x;
      const dz = o.z - pos.z;
      const dist = Math.hypot(dx, dz);
      o.t += dt;
      if (push > 0.2 || dist < 0.02 || o.t > 0.6) stepOff.current = null;
      else {
        const step = Math.min(dist, RIDE_STEP.pace * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
      }
    }

    // ---- On somebody's back seat (presence/pillion.ts): seated side-saddle on the carrier of their bike as this screen draws it (crowd.ts
    // eases them first), the controller resting, the view turning with the bike. Off (Dismount, or the rider stopped, went in or left): down
    // onto the ground under the seat, then a step to the side, the controller back on (walls keep the step out of them)
    const nowS = performance.now() / 1000;
    const bs = backSeat.current;
    if (group && pillionLive.on !== bs.on) {
      bs.on = pillionLive.on;
      if (bs.on) {
        bs.from.copy(pos);
        bs.t = 0;
        bs.yaw = NaN;
        // until the rider is read this frame: the seat where the player stands
        Object.assign(pillionLive.seat, { x: pos.x, z: pos.z });
        Object.assign(pillionLive.bike, { x: pos.x, y: pos.y - PLAYER_REST_HEIGHT, z: pos.z, yaw: 0 });
        stepOff.current = null;
        greetMove.on = false;
        setHeld(true);
      } else {
        const b = pillionLive.bike;
        stepOffSpot(b.x, b.z, b.yaw, _offAt);
        pos.set(pillionLive.seat.x, b.y + PLAYER_REST_HEIGHT + 0.05, pillionLive.seat.z);
        lastPos.current.copy(pos);
        stepOff.current = { x: _offAt.x, z: _offAt.z, t: 0 };
        ecctrlRef.current?.resetLinVel();
        // a bench taken in the same breath keeps the controller resting
        setHeld(sitting.current.seat !== null);
      }
    }
    if (bs.on && group) {
      const r = crowd.people.get(pillionLive.rider);
      if (r && r.placed && !r.away && r.ride) {
        bikeUnder(r.x, r.z, r.yaw, _bikeAt);
        carrierSeat(_bikeAt.x, _bikeAt.z, r.yaw, pillionLive.seat);
        Object.assign(pillionLive.bike, { x: _bikeAt.x, y: r.y, z: _bikeAt.z, yaw: r.yaw });
        // the view and a selfie's lens turn with the bike; the hand's own look stays on top
        if (Number.isFinite(bs.yaw)) {
          const turn = Math.atan2(Math.sin(r.yaw - bs.yaw), Math.cos(r.yaw - bs.yaw));
          camYaw.current += turn;
          selfieRig.yaw += turn;
        }
        bs.yaw = r.yaw;
      }
      bs.t = Math.min(1, bs.t + dt / HOP.glide);
      const k = bs.t * bs.t * (3 - 2 * bs.t);
      _seatPos.set(pillionLive.seat.x, pillionLive.bike.y + CARRIER.y + SEATED_LIFT + PLAYER_REST_HEIGHT, pillionLive.seat.z);
      if (k < 1) group.position.lerpVectors(bs.from, _seatPos, k);
      else group.position.copy(_seatPos);
      ecctrlRef.current?.resetLinVel();
      pairWith(pillionLive.rider, nowS);
    }
    // the rider's side: whoever sits on this player's back seat is never kept apart from them (nor for a moment after)
    if (riding) {
      const passenger = crowd.myPassenger();
      if (passenger) pairWith(passenger.id, nowS);
    }
    // ---- The Campus Ride (core/ride) has the camera: the body waits unseen under the ride, so the campus's detail and signs follow it; App sets it
    // down at the stand again afterwards
    if (group && rideLive.on !== onRide.current) {
      onRide.current = rideLive.on;
      ecctrlRef.current?.resetLinVel();
      setHeld(rideLive.on || sitting.current.seat !== null);
    }
    if (group && rideLive.on) {
      group.position.set(rideLive.x, PLAYER_REST_HEIGHT + 0.02, rideLive.z);
      smoothTarget.current.copy(group.position);
      lastPos.current.copy(group.position);
      camYaw.current = rideLive.yaw + Math.PI;
    }
    // ---- On Santa's sleigh: seated on the cushion of the sleigh this screen draws (every screen flies it from its own clock), the
    // controller resting, the view turning with it. Off (the lap over, Step off, or anything that takes the player away): down onto the
    // seat's own spot beside the pad, the controller back on
    const sl = onSleigh.current;
    if (group && sleighLive.on !== sl.on) {
      sl.on = sleighLive.on;
      if (sl.on) {
        sl.from.copy(pos);
        sl.t = 0;
        sl.yaw = NaN;
        sl.seat = sleighLive.seat;
        stepOff.current = null;
        greetMove.on = false;
        setHeld(true);
      } else {
        const o = sleighStepOff(sl.seat);
        pos.set(o.x, SLEIGH_PAD.y + PLAYER_REST_HEIGHT + 0.05, o.z);
        lastPos.current.copy(pos);
        smoothTarget.current.copy(pos);
        ecctrlRef.current?.resetLinVel();
        setHeld(sitting.current.seat !== null);
      }
    }
    if (sl.on && group) {
      sl.seat = sleighLive.seat;
      const p = flightAt(sleighNow(), _sleighPose);
      seatPlace(p, sl.seat, sleighLive.place);
      if (Number.isFinite(sl.yaw)) {
        const turn = Math.atan2(Math.sin(p.yaw - sl.yaw), Math.cos(p.yaw - sl.yaw));
        camYaw.current += turn;
        selfieRig.yaw += turn;
      }
      sl.yaw = p.yaw;
      sl.t = Math.min(1, sl.t + dt / HOP.glide);
      const k = sl.t * sl.t * (3 - 2 * sl.t);
      const pl = sleighLive.place;
      _seatPos.set(pl.x, pl.y + SEATED_LIFT + PLAYER_REST_HEIGHT, pl.z);
      if (k < 1) group.position.lerpVectors(sl.from, _seatPos, k);
      else group.position.copy(_seatPos);
      ecctrlRef.current?.resetLinVel();
    }
    const others = solidOthers(crowd.people.values(), nowS, _solid);

    // Others are solid (presence/personalSpace.ts): what is left of an overlap after the last step goes (walking: all of it, a little a
    // frame; standing: a gentle ease), and the controller's velocity loses what heads into a body. The walk itself bends round them below
    // (steerAround, before the controller reads it). Pressing on into someone with no way round squeezes past (a doorway). Not seated, not
    // in a match, not while stepping in for a move together, nor on a cycle
    const solid = Boolean(group && spawned && !s.seat && !riding && !pillionLive.on && !sleighLive.on && sitAmount.current < 0.1 && !leagueBody.on && !greetMove.on && others.length);
    const soles = pos.y - PLAYER_REST_HEIGHT;
    if (solid) {
      const touch = touching(pos.x, soles, pos.z, others);
      squeezeStep(squeeze.current, dt, push > 0.2, touch || touching(pos.x, soles, pos.z, others, SPACE.feel), speed.current < SPACE.stuck);
      if (!squeeze.current.on) {
        holdApart(pos.x, soles, pos.z, others, push > 0.2, dt, SPACE_TIE, _space);
        if (_space.x || _space.z) {
          pos.x += _space.x;
          pos.z += _space.z;
        }
        if (touch) {
          const v = characterStatus.linvel;
          keepOut(pos.x, soles, pos.z, v.x, v.z, others, SPACE_TIE, _space);
          if (Math.abs(_space.x - v.x) + Math.abs(_space.z - v.z) > 1e-4) ecctrlRef.current?.setLinVel(_keptVel.set(_space.x, v.y, _space.z));
        }
      }
    } else if (squeeze.current.on || squeeze.current.blocked) Object.assign(squeeze.current, newSqueeze());

    // On a bench, any step or jump gets you up again
    if (s.seat && !s.leaving && spawned) {
      const moving = push > 0.2 || mobileControlState.jump || Boolean(keys.jump);
      if (!moving) s.armed = true;
      else if (s.armed) {
        s.armed = false;
        onStandUp();
      }
    }

    // Turn with the player: steering to a side while moving swings the view round behind the new heading
    if (isFiniteVec3(pos)) {
      moved.current = Math.hypot(pos.x - lastPos.current.x, pos.z - lastPos.current.z);
      const covered = moved.current / Math.max(dt, 1e-3);
      speed.current += (Math.min(14, covered) - speed.current) * (1 - Math.exp(-12 * dt));
      lastPos.current.copy(pos);
    }
    // ---- Ground League: a shooter camera (tpsCamera.ts) instead of the open-world follow camera. The aim yaw is the body's facing,
    // W walks into the crosshair, S backs away from it, A and D strafe; only Shoulder and Eyes, no follow turn, no bob
    // (a drone view stays the overview it is: only the shots ask for one in a match, `?view=drone`)
    const combat = leagueBody.on && !s.seat && cameraMode !== 'drone';
    leagueAim.on = combat;
    if (combat) {
      if (!wasCombat.current) {
        wasCombat.current = true;
        combatArm.current = Infinity;
        aimLeft.current = { yaw: 0, pitch: 0 };
        combatEyes.current = cameraMode === 'first' ? 1 : 0;
        aimPitch.current = clampPitch(leagueAim.startPitch);
        leagueAim.yaw = leagueAim.pitch = 0;
      }
      // the hand's turn goes in over a few frames: a fast flick reads as a smooth sweep, never a jump (a single spike is capped)
      const left = aimLeft.current;
      if (Number.isFinite(leagueAim.yaw)) left.yaw = Math.max(-TPS.turn.maxStep * 4, Math.min(TPS.turn.maxStep * 4, left.yaw + leagueAim.yaw));
      if (Number.isFinite(leagueAim.pitch)) left.pitch = Math.max(-TPS.turn.maxStep * 2, Math.min(TPS.turn.maxStep * 2, left.pitch + leagueAim.pitch));
      leagueAim.yaw = leagueAim.pitch = 0;
      const take = 1 - Math.exp(-(isDragging.current && cameraPointerKind.current === 'touch' ? TPS.turn.touch : TPS.turn.mouse) * dt);
      const yawStep = Math.max(-TPS.turn.maxStep, Math.min(TPS.turn.maxStep, left.yaw * take));
      const pitchStep = Math.max(-TPS.turn.maxStep, Math.min(TPS.turn.maxStep, left.pitch * take));
      camYaw.current += yawStep;
      aimPitch.current = clampPitch(aimPitch.current + pitchStep);
      left.yaw -= yawStep;
      left.pitch -= pitchStep;
      if (!Number.isFinite(left.yaw + left.pitch)) left.yaw = left.pitch = 0;
      if (!Number.isFinite(camYaw.current)) camYaw.current = 0;
      combatEyes.current += ((cameraMode === 'first' ? 1 : 0) - combatEyes.current) * (1 - Math.exp(-14 * dt));
      combatZoom.current += ((leagueAim.zoom && !leagueBody.down ? 1 : 0) - combatZoom.current) * (1 - Math.exp(-16 * dt));
      if (!Number.isFinite(combatEyes.current)) combatEyes.current = 0;
      if (!Number.isFinite(combatZoom.current)) combatZoom.current = 0;
      // the dash (combatFeel.ts): a burst along the stick, or along the aim when it rests. The body carries it as its own velocity, so walls,
      // desks and drums stop it like a run
      const aimX = -Math.sin(camYaw.current);
      const aimZ = -Math.cos(camYaw.current);
      if (leagueInput.dash !== dash.seen) {
        dash.seen = leagueInput.dash;
        if (group && spawned && !league.frozen && startDash(dash, aimX * moveY - aimZ * moveX, aimZ * moveY + aimX * moveX, camYaw.current)) sfx.dash();
      }
      const rush = stepDash(dash, dt);
      if (rush > 0 && group && spawned && !league.frozen) ecctrlRef.current?.setLinVel(_keptVel.set(dash.x * rush, characterStatus.linvel.y, dash.z * rush));
      // the hands: the look's sway, the step, a landing, the kick of each splash (MatchScene adds it). They never touch the aim
      const lv = characterStatus.linvel;
      const ahead = lv.x * aimX + lv.z * aimZ;
      const right = -lv.x * aimZ + lv.z * aimX;
      stepHands(handFeel, { dt, yaw: yawStep, pitch: pitchStep, ahead, right, onGround: characterStatus.isOnGround !== false, vy: lv.y, running: ahead > 5, gear: leagueBody.gear });
      leagueAim.zoomShown = combatZoom.current;
      leagueAim.aimPitch = aimPitch.current;
      liveView.eyes = combatEyes.current;
      // locked to the body sideways (a strafe never drifts off the crosshair), only the controller's float is smoothed
      if (isFiniteVec3(pos)) {
        smoothTarget.current.y += (pos.y - smoothTarget.current.y) * (1 - Math.exp(-14 * dt));
        smoothTarget.current.x = pos.x;
        smoothTarget.current.z = pos.z;
        livePlayer.copy(pos);
      }
      if (!isFiniteVec3(smoothTarget.current)) smoothTarget.current.set(...PLAYER_SPAWN.position);
      const c = smoothTarget.current;
      // the lens is swept against everything solid: the arena, its nets and barricade, open desks and drums
      _tpsBlockers.length = 0;
      for (const m of useEcctrlStore.getState().colliderMeshesArray) _tpsBlockers.push(m);
      tpsCamera(_tps, { x: c.x, y: c.y, z: c.z, yaw: camYaw.current, pitch: aimPitch.current, eyes: combatEyes.current, crouch: leagueBody.crouchShown, zoom: combatZoom.current, aspect: size.width / Math.max(1, size.height), floor: 0 }, tpsRay);
      // spring arm (critically damped): quick in when something comes behind, gently out once it is clear, never far past what the boom
      // allows. `desired` is the boom the walls leave (tpsCamera); the arm's own length eases to it, and the clearance pass keeps the ball off
      // whatever it passes on the way
      const arm = { len: combatArm.current, vel: combatArmVel.current };
      const boom = springArm(arm, _tps.back, dt);
      combatArm.current = arm.len;
      combatArmVel.current = arm.vel;
      if (Math.abs(boom - _tps.back) > 1e-4) {
        camera.position.set(_tps.px - _tps.fx * boom, _tps.py - _tps.fy * boom, _tps.pz - _tps.fz * boom);
        if (!settleLens(camera.position, tpsRay, combatEyes.current > 0.5 ? TPS.clear.eyes : TPS.clear.shoulder)) {
          // the ball cannot sit there: take the boom's own place, and the arm with it
          camera.position.set(_tps.x, _tps.y, _tps.z);
          combatArm.current = _tps.back;
          combatArmVel.current = 0;
        }
      } else camera.position.set(_tps.x, _tps.y, _tps.z);
      _lookDir.set(_tps.fx, _tps.fy, _tps.fz);
      camera.lookAt(_lookTarget.copy(camera.position).add(_lookDir));
      // from the eyes the lens leans a hair into a strafe and a dash, about its own middle: the crosshair stays where it is
      if (!calm) camera.rotateZ(-handFeel.strafe * FEEL.strafeRoll * combatEyes.current);
      if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
        const lens = camera as THREE.PerspectiveCamera;
        const wide = calm ? _tps.fov : _tps.fov * (1 + handFeel.fov + DASH.fov * dash.shown);
        if (Math.abs(lens.fov - wide) > 0.01 || lens.near !== _tps.near) {
          lens.fov = wide;
          lens.near = _tps.near;
          lens.updateProjectionMatrix();
        }
      }
      // the body fades only when the lens comes right up to the head, and is gone from the eyes
      const headGap = Math.hypot(camera.position.x - c.x, camera.position.y - (c.y + 0.45 - CROUCH_CAMERA * leagueBody.crouchShown), camera.position.z - c.z);
      bodyFade.current = bodyFadeAt(headGap, combatEyes.current);
      ownCamera.current.copy(camera.position);
      // footsteps still sound, the picture never bobs: a steady aim
      const walked = spawned && moved.current < 2 ? moved.current : 0;
      const felt = feel.update({ dt, moved: walked, vy: characterStatus.linvel.y, onGround: characterStatus.isOnGround !== false, yawRate: 0, time: performance.now() / 1000 });
      lastYaw.current = camYaw.current;
      if (felt.step > 0 && walked > 0) sfx.step(felt.step);
      // the Squad Lobby borrows the camera to show the player on the pitch (MatchScene): the shooter lens stays underneath to return to
      shot.apply(camera as THREE.PerspectiveCamera, dt);
      if (shot.showsPlayer) bodyFade.current = bodyFadeAt(Math.hypot(camera.position.x - c.x, camera.position.y - c.y - 0.45, camera.position.z - c.z), 0);
    } else {
    if (wasCombat.current) {
      // back from a match: the open-world camera picks up behind the player
      wasCombat.current = false;
      Object.assign(dash, newDash(), { seen: leagueInput.dash });
      arm.current = Infinity;
      leagueAim.zoom = false;
      leagueAim.zoomShown = 0;
    }
    const onStick = Math.hypot(thumbStick.x, thumbStick.y) > 0.05;
    camYaw.current += follow.update(dt, {
      x: moveX,
      y: moveY,
      speed: speed.current,
      looking: isDragging.current,
      strength: !spawned || s.seat || pillionLive.on || sleighLive.on ? 0 : cameraMode === 'third' ? FOLLOW.third : cameraMode === 'first' && onStick ? FOLLOW.firstTouch : 0,
    });
    // A wide arrival view settles in behind the player once they walk
    if (spawned && !s.seat && cameraMode === 'third' && speed.current > 0.8) {
      rig.settle(dt);
      // and a view left pointing at the floor or the sky levels itself, once the hand has been off it for a moment
      if (!isDragging.current && !follow.paused) rig.level(dt);
    } else if (!calm && spawned && !s.seat && cameraMode === 'third' && speed.current < 0.5 && !isDragging.current && !follow.paused && skyLookWanted()) {
      // New Year: standing still while the fireworks play, the follow view looks up to the sky (controller/skyLook.ts)
      rig.gaze(dt, SKY_LOOK.pitch, SKY_LOOK.rate);
    }
    if (isDragging.current) skyLook.handAt = performance.now();
    const view = Object.assign(_view, rig.update(dt, size.width / Math.max(1, size.height)));
    view.yawOffset += SHOT_ORBIT;
    if (SHOT_LENS.fov) view.fov = SHOT_LENS.fov;
    // Sprinting in the follow view: a little further back and a little wider (not with reduced motion, not when zoomed out)
    const sprintGoal = !calm && spawned && !s.seat && cameraMode === 'third' ? THREE.MathUtils.smoothstep(speed.current, 6.5, 9.5) : 0;
    sprintView.current += (sprintGoal - sprintView.current) * (1 - Math.exp(-(sprintGoal > sprintView.current ? 1.8 : 2.5) * dt));
    if (!Number.isFinite(sprintView.current)) sprintView.current = 0;
    const sprintShare = sprintView.current * (1 - THREE.MathUtils.smoothstep(view.dist, 7, 14)) * (1 - view.eyes);
    view.dist += SPRINT_CAMERA.back * sprintShare;
    view.fov += SPRINT_CAMERA.fov * sprintShare;
    liveView.eyes = view.eyes;
    if (isFiniteVec3(pos)) smoothTarget.current.lerp(pos, 1 - Math.exp(-12 * dt));
    if (!isFiniteVec3(smoothTarget.current)) smoothTarget.current.set(...PLAYER_SPAWN.position);
    if (isFiniteVec3(pos)) livePlayer.copy(pos);
    if (isFiniteVec3(pos)) {
      // Eyes sit on the body itself; only steps are smoothed
      smoothTarget.current.x = THREE.MathUtils.lerp(smoothTarget.current.x, pos.x, view.eyes);
      smoothTarget.current.z = THREE.MathUtils.lerp(smoothTarget.current.z, pos.z, view.eyes);
    }

    // ducked in Ground League, the camera follows the body down
    const target = leagueBody.crouchShown > 0.001 ? _lowTarget.copy(smoothTarget.current).setY(smoothTarget.current.y - CROUCH_CAMERA * leagueBody.crouchShown) : smoothTarget.current;
    const colliders = useEcctrlStore.getState().colliderMeshesArray;
    _sightBlockers.length = 0;
    _posts.length = 0;
    for (const c of colliders) (c.name !== THIN_COLLIDER ? _sightBlockers : _posts).push(c);
    const streetLevel = view.dist < 28;
    /** Clear distance from the head along a unit ray, short of walls */
    const wallDistance = (from: THREE.Vector3, dir: THREE.Vector3, far: number) => {
      _camRaycaster.set(from, dir);
      _camRaycaster.far = far;
      return _camRaycaster.intersectObjects(_sightBlockers, false)[0]?.distance ?? Infinity;
    };
    const postDistance = (from: THREE.Vector3, dir: THREE.Vector3, far: number) => {
      if (!_posts.length) return Infinity;
      _camRaycaster.set(from, dir);
      _camRaycaster.far = far;
      return _camRaycaster.intersectObjects(_posts, false)[0]?.distance ?? Infinity;
    };

    _rayOrigin.set(target.x, target.y + THREE.MathUtils.lerp(1.15, view.lift, view.yawOffset / Math.PI), target.z);

    // In front view a wall may stand right where the camera wants to be: step to whichever side has room
    let sideGoal = 0;
    if (cameraMode === 'front') {
      const freeAt = (side: number) => {
        viewPosition(_desiredCamPos, target, camYaw.current + side, view);
        _rayDir.subVectors(_desiredCamPos, _rayOrigin);
        const len = _rayDir.length();
        if (len < 0.1) return 1;
        _rayDir.divideScalar(len);
        return Math.min(1, clampToCanopies(_rayOrigin, _rayDir, Math.min(len, wallDistance(_rayOrigin, _rayDir, len) - 0.35), liveCanopies, true) / len);
      };
      sideGoal = frontSide.current.goal;
      if (sideGoal !== 0 && freeAt(0) > 0.95) sideGoal = 0;
      if (freeAt(sideGoal) < 0.7) {
        let best = -Infinity;
        for (const side of FRONT_SIDESTEPS) {
          const free = freeAt(side) - Math.abs(side) * 0.05;
          if (free > best + 1e-3) {
            best = free;
            sideGoal = side;
          }
        }
      }
    }
    frontSide.current.goal = sideGoal;
    frontSide.current.now += (sideGoal - frontSide.current.now) * (1 - Math.exp(-5 * dt));
    if (!Number.isFinite(frontSide.current.now)) frontSide.current.now = 0;
    const boomYaw = camYaw.current + frontSide.current.now;

    viewPosition(_desiredCamPos, target, boomYaw, view);
    _rayDir.subVectors(_desiredCamPos, _rayOrigin);
    const targetLen = _rayDir.length();
    let pulledIn = false;
    let ducked = false;
    // From the eyes there is nothing between the camera and the head to look for
    if (targetLen > 0.1 && view.dist > 0.3) {
      _rayDir.divideScalar(targetLen);
      const nearStreet = streetLevel && _desiredCamPos.y < 18;
      let clampedDist = targetLen;
      let hitDist = Infinity;

      // 1. BVH wall & gate beam collision pullback (0.55m safety standoff, less when squeezed against a wall)
      if (nearStreet) {
        hitDist = wallDistance(_rayOrigin, _rayDir, targetLen + 0.35);
        if (hitDist < targetLen + 0.35) clampedDist = Math.min(targetLen, Math.max(hitDist - 0.55, hitDist * 0.45));
        // 1a. A veranda post or truss leg right in front of the lens would fill the picture: come in front of it.
        // One near the player only hides a sliver, and pulling in for it would make the camera bob past every post
        if (cameraMode === 'third') {
          const post = postDistance(_rayOrigin, _rayDir, clampedDist + 0.3);
          if (post > clampedDist - POST_NEAR_LENS && post < clampedDist + 0.3) clampedDist = Math.min(clampedDist, Math.max(MIN_CAMERA_DISTANCE, post - 0.45));
        }
      }

      // 1b. Something overhead (the gate lintel) hides the view although the player is visible: look in from under it
      if (nearStreet && hitDist === Infinity && cameraMode === 'third' && rig.settled) {
        _overOrigin.copy(_rayOrigin);
        _overOrigin.y += 1.0;
        _overRay.copy(_desiredCamPos).sub(_overOrigin);
        _overRay.y += 1.0;
        const len = _overRay.length();
        ducked = wallDistance(_overOrigin, _overRay.divideScalar(len), len) < len;
      }

      // 2. Tree canopies & trunks (containment is checked at every zoom level). While one view blends into another the camera only passes
      // by: a tree between it and the player would pull it to the head for a moment, so only the leaves around the camera count then
      clampedDist = Math.min(clampedDist, clampToCanopies(_rayOrigin, _rayDir, clampedDist, liveCanopies, nearStreet && rig.settled));

      // 3. Spring arm: in at once when something comes between, out again gently once it is clear (not while one view blends into another)
      if (rig.settled && nearStreet && !snap.current && Number.isFinite(arm.current)) {
        arm.current = clampedDist < arm.current ? clampedDist : arm.current + (clampedDist - arm.current) * (1 - Math.exp(-ARM_RELEASE * dt));
        clampedDist = Math.min(clampedDist, arm.current);
      } else arm.current = clampedDist;

      if (Number.isFinite(clampedDist) && clampedDist < targetLen) {
        pulledIn = true;
        _desiredCamPos.copy(_rayOrigin).addScaledVector(_rayDir, clampedDist);
        _desiredCamPos.y = duckBelowCanopies(_desiredCamPos, liveCanopies, target.y + 0.3);
      }
    }

    if (ducked) _desiredCamPos.y = Math.min(_desiredCamPos.y, _rayOrigin.y + 0.35);

    if (isFiniteVec3(_desiredCamPos)) {
      if (isFiniteVec3(camera.position)) {
        // Move in quickly when something blocks the view, ease out gently afterwards; the eyes do not lag at all
        // and it keeps up with a hand that looks around
        camera.position.lerp(_desiredCamPos, snap.current ? 1 : Math.max(1 - Math.exp(-(pulledIn ? 26 : isDragging.current ? 24 : 14) * dt), view.eyes));
        snap.current = false;
        // The smoothed position can still sweep through leaves on its way: never render a frame from in there
        for (const c of liveCanopies) {
          if (Math.hypot(camera.position.x - c.x, camera.position.y - c.y, camera.position.z - c.z) < c.r) {
            camera.position.copy(_desiredCamPos);
            break;
          }
        }
        // Only the goal was tested against walls. On its way round the player the smoothed camera cuts corners: never through a wall
        if (streetLevel && view.dist > 0.3) {
          _rayDir.subVectors(camera.position, _rayOrigin);
          const len = _rayDir.length();
          if (len > 0.1 && wallDistance(_rayOrigin, _rayDir.divideScalar(len), len) < len) camera.position.copy(_desiredCamPos);
        }
      } else {
        camera.position.copy(_desiredCamPos);
      }
    }
    // Close behind aim at the shoulders a little ahead, wide views above the head, level when a wall pushed the camera in (aimHeight)
    const reach = Math.hypot(_desiredCamPos.x - target.x, _desiredCamPos.z - target.z);
    const aimed = aimHeight(cameraMode, view.dist, reach, ducked);
    const { wide } = aimed;
    const lookGoal = SHOT_LENS.aim ?? aimed.y;
    lookY.current += (lookGoal - lookY.current) * (1 - Math.exp(-6 * dt));
    if (!Number.isFinite(lookY.current)) lookY.current = lookGoal;
    viewAim(_lookDir, target, boomYaw, view, lookY.current, view.ahead * (1 - wide)).sub(camera.position);
    const lookLen = _lookDir.length();
    eyeDirection(_eyeDir, boomYaw, view);
    // Look along the eye line well before the camera reaches the head, where "at the player" stops meaning anything
    const eyeLine = lookLen > 0.05 ? THREE.MathUtils.smoothstep(view.eyes, 0, 0.5) : 1;
    _lookDir.divideScalar(Math.max(lookLen, 1e-4)).lerp(_eyeDir, eyeLine);
    if (_lookDir.lengthSq() < 1e-4 || !isFiniteVec3(_lookDir)) _lookDir.copy(_eyeDir);
    camera.lookAt(_lookTarget.copy(camera.position).add(_lookDir));
    // looking up past the boom's low angle: the lens tilts up from there, to the canopy and the sky (Follow and Front only)
    const tilt = skyTilt(view);
    if (tilt > 1e-4) camera.rotateX(tilt);

    // The walk as felt from the eyes: distance-driven steps, a landing dip, breathing, a wider lens at a sprint (walkFeel.ts)
    const yawNow = camYaw.current;
    const walked = spawned && !s.seat && !riding && !pillionLive.on && !sleighLive.on && sitAmount.current < 0.1 && moved.current < 2 ? moved.current : 0;
    const felt = feel.update({
      dt,
      moved: walked,
      vy: characterStatus.linvel.y,
      onGround: characterStatus.isOnGround !== false,
      yawRate: Math.atan2(Math.sin(yawNow - lastYaw.current), Math.cos(yawNow - lastYaw.current)) / Math.max(dt, 1e-3),
      time: performance.now() / 1000,
    });
    lastYaw.current = yawNow;
    if (felt.step > 0 && walked > 0) sfx.step(felt.step);
    feelFov.current = felt.fov * view.eyes;

    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const lens = camera as THREE.PerspectiveCamera;
      const near = view.eyes > 0.4 || view.dist < 2 || pulledIn ? 0.12 : 0.25; // the eyes get within 0.32 of a wall
      const fov = view.fov + (Number.isFinite(feelFov.current) ? feelFov.current : 0);
      if (Math.abs(lens.fov - fov) > 0.01 || lens.near !== near) {
        lens.fov = fov;
        lens.near = near;
        lens.updateProjectionMatrix();
      }
    }

    // Fade yourself out as the camera reaches your head, however it got there
    const headGap = Math.hypot(camera.position.x - target.x, camera.position.y - target.y - 0.45, camera.position.z - target.z);
    bodyFade.current = bodyFadeAt(headGap, view.eyes);

    // A shot (the pen fight, a bench with a view) lies on top of the player's own view. Out of sight until the camera comes back, unless they are part of it
    ownCamera.current.copy(camera.position);
    // Only from the eyes, and only the player's own view: the step bob, the weight shift, the roll and the nod
    const w = view.eyes;
    if (w > 0.01 && Number.isFinite(felt.y + felt.side + felt.roll + felt.pitch)) {
      _right.set(-_lookDir.z, 0, _lookDir.x);
      if (_right.lengthSq() > 1e-6) _right.normalize();
      else _right.set(1, 0, 0);
      bobApplied.current.copy(_right).multiplyScalar(felt.side * w);
      bobApplied.current.y = felt.y * w;
      camera.position.add(bobApplied.current);
      camera.rotateX(-felt.pitch * w);
      camera.rotateZ(-felt.roll * w);
    }
    // ---- A standoff (presence/emotes.ts, the three Spider-Men): the lens comes in on everybody in it, over the player's own view, and round to
    // the nearest side the pointing reads from. A drag still walks it round them
    const standing = standView.on && cameraMode !== 'drone' && shot.amount === 0 && isFiniteVec3(pos);
    if (standing !== wasStanding.current) {
      wasStanding.current = standing;
      standGoal.current = null;
      if (standing) {
        let most = -Infinity;
        _selfieHead.set(standView.x, target.y + SELFIE.head, standView.z);
        for (const bearing of standView.bearings) {
          _rayDir.set(Math.sin(bearing), STAND_VIEW.pitch, Math.cos(bearing)).normalize();
          const free = Math.min(wallDistance(_selfieHead, _rayDir, STAND_VIEW.reach), clampToCanopies(_selfieHead, _rayDir, STAND_VIEW.reach, liveCanopies, true));
          const off = Math.abs(Math.atan2(Math.sin(bearing - camYaw.current), Math.cos(bearing - camYaw.current)));
          const score = Math.min(free, STAND_VIEW.reach) - off * 0.45;
          if (score > most) {
            most = score;
            standGoal.current = bearing;
          }
        }
      }
    }
    standView.k = THREE.MathUtils.clamp((Number.isFinite(standView.k) ? standView.k : 0) + ((standing ? 1 : -1) * dt) / STAND_VIEW.blend, 0, 1);
    if (standView.k > 0) {
      if (isDragging.current || !standing) standGoal.current = null;
      if (standGoal.current !== null) {
        const off = Math.atan2(Math.sin(standGoal.current - camYaw.current), Math.cos(standGoal.current - camYaw.current));
        camYaw.current += off * (1 - Math.exp(-4.5 * dt));
        if (Math.abs(off) < 0.01) standGoal.current = null;
      }
      const aspect = size.width / Math.max(1, size.height);
      const view3 = standLens(aspect);
      _selfieHead.set(standView.x, target.y + SELFIE.head, standView.z);
      const aim = (reach: number) => selfieLens(_selfiePos, _selfieLook, _selfieHead, camYaw.current, STAND_VIEW.pitch, reach, aspect, _selfieQuat, view3);
      aim(STAND_VIEW.reach);
      _rayDir.subVectors(_selfiePos, _selfieHead).normalize();
      const free = Math.min(wallDistance(_selfieHead, _rayDir, STAND_VIEW.reach + SELFIE.wallGap) - SELFIE.wallGap, clampToCanopies(_selfieHead, _rayDir, STAND_VIEW.reach, liveCanopies, true));
      if (free < STAND_VIEW.reach) aim(Math.max(STAND_VIEW.minReach, free));
      if (isFiniteVec3(_selfiePos) && Number.isFinite(_selfieQuat.w)) {
        const k = standView.k * standView.k * (3 - 2 * standView.k);
        standView.lens.x = _selfiePos.x;
        standView.lens.z = _selfiePos.z;
        camera.position.lerp(_selfiePos, k);
        camera.quaternion.slerp(_selfieQuat, k);
        bobApplied.current.multiplyScalar(1 - k);
        const lens = camera as THREE.PerspectiveCamera;
        if (lens.isPerspectiveCamera) {
          lens.fov += (view3.fov - lens.fov) * k;
          lens.updateProjectionMatrix();
        }
        bodyFade.current += (1 - bodyFade.current) * k;
      }
    }
    // ---- Selfie Mode (selfie.ts): the lens is the phone in the hero's hand, blended in over the player's own view and back out. A postcard
    // (postcard.ts) stands the lens a few steps off instead, the landmark the player was looking at beside them
    const card = snapMode.get() === 'card';
    // a standoff's postcard (presence/emoteHere.ts) is of the group: the lens goes by their middle, and nobody is turned to it
    const group3 = card ? cardRig.group : null;
    if (selfieMode && wasSelfie.current !== snapMode.get()) {
      // the lens starts on the follow camera's side: the hero turns round, and the place they were looking at is behind them. Seated (Sheru
      // Bhai's sofa) the hero cannot turn: the lens starts in front, round to the left hand, where whoever sits on that side is in the picture
      const from = wasSelfie.current ? selfieRig.yaw : camYaw.current;
      const side = card ? CARD.side : SELFIE.side;
      const held = s.seat ? s.seat.yaw : pillionLive.on ? pillionLive.seat.yaw : sleighLive.on ? sleighLive.place.yaw : null;
      selfieRig.yaw = held !== null ? held + side : from;
      selfieRig.pitch = card ? CARD.pitch.start : SELFIE.pitch.start;
      selfieReachNow.current = card ? cardRig.reach : selfieRig.reach;
      if (group3) {
        _selfieHead.set(group3.x, target.y + SELFIE.head, group3.z);
        let most = -Infinity;
        for (const climb of CARD_GROUP.climb)
          for (const bearing of group3.bearings)
            for (const step of CARD_GROUP.sidestep) {
              const yaw = bearing + step;
              cardLens(_selfiePos, _selfieLook, _selfieHead, yaw, climb, cardRig.reach, cardFormat.get());
              _rayDir.subVectors(_selfiePos, _selfieHead).divideScalar(cardRig.reach);
              const free = Math.min(
                roomPast(_selfieHead, _rayDir, cardRig.reach, liveShrubs),
                wallDistance(_selfieHead, _rayDir, cardRig.reach + SELFIE.wallGap) - SELFIE.wallGap,
                clampToCanopies(_selfieHead, _rayDir, cardRig.reach, liveCanopies, true)
              );
              // room for everybody first, then a bearing the meme reads from, then the side the player was looking from
              const off = Math.abs(Math.atan2(Math.sin(yaw - camYaw.current), Math.cos(yaw - camYaw.current)));
              const score = Math.min(free, cardRig.reach) - Math.abs(step) * 0.8 - climb * 0.6 - off * 0.12;
              if (score > most) {
                most = score;
                selfieRig.yaw = yaw;
                selfieRig.pitch = climb;
              }
            }
      } else if (card && held === null && isFiniteVec3(pos)) {
        const all = landmarks(cardRig.christmas);
        const mark = all.find((l) => l.id === cardRig.want) ?? landmarkInView(target.x, target.z, from, all);
        const best = mark ? cardBearing(target.x, target.z, mark, cardRig.reach) : from;
        // the nearest bearing to it with room for the lens: walls, trees, bushes (a student in the way steps out of the picture: outOfPicture)
        _selfieHead.set(target.x, target.y + SELFIE.head, target.z);
        let most = -Infinity;
        for (const climb of CARD.climb)
          for (const step of CARD.sidestep) {
            if (bearingScore(CARD.room, step, climb, mark !== null) <= most) continue; // cannot beat it: no ray
            cardLens(_selfiePos, _selfieLook, _selfieHead, best + step, climb, cardRig.reach, cardFormat.get());
            _rayDir.subVectors(_selfiePos, _selfieHead).divideScalar(cardRig.reach);
            const free = Math.min(
              roomPast(_selfieHead, _rayDir, cardRig.reach, liveShrubs),
              wallDistance(_selfieHead, _rayDir, cardRig.reach + SELFIE.wallGap) - SELFIE.wallGap,
              clampToCanopies(_selfieHead, _rayDir, cardRig.reach, liveCanopies, true)
            );
            const score = bearingScore(free, step, climb, mark !== null);
            if (score > most) {
              most = score;
              selfieRig.yaw = best + step;
              selfieRig.pitch = climb;
            }
          }
      }
      cardRig.want = null;
    }
    wasSelfie.current = selfieMode ? snapMode.get() : null;
    selfieRig.shown = THREE.MathUtils.clamp(selfieRig.shown + ((selfieMode ? 1 : -1) * dt) / SELFIE.blend, 0, 1);
    if (!Number.isFinite(selfieRig.shown)) selfieRig.shown = 0;
    if (!selfieMode && selfieRig.shown === 0 && cardRig.group) {
      cardRig.group = null;
      cardRig.reach = CARD.reach.start;
    }
    if (selfieRig.shown > 0 && isFiniteVec3(pos)) {
      const k = selfieRig.shown * selfieRig.shown * (3 - 2 * selfieRig.shown);
      _selfieHead.set(group3 ? group3.x : target.x, target.y + SELFIE.head, group3 ? group3.z : target.z);
      selfieReachNow.current += ((card ? cardRig.reach : selfieRig.reach) - selfieReachNow.current) * (1 - Math.exp(-6 * dt));
      if (!Number.isFinite(selfieReachNow.current)) selfieReachNow.current = SELFIE.reach.arm;
      if (!Number.isFinite(selfieRig.yaw)) selfieRig.yaw = camYaw.current;
      // a wall or the leaves behind the lens: it comes in towards the face, never closer than `minReach`
      const aspect = size.width / Math.max(1, size.height);
      const format = cardFormat.get();
      const place = (reach: number) => {
        selfieRig.reachNow = reach;
        if (card) cardLens(_selfiePos, _selfieLook, _selfieHead, selfieRig.yaw, selfieRig.pitch, reach, format, _selfieQuat);
        else selfieLens(_selfiePos, _selfieLook, _selfieHead, selfieRig.yaw, selfieRig.pitch, reach, aspect, _selfieQuat);
      };
      place(selfieReachNow.current);
      _rayDir.subVectors(_selfiePos, _selfieHead);
      const len = _rayDir.length();
      if (len > 1e-3) {
        _rayDir.divideScalar(len);
        const free = Math.min(wallDistance(_selfieHead, _rayDir, len + SELFIE.wallGap) - SELFIE.wallGap, clampToCanopies(_selfieHead, _rayDir, len, liveCanopies, true));
        if (free < len) place(Math.max(card ? CARD.minReach : SELFIE.minReach, free));
      }
      selfieRig.lensOk = isFiniteVec3(_selfiePos) && Number.isFinite(_selfieQuat.w);
      if (selfieRig.lensOk && isFiniteVec3(_selfieLook)) {
        // the hero's phone arm aims by the lens where it is going (AvatarKit), not the blend on the way there
        selfieRig.lens.copy(_selfiePos);
        selfieRig.quat.copy(_selfieQuat);
        selfieRig.aspect = aspect;
        selfieRig.head.copy(_selfieHead);
        camera.position.lerp(_selfiePos, k);
        camera.quaternion.slerp(_selfieQuat, k);
        bobApplied.current.multiplyScalar(1 - k);
        const lens = camera as THREE.PerspectiveCamera;
        if (lens.isPerspectiveCamera) {
          lens.fov += ((card ? guideFov(size.width, size.height, format) : selfieFov(aspect)) - lens.fov) * k;
          lens.near = k > 0.5 ? 0.06 : lens.near;
          lens.updateProjectionMatrix();
        }
        // the body stays solid this close: it is the picture
        bodyFade.current += (1 - bodyFade.current) * k;
      }
    } else selfieRig.lensOk = false;
    shot.apply(camera as THREE.PerspectiveCamera, dt);
    if (shot.showsPlayer) bodyFade.current = bodyFadeAt(Math.hypot(camera.position.x - target.x, camera.position.y - target.y - 0.45, camera.position.z - target.z), 0);
    else if (shot.amount > 0) bodyFade.current = shot.amount > 0.5 ? -1 : Math.min(bodyFade.current, 1 - shot.amount * 2);
    }
    // The trailer's cameras (`?cine=1`) film a player who runs: steer in the frame of the lens that is on screen, so the run keeps its heading
    // whichever way the shot looks. In the game a shot holds the player still, and the rig's own frame stays as it was
    if (CINE && cameraShot.current && shot.amount > 0.999) {
      camera.getWorldDirection(_lookDir);
      if (!isFiniteVec3(_lookDir)) _lookDir.set(0, 0, -1);
    }

    // Steering goes by heading; the controller wants them in the visible camera's frame
    moveInCameraFrame(_move, moveX, moveY, camYaw.current, _lookDir, !combat && cameraMode === 'front');
    if (riding) {
      // the bike's own way, for the controller's turn of the body (the velocity is the bike's, set above)
      const h = bikeLive.drive.heading;
      const len = Math.hypot(_lookDir.x, _lookDir.z);
      const [fx, fz] = len > 1e-4 ? [_lookDir.x / len, _lookDir.z / len] : [0, -1];
      const [hx, hz] = bikeLive.drive.speed > 0.05 ? [Math.sin(h), Math.cos(h)] : [0, 0];
      _move.x = hx * -fz + hz * fx;
      _move.y = hx * fx + hz * fz;
    }
    // Others are solid: the walk bends round whoever is in the way (on the ground, along the camera the controller steers by)
    if (solid && !squeeze.current.on && push > 0.2) {
      camera.getWorldDirection(_camAhead);
      const fl = Math.hypot(_camAhead.x, _camAhead.z);
      if (fl > 1e-3) {
        const fx = _camAhead.x / fl;
        const fz = _camAhead.z / fl;
        // the controller's right is ahead x up: (-fz, 0, fx)
        const wx = fx * _move.y - fz * _move.x;
        const wz = fz * _move.y + fx * _move.x;
        steerAround(pos.x, soles, pos.z, wx, wz, others, SPACE_TIE, _steer);
        if (_steer.x !== wx || _steer.z !== wz) {
          _move.x = -fz * _steer.x + fx * _steer.z;
          _move.y = fx * _steer.x + fz * _steer.z;
        }
      }
    }
    // in a match a sprint goes forward only: strafing and backing up stay at the walk, the aim steady
    const sprintAllowed = !combat || moveY > 0.5;
    ecctrlRef.current?.setMovement({
      joystick: _move,
      run: !riding && !pillionLive.on && !sleighLive.on && !league.crouch && !selfieMode && sprintAllowed && (thumbStick.run || runsByKey(Boolean(keys.run))),
      jump: !riding && !pillionLive.on && !sleighLive.on && !league.frozen && !league.crouch && !selfieMode && (mobileControlState.jump || Boolean(keys.jump)),
    });
    // Off the ground on a jump: a run's speed is cut back to a hop's (jumpKeep), the same distance at any frame rate. Walking off a step
    // (going down, not up) keeps its speed
    const grounded = characterStatus.isOnGround !== false;
    if (h.grounded && !grounded && characterStatus.linvel.y > 1 && (mobileControlState.jump || Boolean(keys.jump))) {
      const { x: vx, z: vz } = characterStatus.linvel;
      const speed = Math.hypot(vx, vz);
      if (speed > 1e-3) {
        const k = (jumpKeep(speed) * jumpTune.stretch) / speed - 1;
        ecctrlRef.current?.addLinVel(_hopTrim.set(vx * k, 0, vz * k));
      }
    }
    h.grounded = grounded;

    // Standing still in front view, turn to the camera; from the eyes, the body follows the gaze
    const model = ecctrlRef.current?.model;
    // Ground League: the body always faces the aim, walking, strafing or backing up (not while kneeling)
    if (model && titleStage.on) {
      // the title screen: facing the lens at the gate; afterwards back to the campus, as on arrival
      model.quaternion.setFromAxisAngle(_up, TITLE_POSE.yaw);
      wasTitle.current = true;
    } else if (model && wasTitle.current) {
      wasTitle.current = false;
      model.quaternion.setFromAxisAngle(_up, camYaw.current + Math.PI);
    } else if (model && lookStage.on && !combat && !s.seat) {
      // the look editor: round to the lens
      model.quaternion.slerp(_turn.setFromAxisAngle(_up, lookStage.yaw), 1 - Math.exp(-9 * dt));
    } else if (model && combat) {
      if (!leagueBody.down) model.quaternion.setFromAxisAngle(_up, camYaw.current + Math.PI);
    } else if (model && pillionLive.on && !s.seat) {
      // on a back seat: side-saddle, facing the bike's left (eased while hopping on), also through a selfie (the lens comes round instead)
      model.quaternion.slerp(_turn.setFromAxisAngle(_up, pillionLive.seat.yaw), backSeat.current.t < 1 ? 1 - Math.exp(-12 * dt) : 1);
    } else if (model && sleighLive.on && !s.seat) {
      // on the sleigh: facing ahead, leaning and pitching with it (eased while climbing in), also through a selfie
      _sleighTilt.set(-_sleighPose.pitch, sleighLive.place.yaw, -_sleighPose.bank, 'YXZ');
      model.quaternion.slerp(_turn.setFromEuler(_sleighTilt), onSleigh.current.t < 1 ? 1 - Math.exp(-12 * dt) : 1);
    } else if (model && riding && !s.seat) {
      // on a cycle the body faces the way the bike does (eased while it hops on)
      model.quaternion.slerp(_turn.setFromAxisAngle(_up, bikeLive.drive.heading), rideGlide.current ? 1 - Math.exp(-12 * dt) : 1);
    } else if (model && !s.seat && !combat && selfieRig.shown > 0 && selfieMode && !cardRig.group) {
      // Selfie Mode: face the lens, which is over the left hand
      model.quaternion.slerp(_turn.setFromAxisAngle(_up, selfieFacing(selfieRig.yaw, snapMode.get() === 'card' ? CARD.side : SELFIE.side)), 1 - Math.exp(-10 * dt));
    } else if (model && !s.seat && !combat && greetMove.on) {
      // a move together: turned to the partner (or to the host's lens)
      model.quaternion.slerp(_turn.setFromAxisAngle(_up, greetMove.yaw), 1 - Math.exp(-10 * dt));
    } else if (model && !s.seat && (cameraMode === 'front' || cameraMode === 'first') && push < 0.05) {
      // by quaternion: the controller's own turns come back as flipped Euler angles past 90 degrees
      model.quaternion.slerp(_turn.setFromAxisAngle(_up, camYaw.current + Math.PI), 1 - Math.exp(-8 * dt));
    }

    // Subtle walk/run leg & arm stride animation state
    const status = characterStatus.animationStatus;
    isMovingRef.current = !s.seat && !riding && !pillionLive.on && !sleighLive.on && (status === 'WALK' || status === 'RUN');
    isRunningRef.current = status === 'RUN';

    // Throttled UI state sync (~10 Hz) for HUD district, compass, and nearest NPC
    uiTickAccum.current += dt;
    if (uiTickAccum.current >= 0.1) {
      uiTickAccum.current = 0;

      const headingDeg = ((THREE.MathUtils.radToDeg(camYaw.current) % 360) + 360) % 360;
      onPlayerMove?.(pos.x, pos.y, pos.z, headingDeg);

      let nearest: CampusNPC | null = null;
      let nearestDist = 4.6;
      for (const item of liveNpcPositionsRef.current) {
        if (item.npc.opens) continue;
        const d = Math.hypot(item.x - pos.x, item.z - pos.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = item.npc;
        }
      }
      const nextId = nearest?.id ?? null;
      if (nextId !== lastNearestId.current) {
        lastNearestId.current = nextId;
        onNearestNpcChange(nearest);
      }
    }
  });

  if (!hasColliders) return null;

  return (
    <KeyboardControls map={NO_KEYS}>
    <BVHEcctrl
      ref={ecctrlRef}
      position={startPosition.current}
      paused={!spawned || held}
      delay={0.1}
      colliderCapsuleArgs={[PLAYER_MOTION.radius, 0.65, 4, 8]}
      floatHeight={0.18}
      maxWalkSpeed={PLAYER_MOTION.walk * speedBoost * pace * league.walk}
      maxRunSpeed={PLAYER_MOTION.run * speedBoost * league.run}
      jumpVel={jumpTune.vel * jumpBoost}
      acceleration={riding ? 0.001 : undefined}
      deceleration={riding ? 0.001 : undefined}
      gravity={JUMP.gravity}
      fallGravityFactor={JUMP.fall}
      airDragFactor={JUMP.airSteer}
      turnSpeed={14}
    >
      <StudentAvatar
        accentColor={accentColor}
        style={avatarStyle}
        lanyard={lanyard}
        isMovingRef={isMovingRef}
        isRunningRef={isRunningRef}
        paceRef={paceRef}
        fadeRef={bodyFade}
        sitRef={sitAmount}
      />
    </BVHEcctrl>
    </KeyboardControls>
  );
};
