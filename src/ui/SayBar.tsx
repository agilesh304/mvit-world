import React, { useEffect, useRef, useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';

/** After a phrase, the bar rests this long before the next (the bubble stays up longer: crowd.ts SAY_SECONDS) */
export const SAY_COOLDOWN = 2.5;
/** An open bar nobody uses closes by itself after this long, seconds */
const IDLE_CLOSE = 8;

interface SayBarProps {
  isTouchDevice: boolean;
  /** performance.now() until which the last phrase still rests (SAY_COOLDOWN) */
  coolUntil: number;
  /** say phrase `i` (person.phrases); false if it did not go (too soon) */
  onPick: (i: number) => boolean;
  onClose: () => void;
}

/**
 * The reaction bar: six ready-made campus phrases (`person.phrases`, in the reader's own voice on every screen). One tap floats a bubble over
 * the player's head for everyone near, and the bar closes; nothing is typed. 1 to 6 pick on a keyboard, Escape closes
 */
export const SayBar: React.FC<SayBarProps> = ({ isTouchDevice, coolUntil, onPick, onClose }) => {
  const t = useCopy().person;
  const [cooling, setCooling] = useState(() => performance.now() < coolUntil);
  const cool = useRef(0);
  useEffect(() => {
    const left = coolUntil - performance.now();
    if (left <= 0) return;
    const timer = window.setTimeout(() => setCooling(false), left);
    return () => window.clearTimeout(timer);
  }, [coolUntil]);
  useEffect(() => {
    const timer = window.setTimeout(onClose, IDLE_CLOSE * 1000);
    return () => window.clearTimeout(timer);
  }, [onClose]);
  useEffect(() => () => window.clearTimeout(cool.current), []);
  const pick = (i: number) => {
    if (cooling || !onPick(i)) return;
    setCooling(true);
    cool.current = window.setTimeout(() => {
      setCooling(false);
      onClose();
    }, 450);
  };
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const n = /^Digit([1-6])$/.exec(e.code);
      if (n) {
        e.preventDefault();
        pickRef.current(Number(n[1]) - 1);
      } else if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <section data-ui-control="true" aria-label={t.sayHint} className={`say-bar pointer-events-auto${cooling ? ' is-cooling' : ''}`}>
      {t.phrases.map((line, i) => (
        <button
          key={i}
          type="button"
          className="say-pill"
          onClick={(e) => {
            e.currentTarget.blur(); // or Space would press it again instead of jumping
            pick(i);
          }}
        >
          {!isTouchDevice && <kbd className="say-pill-key">{i + 1}</kbd>}
          {line}
        </button>
      ))}
    </section>
  );
};
