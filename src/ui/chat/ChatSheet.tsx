import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { CHAT, chatShape, type ChatRefusal } from '../../core/chat/chatShape';
import { chatLeft, chatThreads, reportNote, sendChat } from '../../core/chat/chatClient';
import { useCopy } from '../../core/copy/VibeContext';
import { hype, castHype } from '../../core/data/hype';
import { FULL_CHAT_CARD, hypeCount } from '../../core/data/hypeBook';
import { crowd, sendNote } from '../../core/presence/campusNet';

interface ChatSheetProps {
  /** the other player's channel id */
  peer: string;
  /** this player's own card, as the server stores it with the note */
  me: { name: string; dept: string };
  onClose: () => void;
}

/**
 * The 5-message demo chat with one live player (docs/SUPABASE_PLAN.md): the thread of this visit, a 60-character line, five dots of quota.
 * Only they see a note. After the fifth the line locks and the card asks for a vote for Full Campus Chat (`full-chat`, counted from the
 * real votes). Keys typed here never reach the game: they stop at the sheet
 */
export const ChatSheet: React.FC<ChatSheetProps> = ({ peer, me, onClose }) => {
  const copy = useCopy();
  const t = copy.chat;
  const left = useStore(chatLeft);
  const threads = useStore(chatThreads);
  const { book, me: voter } = useStore(hype);
  const [text, setText] = useState('');
  const [why, setWhy] = useState<ChatRefusal | null>(null);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const person = crowd.people.get(peer);
  const name = person?.card.name ?? '';
  const lines = threads[peer] ?? [];
  const voted = book[FULL_CHAT_CARD]?.includes(voter) ?? false;
  const votes = hypeCount(book, FULL_CHAT_CARD);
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
  if (!person || person.away) return null;

  const send = async () => {
    if (sending || left <= 0) return;
    const shaped = chatShape(text);
    if (!shaped.ok) return setWhy(shaped.why);
    setSending(true);
    const res = await sendChat(peer, shaped.text, me, sendNote);
    setSending(false);
    if (res.ok) {
      setText('');
      setWhy(null);
      input.current?.focus();
    } else setWhy(res.why);
  };
  /** typing stays in the sheet: no key reaches the walk, E or the camera */
  const hold = (e: React.KeyboardEvent) => e.stopPropagation();
  /** a press outside the card stops at the backdrop: no thumb stick, camera drag, player pick or world tap underneath sees it */
  const swallow = (e: React.SyntheticEvent) => e.stopPropagation();
  const count = [...text].length;
  return (
    <>
      {/* Tap or click anywhere outside the card to close it. A full-screen layer just under the card takes the whole press (down, up and
          the click, which closes), so nothing behind it moves or opens; presses on the card itself never reach it */}
      <div
        data-ui-control="true"
        aria-hidden="true"
        className="chat-backdrop"
        onPointerDown={swallow}
        onPointerUp={swallow}
        onTouchStart={swallow}
        onWheel={swallow}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />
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
        {left > 0 ? (
          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <input
              ref={input}
              value={text}
              maxLength={CHAT.max + 4}
              onChange={(e) => {
                setText(e.target.value);
                setWhy(null);
              }}
              onKeyDown={hold}
              onKeyUp={hold}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              autoComplete="off"
              enterKeyHint="send"
              className="chat-input"
            />
            <button type="submit" disabled={sending || count === 0 || count > CHAT.max} className="chat-send">
              {t.send}
            </button>
            <div className="chat-meta">
              <span className="chat-dots" aria-label={t.left(left)} title={t.left(left)}>
                {Array.from({ length: CHAT.quota }, (_, i) => (
                  <i key={i} className={i < left ? 'is-left' : ''} />
                ))}
              </span>
              <span className={count > CHAT.max ? 'chat-count is-over' : 'chat-count'}>
                {count}/{CHAT.max}
              </span>
            </div>
            {why && <p className="chat-why">{t.why[why]}</p>}
          </form>
        ) : (
          <div className="chat-lock">
            <p className="chat-lock-title">{t.lockedTitle}</p>
            <p className="chat-lock-body">{t.lockedBody}</p>
            <button type="button" className={`chat-vote ${voted ? 'is-voted' : 'tac-cta'}`} disabled={voted} onClick={() => castHype(FULL_CHAT_CARD)}>
              {voted ? t.voted : t.vote}
            </button>
            <p className="chat-votes">{t.votes(votes)}</p>
          </div>
        )}
      </section>
    </>
  );
};
