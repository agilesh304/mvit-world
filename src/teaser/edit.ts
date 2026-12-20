/**
 * THE CAMPUS NEVER CLOSES: the MVIT World teaser, as data. One day on campus told by the clock: a cold open on 08:59:56, the college bell,
 * a late sprint to the gate, the day's small stories (samosa, Biscuit, the bench, PT Sir), a real timelapse from 16:00 to 20:00 (the game's
 * own palette, driven by `__cine.hour`), December night at APJ Space, the floodlights clunking on over Ground League, and the clock running
 * back to 08:59:59. The game follows real Puducherry time; that is the tagline.
 *
 * `scripts/trailer.mjs` records every `SHOTS` entry from the real game (one page at a time, on a stepped clock), `Compositor.ts`
 * (`?teaser=1`) lays the clock, the words and the grade over the frames, and `score.ts` cuts the music to the same beats.
 * Plain data and erasable types only: Node reads this file as it is (type stripping).
 *
 * 30 frames a second, 120 BPM: a beat is half a second, so the clock's one-second tick falls on every other beat.
 */

export const FPS = 30;
export const BPM = 120;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

export type V3 = [number, number, number];

/** A camera move, in shot-local seconds. Without one the game's own camera films (gameplay) */
export type CamMove =
  /** eases from the first key to the last through the ones between (Catmull-Rom), `look` is the point looked at */
  | { kind: 'path'; keys: { pos: V3; look: V3; fov: number }[]; ease?: 'inout' | 'out' | 'linear'; player?: boolean }
  /** round `center`: angle 0 is +Z (the gate side), radians, positive towards +X */
  | { kind: 'orbit'; center: V3; radius: [number, number]; height: [number, number]; angle: [number, number]; lookY: [number, number]; fov: number; player?: boolean }
  /** rides with the player: `offset` from the body in the world, looking at the body raised by `lookY` (or, with `look`, at the body
   *  plus an offset that moves from the first to the second: a lens that rises away and looks on down the road) */
  | { kind: 'track'; offset: [V3, V3]; lookY: number; fov: number; look?: [V3, V3] };

export type Key = { code: string; from: number; to?: number };

export interface Shot {
  id: string;
  /** when it is on screen, in the film */
  at: number;
  len: number;
  /** the campus clock shown in the badge, and the `?time=` the shot is staged at (Ground League has its own floodlit evening) */
  clock: string;
  /** where, under the clock */
  place: string;
  /** the game's staging params (with `?autospawn&solo=1&nosound=1&cine=1&ultra=1`) */
  q: string;
  /** seconds of real time after the picture appears before the clock is held (boot, staging moves, the arena's curtain) */
  live?: number;
  /** stepped seconds before the first frame (the camera settles, a key pressed before the cut) */
  warm?: number;
  cam?: CamMove;
  /** keys, shot-local seconds (negative: during the warm-up). Without `to` it is a tap */
  keys?: Key[];
  /** staging cues App registered for `?cine=1` (`chase`), fired at shot-local seconds */
  cues?: { name: string; at: number }[];
  /** a timelapse: the campus hour moves from the first to the second over the shot */
  hours?: [number, number];
  /** the vertical picture's field of view, as a share of the landscape one (narrower screen, wider lens) */
  portraitFov?: number;
}

const hm = (clock: string): number => {
  const [h, m] = clock.split(':').map(Number);
  return h + m / 60;
};

/** A shot on the campus at `clock`: the staging params get the hour */
function campus(s: Omit<Shot, 'q'> & { q?: string }): Shot {
  return { ...s, q: [`id=1&time=${s.clock}`, s.q].filter(Boolean).join('&') };
}
/** A shot in Ground League (its palette is always the floodlit evening) */
const ARENA = 'arena=1&autostart=1&id=1';
function league(s: Omit<Shot, 'q' | 'live'> & { q?: string; live?: number }): Shot {
  return { live: 16, ...s, q: [ARENA, s.q].filter(Boolean).join('&') };
}

