import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useVibe } from '../../core/copy/VibeContext';
import { formatPressDay } from '../../core/data/pressDay';
import { BRIEFING_GOAL, briefingDoneOn, readsOn } from '../../core/data/progressRules';
import type { DailyPaper, PlayerProgress, PressDay } from '../../core/data/types';
import { ScrollArea } from '../ScrollArea';
import { VibeToggle } from '../VibeToggle';
import { BackPage } from './BackPage';
import { StoryCard } from './StoryCard';

interface NewspaperProps {
  paper: DailyPaper | null;
  day: PressDay;
  progress: PlayerProgress;
  isTouchDevice: boolean;
  onRead: (day: PressDay, storyId: string) => void;
  onVote: (pollId: string, optionId: string) => void;
  onClose: () => void;
}

/** A headline counts as read once it has been on top this long, so flicking through earns nothing */
const READ_MS = 2000;
const SWIPE_PX = 64;
const DRAG_START_PX = 8;

export const Newspaper: React.FC<NewspaperProps> = ({ paper, day, progress, isTouchDevice, onRead, onVote, onClose }) => {
  const { copy } = useVibe();
  const daily = copy.daily;
  const dialogRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [from, setFrom] = useState<1 | -1 | 0>(0);
  const [dragX, setDragX] = useState(0);
  const drag = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);

  const stories = paper?.edition.stories ?? [];
  const count = paper ? stories.length + 1 : 0;
  const story = stories[index];
  const storyId = story?.id;

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= count || next === index) return;
      setFrom(next > index ? 1 : -1);
      setIndex(next);
    },
    [count, index]
  );

  useEffect(() => dialogRef.current?.focus({ preventScroll: true }), []);

  // A new edition arrived at 7:00 AM while the paper was open: start it from the front page
  const editionDate = paper?.edition.date;
  useEffect(() => {
    setIndex(0);
    setFrom(0);
  }, [editionDate]);

  useEffect(() => {
    if (!storyId) return;
    const id = window.setTimeout(() => onRead(day, storyId), READ_MS);
    return () => window.clearTimeout(id);
  }, [storyId, day, onRead]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') goTo(index + 1);
      else if (e.key === 'ArrowLeft') goTo(index - 1);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo, index, onClose]);

  const endDrag = (e: React.PointerEvent, cancelled = false) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setDragX(0);
    if (!d.active || cancelled) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > SWIPE_PX) goTo(index + (dx < 0 ? 1 : -1));
  };

  const read = readsOn(progress, day);
  const left = Math.max(0, BRIEFING_GOAL - read.length);
  // The first and last card resist, so it is clear there is nothing beyond them
  const stuck = (dragX > 0 && index === 0) || (dragX < 0 && index === count - 1);
  const shift = stuck ? dragX * 0.25 : dragX;
  const slideIn = from > 0 ? 'card-from-right' : from < 0 ? 'card-from-left' : '';

  return (
    <div
      data-ui-control="true"
      onClick={onClose}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#12171a]/70 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="The MVIT Daily"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full max-h-[720px] w-full max-w-[460px] flex-col outline-none"
      >
        <header className="bg-crimson rounded-t-[14px] px-4 pt-3 pb-2.5 text-white">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-[27px] leading-none font-extrabold tracking-[-0.02em] sm:text-[32px]">THE MVIT DAILY</h2>
            <button type="button" onClick={onClose} aria-label={daily.close} className="-mt-2 -mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-lg hover:bg-black/20">
              ✕
            </button>
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-[12px] leading-tight text-[#f6dfe4]">
              {paper && (paper.isToday ? daily.dateline(formatPressDay(paper.edition.date), paper.edition.number) : daily.earlier(formatPressDay(paper.edition.date, false)))}
            </p>
            <VibeToggle className="shrink-0" />
          </div>
        </header>

        {/* One segment per card: read stories turn canary */}
        <nav className="flex gap-1 bg-[#1b1d1f] px-3" aria-label="The MVIT Daily">
          {Array.from({ length: count }, (_, i) => {
            const isRead = i < stories.length && read.includes(stories[i].id);
            const colour = isRead ? 'bg-canary' : i === index ? 'bg-white' : 'bg-white/35';
            return (
              <button key={i} type="button" onClick={() => goTo(i)} aria-label={daily.goTo(i + 1)} aria-current={i === index ? 'step' : undefined} className="flex h-7 flex-1 items-center">
                <span className={`w-full rounded-full transition-all ${i === index ? 'h-2' : 'h-1'} ${colour}`} />
              </button>
            );
          })}
        </nav>

        {/* Card stack */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#1b1d1f] px-2 pb-2">
          {index < count - 1 && <div className="newsprint absolute inset-x-5 top-3 bottom-2 rounded-[10px] opacity-60" aria-hidden="true" />}
          {paper ? (
            <div
              key={index}
              className={`relative h-full ${slideIn}`}
              onPointerDown={(e) => {
                if (drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
                drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || d.id !== e.pointerId) return;
                const dx = e.clientX - d.x;
                if (!d.active) {
                  if (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
                  d.active = true;
                  e.currentTarget.setPointerCapture(e.pointerId); // from here on it is a swipe, not a tap on a button
                }
                setDragX(dx);
              }}
              onPointerUp={(e) => endDrag(e)}
              onPointerCancel={(e) => endDrag(e, true)}
              onPointerLeave={(e) => {
                if (drag.current && !drag.current.active) endDrag(e, true);
              }}
            >
              <div
                style={{
                  transform: shift ? `translateX(${shift}px) rotate(${shift * 0.015}deg)` : undefined,
                  transition: shift ? 'none' : 'transform 160ms ease-out',
                }}
                className="newsprint h-full overflow-hidden rounded-[10px]"
              >
                <ScrollArea className="p-4 sm:p-5" fade="#eceae3">
                  {story ? (
                    <StoryCard key={story.id} story={story} editionDate={paper.edition.date} isTouchDevice={isTouchDevice} />
                  ) : (
                    <BackPage paper={paper} votedFor={progress.pollVotes[paper.poll.id]} onVote={(option) => onVote(paper.poll.id, option)} />
                  )}
                </ScrollArea>
              </div>
            </div>
          ) : (
            <div className="newsprint relative grid h-full place-items-center rounded-[10px] text-[15px]">{daily.loading}</div>
          )}
        </div>

        <footer className="text-steel flex items-center justify-between gap-2 rounded-b-[14px] bg-[#1b1d1f] px-3 pb-2.5">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            className="min-h-[44px] min-w-[84px] rounded-[10px] border border-white/25 px-3 text-[14px] font-semibold enabled:hover:bg-white/10 disabled:opacity-35"
          >
            {daily.previous}
          </button>
          <p className="text-steel-dim text-center text-[12px] leading-tight">{briefingDoneOn(progress, day) ? daily.done : daily.toGo(left)}</p>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            disabled={index >= count - 1}
            className="min-h-[44px] min-w-[84px] rounded-[10px] bg-white px-3 text-[14px] font-semibold text-[#1b1d1f] enabled:hover:bg-white/85 disabled:opacity-35"
          >
            {daily.next}
          </button>
        </footer>
      </div>
    </div>
  );
};
