import React, { useEffect, useState } from 'react';
import type { DistrictZone } from '../core/world/layout';
import type { CampusNPC } from '../core/npcs/mockRoster';
import { VIEW_MODES, nextCameraMode, type CameraMode } from '../core/controller/viewModes';
import { MapPanel, MiniMap } from './CampusMap';
import type { PlayerProfile } from './SpawnModal';

interface CampusHUDProps {
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  visible: boolean;
  district: DistrictZone;
  headingDeg: number;
  timeLabel: string;
  lowSpec: boolean;
  isTouchDevice: boolean;
  profile: PlayerProfile;
  nearestNpc: CampusNPC | null;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  onToggleLowSpec: () => void;
  onTeleport: (district: DistrictZone) => void;
  onOpenProfileModal: () => void;
  onInspectNpc: (npc: CampusNPC) => void;
}

const HINT_KEY = 'mvit_world_controls_seen';

const CONTROLS: Array<[string, string]> = [
  ['W A S D', 'walk'],
  ['Shift', 'run'],
  ['Space', 'jump'],
  ['Drag', 'look around'],
  ['V', 'change view'],
];

/** Where the camera stands (dot with a view cone) relative to the student */
const VIEW_ICONS: Record<CameraMode, React.ReactNode> = {
  third: (
    <>
      <circle cx="8" cy="5.5" r="2.6" />
      <path d="M3.4 15.5c0-3.4 1.8-5.6 4.6-5.6s4.6 2.2 4.6 5.6" />
      <path d="M15 13.5l4-2v7l-4-2z" fill="currentColor" />
    </>
  ),
  first: (
    <>
      <path d="M2 11c2.4-4 5.4-6 9-6s6.6 2 9 6c-2.4 4-5.4 6-9 6s-6.6-2-9-6z" />
      <circle cx="11" cy="11" r="2.7" fill="currentColor" />
    </>
  ),
  front: (
    <>
      <circle cx="11" cy="11" r="8" />
      <path d="M7.5 13c1 1.5 2.1 2.2 3.5 2.2s2.5-.7 3.5-2.2" />
      <path d="M8.2 8.6v.2M13.8 8.6v.2" strokeWidth="2.4" />
    </>
  ),
  drone: (
    <>
      <path d="M2.5 5h6M13.5 5h6M5.5 5v3.5h11V5" />
      <rect x="8" y="8.5" width="6" height="4" rx="1" fill="currentColor" />
      <path d="M11 12.5v2M6.5 19l4.5-4.5 4.5 4.5" />
    </>
  ),
};

