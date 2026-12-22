import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useVibe } from '../../core/copy/VibeContext';
import { formatPressDay } from '../../core/data/pressDay';
import type { DailyPack } from '../../core/data/daily';
import { BRIEFING_GOAL, briefingDoneOn, readsOn } from '../../core/data/progressRules';
import type { DailyPaper, PlayerProgress, PressDay } from '../../core/data/types';
import { ScrollArea } from '../ScrollArea';
import { VibeToggle } from '../VibeToggle';
import { BackPage } from './BackPage';
import { BytesCard, ConceptCard, FrontCard } from './TodayCards';

interface NewspaperProps {
  /** the back page's own: the poll of the day and the events still to come (backPage.json) */
  paper: DailyPaper | null;
  /** today's edition, concept and announcements (core/data/dailyLive.ts) */
  today: DailyPack | null;
  day: PressDay;
  progress: PlayerProgress;
  onRead: (day: PressDay, storyId: string) => void;
  onVote: (pollId: string, optionId: string) => void;
  onClose: () => void;
}

/** A headline counts as read once it has been on top this long, so flicking through earns nothing */
const READ_MS = 2000;
const SWIPE_PX = 64;
const DRAG_START_PX = 8;
/** The paper is four pages, every one of them the day's: the campus lead, three tech bytes, the Concept of the Day, the back page */
export const PAPER_PAGES = ['front', 'bytes', 'concept', 'back'] as const;
export interface PaperCard {
  kind: (typeof PAPER_PAGES)[number];
  id: string;
}
/** The day's pages. The first three are the briefing (progressRules BRIEFING_GOAL); the back page is there to look at */
export const paperCards = (today: DailyPack | null): PaperCard[] => (today ? PAPER_PAGES.map((kind) => ({ kind, id: `${today.day}-${kind}` })) : []);
/** Which of the dashes over the page are gold: the pages read, and all of them once the day's briefing is done, so none is left over */
export const goldDashes = (cards: readonly PaperCard[], read: readonly string[], done: boolean): boolean[] => cards.map((c) => done || (c.kind !== 'back' && read.includes(c.id)));

export const Newspaper: React.FC<NewspaperProps> = ({ paper, today, day, progress, onRead, onVote, onClose }) => {
  const { copy } = useVibe();
  const daily = copy.daily;
  const dialogRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [from, setFrom] = useState<1 | -1 | 0>(0);
  const [dragX, setDragX] = useState(0);
  const drag = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);

  const cards = paperCards(today);
  const count = cards.length;
  const card = cards[index];
  const readId = card && card.kind !== 'back' ? card.id : undefined;

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= count || next === index) return;
      setFrom(next > index ? 1 : -1);
      setIndex(next);
    },
    [count, index]
  );

  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
  }, []);

  // A new edition arrived while the paper was open: start it from the front page
  const editionDate = today?.edition.date;
  useEffect(() => {
    setIndex(0);
    setFrom(0);
  }, [editionDate]);

  useEffect(() => {
    if (!readId) return;
    const id = window.setTimeout(() => onRead(day, readId), READ_MS);
    return () => window.clearTimeout(id);
  }, [readId, day, onRead]);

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
  const done = briefingDoneOn(progress, day);
  const gold = goldDashes(cards, read, done);
  const left = Math.max(1, BRIEFING_GOAL - read.length);
  // The first and last card resist, so it is clear there is nothing beyond them
  const stuck = (dragX > 0 && index === 0) || (dragX < 0 && index === count - 1);
  const shift = stuck ? dragX * 0.25 : dragX;
  const slideIn = from > 0 ? 'card-from-right' : from < 0 ? 'card-from-left' : '';

  return (
    <div
      data-ui-control="true"
      onClick={onClose}
      className="tac-backdrop pointer-events-auto fixed inset-0 z-50 flex items-stretch justify-center sm:items-center"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="The MVIT Daily"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="tac-panel tac-daily flex w-full flex-col overflow-hidden outline-none"
      >
        <header className="tac-head tac-head-crimson shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="tac-banner tac-banner-crimson">
              <h2 className="tac-title">THE MVIT DAILY</h2>
            </div>
            <button type="button" onClick={onClose} aria-label={daily.close} className="tac-close mt-1">
              ✕
            </button>
          </div>
          <div className="tac-introrow">
            <p className="tac-intro text-[#f6dfe4]">
              {today && daily.dateline(formatPressDay(today.edition.date), today.edition.number)}
            </p>
            <VibeToggle className="tac-vibe shrink-0" />
          </div>
        </header>

        {/* One dash per page: gold once it is read, all of them once the briefing is done */}
        <nav className="flex gap-1.5 px-4 pt-1" aria-label="The MVIT Daily">
          {Array.from({ length: count }, (_, i) => {
            const colour = gold[i] ? 'bg-canary' : i === index ? 'bg-[#ffd75a]/80' : 'bg-white/20';
            return (
              <button key={i} type="button" onClick={() => goTo(i)} aria-label={daily.goTo(i + 1)} aria-current={i === index ? 'step' : undefined} className="flex h-7 flex-1 items-center">
                <span className={`w-full rounded-[2px] transition-all ${i === index ? 'h-[7px]' : 'h-[5px]'} ${colour}`} />
              </button>
            );
          })}
        </nav>

        {/* Card stack */}
        <div className="relative min-h-0 flex-1 overflow-hidden px-3 pb-2">
          {index < count - 1 && <div className="tac-news absolute inset-x-6 top-3 bottom-2 rounded-[10px] opacity-50" aria-hidden="true" />}
          {today && card ? (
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
                className="tac-news h-full overflow-hidden rounded-[10px]"
              >
                <ScrollArea className="tac-news-body p-4 sm:p-5">
                  {card.kind === 'front' ? (
                    <FrontCard edition={today.edition} />
                  ) : card.kind === 'bytes' ? (
                    <BytesCard edition={today.edition} />
                  ) : card.kind === 'concept' ? (
                    <ConceptCard concept={today.concept} />
                  ) : (
                    <BackPage paper={paper} notices={today.notices} progress={progress} day={day} onVote={onVote} />
                  )}
                </ScrollArea>
              </div>
            </div>
          ) : (
            <div className="tac-news relative grid h-full place-items-center rounded-[10px] text-[15px]">{daily.loading}</div>
          )}
        </div>

        <footer className="tac-foot text-steel flex items-center justify-between gap-2 px-3 py-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            disabled={index === 0}
            className="tac-ghost min-w-[92px] uppercase disabled:opacity-35"
          >
            ‹ {daily.previous}
          </button>
          <p className="text-steel-dim text-center text-[12px] leading-tight text-balance">
            {count > 0 && <span className="text-steel block font-semibold">{daily.page(index + 1, count)}</span>}
            {done ? daily.done : daily.toGo(left)}
          </p>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            disabled={index >= count - 1}
            className="tac-gold min-w-[92px] uppercase disabled:opacity-35"
          >
            {daily.next} ›
          </button>
        </footer>
      </div>
    </div>
  );
};
