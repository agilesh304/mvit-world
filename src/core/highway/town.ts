import type { P2 } from '../world/geo';
import type { TrafficKind } from '../ride/rideRules';
import { clearOfRoads, dice, inCampus } from './clear';
import { FINISH, LENGTH, TEMPLE, TOWNS, VILLAGE, along, at, isOpen, roadAt, sideLimit } from './route';

/**
 * The villages along the highway, as the owner's film of the real road shows such a stretch: small shops with a sheet of tin over the door, a showroom, houses
 * of one to three floors in every colour, compound walls, sheds, plots left green, somebody's car before the door, a cow. **None of it is a real building**:
 * the kinds, the colours and how close they stand are the film's, each one's place is a dice's, and a board says what a shop sells and never whose it is
 */
export interface House {
  s: number;
  x: number;
  z: number;
  /** its front looks along its own +z, at the road */
  yaw: number;
  w: number;
  deep: number;
  floors: number;
  /** what is on the ground floor (geo.ts `SURF.HOUSE`) */
  below: 0 | 1 | 2 | 3;
  paint: string;
  awning: string | null;
  /** which of the boards hangs over it (prints.ts), -1 none */
  board: number;
  tank: boolean;
  /** corrugated sheets on posts and no more */
  shed: boolean;
  id: number;
}
export interface Yard {
  s: number;
  a: P2;
  b: P2;
  paint: string;
  /** pink flowers come over it */
  flowers: boolean;
}
export interface Parked {
  kind: TrafficKind;
  s: number;
  x: number;
  z: number;
  yaw: number;
  paint: number;
}
const WALLS = ['#d98aa0', '#7fb3ad', '#e3c776', '#d9d3c2', '#e6e2d6', '#8fa9c4', '#d99a62', '#c9b79c', '#a9c08a', '#cf6f86', '#ece7da', '#b9a7c4', '#5f9fa6', '#e0b0a0'] as const;
const SHEETS = ['#2f62a8', '#3d74b8', '#8d9296', '#a8583c', '#2d7f6e', '#2f62a8'] as const;
export const BOARDS = 16;
/** West of this the village road has shops on both sides, down to the junction */
export const SHOPS_FROM = -264;
const TEMPLE_ON = along(...TEMPLE);
const TEMPLE_SIDE = Math.sign(TEMPLE_ON.d);

