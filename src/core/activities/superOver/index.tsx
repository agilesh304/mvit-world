import { Suspense, lazy, type FC } from 'react';
import type { ActivityPlugin, ActivitySceneProps } from '../types';
import { SuperOverOverlay } from '../../../ui/superOver/SuperOverOverlay';

export const SUPER_OVER_ID = 'super-over';

const LazyScene = lazy(() => import('./SuperOverScene'));
const Scene: FC<ActivitySceneProps> = (props) => (
  <Suspense fallback={null}>
    <LazyScene {...props} />
  </Suspense>
);

/**
 * Gully Cricket: Super Over (rules.ts), on the Sports Ground's cricket strip. Solo v1: six balls, two wickets, the day's target. Started in
 * person at the batter's stumps; the player waits beside the strip (`immersive`) and the camera stands behind the stumps. Leaving after a
 * won over pays the reward once, under its daily limit. Later: a friend bowls over the campus channel, a daily leaderboard
 */
export const superOver: ActivityPlugin = {
  id: SUPER_OVER_ID,
  kind: 'errand',
  status: 'open',
  title: { general: 'Gully Cricket: Super Over', local: 'Gully Cricket: Super Over' },
  pitch: {
    general: "Six balls, two wickets, one target. Time your shots on the Sports Ground's strip: keep it on the ground, or go big and risk the catch.",
    local: 'Aaru ball, rendu wicket, oru target. Sports Ground strip la timing pakka ah adi: keezha adi safe ah, illa lofted six, catch aana out!',
  },
  startsAt: {
    general: "At the batter's stumps on the Sports Ground's cricket strip.",
    local: 'Sports Ground cricket strip la batting stumps kitta.',
  },
  reward: { coins: 20, paidPerDay: 2 },
  immersive: true,
  Scene,
  Overlay: SuperOverOverlay,
};
