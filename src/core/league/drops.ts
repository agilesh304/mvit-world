import { createBrain } from './leagueBots';
import type { MatchState, PlayerInput } from './leagueMatch';
import { sameSeat } from './seats';
import type { LeagueSetup } from './squad';

/**
 * Somebody left mid-match (squad.ts `netDrops`): a guest's seat goes to a bot (on the host); the host gone, every other seat does and this
 * screen runs on (on a guest). Never in a duel: squad.ts `afterLeave` pushes no drop there, the match stops instead. Pure: verify counts
 * the bots. Returns how many athletes became bots
 */
export function applyDrops(m: MatchState, setup: LeagueSetup | null, meId: number, drops: Array<{ peer: string }>, inputs: Record<number, PlayerInput>): number {
  let made = 0;
  while (drops.length) {
    const drop = drops.shift()!;
    for (const a of m.athletes) {
      const h = setup?.humans.find((x) => x.peer === drop.peer && sameSeat(x, a));
      if (a.id === meId || a.bot || (drop.peer !== 'host' && !h)) continue;
      a.bot = true;
      a.brain = createBrain(m, a);
      delete inputs[a.id];
      made++;
    }
  }
  return made;
}
