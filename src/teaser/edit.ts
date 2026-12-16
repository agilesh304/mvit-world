/**
 * The MVIT World launch trailer, as data: the one place that says what is on screen when. `scripts/trailer.mjs` records every `SHOTS` entry
 * from the real game (one page at a time, on a stepped clock), the compositor (`Compositor.ts`, `?teaser=1`) lays the type over the frames,
 * and `score.ts` cuts the music to the same bars. Plain data and erasable types only: Node reads this file as it is (type stripping).
 *
 * Times are seconds into the film, 30 frames a second, 128 BPM: one bar is 1.875 s and every cut lands on a beat.
 */

export const FPS = 30;
export const BPM = 128;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
/** `bar(4.5)`: the start of the fifth bar and a half */
export const bar = (n: number): number => Math.round(n * BAR * 1000) / 1000;

export type V3 = [number, number, number];

/** A camera move, in shot-local seconds. Without one the game's own camera films (gameplay) */
export type CamMove =
  /** eases from the first key to the last through the ones between (Catmull-Rom), `look` is the point looked at */
  | { kind: 'path'; keys: { pos: V3; look: V3; fov: number }[]; ease?: 'inout' | 'out' | 'linear'; player?: boolean }
  /** round `center`: angle 0 is +Z (the gate side), radians, positive towards +X */
  | { kind: 'orbit'; center: V3; radius: [number, number]; height: [number, number]; angle: [number, number]; lookY: [number, number]; fov: number; player?: boolean }
  /** rides with the player: `offset` from the body in the world, looking at the body raised by `lookY` */
  | { kind: 'track'; offset: [V3, V3]; lookY: number; fov: number; lead?: V3 };

export type Key = { code: string; from: number; to?: number };

export interface Shot {
  id: string;
  /** when it is on screen, in the film */
  at: number;
  len: number;
  /** the game's staging params (with `?autospawn&solo=1&nosound=1&cine=1&ultra=1`) */
  q: string;
  /** seconds of real time after the picture appears before the clock is held (boot, staging moves, the arena's curtain) */
  live?: number;
  /** stepped seconds before the first frame (the camera settles, a key pressed before the cut) */
  warm?: number;
  cam?: CamMove;
  /** keys, shot-local seconds (negative: during the warm-up). Without `to` it is a tap */
  keys?: Key[];
  /** Ground League: the aim, yaw and pitch, set as the clock is held */
  aim?: [number, number];
  /** the vertical picture's field of view, as a share of the landscape one (narrower screen, wider lens) */
  portraitFov?: number;
  /** the vertical picture's own params, added after `q` */
  portraitQ?: string;
  /** the picture is graded: 'warm' day, 'dusk', 'night', 'arena' */
  grade?: 'day' | 'gold' | 'dusk' | 'night' | 'arena';
}

const GATE_Q = 'id=1&time=17:50';
const ARENA = 'arena=1&autostart=1&id=1';
const XMAS = 'id=1&season=christmas&time=20:00';

/** The Starlight Tree is at (33.8, -6.9): the player rings the bell 2.7 from it and walks along the ring to where the star comes down */
const TREE: V3 = [33.8, 2.4, -6.9];

