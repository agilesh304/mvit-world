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

import type { CamMove, Key } from '../teaser/edit.ts';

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
  /**
   * a camera move, as `teaser/edit.ts` (`camPose`): a path, an orbit or a track riding with the player. The same vertical field of view in
   * both formats, so 9:16 is a centre crop of the same lens, unless `portFov` widens it
   */
  cam: CamMove;
  /** 9:16's field of view as a share of 16:9's (orbit and track moves; a path has `portKeys`) */
  portFov?: number;
  /** keys pressed, as the teaser's (shot seconds; negative: in the warm-up). Without `to` a tap */
  keys?: Key[];
  /** seconds stepped on the first pose before the first frame (default 1): a key pressed before the picture starts */
  warm?: number;
  /** 9:16's own first keys of a path, in place of the first of `cam.keys` (a narrower frame needs its own start), the rest shared */
  portKeys?: { pos: V3; look: V3; fov: number }[];
  /**
   * the hour: held at the first until `from`, eased to the second by `to` (shot seconds). `ease` 'out' runs fast first and slows to the end
   * (default: half linear, half smoothstep)
   */
  hours?: { at: [number, number]; from: number; to: number; ease?: 'out' };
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
        { pos: [0, 17.5, 21.5], look: [0, 5.6, -14], fov: 46 },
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
    // THE SUNDIAL: the Buddha's shadow from the side, low on the east lawn, square to where it points in the late afternoon (the sun
    // stays on the gate side and sets to the west, so the shadow swings out to the back-right). The flat midday runs by fast (ease
    // 'out') and it ends at 17:20, before the main block's shadow swallows the statue
    id: 'sundial',
    len: 6,
    q: 'id=1&at=-12,4,1.57&time=14:15',
    cam: {
      kind: 'path',
      ease: 'inout',
      keys: [
        { pos: [11.5, 5.6, 1.0], look: [0.7, 0.8, -4.2], fov: 44 },
        { pos: [10.0, 4.8, 3.6], look: [0.7, 0.7, -4.2], fov: 44 },
      ],
    },
    portKeys: [
      { pos: [12.5, 6.4, 2.0], look: [-0.1, 1.0, -3.6], fov: 60 },
      { pos: [11.0, 5.6, 4.6], look: [-0.1, 0.9, -3.6], fov: 60 },
    ],
    hours: { at: [14.25, 17 + 20 / 60], from: 0.2, to: 5.8, ease: 'out' },
  },
  {
    // CENTRAL PARK, warm: the afternoon sun low behind the camera on the gate side, gold on the statue and the lawns; a slow arc round it
    id: 'park',
    len: 6,
    q: 'id=1&at=-14,30,0&time=16:40',
    // inside the ring of trees (an orbit at 12 went through one) and over the shrubs
    cam: { kind: 'orbit', center: [6.6, 1.2, 45], radius: [10.5, 9.5], height: [5.8, 4.6], angle: [-0.62, 0.05], lookY: [0.4, 0.8], fov: 46 },
    portFov: 1.3,
    hours: { at: [16 + 40 / 60, 17], from: 0, to: 6 },
  },
  {
    // THE CANTEEN AND BISCUIT: the Small Canteen near golden hour, the dog lying at home in front of it; a slow push in at its eye level,
    // the hero comes out of the stall with a samosa (`hold=`, yaw pi faces +z) and Biscuit gets up and sits for it, very politely: over its
    // shoulder, the hero and the lit counter beyond. A warm-up of 2.5 s lets it walk over and sit before the picture starts
    id: 'canteen',
    len: 5,
    q: 'id=1&hold=samosa&at=4.6,-67.8,3.14&time=17:50',
    warm: 2.5,
    cam: {
      kind: 'path',
      ease: 'inout',
      player: true,
      keys: [
        { pos: [5.9, 0.6, -63.6], look: [4.5, 0.85, -69.5], fov: 42 },
        { pos: [5.6, 0.5, -64.1], look: [4.5, 0.9, -69.5], fov: 42 },
      ],
    },
    portKeys: [{ pos: [5.5, 0.7, -63.2], look: [4.6, 0.85, -69.5], fov: 60 }, { pos: [5.3, 0.6, -63.7], look: [4.6, 0.9, -69.5], fov: 60 }],
  },
  {
    // ORU KAL on the palm avenue at golden hour: the hero walks up to the stone on its chalk cross and kicks it home, the camera riding
    // alongside from the road's south edge (the palms behind). Films hide the yellow ring and the chevron
    id: 'orukal',
    // one clean kick, then the hero stops and watches it run on (walking on, a walker outran the stone and kicked air at 5 s)
    len: 3.2,
    q: 'id=1&at=-18.6,-61.4,-1.5708&time=17:05', // yaw -pi/2 faces +x, down the avenue
    warm: 0.4,
    keys: [
      { code: 'KeyW', from: -0.2, to: 1.0 },
      { code: 'KeyK', from: 0.35 },
    ],
    // low behind the chalk cross looking down the avenue, a long lens: the hero walks in, kicks, and the stone rolls on ahead (a runner's
    // kick sent it out of sight and the runner after it)
    cam: {
      kind: 'path',
      ease: 'out',
      player: true,
      keys: [
        { pos: [-21.0, 0.5, -62.5], look: [-13.5, 0.4, -61.3], fov: 32 },
        { pos: [-20.4, 0.45, -62.4], look: [-12.5, 0.35, -61.3], fov: 30 },
      ],
    },
    portKeys: [{ pos: [-21.6, 0.7, -62.3], look: [-13.5, 0.6, -61.3], fov: 50 }, { pos: [-21.0, 0.65, -62.2], look: [-12.5, 0.55, -61.3], fov: 48 }],
  },
  {
    // NIGHTFALL: the drone's own frame (the pull-back's last), held and creeping in, while the sky goes from peach to blue hour and the
    // wings' windows wake one by one
    id: 'nightfall',
    len: 7,
    q: 'id=1&at=0,-4,3.14&time=18:10',
    cam: {
      kind: 'path',
      ease: 'linear',
      keys: [
        { pos: [0, 17.5, 21.5], look: [0, 5.6, -14], fov: 46 },
        { pos: [0, 16.6, 18.5], look: [0, 5.8, -14], fov: 46 },
      ],
    },
    portKeys: [{ pos: [0, 15.5, 16.5], look: [0, 6.2, -14], fov: 62 }, { pos: [0, 15, 14], look: [0, 6.4, -14], fov: 62 }],
    hours: { at: [18 + 10 / 60, 19 + 50 / 60], from: 0.3, to: 6.7 },
  },
  {
    // APJ SPACE IN DECEMBER, night: the hero rings the bell by the Starlight Tree and the lights ripple out; the camera rises from low
    // by the hero to the whole tree
    id: 'christmas',
    len: 6,
    q: 'id=1&season=christmas&at=32.21,-9.08,-1.577&time=20:20',
    keys: [{ code: 'KeyE', from: 0.4 }],
    cam: {
      kind: 'path',
      ease: 'inout',
      player: true,
      keys: [
        { pos: [28.4, 1.3, -11.6], look: [33.8, 3.0, -6.9], fov: 47 },
        { pos: [26.6, 3.6, -14.2], look: [34.3, 3.8, -7.4], fov: 46 },
      ],
    },
    portKeys: [{ pos: [27.6, 1.5, -12.6], look: [33.8, 2.8, -6.9], fov: 60 }, { pos: [26.6, 3.4, -14.2], look: [34.3, 3.8, -7.4], fov: 62 }],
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
  const k = clamp01((t - from) / (to - from));
  return at[0] + (at[1] - at[0]) * (shot.hours.ease === 'out' ? k * (2 - k) : hourEase(k));
}

