import React from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { STEADY_FROM, type Vitals } from '../core/data/freshness';

/** Small glass that fills and empties. `always` keeps it on screen when there is nothing to worry about */
export const FreshnessChip: React.FC<{ vitals: Vitals; always?: boolean }> = ({ vitals: { freshness, steady }, always = false }) => {
  const copy = useCopy().freshness;
  if (!always && !steady && freshness >= 85) return null;
  const low = !steady && freshness < STEADY_FROM;
  const level = 22 - (freshness / 100) * 15;
  const text = `${copy.label} ${copy.value(freshness)}. ${steady ? copy.steady : low ? copy.tired : ''}`;
  return (
    <span role="img" aria-label={text} title={text} className="panel inline-flex items-center gap-1 rounded-full py-1 pr-2.5 pl-1.5">
      <svg width="20" height="20" viewBox="0 0 28 28" aria-hidden="true">
        <clipPath id="freshness-glass">
          <path d="M8 7h12l-1.6 15a1.5 1.5 0 0 1-1.5 1.3h-5.8A1.5 1.5 0 0 1 9.6 22z" />
        </clipPath>
        <g clipPath="url(#freshness-glass)">
          <rect x="7" y="6" width="14" height="18" fill="#46525a" />
          <rect x="7" y={level} width="14" height="18" fill={steady ? '#8fd46a' : low ? '#e0764a' : '#f0c51c'} />
        </g>
        <path d="M15 11l3.5-8.5" stroke="#eef1f0" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className="text-[13px] font-semibold tabular-nums">{freshness}</span>
    </span>
  );
};
