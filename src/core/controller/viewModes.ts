import * as THREE from 'three';

/** Posts and truss legs: the player bumps into these, but they are too slim to block the camera */
export const THIN_COLLIDER = 'campus-thin';

export type CameraMode = 'third' | 'first' | 'front' | 'drone';

export interface ViewMode {
  /** where the camera stands around the player, relative to behind them */
  yawOffset: number;
  pitch: number;
  pitchRange: readonly [number, number];
  dist: number;
  distRange: readonly [number, number];
  /** vertical field of view, landscape and portrait */
  fov: readonly [number, number];
  /** height of the camera above the capsule centre when the boom is level */
  lift: number;
  /** 1 = look out of the player's eyes, 0 = look at the player */
  eyes: number;
  /** sideways shift of camera and aim to the player's right, landscape and portrait (over the shoulder) */
  shoulder: readonly [number, number];
  /** the aim sits this far ahead of the player, so the road in front gets the picture */
  ahead: number;
  /** the distance times this on a portrait screen (an upright phone, an in-app browser that never turns): the picture is narrow, so the
   *  camera stands further back to show the buildings round the player instead of their back */
  portraitPull: number;
}

export const CAMERA_MODES: readonly CameraMode[] = ['third', 'first', 'front', 'drone'];

/** Eye height above the capsule centre: 1.35 above the ground for the 1.48 tall avatar */
const EYE_LIFT = 0.525;

/**
 * Follow is a close third-person view in the manner of open-world games: camera about 2 units (2.4 m) up and 4 back, aiming at the
 * player's shoulders (1.4 m) a little ahead: a level picture with the horizon in its upper third, the whole body and a dog at heel below.
 * It never looks down steeper than about 30 degrees, and levels itself again while you walk (`ViewRig.level`).
 * On a landscape screen it looks over the right shoulder (player a little left of centre); a narrow phone stays nearly centred and
 * stands about 40% further back with a wider lens (`portraitPull`, fov 56): the hero is a little smaller, the MVIT blocks round them fit the
 * tall picture (an Instagram link opens upright and stays so). The numbers were tuned against shots on desktop and on a 360 px phone.
 */
export const VIEW_MODES: Record<CameraMode, ViewMode> = {
  // Follow looks up as far as the sky (pitch to -65 degrees: the Christmas canopy, the tower tops); the boom itself stops at a low angle
  // (BOOM_LOW) and the lens tilts up from there (skyTilt). Eyes: 80 degrees either way
  third: { yawOffset: 0, pitch: 0.14, pitchRange: [-1.13, 0.5], dist: 4.1, distRange: [2.6, 115], fov: [50, 56], lift: 0.6, eyes: 0, shoulder: [0.32, 0.1], ahead: 0.3, portraitPull: 1.38 },
  first: { yawOffset: 0, pitch: -0.03, pitchRange: [-1.4, 1.4], dist: 0, distRange: [0, 0], fov: [60, 72], lift: EYE_LIFT, eyes: 1, shoulder: [0, 0], ahead: 0, portraitPull: 1 },
  front: { yawOffset: Math.PI, pitch: 0.06, pitchRange: [-0.02, 1.2], dist: 3.8, distRange: [2.2, 9], fov: [46, 46], lift: 0.6, eyes: 0, shoulder: [0, 0], ahead: 0, portraitPull: 1 },
  drone: { yawOffset: 0, pitch: 0.95, pitchRange: [0.5, 1.35], dist: 62, distRange: [30, 115], fov: [46, 46], lift: 1.5, eyes: 0, shoulder: [0, 0], ahead: 0, portraitPull: 1 },
};

export function nextCameraMode(mode: CameraMode): CameraMode {
  return CAMERA_MODES[(CAMERA_MODES.indexOf(mode) + 1) % CAMERA_MODES.length];
}

/** A Ground League match is a shooter: only Shoulder (the `third` mode, a shooter's over-the-shoulder rig there) and Eyes */
export const LEAGUE_CAMERA_MODES: readonly CameraMode[] = ['third', 'first'];
export function nextLeagueCameraMode(mode: CameraMode): CameraMode {
  return mode === 'third' ? 'first' : 'third';
}

