import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { CHAT, chatShape, type ChatRefusal } from '../../core/chat/chatShape';
import { chatLeft, chatThreads, reportNote, sendChat } from '../../core/chat/chatClient';
import { useCopy } from '../../core/copy/VibeContext';
import { hype, castHype } from '../../core/data/hype';
import { FULL_CHAT_CARD, hypeCount } from '../../core/data/hypeBook';
import { campusNet, crowd, sendNote } from '../../core/presence/campusNet';
import { resetPageScroll, useSheetFocus } from '../hudFocus';

interface ChatSheetProps {
  /** the other player's channel id */
  peer: string;
  /** this player's own card, as the server stores it with the note */
  me: { name: string; dept: string };
  onClose: () => void;
}

/** What a send does to the sheet: on success the line empties and, typing on a keyboard, the cursor goes back into it; else it says why */
export interface SubmitUi {
  clear: () => void;
  refuse: (why: ChatRefusal) => void;
  refocus: () => void;
}

/**
 * One note from the sheet: shaped here, sent and counted by the server (`sendChat`), its id relayed to the addressee alone. Exported so
 * verify plays the very path a real `200 OK` takes
 */
export async function submitNote(peer: string, text: string, me: { name: string; dept: string }, ui: SubmitUi, relay: (to: string, id: string) => void = sendNote): Promise<boolean> {
  const shaped = chatShape(text);
  if (!shaped.ok) {
    ui.refuse(shaped.why);
    return false;
  }
  const res = await sendChat(peer, shaped.text, me, relay);
  if (!res.ok) {
    ui.refuse(res.why);
    return false;
  }
  ui.clear();
  ui.refocus();
  return true;
}

/** A phone or a tablet: its keyboard is on the screen, so the sheet never calls it back up by itself */
const coarse = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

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
  useStore(campusNet); // drawn again when somebody comes or goes, so a peer who left closes the sheet (below)
  const [text, setText] = useState('');
  const [why, setWhy] = useState<ChatRefusal | null>(null);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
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
  if (gone) return null;

  const send = async () => {
    if (sending || left <= 0) return;
    // typed with a keyboard into the line (Enter): the cursor goes back there after the send. Never on a touch screen, where calling the
    // keyboard back up outside a tap panned the page and carried the card and the controls off screen; never scrolling either
    const typing = typeof document !== 'undefined' && document.activeElement === input.current && !coarse();
    setSending(true);
    try {
      await submitNote(peer, text, me, {
        clear: () => {
          setText('');
          setWhy(null);
        },
        refuse: (why) => setWhy(why),
        refocus: () => {
          if (typing) input.current?.focus({ preventScroll: true });
          else resetPageScroll();
        },
      });
    } finally {
      setSending(false);
    }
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
              // the keyboard going down can leave the page panned up under the card: back once it has gone
              onBlur={() => typeof window !== 'undefined' && window.setTimeout(resetPageScroll, 300)}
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
