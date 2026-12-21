import React, { useEffect, useRef, useState } from 'react';
import { tierById } from '../../core/activities/penFight/bots';
import { gameOf, type PenView } from '../../core/activities/penFight/game';
import { ROUNDS_TO_WIN, type Side } from '../../core/activities/penFight/match';
import { useStore } from '../../core/activities/store';
import type { ActivityOverlayProps } from '../../core/activities/types';
import { sfx } from '../../core/audio/sfx';
import { voice } from '../../core/copy/dictionary';
import { useVibe } from '../../core/copy/VibeContext';
import { BENCH_RANKS } from '../../core/data/pens';
import { FreshnessChip } from '../FreshnessChip';
import { CoinIcon } from '../ProgressCard';
import { SoundButton } from '../SoundButton';
import { RankBar } from './RankBar';
import { shareBrag } from './bragCard';

const ICON_BUTTON = 'panel pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full';
const SIDE_COLOUR = ['#2f6fe0', '#c22349'];

/** One player's half of the scoreboard: name, rounds won, and a bar of light while it is their turn */
const Half: React.FC<{ name: string; wins: number; active: boolean; side: Side }> = ({ name, wins, active, side }) => (
  <div className={`relative flex min-w-0 flex-1 items-center gap-2 px-3 py-2 ${side ? 'flex-row-reverse text-right' : ''}`}>
    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{name}</span>
    <span className="flex shrink-0 gap-1" aria-label={`${wins}`}>
      {Array.from({ length: ROUNDS_TO_WIN }, (_, i) => (
        <span key={i} className={`h-3 w-3 rounded-full border-2 ${i < wins ? 'border-canary bg-canary' : 'border-steel-dim/60'}`} />
      ))}
    </span>
    <span className={`absolute inset-x-0 bottom-0 h-[3px] transition-opacity ${active ? '' : 'opacity-0'}`} style={{ background: SIDE_COLOUR[side] }} />
  </div>
);

type ShareState = 'idle' | 'busy' | 'shared' | 'saved' | 'failed';

/** A duel goes back to campus by itself this long after its result (or after the other player left), unless Back is pressed first */
export const DUEL_BACK_S = { result: 12, left: 6 };

/** Back to campus by itself in `seconds`, counting down on the button */
function useBackIn(seconds: number, onBack: () => void): number {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const id = window.setInterval(() => setLeft((s) => s - 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (left <= 0) onBack();
  }, [left, onBack]);
  return Math.max(0, left);
}

/** An online duel's end: who won, the XP, and the one way out, back to campus (a duel is one match) */
const DuelResult: React.FC<ActivityOverlayProps & { result: NonNullable<PenView['result']>; rivalName: string }> = ({ result, rivalName, onFinish }) => {
  const copy = useVibe().copy;
  const t = copy.duel;
  const back = React.useCallback(() => onFinish({ outcome: 'left' }), [onFinish]);
  const left = useBackIn(DUEL_BACK_S.result, back);
  const { won, report, payout } = result;
  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-end justify-center sm:items-center sm:justify-end sm:p-8">
      <div role="dialog" aria-label={copy.penFight.title} className="panel sheet-in w-full max-w-[420px] rounded-b-none px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-[14px]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={`text-[28px] leading-tight font-extrabold tracking-[-0.015em] ${won ? 'text-canary' : ''}`}>{won ? t.won(rivalName) : t.lost(rivalName)}</h2>
          <p className="font-display text-[26px] leading-none font-bold tabular-nums">
            {report.score[0]}-{report.score[1]}
          </p>
        </div>
        {payout && <p className="text-steel-dim mt-2 text-[14px] font-semibold">{copy.penFight.xp(payout.xp)}</p>}
        <button type="button" autoFocus onClick={back} className="action-button mt-3.5 w-full text-[16px]">
          {t.backIn(left)}
        </button>
      </div>
    </div>
  );
};

/** The other player left (or never came): say so, then back to campus */
const DuelLeft: React.FC<{ name: string; onBack: () => void }> = ({ name, onBack }) => {
  const t = useVibe().copy.duel;
  const left = useBackIn(DUEL_BACK_S.left, onBack);
  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-end justify-center sm:items-center sm:p-8">
      <div role="dialog" aria-label={t.left(name)} className="panel sheet-in w-full max-w-[380px] rounded-b-none px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-[14px]">
        <h2 className="text-[20px] leading-tight font-extrabold">{t.left(name)}</h2>
        <button type="button" autoFocus onClick={onBack} className="action-button mt-3.5 w-full text-[16px]">
          {t.backIn(left)}
        </button>
      </div>
    </div>
  );
};