/** The lens's exposure at shot time `t` */
export function reelExposure(shot: ReelShot, t: number): number {
  if (!shot.burn) return BASE_EXPOSURE;
  const { start, tau, hold, settle } = shot.burn;
  const base = hold + (BASE_EXPOSURE - hold) * smooth((t - settle[0]) / (settle[1] - settle[0]));
  return base + (start - hold) * Math.exp(-Math.max(0, t) / tau);
}

/** The shot's camera keys for a format */
export function reelKeys(shot: ReelShot, fmt: Fmt): CamMove {
  const cam = shot.cam;
  if (fmt !== 'port') return cam;
  if (cam.kind === 'path') return shot.portKeys ? { ...cam, keys: [...shot.portKeys, ...cam.keys.slice(shot.portKeys.length)] } : cam;
  return shot.portFov ? { ...cam, fov: Math.min(80, cam.fov * shot.portFov) } : cam;
}

/** "11:30 IST" for an hour */
export function istLabel(h: number): string {
  const m = Math.round(h * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} IST`;
}

/**
 * THE EDIT, in each format: pieces of the shots (seconds of their own time, `in` to `out`), joined by a cut or a dissolve (`into`, seconds),
 * then the end card. The flare piece is the real clip plus the pull-back, its `out` counted in the game's seconds.
 *
 * Its logic: day to night in one pass. The flare cut opens (the real campus becomes ours, 11:30 to 17:40 on the clock); a golden-hour
 * montage with no clock (the clock would run back: the sundial, the park, Oru Kal, Biscuit), matched on the Buddha from the flare's last
 * frame into the sundial; then the callback: Nightfall is the flare's own last frame again, half an hour later, dissolving in as the clock
 * comes back at 18:10 and runs to 19:50; APJ Space at 20:20 closes the night; the card. Cuts fall on a 100 bpm grid (`BEAT`) counted from
 * the flash, so music laid under can lock to it (`tmp_reel/reel-beats-*.txt` lists them). 9:16 runs tighter (about 35 s, a Reel's
 * length) than 16:9 (about 43 s).
 */
export interface EditPiece {
  shot: string;
  in: number;
  out: number;
  /** a dissolve into this piece, seconds (a beat); 0 or absent: a cut */
  into?: number;
  /** the IST clock over it: the shot's own hours, or a fixed time */
  clock?: true | number;
}
export interface Edit {
  pieces: EditPiece[];
  /** the end card, seconds, and the dissolve into it */
  card: number;
  cardInto: number;
}
/** 100 bpm */
export const BEAT = 0.6;
export const EDIT: Record<Fmt, Edit> = {
  land: {
    pieces: [
      { shot: 'pullback', in: 0, out: 13 * BEAT, clock: true },
      { shot: 'sundial', in: 2.1, out: 2.1 + 6 * BEAT },
      { shot: 'park', in: 0.6, out: 0.6 + 7 * BEAT },
      { shot: 'orukal', in: 0.05, out: 0.05 + 5 * BEAT },
      { shot: 'canteen', in: 0.8, out: 0.8 + 6 * BEAT },
      { shot: 'nightfall', in: 0.2, out: 0.2 + 11 * BEAT, into: BEAT, clock: true },
      { shot: 'christmas', in: 0.2, out: 0.2 + 9 * BEAT, clock: 20 + 20 / 60 },
    ],
    card: 6 * BEAT,
    cardInto: BEAT,
  },
  port: {
    pieces: [
      { shot: 'pullback', in: 0, out: 12 * BEAT, clock: true },
      { shot: 'sundial', in: 2.4, out: 2.4 + 5 * BEAT },
      { shot: 'park', in: 1.2, out: 1.2 + 5 * BEAT },
      { shot: 'orukal', in: 0.05, out: 0.05 + 4 * BEAT },
      { shot: 'canteen', in: 1.0, out: 1.0 + 5 * BEAT },
      { shot: 'nightfall', in: 0.6, out: 0.6 + 10 * BEAT, into: BEAT, clock: true },
      { shot: 'christmas', in: 0.6, out: 0.6 + 7 * BEAT, clock: 20 + 20 / 60 },
    ],
    card: 5 * BEAT,
    cardInto: BEAT,
  },
};

/** The end card's words */
export const CARD = { title: 'MVIT World', url: 'mvit-world.pages.dev' };
