import React from 'react';
import { DISTRICTS, type DistrictZone } from '../core/world/layout';
import type { CampusNPC } from '../core/npcs/mockRoster';
import type { PlayerProfile } from './SpawnModal';

interface CampusHUDProps {
  district: DistrictZone;
  headingDeg: number;
  timeLabel: string;
  lowSpec: boolean;
  isTouchDevice: boolean;
  profile: PlayerProfile;
  nearestNpc: CampusNPC | null;
  onToggleLowSpec: () => void;
  onTeleport: (district: DistrictZone) => void;
  onOpenProfileModal: () => void;
  onInspectNpc: (npc: CampusNPC) => void;
}

const TELEPORT_CHIPS: Array<{ id: DistrictZone['id']; shortLabel: string }> = [
  { id: 'courtyard', shortLabel: 'Courtyard' },
  { id: 'main_block', shortLabel: 'APJ Space' },
  { id: 'auditorium', shortLabel: 'Auditorium' },
  { id: 'open_ground', shortLabel: 'Open Ground' },
  { id: 'entrance', shortLabel: 'Gate' },
];

export const CampusHUD: React.FC<CampusHUDProps> = ({
  district,
  headingDeg,
  timeLabel,
  lowSpec,
  isTouchDevice,
  profile,
  nearestNpc,
  onToggleLowSpec,
  onTeleport,
  onOpenProfileModal,
  onInspectNpc,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Minimal Translucent Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        {/* Left: Compass + District + IST Clock */}
        <div
          data-ui-control="true"
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/55 bg-[#fcf9f3]/82 px-2.5 py-1 text-xs text-[#1f1c18] shadow-sm backdrop-blur-md sm:gap-2.5 sm:px-3 sm:py-1.5"
        >
          <div
            className="flex h-6 w-6 items-center justify-center rounded-full bg-[#efe7da]"
            title={`Heading ${Math.round(headingDeg)}°`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              style={{ transform: `rotate(${-headingDeg}deg)` }}
              className="transition-transform duration-100"
            >
              <polygon points="12,2 16,12 12,10 8,12" fill="#a62632" />
              <polygon points="12,22 16,12 12,14 8,12" fill="#7c7369" />
            </svg>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold tracking-tight">{district.label}</span>
            <span className="hidden text-[11px] text-[#786f65] sm:inline">· {timeLabel}</span>
          </div>
        </div>

        {/* Right: Quick Teleport Chips + Low-Spec Toggle + Player Badge */}
        <div className="pointer-events-auto flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end">
          <div
            data-ui-control="true"
            className="order-2 flex w-full items-center gap-0.5 overflow-x-auto whitespace-nowrap rounded-full border border-white/55 bg-[#fcf9f3]/82 p-0.5 shadow-sm backdrop-blur-md sm:order-1 sm:w-auto sm:gap-1 sm:p-1"
          >
            {TELEPORT_CHIPS.map((chip) => {
              const target = DISTRICTS.find((d) => d.id === chip.id);
              if (!target) return null;
              const isActive = district.id === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  data-ui-control="true"
                  onClick={() => onTeleport(target)}
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition sm:px-2.5 sm:py-1 sm:text-[11px] ${
                    isActive
                      ? 'bg-[#1f1c18] text-[#fcf9f3]'
                      : 'text-[#4a423a] hover:bg-[#ece3d5]'
                  }`}
                >
                  {chip.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="order-1 flex items-center gap-1.5 sm:order-2">
            <button
              type="button"
              data-ui-control="true"
              onClick={onToggleLowSpec}
              title="Toggle Low-Spec performance mode"
              className={`rounded-full border px-2 py-1 text-[10.5px] font-semibold shadow-sm backdrop-blur-md transition sm:px-2.5 sm:py-1.5 sm:text-[11px] ${
                lowSpec
                  ? 'border-[#4e8a48]/50 bg-[#e4f2e2]/90 text-[#265422]'
                  : 'border-white/55 bg-[#fcf9f3]/82 text-[#4a423a] hover:bg-[#fcf9f3]'
              }`}
            >
              {lowSpec ? 'Low-Spec: ON' : 'Low-Spec'}
            </button>

            <button
              type="button"
              data-ui-control="true"
              onClick={onOpenProfileModal}
              className="flex items-center gap-1.5 rounded-full border border-white/55 bg-[#fcf9f3]/82 px-2 py-1 text-[10.5px] font-semibold text-[#1f1c18] shadow-sm backdrop-blur-md transition hover:bg-[#fcf9f3] sm:px-2.5 sm:py-1.5 sm:text-[11px]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: profile.color }}
              />
              <span className="max-w-[78px] truncate sm:max-w-[90px]">
                {profile.name || 'Explorer'}
              </span>
              <span className="text-[10px] text-[#786f65]">{profile.dept}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Center: Contextual NPC Prompt or Compact Controls Hint */}
      <div className="flex flex-col items-center gap-2 pb-1">
        {nearestNpc && !isTouchDevice && (
          <button
            type="button"
            data-ui-control="true"
            onClick={() => onInspectNpc(nearestNpc)}
            className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/60 bg-[#1f1c18]/88 px-3.5 py-1.5 text-xs font-medium text-[#fcf9f3] shadow-lg backdrop-blur-md transition hover:bg-[#1f1c18]"
          >
            <span className="rounded bg-[#a62632] px-1.5 py-0.5 text-[10px] font-bold">E</span>
            <span>Meet {nearestNpc.name}</span>
          </button>
        )}

        {!isTouchDevice && (
          <div className="rounded-full border border-white/40 bg-[#fcf9f3]/70 px-3 py-1 text-[11px] font-medium text-[#544c44] backdrop-blur-sm">
            WASD Move · Shift Run · Space Jump · Drag Orbit · Click Students
          </div>
        )}
      </div>
    </div>
  );
};
