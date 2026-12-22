import { createStore } from '../../core/activities/store';
import { istMonthDay } from '../calendar';

/**
 * Santa's Sleigh Ride (Christmas, Dec 24-26 IST): a sleigh that boards six students at a pad on APJ Space's terrace, flies a fixed lap over
 * the campus and lands again, every LOOP seconds. Plain rules, no three.js and no network: every screen computes the same flight from its
 * own clock (`Date.now()`), so nothing about the sleigh itself travels. A rider's seat travels as pose bits (presence/crowd.ts `SLEIGH`) and
 * every screen seats them on the sleigh it draws, so riders never lag their sleigh. verify flies the lap against the campus.
 *
 * - **When** (`sleighPhase`): `soon` (parked with a countdown sign) before Dec 24, `live` Dec 24-26, `parked` as a photo prop with "See you
 *   next Christmas" from Dec 27 until Christmas goes home on Dec 29 (seasons/calendar.ts). `?sleigh=1` previews it live any day (and turns Christmas on), `?sleigh=soon`, `?sleigh=parked`,
 *   `?sleigh=0`. `SLEIGH_ON` is the kill switch.
 * - **The lap** (`flightAt`): BOARD seconds parked at the pad, a vertical lift, the flight (`FLIGHT` waypoints: the Buddha Courtyard, round
 *   the Red Tower, the Avenue and the Auditorium, low over the Bus Yard, up the East Road, back over the Christmas tree), a vertical landing.
 * - **Never stuck**: riders step off at landing (the lap they boarded for is over) onto their seat's spot beside the pad (`stepOffSpot`);
 *   every other way off lands them there too.
 */
export const SLEIGH_ON = true;
export type SleighPhase = 'off' | 'soon' | 'live' | 'parked';

/** The flag for previews and shots, never kept on the device */
export function sleighFlag(search: string): SleighPhase | null {
  const q = new URLSearchParams(search).get('sleigh');
  return q === '1' ? 'live' : q === 'soon' ? 'soon' : q === 'parked' ? 'parked' : q === '0' ? 'off' : null;
}

/** What the sleigh does today (IST), a flag first */
export function sleighPhase(nowMs: number, search = ''): SleighPhase {
  const flag = sleighFlag(search);
  if (flag) return flag;
  if (!SLEIGH_ON) return 'off';
  const [m, d] = istMonthDay(new Date(nowMs));
  if (m === 12 && d >= 24 && d <= 26) return 'live';
  if (m === 12) return d < 24 ? 'soon' : 'parked';
  return m === 1 && d === 1 ? 'parked' : 'off';
}

/** Whole days until the first take-off (Dec 24, IST): 1 on Dec 23 */
export function daysToTakeOff(nowMs: number): number {
  const [m, d] = istMonthDay(new Date(nowMs));
  return m === 12 && d < 24 ? 24 - d : 0;
}

// ---- The pad: the open brick terrace east of the plaza, about 8 units from the tree, the nose towards it (and the Buddha Courtyard beyond)

const DEG = Math.PI / 180;
/** The sleigh's origin (the runners' middle, on the ground) and heading when parked (forward is (sin yaw, cos yaw), as for the cycles) */
export const PAD = { x: 42, y: 0.04, z: -6.5, yaw: -95 * DEG } as const;
const FWD = [Math.sin(PAD.yaw), Math.cos(PAD.yaw)] as const;
/** The sleigh's own frame: its left is +X, ahead +Z, the runners' bottom y 0. Body and team from the tail to the reindeer's noses */
export const SLEIGH_SIZE = { back: -1.95, front: 4.75, half: 1.15, top: 2.3 } as const;

/** The six seats: two benches of three behind Santa (x across, z along, `y` the cushion's top) */
export const SEATS = [
  { x: 0.55, z: -0.15 },
  { x: 0, z: -0.15 },
  { x: -0.55, z: -0.15 },
  { x: 0.55, z: -1.05 },
  { x: 0, z: -1.05 },
  { x: -0.55, z: -1.05 },
] as const;
export const SEAT_COUNT = SEATS.length;
export const SEAT_TOP = 0.62;
/** Santa on the front bench, in the middle */
export const SANTA_SEAT = { x: 0, z: 0.78 } as const;

