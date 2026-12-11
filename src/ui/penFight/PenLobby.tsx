import React, { useState } from 'react';
import { BOT_TIERS, type TierId } from '../../core/activities/penFight/bots';
import type { MatchSetup } from '../../core/activities/penFight/match';
import { sfx } from '../../core/audio/sfx';
import { voice } from '../../core/copy/dictionary';
import { useVibe } from '../../core/copy/VibeContext';
import type { Vitals } from '../../core/data/freshness';
import { BENCH_RANKS, PENS, type PenId } from '../../core/data/pens';
import { PAID_WINS_PER_DAY, PEN_FIGHT_ID, finishMatch, ownsPen, paidRunsLeft, penInHand } from '../../core/data/progressRules';
import type { PlayerProgress, PressDay } from '../../core/data/types';
import { FreshnessChip } from '../FreshnessChip';
import { CoinIcon } from '../ProgressCard';
import { Sheet } from '../Sheet';
import { PenArt } from './PenArt';
import { RankBar } from './RankBar';

interface PenLobbyProps {
  progress: PlayerProgress;
  day: PressDay;
  vitals: Vitals;
  /** Takes a pen in hand, and buys it if need be */
  onPen: (id: PenId) => void;
  onStart: (setup: Omit<MatchSetup, 'seed'>) => void;
  onClose: () => void;
}

type Choice = TierId | 'duo';
/** Stays for the visit, so "one more" is two taps away */
let lastChoice: Choice = 'fresher';

const STATS = ['weight', 'spin', 'grip'] as const;

export const PenLobby: React.FC<PenLobbyProps> = ({ progress, day, vitals, onPen, onStart, onClose }) => {
  const { vibe, copy } = useVibe();
  const text = copy.penFight;
  const [choice, choose] = useState<Choice>(lastChoice);
  const inHand = penInHand(progress);
  const payable = paidRunsLeft(progress, day, PEN_FIGHT_ID, { coins: 1, paidPerDay: PAID_WINS_PER_DAY }) > 0;
  /** What a win pays right now, straight from the rules */
  const payOf = (tier: TierId) => finishMatch(progress, day, { mode: 'solo', tier, won: true, score: [2, 1], edgeSaves: 0 }).payout.coins;
  const start = () => {
    lastChoice = choice;
    sfx.unlock();
    onStart(choice === 'duo' ? { mode: 'duo', tier: 'fresher', pen: inHand } : { mode: 'solo', tier: choice, pen: inHand });
  };
  const options: Array<{ id: Choice; name: string; pitch: string; coins: number }> = [
    ...BOT_TIERS.map((t) => ({ id: t.id, name: voice(t.name, vibe), pitch: voice(t.pitch, vibe), coins: payable ? payOf(t.id) : 0 })),
    { id: 'duo', name: text.duo.name, pitch: text.duo.pitch, coins: 0 },
  ];
  return (
    <Sheet
      title={text.title}
      intro={text.intro}
      closeLabel={text.close}
      onClose={onClose}
      aside={
        <span className="flex items-center gap-2.5">
          <FreshnessChip vitals={vitals} always />
          <span className="text-canary font-display inline-flex items-center gap-1.5 text-[19px] font-bold" aria-label={`${progress.coins} ${copy.progress.coins}`}>
            <CoinIcon size={17} />
            {progress.coins}
          </span>
        </span>
      }
      footer={
        <div className="border-slate-line border-t px-4 py-3">
          <button type="button" onClick={start} className="action-button w-full text-[16px]">
            {text.start}
          </button>
        </div>
      }
    >
      <RankBar xp={progress.bench.xp} className="bg-slate-deep/60 rounded-[11px] px-3.5 py-2.5" />

      <h3 className="mt-3.5 mb-1.5 px-1 text-[14px] font-bold">{text.rival}</h3>
      <div role="radiogroup" aria-label={text.rival} className="flex flex-col gap-1.5">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={choice === o.id}
            onClick={() => choose(o.id)}
            className={`flex min-h-[52px] items-center gap-3 rounded-[11px] border-2 px-3 py-1.5 text-left ${choice === o.id ? 'border-canary bg-slate-line/70' : 'bg-slate-deep/60 hover:bg-slate-line/50 border-transparent'}`}
          >
            <span className="min-w-0 flex-1">
              <span className="font-display block text-[16px] leading-tight font-bold">{o.name}</span>
              <span className="text-steel-dim block text-[12px] leading-snug">{o.pitch}</span>
            </span>
            {o.coins > 0 && (
              <span className="text-canary inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold" aria-label={text.pays(o.coins)}>
                <CoinIcon size={12} />
                {o.coins}
              </span>
            )}
          </button>
        ))}
      </div>
      {!payable && <p className="text-steel-dim mt-1.5 px-1 text-[12px]">{text.noCoins}</p>}

      <h3 className="mt-3.5 mb-1.5 px-1 text-[14px] font-bold">{text.pens}</h3>
      <ul className="grid grid-cols-2 gap-1.5">
        {PENS.map((pen) => {
          const mine = ownsPen(progress, pen.id);
          const held = inHand === pen.id;
          const missing = mine ? 0 : pen.price - progress.coins;
          return (
            <li key={pen.id} className={`flex flex-col rounded-[11px] border-2 p-2.5 ${held ? 'border-canary bg-slate-line/70' : 'bg-slate-deep/60 border-transparent'}`}>
              <PenArt pen={pen} className={`w-full ${mine ? '' : 'opacity-60'}`} />
              <p className="font-display mt-1 text-[14px] leading-tight font-bold">{voice(pen.name, vibe)}</p>
              <p className="text-steel-dim mt-0.5 mb-2 text-[12px] leading-snug">{voice(pen.feel, vibe)}</p>
              <dl className="mt-auto mb-2 flex flex-col gap-1">
                {STATS.map((s) => (
                  <div key={s} className="flex items-center gap-2 text-[11px]">
                    <dt className="text-steel-dim w-[42px]">{text.stats[s]}</dt>
                    <dd className="flex flex-1 gap-0.5" aria-label={`${pen.stats[s]} / 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={`h-1.5 flex-1 rounded-sm ${n <= pen.stats[s] ? 'bg-steel' : 'bg-slate-line'}`} />
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
              <button
                type="button"
                disabled={held || missing > 0}
                onClick={() => onPen(pen.id)}
                className={`min-h-[40px] rounded-[9px] px-2 text-[13px] font-semibold transition enabled:active:scale-95 ${held ? 'text-canary' : mine ? 'bg-slate-line hover:bg-slate-line/70' : 'bg-crimson enabled:hover:bg-crimson-bright disabled:bg-slate-line disabled:text-steel-dim text-white'}`}
              >
                {held ? text.inHand : mine ? text.take : missing > 0 ? text.short(missing) : text.buy(pen.price)}
              </button>
              {!mine && <p className="text-steel-dim mt-1 text-center text-[11px] leading-tight">{text.orRank(voice(BENCH_RANKS[pen.rank].title, vibe))}</p>}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
};
