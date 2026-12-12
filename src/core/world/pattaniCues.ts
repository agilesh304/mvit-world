/**
 * What Prof. Bora reacts to, from outside the Canvas (a tap on the car, a word with him) and from the errand (Kutty found, Kutty back).
 * PattaniLayer listens; nothing waits for an answer
 */
export type PattaniCue =
  /** someone pressed his horn */
  | 'horn'
  /** the errand starts: he shows what he lost */
  | 'panic'
  /** talked to again while Kutty is still missing */
  | 'remind'
  /** Kutty is in the player's hands */
  | 'found'
  /** Kutty is home */
  | 'thanks'
  /** talked to in the middle of another errand */
  | 'busy';

const listeners = new Set<(cue: PattaniCue) => void>();

export function cuePattani(cue: PattaniCue): void {
  listeners.forEach((f) => f(cue));
}

export function onPattaniCue(f: (cue: PattaniCue) => void): () => void {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}
