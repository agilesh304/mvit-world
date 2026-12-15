import { ARENA, DRUM, DRUMS, PROPS, SPAWNS, inArena, toWorld, type Team } from './arenaLayout';
import { BOT_NAMES, GEAR, GEAR_ORDER, MATCH, type GearId } from './leagueRules';
import { CoverIndex, clip, faceNormal, hitBody, toPrism, type Prism } from './splash';
import type { NavGraph } from './navGrid';
import { seatsOf } from './seats';
import { createBrain, stepBot, type BotBrain } from './leagueBots';

/**
 * A Ground League match as plain data and rules: eight athletes (the player and seven bots, or eight bots for verify), the splashes in
 * the air, desks, drums and the crate. No three.js: MatchScene.tsx draws it and feeds the player in, `npm run verify` plays whole matches.
 * Headings: an athlete faces (sin h, cos h) in world x, z (the avatar's own +Z turned by h).
 */
export type AthleteState = 'play' | 'down' | 'out';

export interface Athlete {
  id: number;
  name: string;
  team: Team;
  slot: number;
  bot: boolean;
  /** feet */
  x: number;
  y: number;
  z: number;
  heading: number;
  /** walking speed this frame, for the stride */
  speed: number;
  /** where they really go (a student strafes without turning), smoothed, and the feet it was measured from */
  vx: number;
  vz: number;
  px: number;
  pz: number;
  clean: number;
  state: AthleteState;
  /** seconds left kneeling (down) or before the tent (out) */
  timer: number;
  /** High-Five progress while down, seconds */
  lifted: number;
  /** seconds since the last splash landed on them */
  sinceHit: number;
  /** the team whose colour is on them */
  splashedBy: Team;
  gear: GearId;
  cool: number;
  tank: number;
  sinceSquirt: number;
  balloons: number;
  balloonClock: number;
  desks: number;
  deskClock: number;
  crouch: boolean;
  /** seconds the arm stays up after a release */
  aim: number;
  boost: number;
  /** who they hold a High-Five out to this frame (-1 nobody) */
  helping: number;
  stats: { tags: number; hits: number; highFives: number; saves: number };
  brain: BotBrain | null;
}

export interface Piece {
  kind: GearId;
  team: Team;
  owner: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export interface Desk {
  id: number;
  team: Team;
  owner: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  hp: number;
  life: number;
  /** 0 folded .. 1 open, for the picture */
  open: number;
  up: boolean;
  prism: Prism;
}

export interface Drum {
  x: number;
  z: number;
  colour: string;
  up: boolean;
  back: number;
}

export type MatchEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'fire'; who: number; gear: GearId }
  | { kind: 'land'; who: number; by: number; amount: number; x: number; y: number; z: number }
  /** `n`: the way the surface faces; left out on what folds or bursts (a desk, a drum), where no stain stays */
  | { kind: 'splat'; team: Team; gear: GearId; x: number; y: number; z: number; n?: [number, number, number] }
  | { kind: 'soak'; who: number; by: number; gear: GearId | 'drum' }
  | { kind: 'highFive'; who: number; by: number }
  | { kind: 'respawn'; who: number }
  | { kind: 'drum'; i: number; by: number }
  | { kind: 'crateReady' }
  | { kind: 'crate'; who: number }
  | { kind: 'desk'; who: number; id: number }
  | { kind: 'deskHit'; id: number; folded: boolean }
  | { kind: 'over'; winner: Team | 'draw' };

export interface MatchWorld {
  nav: NavGraph;
  cover: CoverIndex;
}

export interface MatchOptions {
  seed?: number;
  /** seconds of play (shots use a short clock to reach the end card) */
  seconds?: number;
  countdown?: number;
  /** soaks a side needs to win (MATCH.target by default) */
  target?: number;
  /** verify: the player's seat goes to a bot too */
  allBots?: boolean;
  /** athletes a side: 4 (4v4, the default), 2 (2v2) or 1 (1v1 Showdown) */
  teamSize?: number;
  /**
   * The real players (a Squad Lobby room), in the seats named here. Athlete ids follow `seatsOf` (seats.ts): the host may sit anywhere.
   * Empty seats are bots unless `bots` is off. Default: just the player at Blue slot 0
   */
  humans?: ReadonlyArray<{ team: Team; slot: number; name: string }>;
  /** false: empty seats stay empty (a human 2v1) */
  bots?: boolean;
}

/** Athlete ids in a match of `teamSize` a side with every seat filled: Blue slots first, then Orange (seats.ts `athleteAt` for any match) */
export const athleteIdOf = (team: Team, slot: number, teamSize: number): number => (team === 'blue' ? slot : teamSize + slot);

export interface MatchState {
  phase: 'countdown' | 'play' | 'over';
  countdown: number;
  clock: number;
  time: number;
  /** soaks to win */
  target: number;
  score: Record<Team, number>;
  athletes: Athlete[];
  pieces: Piece[];
  desks: Desk[];
  drums: Drum[];
  crate: { ready: boolean; next: number; x: number; z: number };
  winner: Team | 'draw' | null;
  events: MatchEvent[];
  world: MatchWorld;
  rand: () => number;
  nextDesk: number;
}

