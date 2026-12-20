import { Suspense, lazy, type FC } from 'react';
import type { ActivityPlugin, ActivitySceneProps } from '../activities/types';
import { HallOverlay } from '../../ui/auditorium/HallOverlay';
import { HALL, HALL_ORIGIN } from './hallLayout';

export const HALL_ID = 'auditorium-stage';

/** The hall is its own chunk: nobody who never goes in downloads it */
const LazyHall = lazy(() => import('./HallWorld'));

const HallScene: FC<ActivitySceneProps> = (props) => (
  <Suspense fallback={null}>
    <LazyHall {...props} />
  </Suspense>
);

/**
 * The MVIT Auditorium: the second interior, the classroom's pattern. Entered at the veranda's middle doors, behind a curtain: the campus
 * sleeps with nothing kept (`hibernate: 'indoor'`), the player waits at the doors (`immersive`), the hall borrows the camera. MVIT Culturals,
 * Open Mic & Hype Stage: pick an act and keep the crowd's hype up for 24 seconds. Leaving with a passed act pays the reward, under its daily
 * limit (App: `finish({ outcome: 'won' })`)
 */
export const auditoriumStage: ActivityPlugin = {
  id: HALL_ID,
  kind: 'arena',
  status: 'open',
  title: { general: 'MVIT Culturals: Hype Stage', local: 'MVIT Culturals: Hype Stage' },
  pitch: {
    general: 'Open Mic night in the Auditorium. Pick an act, hit the beats, keep the crowd roaring for 24 seconds.',
    local: 'Auditorium la Open Mic! Act select pannu, beat ah correct ah adi, 24 second crowd ah gethu ah vechiru.',
  },
  startsAt: { general: 'Auditorium, middle doors', local: 'Auditorium middle door kitta' },
  immersive: true,
  hibernate: 'indoor',
  reward: { coins: 20, paidPerDay: 2 },
  arena: { site: { position: [HALL_ORIGIN[0], HALL_ORIGIN[1], HALL_ORIGIN[2] + HALL.d / 2], rotationY: 0, width: HALL.w, depth: HALL.d }, teamSizes: [] },
  Scene: HallScene,
  Overlay: HallOverlay,
};
