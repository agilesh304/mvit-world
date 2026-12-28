import React, { useEffect } from 'react';
import { sfx } from '../core/audio/sfx';
import { useStore } from '../core/activities/store';
import { isHandheld, type Graphics } from '../core/perf/quality';
import { useCopy } from '../core/copy/VibeContext';
import { REACTIONS, UPVOTE, castHype, hasHyped, hype, hypeCount, upvoteCount, upvotedBy } from '../core/data/hype';
import { ChaiJar } from './ChaiJar';
import { VisitPill } from './VisitPill';
import { VibeToggle } from './VibeToggle';
import { MusicSlider } from './MusicSlider';

/** Smooth | High, and Cinema on a computer, as pills like the voice switch */
export const GraphicsToggle: React.FC<{ graphics: Graphics; onPick: (g: Graphics) => void }> = ({ graphics, onPick }) => {
  const t = useCopy().hud;
  return (
    <div role="group" aria-label={t.settings.graphics} data-ui-control="true" className="panel pointer-events-auto flex rounded-full p-[3px]">
      {(isHandheld() ? (['smooth', 'high'] as const) : (['smooth', 'high', 'cinema'] as const)).map((g) => (
        <button
          key={g}
          type="button"
          aria-pressed={graphics === g}
          onClick={(e) => {
            e.currentTarget.blur(); // or Space would press it again instead of jumping
            if (graphics !== g) onPick(g);
          }}
          className={`min-h-[34px] rounded-full px-3.5 text-[13px] font-semibold transition-colors ${graphics === g ? 'bg-canary text-[#231d05]' : 'text-steel-dim hover:text-steel'}`}
        >
          {g === 'smooth' ? t.fastShort : g === 'high' ? t.fullShort : t.cinemaShort}
        </button>
      ))}
    </div>
  );
};

interface SettingsDrawerProps {
  graphics: Graphics;
  onGraphics: (g: Graphics) => void;
  onClose: () => void;
}

/** 👍 for the game itself and three things to like about it: one tap each, once per device, counted like every vote (hype.ts) */
const UpvoteGame: React.FC = () => {
  const t = useCopy().hud.settings.upvote;
  const votes = useStore(hype);
  const vote = (card: string) => {
    if (!castHype(card)) return;
    sfx.unlock();
    sfx.tagged();
    sfx.buzz(15);
  };
  // the game's upvotes: everyone who voted for anything, once each (hypeBook.ts upvoters); a device that hyped a bus has upvoted already
  const done = upvotedBy(votes.book, votes.me);
  return (
    <section className="upvote" aria-label={t.title}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[13.5px] font-bold">👍 {t.title}</h3>
        <span className="text-[12.5px] font-bold text-[#ffd75a] tabular-nums" aria-live="polite">
          {t.count(upvoteCount(votes.book))}
        </span>
      </div>
      <button type="button" data-upvote="true" disabled={done} onClick={() => vote(UPVOTE)} className="upvote-button">
        {done ? `✓ ${t.done}` : `👍 ${t.button}`}
      </button>
      <p className="text-steel-dim mt-2 text-[12px]">{t.liked}</p>
      <div className="upvote-chips">
        {REACTIONS.map(({ id, card, icon }) => {
          const n = hypeCount(votes.book, card);
          return (
            <button key={id} type="button" disabled={hasHyped(votes, card)} onClick={() => vote(card)} className="upvote-chip">
              {icon} {t.reactions[id]}
              {n > 0 && <span className="tabular-nums"> · {n}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
};

/** Under the ⚙ in the HUD's top right corner: the voice of the app and the graphics. Escape or a tap anywhere else closes it */
export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({ graphics, onGraphics, onClose }) => {
  const t = useCopy().hud;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div data-ui-control="true" className="clear-strip pointer-events-auto fixed inset-0 z-40" onClick={onClose}>
      <section role="dialog" aria-label={t.settings.title} onClick={(e) => e.stopPropagation()} className="settings-drawer panel toast-in">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[16px] font-extrabold">⚙ {t.settings.title}</h2>
          <button type="button" onClick={onClose} aria-label={t.settings.close} className="person-close hover:bg-slate-line">
            ✕
          </button>
        </div>
        <div className="settings-row">
          <span>{t.settings.voice}</span>
          <VibeToggle full />
        </div>
        <div className="settings-row">
          <span>{t.settings.graphics}</span>
          <GraphicsToggle graphics={graphics} onPick={onGraphics} />
        </div>
        <p className="text-steel-dim mt-1.5 text-[12px] leading-snug">{graphics === 'smooth' ? t.fastHint : graphics === 'high' ? t.fullHint : t.cinemaHint}</p>
        <div className="settings-row">
          <MusicSlider />
        </div>
        <UpvoteGame />
        <VisitPill className="mt-2.5" />
        <ChaiJar className="mt-2.5" />
      </section>
    </div>
  );
};
