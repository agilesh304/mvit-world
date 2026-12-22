/**
 * The sky look (seasons/newYear): while fireworks play, in the last minute of the year, and for a while after this player lets a lantern
 * go or sends a rocket up, a follow camera standing still with no hand on it eases its gaze up to the sky (ViewRig.gaze), so the show is in
 * the frame from eye level instead of above it. Walking levels it again (ViewRig.level); a drag takes over, and the sky look then leaves the
 * camera alone until the next reason to look up. Never with reduced motion.
 */
export const SKY_LOOK = {
  /** the follow pitch it eases to: the boom at its low angle and the lens tilted about 30 degrees up past it (viewModes.ts skyTilt) */
  pitch: -0.8,
  /** radians a second at most, so it reads as a gentle look up */
  rate: 0.45,
  /** seconds after a lantern or a rocket of one's own */
  own: 9,
} as const;

export const skyLook = {
  /** held on by the layer: a show is playing, the countdown is on */
  hold: false,
  /** performance.now() until which a lantern or rocket of one's own keeps it on */
  until: 0,
  /** performance.now() of the last drag: a hand on the camera wins until the next reason to look up */
  handAt: -1e9,
  /** performance.now() of the latest reason to look up */
  since: -1e9,
};

/** A reason to look up begins now (a show, the countdown, a lantern of one's own) */
export function lookUp(seconds = 0, now = performance.now()): void {
  skyLook.since = now;
  if (seconds > 0) skyLook.until = Math.max(skyLook.until, now + seconds * 1000);
}

/** Whether the follow camera should look up right now */
export function skyLookWanted(now = performance.now()): boolean {
  return (skyLook.hold || now < skyLook.until) && skyLook.handAt < skyLook.since;
}
