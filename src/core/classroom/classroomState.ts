import { createStore } from '../activities/store';
import type { Pose } from './classroomLayout';
import type { ClassView } from './framing';

/** Choices handed to the session (`start(classroom, options)`), kept in `session.memory` so a Canvas remount keeps them */
export interface ClassOptions {
  highDetail: boolean;
  /** the touch kit is on (a phone or `?touch=1`): the framing keeps the thumbs' corners free */
  touch: boolean;
}

/** Where the classroom's camera is: the door (two choices and Leave), the Digital Board, or the back bench */
export const classView = createStore<ClassView>('door');
/** The pose at the back bench (Last Bench Dodge's lean and duck); the bench's camera follows it */
export const classPose = createStore<Pose>('up');
/** True once the room is mounted and the camera stands in it: the curtain opens only then */
export const classReady = createStore(false);
/** The camera has (nearly) arrived at the view's shot: a card over the room fades in only then, never mid-glide */
export const classSettled = createStore(false);

/** What the overlay asks of App: leaving goes through the curtain (set up by App) */
export const classActs: { leave: () => void } = { leave: () => {} };