/** The Starlight Tree at APJ Space (33.8, -6.9): the player rings the bell 2.7 from it and walks the ring to where the star comes down */
const TREE: V3 = [33.8, 2.4, -6.9];
const XMAS = 'season=christmas';

export const SHOTS: Shot[] = [
  // 09:00, MORNING. The bell has rung; you are still on the road
  campus({
    id: 'late',
    at: 4,
    len: 2,
    clock: '09:00',
    place: 'MAIN GATE',
    q: 'at=1.4,44,0',
    warm: 0.6,
    keys: [{ code: 'KeyW', from: -0.45, to: 99 }, { code: 'ShiftLeft', from: -0.45, to: 99 }],
    // low behind the runner, the gate looming over the shoulder
    cam: { kind: 'track', offset: [[0.9, 0.7, 3.6], [0.6, 0.95, 3.0]], lookY: 1.5, fov: 50 },
    portraitFov: 1.35,
  }),
  campus({
    id: 'gate',
    at: 6,
    len: 2,
    clock: '09:01',
    place: 'MAIN GATE',
    // the crane: down at Selvam Anna's post, up over the arch, the whole campus opening behind it
    cam: { kind: 'path', ease: 'inout', keys: [
      { pos: [6.5, 1.4, 26.5], look: [0, 2.8, 12], fov: 42 },
      { pos: [3.0, 4.6, 22.5], look: [0, 5.2, 4], fov: 44 },
      { pos: [-1.0, 9.5, 19.0], look: [0, 7.5, -14], fov: 48 },
    ] },
  }),

  // 11:20, the samosa break, and Biscuit
  campus({
    id: 'canteen',
    at: 8,
    len: 2,
    clock: '11:20',
    place: 'SMALL CANTEEN',
    q: 'view=front&hold=samosa&dog=follow&at=6.4,-60.5,3.14',
    keys: [{ code: 'KeyW', from: -0.2, to: 99 }],
  }),
  campus({
    id: 'biscuit',
    at: 10,
    len: 2,
    clock: '11:22',
    place: 'SMALL CANTEEN',
    q: 'hold=samosa&dog=follow&at=6.4,-60.5,3.14',
    live: 9,
    keys: [{ code: 'KeyE', from: 0.3 }],
    // down at the dog's height, in front of the player
    // offsets are from the middle of the body: -0.45 is about knee height
    // Biscuit waits at heel at -x of the player here: the lens is on his side, so he is in the foreground
    cam: { kind: 'track', offset: [[-2.9, -0.5, 1.5], [-2.35, -0.5, 1.05]], lookY: -0.2, fov: 54 },
  }),

  // 13:40, the gang at the bench
  campus({
    id: 'wave',
    at: 12,
    len: 2,
    clock: '13:40',
    place: 'APJ SPACE',
    q: 'at=25.4,6.6,-2.2',
    cam: { kind: 'path', ease: 'out', keys: [
      { pos: [26.9, 1.45, 5.0], look: [30.2, 1.35, 8.6], fov: 36 },
      { pos: [27.5, 1.5, 5.6], look: [30.2, 1.4, 8.6], fov: 32 },
    ] },
  }),
  campus({ id: 'pens', at: 14, len: 1, clock: '13:45', place: 'PEN BENCH', q: 'play=pens', live: 10 }),

  // 15:10, conduct has fallen through the floor: PT Sir
  campus({
    id: 'chase',
    at: 16,
    len: 4,
    clock: '15:10',
    place: 'SPORTS GROUND',
    // already at a sprint (10.2) when he is staged 4 m behind, so he never closes (8.5) and falls back a little every second
    // a clear line down the pitch, north to south (x 97.5: east of the cricket strip, west of the goal post; 44 m, 4.3 s at a sprint).
    // The coach's trophy table stands in the north-west corner: a run that starts there is caught at once
    q: 'at=97.5,-135.6,0&pt=chase&cue=1&ptback=4',
    live: 8,
    warm: 0.5,
    cues: [{ name: 'chase', at: -0.15 }],
    keys: [{ code: 'KeyW', from: -0.45, to: 99 }, { code: 'ShiftLeft', from: -0.45, to: 99 }],
    // low, ahead and a little to the side, backing away as he runs (the run follows his heading, not the lens): PT Sir clears his shoulder
    cam: { kind: 'track', offset: [[1.7, -0.35, -5.2], [1.3, -0.2, -4.0]], lookY: 0.25, fov: 40 },
  }),
  campus({
    id: 'lap',
    at: 20,
    len: 2,
    clock: '15:12',
    place: 'SPORTS GROUND',
    q: 'pt=lap&dog=follow',
    live: 10,
    keys: [{ code: 'KeyW', from: -0.3, to: 99 }, { code: 'ShiftLeft', from: -0.3, to: 99 }],
  }),

  // 16:00 to 20:00 in eight seconds: the sun goes down over the blocks and the windows come on
  campus({
    id: 'lapse',
    at: 22,
    len: 8,
    clock: '16:00',
    place: 'MVIT CAMPUS',
    q: XMAS,
    hours: [16, 20],
    warm: 0.4,
    cam: { kind: 'path', ease: 'linear', keys: [
      { pos: [66, 25, 30], look: [28, 2, -6], fov: 44 },
      { pos: [46, 28, 42], look: [18, 2, -10], fov: 45 },
      { pos: [24, 31, 47], look: [8, 2, -14], fov: 46 },
    ] },
    portraitFov: 1.45,
  }),

  // 20:00, December at APJ Space
  campus({
    id: 'bell',
    at: 30,
    len: 2,
    clock: '20:00',
    place: 'APJ SPACE · DECEMBER',
    q: `${XMAS}&at=32.21,-9.08,-1.577`,
    keys: [{ code: 'KeyE', from: 0.15 }],
    cam: { kind: 'path', ease: 'out', player: true, keys: [
      { pos: [28.4, 1.3, -11.6], look: TREE, fov: 44 },
      { pos: [29.0, 1.65, -11.1], look: [33.8, 4.8, -6.9], fov: 47 },
    ] },
  }),
  campus({
    id: 'star',
    at: 32,
    len: 2,
    clock: '20:02',
    place: 'APJ SPACE · DECEMBER',
    // rings 2.7 from the tree, walks along the ring to where the star hovers 2.4 s later, jumps
    q: `${XMAS}&at=32.21,-9.08,-1.577`,
    warm: 2.2,
    keys: [{ code: 'KeyE', from: -1.2 }, { code: 'KeyW', from: 0.15, to: 0.95 }, { code: 'Space', from: 1.0, to: 1.15 }],
  }),

  // 21:00, the floodlights: Ground League
  league({
    id: 'arena',
    at: 34,
    len: 2,
    clock: '21:00',
    place: 'GROUND LEAGUE',
    cam: { kind: 'path', ease: 'inout', keys: [
      { pos: [128, 24, -178], look: [102.8, 0, -158.2], fov: 46 },
      { pos: [124, 13, -140], look: [102.8, 1, -160], fov: 48 },
    ] },
  }),
  league({ id: 'paper', at: 36, len: 1, clock: '21:04', place: 'GROUND LEAGUE', q: 'gear=paper&firing=1&at=102.8,-160.2,1.571' }),
  league({ id: 'bottle', at: 37, len: 1, clock: '21:05', place: 'GROUND LEAGUE', q: 'gear=bottle&firing=1&at=102.8,-160.2,1.571' }),
  league({
    id: 'proxy',
    at: 38,
    len: 1,
    clock: '21:07',
    place: 'GROUND LEAGUE',
    q: 'down=1',
    live: 18,
    // in front of the kneeling player, the squad coming in for the high-five
    cam: { kind: 'track', offset: [[2.4, 1.3, 2.4], [2.0, 1.15, 2.0]], lookY: 0.7, fov: 52 },
  }),
  league({
    id: 'melee',
    at: 39,
    len: 1,
    clock: '21:08',
    place: 'GROUND LEAGUE',
    // high over the centre circle, turning, while the bots play it out
    cam: { kind: 'orbit', center: [102.8, 0, -158.2], radius: [15, 13.5], height: [10, 9], angle: [2.3, 2.75], lookY: [0, 0], fov: 50 },
  }),
];