export const SHOTS: Shot[] = [
  // ACT I: the campus. Slow, wide, golden
  {
    id: 'gate',
    at: bar(2),
    len: bar(2),
    q: GATE_Q,
    grade: 'dusk',
    cam: { kind: 'path', ease: 'inout', keys: [
      { pos: [7.5, 1.3, 27.5], look: [0, 3.2, 11], fov: 40 },
      { pos: [3.5, 4.2, 23], look: [0, 5.5, 4], fov: 42 },
      { pos: [-1.5, 8.5, 19.5], look: [0, 8, -14], fov: 46 },
    ] },
  },
  {
    id: 'buddha',
    at: bar(4),
    len: bar(1.5),
    q: 'id=1&time=16:40',
    grade: 'gold',
    cam: { kind: 'orbit', center: [0, 0, 0], radius: [8.5, 7.2], height: [2.2, 3.0], angle: [0.95, 0.25], lookY: [2.3, 2.6], fov: 38 },
  },
  {
    id: 'tower',
    at: bar(5.5),
    len: bar(1.5),
    q: 'id=1&time=18:20',
    grade: 'dusk',
    cam: { kind: 'path', ease: 'inout', keys: [
      { pos: [7.5, 1.4, -3.5], look: [0, 4, -18.2], fov: 50 },
      { pos: [5.5, 1.6, -5.5], look: [0, 19, -18.2], fov: 54 },
    ] },
  },
  {
    id: 'blocks',
    at: bar(7),
    len: bar(2),
    q: 'id=1&time=10:30',
    grade: 'day',
    cam: { kind: 'path', ease: 'linear', keys: [
      { pos: [62, 26, 34], look: [26, 2, -6], fov: 44 },
      { pos: [28, 30, 44], look: [8, 2, -14], fov: 46 },
    ] },
  },

  // ACT II: campus life. The bass comes in
  {
    id: 'sneak',
    at: bar(9),
    len: bar(2),
    q: 'id=1&at=1.4,23.5,0&time=09:10',
    grade: 'day',
    // movement follows the lens: the lens looks in through the gate, as the player walks
    keys: [{ code: 'KeyW', from: -0.2, to: 99 }],
    cam: { kind: 'path', ease: 'linear', keys: [
      { pos: [3.8, 1.9, 29.5], look: [0.2, 1.5, 12], fov: 40 },
      { pos: [1.6, 1.7, 21.5], look: [-1.2, 1.5, 12.5], fov: 38 },
    ] },
  },
  {
    id: 'canteen',
    at: bar(11),
    len: bar(1),
    q: 'id=1&view=front&hold=samosa&dog=follow&at=6.4,-60.5,3.14&time=16:30',
    grade: 'gold',
    keys: [{ code: 'KeyW', from: 0.1, to: 99 }],
  },
  {
    id: 'biscuit',
    at: bar(12),
    len: bar(1),
    q: 'id=1&view=front&hold=samosa&dog=follow&at=6.4,-60.5,3.14&time=16:30',
    grade: 'gold',
    live: 9,
    keys: [{ code: 'KeyE', from: 0.35 }],
  },
  {
    id: 'wave',
    at: bar(13),
    len: bar(1),
    q: 'id=1&at=25.4,6.6,-2.2&time=11:00',
    grade: 'day',
    cam: { kind: 'path', ease: 'out', player: true, keys: [
      { pos: [23.0, 1.8, 2.2], look: [30.2, 1.4, 8.6], fov: 36 },
      { pos: [23.4, 1.75, 2.6], look: [30.2, 1.4, 8.6], fov: 34 },
    ] },
  },
  { id: 'pens', at: bar(14), len: bar(1), q: 'id=1&play=pens&time=10:30', grade: 'day', live: 10 },

  // the drop: PT Sir
  {
    id: 'chase',
    at: bar(16),
    len: bar(2),
    q: 'id=1&view=front&at=100,-150,0&pt=chase&time=10:00',
    grade: 'day',
    live: 9,
    keys: [{ code: 'KeyW', from: 0.6, to: 99 }, { code: 'ShiftLeft', from: 0.6, to: 99 }],
  },
  {
    id: 'lap',
    at: bar(18),
    len: bar(1),
    q: 'id=1&pt=lap&dog=follow&time=10:00',
    grade: 'day',
    live: 10,
    keys: [{ code: 'KeyW', from: -0.3, to: 99 }, { code: 'ShiftLeft', from: -0.3, to: 99 }],
  },

  // ACT III: APJ Space, Christmas night
  {
    id: 'apj',
    at: bar(19),
    len: bar(2),
    q: `${XMAS}&at=33.8,12,0`,
    grade: 'night',
    cam: { kind: 'path', ease: 'inout', keys: [
      { pos: [34.6, 1.5, 7.5], look: [33.8, 4.2, -6.9], fov: 46 },
      { pos: [34.0, 1.6, 3.6], look: [33.8, 5.2, -6.9], fov: 48 },
    ] },
  },
  {
    id: 'bell',
    at: bar(21),
    len: bar(1),
    q: `${XMAS}&at=32.21,-9.08,-1.577`,
    grade: 'night',
    keys: [{ code: 'KeyE', from: 0.15 }],
    cam: { kind: 'path', ease: 'out', player: true, keys: [
      { pos: [28.4, 1.3, -11.6], look: TREE, fov: 44 },
      { pos: [28.9, 1.6, -11.2], look: [33.8, 4.6, -6.9], fov: 46 },
    ] },
  },
  {
    id: 'star',
    at: bar(22),
    len: bar(1),
    // rings 2.7 from the tree at angle -2.2, walks along the ring to where the star hovers 2.4 s later (angle -0.98), jumps
    q: `${XMAS}&at=32.21,-9.08,-1.577`,
    grade: 'night',
    warm: 2.2,
    keys: [{ code: 'KeyE', from: -1.2 }, { code: 'KeyW', from: 0.15, to: 0.95 }, { code: 'Space', from: 1.0, to: 1.15 }],
  },

  // ACT IV: Ground League
  {
    id: 'arena',
    at: bar(23.5),
    len: bar(1.5),
    q: ARENA,
    grade: 'arena',
    live: 16,
    cam: { kind: 'path', ease: 'inout', keys: [
      { pos: [126, 22, -176], look: [102.8, 0, -158.2], fov: 46 },
      { pos: [124, 13, -140], look: [102.8, 1, -160], fov: 48 },
    ] },
  },
  { id: 'paper', at: bar(25), len: bar(1), q: `${ARENA}&gear=paper&firing=1&at=102.8,-160.2,1.571`, grade: 'arena', live: 16 },
  { id: 'bottle', at: bar(26), len: bar(1), q: `${ARENA}&gear=bottle&firing=1&at=102.8,-160.2,1.571`, grade: 'arena', live: 16 },
  { id: 'desk', at: bar(27), len: bar(0.5), q: `${ARENA}&gear=paper&at=102.8,-160.2,1.571`, grade: 'arena', live: 16, keys: [{ code: 'KeyG', from: 0.05 }] },
  { id: 'proxy', at: bar(27.5), len: bar(0.5), q: `${ARENA}&down=1`, grade: 'arena', live: 18 },
];

