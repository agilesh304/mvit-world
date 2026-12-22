import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';

interface ScrollAreaProps {
  className?: string;
  children: React.ReactNode;
}

/** Less than this below the edge is only the padding under the last line */
const END_PX = 14;

/**
 * Fills its parent and scrolls. While there is more below, the last strip of the box is kept for a small button that says so: the text fades
 * out over the strip (`.scroll-more` in index.css), so no line is ever under the button. At the end, or when all of it fits, both are gone
 */
export const ScrollArea: React.FC<ScrollAreaProps> = ({ className = '', children }) => {
  const copy = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  const look = useCallback(() => {
    const el = box.current;
    if (el) setMore(el.scrollHeight - el.clientHeight - el.scrollTop > END_PX);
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
      <div ref={box} onScroll={look} style={{ touchAction: 'pan-y' }} className={`min-h-0 flex-auto overflow-y-auto overscroll-contain ${more ? 'scroll-more' : ''} ${className}`}>
        {children}
      </div>
      {more && (
        <div className="scroll-cue">
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => box.current?.scrollBy({ top: box.current.clientHeight * 0.7, behavior: 'smooth' })}>
            {copy.more}
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 4.2l4 4 4-4" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};