export function parseCameraMode(value: string | null): CameraMode {
  return CAMERA_MODES.includes(value as CameraMode) ? (value as CameraMode) : 'third';
}

/** Everything the camera needs, as plain numbers, so any two views can be blended */
export interface ViewParams {
  yawOffset: number;
  pitch: number;
  dist: number;
  lift: number;
  eyes: number;
  fov: number;
  shoulder: number;
  ahead: number;
}

const KEYS = ['yawOffset', 'pitch', 'dist', 'lift', 'eyes', 'fov', 'shoulder', 'ahead'] as const;
/** After a jump across the map the follow camera starts wide; once the player walks it settles in behind them over about this long */
const ARRIVAL_SETTLE = 1.6;
export const VIEW_BLEND_SECONDS = 0.75;
/** The follow camera levels itself while the player walks: share of the tilt taken back per second, its top speed (radians per second), and
 *  the zoom past which it stays put (a wide overview is a view somebody chose) */
const LEVEL = { rate: 1.3, max: 0.4, within: 24 } as const;

/**
 * Pitch and zoom of each mode, plus the blend between the last two.
 * `params` is always finite: a bad input falls back to the mode's defaults.
 */
export class ViewRig {
  mode: CameraMode;
  readonly params: ViewParams;
  private readonly from: ViewParams;
  private blend = 1;
  private pitch: Record<CameraMode, number>;
  private dist: Record<CameraMode, number>;
  /** the wide arrival framing is still on and has not been zoomed by hand */
  private arriving = false;

  constructor(mode: CameraMode = 'third', thirdDist = VIEW_MODES.third.dist) {
    this.mode = mode;
    this.pitch = { third: VIEW_MODES.third.pitch, first: VIEW_MODES.first.pitch, front: VIEW_MODES.front.pitch, drone: VIEW_MODES.drone.pitch };
    this.dist = { third: thirdDist, first: 0, front: VIEW_MODES.front.dist, drone: VIEW_MODES.drone.dist };
    this.arriving = thirdDist > VIEW_MODES.third.dist;
    this.params = this.goal(1.6);
    this.from = { ...this.params };
  }

  private goal(aspect: number): ViewParams {
    const m = VIEW_MODES[this.mode];
    const portrait = aspect < 1 ? 1 : 0;
    return {
      yawOffset: m.yawOffset,
      pitch: this.pitch[this.mode],
      dist: this.dist[this.mode] * (portrait ? m.portraitPull : 1),
      lift: m.lift,
      eyes: m.eyes,
      fov: m.fov[portrait],
      shoulder: m.shoulder[portrait],
      ahead: m.ahead,
    };
  }

  get settled(): boolean {
    return this.blend >= 1;
  }

  setMode(mode: CameraMode): void {
    if (mode === this.mode) return;
    Object.assign(this.from, this.params);
    this.blend = 0;
    this.mode = mode;
    // The follow camera keeps the zoom you chose; the others start from their own best framing
    if (mode !== 'third') {
      this.pitch[mode] = VIEW_MODES[mode].pitch;
      this.dist[mode] = VIEW_MODES[mode].dist;
    }
  }

  addPitch(delta: number): void {
    const [lo, hi] = VIEW_MODES[this.mode].pitchRange;
    const next = THREE.MathUtils.clamp(this.pitch[this.mode] + delta, lo, hi);
    if (Number.isFinite(next)) this.pitch[this.mode] = next;
  }

  addZoom(delta: number): void {
    const [lo, hi] = VIEW_MODES[this.mode].distRange;
    // Close framings need finer steps than the far ones
    const next = THREE.MathUtils.clamp(this.dist[this.mode] + delta * (this.mode === 'front' ? 0.25 : 1), lo, hi);
    if (Number.isFinite(next)) {
      this.dist[this.mode] = next;
      if (this.mode === 'third' && delta !== 0) this.arriving = false; // the player chose this zoom
    }
  }

