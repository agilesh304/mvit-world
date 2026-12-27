import { createStore } from '../activities/store';

/**
 * The girl and the neutral character (rig.ts and all it is made of) are a download of their own: asked for the first time somebody on the screen
 * is one of them, so whoever plays the OG among OGs never fetches a byte of it. Until it is there, and if it never comes, they are drawn by the
 * instanced body, as they were before
 */
type FigureKit = typeof import('./figures');
export const figureKit = createStore<FigureKit | null>(null);
let asked = false;
export function wantFigures(): void {
  if (asked) return;
  asked = true;
  import('./figures').then(
    (kit) => figureKit.set(kit),
    // offline for a moment: whoever asks next tries again
    () => void setTimeout(() => (asked = false), 4000)
  );
}