/** The film ends on the bell, as it began */
export const LENGTH = 48;

export const MARKS = {
  /** black, the clock ticking 08:59:56 to 08:59:59; the bell at the end */
  open: [0, 4],
  /** the conduct crash, on black: the drop follows */
  conduct: [15, 16],
  drop: 16,
  /** the timelapse: letterboxed, the big clock running */
  lapse: [22, 30],
  /** the floodlights clunk on, one bank a beat */
  lights: [34, 34.5, 35] as readonly number[],
  /** the clock runs from the last shot's 21:08 round to 08:59, then the title */
  spin: [40, 41],
  title: [41, 44.5],
  /** the edutainment note, the clock ticking to 09:00 again, the bell, the cut */
  close: [44.5, 48],
} as const;

/** The clock's seconds on the open and the close: [film time, the reading] */
export const TICKS: { at: number; text: string }[] = [
  { at: 0, text: '08:59:56' },
  { at: 1, text: '08:59:57' },
  { at: 2, text: '08:59:58' },
  { at: 3, text: '08:59:59' },
  { at: 4, text: '09:00:00' },
  { at: 44.5, text: '08:59:57' },
  { at: 45.5, text: '08:59:58' },
  { at: 46.5, text: '08:59:59' },
  { at: 47.5, text: '09:00:00' },
];
/** the bell rings at these film times */
export const BELLS = [4, 41, 47.5];

