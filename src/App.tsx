import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { heroEnabled, heroKick } from './core/characters/heroRig';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { KeyboardControls, type KeyboardControlsEntry } from '@react-three/drei';
import { CampusWorld } from './core/world/CampusWorld';
import { ContextRecovery } from './core/scene/ContextRecovery';
import { buildWorldPalette, parseTimeParam, windowWakeAt } from './core/world/palette';
import { setWindowWake } from './core/world/materials';
import { PLAYER_SPAWN, detectDistrict, type DistrictZone } from './core/world/layout';
import { Player, type TeleportCommand } from './core/controller/Player';
import { nextCameraMode, nextLeagueCameraMode, parseCameraMode, type CameraMode } from './core/controller/viewModes';
import { leagueAim } from './core/league/leagueLive';
import { keepLeagueView, readLeagueView } from './core/league/combatFeel';
import { MobileControls } from './core/controller/MobileControls';
import { thumbStick } from './core/controller/sprintStick';
import { CampusNPCs } from './core/npcs/CampusNPCs';
import type { CampusNPC } from './core/npcs/mockRoster';
import {
  detectAutoLowSpec,
  getQualitySettings,
  detectCinema,
  persistGraphics,
  type Graphics,
} from './core/perf/quality';
import { AdaptiveResolution } from './core/perf/AdaptiveResolution';
import { ADAPT_OFF, FRAME_METER, FrameMeter } from './core/perf/FrameMeter';
import { BootCompile } from './core/perf/BootCompile';
import { BASE_EXPOSURE, CINE, cineStage, clockText, installCine } from './teaser/cine';
import { stageMate } from './teaser/mate';
import { seasonPlugin } from './seasons/registry';
import { activeSeasonId, refreshSeason, seasonModes } from './seasons/calendar';
import { SpawnModal, loadSavedProfile, type PlayerProfile } from './ui/SpawnModal';
import { useDailyPaper, useFreshness, usePressDay, useProgress } from './core/data/hooks';
import { daily, editionIsNew, markEditionSeen, seenEdition, watchDaily } from './core/data/dailyLive';
import { formatStandDate } from './core/data/pressDay';
import { topNotice } from './core/net/siteConfig';
import { setBoardSlip, setNewsFront } from './core/world/textures';
import { paidRunsLeft, penInHand } from './core/data/progressRules';
import { NUDGE, POSTCARD_SPOT, markNudge, nudgeSeen, playablesNow } from './core/world/playables';
import { PlayableLayer } from './core/world/PlayableLayer';
import { CANTEEN_STAND, spotNear, type SpotAction, type WindowId } from './core/world/spots';
import { SEATS, VIP_SEAT_ID, freeSlot, seatNear, seatSlot, slotAt, standSpot, type Seat } from './core/world/seats';
import { dayPartOf } from './core/scenic/dayPart';
import { SeatScene } from './core/scenic/SeatScene';
import { sfx } from './core/audio/sfx';
import { SeatOverlay } from './ui/scenic/SeatOverlay';
import { CanteenLayer } from './core/world/CanteenLayer';
import { useActivity } from './core/activities/useActivity';
import { onTaskSignal } from './core/data/taskSignals';
import { wearBits } from './core/data/wardrobe';
import { penFight } from './core/activities/penFight';
import { PenBenchLayer } from './core/activities/penFight/PenBenchLayer';
import type { MatchSetup } from './core/activities/penFight/match';
import type { ActivityPlugin } from './core/activities/types';
import { usePerks } from './core/canteen/usePerks';
import { snackById, type Snack, type SnackId } from './core/canteen/snacks';
import { GIVE_GONE, GIVE_SECONDS, dropHeld, eatHeld, giveHeld, takeSnack } from './core/canteen/carry';
import { isDrink } from './core/canteen/heldSnack';
import { DogLayer, type DogNews } from './core/world/DogLayer';
import { BikeLayer } from './core/world/BikeLayer';
import { SEATS as MOUNT_SEATS, MOUNTS, bikeLive, bikeNear, kindOf, ownKind, standBike, type RideStop } from './core/world/bicycle';
import { DogBrain } from './core/world/dog';
import { HORN_SPOT } from './core/world/pattani';
import type { MatchReport, TwoVoices } from './core/data/types';
import { CanteenMenu } from './ui/canteen/CanteenMenu';
import { CampusBoard } from './ui/CampusBoard';
import { PenLobby } from './ui/penFight/PenLobby';
import { NewsStandLayer } from './core/world/NewsStandLayer';
import { LobbyLayer } from './core/world/LobbyLayer';
import { inLobby, wingAt } from './core/world/build/mainBlock/lobbyPlan';
import type { Wing } from './core/data/mainBlockRooms';
import { PattaniLayer } from './core/world/PattaniLayer';
import { PATTANI_LINES } from './core/world/pattani';
import { cuePattani } from './core/world/pattaniCues';
import { lostElephant } from './core/activities/lostElephant';
import { oruKal } from './core/activities/oruKal';
import { StoneLayer } from './core/activities/oruKal/StoneLayer';
import { beginRun, stoneNear } from './core/activities/oruKal/live';
import { steadiness } from './core/data/freshness';
import { playReaction } from './core/audio/voiceClips';
import { placeLabel, useVibe } from './core/copy/VibeContext';
import { SELFIE_POSES, selfieCamera, selfieOn, selfiePose, selfieRig, setSelfieReach, type CardShot, type SelfiePose, type SelfieShot } from './core/selfie/selfie';
import { CARD_FORMATS, CARD_GROUP, cardFormat, cardPlace, cardRig, restoreSnapMode, snapMode, type CardFormat } from './core/selfie/postcard';
import { SelfieShutter } from './core/selfie/capture';
import { SelfieFlash, SelfieHUD } from './ui/selfie/SelfieHUD';
import { SelfiePreview } from './ui/selfie/SelfiePreview';
import type { SelfieCaption } from './ui/selfie/selfieCard';
import { PostcardPreview } from './ui/selfie/PostcardPreview';
import type { PostcardCaption } from './ui/selfie/postcardCard';
import { SITE_URL } from './core/siteUrl';
import { Newspaper } from './ui/daily/Newspaper';
import { Toasts, useToasts } from './ui/Toasts';
import { CampusHUD } from './ui/CampusHUD';
import { ProfileDrawer } from './ui/ProfileDrawer';
import { DebugOverlay, DebugProbe, type DebugTelemetry } from './ui/DebugOverlay';
import { GuardLayer, type GuardInput } from './core/world/GuardLayer';
import { GuardWatch, type WatchEvent } from './core/world/guardWatch';
import { GATE_LINE, type GuardId } from './core/world/guards';
import { conductTier, idWornOn } from './core/data/conduct';
import { COPY, type Copy } from './core/copy/dictionary';
import { ConductBanner, type BannerShot } from './ui/conduct/ConductBanner';
import type { GameEvent } from './ui/Toasts';
import { PtSirLayer, type CutView, type PtLayerInput } from './core/world/PtSirLayer';
import { SheruLayer } from './core/world/SheruLayer';
import { LOUNGE_MIDDLE, SHERU_AT, SHERU_SELFIE_RANGE, VIP_ON } from './core/world/vipCorner';
import { holdMusicDuck } from './core/audio/musicDuck';
import { MUSIC_DUCKS } from './core/audio/musicManifest';
import { askRain, holdRain } from './core/world/sheru';
import type { PtWarning } from './ui/conduct/PtWarningChip';
import { PtCue } from './ui/conduct/PtCue';
import { ptCallout, type PtSightEvent } from './core/world/ptSight';
import { LAP_COACH, LAP_GATES, LAP_START, PtChase, cooldownSince, cooldownUntil, newCut, ptAlert, ptEligible, ptNightDuty, startCooldown, type PtCooldown, type PtEvent } from './core/world/ptSir';
import { PT_LAP_ID, ptLap } from './core/activities/ptLap';
import { createStore } from './core/activities/store';
import type { ActivityResult } from './core/activities/types';
import { Cutscene } from './ui/cutscene/Cutscene';
import { groundLeague, GROUND_LEAGUE_ID } from './core/league/groundLeague';
import { classroom, CLASSROOM_ID } from './core/classroom/classroom';
import { RIDE_ID, RIDE_PAID, campusRide, type RideOptions } from './core/ride/campusRide';
import { RIDE_ARRIVAL, RIDE_SHADOW, RIDE_STAND } from './core/ride/stand';
import { MOUNT, mountUp } from './core/ride/mount';
import type { MountId } from './core/ride/drive';
import { MOUNT_VIEWS, mountActs, mountHud, nextMountView, rideActs, rideInput, rideReady, type MountView } from './core/ride/rideLive';
import { classActs, classReady, classView, dodgeHud, type ClassOptions } from './core/classroom/classroomState';
import type { DodgeDuelSetup } from './core/classroom/dodgeDuelNet';
import { LOOPBACK_ROOM } from './core/classroom/duelLoopback';
import { classroomMusic } from './core/classroom/classMusic';
import type { ClassView } from './core/classroom/framing';
import { classroomPalette } from './core/classroom/classroomPalette';
import { auditoriumStage, HALL_ID } from './core/auditorium/hall';
import { hallActs, hallHud, hallReady, hallView, HALL_IDLE, type HallOptions } from './core/auditorium/hallState';
import { hallPalette } from './core/auditorium/hallPalette';
import { HYPE } from './core/auditorium/hypeRules';
import { superOver } from './core/activities/superOver';
import { CLASS_DOOR_SPOT } from './core/classroom/classroomLayout';
import { MainBlockTease } from './ui/classroom/MainBlockTease';
import { WarmCards } from './ui/WarmCards';
import { DirectoryWindow } from './ui/mainBlock/DirectoryWindow';
import { LiftWindow } from './ui/mainBlock/LiftWindow';
import { CampusTease } from './ui/CampusTease';
import { SoonNotice } from './ui/SoonNotice';
import { soonNear, type SoonSpot } from './core/world/south/soonSpots';
import { HALL_DOOR_SPOT, busArrival, classNewsSeen, markClassNews, readBus, teaseNear, type TeaseSpot } from './core/world/teases';
import { ARENA_SHADOW, CURTAIN, LEAGUE_RETURN, TEAM_COLOURS, spawnPose } from './core/league/arenaLayout';
import { arenaReady, type CurtainPhase, type LeagueOptions } from './core/league/leagueState';
import { leaguePalette } from './core/league/leaguePalette';
import { LeagueLobby } from './ui/league/LeagueLobby';
import { LeagueCurtain, type CurtainScene } from './ui/league/LeagueCurtain';
import { LeagueHUD } from './ui/league/LeagueHUD';
import { HudEditor } from './ui/league/HudEditor';
import { TitleScreen } from './ui/title/TitleScreen';
import { titleShot, titleStage } from './core/scenic/titleShot';
import { cameraShot } from './core/controller/cameraShot';
import { LookStudio } from './core/scenic/LookStudio';
import { LookSheet } from './ui/LookSheet';
import { FigureSheet } from './ui/FigureSheet';
import { playerLookNow } from './core/characters/heroLook';
import { myFigures, myStyle } from './core/avatar/myFigure';
import { packLook } from './core/data/look';
import { isFigure, toCard, topOf } from './core/data/figure';
import { BootProbe } from './ui/title/BootProbe';
import { startVoteSync } from './core/data/voteSync';
import { hudEditing } from './core/league/hudLayout';
import { useStore } from './core/activities/store';
import { trackAction } from './core/telemetry/sessionTracker';
import { useVisit } from './core/telemetry/useVisit';
import { LiveLayer, type WaveTarget } from './core/presence/LiveLayer';
import { campusEvents, campusNet, crowd, joinCampus, leaveCampus, pinChit, sendAct, sendWave, setCampusAway, setCampusBusy } from './core/presence/campusNet';
import { BELL, BUMP, GIFT_ACT, HOP_ACT, NY_CHEERS, NY_CHEER_ACT, NY_CRACKER_ACT, NY_LANTERN_ACT, OFFER, PHRASE, SAY_SECONDS, YES } from './core/presence/crowd';
import { LOOP as SLEIGH_LOOP, freeSeat as freeSleighSeat, sleighBridge, sleighLive, sleighNow, sleighView } from './seasons/christmas/sleighRide';
import { hopTarget, pillionLive, riderHolds } from './core/presence/pillion';
import { GREET, greetOf, type GreetKind } from './core/presence/greet';
import { GreetInvite } from './ui/GreetInvite';
import { ScreenHelp } from './ui/ScreenHelp';
import { SAY_COOLDOWN, SayBar } from './ui/SayBar';
import { StandoffSnap } from './ui/StandoffCallout';
import { EMOTE_KINDS, EMOTE_SECONDS, standoffBearings, type EmoteKind } from './core/presence/emotes';
import { emoteWorld, myStandoff } from './core/presence/emoteHere';
import { standInFriends } from './core/presence/emoteMates';
import { isPreviewHost } from './core/net/host';
import { AFTER_RAIN, SAMPLE_WEATHER, type WeatherKind } from './core/weather/forecast';
import { weatherLook } from './core/weather/look';
import { startWeather, weatherNow } from './core/weather/weatherLive';
import { frame } from './core/scene/frame';
import { WeatherLayer } from './core/weather/WeatherLayer';
import { blockLod } from './core/world/build/mainBlock/mainBlockLOD';
import { surveyShot } from './core/world/surveyCamera';
import { liveBody, liveSeat, npcWavesBack, playerAct, playerActAgo, playerWear, helmetOn, santaHat, startEmote, startSay, startWave } from './core/presence/flair';
import { LiveCard } from './ui/LiveCard';
import { ChatSheet } from './ui/chat/ChatSheet';
import { OverlayBoundary } from './ui/OverlayBoundary';
import { chatConfig, isMuted, loadChatConfig, takeNote } from './core/chat/chatClient';
import { listenToRoom } from './core/chat/roomChat';
import { RoomChat, RoomTicker } from './ui/chat/RoomChat';
import { castHype } from './core/data/hype';
import { FULL_CHAT_CARD } from './core/data/hypeBook';
import { FESTIVE_PAY, HAT_SECONDS, WISH_ARRIVAL, festive, festivePlace, readWish } from './seasons/festive';
import { FestiveCard, FriendWishBanner, SnapOverlay } from './ui/festive/FestiveCard';
import { ParcelWindow, type ParcelView } from './ui/festive/ParcelWindow';
import { openedParcel, parcelDay, readParcel, xmasFun, xmasFunOn, xmasYear } from './seasons/christmas/fun';
import { DESK_ARRIVAL, DESK_SPOT } from './core/world/build/mainBlock/lobbyPlan';
import { CelebrateBar, type CelebratePick } from './ui/festive/CelebrateBar';
import { NewYearCountdown } from './ui/festive/NewYearCountdown';
import { CheersMoment } from './ui/festive/CheersMoment';
import { TomorrowWindow } from './ui/festive/TomorrowWindow';
import { NoDuesWindow } from './ui/festive/NoDuesWindow';
import type { NoDues } from './ui/festive/nyCards';
import { CHAI, CHAI_ME, ChaiCheers, cheersShot, type Clink } from './seasons/newYear/cheers';
import { RESOLUTION_IDS, receptionOf } from './seasons/newYear/reception';
import { ARREARS, ARREARS_ID, SLIP_IDS, arrearsCaught } from './core/activities/arrears';
import { arrearRun, arrearsOf } from './core/activities/arrearRun';
import { proxySky } from './core/scene/proxySky';
import { newYear, nyHere, nyLocal, nyMoment, nyPhase, rehearse, watchNyPhase } from './seasons/newYear/bridge';
import { NY, REHEARSAL, nyLive as nyPartyOn, nyTarget } from './seasons/newYear/schedule';
import { LANTERN, NyLimiter, crackerSpot } from './seasons/newYear/sky';
import { pongal, pongalPlace } from './seasons/pongal/bridge';
import { CHEER_SECONDS, palanAt, pongalDayAt, pongalYearAt } from './seasons/pongal/days';
import { countLantern } from './core/data/lanterns';
import { livePlayer } from './core/controller/livePlayer';
import { PLAYER_REST_HEIGHT, ownHands } from './core/characters/AvatarKit';
import { serverNow, syncServerClock } from './core/net/serverClock';
import { DUEL_JOIN_MS, DUEL_LEFT_MS, hostDuel, joinDuel, joinRoom, pickSeat, squad, squadClose, squadReset, startSquadMatch, validCode } from './core/league/squad';
import { duelSelf, duels } from './core/duel/duelLive';
import { DuelBar } from './ui/DuelBar';
import { DuelWait } from './ui/league/DuelWait';
import { fullscreenOnTouch } from './core/fullscreen';
import { setChimes, setRain, useWorldAmbience, type WorldScene } from './core/audio/worldAmbience';
import { pickMusic, useSoundtrack } from './core/audio/soundtrack';
import { useSheetFocus } from './ui/hudFocus';
import { startUpdateCheck, typingNow, updateDemoAllowed } from './core/pwa/updateCheck';
import { UpdatePill } from './ui/UpdatePill';
import { MountHUD } from './ui/ride/MountHUD';
import { SURE_FOR, sureHome } from './ui/ride/WayCard';
import { outNow, outside } from './core/highway/outside';
import { loadHighway } from './core/highway/prepare';

/** The picture and the sounds of riding about the campus, its own chunk. Without it (a dead connection) one rides all the same, seen by the follow camera */
const loadMountScene = () => import('./core/ride/MountScene');
const MountScene = lazy(() => loadMountScene().catch(() => ({ default: () => null })));
/** The road past the Arch Gate and down NH332 (core/highway), its own chunk, fetched piece by piece once somebody rides or walks towards the arch (prepare.ts). Without it the gate stays shut */
const HighwayLayer = lazy(() => loadHighway().catch(() => ({ default: () => null })));
/** It is laid once a rider is this far south, or somebody on foot can see out through the open gap; and taken up again well north of that */
const ROAD_FROM = { riding: 60, walking: 164, gone: 40, soon: 112 } as const;
/** Back from out there: just inside the Arch Gate, the campus ahead */
/** Nothing near the player casts a shadow out there: the sun's map is left alone, drawn once over the empty land */
const ROAD_SHADOW = { x: -39, z: 190, half: 30 } as const;
/** The open gap in the barricades by the gate */
const GAP = { x: -37.9, z: 183.2 } as const;
const HOME = { position: [-38.5, 1.2, 173.2] as [number, number, number], yaw: 0 };

const KEYBOARD_MAP: KeyboardControlsEntry[] = [
  { name: 'forward', keys: ['ArrowUp', 'KeyW'] },
  { name: 'backward', keys: ['ArrowDown', 'KeyS'] },
  { name: 'leftward', keys: ['ArrowLeft', 'KeyA'] },
  { name: 'rightward', keys: ['ArrowRight', 'KeyD'] },
  { name: 'jump', keys: ['Space'] },
  { name: 'run', keys: ['ShiftLeft', 'ShiftRight'] },
];

/** Ground League staging for the shots: `?clock=5` (seconds to play), `?gear=paper|bottle|balloon`, `?firing=1`, `?duck=1` */
function leagueShotOptions(): Partial<LeagueOptions> {
  if (typeof window === 'undefined') return {};
  const q = new URLSearchParams(window.location.search);
  const out: Partial<LeagueOptions> = {};
  if (q.get('team') === 'orange') out.team = 'orange';
  const clock = Number(q.get('clock'));
  if (q.has('clock') && Number.isFinite(clock) && clock > 0) out.clock = clock;
  const gear = q.get('gear');
  if (gear === 'paper' || gear === 'bottle' || gear === 'balloon') out.gear = gear;
  if (q.get('firing') === '1') out.firing = true;
  if (q.get('duck') === '1') out.duck = true;
  if (q.get('down') === '1') out.down = true;
  if (q.get('feed') === 'demo') out.feedDemo = true;
  return out;
}

/** The title screen's hour at the gate (IST): the blocks lit, the stars out */
const TITLE_HOUR = '20:40';

/** The page's link as the test links below read it: `?view=`, `?debug`, `?ride=`, `?id=` and `?dog=`. Empty on the live site, where they do nothing */
/** The third graphics choice's own chunk; without it (offline, an old build) High is what it was */
const Cinema = lazy(() =>
  import('./core/scene/Cinema').catch(() => {
    frame.wanted = false;
    return { default: () => null };
  })
);
const TEST_PARAMS = new URLSearchParams(typeof window !== 'undefined' && isPreviewHost() ? window.location.search : '');
const MOUNT_VIEW: MountView | undefined = MOUNT_VIEWS.find((v) => v === TEST_PARAMS.get('seen'));
/** A ride's views under the names the campus has for them */
const campusViewOf = (view: MountView): CameraMode => (view === 'chase' ? 'third' : view);

