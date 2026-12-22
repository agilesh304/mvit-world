import { createStore } from '../activities/store';
import type { DuelLink, LinkStatus } from '../duel/duelLink';
import type { Pose } from './classroomLayout';
import { DUEL_KINDS, DUEL_LANES, dodgerOf, throwerOf } from './duelDodge';
import { createDodgeDuel, type DodgeDuelSetup } from './dodgeDuelNet';

/**
 * A duel against a bot in the same page, for the headless pictures only (`?play=class&duel=throw|dodge`, App): two ends of a duel link in
 * memory (30 ms apart, no network), the rival's DodgeDuel stepped on a timer. As a dodger the bot leans, ducks and sits up in turn (so it is
 * hit now and then); as a thrower it throws whenever its arm is free. Closing this page's end says bye to the bot, which stops.
 * Never reached by a real invite: only the `room` LOOPBACK_ROOM opens it (classroomState.ts classDuel)
 */
export const LOOPBACK_ROOM = 'loopback';
const DELAY_MS = 30;
const BOT_POSES: readonly Pose[] = ['up', 'left', 'up', 'right', 'duck', 'up'];

export function openLoopbackDuel(setup: DodgeDuelSetup): DuelLink {
  const ends = ([0, 1] as const).map((me): DuelLink => {
    const status = createStore<LinkStatus>('connecting');
    const link: DuelLink = {
      status,
      send: (msg) => {
        if (status.get() !== 'open') return;
        const copy = JSON.parse(JSON.stringify(msg));
        window.setTimeout(() => {
          const other = ends[me === 0 ? 1 : 0];
          if (other.status.get() === 'open') other.onMessage(copy);
        }, DELAY_MS);
      },
      onMessage: () => {},
      close: () => {
        if (status.get() === 'closed') return;
        status.set('closed');
        const other = ends[me === 0 ? 1 : 0];
        window.setTimeout(() => other.close(), DELAY_MS);
      },
    };
    return link;
  });
  const rival = createDodgeDuel({ ...setup, role: setup.role === 'host' ? 'guest' : 'host' }, ends[1]);
  let last = performance.now();
  let beat = 0;
  let n = 0;
  const timer = window.setInterval(() => {
    const t = performance.now();
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    beat += dt;
    const s = rival.state;
    const pose = BOT_POSES[Math.floor(beat / 0.7) % BOT_POSES.length];
    rival.frame(dt, dodgerOf(s.half) === rival.me ? pose : 'up');
    if (s.phase === 'play' && throwerOf(s.half) === rival.me && rival.hud.get().ready && beat > 1.2 * (n + 1)) {
      if (!rival.throwNow(DUEL_KINDS[n % 3], DUEL_LANES[(n * 2) % 3], 0.5)) n++;
    }
    if (ends[1].status.get() === 'closed') window.clearInterval(timer);
  }, 1000 / 60);
  window.setTimeout(() => ends.forEach((e) => e.status.set('open')), DELAY_MS);
  return ends[0];
}