  /** Arrival framing after a jump across the map: wide, so the place reads, until the player sets off (settle()) */
  resetFollow(pitch: number, dist: number): void {
    this.pitch.third = pitch;
    this.dist.third = dist;
    this.arriving = dist > VIEW_MODES.third.dist;
  }

  /** The player is walking: a wide arrival view eases in to the follow framing (pitch and distance), then stays put */
  settle(dt: number): void {
    if (!this.arriving || !(dt > 0)) return;
    const k = 1 - Math.exp((-3 * dt) / ARRIVAL_SETTLE);
    this.dist.third += (VIEW_MODES.third.dist - this.dist.third) * k;
    this.pitch.third += (VIEW_MODES.third.pitch - this.pitch.third) * k;
    if (Math.abs(this.dist.third - VIEW_MODES.third.dist) < 0.02) {
      this.dist.third = VIEW_MODES.third.dist;
      this.pitch.third = VIEW_MODES.third.pitch;
      this.arriving = false;
    }
  }

  /** Walking with no hand on the camera: a tilted follow view springs gently back to the level framing, from the floor or from the sky */
  level(dt: number): void {
    if (this.mode !== 'third' || this.arriving || !(dt > 0) || this.dist.third > LEVEL.within) return;
    const off = VIEW_MODES.third.pitch - this.pitch.third;
    this.pitch.third += THREE.MathUtils.clamp(off * (1 - Math.exp(-LEVEL.rate * dt)), -LEVEL.max * dt, LEVEL.max * dt);
  }

  /** Standing still in the follow view: ease the gaze toward `pitch` (the sky look, controller/skyLook.ts), at most `rate` radians a second */
  gaze(dt: number, pitch: number, rate: number): void {
    if (this.mode !== 'third' || this.arriving || !(dt > 0) || this.dist.third > LEVEL.within || !Number.isFinite(pitch)) return;
    const [lo, hi] = VIEW_MODES.third.pitchRange;
    const off = THREE.MathUtils.clamp(pitch, lo, hi) - this.pitch.third;
    this.pitch.third += THREE.MathUtils.clamp(off * (1 - Math.exp(-1.6 * dt)), -rate * dt, rate * dt);
  }

  update(dt: number, aspect: number): ViewParams {
    const goal = this.goal(aspect);
    if (this.blend < 1) this.blend = Math.min(1, this.blend + (Number.isFinite(dt) ? dt : 0) / VIEW_BLEND_SECONDS);
    const t = this.blend * this.blend * (3 - 2 * this.blend);
    for (const k of KEYS) {
      const v = this.blend >= 1 ? goal[k] : this.from[k] + (goal[k] - this.from[k]) * t;
      this.params[k] = Number.isFinite(v) ? v : goal[k];
    }
    return this.params;
  }
}

/** The boom never swings lower than this (a 15 degree low angle, the lens about 0.4 above the feet): looking further up tilts the lens */
export const BOOM_LOW = -0.26;

/** How far the lens tilts up past the boom's low angle, radians (0 unless the player looks up past BOOM_LOW; never in Eyes) */
export function skyTilt(p: ViewParams): number {
  const t = BOOM_LOW - p.pitch;
  return t > 0 && Number.isFinite(t) ? t * (1 - Math.min(1, Math.max(0, p.eyes))) : 0;
}

/** Camera position with nothing in the way, around a capsule centre at `target`. The shoulder offset moves it to the player's right */
export function viewPosition(out: THREE.Vector3, target: THREE.Vector3, yaw: number, p: ViewParams): THREE.Vector3 {
  const a = yaw + p.yawOffset;
  const pitch = Math.max(p.pitch, BOOM_LOW);
  const h = Math.cos(pitch) * p.dist;
  const side = Number.isFinite(p.shoulder) ? p.shoulder : 0;
  // camera forward is (-sin a, -cos a), its right (cos a, -sin a)
  return out.set(target.x + Math.sin(a) * h + Math.cos(a) * side, target.y + Math.sin(pitch) * p.dist + p.lift, target.z + Math.cos(a) * h - Math.sin(a) * side);
}

/** Shoulder height, 1.4 m (1.17 units) above the ground, measured from the capsule centre */
const SHOULDER_AIM = 0.345;

