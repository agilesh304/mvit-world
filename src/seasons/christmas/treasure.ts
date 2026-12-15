import type { TreasureKind } from '../festive';
import { TREE } from './site';

/**
 * The instant catch under the canopy: a golden star or a slice of plum cake floats down beside the tree and drifts round it, just out of
 * reach until you jump. Plain rules, no three.js: verify jumps for one.
 */
export interface Treasure {
  kind: TreasureKind;
  /** angle round the tree, and which way it drifts */
  a: number;
  turn: 1 | -1;
  age: number;
  x: number;
  y: number;
  z: number;
}

export const CATCH = {
  /** circle round the tree it drifts on, and how fast, radians a second */
  ring: 2.6,
  drift: 0.32,
  from: 5.4,
  hover: 2.36,
  fall: 2.4,
  seconds: 26,
  /** how near the body has to be, and how far over its middle the hands reach. A standing student stays short of `hover` */
  near: 0.9,
  reach: 1.3,
  /** after dark one comes by itself this often while someone is about, the first one sooner */
  every: 55,
  first: 10,
  /** a bell brings the next one only this long after the last */
  rest: 9,
} as const;

function put(t: Treasure): Treasure {
  const k = Math.min(1, t.age / CATCH.fall);
  const ease = 1 - (1 - k) * (1 - k);
  t.x = TREE.x + Math.cos(t.a) * CATCH.ring;
  t.z = TREE.z + Math.sin(t.a) * CATCH.ring;
  t.y = CATCH.from + (CATCH.hover - CATCH.from) * ease + Math.sin(t.age * 2.1) * 0.07 * k;
  return t;
}
/** It comes down a step or two beside the player, on their side of the tree */
export function newTreasure(kind: TreasureKind, playerX: number, playerZ: number, turn: 1 | -1 = 1): Treasure {
  return put({ kind, a: Math.atan2(playerZ - TREE.z, playerX - TREE.x) + turn * 0.45, turn, age: 0, x: 0, y: 0, z: 0 });
}
/** `player` is the middle of the body (livePlayer) */
export function stepTreasure(t: Treasure, dt: number, player: { x: number; y: number; z: number }): 'caught' | 'gone' | null {
  t.age += dt;
  t.a += t.turn * CATCH.drift * dt;
  put(t);
  const up = t.y - player.y;
  if (Math.hypot(t.x - player.x, t.z - player.z) < CATCH.near && up < CATCH.reach && up > -0.8) return 'caught';
  return t.age > CATCH.seconds ? 'gone' : null;
}
