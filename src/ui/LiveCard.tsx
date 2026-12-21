import React, { useEffect, useState } from 'react';
import { duels } from '../core/duel/duelLive';
import { DUEL_GAMES } from '../core/duel/wire';
import type { DuelBlock } from '../core/duel/duel';
import type { Copy } from '../core/copy/dictionary';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { chatConfig, chatThreads, isMuted, loadChatConfig, mutedCards, reportNote, setMuted } from '../core/chat/chatClient';
import { campusNet, crowd } from '../core/presence/campusNet';
import { playerSay } from '../core/presence/flair';
import { useSheetFocus } from './hudFocus';
import { GREET_KINDS, type GreetKind } from '../core/presence/greet';

interface LiveCardProps {
  /** who, on the campus channel (presence/campusNet.ts) */
  id: string;
  onAct: (id: string, act: number) => void;
  /** a move made together (presence/greet.ts): meets their offer, or holds this player's own out */
  onGreet: (id: string, kind: GreetKind) => void;
  /** the move they are holding out to this player, if any */
  invited: GreetKind | null;
  onWave: (id: string) => void;
  onClose: () => void;
  /** the demo chat's sheet with them (docs/SUPABASE_PLAN.md) */
  onMessage: (id: string) => void;
  /** a toast, for Mute and Report */
  onNotice: (n: { title: string; body: string }) => void;
}

/**
 * What the Duel row says: both buttons on, or both off with a reason of a word or two under them ("Needs updated app", "Busy", "18s"). Never
 * hidden, so everyone finds out duels exist; the longer reason is the buttons' title
 */
export function duelRowView(why: DuelBlock | null, cool: number, t: Copy['duel']): { off: boolean; reason: string | null; title?: string } {
  if (!why) return { off: false, reason: null };
  if (why === 'cooldown') return { off: true, reason: t.secs(cool), title: t.again(cool) };
  return { off: true, reason: t.why[why], title: t.blocked[why] };
}

/**
 * ✏️ Pen Fight, ⚡ 1v1 League and 🎯 Bench Dodge (core/duel) on every other live player's card: off while either of them is in a match, muted, on an older
 * app or an older hub, an invite is out or the cooldown runs. A press sends the invite and closes nothing: the bar under the strip
 * (ui/DuelBar.tsx) says "Waiting for <Name>…"
 */
export const DuelButtons: React.FC<{ id: string }> = ({ id }) => {
  const t = useCopy().duel;
  const person = crowd.people.get(id);
  if (!person) return null;
  const v = duelRowView(duels.block(person), duels.cooldownLeft(person), t);
  // 🎯 Bench Dodge came later: a player whose app takes ✏️ and ⚡ but not 🎯 gets that one button off, with the reason under the row
  const dodge = v.off ? v : duelRowView(duels.block(person, false, 'dodge'), duels.cooldownLeft(person), t);
  const reason = v.reason ?? (dodge.reason ? `${t.ask.dodge}: ${dodge.reason}` : null);
  return (
    <div className="live-duels" role="group" aria-label={DUEL_GAMES.map((g) => t.game[g]).join(', ')}>
      {DUEL_GAMES.map((game) => {
        const g = game === 'dodge' ? dodge : v;
        return (
          <button
            key={game}
            type="button"
            disabled={g.off}
            title={g.title}
            onClick={(e) => {
              e.currentTarget.blur();
              duels.invite(id, game);
            }}
            className="live-line live-duel"
          >
            {t.ask[game]}
          </button>
        );
      })}
      {reason && (
        <p className="live-duel-why" role="note">
          {reason}
        </p>
      )}
    </div>
  );
};

/**
 * Another live player, up close: who they are, the moves made together (a handshake, a fist bump, a selfie together), a wave, and four
 * ready-made lines that pop up over your head. Nothing is typed
 */
