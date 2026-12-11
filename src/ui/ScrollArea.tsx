import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';

interface ScrollAreaProps {
  /** Colour of the card, so the fade melts into it */
  fade: string;
  className?: string;
  children: React.ReactNode;
}

/** Scrolled this far, people know that it scrolls */
const SEEN_PX = 24;

/** Fills its parent and scrolls. At the top, a small button says that there is more below. It goes for good with the first scroll, before it can cover a price or a button */
export const ScrollArea: React.FC<ScrollAreaProps> = ({ fade, className = '', children }) => {
  const copy = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [seen, setSeen] = useState(false);

  const look = useCallback(() => {
    const el = box.current;
    if (!el) return;
    setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 14);
    if (el.scrollTop > SEEN_PX) setSeen(true);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    look();
    const watch = new ResizeObserver(look); // text that grows (a vote, the other voice) or a phone that turns
    watch.observe(el);
    for (const child of el.children) watch.observe(child);
    return () => watch.disconnect();
  }, [look]);

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div ref={box} onScroll={look} style={{ touchAction: 'pan-y' }} className={`min-h-0 flex-auto overflow-y-auto overscroll-contain ${className}`}>
        {children}
      </div>
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 flex h-20 items-end justify-center pb-2 transition-opacity duration-150 ${more && !seen ? '' : 'opacity-0'}`}
        style={{ background: `linear-gradient(to top, ${fade} 22%, transparent)` }}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => box.current?.scrollBy({ top: box.current.clientHeight * 0.75, behavior: 'smooth' })}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#1b1d1f] px-3.5 text-[12px] font-semibold text-white shadow ${more && !seen ? 'pointer-events-auto' : ''}`}
        >
          {copy.more}
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 4.2l4 4 4-4" />
          </svg>
        </button>
      </div>
    </div>
  );
};
