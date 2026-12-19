import type { DodgeHud } from './classroomState';

/**
 * The classroom's music (audio/soundtrack.ts `classroom`): calm (the day track through the walls) until Last Bench Dodge's streak runs
 * high, then the chase loop punched in; back to calm when the run ends. Pure: verify checks it
 */
export const RUSH = {
  /** the score that brings the chase loop in */
  score: 20,
  /** or the wave (its index: 2 is the third lecturer) */
  wave: 2,
} as const;

export function classroomMusic(hud: Pick<DodgeHud, 'phase' | 'score' | 'wave'>): 'calm' | 'rush' {
  return hud.phase === 'play' && (hud.score >= RUSH.score || hud.wave >= RUSH.wave) ? 'rush' : 'calm';
}
