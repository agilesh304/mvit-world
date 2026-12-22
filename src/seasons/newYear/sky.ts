/**
 * What New Year puts in the air and on the ground, without three.js (verify plays it): the wish lanterns' flight, the crackers' lives, the
 * pools every effect takes a slot from (the oldest is recycled, so a busy plaza only drops its oldest spark), the per-player limits and the
 * celebration spots where crackers and lanterns may be lit.
 *
 * Every effect is an instance of the Christmas `fairy-lights` mesh (seasons/christmas/lights.ts): no draw call of its own.
 */

/** Slots per effect, Full and Fast. Fast's are the first slots of each pool, so its instances are a real subset (`mesh.count`) */
export const NY_POOLS = {
  lantern: { full: 12, fast: 8, quads: 3 },
  /** shells: the show's first, then the players' rockets */
  shell: { full: 10, fast: 6, quads: 44 },
  rocket: { full: 4, fast: 2 },
  chakkar: { full: 3, fast: 2, quads: 18 },
  pot: { full: 3, fast: 2, quads: 22 },
  sparkler: { full: 8, fast: 4, quads: 12 },
} as const;
/** The shell uniforms hold the show's slots, then the rockets' */
export const SHELL_SLOTS = NY_POOLS.shell.full + NY_POOLS.rocket.full;

// ---------------------------------------------------------------- wish lanterns

export const LANTERN = {
  /** climb, units a second, once it has caught the air (it eases into it over the first second and a half) */
  rise: 1.15,
  /** the campus's one wind: every lantern drifts the same way, so a sky of them reads as a stream */
  wind: [0.5, -0.32] as const,
  sway: 0.35,
  /** gone at this height or this age, whichever comes first */
  ceiling: 90,
  life: 60,
  /** released this far above the soles: just over the head */
  from: 2.1,
} as const;

/** A lantern's place `t` seconds after its release from (x, y, z). The fairy-lights vertex shader flies the same formula */
export function lanternAt(t: number, x: number, y: number, z: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const ease = t - 1.5 * (1 - Math.exp(-t / 1.5));
  out[0] = x + LANTERN.wind[0] * ease + LANTERN.sway * Math.sin(t * 0.9 + x);
  out[1] = y + LANTERN.rise * ease;
  out[2] = z + LANTERN.wind[1] * ease + LANTERN.sway * Math.cos(t * 0.7 + z);
  return out;
}
/** Whether a lantern released `t` seconds ago from height y is still in the sky */
export const lanternUp = (t: number, y: number): boolean => t >= 0 && t < LANTERN.life && lanternAt(t, 0, y, 0)[1] < LANTERN.ceiling;

// ---------------------------------------------------------------- crackers on the ground, the sparkler

export const CRACKER = {
  /** a ground cracker goes down this far in front of the player */
  ahead: 1.3,
  /** and never this close to anybody */
  clear: 1.5,
  chakkar: 6,
  pot: 7,
  /** a rocket climbs this long, then bursts this high over its spot */
  rocketRise: 1.6,
  rocketY: 24,
  sparkler: 45,
} as const;

/** Seconds between a player's own: lanterns, rockets, ground crackers (on top of the acts' 0.95 s pace) */
export const NY_LIMITS = { lantern: 20, ownLanterns: 3, rocket: 4, ground: 6 } as const;

export type NyFire = 'lantern' | 'rocket' | 'chakkar' | 'pot';

/** One player's limits, so a burst of taps never floods the sky */
export class NyLimiter {
  private last: Record<'lantern' | 'rocket' | 'ground', number> = { lantern: -1e9, rocket: -1e9, ground: -1e9 };
  private lanterns: number[] = [];
  /** Seconds until this may be lit again, 0 when it may now */
  wait(kind: NyFire, now: number): number {
    const k = kind === 'chakkar' || kind === 'pot' ? 'ground' : kind;
    const gap = k === 'ground' ? NY_LIMITS.ground : k === 'rocket' ? NY_LIMITS.rocket : NY_LIMITS.lantern;
    let w = Math.max(0, this.last[k] + gap - now);
    if (kind === 'lantern') {
      this.lanterns = this.lanterns.filter((t) => now - t < LANTERN.life);
      if (this.lanterns.length >= NY_LIMITS.ownLanterns) w = Math.max(w, this.lanterns[0] + LANTERN.life - now);
    }
    return w;
  }
  /** Lights it if it may: true when it went */
  take(kind: NyFire, now: number): boolean {
    if (this.wait(kind, now) > 0) return false;
    this.last[kind === 'chakkar' || kind === 'pot' ? 'ground' : kind] = now;
    if (kind === 'lantern') this.lanterns.push(now);
    return true;
  }
}

