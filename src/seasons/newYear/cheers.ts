/**
 * Chai Cheers (docs/NEW_YEAR_PLAN.md): three players who cheer near each other within a few seconds clink their glasses, and one great rocket
 * goes up over the middle of them. Pure rules: every screen near hears the same cheers (they are acts, crowd.ts) and works out the same clink.
 * Alone, or two of you, somebody of the campus fills the empty places a moment later
 */
export const CHAI = {
  need: 3,
  /** seconds a raised glass waits for the others */
  within: 8,
  /** world units between a new cheer and the glasses it can meet */
  reach: 4.5,
  /** seconds this player waits before a student or Biscuit joins in */
  join: 3,
  /** a student this near comes along */
  student: 14,
  /** seconds between two clinks, and before a glass is filled up by the campus again */
  rest: 6,
  solo: 12,
  /** the group postcard is offered this long */
  snap: 12,
} as const;
/** This player among the glasses */
export const CHAI_ME = '';

export interface Glass {
  id: string;
  x: number;
  z: number;
  at: number;
}
export interface Clink {
  x: number;
  z: number;
  /** the players in it, the last to cheer first */
  glasses: Glass[];
  /** places left for the campus to fill: 0 when three players met */
  empty: number;
}

export class ChaiCheers {
  private glasses: Glass[] = [];
  private last = -1e9;
  private filled = -1e9;

  private take(glasses: Glass[], now: number): Clink {
    this.last = now;
    const gone = new Set(glasses.map((g) => g.id));
    this.glasses = this.glasses.filter((g) => !gone.has(g.id));
    const mid = (k: 'x' | 'z') => glasses.reduce((n, g) => n + g[k], 0) / glasses.length;
    return { x: mid('x'), z: mid('z'), glasses, empty: Math.max(0, CHAI.need - glasses.length) };
  }
  private near(g: Glass, now: number): Glass[] {
    this.glasses = this.glasses.filter((o) => now - o.at < CHAI.within);
    return [g, ...this.glasses.filter((o) => o.id !== g.id && Math.hypot(o.x - g.x, o.z - g.z) <= CHAI.reach)];
  }

  /** Somebody cheers (this player: `CHAI_ME`). The clink, when it is the third glass */
  raise(id: string, x: number, z: number, now: number): Clink | null {
    this.glasses = this.glasses.filter((g) => g.id !== id);
    const g = { id, x, z, at: now };
    this.glasses.push(g);
    const met = this.near(g, now);
    return met.length >= CHAI.need && now - this.last >= CHAI.rest ? this.take(met, now) : null;
  }
  /** Every so often: this player's glass has waited long enough, the campus fills the empty places */
  fill(now: number): Clink | null {
    const mine = this.glasses.find((g) => g.id === CHAI_ME);
    if (!mine || now - mine.at < CHAI.join || now - this.last < CHAI.rest || now - this.filled < CHAI.solo) return null;
    this.filled = now;
    return this.take(this.near(mine, now), now);
  }
}

/** The group postcard (core/selfie/postcard.ts CARD_GROUP): how far a Story sees to one side for every unit ahead, and the lens's nearest and farthest */
const SHOT = { side: 0.265, near: 4.1, far: 6.6, apart: 0.7 } as const;
/**
 * Where the lens stands for a clink's postcard: everybody inside the frame however they happened to stand, near, and this player's face
 * rather than their back (`yaw`: the body's, forward is (sin, cos)). The best bearings first, and the reach the best one needs
 */
export function cheersShot(spots: ReadonlyArray<{ x: number; z: number }>, yaw: number): { x: number; z: number; bearings: number[]; reach: number } {
  const x = spots.reduce((n, p) => n + p.x, 0) / Math.max(1, spots.length);
  const z = spots.reduce((n, p) => n + p.z, 0) / Math.max(1, spots.length);
  const from = Array.from({ length: 24 }, (_, i) => {
    const a = yaw + (i / 24) * Math.PI * 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const across = spots.map((p) => (p.x - x) * c - (p.z - z) * s);
    const reach = Math.max(SHOT.near, ...spots.map((p, k) => Math.abs(across[k]) / SHOT.side + (p.x - x) * s + (p.z - z) * c));
    // one standing behind another is not in the picture
    const hidden = across.reduce((n, u, k) => n + across.slice(k + 1).reduce((m, v) => m + Math.max(0, SHOT.apart - Math.abs(u - v)), 0), 0);
    return { a, reach, cost: Math.min(SHOT.far + 3, reach) + Math.max(0, reach - SHOT.far) * 4 + 5 * hidden + 1.1 * (1 - Math.cos(a - yaw)) };
  }).sort((a, b) => a.cost - b.cost);
  const best = from.slice(0, 3);
  return { x, z, bearings: best.map((b) => b.a), reach: Math.min(SHOT.far, Math.max(...best.map((b) => b.reach))) };
}
