import { MATCH, GEAR } from './leagueRules';
import { bodyTop, chestY, lineClear, type Athlete, type MatchState } from './leagueMatch';

/**
 * The sticky aim: which student of the other team the crosshair is locked on, and how far the view turns by itself to stay on them.
 * Plain numbers, so `npm run verify` follows a walking target with it. MatchScene adds the turn to `leagueAim`, like a hand would.
 *
 * A lock needs a clear line from the lens and a place inside `cone`; it then holds out to the wider `keep`, and for `LOCK.lost` seconds
 * behind cover. It follows the target's walk round the player (`follow`) and closes what is left at `firing` (or `idle`) per second.
 * A hand that turns the view quickly always wins: the pull fades out with its speed
 */
export interface LockTune {
  /** radians from the middle of the picture: to take a lock, and to keep one */
  cone: number;
  keep: number;
  /** pull towards the target, per second, with Splash held and without */
  firing: number;
  idle: number;
  /** share of the target's own movement across the view that the view takes along, with Splash held and without */
  follow: number;
  followIdle: number;
  /** cone of the aim help on a release */
  assist: number;
}

export const LOCK = {
  touch: { cone: 0.3, keep: 0.42, firing: 8, idle: 2, follow: 0.9, followIdle: 0.45, assist: 0.26 } as LockTune,
  // a mouse is only helped while it splashes; before that the diamond just shows who is lined up
  mouse: { cone: 0.16, keep: 0.24, firing: 4.5, idle: 0, follow: 0.6, followIdle: 0, assist: 0.1 } as LockTune,
  /** seconds a lock outlives the sight of its target */
  lost: 0.35,
  /** share of the gear's range */
  reach: 1.15,
  /** a hand turning this fast (radians per second) is left alone entirely */
  hand: 2.6,
  /** the pull never turns the view faster than this */
  maxTurn: 3.2,
} as const;

export interface LockState {
  id: number;
  lost: number;
  bearing: number;
  rate: number;
}
export const newLock = (): LockState => ({ id: -1, lost: 0, bearing: NaN, rate: 0 });

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Keep, drop or take a lock. (ex, ey, ez) is the lens and (dx, dy, dz) its unit look. Returns the athlete locked on, or null */
export function updateLock(s: LockState, m: MatchState, me: Athlete, ex: number, ey: number, ez: number, dx: number, dy: number, dz: number, tune: LockTune, dt: number): Athlete | null {
  const drop = () => Object.assign(s, { id: -1, lost: 0, bearing: NaN, rate: 0 });
  if (m.phase !== 'play' || me.state !== 'play') {
    drop();
    return null;
  }
  let best: Athlete | null = null;
  let bestScore = Infinity;
  for (const o of m.athletes) {
    if (o.team === me.team || o.state !== 'play') continue;
    const held = o.id === s.id;
    const vx = o.x - ex;
    const vy = chestY(o) - ey;
    const vz = o.z - ez;
    const d = Math.hypot(vx, vy, vz);
    if (d < 0.6 || Math.hypot(o.x - me.x, o.z - me.z) > GEAR[me.gear].range * LOCK.reach) continue;
    // off the body's edge, not its middle: someone close by is wide
    const off = Math.max(0, Math.acos(Math.min(1, Math.max(-1, (vx * dx + vy * dy + vz * dz) / d))) - Math.atan(MATCH.body.r / d) * 0.6);
    if (off > (held ? tune.keep : tune.cone)) continue;
    const seen = lineClear(m, ex, ey, ez, o.x, chestY(o), o.z) || lineClear(m, ex, ey, ez, o.x, bodyTop(o) - 0.12, o.z);
    if (held) s.lost = seen ? 0 : s.lost + dt;
    if (!seen && !(held && s.lost < LOCK.lost)) continue;
    // whoever is locked keeps it unless someone else is clearly nearer the middle
    const score = off + d * 0.003 - (held ? 0.1 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = o;
    }
  }
  if (!best) drop();
  else if (best.id !== s.id) Object.assign(s, { id: best.id, lost: 0, bearing: NaN, rate: 0 });
  return best;
}

/** How far the view turns this frame towards `o`: yaw (grows to the left, as camYaw) and pitch (positive down). `hand`: radians the player turned it since the last frame */
export function lockTurn(s: LockState, me: Athlete, o: Athlete, ex: number, ey: number, ez: number, yaw: number, pitch: number, tune: LockTune, firing: boolean, hand: number, dt: number): { yaw: number; pitch: number } {
  if (!(dt > 0)) return { yaw: 0, pitch: 0 };
  // how fast they cross the view, seen from the player, smoothed (a friend's steps arrive twenty times a second)
  const bearing = Math.atan2(me.x - o.x, me.z - o.z);
  const rate = Number.isFinite(s.bearing) ? Math.max(-3, Math.min(3, wrap(bearing - s.bearing) / dt)) : 0;
  s.bearing = bearing;
  s.rate += (rate - s.rate) * (1 - Math.exp(-12 * dt));
  const free = 1 - Math.min(1, hand / (LOCK.hand * dt));
  const k = 1 - Math.exp(-(firing ? tune.firing : tune.idle) * dt);
  const vx = o.x - ex;
  const vz = o.z - ez;
  const errYaw = wrap(Math.atan2(-vx, -vz) - yaw);
  const errPitch = -Math.atan2(chestY(o) - ey, Math.hypot(vx, vz)) - pitch;
  const most = LOCK.maxTurn * dt;
  const turn = (errYaw * k + s.rate * dt * (firing ? tune.follow : tune.followIdle)) * free;
  const tilt = errPitch * k * 0.7 * free;
  return { yaw: Math.max(-most, Math.min(most, turn)) || 0, pitch: Math.max(-most, Math.min(most, tilt)) || 0 };
}
