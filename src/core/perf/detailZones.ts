import * as THREE from 'three';

/**
 * Viewport load balancing: one rule for everything that is drawn or animated only near the camera.
 *
 * A layer describes its thing once as a `ZoneSpec` (where it is, how big, how far it is worth drawing) and asks a `DetailZone` each frame
 * whether to draw it and whether to animate it this frame. `npm run verify` reads the same specs (`userData.zone` on a mesh), so the
 * draw-call budget it measures is the one the app runs. New props, seasonal decor and V2 vehicles plug in here instead of growing
 * their own distance checks.
 *
 * - Drawn: within `reach` of the camera, measured to the edge of the zone. In Drone view the distance to the player counts too, so what is
 *   around you stays put however high the drone flies, and `skyline` zones (landmarks, festive glow) are always drawn there: aerial
 *   pictures never pop or empty out.
 * - Animated: every frame while on screen and near; every 2nd frame on screen but far; every 8th frame when off screen or not drawn.
 *   Skipped frames are not lost: the next update gets their time (`tick`), so clocks stay true.
 */
export interface ZoneSpec {
  x: number;
  y: number;
  z: number;
  /** radius of what the zone covers: distance is measured to its edge */
  radius: number;
  /** camera distance beyond which it is not drawn: one value, or [Full detail, Fast] */
  reach: number | readonly [number, number];
  /** Drone view always draws it: skyline landmarks and festive glow */
  skyline?: boolean;
}

/** What the camera sees this frame. `DetailDirector` (CampusWorld) writes it once per frame before any layer runs */
export interface DetailView {
  camera: THREE.Vector3;
  /** the player, for Drone view */
  focus: THREE.Vector3;
  frustum: THREE.Frustum | null;
  fast: boolean;
  drone: boolean;
  frame: number;
}

export const detailView: DetailView = {
  camera: new THREE.Vector3(0, 4, 20),
  focus: new THREE.Vector3(0, 1, 15),
  frustum: null,
  fast: false,
  drone: false,
  frame: 0,
};

const _sphere = new THREE.Sphere();
const _proj = new THREE.Matrix4();

export function reachOf(spec: ZoneSpec, fast: boolean): number {
  return typeof spec.reach === 'number' ? spec.reach : spec.reach[fast ? 1 : 0];
}

/** Distance from the view to the edge of the zone (Drone view: the nearer of camera and player) */
export function zoneDistance(spec: ZoneSpec, view: Pick<DetailView, 'camera' | 'focus' | 'drone'>): number {
  const d = Math.hypot(spec.x - view.camera.x, spec.y - view.camera.y, spec.z - view.camera.z);
  const f = view.drone ? Math.hypot(spec.x - view.focus.x, spec.y - view.focus.y, spec.z - view.focus.z) : Infinity;
  return Math.max(0, Math.min(d, f) - spec.radius);
}

/** Is it drawn from this view? Pure: verify measures with it */
export function zoneDrawn(spec: ZoneSpec, view: Pick<DetailView, 'camera' | 'focus' | 'drone' | 'fast'>): boolean {
  if (view.drone && spec.skyline) return true;
  return zoneDistance(spec, view) < reachOf(spec, view.fast);
}

export function zoneOnScreen(spec: ZoneSpec, frustum: THREE.Frustum | null): boolean {
  if (!frustum) return true;
  _sphere.center.set(spec.x, spec.y, spec.z);
  _sphere.radius = spec.radius;
  return frustum.intersectsSphere(_sphere);
}

/** Frames between updates: 1 near and on screen, 2 far on screen, 8 off screen or not drawn */
export const RHYTHM = { near: 1, far: 2, asleep: 8 } as const;
/** Time handed to one update at most, so a long sleep does not throw a rig across the lot */
const MAX_CATCH_UP = 0.25;

export class DetailZone {
  drawn = true;
  onScreen = true;
  /** within half the reach: animated every frame */
  near = true;
  private seen = -1;
  private owed = 0;
  private count: number;

  /** The spec is read every frame: a moving thing (a patrolling guard) moves its x, z */
  constructor(readonly spec: ZoneSpec) {
    // staggered by position, so sleeping layers do not all wake on the same frame
    this.count = Math.abs(Math.round(spec.x * 7 + spec.z * 13)) % RHYTHM.asleep;
  }

  /** Bring drawn / onScreen / near up to this frame (cheap, once per frame whoever asks) */
  update(view: DetailView = detailView): this {
    if (this.seen === view.frame) return this;
    this.seen = view.frame;
    this.drawn = zoneDrawn(this.spec, view);
    this.onScreen = this.drawn && zoneOnScreen(this.spec, view.frustum);
    this.near = this.drawn && zoneDistance(this.spec, view) < reachOf(this.spec, view.fast) * 0.5;
    return this;
  }

  /** Add this frame's time; returns the time to animate by now, or 0 to skip the work this frame */
  tick(delta: number, view: DetailView = detailView): number {
    this.update(view);
    this.owed = Math.min(this.owed + delta, MAX_CATCH_UP);
    const every = !this.onScreen ? RHYTHM.asleep : this.near ? RHYTHM.near : RHYTHM.far;
    if (++this.count < every) return 0;
    this.count = 0;
    const dt = this.owed;
    this.owed = 0;
    return dt;
  }
}

/** Called once a frame by DetailDirector, before the layers */
export function updateDetailView(camera: THREE.Camera, focus: THREE.Vector3, fast: boolean, drone: boolean): void {
  detailView.camera.copy(camera.position);
  detailView.focus.copy(focus);
  detailView.fast = fast;
  detailView.drone = drone;
  detailView.frame++;
  camera.updateMatrixWorld();
  _proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  (detailView.frustum ??= new THREE.Frustum()).setFromProjectionMatrix(_proj);
}

/** Tag a mesh with its zone, so verify counts it the way the app draws it */
export function tagZone<T extends THREE.Object3D>(object: T, spec: ZoneSpec): T {
  object.userData.zone = spec;
  return object;
}
