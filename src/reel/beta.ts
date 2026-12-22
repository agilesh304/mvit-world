import * as THREE from 'three';
import type { BetaReel } from './flag';

/**
 * THE BETA REELS: two 9:16 promos filmed on the real campus, `?reel=santa` ("Santa Ride") and `?reel=xmas` ("Merry Christmas").
 * This file is their data: Santa's way through the campus and every shot's camera as a pure function of its own time, so a frame is the
 * same picture however slowly it is rendered. Loaded only with the flag, in the layer's own chunk.
 *
 * - `reel/flag.ts`: Preview deploys and local copies only, never mvit-world.pages.dev; the staging of each shot (place, hour).
 * - `reel/boot.ts` lays that staging into the address before the app loads; `reel/BetaReelLayer.tsx` draws.
 * - `scripts/reels/` records it (one page a shot, the clock stepped) and finishes the film on a Colab GPU.
 */
export type { BetaReel };

export type V3 = readonly [number, number, number];
export interface Lens {
  pos: V3;
  look: V3;
  /** vertical, degrees */
  fov: number;
  /** roll, radians (a chase leans into the turn) */
  roll?: number;
  /** where the lens is focused; default `look` */
  focus?: V3;
}

export interface BetaShot {
  id: string;
  /** seconds on screen at the plain timing. The recorder keeps `HANDLE` more, so a cut can move onto a beat */
  len: number;
  /** Santa's clock at the shot's first frame (seconds along the ride), or null when he is not in it */
  ride: number | null;
  /** how many seconds of the ride have gone by at `t`, where the film slows him down; default `t` itself */
  clock?(t: number): number;
  /** PT Sir after him: how far behind at the start, and how much he loses each second of the ride */
  chase?: { gap: number; loses: number };
  /** the lens's exposure (the game's is 1.05) */
  exposure: number;
  lens(t: number): Lens;
}

/** Seconds recorded past the end of every shot, for the beat-synced cut */
export const HANDLE = 0.5;

// ---- Santa's way: up the gate road, through the Main Gate, round the Buddha, past the red tower, along the terrace to the Christmas tree

