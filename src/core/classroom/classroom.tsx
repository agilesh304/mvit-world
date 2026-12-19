import { Suspense, lazy, type FC } from 'react';
import type { ActivityPlugin, ActivitySceneProps } from '../activities/types';
import { ClassroomOverlay } from '../../ui/classroom/ClassroomOverlay';
import { CLASS_ORIGIN, ROOM } from './classroomLayout';

export const CLASSROOM_ID = 'classroom';

/** The room is its own chunk: nobody who never goes to class downloads it */
const LazyRoom = lazy(() => import('./ClassroomWorld'));

const ClassScene: FC<ActivitySceneProps> = (props) => (
  <Suspense fallback={null}>
    <LazyRoom {...props} />
  </Suspense>
);

/**
 * The Main Block classroom: the first interior. Entered at the Main Block's glass doors ("Go to Class"), behind a curtain: the campus sleeps
 * with nothing kept (`hibernate: 'indoor'`), the player waits at the doors (`immersive`), the room borrows the camera. From the door: the
 * Digital Board (Concept of the Day) or the back bench (Last Bench Dodge). Never pays coins.
 */
export const classroom: ActivityPlugin = {
  id: CLASSROOM_ID,
  kind: 'arena',
  status: 'open',
  title: { general: 'Main Block Classroom', local: 'Main Block Classroom' },
  pitch: {
    general: 'The first room inside the Main Block: the Concept of the Day on the Digital Board, and Last Bench Dodge at the back bench.',
    local: 'Main Block ulla first room: Digital Board la indha naal concept, last bench la Last Bench Dodge.',
  },
  startsAt: { general: 'Main Block glass doors', local: 'Main Block glass door kitta' },
  immersive: true,
  hibernate: 'indoor',
  // the room's footprint in the world; a place with no sides
  arena: { site: { position: [CLASS_ORIGIN[0], CLASS_ORIGIN[1], CLASS_ORIGIN[2] + ROOM.d / 2], rotationY: 0, width: ROOM.w, depth: ROOM.d }, teamSizes: [] },
  Scene: ClassScene,
  Overlay: ClassroomOverlay,
};