export type Tone = 'white' | 'gold' | 'red' | 'blue' | 'pink';
/** One line per beat of the story, typed in a word at a time on the eighths; the last word gets the sticker */
export const LINES: { a: number; b: number; text: string; tone?: Tone }[] = [
  { a: 4.25, b: 5.95, text: 'LATE. AGAIN.', tone: 'red' },
  { a: 6.25, b: 7.95, text: 'SELVAM ANNA SAW THAT.' },
  { a: 8.25, b: 9.95, text: 'SAMOSA BREAK.', tone: 'gold' },
  { a: 10.25, b: 11.95, text: 'BISCUIT WANTS A BITE.', tone: 'gold' },
  { a: 12.25, b: 13.95, text: 'THE GANG IS AT THE BENCH.' },
  { a: 14.1, b: 14.95, text: 'FLICK YOUR PEN.', tone: 'blue' },
  { a: 16.25, b: 19.95, text: 'PT SIR. RUN.', tone: 'red' },
  { a: 20.2, b: 21.95, text: 'ONE LAP. NO SHORTCUTS.' },
  { a: 27.0, b: 29.9, text: 'THEN THE LIGHTS COME ON.', tone: 'gold' },
  { a: 30.25, b: 31.95, text: 'DECEMBER AT APJ SPACE.', tone: 'gold' },
  { a: 32.25, b: 33.95, text: 'CATCH THE STAR.', tone: 'gold' },
  { a: 35.0, b: 35.98, text: 'GROUND LEAGUE. 4v4.', tone: 'blue' },
];

/** Words slammed over the league's one-second cuts */
export const SLAMS: { a: number; b: number; text: string; tone?: Tone }[] = [
  { a: 36, b: 37, text: 'PAPER.', tone: 'white' },
  { a: 37, b: 38, text: 'WATER.', tone: 'blue' },
  { a: 38, b: 39, text: 'HIGH-FIVES.', tone: 'pink' },
  { a: 39, b: 40, text: 'ZERO VIOLENCE.', tone: 'gold' },
];

export const COPY = {
  conduct: 'CAMPUS CONDUCT',
  conductLow: 'TOO LOW',
  title: 'MVIT',
  titleB: 'WORLD',
  tagline: 'THE CAMPUS NEVER CLOSES.',
  fact: 'SET TO REAL PUDUCHERRY TIME · PLAY IN YOUR BROWSER',
  url: 'mvit-world.pages.dev',
  lateAgain: "DON'T BE LATE.",
  note: [
    'MVIT World is a non-violent student fan project, made for edutainment and campus nostalgia.',
    'Paper, water and high-fives only. Not affiliated with or endorsed by any institution or brand. Everything shown was captured in the game.',
  ],
  mark: 'CAPTURED IN-GAME',
};