/** A pool of slots: a free one, else the oldest is recycled */
export class SlotPool {
  readonly since: number[];
  constructor(readonly size: number) {
    this.since = Array.from({ length: size }, () => -1e9);
  }
  /** The slot for something starting now that lasts `life` seconds */
  claim(now: number, life: number): number {
    let pick = 0;
    for (let i = 0; i < this.size; i++) {
      if (now - this.since[i] >= life) {
        pick = i;
        break;
      }
      if (this.since[i] < this.since[pick]) pick = i;
    }
    this.since[pick] = now;
    return pick;
  }
}

// ---------------------------------------------------------------- where

/**
 * Celebration spots: open paved ground inside the Christmas zone, each a ring (a centre, an inner and an outer radius) that verify proves
 * free of every collider. The action slot offers 🎆 Celebrate only inside one; a ground cracker is set down inside the same ring
 */
export interface NySpot {
  id: 'apj' | 'courtyard' | 'gate' | 'park';
  x: number;
  z: number;
  r0: number;
  r1: number;
}
export const NY_SPOTS: readonly NySpot[] = [
  // round the Starlight Tree on APJ Space's plaza
  { id: 'apj', x: 33.8, z: -6.9, r0: 2.3, r1: 4.5 },
  // the Buddha Courtyard's brick ring, outside the lawn's kerb
  { id: 'courtyard', x: 0, z: 0, r0: 5.1, r1: 8.6 },
  // the brick apron outside the Main Gate
  { id: 'gate', x: 0, z: 16.2, r0: 0, r1: 3.2 },
  // the globe's plaza in Central Park, round its flowerbed
  { id: 'park', x: 6.6, z: 45, r0: 3.4, r1: 6.4 },
];

/** The spot a point is in, or null */
export function nySpotAt(x: number, z: number): NySpot | null {
  for (const s of NY_SPOTS) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d >= s.r0 && d <= s.r1) return s;
  }
  return null;
}

/**
 * Where a ground cracker goes for a player at (x, z) facing `yaw` (the avatar's: forward is (-sin, -cos)): `ahead` in front, pulled back
 * inside the ring, and nowhere within `clear` of anybody (`others`: everyone's x, z, the player included). Null when there is no room
 */
export function crackerSpot(x: number, z: number, yaw: number, others: ReadonlyArray<readonly [number, number]>): [number, number] | null {
  const s = nySpotAt(x, z);
  if (!s) return null;
  for (const [ahead, turn] of [
    [CRACKER.ahead, 0],
    [CRACKER.ahead + 0.3, 0.6],
    [CRACKER.ahead + 0.3, -0.6],
    [CRACKER.ahead + 0.6, 1.2],
    [CRACKER.ahead + 0.6, -1.2],
  ] as const) {
    let px = x - Math.sin(yaw + turn) * ahead;
    let pz = z - Math.cos(yaw + turn) * ahead;
    // into the ring
    const d = Math.hypot(px - s.x, pz - s.z) || 1e-6;
    const k = d > s.r1 - 0.25 ? (s.r1 - 0.25) / d : d < s.r0 + 0.25 ? (s.r0 + 0.25) / d : 1;
    px = s.x + (px - s.x) * k;
    pz = s.z + (pz - s.z) * k;
    const near = others.some(([ox, oz], i) => Math.hypot(ox - px, oz - pz) < (i === 0 ? CRACKER.clear - 0.3 : CRACKER.clear));
    if (!near) return [px, pz];
  }
  return null;
}
