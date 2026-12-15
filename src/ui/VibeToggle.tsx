import React from 'react';
import type { Vibe } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';

const MODES: Vibe[] = ['general', 'local'];

/** One switch for the voice of the whole app: the title screen, the settings and the windows. `full` spells out that Local is Tanglish */
export const VibeToggle: React.FC<{ className?: string; full?: boolean }> = ({ className = '', full = false }) => {
  const { vibe, copy, setVibe } = useVibe();
  return (
    <div role="group" aria-label={copy.vibe.group} data-ui-control="true" className={`panel pointer-events-auto flex rounded-full p-[3px] ${className}`}>
      {MODES.map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={vibe === mode}
          onClick={(e) => {
            e.currentTarget.blur(); // or Space would press it again instead of jumping
            setVibe(mode);
          }}
          className={`min-h-[34px] rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
            vibe === mode ? 'bg-canary text-[#231d05]' : 'text-steel-dim hover:text-steel'
          }`}
        >
          {full && mode === 'local' ? copy.vibe.localFull : copy.vibe[mode]}
        </button>
      ))}
    </div>
  );
};
