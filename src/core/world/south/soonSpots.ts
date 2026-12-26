import type { P2 } from '../geo';
import { BACK_GATE } from '../layout';
import { BARRICADES, HOSPITAL, SIDE_MOUTHS, atCollege } from './avenue';
import { YARD } from './yard';

/**
 * "Building in progress": where the surroundings stop for now. Shut doors, booms, walls you only see over and the barricades each say so as you come
 * near (ui/SoonNotice.tsx), so that nobody takes them for empty. HTML only: no geometry, no collider, no draw call. **No votes here**, unlike
 * the teases (world/teases.ts): Preview and the live site share one vote store, and a card in it is there for good.
 * When a place opens, take its line out here and its words out of the dictionary (`soon.places`). Pure: verify walks up to every one
 */
export const SOON_IDS = ['gate', 'eastRoad', 'westRoad', 'hospital', 'college', 'temple', 'garden', 'canteen', 'court', 'wing', 'backGate'] as const;
export type SoonId = (typeof SOON_IDS)[number];
export interface SoonSpot {
  id: SoonId;
  /** what is not finished, from end to end: a front, a boom, a wall. The notice shows within `reach` of it */
  from: P2;
  to: P2;
  reach: number;
}

const face = HOSPITAL.x - HOSPITAL.deep;
export const SOON_SPOTS: readonly SoonSpot[] = [
  { id: 'gate', from: BARRICADES.from, to: BARRICADES.to, reach: 4 },
  { id: 'eastRoad', from: SIDE_MOUTHS.east[0], to: SIDE_MOUTHS.east[1], reach: 3.2 },
  { id: 'westRoad', from: SIDE_MOUTHS.west[0], to: SIDE_MOUTHS.west[1], reach: 3.2 },
  // its whole face: the doors on the deck and those on both yards
  { id: 'hospital', from: [face, 69], to: [face, 127], reach: 4 },
  { id: 'college', from: atCollege(-14, 0), to: atCollege(14, 0), reach: 4.4 },
  // the shut shrine and the open hall beside it
  { id: 'temple', from: [-27.3, 153.8], to: [-27.3, 158.4], reach: 4.4 },
  // over the forecourt's low wall
  { id: 'garden', from: [-46.3, 141.6], to: [-46.3, 149.4], reach: 2.6 },
  { id: 'canteen', from: [YARD.canteen.x0 + 1.4, YARD.canteen.counter[0]], to: [YARD.canteen.x1 - 1.4, YARD.canteen.counter[0]], reach: 3.6 },
  { id: 'court', from: [24, 65.4], to: [28.4, 65.4], reach: 3.6 },
  // the east wing's blue pilasters behind the palms, the north wing's bowed end
  { id: 'wing', from: [36, 40], to: [34, 54.6], reach: 3.6 },
  { id: 'wing', from: [25.2, 25], to: [25.8, 31], reach: 2.8 },
  { id: 'backGate', from: BACK_GATE.door, to: BACK_GATE.foot, reach: 2.6 },
];

/** From a point to the nearest bit of a spot's line */
export function soonDistance({ from: [ax, az], to: [bx, bz] }: SoonSpot, x: number, z: number): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/** How much further than its reach one has to go before a notice counts as left: a step to and fro at the edge never makes it blink */
export const SOON_HOLD = 1.4;

/** The place whose notice shows here. The same object for as long as one stays (`was`), so nothing re-renders */
export function soonNear(x: number, z: number, was: SoonSpot | null = null): SoonSpot | null {
  if (was && soonDistance(was, x, z) < was.reach + SOON_HOLD) return was;
  let best: SoonSpot | null = null;
  let nearest = Infinity;
  for (const s of SOON_SPOTS) {
    const d = soonDistance(s, x, z);
    if (d < s.reach && d < nearest) {
      nearest = d;
      best = s;
    }
  }
  return best;
}