export interface Town {
  houses: readonly House[];
  yards: readonly Yard[];
  /** where a plot was left to trees */
  green: ReadonlyArray<{ x: number; z: number; s: number }>;
  parked: readonly Parked[];
  cows: ReadonlyArray<{ x: number; z: number; s: number; yaw: number; tone: number }>;
}
export const TOWN: Town = (() => {
  const houses: House[] = [];
  const yards: Yard[] = [];
  const green: Array<{ x: number; z: number; s: number }> = [];
  const parked: Parked[] = [];
  const cows: Array<{ x: number; z: number; s: number; yaw: number; tone: number }> = [];
  const random = dice(605);
  const pick = <T>(l: readonly T[]): T => l[Math.floor(random() * l.length)];
  const house = (s: number, x: number, z: number, yaw: number, w: number, deep: number): House => {
    const r = random();
    const shed = r > 0.88;
    const shop = r < 0.56;
    const glass = !shop && r < 0.66;
    const floors = shed ? 1 : shop ? (random() < 0.45 ? 1 : random() < 0.75 ? 2 : 3) : glass ? 2 + Math.floor(random() * 2) : 1 + Math.floor(random() * 2.4);
    return {
      s, x, z, yaw, w, deep, floors, shed, below: shop ? 1 : glass ? 2 : shed ? 1 : 3, paint: pick(WALLS), awning: shop && random() < 0.8 ? pick(SHEETS) : shed ? pick(SHEETS) : null,
      board: shop || glass ? Math.floor(random() * BOARDS) : -1, tank: !shed && random() < 0.45, id: houses.length + 1,
    };
  };
  for (const [from, to] of TOWNS) for (const side of [1, -1] as const) {
    let s = from + 27 + random() * 6;
    while (s < to - 40) {
      const r = random();
      // busier in the middle of a village than at its ends
      const busy = 0.36 + 0.34 * Math.sin((Math.PI * (s - from)) / (to - from));
      const kind = r < busy ? 'house' : r < busy + 0.15 ? 'wall' : 'green';
      const w = kind === 'house' ? 5.4 + random() * 4.6 : kind === 'wall' ? 9 + random() * 9 : 7 + random() * 9;
      const mid = s + w / 2;
      const front = sideLimit(mid, side) + 2.7 + random() * 0.8;
      const deep = 6 + random() * 3;
      s += w + 0.5 + random() * (kind === 'house' ? 1.6 : 0.4);
      if (side === TEMPLE_SIDE && Math.abs(mid - TEMPLE_ON.s) < 30) continue;
      const free = [-w / 2, 0, w / 2].every((e) => [0, deep].every((d) => {
        const p = at(mid + e, side * (front + d));
        return clearOfRoads(p.x, p.z, 0.8) && !inCampus(p.x, p.z);
      }));
      if (!free) continue;
      if (kind === 'house') {
        const p = at(mid, side * (front + deep / 2));
        const h = house(mid, p.x, p.z, p.yaw - (side * Math.PI) / 2, w, deep);
        houses.push(h);
        // whoever is in there came by something
        if (random() < 0.34) {
          const q = at(mid + (random() - 0.5) * (w - 4), side * (front - 1.75));
          const what = random();
          if (!isOpen(mid)) parked.push({ kind: what < 0.5 ? 'car' : what < 0.86 ? 'auto' : 'lorry', s: mid, x: q.x, z: q.z, yaw: q.yaw + (random() < 0.5 ? 0 : Math.PI), paint: Math.floor(random() * 6) });
        }
      } else if (kind === 'wall') {
        const [a, b] = [at(mid - w / 2, side * front), at(mid + w / 2, side * front)];
        yards.push({ s: mid, a: [a.x, a.z], b: [b.x, b.z], paint: pick(['#d8d2c4', '#cfc9ba', '#e2dccb', '#b9c3b6', '#d6b9a0']), flowers: random() < 0.55 });
        const t = at(mid, side * (front + 3.4));
        green.push({ x: t.x, z: t.z, s: mid });
      } else {
        for (let e = 0; e < w - 3; e += 5) {
          const t = at(mid - w / 2 + 2 + e, side * (front + 1.6 + random() * 5));
          green.push({ x: t.x, z: t.z, s: mid });
        }
        if (random() < 0.14) {
          const c = at(mid, side * (front - 1.9));
          cows.push({ x: c.x, z: c.z, s: mid, yaw: random() * 6.28, tone: random() });
        }
      }
    }
  }
  // the last of the village road, before it meets the service road: shops on both sides
  for (const side of [1, -1] as const) {
    let on = VILLAGE.path.reduce((n, p, i) => (p[0] > SHOPS_FROM ? VILLAGE.cum[i] : n), 0);
    while (on < VILLAGE.length) {
      const w = 5.2 + random() * 3;
      const deep = 5.5 + random() * 1.5;
      const p = roadAt(VILLAGE, on + w / 2, { x: 0, z: 0, yaw: 0 });
      on += w + 0.5 + random();
      const off = 11 + deep / 2;
      const [x, z] = [p.x + Math.cos(p.yaw) * side * off, p.z - Math.sin(p.yaw) * side * off];
      if (p.x < -309 || inCampus(x, z, 6)) continue;
      const h = house(along(x, z).s, x, z, p.yaw - (side * Math.PI) / 2, w, deep);
      houses.push({ ...h, floors: Math.min(2, h.floors), below: 1, shed: h.shed });
    }
  }
  return { houses, yards, green, parked, cows };
})();

/** Masts of the telephone people, red and white, over the roofs of each village */
export const MASTS: ReadonlyArray<{ s: number; x: number; z: number; high: number }> = ([[1010, -44], [1690, 41], [2085, -40], [2890, 46], [3270, -43], [3990, 44], [4330, -47]] as const).flatMap(([s, d]) => {
  const p = at(s, d);
  return clearOfRoads(p.x, p.z, 2) && !inCampus(p.x, p.z, 8) && Math.abs(s - FINISH) > 60 ? [{ s, x: p.x, z: p.z, high: 21 + ((s * 7) % 8) }] : [];
});
/** Poles with wires down one side of every village */
export const POLES: ReadonlyArray<{ s: number; x: number; z: number; yaw: number; next: boolean }> = TOWNS.flatMap(([a, b]) => {
  const out: Array<{ s: number; x: number; z: number; yaw: number; next: boolean }> = [];
  for (let s = a + 30; s < Math.min(b - 30, LENGTH); s += 30) {
    const p = at(s, -(sideLimit(s, -1) + 0.9));
    if (clearOfRoads(p.x, p.z, -0.6)) out.push({ s, x: p.x, z: p.z, yaw: p.yaw, next: false });
  }
  return out.map((p, i) => ({ ...p, next: i + 1 < out.length && out[i + 1].s - p.s < 31 }));
});