const smoothstep = (x: number, a: number, b: number) => THREE.MathUtils.smoothstep(x, a, b);

/**
 * How high above the capsule centre the camera aims, by how far back it stands (`reach`, flat). Close behind (the follow view) at the shoulders,
 * so the picture stays level with the whole body in its lower half; a wide view above the head for the buildings; pushed in close by a wall
 * more level. `wide` (0..1) also tells how much of the look-ahead to keep
 */
export function aimHeight(mode: CameraMode, dist: number, reach: number, ducked: boolean): { y: number; wide: number } {
  const wide = smoothstep(reach, 5.5, 10.5);
  if (mode === 'front') return { y: 0.3, wide };
  if (dist > 24) return { y: 1.05, wide };
  const close = THREE.MathUtils.lerp(0.75, SHOULDER_AIM, smoothstep(reach, 1.4, 3.2));
  const y = THREE.MathUtils.lerp(close, 2.75, wide);
  return { y: ducked ? Math.min(y, 1.05) : y, wide };
}

/**
 * The point the follow camera aims at: `lookY` above the capsule centre, `ahead` along the view and the same shoulder shift as the camera,
 * so the shift slides the picture sideways without turning it
 */
export function viewAim(out: THREE.Vector3, target: THREE.Vector3, yaw: number, p: ViewParams, lookY: number, ahead: number): THREE.Vector3 {
  const a = yaw + p.yawOffset;
  const side = Number.isFinite(p.shoulder) ? p.shoulder : 0;
  const fwd = Number.isFinite(ahead) ? ahead : 0;
  return out.set(target.x - Math.sin(a) * fwd + Math.cos(a) * side, target.y + lookY, target.z - Math.cos(a) * fwd - Math.sin(a) * side);
}

/** Unit vector straight out of the eyes */
export function eyeDirection(out: THREE.Vector3, yaw: number, p: ViewParams): THREE.Vector3 {
  const a = yaw + p.yawOffset;
  const c = Math.cos(p.pitch);
  return out.set(-Math.sin(a) * c, -Math.sin(p.pitch), -Math.cos(a) * c);
}

/**
 * Turn a stick or key direction (x right, y forward) into the controller's joystick, which is read in the visible
 * camera's frame. Forward always means "the way you are heading", in every view and halfway through a blend.
 * Seen from the front, left and right follow the picture instead, as in a mirror.
 */
export function moveInCameraFrame(out: { x: number; y: number }, x: number, y: number, headingYaw: number, cameraDir: THREE.Vector3, mirrored: boolean): void {
  const side = mirrored ? -x : x;
  // heading forward = (-sin, -cos), heading right = (cos, -sin)
  const wx = -Math.sin(headingYaw) * y + Math.cos(headingYaw) * side;
  const wz = -Math.cos(headingYaw) * y - Math.sin(headingYaw) * side;
  const len = Math.hypot(cameraDir.x, cameraDir.z);
  if (!(len > 1e-4) || !Number.isFinite(wx + wz)) {
    out.x = x;
    out.y = y;
    return;
  }
  const fx = cameraDir.x / len;
  const fz = cameraDir.z / len;
  out.x = wx * -fz + wz * fx;
  out.y = wx * fx + wz * fz;
}

/**
 * 1 = solid, 0 = gone, by the distance from the camera to the head. Going into the eyes the body fades early, so it is gone by the time
 * the camera gets there. Every other view starts fading only closer than MIN_CAMERA_DISTANCE (1.35): a wall or a tree that pulls the camera in
 * must never dissolve the player in a screen-door pattern
 */
export function bodyFadeAt(headGap: number, eyes: number): number {
  return eyes > 0.01 ? THREE.MathUtils.smoothstep(headGap, 0.7, 1.5) : THREE.MathUtils.smoothstep(headGap, 0.45, 1.0);
}

/** Sidesteps the front camera may try when a wall or tree is in its way. The last pair, beside the player, is for someone facing a long wall up close */
export const FRONT_SIDESTEPS = [0, 0.6, -0.6, 1.2, -1.2, 1.6, -1.6] as const;
