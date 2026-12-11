import React from 'react';
import type { ActivePerk } from '../../core/canteen/perks';
import { snackById } from '../../core/canteen/snacks';
import { SnackIcon } from './SnackIcon';

/** Snacks at work: icon, seconds left, and a bar that runs out */
export const PerkChips: React.FC<{ perks: ActivePerk[] }> = ({ perks }) =>
  perks.length === 0 ? null : (
    <ul className="flex max-w-[190px] flex-wrap gap-1.5 [@media(max-height:480px)]:max-w-none">
      {perks.map((p) => (
        <li key={p.id} title={snackById(p.id)?.name} className="panel relative flex items-center gap-1 overflow-hidden rounded-full py-1 pr-2.5 pl-1.5">
          <SnackIcon id={p.id} size={20} />
          <span className="min-w-[2ch] text-right text-[13px] font-semibold tabular-nums">{Math.ceil(p.left)}</span>
          <span className="bg-canary absolute bottom-0 left-0 h-[3px]" style={{ width: `${(p.left / p.total) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
