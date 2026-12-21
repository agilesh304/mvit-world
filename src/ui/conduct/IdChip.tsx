import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import type { ConductTier } from '../../core/data/conduct';

const TIER_COLOUR: Record<ConductTier, string> = { high: '#8fd46a', mid: '#f0c51c', low: '#ff6a55' };

/** The lanyard as an icon: the cord and the card, filled when worn */
export const LanyardIcon: React.FC<{ on: boolean; size?: number }> = ({ on, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
    <path d="M5 2l4 8M15 2l-4 8" stroke={on ? '#d9343f' : '#7d8a91'} strokeWidth="1.8" strokeLinecap="round" fill="none" />
    <rect x="6" y="9.5" width="8" height="9" rx="1.4" fill={on ? '#f5f4ef' : 'none'} stroke={on ? '#f5f4ef' : '#7d8a91'} strokeWidth="1.4" strokeDasharray={on ? undefined : '2 1.6'} />
    {on && <rect x="6" y="9.5" width="8" height="2.4" rx="1" fill="#2d6a9f" />}
  </svg>
);

/**
 * HUD chip: is the ID on, and a dot in the colour of the conduct tier. A tap clips it on or unhooks it (real students unhook it right
 * after the gate; doing so is how you invite the guards' radar)
 */
export const IdChip: React.FC<{ worn: boolean; score: number; tier: ConductTier; onToggle: () => void }> = ({ worn, score, tier, onToggle }) => {
  const copy = useCopy();
  const label = `${worn ? copy.conduct.removeId : copy.conduct.wearId}. ${copy.conduct.tiers[tier]}, ${score}/100`;
  return (
    <button
      type="button"
      data-ui-control="true"
      onClick={(e) => {
        e.currentTarget.blur(); // Space must jump, not press it again
        onToggle();
      }}
      aria-pressed={worn}
      aria-label={label}
      title={label}
      className="hud-id-chip panel pointer-events-auto inline-flex min-h-[32px] items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1.5 text-[13px] font-semibold"
    >
      <LanyardIcon on={worn} />
      <span>{worn ? copy.conduct.idOn : copy.conduct.idOff}</span>
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: TIER_COLOUR[tier] }} />
      <span className="tabular-nums">{score}</span>
    </button>
  );
};

/** The meter on the profile card: name (Local names it after the style), tier, bar and a hint */
export const ConductMeter: React.FC<{ score: number; tier: ConductTier; meterName: string }> = ({ score, tier, meterName }) => {
  const copy = useCopy().conduct;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <p className="text-steel-dim text-[12px]">{meterName}</p>
        <p className="font-display text-[15px] font-bold">
          <span style={{ color: TIER_COLOUR[tier] }}>{copy.tiers[tier]}</span> <span className="tabular-nums">{score}/100</span>
        </p>
      </div>
      <div className="bg-slate-line relative h-2 overflow-hidden rounded-full" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label={meterName}>
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${score}%`, backgroundColor: TIER_COLOUR[tier] }} />
        {/* where the tiers change */}
        <span className="absolute inset-y-0 left-[40%] w-px bg-black/40" />
        <span className="absolute inset-y-0 left-[85%] w-px bg-black/40" />
      </div>
      <p className="text-steel-dim mt-1.5 text-[12px] leading-snug">{copy.tierHint[tier]}</p>
    </div>
  );
};
