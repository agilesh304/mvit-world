import type { TwoVoices } from '../data/types';

export type SnackId = 'tea' | 'samosa' | 'egg-puff' | 'medu-vada' | 'bajji';

export interface Snack {
  id: SnackId;
  name: string;
  /** Canteen Coins */
  price: number;
  /** Multipliers on the controller's own speeds, 1 = no change */
  speed: number;
  jump: number;
  seconds: number;
  perk: TwoVoices;
  eaten: TwoVoices;
}

/**
 * The boosts are bounded by the world, not by taste, and `npm run verify` checks both limits:
 * - speed: one physics step (1/45 s) must stay shorter than the body is wide, or a runner could pass through a thin wall
 * - jump: the highest leap must stay below the fence round the pond
 */
export const MAX_SPEED_BOOST = 1.35;
export const MAX_JUMP_BOOST = 1.2;

/** The menu on the wall, the order window and the rules all read this list */
export const SNACKS: Snack[] = [
  {
    id: 'tea', name: 'Tea', price: 10, speed: 1.15, jump: 1, seconds: 60,
    perk: { general: 'A little quicker on your feet', local: 'Thookam poidum, kaal vegama pogum' },
    eaten: { general: 'Hot, sweet and strong. You move a little quicker.', local: 'Oru sip, 8 AM class kooda ok thaan. Vegam yeridhu.' },
  },
  {
    id: 'samosa', name: 'Samosa', price: 15, speed: 1.25, jump: 1, seconds: 45,
    perk: { general: 'A good burst of speed', local: 'Bell adichaachu speed' },
    eaten: { general: 'Crisp corners, warm potato. Time to run.', local: 'Moonu corner, moonu gear. Odu machi!' },
  },
  {
    id: 'medu-vada', name: 'Medu Vada', price: 15, speed: 1, jump: 1.2, seconds: 60,
    perk: { general: 'Much higher jumps', local: 'Kudhicha vada maadhiri bounce' },
    eaten: { general: 'Light in the middle, and now so are you. Try a jump.', local: 'Naduvula ottai, adhaan ivlo lightu. Kudhichu paaru!' },
  },
  {
    id: 'egg-puff', name: 'Egg Puff', price: 20, speed: 1.15, jump: 1.15, seconds: 60,
    perk: { general: 'Quicker steps and higher jumps', local: 'Speed um undu, jump um undu' },
    eaten: { general: 'Flaky, filling and good for everything.', local: 'Shirt full ah thool, aana full energy. Paadhi muttai enga nu kekkaadha.' },
  },
  {
    id: 'bajji', name: 'Bajji', price: 25, speed: 1.35, jump: 1, seconds: 30,
    perk: { general: 'Top speed, for a short time', local: 'Full speed, 30 seconds thaan' },
    eaten: { general: 'Straight from the oil. Go while it lasts!', local: 'Milagaai bajji! Kaaram yerudhu, thanni thedi odu!' },
  },
];

export const snackById = (id: string): Snack | undefined => SNACKS.find((s) => s.id === id);
