import React from 'react';
import { heroEnabled } from '../core/characters/heroRig';
import type { AvatarStyle } from '../core/characters/avatarMesh';
import { useCopy } from '../core/copy/VibeContext';
import type { PlayerProgress } from '../core/data/types';
import { WEARABLES, ownsWear, wearing, type WearId } from '../core/data/wardrobe';
import { CoinIcon } from './ProgressCard';

/** The hero's wardrobe on the profile card: buy with Canteen Coins, put on and take off; a milestone piece shows how to earn it */
export const Wardrobe: React.FC<{
  progress: PlayerProgress;
  /** the look picked on the card: the wardrobe dresses only the hero */
  style: AvatarStyle;
  onBuy: (id: WearId) => void;
  onToggle: (id: WearId) => void;
}> = ({ progress, style, onBuy, onToggle }) => {
  const copy = useCopy();
  const text = copy.progress.wardrobe;
  const fits = style === 'boy' && heroEnabled();
  return (
    <section aria-label={text.title} className="bg-slate-deep/60 border-slate-line mt-2 rounded-[11px] border px-3.5 py-3">
      <h3 className="text-steel-dim mb-1.5 text-[12px] font-semibold tracking-[0.04em] uppercase">{text.title}</h3>
      {!fits && <p className="text-steel-dim mb-2 text-[12px] leading-snug">{text.heroOnly(copy.arrival.styles.boy)}</p>}
      <ul className="flex flex-col gap-2">
        {WEARABLES.map((w) => {
          const item = text.items[w.id];
          const owned = ownsWear(progress, w.id);
          const on = wearing(progress, w.id);
          const short = w.price !== undefined && progress.coins < w.price;
          return (
            <li key={w.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[14px] leading-tight font-semibold">{item.name}</p>
                <p className="text-steel-dim text-[12px] leading-snug">{item.blurb}</p>
              </div>
              {owned ? (
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggle(w.id)}
                  className={`min-h-[36px] shrink-0 rounded-[9px] border px-3 text-[13px] font-semibold ${on ? 'border-canary bg-slate-line' : 'border-slate-line hover:bg-slate-line'}`}
                >
                  {on ? text.takeOff : text.wear}
                </button>
              ) : w.price !== undefined ? (
                <button
                  type="button"
                  disabled={short}
                  onClick={() => onBuy(w.id)}
                  className="border-slate-line hover:bg-slate-line inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[9px] border px-3 text-[13px] font-semibold disabled:opacity-45"
                >
                  {text.buy}
                  <CoinIcon size={12} />
                  {w.price}
                </button>
              ) : (
                <span className="text-steel-dim shrink-0 text-[12px] font-semibold">{text.locked}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
