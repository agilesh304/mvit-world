import React, { useCallback, useEffect, useState } from 'react';
import type { DistrictZone } from '../core/world/layout';
import type { Weather } from '../core/weather/forecast';
import type { ActivitySession } from '../core/activities/types';
import type { ActivePerk } from '../core/canteen/perks';
import type { CampusNPC } from '../core/npcs/mockRoster';
import type { SpotAction } from '../core/world/spots';
import { placeLabel, useCopy } from '../core/copy/VibeContext';
import { currentAttendance, currentStreak } from '../core/data/progressRules';
import type { PlayerProgress, PressDay } from '../core/data/types';
import { thumbStick } from '../core/controller/sprintStick';
import { runLock, toggleRun } from '../core/controller/runToggle';
import { useStore } from '../core/activities/store';
import { nextCameraMode, type CameraMode } from '../core/controller/viewModes';
import { MapPanel, MiniMap } from './CampusMap';
import type { Graphics } from '../core/perf/quality';
import { WEATHER_ICON } from './weatherIcon';
import { FirstNudge } from './FirstNudge';
import type { Playable } from '../core/world/playables';
import { ActivityCard } from './ActivityCard';
import { SoundButton } from './SoundButton';
import { ScreenButton } from './ScreenButton';
import { OnlinePill } from './OnlinePill';
import type { Vitals } from '../core/data/freshness';
import { FreshnessChip } from './FreshnessChip';
import { PerkChips } from './canteen/PerkChips';
import { HeldChip } from './canteen/HeldChip';
import type { SnackId } from '../core/canteen/snacks';
import { CoinIcon } from './ProgressCard';
import type { PlayerProfile } from './SpawnModal';
import { SettingsDrawer } from './SettingsDrawer';
import { IdChip } from './conduct/IdChip';
import { PtWarningChip, type PtWarning } from './conduct/PtWarningChip';
import { conductTier } from '../core/data/conduct';
import type { WaveTarget } from '../core/presence/LiveLayer';
import { RoomBadge } from './chat/RoomChat';
import { useSheetFocus, useSheetFocused } from './hudFocus';
import { actionSlot } from './actionSlot';

interface CampusHUDProps {
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  visible: boolean;
  district: DistrictZone;
  /** out on the highway: the plate names the road, not the campus's nearest corner */
  onRoad?: boolean;
  /** in the main block's lobby: the place's name and the minimap follow */
  indoors: boolean;
  headingDeg: number;
  timeLabel: string;
  /** the weather over the campus (core/weather), null when there is no forecast */
  weather: Weather | null;
  graphics: Graphics;
  isTouchDevice: boolean;
  profile: PlayerProfile;
  progress: PlayerProgress;
  day: PressDay;
  /** Standing at a news stand, the canteen or the board: that comes before talking */
  spot: SpotAction | null;
  onSpot: () => void;
  perks: ActivePerk[];
  /** the snack in the hand, and having it */
  held: SnackId | null;
  onEat: () => void;
  vitals: Vitals;
  session: ActivitySession | null;
  onQuitActivity: () => void;
  nearestNpc: CampusNPC | null;
  /** someone near enough to wave at, another player or a student (F) */
  wave: WaveTarget | null;
  onWave: () => void;
  /** opens the card of the live player next to you (T) */
  onChat: () => void;
  /** Selfie Mode (P), where it may start; absent where it may not */
  onSelfie?: () => void;
  /** the reaction bar (ui/SayBar.tsx), open or not (B) */
  /** the room's open chat (ui/chat/RoomChat.tsx) */
  onRoom?: () => void;
  onSay?: () => void;
  sayOpen?: boolean;
  /** a cycle's bell (H), while riding one (it takes the Selfie chip's place: no selfies on a cycle) */
  onBell?: () => void;
  /** it is a horn: a scooter or an auto */
  honks?: boolean;
  /** the view the button goes to, when it is not the walking one's next (riding: over the bars and from behind) */
  nextMode?: CameraMode;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  onGraphics: (g: Graphics) => void;
  onTeleport: (district: DistrictZone) => void;
  onOpenProfileModal: () => void;
  onInspectNpc: (npc: CampusNPC) => void;
  /** the college ID, and the switch for it */
  idWorn: boolean;
  onToggleId: () => void;
  /** PT Sir on patrol for a meter below 50, on Night Duty, or chasing */
  ptWarning: PtWarning;
  /** what can be played now (core/world/playables.ts): the dots on both maps, and the first visit's nudge while `onNudgeDone` is there */
  plays: readonly Playable[];
  onNudgeDone?: () => void;
  /** Oru Kal: by the stone, a reminder that K kicks it (keyboard only; a phone has the Kick button) */
  kickHint?: boolean;
}

