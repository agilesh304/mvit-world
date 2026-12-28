import { BENCH_REACH, PEN_BENCH } from './penBench';
import { SEATS, SIT_REACH } from './seats';
import { NEWS_STANDS, SMALL_CANTEEN_SITE, STAND_REACH, atCanteen, onVeranda } from './newsStands';
import { HORN_SPOT, PATTANI } from './pattani';
import { LEAGUE_SPOT } from '../league/arenaLayout';
import { SHERU_AT, SHERU_TALK_RANGE, VIP_BOX, VIP_ON, vipWorld } from './vipCorner';
import { CLASS_DOOR_SPOT } from '../classroom/classroomLayout';
import { CRICKET_SPOT } from '../activities/superOver/layout';
import { DEV_FLAGS } from '../devFlags';
import { POSTCARD_SPOT } from './playables';
import { RIDE_STAND } from '../ride/stand';
import { BOARD_SPOT, LIFT_SPOT } from './build/mainBlock/lobbyPlan';

/**
 * Everything on campus that answers when you walk up to it. `sit` takes a seat (seats.ts), `horn` and `pattani` belong to Prof. Bora's
 * car in West Parking (pattani.ts), the others open a window (`league`: the Ground League desk on the Sports Ground's west rim)
 */
export type SpotAction = 'tomorrow' | 'paper' | 'canteen' | 'board' | 'pens' | 'sit' | 'horn' | 'pattani' | 'wear-id' | 'feed' | 'pat' | 'league' | 'wish' | 'bell' | 'rain' | 'petition' | 'classroom' | 'cricket' | 'ride' | 'ride-scooter' | 'ride-auto' | 'ride-moto' | 'rush' | 'get-off' | 'ride-home' | 'hop-on' | 'hop-off' | 'sleigh-board' | 'sleigh-again' | 'sleigh-off' | 'sleigh-gift' | 'celebrate' | 'postcard' | 'pongal' | 'directory' | 'lift' | 'parcel';
/**
 * `wear-id` is never a place: App offers it while a guard asks for the ID (guardWatch.ts). `feed` and `pat` follow Biscuit, the canteen
 * dog, wherever it is (world/dog.ts): App offers them next to it. `wish` (the day's first star) and `bell` are the Christmas tree's, offered
 * while the season's layer says the player is at it (seasons/festive.ts). `rain` (Make It Rain, for show only) and `petition` (the locked box)
 * are Sheru Bhai's VIP corner: him on his sofa in the gazebo, the box at the garden's front steps (vipCorner.ts). `classroom` is the Main
 * Block's glass doors: Go to Class (core/classroom), beside the "Opening soon" tease. `cricket` is the parked Super Over's stumps, only with `?cricket=1`
 * (core/devFlags.ts). `ride` is offered next to a cycle the player can take, `ride-scooter`, `ride-auto` and `ride-moto` next to those
 * (world/bicycle.ts: the West Parking stand, the pair by the Main Gate, or their own left somewhere), `get-off` all the while they ride, and `ride-home` in its place out on the highway (core/highway). `rush` is the Campus Ride's stand by
 * the Main Gate (core/ride/stand.ts). `postcard` is the courtyard's
 * photo spot (playables.ts): the camera, already lined up on the Buddha and the red tower. `pongal` is the clay pot's, offered while Pongal's
 * layer says the player is at it (seasons/pongal/bridge.ts): a shout, and it boils over. `directory` and `lift` are in the main block's lobby: the
 * board beside the inner column and the twin lifts, each with its window (ui/mainBlock). `parcel` is never in the list: App offers it at the lobby's
 * reception through Christmas week (seasons/christmas/fun.ts, lobbyPlan.ts DESK_SPOT), and `tomorrow` (Tomorrow's MVIT Daily) from Dec 30: never
 * both (seasons/newYear/reception.ts)
 */
export type WindowId = Exclude<SpotAction, 'sit' | 'horn' | 'pattani' | 'wear-id' | 'feed' | 'pat' | 'wish' | 'bell' | 'rain' | 'petition' | 'classroom' | 'cricket' | 'ride' | 'ride-scooter' | 'ride-auto' | 'ride-moto' | 'rush' | 'get-off' | 'ride-home' | 'hop-on' | 'hop-off' | 'sleigh-board' | 'sleigh-again' | 'sleigh-off' | 'sleigh-gift' | 'celebrate' | 'postcard' | 'pongal'> | 'nodues';

export interface Spot {
  action: SpotAction;
  /** The point you walk up to */
  x: number;
  z: number;
  reach: number;
}

