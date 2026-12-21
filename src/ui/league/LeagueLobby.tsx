import React, { useEffect, useState } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { TEAM_COLOURS } from '../../core/league/arenaLayout';
import {
  SQUAD_MODES,
  SQUAD_MODE_ORDER,
  botsFill,
  canStart,
  createRoom,
  inviteLink,
  joinRoom,
  leaveRoom,
  pickSeat,
  roomCapacity,
  rosterOf,
  setSquadBots,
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
 * The Squad Lobby, over the floodlit pitch with your avatar framed beside it (MatchScene borrows the camera): the mode, the two teams side
 * by side (tap an open seat on either to sit there), bots on or off, a 4-digit room code to create, join, copy or share, and Start. On a laptop and a sideways phone it is a panel on the
 * right; upright, a sheet at the bottom
 */
export const LeagueLobby: React.FC<LeagueLobbyProps> = ({ onLeave, onStart }) => {
  const copy = useCopy();
  const t = copy.league.squad;
  const room = useStore(squad);
  const editing = useStore(hudEditing);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    thumbStick.release();
  }, []);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(id);
  }, [copied]);
  const mode = SQUAD_MODES[room.mode];
  const guest = room.role === 'guest';
  const inRoom = room.role !== 'solo';
  const online = mode.online;
  // one row per seat of the picked mode, each team its own column
  const roster = rosterOf(room);
  const seated = { blue: roster.blue.filter(Boolean).length, orange: roster.orange.filter(Boolean).length };
  const bots = botsFill(room);
  const ready = canStart(room);
  const bench = online && inRoom ? Math.max(0, room.members.length - seated.blue - seated.orange) : 0;
  // a guest in a practice, or not yet in the room, has no seat to move from
  const canSit = room.members.some((m) => m.id === room.self) && (online || !guest);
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
  const side = (team: 'blue' | 'orange') => (
    <div className="squad-side" style={{ borderColor: TEAM_COLOURS[team].jersey }}>
      <div className="squad-label" style={{ color: team === 'blue' ? '#8fb6f5' : '#ffb27a' }}>
        {team === 'blue' ? t.squad : t.rivals} · {seated[team]}/{roster[team].length}
      </div>
      {/* keyed by the mode, so a switch redraws the side at its new size at once */}
      <ul key={room.mode} className="squad-slots" data-seats={roster[team].length}>
        {roster[team].map((m, i) => slot(team, i, m))}
      </ul>
    </div>
  );
  const slot = (team: 'blue' | 'orange', i: number, m: SquadMember | null) => {
    const you = m && m.id === room.self;
    const label = t.take(team === 'blue' ? t.squad : t.rivals);
    return (
      <li key={`${team}${i}`}>
        {m ? (
          <div className="squad-slot squad-slot-on" style={{ borderColor: TEAM_COLOURS[team].jersey }}>
            <span className="squad-avatar" style={{ background: m.colour }} aria-hidden="true">
              {(m.name[0] ?? '?').toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{m.name}</span>
            {(you || m.host) && <span className="squad-tag">{you ? t.you : t.host}</span>}
          </div>
        ) : (
          <button
            type="button"
            data-squad-seat={`${team}-${i}`}
            disabled={!canSit}
            title={label}
            aria-label={`${label} ${i + 1}`}
            onClick={(e) => {
              e.currentTarget.blur();
              pickSeat(team, i);
            }}
            className="squad-slot squad-slot-open"
          >
            <span className="squad-avatar" aria-hidden="true">+</span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{bots ? t.bot : t.open}</span>
          </button>
        )}
      </li>
    );
  };
  if (editing) return null;
  const status = room.error ? t.errors[room.error] : room.net === 'connecting' ? t.connecting : inRoom && room.net === 'open' ? t.online(room.members.length, roomCapacity(room.mode)) : null;
  return (
    <div className="squad-wrap pointer-events-none fixed inset-0 z-[36]" data-ui-control="true">
      <section className="squad-panel panel pointer-events-auto" aria-label={t.title}>
        {/* the head stays put, the body scrolls, and Start sits on a footer of its own under it, never over a row */}
        <header className="squad-head flex items-start justify-between gap-2">
          <div className="min-w-0 leading-tight">
            <div className="text-[11px] font-bold tracking-wider text-[#ffd75a] uppercase">{t.title}</div>
            <div className="font-display truncate text-[19px] font-extrabold">{copy.league.name}</div>
          </div>
          <button type="button" onClick={onLeave} className="panel panel-button shrink-0 px-3" aria-label={copy.league.hud.leaveHint} title={copy.league.hud.leaveHint}>
            <span aria-hidden="true">✕</span>
            <span>{copy.league.hud.leave}</span>
          </button>
        </header>

        <div className="squad-body">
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

        {/* the two teams: any open seat is a tap away, for the host and the guests alike */}
        <div>
          <div className="squad-teams">
            {side('blue')}
            {side('orange')}
          </div>
          {online && (
            <button
              type="button"
              role="switch"
              aria-checked={bots}
              data-squad-bots="true"
              disabled={guest}
              onClick={(e) => {
                e.currentTarget.blur();
                setSquadBots(!room.bots);
              }}
              className="squad-bots"
            >
              <span className="min-w-0 flex-1 text-left">{t.bots}</span>
              <span className={`squad-bots-state ${bots ? 'squad-bots-on' : ''}`}>{bots ? t.on : t.off}</span>
            </button>
          )}
          {/* what stops Start stays in sight on a short screen too; the rest is a hint */}
          <p className={`mt-1 text-[11px] ${ready ? 'squad-note text-steel-dim' : 'text-[#ffb27a]'}`} role="status">
            {!ready ? t.needBoth : bots ? t.autofill : t.playersOnly(seated.blue, seated.orange)}
            {bench > 0 && ` · ${t.bench(bench)}`}
          </p>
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
        <button type="button" onClick={() => hudEditing.set(true)} title={copy.league.menu.customHint} className="squad-hud-button">
          {copy.league.menu.customHud}
        </button>
        <p className="text-steel-dim hidden text-[11px] leading-snug sm:block">{t.how}</p>
        </div>

        <div className="squad-foot">
        <button
          type="button"
          data-squad-start="true"
          disabled={guest || room.net === 'connecting' || !ready}
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
            startSquadMatch();
          }}
          className="squad-start action-button w-full justify-center px-5 text-[16px]"
        >
          {guest ? t.waitHost : t.start}
        </button>
        </div>
      </section>
    </div>
  );
};
