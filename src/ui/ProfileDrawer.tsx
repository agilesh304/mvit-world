import React, { useEffect, useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import type { CampusNPC } from '../core/npcs/mockRoster';

interface ProfileDrawerProps {
  npc: CampusNPC | null;
  /** the player's Campus Conduct is low: students tease instead of their usual line */
  teasing?: boolean;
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

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({ npc, teasing = false, onClose }) => {
  const copy = useCopy();
  const [wavedIds, setWavedIds] = useState<Set<string>>(loadWavedIds);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!npc) return null;

  const { bio } = copy.npcs[npc.id];
  // Each student keeps to one tease, so it reads like them and not like a slot machine
  const tease = copy.guards.tease[[...npc.id].reduce((n, c) => n + c.charCodeAt(0), 0) % copy.guards.tease.length];
  const quote = teasing ? tease : copy.npcs[npc.id].quote;
  const firstName = npc.name.split(' ')[0];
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
        className="pointer-events-auto fixed inset-0 z-40 bg-[#12171a]/40 sm:hidden"
        aria-hidden="true"
      />
      <section
        data-ui-control="true"
        aria-label={`${npc.name}, student profile`}
        className="panel pointer-events-auto fixed inset-x-0 bottom-0 z-50 max-h-[62dvh] overflow-y-auto rounded-b-none px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-auto sm:top-20 sm:left-4 sm:z-30 sm:max-h-[calc(100dvh-7rem)] sm:w-[320px] sm:rounded-b-[14px] sm:pb-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {/* Student badge in their shirt colour */}
            <div
              className="font-display grid h-14 w-11 shrink-0 place-items-center rounded-[9px] text-[17px] font-bold text-white"
              style={{ backgroundColor: npc.look.shirt, boxShadow: 'inset 0 5px 0 rgb(255 255 255 / 0.28)' }}
            >
              {npc.name
                .split(' ')
                .map((w) => w[0])
                .slice(0, 2)
                .join('')}
            </div>
            <div>
              <h2 className="text-[19px] leading-tight font-bold">{npc.name}</h2>
              <p className="text-steel-dim mt-0.5 text-[13px]">
                {npc.dept}, {npc.year}
              </p>
              {npc.club && <p className="text-[13px] font-medium">{npc.club}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.person.close}
            className="hover:bg-slate-line -mt-1 -mr-1 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-lg"
          >
            ✕
          </button>
        </div>

        <blockquote className="font-display mt-4 text-[17px] leading-snug font-medium">“{quote}”</blockquote>
        <p className="text-steel-dim mt-3 text-[14px] leading-relaxed">{bio}</p>

        <button type="button" disabled={hasWaved} onClick={handleWave} className="action-button mt-5 w-full text-[15px]">
          {hasWaved ? copy.person.waved(firstName) : copy.person.wave}
        </button>
      </section>
    </>
  );
};
