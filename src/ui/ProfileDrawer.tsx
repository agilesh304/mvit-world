import React, { useEffect, useState } from 'react';
import type { CampusNPC } from '../core/npcs/mockRoster';

interface ProfileDrawerProps {
  npc: CampusNPC | null;
  onClose: () => void;
}

const WAVE_STORAGE_KEY = 'mvit_world_npc_waves';

function loadWaves(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(WAVE_STORAGE_KEY) || '{}') as Record<
      string,
      number
    >;
  } catch {
    return {};
  }
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({ npc, onClose }) => {
  const [waves, setWaves] = useState<Record<string, number>>(loadWaves);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!npc) return null;

  const waveCount = waves[npc.id] ?? 0;

  const handleWave = () => {
    const next = { ...waves, [npc.id]: waveCount + 1 };
    setWaves(next);
    window.localStorage.setItem(WAVE_STORAGE_KEY, JSON.stringify(next));
  };

  return (
    <div className="pointer-events-auto fixed top-16 right-3 z-30 w-[calc(100%-1.5rem)] max-w-xs rounded-3xl border border-white/65 bg-[#fcf9f3]/94 p-5 text-[#1f1c18] shadow-2xl backdrop-blur-xl sm:right-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-sm"
            style={{ backgroundColor: npc.shirtColor }}
          >
            {npc.name
              .split(' ')
              .map((w) => w[0])
              .slice(0, 2)
              .join('')}
          </div>
          <div>
            <h2 className="font-display text-base font-bold leading-tight">{npc.name}</h2>
            <p className="mt-0.5 text-xs font-medium text-[#6f665c]">
              {npc.dept} · {npc.year}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close student profile"
          className="rounded-full px-2 py-1 text-xs font-semibold text-[#756c62] transition hover:bg-[#ebe2d4] hover:text-[#1f1c18]"
        >
          ✕
        </button>
      </div>

      {npc.club && (
        <div className="mt-3 inline-flex items-center rounded-full bg-[#efe7da] px-2.5 py-1 text-[11px] font-semibold text-[#5b4d3f]">
          {npc.club}
        </div>
      )}

      <p className="mt-3 text-xs leading-relaxed text-[#433c35]">{npc.bio}</p>

      <blockquote className="mt-3 rounded-2xl border-l-2 border-[#a62632] bg-[#f4ecdf] px-3 py-2.5 text-xs italic text-[#3a332d]">
        “{npc.quote}”
      </blockquote>

      <div className="mt-4 flex items-center justify-between">
        <button
          type="button"
          onClick={handleWave}
          className="rounded-xl bg-[#1f1c18] px-3.5 py-2 text-xs font-semibold text-[#fcf9f3] transition hover:bg-[#342f29] active:scale-95"
        >
          Wave Hi {waveCount > 0 ? `(${waveCount})` : ''}
        </button>
        <span className="text-[11px] text-[#83796e]">Campus Roster · Local</span>
      </div>
    </div>
  );
};
