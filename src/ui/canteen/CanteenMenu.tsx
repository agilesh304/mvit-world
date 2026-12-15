import React, { useEffect, useRef, useState } from 'react';
import type { ActivePerk } from '../../core/canteen/perks';
import { SNACKS, isJuice, type Snack } from '../../core/canteen/snacks';
import { voice } from '../../core/copy/dictionary';
import { useVibe } from '../../core/copy/VibeContext';
import { BRIEFING_COINS, briefingDoneOn } from '../../core/data/progressRules';
import type { Vitals } from '../../core/data/freshness';
import type { PlayerProgress, PressDay } from '../../core/data/types';
import { FreshnessChip } from '../FreshnessChip';
import { CoinIcon } from '../ProgressCard';
import { Sheet, useNarrow } from '../Sheet';
import { SnackIcon } from './SnackIcon';

interface CanteenMenuProps {
  progress: PlayerProgress;
  day: PressDay;
  active: ActivePerk[];
  vitals: Vitals;
  /** Pays for it; false when the coins do not cover it */
  onOrder: (snack: Snack) => boolean;
  /** The hand-off is over: the window closes and the snack is in the player's hand */
  onTake: (snack: Snack) => void;
  onReadPaper: () => void;
  onSeeBoard: () => void;
  onClose: () => void;
}

const percent = (factor: number) => Math.round((factor - 1) * 100);
/** How long Anna takes to hand it over, then the window closes */
export const HANDOFF_MS = 1150;
/** Anna's lines take turns across visits */
let lineTurn = 0;

export const CanteenMenu: React.FC<CanteenMenuProps> = ({ progress, day, active, vitals, onOrder, onTake, onReadPaper, onSeeBoard, onClose }) => {
  const { vibe, copy } = useVibe();
  const text = copy.canteen;
  /** Paid for and on its way across the counter */
  const [handoff, setHandoff] = useState<{ snack: Snack; line: number } | null>(null);
  const taken = useRef(false);
  const order = (snack: Snack) => {
    if (handoff || !onOrder(snack)) return;
    setHandoff({ snack, line: lineTurn++ });
  };
  const take = useRef(() => {});
  take.current = () => {
    if (!handoff || taken.current) return;
    taken.current = true;
    onTake(handoff.snack);
  };
  useEffect(() => {
    if (!handoff) return;
    const id = window.setTimeout(() => take.current(), HANDOFF_MS);
    return () => window.clearTimeout(id);
  }, [handoff]);

  // 1 to 8 order from the keyboard
  const orderRef = useRef(order);
  orderRef.current = order;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const snack = SNACKS[Number(e.key) - 1];
      if (snack) orderRef.current(snack);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const line = (s: Snack) => {
    const missing = s.price - progress.coins;
    const effects = [s.speed > 1 && text.effect.speed(percent(s.speed)), s.jump > 1 && text.effect.jump(percent(s.jump)), s.freshness && text.effect.fresh(s.freshness), text.effect.time(s.seconds)].filter(Boolean);
    return (
      <li key={s.id} className="tac-item">
        <SnackIcon id={s.id} size={34} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h4 className="tac-item-name">{s.name}</h4>
            {active.some((p) => p.id === s.id) && <span className="text-canary text-[12px] leading-tight font-semibold">{text.active}</span>}
          </div>
          <p className="tac-card-text text-[12px] leading-tight">{effects.join(', ')}</p>
          <p className="text-steel-dim text-[12px] leading-tight">{voice(s.perk, vibe)}</p>
        </div>
        <button
          type="button"
          disabled={missing > 0 || handoff !== null}
          onClick={() => order(s)}
          aria-label={`${s.name}, ${text.price(s.price)}`}
          className="tac-price"
        >
          {missing > 0 ? text.short(missing) : text.price(s.price)}
        </button>
      </li>
    );
  };

  const lines = text.handoff.lines;
  const narrow = useNarrow();
  /** Ways to earn coins: the footer on a larger screen, a tab of its own on a phone */
  const earn = (tab: boolean) => (
    <>
      {!tab && <p className="tac-section mb-1.5">{text.earnTitle}</p>}
      <div className={`flex gap-2 ${tab ? 'flex-col' : ''}`}>
        {!briefingDoneOn(progress, day) && (
          <button type="button" onClick={onReadPaper} className="tac-ghost flex-1">
            {text.earnPaper(BRIEFING_COINS)}
          </button>
        )}
        <button type="button" onClick={onSeeBoard} className="tac-ghost flex-1">
          {text.earnBoard}
        </button>
      </div>
    </>
  );
  return (
    <>
    <Sheet
      title={text.title}
      intro={copy.npcs['npc-anna'].quote}
      closeLabel={text.close}
      tone="gold"
      onClose={onClose}
      aside={
        <span className="tac-balance" aria-label={`${progress.coins} ${copy.progress.coins}`}>
          <CoinIcon size={16} />
          {progress.coins}
        </span>
      }
      footerOnWide
      footer={<div className="tac-foot px-4 py-3">{earn(false)}</div>}
      sections={[
        { id: 'snacks', label: text.snacks, node: <ul className="tac-grid flex flex-col gap-1.5">{SNACKS.filter((s) => !isJuice(s)).map(line)}</ul> },
        {
          id: 'juices',
          label: text.juices,
          tab: text.juicesTab,
          node: (
            <>
              <div className="mb-1.5 flex justify-end">
                <FreshnessChip vitals={vitals} always />
              </div>
              <ul className="tac-grid flex flex-col gap-1.5">{SNACKS.filter(isJuice).map(line)}</ul>
            </>
          ),
        },
        ...(narrow ? [{ id: 'earn', label: text.earnTitle, tab: text.earnTab, node: earn(true) }] : []),
      ]}
    />
    {handoff && (
      // Anna slides it across: the snack drops in with a bounce, her line, and the window closes by itself (a tap takes it at once)
      <div data-ui-control="true" onClick={() => take.current()} className="pointer-events-auto fixed inset-0 z-[60] grid place-items-center bg-[#12171a]/35 px-6">
        <div role="status" className="panel handoff-card flex w-full max-w-[300px] flex-col items-center gap-2 px-5 py-4 text-center">
          <div className="handoff-item">
            <SnackIcon id={handoff.snack.id} size={64} />
          </div>
          <p className="font-display text-[17px] leading-tight font-bold">“{lines[handoff.line % lines.length]}”</p>
          <p className="text-canary text-[13px] font-semibold">{text.handoff.caption(handoff.snack.name)}</p>
        </div>
      </div>
    )}
    </>
  );
};
