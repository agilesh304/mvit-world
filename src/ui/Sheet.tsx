import React, { useEffect, useRef, useState } from 'react';
import { ScrollArea } from './ScrollArea';
import { VibeToggle } from './VibeToggle';

/** One part of a window: on a phone each is a tab, on a larger screen they stack in one scroll */
export interface SheetSection {
  id: string;
  label: string;
  /** a shorter label for the tab on a phone */
  tab?: string;
  node: React.ReactNode;
}

interface SheetProps {
  title: string;
  intro: string;
  closeLabel: string;
  /** the banner's colour: crimson (the Daily), slate (the board), gold (the canteen) */
  tone?: 'crimson' | 'slate' | 'gold';
  /** Right of the title, such as a balance */
  aside?: React.ReactNode;
  footer?: React.ReactNode;
  /** with sections the body is tabbed on a phone (children are then ignored) */
  sections?: SheetSection[];
  /** a phone shows this under the tabs' content instead of `footer` (it has a tab of its own there) */
  footerOnWide?: boolean;
  onClose: () => void;
  children?: React.ReactNode;
}

/** A phone: the windows take the whole height and tab their parts */
export function useNarrow(): boolean {
  const query = '(max-width: 639px)';
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return narrow;
}

/**
 * Window over the campus, in the tactical V2 frame: an angled banner with the title, the voice switch beside the intro, dark slate cards
 * with gold trim. Full height with tabs on a phone, a roomy centred panel on a larger screen. Escape or a tap outside closes it
 */
export const Sheet: React.FC<SheetProps> = ({ title, intro, closeLabel, tone = 'slate', aside, footer, sections, footerOnWide = false, onClose, children }) => {
  const dialog = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const [tab, setTab] = useState(sections?.[0]?.id ?? '');
  useEffect(() => dialog.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const tabbed = narrow && sections && sections.length > 1;
  const current = sections?.find((s) => s.id === tab) ?? sections?.[0];

  return (
    <div data-ui-control="true" onClick={onClose} className="tac-backdrop pointer-events-auto fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-6">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="tac-panel sheet-in flex w-full flex-col overflow-hidden outline-none sm:max-h-[88dvh] sm:max-w-[560px]"
      >
        <header className="tac-head shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className={`tac-banner tac-banner-${tone}`}>
              <h2 className="tac-title">{title}</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1 pt-1">
              {aside}
              <button type="button" onClick={onClose} aria-label={closeLabel} className="tac-close">
                ✕
              </button>
            </div>
          </div>
          <div className="tac-introrow">
            <p className="tac-intro">{intro}</p>
            <VibeToggle className="tac-vibe shrink-0" />
          </div>
          {tabbed && (
            <div className="tac-tabs" role="tablist">
              {sections.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={current?.id === s.id} onClick={() => setTab(s.id)} className={`tac-tab ${current?.id === s.id ? 'tac-tab-on' : ''}`}>
                  {s.tab ?? s.label}
                </button>
              ))}
            </div>
          )}
        </header>
        <div className="flex min-h-0 flex-1 flex-col">
          <ScrollArea className="px-3 pt-1 pb-3 sm:px-4" fade="#1d2429">
            {sections ? (
              tabbed ? (
                current?.node
              ) : (
                sections.map((s, i) => (
                  <section key={s.id} className={i ? 'mt-4' : ''}>
                    <h3 className="tac-section">{s.label}</h3>
                    {s.node}
                  </section>
                ))
              )
            ) : (
              children
            )}
          </ScrollArea>
        </div>
        {(!footerOnWide || !narrow) && footer && <div className="shrink-0 pb-[env(safe-area-inset-bottom)]">{footer}</div>}
        {footerOnWide && narrow && <div className="shrink-0 pb-[env(safe-area-inset-bottom)]" />}
      </div>
    </div>
  );
};
