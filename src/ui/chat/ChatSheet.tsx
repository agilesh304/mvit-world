import React, { useEffect, useRef } from 'react';
import { useStore } from '../../core/activities/store';
import { chatThreads, reportNote, sendChat } from '../../core/chat/chatClient';
import { useCopy } from '../../core/copy/VibeContext';
import { campusNet, crowd, sendNote } from '../../core/presence/campusNet';
import { resetPageScroll, useSheetFocus } from '../hudFocus';
import { ChatBackdrop, ChatForm, submitLine, type SubmitUi } from './ChatForm';

interface ChatSheetProps {
  /** the other player's channel id */
  peer: string;
  /** this player's own card, as the server stores it with the note */
  me: { name: string; dept: string };
  onClose: () => void;
}

/**
 * One note from the sheet: shaped here, sent by the server (`sendChat`), its id relayed to the addressee alone. Exported so verify plays the
 * very path a real `200 OK` takes
 */
export const submitNote = (peer: string, text: string, me: { name: string; dept: string }, ui: SubmitUi, relay: (to: string, id: string) => void = sendNote): Promise<boolean> =>
  submitLine(text, ui, (said) => sendChat(peer, said, me, relay));

/**
 * Private notes with one live player (docs/SUPABASE_PLAN.md): the thread of this visit and a line to type in, as many as one likes. Only
 * they see a note; the open chat for everybody is RoomChat.tsx. Keys typed here never reach the game: they stop at the sheet
 */
export const ChatSheet: React.FC<ChatSheetProps> = ({ peer, me, onClose }) => {
  const copy = useCopy();
  const t = copy.chat;
  const threads = useStore(chatThreads);
  useStore(campusNet); // drawn again when somebody comes or goes, so a peer who left closes the sheet (below)
  const thread = useRef<HTMLDivElement>(null);
  const person = crowd.people.get(peer);
  const gone = !person || person.away;
  // Sheet Focus belongs to the sheet that is really on screen: it lets go whenever this unmounts (closed, hidden, or failed inside its
  // overlay boundary), and never holds the stick and the action slot away while the card shows nothing
  useSheetFocus('chat', !gone);
  // the other player left (or went into a match): close the sheet in App's state too, never a blank sheet holding the controls away
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  // the keyboard may have panned the page: put it back when the sheet goes
  useEffect(() => () => resetPageScroll(), []);
  const name = person?.card.name ?? '';
  const lines = threads[peer] ?? [];
  // the newest line in view. A block body on purpose: an effect may return only a cleanup function, and Chrome's scrollIntoView now returns a
  // Promise, which React took for the cleanup and called on close ("destroy is not a function"), unmounting the whole game. scrollTop on the
  // thread itself also never scrolls the page behind the sheet
  useEffect(() => {
    const box = thread.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [lines.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (gone) return null;

  return (
    <>
      {/* Tap or click anywhere outside the card to close it */}
      <ChatBackdrop onClose={onClose} />
      <section data-ui-control="true" role="dialog" aria-label={t.title(name)} className="chat-sheet panel pointer-events-auto">
        <div className="chat-head">
          <h2 className="chat-title">{t.title(name)}</h2>
          <button type="button" onClick={onClose} aria-label={copy.person.close} className="person-close hover:bg-slate-line">
            ✕
          </button>
        </div>
        <p className="chat-only">{t.only(name)}</p>
        <div ref={thread} className="chat-thread" aria-live="polite">
          {lines.length === 0 && <p className="chat-empty">{t.empty}</p>}
          {lines.map((l) => (
            <div key={l.id} className={`chat-line ${l.mine ? 'is-mine' : 'is-theirs'}`}>
              <span>{l.body}</span>
              {!l.mine && (
                <button type="button" className="chat-report" onClick={() => reportNote(l.id)} aria-label={t.report} title={t.report}>
                  ⚑
                </button>
              )}
            </div>
          ))}
        </div>
        <ChatForm placeholder={t.placeholder} submit={(text, ui) => submitNote(peer, text, me, ui)} />
      </section>
    </>
  );
};
