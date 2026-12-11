import React, { useEffect, useState } from 'react';
import type { CampusNPC } from '../core/npcs/mockRoster';

interface ProfileDrawerProps {
  npc: CampusNPC | null;
  onClose: () => void;
}

const WAVE_STORAGE_KEY = 'mvit_world_npc_waved_ids';

function loadWavedIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const parsed = JSON.parse(window.localStorage.getItem(WAVE_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({ npc, onClose }) => {
  const [wavedIds, setWavedIds] = useState<Set<string>>(loadWavedIds);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!npc) return null;

  const hasWaved = wavedIds.has(npc.id);

  const handleWave = () => {
    if (hasWaved) return;
    const next = new Set(wavedIds);
    next.add(npc.id);
    setWavedIds(next);
    window.localStorage.setItem(WAVE_STORAGE_KEY, JSON.stringify(Array.from(next)));
  };

  return (
    <>
      {/* Mobile tap-outside backdrop */}
      <div
        data-ui-control="true"
        onClick={onClose}
        className="pointer-events-auto fixed inset-0 z-40 bg-black/30 sm:hidden"
        aria-hidden="true"
      />
      <div
        data-ui-control="true"
        className="pointer-events-auto fixed inset-x-3 bottom-4 z-50 max-h-[58vh] overflow-y-auto rounded-2xl border border-white/65 bg-[#fcf9f3]/95 p-4 text-[#1f1c18] shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:top-16 sm:right-4 sm:bottom-auto sm:z-30 sm:max-h-none sm:w-full sm:max-w-xs sm:rounded-3xl sm:p-5"
      >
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
            disabled={hasWaved}
            onClick={handleWave}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              hasWaved
                ? 'cursor-default bg-[#4c7e38] text-white'
                : 'bg-[#1f1c18] text-[#fcf9f3] hover:bg-[#342f29] active:scale-95'
            }`}
          >
            {hasWaved ? 'Waved ✓' : 'Wave Hi'}
          </button>
          <span className="text-[11px] text-[#83796e]">Campus Roster · Local</span>
        </div>
      </div>
    </>
  );
};
