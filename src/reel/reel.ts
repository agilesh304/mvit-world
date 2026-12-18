/**
 * THE REEL: a showcase of the campus's best views, opening on the real campus. Plain data and erasable types only: Node reads this file as
 * it is (type stripping), like `teaser/edit.ts`, whose camera moves (`camPose`) it borrows.
 *
 * Built a piece at a time. First the flare cut: the real drone clip (`REAL.file`) backs out of the lobby, through the glass doors and out
 * from under the crimson canopy, where the camera burns to white in the daylight; the game picks up the same pull-back on the same line,
 * still burnt out, and recovers as a camera's auto-exposure would. The hour then runs from the real clip's late morning to golden hour
 * while the camera climbs over the Buddha (the sundial sweep), and a minimal clock in the corner says so.
 *
 * `scripts/reel.mjs` records the game's shots (24 frames a second, the drone clip's rate) and cuts them with the real footage.
 */

export const REEL_FPS = 24;

export type V3 = [number, number, number];
export type Fmt = 'land' | 'port';

/** The real drone clip: 1920 x 1080 at 24 fps, a 58 s pull-back from the lobby to the whole campus */
export const REAL = {
  file: 'tmp_real/1000133406.mp4',
  /** where each format starts in the clip: 16:9 has room for the lobby glide, 9:16 starts at the doors (the hook within four seconds) */
  in: { land: 3.0, port: 5.5 } as Record<Fmt, number>,
  /**
   * 9:16's crop of the clip (608 of its 1920 px), its left edge: centred at first, drifting over `drift` seconds before the cut to centre the
   * doorway (x 1037 at the cut). The real columns stand 730 px apart there, wider than the crop: the left one stays in, the right one is in
   * the white
   */
  portCrop: { from: 656, to: 733, drift: 2.5 },
  /** the camera leaves the canopy's shade and burns towards white from here... */
  burn: 9.3,
  /** ...and the cut is here, at the brightest frames (9.5 to 9.75 s measured) */
  cut: 9.7,
  /** "MVIT AERIAL VIEW" sits top right from 0:17: 16:9 must never show the clip past it (9:16's crop leaves it out) */
  watermark: 17,
};

/** One shot of the game */
export interface ReelShot {
  id: string;
  len: number;
  /** the game's staging params (with `?autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0`) */
  q: string;
  /** a path camera move, as `teaser/edit.ts` (`camPose`); the same vertical field of view in both formats, so 9:16 is a centre crop of the same lens */
  cam: { kind: 'path'; keys: { pos: V3; look: V3; fov: number }[]; ease?: 'inout' | 'out' | 'linear'; player?: boolean };
  /** 9:16's own first keys, in place of the first of `cam.keys` (a narrower frame needs its own start), the rest shared */
  portKeys?: { pos: V3; look: V3; fov: number }[];
  /** the hour: held at the first until `from`, eased to the second by `to` (shot seconds) */
  hours?: { at: [number, number]; from: number; to: number };
  /**
   * The lens burnt out at the cut, recovering as auto-exposure does: exposure `start` falls to `hold` with time constant `tau` (seconds),
   * then eases from `hold` to the game's over `settle`. A white veil over the first frames (`veil`: its share at the cut and its own time
   * constant) lifts the shadows as flare does; it is laid in the cut (`scripts/reel.mjs`), the exposure in the game
   */
  burn?: { start: number; tau: number; hold: number; settle: [number, number]; veil: [number, number] };
}

/** The game's exposure, as `teaser/cine.ts` BASE_EXPOSURE (kept here so Node needs no import) */
export const BASE_EXPOSURE = 1.05;

