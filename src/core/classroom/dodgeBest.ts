/** Last Bench Dodge's personal best, kept on this device (a number; anything else reads as 0) */
const KEY = 'mvit_world_dodge_best';

export function loadDodgeBest(): number {
  try {
    const n = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : 0);
    return Number.isFinite(n) && n > 0 ? Math.min(99999, Math.floor(n)) : 0;
  } catch {
    return 0;
  }
}

export function saveDodgeBest(score: number): void {
  try {
    if (Number.isFinite(score) && score > loadDodgeBest()) localStorage.setItem(KEY, String(Math.floor(score)));
  } catch {
    // private mode: the best lasts the visit
  }
}
