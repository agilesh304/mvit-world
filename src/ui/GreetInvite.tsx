import React, { useEffect } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { crowd } from '../core/presence/campusNet';
import { GREET, type GreetKind } from '../core/presence/greet';

interface GreetInviteProps {
  /** who offered, on the campus channel, and which move */
  id: string;
  kind: GreetKind;
  isTouchDevice: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}

/**
 * Another player holds a move out to this one (presence/greet.ts): a handshake, a fist bump, a selfie together. One tap (or Y) meets it;
 * it goes away by itself when the offer runs out
 */
export const GreetInvite: React.FC<GreetInviteProps> = ({ id, kind, isTouchDevice, onAccept, onDismiss }) => {
  const t = useCopy().person;
  const person = crowd.people.get(id);
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, GREET.offer * 1000);
    return () => window.clearTimeout(timer);
  }, [id, kind, onDismiss]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      if (e.code === 'KeyY') onAccept();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onAccept]);
  useEffect(() => {
    if (!person || person.away) onDismiss();
  }, [person, onDismiss]);
  if (!person) return null;
  const move = t.greet[kind];
  /** lets go of the button too, or Space would press it again instead of jumping */
  const press = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    f();
  };
  return (
    <section data-ui-control="true" role="status" className="greet-invite pointer-events-auto" style={{ '--invite-seconds': `${GREET.offer}s` } as React.CSSProperties}>
      <span className="greet-invite-dot" style={{ backgroundColor: person.card.colour }} aria-hidden />
      <span className="greet-invite-text">{move.invite(person.card.name)}</span>
      <button type="button" onClick={press(onAccept)} className="tac-cta greet-invite-yes">
        {move.accept}
        {!isTouchDevice && <kbd className="key">Y</kbd>}
      </button>
      <button type="button" onClick={press(onDismiss)} className="greet-invite-no" aria-label={t.later} title={t.later}>
        ✕
      </button>
    </section>
  );
};
