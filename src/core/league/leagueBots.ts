import { ROLE_SPOTS, toWorld } from './arenaLayout';
import { GEAR, MATCH, type GearId } from './leagueRules';
import { findPath, nearestNode, NAV } from './navGrid';
import { canSee, chestY, enemyOf, handY, lob, openDesk, release, type Athlete, type MatchState } from './leagueMatch';

/**
 * The seven bots: one role each (a perch on the buses or the tower, the middle, a flank), a walk on the arena's map to get there, and
 * the habits of a fair Sports Day player: see someone, take a moment, splash with the gear that suits the distance, duck behind cover when
 * splashed, pop up to answer, High-Five a kneeling teammate, run for the crate when it glows. They aim with a human wobble, never perfectly.
 */
export interface BotBrain {
  role: string;
  home: [number, number, number];
  away: [number, number, number];
  mode: 'roam' | 'fight' | 'peek' | 'lift' | 'crate';
  path: number[];
  step: number;
  goal: number;
  repath: number;
  from: [number, number, number];
  think: number;
  target: number;
  react: number;
  /** a spot behind cover to fight from, its rhythm and the clock */
  peek: { node: number; hide: boolean; t: number; lost: number };
  strafe: { node: number; t: number };
  wander: number;
  stuck: { t: number; x: number; z: number };
  lift: number;
  skill: { aim: number; react: number };
}

export function createBrain(m: MatchState, a: Athlete): BotBrain {
  const spots = ROLE_SPOTS[a.team];
  const i = a.team === 'blue' ? a.slot - 1 : a.slot;
  const spot = spots[(i + spots.length) % spots.length];
  const enemy = ROLE_SPOTS[enemyOf(a.team)];
  const push = enemy.find((s) => s.role === spot.role && s.h === 0) ?? enemy.find((s) => s.role === 'mid')!;
  const [hx, hz] = toWorld(spot.u + (i < 0 ? 1.4 : 0), spot.v + (i < 0 ? -2.4 : 0));
  // push: towards the other side's spot, but stopping short of their tent
  const [px, pz] = toWorld(push.u * 0.7, push.v);
  return {
    role: i < 0 ? 'mid' : spot.role,
    home: [hx, spot.h, hz],
    away: [px, 0, pz],
    mode: 'roam',
    path: [],
    step: 0,
    goal: -1,
    repath: 0,
    from: [a.x, a.y, a.z],
    think: m.rand() * 0.3,
    target: -1,
    react: 0,
    peek: { node: -1, hide: true, t: 0, lost: 0 },
    strafe: { node: -1, t: 0 },
    wander: 0,
    stuck: { t: 0, x: a.x, z: a.z },
    lift: -1,
    skill: { aim: 0.055 + m.rand() * 0.03, react: 0.32 + m.rand() * 0.22 },
  };
}

/** Roles that hold a high spot: the bus roofs and the referee tower */
const perched = (b: BotBrain) => b.role === 'perch' || b.role === 'tower';

const gauss = (r: () => number) => (r() + r() + r() - 1.5) / 1.5;

/** Straight walk between two nodes on one level: every quarter unit on the map at that height */
function straight(m: MatchState, a: number, b: number): boolean {
  const g = m.world.nav;
  if (Math.abs(g.y[a] - g.y[b]) > 0.01) return false;
  const d = Math.hypot(g.x[b] - g.x[a], g.z[b] - g.z[a]);
  const n = Math.ceil(d / 0.25);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = g.x[a] + (g.x[b] - g.x[a]) * t;
    const z = g.z[a] + (g.z[b] - g.z[a]) * t;
    const k = nearestNode(g, x, g.y[a], z, 0.5);
    if (k < 0 || Math.abs(g.y[k] - g.y[a]) > 0.01 || Math.hypot(g.x[k] - x, g.z[k] - z) > NAV.spacing * 0.75) return false;
  }
  return true;
}

/** A route to node `goal`, with the zigzag of the grid pulled straight where the floor allows */
function route(m: MatchState, a: Athlete, b: BotBrain, goal: number): void {
  const g = m.world.nav;
  const startNode = nearestNode(g, a.x, a.y, a.z, 2);
  const raw = findPath(g, startNode, goal);
  b.goal = goal;
  b.repath = 1.6 + m.rand() * 0.6;
  b.from = [a.x, a.y, a.z];
  if (!raw) {
    b.path = [];
    return;
  }
  const out: number[] = [];
  let i = 0;
  while (i < raw.length - 1) {
    let j = Math.min(raw.length - 1, i + 10);
    while (j > i + 1 && !straight(m, raw[i], raw[j])) j--;
    out.push(raw[j]);
    i = j;
  }
  b.path = out.length ? out : [goal];
  b.step = 0;
}

