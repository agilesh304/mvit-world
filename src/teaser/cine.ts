import * as THREE from 'three';
import { cameraShot } from '../core/controller/cameraShot';
import { livePlayer } from '../core/controller/livePlayer';
import { stoneGame } from '../core/activities/oruKal/live';
import { classKnock } from '../core/classroom/classroomState';
import { liveBody } from '../core/presence/flair';
import { rideHud, rideLive } from '../core/ride/rideLive';

/**
 * `?cine=1`: the trailer recorder's hold on the app (`scripts/trailer.mjs`). The resolution stays put (no AdaptiveResolution: a stepped clock
 * would read as a slow machine), and `window.__cine` lets the recorder place the camera every frame through `cameraShot` (a cut, so the
 * player's own camera never glides in between), move the hour of the day (a timelapse) and fire staging cues at an exact frame.
 * Nothing else in the game changes.
 */
export const CINE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cine') === '1';

/** What App hands the recorder: the hour setter (rebuilds the palette) and named staging cues (`?cue=1` shots fire them by time) */
export const cineStage: {
  hour: ((h: number) => void) | null;
  cues: Record<string, () => void>;
  gl: THREE.WebGLRenderer | null;
  camera: THREE.Camera | null;
  /** Last Bench Dodge as it stands this frame (DodgeLayer), and `caught`: the bot sits still from here on, so the next piece finds it */
  dodge: CineDodge | null;
  caught: boolean;
  /** seconds to the New Year's midnight on this page's clock, negative after it (App) */
  midnight: (() => number) | null;
} = {
  hour: null,
  cues: {},
  gl: null,
  camera: null,
  dodge: null,
  caught: false,
  midnight: null,
};
/** The run's clock, score and phase, the head's place, and the pieces on their way: what, where now (null before it leaves the hand), when it lands */
export interface CineDodge {
  time: number;
  score: number;
  phase: string;
  head: [number, number, number];
  /** where each lecturer stands along the board (world x) */
  sirs: number[];
  throws: Array<{ id: number; kind: string; lane: string; release: number; impact: number; state: string; at: [number, number, number] | null }>;
}

/** The game's exposure (App's Canvas), what `__cine.exposure` returns to */
export const BASE_EXPOSURE = 1.05;

type Vec = readonly [number, number, number];
export interface CineHooks {
  /** looks from `from` at `at` with this vertical field of view; `player` keeps the player's body in the picture */
  cam(from: Vec, at: Vec, fov: number, player?: boolean): void;
  /** gives the camera back to the game */
  release(): void;
  /** the middle of the player's body this frame */
  player(): [number, number, number];
  /** the campus's hour of the day, IST (a fraction: 17.5 is 17:30) */
  hour(h: number): void;
  /** fires a staging cue App registered (`chase`), true if there was one */
  cue(name: string): boolean;
  /** the lens's exposure (tone mapping), `BASE_EXPOSURE` is the game's: above it the picture burns towards white, as a camera out of shade */
  exposure(x: number): void;
  /**
   * For a film's map in the corner: the player's x and z, the way the camera looks across the ground (x, z), the body's yaw; and 1 while
   * Last Bench Dodge's knockout has the screen (the film slows down there)
   */
  view(): [number, number, number, number, number, number];
  /** the way home's stone (Oru Kal): its place and its speed */
  stone(): [number, number, number, number];
  /** Last Bench Dodge this frame, null outside a run */
  dodge(): CineDodge | null;
  /** seconds to the New Year's midnight on this page's clock (`&nycountdown=`), negative after it */
  midnight(): number;
  /** the Campus Ride: the vehicle's x, z and yaw, its speed in km/h, and 1 while a ride is on the road */
  ride(): [number, number, number, number, number];
}

const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

export function installCine(): void {
  if (!CINE) return;
  const hooks: CineHooks = {
    cam(from, at, fov, player) {
      const position = new THREE.Vector3(...from);
      if (![...from, ...at, fov].every(Number.isFinite)) return;
      _m.lookAt(position, new THREE.Vector3(...at), _up);
      const quaternion = new THREE.Quaternion().setFromRotationMatrix(_m);
      cameraShot.current = { position, quaternion, fov, showsPlayer: !!player, cut: true, snap: true };
      cameraShot.film = cameraShot.current;
    },
    release() {
      cameraShot.film = null;
      cameraShot.current = null;
    },
    player: () => [livePlayer.x, livePlayer.y, livePlayer.z],
    hour(h) {
      if (Number.isFinite(h)) cineStage.hour?.(h);
    },
    cue(name) {
      const f = cineStage.cues[name];
      f?.();
      return !!f;
    },
    exposure(x) {
      if (cineStage.gl && Number.isFinite(x)) cineStage.gl.toneMappingExposure = x;
    },
    view() {
      const d = new THREE.Vector3(0, 0, -1);
      cineStage.camera?.getWorldDirection(d);
      const r = (n: number) => Math.round(n * 1000) / 1000;
      return [r(livePlayer.x), r(livePlayer.z), r(d.x), r(d.z), r(liveBody.yaw), classKnock.get() ? 1 : 0];
    },
    stone() {
      const s = stoneGame.stone;
      return [s.x, s.y, s.z, Math.hypot(s.vx, s.vz)];
    },
    dodge: () => cineStage.dodge,
    midnight: () => cineStage.midnight?.() ?? NaN,
    ride: () => [rideLive.x, rideLive.z, rideLive.yaw, rideHud.get().speed, rideLive.on && rideHud.get().stage === 'ride' ? 1 : 0],
  };
  cineStage.cues.caught = () => {
    cineStage.caught = true;
  };
  (window as unknown as { __cine?: CineHooks }).__cine = hooks;
}

/** 17.5 -> "17:30:00", the form `?time=` and `parseTimeParam` read */
export function clockText(h: number): string {
  const s = Math.round((((h % 24) + 24) % 24) * 3600);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
