import { HIDING_SPOTS, FIND_REACH, PATTANI, type HidingSpot } from '../world/pattani';
import { cuePattani } from '../world/pattaniCues';
import { createMission } from './MissionScene';
import type { MissionRun, MissionSpec } from './mission';
import type { ActivitySession } from './types';

/**
 * Kutty Is Missing: Prof. Bora's knitted elephant has gone from his dashboard. Started in person, by talking to him in West Parking.
 * Each run hides Kutty in one of six spots (pattani.ts), never the one of the run before. No beacon, no arrow: only the hint on the card,
 * his glances and a sparkle over the spot. `npm run verify` walks every spot there and back against its limit
 */
export const LOST_ELEPHANT_ID = 'lost-elephant';
/** How close to him counts as handing it back */
export const RETURN_REACH = 2.0;
/** The same for every spot: the far ones are a longer walk, the near ones are better hidden */
export const LOST_ELEPHANT_SECONDS = 60;

const routeTo = (spot: HidingSpot): MissionSpec => ({
  seconds: LOST_ELEPHANT_SECONDS,
  steps: [
    {
      id: 'find',
      target: { at: [spot.x, spot.z] },
      reach: FIND_REACH,
      hidden: true,
      objective: spot.hint,
      arrived: {
        title: { general: 'Found Kutty!', local: 'Kutty kedachaachu!' },
        body: { general: 'A little dusty, perfectly fine. Take it back to Prof. Bora.', local: 'Konjam dust, aana safe. Bora Sir kitta thirumba kondu po.' },
      },
    },
    {
      id: 'return',
      target: { at: [PATTANI.x, PATTANI.z] },
      reach: RETURN_REACH,
      objective: { general: 'Take Kutty back to Prof. Bora', local: 'Kutty ah Bora Sir kitta kudu' },
      arrived: {
        title: { general: 'Prof. Bora is overjoyed', local: 'Bora Sir semma happy' },
        body: {
          general: 'He hugs Kutty, puts it back on the dashboard and gives you one very formal thumbs-up.',
          local: 'Kutty ah katti pidichu dashboard la vechaaru. Oru romba serious thumbs-up kooda kuduthaaru!',
        },
      },
    },
  ],
});

/** One route per hiding spot, in the order of HIDING_SPOTS */
export const LOST_ELEPHANT_ROUTES: readonly MissionSpec[] = HIDING_SPOTS.map(routeTo);

export const lostElephant = createMission({
  id: LOST_ELEPHANT_ID,
  title: { general: 'Kutty Is Missing', local: 'Kutty Kaanom' },
  pitch: {
    general: 'Prof. Bora has lost the little knitted elephant that rides on his dashboard. He will not say a word about it, but his face says everything. Find Kutty and bring it back.',
    local: 'Bora Sir oda dashboard yaanai Kutty kaanom. Avar oru vaarthai kooda pesa maattaaru, aana mugathula ellaame theriyum. Thedi kondu vaa!',
  },
  startsAt: {
    general: 'Starts in West Parking: talk to Prof. Bora beside his green car.',
    local: 'West Parking la green car pakkathula Bora Sir kitta po, start aagum.',
  },
  reward: { coins: 30, paidPerDay: 2, milestone: 'car-key' },
  spec: LOST_ELEPHANT_ROUTES,
  onStep: (step) => cuePattani(step.id === 'find' ? 'found' : 'thanks'),
});

/** Where the errand stands, for the scene in West Parking: which spot, and whether Kutty is still hidden (0) or carried (1) */
export function lostElephantState(session: ActivitySession | null): { spot: HidingSpot; step: number } | null {
  if (session?.plugin.id !== LOST_ELEPHANT_ID) return null;
  const route = session.memory.route;
  const run = session.memory.run as MissionRun | undefined;
  if (typeof route !== 'number' || !run || run.phase !== 'running') return null;
  return { spot: HIDING_SPOTS[route], step: run.step };
}
