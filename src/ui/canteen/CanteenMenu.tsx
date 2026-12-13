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
import { Sheet } from '../Sheet';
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
const FOOTER_BUTTON = 'min-h-[44px] flex-1 rounded-[10px] border border-white/25 px-3 text-[13px] leading-tight font-semibold hover:bg-white/10';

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
      <li key={s.id} className="bg-slate-deep/60 flex items-center gap-3 rounded-[11px] py-1 pr-1 pl-2.5">
        <SnackIcon id={s.id} size={30} />
        <div className="min-w-0 flex-1">
          {/* Name and effect share a line where there is room, so the menu stays short */}
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h4 className="font-display text-[16px] leading-tight font-bold">{s.name}</h4>
            <p className="text-steel-dim text-[12px] leading-tight">{effects.join(', ')}</p>
            {active.some((p) => p.id === s.id) && <span className="text-canary text-[12px] leading-tight font-semibold">{text.active}</span>}
          </div>
          <p className="text-[13px] leading-tight">{voice(s.perk, vibe)}</p>
        </div>
        <button
          type="button"
          disabled={missing > 0 || handoff !== null}
          onClick={() => order(s)}
          aria-label={`${s.name}, ${text.price(s.price)}`}
          className="bg-crimson enabled:hover:bg-crimson-bright disabled:bg-slate-line disabled:text-steel-dim min-h-[44px] w-[92px] shrink-0 rounded-[10px] px-1.5 text-[13px] leading-tight font-semibold text-white transition enabled:active:scale-95"
        >
          {missing > 0 ? text.short(missing) : text.price(s.price)}
        </button>
      </li>
    );
  };

  const lines = text.handoff.lines;
  return (
    <>
    <Sheet
      title={text.title}
      intro={copy.npcs['npc-anna'].quote}
      closeLabel={text.close}
      onClose={onClose}
      aside={
        <span className="text-canary font-display inline-flex items-center gap-1.5 text-[19px] font-bold" aria-label={`${progress.coins} ${copy.progress.coins}`}>
          <CoinIcon size={17} />
          {progress.coins}
        </span>
      }
      footer={
        <div className="border-slate-line border-t px-4 py-3">
          <p className="text-steel-dim text-[12px]">{text.earnTitle}</p>
          <div className="mt-1.5 flex gap-2">
            {!briefingDoneOn(progress, day) && (
              <button type="button" onClick={onReadPaper} className={FOOTER_BUTTON}>
                {text.earnPaper(BRIEFING_COINS)}
              </button>
            )}
            <button type="button" onClick={onSeeBoard} className={FOOTER_BUTTON}>
              {text.earnBoard}
            </button>
          </div>
        </div>
      }
    >
      {[
        [text.snacks, SNACKS.filter((s) => !isJuice(s))] as const,
        [text.juices, SNACKS.filter(isJuice)] as const,
      ].map(([heading, list], i) => (
        <section key={heading}>
          <div className={`mb-1 flex items-center justify-between gap-3 px-1 ${i ? 'mt-3' : ''}`}>
            <h3 className="text-[13px] font-bold">{heading}</h3>
            {i === 1 && <FreshnessChip vitals={vitals} always />}
          </div>
          <ul className="flex flex-col gap-1">{list.map(line)}</ul>
        </section>
      ))}
    </Sheet>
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