/** The film ends here; the end card holds the last bars */
export const LENGTH = bar(32);

/** Black title cards and big type between and over the shots */
export const MARKS = {
  /** the disclaimer on black */
  open: [0, bar(2)],
  /** the riser before the drop: CONDUCT LOW on black */
  riser: [bar(15), bar(16)],
  /** the beat drops */
  drop: bar(16),
  /** the Blue and Orange curtain closes over the last of Christmas and opens on the arena */
  curtain: [bar(22.75), bar(23.75)],
  /** the title (after the two slams), then the closing disclaimer */
  title: [bar(28.5), bar(30)],
  close: [bar(30), bar(32)],
} as const;

export type Tone = 'white' | 'gold' | 'red' | 'blue';
/** Lower-thirds: a place or a line, in on the cut */
export const CAPTIONS: { a: number; b: number; kicker?: string; text: string; tone?: Tone }[] = [
  { a: bar(2.25), b: bar(3.9), kicker: 'PUDUCHERRY · INDIA', text: 'MAIN GATE, DUSK' },
  { a: bar(4.1), b: bar(5.4), text: 'BUDDHA COURTYARD', tone: 'gold' },
  { a: bar(5.6), b: bar(6.9), text: 'THE RED GLASS TOWER', tone: 'red' },
  { a: bar(9.2), b: bar(10.9), kicker: 'ID CARD CHECK', text: 'SELVAM ANNA IS WATCHING', tone: 'red' },
  { a: bar(11.05), b: bar(11.95), text: 'SMALL CANTEEN · SAMOSA RUN' },
  { a: bar(12.05), b: bar(12.95), text: 'BISCUIT NEVER SAYS NO', tone: 'gold' },
  { a: bar(13.05), b: bar(13.95), kicker: 'LIVE ON CAMPUS', text: 'WAVE. THEY WAVE BACK.' },
  { a: bar(14.05), b: bar(14.95), text: 'PEN FIGHT · BENCH CLASH' },
  { a: bar(16.1), b: bar(17.9), kicker: 'CONDUCT TOO LOW', text: 'PT SIR HAS SEEN YOU', tone: 'red' },
  { a: bar(18.05), b: bar(18.95), text: 'ONE LAP OF THE GROUND. NO SHORTCUTS.' },
  { a: bar(19.2), b: bar(20.9), kicker: '20:00 · DECEMBER', text: 'APJ SPACE · CHRISTMAS NIGHT', tone: 'gold' },
  { a: bar(21.05), b: bar(21.95), text: 'RING THE BELL · PULL A FORTUNE CHIT', tone: 'gold' },
  { a: bar(22.05), b: bar(22.75), text: 'CATCH THE STAR · WEAR THE SANTA HAT', tone: 'gold' },
  { a: bar(23.9), b: bar(24.95), kicker: 'MVIT GROUND LEAGUE', text: 'FLOODLIGHTS ON. 4 v 4.', tone: 'blue' },
  { a: bar(25.05), b: bar(25.95), text: 'PAPER SHOTS · READ THE ARC' },
  { a: bar(26.05), b: bar(26.95), text: 'BISLERI SQUIRT', tone: 'blue' },
  { a: bar(27.05), b: bar(27.45), text: 'POP-UP EXAM DESK' },
  { a: bar(27.55), b: bar(27.95), text: 'GIVE PROXY · REVIVE', tone: 'gold' },
];

/** Words slammed full screen, one beat each */
export const SLAMS: { a: number; b: number; text: string; tone?: Tone }[] = [
  { a: bar(8), b: bar(8) + BEAT * 2, text: 'ONE CAMPUS.' },
  { a: bar(8) + BEAT * 2, b: bar(9), text: 'EVERY STORY.', tone: 'gold' },
  { a: bar(28), b: bar(28) + BEAT, text: 'NO VIOLENCE.' },
  { a: bar(28) + BEAT, b: bar(28) + BEAT * 2, text: 'JUST CAMPUS.', tone: 'gold' },
];

export const DISCLAIMER = {
  open: [
    'MVIT World is a non-violent student fan project,',
    'made for edutainment and campus nostalgia.',
  ],
  openSmall: 'Not affiliated with or endorsed by any institution or brand. Everything shown was captured in the demo build.',
  close: 'A student fan project for edutainment and campus nostalgia. Zero violence: paper shots, water and high-fives only. Not affiliated with or endorsed by any institution or brand.',
  url: 'mvit-world.pages.dev',
};

/** the shot on screen at film time `t`, and its frame */
export function shotAt(t: number): { shot: Shot; frame: number } | null {
  for (const s of SHOTS) if (t >= s.at && t < s.at + s.len) return { shot: s, frame: Math.floor((t - s.at) * FPS + 1e-6) };
  return null;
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
  return { from: [body[0] + off[0], body[1] + off[1], body[2] + off[2]], at: [body[0], body[1] + move.lookY, body[2]], fov: move.fov, player: true };
}
