import React, { useEffect, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { chitBox } from '../../core/presence/chit';
import type { ShareOutcome } from '../shareImage';
import { shareChit } from './chitCard';
import { wishLink, type FriendWish } from '../../seasons/festive';
import { shareBase } from '../../core/siteUrl';

const COPIED_MS = 3200;

/**
 * Over the bottom of the picture after a wish star is lit: pull a fortune chit, ring the bell again, or clear the screen for a picture. A
 * pulled chit is a gold-framed slip with a student's fortune in their own name, to share or to pull again
 */
export const FestiveCard: React.FC<{
  name: string;
  dept: string;
  isTouchDevice: boolean;
  /** a chit was pulled: its fortune goes up on the tree (App) */
  onPull: (n: number) => void;
  onRing: () => void;
  onSnap: () => void;
  onClose: () => void;
}> = ({ name, dept, isTouchDevice, onPull, onRing, onSnap, onClose }) => {
  const copy = useCopy();
  const t = copy.festive;
  const [share, setShare] = useState<'idle' | 'busy' | ShareOutcome | 'failed'>('idle');
  const [chit, setChit] = useState<number | null>(null);
  const who = name.trim() || copy.arrival.fallbackName;
  const fortune = chit === null ? '' : t.chits[chit](who, dept);
  const pull = () => {
    const n = chitBox.draw();
    setChit(n);
    setShare('idle');
    onPull(n);
  };
  useEffect(() => {
    if (share === 'idle' || share === 'busy') return;
    const id = window.setTimeout(() => setShare('idle'), COPIED_MS);
    return () => window.clearTimeout(id);
  }, [share]);
  const label = { idle: t.share, busy: copy.daily.sharing, shared: copy.daily.shared, saved: t.shared, cancelled: t.share, failed: copy.daily.shareFailed }[share];
  const onShare = async () => {
    if (share === 'busy') return;
    setShare('busy');
    try {
      setShare(await shareChit({ name: who, dept, fortune }, wishLink(`${shareBase()}/`, name, dept), copy, isTouchDevice));
    } catch {
      setShare('failed');
    }
  };
  if (chit !== null)
    return (
      <section data-ui-control="true" aria-label={t.chitTitle} className="chit-slip toast-in pointer-events-auto">
        <header className="flex items-center justify-between gap-2">
          <h2 className="chit-title">★ {t.chitTitle}</h2>
          <button type="button" onClick={() => setChit(null)} aria-label={t.close} className="chit-close">
            ✕
          </button>
        </header>
        {/* keyed by the fortune: every pull unrolls a new slip */}
        <div key={chit} className="chit-paper" aria-live="polite">
          <p className="chit-for">{t.chitFor(who, dept)}</p>
          <p className="chit-text">“{fortune}”</p>
        </div>
        <button type="button" onClick={() => void onShare()} aria-busy={share === 'busy'} className="tac-cta w-full" aria-live="polite">
          {label}
        </button>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={pull} className="festive-pill">
            🎄 {t.again}
          </button>
          <button type="button" onClick={onRing} className="festive-pill">
            🔔 {t.ring}
          </button>
        </div>
      </section>
    );
  return (
    <section data-ui-control="true" aria-label={t.cardTitle} className="festive-card panel toast-in pointer-events-auto">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-canary text-[14px] leading-tight font-extrabold">{t.cardTitle}</h2>
        <button type="button" onClick={onClose} aria-label={t.close} className="-my-2 -mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[15px]">
          ✕
        </button>
      </div>
      <button type="button" onClick={pull} className="tac-cta w-full">
        🎁 {t.pull}
      </button>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={onRing} className="festive-pill">
          🔔 {t.ring}
        </button>
        <button type="button" onClick={onSnap} className="festive-pill">
          📸 {t.snap}
        </button>
      </div>
    </section>
  );
};

/** A friend's wish link was opened: who lit the star (`late`: Christmas has gone home, the greeting has not), and a wave back */
export const FriendWishBanner: React.FC<{ wish: FriendWish; late?: boolean; waved: boolean; onWave: () => void; onClose: () => void }> = ({ wish, late = false, waved, onWave, onClose }) => {
  const t = useCopy().festive;
  return (
    <section data-ui-control="true" role="status" className="friend-wish toast-in pointer-events-auto">
      <span className="friend-wish-star" aria-hidden="true">
        ★
      </span>
      <p className="font-display min-w-0 flex-1 text-[15px] leading-snug font-bold">{waved ? t.wavedBack(wish.from) : (late ? t.friendLate : t.friend)(wish.from, wish.dept)}</p>
      {!waved && (
        <button type="button" onClick={onWave} className="tac-cta shrink-0">
          👋 {t.waveBack}
        </button>
      )}
      <button type="button" onClick={onClose} aria-label={t.close} className="-mr-1 grid h-10 w-8 shrink-0 place-items-center text-[15px]">
        ✕
      </button>
    </section>
  );
};

/** Holiday Snap: nothing on the screen but a hint that fades. A tap (not a drag), Esc or H brings everything back */
export const SnapOverlay: React.FC<{ isTouchDevice: boolean; onDone: () => void }> = ({ isTouchDevice, onDone }) => {
  const t = useCopy().scenic.hidden;
  const [note, setNote] = useState(true);
  useEffect(() => {
    document.body.classList.add('holiday-snap'); // name tags in the picture step aside too (index.css)
    const id = window.setTimeout(() => setNote(false), 2000);
    let from: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      from = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8) onDone();
      from = null;
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyH') onDone();
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', key);
    return () => {
      document.body.classList.remove('holiday-snap');
      window.clearTimeout(id);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key);
    };
  }, [onDone]);
  return (
    <p className={`pointer-events-none fixed inset-x-0 top-[max(1.25rem,env(safe-area-inset-top))] z-30 text-center transition-opacity duration-500 ${note ? '' : 'opacity-0'}`}>
      <span className="panel inline-block rounded-full px-4 py-2 text-[13px] font-semibold">{isTouchDevice ? t.tap : t.key}</span>
    </p>
  );
};