const Result: React.FC<ActivityOverlayProps & { result: NonNullable<PenView['result']> }> = ({ session, result, progress, player, isTouchDevice, onFinish, onLobby }) => {
  const { vibe, copy } = useVibe();
  const text = copy.penFight;
  const game = gameOf(session);
  const { mode, tier, pen } = game.match.setup;
  const { won, report, payout, pick } = result;
  const duo = mode === 'duo';
  const [share, setShare] = useState<ShareState>('idle');
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    again.current?.focus({ preventScroll: true });
  }, []);
  const cheer = text.cheer[duo ? 'duo' : won ? 'won' : 'lost'];
  const label: Record<ShareState, string> = { idle: text.share, busy: copy.daily.sharing, shared: copy.daily.shared, saved: copy.daily.saved, failed: copy.daily.shareFailed };
  const onShare = async () => {
    if (share === 'busy') return;
    setShare('busy');
    try {
      const done = await shareBrag({ player: player.name || copy.arrival.fallbackName, tier, score: report.score, pen, rank: payout?.rank ?? 0, streak: payout?.streak ?? 0, pick }, vibe, copy, isTouchDevice);
      setShare(done === 'cancelled' ? 'idle' : done);
    } catch {
      setShare('failed');
    }
  };
  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-end justify-center sm:items-center sm:justify-end sm:p-8">
      <div role="dialog" aria-label={text.title} className="panel sheet-in max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-b-none px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-b-[14px]" style={{ touchAction: 'pan-y' }}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={`text-[32px] leading-none font-extrabold tracking-[-0.015em] ${won || duo ? 'text-canary' : ''}`}>{duo ? text.duoWon(report.won ? 1 : 2) : won ? text.won : text.lost}</h2>
          <p className="font-display text-[26px] leading-none font-bold tabular-nums">
            {report.score[0]}-{report.score[1]}
          </p>
        </div>
        <p className="mt-2 text-[15px] leading-snug">{cheer[pick % cheer.length]}</p>

        {payout && (
          <div className="bg-slate-deep/60 mt-3 rounded-[11px] px-3.5 py-3">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] font-semibold">
              <span>{text.xp(payout.xp)}</span>
              {payout.coins > 0 && (
                <span className="text-canary inline-flex items-center gap-1.5">
                  <CoinIcon />
                  {text.coins(payout.coins)}
                </span>
              )}
              {payout.streak > 1 && <span className="text-steel-dim text-[13px]">{text.streak(payout.streak)}</span>}
            </p>
            {payout.bonus.length > 0 && <p className="text-steel-dim mt-0.5 text-[13px]">{payout.bonus.map((b) => `${text.bonus[b.id]} ${text.xp(b.xp)}`).join(', ')}</p>}
            {won && !duo && payout.coins === 0 && <p className="text-steel-dim mt-0.5 text-[13px]">{text.noCoins}</p>}
            {payout.rank > payout.rankBefore && <p className="text-canary mt-1.5 text-[15px] font-bold">{text.newRank(voice(BENCH_RANKS[payout.rank].title, vibe))}</p>}
            <RankBar xp={progress.bench.xp} className="mt-2.5" />
          </div>
        )}

        <button
          ref={again}
          type="button"
          onClick={() => {
            sfx.unlock();
            game.rematch();
          }}
          className="action-button mt-3.5 w-full text-[17px]"
        >
          {text.rematch}
        </button>
        {won && !duo && (
          <button type="button" onClick={onShare} disabled={share === 'busy'} aria-live="polite" className="bg-canary mt-2 min-h-[46px] w-full rounded-[11px] text-[15px] font-semibold text-[#231d05] transition active:scale-[0.985] disabled:opacity-70">
            {label[share]}
          </button>
        )}
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={onLobby} className="min-h-[44px] flex-1 rounded-[10px] border border-white/25 px-2 text-[13px] leading-tight font-semibold hover:bg-white/10">
            {text.change}
          </button>
          <button type="button" onClick={() => onFinish({ outcome: 'left' })} className="min-h-[44px] flex-1 rounded-[10px] border border-white/25 px-2 text-[13px] leading-tight font-semibold hover:bg-white/10">
            {text.leave}
          </button>
        </div>
      </div>
    </div>
  );
};

