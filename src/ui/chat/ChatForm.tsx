import React, { useRef, useState } from 'react';
import { CHAT, chatShape, type ChatRefusal } from '../../core/chat/chatShape';
import { useCopy } from '../../core/copy/VibeContext';
import { resetPageScroll } from '../hudFocus';

/** What a send does to the line: on success it empties and, typing on a keyboard, the cursor goes back into it; else it says why */
export interface SubmitUi {
  clear: () => void;
  refuse: (why: ChatRefusal) => void;
  refocus: () => void;
}

/** One message from a line: shaped here, then handed to `send`, which asks the server */
export async function submitLine(text: string, ui: SubmitUi, send: (text: string) => Promise<{ ok: true } | { ok: false; why: ChatRefusal }>): Promise<boolean> {
  const shaped = chatShape(text);
  const res = shaped.ok ? await send(shaped.text) : shaped;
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

/** The line a message is typed in, the same on the room's chat and on a private one. Keys typed here never reach the game */
export const ChatForm: React.FC<{ placeholder: string; submit: (text: string, ui: SubmitUi) => Promise<boolean> }> = ({ placeholder, submit }) => {
  const t = useCopy().chat;
  const [text, setText] = useState('');
  const [why, setWhy] = useState<ChatRefusal | null>(null);
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const send = async () => {
    if (sending) return;
    // typed with a keyboard into the line (Enter): the cursor goes back there after the send. Never on a touch screen, where calling the
    // keyboard back up outside a tap panned the page and carried the card and the controls off screen; never scrolling either
    const typing = typeof document !== 'undefined' && document.activeElement === input.current && !coarse();
    setSending(true);
    try {
      await submit(text, {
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
  /** typing stays in the sheet: no key reaches the walk, E or the camera (Escape does: it closes the sheet) */
  const hold = (e: React.KeyboardEvent) => e.key !== 'Escape' && e.stopPropagation();
  const count = [...text].length;
  return (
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
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        enterKeyHint="send"
        className="chat-input"
      />
      <button type="submit" disabled={sending || count === 0 || count > CHAT.max} className="chat-send">
        {t.send}
      </button>
      {(why || count > CHAT.max - 20) && (
        <div className="chat-meta">
          <span className="chat-why" role="status">{why ? t.why[why] : ''}</span>
          <span className={count > CHAT.max ? 'chat-count is-over' : 'chat-count'}>
            {count}/{CHAT.max}
          </span>
        </div>
      )}
    </form>
  );
};

/** The full-screen layer just under a chat card: it takes a whole press outside it, so nothing behind moves or opens, and closes the card */
export const ChatBackdrop: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const swallow = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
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
  );
};