export const SHOTS: ReelShot[] = [
  {
    id: 'pullback',
    len: 8,
    // the player stands back in the courtyard (out of the picture: no `player` on the camera), so the sun's shadow square covers the
    // canopy, the courtyard and the gate
    q: 'id=1&at=0,-4,3.14&time=11:30',
    cam: {
      kind: 'path',
      // linear, keys a fixed time apart: the spacing sets the speed. The first leg leaves at about the drone's pace (1.5 u/s, back and up),
      // the middle legs open out over the Buddha, the last is short, so the camera settles into the frame
      ease: 'linear',
      keys: [
        // the real clip's frame at the cut, matched by onion skin (`--onion`): the canopy's band across the top, its lip a quarter down
        // and running off both sides, the columns right of centre (the drone flew a little left), a 74 degree horizontal lens
        { pos: [-0.6, 1.35, -6.2], look: [-0.6, 1.3, -16], fov: 46 },
        { pos: [-0.35, 3.0, -3.4], look: [-0.2, 3.5, -17], fov: 46 },
        // over the Buddha, the tower rising whole
        { pos: [0, 7, 3], look: [0, 7, -18], fov: 46 },
        // over the gate's arch (z 11.9, 4.7 high), tilting down onto the courtyard
        { pos: [0, 11.5, 13], look: [0, 6.5, -16], fov: 46 },
        // the drone's own frame from 0:22: the tower dead centre and whole, the Buddha and its ring in the lower third, where the sundial
        // sweep plays; the last leg is short, so the climb settles
        { pos: [0, 14.5, 20.5], look: [0, 6.2, -14], fov: 46 },
        // short of the gate (z 11.9): from 25 its pillar's top cut into the bottom-right corner
        { pos: [0, 16, 23.5], look: [0, 6, -14], fov: 46 },
      ],
    },
    // 9:16: on the axis, low over the grey porch (the ground stays the clip's grey, the courtyard's tan bricks stay out until the climb
    // looks down on them), with a wider lens at the start so both columns frame the doors, easing to the shared lens by the second key
    portKeys: [
      { pos: [0, 1.5, -6.6], look: [0, 1.6, -16], fov: 60 },
      { pos: [-0.35, 3.0, -3.4], look: [-0.2, 3.5, -17], fov: 50 },
    ],
    // the late morning holds through the cut and the climb; the hour runs once the courtyard is in view, so the Buddha's shadow sweeps the ring
    hours: { at: [11.5, 17 + 40 / 60], from: 1.8, to: 7.8 },
    // fitted to the clip: its brightness peaks at the cut and falls back over about a second (time constant about 0.45 s)
    burn: { start: 2.4, tau: 0.45, hold: 1.18, settle: [1.6, 5.0], veil: [0.92, 0.4] },
  },
  {
    // THE SUNDIAL: the same afternoon as the pull-back's (11:30 to 17:45, so it cuts in as a second angle and the clock never runs back).
    // The sun keeps to the gate side, so the Buddha's shadow lies behind it, swings from behind to back-right and stretches out across the
    // brick ring as the sun drops: seen from high at the front right, drifting round a little
    id: 'sundial',
    len: 6,
    q: 'id=1&at=0,-6,3.14&time=11:30',
    cam: {
      kind: 'path',
      ease: 'inout',
      keys: [
        { pos: [8.5, 12.5, 7.5], look: [0.4, 0.4, -3], fov: 42 },
        { pos: [4.5, 13.5, 10.5], look: [0.4, 0.4, -3], fov: 42 },
      ],
    },
    portKeys: [
      { pos: [8.5, 14, 8.5], look: [0.4, 0.4, -3.4], fov: 58 },
      { pos: [4.5, 15, 11.5], look: [0.4, 0.4, -3.4], fov: 58 },
    ],
    hours: { at: [11.5, 17.75], from: 0.3, to: 5.7 },
  },
];

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (x: number): number => {
  const k = clamp01(x);
  return k * k * (3 - 2 * k);
};

/** The clock's pace: half linear, half smoothstep, so it leaves and arrives gently without racing through the middle (`reel.mjs` mirrors it) */
export const hourEase = (x: number): number => {
  const k = clamp01(x);
  return 0.5 * k + 0.5 * k * k * (3 - 2 * k);
};

/** The campus hour at shot time `t`, or null for a shot that keeps its `?time=` */
export function reelHour(shot: ReelShot, t: number): number | null {
  if (!shot.hours) return null;
  const { at, from, to } = shot.hours;
  return at[0] + (at[1] - at[0]) * hourEase((t - from) / (to - from));
}

/** The lens's exposure at shot time `t` */
export function reelExposure(shot: ReelShot, t: number): number {
  if (!shot.burn) return BASE_EXPOSURE;
  const { start, tau, hold, settle } = shot.burn;
  const base = hold + (BASE_EXPOSURE - hold) * smooth((t - settle[0]) / (settle[1] - settle[0]));
  return base + (start - hold) * Math.exp(-Math.max(0, t) / tau);
}

/** The shot's camera keys for a format */
export function reelKeys(shot: ReelShot, fmt: Fmt): ReelShot['cam'] {
  if (fmt !== 'port' || !shot.portKeys) return shot.cam;
  return { ...shot.cam, keys: [...shot.portKeys, ...shot.cam.keys.slice(shot.portKeys.length)] };
}

/** "11:30 IST" for an hour */
export function istLabel(h: number): string {
  const m = Math.round(h * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} IST`;
}
