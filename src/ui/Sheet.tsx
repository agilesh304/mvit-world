import React, { useEffect, useRef } from 'react';
import { ScrollArea } from './ScrollArea';
import { VibeToggle } from './VibeToggle';

interface SheetProps {
  title: string;
  intro: string;
  closeLabel: string;
  /** Right of the title, such as a balance */
  aside?: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}

/** Window over the campus: slides up on a phone, centred on a larger screen. Escape or a tap outside closes it */
export const Sheet: React.FC<SheetProps> = ({ title, intro, closeLabel, aside, footer, onClose, children }) => {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => dialog.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div data-ui-control="true" onClick={onClose} className="pointer-events-auto fixed inset-0 z-50 flex items-end justify-center bg-[#12171a]/60 sm:items-center sm:p-6">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="panel sheet-in flex max-h-[90dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-b-none outline-none sm:rounded-b-[14px]"
      >
        <header className="shrink-0 px-4 pt-3.5 pb-3 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 text-[22px] leading-tight font-bold">{title}</h2>
            <div className="flex shrink-0 items-center gap-1">
              {aside}
              <button type="button" onClick={onClose} aria-label={closeLabel} className="hover:bg-slate-line -mr-2 grid h-11 w-11 place-items-center rounded-lg text-lg">
                ✕
              </button>
            </div>
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-steel-dim text-[13px] leading-snug">{intro}</p>
            <VibeToggle className="shrink-0" />
          </div>
        </header>
        <div className="flex min-h-0 flex-col">
          <ScrollArea className="px-3 pb-3 sm:px-4" fade="#242d33">
            {children}
          </ScrollArea>
        </div>
        <div className="shrink-0 pb-[env(safe-area-inset-bottom)]">{footer}</div>
      </div>
    </div>
  );
};
