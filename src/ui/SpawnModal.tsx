import React, { useState } from 'react';

export interface PlayerProfile {
  name: string;
  dept: string;
  color: string;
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
    return { name: 'Explorer', dept: 'CSE', color: '#2d6a9f' };
  }
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (parsed.name && parsed.dept && parsed.color) {
        return { name: parsed.name, dept: parsed.dept, color: parsed.color };
      }
    }
  } catch {
    // ignore malformed storage
  }
  return { name: '', dept: 'CSE', color: '#2d6a9f' };
}

export function saveProfile(profile: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

interface SpawnModalProps {
  open: boolean;
  initialProfile: PlayerProfile;
  seasonBadge?: string;
  onSpawn: (profile: PlayerProfile) => void;
}

export const SpawnModal: React.FC<SpawnModalProps> = ({
  open,
  initialProfile,
  seasonBadge,
  onSpawn,
}) => {
  const [name, setName] = useState(initialProfile.name);
  const [selectedDept, setSelectedDept] = useState(
    DEPT_OPTIONS.find((d) => d.dept === initialProfile.dept) ?? DEPT_OPTIONS[0]
  );

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalProfile: PlayerProfile = {
      name: name.trim() || 'Campus Explorer',
      dept: selectedDept.dept,
      color: selectedDept.color,
    };
    saveProfile(finalProfile);
    onSpawn(finalProfile);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1f1c18]/22 p-4 backdrop-blur-[3px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-3xl border border-white/65 bg-[#fcf9f3]/94 p-6 text-[#1f1c18] shadow-2xl backdrop-blur-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <span className="rounded-full bg-[#a62632]/12 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#a62632] uppercase">
            {seasonBadge || 'MVIT Pondicherry'}
          </span>
          <span className="text-[11px] font-medium text-[#756c62]">Campus Core V1</span>
        </div>

        <h1 className="font-display text-2xl font-bold tracking-tight text-[#1f1c18]">
          Walk the Courtyard
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#6b6258]">
          Pick your student badge and step into Manakula Vinayagar Institute of Technology.
        </p>

        <div className="mt-4">
          <label
            htmlFor="player-name"
            className="mb-1.5 block text-[11px] font-semibold tracking-wide text-[#5e554c] uppercase"
          >
            Your Name
          </label>
          <input
            id="player-name"
            name="playerName"
            type="text"
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Anirudh"
            autoFocus
            className="w-full rounded-xl border border-[#dfd5c5] bg-white/90 px-3.5 py-2.5 text-sm text-[#1f1c18] outline-none transition focus:border-[#a62632] focus:ring-2 focus:ring-[#a62632]/15"
          />
        </div>

        <div className="mt-4">
          <span className="mb-1.5 block text-[11px] font-semibold tracking-wide text-[#5e554c] uppercase">
            Department Badge
          </span>
          <div className="flex flex-wrap gap-1.5">
            {DEPT_OPTIONS.map((opt) => {
              const active = opt.dept === selectedDept.dept;
              return (
                <button
                  key={opt.dept}
                  type="button"
                  onClick={() => setSelectedDept(opt)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#1f1c18] bg-[#1f1c18] text-[#fcf9f3] shadow-sm'
                      : 'border-[#e3d9ca] bg-white/80 text-[#453e37] hover:border-[#c9bda9]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: opt.color }}
                  />
                  {opt.dept}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          className="mt-6 w-full rounded-2xl bg-[#a62632] px-4 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#8f1f2a] active:scale-[0.99]"
        >
          Spawn in Courtyard
        </button>
      </form>
    </div>
  );
};
