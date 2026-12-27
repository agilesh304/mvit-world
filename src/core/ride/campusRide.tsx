import { Suspense, lazy, type FC } from 'react';
import type { ActivityOverlayProps, ActivityPlugin, ActivitySceneProps } from '../activities/types';
import type { RideVehicleId } from './rideRules';
import type { RideView } from './rideLive';

export const RIDE_ID = 'campus-ride';

/** What App hands the ride as it starts it */
export interface RideOptions {
  shadows: boolean;
  touch: boolean;
  /** the player's own colours, on the arms over the bars and on the rider seen from behind */
  shirt: string;
  skin: string;
  /** the pictures' and films' staging (`?play=ride`, Preview only): a vehicle and view, off at once, the same traffic every time, ridden by itself */
  vehicle?: RideVehicleId;
  view?: RideView;
  autostart?: boolean;
  seed?: number;
  bot?: boolean;
  bell?: number;
}

/** Seconds the reward's record is kept with (it is for reaching the goals, not for being quick) */
export const RIDE_PAID = { seconds: 60 } as const;

/** Its own chunk: nobody who never rides downloads it */
const LazyScene = lazy(() => import('./RideScene'));
const LazyHud = lazy(() => import('../../ui/ride/RideHUD'));
const Scene: FC<ActivitySceneProps> = (props) => (
  <Suspense fallback={null}>
    <LazyScene {...props} />
  </Suspense>
);
const Overlay: FC<ActivityOverlayProps> = (props) => (
  <Suspense fallback={null}>
    <LazyHud {...props} />
  </Suspense>
);

/**
 * The Campus Ride, "8:25 Rush": five minutes to the bell, a scooter or an auto that is all yours to drive (drive.ts), and the whole campus to drive it
 * on; an arrow says the way to the next errand (roads.ts, rideRules.ts). Entered at the stand by the Main Gate, behind the curtain. The campus stays up in its morning light, only its
 * people and animals are away (`hibernate: 'campus'`); the player waits where they stood (`immersive`) and the ride borrows the camera
 */
export const campusRide: ActivityPlugin = {
  id: RIDE_ID,
  kind: 'errand',
  status: 'open',
  title: { general: 'Campus Ride: 8:25 Rush', local: 'Campus Ride: 8:25 Rush' },
  pitch: {
    general: 'Bell at 8:30. Take a scooter or an auto and drive it yourself, anywhere on campus. Follow the arrow to each stop, and pass the traffic close for points.',
    local: '8:30 ku bell. Scooter illa auto eduthukko, campus full ah nee dhaan ottura. Arrow paathu stop ku po, vandi pakkathula nuzhanju points edu!',
  },
  reward: { coins: 30, paidPerDay: 1 },
  startsAt: { general: 'the scooter stand by the Main Gate', local: 'Main Gate kitta scooter stand' },
  immersive: true,
  hibernate: 'campus',
  Scene,
  Overlay,
};
