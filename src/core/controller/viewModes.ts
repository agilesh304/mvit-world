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
}

export const CAMERA_MODES: readonly CameraMode[] = ['third', 'first', 'front', 'drone'];

/** Eye height above the capsule centre: 1.35 above the ground for the 1.48 tall avatar */
const EYE_LIFT = 0.525;

export const VIEW_MODES: Record<CameraMode, ViewMode> = {
  third: { yawOffset: 0, pitch: 0.14, pitchRange: [0.1, 1.34], dist: 8.5, distRange: [5.2, 115], fov: [46, 46], lift: 1.5, eyes: 0 },
  first: { yawOffset: 0, pitch: -0.03, pitchRange: [-1.2, 1.25], dist: 0, distRange: [0, 0], fov: [60, 72], lift: EYE_LIFT, eyes: 1 },
  front: { yawOffset: Math.PI, pitch: 0.06, pitchRange: [-0.02, 1.2], dist: 3.8, distRange: [2.2, 9], fov: [46, 46], lift: 0.6, eyes: 0 },
  drone: { yawOffset: 0, pitch: 0.95, pitchRange: [0.5, 1.35], dist: 62, distRange: [30, 115], fov: [46, 46], lift: 1.5, eyes: 0 },
};

export function nextCameraMode(mode: CameraMode): CameraMode {
  return CAMERA_MODES[(CAMERA_MODES.indexOf(mode) + 1) % CAMERA_MODES.length];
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
}

const KEYS = ['yawOffset', 'pitch', 'dist', 'lift', 'eyes', 'fov'] as const;
export const VIEW_BLEND_SECONDS = 0.75;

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

  constructor(mode: CameraMode = 'third', thirdDist = VIEW_MODES.third.dist) {
    this.mode = mode;
    this.pitch = { third: VIEW_MODES.third.pitch, first: VIEW_MODES.first.pitch, front: VIEW_MODES.front.pitch, drone: VIEW_MODES.drone.pitch };
    this.dist = { third: thirdDist, first: 0, front: VIEW_MODES.front.dist, drone: VIEW_MODES.drone.dist };
    this.params = this.goal(1.6);
    this.from = { ...this.params };
  }

  private goal(aspect: number): ViewParams {
    const m = VIEW_MODES[this.mode];
    return { yawOffset: m.yawOffset, pitch: this.pitch[this.mode], dist: this.dist[this.mode], lift: m.lift, eyes: m.eyes, fov: aspect < 1 ? m.fov[1] : m.fov[0] };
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
    if (Number.isFinite(next)) this.dist[this.mode] = next;
  }

  /** Arrival framing after a jump across the map */
  resetFollow(pitch: number, dist: number): void {
    this.pitch.third = pitch;
    this.dist.third = dist;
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

/** Camera position with nothing in the way, around a capsule centre at `target` */
export function viewPosition(out: THREE.Vector3, target: THREE.Vector3, yaw: number, p: ViewParams): THREE.Vector3 {
  const a = yaw + p.yawOffset;
  const h = Math.cos(p.pitch) * p.dist;
  return out.set(target.x + Math.sin(a) * h, target.y + Math.sin(p.pitch) * p.dist + p.lift, target.z + Math.cos(a) * h);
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