export const CampusHUD: React.FC<CampusHUDProps> = ({
  cameraMode,
  onCycleCamera,
  visible,
  district,
  headingDeg,
  timeLabel,
  lowSpec,
  isTouchDevice,
  profile,
  nearestNpc,
  playerPosRef,
  onToggleLowSpec,
  onTeleport,
  onOpenProfileModal,
  onInspectNpc,
}) => {
  const [mapOpen, setMapOpen] = useState(false);
  const [showHint, setShowHint] = useState(() => typeof window !== 'undefined' && !window.localStorage.getItem(HINT_KEY));

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      if (e.code === 'KeyV') onCycleCamera();
      if (e.code === 'KeyM') setMapOpen((v) => !v);
      if (e.key === 'Escape') setMapOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onCycleCamera]);

  // The controls reminder leaves once the visitor has had time to read it, and does not come back
  useEffect(() => {
    if (!visible || !showHint) return;
    const id = window.setTimeout(() => {
      window.localStorage.setItem(HINT_KEY, '1');
      setShowHint(false);
    }, 14000);
    return () => window.clearTimeout(id);
  }, [visible, showHint]);

  if (!visible) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4">
        <div className="flex items-start justify-between gap-3">
          {/* Where you are, and when */}
          <div data-ui-control="true" className="panel pointer-events-auto flex items-center gap-3 py-2 pr-4 pl-2.5">
            <svg width="34" height="34" viewBox="-20 -20 40 40" role="img" aria-label={`Bearing ${(360 - Math.round(headingDeg)) % 360} degrees`}>
              <circle r="18" fill="#1c2328" stroke="#46525a" strokeWidth="1.5" />
              <g transform={`rotate(${headingDeg.toFixed(0)})`}>
                <path d="M0,-13 L4,0 L-4,0 Z" fill="#c22349" />
                <path d="M0,13 L4,0 L-4,0 Z" fill="#b4c0c4" />
              </g>
            </svg>
            <div className="leading-tight">
              <div className="font-display text-[16px] font-bold sm:text-[18px]">{district.label}</div>
              <div className="text-steel-dim text-[12px]">{timeLabel}</div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                data-ui-control="true"
                onClick={onToggleLowSpec}
                aria-pressed={lowSpec}
                title={lowSpec ? 'Fast graphics are on. Switch to full detail' : 'Switch to fast graphics for slower devices'}
                className="panel panel-button pointer-events-auto"
              >
                <span className={`h-2.5 w-2.5 rounded-[3px] ${lowSpec ? 'bg-canary' : 'bg-steel-dim'}`} />
                <span className="hidden sm:inline">{lowSpec ? 'Fast graphics' : 'Full detail'}</span>
                <span className="sm:hidden">{lowSpec ? 'Fast' : 'Full'}</span>
              </button>
              <button
                type="button"
                data-ui-control="true"
                onClick={onOpenProfileModal}
                title="Change your name or department"
                className="panel panel-button pointer-events-auto"
              >
                <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: profile.color }} />
                <span className="max-w-[64px] truncate sm:max-w-[120px]">{profile.name || 'Explorer'}</span>
              </button>
            </div>
            {/* stacked, or side by side on a phone held sideways, where the action buttons need the height */}
            <div className="flex flex-col items-end gap-2 [@media(max-height:480px)]:flex-row-reverse [@media(max-height:480px)]:items-start">
            <MiniMap playerPosRef={playerPosRef} headingDeg={headingDeg} onOpen={() => setMapOpen(true)} />
            <button
              type="button"
              data-ui-control="true"
              onClick={(e) => {
                e.currentTarget.blur(); // or Space would press it again instead of jumping
                onCycleCamera();
              }}
              aria-label={`Camera view: ${VIEW_MODES[cameraMode].label}. Switch to ${VIEW_MODES[nextCameraMode(cameraMode)].label}`}
              title={`${VIEW_MODES[cameraMode].hint}. Press V for the next view`}
              className="panel panel-button pointer-events-auto w-[84px] justify-center px-0 sm:w-[136px]"
            >
              <svg key={cameraMode} width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {VIEW_ICONS[cameraMode]}
              </svg>
              <span>{VIEW_MODES[cameraMode].label}</span>
              <kbd className="key hidden sm:inline-grid">V</kbd>
            </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          {nearestNpc && !isTouchDevice && (
            <button
              type="button"
              data-ui-control="true"
              onClick={() => onInspectNpc(nearestNpc)}
              className="panel panel-button pointer-events-auto"
            >
              <kbd className="key">E</kbd>
              Talk to {nearestNpc.name.split(' ')[0]}
            </button>
          )}
          {showHint && !isTouchDevice && (
            <div className="panel flex items-center gap-4 px-4 py-2 text-[13px]">
              {CONTROLS.map(([key, what]) => (
                <span key={key} className="flex items-center gap-1.5 whitespace-nowrap">
                  <kbd className="key">{key}</kbd>
                  {what}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {mapOpen && (
        <MapPanel
          playerPosRef={playerPosRef}
          headingDeg={headingDeg}
          currentId={district.id}
          onClose={() => setMapOpen(false)}
          onTravel={(zone) => {
            onTeleport(zone);
            setMapOpen(false);
          }}
        />
      )}
    </>
  );
};
