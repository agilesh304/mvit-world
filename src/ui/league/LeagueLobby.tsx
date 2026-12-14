import React, { useEffect, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { TEAM_COLOURS } from '../../core/league/arenaLayout';
import {
  SQUAD_MODES,
  SQUAD_MODE_ORDER,
  createRoom,
  inviteLink,
  joinRoom,
  leaveRoom,
  roomCapacity,
  seatOf,
  setSquadMode,
  squad,
  startSquadMatch,
  validCode,
  type SquadMember,
} from '../../core/league/squad';
import { thumbStick } from '../../core/controller/sprintStick';
import { hudEditing } from '../../core/league/hudLayout';

interface LeagueLobbyProps {
  /** Back to campus */
  onLeave: () => void;
  /** Inside the Start tap: full screen on a phone */
  onStart: () => void;
}

/**
 * The Squad Lobby, over the floodlit pitch with your avatar framed beside it (MatchScene borrows the camera): the mode, your squad with
 * its empty seats, a 4-digit room code to create, join, copy or share, and Start. On a laptop and a sideways phone it is a panel on the
 * right; upright, a sheet at the bottom
 */
export const LeagueLobby: React.FC<LeagueLobbyProps> = ({ onLeave, onStart }) => {
  const copy = useCopy();
  const t = copy.league.squad;
  const room = useStore(squad);
  const editing = useStore(hudEditing);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => thumbStick.release(), []);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(id);
  }, [copied]);
  const mode = SQUAD_MODES[room.mode];
  const guest = room.role === 'guest';
  const inRoom = room.role !== 'solo';
  const online = mode.online;
  const seats = mode.teamSize;
  // who sits where: members in order, Blue first (a practice match is you alone)
  const seated = (online && inRoom ? room.members.slice(0, seats * 2) : room.members.slice(0, 1)).map((m, i) => ({ m, ...seatOf(i, seats) }));
  const at = (team: 'blue' | 'orange', slot: number): SquadMember | undefined => seated.find((s) => s.team === team && s.slot === slot)?.m;
  const rivalsHere = seated.some((s) => s.team === 'orange');
  const share = async () => {
    if (!room.code) return;
    const link = inviteLink(room.code);
    const text = `${t.shareText(room.code)} ${link}`;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    try {
      if (nav.share && window.matchMedia?.('(pointer: coarse)').matches) {
        await nav.share({ title: copy.league.name, text: t.shareText(room.code), url: link });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // no clipboard (an old browser, a page without permission): show the link to copy by hand
      window.prompt(t.copyInvite, text);
    }
  };
  const slot = (team: 'blue' | 'orange', i: number) => {
    const m = at(team, i);
    const you = m && m.id === room.self;
    return (
      <li key={`${team}${i}`} className={`squad-slot ${m ? 'squad-slot-on' : ''}`} style={m ? { borderColor: TEAM_COLOURS[team].jersey } : undefined}>
        <span className="squad-avatar" style={{ background: m ? m.colour : 'transparent' }} aria-hidden="true">
          {m ? (m.name[0] ?? '?').toUpperCase() : team === 'blue' && inRoom && !guest ? '+' : '·'}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
          {m ? m.name : team === 'blue' && room.role === 'host' && online ? t.invite : t.bot}
        </span>
        {m && (you || m.host) && <span className="squad-tag">{you ? t.you : t.host}</span>}
      </li>
    );
  };
  if (editing) return null;
  const status = room.error ? t.errors[room.error] : room.net === 'connecting' ? t.connecting : inRoom && room.net === 'open' ? t.online(room.members.length, roomCapacity(room.mode)) : null;
  return (
    <div className="squad-wrap pointer-events-none fixed inset-0 z-[36]" data-ui-control="true">
      <section className="squad-panel panel pointer-events-auto" aria-label={t.title}>
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0 leading-tight">
            <div className="text-[11px] font-bold tracking-wider text-[#ffd75a] uppercase">{t.title}</div>
            <div className="font-display truncate text-[19px] font-extrabold">{copy.league.name}</div>
          </div>
          <button type="button" onClick={onLeave} className="panel panel-button shrink-0 px-3" aria-label={copy.league.hud.leaveHint} title={copy.league.hud.leaveHint}>
            <span aria-hidden="true">✕</span>
            <span>{copy.league.hud.leave}</span>
          </button>
        </header>

        {/* the mode */}
        <div className="squad-modes" role="radiogroup" aria-label={t.title}>
          {SQUAD_MODE_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={room.mode === id}
              disabled={guest}
              onClick={(e) => {
                e.currentTarget.blur();
                setSquadMode(id);
              }}
              className={`squad-mode ${room.mode === id ? 'squad-mode-on' : ''}`}
            >
              <span className="text-[13px] font-bold leading-tight">{t.modes[id].name}</span>
              <span className="text-[11px] opacity-75">{t.modes[id].sub}</span>
            </button>
          ))}
        </div>

        {/* the squad: your seats, and Orange's when friends sit there */}
        <div>
          <div className="squad-label" style={{ color: '#8fb6f5' }}>{t.squad}</div>
          <ul className="squad-slots">{Array.from({ length: seats }, (_, i) => slot('blue', i))}</ul>
          {rivalsHere && (
            <>
              <div className="squad-label mt-1.5" style={{ color: '#ffb27a' }}>{t.rivals}</div>
              <ul className="squad-slots">{Array.from({ length: seats }, (_, i) => slot('orange', i))}</ul>
            </>
          )}
          <p className="squad-note text-steel-dim mt-1 text-[11px]">{t.autofill}</p>
        </div>

        {/* the room */}
        {online && (
          <div className="squad-room">
            {inRoom && room.code ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="leading-tight">
                    <div className="text-steel-dim text-[11px]">{t.roomCode}</div>
                    <div className="font-display text-[26px] font-extrabold tracking-[0.18em] tabular-nums">{room.code}</div>
                  </div>
                  <button type="button" onClick={leaveRoom} className="panel panel-button px-3 text-[12px]">
                    {t.leaveRoom}
                  </button>
                </div>
                <button type="button" onClick={() => void share()} disabled={room.net !== 'open'} className="squad-share">
                  {copied ? `✓ ${t.copied}` : `🔗 ${t.copyInvite}`}
                </button>
              </>
            ) : (
              <div className="squad-room-row">
                <button type="button" onClick={() => void createRoom()} className="squad-share">
                  {t.createRoom}
                </button>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (validCode(code)) void joinRoom(code);
                  }}
                >
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    maxLength={4}
                    placeholder={t.codePlaceholder}
                    aria-label={t.joinCode}
                    className="squad-code"
                  />
                  <button type="submit" disabled={!validCode(code)} className="panel panel-button justify-center px-4">
                    {t.join}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
        {status && (
          <p className={`text-[12px] leading-snug ${room.error ? 'text-[#ffb27a]' : 'text-steel-dim'}`} role="status">
            {status}
          </p>
        )}

        <button
          type="button"
          data-squad-start="true"
          disabled={guest || room.net === 'connecting'}
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
            startSquadMatch();
          }}
          className="squad-start action-button w-full justify-center px-5 text-[16px]"
        >
          {guest ? t.waitHost : t.start}
        </button>
        <button type="button" onClick={() => hudEditing.set(true)} title={copy.league.menu.customHint} className="squad-hud-button">
          {copy.league.menu.customHud}
        </button>
        <p className="text-steel-dim hidden text-[11px] leading-snug sm:block">{t.how}</p>
      </section>
    </div>
  );
};
