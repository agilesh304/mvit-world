import { groundLeague } from '../league/groundLeague';
import { lostElephant } from './lostElephant';
import { penFight } from './penFight';
import { teaRun } from './teaRun';
import type { ActivityPlugin } from './types';

/**
 * In the order of the board. To add an errand, write it like teaRun.ts and list it here. MVIT Ground League (core/league) took the place of
 * the old Clash Squad card: a scene of its own, entered through its lobby.
 */
const ACTIVITIES: ActivityPlugin[] = [
  penFight,
  teaRun,
  lostElephant,
  groundLeague,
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