/** the shot on screen at film time `t`, and its frame */
export function shotAt(t: number): { shot: Shot; frame: number } | null {
  for (const s of SHOTS) if (t >= s.at && t < s.at + s.len) return { shot: s, frame: Math.floor((t - s.at) * FPS + 1e-6) };
  return null;
}

/** The campus hour at film time `t` (the timelapse runs; elsewhere the shot's clock) */
export function hourAt(t: number): number | null {
  const on = shotAt(t)?.shot;
  if (!on) return null;
  if (on.hours) {
    const k = Math.max(0, Math.min(1, (t - on.at) / on.len));
    return on.hours[0] + (on.hours[1] - on.hours[0]) * k;
  }
  return hm(on.clock) + (t - on.at) / 60; // the badge's minute may turn inside a long shot; it never does at this pace
}

/** the hour a timelapse shot shows at shot time `t` (warm-up frames hold the first) */
export function lapseHour(shot: Shot, t: number): number | null {
  if (!shot.hours) return null;
  const k = Math.max(0, Math.min(1, t / shot.len));
  return shot.hours[0] + (shot.hours[1] - shot.hours[0]) * k;
}

const ease = (k: number, kind: 'inout' | 'out' | 'linear' = 'inout'): number => {
  const x = Math.max(0, Math.min(1, k));
  if (kind === 'linear') return x;
  if (kind === 'out') return 1 - (1 - x) ** 3;
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const catmull = (p0: number, p1: number, p2: number, p3: number, k: number): number =>
  0.5 * (2 * p1 + (-p0 + p2) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (-p0 + 3 * p1 - 3 * p2 + p3) * k * k * k);
const along = (pts: V3[], k: number): V3 => {
  if (pts.length === 1) return pts[0];
  const span = k * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(span));
  const f = span - i;
  const p = (j: number) => pts[Math.max(0, Math.min(pts.length - 1, j))];
  return [0, 1, 2].map((c) => catmull(p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c], f)) as V3;
};

export interface Pose {
  from: V3;
  at: V3;
  fov: number;
  player: boolean;
}

/** Where a camera move stands at shot time `t` (clamped to the shot), `body` the player's middle for a track */
export function camPose(move: CamMove, t: number, len: number, body: V3): Pose {
  const k = Math.max(0, Math.min(1, t / len));
  if (move.kind === 'path') {
    const e = ease(k, move.ease);
    const fovs = move.keys.map((q) => q.fov);
    const fi = e * (fovs.length - 1);
    const i = Math.min(fovs.length - 2, Math.floor(fi));
    return {
      from: along(move.keys.map((q) => q.pos), e),
      at: along(move.keys.map((q) => q.look), e),
      fov: fovs.length > 1 ? lerp(fovs[i], fovs[i + 1], fi - i) : fovs[0],
      player: !!move.player,
    };
  }
  if (move.kind === 'orbit') {
    const e = ease(k, 'inout');
    const a = lerp(move.angle[0], move.angle[1], e);
    const r = lerp(move.radius[0], move.radius[1], e);
    const [cx, cy, cz] = move.center;
    return {
      from: [cx + Math.sin(a) * r, cy + lerp(move.height[0], move.height[1], e), cz + Math.cos(a) * r],
      at: [cx, cy + lerp(move.lookY[0], move.lookY[1], e), cz],
      fov: move.fov,
      player: !!move.player,
    };
  }
  const e = ease(k, 'inout');
  const off = [0, 1, 2].map((c) => lerp(move.offset[0][c], move.offset[1][c], e));
  const look = move.look ? [0, 1, 2].map((c) => lerp(move.look![0][c], move.look![1][c], e)) : [0, move.lookY, 0];
  return { from: [body[0] + off[0], body[1] + off[1], body[2] + off[2]], at: [body[0] + look[0], body[1] + look[1], body[2] + look[2]], fov: move.fov, player: true };
}
