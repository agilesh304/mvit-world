import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { KeyboardControls, type KeyboardControlsEntry } from '@react-three/drei';
import { CampusWorld } from './core/world/CampusWorld';
import { ContextRecovery } from './core/scene/ContextRecovery';
import { buildWorldPalette, parseTimeParam } from './core/world/palette';
import { PLAYER_SPAWN, detectDistrict, type DistrictZone } from './core/world/layout';
import { Player, type TeleportCommand } from './core/controller/Player';
import { nextCameraMode, parseCameraMode, type CameraMode } from './core/controller/viewModes';
import { MobileControls } from './core/controller/MobileControls';
import { thumbStick } from './core/controller/sprintStick';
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
import { useDailyPaper, useFreshness, usePressDay, useProgress } from './core/data/hooks';
import { briefingDoneOn, penInHand } from './core/data/progressRules';
import { spotNear, type SpotAction, type WindowId } from './core/world/spots';
import { SEATS, seatNear, standSpot, type Seat } from './core/world/seats';
import { dayPartOf } from './core/scenic/dayPart';
import { SeatScene } from './core/scenic/SeatScene';
import { sfx } from './core/audio/sfx';
import { SeatOverlay } from './ui/scenic/SeatOverlay';
import { CanteenLayer } from './core/world/CanteenLayer';
import { useActivity } from './core/activities/useActivity';
import { penFight } from './core/activities/penFight';
import { PenBenchLayer } from './core/activities/penFight/PenBenchLayer';
import type { MatchSetup } from './core/activities/penFight/match';
import type { ActivityPlugin } from './core/activities/types';
import { usePerks } from './core/canteen/usePerks';
import type { Snack } from './core/canteen/snacks';
import type { MatchReport, TwoVoices } from './core/data/types';
import { CanteenMenu } from './ui/canteen/CanteenMenu';
import { CampusBoard } from './ui/CampusBoard';
import { PenLobby } from './ui/penFight/PenLobby';
import { NewsStandLayer } from './core/world/NewsStandLayer';
import { PattaniLayer } from './core/world/PattaniLayer';
import { PATTANI_LINES } from './core/world/pattani';
import { cuePattani } from './core/world/pattaniCues';
import { lostElephant } from './core/activities/lostElephant';
import { playReaction } from './core/audio/voiceClips';
import { useVibe } from './core/copy/VibeContext';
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

  const dayPart = useMemo(() => dayPartOf(parseTimeParam(timeParam).hourFloat), [timeParam]);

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
  const { progress, markRead, vote, buy, win, tire, chosePen, playMatch } = useProgress(pushToasts);
  const freshness = useFreshness(progress, day);

  const playerPosRef = useRef({ x: PLAYER_SPAWN.position[0], y: PLAYER_SPAWN.position[1], z: PLAYER_SPAWN.position[2] });

  /** Where E opens something: a news stand, the canteen counter, the campus board */
  const [spot, setSpot] = useState<SpotAction | null>(null);
  const [openWindow, setOpenWindow] = useState<WindowId | null>(null);
  /** The bench the player sits on, and whether they cleared the screen for a picture */
  const [seat, setSeat] = useState<Seat | null>(null);
  const [hudHidden, setHudHidden] = useState(false);
  const standUp = useCallback(() => {
    setSeat(null);
    setHudHidden(false);
  }, []);
  /** A match has the whole screen: a stray tap must not open a window over it */
  const onStage = useRef(false);
  const open = useCallback((which: WindowId) => {
    if (onStage.current) return;
    setSelectedNpc(null);
    setOpenWindow(which);
  }, []);
  /** Prof. Bora's horn and a word with him need the errand and the toasts, set up further down */
  const pattani = useRef({ honk: () => {}, talk: () => {} });
  const honkPattani = useCallback(() => pattani.current.honk(), []);
  const talkToPattani = useCallback(() => pattani.current.talk(), []);
  const answer = useCallback(
    (which: SpotAction) => {
      if (which === 'horn') return honkPattani();
      if (which === 'pattani') return talkToPattani();
      if (which !== 'sit') return open(which);
      const { x, z } = playerPosRef.current;
      const bench = seatNear(x, z);
      if (!bench || onStage.current) return;
      sfx.unlock(); // this runs inside a tap or a key press, which is when a browser allows sound
      setSelectedNpc(null);
      setSeat(bench);
    },
    [open, honkPattani, talkToPattani]
  );
  const openPaper = useCallback(() => open('paper'), [open]);
  const openCanteen = useCallback(() => open('canteen'), [open]);
  const openBoard = useCallback(() => open('board'), [open]);
  const openPens = useCallback(() => open('pens'), [open]);
  const openSpot = useCallback(() => spot && answer(spot), [spot, answer]);
  const closeWindow = useCallback(() => setOpenWindow(null), []);
  const selectNpc = useCallback((npc: CampusNPC) => {
    if (npc.opens) open(npc.opens);
    else if (!onStage.current) setSelectedNpc(npc);
  }, [open]);
  /** A window covers the campus: the player waits and the HUD steps aside */
  const busy = spawnModalOpen || openWindow !== null;
  // Windows, matches and benches let go of the thumb stick in MobileControls, the map in CampusHUD. A student's card does it here
  useEffect(() => {
    if (selectedNpc) thumbStick.release();
  }, [selectedNpc]);

  // Canteen snacks
  const perks = usePerks(busy);
  const { eat } = perks;
  const orderSnack = useCallback((snack: Snack) => buy(day, snack.id, snack.price, snack.freshness) && eat(snack), [buy, day, eat]);
  const vitals = useMemo(() => ({ freshness, steady: perks.steady }), [freshness, perks.steady]);

  // Errands and matches (core/activities)
  const { vibe } = useVibe();
  const { session, start, finish } = useActivity((plugin, result) => {
    if (result.outcome === 'won' && plugin.id === lostElephant.id) playReaction('quest/win', vibe);
    if (result.outcome === 'won') win(day, plugin.id, result.seconds, plugin.reward ?? { coins: 0, paidPerDay: 0 });
    else if (result.outcome === 'lost') pushToasts([{ type: 'activity-lost', reason: result.reason }]);
  });
  const immersive = session?.plugin.immersive === true;
  // Every errand and every match starts from standing
  useEffect(() => {
    if (session?.nonce) thumbStick.release();
  }, [session?.nonce]);
  onStage.current = immersive;
  /** The player walks: no window is open and no match has the screen */
  const roaming = !busy && !immersive;
  const mode = (session?.memory.options as Partial<MatchSetup> | undefined)?.mode;
  const atBench = session?.plugin.id === penFight.id;
  /** From the board. An activity with choices to make shows its lobby first */
  const pickActivity = useCallback(
    (plugin: ActivityPlugin) => {
      if (plugin.lobby) return setOpenWindow(plugin.lobby);
      standUp();
      start(plugin);
      setOpenWindow(null);
    },
    [start, standUp]
  );
  const startPenFight = useCallback(
    (setup: Omit<MatchSetup, 'seed'>) => {
      standUp();
      start(penFight, setup);
      setOpenWindow(null);
    },
    [start, standUp]
  );
  const backToLobby = useCallback(() => {
    const lobby = session?.plugin.lobby;
    finish({ outcome: 'left' });
    if (lobby) setOpenWindow(lobby);
  }, [session, finish]);
  const tireToday = useCallback((amount: number) => tire(day, amount), [tire, day]);
  const bookMatch = useCallback((report: MatchReport) => playMatch(day, report), [playMatch, day]);
  const quitActivity = useCallback(() => finish({ outcome: 'lost', reason: 'quit' }), [finish]);
  const say = useCallback((title: TwoVoices, body: TwoVoices) => pushToasts([{ type: 'say', title, body }]), [pushToasts]);
  // Prof. Bora: the horn flashes the lamps and makes him jump (a second honk gets a shush); a word with him starts Kutty Is Missing
  const lastTeaser = useRef(0);
  pattani.current = {
    honk: () => {
      if (onStage.current) return;
      sfx.unlock(); // inside a tap or a key press
      sfx.horn();
      sfx.buzz(25);
      cuePattani('horn');
      playReaction('react/horn', vibe);
      if (Date.now() - lastTeaser.current < 8000) return; // the line once, not on every honk
      lastTeaser.current = Date.now();
      const line = progress.milestones['car-key'] ? PATTANI_LINES.hornWithKey : PATTANI_LINES.horn;
      say(line.title, line.body);
    },
    talk: () => {
      if (onStage.current) return;
      sfx.unlock();
      const running = session?.plugin.id;
      if (running === lostElephant.id) {
        cuePattani('remind');
        say(PATTANI_LINES.remind.title, PATTANI_LINES.remind.body);
      } else if (running) {
        cuePattani('busy');
        say(PATTANI_LINES.busy.title, PATTANI_LINES.busy.body);
      } else {
        standUp();
        setSelectedNpc(null);
        start(lostElephant);
        cuePattani('panic');
      }
    },
  };
  const movePlayer = useCallback((position: [number, number, number], yaw: number, snap = false) => setTeleportCmd({ position, yaw, snap, nonce: Date.now() }), []);

  const liveNpcPositionsRef = useRef<Array<{ npc: CampusNPC; x: number; z: number }>>([]);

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
    finish({ outcome: 'lost', reason: 'travel' }); // an errand is run on foot
    standUp();
    thumbStick.release();
    movePlayer(target.teleportPos, target.teleportYaw);
    setDistrict(target);
  }, [finish, movePlayer, standUp]);

  // Framing for `npm run shots` and for checking by hand: `?at=x,z,yaw` stands there, `?seat=<id>` sits on that bench, `?play=pens` starts a
  // match against the first bot, `?play=kutty` has Prof. Bora lose Kutty. Only on arrival, and only with `autospawn`
  const staged = useRef(false);
  useEffect(() => {
    if (staged.current || !hasArrived) return;
    staged.current = true;
    const at = searchParams.get('at')?.split(',').map(Number);
    const bench = SEATS.find((b) => b.id === searchParams.get('seat'));
    // No cleanup: this runs once, and a later render (progress, StrictMode) must not cancel the sitting down or the match.
    // The player's controller mounts only once the colliders are built: a move sent before that is lost, so everything waits a moment
    const later = (ms: number, f: () => void) => window.setTimeout(f, ms);
    if (at && at.length >= 2 && at.every(Number.isFinite)) later(1000, () => movePlayer([at[0], at[3] ?? 1.6, at[1]], at[2] ?? 0, true));
    if (bench) {
      const [x, y, z] = standSpot(bench);
      later(1000, () => movePlayer([x, y + 1.0, z], bench.yaw, true));
      later(2000, () => setSeat(bench));
    }
    if (searchParams.get('play') === 'pens') later(1200, () => startPenFight({ mode: 'solo', tier: 'fresher', pen: penInHand(progress) }));
    if (searchParams.get('play') === 'kutty') later(1500, () => pattani.current.talk());
  }, [hasArrived, searchParams, movePlayer, startPenFight, progress]);

  const handlePlayerMove = useCallback(
    (x: number, y: number, z: number, heading: number) => {
      playerPosRef.current = { x, y, z };
      setHeadingDeg(heading);
      setSpot(spotNear(x, z));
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

  // 'E': get up, open what you stand at, otherwise talk to the nearest student
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!roaming || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.code !== 'KeyE') return;
      if (seat) standUp();
      else if (spot) answer(spot);
      else if (nearestNpc) {
        setSelectedNpc((prev) => (prev?.id === nearestNpc.id ? null : nearestNpc));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nearestNpc, spot, roaming, seat, standUp, answer]);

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
            talkNpcId={!roaming || spot || seat ? null : (nearestNpc?.id ?? null)}
            selectedNpcId={selectedNpc?.id ?? null}
            isTouchDevice={quality.isTouchDevice || forceTouch}
            onSelectNpc={selectNpc}
            livePositionsRef={liveNpcPositionsRef}
            playerPosRef={playerPosRef}
            challenger={atBench ? (mode === 'duo' ? 'idle' : 'away') : !roaming ? 'idle' : spot === 'pens' || seat ? 'quiet' : 'invite'}
          />

          <NewsStandLayer unread={!briefingDoneOn(progress, day)} onOpen={openPaper} />
          <CanteenLayer steam={quality.highDetail} onCanteen={openCanteen} onBoard={openBoard} />
          {!atBench && <PenBenchLayer onOpen={openPens} />}
          <PattaniLayer session={session} onTalk={talkToPattani} onHorn={honkPattani} />

          {session?.plugin.Scene && (
            <session.plugin.Scene
              key={session.nonce}
              session={session}
              paused={busy}
              playerPosRef={playerPosRef}
              liveNpcPositionsRef={liveNpcPositionsRef}
              say={say}
              teleport={movePlayer}
              vitals={vitals}
              tire={tireToday}
              onMatch={bookMatch}
              onFinish={finish}
            />
          )}

          {seat && <SeatScene seat={seat} />}

          <Player
            cameraMode={cameraMode}
            accentColor={profile.color}
            speedBoost={perks.speed}
            jumpBoost={perks.jump}
            spawned={roaming}
            teleportCmd={teleportCmd}
            seat={seat}
            onStandUp={standUp}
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
        visible={roaming && !hudHidden}
        playerPosRef={playerPosRef}
        district={district}
        headingDeg={headingDeg}
        timeLabel={palette.timeLabel}
        lowSpec={lowSpec}
        isTouchDevice={quality.isTouchDevice || forceTouch}
        profile={profile}
        progress={progress}
        day={day}
        spot={seat ? null : spot}
        onSpot={openSpot}
        perks={perks.active}
        vitals={vitals}
        session={session}
        onQuitActivity={quitActivity}
        nearestNpc={roaming && !seat ? nearestNpc : null}
        onToggleLowSpec={handleToggleLowSpec}
        onTeleport={handleTeleport}
        onOpenProfileModal={() => setSpawnModalOpen(true)}
        onInspectNpc={setSelectedNpc}
      />

      <MobileControls
        seated={seat !== null}
        visible={roaming && !hudHidden && (quality.isTouchDevice || forceTouch)}
        nearestNpc={nearestNpc}
        onInteractNpc={setSelectedNpc}
        spot={spot}
        onSpot={openSpot}
      />

      {seat && (
        <SeatOverlay
          key={seat.id}
          seat={seat}
          part={dayPart}
          visible={roaming}
          hudHidden={hudHidden}
          onHideHud={setHudHidden}
          onStandUp={standUp}
          isTouchDevice={quality.isTouchDevice || forceTouch}
        />
      )}

      {session?.plugin.Overlay && !busy && (
        <session.plugin.Overlay
          key={session.nonce}
          session={session}
          vitals={vitals}
          progress={progress}
          day={day}
          player={profile}
          isTouchDevice={quality.isTouchDevice || forceTouch}
          onFinish={finish}
          onLobby={backToLobby}
        />
      )}

      <ProfileDrawer npc={selectedNpc} onClose={() => setSelectedNpc(null)} />

      {openWindow === 'paper' && (
        <Newspaper
          paper={paper}
          day={day}
          progress={progress}
          isTouchDevice={quality.isTouchDevice || forceTouch}
          onRead={markRead}
          onVote={vote}
          onClose={closeWindow}
        />
      )}
      {openWindow === 'canteen' && (
        <CanteenMenu progress={progress} day={day} active={perks.active} vitals={vitals} onOrder={orderSnack} onReadPaper={openPaper} onSeeBoard={openBoard} onClose={closeWindow} />
      )}
      {openWindow === 'board' && <CampusBoard progress={progress} day={day} running={session?.plugin.id ?? null} onStart={pickActivity} onClose={closeWindow} />}
      {openWindow === 'pens' && <PenLobby progress={progress} day={day} vitals={vitals} onPen={chosePen} onStart={startPenFight} onClose={closeWindow} />}

      <Toasts toasts={toasts} onDrop={dropToast} />

      <SpawnModal
        returning={hasArrived}
        progress={progress}
        day={day}
        vitals={vitals}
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
