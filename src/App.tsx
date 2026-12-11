import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { KeyboardControls, type KeyboardControlsEntry } from '@react-three/drei';
import { CampusWorld } from './core/world/CampusWorld';
import { ContextRecovery } from './core/scene/ContextRecovery';
import { buildWorldPalette } from './core/world/palette';
import { PLAYER_SPAWN, detectDistrict, type DistrictZone } from './core/world/layout';
import { Player, type TeleportCommand } from './core/controller/Player';
import { nextCameraMode, parseCameraMode, type CameraMode } from './core/controller/viewModes';
import { MobileControls } from './core/controller/MobileControls';
import { CampusNPCs } from './core/npcs/CampusNPCs';
import type { CampusNPC } from './core/npcs/mockRoster';
import {
  detectAutoLowSpec,
  getQualitySettings,
  persistLowSpecPreference,
} from './core/perf/quality';
import { AdaptiveResolution } from './core/perf/AdaptiveResolution';
import { resolveActiveSeason } from './seasons/registry';
import { SpawnModal, loadSavedProfile, type PlayerProfile } from './ui/SpawnModal';
import { useDailyPaper, usePressDay, useProgress } from './core/data/hooks';
import { briefingDoneOn } from './core/data/progressRules';
import { standNear } from './core/world/newsStands';
import { NewsStandLayer } from './core/world/NewsStandLayer';
import { Newspaper } from './ui/daily/Newspaper';
import { Toasts, useToasts } from './ui/Toasts';
import { CampusHUD } from './ui/CampusHUD';
import { ProfileDrawer } from './ui/ProfileDrawer';
import { DebugOverlay, DebugProbe, type DebugTelemetry } from './ui/DebugOverlay';

