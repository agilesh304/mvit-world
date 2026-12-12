import { CAMPUS_ANCHORS } from '../world/anchors';
import { lostElephant } from './lostElephant';
import { penFight } from './penFight';
import { teaRun } from './teaRun';
import type { ActivityPlugin } from './types';

/**
 * In the order of the board. To add an errand, write it like teaRun.ts and list it here. To open Clash Squad, give its entry a Scene and
 * set `status: 'open'`; nothing else in the app has to change.
 */
const ACTIVITIES: ActivityPlugin[] = [
  penFight,
  teaRun,
  lostElephant,
  {
    id: 'clash-squad',
    kind: 'arena',
    status: 'soon',
    title: { general: 'Stationery Clash Squad', local: 'Stationery Clash Squad' },
    pitch: {
      general: 'Room matches, 1v1 or 4v4, with pen fights and rubber-band shooters. Canteen Coins will buy your kit.',
      local: 'Last bench pen fight, ippo full ground la. 1v1, 4v4, rubber band shooter kooda. Coins ah sethu vai machi!',
    },
    arena: { site: CAMPUS_ANCHORS.CLASH_ARENA, teamSizes: [1, 4] },
  },
  {
    id: 'campus-tasks',
    kind: 'errand',
    status: 'soon',
    title: { general: 'Campus Tasks', local: 'Campus Velai' },
    pitch: {
      general: 'More errands around campus: hidden things to find, quiet missions and timed runs.',
      local: 'Record note thedanum, HOD kannula padaama poganum. Innum neraya velai varudhu.',
    },
  },
];

export const listActivities = (): readonly ActivityPlugin[] => ACTIVITIES;
export const getActivity = (id: string): ActivityPlugin | undefined => ACTIVITIES.find((a) => a.id === id);

export function registerActivity(plugin: ActivityPlugin): void {
  const i = ACTIVITIES.findIndex((a) => a.id === plugin.id);
  if (i >= 0) ACTIVITIES[i] = plugin;
  else ACTIVITIES.push(plugin);
}