export function App() {
  const searchParams = useMemo(
    () => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : ''),
    []
  );
  /** `?autospawn` (the shots and films arrive without the title screen): Preview and local hosts only, as `?seat=` and `?season=` are */
  const autospawn = useMemo(() => isPreviewHost() && searchParams.has('autospawn'), [searchParams]);
  const debugEnabled = TEST_PARAMS.has('debug');
  const showSatelliteOverlay = TEST_PARAMS.get('debug') === 'map';
  // `?cine=1`: the trailer's timelapse moves the hour (`cineStage.hour`); everywhere else the hour is the IST clock, or `?time=` on Preview and local hosts
  const [cineTime, setCineTime] = useState<string | null>(null);
  const timeParam = cineTime ?? (isPreviewHost() ? searchParams.get('time') : null);
  const forceTouch = searchParams.get('touch') === '1';

  // The season by the calendar and Supabase's switches (seasons/calendar.ts): looked at again when the switches come in and as the date turns
  const activeSeason = seasonPlugin(useStore(activeSeasonId));
  useEffect(() => {
    const off = seasonModes.subscribe(refreshSeason);
    const timer = window.setInterval(refreshSeason, 30_000);
    refreshSeason();
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, []);
  // The weather outside (core/weather): the forecast's hour over the campus and the highway. The films and any page with `?time=` keep a fair
  // sky unless `?weather=` names one (Preview and local only), so a picture taken twice is the same picture
  const [sampleWeather] = useState(() => (TEST_PARAMS.get('weather') === 'after' ? AFTER_RAIN : (SAMPLE_WEATHER[TEST_PARAMS.get('weather') as WeatherKind] ?? null)));
  const liveWeather = !sampleWeather && !CINE && !timeParam;
  useEffect(() => {
    if (!liveWeather) return;
    return startWeather();
  }, [liveWeather]);
  const forecast = useStore(weatherNow);
  const weather = sampleWeather ?? (liveWeather ? forecast : null);
  const weatherId = weather ? `${weather.kind},${weather.cloud},${weather.rain},${weather.wet},${weather.fog},${weather.wind}` : '';
  // the light changes with the weather, never with the thermometer
  const skyWeather = useMemo(() => weather, [weatherId]);
  const palette = useMemo(
    () => weatherLook(buildWorldPalette(timeParam, activeSeason.palettePatch, { cinematic: CINE }), skyWeather),
    [timeParam, activeSeason.palettePatch, skyWeather]
  );

  const dayPart = useMemo(() => dayPartOf(parseTimeParam(timeParam).hourFloat), [timeParam]);

  const [graphics, setGraphicsNow] = useState<Graphics>(() => (detectAutoLowSpec() ? 'smooth' : detectCinema() ? 'cinema' : 'high'));
  const lowSpec = graphics === 'smooth';
  const quality = useMemo(() => getQualitySettings(lowSpec, graphics === 'cinema'), [lowSpec, graphics]);
  frame.wanted = quality.cinema;

  const [profile, setProfile] = useState<PlayerProfile>(() => loadSavedProfile());
  const [spawnModalOpen, setSpawnModalOpen] = useState<boolean>(
    () => !autospawn
  );
  const [hasArrived, setHasArrived] = useState(() => autospawn);
  const [district, setDistrict] = useState<DistrictZone>(() => detectDistrict(PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2]));
  /** in the main block's lobby (mainBlock/lobbyPlan.ts): the HUD names the place, the minimap comes closer and shows its plan */
  const [indoors, setIndoors] = useState(false);
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const [nearestNpc, setNearestNpc] = useState<CampusNPC | null>(null);
  const [selectedNpc, setSelectedNpc] = useState<CampusNPC | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>(() => parseCameraMode(TEST_PARAMS.get('view')));
  /** In a Ground League match only Shoulder and Eyes: the view key and button toggle the two */
  const cycleCameraMode = useCallback(
    () =>
      setCameraMode((m) => {
        if (!leagueRef.current) return nextCameraMode(m);
        const next = nextLeagueCameraMode(m);
        keepLeagueView(next); // the next match opens the same way (combatFeel.ts)
        return next;
      }),
    []
  );
  /** The campus's own view, back after a match (which opens in Eyes, or whichever view this player last chose there) */
  const campusView = useRef<CameraMode>('third');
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
  /** `?day=YYYY-MM-DD`: that day's edition (and its once-a-day rewards again), Preview and local hosts only */
  const dayParam = isPreviewHost() ? searchParams.get('day') : null;
  const day = usePressDay(dayParam);
  const paper = useDailyPaper(day);
  // Today's edition, concept and announcements (core/data/dailyLive.ts, docs/DAILY_AUTOPILOT.md): on the stands' posters, the campus board's
  // slip, the Digital Board and in the paper
  useEffect(() => {
    return watchDaily(dayParam);
  }, [dayParam]);
  const today = useStore(daily);
  const paperNew = editionIsNew(today, useStore(seenEdition));
  const announced = useStore(topNotice);
  // Campus Conduct moves show as a stamp, not a toast; a finished briefing also counts towards it
  const [banner, setBanner] = useState<BannerShot | null>(null);
  const bannerTurns = useRef<Record<string, number>>({});
  const bannerKey = useRef(0);
  const conductRef = useRef<(reason: 'paper') => void>(() => {});
  const onProgressEvents = useCallback(
    (events: GameEvent[]) => {
      const rest: GameEvent[] = [];
      for (const e of events) {
        if (e.type === 'snack') continue; // the canteen's hand-off shows the purchase; the snack speaks when it is eaten
        if (e.type === 'conduct') {
          const turn = bannerTurns.current[e.reason] ?? 0;
          bannerTurns.current[e.reason] = turn + 1;
          setBanner({ key: ++bannerKey.current, reason: e.reason, delta: e.delta, turn });
        } else rest.push(e);
        if (e.type === 'briefing-done') window.setTimeout(() => conductRef.current('paper'), 0);
      }
      if (rest.length) pushToasts(rest);
    },
    [pushToasts]
  );
  const dropBanner = useCallback(() => setBanner(null), []);
  const {
    progress, ready, markRead, vote, buy, drink, win, gift, tire, chosePen, playMatch, conduct, putOnId, takeOffId, modelBonus,
    ensureToday, task, buyWearable, toggleWearable,
  } = useProgress(onProgressEvents);
  conductRef.current = (reason) => conduct(day, reason);
  // Today on Campus (data/dailyTasks.ts): the day's three are picked once the paper is in (there is a fresh edition every day), or after a few
  // seconds without it, and then the paper is not asked for (a feed that will not load must not hold the day up). Tasks whose moment is in the scene come in through taskSignals.ts
  const [paperWait, setPaperWait] = useState(true);
  useEffect(() => {
    setPaperWait(true);
    const id = window.setTimeout(() => setPaperWait(false), 6000);
    return () => window.clearTimeout(id);
  }, [day]);
  const paperFresh = today !== null;
  useEffect(() => {
    if (ready && (paperFresh || !paperWait)) ensureToday(day, paperFresh);
  }, [ready, paperWait, paperFresh, day, ensureToday]);
  useEffect(() => onTaskSignal((id) => task(day, id)), [task, day]);
  // The wardrobe dresses all three characters (not the old body of `?hero=0`); other players see it through the card
  const wear = heroEnabled() ? wearBits(progress) : 0;
  useEffect(() => {
    playerWear.set(wear);
  }, [wear]);
  const idWorn = idWornOn(progress, day);
  const tier = conductTier(progress.conduct.score);
  const freshness = useFreshness(progress, day);

  const playerPosRef = useRef({ x: PLAYER_SPAWN.position[0], y: PLAYER_SPAWN.position[1], z: PLAYER_SPAWN.position[2] });

  /** Where E opens something: a news stand, the canteen counter, the campus board */
  const [spot, setSpot] = useState<SpotAction | null>(null);
  /** On a West Parking cycle, and next to one that can be taken (world/bicycle.ts) */
  const [riding, setRiding] = useState(false);
  /** The road past the arch is laid (HighwayLayer); 1 the player is out on it, 2 out of sight of the campus, which then rests but for its sky */
  const [roadOn, setRoadOn] = useState(false);
  const [nearArch, setNearArch] = useState(false);
  const outOn = useStore(outNow);
  /** On foot at the open gap in the barricades: a word on whose road that is */
  const atGapRef = useRef(() => {});
  const [bikeHere, setBikeHere] = useState<MountId | null>(null);
  /** Riding doubles (presence/pillion.ts): the rider whose back seat this player sits on, and the rider near enough to hop on behind */
  const [pillion, setPillion] = useState<string | null>(null);
  const [hopHere, setHopHere] = useState<string | null>(null);
  /** On Santa's sleigh (seasons/christmas/sleighRide.ts); flown a lap already this visit (Fly Again); the lap the gift was dropped on */
  const [onSleigh, setOnSleigh] = useState(false);
  const [flewSleigh, setFlewSleigh] = useState(false);
  const [sleighGiftLap, setSleighGiftLap] = useState(-1);
  const sleigh = useStore(sleighView);
  const [openWindow, setOpenWindow] = useState<WindowId | null>(null);
  /** The bench the player sits on, and whether they cleared the screen for a picture */
  const [seat, setSeat] = useState<Seat | null>(null);
  // the others on the channel are told which bench and which place on it (crowd.ts SEAT_BENCH), so they sit down beside, not on, the player
  useEffect(() => {
    liveSeat.bench = seat ? SEATS.findIndex((b) => b.id === seat.id) : -1;
    liveSeat.slot = seat ? seat.slot : -1;
  }, [seat]);
  useEffect(() => {
    if (seat) task(day, 'sit');
  }, [seat, task, day]);
  const [hudHidden, setHudHidden] = useState(false);
  const standUp = useCallback(() => {
    setSeat(null);
    setHudHidden(false);
  }, []);
  /** A match has the whole screen: a stray tap must not open a window over it */
  const onStage = useRef(false);
  const open = useCallback((which: WindowId) => {
    if (onStage.current) return;
    // Ground League has no window of its own: the walk onto the pitch opens its Squad Lobby there
    if (which === 'league') return league.current.enter();
    setSelectedNpc(null);
    setOpenWindow(which);
  }, []);
  /** Clipping the ID on needs the guards, set up further down */
  const wearIdRef = useRef<() => void>(() => {});
  /** The courtyard's photo spot needs the camera, set up further down */
  const postcardRef = useRef<() => void>(() => {});
  /** Feeding and patting Biscuit need the snack in hand and the toasts, set up further down */
  const dogActs = useRef({ feed: () => {}, pat: () => {} });
  /** Prof. Bora's horn and a word with him need the errand and the toasts, set up further down */
  const pattani = useRef({ honk: () => {}, talk: () => {} });
  const honkPattani = useCallback(() => pattani.current.honk(), []);
  const talkToPattani = useCallback(() => pattani.current.talk(), []);
  /** Sheru Bhai's corner: Make It Rain and the Petition Box need the toasts, set up further down */
  const sheruActs = useRef({ rain: () => {}, petition: () => {} });
  /** The Secret Santa Parcel (seasons/christmas/fun.ts): whose it is, and the day's own at the Main Block's reception */
  const [parcelView, setParcelView] = useState<ParcelView>({ kind: 'mine' });
  const openDesk = useCallback(() => {
    sfx.unlock();
    setParcelView({ kind: 'mine' });
    open('parcel');
  }, [open]);
  /** Tomorrow's MVIT Daily, at the same reception from Dec 30 (seasons/newYear/reception.ts) */
  const openPress = useCallback(() => {
    sfx.unlock();
    trackAction('daily');
    open('tomorrow');
  }, [open]);
  const answer = useCallback(
    (which: SpotAction) => {
      if (which === 'wear-id') return wearIdRef.current();
      if (which === 'horn') return honkPattani();
      if (which === 'pattani') return talkToPattani();
      if (which === 'feed') return dogActs.current.feed();
      if (which === 'pat') return dogActs.current.pat();
      if (which === 'rain') return sheruActs.current.rain();
      if (which === 'petition') return sheruActs.current.petition();
      if (which === 'canteen') return openCanteen();
      if (which === 'classroom') return classroomRef.current.enter();
      if (which === 'rush') return rideRef.current.enter();
      if (which === 'cricket') return cricketRef.current();
      if (which === 'postcard') return postcardRef.current();
      if (which === 'ride' || which === 'ride-scooter' || which === 'ride-auto' || which === 'ride-moto') return void cycleActs.current.mount();
      if (which === 'get-off' || which === 'ride-home') return cycleActs.current.end('off');
      if (which === 'hop-on') return pillionActs.current.on();
      if (which === 'hop-off') return pillionActs.current.off('off');
      if (which === 'sleigh-board' || which === 'sleigh-again') return sleighActs.current.board();
      if (which === 'sleigh-off') return sleighActs.current.off('off');
      if (which === 'sleigh-gift') return sleighActs.current.gift();
      if (which === 'celebrate') return celebrateActs.current.toggle();
      if (which === 'pongal') return shoutPongal.current();
      if (which === 'wish' || which === 'bell') {
        if (onStage.current) return;
        sfx.unlock();
        return festive.light();
      }
      if (which === 'parcel') return openDesk();
      if (which === 'tomorrow') return openPress();
      if (which !== 'sit') return open(which);
      const { x, z } = playerPosRef.current;
      const bench = seatNear(x, z);
      if (!bench || onStage.current) return;
      sfx.unlock(); // this runs inside a tap or a key press, which is when a browser allows sound
      // a place of its own on the bench: the middle of an empty one, beside whoever sits there already (they told us where, or they sit where
      // their body is)
      const index = SEATS.findIndex((b) => b.id === bench.id);
      const taken = new Set<number>();
      for (const p of crowd.people.values())
        if (p.placed && p.sit && !p.away && !p.pillion) {
          if (p.bench === index && p.slot >= 0) taken.add(p.slot);
          else if (p.bench < 0 && Math.hypot(p.x - bench.x, p.z - bench.z) < bench.spacing * (bench.slots - 1) / 2 + 0.45) taken.add(slotAt(bench, p.x, p.z));
        }
      const place = freeSlot(bench, taken, x, z);
      if (!place) {
        sayCopy((c) => ({ title: c.scenic.full, body: '' }));
        return;
      }
      setSelectedNpc(null);
      setSeat(place);
    },
    [open, openDesk, openPress, honkPattani, talkToPattani]
  );
  const openPaper = useCallback(() => open('paper'), [open]);
  // read: the NEW dot on the stands goes when the paper is closed
  useEffect(() => {
    if (openWindow === 'paper') return () => markEditionSeen();
  }, [openWindow]);
  /** At the counter (E, the action button or a tap on the stall): a step back and face it first, then the menu */
  const openCanteen = useCallback(() => {
    if (onStage.current) return;
    const { x, z } = playerPosRef.current;
    const [sx, , sz] = CANTEEN_STAND.position;
    if (Math.hypot(x - sx, z - sz) < 3.2 && Math.hypot(x - sx, z - sz) > 0.25) standAtCounter.current();
    open('canteen');
  }, [open]);
  const standAtCounter = useRef(() => {});
  /** The West Parking cycles (below): on and off, for the action button and E */
  const cycleActs = useRef<{ mount: (which?: number) => boolean; end: (stop: RideStop) => void }>({ mount: () => false, end: () => {} });
  const pillionActs = useRef<{ on: () => void; off: (why: 'off' | 'rider' | 'gone' | 'scene' | 'travel') => void }>({ on: () => {}, off: () => {} });
  const sleighActs = useRef<{ board: () => void; off: (why: 'off' | 'landed' | 'scene' | 'travel') => void; gift: () => void }>({ board: () => {}, off: () => {}, gift: () => {} });
  /** New Year's Celebrate bar (below) */
  const celebrateActs = useRef({ toggle: () => {} });
  /** The shout at Pongal's clay pot (below) */
  const shoutPongal = useRef(() => {});
  const openBoard = useCallback(() => open('board'), [open]);
  const openPens = useCallback(() => open('pens'), [open]);
  /** In the main block's lobby: the directory board and the twin lifts, by E, the action button or a tap on the thing itself */
  const openDirectory = useCallback(() => open('directory'), [open]);
  const openLift = useCallback(() => open('lift'), [open]);
  const openSpot = useCallback(() => shownSpotRef.current && answer(shownSpotRef.current), [answer]);
  const shownSpotRef = useRef<SpotAction | null>(null);
  const closeWindow = useCallback(() => setOpenWindow(null), []);
  const selectNpc = useCallback((npc: CampusNPC) => {
    if (selfieOn.get()) return; // a tap while framing a selfie is part of the drag
    if (npc.opens) open(npc.opens);
    else if (!onStage.current) setSelectedNpc(npc);
  }, [open]);
  /** PT Sir's cut-scene has the screen (world/ptSir.ts) */
  const [cutOn, setCutOn] = useState(false);
  /** The curtain between campus and Ground League's arena (core/league): closing, held while the worlds swap, opening */
  const [curtain, setCurtain] = useState<CurtainPhase>('off');
  const [curtainBack, setCurtainBack] = useState(false);
  /** Whose card the curtain shows: Ground League's or the classroom's */
  const [curtainScene, setCurtainScene] = useState<CurtainScene>('league');
  /** The look editor (ui/LookSheet.tsx): the player in front of the lens on campus. What the others see is sent once it closes, not at every tap */
  const [lookOpen, setLookOpen] = useState(false);
  const ownLook = useStore(playerLookNow);
  const ownFigures = useStore(myFigures);
  /** the part of the campus card that says what this player looks like: the girl's and the neutral character's top goes as the card's colour */
  const dressed = useMemo(() => {
    const { style, color } = profile;
    if (!isFigure(style)) return { style, colour: color, look: packLook(ownLook) };
    return { style, colour: topOf(ownFigures[style], color), look: toCard(style, ownFigures[style]) };
  }, [profile, ownLook, ownFigures]);
  const [sentLook, setSentLook] = useState(dressed);
  useEffect(() => {
    if (!lookOpen) setSentLook(dressed);
  }, [lookOpen, dressed]);
  useEffect(() => {
    myStyle.set(profile.style);
  }, [profile.style]);
  const closeLook = useCallback(() => setLookOpen(false), []);
  /** A window, the cut-scene or the curtain covers the campus: the player waits and the HUD steps aside */
  const busy = spawnModalOpen || lookOpen || openWindow !== null || cutOn || curtain !== 'off';
  // Windows, matches and benches let go of the thumb stick in MobileControls, the map in CampusHUD. A student's card does it here
  useEffect(() => {
    if (selectedNpc) thumbStick.release();
  }, [selectedNpc]);

  // Canteen snacks: paid for at the counter, handed over, then carried (canteen/carry.ts) until eaten or shared with Biscuit
  const perks = usePerks(busy);
  const { eat } = perks;
  const [held, setHeld] = useState<SnackId | null>(null);
  /** Right next to Biscuit: the action button feeds or pats it (DogLayer) */
  const [dogNear, setDogNear] = useState(false);
  const orderSnack = useCallback((snack: Snack) => {
    const paid = buy(day, snack.id, snack.price);
    if (paid) {
      sfx.unlock(); // inside a tap or a key press
      sfx.coins();
    }
    return paid;
  }, [buy, day]);
  /** Its boost, its freshness (juices) and its line. `swapped`: finished in a hurry because a new one is coming over the counter */
  const finishSnack = useRef<(id: SnackId, swapped?: boolean) => void>(() => {});
  const vitals = useMemo(() => ({ freshness, steady: perks.steady }), [freshness, perks.steady]);

  // Errands and matches (core/activities)
  const { vibe } = useVibe();
  // today on the stands' posters and on the campus board's slip (the textures are painted again, nothing is built)
  useEffect(() => {
    if (!today) return;
    const words = COPY[vibe].daily.today;
    setNewsFront({ headline: today.edition.headline, date: formatStandDate(today.edition.date), number: `No. ${today.edition.number}`, fresh: paperNew ? words.fresh : '' });
    const note = today.notices[0] ?? announced;
    setBoardSlip(note ? { title: words.slip, text: note.text } : { title: formatStandDate(today.edition.date), text: today.edition.headline });
  }, [today, paperNew, announced, vibe]);
  /** PT Sir's lap books its own result (conduct, cooldown, his reaction): set up further down */
  const ptLapEnded = useRef<(result: ActivityResult) => void>(() => {});
  /** Arrear Clearance: its certificate and PT Sir's way home, set up further down */
  const arrearsEnded = useRef<(result: ActivityResult) => void>(() => {});
  const { session, start, finish } = useActivity((plugin, result) => {
    if (plugin.id === PT_LAP_ID) return ptLapEnded.current(result);
    if (plugin.id === ARREARS_ID) return arrearsEnded.current(result);
    if (result.outcome === 'won' && plugin.id === lostElephant.id) {
      playReaction('quest/win', vibe);
      window.setTimeout(() => conduct(day, 'kutty'), 0);
    }
    if (result.outcome === 'won') win(day, plugin.id, result.seconds, plugin.reward ?? { coins: 0, paidPerDay: 0 });
    else if (result.outcome === 'lost') pushToasts([{ type: 'activity-lost', reason: result.reason }]);
  });
  const immersive = session?.plugin.immersive === true;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  // Oru Kal (activities/oruKal): the first kick off the chalk cross starts it, if nothing else is running. Kick on a phone is a button
  const nearStone = useStore(stoneNear);
  const kickOff = useCallback(() => {
    if (sessionRef.current || onStage.current) return false;
    start(oruKal);
    return true;
  }, [start]);
  const kickNow = useCallback(() => {
    sfx.unlock(); // inside a tap
    heroKick();
  }, []);
  /**
   * A scene of its own has the screen (Ground League, the classroom): the campus sleeps but for the plugin's shell (`skyline` or `indoor`),
   * its people, stands, guards, dog, PT Sir and seasonal layers step out, no spot answers and nobody on the channel sees the player
   */
  const shell = session?.plugin.hibernate ?? null;
  const asleep = shell !== null;
  const asleepRef = useRef(asleep);
  asleepRef.current = asleep;
  /** Ground League runs: the arena has the ground, with its night palette, shadow square, HUD, camera modes and music */
  const leagueOn = session?.plugin.id === GROUND_LEAGUE_ID;
  const leagueRef = useRef(leagueOn);
  leagueRef.current = leagueOn;
  /** The Main Block classroom has the screen (core/classroom): its morning light, its overlay, the curtain's class card */
  const classOn = session?.plugin.id === CLASSROOM_ID;
  /** The MVIT Auditorium has the screen (core/auditorium): its Culturals evening, its overlay, the curtain's hall card */
  const hallOn = session?.plugin.id === HALL_ID;
  /** The Campus Ride has the screen (core/ride): the campus in its 8:25 light, the chase music, one shadow square over all of the route */
  const rideOn = session?.plugin.id === RIDE_ID;
  /** Ground League's Squad Lobby is up on the pitch (before a match, or back from one) */
  const room = useStore(squad);
  const lobbyOn = leagueOn && room.phase === 'lobby';
  /** Ground League's Custom HUD editor is open (from the lobby or the match menu); it closes with the arena */
  const hudEditOn = useStore(hudEditing);
  useEffect(() => {
    if (!leagueOn) hudEditing.set(false);
  }, [leagueOn]);
  const nightPalette = useMemo(() => leaguePalette(activeSeason.palettePatch), [activeSeason.palettePatch]);
  const classPalette = useMemo(() => classroomPalette(activeSeason.palettePatch), [activeSeason.palettePatch]);
  const stagePalette = useMemo(() => hallPalette(activeSeason.palettePatch), [activeSeason.palettePatch]);
  const ridePalette = useMemo(() => buildWorldPalette('08:25', activeSeason.palettePatch), [activeSeason.palettePatch]);
  /** The live title screen at the gate, before the first arrival: at night unless the URL names an hour */
  const titleOn = spawnModalOpen && !hasArrived;
  // A newer build (core/pwa/updateCheck.ts, no service worker): one clean reload while still on the title screen (nothing started, nothing
  // typed), the pill anywhere else, never a reload in campus, a game, a duel or a window. `?update=1` shows the pill for the pictures only (Preview
  // and local: never on the live site)
  const updateOnTitle = useRef(false);
  updateOnTitle.current = titleOn && !session;
  const [updateFound] = useState(() => createStore<string | null>(searchParams.get('update') === '1' && updateDemoAllowed(window.location.hostname) ? '/assets/index-shown.js' : null));
  useEffect(() => {
    if (updateFound.get()) return;
    const run = startUpdateCheck(() => ({ onTitle: updateOnTitle.current, typing: typingNow() }), updateFound);
    return run.stop;
  }, [updateFound]);
  const titlePalette = useMemo(() => buildWorldPalette(timeParam ?? TITLE_HOUR, activeSeason.palettePatch), [timeParam, activeSeason.palettePatch]);
  const worldPalette = leagueOn ? nightPalette : classOn ? classPalette : hallOn ? stagePalette : rideOn ? ridePalette : titleOn ? titlePalette : palette;
  // The windows wake by the live IST clock, not the hour the page loaded at (that froze a few rooms mid-blink for good). Only on the live
  // palette: `?time=`, the films, the title's night and the arena keep their own hour's wake. A uniform, no React state; every 5 s also
  // puts it back after a scene rebuild re-applies the palette
  useEffect(() => {
    if (timeParam || worldPalette !== palette) return;
    const tick = () => !proxySky.live && setWindowWake(windowWakeAt(parseTimeParam(null).hourFloat));
    tick();
    const id = window.setInterval(tick, 5000);
    return () => window.clearInterval(id);
  }, [timeParam, worldPalette, palette]);
  // the title borrows the camera to frame the avatar at the gate (and turns the body to it); entering gives both back
  useEffect(() => {
    if (!titleOn) return;
    titleStage.on = true;
    const frame = () => {
      cameraShot.current = titleShot(window.innerWidth / Math.max(1, window.innerHeight));
    };
    frame();
    window.addEventListener('resize', frame);
    return () => {
      window.removeEventListener('resize', frame);
      titleStage.on = false;
      cameraShot.current = null;
    };
  }, [titleOn]);
  // `?survey=` (Preview and local only; world/surveyCamera.ts): the camera stands where the main block was measured from, such as the 2017 photo's.
  // It shows the block in full from any distance; `&lod=mid|far` shows one of its lighter levels instead, `&lod=auto` lets the distance choose
  useEffect(() => {
    const shot = isPreviewHost() && hasArrived ? surveyShot(searchParams.get('survey')) : null;
    if (!shot) return;
    const lod = searchParams.get('lod');
    blockLod.force = lod === 'auto' ? null : lod === 'mid' || lod === 'far' ? lod : 'near';
    cameraShot.current = shot;
    return () => {
      blockLod.force = null;
      cameraShot.current = null;
    };
  }, [hasArrived, searchParams]);
  // Every errand and every match starts from standing
  useEffect(() => {
    if (session?.nonce) thumbStick.release();
  }, [session?.nonce]);
  onStage.current = immersive;
  /** The player walks: no window is open and no match has the screen */
  const roaming = !busy && !immersive;
  /** Holiday Snap: the HUD is off without a bench, for a clean picture at the tree */
  const snapping = hudHidden && !seat && roaming;
  const mode = (session?.memory.options as Partial<MatchSetup> | undefined)?.mode;
  const atBench = session?.plugin.id === penFight.id;
  const startArrears = useRef<() => void>(() => {});
  /** From the board. An activity with choices to make shows its lobby first */
  const pickActivity = useCallback(
    (plugin: ActivityPlugin) => {
      if (plugin.id === GROUND_LEAGUE_ID) return league.current.enter();
      if (plugin.id === HALL_ID) return hallRef.current.enter();
      if (plugin.id === RIDE_ID) return rideRef.current.enter();
      if (plugin.lobby) return setOpenWindow(plugin.lobby);
      if (plugin.id === ARREARS_ID) return startArrears.current();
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
  const bookMatch = useCallback(
    (report: MatchReport) => {
      const payout = playMatch(day, report);
      if (report.mode === 'solo') conduct(day, 'fair-play'); // played to the end
      return payout;
    },
    [playMatch, conduct, day]
  );
  const quitActivity = useCallback(() => finish({ outcome: 'lost', reason: 'quit' }), [finish]);
  const say = useCallback((title: TwoVoices, body: TwoVoices) => pushToasts([{ type: 'say', title, body }]), [pushToasts]);
  /**
   * Once per device, a few seconds after arriving on campus: "New: Last Bench Dodge at the Main Block doors", one line. Not in shots or films
   * (`autospawn` without `news=1`, `?cine=1`), and never once the classroom has been found (enterClass marks it)
   */
  const newsAllowed = !CINE && (!autospawn || searchParams.get('news') === '1');
  useEffect(() => {
    if (!newsAllowed || !hasArrived || titleOn || !roaming || classNewsSeen()) return;
    const timer = window.setTimeout(() => {
      if (classNewsSeen()) return;
      markClassNews();
      say({ general: COPY.general.classroom.news, local: COPY.local.classroom.news }, { general: '', local: '' });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [newsAllowed, hasArrived, titleOn, roaming, say]);
  // What can be played now (core/world/playables.ts): the rings, the map's dots, and on a first visit one nudge to the nearest of them. Not in
  // shots or films, like the news (`&guide=1` shows it in a shot)
  const plays = useMemo(() => playablesNow(activeSeason.id === 'christmas'), [activeSeason.id]);
  // at Pongal the big kolam is the photo spot's mark on the ground: no ring and no column of light over it (the maps keep its dot)
  const rings = useMemo(() => (activeSeason.id === 'pongal' ? plays.filter((p) => p.id !== 'postcard') : plays), [plays, activeSeason.id]);
  const guideShot = searchParams.get('guide') === '1';
  const [nudging, setNudging] = useState(false);
  useEffect(() => {
    if (CINE || !hasArrived || titleOn || (!guideShot && (autospawn || nudgeSeen()))) return;
    const timer = window.setTimeout(() => setNudging(true), NUDGE.after * 1000);
    return () => window.clearTimeout(timer);
  }, [hasArrived, titleOn, guideShot, autospawn]);
  const nudgeDone = useCallback(() => {
    markNudge();
    setNudging(false);
  }, []);
  finishSnack.current = (id, swapped = false) => {
    const snack = snackById(id);
    if (!snack) return;
    eat(snack);
    if (snack.freshness) drink(day, snack.freshness);
    sfx.eat(isDrink(id));
    const [g, l] = [COPY.general.carry, COPY.local.carry];
    say({ general: swapped ? g.swap(snack.name) : g.ate(snack.name), local: swapped ? l.swap(snack.name) : l.ate(snack.name) }, snack.eaten);
  };
  const takeFromCounter = useCallback((snack: Snack) => {
    setOpenWindow(null);
    if (held) finishSnack.current(held, true);
    takeSnack(snack.id);
    setHeld(snack.id);
  }, [held]);
  const eatNow = useCallback(() => {
    if (!held || onStage.current || !eatHeld()) return;
    sfx.unlock();
    finishSnack.current(held);
    setHeld(null);
  }, [held]);
  // Sheru Bhai (world/sheru.ts, SheruLayer.tsx): Make It Rain is for show, it never pays coins, attendance or conduct
  sheruActs.current = {
    rain: () => {
      if (onStage.current) return;
      sfx.unlock(); // inside a tap or a key press
      if (!askRain()) return say({ general: COPY.general.sheru.name, local: COPY.local.sheru.name }, { general: COPY.general.sheru.rainWait, local: COPY.local.sheru.rainWait });
      sfx.coins();
      sfx.chime(4);
      sfx.buzz(20);
    },
    petition: () => {
      if (onStage.current) return;
      sfx.unlock();
      sfx.clack(0.6, 1, true);
      // the box takes a vote for Full Campus Chat (additive, like every vote); once in, it is locked again
      if (castHype(FULL_CHAT_CARD)) {
        sfx.chime(3);
        const [g, l] = [COPY.general.chat.petition, COPY.local.chat.petition];
        return say({ general: g.title, local: l.title }, { general: g.body, local: l.body });
      }
      const [g, l] = [COPY.general.sheru.petition, COPY.local.sheru.petition];
      say({ general: g.title, local: l.title }, { general: g.body, local: l.body });
    },
  };
  // Prof. Bora: the horn flashes the lamps and makes him jump (a second honk gets a shush); a word with him starts Kutty Is Missing
  const lastTeaser = useRef(0);
  const lastHonk = useRef(-1e9);
  const lastSpam = useRef(-1e9);
  pattani.current = {
    honk: () => {
      if (onStage.current) return;
      sfx.unlock(); // inside a tap or a key press
      sfx.horn();
      sfx.buzz(25);
      cuePattani('horn');
      dogHears('horn');
      // Honking again within his shush window is mischief: the parking guard turns to the car, and it costs a little conduct
      const now = Date.now();
      if (now - lastHonk.current < 6000) {
        guardEvents.current(watch.honkAlert());
        if (now - lastSpam.current > 10000) {
          lastSpam.current = now;
          conduct(day, 'horn-spam');
        }
      }
      lastHonk.current = now;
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
  const movePlayer = useCallback((position: [number, number, number], yaw: number, snap = false) => {
    // a trip by the map leaves the cycle behind: it goes back to its stand
    if (bikeLive.on) cycleActs.current.end('travel');
    sleighActs.current.off('travel');
    pillionActs.current.off('travel');
    setTeleportCmd({ position, yaw, snap, nonce: Date.now() });
  }, []);
  standAtCounter.current = () => movePlayer(CANTEEN_STAND.position, CANTEEN_STAND.yaw, true);

  // ---- Campus security (core/world/guards.ts, guardWatch.ts): the gate check, the parking and ground guards, the ID lanyard
  const watch = useMemo(() => new GuardWatch(), []);
  const [hour, setHour] = useState(() => parseTimeParam(timeParam).hourFloat);
  useEffect(() => {
    if (timeParam) return;
    const id = window.setInterval(() => setHour(parseTimeParam(null).hourFloat), 60_000);
    return () => window.clearInterval(id);
  }, [timeParam]);
  const guardInput = useRef<GuardInput>({ idWorn, tier, hour, roaming: false });
  /** A guard is asking for the ID: the action button offers to clip it on */
  const [watched, setWatched] = useState(false);
  /** Toasts in both voices from a dictionary entry, so they follow the General/Local switch */
  const sayCopy = useCallback(
    (pick: (c: Copy) => { title: string; body: string }) => {
      const [g, l] = [pick(COPY.general), pick(COPY.local)];
      say({ general: g.title, local: l.title }, { general: g.body, local: l.body });
    },
    [say]
  );
  const style = profile.style;
  /** Toasts that could flap (noticed, lost again) speak at most once in a while per guard */
  const lastLine = useRef<Record<string, number>>({});
  const once = (key: string, seconds: number) => {
    const now = Date.now();
    if (now - (lastLine.current[key] ?? -1e9) < seconds * 1000) return false;
    lastLine.current[key] = now;
    return true;
  };
  const guardEvents = useRef<(events: WatchEvent[]) => void>(() => {});
  guardEvents.current = (events: WatchEvent[]) => {
    for (const e of events) {
      switch (e.type) {
        case 'gate-check':
          sfx.whistle();
          dogHears('whistle');
          sfx.buzz(30);
          sayCopy((c) => c.guards.check(style));
          break;
        case 'gate-remind':
          sfx.whistle();
          if (!ptChasing && once('remind', 9)) sayCopy((c) => c.guards.remind(style)); // one worry at a time
          break;
        case 'gate-skip':
          sfx.whistle(true);
          sfx.buzz(60);
          conduct(day, 'gate-skip');
          sayCopy((c) => c.guards.skip);
          break;
        case 'dig':
          sfx.rummage();
          sayCopy((c) => c.guards.dig);
          break;
        case 'id-on':
          sfx.snap();
          sfx.buzz(20);
          putOnId(day, e.gate ? 'gate-id' : undefined);
          if (e.gate) sayCopy((c) => (e.dug ? c.guards.found : c.guards.snap));
          break;
        case 'greet':
          if (e.guard === 'gate') task(day, 'gate-id'); // arrived with the ID already on: the same task as clipping it on at his word
          if (e.guard === 'gate' && e.tier === 'high') {
            sayCopy((c) => c.guards.salute);
            modelBonus(day);
          } else if (e.guard === 'gate' && e.tier === 'low' && once('squint', 30)) sayCopy((c) => c.guards.squint);
          break;
        case 'spotting':
          sfx.notice();
          if (once(`spot-${e.guard}`, 14)) sayCopy((c) => c.guards.spotted[e.guard as 'parking' | 'ground']);
          break;
        case 'escaped':
          if (once(`escape-${e.guard}`, 14)) sayCopy((c) => c.guards.escaped);
          break;
        case 'caught':
          sfx.whistle(true);
          dogHears('whistle');
          sfx.buzz(70);
          conduct(day, 'caught');
          sayCopy((c) => c.guards.caught[e.guard as 'parking' | 'ground']);
          break;
        case 'smoothed':
          sayCopy((c) => c.guards.smoothed);
          break;
        case 'alert':
          sfx.whistle();
          dogHears('whistle');
          sayCopy((c) => c.guards.alert);
          break;
        case 'gate-clear':
          break;
      }
    }
    setWatched(watch.watched);
  };
  const onGuardEvents = useCallback((events: WatchEvent[]) => guardEvents.current(events), []);
  /** Clip the ID on: the answer to a guard, or just because */
  const wearIdNow = useCallback(() => {
    sfx.unlock();
    if (idWornOn(progress, day) && !watch.checking) return;
    guardEvents.current(watch.comply());
  }, [progress, day, watch]);
  /** Unhook it: free outside the gate, a little inside, more in front of a guard */
  const removeIdNow = useCallback(() => {
    sfx.unlock();
    if (!idWornOn(progress, day)) return;
    const { x, z } = playerPosRef.current;
    const seen = watch.seenBy(x, z);
    const where = seen ? 'seen' : z > GATE_LINE.outside ? 'outside' : 'inside';
    takeOffId(day, where);
    sfx.snap();
    if (where === 'seen') sayCopy((c) => c.guards.unhookSeen);
    else if (where === 'inside' && once('unhook', 20)) sayCopy((c) => c.guards.unhook);
  }, [progress, day, watch, takeOffId, sayCopy]);
  const toggleId = useCallback(() => (idWornOn(progress, day) ? removeIdNow() : wearIdNow()), [progress, day, removeIdNow, wearIdNow]);
  // The world's soundscape (audio/worldAmbience.ts): breeze and birds by day, crickets after dusk with chimes at APJ Space at Christmas, the
  // crowd and the drum in Ground League. A bench and the cut-scene have their own
  const partNow = dayPartOf(hour);
  const worldScene: WorldScene | null = !hasArrived || seat || cutOn ? null : leagueOn ? 'arena' : rideOn ? 'day' : asleep ? null : partNow === 'night' || partNow === 'golden' ? 'night' : 'day';
  useWorldAmbience(worldScene);
  const rainfall = skyWeather?.rain ?? 0;
  useEffect(() => {
    setRain(rainfall * (indoors ? 0.35 : 1));
  }, [rainfall, indoors]);
  useEffect(() => {
    setChimes(district.id === 'main_block' && activeSeason.id === 'christmas' && worldScene === 'night' ? 1 : 0);
  }, [district.id, activeSeason.id, worldScene]);
  // ---- Christmas at APJ Space (seasons/christmas, through seasons/festive.ts): the wish star, the instant catch, a friend's wish link
  const treePlace = useStore(festivePlace);
  const litToday = paidRunsLeft(progress, day, FESTIVE_PAY.wish.id, FESTIVE_PAY.wish) === 0;
  const [festiveCard, setFestiveCard] = useState(false);
  useEffect(() => {
    if (treePlace === 'away') setFestiveCard(false);
  }, [treePlace]);
  const hatTimer = useRef(0);
  festive.news = (n) => {
    if (n.type === 'lit') {
      setFestiveCard(true);
      if (gift(day, FESTIVE_PAY.wish)) {
        sfx.coins();
        sayCopy((c) => c.festive.lit(FESTIVE_PAY.wish.coins));
      }
    } else if (n.type === 'drop') {
      if (once('xmas-drop', 40)) sayCopy((c) => c.festive.drop[n.kind]);
    } else {
      const coins = gift(day, FESTIVE_PAY.catch) ? FESTIVE_PAY.catch.coins : 0;
      sayCopy((c) => c.festive.caught[n.kind](coins));
      santaHat.set(true);
      window.clearTimeout(hatTimer.current);
      hatTimer.current = window.setTimeout(() => santaHat.set(false), HAT_SECONDS * 1000);
    }
  };
  const friendWish = useMemo(() => readWish(searchParams.toString()), [searchParams]);
  const [friendBanner, setFriendBanner] = useState<'off' | 'lit' | 'waved'>('off');
  /** A fortune chit pulled at the tree: the chime, and it hangs there for everyone around */
  const pullChit = useCallback(
    (n: number) => {
      sfx.unlock();
      sfx.chime(2);
      pinChit({ name: profile.name || COPY.general.arrival.fallbackName, dept: profile.dept, n });
    },
    [profile.name, profile.dept]
  );
  const endSnap = useCallback(() => setHudHidden(false), []);

  // ---- Christmas week (seasons/christmas/fun.ts): Three Santas, the Secret Santa Parcel and the Lift Carol, to the end of Dec 29 IST. Looked at
  // every second by the server's clock, as New Year is, so at midnight the reception is New Year's without a reload
  const funOn = useStore(xmasFun);
  useEffect(() => {
    const look = () => xmasFun.set(xmasFunOn(activeSeason.id, new Date(serverNow()), searchParams.toString(), isPreviewHost()));
    look();
    const id = window.setInterval(look, 1000);
    return () => window.clearInterval(id);
  }, [activeSeason.id, searchParams]);
  const [atDesk, setAtDesk] = useState(false);
  const friendParcel = useMemo(() => readParcel(searchParams.toString()), [searchParams]);
  // a parcel still on the desk as Santa leaves goes with him; one that came by link after that stays
  useEffect(() => {
    if (!funOn && openWindow === 'parcel' && parcelView.kind !== 'late') setOpenWindow(null);
  }, [funOn, openWindow, parcelView]);
  // once a day, while today's is still waiting: where it is
  useEffect(() => {
    if (!funOn || !newsAllowed || friendParcel || !hasArrived || titleOn || !roaming || openedParcel(parcelDay())) return;
    const timer = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem('mvit-parcel-told') === parcelDay()) return;
        window.localStorage.setItem('mvit-parcel-told', parcelDay());
      } catch {
        // private browsing: it may say it again
      }
      sayCopy((c) => c.parcel.news);
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, [funOn, newsAllowed, friendParcel, hasArrived, titleOn, roaming, sayCopy]);

  // ---- Other live students (core/presence): on the shared channel from arrival on. Ground League keeps the place but hides the player:
  // a hub that came and went with every match would send everybody looking for a new one. `?solo=1` stays off it
  // `?emote=` (Preview and local only; presence/emoteMates.ts): `spiderman` (or `santa`: the same, for `?xmas=1&emote=santa`) brings two made-up friends for the pointing standoff (`&friends=1`: one),
  // any reaction's name plays it over and over. Either way the page keeps to itself: made-up friends are nobody else's business
  const [emoteDemo] = useState(() => (isPreviewHost() ? searchParams.get('emote') : null));
  // what the owner's page at /ops counts of a visit (core/telemetry): places, activities and settings, no name and nothing typed.
  // The avenue outside is no place of its own there (telemetry/shape.ts ZONES is what the live page and its server know): it counts as the gate
  useVisit({ arrived: hasArrived, district: district.id === 'avenue' ? 'entrance' : district.id, indoors, plugin: session?.plugin.id ?? null, fast: lowSpec, local: vibe === 'local', mobile: quality.isMobile });
  const onCampus = hasArrived && !searchParams.has('solo') && !emoteDemo;
  useEffect(() => {
    if (onCampus) joinCampus({ name: profile.name, dept: profile.dept, colour: sentLook.colour, style: sentLook.style, skin: heroEnabled() ? 0 : 1, wear, ...(sentLook.look ? { look: sentLook.look } : {}), chat: 1, duel: 1, dodge: 1 });
    else leaveCampus();
  }, [onCampus, profile.name, profile.dept, wear, sentLook]);
  useEffect(() => {
    // out on the highway too: the others are told of places on the campus and by its gate only
    setCampusAway(asleep || outOn > 0);
  }, [asleep, outOn]);
  useEffect(() => () => leaveCampus(), []);
  useEffect(() => startVoteSync(), []);
  /** Another player, or a student of the campus, close enough to wave at */
  const [waveTarget, setWaveTarget] = useState<WaveTarget | null>(null);
  const waveAt = (target: WaveTarget) => {
    if (onStage.current || !startWave()) return;
    sfx.unlock();
    sfx.hello();
    if (target.kind === 'npc') npcWavesBack(target.id);
    sendWave(target.kind === 'live' ? target.id : '');
    sayCopy((c) => ({ title: c.person.waved(target.name), body: '' }));
  };
  const waveNowRef = useRef(() => {});
  waveNowRef.current = () => waveTarget && waveAt(waveTarget);
  const onWave = useCallback(() => waveNowRef.current(), []);
  const waveAtLive = (id: string) => {
    const p = crowd.people.get(id);
    if (p) waveAt({ kind: 'live', id, name: p.card.name });
  };
  /** Another player's card (ui/LiveCard.tsx): from the chat chip, T, or a tap on them */
  const [livePeer, setLivePeer] = useState<string | null>(null);
  const openLive = (id: string) => {
    if (onStage.current || !crowd.people.has(id)) return;
    thumbStick.release();
    setSelectedNpc(null);
    setLivePeer((old) => (old === id ? null : id));
  };
  const closeLive = useCallback(() => setLivePeer(null), []);
  // ---- Private notes (docs/SUPABASE_PLAN.md, ui/chat/ChatSheet.tsx): Message on a live player's card opens the sheet; only the
  // addressee gets a note (its id through the hub, its text from /api/chat/msg); `/api/config` switches it on
  const [chatWith, setChatWith] = useState<string | null>(null);
  const openChat = useCallback((id: string) => {
    if (!crowd.people.has(id)) return;
    thumbStick.release();
    setLivePeer(null);
    setChatWith(id);
  }, []);
  const closeChat = useCallback(() => setChatWith(null), []);
  // ---- The room's open chat (core/chat/roomChat.ts, ui/chat/RoomChat.tsx): everybody on campus, from the 💬 button or C
  const [roomOpen, setRoomSheet] = useState(false);
  const openRoom = useCallback(() => {
    thumbStick.release();
    loadChatConfig();
    setLivePeer(null);
    setSelectedNpc(null);
    setChatWith(null);
    setRoomSheet(true);
  }, []);
  const closeRoom = useCallback(() => setRoomSheet(false), []);
  const chatOn = useStore(chatConfig).enabled;
  useEffect(() => {
    if (!hasArrived) return;
    return listenToRoom(() => ({ asleep: asleepRef.current, others: Math.max(campusNet.get().others, campusNet.get().total - 1) }));
  }, [hasArrived]);
  const liveNotice = useCallback((n: { title: string; body: string }) => say({ general: n.title, local: n.title }, { general: n.body, local: n.body }), [say]);
  // asked on the title screen too: the same answer holds the season switches and the top notice (core/net/siteConfig.ts)
  useEffect(() => {
    loadChatConfig();
  }, [hasArrived]);
  useEffect(() => {
    if (busy || seat || asleep) setChatWith(null);
    if (busy || asleep) setRoomSheet(false);
  }, [busy, seat, asleep]);
  useEffect(() => {
    if (selectedNpc || busy || seat || asleep) setLivePeer(null);
  }, [selectedNpc, busy, seat, asleep]);
  const chatNowRef = useRef(() => {});
  chatNowRef.current = () => {
    if (waveTarget?.kind === 'live') openLive(waveTarget.id);
  };
  const onChat = useCallback(() => chatNowRef.current(), []);
  /** Acts go out at most one in 0.95 s (the hub drops a guest's quicker ones): a greeting's yes right after an offer waits its turn */
  const actSentAt = useRef(-1e9);
  const sendActPaced = (to: string, act: number) => {
    const wait = Math.max(0, actSentAt.current + 950 - performance.now());
    actSentAt.current = performance.now() + wait;
    if (wait > 0) window.setTimeout(() => sendAct(to, act), wait);
    else sendAct(to, act);
  };
  /** A quick line or a fist bump: the bubble goes up over the player's own head, here and on every screen of the channel */
  const actAt = (id: string, act: number) => {
    const p = crowd.people.get(id);
    if (!p || !startSay(act)) return;
    sfx.unlock();
    sfx.hello();
    if (act === BUMP) {
      startWave();
      sfx.buzz(20);
      sayCopy((c) => ({ title: c.person.bumpSent(p.card.name), body: '' }));
    }
    sendActPaced(id, act);
  };
  /**
   * The moves made together (presence/greet.ts). An offer from another player stands as an invite (ui/GreetInvite.tsx) for GREET.offer
   * seconds; pressing the same move for them meets it (a yes), anything else holds this player's own offer out to them. Two offers that cross
   * meet each other
   */
  const invites = useRef(new Map<string, { kind: GreetKind; at: number }>());
  const myOffer = useRef<{ id: string; kind: GreetKind; at: number } | null>(null);
  const [invite, setInvite] = useState<{ id: string; kind: GreetKind } | null>(null);
  const greetAt = (id: string, kind: GreetKind) => {
    const p = crowd.people.get(id);
    if (!p || onStage.current) return;
    sfx.unlock();
    cycleActs.current.end('off'); // a move together is made on foot
    pillionActs.current.off('off');
    if (Math.hypot(p.x - playerPosRef.current.x, p.z - playerPosRef.current.z) > GREET.reach) {
      sayCopy((c) => ({ title: c.person.tooFar(p.card.name), body: '' }));
      return;
    }
    const theirs = invites.current.get(id);
    if (theirs?.kind === kind && performance.now() - theirs.at < GREET.offer * 1000) {
      invites.current.delete(id);
      setInvite((old) => (old?.id === id ? null : old));
      myOffer.current = null;
      startSay(YES[kind], true);
      sendActPaced(id, YES[kind]);
      sfx.hello();
      sfx.buzz(30);
      setLivePeer(null);
      if (kind === 'selfie') sayCopy((c) => c.person.selfieGuest(p.card.name));
      return;
    }
    if (!startSay(OFFER[kind])) return;
    myOffer.current = { id, kind, at: performance.now() };
    sendActPaced(id, OFFER[kind]);
    sfx.hello();
    sayCopy((c) => ({ title: c.person.greet[kind].sent(p.card.name), body: '' }));
  };
  const greetRef = useRef(greetAt);
  greetRef.current = greetAt;
  const acceptInvite = useCallback(() => {
    setInvite((old) => {
      if (old) window.setTimeout(() => greetRef.current(old.id, old.kind), 0);
      return null;
    });
  }, []);
  const dismissInvite = useCallback(() => setInvite(null), []);
  campusEvents.acted = (p, act) => {
    if (asleepRef.current || isMuted(p.card)) return;
    // somebody hopped on this player's back seat (presence/pillion.ts)
    if (act === HOP_ACT) {
      if (bikeLive.on && once(`hopped-${p.id}`, 5)) {
        sfx.hello(true);
        sfx.buzz(25);
        sayCopy((c) => c.cycle.hopped(p.card.name));
      }
      return;
    }
    const g = greetOf(act);
    if (g && !g.yes) {
      invites.current.set(p.id, { kind: g.kind, at: performance.now() });
      const mine = myOffer.current;
      // offers that crossed: this player held the same move out to them a moment ago
      if (mine && mine.id === p.id && mine.kind === g.kind && performance.now() - mine.at < GREET.offer * 1000) {
        greetRef.current(p.id, g.kind);
        return;
      }
      setInvite({ id: p.id, kind: g.kind });
      sfx.hello(true);
      sfx.buzz(20);
      return;
    }
    if (g) {
      // they met this player's offer
      const mine = myOffer.current;
      if (!mine || mine.id !== p.id || mine.kind !== g.kind || playerAct.act !== OFFER[g.kind] || playerActAgo() > GREET.offer + 2) return;
      myOffer.current = null;
      sfx.hello(true);
      sfx.buzz(30);
      if (g.kind === 'selfie' && selfieAllowedRef.current) {
        snapMode.set('selfie'); // a postcard is one player's: this one is with them
        setSelfieReach('stick');
        startSelfieRef.current();
        sayCopy((c) => c.person.selfieJoined(p.card.name));
      }
      return;
    }
    if (act >= PHRASE || !once(`acted-${p.id}`, 2)) return;
    sfx.hello(true);
    sfx.buzz(20);
    sayCopy((c) => (act === BUMP ? c.person.bumped(p.card.name) : { title: p.card.name, body: c.person.lines[act] }));
  };
  /** The reaction bar (ui/SayBar.tsx): a campus phrase over the player's head for everyone near; the first one waves too */
  const [sayOpen, setSayOpen] = useState(false);
  const phraseAt = useRef(-1e9);
  const toggleSayBar = useCallback(() => {
    setCelebrateOpen(false);
    setSayOpen((v) => !v);
  }, []);
  const closeSayBar = useCallback(() => setSayOpen(false), []);
  const sayPhrase = useCallback((i: number) => {
    if (onStage.current || performance.now() - phraseAt.current < SAY_COOLDOWN * 1000 || !startSay(PHRASE + i)) return false;
    phraseAt.current = performance.now();
    sfx.unlock();
    sfx.hello();
    sendActPacedRef.current('', PHRASE + i);
    if (i === 0 && startWave()) sendWave('');
    return true;
  }, []);
  /** A quick reaction (presence/emotes.ts): on foot only, and no quicker than its guard lets it. It travels in the player's own place */
  const onFootRef = useRef(true);
  const waveTargetRef = useRef<WaveTarget | null>(null);
  waveTargetRef.current = waveTarget;
  const react = useCallback((kind: EmoteKind) => {
    if (onStage.current || !onFootRef.current || !startEmote(kind)) return false;
    sfx.unlock();
    sfx.emote(kind);
    sfx.buzz(kind === 'point' ? 25 : 12);
    if (kind === 'wave') {
      // whoever has not the reactions yet still sees a hand go up, and a student near waves back
      sendWave('');
      if (waveTargetRef.current?.kind === 'npc') npcWavesBack(waveTargetRef.current.id);
    }
    return true;
  }, []);
  useEffect(() => {
    if (!hasArrived || !emoteDemo) return;
    // `?newyear=1&emote=cheers`: the same two friends raise a glass when the player does (Chai Cheers); the player's own goes up by itself once
    if (emoteDemo === 'cheers') {
      let leave = () => {};
      const arrive = window.setTimeout(() => {
        leave = standInFriends(searchParams.get('friends') === '1' ? 1 : 2, true);
      }, 2200);
      const raise = window.setTimeout(() => celebrateRef.current({ kind: 'cheer' }), 6500);
      return () => {
        window.clearTimeout(arrive);
        window.clearTimeout(raise);
        leave();
      };
    }
    if (emoteDemo !== 'spiderman' && emoteDemo !== 'santa') {
      const kind = EMOTE_KINDS.find((k) => k === emoteDemo);
      if (!kind) return;
      const again = window.setInterval(() => startEmote(kind), (EMOTE_SECONDS[kind] + 1) * 1000);
      return () => window.clearInterval(again);
    }
    let leave = () => {};
    const arrive = window.setTimeout(() => {
      leave = standInFriends(searchParams.get('friends') === '1' ? 1 : 2);
      setSayOpen(true);
    }, 2200);
    const point = window.setTimeout(() => react('point'), 5200);
    return () => {
      window.clearTimeout(arrive);
      window.clearTimeout(point);
      leave();
    };
  }, [hasArrived, emoteDemo, react, searchParams]);
  const sendActPacedRef = useRef(sendActPaced);
  sendActPacedRef.current = sendActPaced;
  // For shots: `?say=open` opens the reaction bar after arrival, `?say=N` keeps phrase N (0..5) floating over the player's head
  const sayShot = useRef(searchParams.get('say'));
  useEffect(() => {
    const want = sayShot.current;
    if (!hasArrived || want === null) return;
    sayShot.current = null;
    if (want === 'open') {
      const id = window.setTimeout(() => setSayOpen(true), 2200);
      return () => window.clearTimeout(id);
    }
    if (!/^[0-5]$/.test(want)) return;
    const again = () => {
      phraseAt.current = -1e9;
      sayPhrase(Number(want));
    };
    const first = window.setTimeout(again, 1500);
    const id = window.setInterval(again, (SAY_SECONDS - 0.4) * 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [hasArrived, sayPhrase]);
  campusEvents.wavedAt = (p) => {
    if (!once(`waved-${p.id}`, 5) || asleepRef.current || isMuted(p.card)) return;
    sfx.hello(true);
    sfx.buzz(20);
    sayCopy((c) => c.person.wavedAt(p.card.name));
  };
  // a private note for this player: the text from our server; a toast unless their thread is open
  campusEvents.noted = (p, id) => {
    if (asleepRef.current || isMuted(p.card)) return;
    const name = p.card.name;
    void takeNote(p.id, p.card, id).then((line) => {
      if (!line || chatWithRef.current === p.id) return;
      sfx.hello(true);
      say({ general: COPY.general.chat.from(name), local: COPY.local.chat.from(name) }, { general: line.body, local: line.body });
    });
  };
  const chatWithRef = useRef<string | null>(null);
  chatWithRef.current = chatWith;
  /** Back to the friend of the wish link: to them in person if they are on campus right now */
  const waveBack = () => {
    if (!friendWish || !startWave()) return;
    sfx.unlock();
    sfx.hello();
    const here = [...crowd.people.values()].find((p) => p.card.name === friendWish.from && p.card.dept === friendWish.dept);
    sendWave(here?.id ?? '');
    setFriendBanner('waved');
    window.setTimeout(() => setFriendBanner('off'), 6000);
  };
  wearIdRef.current = wearIdNow;
  guardInput.current = { idWorn, tier, hour, roaming: roaming && !seat && !onSleigh };
  /** While a guard asks, the action button is his question */
  // on a cycle the action button is Get off; next to one it is Ride Cycle
  /** The sleigh boards and the player stands by it */
  const sleighBoards = sleigh.phase === 'live' && sleigh.near && sleigh.stage === 'board' && sleigh.left > 0 && !riding && !pillion;
  // ---- New Year (seasons/newYear, through newYear/bridge.ts): 🎆 Celebrate at a celebration spot, the day's first lantern, the shows. From
  // Dec 30 it is the season; inside Christmas only when Supabase's switches hold both on. Watched from Christmas too, so it opens at midnight
  const nyPh = useStore(nyPhase);
  const festiveSeason = activeSeason.id === 'christmas' || activeSeason.id === 'newyear';
  useEffect(() => {
    if (!festiveSeason) return;
    syncServerClock();
    return watchNyPhase();
  }, [festiveSeason]);
  useEffect(() => {
    refreshSeason();
  }, [nyPh]);
  const nyOn = festiveSeason && nyPartyOn(nyPh);
  /** Whose the Main Block's reception is (newYear/reception.ts): the parcel's or tomorrow's paper's, never both */
  const desk = receptionOf(funOn, nyOn ? nyPh : 'off');
  useEffect(() => {
    if (desk !== 'daily') setOpenWindow((w) => (w === 'tomorrow' ? null : w));
  }, [desk]);
  // once a day: where tomorrow's paper is
  useEffect(() => {
    if (desk !== 'daily' || !newsAllowed || !hasArrived || titleOn || !roaming) return;
    const timer = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem('mvit-press-told') === String(day)) return;
        window.localStorage.setItem('mvit-press-told', String(day));
      } catch {
        // private browsing: it may say it again
      }
      sayCopy((c) => c.tomorrow.news);
    }, 15_000);
    return () => window.clearTimeout(timer);
  }, [desk, newsAllowed, hasArrived, titleOn, roaming, day, sayCopy]);
  const nySpot = useStore(nyHere);
  const [celebrateOpen, setCelebrateOpen] = useState(false);
  const closeCelebrate = useCallback(() => setCelebrateOpen(false), []);
  useEffect(() => {
    if (!nySpot || !nyOn) setCelebrateOpen(false);
  }, [nySpot, nyOn]);
  celebrateActs.current.toggle = () => {
    if (onStage.current) return;
    sfx.unlock();
    setSayOpen(false);
    setCelebrateOpen((v) => !v);
  };
  const nyLimiter = useMemo(() => new NyLimiter(), []);
  // Chai Cheers (newYear/cheers.ts): three glasses near each other clink, one great rocket goes up over them, and there is a group postcard to take
  const chai = useMemo(() => new ChaiCheers(), []);
  const [cheered, setCheered] = useState<{ n: number; shout: boolean; group: { x: number; z: number; bearings: number[]; reach: number } } | null>(null);
  const cheeredRef = useRef(cheered);
  cheeredRef.current = cheered;
  const waiting = useRef(0);
  const clink = (c: Clink) => {
    const soles = livePlayer.y - PLAYER_REST_HEIGHT;
    const mine = c.glasses.some((g) => g.id === CHAI_ME);
    newYear.launch('mega', c.x, soles, c.z, mine);
    if (Math.hypot(c.x - livePlayer.x, c.z - livePlayer.z) < 25) sfx.clink();
    if (!mine) return;
    trackAction('cheers');
    sfx.buzz(60);
    startEmote('hype');
    const spots: Array<{ x: number; z: number }> = c.glasses.map((g) => ({ x: g.x, z: g.z }));
    // who clinked is told once the shout has gone, and "two more" is over
    let told: (t: Copy) => { title: string; body: string } = (t) => t.chaiCheers.three;
    window.clearTimeout(waiting.current);
    for (const t of toasts) if (t.event.type === 'say' && t.event.title.general === COPY.general.chaiCheers.waiting.title) dropToast(t.key);
    if (c.empty > 0) {
      // the campus fills the empty places: the nearest student, and Biscuit
      const gap = (p: { x: number; z: number }) => Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z);
      const near = liveNpcPositionsRef.current.filter((p) => gap(p) < CHAI.student).sort((a, b) => gap(a) - gap(b))[0];
      if (near) npcWavesBack(near.npc.id);
      const biscuit = c.empty > 1 || !near;
      if (biscuit && !dog.cheer() && dog.approachable && gap(dog.pose) < CHAI.student) dog.pat();
      if (near && gap(near) < 4) spots.push({ x: near.x, z: near.z });
      const name = near?.npc.name.split(' ')[0] ?? '';
      told = ({ chaiCheers: t }) => (near ? (biscuit ? t.withBoth(name) : t.withStudent(name)) : t.withDog);
    }
    const n = Date.now();
    setCheered({ n, shout: true, group: cheersShot(spots, liveBody.yaw) });
    window.setTimeout(() => {
      setCheered((w) => (w?.n === n ? { ...w, shout: false } : w));
      sayCopy(told);
    }, 2600);
    window.setTimeout(() => setCheered((w) => (w?.n === n ? null : w)), CHAI.snap * 1000);
  };
  const clinkRef = useRef(clink);
  clinkRef.current = clink;
  newYear.cheered = (id, x, z) => {
    if (asleepRef.current || Math.hypot(x - livePlayer.x, z - livePlayer.z) > 40) return;
    const met = chai.raise(id, x, z, performance.now() / 1000);
    if (met) clinkRef.current(met);
  };
  useEffect(() => {
    if (!nyOn || asleep) return;
    const id = window.setInterval(() => {
      const met = chai.fill(performance.now() / 1000);
      if (met) clinkRef.current(met);
    }, 400);
    return () => window.clearInterval(id);
  }, [nyOn, asleep, chai]);
  /** A countdown rehearsal asked of PT Sir: he comes out on the spot, blows, counts, and goes. This screen's own, sky and all */
  const askSir = (): boolean => {
    if (pt.chasing || (pt.phase !== 'off' && pt.phase !== 'leaving')) {
      sayCopy((c) => c.world.sir.chasing);
      return false;
    }
    if (!rehearse()) {
      sayCopy((c) => c.world.sir.busy);
      return false;
    }
    const others: Array<[number, number]> = [[livePlayer.x, livePlayer.z]];
    for (const p of crowd.people.values()) if (p.placed && !p.away) others.push([p.x, p.z]);
    const at = crackerSpot(livePlayer.x, livePlayer.z, liveBody.yaw, others);
    if (at) pt.coach(at[0], livePlayer.y - PLAYER_REST_HEIGHT, at[1], Math.atan2(livePlayer.x - at[0], livePlayer.z - at[1]));
    sfx.whistle(true);
    ptMood('blow');
    sayCopy((c) => c.world.sir.yes);
    window.setTimeout(() => pt.phase === 'coach' && ptMood('cheer'), REHEARSAL.lead * 1000 + 400);
    window.setTimeout(() => pt.phase === 'coach' && !ptInput.current.lapOn && pt.dismiss(), (REHEARSAL.lead + 14) * 1000);
    return true;
  };
  /** 23:55 in the lobby: out to the courtyard, the Red Tower in front */
  const goOutside = () => {
    sfx.unlock();
    movePlayer([POSTCARD_SPOT.x, 1.0, POSTCARD_SPOT.z - 0.7], 0, true);
  };
  const cheers = useRef(0);
  const celebrate = (pick: CelebratePick): boolean => {
    if (onStage.current || !nyPartyOn(nyMoment().phase)) return false;
    sfx.unlock();
    if (pick.kind === 'sparkler') {
      newYear.sparkle(!nyLocal.sparkler);
      return true;
    }
    if (pick.kind === 'cheer') {
      const act = NY_CHEER_ACT + (cheers.current++ % NY_CHEERS);
      if (!startSay(act)) return false;
      sfx.hello();
      sendActPacedRef.current('', act);
      const met = chai.raise(CHAI_ME, livePlayer.x, livePlayer.z, performance.now() / 1000);
      if (met) clink(met);
      else {
        // somebody about to clink with: what is still missing, unless it comes in a moment
        const company = [...crowd.people.values()].some((p) => p.placed && !p.away && Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z) < 12);
        window.clearTimeout(waiting.current);
        waiting.current = window.setTimeout(() => company && once('chai-waiting', 20) && sayCopy((c) => c.chaiCheers.waiting), 1500);
      }
      return true;
    }
    if (pick.kind === 'sir') return askSir();
    const t = performance.now() / 1000;
    const wait = nyLimiter.wait(pick.kind, t);
    if (wait > 0) {
      sayCopy((c) => ({ title: c.newYear.wait(Math.ceil(wait)), body: '' }));
      return false;
    }
    const soles = livePlayer.y - PLAYER_REST_HEIGHT;
    if (pick.kind === 'lantern') {
      nyLimiter.take('lantern', t);
      trackAction('lantern');
      newYear.launch('lantern', livePlayer.x, soles + LANTERN.from, livePlayer.z, true);
      const act = NY_LANTERN_ACT + pick.wish;
      startSay(act, true);
      sendActPacedRef.current('', act);
      if (gift(day, FESTIVE_PAY.lantern)) {
        sfx.coins();
        sayCopy((c) => c.newYear.lanternPaid(FESTIVE_PAY.lantern.coins));
      } else if (once('ny-lantern', 120)) sayCopy((c) => c.newYear.lanternUp);
      countLantern();
      return true;
    }
    const others: Array<[number, number]> = [[livePlayer.x, livePlayer.z]];
    for (const p of crowd.people.values()) if (p.placed && !p.away) others.push([p.x, p.z]);
    const at = crackerSpot(livePlayer.x, livePlayer.z, liveBody.yaw, others);
    if (!at) {
      sayCopy((c) => ({ title: c.newYear.noRoom, body: '' }));
      return false;
    }
    nyLimiter.take(pick.kind, t);
    newYear.launch(pick.kind, at[0], soles + 0.05, at[1], true);
    const act = NY_CRACKER_ACT[pick.kind];
    startSay(act, true);
    sendActPacedRef.current('', act);
    if (dog.following) dog.sendHome(); // Biscuit does not like crackers: home he goes
    return true;
  };
  const celebrateRef = useRef(celebrate);
  celebrateRef.current = celebrate;
  const onCelebrate = useCallback((pick: CelebratePick) => celebrateRef.current(pick), []);
  // `?cine=1`: a film lights a sparkler, raises a glass, reacts and lets a sky of lanterns go at an exact frame (`__cine.cue`)
  useEffect(() => {
    if (!CINE) return;
    for (const kind of ['sparkler', 'cheer', 'rocket', 'pot', 'chakkar'] as const) cineStage.cues[kind] = () => void celebrateRef.current({ kind });
    for (const kind of EMOTE_KINDS) cineStage.cues[`emote-${kind}`] = () => void startEmote(kind);
    cineStage.midnight = () => {
      const { now } = nyMoment();
      return (nyTarget(now) - now) / 1000;
    };
    cineStage.cues.lanterns = () => {
      for (let i = 0; i < 12; i++) {
        const [a, r] = [i * 2.4, 2.2 + i * 0.8];
        window.setTimeout(() => newYear.launch('lantern', livePlayer.x + Math.sin(a) * r, livePlayer.y + 1.2, livePlayer.z + Math.cos(a) * r, false), i * 240);
      }
    };
  }, []);
  newYear.news = (n) => {
    if (n.type === 'show') {
      if (n.world && roaming) trackAction('world');
      if (dog.following) dog.sendHome();
      if (roaming && !n.world && once('ny-show', 300)) sayCopy((c) => c.newYear.showNow);
    } else sfx.buzz(80);
  };
  // what is on, once a day, as you come onto the campus (not while the last hour's countdown is up)
  useEffect(() => {
    if (!nyOn || !roaming || !hasArrived || titleOn) return;
    const m = nyMoment();
    if (m.show || (m.phase !== 'day1' && (m.phase !== 'eve' || m.secondsLeft <= NY.chipFrom / 1000))) return;
    try {
      if (window.localStorage.getItem('mvit-ny-told') === String(day)) return;
      window.localStorage.setItem('mvit-ny-told', String(day));
    } catch {
      // private browsing: it may say it again
    }
    sayCopy((c) => (m.phase === 'day1' ? c.newYear.onAfter(m.year) : c.newYear.on(m.year)));
  }, [nyOn, nyPh, roaming, hasArrived, titleOn, day, sayCopy]);
  // ---- Pongal (seasons/pongal, through pongal/bridge.ts), Jan 14 to 17: a shout at the clay pot boils it over and it tells a fortune, the day's
  // first one pays; and what is on, once a day, as you come onto the campus
  const pongalOn = activeSeason.id === 'pongal';
  const potPlace = useStore(pongalPlace);
  const shouts = useRef(0);
  shoutPongal.current = () => {
    if (onStage.current) return;
    sfx.unlock();
    if (!pongal.boil()) return;
    startEmote('pongal'); // both hands up, and the pot boils over on every screen near
    const n = palanAt(new Date(), shouts.current++);
    const coins = gift(day, FESTIVE_PAY.pot) ? FESTIVE_PAY.pot.coins : 0;
    if (coins) sfx.coins();
    // the shout has the screen to itself first; its fortune comes as it goes
    window.setTimeout(() => sayCopy((c) => ({ title: coins ? c.pongal.paid(coins) : c.pongal.palanTitle, body: c.pongal.palan[n] })), CHEER_SECONDS * 1000);
  };
  useEffect(() => {
    if (CINE || !pongalOn || !roaming || !hasArrived || titleOn) return;
    try {
      if (window.localStorage.getItem('mvit-pongal-told') === String(day)) return;
      window.localStorage.setItem('mvit-pongal-told', String(day));
    } catch {
      // private browsing: it may say it again
    }
    sayCopy((c) => c.pongal.greet[pongalDayAt()]);
  }, [pongalOn, roaming, hasArrived, titleOn, day, sayCopy]);
  // the announcement from Supabase (campus_notices), once a visit for each, a few seconds after arriving
  const noticeSaid = useRef('');
  useEffect(() => {
    if (CINE || !announced || !hasArrived || titleOn || !roaming || noticeSaid.current === announced.id + announced.text) return;
    const timer = window.setTimeout(() => {
      noticeSaid.current = announced.id + announced.text;
      sayCopy((c) => ({ title: `📌 ${c.daily.today.notices}`, body: announced.text }));
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [announced, hasArrived, titleOn, roaming, sayCopy]);
  const shownSpot: SpotAction | null = asleep ? null : watched && roaming && !seat ? 'wear-id' : riding ? (outOn ? 'ride-home' : 'get-off') : pillion ? 'hop-off' : onSleigh ? (sleigh.stage === 'board' ? 'sleigh-off' : sleigh.stage === 'fly' && sleighGiftLap !== sleighLive.lap ? 'sleigh-gift' : null) : dogNear && held ? 'feed' : hopHere && !seat ? 'hop-on' : bikeHere && !seat ? (bikeHere === 'cycle' ? 'ride' : `ride-${bikeHere}`) : sleighBoards && !seat ? (flewSleigh ? 'sleigh-again' : 'sleigh-board') : pongalOn && potPlace === 'at' && !seat && (!spot || spot === 'postcard') ? 'pongal' : (spot ?? (desk && atDesk && indoors && !seat ? (desk === 'daily' ? 'tomorrow' : 'parcel') : treePlace === 'at' ? (litToday ? 'bell' : 'wish') : dogNear ? 'pat' : nyOn && nySpot && !seat && !nearestNpc ? 'celebrate' : null));
  shownSpotRef.current = shownSpot;
  const tapGuard = useCallback(
    (id: GuardId) => {
      if (onStage.current) return;
      if (watch.watched) return wearIdNow();
      sfx.unlock();
      if (once(`chat-${id}`, 4)) {
        const [g, l] = [COPY.general.guards, COPY.local.guards];
        say({ general: g.names[id], local: l.names[id] }, { general: g.chat[id](style), local: l.chat[id](style) });
      }
    },
    [watch, wearIdNow, say, style]
  );

  // ---- Biscuit, the canteen dog (world/dog.ts, DogLayer.tsx): fed from the hand, it follows until a long sprint or a lost trail wears it out
  const dog = useMemo(() => new DogBrain(), []);
  const dogRoaming = useRef(false);
  dogRoaming.current = roaming;
  const feedTurn = useRef(0);
  const patTurn = useRef(0);
  dogActs.current = {
    feed: () => {
      if (!held || onStage.current || !dog.approachable || !giveHeld()) return;
      sfx.unlock();
      dog.feed(GIVE_SECONDS * GIVE_GONE);
      setHeld(null);
      sayCopy((c) => c.dog.fed[feedTurn.current % c.dog.fed.length]);
      feedTurn.current++;
      window.setTimeout(() => conduct(day, 'dog-fed'), 900);
    },
    pat: () => {
      if (onStage.current || !dog.approachable) return;
      sfx.unlock();
      dog.pat();
      if (once('dog-pat', 8)) {
        sayCopy((c) => c.dog.pat[patTurn.current % c.dog.pat.length]);
        patTurn.current++;
      }
    },
  };
  const onDogNews = useCallback(
    (news: DogNews) => {
      if (news === 'followed') return; // the feeding toast said it
      if (ptInput.current.cut) return; // the cut-scene takes Biscuit along to the start line
      if (news === 'noticed' && !once('dog-noticed', 45)) return;
      sayCopy((c) => c.dog[news]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sayCopy]
  );
  const tapDog = useCallback(() => {
    const { x, z } = playerPosRef.current;
    if (dog.distanceTo(x, z) < 4) (held ? dogActs.current.feed : dogActs.current.pat)();
  }, [dog, held]);
  /** The horn and the guards' whistles reach the dog: a bark back, or a dash behind your legs */
  const dogHears = (kind: 'horn' | 'whistle') => {
    const { x, z } = playerPosRef.current;
    const near = kind === 'horn' ? Math.hypot(dog.pose.x - HORN_SPOT.x, dog.pose.z - HORN_SPOT.z) < 45 : dog.distanceTo(x, z) < 12;
    if (dog.cue(kind, near) && once(`dog-${kind}`, 30)) sayCopy((c) => c.dog[kind]);
  };

  // ---- PT Sir (world/ptSir.ts, PtSirLayer.tsx): a low meter in the day brings him; a sprint loses him, a stroll means a lap of the ground
  const pt = useMemo(() => new PtChase(), []);
  useEffect(() => {
    emoteWorld.sir = () => (pt.phase === 'off' ? null : pt.pose);
    return () => {
      emoteWorld.sir = null;
    };
  }, [pt]);
  useEffect(() => {
    emoteWorld.dog = () => dog.pose;
    return () => {
      emoteWorld.dog = null;
    };
  }, [dog]);
  /** Hints name the thumb stick on a touch screen, Shift and R on a keyboard */
  const touchHints = quality.isTouchDevice || forceTouch;

  // ---- The West Parking cycles (world/bicycle.ts, BikeLayer.tsx): Ride Cycle next to one, Get off (E) anywhere outdoors, and it stands where
  // it was left until you ride it again or go far from it. A scene of its own (a match, the classroom, an errand), a seat, a selfie, a
  // move together or a trip by the map takes the player off it first: nobody rides indoors
  // The scooter and the auto by the Main Gate are the same thing with an engine (core/ride/mount.ts drives all of them, MountScene.tsx is their picture)
  const mountBike = (which?: number): boolean => {
    const { x, z } = playerPosRef.current;
    const b = which === undefined ? bikeNear(x, z) : { ...(which === bikeLive.bike ? bikeLive.pose : standBike(which)), bike: which };
    if (!b || onStage.current || bikeLive.on || pillionLive.on || sleighLive.on || seat) return false;
    sfx.unlock();
    thumbStick.release();
    if (bikeLive.bike !== b.bike) bikeLive.pose.y = 0; // off the stand, on the ground
    bikeLive.bike = b.bike;
    Object.assign(bikeLive.pose, { x: b.x, z: b.z, yaw: b.yaw });
    mountUp();
    bikeLive.on = true;
    helmetOn.set(ownKind() === 'moto');
    setRiding(true);
    setBikeHere(null);
    setSelectedNpc(null);
    const kind = kindOf(b.bike);
    if (once(`${kind}-on`, 600)) sayCopy((c) => (kind === 'cycle' ? (touchHints ? c.cycle.touchOn : c.cycle.on) : (touchHints ? c.ride.free.touchOn : c.ride.free.on)[kind]));
    return true;
  };
  atGapRef.current = () => {
    if (hasArrived && roaming && once('road-walk', 240)) sayCopy((c) => c.ride.highway.walk);
  };
  // next to one: its picture is fetched before anyone sits down
  useEffect(() => {
    if (!bikeHere) return;
    // (in a moment to spare: one often only walks past)
    const go = () => void loadMountScene().catch(() => {});
    if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 1200 });
    else window.setTimeout(go, 200);
  }, [bikeHere]);
  // the road out there, for whoever rides or walks on towards the arch: piece by piece (core/highway/prepare.ts)
  const roadSoon = riding || nearArch;
  useEffect(() => {
    if (roadSoon) loadHighway(quality.highDetail).catch(() => {});
  }, [roadSoon, quality.highDetail]);
  const endRide = (stop: RideStop) => {
    if (!bikeLive.on) return;
    // nobody is left standing on the highway: whatever ends a ride out there ends it back at the arch. Asked for (E, the button), it asks once more
    if (outside.out && stop !== 'travel') {
      if (stop === 'off' && performance.now() > sureHome.until) {
        sureHome.until = performance.now() + SURE_FOR;
        return;
      }
      sureHome.until = 0;
      outside.out = false;
      return movePlayer(HOME.position, HOME.yaw, true);
    }
    const kind = ownKind();
    bikeLive.on = false;
    helmetOn.set(false);
    setRiding(false);
    // across the map it goes back to the stand; for a scene it waits right here, and says so
    if (stop === 'travel') bikeLive.bike = -1;
    else if (stop !== 'off' && stop !== 'selfie' && once('cycle-parked', 120)) sayCopy((c) => ({ title: kind === 'cycle' ? c.cycle.parked : c.ride.free.parked, body: '' }));
  };
  cycleActs.current = { mount: mountBike, end: endRide };
  // ---- Riding doubles (presence/pillion.ts): Hop on Back beside a live rider who is stopped or rolling slowly, Dismount any time. The rider
  // getting off (or going indoors, into a scene or off the channel), a seat, a scene of this player's own or a trip by the map steps the
  // passenger down beside the cycle: nobody is ever left sitting on air. A selfie, a wave and the reactions all work from the back seat
  const hopOn = () => {
    const { x, z } = playerPosRef.current;
    const id = hopTarget(x, z, crowd.people.values());
    const p = id ? crowd.people.get(id) : undefined;
    if (!id || !p || onStage.current || bikeLive.on || pillionLive.on || sleighLive.on || seat) return;
    sfx.unlock();
    sfx.cycleOn();
    thumbStick.release();
    pillionLive.on = true;
    pillionLive.rider = id;
    setPillion(id);
    setHopHere(null);
    setSelectedNpc(null);
    // the rider is told (addressed), everyone near sees the bubble
    if (startSay(HOP_ACT)) sendActPacedRef.current(id, HOP_ACT);
    if (once('cycle-back-on', 600)) sayCopy((c) => (touchHints ? c.cycle.touchBackOn : c.cycle.backOn));
  };
  const hopOff = (why: 'off' | 'rider' | 'gone' | 'scene' | 'travel') => {
    if (!pillionLive.on) return;
    const rider = crowd.people.get(pillionLive.rider);
    pillionLive.on = false;
    setPillion(null);
    if (why === 'rider' && rider) sayCopy((c) => ({ title: c.cycle.riderOff(rider.card.name), body: '' }));
    else if (why === 'rider' || why === 'gone') sayCopy((c) => ({ title: c.cycle.riderGone, body: '' }));
  };
  pillionActs.current = { on: hopOn, off: hopOff };
  // ---- Santa's Sleigh Ride (seasons/christmas/sleighRide.ts, SleighLayer.tsx), Dec 24-26: Board by the parked sleigh while it boards (a free
  // seat of six), ride the lap seated (the stick rests; a selfie, a wave and the reactions work), Drop Gift once a lap (the instant catch's
  // coins and daily cap), and step off at landing, so the seats stay fair: Fly Again boards the next lap. Step off before the lift; a seat,
  // a scene of this player's own or a trip by the map takes them off too, onto the pad
  const secondsToBoard = () => Math.ceil(SLEIGH_LOOP - ((sleighNow() / 1000) % SLEIGH_LOOP));
  const boardSleigh = () => {
    const v = sleighView.get();
    if (v.phase !== 'live' || v.stage !== 'board' || v.left <= 0 || !v.near || onStage.current || bikeLive.on || pillionLive.on || sleighLive.on || seat) return;
    sfx.unlock();
    const i = freeSleighSeat(sleighBridge.taken());
    if (i < 0) return sayCopy((c) => c.sleigh.full(secondsToBoard()));
    thumbStick.release();
    Object.assign(sleighLive, { on: true, seat: i, lap: v.lap });
    setOnSleigh(true);
    trackAction('sleigh');
    setSelectedNpc(null);
    sfx.sleighBells();
    sayCopy((c) => c.sleigh.boarded(i + 1, v.left));
  };
  const leaveSleigh = (why: 'off' | 'landed' | 'scene' | 'travel') => {
    if (!sleighLive.on) return;
    const aloft = sleighView.get().stage !== 'board';
    sleighLive.on = false;
    setOnSleigh(false);
    if (why === 'landed') {
      setFlewSleigh(true);
      sayCopy((c) => c.sleigh.landed);
    } else if (why === 'scene' && aloft) sayCopy((c) => c.sleigh.gone);
  };
  const dropSleighGift = () => {
    const v = sleighView.get();
    if (!sleighLive.on || v.stage !== 'fly' || sleighLive.giftLap === sleighLive.lap) return;
    sfx.unlock();
    sleighLive.giftLap = sleighLive.lap;
    setSleighGiftLap(sleighLive.lap);
    sleighBridge.dropGift();
    sfx.sleighBells(false);
    const coins = gift(day, FESTIVE_PAY.catch) ? FESTIVE_PAY.catch.coins : 0;
    if (coins) sfx.coins();
    sayCopy((c) => c.sleigh.gift(coins));
    // everyone near sees it fall from this seat, and the bubble
    if (startSay(GIFT_ACT, true)) sendActPacedRef.current('', GIFT_ACT);
  };
  sleighActs.current = { board: boardSleigh, off: leaveSleigh, gift: dropSleighGift };
  // the lap boarded for is over (the next one has begun): stepped off at the pad. Two who took one seat in the same breath: one moves over
  const sleighClash = useRef(0);
  useEffect(() => {
    if (!onSleigh) return;
    if (sleigh.phase !== 'live') return sleighActs.current.off('scene');
    if (sleigh.lap > sleighLive.lap) return sleighActs.current.off('landed');
    if (sleigh.stage !== 'board' || !sleighBridge.taken().has(sleighLive.seat)) return;
    window.clearTimeout(sleighClash.current);
    sleighClash.current = window.setTimeout(() => {
      const taken = sleighBridge.taken();
      if (!sleighLive.on || !taken.has(sleighLive.seat) || sleighView.get().stage !== 'board') return;
      const i = freeSleighSeat(taken);
      if (i < 0) return sleighActs.current.off('off');
      sleighLive.seat = i;
    }, 250 + Math.random() * 900);
  }, [onSleigh, sleigh]);
  useEffect(() => () => window.clearTimeout(sleighClash.current), []);
  /** The horn's key and its chip on a laptop: the ride itself sounds it (ride/mount.ts, never faster than a thumb), and then `honked` */
  const ringBell = useCallback(() => {
    if (!bikeLive.on) return;
    sfx.unlock();
    rideInput.horn++;
  }, []);
  /** It has honked: the others hear it and see it over your head (a bubble already up, or the pace, only lets it sound here); the two students nearest turn
   *  round with a hand up, a breath apart, and Biscuit, if near, has the last word */
  const honked = useCallback((_kind: MountId) => {
    if (startSay(BELL)) sendActPacedRef.current('', BELL);
    if (!once('honk-heard', 2.4)) return;
    const { x, z } = bikeLive.pose;
    const gap = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z);
    liveNpcPositionsRef.current
      .filter((p) => gap(p) < MOUNT.heard)
      .sort((p, q) => gap(p) - gap(q))
      .slice(0, 2)
      .forEach((p, i) => window.setTimeout(() => npcWavesBack(p.npc.id), 120 + i * 260));
    if (gap(dog.pose) < MOUNT.heard + 3) dog.cue('horn', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dog]);
  const onBikeBack = useCallback((kind: MountId) => {
    if (once('cycle-back', 60)) sayCopy((c) => ({ title: kind === 'cycle' ? c.cycle.back : c.ride.free.back, body: '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sayCopy]);
  const mountView = useStore(mountHud)?.view ?? null;

  const cutView = useMemo(() => createStore<CutView | null>(null), []);
  const ptInput = useRef<PtLayerInput>({ freedom: 'paused', eligible: false, alert: false, night: false, cut: null, skip: false, hold: null, freeze: false, lapOn: false, mood: { act: null, at: 0 } });
  const ptUntil = useRef(cooldownUntil());
  const ptSince = useRef(cooldownSince());
  const lappedToday = progress.conduct.day === day && (progress.conduct.counts.lap ?? 0) >= 1;
  // never during an errand, a match or a seat; a window only makes everything wait
  const arrearsOn = session?.plugin.id === ARREARS_ID;
  // (but Arrear Clearance: he is on his rounds all through it)
  ptInput.current.freedom = cutOn || (session && !arrearsOn) || seat || onSleigh ? 'busy' : busy ? 'paused' : 'free';
  ptInput.current.eligible = arrearsOn || ptEligible({ conduct: progress.conduct.score, hour, now: Date.now(), until: ptUntil.current, since: ptSince.current, lappedToday });
  ptInput.current.alert = !arrearsOn && ptAlert(progress.conduct.score);
  ptInput.current.night = arrearsOn || ptNightDuty(progress.conduct.score, hour);
  /** He is out after you right now (whistle or run): the HUD's warning and the music's chase pulse follow it */
  const [ptChasing, setPtChasing] = useState(false);
  /** The HUD's PT Sir warning: chasing; on patrol for a meter below 50 (day or Night Duty); nothing once he is rested off or the meter is back */
  const ptWarning: PtWarning = asleep ? null : ptChasing ? 'chase' : arrearsOn ? 'rounds' : ptInput.current.eligible ? (ptInput.current.night ? 'night' : 'patrol') : null;
  // The music (audio/soundtrack.ts, musicManifest.ts): the title's theme, then the campus by the IST hour, PT Sir's pulse under his patrol
  // and his chase, the chase track low under Ground League's crowd, quiet in the cut-scene
  // Sheru Bhai's lounge: inside the gazebo the night track plays behind a warm low-pass (in at 3.8 m from its middle, out past 4.6)
  const [inLounge, setInLounge] = useState(false);
  useEffect(() => {
    if (!VIP_ON) return;
    const id = window.setInterval(() => {
      const d = Math.hypot(playerPosRef.current.x - LOUNGE_MIDDLE[0], playerPosRef.current.z - LOUNGE_MIDDLE[1]);
      setInLounge((was) => (was ? d < 4.6 : d < 3.8));
    }, 400);
    return () => window.clearInterval(id);
  }, []);
  // the classroom: the day track through its walls, the chase loop punched in once Last Bench Dodge's streak runs high (App re-renders
  // only when that answer flips, never on each point)
  const classMood = useSyncExternalStore(dodgeHud.subscribe, () => classroomMusic(dodgeHud.get()));
  const musicMode = CINE
    ? 'off'
    : pickMusic({
        title: titleOn,
        quiet: cutOn,
        league: leagueOn,
        chase: ptWarning === 'chase' || rideOn || session?.plugin.id === PT_LAP_ID,
        watch: ptWarning === 'patrol' || ptWarning === 'night' || ptWarning === 'rounds',
        lounge: (inLounge && roaming) || hallOn,
        classroom: classOn ? classMood : undefined,
        hour,
      });
  // lower on a bench, which plays its own soundscape (not on Sheru Bhai's sofa: the lounge's music is the point)
  useSoundtrack(musicMode, seat !== null && seat.id !== VIP_SEAT_ID);
  // a student's card open: the music steps back while they talk
  useEffect(() => {
    holdMusicDuck('dialogue', selectedNpc ? MUSIC_DUCKS.dialogue : null);
  }, [selectedNpc]);
  ptInput.current.lapOn = session?.plugin.id === PT_LAP_ID;

  // ---- Selfie Mode (core/selfie, ui/selfie): anywhere on the open campus. Not in Ground League, on a seat (except Sheru Bhai's sofa), in
  // Holiday Snap, a cut-scene or a PT Sir chase: any of those starting puts the phone away. The HUD and the touch controls step aside while it is on
  const selfieMode = useStore(selfieOn);
  // nobody rides indoors, on a bench or into a scene: off the cycle first (it waits there)
  useEffect(() => {
    if (!riding) return;
    if (seat) cycleActs.current.end('seat');
    else if (session || immersive || asleep || cutOn) cycleActs.current.end(leagueOn ? 'league' : 'indoors');
    else if (selfieMode) cycleActs.current.end('selfie');
  }, [riding, seat, session, immersive, asleep, cutOn, leagueOn, selfieMode]);
  // a back seat holds through a selfie, but not into a seat or a scene: stepped down first
  useEffect(() => {
    if (pillion && (seat || session || immersive || asleep || cutOn)) pillionActs.current.off('scene');
  }, [pillion, seat, session, immersive, asleep, cutOn]);
  useEffect(() => {
    if (onSleigh && (seat || session || immersive || asleep || cutOn)) sleighActs.current.off('scene');
  }, [onSleigh, seat, session, immersive, asleep, cutOn]);
  const onVipSofa = seat?.id === VIP_SEAT_ID;
  const onFoot = !riding && !pillion && !onSleigh && !seat;
  onFootRef.current = onFoot;
  const selfieAllowed = roaming && hasArrived && !titleOn && !asleep && (!seat || onVipSofa) && !snapping && !ptChasing && !cutOn;
  /** Make It Rain from his sofa or from a selfie beside him (he is in the picture): the same act as the spot by him */
  const rainNow = useCallback(() => sheruActs.current.rain(), []);
  const nearSheru = VIP_ON && Math.hypot(playerPosRef.current.x - SHERU_AT[0], playerPosRef.current.z - SHERU_AT[1]) < SHERU_SELFIE_RANGE;
  const [selfieShot, setSelfieShot] = useState<SelfieShot | null>(null);
  const [cardShot, setCardShot] = useState<{ shot: CardShot; caption: PostcardCaption } | null>(null);
  cardRig.christmas = activeSeason.id === 'christmas';
  const [flash, setFlash] = useState(0);
  const shutterBusy = useRef(false);
  useEffect(() => {
    if (selfieMode && !selfieAllowed) selfieOn.set(false);
  }, [selfieMode, selfieAllowed]);
  useEffect(() => {
    if (!selfieMode) {
      setSelfieShot(null);
      setCardShot(null);
      restoreSnapMode();
      return;
    }
    // a locked sprint must not run on behind it, and a student's card closes
    thumbStick.release();
    setSelectedNpc(null);
  }, [selfieMode]);
  const startSelfie = useCallback(() => {
    sfx.unlock();
    cycleActs.current.end('selfie');
    // Drone view draws the campus for the overview (detailZones): a selfie is taken at street level
    setCameraMode((m) => (m === 'drone' ? 'third' : m));
    cardRig.group = null;
    selfieOn.set(true);
  }, []);
  const endSelfie = useCallback(() => selfieOn.set(false), []);
  // a selfie together's host raises the phone when the guest steps in (campusEvents.acted, above)
  const startSelfieRef = useRef(startSelfie);
  startSelfieRef.current = startSelfie;
  const selfieAllowedRef = useRef(selfieAllowed);
  selfieAllowedRef.current = selfieAllowed;
  const retakeSelfie = useCallback(() => {
    setSelfieShot(null);
    setCardShot(null);
  }, []);
  /**
   * The shutter: the frame is copied (capture.ts) as soon as the camera has come all the way into the selfie (a press while it is still on
   * its way waits up to a second for it), the flash plays, and the preview opens once the flash has faded
   */
  const takeSelfie = useCallback(() => {
    if (shutterBusy.current || !selfieOn.get()) return;
    shutterBusy.current = true;
    const started = performance.now();
    const fire = () => {
      if (!selfieOn.get()) {
        shutterBusy.current = false;
        return;
      }
      if (selfieRig.shown < 0.999 && performance.now() - started < 1000) {
        requestAnimationFrame(fire);
        return;
      }
      shootRef.current();
    };
    fire();
  }, []);
  /** Snap Postcard over a standoff (presence/emotes.ts): one tap frames everybody in it, presses the shutter and prints the shout on the card */
  const snapStandoff = useCallback(() => {
    const s = myStandoff.get();
    if (!s || !selfieAllowedRef.current) return;
    snapMode.set('card');
    cardRig.want = null;
    startSelfie();
    cardRig.group = { x: s.plan.x, z: s.plan.z, bearings: standoffBearings(s.plan), shout: xmasFun.get() ? COPY[vibe].person.santa.shout : COPY[vibe].person.standoff.shout };
    cardRig.reach = CARD_GROUP.reach;
    window.setTimeout(takeSelfie, 60);
  }, [startSelfie, takeSelfie, vibe]);
  /** The group postcard of a Chai Cheers clink: everybody round the middle of it */
  const snapCheers = useCallback(() => {
    const c = cheeredRef.current;
    if (!c || !selfieAllowedRef.current) return;
    snapMode.set('card');
    cardRig.want = null;
    startSelfie();
    const { reach, ...group } = c.group;
    cardRig.group = { ...group, shout: COPY[vibe].chaiCheers.shout };
    cardRig.reach = reach;
    setCheered(null);
    window.setTimeout(takeSelfie, 60);
  }, [startSelfie, takeSelfie, vibe]);
  const openCamera = useCallback(() => (myStandoff.get() ? snapStandoff() : cheeredRef.current ? snapCheers() : startSelfie()), [snapStandoff, snapCheers, startSelfie]);
  /** What is printed on a postcard: the place where the player stands, in their voice, and their name if they typed one */
  const postcardHere = () => {
    if (!selfieAllowed) return;
    snapMode.set('card');
    cardRig.want = 'buddha';
    startSelfie();
  };
  postcardRef.current = postcardHere;
  const cardCaption = (): PostcardCaption => {
    const at = cardPlace(playerPosRef.current.x, playerPosRef.current.z, cardRig.christmas);
    const t = COPY[vibe];
    const place = onSleigh ? t.sleigh.skySelfie : at === 'tower' || at === 'tree' ? t.postcard.places[at] : indoors ? t.lobby.place : placeLabel(t, detectDistrict(playerPosRef.current.x, playerPosRef.current.z));
    return { brand: 'MVIT World Beta', place, name: profile.name.trim(), site: SITE_URL.replace(/^https?:\/\//, ''), ...(cardRig.group ? { shout: cardRig.group.shout } : {}), ...(nyOn && nyMoment().stamp > 0 ? { stamp: { top: t.world.stamp.top, midnight: t.world.stamp.mid, bottom: t.world.stamp.bottom(nyMoment().year) } } : xmasFun.get() ? { stamp: { top: t.postcard.xmas.top, bottom: t.postcard.xmas.bottom(xmasYear()) } } : {}) };
  };
  const shoot = () => {
    const card = snapMode.get() === 'card';
    const cards = card ? (selfieCamera.card?.() ?? null) : null;
    const caption = cardCaption();
    const shot = card ? null : (selfieCamera.capture?.() ?? null);
    sfx.unlock();
    sfx.shutter();
    trackAction('postcard');
    setFlash((n) => n + 1);
    selfieRig.shots++;
    window.setTimeout(() => {
      shutterBusy.current = false;
      if (!selfieOn.get()) return;
      if (cards) setCardShot({ shot: cards, caption });
      else if (shot) setSelfieShot(shot);
    }, 420);
  };
  const shootRef = useRef(shoot);
  shootRef.current = shoot;
  const selfieCaption = useMemo<SelfieCaption>(
    () => {
      const spotName = indoors ? COPY[vibe].lobby.place : placeLabel(COPY[vibe], district);
      return { place: onSleigh ? COPY[vibe].sleigh.skySelfie : nyOn ? COPY[vibe].newYear.stamp(nyMoment().year, spotName) : pongalOn ? COPY[vibe].pongal.stamp(pongalYearAt(), spotName) : spotName, time: palette.timeLabel, brand: 'MVIT World', site: SITE_URL.replace(/^https?:\/\//, ''), invite: COPY[vibe].selfie.invite };
    },
    [vibe, district, indoors, palette.timeLabel, onSleigh, nyOn, pongalOn]
  );
  // For shots: `?selfie=1` raises the phone after arrival (`?selfie=card`: a postcard, `&fmt=story|wide`), with `&pose=wave|flex`, `&reach=stick`, `&syaw=N` (radians round the hero) and
  // `&spitch=N`; `&snap=1` presses the shutter too (the frame and the look come from the saved choice, see the shots' `storage`)
  const selfieShotParams = useRef(searchParams.has('selfie'));
  useEffect(() => {
    if (!hasArrived || !selfieShotParams.current) return;
    const pose = searchParams.get('pose') as SelfiePose | null;
    if (pose && SELFIE_POSES.includes(pose)) selfiePose.set(pose);
    if (searchParams.get('reach') === 'stick') setSelfieReach('stick');
    snapMode.set(searchParams.get('selfie') === 'card' ? 'card' : 'selfie');
    const fmt = searchParams.get('fmt') as CardFormat | null;
    if (fmt && CARD_FORMATS.includes(fmt)) cardFormat.set(fmt);
    const timers = [
      window.setTimeout(() => {
        selfieShotParams.current = false;
        selfieOn.set(true);
      }, 2500),
      window.setTimeout(() => {
        const yaw = Number(searchParams.get('syaw'));
        const pitch = Number(searchParams.get('spitch'));
        if (Number.isFinite(yaw)) selfieRig.yaw += yaw;
        if (searchParams.has('spitch') && Number.isFinite(pitch)) selfieRig.pitch = pitch;
      }, 2700),
    ];
    // the shutter once the selfie has been fully on for a moment (a headless boot can take several seconds)
    let held = 0;
    const poll = searchParams.has('snap')
      ? window.setInterval(() => {
          held = selfieRig.shown >= 1 ? held + 1 : 0;
          if (held >= 6) {
            window.clearInterval(poll);
            takeSelfie();
          }
        }, 250)
      : 0;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(poll);
    };
  }, [hasArrived, searchParams, takeSelfie]);
  const ptMood = (act: PtLayerInput['mood']['act']) => {
    ptInput.current.mood = { act, at: performance.now() / 1000 };
  };
  const ptCooldown = (kind: PtCooldown) => {
    ptUntil.current = startCooldown(kind);
    ptSince.current = Date.now();
  };
  /** Calls `f` once the player stands near (x, z): a staged or scripted move can take a moment to land */
  const whenAt = useCallback((x: number, z: number, f: () => void, patience = 20000) => {
    const started = Date.now();
    const poll = () => {
      const p = playerPosRef.current;
      if (Math.hypot(p.x - x, p.z - z) < 1.5) f();
      else if (Date.now() - started < patience) window.setTimeout(poll, 150);
    };
    poll();
  }, []);
  /**
   * A friend's link: set down there, then `f`. On a slow phone the player's controller may not be up yet and the move is lost, so it is sent again
   * until they stand there (or have gone somewhere else by themselves, half a minute on)
   */
  const bringTo = useCallback((position: [number, number, number], yaw: number, f: () => void) => {
    const [x, , z] = position;
    let sent = 0;
    const go = () => {
      const p = playerPosRef.current;
      if (Math.hypot(p.x - x, p.z - z) < 1.5) return f();
      if (asleepRef.current || sent >= 60) return;
      if (sent++ % 4 === 0) movePlayer(position, yaw, true);
      window.setTimeout(go, 500);
    };
    go();
  }, [movePlayer]);
  // ---- MVIT Ground League (core/league): the curtain closes, the campus sleeps and the arena mounts behind it, the curtain opens.
  // Leaving runs the same in reverse and puts the player back at the desk. Nothing of the arena outlives the session
  const swapping = useRef(false);
  const curtainTimers = useRef<number[]>([]);
  const curtainAfter = (seconds: number, f: () => void) => {
    curtainTimers.current.push(window.setTimeout(f, seconds * 1000));
  };
  useEffect(() => () => curtainTimers.current.forEach((t) => window.clearTimeout(t)), []);
  /** Opens the curtain once `ready` holds (or after a while regardless, so a slow device never stays behind it) */
  const openCurtainWhen = (ready: () => boolean) => {
    const started = Date.now();
    const poll = () => {
      if (ready() || Date.now() - started > 15000) {
        curtainAfter(CURTAIN.hold, () => {
          setCurtain('opening');
          curtainAfter(CURTAIN.open, () => {
            setCurtain('off');
            swapping.current = false;
          });
        });
      } else window.setTimeout(poll, 60);
    };
    poll();
  };
  const near = (x: number, z: number) => Math.hypot(playerPosRef.current.x - x, playerPosRef.current.z - z) < 1.5;
  /**
   * `where`: stand somewhere else on the ground than Blue's first spawn (`?arena=1&at=...`, for the shots). `duel`: a 1v1 duel from the
   * campus (core/duel): the one who invited hosts its room, the other joins it, no lobby and no code to type
   */
  const enterLeague = (where?: { position: [number, number, number]; yaw: number }, duel?: { room: string; role: 'host' | 'guest' }) => {
    if (swapping.current || asleepRef.current) return;
    swapping.current = true;
    thumbStick.release();
    sfx.unlock(); // inside a tap or a key press
    fullscreenOnTouch(touchHints); // also inside it: the browser's bars go away for the match
    // the Squad Lobby opens on the pitch; `&autostart` (the shots) goes straight into a match, `&room=1234` (an invite link) joins a room
    squadReset({ name: profile.name, colour: profile.color });
    const roomCode = duel ? null : searchParams.get('room');
    if (duel) void (duel.role === 'host' ? hostDuel(duel.room) : joinDuel(duel.room));
    else if (searchParams.has('autostart')) {
      if (searchParams.get('team') === 'orange') pickSeat('orange', 0); // `&team=orange` (the shots): play for Orange
      startSquadMatch();
    }
    // `&hud=edit` (the shots) opens the Custom HUD editor once the arena is up
    if (searchParams.get('hud') === 'edit') window.setTimeout(() => hudEditing.set(true), 2500);
    else if (roomCode && validCode(roomCode)) void joinRoom(roomCode);
    setSelectedNpc(null);
    setOpenWindow(null);
    standUp();
    setCurtainScene('league');
    setCurtainBack(false);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      if (session && session.plugin.id !== GROUND_LEAGUE_ID) finish({ outcome: 'lost', reason: 'travel' }); // an errand does not come along
      if (dog.following) dog.sendHome(); // Biscuit waits at home; the arena is no place for a dog
      liveNpcPositionsRef.current = [];
      setNearestNpc(null);
      setDogNear(false);
      setWatched(false);
      setSpot(null);
      const options: LeagueOptions = { highDetail: quality.highDetail, shadows: quality.shadows, team: 'blue', slot: 0, ...leagueShotOptions() };
      // the match is a shooter: Shoulder or Eyes only (a drone kept only when the URL asks for the overview, for the shots)
      setCameraMode((m) => {
        if (!leagueRef.current) campusView.current = m;
        const asked = TEST_PARAMS.get('view'); // the shots
        if (asked) return m === 'first' || (m === 'drone' && asked === 'drone') ? m : 'third';
        return readLeagueView();
      });
      const pitch = Number(searchParams.get('pitch'));
      leagueAim.startPitch = searchParams.has('pitch') && Number.isFinite(pitch) ? pitch : 0.06;
      start(groundLeague, options);
      const pose = where ?? spawnPose(options.team, options.slot);
      movePlayer(pose.position, pose.yaw, true);
      sfx.whistle();
      openCurtainWhen(() => arenaReady.get() && near(pose.position[0], pose.position[2]));
    });
  };
  const leaveLeague = () => {
    if (swapping.current || !leagueRef.current) return;
    swapping.current = true;
    thumbStick.release();
    setCurtainScene('league');
    setCurtainBack(true);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      finish({ outcome: 'left' });
      setCameraMode(campusView.current);
      squadClose();
      movePlayer(LEAGUE_RETURN.position, LEAGUE_RETURN.yaw, true);
      openCurtainWhen(() => !arenaReady.get() && near(LEAGUE_RETURN.position[0], LEAGUE_RETURN.position[2]));
    });
  };
  const league = useRef({ enter: enterLeague, leave: leaveLeague });
  league.current = { enter: enterLeague, leave: leaveLeague };

  // ---- Direct 1v1 duels (core/duel, ui/DuelBar.tsx): ✏️ Pen Fight or ⚡ 1v1 League from a live player's card. Others see IN_MATCH while a
  // match or a scene has the screen; an invite to a player in a match, a window, a selfie or the Holiday Snap is answered busy without a tap
  useEffect(() => {
    setCampusBusy(immersive || asleep);
  }, [immersive, asleep]);
  duelSelf.busy = !roaming || asleep || !!session || hudHidden || selfieMode || titleOn || !hasArrived;
  duelSelf.pen = penInHand(progress);
  const duelNow = useStore(duels.state);
  // an answer that never came, the other player gone or in a match: checked twice a second and whenever the channel changes
  useEffect(() => {
    if (!onCampus) return;
    const id = window.setInterval(duels.tick, 500);
    const off = campusNet.subscribe(duels.tick);
    return () => {
      window.clearInterval(id);
      off();
    };
  }, [onCampus]);
  /**
   * ✏️ a live player picked in Pen Fight's window (PenLobby), or 🎯 in the classroom's "Challenge a live player": the window (or the room)
   * closes, and once this player is back on campus the invite goes out
   */
  const [challenge, setChallenge] = useState<{ id: string; game: 'pen' | 'dodge' } | null>(null);
  const challengeFromLobby = useCallback((id: string) => {
    setChallenge({ id, game: 'pen' });
    setOpenWindow(null);
  }, []);
  classActs.challenge = (id: string) => {
    setChallenge({ id, game: 'dodge' });
    classroomRef.current.leave();
  };
  useEffect(() => {
    if (!challenge) return;
    if (!roaming) {
      const id = window.setTimeout(() => setChallenge(null), 4000); // something else took the screen: forget it
      return () => window.clearTimeout(id);
    }
    setChallenge(null);
    const p = crowd.people.get(challenge.id);
    const why = duels.invite(challenge.id, challenge.game);
    if (why) sayCopy((c) => ({ title: why === 'cooldown' && p ? c.duel.again(duels.cooldownLeft(p)) : c.duel.blocked[why], body: '' }));
  }, [challenge, roaming, sayCopy]);
  /** The bar failed: whatever invite it showed ends (its own, or the one to this player) */
  const dropDuel = useCallback(() => {
    duels.cancel();
    duels.decline();
  }, []);
  /** The other player's name in a 1v1 League duel, for the wait on the ground */
  const [duelRival, setDuelRival] = useState<string | null>(null);
  // a yes on both screens: straight into the private match, the one who invited on the left (side 0) and hosting
  useEffect(() => {
    if (duelNow.phase !== 'go') return;
    const { game, room, role, card, rivalPen } = duelNow;
    duels.done();
    setLivePeer(null);
    setChatWith(null);
    const me = profile.name || COPY.general.arrival.fallbackName;
    const mine = penInHand(progress);
    if (game === 'pen') {
      const host = role === 'host';
      startPenFight({ mode: 'online', tier: 'fresher', pen: host ? mine : (rivalPen ?? mine), rivalPen: host ? (rivalPen ?? mine) : mine, side: host ? 0 : 1, names: host ? [me, card.name] : [card.name, me], room });
    } else if (game === 'dodge') {
      // 🎯 Last Bench Dodge, Throw vs Dodge: straight to the back bench, the one who invited throwing first
      const host = role === 'host';
      classroomRef.current.enter('bench', { room, role, names: host ? [me, card.name] : [card.name, me], colours: host ? [profile.color, card.colour] : [card.colour, profile.color], rival: { style: card.style, wear: card.wear, ...(card.look ? { look: card.look } : {}) } });
    } else {
      setDuelRival(card.name);
      league.current.enter(undefined, { room, role });
    }
  }, [duelNow, profile.name, profile.color, progress, startPenFight]);
  // an online Pen Fight's link closes with its session, however it ended
  useEffect(() => {
    const s = session;
    return () => (s?.memory.game as { close?: () => void } | undefined)?.close?.();
  }, [session]);
  // a 1v1 League duel that never starts (the other player never came, or their room could not be reached): back to campus with a word
  const duelWaiting = leagueOn && room.duel && room.phase === 'lobby' && curtain === 'off';
  const duelFailed = duelWaiting && (room.error !== null || room.left !== null);
  // the other player left mid-match (squad.ts afterLeave: no bot takes over): "<Name> left the duel", then back to campus after 6 s
  const duelLeft = leagueOn && room.duel && room.phase === 'match' ? room.left : null;
  useEffect(() => {
    if (!duelLeft) return;
    const id = window.setTimeout(() => league.current.leave(), Math.max(0, duelLeft.at + DUEL_LEFT_MS - Date.now()));
    return () => window.clearTimeout(id);
  }, [duelLeft]);
  useEffect(() => {
    if (!duelWaiting) return;
    const name = duelRival ?? '';
    const bail = () => {
      sayCopy((c) => ({ title: c.duel.noShow(name), body: '' }));
      league.current.leave();
    };
    if (duelFailed) return bail();
    const id = window.setTimeout(bail, DUEL_JOIN_MS + 5000);
    return () => window.clearTimeout(id);
  }, [duelWaiting, duelFailed, duelRival, sayCopy]);
  // ---- The Main Block classroom (core/classroom): the same curtain, but the player never moves. They wait at the glass doors while the
  // campus sleeps with nothing kept and the room borrows the camera; leaving cuts the camera back to them, standing where they were
  const enterClass = (view: ClassView = 'door', duel?: DodgeDuelSetup) => {
    if (swapping.current || asleepRef.current || onStage.current) return;
    swapping.current = true;
    markClassNews(); // found the classroom: no need to point them to it
    thumbStick.release();
    sfx.unlock(); // inside a tap or a key press
    setSelectedNpc(null);
    setOpenWindow(null);
    standUp();
    setCurtainScene('class');
    setCurtainBack(false);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      if (sessionRef.current && sessionRef.current.plugin.id !== CLASSROOM_ID) finish({ outcome: 'lost', reason: 'travel' }); // an errand does not come along
      if (dog.following) dog.sendHome(); // Biscuit waits outside
      liveNpcPositionsRef.current = [];
      setNearestNpc(null);
      setDogNear(false);
      setWatched(false);
      setSpot(null);
      classView.set(view);
      const options: ClassOptions = { highDetail: quality.highDetail, touch: quality.isTouchDevice || forceTouch, shirt: profile.color, lanyard: idWorn, dept: profile.dept, name: profile.name, ...(duel ? { duel } : {}) };
      start(classroom, options);
      openCurtainWhen(() => classReady.get());
    });
  };
  const leaveClass = () => {
    if (swapping.current || sessionRef.current?.plugin.id !== CLASSROOM_ID) return;
    swapping.current = true;
    thumbStick.release();
    setCurtainScene('class');
    setCurtainBack(true);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      finish({ outcome: 'left' });
      openCurtainWhen(() => !classReady.get());
    });
  };
  const classroomRef = useRef({ enter: enterClass, leave: leaveClass });
  classroomRef.current = { enter: enterClass, leave: leaveClass };
  classActs.leave = () => classroomRef.current.leave();
  const goToClass = useCallback(() => classroomRef.current.enter(), []);
  const liftToClass = useCallback((view: ClassView) => classroomRef.current.enter(view), []);
  // ---- The MVIT Auditorium (core/auditorium): the classroom's way in and out. Leaving with an act passed this visit pays the Hype Stage's
  // reward once, under its daily limit (useActivity: `win`)
  const enterHall = () => {
    if (swapping.current || asleepRef.current || onStage.current) return;
    swapping.current = true;
    thumbStick.release();
    sfx.unlock(); // inside a tap or a key press
    setSelectedNpc(null);
    setOpenWindow(null);
    standUp();
    setCurtainScene('hall');
    setCurtainBack(false);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      if (sessionRef.current && sessionRef.current.plugin.id !== HALL_ID) finish({ outcome: 'lost', reason: 'travel' }); // an errand does not come along
      if (dog.following) dog.sendHome(); // Biscuit waits outside
      liveNpcPositionsRef.current = [];
      setNearestNpc(null);
      setDogNear(false);
      setWatched(false);
      setSpot(null);
      hallView.set('door');
      hallHud.set(HALL_IDLE);
      const options: HallOptions = { highDetail: quality.highDetail, touch: quality.isTouchDevice || forceTouch, day };
      start(auditoriumStage, options);
      openCurtainWhen(() => hallReady.get());
    });
  };
  const leaveHall = () => {
    if (swapping.current || sessionRef.current?.plugin.id !== HALL_ID) return;
    swapping.current = true;
    thumbStick.release();
    setCurtainScene('hall');
    setCurtainBack(true);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      const passedAct = sessionRef.current?.memory.passed === true;
      finish(passedAct ? { outcome: 'won', seconds: HYPE.seconds } : { outcome: 'left' });
      openCurtainWhen(() => !hallReady.get());
    });
  };
  const hallRef = useRef({ enter: enterHall, leave: leaveHall });
  hallRef.current = { enter: enterHall, leave: leaveHall };
  hallActs.leave = () => hallRef.current.leave();
  // ---- The Campus Ride (core/ride), from the stand by the Main Gate: the same curtain. The campus stays, in its morning light, and the ride borrows
  // the camera; leaving sets the player down at the stand. A ride of three stops or more pays once a day, on the way out
  const enterRide = (stage: Partial<RideOptions> = {}) => {
    if (swapping.current || asleepRef.current || onStage.current) return;
    swapping.current = true;
    thumbStick.release();
    sfx.unlock(); // inside a tap or a key press
    fullscreenOnTouch(touchHints);
    setSelectedNpc(null);
    setOpenWindow(null);
    standUp();
    setCurtainScene('ride');
    setCurtainBack(false);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      if (sessionRef.current && sessionRef.current.plugin.id !== RIDE_ID) finish({ outcome: 'lost', reason: 'travel' }); // an errand does not come along
      if (dog.following) dog.sendHome(); // Biscuit does not ride
      liveNpcPositionsRef.current = [];
      setNearestNpc(null);
      setDogNear(false);
      setWatched(false);
      setSpot(null);
      const options: RideOptions = { shadows: quality.shadows, touch: quality.isTouchDevice || forceTouch, ...ownHands(profile.style, profile.color), ...stage };
      start(campusRide, options);
      openCurtainWhen(() => rideReady.get());
    });
  };
  /** `free`: Free Ride on the sheet. Behind the same curtain onto that one of the pair parked by the Main Gate, engine running, and the campus is theirs */
  const leaveRide = (free?: 'scooter' | 'auto') => {
    if (swapping.current || sessionRef.current?.plugin.id !== RIDE_ID) return;
    swapping.current = true;
    thumbStick.release();
    setCurtainScene('ride');
    setCurtainBack(true);
    setCurtain('closing');
    curtainAfter(CURTAIN.close, () => {
      setCurtain('held');
      const passed = sessionRef.current?.memory.passed === true;
      finish(passed ? { outcome: 'won', seconds: RIDE_PAID.seconds } : { outcome: 'left' });
      if (free) {
        const which = free === 'scooter' ? 3 : 4;
        if (bikeLive.bike === which) bikeLive.bike = -1; // left somewhere earlier: it is back at the gate
        const stand = standBike(which);
        const [sx, sz] = [stand.x + Math.cos(stand.yaw) * 1.3, stand.z - Math.sin(stand.yaw) * 1.3];
        movePlayer([sx, 1.0, sz], stand.yaw - Math.PI, true);
        return openCurtainWhen(() => !rideReady.get() && near(sx, sz) && (bikeLive.on || cycleActs.current.mount(which)));
      }
      movePlayer([...RIDE_ARRIVAL], Math.atan2(RIDE_ARRIVAL[0] - RIDE_STAND.x, RIDE_ARRIVAL[2] - RIDE_STAND.z), true);
      openCurtainWhen(() => !rideReady.get() && near(RIDE_ARRIVAL[0], RIDE_ARRIVAL[2]));
    });
  };
  const rideRef = useRef({ enter: enterRide, leave: leaveRide });
  rideRef.current = { enter: enterRide, leave: leaveRide };
  rideActs.leave = () => rideRef.current.leave();
  rideActs.free = (vehicle) => rideRef.current.leave(vehicle);
  // ---- Gully Cricket: Super Over (core/activities/superOver): at the batter's stumps on the Sports Ground's strip, if nothing else runs
  const cricketRef = useRef(() => {});
  cricketRef.current = () => {
    if (sessionRef.current || onStage.current || asleepRef.current) return;
    thumbStick.release();
    sfx.unlock(); // inside a tap or a key press
    standUp();
    setSelectedNpc(null);
    start(superOver, { day });
  };
  /** Near the Main Block's glass doors: its card (the lobby is open, the wings come next) and Go to Class */
  const [atMainBlock, setAtMainBlock] = useState(false);
  /** In its lobby, at a corridor's closed doors, or just after a tap on them from further off: the same card, with the same vote */
  const [atWing, setAtWing] = useState<Wing | null>(null);
  const [askedWing, setAskedWing] = useState<Wing | null>(null);
  const askWing = useCallback((wing: Wing) => setAskedWing(wing), []);
  const wingHere = atWing ?? askedWing;
  useEffect(() => {
    if (!askedWing) return;
    const id = window.setTimeout(() => setAskedWing(null), 9000);
    return () => window.clearTimeout(id);
  }, [askedWing]);
  /** At a closed door or a bus in the yard: its "Opening soon" or trip card (world/teases.ts). The same object while it stays, so no re-render */
  const [teaseSpot, setTeaseSpot] = useState<TeaseSpot | null>(null);
  /** At a shut door, a boom or the barricades of the surroundings: "Building in progress" (world/south/soonSpots.ts) */
  const [soonSpot, setSoonSpot] = useState<SoonSpot | null>(null);
  const onLeaveLeague = useCallback(() => league.current.leave(), []);
  const startFromLobby = useCallback(() => {
    sfx.unlock();
    fullscreenOnTouch(touchHints);
  }, [touchHints]);

  /** Caught: the cut-scene takes the screen. `hold` keeps it on one beat (shots only) */
  const beginCut = (hold: number | null = null) => {
    thumbStick.release();
    setSelectedNpc(null);
    setOpenWindow(null);
    Object.assign(ptInput.current, { cut: newCut(), skip: false, hold });
    sfx.whistle(true);
    sfx.buzz(80);
    setCutOn(true);
  };
  const ptEvents = useRef<(events: PtEvent[]) => void>(() => {});
  ptEvents.current = (events) => {
    const appeared = events.some((e) => e.type === 'appear');
    for (const e of events) {
      switch (e.type) {
        case 'appear':
          setPtChasing(true);
          sfx.whistle(true);
          sfx.buzz(40);
          dogHears('whistle');
          if (sessionRef.current?.plugin.id === ARREARS_ID) sayCopy((c) => c.arrears.sir);
          else if (ptInput.current.night) sayCopy((c) => c.pt.nightDuty(touchHints));
          else sayCopy((c) => c.pt.spotted(touchHints));
          break;
        case 'whistle': {
          if (appeared) break;
          const { x, z } = playerPosRef.current;
          if (Math.hypot(pt.pose.x - x, pt.pose.z - z) < 30) sfx.whistle();
          ptMood('blow');
          break;
        }
        case 'caught':
          setPtChasing(false);
          if (sessionRef.current?.plugin.id === ARREARS_ID) {
            // no lap of the ground: the last slip goes back where it lay, and so does he
            const run = arrearsOf(sessionRef.current);
            const back = arrearsCaught(run);
            sfx.whistle(true);
            sfx.buzz(80);
            ptMood('shake');
            sayCopy(({ arrears: t }) => (back === null ? t.advice(ARREARS.advice) : t.caught(t.slips[run.slips[back].id].name)));
            pt.dismiss();
            break;
          }
          beginCut();
          break;
        case 'escaped': {
          setPtChasing(false);
          if (sessionRef.current?.plugin.id !== ARREARS_ID) ptCooldown('escape');
          const why = e.why;
          if (why !== 'called-off') sayCopy((c) => c.pt.escaped[why]);
          break;
        }
        case 'go':
          break;
      }
    }
  };
  const onPtEvents = useCallback((events: PtEvent[]) => ptEvents.current(events), []);
  /** What he sees (ptSight.ts): the sting when he spots the player, one line as they slip away. Sound and buzz keep to the mute button (sfx) */
  const onPtSight = useCallback((events: PtSightEvent[]) => {
    for (const e of events) {
      if (e === 'spotted') {
        ptCallout.set(null); // the last chase's line does not play again
        sfx.spotted();
        sfx.buzz(60);
      } else if (e === 'seen-again') sfx.buzz(25);
      else {
        sfx.slipAway();
        ptCallout.set({ n: (ptCallout.get()?.n ?? 0) + 1, kind: e });
      }
    }
  }, []);
  /** Biscuit was following when the cut-scene moved the player: it comes along to the start line */
  const dogAlong = useRef(false);
  const ptCut = useRef<(what: 'move' | 'end') => void>(() => {});
  ptCut.current = (what) => {
    if (what === 'move') {
      dogAlong.current = dog.following;
      movePlayer([LAP_START.x, 1.2, LAP_START.z], LAP_START.yaw, true);
      pt.coach(LAP_COACH.x, 0, LAP_COACH.z, Math.atan2(LAP_START.x - LAP_COACH.x, LAP_START.z - LAP_COACH.z));
      if (dogAlong.current) whenAt(LAP_START.x, LAP_START.z, () => dog.adopt(LAP_START.x, 0, LAP_START.z, LAP_START.yaw));
      return;
    }
    Object.assign(ptInput.current, { cut: null, hold: null, skip: false });
    setCutOn(false);
    standUp();
    start(ptLap);
    sfx.whistle();
    ptMood('blow');
  };
  const onPtCut = useCallback((what: 'move' | 'end') => ptCut.current(what), []);
  const skipCut = useCallback(() => {
    ptInput.current.skip = true;
    ptInput.current.hold = null;
  }, []);
  ptLapEnded.current = (result) => {
    const leaveIn = (ms: number) => window.setTimeout(() => pt.dismiss(), ms);
    if (result.outcome === 'won') {
      conduct(day, 'lap');
      ptCooldown('lap');
      sfx.result(true);
      ptMood('cheer');
      const seconds = result.seconds;
      sayCopy((c) => c.pt.done(seconds));
      if (dog.cheer()) window.setTimeout(() => sayCopy((c) => c.pt.withDog), 1400);
      leaveIn(7000);
    } else if (result.outcome === 'lost' && result.reason === 'time') {
      ptCooldown('fail');
      sfx.result(false);
      ptMood('shake');
      sayCopy((c) => c.pt.slow(touchHints));
      leaveIn(5000);
    } else {
      // given up, or off by the map: a Gate Rebel for today
      ptCooldown('bail');
      sfx.whistle(true);
      ptMood('shake');
      sayCopy((c) => c.pt.bail);
      leaveIn(result.outcome === 'lost' && result.reason === 'travel' ? 0 : 3500);
    }
  };

  // ---- Arrear Clearance (core/activities/arrears.ts), from the reception or the Campus Board while New Year is on: five slips, PT Sir about, the
  // shredder at the reception, and the certificate
  const [dues, setDues] = useState<NoDues | null>(null);
  startArrears.current = () => {
    if (onStage.current) return;
    sfx.unlock();
    standUp();
    start(arrearRun);
    setOpenWindow(null);
    sayCopy((c) => c.arrears.start);
  };
  arrearsEnded.current = (result) => {
    const run = sessionRef.current ? arrearsOf(sessionRef.current) : null;
    setPtChasing(false);
    if (pt.shown) pt.dismiss();
    if (result.outcome === 'won' && run) {
      win(day, ARREARS_ID, result.seconds, arrearRun.reward!);
      setDues({ name: profile.name.trim(), dept: profile.dept, seconds: result.seconds, slips: run.slips.map((s) => s.id), caught: run.caught, year: nyMoment().year - 1 });
      window.setTimeout(() => open('nodues'), 900);
    } else if (result.outcome === 'lost' && result.reason === 'time') {
      sfx.result(false);
      sayCopy((c) => c.arrears.slow);
    }
  };

  const liveNpcPositionsRef = useRef<Array<{ npc: CampusNPC; x: number; z: number }>>([]);

  // Android tab-resume recovery: re-bake lighting, or remount the Canvas if its WebGL context never returns
  const [envVersion, setEnvVersion] = useState(0);
  const [canvasKey, setCanvasKey] = useState(0);
  const handleRebakeEnvironment = useCallback(() => setEnvVersion((v) => v + 1), []);
  const handleContextUnrecoverable = useCallback(() => {
    setTeleportCmd(null); // a stale teleport must not replay on the fresh Player
    setCanvasKey((k) => k + 1);
  }, []);

  const setGraphics = useCallback((g: Graphics) => {
    persistGraphics(g);
    setGraphicsNow(g);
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
    // `?at=`, `?open=` and `?play=` are for testing: Preview and local hosts only. A friend's `?parcel=` and `?from=`, a bus card's `?bus=` and a
    // match invite's `?arena=1&room=` work everywhere
    const play = isPreviewHost() ? searchParams.get('play') : null;
    const at = isPreviewHost() ? searchParams.get('at')?.split(',').map(Number) : undefined;
    const seatAsked = isPreviewHost() ? SEATS.find((b) => b.id === searchParams.get('seat')) : undefined;
    // `&slot=0|1|2`: the left, middle or right place on it
    const bench = seatAsked && searchParams.has('slot') ? seatSlot(seatAsked, Number(searchParams.get('slot'))) : seatAsked;
    // No cleanup: this runs once, and a later render (progress, StrictMode) must not cancel the sitting down or the match.
    // The player's controller mounts only once the colliders are built: a move sent before that is lost, so everything waits a moment
    const later = (ms: number, f: () => void) => window.setTimeout(f, ms);
    const outThere = at && TEST_PARAMS.has('ride') && (at[1] > 184 || at[0] < -110);
    if (at && at.length >= 2 && at.every(Number.isFinite) && !outThere) later(1000, () => bringTo([at[0], at[3] ?? 1.6, at[1]], at[2] ?? 0, () => {}));
    // `?xmas=1&from=Name&dept=CSE` (a friend's wish link): straight to the tree, their star lit and waiting
    if (friendWish && !at && !bench && searchParams.get('arena') !== '1')
      later(1000, () => {
        if (asleepRef.current || swapping.current) return;
        const { position, yaw } = WISH_ARRIVAL;
        bringTo(position, yaw, () => {
          later(700, () => festive.light(true));
          setFriendBanner('lit');
        });
      });
    // `?parcel=laps` (a friend's Secret Santa Parcel): to the reception, where it waits. After Christmas week it is opened where you stand, on
    // whatever campus the day has; a label that is not one of ours only says so. A wish link in the same address goes first
    if (friendParcel && !friendWish && !bench && searchParams.get('arena') !== '1')
      later(1000, () => {
        if (asleepRef.current || swapping.current) return;
        const { id } = friendParcel;
        if (!id) return later(3500, () => sayCopy((c) => c.parcel.lost)); // once the loading screen has gone
        const show = (kind: 'friend' | 'late') => {
          setParcelView({ kind, id });
          open('parcel');
        };
        if (!xmasFun.get()) return later(1200, () => show('late'));
        if (at) return later(800, () => show('friend'));
        bringTo(DESK_ARRIVAL.position, DESK_ARRIVAL.yaw, () => later(900, () => show(xmasFun.get() ? 'friend' : 'late')));
      });
    // `?ride=0|1|2`: on that West Parking stand cycle, 3 the parked scooter, 4 the auto; with `?at=x,z,yaw` it is ridden from there instead (shots of a ride round
    // the campus); `&seen=chase|first`: seen from there
    const rideAsked = TEST_PARAMS.has('ride') ? Math.max(0, Math.min(MOUNTS - 1, Math.floor(Number(TEST_PARAMS.get('ride')) || 0))) : -1;
    if (rideAsked >= 0 && !bench)
      later(1100, () => {
        if (asleepRef.current) return;
        const stand = standBike(rideAsked);
        // a place past the gate: got on by the arch, and set down there once its road is laid
        if (at && outThere) {
          const [x, z, turn = 0] = at;
          movePlayer(HOME.position, HOME.yaw, true);
          whenAt(HOME.position[0], HOME.position[2], () =>
            later(400, () => {
              cycleActs.current.mount(rideAsked);
              const go = () => {
                if (!bikeLive.on || bikeLive.gliding || !outside.ground) return void window.setTimeout(go, 120);
                const y = outside.ground.height(x, z);
                outside.out = true;
                Object.assign(bikeLive.me, { x, z, yaw: turn + Math.PI, yf: y, yr: y });
              };
              go();
            }), 30000);
          return;
        }
        const back = MOUNT_SEATS[kindOf(rideAsked)].back;
        const yaw = at && at.length >= 3 ? at[2] + Math.PI : stand.yaw; // the body faces the camera's yaw plus a half turn
        const [rx, rz] = at ? [at[0], at[1]] : [stand.x - Math.sin(yaw) * back, stand.z - Math.cos(yaw) * back];
        if (!at) movePlayer([rx, 1.2, rz], yaw - Math.PI, true);
        whenAt(rx, rz, () =>
          later(300, () => {
            // set down under the player only once they are there (left far from them, a cycle goes back to its stand)
            if (at) {
              bikeLive.bike = rideAsked;
              Object.assign(bikeLive.pose, { x: rx + Math.sin(yaw) * back, y: 0, z: rz + Math.cos(yaw) * back, yaw });
            }
            cycleActs.current.mount(at ? rideAsked : undefined);
          }), 30000);
      });
    // `?bus=smvec` (a bus card's Share): straight to that bus in the yard, facing it, its card up
    const busSpot = readBus(searchParams.toString());
    if (busSpot && !at && !bench && !friendWish && searchParams.get('arena') !== '1')
      later(1000, () => {
        if (asleepRef.current || swapping.current) return;
        const { position, yaw } = busArrival(busSpot);
        movePlayer(position, yaw, true);
      });
    // `?rain=0.4` (Sheru Bhai's corner): a Make It Rain burst held at that point of its flight, from 4 s after arrival
    const rain = Number(searchParams.get('rain'));
    if (searchParams.has('rain') && Number.isFinite(rain)) later(4000, () => holdRain(rain));
    // `?open=paper|board|canteen|directory|lift` opens that window (the V2 panels, for the shots); `profile` the profile card
    const win = isPreviewHost() ? searchParams.get('open') : null;
    if (win === 'paper' || win === 'board' || win === 'canteen' || win === 'directory' || win === 'lift') later(1500, () => setOpenWindow(win));
    if (win === 'parcel') later(1500, () => xmasFun.get() && openDesk()); // the day's Secret Santa Parcel
    // `?open=tomorrow` (`&pick=gym`: that front page) and `?open=nodues` (a made-up run): New Year's two cards
    if (win === 'tomorrow') later(1500, () => nyPartyOn(nyMoment().phase) && openPress());
    if (win === 'nodues')
      later(1500, () => {
        setDues({ name: profile.name.trim(), dept: profile.dept, seconds: 83, slips: SLIP_IDS.slice(0, ARREARS.slips), caught: 1, year: nyMoment().year - 1 });
        setOpenWindow('nodues');
      });
    if (win === 'profile') later(1500, () => setSpawnModalOpen(true));
    if (win === 'look') later(1500, () => setLookOpen(true));
    if (bench) {
      const [x, y, z] = standSpot(bench);
      later(1000, () => movePlayer([x, y + 1.0, z], bench.yaw, true));
      // sat down only once the move has landed: a move still on its way clears the seat (Player's teleport effect)
      later(1200, () => whenAt(x, z, () => later(600, () => setSeat(bench))));
    }
    if (play === 'pens') later(1200, () => startPenFight({ mode: 'solo', tier: 'fresher', pen: penInHand(progress) }));
    // `?play=arrears`: Arrear Clearance under way (`&slips=4`: that many already in hand)
    if (play === 'arrears')
      later(1500, () => {
        const go = () => {
          startArrears.current();
          const slips = Math.min(ARREARS.slips, Math.floor(Number(searchParams.get('slips')) || 0));
          window.setTimeout(() => {
            const run = sessionRef.current?.plugin.id === ARREARS_ID ? arrearsOf(sessionRef.current) : null;
            if (!run || !slips) return;
            run.held = Array.from({ length: slips }, (_, i) => i);
            if (slips === ARREARS.slips) run.phase = 'shred';
          }, 400);
        };
        if (at && at.length >= 2) whenAt(at[0], at[1], go);
        else go();
      });
    if (play === 'kutty') later(1500, () => pattani.current.talk());
    // `?play=stone`: a run of Oru Kal under way (with `&stone=x,z` to put the stone somewhere along the avenue)
    if (play === 'stone') {
      const go = () => {
        start(oruKal);
        beginRun(3);
      };
      // only once the staged move has landed, or the run ends at once with the player far from the stone
      later(1500, () => (at && at.length >= 2 && at.every(Number.isFinite) ? whenAt(at[0], at[1], go) : go()));
    }
    // `?arena=1` or `?play=league`: straight onto the floodlit Sports Ground (MVIT Ground League)
    // (with `at`, the player stands there on the ground instead of at Blue's spawn)
    // `?play=class` (with `&class=board|bench`): straight into the Main Block classroom, from its glass doors. For the pictures,
    // `&duel=throw|dodge`: a 1v1 Bench Dodge duel at the bench against a bot in this page (duelLoopback.ts: no network), throwing or dodging first
    if (play === 'class') {
      const want = searchParams.get('class');
      // the bot duel is for Preview and local pictures only: never on the live site (it pays nothing and sends no score either way)
      const duelAs = window.location.hostname === 'mvit-world.pages.dev' ? null : searchParams.get('duel');
      const view: ClassView = want === 'board' || want === 'bench' || duelAs ? (duelAs ? 'bench' : (want as ClassView)) : 'door';
      const botDuel: DodgeDuelSetup | undefined =
        duelAs === 'throw' || duelAs === 'dodge'
          ? { room: LOOPBACK_ROOM, role: duelAs === 'throw' ? 'host' : 'guest', names: duelAs === 'throw' ? [profile.name, 'Bot'] : ['Bot', profile.name], colours: duelAs === 'throw' ? [profile.color, '#d9534f'] : ['#d9534f', profile.color] }
          : undefined;
      const { x, z } = CLASS_DOOR_SPOT;
      if (!at) later(1000, () => movePlayer([x, 1.1, z], 0, true));
      later(1400, () => whenAt(at ? at[0] : x, at ? at[1] : z, () => classroomRef.current.enter(view, botDuel)));
    }
    // `?play=hall`: straight into the MVIT Auditorium, from its middle doors
    if (play === 'hall') {
      const { x, z } = HALL_DOOR_SPOT;
      if (!at) later(1000, () => movePlayer([x, 1.1, z], 0, true));
      later(1400, () => whenAt(at ? at[0] : x, at ? at[1] : z, () => hallRef.current.enter()));
    }
    // `?play=ride`: straight to the Campus Ride's choice of vehicle; `&go=1` off at once, `&vehicle=auto`, `&seen=chase` from behind, `&seed=7` the same
    // traffic every time, `&rider=bot` ridden by itself (no score, no coins), `&bell=300` a longer clock
    if (play === 'ride') {
      const num = (k: string) => (searchParams.has(k) && Number.isFinite(Number(searchParams.get(k))) ? Number(searchParams.get(k)) : undefined);
      const vehicle = searchParams.get('vehicle');
      const seen = searchParams.get('seen');
      later(1400, () =>
        rideRef.current.enter({
          autostart: searchParams.get('go') === '1', bot: searchParams.get('rider') === 'bot', seed: num('seed'), bell: num('bell'),
          ...(vehicle === 'auto' || vehicle === 'scooter' ? { vehicle } : {}), ...(seen === 'chase' || seen === 'first' ? { view: seen } : {}),
        })
      );
    }
    // `?curtain=class|league|hall|ride`: the swap's curtain, held shut over the campus (for the shots)
    const shut = searchParams.get('curtain');
    if (shut === 'class' || shut === 'league' || shut === 'hall' || shut === 'ride')
      later(1500, () => {
        setCurtainScene(shut);
        setCurtain('held');
      });
    if (searchParams.get('arena') === '1' || play === 'league')
      later(1200, () => league.current.enter(at && at.length >= 2 && at.every(Number.isFinite) ? { position: [at[0], at[3] ?? 1.2, at[1]], yaw: at[2] ?? 0 } : undefined));
    // `?id=1` arrives with the ID already on (for the lanyard close-up); `?id=0` takes it off
    if (TEST_PARAMS.get('id') === '1') later(600, () => putOnId(day));
    if (TEST_PARAMS.get('id') === '0') later(600, () => takeOffId(day, 'outside'));
    // `?hold=<snack>` arrives with it in hand (as `?pt=` below: Preview and local hosts only); `?dog=follow` with Biscuit already a friend, just behind
    const hold = snackById((isPreviewHost() && searchParams.get('hold')) || '');
    if (hold) later(1300, () => {
      takeSnack(hold.id);
      setHeld(hold.id);
    });
    if (TEST_PARAMS.get('dog') === 'follow') {
      const yaw = at && at.length >= 3 && Number.isFinite(at[2]) ? at[2] : PLAYER_SPAWN.yaw;
      // only once the staged move has landed: the controller may take many seconds to mount on a busy machine, and a dog adopted at the
      // gate would be sent home by the move (it cannot follow a jump across the map)
      const started = Date.now();
      const adoptWhenThere = () => {
        const { x, y, z } = playerPosRef.current;
        if (!at || Math.hypot(x - at[0], z - at[1]) < 1.5) dog.adopt(x, y - 0.825, z, yaw);
        else if (Date.now() - started < 60000) later(150, adoptWhenThere);
      };
      later(1400, adoptWhenThere);
    }
    // `?mate=<name>&solo=1`: a friend played on this page alone, for films (teaser/mate.ts: cues mate-in, mate-wave, mate-shake, mate-selfie)
    const mateName = searchParams.get('mate');
    if (mateName && searchParams.has('solo')) stageMate(mateName.slice(0, 16), cineStage.cues);
    // `?pt=chase`: PT Sir running at you from behind, a live chase to test by hand (`&ptfreeze=1`, the shots: frozen there); `?pt=cut&beat=0..2`: the cut-scene held on a beat; `?pt=lap`: at the
    // start line with the lap running, `&gate=N` steps through the first N gates
    const ptStage = isPreviewHost() ? searchParams.get('pt') : null;
    const yawNow = at && at.length >= 3 && Number.isFinite(at[2]) ? at[2] : PLAYER_SPAWN.yaw;
    const whereNow = (f: (x: number, y: number, z: number) => void) => {
      const go = () => {
        const { x, y, z } = playerPosRef.current;
        f(x, y - 0.825, z);
      };
      if (at) whenAt(at[0], at[1], go, 60000);
      else go();
    };
    // with `?cine=1&cue=1` the trailer fires the chase at an exact frame (`cue: chase`), from wherever the player is by then
    if (ptStage === 'chase' && CINE && searchParams.has('cue'))
      cineStage.cues.chase = () => {
        const { x, y, z } = playerPosRef.current;
        ptEvents.current(pt.stageBehind(x, y - 0.825, z, yawNow, Number(searchParams.get('ptback')) || 5, true));
      };
    else if (ptStage === 'chase')
      later(1500, () =>
        whereNow((x, y, z) => {
          ptInput.current.freeze = searchParams.has('ptfreeze');
          ptEvents.current(pt.stageBehind(x, y, z, yawNow, 6.5, true));
        })
      );
    if (ptStage === 'cut') {
      const beat = Number(searchParams.get('beat'));
      later(1500, () =>
        whereNow((x, y, z) => {
          pt.stageCaught(x, y, z, yawNow);
          beginCut(beat >= 0 && beat <= 2 && searchParams.has('beat') ? beat : null);
        })
      );
    }
    if (ptStage === 'lap') {
      later(1000, () => movePlayer([LAP_START.x, 1.2, LAP_START.z], LAP_START.yaw, true));
      const gates = Math.max(0, Math.min(LAP_GATES.length - 1, Math.floor(Number(searchParams.get('gate')) || 0)));
      const stepTo = (k: number) => {
        if (k >= gates) return;
        const [gx, gz] = LAP_GATES[k];
        const [nx, nz] = LAP_GATES[k + 1];
        movePlayer([gx, 1.2, gz], Math.atan2(-(nx - gx), -(nz - gz)), true);
        whenAt(gx, gz, () => later(350, () => stepTo(k + 1)));
      };
      whenAt(LAP_START.x, LAP_START.z, () => {
        pt.coach(LAP_COACH.x, 0, LAP_COACH.z, Math.atan2(LAP_START.x - LAP_COACH.x, LAP_START.z - LAP_COACH.z));
        start(ptLap);
        later(400, () => stepTo(0));
      }, 60000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasArrived, searchParams, movePlayer, bringTo, startPenFight, progress, putOnId, takeOffId, day, dog]);

  const handlePlayerMove = useCallback(
    (x: number, y: number, z: number, heading: number) => {
      playerPosRef.current = { x, y, z };
      // whole degrees: the compass needs no finer, and an unchanged value skips App's re-render (it came 10 times a second on any turn)
      setHeadingDeg(Math.round(heading) % 360);
      // aloft on the sleigh nothing on the ground is in reach
      setSpot(asleepRef.current || sleighLive.on ? null : spotNear(x, z));
      const near = !asleepRef.current && !bikeLive.on && !pillionLive.on && !sleighLive.on ? bikeNear(x, z) : null;
      setBikeHere(near && kindOf(near.bike));
      // a live rider to hop on behind; on a back seat, a rider who got off, went in or left steps this player down
      setHopHere(!asleepRef.current && !bikeLive.on && !pillionLive.on && !sleighLive.on ? hopTarget(x, z, crowd.people.values()) : null);
      if (pillionLive.on) {
        const rider = crowd.people.get(pillionLive.rider);
        if (!riderHolds(rider)) pillionActs.current.off(rider && rider.placed && !rider.away ? 'rider' : 'gone');
      }
      setAtMainBlock(!asleepRef.current && !sleighLive.on && Math.hypot(x - CLASS_DOOR_SPOT.x, z - CLASS_DOOR_SPOT.z) < 4.5);
      setIndoors((was) => inLobby(x, y, z, was));
      setAtDesk(!asleepRef.current && !sleighLive.on && Math.hypot(x - DESK_SPOT.x, z - DESK_SPOT.z) < DESK_SPOT.reach);
      setAtWing(asleepRef.current || sleighLive.on ? null : wingAt(x, z));
      setTeaseSpot(asleepRef.current || sleighLive.on ? null : teaseNear(x, z));
      setRoadOn((was) => z > (bikeLive.on ? (was ? ROAD_FROM.gone : ROAD_FROM.riding) : was ? ROAD_FROM.walking - 30 : ROAD_FROM.walking) || outside.out);
      setNearArch(z > ROAD_FROM.soon);
      // on foot by the open gap: whose road that is
      if (!bikeLive.on && !pillionLive.on && Math.hypot(x - GAP.x, z - GAP.z) < 5) atGapRef.current();
      setSoonSpot((was) => (asleepRef.current || sleighLive.on ? null : soonNear(x, z, was)));
      const nextDistrict = outside.out ? null : detectDistrict(x, z);
      setDistrict((prev) => (!nextDistrict || prev.id === nextDistrict.id ? prev : nextDistrict));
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
      if (!roaming || e.repeat || e.ctrlKey || e.metaKey || e.altKey || selfieOn.get()) return;
      if (e.code === 'KeyQ') return asleepRef.current ? undefined : eatNow(); // in the arena Q is the next splash gear
      if (e.code !== 'KeyE') return;
      if (seat) standUp();
      else if (shownSpot) answer(shownSpot);
      else if (nearestNpc && !sleighLive.on) {
        setSelectedNpc((prev) => (prev?.id === nearestNpc.id ? null : nearestNpc));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nearestNpc, shownSpot, roaming, seat, standUp, answer, eatNow]);

  // Footsteps need sound: the first tap or key anywhere allows it (until then every sound is silent anyway)
  useEffect(() => {
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);
  // A key held while the window loses focus (Alt+Tab, a browser shortcut, the Sticky Keys prompt after five taps of Shift) never sends its
  // key-up, and drei's KeyboardControls would keep it pressed: a run or a walk that never stops. Let go of every key instead
  useEffect(() => {
    const letGo = () => {
      for (const { keys } of KEYBOARD_MAP) for (const code of keys) window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }));
    };
    const hidden = () => document.visibilityState === 'hidden' && letGo();
    window.addEventListener('blur', letGo);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', letGo);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);
  // A remounted app starts with empty hands, whatever the shared hand object still says
  useEffect(() => {
    dropHeld();
  }, []);
  // `?cine=1`: the trailer recorder places the camera (src/teaser/cine.ts)
  useEffect(() => {
    installCine();
    if (CINE) cineStage.hour = (h) => setCineTime(clockText(h));
    // films: Sheru Bhai's Make It Rain on the frame asked for (seated it is a button, with no key)
    if (CINE) cineStage.cues.rain = () => sheruActs.current.rain();
  }, []);

  // Sheet focus (ui/hudFocus.ts): while a sheet or card is open the thumb stick and the action slot step aside
  // the demo chat and a live player's card hold it themselves while they really show (ChatSheet.tsx, LiveCard.tsx), so a card that hides
  // itself, or fails inside its boundary, can never keep the controls away
  useSheetFocus('profile', selectedNpc !== null);

  return (
    <div className={`relative h-full w-full overflow-hidden touch-none select-none ${titleOn ? 'on-title' : ''}`}>
      <KeyboardControls map={KEYBOARD_MAP}>
        <Canvas
          key={canvasKey}
          className="campus-canvas"
          shadows="percentage"
          dpr={CINE ? window.devicePixelRatio : quality.dpr}
          camera={{ fov: 46, near: 0.25, far: 900, position: [0, 4.2, 26] }}
          onCreated={CINE ? ({ gl, camera }) => void Object.assign(cineStage, { gl, camera }) : undefined}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: BASE_EXPOSURE,
          }}
        >
          <ContextRecovery
            onRebakeEnvironment={handleRebakeEnvironment}
            onContextUnrecoverable={handleContextUnrecoverable}
          />

          <CampusWorld
            palette={worldPalette}
            quality={quality}
            season={activeSeason}
            playerPosRef={playerPosRef}
            envVersion={envVersion}
            showSatelliteOverlay={showSatelliteOverlay}
            drone={(mountView ? campusViewOf(mountView) : cameraMode) === 'drone'}
            hibernate={shell ?? (outOn === 2 ? 'road' : null)}
            shadowPin={leagueOn ? ARENA_SHADOW : rideOn ? RIDE_SHADOW : outOn === 2 ? ROAD_SHADOW : null}
          />

          {skyWeather !== null && skyWeather.wet > 0 && worldPalette === palette && <WeatherLayer weather={skyWeather} high={quality.highDetail} />}
          {!asleep && <LiveLayer liveNpcPositionsRef={liveNpcPositionsRef} onNear={setWaveTarget} />}
          {!asleep && (
          <CampusNPCs
            talkNpcId={!roaming || spot || seat || onSleigh ? null : (nearestNpc?.id ?? null)}
            selectedNpcId={selectedNpc?.id ?? null}
            isTouchDevice={quality.isTouchDevice || forceTouch}
            onSelectNpc={selectNpc}
            onTapLive={openLive}
            livePositionsRef={liveNpcPositionsRef}
            playerPosRef={playerPosRef}
            challenger={atBench ? (mode === 'duo' ? 'idle' : 'away') : !roaming ? 'idle' : spot === 'pens' || seat ? 'quiet' : 'invite'}
          />
          )}
          {!asleep && (
          <>

          <NewsStandLayer onOpen={openPaper} />
          <LobbyLayer onDirectory={openDirectory} onLift={openLift} onWing={askWing} parcel={desk ? { label: indoors && !atDesk && roaming && !hudHidden && !selfieMode && !session ? (desk === 'daily' ? COPY[vibe].tomorrow.desk : COPY[vibe].parcel.desk) : null, open: desk === 'daily' ? openPress : openDesk } : null} />
          <CanteenLayer steam={quality.highDetail} onCanteen={openCanteen} onBoard={openBoard} />
          {!atBench && <PenBenchLayer onOpen={openPens} />}
          <PattaniLayer session={session} onTalk={talkToPattani} onHorn={honkPattani} />
          <StoneLayer
            running={session?.plugin.id === oruKal.id}
            paused={busy}
            steady={steadiness(vitals)}
            liveNpcPositionsRef={liveNpcPositionsRef}
            onKickOff={kickOff}
            say={say}
          />
          <GuardLayer watch={watch} input={guardInput} onEvents={onGuardEvents} onTap={tapGuard} />
          <DogLayer brain={dog} roaming={dogRoaming} onNear={setDogNear} onNews={onDogNews} onTap={tapDog} />
          <BikeLayer high={quality.highDetail} shadows={quality.shadows} onBack={onBikeBack} />
          {riding && (
            <Suspense fallback={null}>
              <MountScene shadows={quality.shadows} {...ownHands(profile.style, profile.color)} view={MOUNT_VIEW} onHorn={honked} />
            </Suspense>
          )}
          {roadOn && (
            <Suspense fallback={null}>
              <HighwayLayer high={quality.highDetail} shadows={quality.shadows} />
            </Suspense>
          )}
          <PlayableLayer list={rings} hidden={CINE || titleOn || !hasArrived || session !== null || seat !== null || cutOn || onSleigh} />
          <PtSirLayer brain={pt} input={ptInput} onEvents={onPtEvents} onSight={onPtSight} onCut={onPtCut} cutView={cutView} />
          {VIP_ON && <SheruLayer high={quality.highDetail} />}
          </>
          )}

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
          {lookOpen && <LookStudio />}

          <Player
            cameraMode={cameraMode}
            accentColor={leagueOn ? TEAM_COLOURS.blue.jersey : profile.color}
            avatarStyle={profile.style}
            inMatch={leagueOn}
            lanyard={idWorn}
            speedBoost={perks.speed}
            jumpBoost={perks.jump}
            spawned={roaming}
            teleportCmd={teleportCmd}
            seat={seat}
            riding={riding}
            onStandUp={standUp}
            resumePositionRef={playerPosRef}
            liveNpcPositionsRef={liveNpcPositionsRef}
            onNearestNpcChange={setNearestNpc}
            onPlayerMove={handlePlayerMove}
          />

          {!CINE && !ADAPT_OFF && <AdaptiveResolution key={graphics} maxDpr={quality.dpr[1]} smooth={lowSpec} hold={selfieMode} />}

          <DebugProbe enabled={debugEnabled} onSample={handleDebugSample} />
          {FRAME_METER && <FrameMeter />}
          {quality.cinema && (
            <Suspense fallback={null}>
              <Cinema />
            </Suspense>
          )}
          <BootCompile />
          <SelfieShutter />
          <BootProbe />
        </Canvas>
      </KeyboardControls>

      <CampusHUD
        cameraMode={mountView ? campusViewOf(mountView) : cameraMode}
        nextMode={mountView ? campusViewOf(nextMountView(mountView)) : undefined}
        onCycleCamera={mountView ? () => mountActs.view() : cycleCameraMode}
        visible={roaming && !hudHidden && !asleep && !selfieMode}
        onSelfie={selfieAllowed && !riding ? openCamera : undefined}
        plays={plays}
        onNudgeDone={nudging && !session && !seat && !riding && !pillion && !onSleigh ? nudgeDone : undefined}
        onBell={riding && roaming && !(quality.isTouchDevice || forceTouch) ? ringBell : undefined}
        honks={riding && ownKind() !== 'cycle'}
        playerPosRef={playerPosRef}
        district={district}
        onRoad={outOn > 0}
        indoors={indoors}
        headingDeg={headingDeg}
        timeLabel={palette.timeLabel}
        weather={weather}
        graphics={graphics}
        isTouchDevice={quality.isTouchDevice || forceTouch}
        profile={profile}
        progress={progress}
        day={day}
        spot={seat ? null : shownSpot}
        onSpot={openSpot}
        idWorn={idWorn}
        onToggleId={toggleId}
        ptWarning={ptWarning}
        kickHint={nearStone && roaming && !seat}
        perks={perks.active}
        held={held}
        onEat={eatNow}
        vitals={vitals}
        session={session}
        onQuitActivity={quitActivity}
        nearestNpc={roaming && !seat && !onSleigh ? nearestNpc : null}
        wave={roaming && !seat ? waveTarget : null}
        onWave={onWave}
        onChat={onChat}
        onRoom={chatOn ? openRoom : undefined}
        onSay={!seat ? toggleSayBar : undefined}
        sayOpen={sayOpen}
        onGraphics={setGraphics}
        onTeleport={handleTeleport}
        onOpenProfileModal={() => setSpawnModalOpen(true)}
        onInspectNpc={setSelectedNpc}
      />

      <LeagueHUD
        visible={roaming && leagueOn && !lobbyOn}
        playerPosRef={playerPosRef}
        headingDeg={headingDeg}
        cameraMode={cameraMode}
        onCycleCamera={cycleCameraMode}
        onLeave={onLeaveLeague}
        isTouchDevice={quality.isTouchDevice || forceTouch}
      />

      <MobileControls
        arena={leagueOn}
        seated={seat !== null}
        riding={pillion !== null}
        visible={roaming && !hudHidden && !lobbyOn && !selfieMode && !riding && (quality.isTouchDevice || forceTouch)}
        nearestNpc={asleep ? null : nearestNpc}
        onInteractNpc={setSelectedNpc}
        spot={shownSpot}
        onSpot={openSpot}
        wave={asleep ? null : waveTarget}
        onWave={onWave}
        onChat={onChat}
        kick={nearStone && !asleep}
        onKick={kickNow}
      />

      {riding && <MountHUD visible={roaming && !hudHidden && !asleep && !selfieMode} isTouchDevice={quality.isTouchDevice || forceTouch} onOff={() => cycleActs.current.end('off')} />}

      {seat && (
        <SeatOverlay
          key={seat.id}
          seat={seat}
          part={dayPart}
          visible={roaming && !selfieMode}
          hudHidden={hudHidden}
          onHideHud={setHudHidden}
          onStandUp={standUp}
          isTouchDevice={quality.isTouchDevice || forceTouch}
          extras={
            onVipSofa
              ? [
                  { id: 'selfie', label: COPY[vibe].selfie.button, onPress: startSelfie, key: 'P' },
                  { id: 'rain', label: COPY[vibe].sheru.rainButton, onPress: rainNow },
                ]
              : undefined
          }
        />
      )}

      {session?.plugin.Overlay && !busy && !leagueOn && (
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

      <OverlayBoundary name="profile" resetKey={selectedNpc?.id ?? null} onError={() => setSelectedNpc(null)}>
        <ProfileDrawer npc={selectedNpc} teasing={tier === 'low'} onWave={(npc) => waveAt({ kind: 'npc', id: npc.id, name: npc.name.split(' ')[0] })} onClose={() => setSelectedNpc(null)} />
      </OverlayBoundary>

      {onSleigh && sleigh.caption && !hudHidden && (
        <div className="sleigh-caption" role="status" aria-live="polite">
          <span className="sleigh-caption-who">🎅 {COPY[vibe].sleigh.pilot}</span>
          <span>{COPY[vibe].sleigh.captions[sleigh.caption]}</span>
        </div>
      )}
      <OverlayBoundary name="live-card" sheet="live-card" onError={closeLive}>
        {livePeer && roaming && !hudHidden && !selfieMode && (
          <LiveCard id={livePeer} onAct={actAt} onGreet={greetAt} invited={invite?.id === livePeer ? invite.kind : null} onWave={waveAtLive} onClose={closeLive} onMessage={openChat} onNotice={liveNotice} />
        )}
      </OverlayBoundary>
      <OverlayBoundary name="chat-sheet" sheet="chat" onError={closeChat}>
        {chatWith && roaming && !hudHidden && !asleep && !selfieMode && <ChatSheet peer={chatWith} me={{ name: profile.name || COPY.general.arrival.fallbackName, dept: profile.dept }} onClose={closeChat} />}
      </OverlayBoundary>
      <OverlayBoundary name="room-chat" sheet="chat" onError={closeRoom}>
        {roomOpen && chatOn && roaming && !hudHidden && !asleep && !selfieMode && <RoomChat me={{ name: profile.name || COPY.general.arrival.fallbackName, dept: profile.dept }} onClose={closeRoom} />}
      </OverlayBoundary>
      <OverlayBoundary name="room-ticker">{chatOn && !roomOpen && roaming && !hudHidden && !asleep && !selfieMode && <RoomTicker onOpen={openRoom} />}</OverlayBoundary>
      <OverlayBoundary name="duel-bar" onError={dropDuel}>
        {onCampus && roaming && !hudHidden && !asleep && !selfieMode && <DuelBar />}
      </OverlayBoundary>
      <OverlayBoundary name="greet-invite" onError={dismissInvite}>
        {invite && roaming && !hudHidden && !asleep && !selfieMode && invite.id !== livePeer && (
          <GreetInvite id={invite.id} kind={invite.kind} isTouchDevice={quality.isTouchDevice || forceTouch} onAccept={acceptInvite} onDismiss={dismissInvite} />
        )}
      </OverlayBoundary>
      <OverlayBoundary name="celebrate-bar" onError={closeCelebrate}>
        {celebrateOpen && nyOn && roaming && !hudHidden && !asleep && !selfieMode && !seat && !sayOpen && (
          <CelebrateBar isTouchDevice={quality.isTouchDevice || forceTouch} onPick={onCelebrate} onClose={closeCelebrate} />
        )}
      </OverlayBoundary>
      <OverlayBoundary name="new-year">{nyOn && !titleOn && <NewYearCountdown hidden={hudHidden || selfieMode} full={roaming && !asleep} indoors={indoors} onOutside={goOutside} />}</OverlayBoundary>
      <OverlayBoundary name="say-bar" onError={closeSayBar}>
        {sayOpen && roaming && !hudHidden && !asleep && !selfieMode && !seat && (
          <SayBar isTouchDevice={quality.isTouchDevice || forceTouch} coolUntil={phraseAt.current + SAY_COOLDOWN * 1000} onFoot={onFoot} onPick={sayPhrase} onEmote={react} onClose={closeSayBar} />
        )}
      </OverlayBoundary>
      <OverlayBoundary name="standoff" onError={() => {}}>
        {roaming && selfieAllowed && !hudHidden && !selfieMode && <StandoffSnap isTouchDevice={quality.isTouchDevice || forceTouch} onSnap={snapStandoff} />}
        {cheered && nyOn && roaming && selfieAllowed && !hudHidden && !selfieMode && !asleep && <CheersMoment shout={cheered.shout} isTouchDevice={quality.isTouchDevice || forceTouch} onSnap={snapCheers} />}
      </OverlayBoundary>

      <OverlayBoundary name={`window-${openWindow ?? ''}`} onError={closeWindow}>
        {openWindow === 'paper' && (
          <Newspaper
            paper={paper}
            today={today}
            day={day}
            progress={progress}
            onRead={markRead}
            onVote={vote}
            onClose={closeWindow}
          />
        )}
        {openWindow === 'canteen' && (
          <CanteenMenu progress={progress} day={day} active={perks.active} vitals={vitals} onOrder={orderSnack} onTake={takeFromCounter} onReadPaper={openPaper} onSeeBoard={openBoard} onClose={closeWindow} />
        )}
        {openWindow === 'board' && <CampusBoard progress={progress} day={day} running={session?.plugin.id ?? null} onStart={pickActivity} onClose={closeWindow} />}
        {openWindow === 'directory' && <DirectoryWindow onClose={closeWindow} />}
        {openWindow === 'lift' && <LiftWindow onClass={liftToClass} onClose={closeWindow} carol={funOn ? { name: profile.name, isTouchDevice: touchHints } : null} />}
        {openWindow === 'parcel' && <ParcelWindow key={parcelView.kind} view={parcelView} name={profile.name} isTouchDevice={touchHints} onMine={funOn ? openDesk : undefined} onClose={closeWindow} />}
        {openWindow === 'tomorrow' && <TomorrowWindow name={profile.name} isTouchDevice={touchHints} start={isPreviewHost() ? (RESOLUTION_IDS.find((r) => r === searchParams.get('pick')) ?? null) : null} onArrears={session ? undefined : () => startArrears.current()} onClose={closeWindow} />}
        {openWindow === 'nodues' && dues && <NoDuesWindow dues={dues} best={progress.activities[ARREARS_ID]?.bestSeconds ?? undefined} isTouchDevice={touchHints} onAgain={nyOn && !session ? () => startArrears.current() : undefined} onClose={closeWindow} />}
      </OverlayBoundary>
      {lobbyOn && curtain === 'off' && (room.duel ? <DuelWait name={duelRival ?? ''} onLeave={onLeaveLeague} /> : <LeagueLobby onLeave={onLeaveLeague} onStart={startFromLobby} />)}
      {leagueOn && curtain === 'off' && hudEditOn && <HudEditor />}
      <OverlayBoundary name="window-pens" onError={closeWindow}>
        {openWindow === 'pens' && <PenLobby progress={progress} day={day} vitals={vitals} onPen={chosePen} onStart={startPenFight} onChallenge={challengeFromLobby} onClose={closeWindow} />}
      </OverlayBoundary>

      {/* one toast, and the conduct stamp under it, in one column: below the pen fight's scoreboard while a match has the screen */}
      {!snapping && !selfieMode && (
        <Toasts toasts={toasts} onDrop={dropToast} low={immersive && !leagueOn} stamp={banner !== null}>
          <ConductBanner shot={banner} onDone={dropBanner} />
        </Toasts>
      )}
      {roaming && !hudHidden && !asleep && !cutOn && !selfieMode && <PtCue playerPosRef={playerPosRef} headingDeg={headingDeg} />}
      {/* the ⛶ button's helper: Instagram's browser never turns, so it says how to open the page outside it (core/fullscreen.ts) */}
      <ScreenHelp />
      {snapping && <SnapOverlay isTouchDevice={quality.isTouchDevice || forceTouch} onDone={endSnap} />}
      {selfieMode && !selfieShot && !cardShot && (
        <SelfieHUD isTouchDevice={quality.isTouchDevice || forceTouch} onShutter={takeSelfie} onExit={endSelfie} onRain={nearSheru ? rainNow : undefined} />
      )}
      {flash > 0 && <SelfieFlash key={flash} />}
      <OverlayBoundary name="postcard" resetKey={cardShot?.caption.place ?? null} onError={retakeSelfie}>
        {selfieMode && cardShot && (
          <PostcardPreview shot={cardShot.shot} caption={cardShot.caption} isTouchDevice={quality.isTouchDevice || forceTouch} onRetake={retakeSelfie} onDone={endSelfie} />
        )}
      </OverlayBoundary>
      {selfieMode && selfieShot && (
        <SelfiePreview shot={selfieShot} caption={selfieCaption} isTouchDevice={quality.isTouchDevice || forceTouch} onRetake={retakeSelfie} onDone={endSelfie} />
      )}
      {hasArrived && !CINE && <WarmCards />}
      {roaming && !arrearsOn && (indoors ? wingHere : atMainBlock) && !asleep && !seat && !hudHidden && !selfieMode && !selectedNpc && !livePeer && !titleOn && (
        <MainBlockTease wing={indoors ? (wingHere ?? undefined) : undefined} onGo={indoors || shownSpot === 'classroom' ? undefined : goToClass} />
      )}
      {roaming && teaseSpot && !atMainBlock && !asleep && !seat && !hudHidden && !selfieMode && !selectedNpc && !livePeer && !titleOn && <CampusTease tease={teaseSpot.tease} />}
      {roaming && soonSpot && !teaseSpot && !atMainBlock && !indoors && !asleep && !seat && !hudHidden && !cutOn && !selfieMode && !selectedNpc && !livePeer && !titleOn && <SoonNotice key={soonSpot.id} id={soonSpot.id} />}
      {roaming && !asleep && !seat && !hudHidden && !selfieMode && !selectedNpc && !livePeer &&
        (friendWish && friendBanner !== 'off' ? (
          <FriendWishBanner wish={friendWish} late={activeSeason.id !== 'christmas'} waved={friendBanner === 'waved'} onWave={waveBack} onClose={() => setFriendBanner('off')} />
        ) : (
          festiveCard && <FestiveCard name={profile.name} dept={profile.dept} isTouchDevice={quality.isTouchDevice || forceTouch} onPull={pullChit} onRing={() => festive.light()} onSnap={() => setHudHidden(true)} onClose={() => setFestiveCard(false)} />
        ))}
      <LeagueCurtain phase={curtain} leaving={curtainBack} scene={curtainScene} />
      {!hudHidden && <UpdatePill found={updateFound} />}
      {cutOn && <Cutscene view={cutView} onSkip={skipCut} isTouchDevice={quality.isTouchDevice || forceTouch} />}

      {titleOn && (
        <TitleScreen
          profile={profile}
          onProfile={setProfile}
          graphics={graphics}
          onGraphics={setGraphics}
          seasonBadge={activeSeason.badgeText}
          notice={announced?.text}
          onTap={() => {
            sfx.unlock();
            fullscreenOnTouch(quality.isTouchDevice || forceTouch); // the Play tap itself: the one moment a browser allows full screen
          }}
          onEnter={(updated, to) => {
            setProfile(updated);
            setSpawnModalOpen(false);
            setHasArrived(true);
            if (to === 'league') window.setTimeout(() => league.current.enter(), 450);
          }}
        />
      )}
      <SpawnModal
        returning={hasArrived}
        progress={progress}
        day={day}
        vitals={vitals}
        idWorn={idWorn}
        onToggleId={toggleId}
        onBuyWear={buyWearable}
        onToggleWear={toggleWearable}
        onLook={seat || riding || pillion || onSleigh || immersive ? null : () => setLookOpen(true)}
        open={spawnModalOpen && hasArrived}
        initialProfile={profile}
        seasonBadge={activeSeason.badgeText}
        onSpawn={(updated) => {
          sfx.unlock();
          fullscreenOnTouch(quality.isTouchDevice || forceTouch); // Play is a tap: the one moment a browser allows full screen
          setProfile(updated);
          setSpawnModalOpen(false);
          setHasArrived(true);
        }}
      />

      {lookOpen && isFigure(profile.style) && <FigureSheet style={profile.style} dept={profile.color} progress={progress} onBuy={buyWearable} onToggle={toggleWearable} onClose={closeLook} isTouchDevice={quality.isTouchDevice || forceTouch} />}
      {lookOpen && !isFigure(profile.style) && <LookSheet style={profile.style} progress={progress} onBuy={buyWearable} onToggle={toggleWearable} onClose={closeLook} isTouchDevice={quality.isTouchDevice || forceTouch} />}

      <DebugOverlay
        enabled={debugEnabled}
        telemetry={telemetry}
        seasonId={activeSeason.id}
        timeLabel={worldPalette.timeLabel}
        lowSpec={lowSpec}
        dpr={quality.dpr}
      />
    </div>
  );
}

export default App;