const KEYBOARD_MAP: KeyboardControlsEntry[] = [
  { name: 'forward', keys: ['ArrowUp', 'KeyW'] },
  { name: 'backward', keys: ['ArrowDown', 'KeyS'] },
  { name: 'leftward', keys: ['ArrowLeft', 'KeyA'] },
  { name: 'rightward', keys: ['ArrowRight', 'KeyD'] },
  { name: 'jump', keys: ['Space'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
];

export function App() {
  const searchParams = useMemo(
    () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : ''),
    []
  );
  const debugEnabled = searchParams.has('debug');
  const showSatelliteOverlay = searchParams.get('debug') === 'map';
  const timeParam = searchParams.get('time');
  const forceTouch = searchParams.get('touch') === '1';

  const { plugin: activeSeason } = useMemo(() => resolveActiveSeason(), []);
  const palette = useMemo(
    () => buildWorldPalette(timeParam, activeSeason.palettePatch),
    [timeParam, activeSeason.palettePatch]
  );

  const [lowSpec, setLowSpec] = useState<boolean>(() => detectAutoLowSpec());
  const quality = useMemo(() => getQualitySettings(lowSpec), [lowSpec]);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadSavedProfile());
  const [spawnModalOpen, setSpawnModalOpen] = useState<boolean>(
    () => !searchParams.has('autospawn')
  );
  const [hasArrived, setHasArrived] = useState(() => searchParams.has('autospawn'));
  const [district, setDistrict] = useState<DistrictZone>(() => detectDistrict(PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2]));
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const [nearestNpc, setNearestNpc] = useState<CampusNPC | null>(null);
  const [selectedNpc, setSelectedNpc] = useState<CampusNPC | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>(() => parseCameraMode(searchParams.get('view')));
  const cycleCameraMode = useCallback(() => setCameraMode(nextCameraMode), []);
  const [teleportCmd, setTeleportCmd] = useState<TeleportCommand | null>(null);
  const [telemetry, setTelemetry] = useState<DebugTelemetry>({
    fps: 60,
    calls: 0,
    triangles: 0,
    playerX: 0,
    playerY: PLAYER_SPAWN.position[1],
    playerZ: PLAYER_SPAWN.position[2],
  });

  // The MVIT Daily
  const { toasts, push: pushToasts, drop: dropToast } = useToasts();
  const day = usePressDay(searchParams.get('day'));
  const paper = useDailyPaper(day);
  const { progress, markRead, vote } = useProgress(pushToasts);
  const [nearStand, setNearStand] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const openPaper = useCallback(() => {
    setSelectedNpc(null);
    setPaperOpen(true);
  }, []);
  const closePaper = useCallback(() => setPaperOpen(false), []);
  /** A window covers the campus: the player waits and the HUD steps aside */
  const busy = spawnModalOpen || paperOpen;

  const liveNpcPositionsRef = useRef<Array<{ npc: CampusNPC; x: number; z: number }>>([]);
  const playerPosRef = useRef({ x: PLAYER_SPAWN.position[0], y: PLAYER_SPAWN.position[1], z: PLAYER_SPAWN.position[2] });

  // Android tab-resume recovery: re-bake lighting, or remount the Canvas if its WebGL context never returns
  const [envVersion, setEnvVersion] = useState(0);
  const [canvasKey, setCanvasKey] = useState(0);
  const handleRebakeEnvironment = useCallback(() => setEnvVersion((v) => v + 1), []);
  const handleContextUnrecoverable = useCallback(() => {
    setTeleportCmd(null); // a stale teleport must not replay on the fresh Player
    setCanvasKey((k) => k + 1);
  }, []);

  const handleToggleLowSpec = useCallback(() => {
    setLowSpec((prev) => {
      const next = !prev;
      persistLowSpecPreference(next);
      return next;
    });
  }, []);

  const handleTeleport = useCallback((target: DistrictZone) => {
    setTeleportCmd({
      position: target.teleportPos,
      yaw: target.teleportYaw,
      nonce: Date.now(),
    });
    setDistrict(target);
  }, []);

  const handlePlayerMove = useCallback(
    (x: number, y: number, z: number, heading: number) => {
      playerPosRef.current = { x, y, z };
      setHeadingDeg(heading);
      setNearStand(standNear(x, z) !== null);
      const nextDistrict = detectDistrict(x, z);
      setDistrict((prev) => (prev.id === nextDistrict.id ? prev : nextDistrict));
      if (debugEnabled) {
        setTelemetry((prev) => ({
          ...prev,
          playerX: x,
          playerY: y,
          playerZ: z,
        }));
      }
    },
    [debugEnabled]
  );

  const handleDebugSample = useCallback((calls: number, triangles: number, fps: number) => {
    setTelemetry((prev) => ({
      ...prev,
      calls,
      triangles,
      fps,
    }));
  }, []);

  // 'E': read at a news stand, otherwise talk to the nearest student
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (busy || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.code !== 'KeyE') return;
      if (nearStand) openPaper();
      else if (nearestNpc) {
        setSelectedNpc((prev) => (prev?.id === nearestNpc.id ? null : nearestNpc));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nearestNpc, nearStand, busy, openPaper]);

  return (
    <div className="relative h-full w-full overflow-hidden touch-none select-none">
      <KeyboardControls map={KEYBOARD_MAP}>
        <Canvas
          key={canvasKey}
          shadows="percentage"
          dpr={quality.dpr}
          camera={{ fov: 46, near: 0.25, far: 900, position: [0, 4.2, 26] }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
        >
          <ContextRecovery
            onRebakeEnvironment={handleRebakeEnvironment}
            onContextUnrecoverable={handleContextUnrecoverable}
          />

          <CampusWorld
            palette={palette}
            quality={quality}
            season={activeSeason}
            playerPosRef={playerPosRef}
            envVersion={envVersion}
            showSatelliteOverlay={showSatelliteOverlay}
          />

          <CampusNPCs
            nearestNpcId={nearestNpc?.id ?? null}
            selectedNpcId={selectedNpc?.id ?? null}
            isTouchDevice={quality.isTouchDevice || forceTouch}
            onSelectNpc={setSelectedNpc}
            livePositionsRef={liveNpcPositionsRef}
          />

          <NewsStandLayer unread={!briefingDoneOn(progress, day)} onOpen={openPaper} />

          <Player
            cameraMode={cameraMode}
            accentColor={profile.color}
            spawned={!busy}
            teleportCmd={teleportCmd}
            resumePositionRef={playerPosRef}
            liveNpcPositionsRef={liveNpcPositionsRef}
            onNearestNpcChange={setNearestNpc}
            onPlayerMove={handlePlayerMove}
          />

          <AdaptiveResolution key={String(lowSpec)} maxDpr={quality.dpr[1]} />

          <DebugProbe enabled={debugEnabled} onSample={handleDebugSample} />
        </Canvas>
      </KeyboardControls>

      <CampusHUD
        cameraMode={cameraMode}
        onCycleCamera={cycleCameraMode}
        visible={!busy}
        playerPosRef={playerPosRef}
        district={district}
        headingDeg={headingDeg}
        timeLabel={palette.timeLabel}
        lowSpec={lowSpec}
        isTouchDevice={quality.isTouchDevice || forceTouch}
        profile={profile}
        progress={progress}
        day={day}
        nearStand={nearStand}
        onReadPaper={openPaper}
        nearestNpc={busy ? null : nearestNpc}
        onToggleLowSpec={handleToggleLowSpec}
        onTeleport={handleTeleport}
        onOpenProfileModal={() => setSpawnModalOpen(true)}
        onInspectNpc={setSelectedNpc}
      />

      <MobileControls
        visible={!busy && (quality.isTouchDevice || forceTouch)}
        nearestNpc={nearestNpc}
        onInteractNpc={setSelectedNpc}
        nearStand={nearStand}
        onReadPaper={openPaper}
      />

      <ProfileDrawer npc={selectedNpc} onClose={() => setSelectedNpc(null)} />

      {paperOpen && (
        <Newspaper
          paper={paper}
          day={day}
          progress={progress}
          isTouchDevice={quality.isTouchDevice || forceTouch}
          onRead={markRead}
          onVote={vote}
          onClose={closePaper}
        />
      )}

      <Toasts toasts={toasts} onDrop={dropToast} />

      <SpawnModal
        returning={hasArrived}
        progress={progress}
        day={day}
        open={spawnModalOpen}
        initialProfile={profile}
        seasonBadge={activeSeason.badgeText}
        onSpawn={(updated) => {
          setProfile(updated);
          setSpawnModalOpen(false);
          setHasArrived(true);
        }}
      />

      <DebugOverlay
        enabled={debugEnabled}
        telemetry={telemetry}
        seasonId={activeSeason.id}
        timeLabel={palette.timeLabel}
        lowSpec={lowSpec}
        dpr={quality.dpr}
      />
    </div>
  );
}

export default App;