function goTo(m: MatchState, a: Athlete, b: BotBrain, x: number, y: number, z: number): void {
  const n = nearestNode(m.world.nav, x, y, z, 3);
  if (n < 0) return;
  // a new goal, or the same one after a while (a failed route waits too, it is the dearest call a bot makes)
  if (n !== b.goal || b.repath <= 0) route(m, a, b, n);
}

/** A node near `a` where a crouched body is hidden from `o` but a standing one sees them: the place to peek from */
function findPeek(m: MatchState, a: Athlete, o: Athlete): number {
  const g = m.world.nav;
  let best = -1;
  let bestScore = Infinity;
  const ox = o.x;
  const oy = o.y + 1.36;
  const oz = o.z;
  for (let tries = 0; tries < 26; tries++) {
    const ang = m.rand() * Math.PI * 2;
    const r = 1 + m.rand() * 5;
    const n = nearestNode(g, a.x + Math.cos(ang) * r, a.y, a.z + Math.sin(ang) * r, 1);
    if (n < 0 || Math.abs(g.y[n] - a.y) > 1) continue;
    const [x, y, z] = [g.x[n], g.y[n], g.z[n]];
    const d = Math.hypot(x - ox, z - oz);
    if (d < 4) continue;
    const hiddenLow = !lineFree(m, ox, oy, oz, x, y + MATCH.body.crouch - 0.08, z) && !lineFree(m, ox, oy, oz, x, y + 0.6, z);
    if (!hiddenLow) continue;
    const seesUp = lineFree(m, x, y + 1.36, z, ox, o.y + 1.0, oz);
    if (!seesUp) continue;
    const score = Math.hypot(x - a.x, z - a.z) + Math.abs(d - 9) * 0.15;
    if (score < bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return best;
}

function lineFree(m: MatchState, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  return m.world.cover.clear(ax, ay, az, bx, by, bz);
}

function pickGear(a: Athlete, d: number): GearId {
  if (d < 6.5 && a.balloons >= 1) return 'balloon';
  if (d < 11 && a.tank > 10) return 'pichkari';
  return 'paper';
}

function think(m: MatchState, a: Athlete, b: BotBrain): void {
  // who is in sight
  let target: Athlete | null = null;
  let td = Infinity;
  for (const o of m.athletes) {
    if (o.team === a.team || o.state !== 'play') continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y, o.z - a.z);
    if (d > 28 || d >= td) continue;
    if (canSee(m, a, o, true)) {
      td = d;
      target = o;
    }
  }
  if (target && target.id !== b.target) b.react = b.skill.react * (0.8 + m.rand() * 0.5);
  b.target = target ? target.id : -1;

  // a kneeling teammate comes first unless the fight is in their face
  let down: Athlete | null = null;
  let dd = 14;
  for (const o of m.athletes) {
    if (o === a || o.team !== a.team || o.state !== 'down' || o.timer < 1.0) continue;
    const d = Math.hypot(o.x - a.x, o.z - a.z);
    if (d < dd) {
      dd = d;
      down = o;
    }
  }
  const c = m.crate;
  const crateDist = Math.hypot(c.x - a.x, c.z - a.z);
  const nearestToCrate = m.athletes.filter((o) => o.team === a.team && o.state === 'play').every((o) => Math.hypot(c.x - o.x, c.z - o.z) >= crateDist - 0.01);

  if (down && (!target || td > 8 || dd < 3)) {
    b.mode = 'lift';
    b.lift = down.id;
  } else if (c.ready && (b.role === 'mid' || nearestToCrate) && (!target || td > 7)) {
    b.mode = 'crate';
  } else if (target && perched(b) && Math.hypot(b.home[0] - a.x, b.home[2] - a.z) > 2.2 && td > 6) {
    // a perch bot keeps climbing (splashing on the way) unless someone is right there
    b.mode = 'roam';
    if (a.cool <= 0) a.gear = pickGear(a, td);
  } else if (target) {
    if (b.mode !== 'peek' && a.clean < 55) {
      const n = findPeek(m, a, target);
      if (n >= 0) {
        b.mode = 'peek';
        b.peek = { node: n, hide: true, t: 0.8, lost: 0 };
      } else b.mode = 'fight';
    } else if (b.mode !== 'peek') b.mode = 'fight';
    // gear for the distance, swapped only between releases
    if (a.cool <= 0) a.gear = pickGear(a, td);
    // a desk when it is getting wet and the other is close but not on top
    if (a.desks > 0 && a.clean < 62 && td > 3 && td < 14 && a.y < 0.2 && m.rand() < 0.3) {
      a.heading = Math.atan2(target.x - a.x, target.z - a.z);
      if (openDesk(m, a)) {
        b.mode = 'peek';
        b.peek = { node: nearestNode(m.world.nav, a.x, a.y, a.z, 1), hide: true, t: 1.0, lost: 0 };
      }
    }
  } else {
    if (b.mode === 'peek') {
      b.peek.lost += 0.3;
      if (b.peek.lost > 2.2) b.mode = 'roam';
    } else b.mode = 'roam';
  }
  if (b.mode === 'peek' && a.clean > 80) b.mode = target ? 'fight' : 'roam';
}

/** Aim at `o` with the bot's own wobble, and let go if the gear is ready */
function splashAt(m: MatchState, a: Athlete, b: BotBrain, o: Athlete): void {
  const d = Math.hypot(o.x - a.x, o.z - a.z);
  const g = GEAR[a.gear];
  if (d > g.range * 1.1) return;
  // lead a walking target by about the flight time
  const lead = o.speed * (d / g.speed) * 0.6;
  const tx = o.x + Math.sin(o.heading) * lead;
  const tz = o.z + Math.cos(o.heading) * lead;
  const exact = lob(a.gear, tx - a.x, chestY(o) - handY(a), tz - a.z);
  const wobble = b.skill.aim * (1 + d / 18);
  const yaw = gauss(m.rand) * wobble;
  const pitch = gauss(m.rand) * wobble * 0.7;
  const [x, y, z] = exact;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  release(m, a, x * c + z * s, y + pitch, -x * s + z * c);
}

export function stepBot(m: MatchState, a: Athlete, dt: number): void {
  const b = a.brain!;
  a.helping = -1;
  if (a.state !== 'play') {
    b.path = [];
    b.mode = 'roam';
    a.speed = 0;
    return;
  }
  if (m.phase !== 'play') {
    a.speed = 0;
    return;
  }
  b.think -= dt;
  b.repath -= dt;
  b.react -= dt;
  if (b.think <= 0) {
    think(m, a, b);
    b.think = 0.2 + m.rand() * 0.14;
  }
  const g = m.world.nav;
  const target = b.target >= 0 ? m.athletes[b.target] : null;
  let wantMove = true;
  a.crouch = false;

  switch (b.mode) {
    case 'lift': {
      const o = m.athletes[b.lift];
      if (!o || o.state !== 'down') {
        b.mode = 'roam';
        break;
      }
      const d = Math.hypot(o.x - a.x, o.z - a.z);
      if (d < MATCH.highFive.reach - 0.4 && Math.abs(o.y - a.y) < 0.8) {
        wantMove = false;
        a.helping = o.id;
        a.heading = Math.atan2(o.x - a.x, o.z - a.z);
      } else goTo(m, a, b, o.x, o.y, o.z);
      break;
    }
    case 'crate': {
      const c = m.crate;
      if (!c.ready) {
        b.mode = 'roam';
        break;
      }
      // the side of the crate facing home
      const [hx, hz] = [b.home[0] - c.x, b.home[2] - c.z];
      const l = Math.hypot(hx, hz) || 1;
      goTo(m, a, b, c.x + (hx / l) * 1.25, 0, c.z + (hz / l) * 1.25);
      break;
    }
    case 'peek': {
      const n = b.peek.node;
      if (n < 0) {
        b.mode = 'fight';
        break;
      }
      const there = Math.hypot(g.x[n] - a.x, g.z[n] - a.z) < 0.35;
      if (!there) {
        goTo(m, a, b, g.x[n], g.y[n], g.z[n]);
        break;
      }
      wantMove = false;
      b.peek.t -= dt;
      if (b.peek.t <= 0) {
        b.peek.hide = !b.peek.hide;
        b.peek.t = b.peek.hide ? 0.6 + m.rand() * 0.7 : 0.8 + m.rand() * 0.9;
      }
      a.crouch = b.peek.hide;
      break;
    }
    case 'fight': {
      if (!target) {
        b.mode = 'roam';
        break;
      }
      const d = Math.hypot(target.x - a.x, target.z - a.z);
      const reach = GEAR[a.gear].range;
      // up on a perch they hold it: side-steps only, no running down after anyone
      const holds = perched(b) && Math.hypot(b.home[0] - a.x, b.home[2] - a.z) < 3.5 && a.y > 0.5;
      if (d > reach * 0.85 && !holds) goTo(m, a, b, target.x, target.y, target.z);
      else {
        // in reach: side-step now and then, or hold still and splash
        b.strafe.t -= dt;
        if (b.strafe.t <= 0) {
          b.strafe.t = 0.9 + m.rand() * 1.2;
          const side = m.rand() < 0.5 ? -1 : 1;
          const [fx, fz] = [(target.x - a.x) / (d || 1), (target.z - a.z) / (d || 1)];
          const back = d < 3 ? -1.2 : 0;
          b.strafe.node = m.rand() < 0.35 ? -1 : nearestNode(g, a.x - fz * side * 1.6 + fx * back, a.y, a.z + fx * side * 1.6 + fz * back, 0.8);
        }
        if (b.strafe.node >= 0 && Math.abs(g.y[b.strafe.node] - a.y) < 0.3) goTo(m, a, b, g.x[b.strafe.node], g.y[b.strafe.node], g.z[b.strafe.node]);
        else wantMove = false;
      }
      break;
    }
    default: {
      // roam: hold the home spot, later in the match take turns pushing up, wander a little once there
      const pushing = m.time > 35 + a.slot * 6 && Math.floor((m.time + a.slot * 11) / 26) % 2 === 1 && b.role !== 'perch' && b.role !== 'tower';
      const [x, y, z] = pushing ? b.away : b.home;
      b.wander -= dt;
      const d = Math.hypot(x - a.x, z - a.z);
      if (d > 2.5 || b.goal < 0) goTo(m, a, b, x, y, z);
      else if (b.wander <= 0) {
        b.wander = 2 + m.rand() * 3;
        const n = nearestNode(g, x + (m.rand() - 0.5) * 3, y, z + (m.rand() - 0.5) * 3, 1);
        if (n >= 0 && Math.abs(g.y[n] - y) < 0.3) route(m, a, b, n);
      }
    }
  }

  // splash whoever is in sight once the reaction time is over (not while ducked)
  if (target && target.state === 'play' && b.react <= 0 && !a.crouch && canSee(m, a, target)) {
    a.heading = Math.atan2(target.x - a.x, target.z - a.z);
    splashAt(m, a, b, target);
  }

  // walk the route
  const speed = MATCH.speed.bot * GEAR[a.gear].move * (a.crouch ? MATCH.speed.crouch : 1) * (a.boost > 0 ? MATCH.crate.speed : 1);
  let moved = 0;
  if (wantMove && b.step < b.path.length) {
    let budget = speed * dt;
    while (budget > 0 && b.step < b.path.length) {
      const n = b.path[b.step];
      const dx = g.x[n] - a.x;
      const dz = g.z[n] - a.z;
      const d = Math.hypot(dx, dz);
      const seg = Math.hypot(g.x[n] - b.from[0], g.z[n] - b.from[2]) || 1;
      if (d <= budget) {
        a.x = g.x[n];
        a.z = g.z[n];
        a.y = g.y[n];
        budget -= d;
        moved += d;
        b.from = [a.x, a.y, a.z];
        b.step++;
      } else {
        a.x += (dx / d) * budget;
        a.z += (dz / d) * budget;
        moved += budget;
        const share = Math.max(0, Math.min(1, 1 - (d - budget) / seg));
        a.y = b.from[1] + (g.y[n] - b.from[1]) * share;
        budget = 0;
        if (a.aim <= 0) a.heading = Math.atan2(dx, dz);
      }
    }
  }
  a.speed = moved / dt;

  // teammates do not stand inside one another
  for (const o of m.athletes) {
    if (o === a || o.state === 'out' || Math.abs(o.y - a.y) > 0.8) continue;
    const dx = a.x - o.x;
    const dz = a.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.72 || d < 1e-4) continue;
    const push = (0.72 - d) * 0.5;
    const nx = a.x + (dx / d) * push;
    const nz = a.z + (dz / d) * push;
    const k = nearestNode(g, nx, a.y, nz, 0.6);
    if (k >= 0 && Math.abs(g.y[k] - a.y) < 0.35 && Math.hypot(g.x[k] - nx, g.z[k] - nz) < NAV.spacing * 0.75) {
      a.x = nx;
      a.z = nz;
    }
  }

  // stuck against something: think again and take a fresh route
  b.stuck.t += dt;
  if (b.stuck.t > 1.2) {
    if (wantMove && b.path.length && Math.hypot(a.x - b.stuck.x, a.z - b.stuck.z) < 0.15) {
      b.path = [];
      b.goal = -1;
      b.think = 0;
    }
    b.stuck = { t: 0, x: a.x, z: a.z };
  }
}
