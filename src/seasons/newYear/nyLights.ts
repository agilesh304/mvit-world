import { ROTUNDA_SPEC } from '../../core/world/layout';
import type { P3 } from '../../core/world/geo';
import { NY_POOLS } from './sky';

/**
 * New Year's instances in the Christmas `fairy-lights` mesh (seasons/christmas/lights.ts): quads of no size until their uniforms wake them,
 * told apart by `iWake` = kind + slot / 100. Fast takes the first slots of every pool (`fast`), Full adds the rest (`extra`), so Fast's
 * `mesh.count` stops before Full's extras and its effects are a real subset.
 *
 *   5 wish lantern      iBulb.xyz the quad's place on the lantern, iTint.a its part (0 paper, 1 flame, 2 glow)
 *   6 shell or rocket   iBulb.xyz a direction on the ball, iTint.a its share of the quads (the first ones are the rising trail)
 *   7 chakkar           iBulb.xyz (angle, reach, lift)
 *   8 flower pot        iBulb.xyz a direction up the cone
 *   9 sparkler          iBulb.xyz a direction
 *  11 the year in bulbs on the Red Tower's halo (a plain bulb: iBulb.xyz is its place)
 *  12 the countdown ring on the Red Tower's halo, bulb i of 60 (iTint.a = i / 60)
 */
export interface NyBulb {
  p: P3;
  colour: string;
  size: number;
  wake: number;
  phase: number;
}
export const NY_KIND = { lantern: 5, shell: 6, chakkar: 7, pot: 8, sparkler: 9, year: 11, ring: 12 } as const;

/** 5 x 7 dot-matrix digits, rows top to bottom */
const DIGITS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

/**
 * The year sign stands on the front of the Red Tower's halo, facing the gate (+z): 23 columns by 7 rows. At the front, not on the middle of the
 * roof: from the ground the halo's front edge would cover it there (verify holds the line of sight from the courtyard to Central Park)
 */
export const YEAR_SIGN = {
  pitch: 0.36,
  bottom: ROTUNDA_SPEC.lanternTopY + 1.05,
  z: ROTUNDA_SPEC.position[2] + ROTUNDA_SPEC.haloRadius - 0.15,
  x: ROTUNDA_SPEC.position[0],
} as const;
/** The halo's ring of 60, just over the steel (build/mainBlock.ts: the halo at lanternTopY + 0.28) */
export const COUNTDOWN_RING = { r: ROTUNDA_SPEC.haloRadius, y: ROTUNDA_SPEC.lanternTopY + 0.42, count: 60 } as const;

export function yearBulbs(year: number): NyBulb[] {
  const text = String(year);
  const cols = text.length * 6 - 1;
  const out: NyBulb[] = [];
  [...text].forEach((ch, k) => {
    const rows = DIGITS[ch] ?? DIGITS['0'];
    rows.forEach((row, r) =>
      [...row].forEach((on, c) => {
        if (on !== '1') return;
        const col = k * 6 + c;
        out.push({
          p: [YEAR_SIGN.x + (col - (cols - 1) / 2) * YEAR_SIGN.pitch, YEAR_SIGN.bottom + (6 - r) * YEAR_SIGN.pitch, YEAR_SIGN.z],
          colour: k % 2 ? '#ffe7b0' : '#ffc24a',
          size: 0.29,
          wake: NY_KIND.year,
          phase: (col / cols) % 1,
        });
      })
    );
  });
  return out;
}

export function ringBulbs(): NyBulb[] {
  const [cx, , cz] = ROTUNDA_SPEC.position;
  // bulb 0 faces the gate, and they run clockwise seen from above
  return Array.from({ length: COUNTDOWN_RING.count }, (_, i) => {
    const a = Math.PI / 2 - (i / COUNTDOWN_RING.count) * Math.PI * 2;
    return { p: [cx + Math.cos(a) * COUNTDOWN_RING.r, COUNTDOWN_RING.y, cz + Math.sin(a) * COUNTDOWN_RING.r] as P3, colour: '#ffd27a', size: 0.3, wake: NY_KIND.ring, phase: i / COUNTDOWN_RING.count };
  });
}

/** Evenly over a ball (a golden-angle spiral) */
const ball = (i: number, n: number): P3 => {
  const y = 1 - (2 * (i + 0.5)) / n;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
};

function slotBulbs(kind: keyof typeof NY_POOLS, slot: number): NyBulb[] {
  const wake = (k: number) => k + slot / 100;
  if (kind === 'lantern')
    return [
      // the paper (a sky lantern is about a metre tall), the flame at its mouth, the warm glow round it; xy is an offset on screen
      { p: [0, 0, 0], colour: '#ff9a3c', size: 0.95, wake: wake(NY_KIND.lantern), phase: 0 },
      { p: [0, -0.32, 0.02], colour: '#fff0b0', size: 0.2, wake: wake(NY_KIND.lantern), phase: 0.5 },
      { p: [0, -0.08, -0.02], colour: '#ffb45a', size: 2.3, wake: wake(NY_KIND.lantern), phase: 1 },
    ];
  if (kind === 'shell' || kind === 'rocket') {
    const n = NY_POOLS.shell.quads;
    const s = kind === 'rocket' ? slot + NY_POOLS.shell.full : slot;
    return Array.from({ length: n }, (_, i) => ({ p: ball(i, n), colour: '#ffffff', size: 1, wake: NY_KIND.shell + s / 100, phase: i / n }));
  }
  if (kind === 'chakkar') {
    const n = NY_POOLS.chakkar.quads;
    return Array.from({ length: n }, (_, i) => ({ p: [(i / n) * Math.PI * 2, 0.22 + (i % 3) * 0.16, 0.12] as P3, colour: i % 3 ? '#ffd24a' : '#7dff8a', size: 0.09, wake: wake(NY_KIND.chakkar), phase: (i * 0.618) % 1 }));
  }
  if (kind === 'pot') {
    const n = NY_POOLS.pot.quads;
    return Array.from({ length: n }, (_, i) => {
      const a = i * 2.39996;
      const spread = 0.12 + ((i * 0.37) % 1) * 0.3;
      return { p: [Math.cos(a) * spread, 1, Math.sin(a) * spread] as P3, colour: i % 4 ? '#ffc84a' : '#ff6a3a', size: 0.1, wake: wake(NY_KIND.pot), phase: (i * 0.618) % 1 };
    });
  }
  const n = NY_POOLS.sparkler.quads;
  return Array.from({ length: n }, (_, i) => ({ p: ball(i, n), colour: i ? '#fff1c8' : '#fff8e0', size: i ? 0.05 : 0.16, wake: wake(NY_KIND.sparkler), phase: (i * 0.618) % 1 }));
}

/** Fast's instances, then Full's extras */
export function newYearBulbs(year: number): { fast: NyBulb[]; extra: NyBulb[] } {
  const fast: NyBulb[] = [...yearBulbs(year), ...ringBulbs()];
  const extra: NyBulb[] = [];
  for (const kind of ['lantern', 'shell', 'rocket', 'chakkar', 'pot', 'sparkler'] as const) {
    const pool = NY_POOLS[kind];
    for (let slot = 0; slot < pool.full; slot++) (slot < pool.fast ? fast : extra).push(...slotBulbs(kind, slot));
  }
  return { fast, extra };
}