/** Scoreboard, shouts and the result over the live bench. Only buttons take touches: everything else belongs to the pens */
export const PenFightOverlay: React.FC<ActivityOverlayProps> = (props) => {
  const { session, vitals, player, onFinish } = props;
  const { vibe, copy } = useVibe();
  const text = copy.penFight;
  const game = gameOf(session);
  const view = useStore(game.view);
  const { mode, tier, names: duelNames, side = 0 } = game.match.setup;
  const duo = mode === 'duo';
  const online = mode === 'online';
  const rival = voice(tierById(tier).name, vibe);
  const names: [string, string] = online && duelNames ? duelNames : duo ? [text.player(1), text.player(2)] : [player.name || text.you, rival];
  const rivalName = names[side === 0 ? 1 : 0];
  const back = React.useCallback(() => onFinish({ outcome: 'left' }), [onFinish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onFinish({ outcome: 'left' });
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onFinish]);

  const { phase, turn, round, score, callout, aim, untouched, result, link, left } = view;
  const last = score[0] === ROUNDS_TO_WIN - 1 && score[1] === ROUNDS_TO_WIN - 1;
  const opening = phase === 'ready' && untouched && round === 1;
  // Whose turn it is must be seen at once on a shared phone. A round can wait until the shout is over
  const handoff = duo && !opening;
  const banner = phase !== 'ready' || (callout && !handoff) ? null : handoff ? text.handoff(turn + 1) : opening || score[0] + score[1] > 0 ? text.round(round, last) : null;
  const lines = callout && text.callouts[callout.kind];
  const facing = duo && turn === 1;
  const status = online && link === 'connecting'
    ? copy.duel.connecting(rivalName)
    : aim
      ? aim.style === 'cancel' ? text.aim.cancel : text.aim[aim.style]
      : online && phase === 'aim' && turn !== side
        ? copy.duel.theirTurn(rivalName)
        : phase === 'aim' ? (untouched ? text.hint : duo ? `${names[turn]}: ${text.yourTurn}` : text.yourTurn) : phase === 'think' ? text.rivalTurn(rival) : '';

  if (online && left && !result) return <DuelLeft name={rivalName} onBack={back} />;
  if (result) return online ? <DuelResult {...props} result={result} rivalName={rivalName} /> : <Result {...props} result={result} />;
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="flex w-full max-w-[560px] items-start gap-2">
        <button type="button" data-ui-control="true" onClick={() => onFinish({ outcome: 'left' })} aria-label={text.leave} title={text.leave} className={ICON_BUTTON}>
          ✕
        </button>
        <div className="panel flex min-w-0 flex-1 overflow-hidden">
          <Half name={names[0]} wins={score[0]} active={turn === 0 && phase !== 'rest'} side={0} />
          <span className="bg-slate-line my-2 w-px" />
          <Half name={names[1]} wins={score[1]} active={turn === 1 && phase !== 'rest'} side={1} />
        </div>
        <SoundButton className={ICON_BUTTON} />
      </div>
      <div className="mt-2">
        <FreshnessChip vitals={vitals} />
      </div>

      <div aria-live="polite" className={`flex flex-col items-center gap-2.5 px-2 text-center ${facing ? 'mt-[5dvh] portrait:mt-[17dvh] portrait:rotate-180' : 'mt-[5dvh]'}`}>
        {callout && lines && (
          <p key={callout.id} className="shout font-display text-[clamp(30px,9vw,56px)] leading-none font-extrabold text-white">
            {lines[callout.pick % lines.length]}
          </p>
        )}
        {banner && (
          <p key={banner} className="shout font-display rounded-[12px] px-5 py-2.5 text-[clamp(22px,6vw,34px)] leading-tight font-extrabold text-white" style={{ background: handoff ? SIDE_COLOUR[turn] : '#a3173a', textShadow: 'none' }}>
            {banner}
          </p>
        )}
      </div>

      {/* Two players with the phone flat between them: player 2 reads it from the other side */}
      <div className={`flex min-h-[40px] items-end mt-auto justify-center pb-[env(safe-area-inset-bottom)] ${facing ? 'portrait:absolute portrait:inset-x-3 portrait:top-[calc(max(0.75rem,env(safe-area-inset-top))+96px)] portrait:rotate-180 portrait:pb-0' : ''}`}>
        {status && (
          <p className="panel flex items-center gap-2.5 rounded-full px-4 py-2 text-center text-[13px] leading-snug font-semibold">
            {status}
            {aim && aim.style !== 'cancel' && (
              <span className="bg-slate-deep h-2 w-16 overflow-hidden rounded-full" aria-hidden="true">
                <span className={`block h-full ${aim.power >= 8 ? 'bg-crimson-bright' : 'bg-canary'}`} style={{ width: `${Math.max(4, aim.power * 10)}%` }} />
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  );
};
