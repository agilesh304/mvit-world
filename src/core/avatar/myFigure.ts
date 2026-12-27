import { createStore } from '../activities/store';
import type { AvatarStyle } from '../characters/avatarMesh';
import { FIGURE_STYLES, SETS, baseFigure, cleanFigure, sameFigure, type FigureLook, type FigureStyle } from '../data/figure';
import { isPreviewHost } from '../net/host';

/** This player's looks for the girl and the neutral character, each its own, kept on this device (the OG's is heroLook.ts, under its own key) */
export const FIGURE_KEY = 'mvit_world_figure_v1';
type Figures = Record<FigureStyle, FigureLook>;

const start = (): Figures => {
  const out: Figures = { girl: baseFigure('girl'), neutral: baseFigure('neutral') };
  if (typeof window === 'undefined') return out;
  try {
    const kept = JSON.parse(window.localStorage.getItem(FIGURE_KEY) ?? 'null') as Partial<Record<FigureStyle, unknown>> | null;
    for (const style of FIGURE_STYLES) out[style] = cleanFigure(style, kept?.[style]);
  } catch {
    // nothing kept, or nothing readable
  }
  // for shots: `?wearing=` with the name of a set, whatever this device has kept
  const asked = isPreviewHost() ? new URLSearchParams(window.location.search).get('wearing') : null;
  for (const style of FIGURE_STYLES) if (asked && asked in SETS[style]) out[style] = SETS[style][asked];
  return out;
};
export const myFigures = createStore<Figures>(start());
export function keepFigure(style: FigureStyle, look: FigureLook): void {
  const next = { ...myFigures.get(), [style]: cleanFigure(style, look) };
  myFigures.set(next);
  try {
    if (FIGURE_STYLES.every((s) => sameFigure(next[s], baseFigure(s)))) window.localStorage.removeItem(FIGURE_KEY);
    else window.localStorage.setItem(FIGURE_KEY, JSON.stringify(next));
  } catch {
    // private window: it lasts the visit
  }
}
/** Which of the three this player is (App writes it from the profile): the classroom's bench asks */
export const myStyle = createStore<AvatarStyle>('boy');