export const LiveCard: React.FC<LiveCardProps> = ({ id, onAct, onGreet, invited, onWave, onClose, onMessage, onNotice }) => {
  const copy = useCopy();
  const t = copy.person;
  useStore(campusNet); // drawn again when somebody comes or goes
  const said = useStore(playerSay);
  const chat = useStore(chatConfig);
  useStore(mutedCards);
  const threads = useStore(chatThreads);
  useStore(duels.state); // ✏️ and ⚡ go off while an invite is out
  const person = crowd.people.get(id);
  const gone = !person || person.away;
  // the per-player cooldown counts down on the buttons
  const coolFor = person ? duels.cooldownLeft(person) : 0;
  const [, setBeat] = useState(0);
  useEffect(() => {
    if (coolFor <= 0) return;
    const t = window.setTimeout(() => setBeat((n) => n + 1), 1000);
    return () => window.clearTimeout(t);
  }, [coolFor]);
  // Sheet Focus while the card really shows (ui/hudFocus.ts): it lets go when the card closes, hides or fails inside its boundary
  useSheetFocus('live-card', !gone);
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  // the chat switch, asked again (at most once a minute) when a card opens: a chat switched on since arrival shows here without a reload
  useEffect(() => {
    loadChatConfig();
  }, [id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!person || gone) return null;
  const { name, dept, colour } = person.card;
  const muted = isMuted(person.card);
  const lastNote = [...(threads[id] ?? [])].reverse().find((l) => !l.mine);
  /** lets go of the button too, or Space would press it again instead of jumping */
  const press = (f: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    f();
  };
  return (
    <section data-ui-control="true" aria-label={copy.hud.chatWith(name)} className="person-card live-card panel pointer-events-auto">
      <div className="person-head">
        <div className="flex min-w-0 items-center gap-3">
          <div className="person-badge" style={{ backgroundColor: colour, boxShadow: 'inset 0 5px 0 rgb(255 255 255 / 0.28)' }}>
            {[...name][0]?.toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="person-name">
              {name} · {dept}
            </h2>
            <p className="live-now">{t.live}</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className="person-close hover:bg-slate-line">
          ✕
        </button>
      </div>
      <div className="person-body">
        <div className="live-greets">
          {GREET_KINDS.map((kind) => (
            <button key={kind} type="button" onClick={press(() => onGreet(id, kind))} className={`live-greet${invited === kind ? ' is-invited tac-cta' : ''}${kind === 'selfie' ? ' live-greet-wide' : ''}`}>
              {invited === kind ? t.greet[kind].accept : t.greet[kind].button}
            </button>
          ))}
          <button type="button" onClick={press(() => onWave(id))} title={t.wave} className="live-line live-wave">
            <span aria-hidden="true">👋 </span>
            {t.wave}
          </button>
        </div>
        <p className="live-says text-steel-dim">{t.says}</p>
        <div className="live-lines">
          {t.lines.map((line, act) => (
            <button key={act} type="button" onClick={press(() => onAct(id, act))} className={`live-line ${said?.act === act ? 'live-line-on' : ''}`}>
              {line}
            </button>
          ))}
        </div>
        {/* always there, off with a reason when a duel cannot be asked (an older app or hub, muted, busy, the cooldown) */}
        <DuelButtons id={id} />
        <div className="live-tools">
          {chat.enabled && person.card.chat === 1 && !muted && (
            <button type="button" onClick={press(() => onMessage(id))} className="live-line live-message tac-cta">
              {copy.chat.message}
            </button>
          )}
          <button
            type="button"
            onClick={press(() => {
              setMuted(person.card, !muted);
              if (!muted) onNotice(copy.chat.muted(name));
            })}
            className="live-line live-mute"
            aria-pressed={muted}
          >
            {muted ? copy.chat.unmute : copy.chat.mute}
          </button>
          {lastNote && (
            <button
              type="button"
              onClick={press(() => {
                reportNote(lastNote.id, 'abuse');
                onNotice(copy.chat.reported);
              })}
              className="live-line live-report"
              title={copy.chat.report}
              aria-label={copy.chat.report}
            >
              ⚑
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
