import { groundLeague } from '../league/groundLeague';
import { classroom } from '../classroom/classroom';
import { auditoriumStage } from '../auditorium/hall';
import { campusRide } from '../ride/campusRide';
import { superOver } from './superOver';
import { lostElephant } from './lostElephant';
import { oruKal } from './oruKal';
import { penFight } from './penFight';
import { teaRun } from './teaRun';
import { arrearRun } from './arrearRun';
import { ARREARS_ID } from './arrears';
import type { ActivityPlugin } from './types';
import { DEV_FLAGS, type DevFlags } from '../devFlags';
import { HALL_ID } from '../auditorium/hall';
import { SUPER_OVER_ID } from './superOver';

/**
 * In the order of the board. To add an errand, write it like teaRun.ts and list it here. MVIT Ground League (core/league) took the place of
 * the old Clash Squad card: a scene of its own, entered through its lobby.
 */
/** Sneak peeks: announced, not built. The board gives each a vote (data/hype.ts) under this id */
const soon = (id: string, title: ActivityPlugin['title'], pitch: ActivityPlugin['pitch']): ActivityPlugin => ({ id, kind: 'errand', status: 'soon', title, pitch });

const ACTIVITIES: ActivityPlugin[] = [
  penFight,
  campusRide,
  arrearRun,
  teaRun,
  lostElephant,
  oruKal,
  superOver,
  groundLeague,
  classroom,
  auditoriumStage,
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
  soon('gate-sprint', { general: '8:55 AM Gate Sprint', local: '8:55 Gate Ottam' }, { general: 'Five minutes to the bell and the gate is closing. Run, dodge, clip the ID on.', local: 'Bell adika anju nimisham. Gate close aaga pogudhu, ID podu, odu!' }),
  soon('surprise-viva', { general: 'Surprise Viva', local: 'Thideer Viva' }, { general: 'A lecturer stops you in the corridor. Quick questions, quicker answers.', local: 'Corridor la sir nikka vechutaaru. Kelvi varum, badhil ready ah?' }),
  soon('bora-drive', { general: "Prof. Bora's Car Drive", local: 'Bora Sir Car Drive' }, { general: 'The lime hatchback, the campus road, and a spare key he has not missed yet.', local: 'Pachai car, campus road, spare key unga kitta. Bora Sir ku sollaadheenga.' }),
  soon('dept-turf', { general: 'Dept Turf War', local: 'Dept Area Gethu' }, { general: 'Paint the campus in your department colours, one block at a time.', local: 'CSE ah, MECH ah? Unga dept colour la campus ah nerappu!' }),
  soon('canteen-rush', { general: 'Canteen Rush', local: 'Canteen Koottam' }, { general: 'Interval bell. Forty students, one counter, and you are serving.', local: 'Interval vittaachu. Naapadhu per, orey counter, nee thaan Anna!' }),
];

export const listActivities = (): readonly ActivityPlugin[] => ACTIVITIES;

/** Parked prototypes (core/devFlags.ts): registered, so a session and verify still find them, but on the board only behind their flag */
const PARKED: Readonly<Record<string, keyof DevFlags>> = { [HALL_ID]: 'hall', [SUPER_OVER_ID]: 'cricket' };
/** What the Campus Board shows: every activity but a parked prototype whose flag is off, and Arrear Clearance only while New Year is on */
export const boardActivities = (flags: DevFlags = DEV_FLAGS, newYear = false): readonly ActivityPlugin[] =>
  ACTIVITIES.filter((a) => (a.id === ARREARS_ID ? newYear : !(a.id in PARKED) || flags[PARKED[a.id]]));
export const getActivity = (id: string): ActivityPlugin | undefined => ACTIVITIES.find((a) => a.id === id);

export function registerActivity(plugin: ActivityPlugin): void {
  const i = ACTIVITIES.findIndex((a) => a.id === plugin.id);
  if (i >= 0) ACTIVITIES[i] = plugin;
  else ACTIVITIES.push(plugin);
}