// ---- The lap

/** Seconds: the whole lap; parked for boarding; the lift to LIFT_Y; the flight; the landing */
export const LOOP = 75;
export const BOARD = 15;
export const LIFT = 3;
export const LAND = 4;
export const FLY = LOOP - BOARD - LIFT - LAND;
/** Height over the pad where the flight starts and ends */
export const LIFT_Y = 7;
/** Seconds to reach full speed, and to slow down again */
const RAMP = 3;
/** Boarding closes this long before the lift, so nobody boards as it rises */
export const BOARD_CLOSE = 1.2;
/** How near the pad's middle the action button offers a seat */
export const BOARD_REACH = 4.2;

const back = (u: number, y: number): [number, number, number] => [PAD.x - FWD[0] * u, y, PAD.z - FWD[1] * u];
const ahead = (u: number, y: number): [number, number, number] => [PAD.x + FWD[0] * u, y, PAD.z + FWD[1] * u];

/**
 * The flight's waypoints (x, y, z), from the lift's top to the landing's: out along the pad's heading over the Christmas tree and on to the
 * Buddha Courtyard, round the Red Tower (0, -18.2; top 19.45) at a radius of about 14, south over the main block to the Avenue (z -61.4) and
 * over the Auditorium, low over the Bus Yard, north up the East Road (x 53), round past the east end and back in along the pad's heading
 */
export const FLIGHT: ReadonlyArray<readonly [number, number, number]> = [
  ahead(0, PAD.y + LIFT_Y),
  ahead(8, 10.5),
  ahead(19, 16.5),
  [-5, 22, 2],
  [-13.5, 23, -10],
  [-13, 23.5, -24],
  [-3, 24, -32.5],
  [10, 24, -29],
  [14, 24, -44],
  [16, 23, -61],
  [30, 22, -66],
  [38, 21, -80],
  [32, 17, -100],
  [20, 13, -118],
  [16, 11, -131],
  [28, 10.5, -136],
  [42, 12, -128],
  [51, 17, -108],
  [53, 21.5, -80],
  [53.5, 22, -52],
  [63, 22, -34],
  [71, 21.5, -21],
  [73, 21, -10],
  back(28, 20),
  back(18, 17),
  back(9, 12),
  back(0, PAD.y + LIFT_Y),
];

/** A centripetal Catmull-Rom through the waypoints, sampled finely, with the arc length at each sample */
const SAMPLES_PER = 40;
const table = (() => {
  const pts = FLIGHT.map((p) => [...p] as [number, number, number]);
  // the ends go on along the pad's heading, so the sleigh leaves and lands straight
  const first = pts[0];
  const last = pts[pts.length - 1];
  const ctl = [[first[0] - FWD[0] * 6, first[1] - 3, first[2] - FWD[1] * 6], ...pts, [last[0] + FWD[0] * 6, last[1] - 3, last[2] + FWD[1] * 6]] as Array<[number, number, number]>;
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 1; i < ctl.length - 2; i++) {
    const [p0, p1, p2, p3] = [ctl[i - 1], ctl[i], ctl[i + 1], ctl[i + 2]];
    const t0 = 0;
    const t1 = t0 + Math.sqrt(dist(p0, p1));
    const t2 = t1 + Math.sqrt(dist(p1, p2));
    const t3 = t2 + Math.sqrt(dist(p2, p3));
    for (let k = 0; k < SAMPLES_PER; k++) {
      const t = t1 + ((t2 - t1) * k) / SAMPLES_PER;
      const out = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const a1 = ((t1 - t) / (t1 - t0)) * p0[c] + ((t - t0) / (t1 - t0)) * p1[c];
        const a2 = ((t2 - t) / (t2 - t1)) * p1[c] + ((t - t1) / (t2 - t1)) * p2[c];
        const a3 = ((t3 - t) / (t3 - t2)) * p2[c] + ((t - t2) / (t3 - t2)) * p3[c];
        const b1 = ((t2 - t) / (t2 - t0)) * a1 + ((t - t0) / (t2 - t0)) * a2;
        const b2 = ((t3 - t) / (t3 - t1)) * a2 + ((t - t1) / (t3 - t1)) * a3;
        out[c] = ((t2 - t) / (t2 - t1)) * b1 + ((t - t1) / (t2 - t1)) * b2;
      }
      xs.push(out[0]);
      ys.push(out[1]);
      zs.push(out[2]);
    }
  }
  xs.push(last[0]);
  ys.push(last[1]);
  zs.push(last[2]);
  const len = [0];
  for (let i = 1; i < xs.length; i++) len.push(len[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1], zs[i] - zs[i - 1]));
  return { xs, ys, zs, len };
})();
/** The flight's length, units */
export const FLIGHT_LENGTH = table.len[table.len.length - 1];
/** Top speed, units a second (it ramps up over RAMP seconds and down again) */
export const TOP_SPEED = FLIGHT_LENGTH / (FLY - RAMP);
/** The arc length at each waypoint, for the pilot's captions */
export const WAYPOINT_AT = FLIGHT.map((_, i) => table.len[Math.min(i * SAMPLES_PER, table.len.length - 1)]);

