import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { Sheet } from '../Sheet';

interface LeagueLobbyProps {
  onEnter: () => void;
  onClose: () => void;
}

/** The Ground League desk and the board card open this: what the ground holds today, and the walk onto it */
export const LeagueLobby: React.FC<LeagueLobbyProps> = ({ onEnter, onClose }) => {
  const copy = useCopy();
  const t = copy.league.lobby;
  return (
    <Sheet
      title={copy.league.name}
      intro={t.intro}
      closeLabel={t.close}
      onClose={onClose}
      footer={
        <div className="flex gap-2 px-4 pt-1 pb-4 sm:px-5">
          <button type="button" onClick={onClose} className="panel panel-button pointer-events-auto justify-center px-5">
            {t.close}
          </button>
          <button type="button" onClick={onEnter} className="action-button flex-1 px-5 text-[16px]">
            {t.enter}
          </button>
        </div>
      }
    >
      <div className="league-card rounded-[11px] px-4 py-3">
        <p className="text-[15px] leading-snug font-semibold">{t.open}</p>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[14px] leading-snug">
          {t.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-3 inline-flex items-center gap-2 rounded-md bg-[#1f5fbf] px-2.5 py-1 text-[13px] font-semibold text-white">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-white" />
          {t.team}
        </p>
      </div>
      <p className="text-steel-dim mt-3 px-1 text-[13px] leading-snug">{t.next}</p>
    </Sheet>
  );
};
