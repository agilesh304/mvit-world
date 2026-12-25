import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { nySparkler } from '../../seasons/newYear/bridge';
import { lanterns, loadLanterns } from '../../core/data/lanterns';

/** An open bar nobody uses closes by itself after this long, seconds */
const IDLE_CLOSE = 10;

export type CelebratePick = { kind: 'lantern'; wish: number } | { kind: 'chakkar' | 'pot' | 'rocket' | 'sparkler' | 'cheer' | 'sir' };

interface CelebrateBarProps {
  isTouchDevice: boolean;
  /** light it; false if it did not go (too soon, no room: App has said why) */
  onPick: (pick: CelebratePick) => boolean;
  onClose: () => void;
}

const MAIN = ['lantern', 'chakkar', 'pot', 'rocket', 'sparkler', 'cheer', 'sir'] as const;

/**
 * New Year's Celebrate bar (seasons/newYear), opened by 🎆 Celebrate in the action slot at a celebration spot: a wish lantern (then one of
 * six wishes), a chakkar, a flower pot, a rocket, a sparkler in hand, a cheer (three near each other clink: seasons/newYear/cheers.ts), or a rehearsal asked of PT Sir. One pick and it closes; nothing is typed, and everybody near
 * sees it lit by its number (crowd.ts acts). The same place and look as the reaction bar (ui/SayBar.tsx): 1 to 7 on a keyboard, Escape
 * closes (or goes back from the wishes)
 */
export const CelebrateBar: React.FC<CelebrateBarProps> = ({ isTouchDevice, onPick, onClose }) => {
  const c = useCopy();
  const t = c.newYear;
  const wishes = c.person.ny.wishes;
  const sparkler = useStore(nySparkler);
  const [picking, setPicking] = useState(false);
  const released = useStore(lanterns);
  useEffect(() => {
    loadLanterns();
  }, []);
  const closing = useRef(0);
  useEffect(() => {
    const timer = window.setTimeout(onClose, IDLE_CLOSE * 1000);
    return () => window.clearTimeout(timer);
  }, [onClose, picking]);
  useEffect(() => () => window.clearTimeout(closing.current), []);

  const choose = (i: number) => {
    if (picking) {
      if (i < 0 || i >= wishes.length) return;
      if (onPick({ kind: 'lantern', wish: i })) closing.current = window.setTimeout(onClose, 300);
      else setPicking(false);
      return;
    }
    const kind = MAIN[i];
    if (!kind) return;
    if (kind === 'lantern') return setPicking(true);
    if (onPick({ kind })) closing.current = window.setTimeout(onClose, 300);
  };
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  const pickingRef = useRef(picking);
  pickingRef.current = picking;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      const n = /^Digit([1-7])$/.exec(e.code);
      if (n) {
        e.preventDefault();
        chooseRef.current(Number(n[1]) - 1);
      } else if (e.code === 'Escape') {
        if (pickingRef.current) setPicking(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const label = (k: (typeof MAIN)[number]) => (k === 'sir' ? c.world.ask : k === 'sparkler' && sparkler ? t.sparklerOff : t[k]);
  const lines = picking ? wishes : MAIN.map(label);
  return (
    <section data-ui-control="true" aria-label={picking ? t.pickWish : t.bar} className="say-bar celebrate-bar pointer-events-auto">
      {picking ? <span className="celebrate-bar-title">{t.pickWish}</span> : released !== null && <span className="celebrate-bar-title ny-lanterns">{t.lanterns(released)}</span>}
      {lines.map((line, i) => (
        <button
          key={`${picking ? 'w' : 'm'}${i}`}
          type="button"
          className="say-pill"
          onClick={(e) => {
            e.currentTarget.blur();
            choose(i);
          }}
        >
          {!isTouchDevice && <kbd className="say-pill-key">{i + 1}</kbd>}
          {line}
        </button>
      ))}
      {picking && (
        <button type="button" className="say-pill celebrate-back" onClick={() => setPicking(false)}>
          {t.back}
        </button>
      )}
    </section>
  );
};
