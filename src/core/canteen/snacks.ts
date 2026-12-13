import { requestedSeason } from '../../seasons/calendar';
import type { SeasonId } from '../../seasons/types';
import type { TwoVoices } from '../data/types';

export type SnackId = 'tea' | 'samosa' | 'egg-puff' | 'medu-vada' | 'bajji' | 'fresh-lime' | 'rose-milk' | 'sugarcane' | 'plum-cake';

export interface Snack {
  id: SnackId;
  name: string;
  /** Canteen Coins */
  price: number;
  /** Multipliers on the controller's own speeds, 1 = no change */
  speed: number;
  jump: number;
  /** Juices only: freshness it gives back, and a steady hand in every game for as long as it lasts (core/data/freshness.ts) */
  freshness?: number;
  seconds: number;
  perk: TwoVoices;
  eaten: TwoVoices;
  /** On the menu only while this season is on (seasons/calendar.ts) */
  season?: SeasonId;
}

/**
 * The boosts are bounded by the world, not by taste, and `npm run verify` checks both limits:
 * - speed: one physics step (1/45 s) must stay shorter than the body is wide, or a runner could pass through a thin wall
 * - jump: the highest leap must stay below the fence round the pond
 */
export const MAX_SPEED_BOOST = 1.35;
export const MAX_JUMP_BOOST = 1.2;

/** Every snack there is, seasonal ones too: old records still find theirs */
export const ALL_SNACKS: Snack[] = [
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
    perk: { general: 'Much higher jumps', local: 'Jump panna rubber ball maadhiri bounce' },
    eaten: { general: 'Light in the middle, and now so are you. Try a jump.', local: 'Vada round, energy full. Oru jump panni paaru!' },
  },
  {
    id: 'egg-puff', name: 'Egg Puff', price: 20, speed: 1.15, jump: 1.15, seconds: 60,
    perk: { general: 'Quicker steps and higher jumps', local: 'Speed um undu, jump um undu' },
    eaten: { general: 'Flaky, filling and good for everything.', local: 'Shirt full ah crumbs, aana full energy. Egg paadhi thaan irukkum, adhu tradition.' },
  },
  {
    id: 'bajji', name: 'Bajji', price: 25, speed: 1.35, jump: 1, seconds: 30,
    perk: { general: 'Top speed, for a short time', local: 'Full speed, 30 seconds thaan' },
    eaten: { general: 'Straight from the oil. Go while it lasts!', local: 'Milagaai bajji! Kaaram yerudhu, water cooler thedi odu!' },
  },
  {
    id: 'fresh-lime', name: 'Fresh Lime', price: 10, speed: 1, jump: 1, freshness: 35, seconds: 90,
    perk: { general: 'Wakes you up, steadies the hand', local: 'Oru sip, kan thirandhudum' },
    eaten: { general: 'Salt and sweet, over ice. Your hands stop shaking.', local: 'Salt-sweet mix, Pondy veyil ku correct. Kai ippo steady.' },
  },
  {
    id: 'rose-milk', name: 'Rose Milk', price: 20, speed: 1, jump: 1, freshness: 60, seconds: 150,
    perk: { general: 'Cold, pink and calming', local: 'Pink colour, full cool' },
    eaten: { general: 'Chilled to the last drop. You could thread a needle.', local: 'Chill ah oru glass. Ippo oosi la nool kooda first try la pogum.' },
  },
  {
    id: 'sugarcane', name: 'Sugarcane Juice', price: 30, speed: 1, jump: 1, freshness: 100, seconds: 240,
    perk: { general: 'Completely fresh again', local: 'Karumbu juice, full charge' },
    eaten: { general: 'Pressed with ginger and lime. Good as new.', local: 'Inji, elumichai, karumbu. Battery 100 percent machi!' },
  },
  {
    id: 'plum-cake', name: 'Plum Cake', price: 20, speed: 1.15, jump: 1.15, seconds: 75, season: 'christmas',
    perk: { general: 'Christmas special: quicker and bouncier', local: 'Christmas special! Speed um jump um' },
    eaten: { general: 'Dark, rich and full of raisins, from the town bakery. Merry Christmas!', local: 'Town bakery plum cake! Oru slice ku rendu raisin bonus. Merry Christmas machi!' },
  },
];

/** The menu on the wall, the order window and the rules all read this list: everything not seasonal, and what is in season */
export const SNACKS: Snack[] = ALL_SNACKS.filter((s) => !s.season || s.season === requestedSeason());

/** Keeps a hand steady while it lasts */
export const isJuice = (s: Snack): boolean => (s.freshness ?? 0) > 0;

export const snackById = (id: string): Snack | undefined => ALL_SNACKS.find((s) => s.id === id);
