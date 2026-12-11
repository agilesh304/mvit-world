import type { TwoVoices } from '../../data/types';
import type { PenId } from '../../data/pens';
import { edgeRoom, tryFlick, type Flick, type PenBody } from './physics';

export type TierId = 'fresher' | 'hostel' | 'legend';

export interface BotTier {
  id: TierId;
  name: TwoVoices;
  pitch: TwoVoices;
  pen: PenId;
  /** Flicks it thinks through before it plays */
  ideas: number;
  /** Spread of the aim (radians) and of the power (share) */
  aim: number;
  force: number;
  /** Range of the grip: how far from the middle it holds the pen */
  grip: [number, number];
  /** How much it minds falling off by itself */
  care: number;
}

export const BOT_TIERS: BotTier[] = [
  {
    id: 'fresher', pen: 'ballpoint', ideas: 5, aim: 0.17, force: 0.2, grip: [0, 0.6], care: 0.4,
    name: { general: 'Fresher', local: 'Fresher' },
    pitch: { general: 'Keen, polite, and still learning where the edge is.', local: 'First week thaan. Edge enga nu innum theriyaadhu.' },
  },
  {
    id: 'hostel', pen: 'gel', ideas: 14, aim: 0.06, force: 0.09, grip: [0.35, 0.95], care: 0.9,
    name: { general: 'Hostel Pro', local: 'Hostel Pro' },
    pitch: { general: 'Plays after lights out. Loves an angled spin sweep.', local: 'Light off aana apram um practice. Spin sweep specialist.' },
  },
  {
    id: 'legend', pen: 'metal', ideas: 22, aim: 0.04, force: 0.07, grip: [0, 0.95], care: 1.2,
    name: { general: 'Bench Legend', local: 'Bench Legend' },
    pitch: { general: 'Four years on the last bench. Owns every edge.', local: 'Naalu varusham last bench. Edge la kooda balance pannuvaaru.' },
  },
];

export const tierById = (id: string): BotTier => BOT_TIERS.find((t) => t.id === id) ?? BOT_TIERS[0];

/** Small seeded generator, so a match can be replayed */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays ideas through in its head, a few per frame, and keeps the best */
export class BotMind {
  private best: Flick | null = null;
  private bestScore = -Infinity;
  private left: number;

  constructor(private readonly pens: readonly [PenBody, PenBody], private readonly me: 0 | 1, private readonly tier: BotTier, private readonly rand: () => number) {
    this.left = tier.ideas;
  }

  /** Returns the flick once it has made up its mind */
  think(ideas: number): Flick | null {
    for (; ideas > 0 && this.left > 0; ideas--, this.left--) this.consider(this.idea());
    return this.left > 0 ? null : this.withNerves(this.best ?? this.idea());
  }

  private idea(): Flick {
    const { rand, tier } = this;
    const mine = this.pens[this.me];
    const other = this.pens[this.me ? 0 : 1];
    const [g0, g1] = tier.grip;
    const grip = (g0 + rand() * (g1 - g0)) * (rand() < 0.5 ? -1 : 1);
    const spot = (rand() * 2 - 1) * 0.85 * other.spec.half;
    const tx = other.x + Math.cos(other.a) * spot - (mine.x + Math.cos(mine.a) * grip * mine.spec.half);
    const tz = other.z - Math.sin(other.a) * spot - (mine.z - Math.sin(mine.a) * grip * mine.spec.half);
    const len = Math.hypot(tx, tz) || 1;
    return { grip, dx: tx / len, dz: tz / len, power: 0.4 + rand() * 0.6 };
  }

  private consider(flick: Flick): void {
    const { pens, touched } = tryFlick(this.pens, this.me, flick);
    const mine = pens[this.me];
    const other = pens[this.me ? 0 : 1];
    const score =
      (other.fall ? 100 : 0) - (mine.fall ? 110 * this.tier.care : 0) + (touched ? 6 : 0) +
      (other.fall ? 0 : 30 * (0.5 - edgeRoom(other))) + (mine.fall ? 0 : 22 * this.tier.care * edgeRoom(mine));
    if (score > this.bestScore) {
      this.bestScore = score;
      this.best = flick;
    }
  }

  private withNerves(f: Flick): Flick {
    const { rand, tier } = this;
    const wobble = () => rand() + rand() - 1; // triangular, -1..1
    const turn = wobble() * tier.aim * 1.6;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return { grip: f.grip + wobble() * tier.aim, dx: f.dx * c - f.dz * s, dz: f.dx * s + f.dz * c, power: Math.max(0.2, Math.min(1, f.power * (1 + wobble() * tier.force * 1.6))) };
  }
}
