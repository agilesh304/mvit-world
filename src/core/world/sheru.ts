/**
 * Sheru Bhai's state shared by App (the corner's spots) and SheruLayer (what he and the rain do), without three.js. Make It Rain is for
 * show only: it never touches coins, attendance or conduct.
 */
export const RAIN = {
  /** how long one burst of golden passes and coupons lasts, seconds */
  seconds: 3.6,
  /** before he will throw again */
  cooldown: 8,
  /** pieces in one burst (one instanced draw call while it plays) */
  count: 56,
} as const;

/** How often his lines change while you are near, seconds */
export const SHERU_LINE_SECONDS = 6.5;

export const sheruState = {
  /** when the last burst began (performance clock, seconds) */
  rainAt: -1e9,
  rains: 0,
};

const now = (): number => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);

/** Make It Rain, if he has the gold ready (false inside the cooldown) */
export function askRain(at = now()): boolean {
  if (at - sheruState.rainAt < RAIN.cooldown) return false;
  sheruState.rainAt = at;
  sheruState.rains++;
  return true;
}

/** 0..1 through the burst playing now, or -1 */
export function rainProgress(at = now()): number {
  const t = (at - sheruState.rainAt) / RAIN.seconds;
  return t >= 0 && t < 1 ? t : -1;
}

export const sheruClock = now;

/** For shots (`?rain=0.4`): a burst held at that point of its flight, frozen for the camera. Returns a stop function */
export function holdRain(phase: number): () => void {
  sheruState.rains++;
  const hold = () => (sheruState.rainAt = now() - Math.min(0.99, Math.max(0, phase)) * RAIN.seconds);
  hold();
  const timer = setInterval(hold, 50);
  return () => clearInterval(timer);
}
