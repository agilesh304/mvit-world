import { livePlayer } from '../controller/livePlayer';
import { crowd } from './campusNet';
import type { LivePerson } from './crowd';
import { playerAct, playerActAgo } from './flair';
import { GREET, greetOf, greetShow, type Greeter, type GreetKind, type GreetShow } from './greet';

/**
 * greet.ts on this screen: the player among everybody on the channel. The player's own greeting (AvatarKit poses it, LiveLayer walks them
 * in), and another player's with this one among the others (CampusNPCs poses theirs)
 */
const me: Greeter = { x: 0, z: 0, said: -1, saidAgo: 1e9 };
const others: Greeter[] = [];

/** The player as greet.ts sees everybody */
export function meAsGreeter(): Greeter {
  me.x = livePlayer.x;
  me.z = livePlayer.z;
  me.said = playerAct.act;
  me.saidAgo = playerActAgo();
  return me;
}

function everyoneBut(skip: Greeter | null, withMe: boolean): Greeter[] {
  others.length = 0;
  if (withMe) others.push(meAsGreeter());
  for (const p of crowd.people.values()) if (p.placed && p !== skip) others.push(p);
  return others;
}

export const myGreeting = (out: GreetShow): GreetShow => greetShow(meAsGreeter(), everyoneBut(null, false), out);
export const theirGreeting = (p: LivePerson, out: GreetShow): GreetShow => greetShow(p, everyoneBut(p, true), out);

/** The nearest other player within GREET.reach whose last act was the same kind of greeting (two offers that crossed: both said yes) */
export function greetingNear(kind: GreetKind): LivePerson | null {
  let best: LivePerson | null = null;
  let bestD: number = GREET.reach;
  for (const p of crowd.people.values()) {
    if (!p.placed || greetOf(p.said)?.kind !== kind) continue;
    const d = Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
