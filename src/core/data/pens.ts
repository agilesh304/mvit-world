import type { TwoVoices } from './types';

export type PenId = 'ballpoint' | 'gel' | 'metal' | 'marker';

export interface PenSpec {
  id: PenId;
  name: TwoVoices;
  feel: TwoVoices;
  /** 1 = the starter pen */
  mass: number;
  /** Half the length and the radius, in world units */
  half: number;
  radius: number;
  /** Moment of inertia as a share of mass * half^2: a plain rod has 0.33, less weight in the ends spins more easily */
  inertia: number;
  /** Friction on stone */
  grip: number;
  /** Canteen Coins. 0 = everyone has it */
  price: number;
  /** Bench Rank (index in BENCH_RANKS) that gives the pen away for free */
  rank: number;
  /** Barrel for the left and the right player */
  ink: [string, string];
  /** 0 to 5, for the cards in the lobby */
  stats: { weight: number; spin: number; grip: number };
}

/**
 * Four ways to fight, not four steps of better: `npm run verify` plays them against each other and fails if one dominates.
 */
export const PENS: PenSpec[] = [
  {
    id: 'ballpoint', mass: 1.02, half: 0.15, radius: 0.0145, inertia: 0.33, grip: 0.275, price: 0, rank: 0, ink: ['#2456b8', '#c22349'],
    name: { general: 'Campus Ballpoint', local: 'Campus Ballpoint' },
    feel: { general: 'Balanced. Does what you ask of it.', local: 'Exam ku um idhu thaan, fight ku um idhu thaan.' },
    stats: { weight: 2, spin: 3, grip: 3 },
  },
  {
    id: 'gel', mass: 1.02, half: 0.168, radius: 0.0135, inertia: 0.22, grip: 0.335, price: 60, rank: 2, ink: ['#1f9aa8', '#d4578f'],
    name: { general: 'Gel Spinner', local: 'Gel Spinner' },
    feel: { general: 'Long, with a rubber grip and no weight in its ends. Turns like a fan.', local: 'Rubber grip, long reach. Suthuna fan maadhiri.' },
    stats: { weight: 2, spin: 5, grip: 5 },
  },
  {
    id: 'metal', mass: 1.1, half: 0.145, radius: 0.0145, inertia: 0.3, grip: 0.25, price: 120, rank: 3, ink: ['#9aa5ad', '#b98a3c'],
    name: { general: 'Heavy Metal Clicker', local: 'Metal Clicker' },
    feel: { general: 'Dense and polished. Rams hard, and slides when it is hit.', local: 'Adi semma weight. Aana polish, so vazhukkum.' },
    stats: { weight: 5, spin: 3, grip: 1 },
  },
  {
    id: 'marker', mass: 1.1, half: 0.134, radius: 0.0225, inertia: 0.36, grip: 0.262, price: 180, rank: 4, ink: ['#23282c', '#4e8a48'],
    name: { general: 'Thick Marker Tank', local: 'Marker Tank' },
    feel: { general: 'Short and thick. Hard to hook, and hard to turn.', local: 'Board la irundhu straight ah bench ku. Suthi vida mudiyaadhu.' },
    stats: { weight: 4, spin: 1, grip: 2 },
  },
];

export const penById = (id: string): PenSpec => PENS.find((p) => p.id === id) ?? PENS[0];
export const isPen = (id: unknown): id is PenId => PENS.some((p) => p.id === id);

export interface BenchRank {
  xp: number;
  title: TwoVoices;
}

/** Titles on the profile card, by experience */
export const BENCH_RANKS: BenchRank[] = [
  { xp: 0, title: { general: 'New on the Bench', local: 'Pudhu Admission' } },
  { xp: 80, title: { general: 'First Bencher', local: 'First Bench' } },
  { xp: 220, title: { general: 'Middle Bencher', local: 'Middle Bench' } },
  { xp: 480, title: { general: 'Last Bencher', local: 'Last Bench Gethu' } },
  { xp: 900, title: { general: 'Bench Captain', local: 'Bench Captain' } },
  { xp: 1600, title: { general: 'Pen Fight Champion', local: 'Pen Fight Thalaivar' } },
];

export function rankOf(xp: number): number {
  let r = 0;
  while (r + 1 < BENCH_RANKS.length && xp >= BENCH_RANKS[r + 1].xp) r++;
  return r;
}

/** Share of the way to the next title, 1 at the top */
export function rankProgress(xp: number): number {
  const r = rankOf(xp);
  const next = BENCH_RANKS[r + 1];
  return next ? (xp - BENCH_RANKS[r].xp) / (next.xp - BENCH_RANKS[r].xp) : 1;
}