/** What the player does this frame (MatchScene.tsx reads keys, buttons and the camera) */
export interface PlayerInput {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** unit aim, from the camera */
  aim: [number, number, number];
  fire: boolean;
  gear: GearId | null;
  desk: boolean;
  crouch: boolean;
  highFive: boolean;
  /** cone of the aim help, radians: wider for a thumb than for a mouse */
  assist: number;
  /** who the sticky aim is locked on: the aim help picks them first (-1 or left out: nobody) */
  lock?: number;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where slot n of a team starts and comes back to: its spawn pad, facing the other end */
export function padOf(team: Team, slot: number): { x: number; z: number; heading: number } {
  const s = SPAWNS[team][slot % 4];
  const [x, z] = toWorld(s.u, s.v);
  // Blue looks towards +u (world -z), Orange towards -u (world +z)
  return { x, z, heading: team === 'blue' ? Math.PI : 0 };
}

export function createMatch(world: MatchWorld, opts: MatchOptions = {}): MatchState {
  const rand = mulberry(opts.seed ?? 20261214);
  const athletes: Athlete[] = [];
  const add = (team: Team, slot: number, bot: boolean, name: string) => {
    const pad = padOf(team, slot);
    const a: Athlete = {
      id: athletes.length, name, team, slot, bot, x: pad.x, y: 0, z: pad.z, heading: pad.heading, speed: 0, vx: 0, vz: 0, px: pad.x, pz: pad.z,
      clean: 100, state: 'play', timer: 0, lifted: 0, sinceHit: 99, splashedBy: team === 'blue' ? 'orange' : 'blue',
      gear: 'paper', cool: 0, tank: GEAR.bottle.tank!.size, sinceSquirt: 9, balloons: GEAR.balloon.charges!.size, balloonClock: 0,
      desks: MATCH.desk.charges, deskClock: 0, crouch: false, aim: 0, boost: 0, helping: -1,
      stats: { tags: 0, hits: 0, highFives: 0, saves: 0 }, brain: null,
    };
    athletes.push(a);
    return a;
  };
  const size = Math.max(1, Math.min(4, Math.round(opts.teamSize ?? 4)));
  const humans = opts.allBots ? [] : (opts.humans ?? [{ team: 'blue' as Team, slot: 0, name: 'You' }]);
  const human = (team: Team, slot: number) => humans.find((h) => h.team === team && h.slot === slot);
  for (const { team, slot } of seatsOf({ teamSize: size, humans, bots: opts.allBots || opts.bots !== false })) {
    const h = human(team, slot);
    // the bots keep their names by seat; Blue's first seat goes to a bot when its player sits elsewhere (verify's keeps its old name there)
    const botName = team === 'blue' ? (slot === 0 ? (opts.allBots ? 'You' : 'Sanjay') : BOT_NAMES.blue[slot - 1]) : BOT_NAMES.orange[slot];
    add(team, slot, !h, h ? h.name : botName);
  }
  const m: MatchState = {
    phase: 'countdown',
    countdown: opts.countdown ?? MATCH.countdown,
    clock: opts.seconds ?? MATCH.seconds,
    time: 0,
    target: Math.max(1, Math.round(opts.target ?? MATCH.target)),
    score: { blue: 0, orange: 0 },
    athletes,
    pieces: [],
    desks: [],
    drums: DRUMS.map((d) => {
      const [x, z] = toWorld(d.u, d.v);
      return { x, z, colour: d.colour, up: true, back: 0 };
    }),
    crate: { ready: false, next: MATCH.crate.first, ...(([x, z]) => ({ x, z }))(toWorld(PROPS.crate.u, PROPS.crate.v)) },
    winner: null,
    events: [],
    world,
    rand,
    nextDesk: 1,
  };
  for (const a of athletes) if (a.bot) a.brain = createBrain(m, a);
  return m;
}

/** Back to the countdown with everyone on their pads (Play Again) */
export function resetMatch(m: MatchState, opts: MatchOptions = {}): MatchState {
  const fresh = createMatch(m.world, { ...opts, seed: Math.floor(m.rand() * 1e9) });
  return fresh;
}

// ---------------------------------------------------------------- Bodies
export const bodyTop = (a: Athlete): number => a.y + (a.state !== 'play' ? MATCH.body.kneel : a.crouch ? MATCH.body.crouch : MATCH.body.stand);
export const chestY = (a: Athlete): number => a.y + (a.state !== 'play' ? 0.55 : a.crouch ? 0.74 : 1.0);
export const eyeY = (a: Athlete, standing = false): number => a.y + (a.crouch && !standing ? 0.98 : 1.36);
export const handY = (a: Athlete): number => a.y + (a.crouch ? MATCH.hand.crouch : MATCH.hand.stand);
export const enemyOf = (t: Team): Team => (t === 'blue' ? 'orange' : 'blue');

/** First thing a -> b runs into among the cover and the open desks: a share of the way, or Infinity */
function obstacle(m: MatchState, ax: number, ay: number, az: number, bx: number, by: number, bz: number): { t: number; desk: Desk | null; prism: Prism | null } {
  const hit = m.world.cover.hit(ax, ay, az, bx, by, bz);
  let t = hit.t;
  let desk: Desk | null = null;
  for (const d of m.desks) {
    if (!d.up || d.open < 0.6) continue;
    const td = clip(d.prism, ax, ay, az, bx, by, bz);
    if (td < t) {
      t = td;
      desk = d;
    }
  }
  return { t, desk, prism: desk ? desk.prism : hit.prism };
}

export const lineClear = (m: MatchState, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean => obstacle(m, ax, ay, az, bx, by, bz).t > 1;

/** `from` sees some of `to` (head or chest). `standing`: as if `from` stood up (a bot behind cover deciding to peek) */
export function canSee(m: MatchState, from: Athlete, to: Athlete, standing = false): boolean {
  const ex = from.x;
  const ez = from.z;
  const ey = eyeY(from, standing);
  return lineClear(m, ex, ey, ez, to.x, bodyTop(to) - 0.12, to.z) || lineClear(m, ex, ey, ez, to.x, chestY(to), to.z);
}

// ---------------------------------------------------------------- Splashing
/** Where a splash leaves from, aiming along (dx, dz): the right hand, a little ahead of the body and to its right. The match and the aim share it */
export function handAt(x: number, handHeight: number, z: number, dx: number, dz: number): [number, number, number] {
  const flat = Math.hypot(dx, dz) || 1;
  const fx = dx / flat;
  const fz = dz / flat;
  // the right of the way you face (fx, fz) is (-fz, fx)
  return [x + fx * 0.34 - fz * 0.16, handHeight, z + fz * 0.34 + fx * 0.16];
}

/**
 * What lies under the crosshair: the first thing the lens's ray (origin o, unit direction d) meets past `skip` (the player's own body),
 * among cover, open desks, the ground and the bodies of the other team, at most `far` out. Teammates are looked through. `who` is the
 * athlete hit, or -1
 */
export function crosshairTarget(
  m: MatchState, team: Team, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, skip: number, far: number
): { x: number; y: number; z: number; t: number; who: number } {
  const ax = ox + dx * skip;
  const ay = oy + dy * skip;
  const az = oz + dz * skip;
  const len = Math.max(0.1, far - skip);
  const bx = ax + dx * len;
  const by = ay + dy * len;
  const bz = az + dz * len;
  let t = Math.min(1, obstacle(m, ax, ay, az, bx, by, bz).t);
  // the ground (the arena floor is level at 0)
  if (by < ay - 1e-6 && ay > 0) t = Math.min(t, ay / (ay - by));
  let who = -1;
  for (const o of m.athletes) {
    if (o.team === team || o.state === 'out') continue;
    const tb = hitBody(ax, ay, az, bx, by, bz, o.x, o.z, MATCH.body.r, o.y, bodyTop(o));
    if (tb < t) {
      t = tb;
      who = o.id;
    }
  }
  return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, z: az + (bz - az) * t, t: skip + len * t, who };
}

/** The launch direction that drops a piece of `gear` on a point at (dx, dy, dz) from the hand: the straight line lifted for gravity */
export function lob(gear: GearId, dx: number, dy: number, dz: number): [number, number, number] {
  const g = GEAR[gear];
  const flat = Math.hypot(dx, dz);
  const t = Math.hypot(flat, dy) / g.speed;
  const lift = 0.5 * g.gravity * t * t;
  const ux = dx;
  const uy = dy + lift;
  const uz = dz;
  const l = Math.hypot(ux, uy, uz) || 1;
  return [ux / l, uy / l, uz / l];
}

/** Let go of one splash along the unit direction (dx, dy, dz). False when the gear is not ready */
export function release(m: MatchState, a: Athlete, dx: number, dy: number, dz: number): boolean {
  if (m.phase !== 'play' || a.state !== 'play' || a.cool > 0) return false;
  const g = GEAR[a.gear];
  if (a.gear === 'bottle' && a.tank < 1) return false;
  if (a.gear === 'balloon' && a.balloons < 1) return false;
  const [ox, oy, oz] = handAt(a.x, handY(a), a.z, dx, dz);
  for (let i = 0; i < g.count; i++) {
    const side = g.count > 1 ? (i === 0 ? -1 : 1) * g.spread * 0.6 : 0;
    const jx = (m.rand() - 0.5) * 2 * g.spread + side;
    const jy = (m.rand() - 0.5) * 2 * g.spread * 0.6;
    // turn the aim by the scatter: sideways (about the up axis) and up/down
    const c = Math.cos(jx);
    const s = Math.sin(jx);
    let vx = dx * c + dz * s;
    let vz = -dx * s + dz * c;
    let vy = dy + jy;
    const l = Math.hypot(vx, vy, vz) || 1;
    vx = (vx / l) * g.speed;
    vy = (vy / l) * g.speed;
    vz = (vz / l) * g.speed;
    m.pieces.push({ kind: a.gear, team: a.team, owner: a.id, x: ox, y: oy, z: oz, vx, vy, vz, life: g.life });
  }
  a.cool = g.cooldown;
  a.aim = 0.7;
  a.heading = Math.atan2(dx, dz);
  if (a.gear === 'bottle') {
    a.tank -= 1;
    a.sinceSquirt = 0;
  }
  if (a.gear === 'balloon') a.balloons -= 1;
  m.events.push({ kind: 'fire', who: a.id, gear: a.gear });
  return true;
}

/** Where `o` will be by the time a splash from `a` gets there (only as far as a step or two) */
function leadOf(a: Athlete, o: Athlete): [number, number] {
  const t = Math.min(0.8, Math.hypot(o.x - a.x, o.z - a.z) / GEAR[a.gear].speed);
  return [o.x + o.vx * t * 0.85, o.z + o.vz * t * 0.85];
}

/** The aim help: whoever is locked, or else the one nearest the middle of the aim, within `cone` and reach, in sight. Returns the aim that lands on them, or null */
export function assistAim(m: MatchState, a: Athlete, aim: readonly [number, number, number], cone: number, lock = -1): [number, number, number] | null {
  const g = GEAR[a.gear];
  let best: [number, number, number] | null = null;
  let bestScore = Infinity;
  const hy = handY(a);
  for (const o of m.athletes) {
    if (o.team === a.team || o.state !== 'play') continue;
    const dy = chestY(o) - hy;
    const d = Math.hypot(o.x - a.x, dy, o.z - a.z);
    if (d > g.range * 1.15 || d < 0.3) continue;
    // both lifted for the fall, so a balloon's high lob is compared with a high lob; from the hand, where the splash starts
    const [tx, tz] = leadOf(a, o);
    const [hx, , hz] = handAt(a.x, hy, a.z, tx - a.x, tz - a.z);
    const to = lob(a.gear, tx - hx, dy, tz - hz);
    // and without the lead: standing still or not, they are under the crosshair where they are now
    const now = lob(a.gear, o.x - hx, dy, o.z - hz);
    const cos = Math.max(to[0] * aim[0] + to[1] * aim[1] + to[2] * aim[2], now[0] * aim[0] + now[1] * aim[1] + now[2] * aim[2]);
    const off = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (off > cone) continue;
    if (!canSee(m, a, o)) continue;
    const score = off + d * 0.004 - (o.id === lock ? 1 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = to;
    }
  }
  return best;
}

/** The way a real player's splash leaves: their aim, with the help */
export const launchAim = (m: MatchState, a: Athlete, input: Pick<PlayerInput, 'aim' | 'assist' | 'lock'>): readonly [number, number, number] =>
  (input.assist > 0 ? assistAim(m, a, input.aim, input.assist, input.lock) : null) ?? input.aim;

export function deskPrism(x: number, y: number, z: number, heading: number): Prism {
  const { width, depth, height } = MATCH.desk;
  const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
  const [rx, rz] = [fz, -fx];
  const pt = (a: number, b: number): [number, number] => [x + rx * a + fx * b, z + rz * a + fz * b];
  return toPrism({ tag: 'prop', pts: [pt(-width / 2, -depth / 2), pt(width / 2, -depth / 2), pt(width / 2, depth / 2), pt(-width / 2, depth / 2)], y0: y, y1: y + height });
}

/** The desk's footprint, sideways and forwards from its middle: the board in front, the writing top and legs behind it */
const DESK_FEET: ReadonlyArray<readonly [number, number]> = [-0.6, 0, 0.6].flatMap((s) => [-0.42, -0.2, 0.06].map((f) => [s, f] as const));
/** Lines through it that nothing may cross, at knee, seat and top height: a pole between two spots of the footprint still shows */
const DESK_LINES: ReadonlyArray<readonly [number, number, number, number]> = [
  ...[-0.42, -0.2, 0, 0.06].map((f) => [-0.64, f, 0.64, f] as const),
  ...[-0.62, -0.3, 0, 0.3, 0.62].map((s) => [s, -0.46, s, 0.1] as const),
];
/** The floor may differ by this much under a desk: level ground first, the ramp's slope only when nothing level is free */
const DESK_LEVEL = [0.06, 0.34] as const;

/**
 * Where a desk opens for `a`, square to `heading`: on the floor a walk straight ahead reaches (up a step, along the ramp, never through a
 * wall, onto a crate or off a roof's edge), with nothing in its way: cover, a drum, another desk, another student. Null when there is no room
 */
export function placeDesk(m: MatchState, a: Athlete, heading: number): { x: number; y: number; z: number } | null {
  const cover = m.world.cover;
  const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
  // the floor under the feet, also in the middle of a jump
  const base = cover.floor(a.x, a.z, a.y, 0.12);
  const walk = (far: number): number | null => {
    let [lx, y, lz] = [a.x, base, a.z];
    const steps = Math.ceil(far / 0.15);
    for (let i = 1; i <= steps; i++) {
      const s = (far * i) / steps;
      const px = a.x + fx * s;
      const pz = a.z + fz * s;
      const next = cover.floor(px, pz, y, 0.3);
      if (next < y - 0.35 || !cover.clear(lx, y + 0.5, lz, px, next + 0.5, pz)) return null;
      [lx, y, lz] = [px, next, pz];
    }
    return y;
  };
  for (const level of DESK_LEVEL)
    for (const ahead of MATCH.desk.ahead) {
      const x = a.x + fx * ahead;
      const z = a.z + fz * ahead;
      if (!inArena(x, z, 0.8)) continue;
      const y = walk(ahead);
      if (y === null) continue;
      const at = (s: number, f: number): [number, number] => [x + fz * s + fx * f, z - fx * s + fz * f];
      if (!DESK_FEET.every(([s, f]) => Math.abs(cover.floor(...at(s, f), y, 0.35) - y) <= level)) continue;
      const open = DESK_LINES.every(([s0, f0, s1, f1]) => {
        const [ax, az] = at(s0, f0);
        const [bx, bz] = at(s1, f1);
        return [0.4, 0.7, 1.0].every((h) => cover.clear(ax, y + h, az, bx, y + h, bz));
      });
      if (!open) continue;
      if (m.desks.some((d) => d.up && Math.abs(d.y - y) < 1 && Math.hypot(d.x - x, d.z - z) < MATCH.desk.gap)) continue;
      if (m.drums.some((d) => y < DRUM.height && Math.hypot(d.x - x, d.z - z) < DRUM.radius + MATCH.desk.width / 2)) continue;
      const onSomeone = m.athletes.some((o) => {
        if (o === a || o.state === 'out' || Math.abs(o.y - y) > 1.4) return false;
        const f = (o.x - x) * fx + (o.z - z) * fz;
        const s = (o.x - x) * fz - (o.z - z) * fx;
        return Math.abs(s) < MATCH.desk.width / 2 + MATCH.body.r && f > -0.46 - MATCH.body.r && f < 0.1 + MATCH.body.r;
      });
      if (!onSomeone) return { x, y, z };
    }
  return null;
}

/** Open a Pop-Up Exam Desk ahead of `a`, square to the way they aim. False when out of desks or there is no room */
export function openDesk(m: MatchState, a: Athlete, heading = a.heading): boolean {
  if (m.phase !== 'play' || a.state !== 'play' || a.desks < 1) return false;
  const spot = placeDesk(m, a, heading);
  if (!spot) return false;
  const { x, y, z } = spot;
  const d: Desk = { id: m.nextDesk++, team: a.team, owner: a.id, x, y, z, heading, hp: MATCH.desk.hp, life: MATCH.desk.life, open: 0, up: true, prism: deskPrism(x, y, z, heading) };
  m.desks.push(d);
  a.desks -= 1;
  if (a.deskClock <= 0) a.deskClock = MATCH.desk.every;
  m.events.push({ kind: 'desk', who: a.id, id: d.id });
  return true;
}

/** Cleanliness off `who`. At 0 they kneel and the other team scores */
function land(m: MatchState, who: Athlete, amount: number, by: Athlete, gear: GearId | 'drum', x: number, y: number, z: number): void {
  if (who.state !== 'play' || m.phase !== 'play' || amount <= 0) return;
  who.clean = Math.max(0, who.clean - amount);
  who.sinceHit = 0;
  who.splashedBy = by.team;
  by.stats.hits += 1;
  m.events.push({ kind: 'land', who: who.id, by: by.id, amount, x, y, z });
  if (who.clean > 0) return;
  who.state = 'down';
  who.timer = MATCH.downed;
  who.lifted = 0;
  who.crouch = false;
  m.score[by.team] += 1;
  by.stats.tags += 1;
  m.events.push({ kind: 'soak', who: who.id, by: by.id, gear });
  if (m.score[by.team] >= m.target) finish(m);
}

function burstDrum(m: MatchState, i: number, by: Athlete): void {
  const d = m.drums[i];
  if (!d.up) return;
  d.up = false;
  d.back = MATCH.drum.back;
  m.events.push({ kind: 'drum', i, by: by.id });
  for (const o of m.athletes) {
    if (o.team === by.team || o.state !== 'play') continue;
    if (Math.hypot(o.x - d.x, o.z - d.z) < MATCH.drum.radius && o.y < 1.2) land(m, o, MATCH.drum.amount, by, 'drum', o.x, chestY(o), o.z);
  }
}

function burstBalloon(m: MatchState, p: Piece, x: number, y: number, z: number, direct: Athlete | null): void {
  const b = GEAR.balloon.burst!;
  const by = m.athletes[p.owner];
  for (const o of m.athletes) {
    if (o === direct || o.team === p.team || o.state !== 'play') continue;
    const cy = Math.max(o.y + 0.2, Math.min(y, bodyTop(o) - 0.1));
    const d = Math.hypot(o.x - x, cy - y, o.z - z);
    if (d > b.radius + MATCH.body.r) continue;
    // a burst does not soak through a wall: back off the surface a little and look
    const k = 0.12 / (Math.hypot(p.vx, p.vy, p.vz) || 1);
    if (!lineClear(m, x - p.vx * k, y - p.vy * k, z - p.vz * k, o.x, cy, o.z)) continue;
    const share = Math.max(0, Math.min(1, (d - MATCH.body.r) / b.radius));
    land(m, o, GEAR.balloon.amount + (b.edge - GEAR.balloon.amount) * share, by, 'balloon', o.x, cy, o.z);
  }
  for (let i = 0; i < m.drums.length; i++) if (m.drums[i].up && Math.hypot(m.drums[i].x - x, m.drums[i].z - z) < b.radius * 0.6 && y < DRUM.height + 0.6) burstDrum(m, i, by);
}

interface Touch {
  t: number;
  what: 'cover' | 'desk' | 'body' | 'drum' | 'ground' | null;
  body: Athlete | null;
  drum: number;
  desk: Desk | null;
  prism: Prism | null;
}

/** The first thing a splash of `team` meets from a to b: cover, an open desk, a student of the other team, a drum, the ground */
function firstTouch(m: MatchState, team: Team, ax: number, ay: number, az: number, bx: number, by: number, bz: number): Touch {
  const out: Touch = { t: Infinity, what: null, body: null, drum: -1, desk: null, prism: null };
  const ob = obstacle(m, ax, ay, az, bx, by, bz);
  if (ob.t < Infinity) Object.assign(out, { t: ob.t, what: ob.desk ? 'desk' : 'cover', desk: ob.desk, prism: ob.prism });
  for (const o of m.athletes) {
    if (o.team === team || o.state !== 'play') continue;
    const t = hitBody(ax, ay, az, bx, by, bz, o.x, o.z, MATCH.body.r, o.y, bodyTop(o));
    if (t < out.t) Object.assign(out, { t, what: 'body', body: o });
  }
  for (let i = 0; i < m.drums.length; i++) {
    const d = m.drums[i];
    if (!d.up) continue;
    const t = hitBody(ax, ay, az, bx, by, bz, d.x, d.z, DRUM.radius, 0, DRUM.height);
    if (t < out.t) Object.assign(out, { t, what: 'drum', drum: i });
  }
  if (by <= 0.05 && ay > 0.05) {
    const t = (ay - 0.05) / (ay - by);
    if (t < out.t) Object.assign(out, { t, what: 'ground' });
  }
  return out;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** The way a splash will fly: points x, y, z one after another, the last where it lands; the surface there, or the student it meets (-1 nobody) */
export interface FlightPath {
  points: number[];
  normal: [number, number, number] | null;
  who: number;
}

/** Follow one splash of `gear` from the hand of `a` along the unit direction to whatever it meets first: the same flight `flyPieces` gives it */
export function flightPath(m: MatchState, a: Athlete, dx: number, dy: number, dz: number): FlightPath {
  const g = GEAR[a.gear];
  let [x, y, z] = handAt(a.x, handY(a), a.z, dx, dz);
  const out: FlightPath = { points: [x, y, z], normal: null, who: -1 };
  const dt = 1 / 30;
  let vy = dy * g.speed;
  for (let life = g.life; life > 0; life -= dt) {
    const nx = x + dx * g.speed * dt;
    const ny = y + (vy - g.gravity * dt * 0.5) * dt;
    const nz = z + dz * g.speed * dt;
    vy -= g.gravity * dt;
    const hit = firstTouch(m, a.team, x, y, z, nx, ny, nz);
    if (hit.what) {
      const at: [number, number, number] = [x + (nx - x) * hit.t, y + (ny - y) * hit.t, z + (nz - z) * hit.t];
      out.points.push(...at);
      out.who = hit.body ? hit.body.id : -1;
      out.normal = hit.what === 'ground' ? [0, 1, 0] : hit.prism && (hit.what === 'cover' || hit.what === 'desk') ? faceNormal(hit.prism, ...at) : null;
      break;
    }
    [x, y, z] = [nx, ny, nz];
    out.points.push(x, y, z);
  }
  return out;
}

function flyPieces(m: MatchState, dt: number): void {
  const keep: Piece[] = [];
  for (const p of m.pieces) {
    const g = GEAR[p.kind];
    const vy = p.vy - g.gravity * dt;
    const nx = p.x + p.vx * dt;
    const ny = p.y + (p.vy + vy) * 0.5 * dt;
    const nz = p.z + p.vz * dt;
    p.vy = vy;
    const { t, what, body, drum, desk, prism } = firstTouch(m, p.team, p.x, p.y, p.z, nx, ny, nz);
    if (what === null) {
      p.x = nx;
      p.y = ny;
      p.z = nz;
      p.life -= dt;
      if (p.life > 0 && p.y > -1 && inArena(p.x, p.z, -2)) keep.push(p);
      continue;
    }
    const hx = p.x + (nx - p.x) * t;
    const hy = p.y + (ny - p.y) * t;
    const hz = p.z + (nz - p.z) * t;
    const by = m.athletes[p.owner];
    if (what === 'body' && body) land(m, body, g.amount, by, p.kind, hx, hy, hz);
    else if (what === 'drum') burstDrum(m, drum, by);
    else if (what === 'desk' && desk) {
      desk.hp -= p.kind === 'balloon' ? 2 : p.kind === 'bottle' ? 0.34 : 1;
      const folded = desk.hp <= 0;
      if (folded) desk.up = false;
      const owner = m.athletes[desk.owner];
      owner.stats.saves += 1;
      m.events.push({ kind: 'deskHit', id: desk.id, folded });
    }
    if (p.kind === 'balloon') burstBalloon(m, p, hx, hy, hz, what === 'body' ? body : null);
    if (what !== 'body') {
      const n = what === 'ground' ? ([0, 1, 0] as [number, number, number]) : what === 'cover' && prism ? faceNormal(prism, hx, hy, hz) : null;
      m.events.push({ kind: 'splat', team: p.team, gear: p.kind, x: r3(hx), y: r3(hy), z: r3(hz), ...(n ? { n: [r3(n[0]), r3(n[1]), r3(n[2])] as [number, number, number] } : {}) });
    }
  }
  m.pieces = keep;
}

function finish(m: MatchState): void {
  if (m.phase === 'over') return;
  m.phase = 'over';
  m.winner = m.score.blue === m.score.orange ? 'draw' : m.score.blue > m.score.orange ? 'blue' : 'orange';
  m.pieces = [];
  for (const a of m.athletes) {
    a.crouch = false;
    a.aim = 0;
  }
  m.events.push({ kind: 'over', winner: m.winner });
}

/** The match's most valuable player: soaks count most, then High-Fives, then splashes that landed */
export function mvpOf(m: MatchState): Athlete {
  const score = (a: Athlete) => a.stats.tags * 3 + a.stats.highFives * 2 + a.stats.hits * 0.08 + a.stats.saves * 0.05;
  return m.athletes.reduce((b, a) => (score(a) > score(b) + 1e-9 ? a : b), m.athletes[0]);
}

function respawn(m: MatchState, a: Athlete): void {
  const pad = padOf(a.team, a.slot);
  Object.assign(a, { x: pad.x, y: 0, z: pad.z, heading: pad.heading, clean: 100, state: 'play', timer: 0, lifted: 0, sinceHit: 99, crouch: false, aim: 0, cool: 0 });
  a.tank = GEAR.bottle.tank!.size;
  a.balloons = GEAR.balloon.charges!.size;
  if (a.brain) a.brain.path = [];
  m.events.push({ kind: 'respawn', who: a.id });
}

/** Every timer an athlete carries */
function tickAthlete(m: MatchState, a: Athlete, dt: number): void {
  a.cool = Math.max(0, a.cool - dt);
  a.aim = Math.max(0, a.aim - dt);
  a.boost = Math.max(0, a.boost - dt);
  a.sinceHit += dt;
  a.sinceSquirt += dt;
  const tank = GEAR.bottle.tank!;
  if (a.sinceSquirt > tank.wait) a.tank = Math.min(tank.size, a.tank + tank.refill * dt);
  const ch = GEAR.balloon.charges!;
  if (a.balloons < ch.size) {
    a.balloonClock += dt;
    if (a.balloonClock >= ch.every) {
      a.balloonClock = 0;
      a.balloons += 1;
    }
  } else a.balloonClock = 0;
  if (a.desks < MATCH.desk.charges) {
    a.deskClock -= dt;
    if (a.deskClock <= 0) {
      a.desks += 1;
      a.deskClock = a.desks < MATCH.desk.charges ? MATCH.desk.every : 0;
    }
  }
  if (a.state === 'play' && a.sinceHit > MATCH.dry.delay) a.clean = Math.min(100, a.clean + MATCH.dry.rate * dt);
  if (a.state === 'down') {
    a.timer -= dt;
    if (a.timer <= 0) {
      a.state = 'out';
      a.timer = MATCH.respawn;
    }
  } else if (a.state === 'out') {
    a.timer -= dt;
    if (a.timer <= 0) respawn(m, a);
  }
}

/** High-Fives: anyone of the same team holding one out within reach lifts a kneeling teammate; let go and it starts again */
function lift(m: MatchState, dt: number): void {
  for (const a of m.athletes) {
    if (a.state !== 'down') continue;
    const helper = m.athletes.find((h) => h.helping === a.id && h.team === a.team && h.state === 'play' && Math.hypot(h.x - a.x, h.z - a.z) <= MATCH.highFive.reach && Math.abs(h.y - a.y) < 0.8);
    if (!helper) {
      a.lifted = Math.max(0, a.lifted - dt * 2);
      continue;
    }
    a.lifted += dt;
    if (a.lifted >= MATCH.highFive.hold) {
      a.state = 'play';
      a.clean = MATCH.highFive.back;
      a.lifted = 0;
      a.timer = 0;
      a.sinceHit = 0;
      helper.stats.highFives += 1;
      m.events.push({ kind: 'highFive', who: a.id, by: helper.id });
    }
  }
}

/** The kneeling teammate within reach of `a`, or null */
export function liftable(m: MatchState, a: Athlete): Athlete | null {
  if (a.state !== 'play') return null;
  let best: Athlete | null = null;
  let bestD: number = MATCH.highFive.reach;
  for (const o of m.athletes) {
    if (o === a || o.team !== a.team || o.state !== 'down') continue;
    const d = Math.hypot(o.x - a.x, o.z - a.z);
    if (d <= bestD && Math.abs(o.y - a.y) < 0.8) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

/** A real player's frame on their athlete: where their own controller put them, and what they pressed */
function drive(m: MatchState, me: Athlete, input: PlayerInput, step: number): void {
  me.speed = Math.hypot(input.x - me.x, input.z - me.z) / step;
  me.x = input.x;
  me.y = input.y;
  me.z = input.z;
  // a gear pick holds in every state: picked while kneeling or in the countdown, it is in the hand on the way back
  if (input.gear && input.gear !== me.gear) me.gear = input.gear;
  if (me.state === 'play') {
    me.heading = me.aim > 0 ? me.heading : input.heading;
    me.crouch = input.crouch;
    if (m.phase === 'play') {
      if (input.fire) {
        const [dx, dy, dz] = launchAim(m, me, input);
        release(m, me, dx, dy, dz);
      }
      if (input.desk) openDesk(m, me, input.heading);
    }
    const down = input.highFive ? liftable(m, me) : null;
    me.helping = down ? down.id : -1;
  } else me.helping = -1;
}

/**
 * One step of the match. `input` drives athlete 0 unless it is a bot; `remote` drives the other real players by athlete id (a room's
 * host runs the match for everyone), athlete 0 too when there is no `input` (the host sits elsewhere). Events of the step are in
 * `m.events` (the caller empties it)
 */
export function stepMatch(m: MatchState, dt: number, input: PlayerInput | null, remote?: Readonly<Record<number, PlayerInput>>): void {
  const step = Math.min(dt, 0.05);
  if (step <= 0) return;
  if (m.phase === 'countdown') {
    const before = Math.ceil(m.countdown);
    m.countdown -= step;
    const after = Math.ceil(m.countdown);
    if (after !== before && after > 0) m.events.push({ kind: 'count', n: after });
    if (m.countdown <= 0) {
      m.phase = 'play';
      m.events.push({ kind: 'go' });
    }
  }
  const me = m.athletes[0];
  if (input && !me.bot) drive(m, me, input, step);
  if (remote)
    for (const [id, r] of Object.entries(remote)) {
      const a = m.athletes[Number(id)];
      if (a && !a.bot && (a.id !== 0 || !input) && r) drive(m, a, r, step);
    }
  if (m.phase !== 'over') {
    for (const a of m.athletes) {
      tickAthlete(m, a, step);
      if (a.bot && a.brain) stepBot(m, a, step);
      // where they go, for the lead of a splash (a long hop is a respawn, not a walk)
      const mx = a.x - a.px;
      const mz = a.z - a.pz;
      const walked = Math.hypot(mx, mz) < 1.5 ? 1 - Math.exp(-10 * step) : 0;
      a.vx = walked ? a.vx + (mx / step - a.vx) * walked : 0;
      a.vz = walked ? a.vz + (mz / step - a.vz) * walked : 0;
      a.px = a.x;
      a.pz = a.z;
    }
    lift(m, step);
    flyPieces(m, step);
    // desks fold when their time is up
    for (const d of m.desks) {
      d.open = Math.min(1, d.open + step * 6);
      if (d.up) {
        d.life -= step;
        if (d.life <= 0) d.up = false;
      }
    }
    m.desks = m.desks.filter((d) => d.up || d.open > 0);
    for (const d of m.desks) if (!d.up) d.open = Math.max(0, d.open - step * 8);
    for (const d of m.drums) {
      if (d.up) continue;
      d.back -= step;
      if (d.back <= 0) d.up = true;
    }
    if (m.phase === 'play') {
      m.time += step;
      m.clock -= step;
      const c = m.crate;
      if (!c.ready) {
        c.next -= step;
        if (c.next <= 0) {
          c.ready = true;
          m.events.push({ kind: 'crateReady' });
        }
      } else {
        const taker = m.athletes.find((a) => a.state === 'play' && a.y < 0.6 && Math.hypot(a.x - c.x, a.z - c.z) < MATCH.crate.reach + 0.55);
        if (taker) {
          c.ready = false;
          c.next = MATCH.crate.every;
          taker.boost = MATCH.crate.boost;
          taker.desks = MATCH.desk.charges;
          taker.deskClock = 0;
          m.events.push({ kind: 'crate', who: taker.id });
        }
      }
      if (m.clock <= 0) {
        m.clock = 0;
        finish(m);
      }
    }
  }
}

/** The gear after `g` in the order the HUD shows them */
export const nextGear = (g: GearId): GearId => GEAR_ORDER[(GEAR_ORDER.indexOf(g) + 1) % GEAR_ORDER.length];

/** The arena's middle, for the bots */
export const ARENA_MIDDLE = toWorld(0, 0);
export { ARENA };
