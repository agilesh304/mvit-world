import { OFFER, YES } from './crowd';

/**
 * The moves two players make together, without three.js or a network: a handshake, a fist bump and a selfie together. One holds an offer out
 * to another (an `OFFER` act, addressed to them); the other meets it with a `YES` (an act too), and both play the move. Nothing but the two
 * act numbers travels, so every screen works the move out the same way from what it already has: who said what, how long ago, and where they
 * stand. verify plays it through.
 */
export type GreetKind = keyof typeof OFFER;
export const GREET_KINDS: readonly GreetKind[] = ['shake', 'bump', 'selfie'];

export const GREET = {
  /** an offer stands this long, seconds, then the hand goes down */
  offer: 10,
  /** the move together, seconds: a handshake's pumps, a fist bump's tap, a selfie's pose (the phone stays up as long as its owner likes) */
  together: { shake: 3, bump: 2, selfie: 10 } as Record<GreetKind, number>,
  /** the one who meets an offer steps in first: the hands meet this long into the move, seconds */
  lead: 0.6,
  /** close enough to meet an offer, units (walk up first from further): a chat's reach (LiveLayer `WAVE_REACH`) with a step to spare */
  reach: 4,
  /** how fast the one who meets an offer steps in, units a second */
  step: 4.2,
  /** body centre to body centre, facing, for the two right hands to meet halfway: units (0.8 m) */
  gap: 0.66,
  /** the partner of a move stands within this of the one who offered it (further, it is some other pair's) */
  pair: 1.8,
  /** a selfie together: the guest stands this far to the host's left (the side the lens is on, which leaves the phone arm free) and a
   *  little behind, units */
  guest: { side: 0.6, back: 0.12 },
  /** seconds to raise the hand, and to put it down */
  up: 0.25,
  down: 0.35,
} as const;

/** The kind of an offer or of a yes, or null for any other act */
export function greetOf(act: number): { kind: GreetKind; yes: boolean } | null {
  for (const kind of GREET_KINDS) {
    if (act === OFFER[kind]) return { kind, yes: false };
    if (act === YES[kind]) return { kind, yes: true };
  }
  return null;
}

/** What a screen knows of somebody: where they stand, their last act and how long ago */
export interface Greeter {
  x: number;
  z: number;
  said: number;
  saidAgo: number;
}

/**
 * How a greeting shows on somebody this frame. `amount` 0..1 the arm out (a handshake's or a fist bump's right hand; a selfie guest's wave);
 * `together` whether the move is under way with a partner, and `t` its seconds so far; `partner` who it is with (one of `others`), if anyone
 */
export interface GreetShow {
  kind: GreetKind | null;
  amount: number;
  together: boolean;
  t: number;
  partner: Greeter | null;
}

const ease = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  return s * s * (3 - 2 * s);
};
/** Up over GREET.up, held, down over GREET.down before `length` runs out */
function envelope(t: number, length: number): number {
  if (!(t >= 0) || t >= length) return 0;
  return Math.min(ease(t / GREET.up), ease((length - t) / GREET.down));
}

/**
 * The greeting on `p`, given everybody else the screen knows (`others`; on another player's screen that includes this player). A YES is
 * the move together from its first moment. An OFFER holds the hand out until somebody near meets it with the same kind's YES, which then
 * plays the move with them; a selfie offer holds no hand out (the phone comes up when it is met)
 */
export function greetShow(p: Greeter, others: Iterable<Greeter>, out: GreetShow): GreetShow {
  out.kind = null;
  out.amount = 0;
  out.together = false;
  out.t = 0;
  out.partner = null;
  const g = greetOf(p.said);
  if (!g) return out;
  const length = GREET.together[g.kind];
  if (g.yes) {
    if (p.saidAgo >= length) return out;
    out.kind = g.kind;
    out.together = true;
    out.t = p.saidAgo;
    out.amount = envelope(p.saidAgo, length);
    out.partner = nearest(p, others, OFFER[g.kind], p.saidAgo);
    return out;
  }
  if (p.saidAgo >= GREET.offer) return out;
  // met: the nearest who said the same kind's yes since this offer
  const met = nearest(p, others, YES[g.kind], -1, p.saidAgo);
  out.kind = g.kind;
  if (met) {
    out.partner = met;
    if (met.saidAgo >= length) return out;
    out.together = true;
    out.t = met.saidAgo;
    out.amount = g.kind === 'selfie' ? 0 : envelope(met.saidAgo, length);
    return out;
  }
  out.amount = g.kind === 'selfie' ? 0 : envelope(p.saidAgo, GREET.offer);
  return out;
}