/** Distance flown `tau` seconds into the flight: a smooth start and stop, a steady speed between */
export function flownAt(tau: number): number {
  const t = Math.min(FLY, Math.max(0, tau));
  if (t < RAMP) return (0.5 * TOP_SPEED * t * t) / RAMP;
  if (t > FLY - RAMP) return FLIGHT_LENGTH - (0.5 * TOP_SPEED * (FLY - t) * (FLY - t)) / RAMP;
  return 0.5 * TOP_SPEED * RAMP + TOP_SPEED * (t - RAMP);
}
/** The point `s` units along the flight, into `out` */
export function pointAt(s: number, out: [number, number, number]): [number, number, number] {
  const { xs, ys, zs, len } = table;
  const d = Math.min(FLIGHT_LENGTH, Math.max(0, s));
  let lo = 0;
  let hi = len.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (len[mid] <= d) lo = mid;
    else hi = mid;
  }
  const k = len[hi] > len[lo] ? (d - len[lo]) / (len[hi] - len[lo]) : 0;
  out[0] = xs[lo] + (xs[hi] - xs[lo]) * k;
  out[1] = ys[lo] + (ys[hi] - ys[lo]) * k;
  out[2] = zs[lo] + (zs[hi] - zs[lo]) * k;
  return out;
}

