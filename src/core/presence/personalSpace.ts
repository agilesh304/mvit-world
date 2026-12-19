/**
 * Players do not stand inside each other: two bodies closer than `gap` are eased apart, each on its own screen (this one moves only the
 * player; the other's own game moves them). The push is a soft spring, never more than `speed`, well under a walk (PLAYER_MOTION.walk 3.6), so
 * walking on always wins: nobody can be pinned, trapped in a corner or kept out of a doorway by someone standing in it. Seated players and a
 * move made together (a handshake stands closer on purpose) are left alone. Pure: verify plays it through.
 */
export const SPACE = {
  /** body centre to body centre, units (0.66 m): shoulders brushing */
  gap: 0.55,
  /** the most the push moves the player, units a second */
  speed: 1.5,
} as const;

interface Body {
  x: number;
  z: number;
  placed: boolean;
  sit: boolean;
  away: boolean;
}

/**
 * The player's push this frame, as a velocity (units a second) into `out`, from where they stand among `others`. Deeper in, harder, up to
 * SPACE.speed. Two on the very same spot part along `tie` (a bearing the two screens differ in, so they go opposite ways)
 */
export function personalSpace(x: number, z: number, others: Iterable<Body>, tie: number, out: { x: number; z: number }): { x: number; z: number } {
  let px = 0;
  let pz = 0;
  for (const o of others) {
    if (!o.placed || o.sit || o.away) continue;
    const dx = x - o.x;
    const dz = z - o.z;
    const d = Math.hypot(dx, dz);
    if (!(d < SPACE.gap)) continue;
    const deep = (SPACE.gap - d) / SPACE.gap;
    if (d > 1e-3) {
      px += (dx / d) * deep;
      pz += (dz / d) * deep;
    } else {
      px += Math.sin(tie) * deep;
      pz += Math.cos(tie) * deep;
    }
  }
  const len = Math.hypot(px, pz);
  if (!(len > 1e-6)) {
    out.x = 0;
    out.z = 0;
    return out;
  }
  // a spring: deeper in pushes harder, eased so a brush is barely felt
  const k = (SPACE.speed * Math.min(1, len) * (0.35 + 0.65 * Math.min(1, len))) / len;
  out.x = px * k;
  out.z = pz * k;
  return out;
}