const SY = SMALL_CANTEEN_SITE.position[1];
const [ANNA_X, ANNA_Z] = atCanteen(0.62, -0.26);
const [COUNTER_X, COUNTER_Z] = atCanteen(-0.2, SMALL_CANTEEN_SITE.depth / 2);

/** Counter measured from the middle of the site: `front` is the edge where customers stand */
export const CANTEEN_COUNTER = { width: SMALL_CANTEEN_SITE.width, height: 0.94, back: 0.17, front: SMALL_CANTEEN_SITE.depth / 2 };
const [STAND_X, STAND_Z] = atCanteen(-0.2, SMALL_CANTEEN_SITE.depth / 2 + 1.05);
/**
 * Where the player stands to order: a step back from the counter, facing it. Opening the menu moves them here, so the hand-off (the arm
 * reaching over the counter) never goes into the counter and the follow camera behind them stays out from under the stall's roof
 */
export const CANTEEN_STAND = { position: [STAND_X, SY + 0.9, STAND_Z] as [number, number, number], yaw: Math.atan2(-(COUNTER_X - STAND_X), -(COUNTER_Z - STAND_Z)) };
/** Behind the counter, beside the menu. NPC feet are drawn 0.06 above their anchor */
export const ANNA_SPOT: [number, number, number] = [ANNA_X, SY - 0.06, ANNA_Z];
/** The regular, at the corner of the shed where the corridor opens to the avenue */
export const REGULAR_SPOT: [number, number, number] = [2.35, SY - 0.06, -68.05];

/** On the veranda wall, in the last bay before the canteen */
export const CAMPUS_BOARD = { position: onVeranda(-16.15, 2.2), rotationY: 0, width: 1.6, height: 1.2, bottom: 0.85 };

/** Bat a Super Over, at the batter's stumps: a dev-only spot (`?cricket=1`) */
export const CRICKET_DEV_SPOT: Spot = { action: 'cricket', x: CRICKET_SPOT.x, z: CRICKET_SPOT.z, reach: CRICKET_SPOT.reach };

export const SPOTS: Spot[] = [
  ...NEWS_STANDS.map(({ position: [x, , z] }): Spot => ({ action: 'paper', x, z, reach: STAND_REACH })),
  { action: 'canteen', x: COUNTER_X, z: COUNTER_Z, reach: 2.2 },
  { action: 'board', x: CAMPUS_BOARD.position[0], z: CAMPUS_BOARD.position[2] + 0.5, reach: 2 },
  { action: 'pens', x: PEN_BENCH.x, z: PEN_BENCH.z, reach: BENCH_REACH },
  ...SEATS.map(({ x, z }): Spot => ({ action: 'sit', x, z, reach: SIT_REACH })),
  { action: 'horn', x: HORN_SPOT.x, z: HORN_SPOT.z, reach: HORN_SPOT.reach },
  { action: 'pattani', x: PATTANI.x, z: PATTANI.z, reach: PATTANI.reach },
  { action: 'league', x: LEAGUE_SPOT.x, z: LEAGUE_SPOT.z, reach: LEAGUE_SPOT.reach },
  { action: 'classroom', x: CLASS_DOOR_SPOT.x, z: CLASS_DOOR_SPOT.z, reach: CLASS_DOOR_SPOT.reach },
  { action: 'directory', ...BOARD_SPOT },
  { action: 'lift', ...LIFT_SPOT },
  { action: 'postcard', x: POSTCARD_SPOT.x, z: POSTCARD_SPOT.z, reach: POSTCARD_SPOT.reach },
  { action: 'rush', x: RIDE_STAND.x, z: RIDE_STAND.z, reach: RIDE_STAND.reach },
  // the Super Over prototype is parked for its 3D rebuild: its stumps answer only with `?cricket=1` (core/devFlags.ts)
  ...(DEV_FLAGS.cricket ? [CRICKET_DEV_SPOT] : []),
  ...(VIP_ON
    ? [
        { action: 'rain', x: SHERU_AT[0], z: SHERU_AT[1], reach: SHERU_TALK_RANGE } as Spot,
        { action: 'petition', x: vipWorld(VIP_BOX)[0], z: vipWorld(VIP_BOX)[1], reach: 1.2 } as Spot,
      ]
    : []),
];

export function spotNear(x: number, z: number): SpotAction | null {
  let best: SpotAction | null = null;
  let nearest = Infinity;
  for (const s of SPOTS) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < s.reach && d < nearest) {
      nearest = d;
      best = s.action;
    }
  }
  return best;
}
