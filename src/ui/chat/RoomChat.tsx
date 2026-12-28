import React, { useEffect, useRef } from 'react';
import { useStore } from '../../core/activities/store';
import { mutedCards } from '../../core/chat/chatClient';
import { ROOM_BUBBLE, clearRoomHushed, lineHushed, reportRoomLine, roomFresh, roomHeard, roomHushed, roomLines, roomUnread, sayInRoom, setRoomHushed, setRoomOpen } from '../../core/chat/roomChat';
import { useCopy } from '../../core/copy/VibeContext';
import { campusNet } from '../../core/presence/campusNet';
import { resetPageScroll, useSheetFocus, useSheetFocused } from '../hudFocus';
import { ChatBackdrop, ChatForm, submitLine } from './ChatForm';

const clock = (at: number): string => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/**
 * The room's open chat (core/chat/roomChat.ts): everybody on campus reads and writes here, from the 💬 button or the C key. Each line of
 * somebody else can be reported or its sender muted. It holds the sheet focus while it shows, as the private chat does (ChatSheet.tsx)
 */
export const RoomChat: React.FC<{ me: { name: string; dept: string }; onClose: () => void }> = ({ me, onClose }) => {
  const copy = useCopy();
  const t = copy.chat;
  const lines = useStore(roomLines);
  const hushed = useStore(roomHushed);
  const heard = useStore(roomHeard);
  useStore(mutedCards);
  const { others } = useStore(campusNet);
  const thread = useRef<HTMLDivElement>(null);
  const shown = lines.filter((l) => !lineHushed(l));
  useSheetFocus('chat', true);
  useEffect(() => {
    setRoomOpen(true);
    return () => {
      setRoomOpen(false);
      resetPageScroll();
    };
  }, []);
  const last = shown[shown.length - 1]?.id;
  // the newest line in view (a block body on purpose: see ChatSheet.tsx)
  useEffect(() => {
    const box = thread.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [last]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <ChatBackdrop onClose={onClose} />
      <section data-ui-control="true" role="dialog" aria-label={t.room.title} className="chat-sheet chat-room panel pointer-events-auto">
        <div className="chat-head">
          <h2 className="chat-title">{t.room.title}</h2>
          <button type="button" onClick={onClose} aria-label={copy.person.close} className="person-close hover:bg-slate-line">
            ✕
          </button>
        </div>
        <p className="chat-only">
          {heard ? t.room.only(others) : t.room.quiet}
          {hushed.length > 0 && (
            <button type="button" className="chat-unmute" onClick={clearRoomHushed}>
              {t.room.unmute(hushed.length)}
            </button>
          )}
        </p>
        <div ref={thread} className="chat-thread" aria-live="polite">
          {shown.length === 0 && <p className="chat-empty">{t.room.empty}</p>}
          {shown.map((l, i) => {
            const again = i > 0 && shown[i - 1].who === l.who && shown[i - 1].mine === l.mine && l.at - shown[i - 1].at < 180_000;
            return (
              <div key={l.id} className={`chat-said ${l.mine ? 'is-mine' : 'is-theirs'}`}>
                {!again && (
                  <p className="chat-by">
                    {!l.mine && <b>{l.name}</b>}
                    {!l.mine && l.dept && <span>{l.dept}</span>}
                    <time>{clock(l.at)}</time>
                  </p>
                )}
                <div className={`chat-line ${l.mine ? 'is-mine' : 'is-theirs'}`}>
                  <span>{l.body}</span>
                  {!l.mine && (
                    <span className="chat-tools">
                      <button type="button" className="chat-report" onClick={() => setRoomHushed(l.who, true)} aria-label={t.room.mute(l.name)} title={t.room.mute(l.name)}>
                        🔇
                      </button>
                      <button type="button" className="chat-report" onClick={() => reportRoomLine(l.id)} aria-label={t.report} title={t.report}>
                        ⚑
                      </button>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <ChatForm placeholder={t.room.placeholder} submit={(text, ui) => submitLine(text, ui, (said) => sayInRoom(said, me))} />
      </section>
    </>
  );
};

/** On the closed chat: the newest line passes by for a few seconds; a tap opens the chat. Away while any sheet is open */
export const RoomTicker: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const line = useStore(roomFresh);
  const focused = useSheetFocused();
  useEffect(() => {
    if (!line) return;
    const id = window.setTimeout(() => roomFresh.get() === line && roomFresh.set(null), ROOM_BUBBLE * 1000);
    return () => window.clearTimeout(id);
  }, [line]);
  if (!line || focused) return null;
  return (
    <button type="button" data-ui-control="true" key={line.id} className="chat-ticker pointer-events-auto" onClick={onOpen}>
      <b>💬 {line.name}</b>
      <span>{line.body}</span>
    </button>
  );
};

/** How many lines wait on the 💬 button */
export const RoomBadge: React.FC = () => {
  const n = useStore(roomUnread);
  return n > 0 ? <span className="chat-badge">{n > 9 ? '9+' : n}</span> : null;
};
