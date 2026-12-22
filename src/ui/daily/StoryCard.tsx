import React, { useState } from 'react';
import { voice } from '../../core/copy/dictionary';
import { useVibe } from '../../core/copy/VibeContext';
import { formatPressDay } from '../../core/data/pressDay';
import type { NewsStory, PressDay } from '../../core/data/types';
import { CATEGORY_INK } from './categories';
import { shareStory } from './shareCard';

interface StoryCardProps {
  story: NewsStory;
  editionDate: PressDay;
  /** from an earlier edition: the card says which day's */
  archived?: boolean;
  isTouchDevice: boolean;
}

type ShareState = 'idle' | 'busy' | 'shared' | 'saved' | 'failed';

export const StoryCard: React.FC<StoryCardProps> = ({ story, editionDate, archived = false, isTouchDevice }) => {
  const { vibe, copy } = useVibe();
  const [share, setShare] = useState<ShareState>('idle');
  const daily = copy.daily;
  const label: Record<ShareState, string> = { idle: daily.share, busy: daily.sharing, shared: daily.shared, saved: daily.saved, failed: daily.shareFailed };

  const onShare = async () => {
    if (share === 'busy') return;
    setShare('busy');
    try {
      const outcome = await shareStory(story, editionDate, vibe, copy, isTouchDevice);
      setShare(outcome === 'cancelled' ? 'idle' : outcome);
    } catch {
      setShare('failed');
    }
  };

  return (
    <article className="flex min-h-full flex-col">
      <p className="self-start rounded-[5px] px-2 py-0.5 text-[12px] font-bold text-white" style={{ backgroundColor: CATEGORY_INK[story.category] }}>
        {daily.categories[story.category]}
      </p>
      {archived && <p className="text-steel-dim mt-2 text-[12px]">{daily.today.archive(formatPressDay(editionDate, false))}</p>}
      <h3 className="mt-3 text-[27px] leading-[1.06] font-extrabold tracking-[-0.015em] text-balance sm:text-[32px]">{voice(story.headline, vibe)}</h3>
      {vibe === 'local' && (
        <div className="bg-canary mt-4 rounded-[8px] px-3.5 py-3 text-[#231d05]">
          <p className="text-[12px] font-bold">{daily.takeLabel}</p>
          <p className="mt-0.5 text-[16px] leading-snug font-semibold">{story.localTake}</p>
        </div>
      )}
      <p className="mt-4 text-[16px] leading-[1.5] text-[#33373a]">{story.summary}</p>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <a
          href={story.source.url}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className="inline-flex min-h-[44px] items-center text-[14px] font-semibold underline decoration-2 underline-offset-4"
          style={{ color: CATEGORY_INK[story.category] }}
        >
          {daily.source(story.source.name)}
        </a>
        <button
          type="button"
          onClick={onShare}
          disabled={share === 'busy'}
          aria-live="polite"
          className="min-h-[44px] rounded-[10px] bg-[#1b1d1f] px-4 text-[14px] font-semibold text-white transition active:scale-95 disabled:opacity-70"
        >
          {label[share]}
        </button>
      </div>
    </article>
  );
};
