/**
 * The look editor (ui/LookSheet.tsx) has the campus itself for its mirror: while `on`, Player turns the body to `yaw`, where the lens of
 * LookStudio.tsx stands, and the hero's warm light after dark is up, so a colour chosen at night is seen. `close`: a face is being chosen
 * (ui/FigureSheet.tsx), the lens comes in on the head
 */
export const lookStage = { on: false, yaw: 0, close: false };

/** The lens in front of the player: which way it is wide and where the body stands in the picture, clear of the sheet */
export interface StudioFrame {
  fov: number;
  distance: number;
  /** of half the picture's width and height: the body's middle, right and up of the picture's own */
  right: number;
  up: number;
}
/** A laptop and a phone on its side: the sheet has the right. Upright: it has the lower half */
export const studioFrame = (aspect: number): StudioFrame => (aspect < 1 ? { fov: 50, distance: 3.9, right: 0, up: 0.5 } : { fov: 34, distance: 3.5, right: -0.42, up: 0 });
/** Close: the picture is this much narrower, the lens aimed this high over the feet (the whole body: BODY_AIM) */
export const CLOSE_UP = { zoom: 0.36, aim: 1.31 } as const;
export const BODY_AIM = 0.79;
/** The lens never comes nearer than this, whatever stands behind it */
export const STUDIO_NEAREST = 1.7;
