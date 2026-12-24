import React, { useEffect, useState } from 'react';
import { MainBlockTease } from './classroom/MainBlockTease';

/** After the campus has settled, and gone again a moment later (ms) */
const WAIT = 2500;
const STAY = 600;

/**
 * The vote card laid out once where nobody sees it, on a quiet moment after arriving. Its first layout loads the emoji font and shapes the heavy
 * display type, which on a phone held the picture for a quarter of a second, in the middle of the walk up to the Main Block's doors. Hidden
 * from sight, touch and screen readers
 */
export const WarmCards: React.FC = () => {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (on === false) return;
    if (on) {
      const gone = window.setTimeout(() => setOn(false), STAY);
      return () => window.clearTimeout(gone);
    }
    let idle = 0;
    const timer = window.setTimeout(() => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(() => setOn(true), { timeout: 4000 });
      else setOn(true);
    }, WAIT);
    return () => {
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [on]);
  return on ? (
    <div aria-hidden="true" inert style={{ visibility: 'hidden', pointerEvents: 'none' }}>
      <MainBlockTease onGo={() => undefined} />
    </div>
  ) : null;
};