const HINT_KEY = 'mvit_world_controls_seen';

const CONTROLS = [
  ['W A S D', 'walk'],
  ['Shift', 'run'],
  ['R', 'toggle'],
  ['Space', 'jump'],
  ['Drag', 'look'],
  ['V', 'view'],
] as const;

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
  onSelfie,
  visible,
  district,
  onRoad = false,
  indoors,
  headingDeg,
  timeLabel,
  weather,
  graphics,
  isTouchDevice,
  profile,
  progress,
  day,
  spot,
  onSpot,
  perks,
  held,
  onEat,
  vitals,
  session,
  onQuitActivity,
  nearestNpc,
  wave,
  onWave,
  onChat,
  onRoom,
  onSay,
  sayOpen = false,
  onBell,
  honks = false,
  nextMode,
  playerPosRef,
  onGraphics,
  onTeleport,
  onOpenProfileModal,
  onInspectNpc,
  idWorn,
  onToggleId,
  ptWarning,
  plays,
  onNudgeDone,
  kickHint = false,
}) => {
  const copy = useCopy();
  const [mapOpen, setMapOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [showHint, setShowHint] = useState(() => typeof window !== 'undefined' && !window.localStorage.getItem(HINT_KEY));
  /** the desktop Walk / Run switch */
  const running = useStore(runLock);

  // Nobody runs on behind the map or the settings
  useEffect(() => {
    if (mapOpen || settingsOpen) thumbStick.release();
  }, [mapOpen, settingsOpen]);
  // sheet focus (hudFocus.ts): the stick and the action slot step aside while either is open
  useSheetFocus('settings', visible && settingsOpen);
  useSheetFocus('map', visible && mapOpen);
  const focused = useSheetFocused();
  const slot = actionSlot({ spot, talk: nearestNpc ? nearestNpc.name.split(' ')[0] : null, wave });
  // a window, a seat's picture or a match closes the settings along with the HUD
  useEffect(() => {
    if (!visible) setSettingsOpen(false);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing) return;
      if (e.code === 'KeyV') onCycleCamera();
      if (e.code === 'KeyM') setMapOpen((v) => !v);
      if (e.code === 'KeyR') toggleRun();
      if (e.code === 'KeyF' && wave) onWave();
      if (e.code === 'KeyT' && wave?.kind === 'live') onChat();
      if (e.code === 'KeyP' && onSelfie) onSelfie();
      if (e.code === 'KeyC' && onRoom) {
        e.preventDefault();
        onRoom();
      }
      if (e.code === 'KeyB' && onSay) onSay();
      if (e.code === 'KeyH' && onBell) onBell();
      if (e.key === 'Escape') setMapOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onCycleCamera, wave, onWave, onChat, onSelfie, onRoom, onSay, onBell]);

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
      <div className="hud-root pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] sm:p-4 sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1rem,env(safe-area-inset-left))]">
        {/* On an upright phone (<= 430 px, index.css .hud-top) this becomes a grid: the status strip on its own row, then the place beside the
            minimap, so the two never overlap */}
        <div className="hud-top flex items-start justify-between gap-3">
          {/* Where you are, and when */}
          <div className="hud-top-left flex min-w-0 flex-1 flex-col items-start gap-2">
          <div data-ui-control="true" className="hud-loc hud-top-loc pointer-events-auto">
            {/* no room on an upright phone, where the arrow on the minimap shows the same */}
            <svg width="40" height="40" viewBox="-22 -22 44 44" className="hidden shrink-0 sm:block" role="img" aria-label={`Bearing ${(360 - Math.round(headingDeg)) % 360} degrees`}>
              <circle r="20" fill="#14191d" stroke="#c22349" strokeWidth="2" />
              <circle r="15.5" fill="none" stroke="#46525a" strokeWidth="1" />
              <g transform={`rotate(${headingDeg.toFixed(0)})`}>
                <path d="M0,-13 L4.2,0 L-4.2,0 Z" fill="#ff3d63" />
                <path d="M0,13 L4.2,0 L-4.2,0 Z" fill="#d7dee0" />
              </g>
              <circle r="2" fill="#14191d" />
            </svg>
            <div className="min-w-0 leading-tight">
              <div className="hud-loc-title">{onRoad ? copy.ride.highway.plate.title : indoors ? copy.lobby.place : placeLabel(copy, district)}</div>
              <div className="hud-loc-sub is-place">
                <span>{timeLabel}</span>
                {weather && (
                  <span title={copy.weather.hint} data-weather={weather.kind}>
                    {' '}
                    · <span aria-hidden="true">{WEATHER_ICON[weather.kind]}</span> {weather.temp === null ? copy.weather.kinds[weather.kind] : `${weather.temp}°`}
                    <span className="sr-only"> {copy.weather.kinds[weather.kind]}</span>
                  </span>
                )}
                <span> · {onRoad ? copy.ride.highway.plate.line : indoors ? copy.lobby.tagline : copy.places[district.id].tagline}</span>
              </div>
            </div>
          </div>
          {/* On a phone held sideways these share a row, clear of the thumb stick */}
          <div className="hud-top-chips flex flex-col items-start gap-2 [@media(max-height:480px)]:flex-row">
            {session && <ActivityCard key={session.nonce} session={session} playerPosRef={playerPosRef} headingDeg={headingDeg} isTouchDevice={isTouchDevice} onQuit={onQuitActivity} />}
            <IdChip worn={idWorn} score={progress.conduct.score} tier={conductTier(progress.conduct.score)} onToggle={onToggleId} />
            <PtWarningChip warning={ptWarning} isTouchDevice={isTouchDevice} />
            {onNudgeDone && ptWarning !== 'chase' && <FirstNudge playerPosRef={playerPosRef} headingDeg={headingDeg} list={plays} onDone={onNudgeDone} />}
            <FreshnessChip vitals={vitals} />
            <PerkChips perks={perks} />
            <HeldChip held={held} isTouchDevice={isTouchDevice} onEat={onEat} />
          </div>
          </div>

          <div className="hud-top-right flex shrink-0 flex-col items-end gap-2">
            {/* one status strip: who you are, your coins, then sound, full screen and the settings (voice, graphics) */}
            <div className="hud-strip hud-top-strip pointer-events-auto" data-ui-control="true">
              <button
                type="button"
                onClick={onOpenProfileModal}
                title={`${copy.hud.profileHint}. ${copy.progress.summary(progress.coins, currentStreak(progress, day), currentAttendance(progress, day))}`}
                className="hud-strip-item"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: profile.color }} />
                <span className="hud-strip-name font-display max-w-[64px] truncate font-extrabold uppercase sm:max-w-[120px]">{profile.name || copy.arrival.fallbackName}</span>
                <span className="hud-strip-sep" aria-hidden="true" />
                <span className="text-canary inline-flex items-center gap-1 font-extrabold">
                  <CoinIcon size={13} />
                  {progress.coins}
                </span>
              </button>
              <OnlinePill />
              <span className="hud-strip-sep" aria-hidden="true" />
              <SoundButton className="hud-strip-item px-2" />
              <ScreenButton className="hud-strip-item px-2" />
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur(); // or Space would press it again instead of jumping
                  setSettingsOpen((v) => !v);
                }}
                aria-expanded={settingsOpen}
                aria-label={copy.hud.settings.title}
                title={copy.hud.settings.title}
                className={`hud-strip-item hud-settings${isTouchDevice ? ' is-icon' : ''}`}
              >
                <span className="text-[17px] leading-none" aria-hidden="true">⚙</span>
                {/* a touch screen: the gear alone (its name is the label) */}
                {!isTouchDevice && <span className="hud-settings-word hidden sm:inline">{copy.hud.settings.title}</span>}
              </button>
            </div>
            {/* a laptop: stacked under the minimap, or side by side when the window is short. A touch screen: the quick buttons are icons in
                a tight cluster against the minimap's left edge (hud-quick), never a row of wide chips across the top */}
            <div className={isTouchDevice ? 'hud-top-map hud-top-map-touch flex flex-row-reverse items-start' : 'hud-top-map flex flex-col items-end gap-2 [@media(max-height:480px)]:flex-row-reverse [@media(max-height:480px)]:items-start'}>
            <MiniMap playerPosRef={playerPosRef} headingDeg={headingDeg} session={session} plays={plays} indoors={indoors} isTouchDevice={isTouchDevice} onOpen={() => setMapOpen(true)} />
            <div className={isTouchDevice ? 'hud-quick' : 'contents'}>
            <button
              type="button"
              data-ui-control="true"
              onClick={(e) => {
                e.currentTarget.blur(); // or Space would press it again instead of jumping
                onCycleCamera();
              }}
              aria-label={copy.hud.nextView(copy.views[cameraMode].label, copy.views[nextMode ?? nextCameraMode(cameraMode)].label)}
              title={copy.hud.viewKey(copy.views[cameraMode].hint)}
              className={isTouchDevice ? 'hud-quick-btn pointer-events-auto' : 'hud-chip pointer-events-auto w-[84px] justify-center px-0 sm:w-[136px] [@media(max-height:480px)]:w-[104px]'}
            >
              <svg key={cameraMode} width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {VIEW_ICONS[cameraMode]}
              </svg>
              {!isTouchDevice && <span className="font-display font-extrabold uppercase">{copy.views[cameraMode].label}</span>}
              {!isTouchDevice && <span className="hud-keytag hidden sm:inline">[V]</span>}
            </button>
            {onSelfie && (
              <button
                type="button"
                data-ui-control="true"
                onClick={(e) => {
                  e.currentTarget.blur(); // or Space would press it again instead of jumping
                  onSelfie();
                }}
                aria-label={copy.postcard.cameraHint}
                title={copy.postcard.cameraHint}
                className={isTouchDevice ? 'hud-quick-btn pointer-events-auto' : 'hud-chip pointer-events-auto w-[84px] justify-center px-0 sm:w-[136px] [@media(max-height:480px)]:w-[46px]'}
              >
                <svg width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 7.5h3.4l1.6-2.5h6l1.6 2.5H19v10.5H3z" />
                  <circle cx="11" cy="12.6" r="3.2" />
                </svg>
                {!isTouchDevice && <span className="font-display font-extrabold uppercase [@media(max-height:480px)]:hidden">{copy.postcard.camera}</span>}
                {!isTouchDevice && <span className="hud-keytag hidden sm:inline">[P]</span>}
              </button>
            )}
            {onBell && (
              <button
                type="button"
                data-ui-control="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onBell();
                }}
                aria-label={honks ? copy.ride.hud.horn : copy.cycle.bell}
                title={honks ? copy.ride.hud.horn : copy.cycle.bell}
                className={isTouchDevice ? 'hud-quick-btn pointer-events-auto' : 'hud-chip pointer-events-auto w-[84px] justify-center px-0 sm:w-[136px] [@media(max-height:480px)]:w-[46px]'}
              >
                <span className="text-[16px] leading-none" aria-hidden="true">{honks ? '📢' : '🔔'}</span>
                {!isTouchDevice && <span className="font-display font-extrabold uppercase [@media(max-height:480px)]:hidden">{honks ? copy.ride.hud.horn : copy.cycle.bell}</span>}
                {!isTouchDevice && <span className="hud-keytag hidden sm:inline">[H]</span>}
              </button>
            )}
            {onRoom && (
              <button
                type="button"
                data-ui-control="true"
                onClick={(e) => {
                  e.currentTarget.blur(); // or Space would press it again instead of jumping
                  onRoom();
                }}
                aria-label={copy.chat.room.hint}
                title={copy.chat.room.hint}
                className={`relative ${isTouchDevice ? 'hud-quick-btn pointer-events-auto' : 'hud-chip pointer-events-auto w-[84px] justify-center px-0 sm:w-[136px] [@media(max-height:480px)]:w-[46px]'}`}
              >
                <span className="text-[16px] leading-none" aria-hidden="true">💬</span>
                {!isTouchDevice && <span className="font-display font-extrabold uppercase [@media(max-height:480px)]:hidden">{copy.chat.room.button}</span>}
                {!isTouchDevice && <span className="hud-keytag hidden sm:inline">[C]</span>}
                <RoomBadge />
              </button>
            )}
            {onSay && (
              <button
                type="button"
                data-ui-control="true"
                onClick={(e) => {
                  e.currentTarget.blur(); // or Space would press it again instead of jumping
                  onSay();
                }}
                aria-expanded={sayOpen}
                aria-label={copy.person.reactHint}
                title={copy.person.reactHint}
                className={`${isTouchDevice ? 'hud-quick-btn pointer-events-auto' : 'hud-chip pointer-events-auto w-[84px] justify-center px-0 sm:w-[136px] [@media(max-height:480px)]:w-[46px]'}${sayOpen ? ' hud-chip-on' : ''}`}
              >
                <span className="text-[16px] leading-none" aria-hidden="true">👉</span>
                {!isTouchDevice && <span className="font-display font-extrabold uppercase [@media(max-height:480px)]:hidden">{copy.person.sayBar}</span>}
                {!isTouchDevice && <span className="hud-keytag hidden sm:inline">[B]</span>}
              </button>
            )}
            {!isTouchDevice && (
              <button
                type="button"
                data-ui-control="true"
                onClick={(e) => {
                  e.currentTarget.blur(); // or Space would press it again instead of jumping
                  toggleRun();
                }}
                aria-pressed={running}
                title={copy.hud.pace.hint}
                className="hud-chip pointer-events-auto w-[136px] justify-center px-0"
              >
                <span className={`h-2.5 w-2.5 rounded-full ${running ? 'bg-canary' : 'bg-steel-dim'}`} />
                <span>{running ? copy.hud.pace.run : copy.hud.pace.walk}</span>
                <kbd className="key">R</kbd>
              </button>
            )}
            </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          {/* the contextual action slot (ui/actionSlot.ts): at most one chip, then one primary; E, F and T all keep working */}
          {slot.secondary && wave && !isTouchDevice && !focused && (
            <button
              type="button"
              data-ui-control="true"
              onClick={(e) => {
                e.currentTarget.blur(); // or Space would press it again instead of jumping
                if (slot.secondary === 'meet') onChat();
                else onWave();
              }}
              className={`hud-chip pointer-events-auto px-3.5${slot.secondary === 'meet' ? ' hud-chip-chat' : ''}`}
            >
              {slot.secondary === 'meet' ? copy.hud.chatWith(wave.name) : copy.hud.waveAt(wave.name)}
              <kbd className="key">{slot.secondary === 'meet' ? 'T' : 'F'}</kbd>
            </button>
          )}
          {kickHint && !isTouchDevice && !focused && (
            <div className="hud-chip pointer-events-none px-3.5">
              <kbd className="key">K</kbd>
              {copy.hud.kickHint}
            </div>
          )}
          {slot.primary && !isTouchDevice && !focused && (
            <button
              type="button"
              data-ui-control="true"
              onClick={(e) => {
                e.currentTarget.blur();
                if (slot.primary === 'spot') onSpot();
                else if (slot.primary === 'talk') nearestNpc && onInspectNpc(nearestNpc);
                else if (slot.primary === 'meet') onChat();
                else onWave();
              }}
              className="hud-action pointer-events-auto"
            >
              <kbd className="key">{slot.primary === 'spot' || slot.primary === 'talk' ? 'E' : slot.primary === 'meet' ? 'T' : 'F'}</kbd>
              {slot.primary === 'spot' && spot
                ? copy.hud.spots[spot]
                : slot.primary === 'talk' && nearestNpc
                  ? copy.hud.talkTo(nearestNpc.name.split(' ')[0])
                  : slot.primary === 'meet' && wave
                    ? copy.hud.chatWith(wave.name)
                    : wave
                      ? copy.hud.waveAt(wave.name)
                      : null}
            </button>
          )}
          {showHint && !isTouchDevice && (
            <div className="panel flex items-center gap-4 px-4 py-2 text-[13px]">
              {CONTROLS.map(([key, what]) => (
                <span key={key} className="flex items-center gap-1.5 whitespace-nowrap">
                  <kbd className="key">{key}</kbd>
                  {copy.hud.controls[what]}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {settingsOpen && <SettingsDrawer graphics={graphics} onGraphics={onGraphics} onClose={closeSettings} />}

      {mapOpen && (
        <MapPanel
          playerPosRef={playerPosRef}
          headingDeg={headingDeg}
          currentId={district.id}
          session={session}
          plays={plays}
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