export const RIDE_SPEED = 8.2;
const RIDE: ReadonlyArray<readonly [number, number]> = [
  [-31.0, 36.3], [-25.0, 33.6], [-17.5, 28.0], [-10.2, 22.2], [-3.4, 17.6], [-0.1, 12.4], [-1.4, 8.2], [-5.4, 4.7],
  [-7.4, -0.6], [-5.6, -6.0], [-0.8, -9.0], [5.2, -9.2], [10.5, -10.1], [15.0, -11.8], [20.0, -12.3], [25.5, -12.35], [29.6, -11.2],
];
const curve = new THREE.CatmullRomCurve3(RIDE.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
curve.arcLengthDivisions = 800;
export const RIDE_LENGTH = curve.getLength();
export const RIDE_SECONDS = RIDE_LENGTH / RIDE_SPEED;

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const at = (s: number, out: THREE.Vector3): THREE.Vector3 => curve.getPointAt(Math.max(0, Math.min(1, s / RIDE_LENGTH)), out);
/** The way he faces `s` units along, from the points a wheelbase either side (no kinks where the curve's pieces meet) */
const headingAt = (s: number): number => {
  const a = Math.max(0, Math.min(RIDE_LENGTH - 0.02, s - 0.9));
  at(a, _p);
  at(Math.max(a + 0.02, Math.min(RIDE_LENGTH, s + 0.9)), _q);
  return Math.atan2(_q.x - _p.x, _q.z - _p.z);
};
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface RidePose {
  x: number;
  z: number;
  /** forward is (sin yaw, cos yaw), as everywhere on the campus */
  yaw: number;
  /** the lean into the turn, radians, positive to his left */
  lean: number;
  /** units travelled: the wheels roll by it */
  s: number;
}
/** Santa `u` seconds into the ride; `back` units further back on the same way (PT Sir) */
export function rideAt(u: number, back = 0): RidePose {
  const s = Math.max(0, Math.min(RIDE_LENGTH, u * RIDE_SPEED - back));
  const { x, z } = at(s, _p);
  const yaw = headingAt(s);
  // smoothed over four units, so he tips in before the bend as a rider does
  const turn = wrap(headingAt(s + 2.4) - headingAt(s - 1.6)) / 4;
  return { x, z, yaw, lean: Math.max(-0.42, Math.min(0.42, turn * RIDE_SPEED * RIDE_SPEED * 0.03)), s };
}

// ---- The lenses

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const ease = (k: number): number => {
  const c = clamp01(k);
  return c * c * c * (c * (c * 6 - 15) + 10);
};
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** A hand on the rig: slow and small, never a jitter (sums of sines, so any frame can be drawn on its own) */
const sway = (t: number, amount: number): V3 => [
  amount * (Math.sin(t * 2.3) * 0.6 + Math.sin(t * 5.1 + 1) * 0.25),
  amount * (Math.sin(t * 3.1 + 2) * 0.5 + Math.sin(t * 6.7) * 0.2),
  amount * Math.sin(t * 2.7 + 4) * 0.4,
];
/** A lens riding with Santa: `side` to his left, `up`, `ahead` of him, looking at a point in the same frame */
function riding(u: number, side: number, up: number, ahead: number, aim: V3, fov: number, t: number, shake = 0.03, roll = 0): Lens {
  const p = rideAt(u);
  const [f, l] = [[Math.sin(p.yaw), Math.cos(p.yaw)], [Math.cos(p.yaw), -Math.sin(p.yaw)]];
  const put = (sx: number, y: number, a: number): V3 => [p.x + l[0] * sx + f[0] * a, y, p.z + l[1] * sx + f[1] * a];
  const j = sway(t, shake);
  const c = put(side, up, ahead);
  return { pos: [c[0] + j[0], c[1] + j[1], c[2] + j[2]], look: put(...aim), fov, roll: p.lean * roll, focus: put(0, 1, 0) };
}
const bearing = (from: V3, to: V3): number => Math.atan2(to[0] - from[0], to[2] - from[2]);
/** Where a lens at `pos` looks: between `a` and `b` (k 0 to 1, by angle, so both keep their place in a narrow frame), `pitch` degrees up */
function between(pos: V3, a: V3, b: V3, k: number, pitch: number): V3 {
  const from = bearing(pos, a);
  const yaw = from + wrap(bearing(pos, b) - from) * k;
  const flat = 10 * Math.cos((pitch * Math.PI) / 180);
  return [pos[0] + Math.sin(yaw) * flat, pos[1] + 10 * Math.sin((pitch * Math.PI) / 180), pos[2] + Math.cos(yaw) * flat];
}
/** The red tower's foot, on the gate's axis */
const TOWER: V3 = [0, 0, -18.2];

/** The chase in slow motion: up to him at full speed, then a third of it with the whole tower over them (the integral of a smooth ramp) */
const SLOW = { from: 0.15, over: 0.9, fast: 1.1, slow: 0.34 };
function slowed(t: number): number {
  const k = clamp01((t - SLOW.from) / SLOW.over);
  const area = k * k * k * k * (k * (k - 3) + 2.5); // of ease() from 0 to k
  return SLOW.fast * t + (SLOW.slow - SLOW.fast) * (area * SLOW.over + Math.max(0, t - SLOW.from - SLOW.over));
}

export const BETA_SHOTS: Record<BetaReel, readonly BetaShot[]> = {
  santa: [
    {
      // THE HOOK: up the gate road straight at a lens an arm's length off the asphalt, headlight first, the park's trees behind him
      id: 'hook',
      len: 2.8,
      ride: 0.75,
      exposure: 1.2,
      lens: (t) => {
        const k = ease(t / 3.3);
        return riding(0.75 + t, mix(-1.5, -0.75, k), mix(0.62, 0.8, k), mix(5.2, 3.7, k), [0, 1.42, 0], mix(44, 42, k), t);
      },
    },
    {
      // THROUGH THE GATE: low behind the back wheel, the arch over the lens, the red tower lit at the end of the axis
      id: 'gate',
      len: 3.3,
      ride: 3.55,
      exposure: 1.16,
      lens: (t) => {
        const u = 3.55 + t;
        // falling back as he turns off round the Buddha, so he and the tower both stay in the frame
        const k = ease((t - 0.5) / 1.7);
        const c = rideAt(u - mix(0.54, 0.95, k));
        const p = rideAt(u);
        const j = sway(t, 0.03);
        const side = mix(0.5, 0.2, k);
        const pos: V3 = [c.x + Math.cos(c.yaw) * side + j[0], mix(0.75, 1.05, k) + j[1], c.z - Math.sin(c.yaw) * side + j[2]];
        return { pos, look: between(pos, [p.x, 0, p.z], TOWER, k * mix(0.5, 0.16, ease((t - 1.7) / 1)), mix(9, 15, k)), fov: mix(57, 66, k), roll: p.lean * 0.3 * (1 - k), focus: [p.x, 1, p.z] };
      },
    },
    {
      // ROUND THE BUDDHA: alongside on the outside of the bend, the statue and the lit wing running past behind him
      id: 'courtyard',
      len: 3.1,
      ride: 5.6,
      exposure: 1.18,
      lens: (t) => {
        const k = ease(t / 3.6);
        return riding(5.6 + t, 2.65, mix(1.5, 1.15, ease((t - 1.6) / 1.4)), mix(1.5, 2.9, k), [0, 1.95, 0.2], 56, t, 0.03, 0.25); // over the planters' edge, then down
      },
    },
    {
      // DODGE PT SIR: he has seen the bike. Past the foot of the red tower, slowed down with the whole of it over them
      id: 'tower',
      len: 3.2,
      ride: 7.95,
      clock: slowed,
      chase: { gap: 2.7, loses: 0.75 },
      exposure: 1.16,
      lens: (t) => {
        const p = rideAt(7.95 + slowed(t));
        const k = ease(t / 3.7);
        const j = sway(t, 0.02);
        const pos: V3 = [mix(7.4, 12.2, k) + j[0], mix(0.7, 0.9, k) + j[1], mix(-3.3, -4.4, k) + j[2]];
        return { pos, look: between(pos, [p.x - 0.8, 0, p.z], TOWER, mix(0.42, 0.28, k), mix(25, 23, k)), fov: 68, focus: [p.x, 1, p.z] };
      },
    },
    {
      // THE CARD: he is off along the terrace, his gold trail under the tower; from 1.6 s on the lens stands still, the sky left to the words
      id: 'card',
      len: 4.8,
      ride: 7.7,
      exposure: 1.12,
      lens: (t) => {
        const k = 1 - Math.pow(1 - clamp01(t / 1.6), 3);
        return { pos: [mix(-1.6, 0, k), mix(2.8, 3.4, k), mix(8.8, 10.4, k)], look: [0, mix(9.6, 13.6, k), -18.2], fov: 66, focus: [0, 8, -18] };
      },
    },
  ],
  xmas: [
    {
      // THE COURTYARD: a slow push from over the gate's roof to the lit tower and the Buddha, the evening sky left empty for the wish
      id: 'courtyard',
      len: 7.4,
      ride: null,
      exposure: 1.14,
      lens: (t) => {
        const k = clamp01(t / 7.9);
        return { pos: [mix(-3.6, -1.2, k), mix(8.0, 7.2, k), mix(18.6, 13.6, k)], look: [mix(-0.5, 0, k), mix(16.3, 17.2, k), -18.2], fov: 62, focus: [0, 6, -14] };
      },
    },
    {
      // THE TREE: a slow orbit round APJ Space, the canopy's lights running out of the frame, the red tower behind
      id: 'tree',
      len: 7.0,
      ride: null,
      exposure: 1.08,
      lens: (t) => {
        const k = clamp01(t / 7.5);
        const a = mix(0.42, 0.27, k);
        const r = mix(12.4, 11.0, k);
        return { pos: [33.8 + Math.cos(a) * r, 1.8, -6.9 + Math.sin(a) * r], look: [32.2, mix(6.9, 7.2, k), -7.8], fov: 60, focus: [33.8, 3, -6.9] };
      },
    },
  ],
};

/** The film's plain length: every shot's own, less what the wish's one dissolve overlaps */
export const DISSOLVE: Record<BetaReel, number> = { santa: 0, xmas: 0.8 };
export const reelSeconds = (reel: BetaReel): number => BETA_SHOTS[reel].reduce((n, s) => n + s.len, 0) - DISSOLVE[reel] * (BETA_SHOTS[reel].length - 1);