/** The nearest of `others` within GREET.pair whose last act is `act`, said after `after` seconds ago (-1 any time) and before `before` */
function nearest(p: Greeter, others: Iterable<Greeter>, act: number, after = -1, before = Infinity): Greeter | null {
  let best: Greeter | null = null;
  let bestD: number = GREET.pair;
  for (const q of others) {
    if (q === p || q.said !== act || !(q.saidAgo < before) || (after >= 0 && !(q.saidAgo > after))) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

/**
 * The greeting hand's way off its meeting point (`greetHand`), in the body's own frame (up, forward), `t` seconds into a move together: a
 * handshake pumps up and down; a fist bump comes in, taps, and springs back
 */
export function greetHandMotion(kind: GreetKind, together: boolean, t: number): { dy: number; dz: number } {
  if (!together || kind === 'selfie') return { dy: 0, dz: kind === 'bump' ? -0.07 : -0.05 };
  const lead = GREET.lead;
  if (kind === 'shake') {
    const pump = ease((t - lead) / 0.2) * (1 - ease((t - (GREET.together.shake - 0.65)) / 0.25));
    return { dy: 0.035 * Math.sin((t - lead) * 15) * pump, dz: -0.05 * (1 - ease((t - lead + 0.3) / 0.3)) };
  }
  // the fist bump: in from a hand's breadth short, the tap as the move's lead runs out, then a spring back
  return { dy: 0.02 * ease((t - lead - 0.1) / 0.3), dz: -0.07 * (1 - ease((t - lead + 0.3) / 0.3)) - 0.08 * ease((t - lead - 0.12) / 0.35) };
}

/** Where the greeting right hand's palm meets the partner's, in the body's own frame (soles at 0, facing +Z, the right hand on -X) */
export const GREET_HAND: Record<'shake' | 'bump', { x: number; y: number; z: number }> = {
  shake: { x: 0, y: 0.86, z: GREET.gap / 2 },
  // the knuckles meet halfway, the palms a fist's depth back
  bump: { x: 0, y: 1.0, z: GREET.gap / 2 - 0.045 },
};

/**
 * Where the one who meets an offer stands, and which way they face: `gap` in front of a handshake's or a fist bump's offerer, from the way
 * they come; beside a selfie's host on their lens side, turned to the lens (the host's yaw and lens bearing: selfie.ts `SELFIE.side`)
 */
export function meetSpot(kind: GreetKind, me: { x: number; z: number }, host: { x: number; z: number; yaw: number }, lensSide: number): { x: number; z: number; yaw: number } {
  if (kind === 'selfie') {
    const { side, back } = GREET.guest;
    // the host's left is their own +X: (cos yaw, -sin yaw); their forward (sin yaw, cos yaw)
    const x = host.x + Math.cos(host.yaw) * side - Math.sin(host.yaw) * back;
    const z = host.z - Math.sin(host.yaw) * side - Math.cos(host.yaw) * back;
    const lens = host.yaw + lensSide;
    // turned to the lens, which stands out in front of the host's face
    const lx = host.x + Math.sin(lens) * 1.0;
    const lz = host.z + Math.cos(lens) * 1.0;
    return { x, z, yaw: Math.atan2(lx - x, lz - z) };
  }
  let dx = me.x - host.x;
  let dz = me.z - host.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-3) {
    dx = Math.sin(host.yaw);
    dz = Math.cos(host.yaw);
  } else {
    dx /= d;
    dz /= d;
  }
  return { x: host.x + dx * GREET.gap, z: host.z + dz * GREET.gap, yaw: Math.atan2(-dx, -dz) };
}
