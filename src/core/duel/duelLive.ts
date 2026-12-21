import { isMuted } from '../chat/chatClient';
import type { PenId } from '../data/pens';
import { campusEvents, campusHubDuels, crowd, sendDuel } from '../presence/campusNet';
import { createDuels } from './duel';

/** What App tells the duels about this player: in a match or a window (answer `busy`), and the pen in hand */
export const duelSelf = { busy: false, pen: 'ballpoint' as PenId };

/** This device's duels, on the campus channel */
export const duels = createDuels({
  now: () => Date.now(),
  send: sendDuel,
  people: () => crowd.people.values(),
  busy: () => duelSelf.busy,
  muted: isMuted,
  pen: () => duelSelf.pen,
  hubOk: campusHubDuels,
  dodge: () => true,
});
campusEvents.dueled = duels.receive;
