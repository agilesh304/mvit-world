import React, { useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import type { PlayerProgress, PressDay } from '../core/data/types';
import type { Vitals } from '../core/data/freshness';
import { ProgressCard } from './ProgressCard';
import { AVATAR_STYLES, isAvatarStyle, type AvatarStyle } from '../core/characters/avatarMesh';
import { conductTier } from '../core/data/conduct';
import { ConductMeter, LanyardIcon } from './conduct/IdChip';
import { Wardrobe } from './Wardrobe';
import type { WearId } from '../core/data/wardrobe';

export interface PlayerProfile {
  name: string;
  dept: string;
  color: string;
  /** hair and cut of the avatar, and how Local mode talks to the player */
  style: AvatarStyle;
}

export const DEPT_OPTIONS: Array<{ dept: string; color: string }> = [
  { dept: 'CSE', color: '#2d6a9f' },
  { dept: 'IT', color: '#3f8f7b' },
  { dept: 'AI&DS', color: '#a62632' },
  { dept: 'ECE', color: '#d47f2a' },
  { dept: 'EEE', color: '#4e8a48' },
  { dept: 'MECH', color: '#56647a' },
  { dept: 'Visitor', color: '#8a5a8c' },
];

const PROFILE_STORAGE_KEY = 'mvit_world_profile';

export function loadSavedProfile(): PlayerProfile {
  if (typeof window === 'undefined') {
    return { name: 'Explorer', dept: 'CSE', color: '#2d6a9f', style: 'boy' };
  }
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (parsed.name && parsed.dept && parsed.color) {
        return { name: parsed.name, dept: parsed.dept, color: parsed.color, style: isAvatarStyle(parsed.style) ? parsed.style : 'boy' };
      }
    }
  } catch {
    // ignore malformed storage
  }
  return { name: '', dept: 'CSE', color: '#2d6a9f', style: 'boy' };
}

export function saveProfile(profile: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

interface SpawnModalProps {
  open: boolean;
  initialProfile: PlayerProfile;
  seasonBadge?: string;
  /** Reopened from the HUD: the same card doubles as the profile and shows progress */
  returning: boolean;
  progress: PlayerProgress;
  day: PressDay;
  vitals: Vitals;
  /** the college ID, worn or not, and the switch for it (profile card only) */
  idWorn: boolean;
  onToggleId: () => void;
  /** the wardrobe (profile card only) */
  onBuyWear: (id: WearId) => void;
  onToggleWear: (id: WearId) => void;
  onSpawn: (profile: PlayerProfile) => void;
}

export const SpawnModal: React.FC<SpawnModalProps> = ({
  open,
  initialProfile,
  seasonBadge,
  returning,
  progress,
  day,
  vitals,
  idWorn,
  onToggleId,
  onBuyWear,
  onToggleWear,
  onSpawn,
}) => {
  const copy = useCopy();
  const [name, setName] = useState(initialProfile.name);
  const [selectedDept, setSelectedDept] = useState(
    DEPT_OPTIONS.find((d) => d.dept === initialProfile.dept) ?? DEPT_OPTIONS[0]
  );
  const [style, setStyle] = useState<AvatarStyle>(initialProfile.style);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalProfile: PlayerProfile = {
      name: name.trim() || copy.arrival.fallbackName,
      dept: selectedDept.dept,
      color: selectedDept.color,
      style,
    };
    saveProfile(finalProfile);
    onSpawn(finalProfile);
  };

  return (
    // The campus stays visible behind the card: a left-hand panel on desktop, a bottom sheet on phones
    <div className="fixed inset-0 z-40 flex items-end bg-linear-to-t from-[#12171a]/55 to-transparent sm:items-center sm:bg-linear-to-r sm:from-[#12171a]/60 sm:via-[#12171a]/15 sm:p-10 lg:p-16">
      <form
        onSubmit={handleSubmit}
        className="panel max-h-full w-full overflow-y-auto rounded-b-none px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:w-[400px] sm:rounded-b-[14px] sm:p-7"
      >
        <h1 className="text-[30px] leading-[1.05] font-extrabold tracking-[-0.015em] text-balance sm:text-[38px]">{returning ? copy.progress.title : copy.arrival.title}</h1>
        {returning ? (
          <>
            <ProgressCard progress={progress} day={day} vitals={vitals} />
            <section className="bg-slate-deep/60 border-slate-line mt-2 rounded-[11px] border px-3.5 py-3">
              <ConductMeter score={progress.conduct.score} tier={conductTier(progress.conduct.score)} meterName={copy.conduct.meter(style)} />
              <button
                type="button"
                onClick={onToggleId}
                aria-pressed={idWorn}
                title={copy.conduct.idHint}
                className="border-slate-line hover:bg-slate-line mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[9px] border text-[13px] font-semibold"
              >
                <LanyardIcon on={idWorn} />
                {idWorn ? copy.conduct.removeId : copy.conduct.wearId}
              </button>
            </section>
            <Wardrobe progress={progress} style={style} onBuy={onBuyWear} onToggle={onToggleWear} />
          </>
        ) : (
          <p className="text-steel-dim mt-2 text-[14px] leading-relaxed">
            {seasonBadge ? `${seasonBadge}. ` : ''}
            {copy.arrival.intro}
          </p>
        )}

        <label htmlFor="player-name" className="mt-5 mb-1.5 block text-[13px] font-semibold">
          {copy.arrival.name}
        </label>
        <input
          id="player-name"
          name="playerName"
          type="text"
          maxLength={24}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Anirudh"
          autoComplete="given-name"
          className="border-slate-line bg-slate-deep placeholder:text-steel-dim/60 focus:border-canary h-[46px] w-full rounded-[11px] border px-3.5 text-[16px] outline-none"
        />

        <fieldset className="mt-4">
          <legend className="mb-1.5 text-[13px] font-semibold">{copy.arrival.dept}</legend>
          <div className="flex flex-wrap gap-1.5">
            {DEPT_OPTIONS.map((opt) => {
              const active = opt.dept === selectedDept.dept;
              return (
                <button
                  key={opt.dept}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedDept(opt)}
                  className={`flex min-h-[40px] items-center gap-2 rounded-[9px] border px-3 text-[13px] font-semibold transition ${
                    active ? 'border-canary bg-slate-line' : 'border-slate-line bg-slate-deep/60 hover:bg-slate-line'
                  }`}
                >
                  <span className="h-3 w-3 rounded-[3px]" style={{ backgroundColor: opt.color }} />
                  {opt.dept}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="mb-1.5 text-[13px] font-semibold">{copy.arrival.style}</legend>
          <div className="grid grid-cols-3 gap-1.5">
            {AVATAR_STYLES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === style}
                onClick={() => setStyle(s)}
                className={`min-h-[40px] rounded-[9px] border text-[13px] font-semibold transition ${
                  s === style ? 'border-canary bg-slate-line' : 'border-slate-line bg-slate-deep/60 hover:bg-slate-line'
                }`}
              >
                {copy.arrival.styles[s]}
              </button>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="action-button sticky bottom-0 mt-6 w-full shrink-0 text-[16px]">
          {returning ? copy.arrival.back : copy.arrival.enter}
        </button>
      </form>
    </div>
  );
};