export type SleighStage = 'board' | 'lift' | 'fly' | 'land';
export interface SleighPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** nose up (radians), and the lean into a turn (to its left, radians) */
  pitch: number;
  bank: number;
  stage: SleighStage;
  /** which lap (a lap's number is the same on every screen), seconds into it, and how fast it goes (units a second) */
  lap: number;
  t: number;
  speed: number;
  /** seconds into the flight (0 before, FLY after) */
  flown: number;
}
export const newSleighPose = (): SleighPose => ({ x: PAD.x, y: PAD.y, z: PAD.z, yaw: PAD.yaw, pitch: 0, bank: 0, stage: 'board', lap: 0, t: 0, speed: 0, flown: 0 });

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const _a: [number, number, number] = [0, 0, 0];
const _b: [number, number, number] = [0, 0, 0];
const headingAt = (s: number): number => {
  pointAt(s - 1, _a);
  pointAt(s + 1, _b);
  return Math.hypot(_b[0] - _a[0], _b[2] - _a[2]) > 1e-4 ? Math.atan2(_b[0] - _a[0], _b[2] - _a[2]) : PAD.yaw;
};
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Where the sleigh is at `nowMs` (any screen's clock), into `out`. Parked: the same pose at every moment */
export function flightAt(nowMs: number, out: SleighPose = newSleighPose(), parked = false): SleighPose {
  const lap = Math.floor(nowMs / (LOOP * 1000));
  const t = parked ? 0 : (nowMs - lap * LOOP * 1000) / 1000;
  Object.assign(out, { x: PAD.x, y: PAD.y, z: PAD.z, yaw: PAD.yaw, pitch: 0, bank: 0, lap, t, speed: 0, flown: 0 });
  if (t < BOARD) out.stage = 'board';
  else if (t < BOARD + LIFT) {
    out.stage = 'lift';
    out.y = PAD.y + LIFT_Y * smooth((t - BOARD) / LIFT);
    out.speed = LIFT_Y / LIFT;
  } else if (t < BOARD + LIFT + FLY) {
    out.stage = 'fly';
    const tau = t - BOARD - LIFT;
    const s = flownAt(tau);
    pointAt(s, _a);
    [out.x, out.y, out.z] = _a;
    out.flown = tau;
    out.speed = (flownAt(tau + 0.05) - flownAt(tau - 0.05)) / 0.1;
    out.yaw = headingAt(s);
    pointAt(s + 1.5, _b);
    pointAt(s - 1.5, _a);
    out.pitch = Math.max(-0.4, Math.min(0.4, Math.atan2(_b[1] - _a[1], Math.hypot(_b[0] - _a[0], _b[2] - _a[2]))));
    // lean into the turn: the turn's rate times the speed
    const turn = wrap(headingAt(s + 3) - headingAt(s - 3)) / 6; // radians a unit
    out.bank = Math.max(-0.45, Math.min(0.45, turn * out.speed * out.speed * 0.09));
  } else {
    out.stage = 'land';
    out.flown = FLY;
    out.y = PAD.y + LIFT_Y * (1 - smooth((t - BOARD - LIFT - FLY) / LAND));
    out.speed = LIFT_Y / LAND;
  }
  return out;
}

/** A point of the sleigh's own frame (x left, y up, z ahead) in the world, for the sleigh at `p` (yaw, then pitch, then bank) */
export function sleighPoint(p: SleighPose, lx: number, ly: number, lz: number, out: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  // bank: about the nose (its left side down when it leans left)
  const cb = Math.cos(p.bank);
  const sb = Math.sin(p.bank);
  const x1 = lx * cb + ly * sb;
  const y1 = -lx * sb + ly * cb;
  // pitch: nose up
  const cp = Math.cos(p.pitch);
  const sp = Math.sin(p.pitch);
  const y2 = y1 * cp + lz * sp;
  const z2 = -y1 * sp + lz * cp;
  // yaw
  const cy = Math.cos(p.yaw);
  const sy = Math.sin(p.yaw);
  out.x = p.x + x1 * cy + z2 * sy;
  out.y = p.y + y2;
  out.z = p.z - x1 * sy + z2 * cy;
  return out;
}

export interface SeatPlace {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
/** The cushion's top of seat `i` (0..5) on the sleigh at `p`, and the way its sitter faces */
export function seatPlace(p: SleighPose, i: number, out: SeatPlace): SeatPlace {
  const s = SEATS[Math.max(0, Math.min(SEAT_COUNT - 1, i))];
  sleighPoint(p, s.x, SEAT_TOP, s.z, out);
  out.yaw = p.yaw;
  return out;
}

/** Where the sitter of seat `i` steps down beside the parked sleigh: the side seats on their own side level with the seat, the middle ones
 *  on the right (the terrace's steps rise on the left, ahead of the seats), level with Santa and a little ahead of him, so no two land in
 *  one spot */
export function stepOffSpot(i: number): { x: number; z: number } {
  const k = Math.max(0, Math.min(SEAT_COUNT - 1, i));
  const s = SEATS[k];
  const side = s.x > 0.01 ? 1 : -1;
  const lz = Math.abs(s.x) > 0.01 ? s.z : k < 3 ? SANTA_SEAT.z : SANTA_SEAT.z + 0.82;
  const lx = side * (SLEIGH_SIZE.half + 0.75);
  const cy = Math.cos(PAD.yaw);
  const sy = Math.sin(PAD.yaw);
  return { x: PAD.x + lx * cy + lz * sy, z: PAD.z - lx * sy + lz * cy };
}

/** The lowest free seat, or -1 */
export function freeSeat(taken: ReadonlySet<number>): number {
  for (let i = 0; i < SEAT_COUNT; i++) if (!taken.has(i)) return i;
  return -1;
}

// ---- The pilot's captions (riders only): a line as the lap reaches each place, held CAPTION_SECONDS

export type CaptionKey = 'go' | 'courtyard' | 'tower' | 'avenue' | 'busYard' | 'eastRoad' | 'home';
export const CAPTION_SECONDS = 5.5;
/** Each caption from the waypoint it begins at ('go' at the lift) */
const CAPTIONS: ReadonlyArray<{ key: CaptionKey; at: number }> = [
  { key: 'courtyard', at: 2 },
  { key: 'tower', at: 5 },
  { key: 'avenue', at: 9 },
  { key: 'busYard', at: 13 },
  { key: 'eastRoad', at: 18 },
  { key: 'home', at: 24 },
];
/** The flight's second at which each caption begins */
const CAPTION_TAU = CAPTIONS.map(({ key, at }) => {
  const want = WAYPOINT_AT[at];
  let lo = 0;
  let hi = FLY;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (flownAt(mid) < want) lo = mid;
    else hi = mid;
  }
  return { key, tau: hi };
});
/** The caption a rider sees now, or null */
export function captionAt(p: SleighPose): CaptionKey | null {
  if (p.stage === 'lift' || (p.stage === 'fly' && p.flown < 2.5)) return 'go';
  if (p.stage !== 'fly') return null;
  for (let i = CAPTION_TAU.length - 1; i >= 0; i--) {
    const c = CAPTION_TAU[i];
    if (p.flown >= c.tau) return p.flown < c.tau + CAPTION_SECONDS ? c.key : null;
  }
  return null;
}

// ---- Gifts dropped from the sleigh (act GIFT_ACT): one a lap for each rider, falling from their seat

export const GIFT = { gravity: 7, seconds: 3.6, slots: 3 } as const;

/**
 * This screen's player on the sleigh, shared by App, Player, LiveLayer and the layer: `on`, the seat, the lap they boarded for (they step
 * off once it is over), the lap they last dropped a gift on, and the seat's place this frame (the layer writes it)
 */
export const sleighLive = {
  on: false,
  seat: -1,
  lap: -1,
  giftLap: -1,
  place: { x: PAD.x, y: PAD.y, z: PAD.z, yaw: PAD.yaw } as SeatPlace,
};

/** The sleigh's clock: every screen's own `Date.now()`; `hold` (0..1 of a lap, `?sleighat=` for shots) stops it at one point of the lap */
export const sleighClock = { hold: -1 };
export function sleighNow(): number {
  const now = Date.now();
  if (!(sleighClock.hold >= 0)) return now;
  const lap = Math.floor(now / (LOOP * 1000));
  return (lap + Math.min(0.9999, sleighClock.hold)) * LOOP * 1000;
}

/** What App shows and offers, from the layer (a few times a second): the day's phase, the lap's stage, seconds to the lift, free seats,
 *  the player at the pad, the lap's number and the pilot's caption for a rider */
export interface SleighView {
  phase: SleighPhase;
  stage: SleighStage;
  left: number;
  free: number;
  near: boolean;
  lap: number;
  caption: CaptionKey | null;
}
export const SLEIGH_VIEW_OFF: SleighView = { phase: 'off', stage: 'board', left: 0, free: 0, near: false, lap: -1, caption: null };
export const sleighView = createStore<SleighView>(SLEIGH_VIEW_OFF);
export const sameSleighView = (a: SleighView, b: SleighView): boolean =>
  a.phase === b.phase && a.stage === b.stage && a.left === b.left && a.free === b.free && a.near === b.near && a.lap === b.lap && a.caption === b.caption;
/** The middle of the parked sleigh, where boarding is offered */
export const BOARD_AT = (() => {
  const p = newSleighPose();
  return sleighPoint(p, 0, 0, -0.4, { x: 0, y: 0, z: 0 });
})();
/** The layer's side of App: drop this player's gift from their seat now; the seats others hold on this screen now */
export const sleighBridge: { dropGift: () => void; taken: () => Set<number> } = { dropGift: () => {}, taken: () => new Set() };
