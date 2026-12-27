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
  /** opens the look editor (profile card only); null while the player sits or rides */
  onLook: (() => void) | null;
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
  onLook,
  onSpawn,
}) => {
  const copy = useCopy();
  const [name, setName] = useState(initialProfile.name);
  const [selectedDept, setSelectedDept] = useState(
    DEPT_OPTIONS.find((d) => d.dept === initialProfile.dept) ?? DEPT_OPTIONS[0]
  );
  const [style, setStyle] = useState<AvatarStyle>(initialProfile.style);

  if (!open) return null;

  const keep = () => {
    const finalProfile: PlayerProfile = {
      name: name.trim() || copy.arrival.fallbackName,
      dept: selectedDept.dept,
      color: selectedDept.color,
      style,
    };
    saveProfile(finalProfile);
    onSpawn(finalProfile);
  };
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    keep();
  };

  const profileFields = (
    <>
      <label htmlFor="player-name" className="spawn-label mt-4 mb-1.5 block text-[13px] font-semibold">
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
    </>
  );

  return (
    // The campus stays visible behind the card: a left-hand panel on desktop, a bottom sheet on phones. Three parts that never overlap: the
    // title (and ✕ on the profile card) stays put, the body scrolls between, and the button sits on a slim footer of its own under it. On a
    // phone on its side the profile card goes wide, in two columns: progress and today's tasks left, conduct, the ID and the wardrobe right
    <div className={`spawn-wrap fixed inset-0 z-40 flex items-end bg-linear-to-t from-[#12171a]/55 to-transparent sm:items-center sm:bg-linear-to-r sm:from-[#12171a]/60 sm:via-[#12171a]/15 sm:p-10 lg:p-16${returning ? ' is-profile' : ''}`}>
      <form onSubmit={handleSubmit} className="spawn-panel panel w-full rounded-b-none sm:w-[400px] sm:rounded-b-[14px]">
        <header className="spawn-head">
          <h1 className="spawn-title text-[30px] leading-[1.05] font-extrabold tracking-[-0.015em] text-balance sm:text-[38px]">{returning ? copy.progress.title : copy.arrival.title}</h1>
          {returning && (
            <button type="submit" aria-label={copy.arrival.back} title={copy.arrival.back} className="person-close spawn-close hover:bg-slate-line">
              ✕
            </button>
          )}
        </header>
        <div className="spawn-body">
          {returning ? (
            <div className="spawn-cols">
              <div className="spawn-col">
                <button
                  type="button"
                  className="look-open"
                  disabled={!onLook}
                  onClick={() => {
                    keep(); // the body picked on this card is the one that is dressed
                    onLook?.();
                  }}
                >
                  <span className="look-open-art" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>
                    <b>{copy.look.open}</b>
                    <small>{!onLook ? copy.look.standFirst : style === 'boy' ? copy.look.note : copy.figure.note}</small>
                  </span>
                </button>
                <ProgressCard progress={progress} day={day} vitals={vitals} />
                {profileFields}
              </div>
              <div className="spawn-col">
                <section className="spawn-conduct bg-slate-deep/60 border-slate-line mt-2 rounded-[11px] border px-3.5 py-3">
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
                <Wardrobe progress={progress} onBuy={onBuyWear} onToggle={onToggleWear} />
              </div>
            </div>
          ) : (
            <>
              <p className="text-steel-dim mt-2 text-[14px] leading-relaxed">
                {seasonBadge ? `${seasonBadge}. ` : ''}
                {copy.arrival.intro}
              </p>
              {profileFields}
            </>
          )}
        </div>
        <footer className="spawn-foot">
          <button type="submit" className="action-button w-full text-[16px]">
            {returning ? copy.arrival.back : copy.arrival.enter}
          </button>
        </footer>
      </form>
    </div>
  );
};
