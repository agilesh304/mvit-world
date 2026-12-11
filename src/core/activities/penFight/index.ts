import { PenFightOverlay } from '../../../ui/penFight/PenFightOverlay';
import { MAX_MATCH_COINS, PAID_WINS_PER_DAY, PEN_FIGHT_ID } from '../../data/progressRules';
import { CAMPUS_ANCHORS } from '../../world/anchors';
import type { ActivityPlugin } from '../types';
import { PenFightScene } from './PenFightScene';

export const penFight: ActivityPlugin = {
  id: PEN_FIGHT_ID,
  kind: 'arena',
  status: 'open',
  title: { general: 'Pen Fight', local: 'Pen Fight' },
  pitch: {
    general: 'The oldest sport on the last bench. Flick your rival’s pen off the stone bench at APJ Space, best of three.',
    local: 'Last bench oda national sport. APJ Space bench la irundhu rival pen ah keezha thallu. Best of three!',
  },
  reward: { coins: MAX_MATCH_COINS, paidPerDay: PAID_WINS_PER_DAY },
  arena: { site: CAMPUS_ANCHORS.PEN_BENCH, teamSizes: [1] },
  lobby: 'pens',
  immersive: true,
  Scene: PenFightScene,
  Overlay: PenFightOverlay,
};
