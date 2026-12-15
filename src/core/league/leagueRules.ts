import type { Team } from './arenaLayout';

/**
 * The splash kit and the match rules of Ground League Phase 2A, as numbers (the match, the bots, the HUD and verify read them here).
 * Nobody is hurt in this game: a splash costs Cleanliness, at 0 you kneel to wipe the colour off, a teammate's High-Five gets you up.
 */
export type GearId = 'paper' | 'bottle' | 'balloon';
export const GEAR_ORDER: readonly GearId[] = ['paper', 'bottle', 'balloon'];

export interface GearSpec {
  /** launch speed and the pull of gravity, units per second (squared) */
  speed: number;
  gravity: number;
  /** seconds between two releases */
  cooldown: number;
  /** Cleanliness taken by one piece that lands */
  amount: number;
  /** radians of scatter round the aim */
  spread: number;
  /** what the bots and the aim help count as in reach */
  range: number;
  /** seconds a piece flies before it drops away */
  life: number;
  /** share of the normal speed while carried */
  move: number;
  /** pieces per release */
  count: number;
  /** a balloon bursts: Cleanliness within this radius, `amount` at the middle, `edge` at the rim */
  burst?: { radius: number; edge: number };
  /** the squeeze bottle's fill: drops, and the refill per second once you stop squeezing */
  tank?: { size: number; refill: number; wait: number };
  /** balloons in hand, and seconds for each new one */
  charges?: { size: number; every: number };
}

export const GEAR: Record<GearId, GearSpec> = {
  // the rubber band and a folded paper V: fast, straight, endless, a finisher
  paper: { speed: 34, gravity: 5, cooldown: 0.36, amount: 5.5, spread: 0.008, range: 30, life: 1.1, move: 1, count: 1 },
  // a mineral-water bottle with a hole in the cap, filled with ink-water and squeezed: a stream, strong close in, a bottle to watch
  bottle: { speed: 21, gravity: 9, cooldown: 0.085, amount: 1.7, spread: 0.035, range: 13, life: 0.85, move: 0.92, count: 1, tank: { size: 40, refill: 26, wait: 0.7 } },
  // two balloons at once, lobbed: a heavy burst round a corner
  balloon: { speed: 14.5, gravity: 13, cooldown: 0.9, amount: 12, spread: 0.07, range: 11, life: 1.8, move: 0.95, count: 2, burst: { radius: 1.6, edge: 5 }, charges: { size: 2, every: 2.8 } },
};

export const MATCH = {
  /** seconds of play, and the score that ends it early */
  seconds: 180,
  target: 15,
  countdown: 3,
  /** kneeling to wipe off before the walk back to the tent; a teammate's High-Five within this gets you up */
  downed: 5,
  respawn: 2.2,
  highFive: { hold: 1.3, reach: 1.7, back: 45 },
  /** drying off: Cleanliness comes back this fast once nothing has landed for `delay` seconds */
  dry: { delay: 4, rate: 6 },
  /** the glowing crate in the middle wakes up every `every` seconds: the first to reach it runs faster for a while and gets every desk back */
  crate: { first: 30, every: 40, reach: 1.45, boost: 6, speed: 1.3 },
  /** Colour-Splash drums: a hit bursts them over everyone of the other team within `radius` */
  drum: { radius: 2.5, amount: 22, back: 25, cloud: 3.5 },
  /** the Pop-Up Exam Desk: charges, seconds per new charge, pieces it stops before folding, its size, how far in front it opens (the other distances are tried when
   *  that spot is taken) */
  desk: { charges: 2, every: 20, hp: 5, width: 1.25, height: 0.98, depth: 0.16, life: 14, ahead: [1.8, 1.5, 2.1, 1.25], gap: 0.8 },
  /** a body to land a splash on: radius, and its height standing, ducked and kneeling */
  body: { r: 0.34, stand: 1.48, crouch: 1.08, kneel: 0.9 },
  /** where a splash leaves from: hand height, standing and ducked */
  hand: { stand: 1.2, crouch: 0.86 },
  /** speed shares: ducked; the player's walk and sprint (the arena is small for a full campus sprint) */
  speed: { crouch: 0.5, walk: 1, run: 0.72, bot: 5.0 },
} as const;

/** The colour each team's splashes leave on the other: Blue throws cyan, Orange throws pink, so a splashed jersey reads at a glance */
export const SPLASH: Record<Team, string> = { blue: '#35d0ff', orange: '#ff4fa8' };

/** The ink in it, as the stains and drops show it: Blue's royal-blue fountain ink, Orange's red one, the two bottles of every exam hall */
export const INK: Record<Team, string> = { blue: '#2453ea', orange: '#e51f5c' };

/** The seven bots. Names only, no likeness of anyone */
export const BOT_NAMES: Record<Team, string[]> = {
  blue: ['Arun', 'Divya', 'Karthi'],
  orange: ['Meena', 'Rahul', 'Priya', 'Vijay'],
};
