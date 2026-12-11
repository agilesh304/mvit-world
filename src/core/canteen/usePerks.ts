import { useCallback, useEffect, useState } from 'react';
import { eatSnack, perkEffect, tickPerks, type ActivePerk } from './perks';
import type { Snack } from './snacks';

const TICK_MS = 250;

/** Snack boosts of this visit. The clock stands still while a window covers the campus */
export function usePerks(paused: boolean) {
  const [active, setActive] = useState<ActivePerk[]>([]);
  const running = active.length > 0 && !paused;

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const seconds = Math.min(1, (now - last) / 1000); // a tab in the background costs nothing
      last = now;
      setActive((a) => tickPerks(a, seconds));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running]);

  const eat = useCallback((snack: Snack) => setActive((a) => eatSnack(a, snack)), []);
  const { speed, jump } = perkEffect(active);
  return { active, speed, jump, eat };
}
