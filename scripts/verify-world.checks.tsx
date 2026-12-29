// Run through scripts/verify-world.mjs
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { HERO_BONE, HERO_KICK_CONTACT, HERO_KICK_SECONDS, PHONE, PHONE_KINDS, createHeroRig, getHeroGeometry, heroArmLength, heroForearm, heroGreetHand, heroHand, heroJoints, heroShoulderP, heroTriangles, poseHero, rideFoot, rideGrip, rideLeg, type HeroPose } from '../src/core/characters/heroRig';
import { HERO_REMOTES, HeroCrowd, REMOTE_RAISE, remoteSelfieHand } from '../src/core/characters/heroCrowd';
import { SELFIE, SELFIE_POSES, selfieArmTarget, selfieFacing, selfieFov, selfieLens, selfiePlace } from '../src/core/selfie/selfie';
import { PHONE_HIDE, PLAYER_REST_HEIGHT } from '../src/core/characters/AvatarKit';
import * as THREE from 'three';
import { TIMER_CLOCK, isFiberDist, swapFiberClock } from './timerClock.mjs';
import { BVH_OPTIONS } from '../src/core/world/bvhOptions';
import { clampToCanopies, duckBelowCanopies, CANOPY_PADDING, MIN_CAMERA_DISTANCE } from '../src/core/controller/canopyCamera';
import { createAvatarMesh, createBlobMesh, getAvatarMaterial } from '../src/core/characters/avatarMesh';
import {
  CAMERA_MODES, FRONT_SIDESTEPS, VIEW_BLEND_SECONDS, VIEW_MODES, ViewRig, aimHeight, bodyFadeAt, eyeDirection, moveInCameraFrame, nextCameraMode, parseCameraMode, viewAim, viewPosition,
  type CameraMode,
} from '../src/core/controller/viewModes';
import { MOCK_NPC_ROSTER, npcInView, npcPose } from '../src/core/npcs/mockRoster';
import { SHADOW_STEP, aimSun, configureSunShadow } from '../src/core/scene/sun';
import { CAMPUS_ANCHORS } from '../src/core/world/anchors';
import { buildCampus } from '../src/core/world/build';
import { SIGN_WALL } from '../src/core/world/build/gate';
import * as BLOCK from '../src/core/world/build/mainBlock/footprint';
import * as LOBBY from '../src/core/world/build/mainBlock/lobbyPlan';
import { LOBBY_ART, LOBBY_SHEET } from '../src/core/world/build/mainBlock/lobbyAtlas';
import { forWhitePrint, signLines } from '../src/core/world/build/mainBlock/lobbyPaint';
import { INK as LOBBY_INK, LOBBY_FLOOR } from '../src/core/world/build/mainBlock/lobby';
import { LOBBY_MAP_BOX, LOBBY_MAP_SIZE, bakeLobby } from '../src/core/world/build/mainBlock/lobbyLight';
import { LOBBY_GLSL } from '../src/core/world/lobbyShade';
import { DIRECTORY, FLOOR_IDS, LOBBY_BOARD, WING_COLOURS, WING_IDS, roomLabel, wingRange } from '../src/core/data/mainBlockRooms';
import { LOBBY_TAPS, WING_TAPS } from '../src/core/world/LobbyLayer';
import { MainBlockTease } from '../src/ui/classroom/MainBlockTease';
import { TUNED } from '../src/core/world/build/mainBlock/mainBlockOverrides';
import { RED as GATE_RED } from '../src/core/world/build/mainBlock/backGate';
import { LAMP_EDGE, LOBBY_LAMPS_GLSL, insideLamps } from '../src/core/world/lobbyLamps';
import { DirectoryWindow } from '../src/ui/mainBlock/DirectoryWindow';
import { LiftWindow } from '../src/ui/mainBlock/LiftWindow';
import { PAINT as BLOCK_PAINT } from '../src/core/world/build/mainBlock/kit';
import * as BLOCK_LOD from '../src/core/world/build/mainBlock/mainBlockLOD';
import { PORCH, PORCH_SHRUBS } from '../src/core/world/build/mainBlock/tower';
import { surveyShot } from '../src/core/world/surveyCamera';
import { BENCH_POST_Z } from '../src/core/world/build/props';
import { AUD, DINING, HALL_HALF, slopeY } from '../src/core/world/build/auditorium';
import { NORTH_BLOCKS, SHELL_SITE } from '../src/core/world/build/northView';
import { CampusWorld } from '../src/core/world/CampusWorld';
import { createCampusScene } from '../src/core/world/campusScene';
import {
  BROADLEAF_CANOPY, PALM_CANOPY, buildFoliagePlan, canopiesOf, createFarPalmGeometry, createFarTreeGeometry, createNearTreeGeometry, createPalmGeometry,
  createTrunkCollider, distToSolid, inGateSightline, liveCanopies,
} from '../src/core/world/foliage';
import { SURF, pointInPolygon } from '../src/core/world/geo';
import {
  APJ_DECK_Y, APJ_SOUTH_BED, APJ_SPACE_SPEC, AUDITORIUM_SPEC, BLACK_STEPS, BLUE_SHEDS, PARK_SPEC, PARK_WALKS, ROAD_SIGNS, SPEED_BREAKER, stepsApron, stepsEdgeAngles, stepsPoint, stepsSector, apjPoint, COMPOUND_WALL_PATHS, APJ_GATEWAY, DISTRICTS, GAZEBO_ENTRANCE, ENTRANCE_ARCH_SPEC, LAMP_POST_POSITIONS, MAIN_BLOCK_OUTLINE, PARKING_LOT, PLAYER_SPAWN, POND_SPEC,
  ROAD_SPLINES, SPORTS_GROUND, SPORTS_GROUND_SPEC, WALKABLE_EXTENT, detectDistrict, inWalkable, splinePoints, NUMBERED_TREES, ROCK_BEACH_BUS, ROTUNDA_SPEC, STACK_DOORWAY,
} from '../src/core/world/layout';
import { GROUND_SURFACES, LOBBY_REACH, SMOOTH_SHADOW, createSurfaceMaterial, sharedUniforms } from '../src/core/world/materials';
import { buildWorldPalette, getCurrentISTHour } from '../src/core/world/palette';
import { STONES, SURFACE_LAYERS, getFoliageAtlas, getLobbyMap, getNoiseTexture, getRailingTexture, getSurfaceArray } from '../src/core/world/surfaces';
import { getCanteenTexture, getDiningSignTexture, getNewsTexture, getSignLetteringTexture, refreshAllProceduralTextures } from '../src/core/world/textures';
import { defaultSeason } from '../src/seasons/default';
import { STAR_SITE, createStarGeometry, isStarUp } from '../src/seasons/teaser/star';
import { COPY, type Copy } from '../src/core/copy/dictionary';
import backPageFile from '../src/core/data/backPage.json';
import { selectPaper, type BackPageFile } from '../src/core/data/newsFeed';
import { daysBetween, isPressDay, msToNextPress, pressDay } from '../src/core/data/pressDay';
import {
  ATTENDANCE_FLOOR, BRIEFING_COINS, BRIEFING_GOAL, briefingDoneOn, buySnack, completeTask, currentAttendance, currentStreak, emptyProgress, ensureDaily, paidRunsLeft, parseProgress, readStory,
  tasksOn, votePoll, weekProgress, winActivity,
  type ProgressEvent,
} from '../src/core/data/progressRules';
import { ORU_KAL_LINES } from '../src/core/activities/oruKal';
import {
  ASSIST, COLD_SECONDS, COURSE, HOME, KICK, LEAVE_DISTANCE, ORU_KAL_ID, PAR, START, STONE, atRest, countKick, kick as kickStone, kickable, kickDistance, kickYaw, newRun as newStoneRun,
  newStone, onRoad as stoneOnRoad, speedOf, stepRun, stepStone, strikes, type Stone, type StoneRun,
} from '../src/core/activities/oruKal/rules';
import { createStoneMarks, createStoneMesh, stoneZone } from '../src/core/activities/oruKal/stoneMesh';
import { BIG_TASKS, DAILY_BONUS, SMALL_TASKS, TASK_COINS, TASK_FOR_ACTIVITY, TASK_IDS, pickTasks } from '../src/core/data/dailyTasks';
import { WEARABLES, WEAR_MASK, buyWear, ownsWear, toggleWear, wearBits } from '../src/core/data/wardrobe';
import { LocalProgressRepository } from '../src/core/data/progressStore';
import { NEWS_STANDS, SMALL_CANTEEN_SITE, STAND_REACH, atCanteen } from '../src/core/world/newsStands';
import { ANNA_SPOT, CAMPUS_BOARD, CANTEEN_COUNTER, CRICKET_DEV_SPOT, SPOTS, spotNear } from '../src/core/world/spots';
import { devFlagsOf } from '../src/core/devFlags';
import { createSteam } from '../src/core/world/CanteenLayer';
import { JUMP, JUMP_MAX_STEP, PLAYER_MOTION, jumpArc, jumpFor, jumpKeep } from '../src/core/controller/motion';
import { createBeacon } from '../src/core/activities/MissionScene';
import { MAX_FRAME, advanceRun, newRun } from '../src/core/activities/mission';
import { boardActivities, getActivity, listActivities, registerActivity } from '../src/core/activities/registry';
import { createStore } from '../src/core/activities/store';
import { TEA_RUN_ROUTES, TEA_RUN_SPEC } from '../src/core/activities/teaRun';
import { LOST_ELEPHANT_ID, LOST_ELEPHANT_ROUTES, RETURN_REACH, lostElephant } from '../src/core/activities/lostElephant';
import { nextRoute, type MissionSpec } from '../src/core/activities/mission';
import { FIND_REACH, HIDING_SPOTS, HORN_SPOT, PATTANI, PATTANI_CAR, PATTANI_CONES, PATTANI_LINES, fromCar } from '../src/core/world/pattani';
import { HAND_DROP, JOINT, PARKING_SPHERE, createPattaniMesh, gestures, handPoint } from '../src/core/world/pattaniRig';
import { eatSnack, perkEffect, tickPerks } from '../src/core/canteen/perks';
import { ALL_SNACKS, MAX_JUMP_BOOST, MAX_SPEED_BOOST, SNACKS, snackById } from '../src/core/canteen/snacks';
import { requestedSeason, seasonOn } from '../src/seasons/calendar';
import { resolveActiveSeason } from '../src/seasons/registry';
import { CHRISTMAS_ZONE, createChristmasMeshes } from '../src/seasons/christmas';
import { NEW_YEAR_SPHERE, SPARKS, fairyBulbs } from '../src/seasons/christmas/lights';
import { NY, NyClock, SHELL_RISE, SHOW_SKY, nyLive, nyPhaseAt, nySecondsLeft, nyPreview, nyTarget, nyYear, readNyFlags, showAt, showBeginsAt, showShells, nextShow, type NyPhase } from '../src/seasons/newYear/schedule';
import { CRACKER, LANTERN, NY_LIMITS, NY_POOLS, NY_SPOTS, NyLimiter, SHELL_SLOTS, SlotPool, crackerSpot, lanternAt, lanternUp, nySpotAt } from '../src/seasons/newYear/sky';
import { COUNTDOWN_RING, NY_KIND, YEAR_SIGN, newYearBulbs, ringBulbs, yearBulbs } from '../src/seasons/newYear/nyLights';
import { forgetLanterns, lanternsReply } from '../functions/api/lanterns';
import { lanternsOf } from '../src/core/data/lanterns';
import { offsetFrom } from '../src/core/net/serverClock';
import { SKY_LOOK, lookUp, skyLook, skyLookWanted } from '../src/core/controller/skyLook';
import { actLine } from '../src/core/presence/LiveLayer';
import { chipFor, countdownText } from '../src/ui/festive/NewYearCountdown';
import { sparklerTip } from '../src/seasons/newYear/NewYearLayer';
import { createNewYearMesh } from '../src/seasons/newYear';
import { roofBulbs } from '../src/seasons/christmas/lights';
import { CATCH, newTreasure, stepTreasure } from '../src/seasons/christmas/treasure';
import { FESTIVE_PAY, WISH_ARRIVAL, readWish, wishLink } from '../src/seasons/festive';
import { EASE, LiveCrowd, MAX_LIVE, RIDE, RIDE_BLEND, SNAP_FLASH, packPose, readCard, readPose, readSeat, readSnap } from '../src/core/presence/crowd';
import { BIKE, BIKE_REACH, BIKE_RETURN, BIKE_STAND, MOUNTS, RIDER, bikeLive, bikeNear, newRide, paintOf, pedalAt, standBike, stepRide, turnParts } from '../src/core/world/bicycle';
import { DRIVE_SPECS, newDrive, stepDrive, type DriveEvent } from '../src/core/ride/drive';
import { createMountMesh, createMountShade } from '../src/core/world/mountMesh';
import { createMarks } from '../src/core/ride/rideMarks';
import { BIKE_MAX, BIKE_PART, bikeGeometry, createBikeMesh } from '../src/core/world/bikeMesh';
import { WAVE, waveAmount } from '../src/core/presence/flair';
import { REACTIONS, STORY_CARD, UPVOTE, backedStory, castHype, hasHyped, hype, hypeChunks, hypeCount, hypeLink, mergeHype, rankHype, readHype, supportStory, upvoteCount, upvotedBy, upvoters, withUpvote } from '../src/core/data/hype';
import { CHIT_COUNT, ChitBox, readChit } from '../src/core/presence/chit';
import { BELL, BITS, BUMP, GIFT_ACT, HOP_ACT, LAST_ACT, ME, NY_CHEERS, NY_CHEER_ACT, NY_CRACKER_ACT, NY_LANTERN_ACT, NY_WISHES, OFFER, PHRASE, PHRASES, PILLION, QUICK_LINES, SLEIGH, SPARKLER, YES, readAct, readSleighSeat } from '../src/core/presence/crowd';
import {
  BOARD, BOARD_AT, BOARD_CLOSE, BOARD_REACH, CAPTION_SECONDS, FLIGHT_LENGTH, FLY, LAND, LIFT, LIFT_Y, LOOP as SLEIGH_LOOP, PAD as SLEIGH_PAD, SANTA_SEAT, SEATS as SLEIGH_SEATS,
  SEAT_COUNT as SLEIGH_SEAT_COUNT, SLEIGH_SIZE, TOP_SPEED, captionAt, daysToTakeOff, flightAt, freeSeat, pointAt, seatPlace, sleighPhase, sleighPoint, stepOffSpot as sleighStepOff, type CaptionKey,
} from '../src/seasons/christmas/sleighRide';
import { createSleighMesh } from '../src/seasons/christmas/sleighMesh';
import { askFullscreen, enterFullscreen, fullscreenOn, isInAppBrowser, syncFullscreen } from '../src/core/fullscreen';
import { GRACE_MS } from '../src/core/presence/campusNet';
import { OnlinePill, onlineCount, onlineSplit } from '../src/ui/OnlinePill';
import { campusNet as campusNetStore, campusVia as campusViaStore } from '../src/core/presence/campusNet';
import { crashBoxOn, crashLines } from '../src/ui/crashBox';
import { CrashBoundary } from '../src/ui/CrashBoundary';
import { CHANNELS as CAMPUS_CHANNELS } from '../src/core/presence/campusNet';
import { TALLY, presenceAsked, readTotal } from '../src/core/presence/presenceTotal';
import { campusLane as laneOf, hubId as hubIdOf, readHubId } from '../src/core/presence/lane';
import { PRESENCE_CHANNELS, forgetPresence, presenceReply, readBeat } from '../functions/api/presence';
import { CLOSE, ROOM, ROOM_LIMITS, RoomCore, closeReply, guardSockets, type Budget, type RoomPort, type Seat } from '../src/core/room/roomCore';
import { roomReply } from '../functions/api/room';
import { SCREEN_ICON, ScreenButton } from '../src/ui/ScreenButton';
import { CARRIER, HOP, bikeUnder, canHop, carrierSeat, hopTarget, pairWith, pillionPair, riderHolds, solidOthers, stepOffSpot } from '../src/core/presence/pillion';
import { GREET, GREET_HAND, GREET_KINDS, greetHandMotion, greetOf, greetShow, meetSpot, type Greeter as GreetPerson, type GreetShow } from '../src/core/presence/greet';
import { SAY_COOLDOWN } from '../src/ui/SayBar';

import { giftCoins } from '../src/core/data/progressRules';
import { LANTERNS, TREE, sagAt, strandEnds } from '../src/seasons/christmas/site';
import { SHADOW_LAYER } from '../src/core/scene/shadowCasters';
import { arrowTurn } from '../src/ui/ActivityCard';
import { LOOK_HOLD, TurnFollow, type Steering } from '../src/core/controller/turnFollow';
import { SHOT_SECONDS, ShotBlend, cameraShot } from '../src/core/controller/cameraShot';
import { BenchFx } from '../src/core/activities/penFight/benchFx';
import { SAFE, arenaShot, benchShot, isUpright } from '../src/core/activities/penFight/benchShot';
import { BOT_TIERS, BotMind, seeded, tierById, type TierId } from '../src/core/activities/penFight/bots';
import { PenGame } from '../src/core/activities/penFight/game';
import { CLUTCH_ROOM, PenMatch, READY_SECONDS } from '../src/core/activities/penFight/match';
import { createRestingPenMesh } from '../src/core/activities/penFight/PenBenchLayer';
import { createPenGeometry, penMaterial } from '../src/core/activities/penFight/penMesh';
import { STEP as PEN_STEP, applyFlick, edgeRoom, isStill, newBody, stepPens, tryFlick, type PenBody } from '../src/core/activities/penFight/physics';
import { CANCEL_PX, aimed, gripAt, pullBack } from '../src/core/activities/penFight/slingshot';
import { isJuice } from '../src/core/canteen/snacks';
import { FULL_FRESH, MAX_SWAY, STEADY_FROM, aimSway, changeFreshness, freshnessAt, steadiness } from '../src/core/data/freshness';
import { BENCH_RANKS, PENS, penById, rankOf, type PenId } from '../src/core/data/pens';
import { PAID_WINS_PER_DAY, PEN_FIGHT_ID, finishMatch, ownsPen, penInHand, takePen, tirePlayer } from '../src/core/data/progressRules';
import type { MatchReport, PressDay } from '../src/core/data/types';
import { AVATAR_HEIGHT } from '../src/core/characters/avatarMesh';
import { PEN_BENCH, PLAYER_SPOT, RIVAL_SPOT, atBench, floorBelowBench, toBench } from '../src/core/world/penBench';
import { SEATS, SIT_REACH, SLOT_SPACING, freeSlot, seatNear, seatShot, seatSlot, slotAt, standSpot, type Landmark } from '../src/core/world/seats';
import { SPACE, holdApart, keepOut, newSqueeze, squeezeStep, steerAround, touching } from '../src/core/presence/personalSpace';
import { CANTEEN_AWNING, CANTEEN_MENU } from '../src/core/world/build/canteen';
import { SEATED_LIFT, STRAP_AIR, TORSO_DEPTH, TORSO, setAvatarSit, setAvatarWave } from '../src/core/characters/avatarMesh';
import { CHALLENGER_ID } from '../src/core/npcs/mockRoster';
import { Greeter, isGreeted } from '../src/core/npcs/greeter';
import { dayPartOf, type DayPart } from '../src/core/scenic/dayPart';
import { linesFor, readingTime } from '../src/core/scenic/subtitles';
import { soundscape } from '../src/core/audio/ambience';
import { VOICE_CLIPS, voiceClipId } from '../src/core/audio/voiceClips';
import { drawChitCard } from '../src/ui/festive/chitCard';
import { EVERY_MS, RETRY_MS, startVoteSync, syncVotes, type Ask } from '../src/core/data/voteSync';
import { FULL_CHAT_CARD, ROCK_BEACH_CARD, VOTE_CARDS, cardOf } from '../src/core/data/hypeBook';
const cardOfStory = (id: string) => cardOf(id) === STORY_CARD;
import { forgetVotes, onRequestGet, onRequestPost } from '../functions/api/votes';
import { forgetTurn, turnReply } from '../functions/api/turn';
import { CONFIG_OFF, configReply, forgetConfig, readConfig } from '../functions/api/config';
import { forgetVisits, readVisits, visitsReply } from '../functions/api/visits';
import { forgetVisitsAsk, loadVisits, visits } from '../src/core/data/visits';
import * as ReactStub from 'react';
import { ChatSheet, submitNote } from '../src/ui/chat/ChatSheet';
import { ChatBackdrop } from '../src/ui/chat/ChatForm';
import { CONFIG_RECHECK_MS, chatConfig, chatThreads, forgetChatConfigAsk, loadChatConfig } from '../src/core/chat/chatClient';
import { OverlayBoundary } from '../src/ui/OverlayBoundary';
import { actionSlot } from '../src/ui/actionSlot';
import { openSheets, setSheetOpen, sheetFocus } from '../src/ui/hudFocus';
import { surroundingsOutside, surroundingsPoints } from '../src/core/world/build/surroundings';
import { strokeGlyphs } from '../src/core/world/build/strokeText';
import { BEACH_SPOT } from '../src/core/world/teases';
import { crowd as liveCrowd } from '../src/core/presence/campusNet';
import { createDuels, DUEL, type Duels } from '../src/core/duel/duel';
import { DUEL_TOKEN, duelSeed, duelToken, readDuel, type DuelWire } from '../src/core/duel/wire';
import { DUEL_PREFIX, LINK_OPEN_MS, openDuelLink, type LinkIO } from '../src/core/duel/duelLink';
import { duels as liveDuels } from '../src/core/duel/duelLive';
import { readPenMsg } from '../src/core/activities/penFight/penWire';
import { PHONE_LAG_MS, tickFor } from '../src/core/presence/campusNet';
import { IN_MATCH, type PoseRow } from '../src/core/presence/crowd';
import { duelBarBody } from '../src/ui/DuelBar';
import { DuelButtons, LiveCard, duelRowView } from '../src/ui/LiveCard';
import type { DuelBlock } from '../src/core/duel/duel';
import { CAMPUS_LANE, campusLane, hubId } from '../src/core/presence/campusNet';
import { PERSON_SHEETS, sheetClasses } from '../src/ui/hudFocus';
import { DEPT_OPTIONS, SpawnModal } from '../src/ui/SpawnModal';
import { Sheet } from '../src/ui/Sheet';
import { ScrollArea } from '../src/ui/ScrollArea';
import { VibeToggle } from '../src/ui/VibeToggle';
import { PenLobby } from '../src/ui/penFight/PenLobby';
import { DUEL_LEFT_MS, afterLeave, duelLeftIn, validDuelCode } from '../src/core/league/squad';
import { applyDrops } from '../src/core/league/drops';
import { cleanName, sendReply } from '../functions/api/chat/send';
import { msgReply } from '../functions/api/chat/msg';
import { ORDINARY, TRICKS } from './chat-words';
import { roomReply as chatRoomReply } from '../functions/api/chat/room';
import { ROOM as CHAT_ROOM, forgetRoom } from '../src/server/chatPost';
import { askAgain, forgetRoomChat, lineHushed, reportRoomLine, roomFresh, roomLines, roomUnread, saidByMe, saidOver, sayInRoom, setRoomHushed, setRoomOpen, takeRoom } from '../src/core/chat/roomChat';
import { reportReply } from '../functions/api/chat/report';
import { rpc, restRoot } from '../src/server/supabase';
import { CHAT_WORD_COUNT, chatBlocked, chatTokens } from '../src/server/chatWords';
import { CHAT, chatShape, isNoteId } from '../src/core/chat/chatShape';
import { STUN, peerOptions, readRelays, relays, resetRelays } from '../src/core/net/iceServers';
import { FakeRoom, FakeWorld } from './fake-broker';
import { MAX_CROWD, GLIDE } from '../src/core/presence/crowd';
import { ROOM_CLIENT, roomWanted } from '../src/core/room/roomClient';
import { bragKind, drawBragCard, type Brag } from '../src/ui/penFight/bragCard';
import { SHARE_SIZE } from '../src/ui/shareImage';
import { STICK, SprintStick, walkPace } from '../src/core/controller/sprintStick';
import { ALERT_REACH, CLASS_HOURS, GATE_LINE, GUARDS, PARKING_BLOCKERS, guardById, guardPose, hiddenFrom, inCone, patrolSeconds, segmentHits } from '../src/core/world/guards';
import { CAUGHT_COOLDOWN, DIG_SECONDS, GATE_GRACE, GuardWatch, type WatchEvent, type WatchInput } from '../src/core/world/guardWatch';
import { GUARD_PART_COUNT, createConeMesh, createGuardMesh, guardGestures } from '../src/core/world/guardRig';
import { GUARD_BOUNDS, guardZone } from '../src/core/world/GuardLayer';
import { PARKING_ZONE } from '../src/core/world/PattaniLayer';
import { detailView, tagZone, zoneDrawn, type ZoneSpec } from '../src/core/perf/detailZones';
import { CONDUCT_HIGH, CONDUCT_LOW, CONDUCT_RULES, CONDUCT_START, MODEL_BONUS_COINS, changeConduct, claimModelBonus, conductTier, idWornOn, removeId, wearId } from '../src/core/data/conduct';
import { CORD_AIR, ID_CARD, chestZ, carryHand, carryArm } from '../src/core/characters/avatarMesh';
import { WalkFeel, cadenceAt, FEEL } from '../src/core/controller/walkFeel';
import { EAT_SECONDS as EAT_ARM_SECONDS, GIVE_GONE, GIVE_SECONDS, TAKE_SECONDS, carryPose, eatHeld, giveHeld, holding, stepCarry, takeSnack, type CarryState } from '../src/core/canteen/carry';
import { createHeldSnackMesh, heldSnackGeometry } from '../src/core/canteen/heldSnack';
import { DOG_HEEL, DOG_HOME, DOG_LOST_GAP, DOG_REACH, DOG_SPRINT, DOG_STAMINA_SECONDS, DOG_YARD, DogBrain, EAT_SECONDS as DOG_EAT_SECONDS, WINDED_SECONDS, type DogEvent } from '../src/core/world/dog';
import { DOG_PART_COUNT, createDogMesh, getDogGeometry, poseDog, restingAnim } from '../src/core/world/dogRig';
import { parseDogModel, poseDogModel, type DogModel } from '../src/core/world/dogModel';
import { drinkJuice, buySnack as buySnackRule } from '../src/core/data/progressRules';
import { COPY as DOG_COPY } from '../src/core/copy/dictionary';
import { CUT_BEATS, CUT_FADE, CUT_SECONDS, LAP, LAP_COACH, LAP_GATES, LAP_START, PT, PT_ALERT, PT_ALERT_CONDUCT, PT_CONDUCT, PT_COOLDOWN, PT_DISPATCH, PT_HOURS, PT_NIGHT, PtChase, advanceCut, cutBeat, cutBlack, lapLength, newCut, ptEligible, ptNightDuty, type PtEvent, type PtFreedom } from '../src/core/world/ptSir';
import { musicForHour, pickMusic, type MusicMode } from '../src/core/audio/soundtrack';
import { MUSIC_CUES, MUSIC_DUCKS, MUSIC_FADES, MUSIC_TRACKS, equalPower, musicFade, type TrackId } from '../src/core/audio/musicManifest';
import { duckMusic, holdMusicDuck, musicDuckLevel } from '../src/core/audio/musicDuck';
import { PT_HANDS, PT_PART_COUNT, buildPtGeometry, createPtMesh, ptGestures } from '../src/core/world/ptRig';
import { SHERU_HANDS, SHERU_PART_COUNT, SHERU_POSES, buildSheruGeometry, createSheruMesh, sheruGestures, sheruZone } from '../src/core/world/sheruRig';
import { RAIN, askRain, rainProgress, sheruState } from '../src/core/world/sheru';
import { createRainMesh } from '../src/core/world/rainMesh';
import { LOUNGE_FLOOR, LOUNGE_MIDDLE, SHERU_AT, SHERU_SELFIE_RANGE, VIP_BOX, VIP_CAR, VIP_CARPET_END, VIP_FREE_SEAT, VIP_GUARDS, VIP_ON, VIP_POSTS, VIP_SOFA, VIP_TABLE, loungeAt, loungeLocal, vipAt, vipGroundAt, vipWorld } from '../src/core/world/vipCorner';
import { vipCarpetPath } from '../src/core/world/build/vipCorner';
import { PT_LAP_ID, PT_LAP_SPEC, ptLap } from '../src/core/activities/ptLap';
import { runLock, runsByKey, toggleRun } from '../src/core/controller/runToggle';
import { buildArena } from '../src/core/league/buildArena';
import { createArenaScene } from '../src/core/league/arenaScene';
import { ARENA, ARENA_SHADOW, COVER, DRUM, DRUMS, LEAGUE_RETURN, LEAGUE_SPOT, PROPS, ROLE_SPOTS, SPAWNS, curtainSeconds, gridAt, inArena, spawnPose, toLocal, toWorld } from '../src/core/league/arenaLayout';
import { matchWorld } from '../src/core/league/matchWorld';
import { createMatch, crosshairTarget, flightPath, handAt, handY, lob, openDesk, padOf, placeDesk, release, stepMatch, athleteIdOf, type MatchEvent, type MatchState, type PlayerInput } from '../src/core/league/leagueMatch';
import { findPath, nearestNode } from '../src/core/league/navGrid';
import { createMatchVisuals } from '../src/core/league/matchVisuals';
import { LOCK, lockTurn, newLock, updateLock } from '../src/core/league/aimLock';
import { GEAR_KIND, VIEWMODEL, createGearMaterial, getGearGeometry, viewmodelMatrix } from '../src/core/league/gearMesh';
import { GEAR, MATCH, type GearId } from '../src/core/league/leagueRules';
import { TPS, newTpsFrame, springArm, tpsCamera, type RayFn, type TpsFrame } from '../src/core/league/tpsCamera';
import { HUD_CONTROLS, HUD_LIMITS, HUD_PRESETS } from '../src/core/league/hudLayout';
import { setAvatarLean } from '../src/core/characters/avatarMesh';
import { AIM_SPEED, leagueAim, lookBy } from '../src/core/league/leagueLive';
import { CoverIndex, hitBody } from '../src/core/league/splash';
import { LEAGUE_CAMERA_MODES, nextLeagueCameraMode, skyTilt as skyTiltOf, viewPosition as viewPositionOf, BOOM_LOW } from '../src/core/controller/viewModes';
import { applySnapshot, easeGuest, newNetTargets, snapshotOf } from '../src/core/league/matchNet';
import { SQUAD_MODES, SQUAD_MODE_ORDER, canStart, ownSetup, pickSeat, rosterOf, setSquadBots, setSquadMode, squad, startSquadMatch, type LeagueSetup } from '../src/core/league/squad';
import { BENCH, athleteAt, reseat, sameSeat, seatsOf, takeSeat } from '../src/core/league/seats';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';
import { GROUND_LEAGUE_ID, groundLeague } from '../src/core/league/groundLeague';
import { leaguePalette } from '../src/core/league/leaguePalette';
import { OUTDOORS, SIGN_SHEETS, SKYLINE_SHELL, seesOnlyIn, type SignSheet } from '../src/core/world/campusScene';
import * as CL from '../src/core/classroom/classroomLayout';
import * as CF from '../src/core/classroom/framing';
import { CLASSROOM_ID, classroom } from '../src/core/classroom/classroom';
import { HALL_ID, auditoriumStage } from '../src/core/auditorium/hall';
import { createHallScene } from '../src/core/auditorium/hallScene';
import { HALL, HALL_ORIGIN, HALL_SCREEN, hallShot, inHall, toHallWorld, type HallView, type V3 as HallV3 } from '../src/core/auditorium/hallLayout';
import * as HY from '../src/core/auditorium/hypeRules';
import { SUPER_OVER_ID, superOver } from '../src/core/activities/superOver';
import * as SO from '../src/core/activities/superOver/rules';
import { CRICKET_SPOT, overShot, STUMPS_NEAR_Z, STUMPS_FAR_Z } from '../src/core/activities/superOver/layout';
import { HALL_DOOR_SPOT } from '../src/core/world/teases';
import { createClassroomScene } from '../src/core/classroom/classroomScene';
import { CLASS_ATLAS, getClassroomTexture, setClassScreen } from '../src/core/world/textures';
import conceptFile from '../src/core/data/concepts.json';
import { CONCEPT_DEPTS, conceptDept, selectBoard, type ConceptFile } from '../src/core/data/concepts';
import * as DR from '../src/core/classroom/rules';
import { RUSH, classroomMusic } from '../src/core/classroom/classMusic';
import { LECTURER_COUNT, createLecturer, poseLecturer, type LecturerAct } from '../src/core/classroom/lecturerRig';
import { FX_MAX } from '../src/core/classroom/dodgeFx';
import { buildClassroom, setOwnFloor } from '../src/core/classroom/buildClassroom';
import { MAIN_BLOCK_CARD } from '../src/core/data/hypeBook';
import { CUTS, FILM, FILM_FPS, FILM_LENGTH, SA_BAR, SA_EDIT, SA_ONE, filmAt, type FilmShot } from '../src/teaser/film';
import { BUS_COUNT, BUS_SPOTS, BUS_TRIPS, DOOR_SPOTS, RIDE_SPOTS, TEASE_CARDS, TEASE_SPOTS, busArrival, busLink, readBus, teaseNear } from '../src/core/world/teases';
import { BUS_YARD, COLLEGE_BUS } from '../src/core/world/layout';
import { DOOR_IDS, RIDE_IDS, TRIP_ORDER, doorCard, rideCard, tripCard } from '../src/core/data/hypeBook';
import { racePlace } from '../src/ui/CampusTease';
import { CHAI_URL } from '../src/ui/ChaiJar';
import type { Solid } from '../src/core/world/geo';
import { offsetPolygon } from '../src/core/world/build/terrain';
import { dodgeDuelChecks } from './verify-dodge.checks';
import { figureCampusChecks, figureLookChecks, figureMotionChecks, figureRigChecks, ogChecks } from './verify-figure.checks';
import { highwayChecks } from './verify-highway.checks';
import { mountFeelChecks } from './verify-mount.checks';
import { updateChecks } from './verify-update.checks';
import { CINEMA_PASSES } from '../src/core/scene/cinemaPass';
import { dailyChecks } from './verify-daily.checks';
import { weatherChecks } from './verify-weather.checks';
import { emoteChecks, pongalChecks } from './verify-pongal.checks';
import { createPongalMeshes } from '../src/seasons/pongal';
import { launchChecks, voteChecks } from './verify-launch.checks';
import { combatFeelChecks, lookChecks, rideChecks } from './verify-ride.checks';
import { newYearFunChecks } from './verify-newyearfun.checks';
import { opsChecks } from './verify-ops.checks';
import { southChecks, type AreaCalls } from './verify-south.checks';
import { AVENUE_ANNEX, BACK_GATE } from '../src/core/world/layout';
import { FORECOURT_PALMS, avenueAt, avenueTrees } from '../src/core/world/south/avenue';
import { xmasFunChecks, type FunBudget } from './verify-xmasfun.checks';
import { createPlayableMesh } from '../src/core/world/playableMesh';
import { playablesNow } from '../src/core/world/playables';

const MAX_CALLS = 60;
/** The dearest frame there is (shadow redraw, seven other players near) keeps this many spare under the limit */
const ROOMY_CALLS = 55;
/** The worst frames, for Christmas week's own ceilings (verify-xmasfun.checks.ts) */
const funBudget = { outdoors: {}, lobby: {} } as FunBudget;
/** There is no triangle ceiling. Instead the Fast setting must really be lighter than Full detail */
const FAST_SHARE = 0.9;
/** Player body, its blob shadow, NPC bodies and their blob shadows */
const AVATAR_CALLS = 4;

let failures = 0;
const pending: Promise<void>[] = [];
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const list = (pts: ReadonlyArray<readonly number[]>, max = 6) =>
  pts.slice(0, max).map((p) => `(${p.map((n) => n.toFixed(1)).join(', ')})`).join(' ') + (pts.length > max ? ` +${pts.length - max} more` : '');
const num = (n: number) => Math.round(n).toLocaleString('en-US');

// ---- Canvas stub: counts draw operations so the texture redraw path can be tested
const canvases: Array<{ width: number; height: number; ops: number }> = [];
(globalThis as any).document = {
  createElement: () => {
    const rec: any = { width: 0, height: 0, ops: 0 };
    const ctx = new Proxy({} as any, {
      get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => { if (k === 'fillText' || k === 'fillRect') rec.ops++; }),
      set: () => true,
    });
    rec.getContext = () => ctx;
    canvases.push(rec);
    return rec;
  },
};
const errors: string[] = [];
const origError = console.error;
console.error = (...a: any[]) => { errors.push(a.join(' ')); origError(...a); };

const campus = buildCampus();
const { solids, context } = campus;
const day = buildWorldPalette('10:00');

// ================================================================ React tree
console.log('\n== React tree ==');
const elements: Array<{ type: string; props: any; collider: boolean }> = [];
const walk = (el: any, collider: boolean): void => {
  if (!el || typeof el !== 'object') return;
  if (Array.isArray(el)) { el.forEach((c) => walk(c, collider)); return; }
  if (typeof el.type === 'function') { walk(el.type(el.props), collider); return; }
  elements.push({ type: el.type, props: el.props, collider });
  walk(el.props.children, collider || el.type === 'collider');
};
walk(
  <CampusWorld
    palette={day} season={defaultSeason} playerPosRef={{ current: { x: 0, y: 0, z: 0 } }}
    quality={{ lowSpec: false, dpr: [1, 1.15], shadows: true, highDetail: true, shadowMapSize: 2048, treeDensity: 1, isTouchDevice: false, isMobile: false, ultraPost: false }}
  />,
  false
);
const objects = elements.flatMap((e) => (e.type === 'primitive' ? [e.props.object as THREE.Object3D] : []));
let lights = elements.filter((e) => /light$/i.test(e.type)).length;
let pointLights = elements.filter((e) => /^(point|spot|rectArea)Light$/i.test(e.type)).length;
for (const o of objects) o.traverse((c: any) => { if (c.isLight) lights++; if (c.isPointLight || c.isSpotLight || c.isRectAreaLight) pointLights++; });
check('lighting is one hemisphere and one sun, no point lights', lights === 2 && pointLights === 0, `${lights} lights`);
const colliderMeshes = elements.filter((e) => e.collider && e.type === 'mesh');
check('campus, slim posts, tree trunks and the December star are colliders and stay invisible', colliderMeshes.length === 3 + (isStarUp() ? 1 : 0) && colliderMeshes.every((m) => m.props.visible === false && (m.props.geometry?.attributes.position.count > 0 || m.props.position)));
check('the static campus is mounted', objects.some((o) => o.name === 'campus'));

// ================================================================ Geometry and budget
console.log('\n== Geometry and budget ==');
const meshesOf = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
  return out;
};
const trisOf = (m: THREE.Mesh) => {
  const g = m.geometry;
  const im = m as THREE.InstancedMesh;
  // a mesh may draw only a stretch of its index (the main block's level of detail, the lobby's mirror image)
  return (Math.min((g.index ? g.index.count : g.attributes.position.count) - g.drawRange.start, g.drawRange.count) / 3) * (im.isInstancedMesh ? im.count : 1);
};
const low = createCampusScene({ highDetail: false, shadows: true, treeDensity: 0.65 });
const full = createCampusScene({ highDetail: true, shadows: true, treeDensity: 1 }); // last, so liveCanopies holds its trees
full.applyPalette(buildWorldPalette('00:30')); // night also shows the lamp pools: the dearest case
low.applyPalette(buildWorldPalette('00:30'));
const badGeometry: string[] = [];
let degenerate = 0;
let chunkTris = 0;
const [vA, vB, vC] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
for (const m of [...meshesOf(full.group), ...meshesOf(low.group)]) {
  const g = m.geometry;
  const im = m as THREE.InstancedMesh;
  const count = g.attributes.position?.count ?? 0;
  const finite = Object.values(g.attributes).every((a) => a.count === count && (a.array as Float32Array).every(Number.isFinite));
  const indexOk = !g.index || (g.index.array as Uint32Array).every((i) => i < count);
  const matricesOk = !im.isInstancedMesh || (im.instanceMatrix.array as Float32Array).every(Number.isFinite);
  if (!count || !finite || !indexOk || !matricesOk) badGeometry.push(m.name);
  if (!m.name.startsWith('chunk-')) continue;
  for (let i = 0; i < g.index!.count; i += 3) {
    vA.fromBufferAttribute(g.attributes.position, g.index!.getX(i));
    vB.fromBufferAttribute(g.attributes.position, g.index!.getX(i + 1)).sub(vA);
    vC.fromBufferAttribute(g.attributes.position, g.index!.getX(i + 2)).sub(vA);
    chunkTris++;
    if (vB.cross(vC).length() < 1e-9) degenerate++;
  }
}
check('every geometry is complete, finite and indexed in range', badGeometry.length === 0, badGeometry.join(', ') || `${meshesOf(full.group).length} meshes per tier`);
check('merged chunks waste no triangles on zero-area faces', degenerate / chunkTris < 0.01, `${degenerate} of ${num(chunkTris)}`);

/** Calls and triangles the renderer would submit from this camera, with three's own bounding-sphere culling */
function cost(group: THREE.Group, cam: THREE.Camera, shadowPass = false) {
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  let calls = 0;
  let tris = 0;
  const names: string[] = [];
  // as three's shadow map does: a shadow camera with layers of its own draws those, the view draws layer 0
  const layers = shadowPass && (cam.layers.mask & ~1) ? cam.layers : VIEW_LAYERS;
  for (const m of meshesOf(group)) {
    if (!m.visible || !m.layers.test(layers) || (shadowPass && !m.castShadow) || (m.frustumCulled && !frustum.intersectsObject(m))) continue;
    // a prop with a detail zone is drawn the way the app draws it (perf/detailZones.ts)
    const zone = m.userData.zone as ZoneSpec | undefined;
    if (zone && !shadowPass && !zoneDrawn(zone, { ...detailView, camera: cam.position })) continue;
    calls++;
    tris += trisOf(m);
    names.push(m.name || '?');
  }
  return { calls, tris, names };
}
const VIEW_LAYERS = new THREE.Layers();
/** "name x3" lists for the profile lines */
const tally = (names: string[]) => {
  const n = new Map<string, number>();
  for (const k of names) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].map(([k, c]) => (c > 1 ? `${k} x${c}` : k)).join(', ');
};
// Mounted beside the static campus: the canteen steam, the beacon of an errand, and the star in December
const extras = new THREE.Group();
const star = new THREE.Mesh(createStarGeometry());
star.name = 'courtyard-star';
const steam = createSteam();
const beacon = createBeacon();
beacon.frustumCulled = false; // it can stand anywhere, so it counts in every view
const restingPens = createRestingPenMesh();
const pattaniMesh = tagZone(createPattaniMesh(), PARKING_ZONE); // Prof. Bora, Kutty and the car's lamp flash: one draw call near West Parking
// The campus guards (one draw call each where in view) and all their vision cones (one call, counted in every view)
const guardMeshes = GUARDS.map((g, i) => tagZone(createGuardMesh(g.look, GUARD_BOUNDS[i]).mesh, guardZone(i)));
const guardCones = createConeMesh(GUARDS.length);
// In December the Christmas decor and lights take the courtyard star's place (two calls in view, the tree in the shadow pass)
const christmas = createChristmasMeshes(CAMPUS_ANCHORS);
// On New Year's Eve the same lights also hold New Year's instances (seasons/newYear: the lanterns, shells, crackers, sparklers, the year and the
// ring), Full's pools in Full and Fast's in Fast, and are culled against the whole sky (NEW_YEAR_SPHERE): counted that way in the sweep, the
// dearest case, in place of December's
const nyTiers = { full: createChristmasMeshes(CAMPUS_ANCHORS, true, 2027).lights, fast: createChristmasMeshes(CAMPUS_ANCHORS, false, 2027).lights };
for (const m of Object.values(nyTiers)) m.boundingSphere = NEW_YEAR_SPHERE.clone();
// Pongal (seasons/pongal): the decor and the pot's steam, on the ordinary campus with nothing of December or New Year on it. In a group of its
// own, so the sweep counts it for the Pongal campus only
const pongalTiers = { full: createPongalMeshes(true), fast: createPongalMeshes(false) };
const pongalGroups = { full: new THREE.Group().add(pongalTiers.full.decor, pongalTiers.full.steam), fast: new THREE.Group().add(pongalTiers.fast.decor, pongalTiers.fast.steam) };
const pongalTris: Record<string, number> = {};
// Biscuit the canteen dog may be anywhere with the player, and the snack in the hand rides along: both counted in every view
const dogBudget = createDogMesh().mesh;
// PT Sir can be anywhere the player is (a chase, the start line): one rig call, counted in every view
const ptBudget = createPtMesh().mesh;
// Oru Kal's stone and its chalk marks: two calls near the stone (activities/oruKal/stoneMesh.ts). The stone can be anywhere on the avenue,
// so at every stop below it is counted where it costs most: at the point of the course nearest the stop
const STONE_ZONE = stoneZone();
const stoneBudget = tagZone(createStoneMesh(), STONE_ZONE);
const stoneMarks = tagZone(createStoneMarks().mesh, STONE_ZONE);
const stoneAtWorst = (x: number) => (STONE_ZONE.x = Math.min(COURSE.maxX, Math.max(COURSE.minX, x)));
// The rings where something can be played (world/playableMesh.ts): one instanced call, never culled, so counted in every view; no shadow
const ringBudget = createPlayableMesh(playablesNow(true).length).mesh;
const heldBudget = createHeldSnackMesh();
heldBudget.geometry = heldSnackGeometry('fresh-lime');
heldBudget.visible = true;
// Sheru Bhai and his bodyguards (one rig call near the gazebo steps, each tier its own build) and Make It Rain (one more, counted as if
// always playing)
const SHERU_BOUNDS = new THREE.Sphere(new THREE.Vector3(LOUNGE_MIDDLE[0], 1.4, LOUNGE_MIDDLE[1]), 4.4);
// (in his Christmas hat, the heavier build)
const sheruTiers = { full: createSheruMesh(true, SHERU_BOUNDS, true).mesh, fast: createSheruMesh(false, SHERU_BOUNDS, true).mesh };
for (const m of Object.values(sheruTiers)) tagZone(m, sheruZone(...LOUNGE_MIDDLE));
const rainBudget = tagZone(createRainMesh(), sheruZone(...LOUNGE_MIDDLE));
rainBudget.visible = VIP_ON;
// The cycles (world/bikeMesh.ts): one instanced call in every view, each tier its own build; counted with the stand's three and one ridden
const bikeTiers = { full: createBikeMesh(true).mesh, fast: createBikeMesh(false).mesh };
for (const m of Object.values(bikeTiers)) m.count = BIKE_STAND.count + 1;
// The scooter and the auto anyone can take (world/mountMesh.ts) and the shade under every one: one call each, drawn only near one, but the player and the others
// ride them anywhere: counted in every view, on both settings. What a ride leaves on the road (ride/rideMarks.ts) and its bars take the place of calls already
// counted: riding, the body's own shadow is not drawn, and in first person neither is the body
const mountTiers = { full: createMountMesh(true, true, ['scooter', 'auto', 'helmet']).mesh, fast: createMountMesh(true, false).mesh };
// on Full the motorbikes are a call of their own (BikeLayer.tsx)
const motoBudget = createMountMesh(true, true, ['moto']).mesh;
const mountShadeBudget = createMountShade();
for (const m of [mountTiers.full, mountTiers.fast, motoBudget]) Object.assign(m, { count: 3, visible: true });
Object.assign(mountShadeBudget, { count: MOUNTS + 1, visible: true });
{
  const marks = createMarks().mesh;
  const kit = readFileSync('src/core/characters/AvatarKit.tsx', 'utf8');
  const scene = readFileSync('src/core/ride/MountScene.tsx', 'utf8');
  const quiet = [marks, mountTiers.full, mountTiers.fast, motoBudget, mountShadeBudget].every((m) => m.isMesh && !m.castShadow && m.children.length === 0);
  check('a ride costs no more than the walk it replaces: its marks are one mesh, drawn while the rider\'s own shadow is not, its bars one more in place of the body, and none of it casts a shadow',
    quiet && /blob\.visible = [^;]*!\(bikeLive\.on && /.test(kit) && scene.includes('shot.current.showsPlayer = !first;') && scene.includes('const inside = first && arrived > 0;') && (scene.match(/<primitive /g) ?? []).length === 2);
}
// Santa's sleigh (seasons/christmas/sleighMesh.ts), Christmas: one call, never culled (it flies anywhere), so counted in every view; no shadow
const sleighTiers = { full: createSleighMesh(true).mesh, fast: createSleighMesh(false).mesh };
extras.add(sleighTiers.full, sleighTiers.fast);
extras.add(steam, beacon, restingPens, pattaniMesh, ...guardMeshes, guardCones, christmas.decor, nyTiers.full, nyTiers.fast, dogBudget, heldBudget, ptBudget, ringBudget, stoneBudget, stoneMarks, rainBudget, bikeTiers.full, bikeTiers.fast, mountTiers.full, mountTiers.fast, motoBudget, mountShadeBudget);
if (VIP_ON) extras.add(sheruTiers.full, sheruTiers.fast);
const avatarTris = trisOf(createAvatarMesh([MOCK_NPC_ROSTER[0].look])) + trisOf(createBlobMesh(1));
const pose = { x: 0, z: 0, yaw: 0, stride: 0, phase: 0 };
const sun = new THREE.DirectionalLight();
configureSunShadow(sun, 2048);
const stops: Array<{ name: string; p: readonly [number, number, number] }> = [{ name: 'spawn', p: PLAYER_SPAWN.position }, ...DISTRICTS.map((d) => ({ name: d.label, p: d.teleportPos }))];
// and a grid over the whole map, because the dearest view is not always at a destination
for (let x = WALKABLE_EXTENT.minX + 6; x < WALKABLE_EXTENT.maxX; x += 10) for (let z = WALKABLE_EXTENT.minZ + 6; z < WALKABLE_EXTENT.maxZ; z += 10) if (inWalkable(x, z)) stops.push({ name: `(${x}, ${z})`, p: [x, 0.9, z] });
// down the middle of the avenue as well, to the barricades: the grid only touches its verges
for (let z = 72; z < AVENUE_ANNEX.maxZ; z += 12) stops.push({ name: `avenue ${z}`, p: [avenueAt(z).x, 0.9, z] });
/** The same worst frames by part of the map: MVIT, and the avenue from the park road to the main road (verify-south.checks.ts) */
const areaCalls = { Full: {}, Fast: {} } as AreaCalls;
const heaviest: Record<string, number> = {};
/** each tier's busiest view and busiest frame with the shadow redraw, avatars included (the 50-player room check reads them) */
const worstCalls: Record<string, { view: number; frame: number }> = {};
{
  // Smooth's GPU savings (phone at 950 x 426): one shadow tap, and the far trees as its casters
  check('Smooth reads the shadow map with four plain taps (three\'s five-tap Vogel PCF block was found and replaced)', SMOOTH_SHADOW !== null && !SMOOTH_SHADOW.includes('vogelDiskSample( 1') && SMOOTH_SHADOW.includes('vec2 q = radius * 0.5;'));
  // one tree's model (the casters' instance count is 0 until the map is first drawn)
  const casterTris = (scene: typeof low, name: string) => {
    const g = (scene.group.children.find((o) => o.name === name) as THREE.Mesh).geometry;
    return (g.index ? g.index.count : g.attributes.position.count) / 3;
  };
  const lowTree = casterTris(low, 'shadow-trees');
  const fullTree = casterTris(full, 'shadow-trees');
  check('Smooth casts tree shadows with the far model (lighter than High\'s)', lowTree < fullTree * 0.75, `per tree ${num(lowTree)} vs ${num(fullTree)} triangles`);
}
for (const [tier, scene] of [['full detail', full], ['low-spec', low]] as const) {
  const worst = { calls: 0, tris: 0, at: '' };
  const refresh = { calls: 0, tris: 0 };
  const profile = { calls: 0, at: '', view: [] as string[], shadow: [] as string[], shadowCalls: 0, shadowAt: '' };
  // the same frames on an ordinary day (nothing of a season) and on the New Year campus (its lights, no tree, no sleigh)
  const seasonal = { plain: 0, newYear: 0, pongal: 0, pongalAt: '', pongalParts: 0, pongalTris: 0 };
  const pongalGroup = pongalGroups[scene === full ? 'full' : 'fast'];
  const less = (names: string[], out: string[]) => names.filter((n) => out.includes(n)).length;
  sheruTiers.full.visible = scene === full;
  sheruTiers.fast.visible = scene === low;
  bikeTiers.full.visible = scene === full;
  bikeTiers.fast.visible = scene === low;
  mountTiers.full.visible = motoBudget.visible = scene === full;
  mountTiers.fast.visible = scene === low;
  sleighTiers.full.visible = scene === full;
  sleighTiers.fast.visible = scene === low;
  nyTiers.full.visible = scene === full;
  nyTiers.fast.visible = scene === low;
  const areas = (areaCalls[scene === full ? 'Full' : 'Fast'] = { mvit: { ordinary: 0, christmas: 0, newYear: 0, pongal: 0 }, avenue: { ordinary: 0, christmas: 0, newYear: 0, pongal: 0 } });
  for (const { name, p: [x, , z] } of stops) {
    const area = areas[z > 66 && x < AVENUE_ANNEX.maxX ? 'avenue' : 'mvit'];
    stoneAtWorst(x);
    aimSun(sun, day, x, z);
    sun.shadow.updateMatrices(sun);
    let shadow: { calls: number; tris: number; names?: string[] } = { calls: 0, tris: 0 };
    const pongalShadow = cost(pongalGroup, sun.shadow.camera, true).calls;
    // dist 0 is the view from the eyes, with its wider lens
    for (const dist of [0, 8.5, 40, 62, 115]) for (let yaw = 0; yaw < 16; yaw++) {
      const a = (yaw / 16) * Math.PI * 2;
      const cam = new THREE.PerspectiveCamera(dist ? 46 : VIEW_MODES.first.fov[0], 2.2, 0.25, 900);
      cam.position.set(x + Math.sin(a) * dist, dist > 10 ? dist * 0.7 : dist ? 3.8 : 1.35, z + Math.cos(a) * dist);
      if (dist) cam.lookAt(x, 2, z);
      else cam.lookAt(x - Math.sin(a), 1.35, z - Math.cos(a));
      cam.updateMatrixWorld();
      // the cameras 40 and more back are the drone's
      detailView.drone = dist >= 30;
      detailView.fast = scene === low;
      detailView.focus.set(x, 0.9, z);
      scene.updateDetail(cam.position);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const near = MOCK_NPC_ROSTER.filter((n) => {
        npcPose(n, 0, pose);
        return npcInView(n, pose.x, pose.z, cam.position, frustum);
      }).length;
      const c = cost(scene.group, cam);
      const x2 = cost(extras, cam);
      const calls = c.calls + x2.calls + AVATAR_CALLS;
      const tris = c.tris + x2.tris + (near + 1) * avatarTris;
      if (tris > worst.tris) Object.assign(worst, { tris, at: name });
      worst.calls = Math.max(worst.calls, calls);
      if (calls > profile.calls) Object.assign(profile, { calls, at: `${name}, ${dist} back`, view: [...c.names, ...x2.names, `avatars x${AVATAR_CALLS}`] });
      if (!yaw) {
        scene.refreshShadows(sun.shadow.camera); // as Lookdev does before each redraw
        shadow = cost(scene.group, sun.shadow.camera, true);
        const more = cost(extras, sun.shadow.camera, true);
        shadow = { calls: shadow.calls + more.calls, tris: shadow.tris + more.tris, names: [...shadow.names, ...more.names] };
      }
      if (!yaw && shadow.calls > profile.shadowCalls) Object.assign(profile, { shadowCalls: shadow.calls, shadowAt: name, shadow: shadow.names });
      refresh.calls = Math.max(refresh.calls, calls + shadow.calls);
      const names = [...x2.names, ...(shadow.names ?? [])];
      const [onNewYear, onPlain] = [calls + shadow.calls - less(names, ['christmas-decor', 'sleigh']) + HERO_REMOTES, calls + shadow.calls - less(names, ['christmas-decor', 'sleigh', 'fairy-lights']) + HERO_REMOTES];
      seasonal.newYear = Math.max(seasonal.newYear, onNewYear);
      seasonal.plain = Math.max(seasonal.plain, onPlain);
      const harvest = cost(pongalGroup, cam);
      const onPongal = calls + shadow.calls - less(names, ['christmas-decor', 'sleigh', 'fairy-lights']) + harvest.calls + pongalShadow + HERO_REMOTES;
      Object.assign(area, { ordinary: Math.max(area.ordinary, onPlain), christmas: Math.max(area.christmas, calls + shadow.calls + HERO_REMOTES), newYear: Math.max(area.newYear, onNewYear), pongal: Math.max(area.pongal, onPongal) });
      if (onPongal > seasonal.pongal) Object.assign(seasonal, { pongal: onPongal, pongalAt: `${name}, ${dist} back` });
      seasonal.pongalParts = Math.max(seasonal.pongalParts, harvest.calls + pongalShadow);
      seasonal.pongalTris = Math.max(seasonal.pongalTris, tris + harvest.tris); // over the Christmas campus's own: more than the day has
      refresh.tris = Math.max(refresh.tris, tris + shadow.tris);
    }
  }
  heaviest[tier] = worst.tris;
  pongalTris[tier] = seasonal.pongalTris;
  funBudget.outdoors[scene === full ? 'Full' : 'Fast'] = { ordinary: seasonal.plain, newYear: seasonal.newYear, christmasAndNewYear: refresh.calls + HERO_REMOTES, pongal: seasonal.pongal };
  worstCalls[tier] = { view: worst.calls, frame: refresh.calls };
  console.log(`INFO  ${tier} profile: busiest view ${profile.calls} calls at ${profile.at}: ${tally(profile.view)}`);
  console.log(`INFO  ${tier} profile: busiest shadow pass ${profile.shadowCalls} calls at ${profile.shadowAt}: ${tally(profile.shadow)}`);
  check(`${tier}: worst view stays within ${MAX_CALLS} draw calls`, worst.calls <= MAX_CALLS, `${worst.calls} calls, ${num(worst.tris)} triangles at ${worst.at}`);
  check(`${tier}: calls also fit on a frame that redraws the shadow map`, refresh.calls <= MAX_CALLS, `${refresh.calls} calls, ${num(refresh.tris)} triangles, one frame per ${SHADOW_STEP} units walked`);
  check(
    `${tier}: 1 local hero + ${HERO_REMOTES} remote heroes (one call each, no shadow-map cast) still fit in the worst view and its shadow frame`,
    worst.calls + HERO_REMOTES <= MAX_CALLS && refresh.calls + HERO_REMOTES <= MAX_CALLS,
    `${worst.calls} + ${HERO_REMOTES} = ${worst.calls + HERO_REMOTES} calls; on a shadow frame ${refresh.calls} + ${HERO_REMOTES} = ${refresh.calls + HERO_REMOTES}`
  );
  check(`${tier}: room is left under the limit for what comes next (${ROOMY_CALLS} of ${MAX_CALLS} at most, all of the above counted)`, refresh.calls + HERO_REMOTES <= ROOMY_CALLS, `${refresh.calls + HERO_REMOTES}`);
  check(`${tier}: an ordinary day and the New Year campus (Dec 30 to Jan 2) both stay within ${ROOMY_CALLS} draw calls at worst, the daily boards adding none`,
    seasonal.newYear <= ROOMY_CALLS && seasonal.plain < seasonal.newYear && seasonal.newYear < refresh.calls + HERO_REMOTES,
    `ordinary ${seasonal.plain}, New Year ${seasonal.newYear}, Christmas with New Year switched on as well ${refresh.calls + HERO_REMOTES}`);
  check(`${tier}: Pongal (Jan 14 to 17) stays within ${ROOMY_CALLS} draw calls at worst, with ${HERO_REMOTES} other players near, a shadow redraw, and a reaction or a standoff on every one of them (poses add none)`,
    seasonal.pongalParts === 3 && seasonal.pongal > seasonal.plain && seasonal.pongal <= ROOMY_CALLS && seasonal.pongal <= seasonal.plain + 3,
    `${seasonal.pongal} at ${seasonal.pongalAt}: the ordinary day's ${seasonal.plain} and up to ${seasonal.pongalParts} of its own (decor, its shadow, the pot's steam)`);
}
check(`the Fast setting draws at most ${FAST_SHARE * 100}% of the Full detail triangles`, heaviest['low-spec'] <= heaviest['full detail'] * FAST_SHARE, `${num(heaviest['low-spec'])} against ${num(heaviest['full detail'])}`);
check('and on Pongal too', pongalTris['low-spec'] <= pongalTris['full detail'] * FAST_SHARE, `${num(pongalTris['low-spec'])} against ${num(pongalTris['full detail'])}`);

{
  const near = meshesOf(full.group).find((m) => m.name === 'trees-near') as THREE.InstancedMesh;
  const far = meshesOf(full.group).filter((m) => m.name.startsWith('trees-far')) as THREE.InstancedMesh[];
  const total = full.plan.near.length + full.plan.far.length;
  const counts: number[] = [];
  let lost = 0;
  for (const [x, z] of [[0, 15], [30, -7], [25, -61], [-40, -30], [300, 300]]) {
    full.updateDetail(new THREE.Vector3(x, 2, z));
    counts.push(near.count);
    if (near.count + far.reduce((n, m) => n + m.count, 0) !== total) lost++;
  }
  full.updateDetail(new THREE.Vector3(NaN, 2, 0));
  check('trees swap detail with distance and none go missing', lost === 0 && counts[4] === 0 && counts[0] > 0, `${counts.join(', ')} of ${total} in full detail`);
}

// ================================================================ Shader patches
console.log('\n== Shader patches ==');
{
  const missing: string[] = [];
  const materials = new Set<THREE.Material>([getAvatarMaterial()]);
  for (const m of meshesOf(full.group)) {
    materials.add(m.material as THREE.Material);
    if (m.customDepthMaterial) materials.add(m.customDepthMaterial);
  }
  const replace = String.prototype.replace;
  let patched = 0;
  for (const mat of materials) {
    if (mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) continue;
    const kind = mat as any;
    const lib = kind.isMeshDepthMaterial ? THREE.ShaderLib.depth : kind.isMeshStandardMaterial ? THREE.ShaderLib.standard : kind.isMeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.lambert;
    patched++;
    // A replace() whose target is gone does nothing and says nothing, so listen in on every call the hook makes
    String.prototype.replace = function (this: string, pattern: any, value: any) {
      if (typeof pattern === 'string' && !this.includes(pattern)) missing.push(`${mat.name || mat.type}: ${pattern.slice(0, 40)}`);
      return replace.call(this, pattern, value);
    } as any;
    try {
      mat.onBeforeCompile({ uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as any, null as any);
    } finally {
      String.prototype.replace = replace;
    }
  }
  check('every onBeforeCompile hook finds its place in this three.js version', patched >= 4 && missing.length === 0, missing.join('; ') || `${patched} patched materials`);
}

// ================================================================ Walking
console.log('\n== Walking and collisions ==');
const BODY = 0.32;
const trunks = canopiesOf(full.plan);
/** Solids that stop a person: steps up to 0.5 can be climbed, beams above head height walked under */
const blocking = solids.filter((s) => s.tag !== 'ground' && s.y1 > 0.5 && s.y0 < 1.6);
/** Solids by 4-unit cell, so a flood fill over the whole map stays quick */
const CELL = 4;
const solidGrid = new Map<string, typeof solids>();
for (const s of solids) {
  const xs = s.pts.map((p) => p[0]);
  const zs = s.pts.map((p) => p[1]);
  for (let i = Math.floor((Math.min(...xs) - 1) / CELL); i <= Math.floor((Math.max(...xs) + 1) / CELL); i++)
    for (let j = Math.floor((Math.min(...zs) - 1) / CELL); j <= Math.floor((Math.max(...zs) + 1) / CELL); j++) {
      const k = `${i},${j}`;
      solidGrid.set(k, [...(solidGrid.get(k) ?? []), s]);
    }
}
const solidsNear = (x: number, z: number) => solidGrid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
/** `feet`: height of the ground the person stands on; `rise`: highest step they take */
const hitAt = (x: number, z: number, r = BODY, feet = 0, rise = 0.5): string | null => {
  const s = solidsNear(x, z).find((b) => b.tag !== 'ground' && b.y1 > feet + rise && b.y0 < feet + 1.6 && distToSolid(x, z, b) < r);
  if (s) return s.tag;
  return trunks.some((t) => Math.hypot(t.x - x, t.z - z) < t.trunkR + r) ? 'tree' : null;
};
check('collider mesh is complete', (campus.collider.attributes.position.array as Float32Array).every(Number.isFinite) && campus.collider.index!.count > 3000, `${solids.length} solids, ${trunks.length} trunks, ${num(campus.collider.index!.count / 3)} triangles`);
check('trunk collider and follow camera know the same trees', createTrunkCollider(full.plan).index!.count > 0 && liveCanopies.length === trunks.length);
check('spawn is free', hitAt(PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2], 0.8) === null);
const CAPSULE_REST = 0.825;
const badTeleports = DISTRICTS.filter((d) => hitAt(d.teleportPos[0], d.teleportPos[2], 0.6, Math.max(0, d.teleportPos[1] - CAPSULE_REST))).map((d) => `${d.label}: ${hitAt(d.teleportPos[0], d.teleportPos[2], 0.6, Math.max(0, d.teleportPos[1] - CAPSULE_REST))}`);
check('every teleport lands on free ground', badTeleports.length === 0, badTeleports.join(', ') || `${DISTRICTS.length} destinations`);
const wrongDistrict = DISTRICTS.filter((d) => detectDistrict(d.teleportPos[0], d.teleportPos[2]).id !== d.id).map((d) => d.label);
check('every teleport is recognised as its own district', wrongDistrict.length === 0, wrongDistrict.join(', '));

// Flood fill from the spawn: every place a player could walk to
const STEP = 0.4;
const RISE = 0.3; // stairs and kerbs; anything taller has to be walked round or jumped
/** Height of the floor here for someone whose feet are at `feet` */
const floorAt = (x: number, z: number, feet: number) =>
  solidsNear(x, z).reduce((y, s) => (s.y1 > y && s.y1 <= feet + RISE && distToSolid(x, z, s) === 0 ? s.y1 : y), 0);
const { minX, maxX, minZ, maxZ } = WALKABLE_EXTENT;
const key = (i: number, j: number) => `${i},${j}`;
const reached = new Map<string, readonly [number, number, number]>();
{
  const start = [Math.round(PLAYER_SPAWN.position[0] / STEP), Math.round(PLAYER_SPAWN.position[2] / STEP)] as const;
  const queue: Array<readonly [number, number, number]> = [[...start, 0]];
  reached.set(`${key(...start)},0`, [start[0] * STEP, start[1] * STEP, 0]);
  while (queue.length) {
    const [i, j, feet] = queue.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      const x = a * STEP;
      const z = b * STEP;
      if (x < minX - 4 || x > maxX + 4 || z < minZ - 4 || z > maxZ + 4 || hitAt(x, z, BODY, feet) || hitAt(x, z, 1e-6, feet, RISE)) continue; // a body spans two treads at once
      const y = floorAt(x, z, feet);
      const k = `${key(a, b)},${Math.round(y * 12)}`;
      if (reached.has(k)) continue;
      reached.set(k, [x, z, y]);
      queue.push([a, b, y]);
    }
  }
}
const walkable = [...reached.values()];
const unreachable = DISTRICTS.filter((d) => !walkable.some(([x, z]) => Math.hypot(x - d.teleportPos[0], z - d.teleportPos[2]) < 0.8)).map((d) => d.label);
check('every destination can be walked to from the gate', unreachable.length === 0, unreachable.join(', ') || `${num(walkable.length * STEP * STEP)} square units of walkable ground`);
{
  const C = APJ_SPACE_SPEC;
  const rad = Math.PI / 180;
  const standAt = (x: number, z: number, y: number, r = 0.45) => walkable.some((p) => Math.abs(p[2] - y) < 0.06 && Math.hypot(p[0] - x, p[1] - z) < r);
  const missed: string[] = [];
  for (let a = C.a0 / rad + 5; a <= C.a1 / rad - 5; a += 5) {
    if (!standAt(...apjPoint((C.frames.inner + C.frames.outer) / 2, a * rad), APJ_DECK_Y)) missed.push(`deck under the frames at ${a.toFixed(0)}`);
    if (!standAt(...apjPoint((C.lawn[0] + C.lawn[1]) / 2, a * rad), C.lawnLevel, 0.6)) missed.push(`lawn at ${a.toFixed(0)}`);
  }
  check('APJ Space: deck under the black frames and striped lawn can be walked end to end', missed.length === 0, missed.slice(0, 6).join(', '));
  const { position: [ax, , az], scale: s } = AUDITORIUM_SPEC;
  const v = AUD.veranda;
  const gap: string[] = [];
  for (let x = -13; x <= 13; x += 1) if (!standAt(ax + x * s, az + ((v.wallZ + v.floorZ) / 2) * s, v.floorY * s, 0.6)) gap.push((ax + x * s).toFixed(0));
  check('auditorium: the shaded veranda can be walked from end to end', gap.length === 0, gap.length ? `blocked at x ${gap.join(', ')}` : '');
  // The balcony photo: the roof is highest over the avenue and falls to the back in one straight slope. Read off the drawn triangles, along the middle of the hall
  const [roof, cover] = [campus.chunks.auditorium.attributes.position, campus.chunks.auditorium.index!];
  const line = Array.from({ length: 24 }, (_, i): [number, number] => [1.5 - (i * 10) / 23, 0]);
  for (let i = 0; i < cover.count; i += 3) {
    const [[x0, y0, z0], [x1, y1, z1], [x2, y2, z2]] = [0, 1, 2].map((k) => { const v = cover.getX(i + k); return [(roof.getX(v) - ax) / s, roof.getY(v) / s, (roof.getZ(v) - az) / s]; });
    const area = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0);
    if (Math.abs(area) < 1e-6 || Math.min(x0, x1, x2) > 9 || Math.max(x0, x1, x2) < -9) continue;
    for (const p of line) for (const x of [-8.3, -4.1, 0.1, 4.3, 8.5]) {
      const u = ((x - x0) * (z2 - z0) - (x2 - x0) * (p[0] - z0)) / area;
      const w = ((x1 - x0) * (p[0] - z0) - (x - x0) * (z1 - z0)) / area;
      if (u >= 0 && w >= 0 && u + w <= 1) p[1] = Math.max(p[1], y0 + (y1 - y0) * u + (y2 - y0) * w);
    }
  }
  const rises = line.filter(([, y], i) => i > 0 && y > line[i - 1][1] - 0.005).map(([z]) => z.toFixed(1));
  const [peak, eave] = [line[0][1], line[line.length - 1]];
  // The balcony clips of December 2026: broad ribs, the pond under its weed, the building going up behind the hall, the blue block past the wall, woods to the horizon
  {
    const S = SHELL_SITE;
    const faults: string[] = [];
    if (AUD.finThickness * AUDITORIUM_SPEC.scale < 0.9 || AUD.trussWidth > AUD.finThickness / 2) faults.push('the ribs are thin again');
    if (!solids.some((s) => s.tag === 'building' && pointInPolygon((S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2, s.pts))) faults.push('the unfinished building can be walked through');
    if (NORTH_BLOCKS.some((n) => n.pts.some(([x, z]) => inWalkable(x, z)))) faults.push('a north block stands on the walkable map');
    if (POND_SPEC.islets.some(([x, z]) => !pointInPolygon(x, z, POND_SPEC.shore))) faults.push('the spit is ashore');
    const plan = buildFoliagePlan(context);
    const wild = plan.shrubs.filter((p) => Math.hypot(p.x - POND_SPEC.center[0], p.z - POND_SPEC.center[2]) < 32).length;
    const woods = plan.far.filter((p) => !inWalkable(p.x, p.z) && p.z < 25 && (p.z < -170 || p.x > 85 || p.x < -65)).length;
    if (wild < 50 || woods < 90) faults.push(`${wild} bushes round the pond, ${woods} trees in the woods`);
    check('the back balconies\' view: broad ribs, a wild pond with its spit, the unfinished building solid, the blue block past the wall, woods beyond', faults.length === 0, faults.join('; ') || `${wild} bushes, ${woods} trees`);
  }
  check('auditorium: the roof falls from its shoulder over the avenue to a low eave at the back, one straight slope of 5 to 10 degrees (the balcony photo)',
    rises.length === 0 && peak - eave[1] > 1 && eave[1] > AUD.wallTopY && AUD.slope > (5 * Math.PI) / 180 && AUD.slope < (10 * Math.PI) / 180 && Math.abs(slopeY(0) - slopeY(-4) - 4 * Math.tan(AUD.slope)) < 1e-6,
    rises.length ? `rises again at z ${rises.join(', ')}` : `${(peak * s).toFixed(1)} high over the avenue, ${(eave[1] * s).toFixed(1)} at the back`);
}
{
  const dist = (p: readonly [number, number, number], q: readonly [number, number, number]) => Math.hypot(p[0] - q[0], p[2] - q[1]);
  const far = NEWS_STANDS.filter((s) => !walkable.some((p) => dist(s.position, p) < STAND_REACH - 0.8 && Math.abs(p[2] - s.position[1]) < 0.15)).map((s) => s.id);
  check('every news stand can be reached on foot and opens its own paper', far.length === 0 && NEWS_STANDS.length === 3 && NEWS_STANDS.every((s) => spotNear(s.position[0] + 1, s.position[2] + 1) === 'paper') && spotNear(0, 15.4) === null, far.join(', '));
  // Room to stand and read, right in front of the rack
  const tight = NEWS_STANDS.filter((s) => hitAt(s.position[0] + Math.sin(s.rotationY) * 1.1, s.position[2] + Math.cos(s.rotationY) * 1.1, BODY, s.position[1])).map((s) => s.id);
  check('nothing stands in front of a news stand', tight.length === 0, tight.join(', '));

  // The Small Canteen: solid, against the blue-roofed shed, reachable at the counter, with Anna shut in behind it
  const C = SMALL_CANTEEN_SITE;
  const [cx, cy, cz] = C.position;
  const beside = NEWS_STANDS.find((s) => s.id === 'veranda')!;
  const [shedX, shedZ, shedW, shedD] = BLUE_SHEDS[0];
  const shedWall = shedX + shedW / 2;
  const ownWidth = C.width / 2 + 0.01;
  const inStall = (x: number, z: number, front: number) => {
    const [dx, dz] = [x - cx, z - cz];
    const [c, s] = [Math.cos(C.rotationY), Math.sin(C.rotationY)];
    const [lx, lz] = [dx * c - dz * s, dx * s + dz * c];
    return Math.abs(lx) <= ownWidth && lz >= -0.73 && lz <= front;
  };
  const stall = solids.filter((s) => s.tag === 'prop' && s.pts.every(([x, z]) => inStall(x, z, C.depth / 2 + 0.01)));
  const ends = [-1, 1].map((s) => atCanteen((s * C.width) / 2, -0.72));
  const onShed = ends.every(([x, z]) => Math.abs(x - shedWall) < 0.01 && Math.abs(z - shedZ) < shedD / 2);
  const behind = walkable.some(([x, z]) => inStall(x, z, CANTEEN_COUNTER.back));
  check('the Small Canteen leans on the blue-roofed shed and nobody walks in behind the counter', stall.length === 3 && onShed && !behind && hitAt(ANNA_SPOT[0], ANNA_SPOT[2], 0.2, ANNA_SPOT[1]) === null, `${stall.length} parts`);

  // The corridor stays a passage: from the avenue past the counter to the yard behind the hall, on the level and wide enough for two to pass
  const counterX = atCanteen(0, C.depth / 2)[0];
  let width = Infinity;
  for (let z = -84; z <= -64; z += 0.1) {
    let run = 0;
    let widest = 0;
    for (let x = shedWall; x <= 6.2; x += 0.05) widest = Math.max(widest, (run = hitAt(x, z, 0.01, 0, 0.05) ? 0 : run + 0.05));
    width = Math.min(width, widest);
  }
  const lane: number[] = [];
  for (let z = -84; z <= -64; z += STEP) if (!walkable.some(([x, wz, y]) => Math.hypot(x - 4.1, wz - z) < 0.4 && y < 0.06)) lane.push(z);
  check('the corridor past the canteen is open from the avenue to the yard', lane.length === 0 && width > 1.9, lane.length ? `blocked at z ${lane.map((n) => n.toFixed(1))}` : `at least ${width.toFixed(1)} wide, counter at x ${counterX.toFixed(1)}`);
  // ... and the steps join it to the veranda
  const { position: [hx, , hz], scale: hs } = AUDITORIUM_SPEC;
  const stepX = hx - (HALL_HALF + AUD.veranda.tread / 2) * hs;
  check('steps lead from the veranda down to the canteen', walkable.some(([x, z, y]) => Math.abs(x - stepX) < 0.3 && Math.abs(z - (hz + AUD.veranda.endSteps.z * hs)) < 0.4 && y > 0.25 && y < 0.4));
  // The hangout stays together, and the dining hall end is bare again
  const hub = [beside.position, CAMPUS_BOARD.position].map(([x, , z]) => Math.hypot(x - cx, z - cz));
  const diningX = hx + DINING.x0 * hs;
  const left = solids.filter((s) => s.tag === 'prop' && s.y0 < 1 && s.pts.every(([x, z]) => x > hx && x < diningX && z > hz + AUD.veranda.wallZ * hs && z < hz + AUD.veranda.floorZ * hs - 0.1)).length;
  check('paper stand and campus board are beside the canteen, and the dining hall bays are empty', Math.max(...hub) < 9 && left === 0, `${hub.map((d) => d.toFixed(1)).join(' and ')} away`);
  const spotFaults = SPOTS.filter((s) => !walkable.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 1.2 && spotNear(x, z) === s.action)).map((s) => s.action);
  check('canteen counter, campus board and news stands each open their own window', spotFaults.length === 0 && spotNear(...atCanteen(0, 1.1)) === 'canteen' && spotNear(CAMPUS_BOARD.position[0], CAMPUS_BOARD.position[2] + 1) === 'board' && spotNear(beside.position[0], beside.position[2] + 0.9) === 'paper', spotFaults.join(', '));
  const A = CAMPUS_ANCHORS.CLASH_ARENA;
  const inArena = new Set<string>();
  for (let u = -A.width / 2; u <= A.width / 2; u += 0.4) for (let v = -A.depth / 2; v <= A.depth / 2; v += 0.4) {
    const hit = hitAt(A.position[0] + u, A.position[2] + v, BODY, 0, 0.05);
    if (hit) inArena.add(`${hit} at ${(A.position[0] + u).toFixed(1)}, ${(A.position[2] + v).toFixed(1)}`);
  }
  check('the ground kept for Clash Squad is level and empty', inArena.size === 0, [...inArena].slice(0, 3).join('; ') || `${A.width} x ${A.depth}`);

  const { x, z } = STAR_SITE;
  const crowd = MOCK_NPC_ROSTER.filter((n) => Math.hypot(n.homeAnchor[0] - x, n.homeAnchor[2] - z) < n.roamRadius + 1).length;
  check('the December star stands clear and only in December', hitAt(x, z, 0.85) === null && crowd === 0 && isStarUp(new Date('2026-12-11T06:00:00Z')) && !isStarUp(new Date('2026-12-27T06:00:00Z')) && !isStarUp(new Date('2026-11-30T06:00:00Z')), hitAt(x, z, 0.85) ?? `${trisOf(star)} triangles`);

  // the paper's NEW is on the stand's own headline board (textures.ts paintNewsPoster): nothing floats over a stand, and nothing at all over
  // the world behind the title screen
  const layer = readFileSync('src/core/world/NewsStandLayer.tsx', 'utf8');
  const prints = readFileSync('src/core/world/textures.ts', 'utf8');
  const titled = /\$\{titleOn \? 'on-title' : ''\}/.test(readFileSync('src/App.tsx', 'utf8')) && /className="campus-canvas"/.test(readFileSync('src/App.tsx', 'utf8')) && /\.on-title \.campus-canvas > :not\(:first-child\) \{\s*visibility: hidden !important;/.test(readFileSync('src/index.css', 'utf8'));
  check('no NEW EDITION flag floats over the news stands: the headline board itself says NEW; on the title screen no name tag, bubble or sign shows behind the menu',
    !/InstancedMesh|useFrame|Html|Sprite/.test(layer) && !/NEW EDITION/.test(prints) && /ctx\.fillText\(fresh,/.test(prints) && titled, titled ? '' : 'the title');
}
const escaped = walkable.filter(([x, z]) => !inWalkable(x, z, -1));
check('nobody can walk off the map', escaped.length === 0, list(escaped));
// the block's own ground outline leaves out the lobby with its corridors' mouths, and the doorway under the stack, 1.5 m deep
const GROUND_LINE = LOBBY.GROUND_OUTLINE.map(BLOCK.toCampus);
const trespassing = walkable.filter(([x, z]) => pointInPolygon(x, z, GROUND_LINE) || pointInPolygon(x, z, POND_SPEC.shore));
check('no route leads into the main block (past the lobby and the doorway under the stack) or the pond', trespassing.length === 0, list(trespassing));

// What you see is what you bump into: geometry at body height sits on a collider, and every collider on geometry
{
  const all: Array<[number, number, number]> = [];
  for (const [id, g] of [...Object.entries(campus.chunks), ['rails', campus.rails] as const]) {
    if (id === 'ground') continue;
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) all.push([p.getX(i), p.getY(i), p.getZ(i)]);
  }
  const solidWalls = solids.filter((s) => s.tag !== 'ground' && s.tag !== 'bounds' && s.y1 > 0.5);
  const atBodyHeight = all.filter(([x, y, z]) => y > 0.7 && y < 1.9 && inWalkable(x, z));
  const ghosts = atBodyHeight.filter(([x, , z]) => !solidWalls.some((s) => distToSolid(x, z, s) < 0.45)); // pilasters stand 0.44 proud
  check('no visible wall, prop or fence can be walked through', ghosts.length === 0, list(ghosts) || `${num(atBodyHeight.length)} vertices at body height`);
  const invisible = solidWalls.filter((s) => s.tag !== 'water' && !all.some(([x, y, z]) => y > 0.15 && distToSolid(x, z, s) < 0.45));
  check('no invisible walls', invisible.length === 0, invisible.map((s) => `${s.tag} ${list([s.pts[0]])}`).slice(0, 6).join(' '));
}

/**
 * Room for the whole student, not only for the middle of the body: shoulders and a backpack are 0.4 from the centre. Along the route the floor
 * has to be the one the student is drawn on, nothing solid may rise out of it, and nothing visible (hedge, kerb, steel frame, shrub, trunk)
 * may cut through the body, whether it has a collider or not.
 */
const NPC_BODY = 0.4;
const everyPlant = [1, 0.78, 0.65].map((d) => buildFoliagePlan(context, d));
const visibleTriangles: number[][] = [];
for (const g of [...Object.values(campus.chunks), campus.rails]) {
  const p = g.attributes.position;
  const n = g.index ? g.index.count : p.count;
  for (let i = 0; i < n; i += 3) visibleTriangles.push([0, 1, 2].flatMap((k) => { const v = g.index ? g.index.getX(i + k) : i + k; return [p.getX(v), p.getY(v), p.getZ(v)]; }));
}
/** Points of everything drawn at body height inside a circle, at most 0.12 apart */
const drawnAround = (x: number, z: number, r: number, y0: number, y1: number) => {
  const out: Array<[number, number, number]> = [];
  const split = (t: number[], depth: number): void => {
    for (const [k, lo, hi] of [[0, x - r, x + r], [1, y0, y1], [2, z - r, z + r]] as const) if (Math.max(t[k], t[k + 3], t[k + 6]) < lo || Math.min(t[k], t[k + 3], t[k + 6]) > hi) return;
    const side = (i: number, j: number) => Math.hypot(t[i] - t[j], t[i + 1] - t[j + 1], t[i + 2] - t[j + 2]);
    const l = [side(0, 3), side(3, 6), side(6, 0)];
    const longest = l.indexOf(Math.max(...l));
    if (l[longest] < 0.12 || depth > 24) {
      out.push([t[0], t[1], t[2]]);
      return;
    }
    const [a, b, c] = [[0, 3, 6], [3, 6, 0], [6, 0, 3]][longest].map((i) => t.slice(i, i + 3));
    const m = a.map((v, i) => (v + b[i]) / 2);
    split([...a, ...m, ...c], depth + 1);
    split([...m, ...b, ...c], depth + 1);
  };
  for (const t of visibleTriangles) split(t, 0);
  return out;
};
const routeFault = (npc: (typeof MOCK_NPC_ROSTER)[number]): string | null => {
  const feet = npc.homeAnchor[1];
  const [hx, , hz] = npc.homeAnchor;
  const drawn = drawnAround(hx, hz, npc.roamRadius + NPC_BODY, feet + 0.22, feet + 1.5);
  const where = () => `at ${pose.x.toFixed(1)}, ${pose.z.toFixed(1)}`;
  const turns = npc.roamRadius < 0.05 ? 1 : 96;
  for (let i = 0; i < turns; i++) {
    if (turns === 1) npcPose(npc, 0, pose);
    else {
      pose.x = hx + Math.cos((i / turns) * Math.PI * 2) * npc.roamRadius;
      pose.z = hz + Math.sin((i / turns) * Math.PI * 2) * npc.roamRadius;
    }
    const { x, z } = pose;
    const floor = floorAt(x, z, feet);
    if (Math.abs(floor - feet) > 0.1) return `${(floor - feet).toFixed(2)} off the floor ${where()}`;
    const solid = hitAt(x, z, NPC_BODY, feet, 0.12);
    if (solid) return `${solid} ${where()}`;
    const plant = everyPlant.some((p) => canopiesOf(p).some((t) => Math.hypot(t.x - x, t.z - z) < t.trunkR + NPC_BODY) || p.shrubs.some((b) => b.y + b.sy * b.s > feet + 0.22 && Math.hypot(b.x - x, b.z - z) < 0.46 * b.s + NPC_BODY));
    if (plant) return `plant ${where()}`;
    const cut = drawn.find(([px, , pz]) => Math.hypot(px - x, pz - z) < NPC_BODY - 0.06);
    if (cut) return `something drawn at ${list([cut])} ${where()}`;
    if (pointInPolygon(x, z, MAIN_BLOCK_OUTLINE) || pointInPolygon(x, z, POND_SPEC.shore)) return `inside a building or the pond ${where()}`;
    const road = ROAD_SPLINES.find((r) => splinePoints(r.points, r.samples * 4).some(([rx, rz]) => Math.hypot(rx - x, rz - z) < r.width / 2 + 0.2) && r.surface === 'asphalt');
    if (road) return `on the ${road.id} ${where()}`;
    const seat = SEATS.find((b) => Math.hypot(standSpot(b)[0] - x, standSpot(b)[2] - z) < 0.75 || Math.hypot(b.x - x, b.z - z) < 1);
    if (seat) return `in front of the bench ${seat.id} ${where()}`;
  }
  return null;
};
const npcHits = MOCK_NPC_ROSTER.filter((n) => n.id !== 'npc-anna').flatMap((npc) => { const fault = routeFault(npc); return fault ? [`${npc.name}: ${fault}`] : []; });
const npcCrowding: string[] = [];
{
  // The check itself must bite: the routes that used to clip, and a few that never should pass
  const student = MOCK_NPC_ROSTER.find((n) => n.id === 'npc-aarav')!;
  const frame = APJ_SPACE_SPEC.frames;
  const wrong: Array<[string, [number, number, number], number]> = [
    ['through the raised lawn', [24, 0, 5.6], 1.3],
    ['into the courtyard bench', [-7, 0, 3.4], 1.2],
    ['through a steel frame', ((p) => [p[0], APJ_DECK_Y - 0.06, p[1]] as [number, number, number])(apjPoint(frame.inner, frame.a0)), 0.3],
    ['through the facade', [20, 0, -15], 1.5],
    ['into the pond', [-9, 0, -90], 1.5],
  ];
  const missed = wrong.filter(([, homeAnchor, roamRadius]) => routeFault({ ...student, homeAnchor, roamRadius }) === null).map(([name]) => name);
  check('the route check catches a student in a wall, a frame, the lawn, a bench or the pond', missed.length === 0, missed.join(', ') || `${wrong.length} bad routes`);
}
for (const npc of MOCK_NPC_ROSTER) for (const d of DISTRICTS) {
  if (Math.hypot(npc.homeAnchor[0] - d.teleportPos[0], npc.homeAnchor[2] - d.teleportPos[2]) - npc.roamRadius < 0.8) npcCrowding.push(`${npc.name} at ${d.label}`);
}
check('students keep their whole body clear of walls, frames, hedges, kerbs and trees, on the floor they are drawn on', npcHits.length === 0, npcHits.join('; ') || `${MOCK_NPC_ROSTER.length} students, every step of their rounds`);
check('nobody stands on a teleport spot', npcCrowding.length === 0, npcCrowding.join('; '));

// ================================================================ Layout
console.log('\n== Layout ==');
const roads = ROAD_SPLINES.map((r) => ({ half: r.width / 2, pts: splinePoints(r.points, 400) }));
const roadClearance = (x: number, z: number) => Math.min(...roads.map((r) => Math.min(...r.pts.map((p) => Math.hypot(p[0] - x, p[1] - z))) - r.half));
const inMap = (x: number, z: number) => inWalkable(x, z, 1);
const onRoad = roads.flatMap((r) => r.pts.filter(([x, z]) => inMap(x, z) && hitAt(x, z, 0.6)));
check('roads are clear along their centre lines', onRoad.length === 0, list(onRoad));
let fenceMin = Infinity;
const gaps: number[][] = [];
// The balustrade round the gazebo garden is knee-high with a taller collider, and open at the entrance
const inEntrance = (x: number, z: number) => Math.hypot(x - GAZEBO_ENTRANCE.centre[0], z - GAZEBO_ENTRANCE.centre[1]) < GAZEBO_ENTRANCE.width / 2 + 0.05;
for (const path of [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right]) {
  for (let i = 0; i < path.length - 1; i++) for (let t = 0; t <= 1; t += 0.02) {
    const x = path[i][0] + (path[i + 1][0] - path[i][0]) * t;
    const z = path[i][1] + (path[i + 1][1] - path[i][1]) * t;
    fenceMin = Math.min(fenceMin, roadClearance(x, z));
    if (inEntrance(x, z)) continue;
    // APJ Space's east gateway (overnight realism pass) is an opening on purpose: checked on its own below
    if (Math.abs(x - APJ_GATEWAY.x) < 0.5 && z > APJ_GATEWAY.gap[0] && z < APJ_GATEWAY.gap[1]) continue;
    if (!solids.some((s) => (s.tag === 'fence' || s.tag === 'gate' || s.tag === 'building') && s.y1 >= 1.5 && distToSolid(x, z, s) === 0)) gaps.push([x, z]);
  }
}
check('compound wall keeps off the roads', fenceMin > 0.3, `nearest ${fenceMin.toFixed(2)} units from the asphalt`);
check('compound wall collider has no gaps', gaps.length === 0, list(gaps));
let opening = 0;
for (let x = -10; x <= 12.5; x += 0.05) {
  let open = true;
  for (let z = 10.6; z <= 16 && open; z += 0.1) open = !blocking.some((s) => distToSolid(x, z, s) === 0);
  if (open) opening += 0.05;
}
{
  // the APJ gateway: open between the piers (a person walks through at shoulder height), solid piers either side, nothing overhead
  const G = APJ_GATEWAY;
  let clear = 0;
  for (let z = G.gap[0] - 1.5; z <= G.gap[1] + 1.5; z += 0.05) {
    let open = true;
    for (let x = G.x - 1.2; x <= G.x + 1.2 && open; x += 0.1) open = !blocking.some((s) => distToSolid(x, z, s) < 0.3);
    if (open) clear += 0.05;
  }
  const overhead = solids.filter((s) => s.y0 > 1.8 && Math.abs(G.x - (s.pts.reduce((a, p) => a + p[0], 0) / s.pts.length)) < 1.5 && s.pts.some((p) => p[1] > G.gap[0] && p[1] < G.gap[1]));
  check('APJ Space opens to the east road through a gateway like the Main Gate, without an arch', clear > 3.4 && clear <= G.gap[1] - G.gap[0] + 0.1 && overhead.length === 0,
    `${clear.toFixed(1)} units clear for a body, ${overhead.length} pieces overhead`);
}
check('the gate is the only way through the front wall', opening > 4.5 && opening <= ENTRANCE_ARCH_SPEC.opening + 0.1, `${opening.toFixed(1)} units wide between the open leaves`);
check('sign wall stands beside the gate, not across it', SIGN_WALL.x - SIGN_WALL.width / 2 > ENTRANCE_ARCH_SPEC.width / 2);
const strayCars = PARKING_LOT.cars.filter(([x, z]) => !pointInPolygon(x, z, PARKING_LOT.outline) || roadClearance(x, z) < 1.5 || solids.some((s) => s.tag === 'building' && distToSolid(x, z, s) < 0.8));
check('parked cars stand in the car park', strayCars.length === 0, list(strayCars) || `${PARKING_LOT.cars.length} cars`);
const badLamps = LAMP_POST_POSITIONS.filter(([x, , z]) => roadClearance(x, z) < 0.2 || solids.some((s) => (s.tag === 'building' || s.tag === 'fence') && distToSolid(x, z, s) < 0.15));
check('lamp posts stand clear of asphalt, walls and fences', badLamps.length === 0, list(badLamps) || `${LAMP_POST_POSITIONS.length} lamps`);
const buried = CAMPUS_ANCHORS.FACADE_BANNER_SLOTS.filter((b) => solids.some((s) => s.tag === 'building' && b.position[1] < s.y1 && pointInPolygon(b.position[0], b.position[2], s.pts)));
check('season anchors are finite and banners hang outside the walls', !JSON.stringify(CAMPUS_ANCHORS).includes('null') && buried.length === 0, buried.map((b) => b.id).join(', '));

// ================================================================ Trees
console.log('\n== Trees ==');
const buildings = solids.filter((s) => s.tag === 'building' || s.tag === 'auditorium');
for (const density of [1, 0.78, 0.65]) {
  const plan = buildFoliagePlan(context, density);
  const bad = { paving: 0, road: 0, building: 0, sightline: 0, pond: 0 };
  const inBeds = [...avenueTrees(1).map((a) => [a.x, a.z] as const), ...FORECOURT_PALMS];
  const trees = [...plan.near, ...plan.far].map((p) => ({ ...p, crown: 1.9 * p.s })).concat(plan.palms.map((p) => ({ ...p, crown: 0.9 * p.s })));
  for (const t of trees) {
    if (context.isPaved(t.x, t.z, 0.28) && !inBeds.some(([x, z]) => x === t.x && z === t.z)) bad.paving++; // the avenue's stand in pits in its brick, the forecourt's palms in its beds
    if (roadClearance(t.x, t.z) < 0.2) bad.road++;
    if (buildings.some((s) => distToSolid(t.x, t.z, s) < t.crown)) bad.building++;
    if (inGateSightline(t.x, t.z)) bad.sightline++;
    if (pointInPolygon(t.x, t.z, POND_SPEC.shore)) bad.pond++;
  }
  const clear = Object.values(bad).every((n) => n === 0);
  check(`trees clear of everything at density ${density}`, clear, `${plan.near.length} near, ${plan.far.length} far, ${plan.palms.length} palms${clear ? '' : ` ${JSON.stringify(bad)}`}`);
}

// ================================================================ Camera
console.log('\n== Follow camera ==');
{
  // Furthest opaque texel of the leaf cluster from the card centre, as a fraction of half the card
  const { data, width, height } = getFoliageAtlas().image as unknown as { data: Uint8Array; width: number; height: number };
  let leafR = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width / 2; x++) {
    if (data[(y * width + x) * 4 + 3] > 128) leafR = Math.max(leafR, Math.hypot((x + 0.5) / (width / 4) - 1, (y + 0.5) / (height / 2) - 1));
  }
  const reach = (g: THREE.BufferGeometry, cy: number) => {
    const { position: p, leaf } = g.attributes;
    let max = 0;
    for (let i = 0; i < p.count; i++) {
      const kind = leaf.getZ(i);
      if (kind < 0.5) continue; // trunk and limbs
      const card = kind < 1.5 ? (Math.hypot(leaf.getX(i), leaf.getY(i)) / Math.SQRT2) * leafR : 0;
      max = Math.max(max, Math.hypot(p.getX(i), p.getY(i) - cy, p.getZ(i)) + card);
    }
    return max;
  };
  const tree = Math.max(reach(createNearTreeGeometry(), BROADLEAF_CANOPY.y), reach(createFarTreeGeometry(), BROADLEAF_CANOPY.y));
  const palm = Math.max(reach(createPalmGeometry(), PALM_CANOPY.y), reach(createFarPalmGeometry(), PALM_CANOPY.y));
  check('padded canopy spheres enclose the drawn leaves', tree <= BROADLEAF_CANOPY.r + CANOPY_PADDING && palm <= PALM_CANOPY.r + CANOPY_PADDING, `trees ${tree.toFixed(2)} in ${BROADLEAF_CANOPY.r} + ${CANOPY_PADDING}, palms ${palm.toFixed(2)} in ${PALM_CANOPY.r} + ${CANOPY_PADDING}`);
}
const origin = new THREE.Vector3();
const dir = new THREE.Vector3();
/** Sets origin and dir to the follow camera's ray; returns its full length */
const boom = (x: number, z: number, yaw: number, pitch: number, dist: number): number => {
  const feet = 0.9;
  origin.set(x, feet + 1.15, z);
  dir.set(x + Math.sin(yaw) * Math.cos(pitch) * dist, feet + Math.sin(pitch) * dist + 1.5, z + Math.cos(yaw) * Math.cos(pitch) * dist).sub(origin);
  const length = dir.length();
  dir.divideScalar(length);
  return length;
};
let views = 0;
let insideCanopy = 0;
let tooClose = 0;
for (const tree of trunks) for (let a = 0; a < 8; a++) for (const r of [0.6, 1.5, 3, 6]) for (let yaw = 0; yaw < 8; yaw++)
  for (const [pitch, dist] of [[0.1, 5.2], [0.14, 10.5], [0.16, 8.5], [0.5, 8], [0.12, 34]]) {
    const length = boom(tree.x + Math.cos((a * Math.PI) / 4) * r, tree.z + Math.sin((a * Math.PI) / 4) * r, (yaw * Math.PI) / 4, pitch, dist);
    const t = clampToCanopies(origin, dir, length, trunks, dist < 28);
    const cam = origin.clone().addScaledVector(dir, t);
    if (t < length) cam.y = duckBelowCanopies(cam, trunks, 0.9 + 0.3);
    views++;
    if (t < MIN_CAMERA_DISTANCE - 1e-6) tooClose++;
    if (trunks.some((c) => Math.hypot(cam.x - c.x, cam.y - c.y, cam.z - c.z) < c.r)) insideCanopy++;
  }
check('camera never rests inside a canopy', insideCanopy === 0, `${insideCanopy} of ${num(views)} simulated views`);
check('camera keeps its minimum distance to the player', tooClose === 0);
{
  const world = new THREE.Mesh(campus.collider, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const arrivals = [
    { name: 'Spawn', p: PLAYER_SPAWN.position, yaw: PLAYER_SPAWN.yaw, dist: 10.5, pitch: 0.14 },
    ...DISTRICTS.map((d) => ({ name: d.label, p: d.teleportPos, yaw: d.teleportYaw, dist: 8.5, pitch: 0.16 })),
  ];
  const cramped: string[] = [];
  for (const { name, p, yaw, dist, pitch } of arrivals) {
    const length = boom(p[0], p[2], yaw, pitch, dist);
    const hit = new THREE.Raycaster(origin, dir, 0, length).intersectObject(world)[0]?.distance ?? Infinity;
    const free = Math.min(hit, clampToCanopies(origin, dir, length, trunks, true));
    if (free < 5) cramped.push(`${name} ${free.toFixed(1)}`);
  }
  check('every arrival view has room behind the player', cramped.length === 0, cramped.join(', ') || `${arrivals.length} views`);
}

{
  // Steering, frame by frame, at 60 a second
  const drive = (f: TurnFollow, seconds: number, s: Partial<Steering>) => {
    let turned = 0;
    for (let i = 0; i < seconds * 60; i++) turned += f.update(1 / 60, { x: 0, y: 1, speed: 10.2, looking: false, strength: 1, ...s });
    return turned;
  };
  const deg = THREE.MathUtils.radToDeg;
  const right = drive(new TurnFollow(), 1, { x: 1, y: 0 });
  const left = drive(new TurnFollow(), 1, { x: -1, y: 0 });
  check('steering to a side (A or D) swings the view round behind the player', right < -1.2 && right > -2.6 && Math.abs(left + right) < 1e-9, `${deg(-right).toFixed(0)} degrees in a second at a run`);
  const half = drive(new TurnFollow(), 1, { x: Math.SQRT1_2, y: Math.SQRT1_2 });
  const tapper = new TurnFollow();
  const tap = Math.abs(drive(tapper, 0.12, { x: 1, y: 0 }) + drive(tapper, 1, { x: 0, y: 0 }));
  const strolling = Math.abs(drive(new TurnFollow(), 1, { x: 1, y: 0, speed: PLAYER_MOTION.walk }));
  check('W with D turns about half as fast as D alone, a tap turns the view a little, a stroll turns too', half / right > 0.4 && half / right < 0.8 && deg(tap) > 4 && deg(tap) < 35 && deg(strolling) > 45, `${deg(-half).toFixed(0)} degrees in a second with W and D, ${deg(tap).toFixed(0)} for a tap, ${deg(strolling).toFixed(0)} strolling`);
  const back = Math.max(...[-0.2, -0.1, 0, 0.1, 0.2].map((x) => Math.abs(drive(new TurnFollow(), 3, { x, y: -0.98 }))));
  const ahead = Math.abs(drive(new TurnFollow(), 5, { x: 0.08, y: 1 }));
  const wall = Math.abs(drive(new TurnFollow(), 3, { x: 1, y: 0.5, speed: 0 }));
  check('backing up, a crooked thumb and a wall never whip the view round', deg(back) < 3 && ahead === 0 && wall === 0, `${deg(back).toFixed(1)} degrees in 3 s of backing up`);
  const f = new TurnFollow();
  drive(f, 1, { x: 1, y: 0 });
  f.look();
  const held = drive(f, 1, { x: 1, y: 0, looking: true });
  const waiting = drive(f, LOOK_HOLD - 0.05, { x: 1, y: 0 });
  const eased = Math.abs(drive(f, 0.25, { x: 1, y: 0 }));
  const resumed = Math.abs(drive(f, 1.5, { x: 1, y: 0 }));
  check('a hand on the camera wins, and the follow returns gently once it is gone', held === 0 && waiting === 0 && LOOK_HOLD >= 0.7 && LOOK_HOLD <= 1.0 && deg(eased) < 5 && deg(resumed) > 60, `${LOOK_HOLD} s pause, then ${deg(eased).toFixed(1)} degrees in the first quarter second`);
  const bad = [drive(new TurnFollow(), 1, { x: NaN }), drive(new TurnFollow(), 1, { speed: Infinity }), new TurnFollow().update(NaN, { x: 1, y: 0, speed: 5, looking: false, strength: 1 }), drive(new TurnFollow(), 1, { x: 1, strength: 0 })];
  check('bad input and the other views leave the heading alone', bad.every((n) => n === 0));

  // The thumb stick: walk in the ring, run past the top, lock on the sign
  const at = (deg: number, dist: number): [number, number] => [Math.sin((deg * Math.PI) / 180) * dist, -Math.cos((deg * Math.PI) / 180) * dist];
  const touch = (...path: [number, number][]) => {
    const s = new SprintStick();
    path.forEach(([x, y], i) => (i ? s.move(1, x, y) : s.down(1, x, y)));
    return s;
  };
  const phaseOf = (...path: [number, number][]) => touch(...path).phase.get();
  const round = Array.from({ length: 72 }, (_, i) => i * 5);
  const ramp = Array.from({ length: 48 }, (_, d) => Math.hypot(touch(at(0, d)).x, touch(at(0, d)).y));
  check('the thumb stick walks anywhere in its ring, faster the further it is pushed', round.every((a) => !touch(at(a, 47)).run) && ramp[5] === 0 && ramp[47] === 1 && ramp.every((v, i) => !i || v >= ramp[i - 1]) && walkPace(0.1) < 0.45 && walkPace(1) === 1 && walkPace(NaN) === 1, `${(PLAYER_MOTION.walk * walkPace(0.1)).toFixed(1)} to ${PLAYER_MOTION.walk} units/s`);
  check('past the upper edge it runs, to the sides and back it never does', [-45, 0, 45].every((a) => phaseOf(at(a, 56)) === 'run') && round.filter((a) => a > 65 && a < 295).every((a) => !touch(at(a, 160)).run) && phaseOf(at(0, 56), at(0, 49)) === 'run' && phaseOf(at(0, 56), at(0, 44)) === 'walk');
  const lock = () => {
    const s = touch(at(0, 30), at(0, 56), at(4, STICK.lockSign));
    const armed = s.phase.get() === 'armed';
    s.up(1);
    return armed && s.locked && s.run && s.x === 0 && s.y === 1 ? s : null;
  };
  const short = touch(at(0, 60));
  short.up(1);
  const taken = touch(at(0, 90));
  taken.release();
  taken.up(1);
  const wide = touch(at(45, 110));
  wide.up(1);
  check('letting go on the lock sign locks the run; short of it, beside it or by a system gesture it does not', lock() !== null && [short, taken, wide].every((s) => s.phase.get() === 'idle' && s.y === 0) && STICK.lockFrom < STICK.lockSign && STICK.lockFrom > STICK.runFrom + 15);
  const pulled = lock()!;
  pulled.down(2, 0, 10);
  const slowed = !pulled.run && pulled.y < 0;
  pulled.up(2);
  const tapped = lock()!;
  tapped.down(2, ...at(0, STICK.lockSign));
  const noRun = !tapped.run;
  tapped.up(2);
  const again = lock()!;
  again.down(2, 0, 0);
  again.move(2, ...at(0, STICK.lockSign));
  const second = again.down(3, 0, 0);
  again.up(2);
  const stopped = lock()!;
  stopped.release();
  check('touching the stick or the sign, or anything that opens, ends a locked run for good', slowed && pulled.phase.get() === 'idle' && noRun && tapped.phase.get() === 'idle' && again.locked && !second && stopped.phase.get() === 'idle' && stopped.x === 0 && stopped.y === 0);

  // The glide to the pen bench and back, over a player view that keeps moving
  const own = (t: number) => new THREE.Vector3(20 + t, 4, 20);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.25, 900);
  const blend = new ShotBlend();
  const goal = benchShot(0.46);
  let jump = 0;
  let finite = true;
  let arrived = Infinity;
  const was = own(0);
  for (let i = 0; i < 60 * 6; i++) {
    const t = i / 60;
    cameraShot.current = t < 3 ? goal : null;
    camera.position.copy(own(t));
    camera.quaternion.identity();
    camera.fov = 46;
    blend.apply(camera, 1 / 60);
    if (i) jump = Math.max(jump, camera.position.distanceTo(was));
    was.copy(camera.position);
    finite &&= camera.position.toArray().every(Number.isFinite) && camera.quaternion.toArray().every(Number.isFinite);
    if (t < 3 && t > SHOT_SECONDS + 0.1) arrived = camera.position.distanceTo(goal.position);
  }
  cameraShot.current = null;
  check('the camera glides to the bench and returns exactly to the view the player had', finite && arrived < 1e-3 && jump < 0.8 && blend.amount === 0 && camera.fov === 46 && camera.position.distanceTo(own((60 * 6 - 1) / 60)) < 1e-9, `largest step ${jump.toFixed(2)}`);
}

// ================================================================ View modes
console.log('\n== View modes ==');
{
  const order: CameraMode[] = ['third'];
  while (order.length < 5) order.push(nextCameraMode(order[order.length - 1]));
  check('V runs through all four views and back', order.join() === [...CAMERA_MODES, 'third'].join() && parseCameraMode('nonsense') === 'third' && parseCameraMode('first') === 'first');

  const target = new THREE.Vector3(3, 0.825, -4);
  const prev = new THREE.Vector3();
  const now = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let bad = 0;
  let jump = 0;
  let blends = 0;
  for (const from of CAMERA_MODES) for (const to of CAMERA_MODES) for (const cutShort of [1, 0.4]) {
    if (from === to) continue;
    blends++;
    const rig = new ViewRig(from);
    rig.update(0.016, 1.6);
    rig.setMode(to);
    viewPosition(prev, target, 0.7, rig.params);
    const span = Math.max(VIEW_MODES[from].dist, VIEW_MODES[to].dist, 1);
    for (let t = 0; t < VIEW_BLEND_SECONDS * 2.2; t += 1 / 60) {
      if (cutShort < 1 && t < VIEW_BLEND_SECONDS * cutShort && t + 1 / 60 >= VIEW_BLEND_SECONDS * cutShort) rig.setMode(nextCameraMode(to)); // pressed again halfway
      const p = rig.update(1 / 60, 1.6);
      viewPosition(now, target, 0.7, p);
      eyeDirection(eye, 0.7, p);
      if (![now.x, now.y, now.z, eye.x, eye.y, eye.z, p.fov].every(Number.isFinite) || Math.abs(eye.length() - 1) > 1e-6 || p.fov < 40 || p.fov > 75 || now.y < target.y - 0.4) bad++;
      jump = Math.max(jump, now.distanceTo(prev) / Math.max(span, rig.mode === 'drone' ? 62 : 1));
      prev.copy(now);
    }
    if (!rig.settled) bad++;
  }
  check('every change of view is finite and without a jump, also when interrupted', bad === 0 && jump < 0.12, `${blends} blends, largest step ${(jump * 100).toFixed(1)}% of the distance`);

  const rig = new ViewRig('third');
  rig.addPitch(NaN);
  rig.addZoom(NaN);
  rig.setMode('first');
  rig.update(NaN, NaN);
  rig.addPitch(99);
  for (let i = 0; i < 90; i++) rig.update(1 / 60, 0.5);
  check('bad input never reaches the camera', Object.values(rig.params).every(Number.isFinite) && rig.params.pitch === VIEW_MODES.first.pitchRange[1] && rig.params.fov === VIEW_MODES.first.fov[1]);

  // Follow framing, as the screen sees it: the whole player above the buttons, Biscuit at heel, the road ahead
  {
    const feet = new THREE.Vector3(3, 0, -4);
    const centre = feet.clone().setY(0.825);
    const yaw = 0.4;
    // the player faces (-sin, -cos); right (cos, -sin)
    const at = (back: number, side: number, up: number) => new THREE.Vector3(feet.x + Math.sin(yaw) * back + Math.cos(yaw) * side, up, feet.z + Math.cos(yaw) * back - Math.sin(yaw) * side);
    const frameFor = (width: number, height: number, sprint: number) => {
      const r = new ViewRig('third');
      const p = { ...r.update(1 / 60, width / height) };
      p.dist += 0.7 * sprint;
      p.fov += 3.5 * sprint;
      const cam = new THREE.PerspectiveCamera(p.fov, width / height, 0.25, 900);
      viewPosition(cam.position, centre, yaw, p);
      const reach = Math.hypot(cam.position.x - centre.x, cam.position.z - centre.z);
      const aim = aimHeight('third', p.dist, reach, false);
      cam.lookAt(viewAim(new THREE.Vector3(), centre, yaw, p, aim.y, p.ahead * (1 - aim.wide)));
      cam.updateMatrixWorld();
      const screen = (v: THREE.Vector3) => {
        const n = v.clone().project(cam);
        return { x: (n.x + 1) / 2, y: (1 - n.y) / 2 };
      };
      const head = screen(at(0, 0, 1.48));
      const sole = screen(at(0, 0, 0));
      const dog = [screen(at(0.35, DOG_HEEL + 0.15, 0)), screen(at(0.35, DOG_HEEL - 0.15, 0.55)), screen(at(0.85, DOG_HEEL, 0.3)), screen(at(-0.1, DOG_HEEL, 0.5))];
      const road = screen(at(-12, 0, 0));
      // the top of a 12 m (10 unit) block 20 units up the road
      const block = screen(at(-20, 0, 10));
      return { head, sole, dog, road, block, height: cam.position.y };
    };
    const faults: string[] = [];
    const notes: string[] = [];
    // an upright phone (and Instagram's browser, which never turns) stands further back: a smaller hero, the blocks round them in the picture
    for (const [name, w, h, sprint, xLo, xHi] of [['desktop', 1280, 800, 0, 0.42, 0.47], ['desktop sprinting', 1280, 800, 1, 0.42, 0.48], ['phone 360', 360, 780, 0, 0.4, 0.5], ['phone 390', 390, 844, 0, 0.4, 0.5], ['phone 430', 430, 932, 0, 0.4, 0.5], ['phone sideways', 844, 390, 0, 0.42, 0.48]] as const) {
      const f = frameFor(w, h, sprint);
      const tall = f.sole.y - f.head.y;
      const upright = h > w;
      if (!(f.head.y > 0.15 && f.sole.y < 0.8)) faults.push(`${name}: body ${f.head.y.toFixed(2)}..${f.sole.y.toFixed(2)}`);
      if (!(upright ? tall > 0.2 && tall < 0.3 : tall > 0.28 && tall < 0.52)) faults.push(`${name}: ${Math.round(tall * 100)}% tall`);
      if (upright && !(f.block.y > 0)) faults.push(`${name}: a 12 m block 20 units ahead is cut off at ${f.block.y.toFixed(2)}`);
      if (!(f.sole.x > xLo && f.sole.x < xHi)) faults.push(`${name}: player at ${f.sole.x.toFixed(2)} across`);
      if (!f.dog.every((d) => d.x > 0.03 && d.x < 0.97 && d.y > 0.1 && d.y < 0.9)) faults.push(`${name}: Biscuit ${f.dog.map((d) => `${d.x.toFixed(2)},${d.y.toFixed(2)}`).join(' ')}`);
      if (!(f.road.y > 0.05 && f.road.y < f.head.y)) faults.push(`${name}: road ahead at ${f.road.y.toFixed(2)}`);
      if (!(f.height > 1.7 && f.height < 2.4)) faults.push(`${name}: camera ${f.height.toFixed(2)} up`);
      if (name === 'desktop' || name === 'phone 360') notes.push(`${name} ${Math.round(tall * 100)}% tall at ${f.sole.x.toFixed(2)}, feet at ${f.sole.y.toFixed(2)}${upright ? `, a 12 m block's top at ${f.block.y.toFixed(2)}` : ''}`);
    }
    check('Follow shows the whole player above the buttons, Biscuit at heel and the road ahead, on desktop and phones; upright, further back with the buildings in', faults.length === 0, faults.join('; ') || notes.join(', '));
    const arriving = new ViewRig('third', 10.5);
    const before = arriving.update(1 / 60, 1.6).dist;
    for (let i = 0; i < 60 * 4; i++) arriving.settle(1 / 60);
    const settled = arriving.update(1 / 60, 1.6).dist;
    const zoomed = new ViewRig('third', 10.5);
    zoomed.addZoom(2);
    for (let i = 0; i < 60 * 4; i++) zoomed.settle(1 / 60);
    // the camera never stares at the floor, and levels itself while walking: from the floor, from the sky, without a jerk
    const tilt: string[] = [];
    for (const [way, push] of [['floor', 9], ['sky', -9]] as const) {
      const r = new ViewRig('third');
      r.addPitch(push);
      const p = { ...r.update(1 / 60, 1.6) };
      const cam = viewPosition(new THREE.Vector3(), centre, yaw, p);
      const reach = Math.hypot(cam.x - centre.x, cam.z - centre.z);
      const look = viewAim(new THREE.Vector3(), centre, yaw, p, aimHeight('third', p.dist, reach, false).y, p.ahead).sub(cam);
      const down = (Math.atan2(-look.y, Math.hypot(look.x, look.z)) * 180) / Math.PI;
      if (way === 'floor' && !(down > 15 && down < 33)) tilt.push(`looks ${down.toFixed(0)} degrees down at most`);
      let step = 0;
      let last = p.pitch;
      let t = 0;
      for (; t < 10 && Math.abs(last - VIEW_MODES.third.pitch) > 0.05; t += 1 / 60) {
        r.level(1 / 60);
        const now = r.update(1 / 60, 1.6).pitch;
        step = Math.max(step, Math.abs(now - last));
        last = now;
      }
      if (t > 5 || t < 0.8 || step > 0.008) tilt.push(`${way}: level after ${t.toFixed(1)} s, ${step.toFixed(4)} a frame`);
    }
    const aimed = centre.y + aimHeight('third', VIEW_MODES.third.dist, 4, false).y;
    if (Math.abs(aimed * 1.2 - 1.4) > 0.05) tilt.push(`aims at ${(aimed * 1.2).toFixed(2)} m`);
    check('Follow aims at shoulder height (1.4 m), never looks steeply down, and springs gently back to level while you walk', tilt.length === 0, tilt.join('; '));
    check('a wide arrival settles in behind the player once they walk, unless they zoomed by hand', before === 10.5 && settled === VIEW_MODES.third.dist && zoomed.update(1 / 60, 1.6).dist === 12.5);
  }

  // Eyes: inside the body capsule, so walls keep their distance
  viewPosition(now, target, 1.1, rig.params);
  check('first person looks out of the head, inside the body capsule', Math.hypot(now.x - target.x, now.z - target.z) < 1e-6 && Math.abs(now.y - target.y - 0.525) < 1e-6);

  // Forward means the heading in every view; in front view left and right follow the picture
  const out = { x: 0, y: 0 };
  let off = 0;
  for (let h = 0; h < 12; h++) for (let c = 0; c < 12; c++) {
    const yaw = (h / 12) * Math.PI * 2;
    const cam = (c / 12) * Math.PI * 2;
    const look = new THREE.Vector3(-Math.sin(cam) * 0.4, -0.9, -Math.cos(cam) * 0.4); // steep, as from the drone
    for (const [x, y] of [[0, 1], [1, 0], [-0.6, 0.6]]) {
      moveInCameraFrame(out, x, y, yaw, look, false);
      // back to the world through the camera's own axes
      const wx = -Math.sin(cam) * out.y + Math.cos(cam) * out.x;
      const wz = -Math.cos(cam) * out.y - Math.sin(cam) * out.x;
      off = Math.max(off, Math.hypot(wx - (-Math.sin(yaw) * y + Math.cos(yaw) * x), wz - (-Math.cos(yaw) * y - Math.sin(yaw) * x)));
    }
  }
  moveInCameraFrame(out, 1, 0, 0, new THREE.Vector3(0, 0, 1), true); // heading -Z, camera in front looking +Z
  check('forward follows the heading in every view', off < 1e-9 && Math.abs(out.x - 1) < 1e-9 && Math.abs(out.y) < 1e-9);

  // Front view: room for the camera, after a sidestep if need be, wherever a visitor arrives
  const world = new THREE.Mesh(campus.collider, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const front = new ViewRig('front').update(0, 1.6);
  const tight: string[] = [];
  for (const d of [{ label: 'Spawn', teleportPos: PLAYER_SPAWN.position, teleportYaw: PLAYER_SPAWN.yaw }, ...DISTRICTS]) {
    target.set(...d.teleportPos);
    const best = Math.max(...FRONT_SIDESTEPS.map((side) => {
      viewPosition(now, target, d.teleportYaw + side, front);
      origin.set(target.x, target.y + front.lift, target.z);
      dir.subVectors(now, origin);
      const length = dir.length();
      dir.divideScalar(length);
      const hit = new THREE.Raycaster(origin, dir, 0, length).intersectObject(world)[0]?.distance ?? Infinity;
      return Math.min(hit, clampToCanopies(origin, dir, length, trunks, true), length);
    }));
    if (best < 2.5) tight.push(`${d.label} ${best.toFixed(1)}`);
  }
  check('front view finds room at every arrival', tight.length === 0, tight.join(', '));

  // Front view in the corridor between the blue shed and the auditorium, by the same steps as Player.tsx: sidestep, pull in before walls
  // and leaves. From where the camera ends up, the head, the chest and the hip must all be in sight
  const caster = new THREE.Raycaster();
  const wallAt = (from: THREE.Vector3, to: THREE.Vector3, far: number) => {
    caster.set(from, to);
    caster.far = far;
    return caster.intersectObject(world)[0]?.distance ?? Infinity;
  };
  const freeAt = (yaw: number) => {
    viewPosition(now, target, yaw, front);
    dir.subVectors(now, origin);
    const len = dir.length();
    dir.divideScalar(len);
    return Math.min(1, clampToCanopies(origin, dir, Math.min(len, wallAt(origin, dir, len) - 0.35), trunks, true) / len);
  };
  const leavesBetween = (a: THREE.Vector3, b: THREE.Vector3) => {
    const ray = new THREE.Ray(a, b.clone().sub(a).normalize());
    const far = a.distanceTo(b);
    return trunks.some((c) => {
      const hit = ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(c.x, c.y, c.z), c.r), new THREE.Vector3());
      return hit !== null && hit.distanceTo(a) < far;
    });
  };
  const [cx, , cz] = SMALL_CANTEEN_SITE.position;
  const corridor = walkable.filter(([x, z]) => Math.hypot(x - cx, z - cz) < 9);
  const hidden: string[] = [];
  let views = 0;
  let closest = Infinity;
  let waistHigh = 0;
  const faded: string[] = [];
  const camAt = new THREE.Vector3();
  const part = new THREE.Vector3();
  for (const [x, z, floor] of corridor.filter((_, i) => i % 3 === 0)) for (let h = 0; h < 12; h++) {
    const yaw = (h / 12) * Math.PI * 2;
    target.set(x, floor + CAPSULE_REST, z);
    origin.set(x, target.y + front.lift, z);
    let side = 0;
    if (freeAt(yaw) < 0.7) {
      let best = -Infinity;
      for (const s of FRONT_SIDESTEPS) {
        const free = freeAt(yaw + s) - Math.abs(s) * 0.05;
        if (free > best + 1e-3) [best, side] = [free, s];
      }
    }
    viewPosition(now, target, yaw + side, front);
    dir.subVectors(now, origin);
    const len = dir.length();
    dir.divideScalar(len);
    const hit = wallAt(origin, dir, len + 0.35);
    let reach = hit < len + 0.35 ? Math.min(len, Math.max(hit - 0.55, hit * 0.45)) : len;
    reach = Math.min(reach, clampToCanopies(origin, dir, reach, trunks, true));
    camAt.copy(origin).addScaledVector(dir, reach);
    if (reach < len) camAt.y = duckBelowCanopies(camAt, trunks, target.y + 0.3);
    views++;
    closest = Math.min(closest, Math.hypot(camAt.x - x, camAt.y - target.y - 0.45, camAt.z - z));
    if (Math.hypot(camAt.x - x, camAt.y - target.y - 0.45, camAt.z - z) < 1.0) faded.push(`(${x.toFixed(1)}, ${z.toFixed(1)}) facing ${h * 30}°`);
    for (const [name, up] of [['head', 0.5], ['chest', 0.18], ['hip', -0.12]] as const) {
      part.set(x, target.y + up, z);
      const to = part.clone().sub(camAt);
      const far = to.length();
      if (wallAt(camAt, to.divideScalar(far), far) < far - 0.05 || leavesBetween(camAt, part)) {
        // a counter, a table or a stool may hide the hip of someone standing right behind it, as it would in a photo
        if (name === 'hip') waistHigh++;
        else hidden.push(`${name} at (${x.toFixed(1)}, ${z.toFixed(1)}) facing ${h * 30}°`);
        break;
      }
    }
  }
  check('front view by the blue shed always shows head and chest', corridor.length > 20 && hidden.length === 0, hidden.slice(0, 4).join(', ') || `${views} views, hip behind furniture in ${waistHigh}, camera ${closest.toFixed(2)} from the head at the closest`);
  check('front view by the blue shed keeps the player solid, also up against its long wall', faded.length <= views * 0.001, `${faded.length} of ${views} views fade the player${faded.length ? ': ' + faded.slice(0, 3).join(', ') : ''}`);
  check('the iron behind a bench back rest keeps clear of the plank', BENCH_POST_Z - 0.035 >= 0.345 + 0.008, `${((BENCH_POST_Z - 0.035 - 0.345) * 1200).toFixed(0)} mm of air`);
  check('a camera pulled in by a wall or a tree never dissolves the player', bodyFadeAt(MIN_CAMERA_DISTANCE, 0) === 1 && bodyFadeAt(0.3, 0) === 0 && bodyFadeAt(1.0, 1) < 1, `faded from ${MIN_CAMERA_DISTANCE} in other views: ${bodyFadeAt(MIN_CAMERA_DISTANCE, 0)}`);
}

// ================================================================ The MVIT Daily
console.log('\n== The MVIT Daily ==');
{
  const file = backPageFile as unknown as BackPageFile;
  const bad: string[] = [];
  const say = (ok: boolean, what: string) => { if (!ok) bad.push(what); };
  const both = (t: { general: string; local: string }, where: string) => say(Boolean(t?.general?.trim() && t?.local?.trim()) && t.general !== t.local, `${where} needs two voices`);
  for (const p of file.polls) { both(p.question, p.id); say(p.options.length >= 2 && new Set(p.options.map((o) => o.id)).size === p.options.length, `${p.id} options`); }
  for (const e of file.events) { both(e.title, e.id); both(e.body, e.id); say(isPressDay(e.until), `${e.id}: no last day`); say(e.url.startsWith('https://'), `${e.id}: url`); }
  say(new Set([...file.polls, ...file.events].map((x) => x.id)).size === file.polls.length + file.events.length, 'ids are unique');
  check('the back page has a poll for every day and only events with a last day, all in both voices', bad.length === 0 && file.polls.length >= 5, bad.join('; ') || `${file.polls.length} polls, ${file.events.length} event`);

  const later = selectPaper(file, '2027-03-01');
  const next = selectPaper(file, '2027-03-02');
  const last = file.events[0]?.until ?? '2027-01-29';
  check('a new poll every day, and an event is gone the day after its last',
    later.events.length === 0 && later.poll.id !== next.poll.id && later.poll.question.general !== next.poll.question.general && selectPaper(file, last).events.length > 0 && selectPaper(file, new Date(Date.parse(last) + 864e5).toISOString().slice(0, 10)).events.length < selectPaper(file, last).events.length);

  const at = (iso: string) => new Date(`${iso}+05:30`);
  check('the paper turns over at 7:00 AM IST', pressDay(at('2026-12-11T06:59:59')) === '2026-12-10' && pressDay(at('2026-12-11T07:00:00')) === '2026-12-11' && pressDay(at('2027-01-01T00:30:00')) === '2026-12-31' && msToNextPress(at('2026-12-11T06:59:00')) === 60_000 && msToNextPress(at('2026-12-11T07:00:00')) === 24 * 3600e3 && daysBetween('2026-12-31', '2027-01-01') === 1);

  // The briefing: three headlines pay coins and the press badge once a day. The streak is Today on Campus's, below
  let p = emptyProgress();
  let events: ProgressEvent[] = [];
  const dayAt = (n: number) => new Date(Date.UTC(2026, 11, 11 + n)).toISOString().slice(0, 10);
  const brief = (day: string, stories = BRIEFING_GOAL) => {
    events = [];
    for (let i = 0; i < stories; i++) for (let twice = 0; twice < 2; twice++) {
      const r = readStory(p, day, `${day}-${i}`);
      p = r.next;
      events.push(...r.events);
    }
  };
  brief(dayAt(0), BRIEFING_GOAL - 1);
  const notYet = p.coins === 0 && !briefingDoneOn(p, dayAt(0)) && events.length === 0;
  brief(dayAt(0), 5);
  const once = p.coins === BRIEFING_COINS && p.attendance === ATTENDANCE_FLOOR && p.streak.count === 0 && events.filter((e) => e.type === 'briefing-done').length === 1 && Boolean(p.milestones['press-badge']);
  check('three headlines pay 50 coins and the press badge, once a day; the paper alone no longer moves the streak', notYet && once && !briefingDoneOn(p, dayAt(1)), `${p.coins} coins, ${p.attendance}%`);

  // Today on Campus: the same three for everyone on a day, one errand or match and two quick ones; the paper only on a fresh-edition day
  const picks = Array.from({ length: 120 }, (_, n) => [pickTasks(dayAt(n), false), pickTasks(dayAt(n), true)] as const);
  const shaped = picks.every(([stale, fresh]) =>
    [stale, fresh].every((t) => t.length === 3 && new Set(t).size === 3 && BIG_TASKS.includes(t[0]) && t.slice(1).every((x) => SMALL_TASKS.includes(x) || x === 'paper')) &&
    !stale.includes('paper') && fresh.includes('paper'));
  const steady = pickTasks(dayAt(3), true).join() === pickTasks(dayAt(3), true).join();
  const seen = new Set(picks.flatMap(([a, b]) => [...a, ...b]));
  check('Today on Campus picks three a day (one errand or match, two quick), the same on every device, the paper only when its edition is fresh, every task in turn', shaped && steady && TASK_IDS.every((t) => seen.has(t)), `${seen.size} of ${TASK_IDS.length} tasks seen in 120 days`);
  check('every activity a task waits on is on the board', Object.keys(TASK_FOR_ACTIVITY).every((id) => !!getActivity(id)), Object.keys(TASK_FOR_ACTIVITY).join(', '));

  // A day's set: each task pays, the last one pays the bonus and moves the streak; a task not today's, or twice, pays nothing
  const doDay = (n: number, fresh = false) => {
    const day = dayAt(n);
    events = [];
    p = ensureDaily(p, day, fresh).next;
    for (const t of [...tasksOn(p, day).tasks, ...tasksOn(p, day).tasks]) {
      const r = completeTask(p, day, t);
      p = r.next;
      events.push(...r.events);
    }
  };
  p = emptyProgress();
  const early = completeTask(p, dayAt(0), 'snack');
  p = ensureDaily(p, dayAt(0), false).next;
  const notToday = TASK_IDS.find((t) => !tasksOn(p, dayAt(0)).tasks.includes(t))!;
  const stranger = completeTask(p, dayAt(0), notToday);
  const kept = ensureDaily(p, dayAt(0), true).next === p;
  doDay(0);
  const firstDay = p.coins === 3 * TASK_COINS + DAILY_BONUS && p.streak.count === 1 && p.attendance === ATTENDANCE_FLOOR + 5 &&
    events.filter((e) => e.type === 'task-done').length === 3 && events.filter((e) => e.type === 'daily-done').length === 1;
  check('each task pays once, the third pays the bonus and a day of streak; tasks not picked today, or before the pick, pay nothing; the pick holds all day',
    early.next.coins === 0 && stranger.next.coins === 0 && kept && firstDay, `${p.coins} coins, streak ${p.streak.count}`);
  for (let n = 1; n < 7; n++) doDay(n, n % 2 === 0);
  const week = currentStreak(p, dayAt(6)) === 7 && weekProgress(p, dayAt(6)) === 7 && p.milestones['reader-glasses'] === dayAt(6) && p.attendance === 100 && Boolean(p.milestones['gold-lanyard']);
  doDay(7);
  check('seven days of Today on Campus in a row give the reader glasses and fill the week, then a new week starts', week && weekProgress(p, dayAt(7)) === 1 && p.attendance === 100 && p.coins === 8 * (3 * TASK_COINS + DAILY_BONUS));
  const missed = currentStreak(p, dayAt(8)) === 8 && currentStreak(p, dayAt(10)) === 0 && currentAttendance(p, dayAt(10)) === 90 && currentAttendance(p, dayAt(60)) === ATTENDANCE_FLOOR;
  const before = p;
  doDay(2);
  brief(dayAt(2));
  check('missed days end the streak, attendance never drops below 75%, and a clock set back pays nothing', missed && p === before);

  // The wardrobe: coins buy and put on, a milestone piece needs its milestone, nothing is bought twice; the card carries what is worn
  {
    let w = { ...emptyProgress(), coins: 100 };
    const cap = WEARABLES.find((x) => x.id === 'cap')!;
    const pack = WEARABLES.find((x) => x.id === 'backpack')!;
    const bought = buyWear(w, 'cap');
    w = bought.next;
    const twice = buyWear(w, 'cap').next === w;
    const tooDear = buyWear(w, 'backpack').next === w;
    const glassesLocked = !ownsWear(w, 'glasses') && toggleWear(w, 'glasses').next === w && buyWear(w, 'glasses').next === w;
    const withGlasses = toggleWear({ ...w, milestones: { 'reader-glasses': dayAt(0) } }, 'glasses').next;
    const off = toggleWear(withGlasses, 'cap').next;
    const bits = [wearBits(w), wearBits(withGlasses), wearBits(off)];
    const kept2 = parseProgress(JSON.parse(JSON.stringify(withGlasses))).wardrobe;
    const junk = parseProgress({ wardrobe: { owned: ['cap', 'crown', 4, 'cap'], worn: 'cap' } }).wardrobe;
    const cards = [readCard({ wear: 7 }).wear, readCard({ wear: 255 }).wear, readCard({ wear: 'all' }).wear, readCard({ wear: 2.5 }).wear, readCard({}).wear];
    check(
      'the wardrobe: coins buy a piece and put it on, once; the glasses come only with the 7-day streak; it survives a reload; the card carries only known bits',
      bought.next.coins === 100 - cap.price! && bought.events[0]?.type === 'wear' && twice && tooDear && pack.price! > 100 - cap.price! && glassesLocked &&
        bits.join() === '1,5,4' && JSON.stringify(kept2) === JSON.stringify(withGlasses.wardrobe) && junk.owned.join() === 'cap' && junk.worn.length === 0 &&
        cards.join() === `7,${255 & WEAR_MASK},0,0,0`,
      `bits ${bits.join(', ')}, cards ${cards.join(', ')}`
    );
  }

  const voted = votePoll(p, 'poll', 'a');
  const again = votePoll(voted.next, 'poll', 'b');
  check('one vote per poll', voted.next.pollVotes.poll === 'a' && again.next === voted.next && again.events.length === 0);

  const damaged = [null, 7, 'x', [], { coins: -5, attendance: 'NaN', streak: { count: 9, lastDay: 'never' }, today: { day: '2026-12-11', storyIds: [1, 'a', 'a'] }, pollVotes: { a: 1 }, milestones: { 'press-badge': true } }, { coins: Infinity, attendance: 900 }].map(parseProgress);
  const valid = damaged.every((d) => Number.isFinite(d.coins) && d.coins >= 0 && d.attendance >= ATTENDANCE_FLOOR && d.attendance <= 100 && d.streak.count === 0 && Object.keys(d.milestones).length === 0);
  check('damaged saves are repaired and good ones survive unchanged', valid && damaged[4].today.storyIds.join() === 'a' && JSON.stringify(parseProgress(JSON.parse(JSON.stringify(voted.next)))) === JSON.stringify(voted.next));

  const box = new Map<string, string>();
  const store = new LocalProgressRepository(() => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v) }));
  const blocked = new LocalProgressRepository(() => { throw new Error('storage is blocked'); });
  const saved = voted.next;
  pending.push(
    store.save(saved).then(() => store.load()).then(async (back) => {
      box.set([...box.keys()][0], '{broken');
      check('progress store: saves, loads, and starts fresh when storage is broken or blocked', JSON.stringify(back) === JSON.stringify(saved) && (await store.load()).coins === 0 && (await blocked.load()).coins === 0);
    })
  );

  // Every text exists in both voices
  const gaps: string[] = [];
  const leaves = (c: unknown, path: string, out: Map<string, unknown>) => {
    if (c && typeof c === 'object') Object.entries(c).forEach(([k, v]) => leaves(v, `${path}.${k}`, out));
    else out.set(path, c);
    return out;
  };
  const texts = (c: Copy) => leaves(c, '', new Map());
  const [general, local] = [texts(COPY.general), texts(COPY.local)];
  for (const [k, v] of [...general, ...local]) if (typeof v === 'string' && !v.trim()) gaps.push(`${k} is empty`);
  for (const k of general.keys()) if (!local.has(k)) gaps.push(`local${k}`);
  for (const n of MOCK_NPC_ROSTER) if (!COPY.general.npcs[n.id] || COPY.general.npcs[n.id].quote === COPY.local.npcs[n.id]?.quote) gaps.push(n.id);
  check('every student and every label speaks both General and Local', gaps.length === 0, gaps.join(', ') || `${general.size} texts, ${MOCK_NPC_ROSTER.length} students`);
}

// ================================================================ Canteen and activities
console.log('\n== Canteen and activities ==');
{
  const apex = Math.max(...[45, 60, 120, 240].map((hz) => jumpArc(1 / hz, jumpFor(hz).vel * MAX_JUMP_BOOST).apex));
  const lowestFence = Math.min(...solids.filter((s) => s.tag === 'water' || s.tag === 'fence' || s.tag === 'bounds').map((s) => s.y1));
  const stride = PLAYER_MOTION.run * MAX_SPEED_BOOST * MAX_FRAME;
  // the jump: a grounded hop, the same height and the same distance at every frame rate (motion.ts models bvhecctrl's step: keep it true)
  {
    const lib = readFileSync('node_modules/bvhecctrl/dist/index.js', 'utf8');
    const modelled = lib.includes('currentLinVel.current.y = jumpVel;') && lib.includes('floatDampingC = 28,') && lib.includes('Math.min(1 / 45, delta)') && Math.abs(JUMP_MAX_STEP - 1 / 45) < 1e-12 && /gravity \* \(isFalling\.current \? fallGravityFactor : 1\) \* delta/.test(lib);
    const player = readFileSync('src/core/controller/Player.tsx', 'utf8');
    const wired = ['jumpVel={jumpTune.vel * jumpBoost}', 'gravity={JUMP.gravity}', 'fallGravityFactor={JUMP.fall}', 'airDragFactor={JUMP.airSteer}'].every((p) => player.includes(p)) && !/floatDampingC=/.test(player);
    const rates = [45, 60, 75, 90, 120, 144, 165, 240];
    const hops = rates.map((hz) => {
      const { vel, stretch } = jumpFor(hz);
      const a = jumpArc(1 / hz, vel);
      return { hz, apex: a.apex, run: jumpKeep(PLAYER_MOTION.run) * stretch * a.air, walk: Math.min(PLAYER_MOTION.walk, jumpKeep(PLAYER_MOTION.walk)) * stretch * a.air, air: a.air };
    });
    const base = hops[1];
    const metres = (u: number) => u * 1.2;
    const same = hops.every((h) => Math.abs(h.apex - JUMP.height) < 0.002 && Math.abs(h.run / base.run - 1) < 0.02 && Math.abs(h.walk / base.walk - 1) < 0.02);
    const human = metres(JUMP.height) >= 0.8 && metres(JUMP.height) <= 1.0 && JUMP.fall > 1 && base.air < 0.6 && metres(base.run) < 5 && metres(base.walk) < 2.5;
    const old = jumpArc(1 / 60, 5.4, 9.81, 4);
    check('a jump is a grounded hop of 0.8-1.0 m, as high and as far at 45 to 240 Hz, and bvhecctrl still steps it as motion.ts models', modelled && wired && same && human,
      `${metres(JUMP.height).toFixed(2)} m up, ${base.air.toFixed(2)} s in the air, ${metres(base.run).toFixed(1)} m from a run and ${metres(base.walk).toFixed(1)} m from a walk (was ${metres(old.apex).toFixed(2)} m and ${metres(10.2 * old.air).toFixed(1)} m); widest spread ${(Math.max(...hops.map((h) => Math.abs(h.run / base.run - 1))) * 100).toFixed(1)}%`);
  }
  check('the strongest snack neither tunnels through walls nor clears a fence', stride < PLAYER_MOTION.radius && apex < lowestFence && SNACKS.every((s) => s.speed <= MAX_SPEED_BOOST && s.jump <= MAX_JUMP_BOOST && s.seconds > 0 && s.price > 0), `${stride.toFixed(2)} per step against a ${PLAYER_MOTION.radius} body, jump ${apex.toFixed(2)} against ${lowestFence}`);

  const today = '2026-12-11';
  const tea = SNACKS.find((s) => s.id === 'tea')!;
  const vada = SNACKS.find((s) => s.id === 'medu-vada')!;
  const broke = emptyProgress();
  const refused = buySnack(broke, 'tea', tea.price);
  const rich = { ...broke, coins: 25 };
  const one = buySnack(rich, 'tea', tea.price);
  const two = buySnack(one.next, 'medu-vada', vada.price);
  check('a snack costs its price, and nothing is sold on credit', refused.next === broke && refused.events.length === 0 && one.next.coins === 15 && two.next.coins === 0 && two.next.snacks.tea === 1 && buySnack(two.next, 'tea', tea.price).next === two.next && buySnack(rich, 'x', -5).next === rich);

  const plate = SNACKS.reduce((a, s) => eatSnack(a, s), [] as ReturnType<typeof eatSnack>);
  const topped = perkEffect(plate);
  const again = eatSnack(tickPerks(eatSnack([], tea), 20), tea);
  check('boosts run out, do not multiply, and start afresh with a second helping', topped.speed === MAX_SPEED_BOOST && topped.jump === MAX_JUMP_BOOST && perkEffect(tickPerks(plate, 1000)).speed === 1 && again.length === 1 && again[0].left === tea.seconds && tickPerks(again, 5)[0].left === tea.seconds - 5);

  const reward = getActivity('tea-run')!.reward!;
  let p = emptyProgress();
  const paid: number[] = [];
  for (const seconds of [50, 45.5, 60, 40]) {
    const r = winActivity(p, today, 'tea-run', seconds, reward);
    p = r.next;
    paid.push(r.events[0].type === 'activity-won' ? r.events[0].coins : -1);
  }
  const record = p.activities['tea-run'];
  check('an errand pays its coins a few times a day and keeps the best time', paid.join() === '25,25,25,0' && p.coins === 75 && record.wins === 4 && record.bestSeconds === 40 && paidRunsLeft(p, '2026-12-12', 'tea-run', reward) === 3 && paidRunsLeft(p, '2026-12-10', 'tea-run', reward) === 0);
  const back = parseProgress(JSON.parse(JSON.stringify({ ...p, snacks: { tea: 2 } })));
  const old = parseProgress({ version: 1, coins: 50 });
  const bent = parseProgress({ snacks: { tea: -1, vada: 'x' }, activities: { a: 7, b: { wins: 'x', bestSeconds: -4, day: 'never', paid: 9 } } });
  check('saves from before the canteen still load, and new records survive', back.snacks.tea === 2 && JSON.stringify(back.activities) === JSON.stringify(p.activities) && old.coins === 50 && Object.keys(old.snacks).length === 0 && Object.keys(bent.snacks).length === 0 && !bent.activities.a && bent.activities.b.bestSeconds === null && bent.activities.b.paid === 0);

  // Walk the Tea Run over the real ground: shortest way between the stops, diagonals allowed
  const cells = new Set(walkable.map(([x, z]) => key(Math.round(x / STEP), Math.round(z / STEP))));
  const distanceFrom = (x: number, z: number) => {
    const start = [...cells].map((k) => k.split(',').map(Number)).sort((a, b) => Math.hypot(a[0] * STEP - x, a[1] * STEP - z) - Math.hypot(b[0] * STEP - x, b[1] * STEP - z))[0];
    const best = new Map<string, number>([[key(start[0], start[1]), 0]]);
    const buckets: number[][][] = [[start]]; // by distance in tenths of a cell
    for (let d = 0; d < buckets.length; d++) for (const [i, j] of buckets[d] ?? []) {
      if (best.get(key(i, j))! < d) continue;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const k = key(i + a, j + b);
        if ((!a && !b) || !cells.has(k) || (a && b && (!cells.has(key(i + a, j)) || !cells.has(key(i, j + b))))) continue;
        const n = d + (a && b ? 14 : 10);
        if (n >= (best.get(k) ?? Infinity)) continue;
        best.set(k, n);
        (buckets[n] ??= []).push([i + a, j + b]);
      }
    }
    return (tx: number, tz: number) => {
      let near = Infinity;
      for (const [k, d] of best) {
        const [i, j] = k.split(',').map(Number);
        if (Math.hypot(i * STEP - tx, j * STEP - tz) < 1.5) near = Math.min(near, (d / 10) * STEP);
      }
      return near;
    };
  };
  const fields = new Map<string, (x: number, z: number) => number>();
  const walkFrom = (x: number, z: number) => {
    const k = `${x.toFixed(1)},${z.toFixed(1)}`;
    if (!fields.has(k)) fields.set(k, distanceFrom(x, z));
    return fields.get(k)!;
  };
  /** Shortest walks from `start` through every stop of a route */
  const legsOf = (spec: MissionSpec, start: readonly [number, number]) => {
    let from = start;
    return spec.steps.map((s) => {
      const [x, , z] = 'npcId' in s.target ? MOCK_NPC_ROSTER.find((n) => n.id === (s.target as { npcId: string }).npcId)!.homeAnchor : [s.target.at[0], 0, s.target.at[1]];
      const d = walkFrom(from[0], from[1])(x, z);
      from = [x, z];
      return d;
    });
  };
  // On a phone: 1.5 s at each stop and at the start to get the thumb up again, and a tenth of the way at a walk round corners
  const thumbTime = (total: number, stops: number) => (total * 0.9) / PLAYER_MOTION.run + (total * 0.1) / PLAYER_MOTION.walk + 1.5 * stops;
  const board: [number, number] = [CAMPUS_BOARD.position[0], CAMPUS_BOARD.position[2] + 1];
  const teaFaults: string[] = [];
  const teaNotes: string[] = [];
  TEA_RUN_ROUTES.forEach((route, i) => {
    const l = legsOf(route, board);
    const sum = l.reduce((a, b) => a + b, 0);
    const run = sum / PLAYER_MOTION.run;
    const walk = sum / PLAYER_MOTION.walk;
    const thumb = thumbTime(sum, l.length);
    teaNotes.push(`${i + 1}: ${sum.toFixed(0)} u, ${run.toFixed(0)}/${thumb.toFixed(0)}/${walk.toFixed(0)} s of ${route.seconds}`);
    if (!Number.isFinite(sum) || run * 1.35 >= route.seconds || walk <= route.seconds || thumb >= route.seconds - 8) teaFaults.push(`route ${i + 1}`);
    if (route.steps[route.steps.length - 1].id !== 'gate') teaFaults.push(`route ${i + 1} does not end at the gate`);
  });
  const legs = legsOf(TEA_RUN_SPEC, board);
  const runs = TEA_RUN_ROUTES.map((r) => legsOf(r, board).reduce((a, b) => a + b, 0) / PLAYER_MOTION.run);
  check('every Tea Run route can be won on foot without snacks and by thumb, and not by strolling', teaFaults.length === 0 && TEA_RUN_ROUTES.length >= 3, `${teaFaults.length ? `${teaFaults.join(', ')}: ` : ''}run/thumb/walk ${teaNotes.join('; ')}`);
  check('the Tea Run routes are about as hard as each other: run time over the limit within 25% of one another', Math.max(...TEA_RUN_ROUTES.map((r, i) => runs[i] / r.seconds)) - Math.min(...TEA_RUN_ROUTES.map((r, i) => runs[i] / r.seconds)) < 0.25, TEA_RUN_ROUTES.map((r, i) => (runs[i] / r.seconds).toFixed(2)).join(', '));
  const firstStops = new Set(TEA_RUN_ROUTES.map((r) => r.steps[0].id));
  check('the Tea Run sends you to different people each time', firstStops.size === TEA_RUN_ROUTES.length && new Set(TEA_RUN_ROUTES.flatMap((r) => r.steps.map((s) => s.id))).size >= 6, [...firstStops].join(', '));

  // A run never repeats the route before it, and every other route can come up
  const routeFaults: string[] = [];
  for (const count of [1, 2, 4, 6]) for (let last = -1; last < count; last++) {
    const seen = new Set<number>();
    for (let r = 0; r <= 1; r += 0.001) {
      const n = nextRoute(count, last, r);
      if (n < 0 || n >= count || !Number.isInteger(n) || (count > 1 && n === last)) routeFaults.push(`${count} routes after ${last}: ${n}`);
      seen.add(n);
    }
    if (seen.size !== (count > 1 && last >= 0 ? count - 1 : count)) routeFaults.push(`${count} routes after ${last}: only ${seen.size} come up`);
  }
  check('errands with routes never play the same route twice in a row, and every other route comes up', routeFaults.length === 0, routeFaults.slice(0, 3).join('; ') || '1, 2, 4 and 6 routes');

  // The same errand through the rules, frame by frame
  const play = (speed: number) => {
    const run = newRun();
    const handed: string[] = [];
    let left = legs[0];
    for (let f = 0; f < 60 * 400 && run.phase === 'running'; f++) {
      left -= speed / 60;
      const target = { x: 0, z: Math.max(0, left) };
      const step = advanceRun(TEA_RUN_SPEC, run, 1 / 60, { x: 0, z: 0 }, target);
      if (step) {
        handed.push(step.id);
        left = legs[run.step] ?? 0;
      }
    }
    return { run, handed };
  };
  const won = play(PLAYER_MOTION.run);
  const idle = play(0);
  const frozen = newRun();
  advanceRun(TEA_RUN_SPEC, frozen, 3600, { x: 0, z: 0 }, null);
  advanceRun(TEA_RUN_SPEC, frozen, NaN, { x: 0, z: 0 }, null);
  check('errand rules: stops in order, one win, time out, and a sleeping tab costs one frame', won.run.phase === 'won' && won.handed.join() === TEA_RUN_SPEC.steps.map((s) => s.id).join() && idle.run.phase === 'lost' && idle.run.reason === 'time' && idle.handed.length === 0 && frozen.phase === 'running' && Math.abs(frozen.elapsed - MAX_FRAME) < 1e-9, `${won.run.elapsed.toFixed(1)} s at a run`);

  // ---- Prof. Bora, his car and Kutty Is Missing (pattani.ts, lostElephant.ts)
  {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => fromCar(u * (PATTANI_CAR.halfWidth + 0.05), v * (PATTANI_CAR.halfLength + 0.08)));
    const others = PARKING_LOT.cars.map(([x, z]) => Math.hypot(x - PATTANI_CAR.x, z - PATTANI_CAR.z));
    const carFaults = [
      ...corners.filter(([x, z]) => !pointInPolygon(x, z, PARKING_LOT.outline)).map(() => 'a corner outside the car park'),
      ...corners.filter(([x, z]) => roadClearance(x, z) < 1.5).map(() => 'too close to the road'),
      ...(Math.min(...others) < 2.3 ? ['on top of a parked car'] : []),
      ...(solids.some((s) => s.tag === 'building' && corners.some(([x, z]) => distToSolid(x, z, s) < 0.5)) ? ['against a wall'] : []),
      ...PATTANI_CONES.filter(([x, z]) => !pointInPolygon(x, z, PARKING_LOT.outline)).map(() => 'a cone outside the car park'),
    ];
    check('Prof. Bora\'s car stands in its own bay of the car park, clear of the road, the walls and the other cars', carFaults.length === 0, carFaults.join(', ') || `${Math.min(...others).toFixed(1)} units to the next car, ${Math.min(...corners.map(([x, z]) => roadClearance(x, z))).toFixed(1)} to the road`);
    const standFree = hitAt(PATTANI.x, PATTANI.z, 0.25) === null;
    const talkAt = walkable.filter(([x, z]) => spotNear(x, z) === 'pattani').length;
    const hornAt = walkable.filter(([x, z]) => spotNear(x, z) === 'horn').length;
    check('he stands on free ground, and both his horn and he himself can be walked up to', standFree && talkAt > 8 && hornAt > 4 && spotNear(PATTANI.x, PATTANI.z) === 'pattani' && spotNear(HORN_SPOT.x, HORN_SPOT.z) === 'horn' && Math.hypot(HORN_SPOT.x - PATTANI.x, HORN_SPOT.z - PATTANI.z) > 1.5, `${talkAt} places to talk, ${hornAt} to honk`);
    const back = walkFrom(PATTANI.x, PATTANI.z);
    const hideFaults: string[] = [];
    const hideNotes: string[] = [];
    HIDING_SPOTS.forEach((spot, i) => {
      const there = back(spot.x, spot.z);
      const reachable = walkable.some(([x, z]) => Math.hypot(x - spot.x, z - spot.z) < FIND_REACH - 0.15);
      const buried = solids.some((s) => s.tag !== 'ground' && s.y0 < 0.25 && s.y1 > 0.05 && distToSolid(spot.x, spot.z, s) < 0.12) || trunks.some((t) => Math.hypot(t.x - spot.x, t.z - spot.z) < t.trunkR + 0.15);
      // Not knowing where: the hint names the place, but allow a quarter of a minute to look about
      const run = (2 * there) / PLAYER_MOTION.run;
      const thumb = thumbTime(2 * there, 2) + 15;
      const limit = LOST_ELEPHANT_ROUTES[i].seconds;
      hideNotes.push(`${spot.id} ${there.toFixed(0)} u`);
      if (!reachable || !Number.isFinite(there)) hideFaults.push(`${spot.id} cannot be reached`);
      if (buried) hideFaults.push(`${spot.id} is inside something`);
      if (!PARKING_SPHERE.containsPoint(new THREE.Vector3(spot.x, 0.8, spot.z))) hideFaults.push(`${spot.id} is outside the sphere the mesh is culled by`);
      if (run * 1.35 + 15 >= limit || thumb >= limit - 5) hideFaults.push(`${spot.id} is too far for ${limit} s`);
      if (there < 5) hideFaults.push(`${spot.id} is right beside him`);
    });
    check('Kutty hides in six places round West Parking, each found on foot and brought back in time', hideFaults.length === 0 && HIDING_SPOTS.length >= 5 && LOST_ELEPHANT_ROUTES.length === HIDING_SPOTS.length, hideFaults.join(', ') || hideNotes.join(', '));
    const apart = HIDING_SPOTS.every((a, i) => HIDING_SPOTS.every((b, j) => i === j || Math.hypot(a.x - b.x, a.z - b.z) > 4));
    const hints = new Set(HIDING_SPOTS.flatMap((s) => [s.hint.general, s.hint.local]));
    check('the hiding places are far apart and every hint is its own', apart && hints.size === HIDING_SPOTS.length * 2);
    const e = lostElephant;
    const rules = LOST_ELEPHANT_ROUTES.every((r, i) => r.steps.length === 2 && r.steps[0].hidden === true && !r.steps[1].hidden && 'at' in r.steps[0].target && r.steps[0].target.at[0] === HIDING_SPOTS[i].x && 'at' in r.steps[1].target && r.steps[1].target.at[0] === PATTANI.x && r.steps[1].reach === RETURN_REACH);
    check('Kutty Is Missing: found with no beacon, handed back to him, started in person, and it pays the Car Key', rules && e.id === LOST_ELEPHANT_ID && !!e.startsAt && e.reward?.milestone === 'car-key' && getActivity(LOST_ELEPHANT_ID) === e);
    // The badge comes once, and stays in a save
    let pk = emptyProgress();
    const keyEvents: number[] = [];
    for (let i = 0; i < 3; i++) {
      const r = winActivity(pk, today, LOST_ELEPHANT_ID, 40, e.reward!);
      pk = r.next;
      keyEvents.push(r.events.filter((x) => x.type === 'milestone' && x.id === 'car-key').length);
    }
    const kept = parseProgress(JSON.parse(JSON.stringify(pk)));
    check('the Car Key is given once, shows on the profile card and survives a reload', keyEvents.join() === '1,0,0' && kept.milestones['car-key'] === today && pk.coins === e.reward!.coins * e.reward!.paidPerDay && COPY.general.progress.milestones['car-key'] === 'Car Key Unlocked' && !!COPY.local.progress.milestones['car-key']);
    // His gestures: the solver puts every hand where it was asked to go, and the shush lands on his lips
    const G = gestures();
    const mouth = new THREE.Vector3(JOINT.neck[0], JOINT.neck[1] + 0.035, 0.13);
    const shush = handPoint(-1, G.shush[1]!, new THREE.Vector3());
    const reachFaults = Object.entries(G).flatMap(([g, [l, r]]) => [l, r].filter((a) => a && Object.values(a).some((v) => !Number.isFinite(v))).map(() => g));
    check('his arms: every gesture solves, and a shush finds his lips', reachFaults.length === 0 && shush.distanceTo(mouth) < 0.1 && HAND_DROP > 0.2, reachFaults.join(', ') || `shush ${(shush.distanceTo(mouth) * 100).toFixed(0)} cm from the lips`);
  }

  // Plugin contract
  const faults: string[] = [];
  const both = (t: { general: string; local: string } | undefined, where: string, same = false) => { if (!t?.general?.trim() || !t?.local?.trim() || (!same && t.general === t.local)) faults.push(`${where} needs two voices`); };
  for (const s of SNACKS) { both(s.perk, s.id); both(s.eaten, s.id); }
  for (const a of listActivities()) {
    both(a.title, a.id, true);
    both(a.pitch, a.id);
    if (a.status === 'open' && (!a.Scene || (!a.reward && a.kind !== 'arena'))) faults.push(`${a.id} is open without a scene or a reward`); // an arena books its own matches
    if (a.kind === 'arena' && !a.arena) faults.push(`${a.id} has no arena`);
  }
  for (const s of [...TEA_RUN_ROUTES, ...LOST_ELEPHANT_ROUTES].flatMap((r) => r.steps)) { both(s.objective, s.id); if (s.arrived) { both(s.arrived.title, s.id); both(s.arrived.body, s.id); } }
  for (const a of listActivities()) if (a.startsAt) both(a.startsAt, a.id);
  for (const [k, line] of Object.entries(PATTANI_LINES)) { both(line.title, k); both(line.body, k); }
  if (new Set(listActivities().map((a) => a.id)).size !== listActivities().length) faults.push('ids are not unique');
  check('every snack and activity is complete and speaks both voices', faults.length === 0, faults.join('; ') || `${SNACKS.length} snacks, ${listActivities().length} activities, ${listActivities().filter((a) => a.status === 'open').length} open`);
  const before = listActivities().length;
  const clash = getActivity('campus-tasks')!;
  registerActivity({ ...clash, status: 'open', Scene: () => null });
  const swapped = listActivities().length === before && getActivity('campus-tasks')!.status === 'open';
  registerActivity(clash);
  const store = createStore(0);
  let heard = 0;
  const off = store.subscribe(() => heard++);
  store.set(1);
  store.set(1);
  off();
  store.set(2);
  check('a plugin can be swapped in by id, and status reaches the HUD once per change', swapped && getActivity('campus-tasks') === clash && heard === 1 && store.get() === 2);
  // Facing -Z, something on +X lies to the right; having turned left by 90 degrees (facing -X) it lies behind
  const turn = (d: number) => ((d % 360) + 360) % 360;
  check('the arrow on the activity card points the right way', turn(arrowTurn(0, -5, 0)) === 0 && Math.abs(turn(arrowTurn(5, 0, 0)) - 90) < 1e-6 && Math.abs(turn(arrowTurn(5, 0, 90)) - 180) < 1e-6);
}

// ================================================================ Pen Fight
console.log('\n== Pen Fight ==');
{
  // ---- The arena
  const { x: bx, z: bz, ground, width, depth } = PEN_BENCH;
  const beside = walkable.filter(([x, z, y]) => Math.hypot(x - bx, z - bz) < 2 && Math.abs(y - ground) < 0.15);
  const there = atBench(...toBench(bx + 1, bz - 2)); // both ways round
  check('the pen bench can be walked up to and opens the pen fight', beside.length > 5 && beside.every(([x, z]) => spotNear(x, z) === 'pens') && Math.hypot(there[0] - bx - 1, there[1] - bz + 2) < 1e-9, `${beside.length} places to stand`);
  const spotHits = [hitAt(RIVAL_SPOT[0], RIVAL_SPOT[2], 0.25, RIVAL_SPOT[1]), hitAt(PLAYER_SPOT[0], PLAYER_SPOT[2], BODY, ground)];
  check('rival and player have room beside the bench', spotHits.every((h) => h === null), spotHits.filter(Boolean).join(', '));

  const world = new THREE.Mesh(campus.collider, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const forests = [1, 0.78, 0.65].map((d) => canopiesOf(buildFoliagePlan(context, d)));
  const framing: string[] = [];
  const at = new THREE.Vector3();
  const look = new THREE.Vector3();
  const lens = (shot: { position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number }, aspect: number) => {
    const cam = new THREE.PerspectiveCamera(shot.fov, aspect, 0.12, 900);
    cam.position.copy(shot.position);
    cam.quaternion.copy(shot.quaternion);
    cam.updateMatrixWorld();
    return cam;
  };
  /** What hides this point of the slab from the camera? The bench itself is no obstacle: its collider is taller than the slab, so that nobody climbs on */
  const hidden = (from: THREE.Vector3, to: THREE.Vector3): string | null => {
    look.copy(to).sub(from);
    const len = look.length();
    look.divideScalar(len);
    const wall = new THREE.Raycaster(from, look, 0, len - 0.05).intersectObject(world).some((h) => {
      const [u2, v2] = toBench(h.point.x, h.point.z);
      return Math.abs(u2) > width / 2 + 0.02 || Math.abs(v2) > depth / 2 + 0.02;
    });
    const leaf = forests.some((f) => f.some((c) => {
      const t = Math.max(0, Math.min(len, (c.x - from.x) * look.x + (c.y - from.y) * look.y + (c.z - from.z) * look.z));
      return Math.hypot(from.x + look.x * t - c.x, from.y + look.y * t - c.y, from.z + look.z * t - c.z) < c.r;
    }));
    return wall ? 'a wall' : leaf ? 'leaves' : null;
  };
  const corners = [-0.5, 0, 0.5].flatMap((u) => [-0.5, 0, 0.5].map((v) => [u * width, v * depth] as const));
  const shares: string[] = [];
  const lifts: number[] = [];
  for (const aspect of [0.42, 0.46, 0.5, 0.56, 0.75, 1, 1.33, 1.78, 2.17]) for (const mode of ['solo', 'duo'] as const) {
    const shot = benchShot(aspect, mode);
    const cam = lens(shot, aspect);
    const name = `${mode} at ${aspect}`;
    for (const [u, v] of corners) {
      const [wx, wz] = atBench(u, v);
      at.set(wx, PEN_BENCH.y + 0.02, wz);
      const thing = hidden(shot.position, at);
      if (thing) framing.push(`${thing} in the way, ${name}`);
      at.project(cam);
      if (Math.abs(at.x) > SAFE.side + 0.01 || at.y < SAFE.bottom - 0.01 || at.y > SAFE.top + 0.01) framing.push(`bench leaves the safe area, ${name}: ${at.x.toFixed(2)}, ${at.y.toFixed(2)}`);
    }
    lifts.push(THREE.MathUtils.radToDeg(Math.asin((shot.position.y - PEN_BENCH.y) / shot.position.distanceTo(at.set(bx, PEN_BENCH.y, bz)))));
    const px = (u: number, v: number) => at.set(atBench(u, v)[0], PEN_BENCH.y, atBench(u, v)[1]).project(cam).x / 2;
    const py = (u: number, v: number) => at.set(atBench(u, v)[0], PEN_BENCH.y, atBench(u, v)[1]).project(cam).y;
    const across = isUpright(aspect) ? Math.abs(px(0, depth / 2) - px(0, -depth / 2)) : Math.abs(px(width / 2, 0) - px(-width / 2, 0));
    if (aspect <= 0.56) {
      shares.push((across * 100).toFixed(0));
      if (across < 0.65 || across > 0.75) framing.push(`the bench fills ${(across * 100).toFixed(0)}% of the width, ${name}`);
      // Runs straight up the screen: player 1 below, player 2 above
      if (Math.abs(px(-width / 2, 0)) > 0.01 || Math.abs(px(width / 2, 0)) > 0.01 || py(width / 2, 0) - py(-width / 2, 0) < 0.7) framing.push(`the bench does not run up the screen, ${name}`);
    }
    // Whoever stands at the far end is seen at least up to the chest, or up to the belt when that is player 2 with the phone between them
    at.set(RIVAL_SPOT[0], RIVAL_SPOT[1] + (mode === 'solo' ? 0.95 : 0.65), RIVAL_SPOT[2]).project(cam);
    if (isUpright(aspect) && aspect <= 0.56 && (at.y > 1 || Math.abs(at.x) > 1)) framing.push(`the rival is cut off, ${name}`);
  }
  check('the bench runs up the phone, fills 65 to 75% of its width, and nothing stands in between', framing.length === 0, [...new Set(framing)].slice(0, 4).join('; ') || `${[...new Set(shares)].join(', ')}% wide`);
  check('the match is seen from a steep carrom angle on every screen', Math.min(...lifts) >= 64.5 && Math.max(...lifts) <= 75.5, `${Math.min(...lifts).toFixed(0)} to ${Math.max(...lifts).toFixed(0)} degrees`);

  // Before the first round and with the result: bench, rival and the black frames in one picture
  const arena: string[] = [];
  for (const aspect of [0.42, 0.46, 0.56, 0.75, 1, 1.33, 1.78, 2.17]) {
    const shot = arenaShot(aspect);
    const cam = lens(shot, aspect);
    if (hitAt(shot.position.x, shot.position.z, 0.3, shot.position.y - 0.2, 0) || hidden(shot.position, at.set(bx, PEN_BENCH.y + 0.05, bz))) arena.push(`no clear view at ${aspect}`);
    const seen = (x: number, y: number, z: number) => { at.set(x, y, z).project(cam); return Math.abs(at.x) < 0.98 && Math.abs(at.y) < 0.98 && at.z < 1; };
    if (!seen(bx, PEN_BENCH.y, bz) || !seen(RIVAL_SPOT[0], RIVAL_SPOT[1] + AVATAR_HEIGHT, RIVAL_SPOT[2]) || !seen(...RIVAL_SPOT)) arena.push(`bench or rival cut off at ${aspect}`);
    const F = APJ_SPACE_SPEC.frames;
    const frames = Array.from({ length: F.count }, (_, i) => apjPoint(F.outer, F.a0 + ((F.a1 - F.a0) * i) / (F.count - 1))).filter(([x, z]) => seen(x, APJ_DECK_Y + F.height, z)).length;
    if (frames < 3) arena.push(`${frames} black frames at ${aspect}`);
  }
  check('the arena shot shows bench, rival and the black frames', arena.length === 0 && READY_SECONDS.opening > READY_SECONDS.next, arena.slice(0, 4).join('; '));

  // The match itself: two pens, the chalk layer, the rival and the blob shadow instead of the resting pens and the beacon
  const kit = new THREE.Group();
  const fx = new BenchFx();
  kit.add(...([0, 1] as const).map((i) => new THREE.Mesh(createPenGeometry(PENS[3 * i], i), penMaterial())), fx.mesh, createAvatarMesh([MOCK_NPC_ROSTER[0].look]), createBlobMesh(1));
  const dear: string[] = [];
  let most = 0;
  for (const scene of [full, low]) for (const aspect of [0.46, 1.78, 2.17]) {
    const shot = benchShot(aspect);
    const cam = new THREE.PerspectiveCamera(shot.fov, aspect, 0.12, 900);
    cam.position.copy(shot.position);
    cam.quaternion.copy(shot.quaternion);
    cam.updateMatrixWorld();
    scene.updateDetail(cam.position);
    aimSun(sun, day, bx, bz);
    sun.shadow.updateMatrices(sun);
    detailView.drone = false;
    scene.refreshShadows(sun.shadow.camera);
    const calls = cost(scene.group, cam).calls + cost(scene.group, sun.shadow.camera, true).calls + meshesOf(kit).length + 3 + AVATAR_CALLS;
    most = Math.max(most, calls);
    if (calls > MAX_CALLS) dear.push(`${calls} at ${aspect}`);
  }
  const shapes = [restingPens, ...PENS.map((p) => new THREE.Mesh(createPenGeometry(p, 0)))];
  const sound = shapes.every((m) => Object.values(m.geometry.attributes).every((a) => a.count > 0 && (a.array as Float32Array).every(Number.isFinite)));
  check(`a match stays within ${MAX_CALLS} draw calls, shadow map included`, dear.length === 0 && sound, dear.join(', ') || `${most} calls, pens of ${Math.max(...shapes.slice(1).map(trisOf))} triangles`);

  // ---- Physics
  const pair = (a: PenId, b: PenId): [PenBody, PenBody] => [newBody(penById(a), -0.3, 0, Math.PI / 2), newBody(penById(b), 0.3, 0, Math.PI / 2)];
  const roll = (pens: [PenBody, PenBody], seconds = 6) => {
    let hit = 0;
    let t = 0;
    for (; t < seconds && !pens.every((p) => (p.fall ? p.fall.rest : isStill(p))); t += PEN_STEP) hit = Math.max(hit, stepPens(pens)?.force ?? 0);
    return { hit, t };
  };
  const east = { dx: 1, dz: 0 };
  const ram = pair('ballpoint', 'ballpoint');
  applyFlick(ram[0], { grip: 0, power: 1, ...east });
  const straight = { ...ram[0] };
  const rammed = roll(ram);
  const whip = newBody(penById('ballpoint'), 0, 0, Math.PI / 2);
  applyFlick(whip, { grip: 0.9, power: 1, ...east });
  check('a flick in the middle rams, at the end it spins', Math.abs(straight.w) < 1e-6 && Math.abs(whip.w) > 8 && Math.hypot(whip.vx, whip.vz) < straight.vx * 0.8 && rammed.hit > 0.75 && ram[1].x - 0.3 > 0.3, `${straight.vx.toFixed(1)} units/s straight; ${Math.abs(whip.w).toFixed(0)} rad/s from the end`);
  const selfish = pair('metal', 'ballpoint');
  applyFlick(selfish[0], { grip: 0, dx: -1, dz: 0, power: 1 });
  roll(selfish);
  const creeping = newBody(penById('gel'), width / 2 - 0.01, 0, 0);
  const asleep = roll([creeping, newBody(penById('gel'), -0.5, 0, 0)]);
  const over = selfish[0].fall;
  check('too much power carries your own pen over the edge, where it tumbles to the ground', over !== null && over.rest && over.landed && over.y < 0.05 - PEN_BENCH.height + 0.05 && Math.abs(Math.sin(over.tilt)) < 0.03 && selfish[1].fall === null && creeping.fall === null && asleep.t === 0, `${over ? `${(over.tilt / Math.PI).toFixed(0)} half turns` : ''}`);
  // Wild flicks from everywhere: always finite, always over soon, and pens never end up inside each other
  const rand = seeded(7);
  const wild: string[] = [];
  let longest = 0;
  for (let i = 0; i < 400; i++) {
    const pens: [PenBody, PenBody] = [newBody(PENS[i % 4], (rand() - 0.5) * 1.3, (rand() - 0.5) * 0.9, rand() * 7), newBody(PENS[(i >> 2) % 4], (rand() - 0.5) * 1.3, (rand() - 0.5) * 0.9, rand() * 7)];
    const a = rand() * 7;
    applyFlick(pens[0], { grip: rand() * 2 - 1, dx: Math.cos(a), dz: Math.sin(a), power: rand() });
    const { t } = roll(pens, 12);
    longest = Math.max(longest, t);
    if (t >= 12) wild.push(`${i} never rests`);
    if (pens.some((p) => ![p.x, p.z, p.a, p.vx, p.vz, p.w, p.fall?.y ?? 0, p.fall?.tilt ?? 0].every(Number.isFinite) || Math.hypot(p.x, p.z) > 6)) wild.push(`${i} is lost`);
    if (pens.some((p) => !p.fall && edgeRoom(p) < 0)) wild.push(`${i} floats beside the bench`);
  }
  check('pens always come to rest, on the bench or on the ground', wild.length === 0, wild.slice(0, 4).join(', ') || `400 wild flicks, at most ${longest.toFixed(1)} s`);

  // ---- Whole matches, played by the bots on both sides
  interface Tally { wins: number; flicks: number; rounds: number; open: number; calls: Set<string>; longest: number }
  const play = (a: TierId, b: TierId, penA: PenId, penB: PenId, n: number): Tally => {
    const tally: Tally = { wins: 0, flicks: 0, rounds: 0, open: 0, calls: new Set(), longest: 0 };
    for (let i = 0; i < n; i++) {
      const m = new PenMatch({ mode: 'duo', tier: 'fresher', pen: penA, seed: i * 13 + 5 });
      const r = seeded(i * 91 + 36);
      let t = 0;
      let saves = 0;
      for (; m.phase !== 'over' && t < 600; t += 1 / 60) {
        for (const e of m.events.splice(0)) {
          if (e.type === 'round') m.pens[1].spec = penById(penB);
          if (e.type === 'round') tally.rounds++;
          if (e.type === 'callout') tally.calls.add(e.kind);
          if (e.type === 'callout' && e.kind === 'edge' && e.side === 0) saves++;
        }
        if (m.phase === 'aim') m.flick(new BotMind(m.pens, m.turn, tierById(m.turn ? b : a), r).think(999)!);
        m.step(1 / 60);
      }
      const { won, score, edgeSaves } = m.report();
      if (m.phase !== 'over' || Math.max(...score) !== 2 || Math.min(...score) > 1 || won !== score[0] > score[1] || edgeSaves !== saves) tally.open++;
      tally.longest = Math.max(tally.longest, t);
      tally.flicks += m.flicks;
      if (won) tally.wins++;
    }
    return tally;
  };
  const pct = (t: Tally, n: number) => Math.round((t.wins / n) * 100);
  const N = 40;
  const ladder = [play('hostel', 'fresher', 'ballpoint', 'ballpoint', N), play('legend', 'hostel', 'ballpoint', 'ballpoint', N), play('legend', 'fresher', 'ballpoint', 'ballpoint', N)];
  const heard = new Set(ladder.flatMap((t) => [...t.calls]));
  const pace = ladder.reduce((n, t) => n + t.flicks, 0) / ladder.reduce((n, t) => n + t.rounds, 0);
  check('every match ends after two rounds won', ladder.every((t) => t.open === 0), `${(pace).toFixed(1)} flicks a round, longest match ${Math.max(...ladder.map((t) => t.longest)).toFixed(0)} s`);
  check('Fresher, Hostel Pro and Bench Legend are a ladder', ladder.every((t) => pct(t, N) > 58) && BOT_TIERS.length === 3, ladder.map((t) => `${pct(t, N)}%`).join(', '));
  const unheard = Object.keys(COPY.general.penFight.callouts).filter((k) => k !== 'double' && !heard.has(k));
  check('every shout comes up in play', unheard.length === 0, unheard.join(', ') || [...heard].join(', '));
  const pairs: string[] = [];
  const lopsided: string[] = [];
  for (let i = 0; i < PENS.length; i++) for (let j = i + 1; j < PENS.length; j++) {
    const share = pct(play('hostel', 'hostel', PENS[i].id, PENS[j].id, N), N);
    pairs.push(`${PENS[i].id}/${PENS[j].id} ${share}`);
    if (share < 25 || share > 75) lopsided.push(pairs.at(-1)!);
  }
  check('no pen beats another by itself: hand against hand, every pairing stays open', lopsided.length === 0, (lopsided.length ? lopsided : pairs).join(', '));

  // Solo through the same door as the scene: the bot plays by itself, the rematch starts clean
  const game = new PenGame({ mode: 'solo', tier: 'legend', pen: 'gel' });
  const first = game.match;
  const me = seeded(3);
  for (let t = 0; t < 600 && game.match.phase !== 'over'; t += 1 / 60) {
    if (game.match.canAim) game.match.flick(new BotMind(game.match.pens, 0, tierById('fresher'), me).think(999)!);
    game.match.step(1 / 60);
  }
  const ended = first.phase === 'over' && !first.flick({ grip: 0, dx: 1, dz: 0, power: 1 });
  game.booked = true;
  game.rematch();
  const refusesNaN = (() => {
    while (!game.match.canAim) game.match.step(0.1);
    return !game.match.flick({ grip: NaN, dx: 1, dz: 0, power: 1 }) && game.match.canAim;
  })();
  check('a rematch starts from nothing, and flicks count only on your turn', ended && game.match !== first && !game.booked && game.match.score.join() === '0,0' && game.view.get().result === null && refusesNaN && CLUTCH_ROOM < PENS[0].half);

  // ---- The slingshot
  const body = newBody(penById('ballpoint'), 0, 0, 0);
  const plane = [0.003, 0, 0, 0.004] as const;
  const weak: string[] = [];
  for (const [w, h] of [[360, 640], [412, 915], [800, 360], [1920, 1080]]) for (let a = 0; a < 24; a++) {
    // A pen anywhere on the bench, pulled towards any side of the screen
    for (const [sx, sy] of [[0.12, 0.6], [0.5, 0.65], [0.88, (1 - SAFE.bottom) / 2]]) {
      const start = { x: w * sx, y: h * sy };
      const u = [Math.cos((a / 24) * Math.PI * 2), Math.sin((a / 24) * Math.PI * 2)];
      let best = 0;
      for (let px = 0; px < 400; px += 4) {
        const now = { x: start.x + u[0] * px, y: start.y + u[1] * px };
        if (now.x < 1 || now.y < 1 || now.x > w - 1 || now.y > h - 1) break;
        best = Math.max(best, pullBack(0, start, now, plane, { width: w, height: h }).power);
      }
      if (best < 0.999) weak.push(`${w}x${h} at ${a * 15} degrees: ${best.toFixed(2)}`);
    }
  }
  check('full power is within reach before the finger leaves the screen', weak.length === 0, weak.length ? `${weak.length}, ${weak.slice(0, 3).join('; ')}` : '4 screens, 24 directions');
  const screen = { width: 412, height: 915 };
  const pull = pullBack(0.5, { x: 200, y: 500 }, { x: 200, y: 600 }, plane, screen);
  const tiny = pullBack(0, { x: 200, y: 500 }, { x: 200, y: 500 + CANCEL_PX - 4 }, plane, screen);
  const swayed = aimed(pull, MAX_SWAY);
  check('the pen goes opposite to the pull, the middle snaps, and a short pull is taken back', pull.dz === -1 && pull.power > 0.4 && tiny.px < CANCEL_PX && gripAt(body, 0.02, 0.01).grip === 0 && gripAt(body, 1, 0).grip > 0.9 && gripAt(body, -1, 0).grip < -0.9 && Math.abs(Math.hypot(swayed.dx, swayed.dz) - 1) < 1e-9 && pullBack(0, { x: NaN, y: 0 }, { x: 1, y: 1 }, plane, screen).power === 0);
  check('a bot thinks on copies and leaves the bench alone', (() => {
    const pens = pair('gel', 'marker');
    const before = JSON.stringify(pens.map((p) => [p.x, p.z, p.a, p.vx]));
    tryFlick(pens, 0, { grip: 0.4, power: 1, ...east });
    return JSON.stringify(pens.map((p) => [p.x, p.z, p.a, p.vx])) === before;
  })());

  // ---- Freshness, shared by all games
  const today = '2026-12-11';
  const noon = Date.UTC(2026, 11, 11, 6, 30);
  let tired = emptyProgress();
  let matches = 0;
  while (steadiness({ freshness: freshnessAt(tired.energy, today, noon), steady: false }) === 1 && matches < 50) {
    for (let round = 0; round < 3; round++) tired = tirePlayer(tired, today, noon, 4).next;
    matches++;
  }
  for (let i = 0; i < 100; i++) tired = tirePlayer(tired, today, noon, 4).next;
  const empty = freshnessAt(tired.energy, today, noon);
  const later = freshnessAt(tired.energy, today, noon + 20 * 60_000);
  const tomorrow = freshnessAt(tired.energy, '2026-12-12', noon + 86_400_000);
  const setBack = freshnessAt(tired.energy, today, noon - 3_600_000);
  check('matches tire slowly, rest and a new day restore', matches >= 3 && matches <= 6 && empty === 0 && later === 30 && tomorrow === FULL_FRESH && setBack === 0 && freshnessAt(emptyProgress().energy, today, noon) === FULL_FRESH, `aim begins to drift after ${matches} full matches, ${later} points back after 20 minutes`);
  let widest = 0;
  for (let t = 0; t < 60; t += 0.05) widest = Math.max(widest, Math.abs(aimSway(0, t)));
  check('a tired hand only wanders, and nobody is locked out', widest > MAX_SWAY * 0.8 && widest <= MAX_SWAY && THREE.MathUtils.radToDeg(MAX_SWAY) < 10 && aimSway(steadiness({ freshness: STEADY_FROM, steady: false }), 1.3) === 0 && steadiness({ freshness: NaN, steady: false }) === 1, `at most ${THREE.MathUtils.radToDeg(widest).toFixed(1)} degrees`);
  const juices = SNACKS.filter(isJuice);
  const poor = { ...tired, coins: 500 };
  const drinks = juices.map((j) => {
    const r = buySnack(poor, j.id, j.price, { day: today, now: noon, freshness: j.freshness! }).next;
    return { id: j.id, gained: freshnessAt(r.energy, today, noon), steady: perkEffect(eatSnack([], j)).steady, after: perkEffect(tickPerks(eatSnack([], j), j.seconds)).steady };
  });
  check('every juice restores freshness and steadies the hand for a while', juices.length === 3 && drinks.every((d, i) => d.gained === juices[i].freshness && d.steady && !d.after) && steadiness({ freshness: 0, steady: true }) === 1 && !perkEffect(plateOf('samosa')).steady && buySnack(poor, 'tea', 10).next.energy === poor.energy && changeFreshness(tired.energy, today, noon, NaN).level === 0, drinks.map((d) => `${d.id} +${d.gained}`).join(', '));

  // ---- Coins, experience, pens
  const report = (o: Partial<MatchReport> = {}): MatchReport => ({ mode: 'solo', tier: 'legend', won: true, score: [2, 1], edgeSaves: 0, ...o });
  let p = emptyProgress();
  const pay: number[] = [];
  for (let i = 0; i < PAID_WINS_PER_DAY + 1; i++) {
    const r = finishMatch(p, today, report());
    p = r.next;
    pay.push(r.payout.coins);
  }
  const lost = finishMatch(p, today, report({ won: false, score: [0, 2] }));
  const sweep = finishMatch(emptyProgress(), today, report({ score: [2, 0], edgeSaves: 9 }));
  const plain = finishMatch(emptyProgress(), today, report());
  const duo = finishMatch(p, today, report({ mode: 'duo' }));
  check('wins pay coins up to a daily limit, losses still teach', pay.slice(0, -1).every((c) => c === pay[0] && c > 0) && pay.at(-1) === 0 && lost.payout.xp > 0 && lost.payout.coins === 0 && lost.next.bench.streak === 0 && p.bench.streak === pay.length && lost.next.bench.bestStreak === pay.length && duo.payout.coins === 0 && duo.next.bench.wins === p.bench.wins && finishMatch(p, '2026-12-12', report()).payout.coins === pay[0] && finishMatch(p, '2026-12-10', report()).payout.coins === 0, `${pay.join(', ')} coins; ${lost.payout.xp} XP for a loss`);
  check('style earns a bonus, with a limit', sweep.payout.xp > plain.payout.xp && sweep.payout.bonus.map((b) => b.id).join() === 'sweep,edge' && plain.payout.bonus.map((b) => b.id).join() === 'comeback' && sweep.payout.bonus[1].xp <= 16, `${sweep.payout.xp} against ${plain.payout.xp} XP`);
  const start = emptyProgress();
  const locked = PENS.filter((x) => !ownsPen(start, x.id));
  const bought = takePen({ ...start, coins: 70 }, 'gel');
  const ranked = { ...start, bench: { ...start.bench, xp: BENCH_RANKS.at(-1)!.xp } };
  check('one pen is free, the others come by coins or by Bench Rank', PENS.length === 4 && locked.length === 3 && takePen(start, 'gel').next === start && bought.next.coins === 10 && penInHand(bought.next) === 'gel' && bought.events[0].type === 'pen' && takePen(bought.next, 'ballpoint').next.coins === 10 && takePen(ranked, 'marker').next.coins === 0 && penInHand(takePen(ranked, 'marker').next) === 'marker' && locked.every((x) => x.rank > 0 && x.rank < BENCH_RANKS.length) && BENCH_RANKS.every((r, i) => rankOf(r.xp) === i && (!i || r.xp > BENCH_RANKS[i - 1].xp)), `${BENCH_RANKS.length} ranks`);
  const kept = parseProgress(JSON.parse(JSON.stringify({ ...lost.next, energy: tired.energy })));
  const older = parseProgress({ version: 1, coins: 50, snacks: { tea: 1 } });
  const bent = parseProgress({ coins: 5, energy: { level: 900, at: -4, day: today }, bench: { xp: 'x', wins: -1, pens: ['laser', 'gel', 'gel'], pen: 'marker' } });
  check('saves from before the pen fight still load, and tampered ones are repaired', JSON.stringify(kept.bench) === JSON.stringify(lost.next.bench) && kept.energy.level === tired.energy.level && kept.activities[PEN_FIGHT_ID].wins === pay.length && older.coins === 50 && older.bench.pen === 'ballpoint' && freshnessAt(older.energy, today, noon) === FULL_FRESH && bent.bench.pens.join() === 'gel' && bent.bench.pen === 'ballpoint' && bent.bench.xp === 0 && bent.energy.level === FULL_FRESH);

  // ---- The plugin and the copy
  const plugin = getActivity(PEN_FIGHT_ID)!;
  check('the board features the pen fight, with a lobby and the whole screen', listActivities()[0] === plugin && plugin.lobby === 'pens' && plugin.immersive === true && !!plugin.Overlay && listActivities().some((a) => a.id === 'tea-run' && a.status === 'open'));
  const copyFaults: string[] = [];
  for (const [voiceName, c] of Object.entries(COPY)) {
    if (c.hud.jump !== 'Jump') copyFaults.push(`${voiceName}: the jump button says ${c.hud.jump}`);
    if (c.hud.kick !== 'Kick') copyFaults.push(`${voiceName}: the kick button says ${c.hud.kick}`);
    for (const lines of [...Object.values(c.penFight.callouts), ...Object.values(c.penFight.cheer)]) if (!lines.length || lines.some((l) => !l.trim() || l.length > 90)) copyFaults.push(`${voiceName}: a shout is empty or too long`);
    if (Object.values(c.penFight.callouts).flat().some((l) => l.length > 32)) copyFaults.push(`${voiceName}: a shout does not fit a phone`);
  }
  for (const x of [...PENS.flatMap((y) => [y.name, y.feel]), ...BENCH_RANKS.map((y) => y.title), ...BOT_TIERS.flatMap((y) => [y.name, y.pitch])]) if (!x.general.trim() || !x.local.trim()) copyFaults.push(`${x.general} needs two voices`);
  // Words that once slipped in, or that read as something else in Pondicherry
  const MISHAPS = /\b(kudh|kudi|moonji|mooji|ottai|thanni|kallu|sooth|kunj|naaye|loosu|poda\b|mayir|koodhi|punda|sunni|oombu|otha\b|baadu|thevdi|sarakku|porukki|badava|kazhudha)\w*/i;
  const said: string[] = [];
  const listen = (v: unknown) => {
    if (typeof v === 'string' || typeof v === 'function') said.push(String(v));
    else if (Array.isArray(v)) v.forEach(listen);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'general') listen(x);
  };
  [COPY.local, ALL_SNACKS, TEA_RUN_ROUTES.map((r) => r.steps), LOST_ELEPHANT_ROUTES.map((r) => r.steps), PT_LAP_SPEC.steps, listActivities().map((a) => [a.title, a.pitch, a.startsAt]), PATTANI_LINES, ORU_KAL_LINES, HIDING_SPOTS, PENS, BENCH_RANKS, BOT_TIERS, backPageFile, conceptFile].forEach(listen);
  for (const s of said) if (MISHAPS.test(s)) copyFaults.push(`"${s.match(MISHAPS)![0]}" in: ${s.slice(0, 60)}`);
  check('the copy is safe for college, the jump button says Jump, and shouts fit a phone', copyFaults.length === 0 && said.length > 250, copyFaults.slice(0, 5).join('; ') || `${said.length} Tanglish texts`);
}
function plateOf(id: string) {
  return eatSnack([], SNACKS.find((s) => s.id === id)!);
}

// ================================================================ Live students and votes
console.log('\n== Live students and votes ==');
{
  const card = readCard({ name: '  <b>Divya</b>\n S  ', dept: 'AI&DS', colour: 'red;', style: 'robot' });
  check('a stranger\'s card and place are checked before they are kept', !/[<>\n]/.test(card.name) && card.name.length <= 16 && card.dept === 'AI&DS' && card.colour === '#2d6a9f' && card.style === 'neutral' && readPose([1, NaN, 2, 0, 0]) === null && readPose([1e9, 0, 0, 0, 0]) === null && readPose('x') === null && readPose([1, 0, 2, 0.5, 255])![4] === 255 && readPose([1, 0, 2, 0.5, 2 ** 24 + 255])![4] === 255 && readCard(null).name === 'Student');
  const c = new LiveCrowd();
  c.roster(Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, card })));
  const full = c.people.size;
  c.roster([{ id: 'p0', card }, { id: 'p1', card }]);
  const p = c.people.get('p0')!;
  c.place('p0', packPose(0, 0, 0, 0, false, false));
  let jump = 0;
  // nine messages a second from someone walking, drawn at 60 frames
  for (let f = 0; f < 240; f++) {
    if (f % 7 === 0) c.place('p0', packPose((f / 60) * PLAYER_MOTION.walk, 0, 0, Math.PI / 2, true, false));
    const x = p.x;
    c.step(1 / 60);
    jump = Math.max(jump, Math.abs(p.x - x));
  }
  const late = 4 * PLAYER_MOTION.walk - p.x;
  const walked = p.stride;
  for (let f = 0; f < 90; f++) c.step(1 / 60);
  const stood = p.stride;
  c.place('p0', packPose(60, 0, -60, 0, false, false));
  check('other students walk smoothly between messages, stop when they stop, and a teleport does not slide', full === MAX_LIVE && c.people.size === 2 && jump < 0.14 && late < 0.8 && walked > 0.5 && stood < 0.05 && p.x === 60 && p.hat === false && c.wave('p1') === null && c.wave('p0') === p, `${jump.toFixed(3)} a frame at most, ${late.toFixed(2)} behind`);
  const wave = Array.from({ length: 200 }, (_, i) => waveAmount(i / 60));
  check('a wave goes up, holds and comes down without a jump', waveAmount(-1) === 0 && Math.max(...wave) === 1 && waveAmount(WAVE.up + WAVE.hold + WAVE.down + 0.01) === 0 && wave.every((w, i) => !i || Math.abs(w - wave[i - 1]) < 0.15));

  // Selfie Mode travels in a place's bits: the phone up, the pose, the stick and the shutter presses; older clients see none of it
  {
    const snapRow = (pose: number, stick: boolean, shots: number) => packPose(5, 0, 5, 1, false, false, { pose, stick, shots });
    const trips = [0, 1, 2].flatMap((pose) => [false, true].flatMap((stick) => [0, 1, 2, 3, 4, 7].map((shots) => ({ pose, stick, shots, back: readSnap(readPose(snapRow(pose, stick, shots))![4]) }))));
    const roundTrip = trips.every((t) => t.back && t.back.pose === t.pose && t.back.stick === t.stick && t.back.shots === t.shots % 4);
    const plain = readSnap(packPose(5, 0, 5, 1, true, true)[4]) === null && (snapRow(2, true, 3)[4] & 7) === 0 && readSnap(snapRow(9, false, -1)[4])!.pose === 2 && readSnap(snapRow(9, false, -1)[4])!.shots === 3;
    const sc = new LiveCrowd();
    sc.roster([{ id: 's', card }]);
    const q = sc.people.get('s')!;
    sc.place('s', snapRow(2, false, 3)); // arrives with the phone up and three shots taken: no flash
    const quietArrival = q.snapOn && q.snapAgo > 1e8 && q.snapPose === 2;
    let rise = 0;
    while (q.snap < 1 && rise < 120) {
      sc.step(1 / 60);
      rise++;
    }
    sc.place('s', snapRow(2, false, 3));
    sc.step(1 / 60);
    const still = q.snapAgo > 1e8;
    sc.place('s', snapRow(2, false, 0)); // a press (3 round to 0)
    const flashed = q.snapAgo === 0;
    for (let f = 0; f < 60; f++) sc.step(1 / 60);
    const over = q.snapAgo > SNAP_FLASH;
    sc.place('s', packPose(5, 0, 5, 1, false, false));
    for (let f = 0; f < 30; f++) sc.step(1 / 60);
    const down = q.snap === 0 && !q.snapOn;
    sc.place('s', snapRow(0, true, 2)); // up again, the count moved on meanwhile: no flash for raising it
    const raisedQuiet = q.snapAgo > SNAP_FLASH;
    sc.place('s', [5, 0, 5, 1, 4 + 8]);
    const awayOff = !q.snapOn;
    check(
      'a selfie reaches the others: phone up, pose, stick and every shutter press, never a flash for arriving or raising the phone, and not for old clients',
      roundTrip && plain && quietArrival && Math.abs(rise / 60 - 0.45) < 0.04 && still && flashed && over && down && raisedQuiet && awayOff,
      `${trips.length} rows, the phone up in ${(rise / 60).toFixed(2)} s`
    );
    // their hero's phone arm: aimed as their own game aims it, the lens over the left hand at the opening pitch
    const faceY = PLAYER_REST_HEIGHT + SELFIE.head;
    const bad: string[] = [];
    for (const stick of [false, true]) {
      const lensYaw = 0.9;
      const facing = selfieFacing(lensYaw);
      const lens = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      selfieLens(lens, new THREE.Vector3(), new THREE.Vector3(0, faceY, 0), lensYaw, SELFIE.pitch.start, stick ? SELFIE.reach.stick : SELFIE.reach.arm, 16 / 9, quat);
      const toBody = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -facing);
      lens.applyQuaternion(toBody);
      quat.premultiply(toBody);
      const shoulder = heroShoulderP(new THREE.Vector3());
      const local = selfieArmTarget(new THREE.Vector3(), lens, quat, 16 / 9, shoulder, heroArmLength());
      // raised REMOTE_RAISE of the way to the lens: at chest to face height, above the shoulder, never by the hip
      const atLens = lens.clone().sub(shoulder).setLength(heroArmLength()).add(shoulder);
      const remote = remoteSelfieHand(new THREE.Vector3(), stick, faceY);
      if (local.clone().lerp(atLens, REMOTE_RAISE).distanceTo(remote) > 1e-6) bad.push(`${stick ? 'stick' : 'arm'} off by ${local.distanceTo(remote).toFixed(4)}`);
      if (!(remote.y > shoulder.y && remote.y >= local.y && remote.y < faceY + 0.15)) bad.push(`${stick ? 'stick' : 'arm'} hand at ${remote.y.toFixed(2)} (shoulder ${shoulder.y.toFixed(2)}, face ${faceY.toFixed(2)})`);
      const rig = createHeroRig();
      for (const pose of [0, 1, 2]) {
        poseHero(rig, { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 1.3, idle: 2, steady: false, selfie: 1, selfiePose: pose, selfiePitch: SELFIE.pitch.start, selfieHand: remote });
        const hand = heroHand(rig, new THREE.Vector3());
        if (!rig.bones.every((b) => Number.isFinite(b.quaternion.w)) || hand.distanceTo(remote) > 0.12 || hand.z < 0.1) bad.push(`${stick ? 'stick' : 'arm'} ${SELFIE_POSES[pose]}: hand ${hand.distanceTo(remote).toFixed(2)} from its aim`);
      }
      rig.dispose();
    }
    check('another player\'s selfie poses their hero as on their own screen, the phone a little higher: the arm up to the lens over the left hand, at chest to face height', bad.length === 0, bad.join('; ') || 'arm and stick, three poses');
    // a hop seen from another device: the height eases up and down, never over the top or under the ground, and lands promptly
    const hc = new LiveCrowd();
    hc.roster([{ id: 'h', card }]);
    const hp = hc.people.get('h')!;
    hc.place('h', packPose(0, 0, 0, 0, false, false));
    const v60 = jumpFor(60).vel;
    const arc = jumpArc(1 / 60, v60);
    let y = 0;
    let vel = v60;
    let overTop = 0;
    let under = 0;
    let landedAt = -1;
    let sentTop = 0;
    for (let f = 0; f < 120; f++) {
      const t = f / 60;
      if (t < arc.air) {
        vel -= JUMP.gravity * (vel < 0 ? JUMP.fall : 1) / 60;
        y = Math.max(0, y + vel / 60);
      } else y = 0;
      if (f % 7 === 0) {
        hc.place('h', packPose(0, y, 0, 0, false, false));
        sentTop = Math.max(sentTop, y);
      }
      hc.step(1 / 60);
      overTop = Math.max(overTop, hp.y - sentTop);
      under = Math.min(under, hp.y);
      if (t > arc.air && landedAt < 0 && hp.y < 0.01) landedAt = t - arc.air;
    }
    check('another player\'s hop eases up and lands, never floating over its top or sinking under the ground', overTop <= 1e-9 && under >= 0 && landedAt >= 0 && landedAt < 0.35 && EASE.height > EASE.ground, `down ${landedAt.toFixed(2)} s after they landed`);
  }

  pending.push((async () => {
  // ---- Campus chat and Campus Ops (docs/SUPABASE_PLAN.md): the note's shape, the server's word filter, the endpoints, the
  // hub's addressee-only relay, the vote card, and nothing of Supabase or the word list in the client bundle
  {
    // the shape: ordinary notes pass; links, handles, phone numbers, odd characters and long ones do not
    const fine = ['hi da, class la paappom!', 'Merry Christmas 🎄🎅', 'naalaikki 10 mani ku canteen?', "Come in. Me and Arun are here", 'Good luck for the viva 👍', 'Sky selfie from the sleigh ✨', 'ok ka', 'see you at 5', '❤️ nice dance!'];
    const refused: Array<[string, string]> = [
      ['', 'empty'], ['   ', 'empty'], ['a'.repeat(81), 'long'], ['check www.example.com', 'link'], ['go to abc.in now', 'link'], ['my site dot com', 'link'], ['bit.ly/abc', 'link'],
      ['https://x.y', 'link'], ['find me @agi_s', 'handle'], ['my insta is agi', 'handle'], ['insta id podu', 'handle'], ['dm me', 'handle'], ['whatsapp number kudu', 'handle'],
      ['call 98400 12345', 'phone'], ['9.8.4.0.0.1.2', 'phone'], ['<b>hi</b>', 'chars'], ['हाय', 'chars'], ['😈', 'chars'], ['hi\u202Ethere', 'chars'],
    ];
    const shapeFaults = [
      ...fine.filter((t) => !chatShape(t).ok).map((t) => `refused "${t}" (${(chatShape(t) as { why: string }).why})`),
      ...refused.filter(([t, why]) => { const r = chatShape(t); return r.ok || r.why !== why; }).map(([t, why]) => `"${t.slice(0, 20)}" should be ${why}, is ${JSON.stringify(chatShape(t))}`),
    ];
    check(`a chat message is at most ${CHAT.max} letters of Tanglish, digits, a little punctuation and the campus emoji; links, handles and phone numbers are refused`, shapeFaults.length === 0 && CHAT.max === 80 && !('quota' in CHAT), shapeFaults.slice(0, 4).join('; ') || `${fine.length} fine, ${refused.length} refused`);

    // the word filter (server only): disguised words caught, ordinary words and names never
    const abusive = ['fuck', 'f u c k', 'F.U.C.K', 'fu ck', 'fuuuuck you', 'fck off', 'sh1t', 'b1tch', 'a$$hole', 'asss', 'punda', 'p u n d a', 'pun da', 'th3vdiya', 'thevidiya payale', 'oombu', 'koothi', 'madarchod', 'chutiya', 'bsdk', 'n1gga', 'paraiyan', 'gundu', 'karuppi', 'kys', 'sunniya', 'otha', 'mayiru', 'porukki', 'kazhudhai'];
    const ordinary = ['as', 'pass the class assignment', 'Kshitij', 'Sunil', 'Komal', 'Bob', 'hello machan', 'assembly hall', 'cocktail party', 'Scunthorpe', 'shiitake', 'kutti story', 'kunju paiyan', 'paadu da', 'enna da panra', 'seri da', 'ok ka', 'therapist', 'grape juice', 'parai drum paraiyattam', 'Mukundan', 'Gandhi Road', 'analysis', 'Pallavi', 'Chandra', 'Harini', 'Sussex', 'this hit song', 'passionate', 'classic', 'Dickens novel', 'mass entry', 'Hemanth', 'Shital', 'title', 'night show', 'snigdha', 'bass guitar', 'Glass', 'cumin', 'Pushkar', 'Sukanya'];
    const missed = [...abusive, ...TRICKS].filter((t) => !chatBlocked(t));
    const wrongly = [...ordinary, ...ORDINARY].filter((t) => chatBlocked(t));
    check('the server\'s word filter catches disguised abuse (spaced, dotted, leetspeak, held letters) and never an ordinary word or name', missed.length === 0 && wrongly.length === 0 && CHAT_WORD_COUNT > 150 && chatTokens('f.u c-k').includes('fuck'),
      [...missed.map((t) => `missed "${t}"`), ...wrongly.map((t) => `blocked "${t}"`)].slice(0, 6).join('; ') || `${CHAT_WORD_COUNT} words and rules, ${abusive.length + TRICKS.length} caught, ${ordinary.length + ORDINARY.length} ordinary passed`);

    // the endpoints: our pages only, off without Supabase, the secret key as `apikey` (never a Bearer), never in a reply
    const SB = { SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_TESTKEY0000', CHAT_SALT: 'salt-for-verify' };
    const ours = { origin: 'https://mvit-world.pages.dev' };
    const req = (path: string, headers: Record<string, string>, body?: unknown) =>
      new Request(`https://mvit-world.pages.dev${path}`, body === undefined ? { headers } : { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    let answer: unknown = null;
    // the chat's tables, as PostgREST would answer (the same few questions chatPost.ts asks, and nothing else)
    type Row = Record<string, unknown>;
    const db = { on: true, devices: new Map<string, Row>(), days: new Map<string, Row>(), notes: [] as Row[], ids: 0 };
    const uuid = () => `5b1f7a52-3c1e-4d55-9a0b-${String(++db.ids).padStart(12, '0')}`;
    const table = (url: URL, method: string, body: Row): Response => {
      const q = url.searchParams;
      const eq = (k: string) => (q.get(k) ?? '').replace(/^eq\./, '');
      const give = (v: unknown) => new Response(JSON.stringify(v), { status: 200 });
      if (url.pathname.endsWith('/chat_devices')) {
        if (method === 'POST') {
          if (!db.devices.has(String(body.device))) db.devices.set(String(body.device), { blocked: false, last_at: null, last_body: null });
          return new Response(null, { status: 201 });
        }
        const d = db.devices.get(eq('device'));
        if (method !== 'PATCH') return give(d ? [d] : []);
        const before = /last_at\.lt\."([^"]+)"/.exec(q.get('or') ?? '')?.[1];
        if (!before || q.get('blocked') !== 'is.false' || !d || d.blocked || (d.last_at !== null && String(d.last_at) >= before)) return give([]);
        Object.assign(d, body);
        return give([{ device: 'x' }]);
      }
      if (url.pathname.endsWith('/chat_ip_days')) {
        if (method === 'POST') {
          db.days.set(String(body.ip_day), body);
          return new Response(null, { status: 201 });
        }
        const d = db.days.get(eq('ip_day'));
        return give(d ? [d] : []);
      }
      if (method === 'POST') {
        const row = { id: uuid(), hidden: false, created_at: new Date(clock).toISOString(), ...body };
        db.notes.push(row);
        return new Response(JSON.stringify([{ id: row.id }]), { status: 201 });
      }
      if (q.get('device')) return give(db.notes.filter((n) => n.device === eq('device')).reverse().slice(0, Number(q.get('limit'))));
      const mark = (q.get('dept') ?? '').replace(/^like\./, '').replace(/\*$/, '');
      const since = (q.get('created_at') ?? '').replace(/^gte\./, '');
      return give(db.notes.filter((n) => !n.hidden && String(n.dept).startsWith(mark) && String(n.created_at) >= since && !db.devices.get(String(n.device))?.blocked).reverse().slice(0, Number(q.get('limit'))));
    };
    let clock = Date.parse('2026-12-29T06:00:00Z');
    const now = () => clock;
    const sb = (async (url: string, init: RequestInit) => {
      const u = new URL(String(url));
      calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: String(init.body ?? '') });
      if (!u.pathname.includes('/rpc/')) return table(u, String(init.method), init.body ? (JSON.parse(String(init.body)) as Row) : {});
      return new Response(JSON.stringify(answer), { status: 200 });
    }) as unknown as typeof fetch;
    const jsonOf = async (r: Response | Promise<Response>) => { const x = await r; return { status: x.status, body: await x.json() as Record<string, unknown>, text: '' }; };
    const KEY = 'A'.repeat(32);
    const endpointFaults: string[] = [];
    forgetConfig();
    const cfgOff = await jsonOf(configReply(req('/api/config', ours), {}, sb));
    if (JSON.stringify(cfgOff.body) !== JSON.stringify(CONFIG_OFF)) endpointFaults.push('config is not off without env');
    answer = { chat: { enabled: true }, secret: 'x', notice: 'hi' }; // (both reads get it: 003 has not been run, so no seasons and no notice)
    const cfgOn = await jsonOf(configReply(req('/api/config', ours), SB, sb));
    if (JSON.stringify(cfgOn.body) !== '{"chat":{"enabled":true},"seasons":null,"notice":null}') endpointFaults.push(`config lets through ${JSON.stringify(cfgOn.body)}`);
    if (readConfig({ chat: { enabled: 'true' } }).chat.enabled) endpointFaults.push('config takes a string for true');
    forgetConfig();
    for (const h of [{ origin: 'https://evil.example' }, { referer: 'https://mvit-world.pages.dev.evil.example/' }, {}]) {
      if ((await configReply(req('/api/config', h), SB, sb)).status !== 403) endpointFaults.push('config answers a foreign page');
      if ((await sendReply(req('/api/chat/send', h, { key: KEY, text: 'hi' }), SB, sb)).status !== 403) endpointFaults.push('send answers a foreign page');
      if ((await msgReply(req('/api/chat/msg?id=00000000-0000-4000-8000-000000000000', h), SB, sb)).status !== 403) endpointFaults.push('msg answers a foreign page');
      if ((await reportReply(req('/api/chat/report', h, { key: KEY, id: '00000000-0000-4000-8000-000000000000' }), SB, sb)).status !== 403) endpointFaults.push('report answers a foreign page');
    }
    calls.length = 0;
    forgetRoom();
    const noEnv = await jsonOf(sendReply(req('/api/chat/send', ours, { key: KEY, text: 'hi' }), {}, sb));
    const noSalt = await jsonOf(sendReply(req('/api/chat/send', ours, { key: KEY, text: 'hi' }), { ...SB, CHAT_SALT: '' }, sb));
    const rude = await jsonOf(sendReply(req('/api/chat/send', ours, { key: KEY, name: 'A', dept: 'CSE', text: 'p u n d a' }), SB, sb));
    const link = await jsonOf(sendReply(req('/api/chat/send', ours, { key: KEY, name: 'A', dept: 'CSE', text: 'www.x.com' }), SB, sb));
    const big = await sendReply(req('/api/chat/send', ours, JSON.stringify({ key: KEY, text: 'x'.repeat(2000) })), SB, sb);
    const badKey = await sendReply(req('/api/chat/send', ours, { key: 'short', text: 'hi' }), SB, sb);
    if (noEnv.body.why !== 'off' || noSalt.body.why !== 'off' || rude.body.why !== 'words' || link.body.why !== 'link' || big.status !== 400 || badKey.status !== 400 || calls.length) endpointFaults.push(`send refusals: ${noEnv.body.why} ${noSalt.body.why} ${rude.body.why} ${link.body.why} ${big.status} ${badKey.status}, ${calls.length} calls`);
    if (JSON.stringify(rude.body).includes('punda')) endpointFaults.push('a refusal echoes the word');
    const id = '5b1f7a52-3c1e-4d55-9a0b-2f1d3c4e5f60';
    answer = { chat: { enabled: true } };
    const sent = await jsonOf(sendReply(req('/api/chat/send', { ...ours, 'cf-connecting-ip': '203.0.113.9' }, { key: KEY, name: '<b>Agi</b>', dept: '#lCSE', text: 'hi da 🎄' }), SB, sb, now));
    const asApikey = calls.length > 0 && calls.every((c) => c.url.startsWith('https://abcdefgh.supabase.co/rest/v1/') && c.headers.apikey === SB.SUPABASE_SECRET_KEY && !Object.keys(c.headers).some((h) => h.toLowerCase() === 'authorization'));
    const row = db.notes[0] ?? {};
    const all = calls.map((c) => decodeURIComponent(c.url) + c.body).join('\n');
    const hashed = /^[0-9a-f]{64}$/.test(String(row.device)) && [...db.days.keys()].every((k) => /^[0-9a-f]{64}$/.test(k)) && db.days.size === 1 && !all.includes(KEY) && !all.includes('203.0.113.9') && row.name === 'bAgi/b' && row.dept === 'lCSE' && row.body === 'hi da 🎄';
    if (!(sent.body.ok === true && sent.body.id === row.id && asApikey && hashed)) endpointFaults.push(`send: ${JSON.stringify(sent.body)} apikey ${asApikey} hashed ${hashed}`);
    if (JSON.stringify(sent.body).includes('sb_secret')) endpointFaults.push('the key is in a reply');
    // no quota: a dozen notes a few seconds apart all go; quicker ones, the same words again and a blocked device do not
    const from = (text: string) => jsonOf(sendReply(req('/api/chat/send', ours, { key: KEY, name: 'A', dept: 'CSE', text }), SB, sb, now));
    const tooFast = await from('one more');
    clock += 3100;
    const sameAgain = await from('Hi da 🎄');
    let many = 0;
    for (let i = 0; i < 12; i++) {
      clock += 3100;
      if ((await from(`note ${i}`)).body.ok === true) many++;
    }
    clock += 3100;
    // a word sent a piece at a time
    const bits: unknown[] = [];
    for (const bit of ['pu', 'n', 'da']) {
      bits.push((await from(bit)).body.why ?? 'ok');
      clock += 3100;
    }
    if (bits.join() !== 'ok,ok,words') endpointFaults.push(`a word in pieces: ${bits.join()}`);
    const device = db.devices.get(String(row.device))!;
    device.blocked = true;
    const shut = await from('let me in');
    device.blocked = false;
    if (tooFast.body.why !== 'fast' || sameAgain.body.why !== 'same' || many !== 12 || shut.body.why !== 'blocked') endpointFaults.push(`pace ${tooFast.body.why}, same ${sameAgain.body.why}, ${many} of 12, blocked ${shut.body.why}`);
    forgetRoom();
    answer = { chat: { enabled: false } };
    const paused = await from('is it on');
    if (paused.body.why !== 'off') endpointFaults.push(`a paused chat says ${paused.body.why}`);
    forgetRoom();
    const down = await jsonOf(sendReply(req('/api/chat/send', ours, { key: KEY, name: 'A', dept: 'CSE', text: 'hello' }), SB, (async () => { throw new Error('https://abcdefgh.supabase.co sb_secret_TESTKEY0000'); }) as typeof fetch));
    if (down.body.why !== 'off' || JSON.stringify(down.body).includes('sb_secret')) endpointFaults.push('Supabase down is not off');
    forgetRoom();
    answer = { name: 'Agi', dept: 'CSE', body: 'hi da' };
    const read = await jsonOf(msgReply(req(`/api/chat/msg?id=${id}`, ours), SB, sb));
    const notId = await msgReply(req('/api/chat/msg?id=../../etc', ours), SB, sb);
    answer = null;
    const gone = await msgReply(req(`/api/chat/msg?id=${id}`, ours), SB, sb);
    answer = { ok: true };
    const rep = await jsonOf(reportReply(req('/api/chat/report', ours, { key: KEY, id, reason: 'abuse' }), SB, sb));
    if (read.body.body !== 'hi da' || notId.status !== 400 || gone.status !== 404 || rep.body.ok !== true) endpointFaults.push(`msg/report: ${JSON.stringify(read.body)} ${notId.status} ${gone.status} ${JSON.stringify(rep.body)}`);
    if (restRoot({ SUPABASE_URL: 'https://evil.example', SUPABASE_SECRET_KEY: 'k' }) !== null || (await rpc({ SUPABASE_URL: 'https://a.supabase.co', SUPABASE_SECRET_KEY: 'k' }, 'drop table x', {}, sb)) !== null) endpointFaults.push('rpc goes somewhere it should not');
    if (cleanName('fuck') !== 'Student' || cleanName('Agi') !== 'Agi') endpointFaults.push('names are not cleaned');
    check('the chat endpoints answer only our pages, are off without Supabase or the salt, send the secret key as apikey (never a Bearer) and never echo it, hash the device and the IP, and refuse before calling out; no quota: a dozen notes in a row go, 3 s apart, never the same twice, none from a blocked device or while paused', endpointFaults.length === 0, endpointFaults.slice(0, 4).join('; '));

    // the room's open chat: everybody reads it, a private note never shows in it, Preview's lines never on the live site, a reported or old line goes
    {
      const faults: string[] = [];
      answer = { chat: { enabled: true } };
      forgetRoom();
      db.notes.length = 0;
      const host = 'https://feat-highway.mvit-world.pages.dev';
      const room = (base: string, key: string | null, text = '') => {
        clock += CHAT_ROOM.keepMs + 100;
        const r = key === null ? new Request(`${base}/api/chat/room`, { headers: { origin: base } }) : new Request(`${base}/api/chat/room`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ key, name: 'Divya', dept: 'CSE', text }) });
        return jsonOf(chatRoomReply(r, SB, sb, now));
      };
      const live = 'https://mvit-world.pages.dev';
      const bodies = (r: { body: Record<string, unknown> }) => ((r.body.lines ?? []) as Array<{ body: string }>).map((l) => l.body).join('|');
      const a = await room(live, 'B'.repeat(32), 'hello all');
      await room(live, 'C'.repeat(32), 'canteen polaama');
      await room(host, 'D'.repeat(32), 'only on preview');
      clock += 3100;
      await from('a private one');
      const [onLive, onPreview] = [await room(live, null), await room(host, null)];
      if (bodies(onLive) !== 'hello all|canteen polaama') faults.push(`live reads ${bodies(onLive)}`);
      if (bodies(onPreview) !== 'only on preview') faults.push(`preview reads ${bodies(onPreview)}`);
      const lines = onLive.body.lines as Array<Record<string, unknown>>;
      if (lines[0]?.who !== (a.body.line as Record<string, unknown>)?.who || lines[0]?.who === lines[1]?.who || Object.keys(lines[0] ?? {}).sort().join() !== 'ago,body,dept,id,name,who' || lines[0].dept !== 'CSE' || JSON.stringify(lines).match(/[0-9a-f]{40}/)) faults.push(`a line is ${JSON.stringify(lines[0])}`);
      for (const [text, why] of [['punda', 'words'], ['www.x.com', 'link'], ['call 98400 12345', 'phone']]) {
        const r = await room(live, 'E'.repeat(32), text);
        if (r.body.why !== why) faults.push(`"${why}" said ${r.body.why}`);
      }
      db.notes[0].hidden = true;
      if (bodies(await room(live, null)) !== 'canteen polaama') faults.push('a reported line is still handed out');
      clock += CHAT_ROOM.hours * 3600e3;
      if (bodies(await room(live, null)) !== '') faults.push('old lines never go');
      if ((await chatRoomReply(new Request(`${live}/api/chat/room`, { headers: { origin: 'https://evil.example' } }), SB, sb, now)).status !== 403) faults.push('answers a foreign page');
      forgetRoom();
      answer = { chat: { enabled: false } };
      if ((await room(live, null)).body.ok !== false || (await room(live, 'F'.repeat(32), 'hi')).body.why !== 'off') faults.push('open while the switch is off');
      check('the room\'s open chat: everybody reads the same lines, never a private note, Preview\'s stay on Preview; a reported or two-hour-old line goes; the same filter, switch and pages as the notes, and nothing that leads back to a device', faults.length === 0, faults.slice(0, 4).join('; '));
      forgetRoom();
    }

    // and on the device: what is news and what is not, muting, reporting, whose head a line hangs over, and how often it asks
    {
      const faults: string[] = [];
      const nid = (n: number) => `11111111-2222-4333-8444-${String(n).padStart(12, '0')}`;
      const line = (n: number, who: string, body: string, ago = 1, name = 'Divya') => ({ id: nid(n), who, name, dept: 'CSE', body, ago });
      const [g, hush] = [globalThis as unknown as { fetch: unknown }, roomLines];
      const [realFetch, cfg] = [g.fetch, chatConfig.get()];
      forgetRoomChat();
      takeRoom([line(1, 'aa', 'before you came', 300)]);
      if (roomUnread.get() || roomFresh.get() || roomLines.get().length !== 1) faults.push('what was said before counts as news');
      takeRoom([line(1, 'aa', 'before you came', 303), line(2, 'aa', 'hello'), line(3, 'bb', 'hey', 0, 'Arun'), { id: 'x', body: 'junk' }]);
      if (roomUnread.get() !== 2 || roomFresh.get()?.body !== 'hey' || hush.get().map((l) => l.body).join('|') !== 'before you came|hello|hey') faults.push(`${roomUnread.get()} unread, ${hush.get().length} lines`);
      if (saidOver({ name: 'Divya', dept: 'CSE' }) !== 'hello' || saidOver({ name: 'Divya', dept: 'ECE' }) !== '') faults.push('a line hangs over the wrong head');
      setRoomOpen(true);
      if (roomUnread.get() || roomFresh.get()) faults.push('an open sheet still counts');
      setRoomOpen(false);
      setRoomHushed('aa', true);
      takeRoom([line(2, 'aa', 'hello'), line(3, 'bb', 'hey', 5, 'Arun'), line(4, 'aa', 'muted')]);
      if (roomUnread.get() || !lineHushed(roomLines.get().find((l) => l.body === 'muted')!)) faults.push('a muted voice is heard');
      setRoomHushed('aa', false);
      g.fetch = async (url: string) => ({ ok: true, json: async () => (String(url).endsWith('/room') ? { ok: true, line: { id: nid(9), who: 'me', name: 'Agi', dept: 'CSE' } } : { ok: true }) });
      reportRoomLine(nid(3));
      takeRoom([line(3, 'bb', 'hey', 6, 'Arun'), line(4, 'aa', 'muted', 3)]);
      if (roomLines.get().some((l) => l.id === nid(3))) faults.push('a reported line comes back');
      chatConfig.set({ enabled: true, loaded: true });
      const said = await sayInRoom('hi all', { name: 'Agi', dept: 'CSE' });
      const bad = await sayInRoom('dm me', { name: 'Agi', dept: 'CSE' });
      if (!said.ok || bad.ok || saidByMe() !== 'hi all' || !roomLines.get().some((l) => l.mine && l.body === 'hi all')) faults.push('one\'s own line');
      takeRoom([line(4, 'aa', 'muted', 3), { ...line(9, 'me', 'hi all'), name: 'Agi' }]);
      if (roomLines.get().filter((l) => l.body === 'hi all').length !== 1 || roomUnread.get()) faults.push('one\'s own line comes back as news');
      g.fetch = realFetch;
      chatConfig.set(cfg);
      forgetRoomChat();
      const q = { on: true, hidden: false, asleep: false, open: false, others: 3, sinceLine: 1e9, failed: 0 };
      const [open, talk, quiet] = [askAgain({ ...q, open: true }), askAgain({ ...q, sinceLine: 5000 }), askAgain(q)];
      if (!open || !talk || !quiet || open > 4000 || !(open < talk && talk < quiet)) faults.push(`asks every ${open}, ${talk}, ${quiet}`);
      for (const never of [{ on: false }, { hidden: true }, { asleep: true }, { others: 0 }]) if (askAgain({ ...q, ...never }) !== null) faults.push(`asks with ${JSON.stringify(never)}`);
      if ((askAgain({ ...q, open: true, failed: 9 }) ?? 0) < 240_000) faults.push('hammers a server that is down');
      check('the open chat on a device: old lines are no news, new ones count and hang over the right head, a muted or reported one stays away, one\'s own shows once; it asks every few seconds while open or talking, slowly when quiet, never hidden, asleep, alone or switched off', faults.length === 0, faults.slice(0, 4).join('; '));
      // Cloudflare's free plan: 100,000 requests a day, of which the room may take 80,000 (ROOM_LIMITS)
      const anHour = (heads: number, reading: number): number => {
        const on = { ...q, others: heads - 1, sinceLine: 5000 };
        return 3600e3 * (reading / askAgain({ ...on, open: true })! + (heads - reading) / askAgain(on)!);
      };
      const busy = [10, 25, 60].map((n) => Math.round(anHour(n, Math.ceil(n / 5))));
      let [t, asks] = [0, 0];
      for (; t < 5 * 3600e3; asks++) t += askAgain({ ...q, others: 9, open: true, sinceLine: 5000, spent: asks })!;
      const braked = askAgain({ ...q, open: true, slow: 3 }) === 9000;
      check('the open chat keeps to its share of the day: however many are on campus, all of them together ask some once a second; a sheet left open for five hours costs under 2,000; the brake in app_config slows everybody', busy.every((n) => n < 4600) && asks < 2000 && braked, `${busy.join(', ')} an hour with 10, 25 and 60 on campus; ${asks} in five hours open`);
    }

    // the SQL: RLS on every table, the functions closed to the publishable key, chat off at first, 7-day retention
    const sql = readFileSync('supabase/001_chat.sql', 'utf8');
    const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
    const fns = [...sql.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1]);
    const sqlOk = tables.length === 6 && tables.every((t) => sql.includes(`alter table public.${t} enable row level security`)) && !/create policy/i.test(sql) && fns.length === 4 && fns.every((f) => new RegExp(`revoke execute on function public\\.${f}\\([^)]*\\) from public, anon, authenticated`).test(sql) && new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to service_role`).test(sql)) && (sql.match(/set search_path = ''/g) ?? []).length === fns.length && !/security definer/i.test(sql) && sql.includes(`'{"enabled": false}'`) && sql.includes("interval '7 days'") && sql.includes('v_dev.sent >= 5') && sql.includes('v_ip >= 40') && sql.includes('v_count >= 2');
    check('the SQL keeps every table behind RLS with no policies, every function for the service role only (security invoker, empty search_path), chat off at first, notes gone after 7 days', sqlOk, `${tables.length} tables, ${fns.length} functions`);

    // the vote card: additive, and counted in the game's upvote
    check('Full Campus Chat is a vote card of its own, known to the vote server, its votes counted in the game\'s upvote', VOTE_CARDS.includes(FULL_CHAT_CARD) && upvoteCount({ [FULL_CHAT_CARD]: ['abcdefghij'] }) === 1 && JSON.stringify({ cards: VOTE_CARDS }).length <= 1000, `${JSON.stringify({ cards: VOTE_CARDS }).length} bytes of KV metadata for a voter with every card`);

    // nothing of the server reaches the client: no import of src/server under src/core or src/ui, no supabase host or key or word list in dist/
    const clientFiles = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? clientFiles(`${dir}/${f}`) : /\.(ts|tsx)$/.test(f) ? [`${dir}/${f}`] : []));
    const leaks = [...clientFiles('src/core'), ...clientFiles('src/ui'), ...clientFiles('src/seasons'), 'src/App.tsx'].filter((f) => /from ['"][^'"]*server\//.test(readFileSync(f, 'utf8')) || /supabase\.co|sb_secret|sb_publishable|VITE_SUPABASE/.test(readFileSync(f, 'utf8')));
    const distJs = existsSync('dist/assets') ? readdirSync('dist/assets').filter((f) => f.endsWith('.js')).map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n') : '';
    const distLeaks = ['supabase.co', 'sb_secret', 'sb_publishable', 'SUPABASE_SECRET', 'thevidiya', 'madarchod', 'chakkiliyan'].filter((w) => distJs.includes(w));
    check('no client file imports the server or names Supabase, and the built bundle (dist/) holds no Supabase host, key or word list', leaks.length === 0 && distLeaks.length === 0 && distJs.length > 0, [...leaks, ...distLeaks].join(', ') || `${Math.round(distJs.length / 1024)} KB of client JS read`);

    // Preview-First: preview deploys (preview.mvit-world.pages.dev, <id>.mvit-world.pages.dev) call /api/config and /api/chat/* cleanly, foreign
    // pages still get 403; CHAT_PREVIEW_ON=1 (the Preview environment only) shows chat there and is never honoured on the main host
    const atHost = (host: string, path: string, origin: string, body?: unknown) =>
      new Request(`https://${host}${path}`, body === undefined ? { headers: { origin } } : { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const PV = 'preview.mvit-world.pages.dev';
    const previewFaults: string[] = [];
    answer = { chat: { enabled: false } };
    forgetConfig();
    const pvOn = await jsonOf(configReply(atHost(PV, '/api/config', `https://${PV}`), { ...SB, CHAT_PREVIEW_ON: '1' }, sb));
    forgetConfig();
    const mainOn = await jsonOf(configReply(atHost('mvit-world.pages.dev', '/api/config', 'https://mvit-world.pages.dev'), { ...SB, CHAT_PREVIEW_ON: '1' }, sb));
    forgetConfig();
    const pvRow = await jsonOf(configReply(atHost(PV, '/api/config', `https://${PV}`), SB, sb));
    forgetConfig();
    const pvDeploy = await configReply(atHost('e83cb7aa.mvit-world.pages.dev', '/api/config', 'https://e83cb7aa.mvit-world.pages.dev'), SB, sb);
    forgetConfig();
    const pvForeign = await configReply(atHost(PV, '/api/config', 'https://evil.example'), { ...SB, CHAT_PREVIEW_ON: '1' }, sb);
    forgetConfig();
    if (pvOn.status !== 200 || pvOn.body.chat === undefined || !(pvOn.body.chat as { enabled: boolean }).enabled) previewFaults.push(`preview switch: ${JSON.stringify(pvOn.body)}`);
    if ((mainOn.body.chat as { enabled: boolean }).enabled) previewFaults.push('the preview switch works on the main host');
    if ((pvRow.body.chat as { enabled: boolean }).enabled || pvRow.status !== 200) previewFaults.push('preview without the switch does not follow the row');
    if (pvDeploy.status !== 200 || pvForeign.status !== 403) previewFaults.push(`a deploy's own host ${pvDeploy.status}, a foreign page on preview ${pvForeign.status}`);
    answer = { ok: false, why: 'off', left: 5 };
    const pvSend = await jsonOf(sendReply(atHost(PV, '/api/chat/send', `https://${PV}`, { key: KEY, name: 'A', dept: 'CSE', text: 'hello' }), SB, sb));
    answer = { ok: true };
    const pvReport = await reportReply(atHost(PV, '/api/chat/report', `https://${PV}`, { key: KEY, id, reason: 'abuse' }), SB, sb);
    answer = { name: 'Agi', dept: 'CSE', body: 'hi da' };
    const pvMsg = await msgReply(atHost(PV, `/api/chat/msg?id=${id}`, `https://${PV}`), SB, sb);
    if (pvSend.status !== 200 || pvSend.body.why !== 'off' || pvReport.status !== 200 || pvMsg.status !== 200) previewFaults.push(`chat from preview: send ${pvSend.status} ${pvSend.body.why}, report ${pvReport.status}, msg ${pvMsg.status}`);
    check('preview deploys call /api/config and /api/chat/* without a 403 (foreign pages still 403); CHAT_PREVIEW_ON shows chat on Preview only, never on mvit-world.pages.dev, and sends still follow the row', previewFaults.length === 0, previewFaults.join('; '));

    // the game's own fetch is known by the browser's Sec-Fetch-Site too (same-origin, or none for a URL typed in a tab), even with no Referer;
    // another site (cross-site) or a bare request is still refused, and the refusal never reads as "chat off"
    const sfs = (host: string, site: string | null) => new Request(`https://${host}/api/config`, { headers: site ? { 'sec-fetch-site': site } : {} });
    answer = { chat: { enabled: true } };
    const sfsFaults: string[] = [];
    for (const [host, site, want] of [['mvit-world.pages.dev', 'same-origin', 200], ['mvit-world.pages.dev', 'none', 200], [PV, 'same-origin', 200], ['mvit-world.pages.dev', 'cross-site', 403], ['mvit-world.pages.dev', 'same-site', 403], ['mvit-world.pages.dev', null, 403], ['evil.example', 'same-origin', 403]] as const) {
      forgetConfig();
      const r = await configReply(sfs(host, site), SB, sb);
      const text = await r.text();
      if (r.status !== want) sfsFaults.push(`${host} ${site ?? 'no header'}: ${r.status}`);
      if (r.status === 403 && (text.includes('enabled') || r.headers.get('cache-control') !== 'no-store')) sfsFaults.push(`a refusal reads as the switch or is kept: ${text}`);
    }
    forgetConfig();
    check('the game\'s same-origin fetch reads the switch even without a Referer (Sec-Fetch-Site), a tab typed by hand does too; other sites and bare requests get a 403 that never says "off"', sfsFaults.length === 0, sfsFaults.slice(0, 3).join('; '));

    // the client asks again: a chat switched on after arrival reaches an open tab (at most once a minute, 15 s after a failure), and a failed
    // ask keeps the last good answer
    {
      const realFetch = globalThis.fetch;
      let asks = 0;
      let reply: 'on' | 'off' | 'fail' = 'off';
      (globalThis as any).fetch = (url: unknown, init?: unknown) => {
        if (String(url) !== '/api/config') return realFetch(url as RequestInfo, init as RequestInit);
        asks++;
        if (reply === 'fail') return Promise.reject(new Error('offline'));
        return Promise.resolve(new Response(JSON.stringify({ chat: { enabled: reply === 'on' } }), { status: 200 }));
      };
      const settle = async () => { for (let k = 0; k < 6; k++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 5)); };
      const seen: string[] = [];
      try {
        forgetChatConfigAsk();
        chatConfig.set({ enabled: false, loaded: false });
        const t0 = 1_000_000;
        loadChatConfig(t0); await settle(); seen.push(`${asks}:${chatConfig.get().enabled}`);
        reply = 'on';
        loadChatConfig(t0 + 30_000); await settle(); seen.push(`${asks}:${chatConfig.get().enabled}`);
        loadChatConfig(t0 + CONFIG_RECHECK_MS + 1); await settle(); seen.push(`${asks}:${chatConfig.get().enabled}`);
        reply = 'fail';
        loadChatConfig(t0 + 2 * CONFIG_RECHECK_MS + 2); await settle(); seen.push(`${asks}:${chatConfig.get().enabled}`);
        reply = 'off';
        loadChatConfig(t0 + 2 * CONFIG_RECHECK_MS + 20_000); await settle(); seen.push(`${asks}:${chatConfig.get().enabled}`);
      } finally {
        (globalThis as any).fetch = realFetch;
        forgetChatConfigAsk();
        chatConfig.set({ enabled: false, loaded: false });
      }
      check('an open tab learns the chat switch changed without a reload: asked again after a minute, sooner after a failure, and a failed ask keeps the last answer', seen.join(' ') === '1:false 1:false 2:true 3:true 4:false', seen.join(' '));
    }

    // the message sheet opens and closes cleanly (the Cancel blank screen of Dec 2026: an effect returned Chrome's scrollIntoView Promise,
    // React called it as the cleanup on close and, with no boundary, unmounted the whole game). Played through: the real ChatSheet drawn, every
    // effect run (open), each must return nothing or a cleanup function; ✕ and Escape close it; every cleanup runs (close) with no throw and
    // no listener left behind
    {
      const g = globalThis as any;
      const hadWindow = 'window' in g;
      const oldWindow = g.window;
      const listeners = new Map<string, Set<(e: unknown) => void>>();
      g.window = {
        addEventListener: (t: string, f: (e: unknown) => void) => listeners.set(t, (listeners.get(t) ?? new Set()).add(f)),
        removeEventListener: (t: string, f: (e: unknown) => void) => listeners.get(t)?.delete(f),
      };
      const sheetFaults: string[] = [];
      const peer = 'verify-chat-peer';
      try {
        liveCrowd.roster([{ id: peer, card: readCard({ name: 'Divya', dept: 'CSE', chat: 1 }) }]);
        liveCrowd.place(peer, packPose(1, 0, 1, 0, false, false));
        const effectLog = (ReactStub as any).effectLog as Array<() => unknown>;
        effectLog.length = 0;
        let closes = 0;
        const tree: any = ChatSheet({ peer, me: { name: 'Agi', dept: 'CSE' }, onClose: () => closes++ });
        const opened = [...effectLog];
        const rets = opened.map((f) => f());
        rets.forEach((r, k) => {
          if (r !== undefined && typeof r !== 'function') sheetFaults.push(`effect ${k + 1} returns a ${r instanceof Promise ? 'Promise' : typeof r}, which React would call on close`);
        });
        const els: any[] = [];
        const walkEl = (n: any): void => {
          if (!n || typeof n !== 'object') return;
          if (Array.isArray(n)) return n.forEach(walkEl);
          els.push(n);
          if (n.type === ChatBackdrop) walkEl(ChatBackdrop(n.props));
          walkEl(n.props?.children);
        };
        walkEl(tree);
        const x = els.find((e) => e.type === 'button' && String(e.props.className).includes('person-close'));
        x?.props.onClick?.({ currentTarget: { blur() {} } });
        (listeners.get('keydown') ?? new Set()).forEach((f) => f({ key: 'Escape' }));
        // a tap outside the card, on the layer under it
        const backdrop = els.find((e) => e.type === 'div' && String(e.props.className).includes('chat-backdrop'));
        let stopped = 0;
        backdrop?.props.onPointerDown?.({ stopPropagation: () => stopped++ });
        backdrop?.props.onClick?.({ stopPropagation: () => stopped++ });
        rets.forEach((r) => typeof r === 'function' && (r as () => void)());
        const left = [...listeners.values()].reduce((n, set) => n + set.size, 0);
        if (!tree || !els.some((e) => e.type === 'section' && String(e.props.className).includes('chat-sheet'))) sheetFaults.push('the sheet did not draw');
        if (!x) sheetFaults.push('no ✕ button');
        if (!backdrop || stopped !== 2) sheetFaults.push('no tap-outside layer, or it lets the press through');
        if (closes !== 3) sheetFaults.push(`closed ${closes} times by ✕, Escape and a tap outside`);
        if (left) sheetFaults.push(`${left} listener(s) left after close`);
        if (opened.length < 2) sheetFaults.push(`${opened.length} effects seen`);
      } catch (e) {
        sheetFaults.push(`threw: ${(e as Error).message}`);
      } finally {
        if (hadWindow) g.window = oldWindow;
        else delete g.window;
        liveCrowd.roster([]);
      }
      // the same rule everywhere: an effect with an expression body may only hand back a real cleanup (these return an unsubscribe or a stop)
      const CLEANUPS = /use(?:Layout)?Effect\(\(\) => \(?[^,]*\b(?:onTaskSignal|startVoteSync|onShadowRefresh|playVoiceClip)\(/;
      const bare = clientFiles('src').flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, k) => (/use(?:Layout|Insertion)?Effect\(\(\) => (?!\{|\(\) =>)/.test(l) && !CLEANUPS.test(l) ? [`${f}:${k + 1}`] : [])));
      // the safety net: an overlay that throws is closed and logged, the campus stays; ready again once closed or on a new key
      const savedError = console.error;
      let logged = 0;
      console.error = () => void logged++;
      let boundaryOk = false;
      try {
        let shut = 0;
        const el = { type: 'section', props: {} };
        const b: any = new OverlayBoundary({ name: 'chat-sheet', onError: () => shut++, children: el });
        const drew = b.render() === el;
        b.state = { ...b.state, ...OverlayBoundary.getDerivedStateFromError() };
        b.componentDidCatch(new TypeError('destroy is not a function'));
        const hidden = b.render() === null && shut === 1 && logged === 1;
        const prev = b.props;
        b.props = { ...prev, children: false };
        b.componentDidUpdate(prev);
        const ready = b.state.failed === false;
        const grp: any = new OverlayBoundary({ name: 'window', children: [false, el, false] });
        grp.state = { failed: true };
        const pg = grp.props;
        grp.props = { ...pg, children: [false, false, false] };
        grp.componentDidUpdate(pg);
        const keyed: any = new OverlayBoundary({ name: 'profile', resetKey: 'npc-1', children: el });
        keyed.state = { failed: true };
        const pk = keyed.props;
        keyed.props = { ...pk, resetKey: null };
        keyed.componentDidUpdate(pk);
        boundaryOk = drew && hidden && ready && grp.state.failed === false && keyed.state.failed === false;
      } finally {
        console.error = savedError;
      }
      const app = readFileSync('src/App.tsx', 'utf8');
      const wrapped = /<OverlayBoundary name="chat-sheet" sheet="chat" onError=\{closeChat\}>\s*\{chatWith && [^\n]*<ChatSheet /.test(app) && /<OverlayBoundary name="live-card" sheet="live-card" onError=\{closeLive\}>\s*\{livePeer && /.test(app);
      check('the message sheet opens and closes (✕, Escape, a tap outside) without a throw or a stray effect return, inside an overlay boundary that keeps the campus if a sheet ever fails', sheetFaults.length === 0 && bare.length === 0 && boundaryOk && wrapped,
        [...sheetFaults, ...bare.map((b) => `expression effect at ${b}`), boundaryOk ? '' : 'the boundary does not recover', wrapped ? '' : 'the sheet is not wrapped'].filter(Boolean).slice(0, 4).join('; '));
    }

    // The Send soft-lock of Dec 2026 (Production, a phone): a note went out (200 OK), the card vanished and the thumb stick and the Jump slot
    // stayed hidden, with nothing left to tap. Sheet Focus was held by App from `chatWith` alone while the sheet could draw nothing (its peer
    // gone or away) without saying so, and the send called the phone's keyboard back up outside a tap, which pans the page. Played through
    // here: a real 200 OK send through the sheet's own submit, the new line drawn, the focus held only while the card shows and given back
    // on close; a peer who goes closes the sheet; a sheet that fails inside its boundary gives the focus back too
    {
      const g = globalThis as any;
      const hadWindow = 'window' in g;
      const oldWindow = g.window;
      const realFetch = g.fetch;
      const savedConfig = chatConfig.get();
      const savedThreads = chatThreads.get();
      g.window = { addEventListener() {}, removeEventListener() {} };
      const faults: string[] = [];
      const peer = 'verify-send-peer';
      const noteId = '11111111-2222-4333-8444-555555555555';
      const posts: string[] = [];
      try {
        chatConfig.set({ enabled: true, loaded: true });
        chatThreads.set({});
        g.fetch = async (url: string, init?: { method?: string; body?: string }) => {
          posts.push(`${init?.method ?? 'GET'} ${url}`);
          return { ok: true, status: 200, json: async () => ({ ok: true, id: noteId }) };
        };
        liveCrowd.roster([{ id: peer, card: readCard({ name: 'Divya', dept: 'CSE', chat: 1 }) }]);
        liveCrowd.place(peer, packPose(1, 0, 1, 0, false, false));
        const effectLog = (ReactStub as any).effectLog as Array<() => unknown>;
        const texts = (n: any): string[] => (!n || typeof n !== 'object' ? (typeof n === 'string' ? [n] : []) : Array.isArray(n) ? n.flatMap(texts) : texts(n.props?.children));
        let closes = 0;
        const props = { peer, me: { name: 'Agi', dept: 'CSE' }, onClose: () => closes++ };
        // open: the sheet draws and registers its focus, so the stick and the Jump slot step aside
        effectLog.length = 0;
        ChatSheet(props);
        const rets = [...effectLog].map((f) => f());
        const heldOpen = sheetFocus.get() === true && openSheets().includes('chat');
        // Send: the server answers 200 OK
        const ui = { cleared: 0, refused: [] as string[], refocused: 0 };
        const relayed: string[] = [];
        const sent = await submitNote(peer, 'hello da', props.me, {
          clear: () => ui.cleared++,
          refuse: (why) => ui.refused.push(why),
          refocus: () => ui.refocused++,
        }, (to, id) => relayed.push(`${to}:${id}`));
        if (sent !== true || ui.cleared !== 1 || ui.refocused !== 1 || ui.refused.length) faults.push(`send ${sent} cleared ${ui.cleared} refocused ${ui.refocused} refused ${ui.refused.join(',')}`);
        if (posts.join() !== 'POST /api/chat/send') faults.push(`asked ${posts.join() || 'nothing'}`);
        if (relayed.join() !== `${peer}:${noteId}`) faults.push('the id did not go to the addressee alone');
        // drawn again after the send, as the stores changing make React do: the new line is there, the card still shows, nothing throws
        effectLog.length = 0;
        let after: any = null;
        try {
          after = ChatSheet(props);
        } catch (e) {
          faults.push(`the sheet threw after a 200 OK send: ${(e as Error).message}`);
        }
        // the effects of this draw run too (the thread scrolls to the new line); their cleanups wait for the close, as React's do
        const later = [...effectLog].map((f) => f());
        if (!after || !texts(after).includes('hello da')) faults.push('the new line is not drawn');
        if (closes !== 0) faults.push(`a successful send closed the sheet ${closes} time(s)`);
        if (!sheetFocus.get()) faults.push('the focus let go while the sheet was still open');
        // close: every cleanup runs, and the stick and the Jump slot come back
        [...later, ...rets].forEach((r) => typeof r === 'function' && (r as () => void)());
        const freed = sheetFocus.get() === false && !openSheets().includes('chat');
        if (!heldOpen) faults.push('the open sheet did not hold the focus');
        if (!freed) faults.push(`after close the focus is ${sheetFocus.get()} (${openSheets().join(',')})`);
        // the peer goes (left, or into a match) while the sheet is open: it closes in App's state too and holds no focus
        liveCrowd.roster([]);
        effectLog.length = 0;
        const blank = ChatSheet(props);
        const goneRets = [...effectLog].map((f) => f());
        if (blank !== null) faults.push('a sheet without its peer still draws');
        if (closes !== 1) faults.push(`a gone peer closed the sheet ${closes} time(s)`);
        if (sheetFocus.get()) faults.push('a sheet without its peer holds the stick and the Jump slot away');
        goneRets.forEach((r) => typeof r === 'function' && (r as () => void)());
      } catch (e) {
        faults.push(`threw: ${(e as Error).message}`);
      } finally {
        g.fetch = realFetch;
        chatConfig.set(savedConfig);
        chatThreads.set(savedThreads);
        if (hadWindow) g.window = oldWindow;
        else delete g.window;
        liveCrowd.roster([]);
      }
      // a sheet that throws inside its boundary gives its focus back, whatever App does with onError
      const savedError = console.error;
      console.error = () => {};
      let caught = false;
      try {
        let shut = 0;
        setSheetOpen('chat', true);
        const b: any = new OverlayBoundary({ name: 'chat-sheet', sheet: 'chat', onError: () => shut++, children: { type: 'section', props: {} } });
        b.state = { ...b.state, ...OverlayBoundary.getDerivedStateFromError() };
        b.componentDidCatch(new TypeError('boom'));
        // an onError that throws itself never leaves the focus on either
        setSheetOpen('live-card', true);
        const c: any = new OverlayBoundary({ name: 'live-card', sheet: 'live-card', onError: () => { throw new Error('again'); }, children: null });
        c.componentDidCatch(new TypeError('boom'));
        caught = shut === 1 && sheetFocus.get() === false && openSheets().length === 0;
      } catch (e) {
        faults.push(`the boundary threw: ${(e as Error).message}`);
      } finally {
        console.error = savedError;
        setSheetOpen('chat', false);
        setSheetOpen('live-card', false);
      }
      if (!caught) faults.push('a failed sheet left the focus on');
      // the source: each sheet owns its focus (App no longer holds it from its own state), no send calls a keyboard back up with a scroll,
      // and the controls still hide on the focus alone
      const app = readFileSync('src/App.tsx', 'utf8');
      const sheetSrc = readFileSync('src/ui/chat/ChatSheet.tsx', 'utf8');
      const mcSrc = readFileSync('src/core/controller/MobileControls.tsx', 'utf8');
      if (/useSheetFocus\('(?:chat|live-card)'/.test(app)) faults.push('App still holds the chat or live-card focus itself');
      if (!/useSheetFocus\('live-card', !gone\)/.test(readFileSync('src/ui/LiveCard.tsx', 'utf8'))) faults.push('the live card does not own its focus');
      if (/\.focus\((?!\{ preventScroll: true \})/.test(sheetSrc)) faults.push('the sheet focuses its line without preventScroll');
      if (!/const visible = shown && !focused;/.test(mcSrc)) faults.push('the controls no longer follow the focus');
      check('a 200 OK chat Send keeps the card open with the new line drawn and no throw; closing it brings back the thumb stick and Jump; a peer who goes, or a sheet that fails, never leaves the controls hidden', faults.length === 0, faults.slice(0, 4).join('; '));
    }
  }
  // the hub passes a note's id to its addressee alone: never its text, never to anybody else, a UUID only, one per 2 s per guest
  {
    const w = new FakeWorld();
    const [a, b, c] = [w.device('Agi'), w.device('Divya'), w.device('Kavya')];
    a.enter();
    await w.run(3);
    b.enter();
    c.enter();
    await w.run(6);
    const hub = [a, b, c].find((d) => d.campus.where().hub)!;
    const [g1, g2] = [a, b, c].filter((d) => d !== hub);
    const idOf = (from: typeof a, name: string) => [...from.campus.crowd.people.values()].find((p) => p.card.name === name)!.id;
    const n1 = '11111111-2222-4333-8444-555555555555';
    const n2 = '66666666-7777-4888-9999-aaaaaaaaaaaa';
    for (const d of [a, b, c]) d.heard.length = 0;
    const name = (d: typeof a) => (d === a ? 'Agi' : d === b ? 'Divya' : 'Kavya');
    g1.campus.note(idOf(g1, name(g2)), n1);
    await w.run(0.5);
    const toGuest = g2.heard.join() === `note ${n1} ${name(g1)}` && hub.heard.length === 0 && g1.heard.length === 0;
    g1.campus.note(idOf(g1, name(g2)), n2); // too soon after the last
    await w.run(0.5);
    const paced = g2.heard.length === 1;
    await w.run(2);
    g1.campus.note(idOf(g1, name(hub)), n2);
    await w.run(0.5);
    const toHub = hub.heard.join() === `note ${n2} ${name(g1)}` && g2.heard.length === 1;
    await w.run(2);
    g1.campus.note(idOf(g1, name(g2)), 'not a uuid, a text <b>');
    hub.campus.note(idOf(hub, name(g1)), n1);
    await w.run(0.5);
    const hubToOne = g1.heard.join() === `note ${n1} ${name(hub)}` && g2.heard.length === 1;
    check('the hub relays a demo-chat note\'s id to its addressee alone (a guest, or itself), a UUID only, one per 2 s per guest; the text never travels', toGuest && paced && toHub && hubToOne && isNoteId(n1) && !isNoteId('x'),
      `to a guest ${toGuest}, paced ${paced}, to the hub ${toHub}, from the hub ${hubToOne} | ${g2.heard.join(' / ')}`);
  }
  // ---- Direct 1v1 duels (core/duel): ✏️ Pen Fight or ⚡ 1v1 League from a live player's card. The two ends played against each other on a
  // clock of their own: accept, decline, busy, the 15 s answer, cancel, the 18 s cooldown, a player who leaves, a hub hand-over (a new id),
  // mute; then the wire, the hub's relay, the bar under the strip and the buttons on the card
  {
    const clock = { t: 5_000_000 };
    const duelCard = (name: string, duel = true) => readCard({ name, dept: 'CSE', colour: '#123456', style: 'neutral', ...(duel ? { duel: 1 } : {}) });
    const end = (me: string, otherId: string, other: string, pen: PenId) => {
      const lc = new LiveCrowd();
      lc.roster([{ id: otherId, card: duelCard(other) }]);
      lc.place(otherId, packPose(1, 0, 1, 0, false, false));
      const side = { me, lc, busy: false, muted: false, out: [] as Array<{ to: string; d: DuelWire }>, d: null as unknown as Duels };
      side.d = createDuels({ now: () => clock.t, send: (to, d) => void side.out.push({ to, d }), people: () => lc.people.values(), busy: () => side.busy, muted: () => side.muted, pen: () => pen });
      return side;
    };
    const A = end('Agi', 'b1', 'Divya', 'gel');
    const B = end('Divya', 'a1', 'Agi', 'ballpoint');
    // the hub's part: what one end sends reaches the other as from the sender's id there, through the wire's reader, as JSON
    // (`idOn.B`: Agi's id on Divya's screen; `idOn.A`: Divya's on Agi's)
    const idOn = { A: 'b1', B: 'a1' };
    const flush = () => {
      for (let pass = 0; pass < 3; pass++)
        for (const [x, y, from] of [[A, B, () => idOn.B], [B, A, () => idOn.A]] as const)
          for (const m of x.out.splice(0)) {
            const d = readDuel(JSON.parse(JSON.stringify(m.d)));
            const p = y.lc.people.get(from());
            if (d && p) y.d.receive(p, d);
          }
    };
    const faults: string[] = [];
    const phase = (s: typeof A) => s.d.state.get().phase;
    const note = (s: typeof A) => {
      const st = s.d.state.get();
      return st.phase === 'idle' && st.note ? `${st.note.kind} ${st.note.name}` : '';
    };
    // accept: both go, the one who invited hosts, each learns the other's pen, the same room
    if (A.d.invite('b1', 'pen') !== null || phase(A) !== 'inviting') faults.push('the invite did not go out');
    flush();
    const asked = B.d.state.get();
    if (asked.phase !== 'invited' || asked.card.name !== 'Agi' || asked.game !== 'pen' || asked.rivalPen !== 'gel') faults.push(`invited: ${JSON.stringify(asked).slice(0, 80)}`);
    B.d.accept();
    flush();
    const [ga, gb] = [A.d.state.get(), B.d.state.get()];
    const went = ga.phase === 'go' && gb.phase === 'go' && ga.role === 'host' && gb.role === 'guest' && ga.room === gb.room && DUEL_TOKEN.test(ga.room) && ga.rivalPen === 'ballpoint' && gb.rivalPen === 'gel';
    if (!went) faults.push(`accept: ${ga.phase}/${gb.phase}`);
    A.d.done();
    B.d.done();
    // the cooldown: the same player cannot be asked again for 18 s, and the card says how long
    const divya = A.lc.people.get('b1')!;
    const cool = A.d.invite('b1', 'league') === 'cooldown' && A.d.cooldownLeft(divya) === DUEL.cooldownMs / 1000 && DUEL.cooldownMs >= 15000 && DUEL.cooldownMs <= 20000;
    clock.t += DUEL.cooldownMs - 1;
    const stillCool = A.d.block(divya) === 'cooldown' && A.d.cooldownLeft(divya) === 1;
    clock.t += 1;
    const free = A.d.block(divya) === null;
    if (!cool || !stillCool || !free) faults.push(`cooldown ${cool} ${stillCool} ${free}`);
    const next = () => (clock.t += DUEL.cooldownMs);
    // decline
    A.d.invite('b1', 'league');
    flush();
    B.d.decline();
    flush();
    if (note(A) !== 'declined Divya' || phase(B) !== 'idle') faults.push(`decline: ${note(A)} ${phase(B)}`);
    // busy: in a match or a window, answered without a tap
    next();
    B.busy = true;
    A.d.invite('b1', 'pen');
    flush();
    if (note(A) !== 'busy Divya' || phase(B) !== 'idle') faults.push(`busy: ${note(A)} ${phase(B)}`);
    B.busy = false;
    // the 15 s answer runs out on both screens, and neither waits for ever
    next();
    A.d.invite('b1', 'pen');
    flush();
    clock.t += DUEL.answerMs - 1;
    A.d.tick();
    B.d.tick();
    const waiting = phase(A) === 'inviting' && phase(B) === 'invited' && DUEL.answerMs === 15000;
    clock.t += 1;
    A.d.tick();
    B.d.tick();
    flush();
    if (!waiting || note(A) !== 'timeout Divya' || note(B) !== 'missed Agi') faults.push(`timeout: ${waiting} ${note(A)} / ${note(B)}`);
    // cancel
    next();
    A.d.invite('b1', 'league');
    flush();
    A.d.cancel();
    flush();
    if (phase(A) !== 'idle' || note(B) !== 'cancelled Agi') faults.push(`cancel: ${phase(A)} ${note(B)}`);
    // a hub hand-over mid-invite: Agi comes back on a new id with the same card; the invite holds and the yes goes to the new id
    next();
    A.d.invite('b1', 'pen');
    flush();
    B.lc.roster([{ id: 'a2', card: duelCard('Agi') }]);
    B.lc.place('a2', packPose(1, 0, 1, 0, false, false));
    idOn.B = 'a2';
    B.d.tick();
    const held = B.d.state.get();
    const heldOk = held.phase === 'invited' && held.peer === 'a2';
    B.d.accept();
    const toNew = B.out.at(-1)?.to === 'a2' && B.out.at(-1)?.d.k === 'accept';
    flush();
    if (!heldOk || !toNew || phase(A) !== 'go') faults.push(`hand-over: held ${heldOk} to the new id ${toNew} ${phase(A)}`);
    A.d.done();
    B.d.done();
    // a player who leaves mid-invite (the page closed, another channel): both screens let go, nothing stuck
    next();
    A.d.invite('b1', 'pen');
    flush();
    B.lc.roster([]);
    B.d.tick();
    A.lc.roster([]);
    A.d.tick();
    if (note(B) !== 'gone Agi' || note(A) !== 'gone Divya') faults.push(`gone: ${note(A)} / ${note(B)}`);
    A.lc.roster([{ id: 'b1', card: duelCard('Divya') }]);
    A.lc.place('b1', packPose(1, 0, 1, 0, false, false));
    B.lc.roster([{ id: 'a2', card: duelCard('Agi') }]);
    B.lc.place('a2', packPose(1, 0, 1, 0, false, false));
    // the other one goes into a match mid-invite (IN_MATCH): over on this screen too
    next();
    A.d.invite('b1', 'pen');
    flush();
    A.lc.place('b1', [1, 0, 1, 0, IN_MATCH] as PoseRow);
    A.d.tick();
    const matchBlock = A.lc.people.get('b1')!.inMatch && A.d.block(A.lc.people.get('b1')!) === 'match' && note(A) === 'gone Divya';
    flush();
    B.d.tick();
    if (!matchBlock || phase(B) !== 'idle') faults.push(`in a match: ${matchBlock} ${phase(B)}`);
    A.lc.place('b1', packPose(1, 0, 1, 0, false, false));
    // muted: turned down without a word on the muted side (no invite, no note)
    next();
    A.d.clearNote();
    B.d.clearNote();
    B.muted = true;
    A.d.invite('b1', 'pen');
    flush();
    if (note(A) !== 'declined Divya' || B.d.state.get().phase !== 'idle' || note(B) !== '') faults.push(`muted: ${note(A)} ${note(B)}`);
    B.muted = false;
    // an answer for another invite, or from somebody else, changes nothing; an older app (no duel on its card) cannot be asked
    next();
    A.d.invite('b1', 'pen');
    const st = A.d.state.get();
    A.d.receive(A.lc.people.get('b1')!, { k: 'accept', id: 'zzzzzzzzzz', g: 'pen', room: st.phase === 'inviting' ? st.room : '' });
    const stray = phase(A) === 'inviting';
    A.d.cancel();
    flush();
    const old = new LiveCrowd();
    old.roster([{ id: 'o1', card: duelCard('Old', false) }]);
    const oldBlock = A.d.block(old.people.get('o1')!) === 'old';
    if (!stray || !oldBlock) faults.push(`stray ${stray} old ${oldBlock}`);
    check('duel invites: accept sends both into the same room (the one who invited hosts); decline, busy, the 15 s answer, cancel, a player who leaves or goes into a match end it on both screens; the same player waits 18 s; a hub hand-over keeps it; mute turns it down silently',
      faults.length === 0, faults.slice(0, 4).join('; ') || 'accept, cooldown, decline, busy, timeout, cancel, hand-over, gone, in a match, muted, stray');

    // the wire: five fields, never text
    const ok = readDuel({ k: 'invite', id: 'abcde12345', g: 'pen', room: 'room123456', pen: 'gel', text: 'hello <b>', fromName: 'X' });
    const wireOk = !!ok && Object.keys(ok).sort().join() === 'g,id,k,pen,room' &&
      [{ k: 'hi', id: 'abcde12345', g: 'pen', room: 'room123456' }, { k: 'invite', id: 'ABCDE12345', g: 'pen', room: 'room123456' }, { k: 'invite', id: 'abcde1234', g: 'pen', room: 'room123456' },
        { k: 'invite', id: 'abcde12345', g: 'chess', room: 'room123456' }, { k: 'invite', id: 'abcde12345', g: 'pen', room: 'x' }, null, 'invite', 7].every((r) => readDuel(r) === null) &&
      readDuel({ k: 'decline', id: 'abcde12345', g: 'pen', room: 'room123456', pen: 'gel' })!.pen === undefined &&
      readDuel({ k: 'accept', id: 'abcde12345', g: 'pen', room: 'room123456', pen: 'lightsaber' })!.pen === undefined &&
      Array.from({ length: 50 }, () => duelToken()).every((t) => DUEL_TOKEN.test(t)) && new Set(Array.from({ length: 50 }, () => duelToken())).size === 50 &&
      duelSeed('room123456') === duelSeed('room123456') && duelSeed('room123456') !== duelSeed('room123457') && validDuelCode('room123456') && !validDuelCode('1234');
    check('a duel message is five checked fields (who sent it is the hub\'s word, never a typed name): no text gets through, a pen only with an invite or a yes, room codes are 10 random letters and digits that no 4-digit room can be', wireOk);

    // the bar under the strip: inviting, invited and a note, in both voices, and the buttons on the card
    const css = readFileSync('src/index.css', 'utf8');
    const barRule = css.slice(css.indexOf('.duel-bar {'), css.indexOf('}', css.indexOf('.duel-bar {')));
    const texts = (n: any): string[] => (!n || typeof n !== 'object' ? (typeof n === 'string' ? [n] : []) : Array.isArray(n) ? n.flatMap(texts) : texts(n.props?.children));
    const peerCard = duelCard('Divya');
    const shown = [COPY.general, COPY.local].every((c) => {
      const inviting = duelBarBody({ phase: 'inviting', id: 'abcde12345', game: 'pen', peer: 'b1', card: peerCard, room: 'room123456', until: 0 }, c.duel, 12) as any;
      const invited = duelBarBody({ phase: 'invited', id: 'abcde12345', game: 'league', peer: 'b1', card: peerCard, room: 'room123456', until: 0, rivalPen: null }, c.duel, 9) as any;
      const noted = duelBarBody({ phase: 'idle', note: { kind: 'declined', name: 'Divya', game: 'pen' } }, c.duel, 0);
      const idle = duelBarBody({ phase: 'idle', note: null }, c.duel, 0);
      const a = texts(inviting).join(' ');
      const b = texts(invited).join(' ');
      return a.includes(c.duel.waiting('Divya')) && a.includes(c.duel.cancel) && b.includes(c.duel.accept) && b.includes(c.duel.decline) && b.includes('9s') && b.includes(c.duel.game.league) &&
        String(inviting.props.className).includes('duel-bar') && !!noted && idle === null;
    });
    const placed = /top: var\(--strip-clear\);/.test(barRule) && /position: fixed;/.test(barRule) && !/inset: 0/.test(barRule) && /translate: -50% 0;/.test(barRule);
    const g = globalThis as any;
    const hadWindow = 'window' in g;
    const oldWindow = g.window;
    g.window = { addEventListener() {}, removeEventListener() {}, setTimeout: () => 0, clearTimeout() {} };
    let buttons = '';
    try {
      liveCrowd.roster([{ id: 'duel-peer', card: duelCard('Divya') }]);
      liveCrowd.place('duel-peer', packPose(1, 0, 1, 0, false, false));
      buttons = texts(DuelButtons({ id: 'duel-peer' })).join(' | ');
      liveDuels.state.set({ phase: 'idle', note: null });
    } finally {
      liveCrowd.roster([]);
      if (hadWindow) g.window = oldWindow;
      else delete g.window;
    }
    const cardSrc = readFileSync('src/ui/LiveCard.tsx', 'utf8');
    const always = cardSrc.includes('        <DuelButtons id={id} />') && !/card\.duel === 1[^\n]*<DuelButtons/.test(cardSrc) && !/muted && <DuelButtons/.test(cardSrc);
    check('the invite bar starts under the top strip (top: var(--strip-clear), never over ⛶ ⚙ or sound), shows Waiting for <Name>… with Cancel, or Accept and Decline with the seconds left, in both voices; every other live player\'s card has ✏️ Pen Fight and ⚡ 1v1 League, never hidden',
      shown && placed && buttons.startsWith(`${COPY.general.duel.ask.pen} | ${COPY.general.duel.ask.league}`) && always, `bar ${shown} placed ${placed} buttons "${buttons}" always ${always}`);
  }
  // ---- The Duel row, the live card and the windows on a phone on its side (the fix and popup pass)
  {
    const walk = (n: any): any[] => (!n || typeof n !== 'object' ? [] : Array.isArray(n) ? n.flatMap(walk) : [n, ...walk(n.props?.children)]);
    const textOf = (n: any): string => (typeof n === 'string' || typeof n === 'number' ? String(n) : !n || typeof n !== 'object' ? '' : Array.isArray(n) ? n.map(textOf).join('') : textOf(n.props?.children));
    const cls = (e: any) => String(e?.props?.className ?? '');
    const g = globalThis as any;
    const hadWindow = 'window' in g;
    const oldWindow = g.window;
    const restoreWindow = () => {
      if (hadWindow) g.window = oldWindow;
      else delete g.window;
    };
    const css = readFileSync('src/index.css', 'utf8');
    const rule = (sel: string) => {
      const at = css.indexOf(`${sel} {`);
      return at < 0 ? '' : css.slice(at, css.indexOf('}', at));
    };

    // 1. the Duel row: never hidden, off with a reason of a word or two in both voices; the state machine says which reason
    {
      const faults: string[] = [];
      const REASONS: DuelBlock[] = ['hub', 'old', 'away', 'match', 'muted', 'busy', 'pending', 'cooldown'];
      for (const [v, c] of [['general', COPY.general], ['local', COPY.local]] as const) {
        for (const why of REASONS) {
          const r = duelRowView(why, 12, c.duel);
          if (!r.off || !r.reason || r.reason.length > 20 || !r.title) faults.push(`${v} ${why}: ${JSON.stringify(r)}`);
        }
        if (duelRowView('cooldown', 12, c.duel).reason !== c.duel.secs(12)) faults.push(`${v}: the cooldown shows no seconds`);
        const on = duelRowView(null, 0, c.duel);
        if (on.off || on.reason !== null) faults.push(`${v}: a free row is off`);
      }
      if (COPY.general.duel.why.old !== 'Needs updated app' || COPY.general.duel.why.busy !== 'Busy') faults.push('the General words');
      let hubOk = false;
      let busy = false;
      let muted = false;
      const lc = new LiveCrowd();
      lc.roster([{ id: 'n1', card: readCard({ name: 'New', dept: 'CSE', duel: 1 }) }, { id: 'o1', card: readCard({ name: 'Old', dept: 'IT' }) }]);
      const d = createDuels({ now: () => 0, send: () => {}, people: () => lc.people.values(), busy: () => busy, muted: () => muted, pen: () => 'ballpoint', hubOk: () => hubOk });
      const nw = lc.people.get('n1')!;
      const od = lc.people.get('o1')!;
      const seq: Array<DuelBlock | null> = [d.block(nw)];
      hubOk = true;
      seq.push(d.block(od), d.block(nw));
      muted = true;
      seq.push(d.block(nw));
      muted = false;
      busy = true;
      seq.push(d.block(nw), d.block(nw, true));
      busy = false;
      if (seq.join() !== 'hub,old,,muted,busy,') faults.push(`reasons ${seq.join()}`);
      // on the live card: all three buttons (✏️ ⚡ 🎯) there and off, the reason under them (this campus has no hub: "Hub on older app"), and 👋 says Wave
      g.window = { addEventListener() {}, removeEventListener() {}, setTimeout: () => 0, clearTimeout() {} };
      let rowOk = false;
      let waveOk = false;
      let rowInCard = false;
      try {
        liveCrowd.roster([{ id: 'old-peer', card: readCard({ name: 'Explorer', dept: 'CSE' }) }]);
        liveCrowd.place('old-peer', packPose(1, 0, 1, 0, false, false));
        const els = walk(DuelButtons({ id: 'old-peer' }));
        const btns = els.filter((e) => e.type === 'button');
        rowOk = btns.length === 3 && btns.every((b) => b.props.disabled === true && !!b.props.title) && els.some((e) => cls(e).includes('live-duel-why') && textOf(e) === COPY.general.duel.why.hub);
        const card = walk((LiveCard as any)({ id: 'old-peer', onAct() {}, onGreet() {}, invited: null, onWave() {}, onClose() {}, onMessage() {}, onNotice() {} }));
        const wave = card.find((e) => cls(e).includes('live-wave'));
        waveOk = !!wave && textOf(wave).includes(COPY.general.person.wave) && COPY.local.person.wave.length > 0;
        rowInCard = card.some((e) => e.type === DuelButtons && e.props.id === 'old-peer');
      } finally {
        liveCrowd.roster([]);
        restoreWindow();
      }
      if (!rowOk) faults.push('the row on an older app is not three buttons off with its reason');
      if (!rowInCard) faults.push('the card has no Duel row for an older app');
      if (!waveOk) faults.push('👋 has no Wave label');
      check('the Duel row is on every other live player\'s card, never hidden: off with a word or two why (an older hub, "Needs updated app", Away, In a match, Muted, Busy, Invite out, the seconds left) in both voices; 👋 reads Wave',
        faults.length === 0, faults.slice(0, 4).join('; ') || `general: ${REASONS.map((r) => duelRowView(r, 18, COPY.general.duel).reason).join(', ')}`);
    }

    // 2. the live card hides nothing under it: a near-opaque surface, and the place's name and the chips step aside while it is open
    {
      const faults: string[] = [];
      const surf = /\.person-card,\s*\.chat-sheet \{\s*background: rgb\(20 24 30 \/ (0\.\d+)\);/.exec(css);
      if (!surf || Number(surf[1]) < 0.94) faults.push('the card surface is see-through');
      const hideAt = css.indexOf('body.sheet-live-card .hud-top-loc');
      const hide = hideAt < 0 ? '' : css.slice(hideAt, css.indexOf('}', hideAt));
      for (const id of PERSON_SHEETS) for (const part of ['hud-top-loc', 'hud-top-chips']) if (!hide.includes(`body.sheet-${id} .${part}`)) faults.push(`${id} leaves .${part} showing`);
      if (!/visibility: hidden;/.test(hide)) faults.push('the top-left is not hidden');
      if (PERSON_SHEETS.join() !== 'live-card,profile,chat' || sheetClasses(['live-card', 'map']).join() !== 'sheet-live-card,sheet-map') faults.push('the sheet classes');
      const hadDoc = 'document' in g;
      const oldDoc = g.document;
      const on = new Set<string>();
      g.document = { body: { classList: { toggle: (c: string, yes: boolean) => (yes ? on.add(c) : on.delete(c)), add: (c: string) => on.add(c), remove: (c: string) => on.delete(c) } } };
      try {
        setSheetOpen('live-card', true);
        const opened = on.has('sheet-live-card') && on.has('sheet-focus');
        setSheetOpen('live-card', false);
        if (!opened || on.has('sheet-live-card')) faults.push('the body class does not follow the card');
      } finally {
        if (hadDoc) g.document = oldDoc;
        else delete g.document;
      }
      const fit = /\.live-card \.live-greet,\s*\.live-card \.live-line \{\s*min-height: 34px;/.test(css);
      if (!fit) faults.push('the card is not compact on a phone on its side');
      check('the live card is near opaque (no name tag, place title or ID chip reads through), the place\'s name and the chips step aside while it, a student\'s card or the chat is open, and it fits a phone on its side',
        faults.length === 0, faults.slice(0, 4).join('; ') || `surface ${surf?.[1]}`);
    }

    // 3. footers never lie over the content: "Your progress", Pen Fight and the Squad Lobby are head, a scrolling body (min-height 0), foot
    {
      const faults: string[] = [];
      const sm = (SpawnModal as any)({ open: true, initialProfile: { name: 'Agi', dept: 'CSE', color: '#2d6a9f', style: 'boy' }, returning: true, progress: emptyProgress(), day: '2026-12-21', vitals: {}, idWorn: false, onToggleId() {}, onBuyWear() {}, onToggleWear() {}, onSpawn() {} });
      const all = walk(sm);
      const form = all.find((e) => e.type === 'form');
      const parts = ([] as any[]).concat(form?.props.children ?? []).filter(Boolean);
      if (parts.map((p) => cls(p).split(' ')[0]).join() !== 'spawn-head,spawn-body,spawn-foot') faults.push(`progress parts ${parts.map((p) => cls(p).split(' ')[0]).join()}`);
      if (!walk(parts[2]).some((e) => e.type === 'button' && e.props.type === 'submit') || walk(parts[1]).some((e) => e.type === 'button' && e.props.type === 'submit')) faults.push('the Back button is not on the foot alone');
      if (!walk(parts[0]).some((e) => e.type === 'button' && e.props.type === 'submit' && textOf(e).includes('✕'))) faults.push('no ✕ in the head');
      if (all.some((e) => /\bsticky\b/.test(cls(e)))) faults.push('a sticky button in the progress card');
      const cols = all.find((e) => cls(e) === 'spawn-cols');
      if (!cols || ([] as any[]).concat(cols.props.children).filter((c) => cls(c) === 'spawn-col').length !== 2) faults.push('no two columns');
      const body = rule('.spawn-body');
      if (!/flex: 1 1 auto;/.test(body) || !/min-height: 0;/.test(body) || !/overflow-y: auto;/.test(body)) faults.push('the progress body does not scroll in its own box');
      for (const sel of ['.spawn-head', '.spawn-foot']) if (!/flex: 0 0 auto;/.test(rule(sel))) faults.push(`${sel} can shrink`);
      if (!/\.spawn-cols \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);/.test(css)) faults.push('no landscape columns');
      // the Sheet on a phone on its side: a pinned footer is outside the scroll, a compact head is one row (the voice switch in it, no intro)
      g.window = { matchMedia: (q: string) => ({ matches: q.includes('max-height: 519px'), addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} };
      try {
        const tree = (pin: boolean) => (Sheet as any)({ title: 'PEN FIGHT', intro: 'INTRO', closeLabel: 'x', onClose() {}, footer: <div className="FOOT" />, compact: pin, pinFooter: pin, children: <p>body</p> });
        const inScroll = (t: any) => walk(t).filter((e) => e.type === ScrollArea).some((s) => walk(s.props.children).some((e) => cls(e) === 'FOOT'));
        const pinned = tree(true);
        if (inScroll(pinned) || !walk(pinned).some((e) => cls(e) === 'FOOT')) faults.push('a pinned footer scrolls with the body');
        const head = walk(pinned).find((e) => e.type === 'header');
        if (!walk(head).some((e) => e.type === VibeToggle) || walk(head).some((e) => cls(e) === 'tac-intro')) faults.push('the compact head is not one row');
        if (!inScroll(tree(false))) faults.push('the other windows lost their footer in the scroll');
        liveCrowd.roster([]);
        const lobby = (PenLobby as any)({ progress: emptyProgress(), day: '2026-12-21', vitals: {}, onPen() {}, onStart() {}, onChallenge() {}, onClose() {} });
        if (lobby?.type !== Sheet || lobby.props.compact !== true || lobby.props.pinFooter !== true) faults.push('Pen Fight is not compact with a pinned footer');
        const solo = textOf(lobby.props.children);
        if (!solo.includes(COPY.general.duel.challenge) || !solo.includes(COPY.general.duel.nobody)) faults.push('no "Challenge a live player" (alone)');
        liveCrowd.roster([{ id: 'pen-peer', card: readCard({ name: 'Divya', dept: 'IT', duel: 1 }) }]);
        liveCrowd.place('pen-peer', packPose(1, 0, 1, 0, false, false));
        const withOne = walk((PenLobby as any)({ progress: emptyProgress(), day: '2026-12-21', vitals: {}, onPen() {}, onStart() {}, onChallenge() {}, onClose() {} }).props.children);
        if (!withOne.some((e) => cls(e).includes('pen-live-row') && textOf(e).includes('Divya · IT'))) faults.push('a live player is not listed to challenge');
        if (walk(lobby.props.children).filter((e) => cls(e) === 'pen-lobby-side').length !== 2) faults.push('Pen Fight has no two columns');
      } finally {
        liveCrowd.roster([]);
        restoreWindow();
      }
      // the Squad Lobby: Start on a foot of its own, never sticky over the rows
      const lobbySrc = readFileSync('src/ui/league/LeagueLobby.tsx', 'utf8');
      if (/sticky/.test(rule('.squad-start')) || !/overflow: hidden;/.test(rule('.squad-panel'))) faults.push('the Squad Lobby Start can lie over its rows');
      if (!/min-height: 0;/.test(rule('.squad-body')) || !/overflow-y: auto;/.test(rule('.squad-body'))) faults.push('the Squad Lobby body does not scroll in its box');
      if (!(lobbySrc.indexOf('className="squad-body"') > 0 && lobbySrc.indexOf('className="squad-foot"') > lobbySrc.indexOf('className="squad-body"') && lobbySrc.indexOf('data-squad-start') > lobbySrc.indexOf('className="squad-foot"'))) faults.push('Start is not in the Squad Lobby foot');
      check('"Your progress", Pen Fight and the Squad Lobby are a head, a body that scrolls in its own box (min-height 0) and a foot under it: Back to campus and Start the match can never lie over the lists; two columns on a phone on its side; Pen Fight lists live players to challenge',
        faults.length === 0, faults.slice(0, 4).join('; ') || 'progress, Pen Fight, Squad Lobby');
    }

    // 4. a Preview never meets a Production hub: its own lane of channels, ?chan=live to join the live campus, ?chan=<name> a private one
    {
      const faults: string[] = [];
      const cases: Array<[string, string, string]> = [
        ['mvit-world.pages.dev', '', ''],
        ['feat-duels.mvit-world.pages.dev', '', 'pv'],
        ['2606ee09.mvit-world.pages.dev', '', 'pv'],
        ['localhost', '', 'pv'],
        ['192.168.1.4', '', 'pv'],
        ['feat-duels.mvit-world.pages.dev', '?chan=live', ''],
        ['mvit-world.pages.dev', '?chan=Duel1', 'duel1'],
        ['x.mvit-world.pages.dev', '?chan=%3Cb%3E', 'pv'],
        ['example.com', '', ''],
      ];
      for (const [h, q, want] of cases) if (campusLane(h, q) !== want) faults.push(`${h}${q} → "${campusLane(h, q)}"`);
      if (hubId(0) !== 'mvit-campus-v2-hub-0' || hubId(2, 'pv') !== 'mvit-campus-v2-pv-hub-2' || CAMPUS_LANE !== '') faults.push('hub ids');
      const w = new FakeWorld();
      const [a, b, c] = [w.device('Agi', 0, false, 'pv'), w.device('Divya', 0, false, 'pv'), w.device('Kavya')];
      a.enter();
      c.enter();
      await w.run(4);
      b.enter();
      await w.run(8);
      if (a.campus.crowd.people.size !== 1 || b.campus.crowd.people.size !== 1 || c.campus.crowd.people.size !== 0) faults.push(`met ${a.campus.crowd.people.size} ${b.campus.crowd.people.size} ${c.campus.crowd.people.size}`);
      const guest = [a, b].find((d) => !d.campus.where().hub);
      if (!guest || !guest.campus.hubDuels() || !c.campus.hubDuels()) faults.push('the hub does not say it passes duels on');
      check('a Preview deploy (and a test copy here) meets only Preview players on a lane of its own, so no Production hub on an older build strips the duel flag; ?chan=live joins the live campus, ?chan=<name> a private lane; the hub tells its guests it passes duels on',
        faults.length === 0, faults.slice(0, 4).join('; ') || `${hubId(0)} / ${hubId(0, 'pv')}`);
    }
  }
  // ---- A 1v1 Ground League duel when one of them leaves (host or guest, a bye, a dropped link): no bot takes the seat, the match stops,
  // "<Name> left the duel", back to campus after 6 s. A regular room still hands the seat to a bot
  {
    const faults: string[] = [];
    const setup: LeagueSetup = { seed: 7, teamSize: 1, target: 5, humans: [{ team: 'blue', slot: 0, name: 'Agi', peer: 'local' }, { team: 'orange', slot: 0, name: 'Divya', peer: 'g1' }], bots: false, nonce: 1 };
    const base = { ...squad.get(), phase: 'match' as const, mode: 'showdown' as const, code: 'room123456', net: 'open' as const, error: null, bots: false, setup, duel: true, left: null };
    const hostSide = { ...base, role: 'host' as const, self: 'local', members: [{ id: 'local', name: 'Agi', colour: '#123456', host: true, team: 'blue' as const, slot: 0 }, { id: 'g1', name: 'Divya', colour: '#654321', host: false, team: 'orange' as const, slot: 0 }] };
    const guestSetup: LeagueSetup = { ...setup, humans: [{ ...setup.humans[0], peer: 'host-peer' }, { ...setup.humans[1], peer: 'me-peer' }] };
    const guestSide = { ...base, role: 'guest' as const, self: 'me-peer', setup: guestSetup, members: [{ ...hostSide.members[0], id: 'host-peer' }, { ...hostSide.members[1], id: 'me-peer' }] };
    const botsAfter = (s: typeof hostSide, leaver: string, me: number) => {
      const r = afterLeave(s, leaver, 1000);
      const m = createMatch(matchWorld(false), { seed: 7, teamSize: 1, target: 5, humans: (r.next.setup ?? s.setup!).humans, bots: false, countdown: 0 });
      const drops = r.bot ? [{ peer: leaver }] : [];
      const made = applyDrops(m, r.next.setup ?? s.setup, me, drops, {});
      return { r, made, bots: m.athletes.filter((a) => a.bot).length, athletes: m.athletes.length };
    };
    // the guest leaves (bye or a dropped link): on the host, no bot, the match stops with Divya's name
    const g = botsAfter(hostSide, 'g1', 0);
    if (g.r.bot || g.made !== 0 || g.bots !== 0 || g.r.next.left?.name !== 'Divya' || g.r.next.left?.at !== 1000 || g.athletes !== 2) faults.push(`guest left: bot ${g.r.bot} made ${g.made} bots ${g.bots} left ${JSON.stringify(g.r.next.left)}`);
    // the host leaves: on the guest, no bot and no match run on alone (no ownSetup, still the host's setup), Agi's name
    const h = botsAfter(guestSide, 'host', 1);
    if (h.r.bot || h.made !== 0 || h.bots !== 0 || h.r.next.left?.name !== 'Agi' || h.r.next.setup !== guestSetup || h.r.next.net !== 'off' || h.r.next.error !== null) faults.push(`host left: bot ${h.r.bot} made ${h.made} bots ${h.bots} left ${JSON.stringify(h.r.next.left)}`);
    // a second word (the bye, then the link closing) keeps the first moment; somebody unknown changes nothing
    if (afterLeave(g.r.next, 'g1', 5000).next.left?.at !== 1000 || afterLeave(h.r.next, 'host', 5000).next.left?.at !== 1000 || afterLeave(hostSide, 'nobody', 1000).next !== hostSide) faults.push('a second leave moved the clock');
    // a regular room: the guest's seat still goes to a bot, a guest left by its host plays on against bots
    const reg = botsAfter({ ...hostSide, duel: false }, 'g1', 0);
    const regHost = afterLeave({ ...guestSide, duel: false }, 'host', 1000);
    if (!reg.r.bot || reg.made !== 1 || reg.r.next.left !== null || !regHost.bot || regHost.next.error !== 'hostLeft' || regHost.next.role !== 'solo') faults.push(`regular room: bot ${reg.r.bot} made ${reg.made} hostLeft ${regHost.next.error}`);
    // the way back: "Back to campus (6)" counting down, home at 6 s; App leaves after DUEL_LEFT_MS; the match stands still meanwhile
    const counts = [0, 1, 5999, 6000, 9000].map((t) => duelLeftIn({ at: 1000 }, 1000 + t)).join();
    if (DUEL_LEFT_MS !== 6000 || counts !== '6,6,1,0,0' || duelLeftIn(null, 0) !== 0) faults.push(`countdown ${counts}`);
    const app = readFileSync('src/App.tsx', 'utf8');
    const hud = readFileSync('src/ui/league/MatchHUD.tsx', 'utf8');
    const scene = readFileSync('src/core/league/MatchScene.tsx', 'utf8');
    const sq = readFileSync('src/core/league/squad.ts', 'utf8');
    if (!/league\.current\.leave\(\), Math\.max\(0, duelLeft\.at \+ DUEL_LEFT_MS - Date\.now\(\)\)/.test(app)) faults.push('App does not go back after 6 s');
    if (!hud.includes('copy.duel.left(left.name)') || !hud.includes('copy.duel.backIn(duelLeftIn(left, Date.now()))') || !hud.includes('{view.over && !left && (')) faults.push('no "left the duel" card');
    if (!scene.includes('const dt = paused || room.left ? 0 :') || !scene.includes('applyDrops(m, setup, meId, netDrops, remoteInputs)')) faults.push('the match does not stop');
    // DUEL_LEAVE: a bye goes out before the links close (leaving, leaving the room, the page going), and either end takes it as a leave
    if (!sq.includes('teardown(sayBye());\n  patch({ role: \'solo\', code: null, net: \'off\', members: [selfMember(true)], self: \'local\', phase: \'lobby\', setup: null, duel: false, left: null });'.replace(/\n/g, sq.includes('\r\n') ? '\r\n' : '\n')) ||
      (sq.match(/teardown\(sayBye\(\)\)/g) ?? []).length !== 2 || !sq.includes("addEventListener?.('pagehide', () => void sayBye())") || !sq.includes("if (msg.t === 'bye') {\n        gone();".replace(/\n/g, sq.includes('\r\n') ? '\r\n' : '\n')) || !sq.includes("else if (msg.t === 'bye') gone();"))
      faults.push('no bye before the link closes');
    for (const c of [COPY.general, COPY.local]) if (!c.duel.left('Divya').includes('Divya') || !c.duel.backIn(6).includes('6')) faults.push('copy');
    check('a 1v1 Ground League duel: the guest or the host leaving (a bye first, or the link dropping) never puts a bot in their seat or plays on alone; the match stops, "<Name> left the duel" (both voices), back to campus after 6 s; a regular room still fills the seat with a bot',
      faults.length === 0, faults.slice(0, 4).join('; ') || `countdown ${counts}`);
  }
  // the hub passes a duel message to its addressee alone, checked, one per 0.4 s per guest
  {
    const w = new FakeWorld();
    const [a, b, c] = [w.device('Agi'), w.device('Divya'), w.device('Kavya')];
    a.enter();
    await w.run(4);
    b.enter();
    c.enter();
    await w.run(8);
    const hub = [a, b, c].find((d) => d.campus.where().hub)!;
    const [g1, g2] = [a, b, c].filter((d) => d !== hub);
    const nameOf = (d: typeof a) => (d === a ? 'Agi' : d === b ? 'Divya' : 'Kavya');
    const idOf = (from: typeof a, name: string) => [...from.campus.crowd.people.values()].find((p) => p.card.name === name)!.id;
    for (const d of [a, b, c]) d.heard.length = 0;
    const inv: DuelWire = { k: 'invite', id: 'abcde12345', g: 'pen', room: 'room123456', pen: 'gel' };
    g1.campus.duel(idOf(g1, nameOf(g2)), inv);
    await w.run(0.3);
    const toGuest = g2.heard.join() === `duel invite abcde12345 ${nameOf(g1)}` && hub.heard.length === 0 && g1.heard.length === 0;
    g1.campus.duel(idOf(g1, nameOf(g2)), { ...inv, k: 'cancel' }); // too soon after the last
    await w.run(0.6);
    const paced = g2.heard.length === 1;
    g1.campus.duel(idOf(g1, nameOf(g2)), { ...inv, id: 'NOT A TOKEN' } as DuelWire);
    await w.run(0.6);
    const junk = g2.heard.length === 1;
    g2.campus.duel(idOf(g2, nameOf(hub)), { ...inv, k: 'accept' });
    await w.run(0.6);
    const toHub = hub.heard.join() === `duel accept abcde12345 ${nameOf(g2)}` && g1.heard.length === 0;
    hub.campus.duel(idOf(hub, nameOf(g1)), { ...inv, k: 'decline' });
    await w.run(0.6);
    const fromHub = g1.heard.join() === `duel decline abcde12345 ${nameOf(hub)}` && g2.heard.length === 1;
    check('the hub relays a duel message to its addressee alone (a guest, or itself), checked, one per 0.4 s per guest; the sender\'s name is the hub\'s roster, never sent', toGuest && paced && junk && toHub && fromHub,
      `to a guest ${toGuest}, paced ${paced}, junk dropped ${junk}, to the hub ${toHub}, from the hub ${fromHub}`);
  }
  // hub load: the beat eases from 110 ms (up to 6 guests) to 200 ms (15), and on a hand-over a laptop on the channel takes the hub before any phone
  {
    const beats = Array.from({ length: 21 }, (_, n) => tickFor(n));
    const beatOk = beats.slice(0, 7).every((b) => b === 110) && tickFor(15) === 200 && beats.every((b, i) => i === 0 || b >= beats[i - 1]) && Math.max(...beats) === 200 && tickFor(10) > 110 && tickFor(10) < 200;
    // a phone holds the hub; another phone and a laptop come in as guests (the laptop's card says desk); the hub's page goes away
    const w = new FakeWorld();
    const first = w.device('Phone1');
    first.enter();
    await w.run(4);
    const [phone, laptop] = [w.device('Phone2'), w.device('Laptop', 0, true)];
    phone.enter();
    laptop.enter();
    await w.run(8);
    const three = first.campus.where().hub && [first, phone, laptop].every((d) => d.campus.crowd.people.size === 2);
    const marked = [...phone.campus.crowd.people.values()].find((p) => p.card.name === 'Laptop')?.card.desk === 1 && [...laptop.campus.crowd.people.values()].every((p) => p.card.desk !== 1);
    first.campus.sleep();
    await w.run(10);
    const took = laptop.campus.where().hub && !phone.campus.where().hub && phone.sees() === 'Laptop · CSE';
    check('hub load: the hub\'s beat is 110 ms up to 6 guests and eases to 200 ms at 15; on a hand-over a laptop on the channel (desk on its card) takes the hub before any phone, while a channel of phones alone re-elects as fast as before',
      beatOk && three && marked && took && PHONE_LAG_MS[0] > 1500, `beats ${beats.join(',')} | three ${three} marked ${marked} laptop took over ${took} (${phone.sees()})`);
  }
  // an online Pen Fight: the same bench from the room code, the host's word on where pens settle, a flick that comes early waits its turn
  {
    const room = 'room123456';
    const mk = (side: 0 | 1) => new PenMatch({ mode: 'online', tier: 'fresher', pen: 'gel', rivalPen: 'ballpoint', side, names: ['Agi', 'Divya'], room, seed: duelSeed(room) });
    const [h, gst] = [mk(0), mk(1)];
    const sameBench = h.pens.every((p, i) => p.x === gst.pens[i].x && p.z === gst.pens[i].z && p.a === gst.pens[i].a && p.spec.id === gst.pens[i].spec.id) && h.pens[0].spec.id === 'gel' && h.pens[1].spec.id === 'ballpoint';
    const wire = (m: unknown) => readPenMsg(JSON.parse(JSON.stringify(m)));
    const r0 = seeded(11);
    const r1 = seeded(29);
    let t = 0;
    let settles = 0;
    let guestSettledAlone = false;
    let lastScore = '';
    for (; (h.phase !== 'over' || gst.phase !== 'over') && t < 900; t += 1 / 60) {
      for (const [me, other, r] of [[h, gst, r0], [gst, h, r1]] as const) {
        if (me.myTurn) {
          const n = me.flicks;
          const f = new BotMind(me.pens, me.turn, tierById('hostel'), r).think(999)!;
          if (me.flick(f)) {
            const msg = wire({ t: 'f', n, f });
            if (msg?.t === 'f') other.remoteFlick(msg.f, msg.n);
          }
        }
      }
      h.step(1 / 60);
      gst.step(1 / 60);
      for (const e of h.events.splice(0))
        if (e.type === 'settled') {
          settles++;
          const msg = wire({ t: 's', s: h.snapshot() });
          if (msg?.t === 's') gst.applySettle(msg.s);
        }
      for (const e of gst.events.splice(0)) if (e.type === 'settled') guestSettledAlone = true;
      const s = `${h.score}|${gst.score}`;
      if (s !== lastScore) lastScore = s;
    }
    const [rh, rg] = [h.report(), gst.report()];
    const played = h.phase === 'over' && gst.phase === 'over' && rh.score.join() === rg.score.join() && rh.won !== rg.won && rh.mode === 'duo' && rg.mode === 'duo' && settles > 0 && !guestSettledAlone;
    // a flick that arrives before this screen's banner is over: kept, and played the moment the turn comes up here
    const [h2, g2] = [mk(0), mk(1)];
    while (!h2.myTurn) h2.step(0.05);
    const f0 = new BotMind(h2.pens, 0, tierById('fresher'), seeded(5)).think(999)!;
    h2.flick(f0);
    g2.remoteFlick(f0, 0);
    const early = g2.phase === 'ready' && g2.flicks === 0;
    for (let i = 0; i < 200 && g2.flicks === 0; i++) g2.step(0.05);
    const queued = early && g2.flicks === 1 && !g2.myTurn && !g2.flick(f0);
    // never the other side's turn on this screen, and nothing but numbers in range crosses
    const msgsOk = wire({ t: 'f', n: 0, f: { grip: 0, dx: 1, dz: 0, power: 0.5 } }) !== null && [{ t: 'f', n: 0, f: { grip: 0, dx: 1, dz: 0, power: 9 } }, { t: 'f', n: -1, f: { grip: 0, dx: 1, dz: 0, power: 0.5 } }, { t: 'f', n: 0, f: { grip: 'x', dx: 1, dz: 0, power: 0.5 } }, { t: 'say', text: 'hi' }, { t: 's', s: { n: 0, pens: [] } }, null].every((m) => wire(m) === null);
    check('an online Pen Fight: both screens deal the same bench from the room code, flicks cross as numbers, the host says where the pens settled and the guest takes it, both end on the same score with one winner, no coins (booked as a two-player match)',
      sameBench && played && queued && msgsOk, `bench ${sameBench} played ${played} (${rh.score.join('-')} / ${rg.score.join('-')}, ${settles} settles, ${t.toFixed(0)} s) queued ${queued} msgs ${msgsOk}`);
  }
  // the link between the two screens (duel/duelLink.ts) on a made-up broker: the guest knocks until the host is there, a third is turned
  // away, a bye closes both ends, and a link that never opens closes by itself
  {
    let now = 0;
    let ids = 0;
    let jobs: Array<{ at: number; id: number; f: () => void }> = [];
    const after = (ms: number, f: () => void) => (jobs.push({ at: now + ms, id: ++ids, f }), ids);
    const run = async (ms: number) => {
      const stopAt = now + ms;
      for (;;) {
        for (let i = 0; i < 4; i++) await Promise.resolve();
        jobs.sort((x, y) => x.at - y.at);
        const j = jobs[0];
        if (!j || j.at > stopAt) break;
        jobs.shift();
        now = Math.max(now, j.at);
        j.f();
      }
      now = stopAt;
    };
    type H = Record<string, Array<(x?: any) => void>>;
    const on = (h: H) => (ev: string, f: (x?: any) => void) => void (h[ev] ??= []).push(f);
    const emit = (h: H, ev: string, x?: unknown) => (h[ev] ?? []).forEach((f) => f(x));
    const ids_ = new Map<string, any>();
    const conn = () => {
      const h: H = {};
      const c: any = { open: false, other: null, on: on(h), emit: (ev: string, x?: unknown) => emit(h, ev, x), sent: [] as unknown[] };
      c.send = (x: unknown) => after(10, () => c.other?.open && c.other.emit('data', JSON.parse(JSON.stringify(x))));
      // closing before it opened ends it too (PeerJS does): the other end never opens
      c.close = () => {
        if (c.dead) return;
        c.dead = true;
        const was = c.open;
        c.open = false;
        if (was) c.emit('close');
        after(10, () => c.other?.close());
      };
      return c;
    };
    const peer = (id?: string) => {
      const h: H = {};
      const p: any = { on: on(h), destroyed: false };
      p.connect = (to: string) => {
        const mine = conn();
        after(10, () => {
          const host = ids_.get(to);
          if (!host || host.destroyed) return emit(h, 'error', { type: 'peer-unavailable' });
          const theirs = conn();
          mine.other = theirs;
          theirs.other = mine;
          host.emitConn(theirs);
          after(10, () => {
            if (mine.dead || theirs.dead) return;
            mine.open = theirs.open = true;
            mine.emit('open');
            theirs.emit('open');
          });
        });
        return mine;
      };
      p.emitConn = (c: unknown) => emit(h, 'connection', c);
      p.destroy = () => {
        p.destroyed = true;
        if (id && ids_.get(id) === p) ids_.delete(id);
      };
      if (id) ids_.set(id, p);
      after(5, () => emit(h, 'open', id ?? 'guest'));
      return p;
    };
    const io: LinkIO = { peer: async (id) => peer(id), after, stop: (id) => void (jobs = jobs.filter((j) => j.id !== id)) };
    const room = 'room123456';
    // the guest first: the host's id is not there yet
    const guest = openDuelLink(room, 'guest', io);
    await run(2000);
    const knocking = guest.status.get() === 'connecting';
    const host = openDuelLink(room, 'host', io);
    await run(2000);
    const open = host.status.get() === 'open' && guest.status.get() === 'open' && ids_.has(DUEL_PREFIX + room);
    const gotH: unknown[] = [];
    const gotG: unknown[] = [];
    host.onMessage = (m) => void gotH.push(m);
    guest.onMessage = (m) => void gotG.push(m);
    guest.send({ t: 'f', n: 0, f: { grip: 0, dx: 1, dz: 0, power: 0.5 } });
    host.send({ t: 's', s: { n: 0, pens: [] } });
    await run(100);
    const talked = gotH.length === 1 && gotG.length === 1;
    // a third screen with the code is turned away
    const third = openDuelLink(room, 'guest', io);
    await run(1000);
    const away = third.status.get() !== 'open' && host.status.get() === 'open';
    third.close();
    guest.close();
    await run(100);
    const bye = host.status.get() === 'closed' && guest.status.get() === 'closed';
    // a host nobody comes to, and a bad code
    const lonely = openDuelLink('lonely1234', 'host', io);
    await run(LINK_OPEN_MS + 100);
    const bad = openDuelLink('<b>', 'guest', io);
    check('the duel link: the guest knocks until the host is there, they talk, a third screen is turned away, a bye closes both ends, and a link that never opens (or a bad code) closes by itself',
      knocking && open && talked && away && bye && lonely.status.get() === 'closed' && bad.status.get() === 'closed', `knocking ${knocking} open ${open} talked ${talked} away ${away} bye ${bye} lonely ${lonely.status.get()} bad ${bad.status.get()}`);
  }
  // ---- the campus channel itself: the real code on a made-up broker (scripts/fake-broker.ts)
  {
    const w = new FakeWorld();
    const [agi, divya] = [w.device('Agi'), w.device('Divya')];
    agi.vote('game-upvote', 'agiagiagi0');
    divya.vote('game-upvote', 'divyadivya');
    agi.enter();
    divya.enter();
    await w.run(6);
    const met = agi.sees() === 'Divya · CSE' && divya.sees() === 'Agi · CSE';
    const joint = [agi, divya].every((d) => hypeCount(d.votes.book, 'game-upvote') === 2);
    agi.vote('game-like-campus', 'agiagiagi0');
    divya.vote('gate-sprint', 'divyadivya');
    const hubOf = agi.campus.where().hub ? agi : divya;
    const guestOf = hubOf === agi ? divya : agi;
    hubOf.campus.wave([...hubOf.campus.crowd.people.keys()][0]);
    guestOf.campus.act([...guestOf.campus.crowd.people.keys()][0], 1);
    await w.run(0.5);
    const live = [agi, divya].every((d) => hypeCount(d.votes.book, 'game-like-campus') === 1 && hypeCount(d.votes.book, 'gate-sprint') === 1);
    const talked = guestOf.heard.join().startsWith('wave') && hubOf.heard.join().startsWith('1 ');
    check('two devices that open the campus see each other with name and department, and wave and quick chat arrive', met && talked && agi.campus.status.get().others === 1, `${agi.sees()} | ${divya.sees()} | ${agi.heard} | ${divya.heard}`);
    check('their votes add up the moment they meet, and a new vote shows on the other screen at once', joint && live);
    // a handshake across the channel: the guest holds a hand out to the hub, the hub meets it; a phrase for everyone reaches the other
    // screen without being for anybody in particular (the hub lets a guest act once in 0.9 s)
    {
      const hubId = [...guestOf.campus.crowd.people.keys()][0];
      const guestId = [...hubOf.campus.crowd.people.keys()][0];
      guestOf.heard.length = 0;
      hubOf.heard.length = 0;
      await w.run(1);
      guestOf.campus.act(hubId, OFFER.shake);
      await w.run(0.5);
      const offered = hubOf.heard.join() === `${OFFER.shake} ${guestOf === agi ? 'Agi' : 'Divya'}` && hubOf.campus.crowd.people.get(guestId)?.said === OFFER.shake;
      hubOf.campus.act(guestId, YES.shake);
      await w.run(0.5);
      const met = guestOf.heard.join() === `${YES.shake} ${hubOf === agi ? 'Agi' : 'Divya'}` && guestOf.campus.crowd.people.get(hubId)?.said === YES.shake;
      await w.run(1);
      guestOf.campus.act('', PHRASE + 2);
      await w.run(0.5);
      const phrase = hubOf.campus.crowd.people.get(guestId)?.said === PHRASE + 2 && hubOf.heard.length === 1;
      check('a handshake offer and its yes cross the campus channel to the one they are for; a phrase reaches everyone and is for nobody', offered && met && phrase, `offered ${offered} met ${met} phrase ${phrase} | ${hubOf.heard} | ${guestOf.heard}`);
    }

    // the hub reloads (its page hands the id back), then comes back
    hubOf.campus.sleep();
    await w.run(5);
    const took = guestOf.campus.where().hub;
    hubOf.campus.wake();
    await w.run(5);
    check('the hub reloads: the other takes over, and they see each other again within seconds', took && agi.sees() === 'Divya · CSE' && divya.sees() === 'Agi · CSE');

    // into Ground League: off the campus, still on the channel
    agi.campus.away(true);
    await w.run(3);
    const hidden = divya.sees() === '' && agi.campus.status.get().on && divya.campus.status.get().others === 0;
    agi.campus.away(false);
    await w.run(3);
    check('a player in Ground League leaves the picture but not the channel, and is back at once', hidden && divya.sees() === 'Agi · CSE' && agi.sees() === 'Divya · CSE');

    // the hub loses the broker and finds its id taken: a split nobody would notice
    const host = agi.campus.where().hub ? agi : divya;
    const other = host === agi ? divya : agi;
    const kavya = w.device('Kavya');
    host.loseBroker();
    kavya.enter();
    await w.run(25);
    check('a hub that loses its id to a newcomer brings its guests over', [host, other, kavya].every((d) => d.campus.crowd.people.size === 2), [host, other, kavya].map((d) => `${d.sees() || 'nobody'} (${d.campus.where().channel}${d.campus.where().hub ? ' hub' : ''})`).join(' | '));
  }
  {
    // a phone went to sleep with the first channel's id in its hand
    const w = new FakeWorld();
    const asleep = w.device('Asleep');
    asleep.enter();
    await w.run(3);
    asleep.freeze();
    const [meera, rohit, priya] = [w.device('Meera', 1), w.device('Rohit'), w.device('Priya')];
    meera.enter();
    rohit.enter();
    await w.run(30);
    const around = meera.sees() === 'Rohit · CSE' && rohit.sees() === 'Meera · CSE';
    // the broker gives the sleeper up; a newcomer takes the free first channel, alone
    const held = w.broker.get('mvit-campus-v2-hub-0');
    if (held) w.broker.delete('mvit-campus-v2-hub-0');
    priya.enter();
    await w.run(75);
    check('a sleeping hub does not keep others apart: they meet on the next channel, and all end up on one', around && [meera, rohit, priya].every((d) => d.campus.crowd.people.size === 2), [meera, rohit, priya].map((d) => `${d.sees() || 'nobody'} (${d.campus.where().channel}${d.campus.where().hub ? ' hub' : ''})`).join(' | '));
    // more than one channel holds
    const many = new FakeWorld();
    const crowdOf = Array.from({ length: MAX_LIVE + 4 }, (_, i) => many.device(`S${i}`));
    crowdOf.forEach((d) => d.enter());
    await many.run(60);
    check('a full channel sends the next ones to another one, where they stay', crowdOf.every((d) => d.campus.crowd.people.size > 0) && crowdOf.filter((d) => d.campus.where().channel === 0).length === MAX_LIVE + 1, crowdOf.map((d) => d.campus.where().channel).join(''));
  }

  // ---- Presence stability (Dec 2026, live): as more players came, everyone on screen vanished at once and popped back seconds later. Every
  // reconnect (the hub left, slept or went quiet; a channel move) cleared the whole crowd, and each player's id changes with every connection,
  // so all of them respawned together. Now a reconnect holds everyone where they stood for GRACE_MS and the new roster takes them back by
  // their card; somebody who really left goes when the grace runs out; leaving the campus still clears at once
  {
    // the crowd's own bookkeeping
    const lc = new LiveCrowd();
    const card = (name: string, colour = '#123456') => readCard({ name, dept: 'CSE', colour, style: 'neutral' });
    lc.roster([{ id: 'hub', card: card('Agi') }, { id: 'k-1', card: card('Kavya') }, { id: 'r-1', card: card('Rohit') }]);
    for (const id of ['hub', 'k-1', 'r-1']) lc.place(id, packPose(1, 0, 1, 0, false, false));
    const kavya = lc.people.get('k-1')!;
    const held = lc.hold(5000);
    const stillDrawn = [...lc.people.values()].every((p) => p.placed && p.heldUntil === 5000);
    // the new hub is Kavya (now `hub` on this screen); Rohit is on a new id; Agi (the old hub) has not come back yet
    lc.roster([{ id: 'hub', card: card('Kavya') }, { id: 'r-2', card: card('Rohit') }]);
    const adopted = lc.people.get('hub') === kavya && kavya.placed && kavya.heldUntil === 0 && lc.people.get('r-2')?.placed === true && !lc.people.has('r-1');
    const agiWaits = [...lc.people.values()].filter((p) => p.card.name === 'Agi' && p.heldUntil === 5000).length === 1;
    const early = lc.expire(4999);
    const late = lc.expire(5000);
    const crowdOk = held === 3 && stillDrawn && adopted && agiWaits && !early && late && [...lc.people.values()].map((p) => p.card.name).sort().join() === 'Kavya,Rohit';
    // somebody else's card under a held id is not them
    lc.hold(9000);
    lc.roster([{ id: 'hub', card: card('Priya') }]);
    const notThem = lc.people.get('hub')?.card.name === 'Priya' && lc.people.get('hub') !== kavya && [...lc.people.values()].some((p) => p === kavya && p.heldUntil === 9000);
    check('the crowd holds everyone over a reconnect: the new roster takes each back by their card on their new id (the same avatar, where it stood), and whoever never comes back goes when the grace runs out', crowdOk && notThem,
      `held ${held} drawn ${stillDrawn} adopted ${adopted} waits ${agiWaits} early ${early} late ${late} other ${notThem}`);

    // a real hand-over on the fake broker: the hub's page goes away; the two guests must never see each other blink, nor the count drop to 1
    const w = new FakeWorld();
    const [a, b, c] = [w.device('Agi'), w.device('Divya'), w.device('Kavya')];
    a.enter();
    await w.run(3);
    b.enter();
    c.enter();
    await w.run(6);
    const hub = [a, b, c].find((d) => d.campus.where().hub)!;
    const guests = [a, b, c].filter((d) => d !== hub);
    const nameOf = (d: typeof a) => (d === a ? 'Agi' : d === b ? 'Divya' : 'Kavya');
    const objOf = (from: typeof a, name: string) => [...from.campus.crowd.people.values()].find((p) => p.card.name === name);
    const before = guests.map((g) => objOf(g, nameOf(guests.find((o) => o !== g)!)));
    const met = guests.every((g) => g.campus.crowd.people.size === 2) && before.every(Boolean);
    hub.campus.sleep(); // pagehide: the id goes back, every link to it closes at once
    let blinks = 0;
    let lowest = Infinity;
    for (let i = 0; i < 60; i++) {
      await w.run(0.1);
      guests.forEach((g, k) => {
        const other = objOf(g, nameOf(guests.find((o) => o !== g)!));
        if (!other || !other.placed) blinks++;
        lowest = Math.min(lowest, onlineCount(g.campus.status.get()) ?? 0);
        void k;
      });
    }
    const after = guests.map((g) => objOf(g, nameOf(guests.find((o) => o !== g)!)));
    const sameAvatar = after.every((p, k) => p === before[k]);
    const newHub = guests.some((g) => g.campus.where().hub);
    await w.run(GRACE_MS / 1000 + 1);
    const leftGone = guests.every((g) => g.sees() === `${nameOf(guests.find((o) => o !== g)!)} · CSE`);
    // leaving the campus (not a reconnect) clears at once
    guests[0].campus.leave();
    const cleared = guests[0].campus.crowd.people.size === 0;
    check('the hub\'s page goes away: the others take over without anybody on screen blinking out (the same avatars, the count never 1), the one who left goes after the grace, and leaving clears at once',
      met && blinks === 0 && lowest >= 2 && sameAvatar && newHub && leftGone && cleared,
      `met ${met} blinks ${blinks} lowest ${lowest} same ${sameAvatar} hub ${newHub} gone ${leftGone} cleared ${cleared} | ${guests.map((g) => g.sees()).join(' / ')}`);

    // the reconnect itself: jittered, backing off when it keeps breaking, and nothing but `leave` and `sleep` clears the crowd
    const net = readFileSync('src/core/presence/campusNet.ts', 'utf8');
    const relinkBody = net.slice(net.indexOf('function relink()'), net.indexOf('/** No broker'));
    const backoff = /Math\.random\(\)/.test(relinkBody) && /\*\* net\.flaps/.test(relinkBody) && /Math\.min\(net\.flaps \+ 1, 4\)/.test(relinkBody);
    const lostHub = /const gone = \(\) => \{\s*if \(live\(\)\) relink\(\);/.test(net) && /SILENT_MS\) return relink\(\);/.test(net);
    const holds = /function again\([^)]*\): void \{\s*drop\(true\);/.test(net) && /const sleep = \(\): void => drop\(\);/.test(net) && (net.match(/crowd\.clear\(\)/g) ?? []).length === 1;
    const timeouts = /const CONNECT_MS = 10000;/.test(net) && /const SILENT_MS = 10000;/.test(net) && GRACE_MS > 3000 && GRACE_MS <= 10000;
    check('a lost hub is rejoined after a random pause that grows while the link keeps breaking (no storm of resets), the crowd is cleared only on leave and sleep, and the timeouts allow a slow mobile relay', backoff && lostHub && holds && timeouts,
      `backoff ${backoff} lost ${lostHub} holds ${holds} timeouts ${timeouts}`);
    // capacity: a channel holds a hub and MAX_LIVE guests; once every channel has said "full", the next lap waits 30 to 60 s (it once
    // knocked on the broker every second for ever); being taken in (a roster) starts the count again
    const fullBody = net.slice(net.indexOf('function full()'), net.indexOf('/** No broker'));
    const capped = /\+\+net\.fulls >= CHANNELS/.test(fullBody) && /lap \? 30000 \+ Math\.random\(\) \* 30000 : 400 \+ Math\.random\(\) \* 800/.test(fullBody) &&
      /else if \(msg\.t === 'full'\) full\(\);/.test(net) && /msg\.t === 'who'[^\n]*\n\s*net\.fulls = 0;/.test(net) && /net\.guests\.size >= MAX_LIVE/.test(net) && MAX_LIVE === 15;
    check('a channel holds its hub and 15 guests; a newcomer finding every channel full waits 30 to 60 s before trying again, never a loop on the broker', capped);
  }

  // ---- 🟢 X online: plain HTML in the top status strip, from the presence state (this player included), steady over a reconnect
  {
    const counts = [onlineCount({ on: false, others: 0 }), onlineCount({ on: true, others: 0 }), onlineCount({ on: true, others: 5 }), onlineCount({ on: false, others: 3 })];
    const hud = readFileSync('src/ui/CampusHUD.tsx', 'utf8');
    const pill = readFileSync('src/ui/OnlinePill.tsx', 'utf8');
    const css = readFileSync('src/index.css', 'utf8');
    const inStrip = /className="hud-strip hud-top-strip[^"]*"[\s\S]*?<OnlinePill \/>[\s\S]*?<ScreenButton/.test(hud);
    const plain = !/@react-three|<mesh|useFrame/.test(pill) && pill.includes('useStore(campusNet)');
    const words = (['general', 'local'] as const).every((v) => {
      const t = COPY[v].hud;
      return t.online.length > 0 && t.onlineHint(1) !== t.onlineHint(6) && t.onlineHint(6).includes('6');
    });
    const fits = /@media \(max-width: 430px\) and \(orientation: portrait\) \{\s*\.hud-online-word \{\s*display: none;/.test(css) && /\.hud-online-dot \{[^}]*clamp\(/.test(css);
    check('the top strip shows 🟢 X online (this player included; nothing while off the channel), plain HTML in the strip\'s own row so it never overlaps a 360 px phone, in both voices',
      counts.join() === ',1,6,4' && inStrip && plain && words && fits, `${counts.join()} strip ${inStrip} plain ${plain} words ${words} fits ${fits}`);
  }

  // ---- the ⛶ button (Dec 2026, live: tapping it did nothing). The request leaves in the tap itself; a browser that rejects the option gets a
  // plain request; leaving goes through, WebKit's way if need be; the icon follows the document; and the "turn your phone" helper sits under
  // the status strip, never over it (on an upright phone it covered the strip at z 70 and took every later tap on ⛶ and ⚙). Awaited here, so
  // no other check's stand-in document runs between its steps
  await (async () => {
    const g = globalThis as any;
    const d = g.document;
    const log: string[] = [];
    const unhandled: unknown[] = [];
    const onUnhandled = (e: unknown) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    try {
      // a browser that rejects { navigationUI } (a promise, not a throw), then takes the plain request
      d.fullscreenElement = null;
      d.documentElement = {
        requestFullscreen: (o?: { navigationUI?: string }) => {
          log.push(o ? 'hide' : 'plain');
          if (o) return Promise.reject(new TypeError('no options here'));
          d.fullscreenElement = d.documentElement;
          return Promise.resolve();
        },
      };
      askFullscreen();
      const inTap = log.join() === 'hide';
      for (let i = 0; i < 8; i++) await Promise.resolve();
      const retried = log.join() === 'hide,plain' && syncFullscreen() === true && fullscreenOn.get() === true;
      // out again: the standard exit refused, WebKit's taken; the icon follows
      d.exitFullscreen = () => {
        log.push('exit');
        return Promise.reject(new Error('refused'));
      };
      d.webkitExitFullscreen = () => {
        log.push('webkit-exit');
        d.fullscreenElement = null;
      };
      askFullscreen();
      for (let i = 0; i < 8; i++) await Promise.resolve();
      const out = log.slice(2).join() === 'exit,webkit-exit' && fullscreenOn.get() === false;
      // the icon from the document, whatever was asked (WebKit's own element too)
      d.webkitFullscreenElement = {};
      const wk = syncFullscreen() === true && fullscreenOn.get() === true;
      delete d.webkitFullscreenElement;
      const back = syncFullscreen() === false && fullscreenOn.get() === false;
      const btn = readFileSync('src/ui/ScreenButton.tsx', 'utf8');
      const click = btn.slice(btn.indexOf('onClick='), btn.indexOf('aria-label='));
      const direct = click.includes('askFullscreen()') && !/await|setTimeout|\.then\(|requestAnimationFrame/.test(click);
      const fs = readFileSync('src/core/fullscreen.ts', 'utf8');
      const resync = ['resize', 'focus'].every((e) => fs.includes(`window.addEventListener('${e}', sync)`)) && fs.includes("document.addEventListener('visibilitychange', sync)");
      const css = readFileSync('src/index.css', 'utf8');
      const help = css.slice(css.indexOf('.screen-help {'), css.indexOf('}', css.indexOf('.screen-help {')));
      const clear = /top: var\(--strip-clear\);/.test(help);
      check('the ⛶ button asks for full screen in the tap itself, asks plainly when the option is refused, leaves even where the standard exit is refused, keeps its icon on the document\'s word, and its helper never covers it',
        inTap && retried && out && wk && back && direct && resync && clear && unhandled.length === 0,
        `tap ${inTap} retry ${retried} out ${out} webkit ${wk} back ${back} direct ${direct} resync ${resync} clear ${clear} | ${log.join('>')}${unhandled.length ? ` | ${unhandled.length} unhandled` : ''}`);
    } finally {
      process.off('unhandledRejection', onUnhandled);
      delete d.fullscreenElement;
      delete d.webkitFullscreenElement;
      delete d.documentElement;
      delete d.exitFullscreen;
      delete d.webkitExitFullscreen;
      fullscreenOn.set(false);
    }
  })();

  // ---- AGENTS.md "Fullscreen & Top-Strip Invariants", guarded for good: the request in the gesture, the strip never covered, the icon from
  // the document (outward arrows enter, inward arrows exit)
  {
    const g = globalThis as any;
    const d = g.document;
    const faults: string[] = [];
    // 1. in the gesture: ⛶ and the match's rotate prompt call askFullscreen first, with nothing async before it
    const btn = readFileSync('src/ui/ScreenButton.tsx', 'utf8');
    const click = btn.slice(btn.indexOf('onClick={(e) => {') + 17, btn.indexOf('}}', btn.indexOf('onClick={(e) => {')));
    if (!/^\s*askFullscreen\(\);/.test(click) || /await|setTimeout|\.then\(|requestAnimationFrame|queueMicrotask/.test(click)) faults.push('⛶ does not call askFullscreen first and directly');
    const match = readFileSync('src/ui/league/MatchHUD.tsx', 'utf8');
    if (!/onClick=\{\(\) => \{\s*askFullscreen\(false\);/.test(match)) faults.push('the rotate prompt does not call askFullscreen first');
    const fsSrc = readFileSync('src/core/fullscreen.ts', 'utf8');
    const enter = fsSrc.slice(fsSrc.indexOf('export function enterFullscreen'), fsSrc.indexOf('export function exitFullscreen'));
    const reqAt = enter.indexOf('requestOn(d.documentElement');
    if (reqAt < 0 || /await/.test(enter) || enter.slice(0, reqAt).includes('.then(')) faults.push('enterFullscreen does not request synchronously');
    if (/\basync\b/.test(fsSrc.slice(fsSrc.indexOf('export function askFullscreen'), fsSrc.indexOf('export const showsScreenButton')))) faults.push('askFullscreen is async');
    // 2. the strip stays reachable: one line under it, and every helper, toast and tap-outside layer starts there
    const css = readFileSync('src/index.css', 'utf8');
    const rule = (sel: string) => {
      const at = css.indexOf(`${sel} {`);
      return at < 0 ? '' : css.slice(at, css.indexOf('}', at));
    };
    if (!/--strip-clear: calc\(max\(0\.75rem, env\(safe-area-inset-top\)\) \+ 3rem\);/.test(css)) faults.push('no --strip-clear line');
    for (const sel of ['.screen-help', '.chat-backdrop', '.clear-strip', '.duel-bar']) if (!/top: var\(--strip-clear\)/.test(rule(sel))) faults.push(`${sel} does not start under the strip`);
    const toasts = readFileSync('src/ui/Toasts.tsx', 'utf8');
    if (!toasts.includes("'top-[var(--strip-clear)]'")) faults.push('toasts start over the strip');
    // every full-screen layer that takes taps either starts under the strip, or is a window that replaces the HUD (App's `busy`,
    // `immersive` or before arrival: the HUD is not drawn then)
    const REPLACES_HUD = ['HallOverlay', 'CanteenMenu', 'Cutscene', 'Newspaper', 'HudEditor', 'LeagueCurtain', 'PenFightOverlay', 'Sheet', 'SpawnModal', 'TitleScreen'];
    const tsxIn = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(`${dir}/${n}`).isDirectory() ? tsxIn(`${dir}/${n}`) : n.endsWith('.tsx') ? [`${dir}/${n}`] : []));
    const uiFiles = tsxIn('src/ui');
    for (const p of uiFiles) {
      const base = p.replace(/\\/g, '/').split('/').pop()!.replace('.tsx', '');
      for (const m of readFileSync(p, 'utf8').matchAll(/className=\{?["`]([^"`]*\bfixed\b[^"`]*\binset-0\b[^"`]*)["`]/g)) {
        const cls = m[1];
        if (/pointer-events-none/.test(cls) || /clear-strip/.test(cls) || REPLACES_HUD.includes(base)) continue;
        faults.push(`${base}: a full-screen layer over the strip (${cls.slice(0, 40)}…)`);
      }
    }
    // 3. the icon is the document's state: outward arrows (bracket corners on the frame's corners) to enter, inward to exit
    const corners = (path: string) => [...path.matchAll(/M(\d+) (\d+)h(-?\d+)v(-?\d+)/g)].map((m) => [Number(m[1]) + Number(m[3]), Number(m[2])]);
    const edge = (pts: number[][]) => Math.max(...pts.map(([x, y]) => Math.min(x, 24 - x) + Math.min(y, 24 - y)));
    if (!(corners(SCREEN_ICON.enter).length === 2 && edge(corners(SCREEN_ICON.enter)) <= 6 && corners(SCREEN_ICON.exit).length === 2 && Math.min(...corners(SCREEN_ICON.exit).map(([x, y]) => Math.min(x, 24 - x) + Math.min(y, 24 - y))) >= 14))
      faults.push('the icons are not outward to enter, inward to exit');
    const draw = () => {
      const walk = (n: any): any[] => (!n || typeof n !== 'object' ? [] : Array.isArray(n) ? n.flatMap(walk) : [n, ...walk(n.props?.children)]);
      const els = walk((ScreenButton as any)({ className: 'x' }));
      return { mode: els.find((e) => e.type === 'button')?.props['data-fullscreen'], path: els.find((e) => e.type === 'path')?.props.d };
    };
    const hadEl = 'documentElement' in d;
    const oldEl = d.documentElement;
    try {
      d.documentElement = { requestFullscreen: () => Promise.resolve() };
      d.fullscreenElement = null;
      syncFullscreen();
      const off = draw();
      d.fullscreenElement = d.documentElement;
      syncFullscreen();
      const on = draw();
      d.fullscreenElement = null;
      d.webkitFullscreenElement = {};
      syncFullscreen();
      const wk = draw();
      if (!(off.mode === 'enter' && off.path === SCREEN_ICON.enter && on.mode === 'exit' && on.path === SCREEN_ICON.exit && wk.mode === 'exit')) faults.push(`icon off ${off.mode} on ${on.mode} webkit ${wk.mode}`);
    } catch (e) {
      faults.push(`the button threw: ${(e as Error).message}`);
    } finally {
      delete d.fullscreenElement;
      delete d.webkitFullscreenElement;
      if (hadEl) d.documentElement = oldEl;
      else delete d.documentElement;
      fullscreenOn.set(false);
    }
    const events = ['fullscreenchange', 'webkitfullscreenchange', 'visibilitychange'].every((e) => fsSrc.includes(`document.addEventListener('${e}', sync)`)) && ['resize', 'focus'].every((e) => fsSrc.includes(`window.addEventListener('${e}', sync)`));
    if (!events || !/useEffect\(\(\) => \{\s*syncFullscreen\(\);/.test(btn)) faults.push('the icon does not resync on every event and on mount');
    const agents = readFileSync('AGENTS.md', 'utf8');
    if (!agents.includes('## Fullscreen & Top-Strip Invariants')) faults.push('AGENTS.md lost the invariants');
    check('Fullscreen & Top-Strip Invariants (AGENTS.md): ⛶ requests in the gesture, no helper, toast or backdrop covers the status strip, and the icon is the document\'s state (outward to enter, inward to exit) on every event',
      faults.length === 0, faults.slice(0, 4).join('; '));
  }

  // ---- the cleaned top HUD: hairlines between the strip's groups (no arrows), the gear alone and no key hints on a touch screen, the quick
  // buttons as icons against the minimap, and the short-landscape sizes
  {
    const hud = readFileSync('src/ui/CampusHUD.tsx', 'utf8');
    const css = readFileSync('src/index.css', 'utf8');
    const strip = hud.slice(hud.indexOf('className="hud-strip hud-top-strip'), hud.indexOf('hud-top-map'));
    const noArrows = !strip.includes('→') && !css.includes('.hud-strip-arrow') && (strip.match(/hud-strip-sep/g) ?? []).length === 2 && /\.hud-strip-sep \{[^}]*width: 1px;[^}]*background: rgb\(255 255 255 \/ 0\.16\)/.test(css);
    const gear = /\{!isTouchDevice && <span className="hud-settings-word/.test(hud) && /\{!isTouchDevice && <span className="hud-keytag hidden sm:inline">\[V\]<\/span>\}/.test(hud) && /@media \(pointer: coarse\) \{\s*\.hud-settings-word,\s*\.hud-top \.hud-keytag \{\s*display: none;/.test(css);
    const quick = (hud.match(/isTouchDevice \? 'hud-quick-btn pointer-events-auto'/g) ?? []).length === 5 && hud.includes("<div className={isTouchDevice ? 'hud-quick' : 'contents'}>") && /\.hud-quick \{[^}]*grid-template-rows: repeat\(3, auto\)/.test(css);
    const tail = css.slice(css.lastIndexOf('@media (orientation: landscape) and (max-height: 430px) {\r\n  .hud-root'));
    const short = tail.length > 0 && ['.hud-loc {', '.hud-strip-item {', '.hud-id-chip {', '.hud-quick-btn {'].every((s) => tail.includes(s)) && /\.hud-strip-item \{\s*min-height: clamp\(26px, 7\.6vh, 32px\)/.test(tail);
    check('the top HUD is clean: hairlines (no arrows) in the strip, the gear alone and no key hints on a touch screen, the quick buttons as icons against the minimap, tighter on short landscape phones',
      noArrows && gear && quick && short, `arrows gone ${noArrows} gear ${gear} quick ${quick} short ${short}`);
  }

  // ---- the TURN relay (functions/api/turn.ts, net/iceServers.ts): players who cannot reach each other directly meet through it
  {
    const cf = {
      iceServers: [
        { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
        { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turns:turn.cloudflare.com:5349?transport=tcp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
      ],
    };
    const kept = readRelays(cf);
    const junk = [null, 'x', { iceServers: [{ urls: 'turn:a.b:3478' }] }, { iceServers: [{ urls: 'javascript:alert(1)', username: 'u', credential: 'c' }] }, { iceServers: [{ urls: ['stun:x.y:3478'], username: 'u', credential: 'c' }] }];
    check('the relay list keeps only TURN servers with credentials, never port 53 (browsers stall on it)',
      kept.length === 1 && (kept[0].urls as string[]).length === 5 && !(kept[0].urls as string[]).some((u) => /:53\?/.test(u)) && junk.every((j) => readRelays(j).length === 0) && readRelays({ iceServers: { urls: 'turn:t.example.com:3478', username: 'u', credential: 'c' } }).length === 1);

    // Metered's credentials API answers with the array itself
    const metered = [
      { urls: 'stun:stun.relay.metered.ca:80' },
      { urls: 'turn:global.relay.metered.ca:80', username: 'mu', credential: 'mc' },
      { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username: 'mu', credential: 'mc' },
      { urls: 'turn:global.relay.metered.ca:443', username: 'mu', credential: 'mc' },
      { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: 'mu', credential: 'mc' },
    ];
    let asks = 0;
    const meteredApi = (async (url: string) => {
      asks++;
      if (!String(url).startsWith('https://mvit-world.metered.live/api/v1/turn/credentials?apiKey=')) return new Response('no', { status: 404 });
      if (!String(url).endsWith('apiKey=secret-key')) return new Response(JSON.stringify({ error: 'Invalid API key' }), { status: 401 });
      return new Response(JSON.stringify(metered), { headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const from = (h: Record<string, string>) => new Request('https://mvit-world.pages.dev/api/turn', { headers: h });
    const ourSite = from({ referer: 'https://mvit-world.pages.dev/?autospawn' });
    const KEY = { METERED_API_KEY: 'secret-key' };
    const json = async (r: Promise<Response>) => { const res = await r; return { status: res.status, body: (await res.json()) as { iceServers: RTCIceServer[]; ttl: number } }; };
    forgetTurn();
    const noKey = await json(turnReply(ourSite, {}, meteredApi));
    let t = 1000;
    const firstRes = await turnReply(ourSite, KEY, meteredApi, () => t);
    const first = await firstRes.text();
    t += 1800_000;
    const again = await (await turnReply(from({ origin: 'https://24f4a8b4.mvit-world.pages.dev' }), KEY, meteredApi, () => t)).text();
    const fetchedOnce = asks === 1; // half an hour on, answered from memory
    const strangers = await Promise.all(
      [{ origin: 'https://evil.example' }, { referer: 'https://mvit-world.pages.dev.evil.example/' }, { referer: 'http://mvit-world.pages.dev/' }, { origin: 'null' }, {}].map((h) => json(turnReply(from(h), KEY, meteredApi, () => t)))
    );
    forgetTurn();
    const wrongKey = await json(turnReply(ourSite, { METERED_API_KEY: 'nope' }, meteredApi));
    const capped = await json(turnReply(ourSite, KEY, (async () => new Response('Quota exceeded', { status: 402 })) as typeof fetch));
    const down = await json(turnReply(ourSite, KEY, (async () => { throw new Error('https://mvit-world.metered.live/...apiKey=secret-key unreachable'); }) as typeof fetch));
    forgetTurn();
    const body = JSON.parse(first) as { iceServers: RTCIceServer[]; ttl: number };
    check('/api/turn hands this site\'s pages Metered\'s relays (kept an hour, the key never in a reply), refuses other sites, and answers an empty list without a key, with a wrong key, at the monthly cap or with Metered down',
      firstRes.status === 200 && body.iceServers.length === 4 && body.iceServers.every((x) => x.username === 'mu') && body.ttl > 0 && again === first && fetchedOnce &&
        !first.includes('secret-key') && strangers.every((x) => x.status === 403 && x.body.iceServers.length === 0) &&
        [noKey, wrongKey, capped, down].every((x) => x.status === 200 && x.body.iceServers.length === 0) && !JSON.stringify(down).includes('secret-key'),
      `${body.iceServers.length} relays`);

    resetRelays();
    // `vite dev`: no functions, the SPA answers with the page itself
    const devPage = (async () => new Response('<!DOCTYPE html><html></html>', { headers: { 'content-type': 'text/html' } })) as typeof fetch;
    const inDev = await relays(devPage, () => 0);
    let asked = 0;
    const site = (async () => (asked++, new Response(JSON.stringify({ iceServers: kept, ttl: 43200 })))) as typeof fetch;
    const soon = await relays(site, () => 30_000); // still inside the pause after a failed ask: not asked again
    const later = await relays(site, () => 120_000);
    const kept2 = await relays(site, () => 3600_000);
    resetRelays();
    check('the game adds the relay to STUN when the site has one, keeps it for hours, and goes on with STUN alone in vite dev or offline',
      inDev.length === 0 && soon.length === 0 && later.length === 1 && kept2 === later && asked === 1 && (await peerOptions()).config.iceServers![0] === STUN);
    resetRelays();
  }

  // ---- the vote server (functions/api/votes.ts), with and without its KV
  {
    const store = new Map<string, unknown>();
    const texts = new Map<string, string>(); // the summary key (functions/api/votes.ts); its own checks are in verify-launch.checks.ts
    const kv = {
      list: async () => ({ keys: [...store].map(([name, metadata]) => ({ name, metadata })), list_complete: true }),
      get: async (k: string) => texts.get(k) ?? null,
      getWithMetadata: async (k: string) => ({ metadata: store.get(k) ?? null }),
      put: async (k: string, v: string, o?: { metadata: unknown }) => void (k.startsWith('voter:') ? store.set(k, o?.metadata) : texts.set(k, v)),
    };
    const post = (body: string, VOTES?: typeof kv) => onRequestPost({ request: new Request('https://x/api/votes', { method: 'POST', body }), env: { VOTES } });
    const faults: string[] = [];
    const real = [...listActivities().filter((a) => a.status !== 'open' || !a.Scene).map((a) => a.id), STORY_CARD];
    if (VOTE_CARDS.some((c) => /^npc-/.test(c) && c !== STORY_CARD)) faults.push('a student has a card of their own again: every story counts in npc-stories');
    for (const c of real) if (!VOTE_CARDS.includes(c)) faults.push(`the server does not know ${c}`);
    if (JSON.stringify({ cards: VOTE_CARDS }).length > 1000) faults.push('one voter\'s cards do not fit KV metadata (1024 bytes)');
    store.set('voter:oldoldold0', { cards: [UPVOTE] }); // voted last week
    forgetVotes();
    await onRequestGet({ request: new Request('https://x/api/votes'), env: { VOTES: kv } }); // a device asks first (syncVotes), as every one does
    await post(JSON.stringify({ me: 'firstfirst', cards: [UPVOTE, 'nonsense'] }), kv);
    const second = (await (await post(JSON.stringify({ me: 'secondseco', cards: [UPVOTE, STORY_CARD] }), kv)).json()) as { book: Record<string, string[]>; kept: boolean };
    await post(JSON.stringify({ me: 'secondseco', cards: ['gate-sprint'] }), kv);
    if (second.book[UPVOTE].length !== 3 || !second.kept || second.book.nonsense) faults.push(`counts ${JSON.stringify(second.book)}`);
    // from before the stories were one card: a voter's old key, and a device that has not updated yet, both count once in npc-stories
    store.set('voter:storiesold', { cards: ['npc-divya', 'npc-rohit'] });
    await post(JSON.stringify({ me: 'storiesold', cards: ['gate-sprint'] }), kv);
    const legacy = (await (await post(JSON.stringify({ me: 'notupdated', cards: ['npc-imran', 'npc-harish'] }), kv)).json()) as { book: Record<string, string[]> };
    const stories = legacy.book[STORY_CARD] ?? [];
    // three: the old key's stories count as soon as that voter votes again (the server adds all of a voter's cards)
    if (Object.keys(legacy.book).some((c) => c !== STORY_CARD && /^npc-/.test(c)) || stories.length !== 3 || !stories.includes('secondseco') || !stories.includes('notupdated') || !stories.includes('storiesold'))
      faults.push(`old story cards: ${JSON.stringify(legacy.book)}`);
    const cardsAt = (k: string) => JSON.stringify([...(store.get(k) as { cards: string[] }).cards].sort());
    if (cardsAt('voter:notupdated') !== JSON.stringify([STORY_CARD])) faults.push('a device not updated yet is kept under its old card names');
    if (cardsAt('voter:storiesold') !== JSON.stringify(['gate-sprint', STORY_CARD].sort())) faults.push(`an old key's stories are lost when it votes again: ${cardsAt('voter:storiesold')}`);
    if ((store.get('voter:secondseco') as { cards: string[] }).cards.length !== 3) faults.push('a later vote drops an earlier one');
    for (const bad of ['x', '{}', 'null', JSON.stringify({ me: '<b>', cards: [UPVOTE] }), JSON.stringify({ me: 'firstfirst', cards: 'game-upvote' })]) if ((await post(bad, kv)).status !== 400) faults.push(`took ${bad}`);
    if ((await post('"' + 'x'.repeat(5000) + '"', kv)).status !== 413) faults.push('took a huge message');
    const bare = (await (await onRequestGet({ request: new Request('https://x/api/votes'), env: {} })).json()) as { book: Record<string, string[]>; kept: boolean };
    if (bare.kept || !bare.book[UPVOTE]) faults.push('without KV: no memory, or it claims to keep the votes');
    check('the vote server keeps one upvote per device and card, never loses an earlier one, and turns junk away', faults.length === 0, faults.join('; '));

    // two devices that were never here together, then a place without the server
    const kept = hype.get();
    const ask: Ask = async (body) => (body ? post(body, kv) : onRequestGet({ request: new Request('https://x/api/votes'), env: { VOTES: kv } }));
    hype.set({ me: 'thirdthird', book: { [UPVOTE]: ['thirdthird'] }, stories: [] });
    const sent = await syncVotes(ask);
    hype.set({ me: 'fourthfour', book: {}, stories: [] });
    await syncVotes(ask);
    const later = hypeCount(hype.get().book, UPVOTE);
    const page: Ask = async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
    const absent = await syncVotes(page);
    const down = await syncVotes(() => Promise.reject(new Error('offline')));
    const same = hypeCount(hype.get().book, UPVOTE);
    hype.set(kept);
    check('an upvote reaches a device that opens the site later; without the server or a network nothing is lost', sent === 'synced' && later === 4 && store.has('voter:thirdthird') && absent === 'absent' && down === 'offline' && same === 4, `${later} upvotes`);

    // a phone still building the campus drops the first answer: it asks again within seconds, not in five minutes, and gives up after three
    {
      const g = globalThis as any;
      const was = { window: g.window, document: g.document, fetch: g.fetch, book: hype.get(), keep: hypeLink.keep };
      const waits: Array<{ f: () => void; ms: number }> = [];
      let asked = 0;
      let up = false;
      const timers = { setInterval: () => 0, clearInterval: () => undefined, setTimeout: (f: () => void, ms: number) => waits.push({ f, ms }), clearTimeout: () => undefined };
      const settle = () => new Promise((ok) => setTimeout(ok, 5));
      let said: unknown[] = [];
      try {
        g.window = { ...was.window, ...timers };
        g.document = { ...was.document, visibilityState: 'visible', addEventListener: () => undefined, removeEventListener: () => undefined };
        g.fetch = async () => { asked++; if (!up) throw new Error('timed out'); return new Response(JSON.stringify({ book: { [MAIN_BLOCK_CARD]: ['earlyvoter', 'latervoter'] } }), { headers: { 'content-type': 'application/json' } }); };
        hype.set({ me: 'slowphone0', book: {}, stories: [] });
        const stop = startVoteSync();
        await settle();
        for (let i = 0; i < 6 && waits.length > i; i++) { waits[i].f(); await settle(); }
        const gaveUp = [asked, waits.length, waits.map((w) => w.ms).join()];
        stop();
        [asked, waits.length] = [0, 0];
        const stopAgain = startVoteSync();
        await settle();
        up = true;
        waits[0]?.f();
        await settle();
        const heard = hypeCount(hype.get().book, MAIN_BLOCK_CARD);
        stopAgain();
        said = [...gaveUp, asked, heard, waits.length];
      } finally {
        [g.window, g.document, g.fetch] = [was.window, was.document, was.fetch];
        hype.set(was.book);
        hypeLink.keep = was.keep;
      }
      check('a vote count that got lost while the campus was loading is asked for again within seconds, three times at most, and the Main Block card then shows it',
        JSON.stringify(said) === JSON.stringify([4, 3, RETRY_MS.join(), 2, 2, 1]) && RETRY_MS[0] <= 5000 && RETRY_MS.length === 3 && Math.max(...RETRY_MS) < EVERY_MS, JSON.stringify(said));
    }
  }


    // ---- its summary key and the KV lists: after the check above, never beside it (one isolate's memory serves both)
    await voteChecks(check);
  })());
 const voters = Array.from({ length: 101 }, (_, i) => `voter${String(i).padStart(5, '0')}`);
  const a = mergeHype({}, { 'gate-sprint': voters.slice(0, 60) }).book;
  const b = mergeHype({}, { 'gate-sprint': voters.slice(40), [STORY_CARD]: voters.slice(0, 3) }).book;
  const ab = mergeHype(a, b).book;
  const ba = mergeHype(b, a).book;
  const twice = mergeHype(ab, b);
  const junk = mergeHype(ab, { 'gate-sprint': ['<x>', 5, 'voter00000', 'voter00000'], 'BAD KEY': voters, npc: 'x' });
  const big = mergeHype({}, { 'gate-sprint': Array.from({ length: 2500 }, (_, i) => `v${String(i).padStart(9, '0')}`), [STORY_CARD]: voters }).book;
  const chunks = hypeChunks(big);
  let joined = {};
  for (const x of chunks) joined = mergeHype(joined, x).book;
  check('votes merge in any order, each voter counts once, and junk is dropped', hypeCount(ab, 'gate-sprint') === 101 && hypeCount(ba, 'gate-sprint') === 101 && twice.added === null && junk.added === null && hypeCount(joined, 'gate-sprint') === 2500 && hypeCount(joined, STORY_CARD) === 101);
  {
    // old per-student cards from a stranger or a device not updated yet fold into the one card, each voter once
    const folded = mergeHype({ [STORY_CARD]: [voters[0]] }, { 'npc-divya': [voters[0], voters[1]], 'npc-rohit': [voters[1], voters[2]] });
    const foldOk = hypeCount(folded.book, STORY_CARD) === 3 && !folded.book['npc-divya'] && !folded.book['npc-rohit'] && folded.added?.[STORY_CARD]?.length === 2;
    // a saved copy from before: its votes move to the one card, and the students it backed still read Supported
    const old = readHype({ me: 'aaaaaaaaaa', book: { 'npc-divya': ['aaaaaaaaaa', voters[5]], 'npc-imran': [voters[6]], 'gate-sprint': ['aaaaaaaaaa'] } });
    const migrateOk = old.me === 'aaaaaaaaaa' && hypeCount(old.book, STORY_CARD) === 3 && hasHyped(old, STORY_CARD) && hasHyped(old, 'gate-sprint') && old.stories.join() === 'npc-divya' && !Object.keys(old.book).some((c) => c !== STORY_CARD && c.startsWith('npc-'));
    const junkOk = readHype({ me: 'aaaaaaaaaa', book: {}, stories: ['<b>', 7, 'npc-meera', 'npc-meera', STORY_CARD] }).stories.join() === 'npc-meera' && readHype(null, () => 'zzzzzzzzzz').stories.length === 0;
    // Support Story on two students: each card remembers, the shared count goes up once, and only the one card goes out
    const kept = hype.get();
    const send = hypeLink.send;
    const out: string[] = [];
    hype.set({ me: 'cccccccccc', book: {}, stories: [] });
    hypeLink.send = (added) => void out.push(...Object.keys(added));
    const first = supportStory('npc-divya');
    const again = supportStory('npc-divya');
    const second = supportStory('npc-rohit');
    const now = hype.get();
    const supportOk = first && !again && second && backedStory(now, 'npc-divya') && backedStory(now, 'npc-rohit') && !backedStory(now, 'npc-meera') && hypeCount(now.book, STORY_CARD) === 1 && out.join() === [STORY_CARD, UPVOTE].join() && !supportStory(STORY_CARD);
    hypeLink.send = send;
    hype.set(kept);
    const roster = MOCK_NPC_ROSTER.filter((n) => !n.opens);
    const idsOk = roster.length > 0 && roster.every((n) => cardOfStory(n.id));
    check('every student story counts in one feature, NPC Stories & Quests: each card remembers its own Support, a device counts once, old per-student votes fold in', foldOk && migrateOk && junkOk && supportOk && idsOk && COPY.general.hype.stories === 'NPC Stories & Quests' && COPY.local.hype.stories.length > 0, `fold ${foldOk} migrate ${migrateOk} junk ${junkOk} support ${supportOk} ids ${idsOk}`);
  }
  check('vote messages stay under the 16 KB a data channel takes', chunks.every((x) => JSON.stringify({ t: 'hype', book: x }).length < 15000), `${chunks.length} messages`);
  {
    // MVIT World's upvotes, the one global number: everyone who voted for anything, once each (three buses are one upvote; an upvote and a
    // hype still one), worked out from the book, so nobody's vote is rewritten. The live book before this change (2026-12-20: 16 people, 4 of
    // them through the drawer) reads 16, not 4. A device that hyped before puts its own upvote in on loading, only its own, only added; a
    // new hype carries one (once); the drawer and the Campus Board print the same number in the same words
    const ids = Array.from({ length: 16 }, (_, i) => `live${String(i).padStart(6, '0')}`);
    const live = {
      [UPVOTE]: ids.slice(0, 4),
      [MAIN_BLOCK_CARD]: ids.slice(0, 11),
      [STORY_CARD]: [...ids.slice(2, 8), ids[12], ids[13]],
      [tripCard('smvec')]: [ids[14]],
      [tripCard('smvmch')]: [ids[14]],
      [doorCard('auditorium')]: [ids[15]],
      'game-like-campus': [ids[3], ids[11]],
    };
    const before = JSON.stringify(live);
    const derived = upvoteCount(live) === 16 && upvoters(live).size === 16 && JSON.stringify(live) === before && upvoteCount({ ...live, 'not-a-card': ['zzzzzzzzzz'] }) === 16;
    const busesOnce = upvoteCount({ [tripCard('smvec')]: ['aaaaaaaaaa'], [tripCard('mec')]: ['aaaaaaaaaa'], [tripCard('pu')]: ['aaaaaaaaaa'] }) === 1 && upvoteCount({ [UPVOTE]: ['aaaaaaaaaa'], [tripCard('pu')]: ['aaaaaaaaaa'] }) === 1;
    const healed = readHype({ me: ids[14], book: live });
    const healOk = healed.book[UPVOTE].length === 5 && healed.book[UPVOTE].includes(ids[14]) && Object.entries(live).every(([card, voters]) => voters.every((v) => healed.book[card].includes(v))) && upvoteCount(healed.book) === 16 &&
      readHype({ me: 'zzzzzzzzzz', book: live }).book[UPVOTE].length === 4 && withUpvote(live, ids[0]) === live && upvotedBy(live, ids[15]) && !upvotedBy(live, 'zzzzzzzzzz');
    const keptState = hype.get();
    const sendWas = hypeLink.send;
    const went: string[][] = [];
    hype.set({ me: 'newnewnew0', book: live, stories: [] });
    hypeLink.send = (added) => void went.push(Object.keys(added));
    const firstHype = castHype(tripCard('pu'));
    const secondHype = castHype(tripCard('mec'));
    const againHype = castHype(tripCard('mec'));
    const after = hype.get().book;
    hypeLink.send = sendWas;
    hype.set(keptState);
    const carries = firstHype && secondHype && !againHype && went.length === 2 && went[0].join() === [tripCard('pu'), UPVOTE].join() && went[1].join() === tripCard('mec') && upvoteCount(after) === 17 && hypeCount(after, UPVOTE) === 5;
    const words = Object.values(COPY).every((c) => c.hype.upvotes(16).includes('16') && c.hype.upvotes(16).length <= 40) && COPY.general.hype.upvotes(16).includes(COPY.general.hud.settings.upvote.count(16));
    check('MVIT World\'s upvotes are everyone who voted for anything, once each, read off the book without rewriting a vote; an old hype adds only its own upvote, a new one carries one; the drawer and the Campus Board agree',
      derived && busesOnce && healOk && carries && words, `derived ${derived} once ${busesOnce} healed ${healOk} carries ${carries} words ${words}`);
  }
  const ranked = rankHype(ab, ['campus-tasks', STORY_CARD, 'gate-sprint']);
  const oneMore = rankHype(mergeHype(ab, { 'campus-tasks': ['voter00000'] }).book, ['campus-tasks', STORY_CARD, 'gate-sprint']);
  check('the total counts every vote from the first one on, leaders first, and only for real cards', ranked.total === 104 && ranked.top.map((x) => x.card).join() === `gate-sprint,${STORY_CARD}` && oneMore.total === 105 && oneMore.top.length === 3 && rankHype(ab, [STORY_CARD]).total === 3 && rankHype({}, ['gate-sprint']).total === 0 && COPY.general.hype.count(12) === '12 🔥' && COPY.local.hype.count(0) === '0 🔥');
  const spoke = c.act('p0', 2);
  const heard = spoke === p && p.said === 2 && p.saidAgo === 0;
  c.act('p0', BUMP);
  const fist = p.waved === 0;
  c.step(1 / 60);
  check('quick chat is a number from a short list, in both voices; anything else from a stranger is dropped', heard && fist && p.saidAgo > 0 && c.act('p1', 0) === null && [0, 3, BUMP, PHRASE, PHRASE + PHRASES - 1, OFFER.shake, YES.selfie, BELL, LAST_ACT].every((n) => readAct(n) === n) && [-1, LAST_ACT + 1, 1.5, '2', null, NaN].every((n) => readAct(n) === null) && [COPY.general, COPY.local].every((x) => x.person.lines.length === QUICK_LINES && x.person.lines.every((l) => l.length > 0 && l.length <= 24)));
  {
    // the reaction bar: six phrases in each voice, short enough for a pill and a bubble, sent as numbers after the lines; the greetings in
    // both voices; the act numbers do not overlap
    const voices = [COPY.general, COPY.local];
    const phrasesOk = voices.every((x) => x.person.phrases.length === PHRASES && new Set(x.person.phrases).size === PHRASES && x.person.phrases.every((l) => l.length > 3 && [...l].length <= 24));
    const greetsOk = voices.every((x) => GREET_KINDS.every((k) => { const g = x.person.greet[k]; return [g.button, g.offer, g.yes, g.accept, g.invite('Asha'), g.sent('Asha')].every((t) => t.length > 0 && t.length <= 44) && g.invite('Asha').includes('Asha'); }) && x.person.bell.length > 0 && x.person.hop.length > 0 && x.person.tooFar('Asha').includes('Asha'));
    const numbers = [...Array.from({ length: QUICK_LINES }, (_, i) => i), BUMP, ...Array.from({ length: PHRASES }, (_, i) => PHRASE + i), ...GREET_KINDS.map((k) => OFFER[k]), ...GREET_KINDS.map((k) => YES[k]), BELL, HOP_ACT, GIFT_ACT, ...Array.from({ length: NY_WISHES }, (_, i) => NY_LANTERN_ACT + i), NY_CRACKER_ACT.chakkar, NY_CRACKER_ACT.pot, NY_CRACKER_ACT.rocket, ...Array.from({ length: NY_CHEERS }, (_, i) => NY_CHEER_ACT + i)];
    const distinct = new Set(numbers).size === numbers.length && Math.max(...numbers) === LAST_ACT && GREET_KINDS.every((k) => greetOf(OFFER[k])?.kind === k && greetOf(OFFER[k])?.yes === false && greetOf(YES[k])?.yes === true) && greetOf(PHRASE) === null && greetOf(BELL) === null && greetOf(HOP_ACT) === null && readAct(HOP_ACT) === HOP_ACT;
    check('the reaction bar holds six campus phrases in both voices; handshake, fist bump and selfie together have their own offer and yes; every act is its own number', phrasesOk && greetsOk && distinct && SAY_COOLDOWN >= 0.95, `phrases ${phrasesOk}, greetings ${greetsOk}, numbers ${distinct}`);
  // ---- Riding doubles (presence/pillion.ts): who may hop on, the seat on the carrier on every screen, never pushed off, never stuck
  {
    const dt = 1 / 60;
    const fwd = (yaw: number) => [Math.sin(yaw), Math.cos(yaw)] as const;
    // a rider stopped at the origin facing +z, as one screen sees them
    const crowdOf = () => {
      const c = new LiveCrowd();
      c.roster([{ id: 'rider', card: readCard({ name: 'Arjun' }) }, { id: 'back', card: readCard({ name: 'Divya' }) }, { id: 'walker', card: readCard({ name: 'Kavya' }) }]);
      return c;
    };
    const ride = (c: LiveCrowd, x: number, z: number, yaw: number) => c.place('rider', packPose(x, 0, z, yaw, false, false, null, null, true));
    const c0 = crowdOf();
    ride(c0, 0, 0, 0);
    for (let i = 0; i < 40; i++) c0.step(dt);
    const r0 = c0.people.get('rider')!;
    const offered = hopTarget(1.2, -0.5, c0.people.values()) === 'rider' && hopTarget(0, -2.4, c0.people.values()) === null;
    const fast = canHop(1.2, -0.5, { ...r0, rideSpeed: 3 }, false);
    const taken = canHop(1.2, -0.5, r0, true);
    const walking = canHop(1.2, -0.5, { ...r0, ride: false }, false);
    const reachM = HOP.reach * 1.2;
    check('Hop on Back is offered within about 2.5 m of a live rider who is stopped or slow, never to a fast one, a walker or a taken back seat', offered && !fast && !taken && !walking && reachM > 2.3 && reachM < 2.7, `reach ${reachM.toFixed(2)} m, slow below ${HOP.slow} u/s`);

    // the seat: the rack over the back wheel, behind the rider, the passenger side-saddle facing the bike's left
    const rackFrom = BIKE.rear + 0.02 - 0.15;
    const rackTo = BIKE.rear + 0.02 + 0.15;
    const onRack = CARRIER.z > rackFrom && CARRIER.z < rackTo && Math.abs(CARRIER.y - 0.626) < 0.01;
    const roomForRider = BIKE.saddle[2] - CARRIER.z > 0.2;
    const seat = carrierSeat(0, 0, 0.7, { x: 0, z: 0, yaw: 0 });
    const facesLeft = Math.abs(Math.atan2(Math.sin(seat.yaw - 0.7 - Math.PI / 2), Math.cos(seat.yaw - 0.7 - Math.PI / 2))) < 1e-9;
    check('the back seat is the carrier over the rear wheel, behind the saddle, side-saddle facing the bike\'s left', onRack && roomForRider && facesLeft, `carrier at z ${CARRIER.z} (rack ${rackFrom.toFixed(2)}..${rackTo.toFixed(2)}), ${(BIKE.saddle[2] - CARRIER.z).toFixed(2)} behind the saddle`);

    // the bit travels, through a hub's readPose too; a sitter with it is a passenger, without it a bench sitter
    const row = packPose(1, 0, 2, 0.5, false, true, null, { bench: 3, slot: 1 }, false, true);
    const kept = readPose(row);
    const c1 = crowdOf();
    c1.place('back', kept!);
    const benchRow = packPose(1, 0, 2, 0.5, false, true, null, { bench: 3, slot: 1 });
    const c1b = crowdOf();
    c1b.place('back', benchRow);
    check('a passenger travels as the PILLION bit with the sit bit (no bench), kept by a hub, read back as on a back seat', kept !== null && (kept[4] & PILLION) !== 0 && (kept[4] & 2) !== 0 && readSeat(kept[4]) === null && c1.people.get('back')!.pillion && !c1b.people.get('back')!.pillion);

    // every screen seats the passenger on the bike it draws: at speed, with their own reports lagging a metre and more behind, never a frame off
    const c2 = crowdOf();
    let x = 0;
    let z = 0;
    let yaw = 0;
    ride(c2, x, z, yaw);
    for (let i = 0; i < 30; i++) c2.step(dt);
    let worst = 0;
    let paired = 0;
    const lagged: Array<[number, number]> = [];
    for (let i = 0; i < 240; i++) {
      yaw += 0.6 * dt; // a long left turn at 5.4 u/s
      const [fx, fz] = fwd(yaw);
      x += fx * 5.4 * dt;
      z += fz * 5.4 * dt;
      lagged.push([x, z]);
      if (i % 6 === 0) ride(c2, x, z, yaw);
      // the passenger reports where it seats itself from a rider it hears 0.25 s late
      const [lx, lz] = lagged[Math.max(0, lagged.length - 16)];
      const b = bikeUnder(lx, lz, yaw - 0.6 * 0.25, { x: 0, z: 0 });
      const own = carrierSeat(b.x, b.z, yaw - 0.15, { x: 0, z: 0, yaw: 0 });
      if (i % 6 === 3) c2.place('back', packPose(own.x, -0.01, own.z, own.yaw, false, true, null, null, false, true));
      c2.step(dt);
      const r = c2.people.get('rider')!;
      const p = c2.people.get('back')!;
      if (p.pillionOf === 'rider') {
        paired++;
        const want = carrierSeat(...Object.values(bikeUnder(r.x, r.z, r.yaw, { x: 0, z: 0 })) as [number, number], r.yaw, { x: 0, z: 0, yaw: 0 });
        worst = Math.max(worst, Math.hypot(p.x - want.x, p.z - want.z), Math.abs(Math.atan2(Math.sin(p.yaw - want.yaw), Math.cos(p.yaw - want.yaw))));
      }
    }
    check('others see the passenger on the rider\'s carrier every frame, at speed and through a turn, though their own reports lag behind', paired >= 235 && worst < 1e-9, `paired ${paired} of 240 frames, off by ${worst.toExponential(1)} at most`);

    // the rider's own screen: the passenger on its own bike as drawn (bikeLive.pose), whatever their reports say
    const c3 = crowdOf();
    const me = { x: 4, z: -3, yaw: 1.1 };
    const mySeat = carrierSeat(me.x, me.z, me.yaw, { x: 0, z: 0, yaw: 0 });
    c3.place('back', packPose(mySeat.x - 0.9, -0.01, mySeat.z + 0.4, mySeat.yaw, false, true, null, null, false, true));
    c3.step(dt, me);
    const mine = c3.myPassenger();
    const onMine = mine !== null && mine.id === 'back' && mine.pillionOf === ME && Math.hypot(mine.x - mySeat.x, mine.z - mySeat.z) < 1e-9;
    // off this screen's bike (the rider got off), nobody is seated on it
    c3.step(dt, null);
    check('the rider\'s own screen seats the passenger on its own bike as drawn, and on nothing once it is off', onMine && c3.myPassenger() === null && c3.people.get('back')!.pillionOf === null);

    // never pushed off: the rider and their passenger are not solid to each other while together and for HOP.grace after; others still are
    const c4 = crowdOf();
    ride(c4, 0, 0, 0);
    c4.place('walker', packPose(0.3, 0, -0.9, 0, false, false));
    for (let i = 0; i < 30; i++) c4.step(dt);
    const r4 = c4.people.get('rider')!;
    const s4 = carrierSeat(...Object.values(bikeUnder(r4.x, r4.z, r4.yaw, { x: 0, z: 0 })) as [number, number], r4.yaw, { x: 0, z: 0, yaw: 0 });
    const out = { x: 0, z: 0 };
    const all = [...c4.people.values()].filter((p) => p.id !== 'back');
    const shove = Math.hypot(...Object.values(holdApart(s4.x, 0, s4.z, all.filter((p) => p.id === 'rider'), false, dt, 0.3, out)) as [number, number]);
    pairWith('rider', 100);
    const list: typeof all = [];
    solidOthers(all, 100.5, list);
    const exempt = !list.some((p) => p.id === 'rider') && list.some((p) => p.id === 'walker');
    const held = Math.hypot(...Object.values(holdApart(s4.x, 0, s4.z, list.filter((p) => p.id === 'rider'), false, dt, 0.3, out)) as [number, number]);
    const walkerPush = Math.hypot(...Object.values(holdApart(0.3, 0, -0.55, list, false, dt, 0.3, out)) as [number, number]);
    solidOthers(all, 100 + HOP.grace + 0.1, list);
    const after = list.some((p) => p.id === 'rider');
    pillionPair.partner = '';
    pillionPair.until = -Infinity;
    check('separation never kicks a passenger off: rider and passenger are exempt together and for a moment after, everyone else stays solid', shove > 0 && held === 0 && exempt && walkerPush > 0 && after, `without the exemption a ${(shove * 60).toFixed(2)} u/s push; with it none; walker still pushes; solid again ${HOP.grace} s after`);

    // never stuck: the rider getting off, going in (away) or leaving the channel steps the passenger down beside the cycle, clear of the rider
    const c5 = crowdOf();
    ride(c5, 0, 0, 0);
    for (let i = 0; i < 30; i++) c5.step(dt);
    const holds = riderHolds(c5.people.get('rider'));
    c5.place('rider', packPose(0, 0, 0, 0, false, false));
    const off = riderHolds(c5.people.get('rider'));
    ride(c5, 0, 0, 0);
    c5.place('rider', [0, 0, 0, 0, RIDE | 4]);
    const away = riderHolds(c5.people.get('rider'));
    c5.roster([{ id: 'back', card: readCard({ name: 'Divya' }) }]);
    const gone = riderHolds(c5.people.get('rider'));
    const b5 = bikeUnder(0, 0, 0, { x: 0, z: 0 });
    const step = stepOffSpot(b5.x, b5.z, 0, { x: 0, z: 0 });
    const seat5 = carrierSeat(b5.x, b5.z, 0, { x: 0, z: 0, yaw: 0 });
    const fromRider = Math.hypot(step.x, step.z);
    const fromSeat = Math.hypot(step.x - seat5.x, step.z - seat5.z);
    // Instagram's and Facebook's own browsers (a bio link): the ⛶ button explains how to get landscape instead of doing nothing
    const uas = {
      instagramIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.25.86 (iPhone14,5; iOS 17_4; en_IN; en; scale=3.00; 1170x2532; 600312135)',
      instagramAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 Instagram 329.0.0.41.93 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; en_IN; 594876393)',
      facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/459.0.0.39.106;FBBV/583409418;FBDV/iPhone14,5]',
      chrome: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
      safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    };
    const inApp = isInAppBrowser(uas.instagramIos) && isInAppBrowser(uas.instagramAndroid) && isInAppBrowser(uas.facebook) && !isInAppBrowser(uas.chrome) && !isInAppBrowser(uas.safari);
    const helpCopy = [COPY.general, COPY.local].every((x) => x.screen.inApp.includes('⋮') && /external browser/i.test(x.screen.inApp) && [x.screen.turn, x.screen.copy, x.screen.copied, x.screen.copyFail, x.screen.close].every((t) => t.length > 0) && x.screen.copy.length <= 12);
    const css = readFileSync('src/index.css', 'utf8');
    check('Instagram and Facebook in-app browsers are told how to get landscape (⋮, Open in external browser, Copy Link) in both voices; Chrome and Safari are not', inApp && helpCopy && css.includes('.screen-help {'));

    // the in-app test never catches an ordinary browser: phones and desktops, Chrome, Edge, Safari, Firefox, Samsung Internet, Chrome on
    // iPhone; and it still catches Facebook's Android browser and Messenger
    const plain = {
      chromeDesktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      edgeDesktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      edgeAndroid: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.2903.87',
      safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
      safariIpad: 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
      chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
      firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
      firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
      samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
      empty: '',
    };
    const plainOk = Object.values(plain).every((ua) => !isInAppBrowser(ua));
    const fbAndroid = 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/459.0.0.48.109;]';
    const messenger = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/459.0.0.40.109;FBBV/583409418]';
    check('the in-app browser test matches only Instagram and Facebook: Chrome, Edge, Safari, Firefox, Samsung Internet (phone and desktop) never', plainOk && isInAppBrowser(fbAndroid) && isInAppBrowser(messenger), Object.entries(plain).filter(([, ua]) => isInAppBrowser(ua)).map(([k]) => k).join(', '));

    // Play asks for full screen inside the tap: the title screen calls onTap before its fade timer, App requests full screen there and not
    // in onEnter (after the timer, where browsers refuse it)
    const title = readFileSync('src/ui/title/TitleScreen.tsx', 'utf8');
    const goBody = title.slice(title.indexOf('const go = '), title.indexOf('const choose = '));
    const appSrc = readFileSync('src/App.tsx', 'utf8');
    const tapBody = appSrc.slice(appSrc.indexOf('onTap={() => {'), appSrc.indexOf('onEnter={(updated, to) => {'));
    const enterBody = appSrc.slice(appSrc.indexOf('onEnter={(updated, to) => {'), appSrc.indexOf('<SpawnModal'));
    const tapFirst = goBody.includes('onTap();') && goBody.indexOf('onTap();') < goBody.indexOf('setTimeout') && !/await|\.then\(/.test(goBody.slice(0, goBody.indexOf('onTap();')));
    check('Play asks for full screen inside the tap itself, before the title fade\'s timer (TitleScreen onTap; App\'s onEnter asks nothing)', tapFirst && tapBody.includes('fullscreenOnTouch(') && tapBody.includes('sfx.unlock()') && !enterBody.includes('fullscreenOnTouch('));

    // enterFullscreen: the request goes out synchronously, with or without the navigationUI option; a landscape lock that throws or rejects
    // never stops it and never escapes
    pending.push((async () => {
      const g = globalThis as any;
      const d = g.document;
      const hadScreen = 'screen' in g;
      const oldScreen = g.screen;
      const run = async (opts: { optionThrows?: boolean; lock: 'throws' | 'rejects' | 'none' }) => {
        const log: string[] = [];
        d.fullscreenElement = null;
        d.documentElement = {
          requestFullscreen: (o?: { navigationUI?: string }) => {
            if (o && opts.optionThrows) throw new TypeError('no options here');
            log.push(o?.navigationUI === 'hide' ? 'request:hide' : 'request');
            d.fullscreenElement = d.documentElement;
            return Promise.resolve();
          },
        };
        g.screen = {
          orientation: {
            lock: () => {
              log.push('lock');
              if (opts.lock === 'throws') throw new Error('NotSupportedError');
              return opts.lock === 'rejects' ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve();
            },
          },
        };
        let threw = false;
        try {
          enterFullscreen();
        } catch {
          threw = true;
        }
        const sync = [...log];
        for (let i = 0; i < 5; i++) await Promise.resolve();
        return { threw, sync, log };
      };
      const unhandled: unknown[] = [];
      const onUnhandled = (e: unknown) => unhandled.push(e);
      process.on('unhandledRejection', onUnhandled);
      try {
        const a = await run({ lock: 'throws' });
        const b = await run({ lock: 'rejects' });
        const c = await run({ optionThrows: true, lock: 'none' });
        await new Promise((r) => setTimeout(r, 20));
        const ok = !a.threw && !b.threw && !c.threw && a.sync.join() === 'request:hide' && b.sync.join() === 'request:hide' && c.sync.join() === 'request' &&
          a.log.join() === 'request:hide,lock' && b.log.join() === 'request:hide,lock' && c.log.join() === 'request,lock' && unhandled.length === 0;
        check('full screen is requested synchronously in the gesture, and a refused landscape lock (thrown or rejected) never stops or breaks it', ok, `${a.log.join('>')} | ${b.log.join('>')} | ${c.log.join('>')}${unhandled.length ? ` | ${unhandled.length} unhandled` : ''}`);
      } finally {
        process.off('unhandledRejection', onUnhandled);
        delete d.fullscreenElement;
        delete d.documentElement;
        if (hadScreen) g.screen = oldScreen;
        else delete g.screen;
      }
    })());

    check('the passenger is never stuck: a rider who gets off, goes away or leaves drops them, and they step down beside the cycle, clear of the rider', holds && !off && !away && !gone && fromRider > SPACE.gap + 0.05 && fromSeat > 0.6 && fromSeat < 1.2 && step.x > 0, `step ${fromSeat.toFixed(2)} from the seat, ${fromRider.toFixed(2)} from the rider (solid at ${SPACE.gap})`);
  }
    // a handshake played through as every screen sees it: held out, met by the one in front, pumped, then over; a stranger's yes or an old
    // one meets nothing
    const show = (): GreetShow => ({ kind: null, amount: 0, together: false, t: 0, partner: null });
    const a: GreetPerson = { x: 0, z: 0, said: OFFER.shake, saidAgo: 0.6 };
    const b: GreetPerson = { x: GREET.gap, z: 0, said: 3, saidAgo: 20 };
    const far: GreetPerson = { x: 6, z: 0, said: YES.shake, saidAgo: 0.2 };
    const held = greetShow(a, [b, far], show());
    const heldOk = held.kind === 'shake' && held.amount > 0.99 && !held.together && held.partner === null;
    b.said = YES.shake;
    b.saidAgo = 0.3;
    a.saidAgo = 2;
    const metA = greetShow(a, [b, far], show());
    const metB = greetShow(b, [a, far], show());
    const metOk = metA.together && metA.partner === b && Math.abs(metA.t - 0.3) < 1e-9 && metA.amount > 0.6 && metB.together && metB.partner === a && metB.kind === 'shake';
    b.saidAgo = GREET.together.shake + 0.1;
    a.saidAgo = GREET.together.shake + 1;
    const overOk = greetShow(a, [b], show()).amount === 0 && greetShow(b, [a], show()).amount === 0;
    // a yes from before the offer, or a fist bump's yes, does not meet a handshake
    b.saidAgo = 3;
    a.saidAgo = 1;
    const oldYes = !greetShow(a, [b], show()).together;
    b.said = YES.bump;
    b.saidAgo = 0.2;
    const otherKind = !greetShow(a, [b], show()).together;
    a.saidAgo = GREET.offer + 0.1;
    const lapsed = greetShow(a, [], show()).amount === 0;
    // a selfie offer holds no hand out; the guest's yes is a wave
    const host: GreetPerson = { x: 0, z: 0, said: OFFER.selfie, saidAgo: 3 };
    const guest: GreetPerson = { x: 0.6, z: -0.1, said: YES.selfie, saidAgo: 1 };
    const selfieOk = greetShow(host, [], show()).amount === 0 && greetShow(guest, [host], show()).amount > 0.99 && greetShow(guest, [host], show()).partner === host;
    // where the one who meets it stands: the gap in front of the offerer, turned to them; beside a selfie's host on the lens side
    const spot = meetSpot('shake', { x: 3, z: 0 }, { x: 0, z: 0, yaw: 0 }, 0);
    const beside = meetSpot('selfie', { x: 3, z: 3 }, { x: 0, z: 0, yaw: 0 }, 0.4);
    const spotOk = Math.abs(spot.x - GREET.gap) < 1e-9 && Math.abs(spot.z) < 1e-9 && Math.abs(spot.yaw + Math.PI / 2) < 1e-9 && Math.abs(beside.x - GREET.guest.side) < 1e-9 && beside.z < 0 && beside.yaw < 0.4 && beside.yaw > -0.3;
    check('a handshake plays out the same on every screen: the hand held out, met by the yes in front of it, pumped, then down; old, far or other yeses meet nothing; a selfie guest waves beside the host', heldOk && metOk && overOk && oldYes && otherKind && lapsed && selfieOk && spotOk, `held ${heldOk} met ${metOk} over ${overOk} old ${oldYes} other ${otherKind} lapsed ${lapsed} selfie ${selfieOk} spot ${spotOk}`);
  }
  const peeks = ['gate-sprint', 'surprise-viva', 'bora-drive', 'dept-turf', 'canteen-rush'];
  check('the board announces five sneak peeks, each in both voices and none of them startable', peeks.every((id) => { const x = getActivity(id); return x?.status === 'soon' && !x.Scene && x.title.general !== x.title.local && x.pitch.general !== x.pitch.local; }));
}

// ================================================================ Campus security
console.log('\n== Campus security ==');
{
  const today = '2026-12-11';
  const tomorrow = '2026-12-12';
  // ---- Posts and patrol: free ground, inside the walkable area, inside the sphere each mesh is culled by
  const postFaults: string[] = [];
  for (const [i, g] of GUARDS.entries()) {
    const steps: Array<[number, number]> = [];
    const loop = patrolSeconds(g) || 1;
    for (let t = 0; t < loop; t += 0.25) {
      const p = guardPose(g, t);
      steps.push([p.x, p.z]);
      if (![p.x, p.z, p.yaw, p.look].every(Number.isFinite)) postFaults.push(`${g.id}: pose not finite at ${t.toFixed(1)} s`);
    }
    for (const [x, z] of steps) {
      const hit = hitAt(x, z, 0.3);
      if (hit) postFaults.push(`${g.id} walks into ${hit} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      if (!inWalkable(x, z, 1)) postFaults.push(`${g.id} leaves the walkable area at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      if (!GUARD_BOUNDS[i].containsPoint(new THREE.Vector3(x, 1, z))) postFaults.push(`${g.id} leaves his culling sphere`);
      if (!walkable.some(([wx, wz]) => Math.hypot(wx - x, wz - z) < 1.2)) postFaults.push(`${g.id} stands where nobody can walk up to him`);
    }
    if (MOCK_NPC_ROSTER.some((n) => steps.some(([x, z]) => Math.hypot(n.homeAnchor[0] - x, n.homeAnchor[2] - z) < n.roamRadius + 0.9))) postFaults.push(`${g.id} walks through a student`);
  }
  check('every guard stands, and the patrol walks, on free ground anyone can reach', postFaults.length === 0, [...new Set(postFaults)].slice(0, 4).join('; ') || `${GUARDS.length} guards, patrol round ${patrolSeconds(guardById('ground')).toFixed(0)} s`);

  // ---- The gate cone covers the whole way in, and the spawn; it never reaches past the arch into campus where the check runs
  const gate = guardById('gate');
  const missedLane: string[] = [];
  for (let x = -GATE_LINE.halfWidth + 0.4; x <= GATE_LINE.halfWidth - 0.4; x += 0.4) {
    for (const z of [GATE_LINE.outside + 1.0, GATE_LINE.outside + 2.2]) if (!inCone(gate.x, gate.z, gate.yaw - gate.sweep, gate.range, gate.half, x, z) || !inCone(gate.x, gate.z, gate.yaw + gate.sweep, gate.range, gate.half, x, z)) missedLane.push(`(${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  const spawnSeen = inCone(gate.x, gate.z, gate.yaw, gate.range, gate.half, PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2]);
  check('the gate guard sees the whole way in from the road (the cabin and the sign wall close the sides), and the spawn', missedLane.length === 0 && spawnSeen && hitAt(gate.x, gate.z, 0.3) === null, missedLane.slice(0, 4).join(' ') || `${gate.range} units, ${(THREE.MathUtils.radToDeg(gate.half) * 2).toFixed(0)} degrees`);

  // ---- The gate, played through: asked on arrival, walked past, complied, the bag gag, and travel by map
  const run = (w: GuardWatch, from: [number, number], to: [number, number], seconds: number, idWorn = false, extra: Partial<WatchInput> = {}) => {
    const events: WatchEvent[] = [];
    const n = Math.max(1, Math.round(seconds * 30));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      events.push(...w.tick({ dt: 1 / 30, x: from[0] + (to[0] - from[0]) * k, z: from[1] + (to[1] - from[1]) * k, idWorn, tier: 'mid', hour: 10, roaming: true, ...extra }));
    }
    return events;
  };
  const types = (e: WatchEvent[]) => e.map((x) => x.type);
  const spawn: [number, number] = [PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2]];
  const inside: [number, number] = [0, GATE_LINE.inside - 3];
  let w = new GuardWatch();
  const arrive = run(w, spawn, spawn, 1.6);
  const skipped = run(w, spawn, inside, 1.2);
  const asked = types(arrive).includes('gate-check') && w.checking === false && types(skipped).includes('gate-skip');
  w = new GuardWatch();
  run(w, spawn, spawn, 1.6);
  const remind = run(w, spawn, spawn, GATE_GRACE + 0.5);
  const answer = w.comply(0.9);
  const through = run(w, spawn, inside, 1.2, true);
  const complied = types(remind).includes('gate-remind') && answer.some((e) => e.type === 'id-on' && e.gate && !e.dug) && !types(through).includes('gate-skip');
  w = new GuardWatch();
  run(w, spawn, spawn, 1.6);
  const dig = w.comply(0.05);
  const searched = run(w, spawn, spawn, DIG_SECONDS + 0.2);
  const gag = dig[0]?.type === 'dig' && searched.some((e) => e.type === 'id-on' && e.dug && e.gate);
  w = new GuardWatch();
  run(w, spawn, spawn, 1.6);
  const travelled = run(w, [12, -60], [12, -60], 0.5);
  const map = types(travelled).includes('gate-clear') && !types(travelled).includes('gate-skip');
  w = new GuardWatch();
  const early = run(w, spawn, spawn, 0.5);
  const leaving = new GuardWatch();
  run(leaving, inside, inside, 1);
  const out = run(leaving, inside, [0, 17], 1.5);
  const fair = !types(early).includes('gate-check') && !types(out).includes('gate-check');
  w = new GuardWatch();
  const greeted = run(w, spawn, spawn, 1.6, true, { tier: 'high' });
  const salute = greeted.some((e) => e.type === 'greet' && e.guard === 'gate' && e.tier === 'high') && !types(greeted).includes('gate-check');
  check('the gate asks once on the way in, waits without holding anyone, and minds only those who walk past', asked && complied && map && fair && salute, `walk past ${asked}, comply ${complied}, travel ${map}, settle and walk out ${fair}, salute ${salute}`);
  check('now and then the ID is found under the lab record after a search of the bag', gag);

  // ---- The parking guard: catches a player in plain sight, not one behind a car, not one with the ID; the horn widens his cone
  const park = guardById('parking');
  const ahead: [number, number] = [park.x + Math.sin(park.yaw) * 7, park.z + Math.cos(park.yaw) * 7];
  w = new GuardWatch();
  const plain = run(w, ahead, ahead, park.catchSeconds * 2);
  const caught = types(plain).filter((t) => t === 'caught').length === 1 && types(plain).includes('spotting');
  // a spot hidden behind a parked car from his post
  const why: string[] = [];
  const tucked = (() => {
    for (const b of PARKING_BLOCKERS) for (const behind of [0.9, 1.1, 1.3, 1.6, 2.0]) for (const side of [0, -0.4, 0.4, -0.8, 0.8]) {
      const dx = b.x - park.x;
      const dz = b.z - park.z;
      const d = Math.hypot(dx, dz);
      const p: [number, number] = [park.x + (dx / d) * (d + behind) - (dz / d) * side, park.z + (dz / d) * (d + behind) + (dx / d) * side];
      if (d + behind > park.range - 0.5 || !inCone(park.x, park.z, park.yaw, park.range, park.half * 0.8, ...p)) continue;
      if (!hiddenFrom(park, park.x, park.z, ...p)) continue;
      const hit = hitAt(...p, 0.3);
      if (hit) {
        why.push(`${hit} at (${p[0].toFixed(1)}, ${p[1].toFixed(1)})`);
        continue;
      }
      return p;
    }
    return null;
  })();
  w = new GuardWatch();
  const ducked = tucked ? run(w, tucked, tucked, 8) : [];
  w = new GuardWatch();
  const shown = run(w, ahead, ahead, 8, true);
  w = new GuardWatch();
  // beyond his usual reach, on a bearing no car blocks
  const far: [number, number] = [park.x + Math.sin(park.yaw - 0.3) * park.range * 1.2, park.z + Math.cos(park.yaw - 0.3) * park.range * 1.2];
  const quiet = run(w, far, far, 4);
  w.honkAlert();
  const alarmed = run(w, far, far, 6);
  const stealth = caught && !!tucked && !types(ducked).includes('caught') && !types(shown).includes('caught') && types(shown).includes('greet') && !types(quiet).includes('spotting') && types(alarmed).includes('caught');
  const blocks = segmentHits(-5, 0, 5, 0, { x: 0, z: 0, rot: 0.4, hw: 0.75, hl: 1.68 }) && !segmentHits(-5, 3, 5, 3, { x: 0, z: 0, rot: 0, hw: 0.75, hl: 1.68 });
  check('West Parking: caught in plain sight, hidden behind a car, waved through with the ID, and the horn makes him look further', stealth && blocks && ALERT_REACH > 1 && CAUGHT_COOLDOWN >= 15, `caught ${caught}, ducked ${tucked ? !types(ducked).includes('caught') : `no spot: ${why.slice(0, 3).join(', ')}`}, ID ${!types(shown).includes('caught')}, horn ${types(alarmed).includes('caught')}`);

  // ---- The ground patrol only hunts during class hours, and comes round to a player who waits in his path
  const ground = guardById('ground');
  const onPath: [number, number] = [ground.patrol![0][0] + 0.2, (ground.patrol![0][1] + ground.patrol![1][1]) / 2];
  w = new GuardWatch();
  const lesson = run(w, onPath, onPath, patrolSeconds(ground), false, { hour: 11 });
  w = new GuardWatch();
  const evening = run(w, onPath, onPath, patrolSeconds(ground), false, { hour: 18 });
  check('the Sports Ground patrol catches bunkers in class hours and lets the evening crowd be', types(lesson).includes('caught') && !types(evening).includes('caught') && CLASS_HOURS[0] < CLASS_HOURS[1], `${types(lesson).filter((t) => t === 'caught').length} catches in one round at 11:00`);

  // ---- Campus Conduct: starts at 75, limits per day, clamps, a new day takes the ID off, the Model Student bonus, old saves
  let p = emptyProgress();
  const startsRight = p.conduct.score === CONDUCT_START && conductTier(CONDUCT_START) === 'mid' && conductTier(CONDUCT_HIGH) === 'high' && conductTier(CONDUCT_LOW - 1) === 'low';
  const r1 = wearId(p, today, 'gate-id');
  const r2 = wearId(removeId(r1.next, today, 'outside').next, today, 'gate-id');
  const once = r1.next.conduct.score === CONDUCT_START + 5 && r2.next.conduct.score === CONDUCT_START + 5 && r2.events.length === 0 && idWornOn(r2.next, today) && !idWornOn(r2.next, tomorrow);
  p = r1.next;
  for (let i = 0; i < 12; i++) p = changeConduct(p, today, 'gate-skip').next;
  const floor = p.conduct.score === 0;
  for (let i = 0; i < 30; i++) p = changeConduct(p, tomorrow, 'caught').next;
  const capped = p.conduct.counts.caught === CONDUCT_RULES.caught.perDay;
  const back = changeConduct(p, today, 'paper'); // a clock set back
  const kept = parseProgress(JSON.parse(JSON.stringify(r1.next)));
  const old = parseProgress({ coins: 50 });
  const bent = parseProgress({ conduct: { score: 900, counts: { caught: 3, nonsense: 4 }, day: 'yesterday', idDay: today } });
  const saved = JSON.stringify(kept.conduct) === JSON.stringify(r1.next.conduct) && old.conduct.score === CONDUCT_START && bent.conduct.score === 100 && Object.keys(bent.conduct.counts).length === 0 && bent.conduct.idDay === today;
  let rich = emptyProgress();
  rich = { ...rich, conduct: { ...rich.conduct, score: 90 } };
  const bonus1 = claimModelBonus(rich, today);
  const bonus2 = claimModelBonus(bonus1.next, today);
  const bonus = bonus1.next.coins === MODEL_BONUS_COINS && bonus2.next === bonus1.next && claimModelBonus(emptyProgress(), today).events.length === 0;
  const unhook = removeId(r1.next, today, 'seen').next.conduct.score === CONDUCT_START + 5 + CONDUCT_RULES['unhook-seen'].delta && removeId(r1.next, today, 'outside').next.conduct.score === CONDUCT_START + 5;
  check('Campus Conduct: starts at 75, pays once a day, clamps to 0..100 and survives a reload', startsRight && once && floor && capped && back.next === p && saved && bonus && unhook, `once ${once}, clamp ${floor}, caps ${capped}, saves ${saved}, bonus ${bonus}, unhook ${unhook}`);

  // ---- Their arms, and the copy
  const G = guardGestures();
  const armFaults = Object.entries(G).flatMap(([g, [l, r]]) => [l, r].filter((a) => a && Object.values(a).some((v) => !Number.isFinite(v))).map(() => g));
  const lips = new THREE.Vector3(0, JOINT.neck[1] + 0.035, 0.19);
  const blow = handPoint(1, G.whistle[0]!, new THREE.Vector3());
  const brow = handPoint(-1, G.salute[1]!, new THREE.Vector3());
  check('guard arms: every gesture solves, the whistle reaches his lips and the salute his brow', armFaults.length === 0 && blow.distanceTo(lips) < 0.08 && brow.y > 1.5 && GUARD_PART_COUNT * 4 < 128, armFaults.join(', ') || `whistle ${(blow.distanceTo(lips) * 100).toFixed(0)} cm from the lips, ${GUARD_PART_COUNT * 4} uniform vectors`);
  const lines = [COPY.general, COPY.local].flatMap((c) => [...Object.values(c.conduct.banner).flat(), c.conduct.meter('boy'), c.conduct.meter('girl'), c.conduct.meter('neutral'), c.guards.check('girl').title, c.hud.spots['wear-id']]);
  check('every guard line and conduct stamp is written, and stamps fit a phone', lines.every((l) => l.trim().length > 0) && Object.values(COPY.local.conduct.banner).flat().every((l) => l.length <= 22) && COPY.local.conduct.meter('girl') !== COPY.local.conduct.meter('boy'), `${lines.length} lines`);
}

// ================================================================ Sit and chill
console.log('\n== Sit and chill ==');
{
  const LANDMARKS: Landmark[] = ['apj', 'pond', 'courtyard', 'canteen', 'park', 'ground'];
  const PARTS: DayPart[] = ['morning', 'day', 'golden', 'night'];
  const faults: string[] = [];
  // every place on every bench: left, middle and right (the sofa has one)
  const PLACES = SEATS.flatMap((b) => Array.from({ length: b.slots }, (_, k) => seatSlot(b, k)));
  for (const seat of PLACES) {
    const name = `${seat.id}#${seat.slot}`;
    if (!drawnAround(seat.x, seat.z, 0.16, seat.top - 0.05, seat.top + 0.05).length) faults.push(`${name}: no bench at ${seat.top.toFixed(2)}`);
    const [sx, sy, sz] = standSpot(seat);
    if (hitAt(sx, sz, BODY, sy) || !walkable.some(([x, z, y]) => Math.hypot(x - sx, z - sz) < 0.5 && Math.abs(y - sy) < 0.15)) faults.push(`${name}: no room to stand up (${hitAt(sx, sz, BODY, sy) ?? 'not reachable'})`);
    const middle = SEATS.find((b) => b.id === seat.id)!;
    if (seat.slot === middle.slot && !walkable.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) < SIT_REACH && spotNear(x, z) === 'sit' && seatNear(x, z) === middle)) faults.push(`${seat.id}: never offers "Sit"`);
  }
  check('every bench is there, offers "Sit" and leaves room to stand up, at each of its places (left, middle, right)', faults.length === 0 && LANDMARKS.every((l) => SEATS.filter((s) => s.landmark === l).length >= 2) && seatNear(0, 15.4) === null, faults.slice(0, 5).join('; ') || `${SEATS.length} seats, ${PLACES.length} places at ${LANDMARKS.length} landmarks`);
  {
    // three places to a bench, the middle the seat itself, side by side along it; the sofa one; an empty bench seats you in the middle, a used
    // one beside the others, a full one not at all; a body's place is found from where it sits
    const bench = SEATS.find((b) => b.id === 'courtyard-nw')!;
    const [l, m, r] = [0, 1, 2].map((k) => seatSlot(bench, k));
    const along = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    const facing = Math.abs((r.x - l.x) * Math.sin(bench.yaw) + (r.z - l.z) * Math.cos(bench.yaw)) < 1e-6;
    const sideBySide = m.x === bench.x && m.z === bench.z && Math.abs(along(l, m) - bench.spacing) < 1e-9 && Math.abs(along(r, m) - bench.spacing) < 1e-9 && facing && l.top === bench.top && standSpot(l)[0] !== standSpot(r)[0];
    const sizes = SEATS.every((b) => (b.landmark === 'vip' ? b.slots === 1 : b.slots === 3 && b.spacing >= 0.45 && b.spacing <= SLOT_SPACING));
    const empty = freeSlot(bench, new Set(), l.x, l.z)?.slot === 1;
    const beside = freeSlot(bench, new Set([1]), l.x + 0.1, l.z)?.slot === 0 && freeSlot(bench, new Set([1]), r.x, r.z)?.slot === 2 && freeSlot(bench, new Set([0, 1]), l.x, l.z)?.slot === 2;
    const full = freeSlot(bench, new Set([0, 1, 2]), m.x, m.z) === null;
    const found = [l, m, r].every((p, k) => slotAt(bench, p.x + 0.1, p.z - 0.1) === k);
    // the place travels in the bits of a place: back the same, and a client before benches had places still sees a student sitting
    const row = readPose(packPose(m.x, 0, m.z, 0, false, true, null, { bench: SEATS.indexOf(bench), slot: 2 }))!;
    const seatBack = readSeat(row[4]);
    const travels = seatBack?.bench === SEATS.indexOf(bench) && seatBack.slot === 2 && (row[4] & 511 & 2) === 2 && readSeat(packPose(0, 0, 0, 0, false, false, null, { bench: 3, slot: 1 })[4]) === null && SEATS.length <= 30;
    const c = new LiveCrowd();
    c.roster([{ id: 'p0', card: readCard({ name: 'Asha' }) }]);
    c.place('p0', row);
    const heard = c.people.get('p0')!.bench === SEATS.indexOf(bench) && c.people.get('p0')!.slot === 2;
    check('a bench seats three side by side: the middle when it is empty, the free place beside whoever is on it, nobody when it is full; the place travels with the pose', sideBySide && sizes && empty && beside && full && found && travels && heard, `side ${sideBySide} sizes ${sizes} empty ${empty} beside ${beside} full ${full} found ${found} travels ${travels} heard ${heard}`);
  }
  {
    // players are solid: the walk bends round a body and slides along the shoulder, never closer than SPACE.gap (dead on too); a seated
    // player is in a walker's way, one on another floor is not; with no way round (a doorway), pressing on squeezes past, solid again once
    // clear. Played as the game does it, at 60 Hz: the hold and the velocity trim, the steered walk, then the controller's step
    // (bvhecctrl: velocity eased toward the walk at its acceleration, 26, then the move)
    const body = (x: number, z: number, sit = false, y?: number) => ({ x, z, y, placed: true, sit, away: false });
    const v2 = { x: 0, z: 0 };
    const walkInto = (z0: number, others: ReturnType<typeof body>[], wall?: (x: number, z: number) => boolean, tie = 0.4, aim?: readonly [number, number]) => {
      let x = -2;
      let z = z0;
      let vx = 0;
      let vz = 0;
      let ground = PLAYER_MOTION.walk;
      let min = Infinity;
      let squeezed = false;
      const sq = newSqueeze();
      const dt = 1 / 60;
      let t = 0;
      let tPast = Infinity;
      for (let after = 0; t < 7 && after < 0.6; t += dt, after += x >= 1.5 ? dt : 0) {
        if (x >= 1.5) tPast = Math.min(tPast, t);
        const touch = touching(x, 0, z, others);
        squeezeStep(sq, dt, true, touching(x, 0, z, others, SPACE.feel), ground < SPACE.stuck);
        squeezed ||= sq.on;
        // holding forward (+x), or making for `aim` (a player heads for the door they mean to go through)
        const al = aim ? Math.hypot(aim[0] - x, aim[1] - z) : 1;
        let wx = aim ? (aim[0] - x) / al : 1;
        let wz = aim ? (aim[1] - z) / al : 0;
        if (!sq.on) {
          holdApart(x, 0, z, others, true, dt, tie, v2);
          x += v2.x;
          z += v2.z;
          if (touch) ({ x: vx, z: vz } = keepOut(x, 0, z, vx, vz, others, tie, v2));
          ({ x: wx, z: wz } = steerAround(x, 0, z, wx, wz, others, tie, v2));
        }
        const wl = Math.hypot(wx, wz);
        const [gx, gz] = wl > 0 ? [(wx / wl) * PLAYER_MOTION.walk, (wz / wl) * PLAYER_MOTION.walk] : [0, 0];
        const [dx, dz] = [gx - vx, gz - vz];
        const dl = Math.hypot(dx, dz);
        const acc = Math.min(1, (26 * dt) / Math.max(dl, 1e-9));
        vx += dx * acc;
        vz += dz * acc;
        const [ox, oz] = [x, z];
        x += vx * dt;
        z += vz * dt;
        if (wall?.(x, z)) {
          if (!wall(ox, z)) {
            x = ox;
            vx = 0;
          } else if (!wall(x, oz)) {
            z = oz;
            vz = 0;
          } else {
            [x, z, vx, vz] = [ox, oz, 0, 0];
          }
        }
        ground += (Math.hypot(x - ox, z - oz) / dt - ground) * (1 - Math.exp(-12 * dt));
        if (!squeezed) for (const o of others) min = Math.min(min, Math.hypot(x - o.x, z - o.z));
      }
      return { past: x >= 1.5, t: tPast, min, squeezed, solidAgain: !sq.on };
    };
    const off = walkInto(0.15, [body(0, 0)]);
    const dead = walkInto(0, [body(0, 0)]);
    const deadOther = walkInto(0, [body(0, 0)], undefined, -2);
    const seated = walkInto(0.1, [body(0, 0, true)]);
    const pair = walkInto(0.05, [body(0, 0.55), body(0, -0.55)]);
    // a doorway 1.1 wide (the capsule's centre keeps 0.32 off its jambs) with somebody standing in it
    const door = walkInto(0.05, [body(0, 0)], (x, z) => Math.abs(x) < 0.25 + PLAYER_MOTION.radius && Math.abs(z) > 0.55 - PLAYER_MOTION.radius, 0.4, [3, 0]);
    const solid = [off, dead, deadOther, seated].every((r) => r.past && r.t < 3 && r.min > SPACE.gap - 0.02 && !r.squeezed);
    // nobody fits between two shoulder to shoulder: round them, or squeeze through, never into them
    const crowded = pair.past && (pair.squeezed || pair.min > SPACE.gap - 0.02);
    const doorway = door.past && door.squeezed && door.solidAgain && door.t < 5;
    // another floor is not in the way; the velocity keeps what goes along; the hold's steps
    const upstairs = steerAround(0, 0, 0.3, -1, 0, [body(0, 0, false, 3)], 0, v2).x === -1;
    const along = keepOut(0.6, 0, 0, -2, 1, [body(0, 0)], 0, v2);
    const trimmed = along.x === 0 && along.z === 1;
    const walkStep = Math.hypot(...Object.values(holdApart(0.05, 0, 0, [body(0, 0)], true, 1 / 60, 0, v2)));
    const standStep = Math.hypot(...Object.values(holdApart(0.05, 0, 0, [body(0, 0)], false, 1 / 60, 0, v2)));
    const steps = Math.abs(walkStep - SPACE.step) < 1e-9 && SPACE.step < PLAYER_MOTION.radius / 2 && standStep <= (SPACE.speed / 60) + 1e-9 && standStep > 0 && SPACE.speed < PLAYER_MOTION.walk / 2;
    // a handshake stands at the solid distance (no overlap, no push), and bench places sit wider than a body (shoulders 0.42 across)
    const handshake = GREET.gap >= SPACE.gap;
    const benches = SEATS.every((b) => b.slots === 1 || b.spacing >= 0.46);
    check('players are solid: the walk slides round a body (dead on as well), never closer than 0.8 m; a seated player is in the way, one upstairs is not; a doorway squeezes past and is solid again after; a frame\'s hold stays under the capsule\'s radius',
      solid && crowded && doorway && upstairs && trimmed && steps && handshake && benches,
      `min ${[off, dead, deadOther, seated].map((r) => r.min.toFixed(3)).join('/')} (gap ${SPACE.gap}), past in ${[off, dead, deadOther, seated].map((r) => r.t.toFixed(2)).join('/')} s, pair ${pair.past}/${pair.squeezed}, door ${door.past}/${door.squeezed}/${door.t.toFixed(2)} s, upstairs ${upstairs}, trimmed ${trimmed}, steps ${walkStep.toFixed(3)}/${standStep.toFixed(4)}, handshake ${handshake}, benches ${benches}`);
  }

  const world = new THREE.Mesh(campus.collider, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const at = new THREE.Vector3();
  const shots: string[] = [];
  for (const seat of PLACES) for (const aspect of [0.45, 0.56, 0.75, 1, 1.33, 1.78, 2.2]) {
    const shot = seatShot(seat, aspect);
    const { position: p } = shot;
    const name = `${seat.id}#${seat.slot} at ${aspect}`;
    const cam = new THREE.PerspectiveCamera(shot.fov, aspect, 0.12, 900);
    cam.position.copy(p);
    cam.quaternion.copy(shot.quaternion);
    cam.updateMatrixWorld();
    if (hitAt(p.x, p.z, 0.25, p.y - 0.2, 0) || p.y < seat.floor + 1) shots.push(`${name}: camera inside ${hitAt(p.x, p.z, 0.25, p.y - 0.2, 0) ?? 'the ground'}`);
    if (everyPlant.some((plan) => canopiesOf(plan).some((c) => Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < c.r) || plan.shrubs.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 0.5 * b.s + 0.3))) shots.push(`${name}: camera in the leaves`);
    const head = at.set(seat.x, seat.top + SEATED_LIFT + AVATAR_HEIGHT - 0.15, seat.z).clone();
    const ray = head.clone().sub(p);
    const far = ray.length();
    if (new THREE.Raycaster(p, ray.normalize(), 0, far - 0.3).intersectObject(world).length) shots.push(`${name}: something hides the player`);
    const seen = head.project(cam);
    if (Math.abs(seen.x) > 0.72 || seen.y > 0.5 || seen.y < -0.75) shots.push(`${name}: player at ${seen.x.toFixed(2)}, ${seen.y.toFixed(2)}`);
    for (const npc of MOCK_NPC_ROSTER) if (Math.hypot(npc.homeAnchor[0] - p.x, npc.homeAnchor[2] - p.z) - npc.roamRadius < 1.1) shots.push(`${name}: ${npc.name} stands in front of the camera`);
  }
  check('every seat has a clear picture with the player in it, from every place on it, on phones and wide screens', shots.length === 0, [...new Set(shots)].slice(0, 12).join('; ') || `${PLACES.length} places on 7 screens`);

  const lines: string[] = [];
  for (const [name, c] of Object.entries(COPY)) for (const landmark of LANDMARKS) for (const part of PARTS) {
    const own = linesFor(c, landmark, part);
    if (own.length < 4 || new Set(own.map((l) => l.text)).size !== own.length) lines.push(`${name}/${landmark}/${part}: ${own.length} lines`);
    for (const l of own) if (!l.text.trim() || l.text.length > 84 || readingTime(l.text) < l.text.length / 16) lines.push(`${name}/${landmark}/${part}: "${l.text}" is too long to read`);
  }
  const total = LANDMARKS.reduce((n, l) => n + Object.values(COPY.local.scenic.lines[l]).flat().length, 0);
  check('every landmark has lines for every hour in both voices, short enough to read', lines.length === 0, lines.slice(0, 4).join('; ') || `${total} per voice`);

  const clips = new Set(LANDMARKS.flatMap((l) => [...PARTS, 'any' as const].flatMap((g) => COPY.general.scenic.lines[l][g].flatMap((_, i) => [voiceClipId(l, g, i, 'general'), voiceClipId(l, g, i, 'local')]))));
  const strays = Object.keys(VOICE_CLIPS).filter((k) => !clips.has(k));
  check('every recorded voice belongs to a subtitle', strays.length === 0, strays.join(', ') || `${Object.keys(VOICE_CLIPS).length} clips recorded so far`);

  const order = Array.from({ length: 24 * 60 }, (_, i) => dayPartOf(i / 60));
  const changes = order.filter((d, i) => d !== order[(i + order.length - 1) % order.length]).length;
  check('the hours of a day fall into four parts', changes === 4 && dayPartOf(7) === 'morning' && dayPartOf(13) === 'day' && dayPartOf(17.5) === 'golden' && dayPartOf(21) === 'night' && dayPartOf(2) === 'night');
  const mixes = LANDMARKS.flatMap((l) => PARTS.map((part) => ({ l, part, mix: soundscape(l, part) })));
  check('crickets only from dusk, birds only by day, water only at the pond, and a breeze everywhere', mixes.every(({ l, part, mix }) =>
    (mix.crickets > 0) === (part === 'golden' || part === 'night') && (mix.birds > 0) === (part !== 'night') && (mix.water > 0) === (l === 'pond') && mix.breeze > 0 && Object.values(mix).every((v) => v >= 0 && v <= 1)), `${mixes.length} soundscapes`);

  // ---- The friend at the bench
  const bala = MOCK_NPC_ROSTER.find((n) => n.id === CHALLENGER_ID)!;
  const apj = DISTRICTS.find((d) => d.id === 'main_block')!;
  const g = new Greeter();
  const guest = { x: apj.teleportPos[0], z: apj.teleportPos[2] };
  let waved = 0;
  let arm = 0;
  for (let i = 0; i < 60 * 8; i++) {
    const before = g.wave;
    g.update(1 / 60, guest);
    if (before < 0.5 && g.wave >= 0.5) waved++;
    arm = Math.max(arm, g.wave);
  }
  const facing = Math.abs(Math.sin(g.yaw - Math.atan2(guest.x - RIVAL_SPOT[0], guest.z - RIVAL_SPOT[2])));
  for (let i = 0; i < 60 * 3; i++) g.update(1 / 60, null);
  check('a friend stands at the pen bench, turns to whoever comes to APJ Space and waves', bala.opens === 'pens' && Math.hypot(bala.homeAnchor[0] - PEN_BENCH.x, bala.homeAnchor[2] - PEN_BENCH.z) < 2 && waved >= 2 && arm > 0.95 && facing < 0.02 && g.wave < 0.01, `${waved} waves in 8 s`);
  check('nobody is called over through the compound wall or from the courtyard', isGreeted(guest.x, guest.z) && isGreeted(...apjPoint(3, 1)) && !isGreeted(PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2]) && !isGreeted(30, 17) && !isGreeted(0, 7));
  const pose3 = createAvatarMesh([bala.look, bala.look]);
  setAvatarWave(pose3, 0, 1);
  setAvatarSit(pose3, 1, 1);
  const posed = pose3.geometry.getAttribute('iPose');
  check('waving and sitting reach the avatar, and the mesh stays within 16 vertex attributes', posed.getY(0) === 1 && posed.getZ(0) === 0 && posed.getZ(1) === 1 && posed.getX(0) === 1 && Object.keys(pose3.geometry.attributes).length + 4 <= 16, `${Object.keys(pose3.geometry.attributes).length} and the instance matrix`);

  // ---- What poked through the rival's white shirt: every point of a strap on the chest has to lie outside the faceted shirt
  const body = pose3.geometry;
  const part = body.getAttribute('part');
  const pos = body.getAttribute('position');
  const idx = body.index!;
  const strap: THREE.Vector3[] = [];
  const shirt: THREE.Triangle[] = [];
  const R = TORSO.map(([r]) => r);
  for (let i = 0; i < idx.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, idx.getX(i + k)));
    const isBag = part.getX(idx.getX(i)) === 2;
    const onChest = [a, b, c].every((v) => v.z > -0.001 && v.y > 0.83 && v.y < 1.2 && Math.abs(v.x) < Math.max(...R) + 0.001);
    if (!onChest) continue;
    if (isBag) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.33, 0.33]]) strap.push(a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v));
    else if (part.getX(idx.getX(i)) === 0) shirt.push(new THREE.Triangle(a, b, c));
  }
  let air = Infinity;
  const down = new THREE.Ray();
  const hitPoint = new THREE.Vector3();
  for (const p of strap) for (const t of shirt) {
    down.origin.set(p.x, p.y, 2);
    down.direction.set(0, 0, -1);
    if (down.intersectTriangle(t.a, t.b, t.c, false, hitPoint)) air = Math.min(air, p.z - hitPoint.z);
  }
  // ---- The ID lanyard: its cord and card lie outside the shirt as well, and the cord rides over a strap where the two meet
  const cord: THREE.Vector3[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos as THREE.BufferAttribute, idx.getX(i + k)));
    if (part.getX(idx.getX(i)) !== 5 || ![a, b, c].every((v) => v.z > 0.005 && v.y > 0.83 && v.y < 1.19)) continue;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0.5, 0.5], [0.33, 0.33]]) cord.push(a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v));
  }
  let cordAir = Infinity;
  for (const p of cord) for (const t of shirt) {
    down.origin.set(p.x, p.y, 2);
    down.direction.set(0, 0, -1);
    if (down.intersectTriangle(t.a, t.b, t.c, false, hitPoint)) cordAir = Math.min(cordAir, p.z - hitPoint.z);
  }
  const cardClear = [ID_CARD.top, (ID_CARD.top + ID_CARD.bottom) / 2, ID_CARD.bottom].every((y) => ID_CARD.front - 0.004 > chestZ(0, y) + 0.004);
  check('the ID lanyard lies outside the shirt, and its cord rides over the backpack straps', cord.length > 30 && cordAir > 0.004 && cardClear && CORD_AIR > STRAP_AIR, `${(cordAir * 1200).toFixed(0)} mm of air at the closest, ${cord.length} points`);
  check('backpack straps lie outside the shirt, so nothing dark pokes through a white chest', strap.length > 20 && shirt.length > 4 && air > 0.004 && STRAP_AIR > 0.004 && TORSO_DEPTH > 0, `${(air * 1200).toFixed(0)} mm of air at the closest, ${strap.length} points over ${shirt.length} facets`);

  // ---- The hero (characters/heroRig.ts): one skinned mesh, one material, a light atlas, and poses that land where the old avatar's did
  {
    const heroGeo = getHeroGeometry();
    const tris = heroTriangles();
    const lightGeo = getHeroGeometry(true);
    const lightTris = lightGeo.attributes.position.count / 3;
    const uvs = [heroGeo, lightGeo].flatMap((g) => Array.from(g.attributes.uv.array as Float32Array));
    const rig = createHeroRig();
    const atlasBytes = statSync('public/textures/hero-atlas.webp').size;
    const heroRigBytes = statSync('src/core/characters/heroRig.ts').size + statSync('src/core/characters/heroShape.ts').size;
    check(
      'the hero is one skinned mesh with one material: one draw call, up to 10,500 triangles for the player and under half of that for everyone else (body, Santa hat, wardrobe and the selfie phone, folded unless worn), a 12-bone skeleton, UVs inside the atlas',
      rig.mesh.isSkinnedMesh && !Array.isArray(rig.mesh.material) && rig.mesh.geometry.groups.length === 0 && tris >= 800 && tris <= 10500 && lightTris < tris * 0.5 && rig.bones.length === 12 && uvs.every((v) => v > 0 && v < 1) && !rig.mesh.castShadow,
      `${tris} triangles, ${lightTris} for the others, ${rig.bones.length} bones`
    );
    check('the hero atlas and its code stay under 300 KB together', atlasBytes + heroRigBytes < 300_000, `atlas ${(atlasBytes / 1024).toFixed(1)} KB + rig and shape ${(heroRigBytes / 1024).toFixed(1)} KB`);
    const base: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false };
    const handAt = (p: Partial<HeroPose>) => {
      poseHero(rig, { ...base, ...p });
      return heroHand(rig, new THREE.Vector3());
    };
    const rest = handAt({});
    const aim = handAt({ arm: 4.5 });
    const mouth = handAt({ arm: 2 });
    const run = [0, 1, 2, 3, 4, 5].map((i) => handAt({ phase: i, amount: 1.25, speed: 10.2 }));
    // the kick: the N knee (the hero's right) comes up in front
    poseHero(rig, { ...base, kick: 0.5 });
    rig.mesh.updateMatrixWorld(true);
    const knee = new THREE.Vector3().setFromMatrixPosition(rig.bones[8].matrixWorld);
    const faults: string[] = [];
    const at = (v: THREE.Vector3) => v.toArray().map((n) => n.toFixed(2)).join(', ');
    if (!(rest.y > 0.55 && rest.y < 0.8 && Math.abs(rest.x) > 0.15)) faults.push(`hanging hand at ${at(rest)}`);
    if (!(aim.z > 0.3 && Math.abs(aim.y - 1.17) < 0.15)) faults.push(`aiming hand at ${at(aim)}`);
    if (!(mouth.y > 1.1 && mouth.y < 1.35 && mouth.z > 0)) faults.push(`hand to the lips at ${at(mouth)}`);
    if (!run.every((h) => Number.isFinite(h.x + h.y + h.z))) faults.push('a sprint pose is not a number');
    if (!(knee.z > 0.2)) faults.push(`the kicking knee only reaches z ${knee.z.toFixed(2)}`);
    // seated: thighs forward (1.36 rad, as the old avatar) at the old avatar's seat height (SEATED_LIFT places bodies by its hips), shins down
    poseHero(rig, { ...base, sit: 1, seat: 1 });
    rig.mesh.updateMatrixWorld(true);
    const lap = new THREE.Vector3().setFromMatrixPosition(rig.bones[10].matrixWorld);
    const hipsY = new THREE.Vector3().setFromMatrixPosition(rig.bones[0].matrixWorld).y;
    if (!(lap.z > 0.22 && Math.abs(lap.y - hipsY) < 0.12 && Math.abs(hipsY - 0.71) < 0.02)) faults.push(`seated knee at ${at(lap)}, hips at ${hipsY.toFixed(2)}`);
    rig.dispose();
    // the remote pool: seven clones of one rig, sharing its geometry and atlas, a material each; an eighth waits; leavers free their slot
    const pool = new HeroCrowd(HERO_REMOTES);
    pool.begin();
    const drawn = Array.from({ length: HERO_REMOTES + 1 }, (_, i) => pool.draw(`peer-${i}`, new THREE.Vector3(i, 0, 0), 0, base, { shirt: i % 2 ? '#2d6a9f' : '#d47f2a', tint: 1, id: true, hat: i === 0, wear: i === 1 ? 7 : 0, look: i }, 5 + i * 4));
    pool.end();
    const got = drawn.filter((r): r is NonNullable<typeof r> => r !== null);
    const mats = new Set(got.map((r) => r.mesh.material));
    const sharing = got.every((r) => r.mesh.geometry === lightGeo && (r.mesh.material as THREE.MeshLambertMaterial).map === (got[0].mesh.material as THREE.MeshLambertMaterial).map && !r.mesh.castShadow && r.bones.length === 12);
    const full = pool.visibleCount;
    pool.begin();
    pool.draw('peer-0', new THREE.Vector3(), 0, base, { shirt: '#fff', tint: 0, id: true, hat: false, wear: 0, look: 0 }, 2);
    pool.end();
    const afterLeave = pool.visibleCount;
    pool.dispose();
    const kinds = heroGeo.attributes.partKind.array as Float32Array;
    const trisOf = (lo: number, hi: number) => Array.from(kinds).filter((k) => k > lo && k < hi).length / 3;
    const hatTris = trisOf(2.5, 3.5);
    const wardrobeTris = [trisOf(3.5, 4.5), trisOf(4.5, 5.5), trisOf(5.5, 6.5), trisOf(6.5, 7.5), trisOf(7.5, 8.5)];
    check(
      `remote heroes: a pool of ${HERO_REMOTES} clones sharing one geometry and atlas (a material each), the next one waits, leavers free their slot; the Santa hat is in the same mesh`,
      got.length === HERO_REMOTES && drawn[HERO_REMOTES] === null && mats.size === HERO_REMOTES && sharing && full === HERO_REMOTES && afterLeave === 1 && heroGeo.attributes.position.count > 0 && hatTris > 40,
      `${got.length} drawn, ${full} visible, ${afterLeave} after the others left, hat ${hatTris} triangles`
    );
    // the wardrobe: each piece in the same mesh (cap, backpack, glasses, press badge, gold lanyard), on the head or the spine, clear of the body it sits on
    {
      const pos = heroGeo.attributes.position.array as Float32Array;
      const bone = heroGeo.attributes.skinIndex.array as Uint16Array;
      const faults: string[] = [];
      // the body's own front, where a ray from ahead meets it first: the badge and the lanyard must sit in front of it
      const bodyIdx = heroGeo.index;
      const corner = (t: number) => (bodyIdx ? bodyIdx.getX(t) : t);
      const bodyTris: THREE.Triangle[] = [];
      for (let t = 0; t < (bodyIdx ? bodyIdx.count : kinds.length); t += 3) {
        const [ia, ib, ic] = [corner(t), corner(t + 1), corner(t + 2)];
        if (kinds[ia] > 2.5) continue;
        const pt = (j: number) => new THREE.Vector3(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]);
        const tri = new THREE.Triangle(pt(ia), pt(ib), pt(ic));
        if (Math.max(tri.a.y, tri.b.y, tri.c.y) > 0.9 && Math.min(tri.a.y, tri.b.y, tri.c.y) < 1.3 && Math.max(tri.a.z, tri.b.z, tri.c.z) > 0) bodyTris.push(tri);
      }
      const ray = new THREE.Ray();
      const hit = new THREE.Vector3();
      const frontAt = (x: number, y: number) => {
        let front = -Infinity;
        ray.set(new THREE.Vector3(x, y, 2), new THREE.Vector3(0, 0, -1));
        for (const t of bodyTris) if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) front = Math.max(front, hit.z);
        return front;
      };
      let chestAir = Infinity;
      for (let i = 0; i < kinds.length; i++) {
        const k = Math.round(kinds[i]);
        if (k < 4 || k > 8) continue;
        const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        if (bone[i * 4] !== (k === 4 || k === 6 ? 2 : 1)) faults.push(`a piece ${k} vertex is not on its bone`);
        if (k === 4 && !(y > 1.36 && y < 1.5)) faults.push(`cap at y ${y.toFixed(3)}`);
        if (k === 5 && !(y > 0.78 && y < 1.26 && (z < -0.1 || Math.abs(x) > 0.06))) faults.push(`backpack at ${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)}`);
        if (k === 6 && !(y > 1.335 && y < 1.385 && z > -0.02)) faults.push(`glasses at y ${y.toFixed(3)}, z ${z.toFixed(3)}`);
        if (k === 7 && !(y > 1.07 && y < 1.13 && x > 0.03 && x < 0.082)) faults.push(`press badge at ${x.toFixed(3)}, ${y.toFixed(3)}`);
        if (k === 8 && !(y > 0.97 && y < 1.27 && Math.abs(x) < 0.085 && z > 0)) faults.push(`gold lanyard at ${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)}`);
        if ((k === 7 || (k === 8 && y < 1.21)) && i % 2 === 0) chestAir = Math.min(chestAir, z - frontAt(x, y));
      }
      if (!(chestAir > 0.001)) faults.push(`the badge or the gold lanyard dips ${(chestAir * 1000).toFixed(1)} mm into the shirt`);
      check(
        'the wardrobe is in the hero mesh: a cap on the head, glasses at the eyes; a backpack and straps, the press badge on the left chest and the gold lanyard down the front, on the spine and outside the shirt (no draw call of its own)',
        wardrobeTris.every((n) => n > 20) && faults.length === 0,
        faults.slice(0, 3).join('; ') || `cap ${wardrobeTris[0]}, backpack ${wardrobeTris[1]}, glasses ${wardrobeTris[2]}, badge ${wardrobeTris[3]}, lanyard ${wardrobeTris[4]} triangles; ${(chestAir * 1000).toFixed(1)} mm of air at the closest; ${tris} in all`
      );
    }
    check('the hero poses as the old avatar does: the hand hangs at the hip, aims at shoulder height, comes to the lips; a sprint and a kick hold together', faults.length === 0, faults.join('; ') || `rest ${at(rest)}, aim ${at(aim)}, lips ${at(mouth)}`);
    // Selfie Mode's phone: in the same mesh, on the P palm, a slim slab at the hand with a screen and a flash; the stick runs out along the
    // forearm; all of it folded unless a selfie is on
    {
      const pos = heroGeo.attributes.position.array as Float32Array;
      const bone = heroGeo.attributes.skinIndex.array as Uint16Array;
      const J = heroJoints();
      const palm = J.pos[HERO_BONE.palmP];
      const down = heroForearm();
      const bad: string[] = [];
      let stickFar = 0;
      for (let i = 0; i < kinds.length; i++) {
        const k = Math.round(kinds[i]);
        if (k < PHONE_KINDS.phone) continue;
        const v = new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        if (bone[i * 4] !== HERO_BONE.palmP) bad.push(`phone part ${k} off the palm bone`);
        const along = v.clone().sub(palm).dot(down);
        if (k === PHONE_KINDS.stick) stickFar = Math.max(stickFar, along);
        else if (!(v.distanceTo(palm) < PHONE.hh + PHONE.along + 0.03)) bad.push(`phone part ${k} ${(v.distanceTo(palm) * 1200).toFixed(0)} mm from the palm`);
      }
      const phoneTris = [PHONE_KINDS.phone, PHONE_KINDS.screen, PHONE_KINDS.stick, PHONE_KINDS.flash].map((k) => trisOf(k - 0.5, k + 0.5));
      const pool = new HeroCrowd(1);
      pool.begin();
      const r1 = pool.draw('snapper', new THREE.Vector3(), 0, base, { shirt: '#fff', tint: 0, id: true, hat: false, wear: 0, look: 0, phone: 1, stick: 1, shutter: 0.5 }, 3);
      const up = r1 ? [r1.uniforms.uPhone.value, r1.uniforms.uStick.value, r1.uniforms.uShutter.value].join() : '';
      pool.end();
      pool.begin();
      const r2 = pool.draw('snapper', new THREE.Vector3(), 0, base, { shirt: '#fff', tint: 0, id: true, hat: false, wear: 0, look: 0 }, 3);
      const down0 = r2 ? r2.uniforms.uPhone.value + r2.uniforms.uStick.value + r2.uniforms.uShutter.value : -1;
      pool.end();
      pool.dispose();
      const reach = r1 ? r1.uniforms.uStickReach.value.length() : 0;
      check(
        'the selfie phone is part of the hero mesh (no draw call of its own): a slim phone, its screen and flash at the left hand, a stick along the forearm, shown only while a selfie is on (and folded on the local lens)',
        bad.length === 0 && phoneTris.every((n) => n >= 8) && Math.abs(stickFar - (PHONE.along + PHONE.stick + PHONE.deep / 2)) < 0.02 && up === '1,1,0.5' && down0 === 0 && Math.abs(reach - PHONE.stick) < 1e-6 && PHONE_HIDE > 0.5 && PHONE_HIDE < 1 && PHONE.hh * 2 * 1.2 > 0.12 && PHONE.hh * 2 * 1.2 < 0.18,
        bad.slice(0, 3).join('; ') || `${phoneTris.join(' + ')} triangles, stick ${(stickFar * 1200).toFixed(0)} mm out, phone ${(PHONE.hh * 2 * 1200).toFixed(0)} mm tall`
      );
    }
    // the greeting hand: a handshake's palms meet halfway at the gap, a fist bump's knuckles touch at the tap
    {
      const greetRig = createHeroRig();
      const palmAt = (kind: 'shake' | 'bump', t: number) => {
        const h = GREET_HAND[kind];
        const m = greetHandMotion(kind, true, t);
        poseHero(greetRig, { ...base, greet: 1, greetHand: new THREE.Vector3(h.x, h.y + m.dy, h.z + m.dz) });
        return heroGreetHand(greetRig, new THREE.Vector3());
      };
      poseHero(greetRig, { ...base });
      const hanging = heroGreetHand(greetRig, new THREE.Vector3());
      // the partner faces back from the gap: their palm (x, y, z) is (-x, y, gap - z) here
      const apart = (v: THREE.Vector3) => Math.hypot(2 * v.x, GREET.gap - 2 * v.z);
      const shake = palmAt('shake', GREET.lead + 0.6);
      const bump = palmAt('bump', GREET.lead);
      const away = palmAt('bump', 1.6);
      greetRig.dispose();
      check(
        'a handshake meets halfway: the right palms at the gap within 3 cm, at a handshake height; a fist bump\'s fists touch at the tap and spring back after',
        apart(shake) < 0.025 && shake.y > 0.78 && shake.y < 0.95 && Math.abs(apart(bump) - 2 * 0.045) < 0.025 && apart(away) > apart(bump) + 0.12 && hanging.distanceTo(shake) > 0.25,
        `shake ${(apart(shake) * 1200).toFixed(0)} mm apart at y ${shake.y.toFixed(2)}, bump ${(apart(bump) * 1200).toFixed(0)} mm, after ${(apart(away) * 1200).toFixed(0)} mm`
      );
    }
  }

  // ---- The awning hangs clear of the menu board for everyone who stands in front of the counter
  const [menuTop, lowest] = [CANTEEN_MENU.bottom + CANTEEN_MENU.height, Math.min(CANTEEN_AWNING.hem, CANTEEN_AWNING.y0, CANTEEN_AWNING.y1)];
  const blocked: string[] = [];
  for (const away of [1.6, 2.5, 4, 6, 9]) for (const eye of [1.4, 1.8, 2.4]) {
    // the sight line to the top of the board crosses the front of the awning at this height
    const crossing = menuTop + ((eye - menuTop) * CANTEEN_AWNING.z1) / away;
    if (away > CANTEEN_AWNING.z1 && crossing > lowest) blocked.push(`${crossing.toFixed(2)} at ${away}`);
  }
  check('the striped awning leaves the top of the menu board in view', blocked.length === 0 && menuTop < lowest, blocked.join(', ') || `board up to ${menuTop.toFixed(2)}, awning down to ${lowest.toFixed(2)}`);

  // ---- The card after a win, in both voices
  const drawn = (brag: Brag, vibe: 'general' | 'local') => {
    const texts: string[] = [];
    const bad: string[] = [];
    let font = 40;
    const ctx = new Proxy({} as any, {
      get: (_t, k) => (k === 'measureText' ? (t: string) => ({ width: t.length * font * 0.56 }) : k === 'fillText' ? (t: string, x: number, y: number) => { texts.push(t); if (x < 0 || y < 0 || x > SHARE_SIZE.width || y > SHARE_SIZE.height || !Number.isFinite(x + y)) bad.push(t); } : () => undefined),
      set: (_t, k, v) => { if (k === 'font') font = Number(/(\d+)px/.exec(v)?.[1] ?? 40); return true; },
    });
    drawBragCard(ctx, brag, vibe, COPY[vibe]);
    return { text: texts.join(' '), bad };
  };
  const cards: string[] = [];
  const TANGLISH = /\b(machi|oru|enna|pannu|thaan|naan|vaa|da|ellaam|paaru|inga)\b/i;
  for (const [score, streak] of [[[2, 0], 1], [[2, 1], 1], [[2, 0], 5]] as Array<[[number, number], number]>) for (let pick = 0; pick < 4; pick++) {
    const brag: Brag = { player: 'A long student name', tier: BOT_TIERS[0].id, score, pen: 'gel', rank: 1, streak, pick };
    const [g1, l1] = [drawn(brag, 'general'), drawn(brag, 'local')];
    const boasts = COPY.local.penFight.card.brag[bragKind(brag)];
    if (g1.bad.length + l1.bad.length) cards.push(`off the card: ${[...g1.bad, ...l1.bad][0]}`);
    if (g1.text === l1.text || TANGLISH.test(g1.text) || !l1.text.includes(boasts[pick % boasts.length].split(' ')[0])) cards.push(`${bragKind(brag)} reads the same or mixes voices`);
  }
  // the Christmas postcard: who, the whole fortune, the place, the year and the address, in both voices and for the longest of everything
  const postcards: string[] = [];
  for (const vibe of ['general', 'local'] as const)
    COPY[vibe].festive.chits.forEach((f) => {
      const texts: string[] = [];
      let size = 40;
      let lowest = 0;
      const ctx = new Proxy({} as any, {
        get: (_t, k) =>
          k === 'measureText' ? (s: string) => ({ width: s.length * size * 0.56 })
          : k === 'createLinearGradient' ? () => ({ addColorStop() {} })
          : k === 'fillText' ? (s: string, x: number, y: number) => {
              texts.push(s);
              lowest = Math.max(lowest, y);
              if (x < 60 || x + s.length * size * 0.56 > SHARE_SIZE.width - 60 || y < 220) postcards.push(`${vibe}: off the card: ${s}`);
            }
          : () => undefined,
        set: (_t, k, val) => { if (k === 'font') size = Number(/(\d+)px/.exec(val)?.[1] ?? 40); return true; },
      });
      const card = { name: 'Venkatasubraman', dept: 'AI&DS', fortune: f('Venkatasubraman', 'AI&DS') };
      drawChitCard(ctx, card, COPY[vibe]);
      const all = texts.join(' ');
      for (const part of [card.fortune, `${card.name} · ${card.dept}`, 'MVIT APJ Space', 'Christmas 2026', 'mvit-world.pages.dev']) if (!all.includes(part)) postcards.push(`${vibe}: no "${part.slice(0, 30)}"`);
      if (lowest > SHARE_SIZE.height - 250) postcards.push(`${vibe}: words under the safe area`);
    });
  check('the Christmas postcard carries the name, the whole fortune, APJ Space, the year and the address, all inside its frame', postcards.length === 0, [...new Set(postcards)].slice(0, 3).join('; '));
  check('the 1080 x 1920 win card brags in English or in Tanglish, never in a mix', cards.length === 0 && SHARE_SIZE.width === 1080 && SHARE_SIZE.height === 1920, [...new Set(cards)].slice(0, 3).join('; '));
}

// ================================================================ Lighting
console.log('\n== Lighting ==');
const istDate = (h: number, m: number) => new Date(Date.UTC(2026, 11, 11, h, m) - 5.5 * 3600e3);
const hhmm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const luma = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
for (const [h, m, night] of [[0, 0, true], [0, 30, true], [0, 59, true], [3, 15, true], [7, 0, false], [11, 44, false], [15, 30, false], [17, 30, false], [20, 30, true], [23, 59, true]] as const) {
  const label = hhmm(h, m);
  const clock = getCurrentISTHour(istDate(h, m)); // the real clock path, not the ?time= override
  const p = buildWorldPalette(clock.label.slice(0, 5));
  const numbers = Object.values(p).flat().filter((x) => typeof x === 'number') as number[];
  const ok =
    Math.abs(clock.hourFloat - (h + m / 60)) < 1e-9 && clock.label === `${label} IST` && numbers.every(Number.isFinite) && p.isNight === night &&
    (night
      ? p.nightFactor === 1 && luma(p.skyTop) < 0.25 && p.windowEmissiveIntensity > 0.5 && p.lampBulbIntensity > 1.5
      : p.nightFactor === 0 && luma(p.skyTop) > 0.25 && p.sunIntensity > 1);
  check(`${label} IST is ${night ? 'night' : 'day'}`, ok, `sky ${p.skyTop}, sun ${p.sunIntensity.toFixed(2)}, windows ${p.windowEmissiveIntensity.toFixed(2)}, lamps ${p.lampBulbIntensity.toFixed(2)}`);
}
let badMinutes = 0;
for (let minute = 0; minute < 1440; minute++) {
  const p = buildWorldPalette(hhmm(Math.floor(minute / 60), minute % 60));
  if (!p.sunPosition.every(Number.isFinite) || p.sunPosition[1] <= 5 || !(p.sunIntensity > 0) || !(p.hemiIntensity > 0) || !(p.nightFactor >= 0 && p.nightFactor <= 1)) badMinutes++;
}
check('all 1,440 minutes of the day give valid light', badMinutes === 0, `${badMinutes} bad`);
const overlay = meshesOf(full.group).find((m) => m.name === 'contact-shade')!;
/** The lamps' pools of light are the end of the contact shade's index: drawn when the draw range reaches it */
const poolsLit = () => overlay.visible && overlay.geometry.drawRange.count > overlay.geometry.index!.count;
const gateGlow = (meshesOf(full.group).find((m) => m.name === 'signs')!.userData.sheets.glow as THREE.Color[])[SIGN_SHEETS.indexOf('lettering')];
full.applyPalette(buildWorldPalette('00:30'));
const litAtNight = poolsLit() && gateGlow.r > 0.5 && sharedUniforms.uNight.value === 1;
full.applyPalette(buildWorldPalette('12:00'));
check('lamps and sign light up at 00:30 and are off at noon', litAtNight && !poolsLit() && overlay.geometry.drawRange.count > 1000 && gateGlow.r === 0);

// ================================================================ Texture recovery
console.log('\n== Pondicherry Christmas ==');
{
  const ist = (iso: string) => new Date(`${iso}+05:30`);
  check(
    'Christmas is on from December 1 to the end of December 29 (IST), then goes home by itself, and ?season= overrides the calendar',
    seasonOn(ist('2026-12-01T00:10:00')) === 'christmas' && seasonOn(ist('2026-12-25T10:00:00')) === 'christmas' && seasonOn(ist('2026-12-29T23:59:59')) === 'christmas' && seasonOn(ist('2026-12-30T00:00:00')) !== 'christmas' &&
      seasonOn(ist('2026-11-30T23:50:00')) === 'default' && seasonOn(ist('2027-01-03T00:00:00')) === 'default' &&
      requestedSeason('?season=default', ist('2026-12-13T10:00:00')) === 'default' && requestedSeason('?season=christmas', ist('2026-06-01T10:00:00')) === 'christmas' &&
      resolveActiveSeason('?season=christmas').plugin.id === 'christmas' && resolveActiveSeason('?season=default').plugin.id === 'default'
  );
  const cake = snackById('plum-cake');
  check(
    'plum cake is sold only in season, stays within the boost caps, and old records still find it',
    !!cake && cake.season === 'christmas' && SNACKS.includes(cake) === (requestedSeason() === 'christmas') && cake.speed <= MAX_SPEED_BOOST && cake.jump <= MAX_JUMP_BOOST && !!cake.perk.local && !!cake.eaten.local
  );

  // One draw call each, no lights, lights never cast; the tree casts through the shadow layer
  const { decor, lights } = christmas;
  let lamps = 0;
  for (const o of [decor, lights]) o.traverse((c: any) => { if (c.isLight) lamps++; });
  const bulbs = fairyBulbs(CAMPUS_ANCHORS);
  check(
    'the Christmas campus is two draw calls and no lights: every bulb is one instanced quad with its glow in the shader',
    lamps === 0 && meshesOf(decor).length === 1 && meshesOf(lights).length === 1 && lights.count === bulbs.length + SPARKS.length && !lights.castShadow &&
      (lights.material as THREE.ShaderMaterial).isShaderMaterial && decor.layers.isEnabled(SHADOW_LAYER) && decor.castShadow && bulbs.every((b) => b.p.every(Number.isFinite)),
    `${bulbs.length} bulbs, ${num(trisOf(decor))} triangles of decor`
  );
  // The instant catch: free ground all round the tree, out of reach standing, in reach of a plain jump, and it leaves by itself
  {
    const faults: string[] = [];
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      const [x, z] = [TREE.x + Math.cos(a) * CATCH.ring, TREE.z + Math.sin(a) * CATCH.ring];
      const hit = hitAt(x, z, 0.3);
      if (hit) faults.push(`${hit} stands under the catch at ${Math.round((a * 180) / Math.PI)} degrees`);
    }
    // a plain hop at 60 Hz, over time: up at JUMP.gravity, down at JUMP.fall times it
    const v = jumpFor(60).vel;
    const top = v / JUMP.gravity;
    const H = (v * v) / (2 * JUMP.gravity);
    const hopAt = (j: number) => (j < top ? v * j - (JUMP.gravity * j * j) / 2 : Math.max(0, H - (JUMP.gravity * JUMP.fall * (j - top) ** 2) / 2));
    const wait = (jumps: boolean) => {
      const t = newTreasure('star', TREE.x + 3, TREE.z);
      for (let s = 0; s < 60; s += 1 / 60) {
        const j = s % 1.6;
        const y = 0.9 + (jumps ? hopAt(j) : 0);
        const end = stepTreasure(t, 1 / 60, { x: t.x, y, z: t.z });
        if (end) return { end, s };
      }
      return { end: 'stuck', s: 60 };
    };
    const [standing, jumping] = [wait(false), wait(true)];
    check('a treasure drifts over free ground, stays over a standing student, falls to a jump, and leaves by itself', faults.length === 0 && standing.end === 'gone' && jumping.end === 'caught' && jumping.s < 8, [...new Set(faults)].join('; ') || `caught after ${jumping.s.toFixed(1)} s of jumping, gone after ${standing.s.toFixed(0)} s`);
    const [wx, , wz] = WISH_ARRIVAL.position;
    const link = wishLink('https://mvit-world.pages.dev/', 'Agi & Co', 'AI&DS');
    const back = readWish(new URL(link).search);
    const nasty = readWish('?xmas=1&from=%3Cimg%20src%3Dx%3E' + 'a'.repeat(400) + '&dept=%0A%0A');
    check('a wish link brings the friend to free ground by the tree, with the name cleaned up, in any month', !hitAt(wx, wz, 0.35) && inWalkable(wx, wz) && Math.hypot(wx - TREE.x, wz - TREE.z) < 6 && back?.from === 'Agi & Co' && back.dept === 'AI&DS' && readWish('?from=X') === null && !!nasty && !/[<>=]/.test(nasty.from) && nasty.from.length <= 16 && nasty.dept === 'MVIT' && requestedSeason(new URL(link).search, ist('2026-06-01T10:00:00')) === 'christmas');
    // the fortune chits: the same number of fortunes in both voices, each in the player's own name, short enough for the slip, all seen before any repeats
    const chitFaults: string[] = [];
    for (const [voiceName, c] of Object.entries(COPY)) {
      const said = c.festive.chits.map((f) => f('Divya', 'AI&DS'));
      if (said.length !== CHIT_COUNT || new Set(said).size !== CHIT_COUNT) chitFaults.push(`${voiceName}: ${said.length} fortunes`);
      for (const s of said) if (!s.includes('Divya') || s.length > 130) chitFaults.push(`${voiceName}: ${s}`);
      if (!said.some((s) => s.includes('AI&DS'))) chitFaults.push(`${voiceName}: no fortune names the department`);
      if (!c.festive.shareText(said[3], 'LINK').includes(said[3]) || !c.festive.shareText(said[3], 'LINK').endsWith('LINK')) chitFaults.push(`${voiceName}: the share text misses the fortune or the link`);
    }
    for (const day of ['2026-12-22', '2026-12-29', '2027-01-02']) {
      const box = new ChitBox();
      const drawn = Array.from({ length: CHIT_COUNT * 4 }, () => box.draw(day));
      if (new Set(drawn.slice(0, CHIT_COUNT)).size !== CHIT_COUNT || drawn.some((n, i) => i > 0 && n === drawn[i - 1])) chitFaults.push('a fortune comes back too soon');
    }
    const pinned = readChit({ name: '<i>Agi</i>', dept: 'CSE', n: 3 });
    check('Christmas chits: every fortune is personal, in both voices, shared whole, none repeats until all were pulled, and a stranger can only send a number', chitFaults.length === 0 && pinned?.n === 3 && !/[<>]/.test(pinned.name) && [-1, CHIT_COUNT, 1.5, '3'].every((n) => readChit({ name: 'A', dept: 'CSE', n }) === null), chitFaults.slice(0, 4).join('; ') || `${CHIT_COUNT} fortunes`);
    const d1 = '2026-12-20';
    let p = emptyProgress();
    for (let i = 0; i < 4; i++) p = giftCoins(p, d1, FESTIVE_PAY.wish).next;
    const wished = p.coins;
    for (let i = 0; i < 30; i++) p = giftCoins(p, d1, FESTIVE_PAY.catch).next;
    const caught = p.coins - wished;
    const kept = parseProgress(JSON.parse(JSON.stringify(p)));
    check('the first star of a day pays 10, a catch 15 up to ten a day, again tomorrow, never twice by turning the clock back', wished === 10 && caught === 150 && giftCoins(kept, d1, FESTIVE_PAY.wish).next.coins === kept.coins && giftCoins(kept, '2026-12-21', FESTIVE_PAY.wish).next.coins === kept.coins + 10 && giftCoins(kept, '2026-12-19', FESTIVE_PAY.catch).next.coins === kept.coins);
  }
  // ---- Santa's Sleigh Ride (seasons/christmas/sleighRide.ts, SleighLayer.tsx, sleighMesh.ts): the days, a closed lap clear of the campus,
  // the pad and its step-off spots, the seats as pose bits, riders shown only where it flies, the gift, the copy, the mesh
  {
    const ist = (m: number, d: number, h = 12) => Date.UTC(2026, m - 1, d, h) - 5.5 * 3600e3;
    const days: Array<[number, number, string]> = [[11, 30, 'off'], [12, 1, 'soon'], [12, 20, 'soon'], [12, 23, 'soon'], [12, 24, 'live'], [12, 25, 'live'], [12, 26, 'live'], [12, 27, 'parked'], [12, 31, 'parked'], [1, 1, 'parked'], [1, 2, 'off'], [7, 9, 'off']];
    const wrongDays = days.filter(([m, d, want]) => sleighPhase(m === 1 ? ist(m, d) + 365 * 864e5 : ist(m, d)) !== want).map(([m, d]) => `${d}/${m}`);
    const edges = sleighPhase(ist(12, 23, 23.99)) === 'soon' && sleighPhase(ist(12, 24, 0.01)) === 'live' && sleighPhase(ist(12, 26, 23.99)) === 'live' && sleighPhase(ist(12, 27, 0.01)) === 'parked';
    const flags = sleighPhase(ist(7, 9), '?sleigh=1') === 'live' && sleighPhase(ist(12, 25), '?sleigh=0') === 'off' && sleighPhase(ist(7, 9), '?sleigh=soon') === 'soon' && sleighPhase(ist(7, 9), '?sleigh=parked') === 'parked';
    const season = requestedSeason('?sleigh=1', new Date(ist(7, 9))) === 'christmas' && requestedSeason('?sleigh=0', new Date(ist(7, 9))) !== 'christmas';
    check('the sleigh counts down through December, flies Dec 24-26 (IST), stands parked until Christmas goes home, and ?sleigh= previews it (Christmas on)',
      wrongDays.length === 0 && edges && flags && season && daysToTakeOff(ist(12, 23)) === 1 && daysToTakeOff(ist(12, 20)) === 4 && daysToTakeOff(ist(12, 25)) === 0,
      wrongDays.join(', ') || `boarding ${BOARD} s, lift ${LIFT} s, flight ${FLY} s, landing ${LAND} s`);

    // the lap: parked, straight up, round the campus, straight down onto the pad, and it starts and ends there; no jumps
    const a: [number, number, number] = [0, 0, 0];
    const b: [number, number, number] = [0, 0, 0];
    pointAt(0, a);
    pointAt(FLIGHT_LENGTH, b);
    const top = [SLEIGH_PAD.x, SLEIGH_PAD.y + LIFT_Y, SLEIGH_PAD.z];
    const closed = Math.hypot(a[0] - top[0], a[1] - top[1], a[2] - top[2]) < 1e-6 && Math.hypot(b[0] - top[0], b[1] - top[1], b[2] - top[2]) < 1e-6;
    let jump = 0;
    let prev = flightAt(0);
    let maxY = 0;
    let tilt = 0;
    let minClear = Infinity;
    let clearAt = '';
    const o = { x: 0, y: 0, z: 0 };
    const highest = (x: number, z: number) => {
      let h = 0;
      for (const s of solidsNear(x, z)) if (s.tag !== 'ground' && distToSolid(x, z, s) < 0.3 && s.y1 > h) h = s.y1;
      for (const t of trunks) if (Math.hypot(t.x - x, t.z - z) < t.r + 0.3 && t.y + t.r > h) h = t.y + t.r;
      return h;
    };
    const parked = flightAt(0);
    const landed = flightAt(SLEIGH_LOOP * 1000 - 1);
    for (let ms = 50; ms < SLEIGH_LOOP * 1000; ms += 50) {
      const p = flightAt(ms);
      jump = Math.max(jump, Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z));
      prev = { ...p };
      maxY = Math.max(maxY, p.y);
      tilt = Math.max(tilt, Math.abs(p.bank), Math.abs(p.pitch));
      if (p.stage !== 'fly') continue;
      for (const lx of [-SLEIGH_SIZE.half, 0, SLEIGH_SIZE.half]) for (const lz of [SLEIGH_SIZE.back, 0, 2, SLEIGH_SIZE.front]) {
        sleighPoint(p, lx, 0, lz, o);
        const c = o.y - highest(o.x, o.z);
        if (c < minClear) [minClear, clearAt] = [c, `(${o.x.toFixed(1)}, ${o.y.toFixed(1)}, ${o.z.toFixed(1)})`];
      }
    }
    const onPad = (p: typeof parked) => Math.hypot(p.x - SLEIGH_PAD.x, p.y - SLEIGH_PAD.y, p.z - SLEIGH_PAD.z) < 0.01;
    check('the sleigh\'s lap is closed (lifts off and lands on the pad), smooth, and flies at least 3.5 above every roof, wall and tree top',
      closed && onPad(parked) && onPad(landed) && parked.stage === 'board' && landed.stage === 'land' && jump < TOP_SPEED * 0.05 * 1.3 + 0.02 && minClear >= 3.5 && maxY < 40 && tilt <= 0.45 + 1e-9,
      `${FLIGHT_LENGTH.toFixed(0)} u at up to ${TOP_SPEED.toFixed(1)} u/s, lowest clearance ${minClear.toFixed(2)} at ${clearAt}, top ${maxY.toFixed(1)}, lean ${tilt.toFixed(2)} rad, step ${jump.toFixed(3)} u`);

    // the pad: nothing stands in the parked sleigh's footprint; each seat steps off onto its own open, walkable spot within boarding reach
    const blocked: string[] = [];
    for (let lx = -SLEIGH_SIZE.half; lx <= SLEIGH_SIZE.half + 1e-6; lx += SLEIGH_SIZE.half / 2) for (let lz = SLEIGH_SIZE.back; lz <= SLEIGH_SIZE.front + 1e-6; lz += 0.5) {
      sleighPoint(parked, lx, 0, lz, o);
      if (highest(o.x, o.z) > 0.05 || !inWalkable(o.x, o.z)) blocked.push(`(${o.x.toFixed(1)}, ${o.z.toFixed(1)})`);
    }
    const spots = Array.from({ length: SLEIGH_SEAT_COUNT }, (_, i) => sleighStepOff(i));
    const spotFaults = spots.flatMap((s, i) => [
      ...(highest(s.x, s.z) > 0.05 || !inWalkable(s.x, s.z, 0.4) ? [`seat ${i + 1}'s spot is not open ground`] : []),
      ...(Math.hypot(s.x - BOARD_AT.x, s.z - BOARD_AT.z) > BOARD_REACH - 0.5 ? [`seat ${i + 1}'s spot is out of boarding reach`] : []),
      ...(spots.some((t, j) => j !== i && Math.hypot(s.x - t.x, s.z - t.z) < 0.8) ? [`seat ${i + 1}'s spot is shared`] : []),
    ]);
    const treeAway = Math.hypot(SLEIGH_PAD.x - TREE.x, SLEIGH_PAD.z - TREE.z);
    check('the sleigh parks on open ground about 8 u from the tree, and every rider steps off onto an open spot of their own by it',
      blocked.length === 0 && spotFaults.length === 0 && treeAway > 6 && treeAway < 12, [...blocked.slice(0, 3), ...spotFaults.slice(0, 3)].join('; ') || `${treeAway.toFixed(1)} u from the tree`);

    // the seats: six inside the body behind Santa, apart; the lowest free one is picked
    const inside = SLEIGH_SEATS.every((s) => Math.abs(s.x) < SLEIGH_SIZE.half - 0.3 && s.z > SLEIGH_SIZE.back + 0.3 && s.z < SANTA_SEAT.z - 0.4) && SLEIGH_SEATS.every((s, i) => SLEIGH_SEATS.every((t, j) => i === j || Math.hypot(s.x - t.x, s.z - t.z) >= 0.5));
    const picks = freeSeat(new Set()) === 0 && freeSeat(new Set([0, 1])) === 2 && freeSeat(new Set([0, 1, 2, 3, 4, 5])) === -1;
    const seat = seatPlace(flightAt(30_000), 4, { x: 0, y: 0, z: 0, yaw: 0 });
    check('six seats inside the sleigh behind Santa, a rider takes the lowest free one, and sits on it in the air', inside && picks && SLEIGH_SEAT_COUNT === 6 && seat.y > 10, `seat 5 at height ${seat.y.toFixed(1)} 30 s into a lap`);

    // the seat as pose bits: through a hub's readPose; never with a cycle or a back seat or a bench; dropped whole by an older mask
    const rows = Array.from({ length: 6 }, (_, k) => readPose(packPose(42, 9, -6, 1, false, true, null, null, false, false, k))!);
    const bitsOk = rows.every((r, k) => readSleighSeat(r[4]) === k && (r[4] & 2) !== 0 && readSeat(r[4]) === null) && BITS === 2 ** 24 - 1 && SPARKLER === 2 ** 22 && IN_MATCH === 2 ** 23;
    const notWith = readSleighSeat(packPose(0, 0, 0, 0, false, true, null, null, true, false, 2)[4]) === -1 && readSleighSeat(packPose(0, 0, 0, 0, false, true, null, null, false, true, 2)[4]) === -1 && readSleighSeat(packPose(0, 0, 0, 0, false, false, null, null, false, false, 2)[4]) === -1;
    const benchDropped = readSeat(packPose(0, 0, 0, 0, false, true, null, { bench: 3, slot: 1 }, false, false, 1)[4]) === null;
    const oldMask = rows.every((r) => ((r[4] & 262143) & SLEIGH) === 0 && readSleighSeat(r[4] & 262143) === -1);
    check('a sleigh seat travels as pose bits (SLEIGH and three seat bits) through a hub, never with a cycle, a back seat or a bench, and an older client drops them', bitsOk && notWith && benchDropped && oldMask);

    // riders: shown only on a screen where the sleigh flies today (a tester's ?sleigh=1 puts nobody in the sky for others), seated there
    const c = new LiveCrowd();
    c.roster([{ id: 'santa-fan', card: readCard({ name: 'Nila' }) }]);
    const row = packPose(1, 0, 1, 0, false, true, null, null, false, false, 3);
    c.place('santa-fan', row);
    const hidden = c.people.get('santa-fan')!.away;
    c.sleighShown = true;
    const at = { x: 0, y: 0, z: 0, yaw: 0 };
    c.sleighSeat = (k, out) => {
      seatPlace(flightAt(40_000), k, at);
      return Object.assign(out, { x: at.x, y: at.y + 0.1, z: at.z, yaw: at.yaw });
    };
    c.place('santa-fan', row);
    for (let i = 0; i < 5; i++) c.step(1 / 60);
    const r = c.people.get('santa-fan')!;
    const seated = !r.away && r.sleighSeat === 3 && Math.hypot(r.x - at.x, r.y - at.y - 0.1, r.z - at.z) < 1e-9;
    check('a sleigh rider is hidden on a screen whose sleigh is not flying, and seated on the sleigh as that screen flies it where it is', hidden && seated);

    // Drop Gift: one act, its own number; pays the instant catch's coins under its daily cap, once a lap
    const app = readFileSync('src/App.tsx', 'utf8');
    const dropFn = app.slice(app.indexOf('const dropSleighGift'), app.indexOf('sleighActs.current = {'));
    const paysCatch = dropFn.includes('gift(day, FESTIVE_PAY.catch)') && dropFn.includes('sleighLive.giftLap === sleighLive.lap') && !/FESTIVE_PAY\.(?!catch)/.test(dropFn) && !/vote|hype/i.test(dropFn);
    const steps = app.includes("sleigh.lap > sleighLive.lap) return sleighActs.current.off('landed')");
    check('Drop Gift is act 19, pays the catch\'s 15 coins under its ten-a-day cap once a lap, and touches no votes; riders step off when their lap is over',
      GIFT_ACT === 19 && LAST_ACT === NY_CHEER_ACT + NY_CHEERS - 1 && NY_LANTERN_ACT === GIFT_ACT + 1 && readAct(GIFT_ACT) === GIFT_ACT && FESTIVE_PAY.catch.coins === 15 && FESTIVE_PAY.catch.paidPerDay === 10 && paysCatch && steps);

    // the pilot's lines: each place once, in order, long enough to read, apart; both voices have every line, the sign and the toasts
    const heard: CaptionKey[] = [];
    let lastAt = -1;
    let gap = Infinity;
    for (let ms = 0; ms < SLEIGH_LOOP * 1000; ms += 100) {
      const k = captionAt(flightAt(ms));
      if (k && k !== heard[heard.length - 1]) {
        heard.push(k);
        if (lastAt >= 0) gap = Math.min(gap, ms / 1000 - lastAt);
        lastAt = ms / 1000;
      }
    }
    const order: CaptionKey[] = ['go', 'courtyard', 'tower', 'avenue', 'busYard', 'eastRoad', 'home'];
    const voices = [COPY.general, COPY.local];
    const copyOk = voices.every((v) => order.every((k) => v.sleigh.captions[k].length > 8 && v.sleigh.captions[k].length <= 70) && v.sleigh.soon(3).includes('3') && v.sleigh.boarding(9, 4).includes('9') && v.sleigh.boarded(2, 9).title.includes('2') && v.sleigh.gift(15).title.includes('15') && v.sleigh.gift(0).title.length > 0 && v.sleigh.skySelfie.length > 0 && v.person.gift.length > 0 && v.hud.spots['sleigh-board'].length > 0 && v.hud.spots['sleigh-again'] !== v.hud.spots['sleigh-board'] && v.hud.spots['sleigh-gift'].length > 0 && v.hud.spots['sleigh-off'].length > 0);
    check('the pilot says each place once, in order, held long enough to read, and both voices have every line', heard.join() === order.join() && gap >= CAPTION_SECONDS && copyOk, `${heard.join(' > ')}; ${gap.toFixed(1)} s apart at least; boarding closes ${BOARD_CLOSE} s before the lift`);

    // the mesh: one material, no shadow, never culled; Fast lighter
    const [hi, lo] = [createSleighMesh(true), createSleighMesh(false)];
    const one = [hi, lo].every((m) => !Array.isArray(m.mesh.material) && !m.mesh.castShadow && !m.mesh.receiveShadow && !m.mesh.frustumCulled && m.mesh.material.customProgramCacheKey() === 'sleigh');
    check('the sleigh is one draw call (body, Santa, reindeer, bulbs, trail and gifts), casts no shadow, and Fast\'s is lighter', one && trisOf(lo.mesh) < trisOf(hi.mesh), `${num(trisOf(hi.mesh))} triangles on Full, ${num(trisOf(lo.mesh))} on Fast`);

    // Sheru Bhai's Christmas hat: on his head part, in the same one mesh
    const [plain, hatted] = [buildSheruGeometry(true, false), buildSheruGeometry(true, true)];
    const added = (hatted.index?.count ?? hatted.attributes.position.count) / 3 - (plain.index?.count ?? plain.attributes.position.count) / 3;
    check('Sheru Bhai wears a Santa hat at Christmas, in the same mesh (no extra call), and not otherwise', added > 20 && added < 400 && buildSheruGeometry(true, false) === plain, `+${added} triangles`);
  }
  check('the decor and the lights stay up in Drone view however far (skyline zone)', zoneDrawn(CHRISTMAS_ZONE, { camera: new THREE.Vector3(400, 120, 400), focus: new THREE.Vector3(0, 1, 0), drone: true, fast: true }) && decor.userData.zone === CHRISTMAS_ZONE);

  // The tree stands on the pedestal and nobody stands in its ring
  const ped = APJ_SPACE_SPEC.pedestal;
  const crowd: string[] = [];
  const pz = { x: 0, z: 0, yaw: 0, stride: 0, phase: 0 };
  for (const n of MOCK_NPC_ROSTER) for (let t = 0; t < 60; t += 0.5) {
    npcPose(n, t, pz);
    if (Math.hypot(pz.x - TREE.x, pz.z - TREE.z) < ped.r + 0.45) crowd.push(n.name);
  }
  check('the Starlight Tree fits the pedestal ring, and no student stands in it', Math.max(...TREE.tiers.map((t) => t.r)) < ped.r + 0.1 && TREE.collider.r < ped.r && TREE.tiers[0].y > TREE.base + 0.3 && crowd.length === 0, [...new Set(crowd)].join(', ') || `boughs ${TREE.tiers[0].r} wide on a ${ped.r} ring`);

  // Bulbs and stars sit in the air, never inside a wall, roof or post
  const buried: string[] = [];
  // the canteen's star stands on its signboard, so it is inside the stall's box by design (seen in the xmas-canteen shot)
  const mounted = LANTERNS.filter((l) => l.hook === undefined && l.id !== 'courtyard').map((l) => l.at.join());
  for (const b of bulbs) {
    const [x, y, z] = b.p;
    if (mounted.includes(b.p.join())) continue;
    const s = solidsNear(x, z).find((q) => q.tag !== 'ground' && y > q.y0 && y < q.y1 && distToSolid(x, z, q) < 0.015);
    if (s) buried.push(`${s.tag} at (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
  }
  check('every fairy light and paper star hangs in the open', buried.length === 0, buried.slice(0, 4).join('; ') + (buried.length > 4 ? ` +${buried.length - 4}` : ''));

  // Pen Fight, its arena shot, Bala and every APJ Space bench keep a clear view past the tree, the wires and the stars
  const blockers: Array<{ what: string; hit: (p: THREE.Vector3) => boolean }> = [
    { what: 'the tree', hit: (p) => p.y > TREE.base && p.y < TREE.starY + 0.5 && Math.hypot(p.x - TREE.x, p.z - TREE.z) < TREE.tiers[0].r + 0.1 },
    ...strandEnds().map((ends, i) => {
      const pts = Array.from({ length: 25 }, (_, k) => new THREE.Vector3(...sagAt(ends, k / 24)));
      return { what: `canopy wire ${i}`, hit: (p: THREE.Vector3) => pts.some((q) => q.distanceTo(p) < 0.2) };
    }),
    ...LANTERNS.map((l) => ({ what: `the ${l.id} star`, hit: (p: THREE.Vector3) => p.distanceTo(new THREE.Vector3(...l.at)) < l.r + 0.1 })),
  ];
  const blocked = (from: THREE.Vector3, to: THREE.Vector3): string | null => {
    const p = new THREE.Vector3();
    for (let k = 1; k < 80; k++) {
      p.lerpVectors(from, to, k / 80);
      const b = blockers.find((x) => x.hit(p));
      if (b) return b.what;
    }
    return null;
  };
  const views: string[] = [];
  const bench = (x: number) => { const [bx, bz] = atBench(x, 0); return new THREE.Vector3(bx, PEN_BENCH.y + 0.02, bz); };
  const bala = new THREE.Vector3(RIVAL_SPOT[0], RIVAL_SPOT[1] + 1.5, RIVAL_SPOT[2]);
  for (const aspect of [0.46, 1.78, 2.17]) {
    for (const [name, shot] of [['solo', benchShot(aspect, 'solo')], ['duo', benchShot(aspect, 'duo')], ['arena', arenaShot(aspect)]] as const) {
      for (const target of [bench(-0.6), bench(0), bench(0.6), bala]) {
        const b = blocked(shot.position, target);
        if (b) views.push(`${name} ${aspect}: ${b}`);
      }
    }
    for (const seat of SEATS.filter((x) => x.landmark === 'apj')) {
      const b = blocked(seatShot(seat, aspect).position, new THREE.Vector3(seat.x, seat.top + 0.55, seat.z));
      if (b) views.push(`${seat.id} ${aspect}: ${b}`);
    }
  }
  check('pen fight, arena shot, Bala and the APJ benches see past the tree, the canopy and the stars', views.length === 0, views.slice(0, 4).join('; ') || 'bench, both ends, Bala and three seats from 3 screen shapes');
}

console.log('\n== Front campus ==');
{
  // Gazebo garden: the entrance is open and walkable from the road, by the steps and by the ramp
  const E = GAZEBO_ENTRANCE;
  const rot = Math.atan2(E.out[0], E.out[1]);
  const [c, sn] = [Math.cos(rot), Math.sin(rot)];
  const at = (x: number, z: number): [number, number] => [E.centre[0] + x * c + z * sn, E.centre[1] - x * sn + z * c];
  /** Height of the highest low solid under a point: where the feet stand */
  const floorAt = (x: number, z: number) => Math.max(0, ...solidsNear(x, z).filter((b) => b.tag === 'low' && pointInPolygon(x, z, b.pts)).map((b) => b.y1));
  const lane = (lx: number) => {
    const bad: string[] = [];
    let last = 0;
    for (let lz = 3.23; lz >= -3.4; lz -= 0.1) {
      const [x, z] = at(lx, lz); // offset a hair so no sample sits exactly on the edge between two treads
      const feet = floorAt(x, z);
      if (Math.abs(feet - last) > 0.16) bad.push(`step of ${(feet - last).toFixed(2)} at ${lz.toFixed(1)}`);
      const hit = hitAt(x, z, 0.3, feet, 0.2);
      if (hit) bad.push(`${hit} at ${lz.toFixed(1)}`);
      last = feet;
    }
    return bad;
  };
  const stepsLane = lane(-1.2);
  const rampLane = lane(1.4);
  check('the gazebo garden is entered from the road by wide steps and by a ramp', stepsLane.length === 0 && rampLane.length === 0 && E.width >= 4, `${E.width.toFixed(1)} units wide; steps ${stepsLane.join(', ') || 'clear'}; ramp ${rampLane.join(', ') || 'clear'}`);
  const [bx, bz] = at(0, 0);
  const wallGap = [-1.4, -0.6, 0.6, 1.4].filter((lx) => hitAt(...at(lx, 0), 0.25, 0, 0.5) === 'fence');
  check('the balustrade leaves the entrance open and stops a jump everywhere else', wallGap.length === 0 && hitAt(...at(E.width / 2 + 0.05, 0), 0.2, 0, 0.5) === 'fence', `gap at ${bx.toFixed(1)}, ${bz.toFixed(1)}`);
  check('the garden entrance faces the junction, not the wall', roadClearance(...at(0, 4.5)) < 2.6, `road ${roadClearance(...at(0, 4.5)).toFixed(1)} units off`);

  // Black steps: in the corner where the park's two roadside edges meet, climbable from the apron, seats on the top tier looking out over the junction
  const S = BLACK_STEPS;
  const mid = (S.a0 + S.a1) / 2;
  const [edge1, edge2] = stepsEdgeAngles();
  const deg = (r: number) => (r * 180) / Math.PI;
  const apron = stepsApron();
  const climb: string[] = [];
  let before = 0;
  for (let r = S.tiers[0][0] - 1; r <= S.tiers[S.tiers.length - 1][1] - 0.05; r += 0.1) {
    const [x, z] = stepsPoint(r, mid);
    const feet = floorAt(x, z);
    if (Math.abs(feet - before) > 0.18) climb.push(`jump ${(feet - before).toFixed(2)} at r ${r.toFixed(1)}`);
    before = feet;
  }
  check('the black steps climb in five even treads from the apron, 0.17 at a time, to a back wall that stops a jump', S.tiers.length === 5 && climb.length === 0 && floorAt(...stepsPoint(S.back[0] + 0.25, mid)) >= S.back[2] - 0.01 && Math.abs(floorAt(...stepsPoint(S.seatRadius, mid)) - S.tiers[4][2]) < 0.01, climb.join(', ') || `top tier ${S.tiers[4][2]}`);
  const stepSeats = SEATS.filter((q) => q.landmark === 'steps');
  const floating = stepSeats.filter((q) => Math.abs(floorAt(q.x, q.z) - q.top) > 0.02);
  check('both seats on the steps sit on the top tier and look at the corner, out across the junction', stepSeats.length === 2 && floating.length === 0 && stepSeats.every((q) => Math.hypot(q.x + Math.sin(q.yaw) * S.seatRadius - S.centre[0], q.z + Math.cos(q.yaw) * S.seatRadius - S.centre[1]) < 0.4), stepSeats.map((q) => q.id).join(', '));
  const outline = PARK_SPEC.outline;
  const sameP = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
  check('the steps are centred on the park corner where its gate-road edge meets its west-road edge', sameP(S.centre, outline[8]) && sameP(S.edge1, outline[0]) && sameP(S.edge2, outline[7]), `corner ${S.centre.join(', ')}`);
  const arcEnds = [S.a0, S.a1].flatMap((a) => [S.tiers[0][0], S.back[1]].map((r) => stepsPoint(r, a)));
  check('the arc fills the corner: it stays inside the park, clear of the road, and stops 8 to 30 degrees short of each edge', S.a0 - edge1 > 0.14 && S.a0 - edge1 < 0.52 && edge2 - S.a1 > 0.14 && edge2 - S.a1 < 0.52 && arcEnds.every(([x, z]) => pointInPolygon(x, z, outline) && roadClearance(x, z) > 1), `${deg(S.a0 - edge1).toFixed(0)} and ${deg(edge2 - S.a1).toFixed(0)} degrees short, arc ${((S.a1 - S.a0) * S.seatRadius).toFixed(1)} long`);
  const alongEdges = [edge1 + 0.012, edge2 - 0.012].every((a) => [2, 4, 6, 8].every((r) => pointInPolygon(...stepsPoint(r, a), apron)));
  const apronOnRoad = apron.filter(([x, z]) => roadClearance(x, z) < -0.05);
  check('the apron fills the corner flush against both sidewalks, off the carriageway, and ends in front of the first tier', alongEdges && apronOnRoad.length === 0 && !pointInPolygon(...stepsPoint(S.tiers[0][0] + 0.3, mid), apron) && pointInPolygon(...stepsPoint(S.tiers[0][0] - 0.5, mid), apron), apronOnRoad.length ? `${apronOnRoad.length} points on the road` : `${apron.length} points`);
  const rimTrees = trunks.filter((t) => pointInPolygon(t.x, t.z, stepsSector(S.tiers[0][0] - 0.4, S.clearTo, S.a0 - 0.12, S.a1 + 0.12, 14)));
  check('no trunk stands on the steps, the apron, the rim or the seat cameras', rimTrees.length === 0, rimTrees.map((t) => `${t.x.toFixed(1)}, ${t.z.toFixed(1)}`).join('; '));

  // Park: the globe stands where the statue stood, ringed by its kerb; the sweeping walks keep trees off
  const [gx, , gz] = PARK_SPEC.statue;
  check('the globe is solid in the middle of its flowerbed and no tree grows through it', hitAt(gx, gz, 0.3, 0, 0.5) === 'prop' && !trunks.some((t) => Math.hypot(t.x - gx, t.z - gz) < 3.4));
  const treesOnWalks = PARK_WALKS.flatMap((w) => splinePoints(w.points, 40).filter(([x, z]) => trunks.some((t) => Math.hypot(t.x - x, t.z - z) < t.trunkR + w.width / 2)));
  check('the sweeping walks cross Central Park with no trunk on them', treesOnWalks.length === 0, list(treesOnWalks));

  // APJ Space: the south-west bed is one raised striped lawn between the outer walk and the fence, walled at the front and the back
  const bed = APJ_SOUTH_BED;
  const bedFloor = solids.filter((q) => q.tag === 'ground' && q.y1 > 0.3 && q.y1 < 0.6 && q.pts.length === bed.outline.length);
  const bedMid: [number, number] = [20, 9];
  check('the south bed is one raised floor at lawn level, from the courtyard rim to the south-east corner', bedFloor.length === 1 && pointInPolygon(...bedMid, bed.outline) && Math.abs(bedFloor[0].y1 - APJ_SPACE_SPEC.lawnLevel) < 0.01, `${bed.outline.length} corners, floor ${bedFloor[0]?.y1}`);
  const bedWallGap = (x: number, z: number) => Math.min(...[bed.front].map((w) => w.slice(1).reduce((m, q, i) => {
    const [p0, p1] = [w[i], q];
    const l2 = (p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2;
    const t = Math.max(0, Math.min(1, ((x - p0[0]) * (p1[0] - p0[0]) + (z - p0[1]) * (p1[1] - p0[1])) / l2));
    return Math.min(m, Math.hypot(x - (p0[0] + t * (p1[0] - p0[0])), z - (p0[1] + t * (p1[1] - p0[1]))));
  }, Infinity)));
  const treesInBed = trunks.filter((t) => pointInPolygon(t.x, t.z, bed.outline));
  const touching = trunks.filter((t) => bedWallGap(t.x, t.z) < t.trunkR + 0.3);
  check('the trees that grew in the gap are still there, framed by the lawn and clear of the walls', treesInBed.length >= 3 && touching.length === 0, `${treesInBed.length} in the bed; ${touching.map((t) => `${t.x.toFixed(1)}, ${t.z.toFixed(1)}`).join('; ') || 'none against a wall'}`);
  const corner = [[48.3, 11.4], [46, 12.4], [40, 10.5], [30, 11.5], [26, 12.2]];
  check('the lawn reaches the south-east corner and runs flush under both fences: nothing is left but the bed', corner.every(([x, z]) => pointInPolygon(x, z, bed.outline)) && bed.outline.some(([x, z]) => x > 49 && z > 10) && bed.outline.some(([x, z]) => x < 12.5 && z > 13), 'corner covered');
  const [fx, fz] = bed.front[0];
  const walkEnd = apjPoint(APJ_SPACE_SPEC.walk[1], APJ_SPACE_SPEC.lawnA1);
  const wallEnd = bed.front[bed.front.length - 1];
  check('the wall starts at the end of the outer walk by the lamp post, follows the terrace edge and ends at the fence', Math.hypot(fx - walkEnd[0], fz - walkEnd[1]) < 0.05 && wallEnd[1] > 13 && Math.hypot(fx - LAMP_POST_POSITIONS[3][0], fz - LAMP_POST_POSITIONS[3][2]) < 1.6, `front wall ${bed.front.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' to ')}`);
  const stairsLeft = solids.filter((q) => q.tag === 'low' && q.y1 < 0.4 && q.pts.some(([x, z]) => Math.hypot(x - apjPoint(15.8, APJ_SPACE_SPEC.lawnA1)[0], z - apjPoint(15.8, APJ_SPACE_SPEC.lawnA1)[1]) < 1.6));
  const pathStairs = solids.filter((q) => q.tag === 'low' && q.y1 < 0.4 && q.pts.some(([x, z]) => Math.hypot(x - apjPoint(9.65, APJ_SPACE_SPEC.lawnA1)[0], z - apjPoint(9.65, APJ_SPACE_SPEC.lawnA1)[1]) < 1.6));
  check('the outer walk no longer steps down at its west end, and the brick path keeps its steps there', stairsLeft.length === 0 && pathStairs.length >= 2, `${stairsLeft.length} treads at the walk, ${pathStairs.length} at the path`);
  const outer = [[-2.6, 1.6], [2.2, 1.6], [0, 3], [-1.3, 2.4]].map(([u, v]) => atBench(u, v));
  const lawnY = PEN_BENCH.ground + 0.01;
  check('the Pen Fight Arena stands on the walk at the bed edge: its outer side is the bed lawn, and a pen that falls off lands on it', outer.every(([x, z]) => pointInPolygon(x, z, bed.outline) && Math.abs(Math.max(...solids.filter((q) => q.tag === 'ground' && q.pts.length === bed.outline.length && pointInPolygon(x, z, q.pts)).map((q) => q.y1)) - PEN_BENCH.ground) < 0.01) && Math.abs(PEN_BENCH.y + floorBelowBench(1.5) - lawnY) < 1e-9 && Math.abs(PEN_BENCH.y + floorBelowBench(-1.5) - PEN_BENCH.ground) < 0.001, 'bench frame on the lawn');

  // Entry road: boards on posts at the verge, a speed breaker across the carriageway
  const badSigns = ROAD_SIGNS.filter((q) => roadClearance(q.x, q.z) < 0.5 || solids.some((b) => (b.tag === 'building' || b.tag === 'fence' || b.tag === 'gate') && distToSolid(q.x, q.z, b) < 0.3));
  check('the road signs stand on the verge, clear of the asphalt and the walls', badSigns.length === 0 && ROAD_SIGNS.length === 2, badSigns.map((q) => q.id).join(', ') || ROAD_SIGNS.map((q) => `${q.id} ${roadClearance(q.x, q.z).toFixed(1)} off`).join(', '));
  // all the printed signs are one mesh; each sheet still comes and goes with its own zone, so no board floats where its stall is not drawn
  const signMesh = full.group.children.find((o) => o.name === 'signs') as THREE.Mesh;
  const { zones, shown } = signMesh.userData.sheets as { zones: Partial<Record<SignSheet, ZoneSpec>>; shown: number[] };
  const canteenChunk = full.group.children.find((o) => o.name === 'chunk-canteen')!;
  const wasDrone = detailView.drone;
  detailView.drone = false;
  const showing = (p: { x: number; z: number }, off: number) => { full.updateDetail(new THREE.Vector3(p.x, 2, p.z + off)); return SIGN_SHEETS.filter((_, i) => shown[i] === 1); };
  const farOff = showing(zones.canteen!, 2000);
  const farHides = !canteenChunk.visible;
  const byCanteen = showing(zones.canteen!, 6);
  const nearShows = canteenChunk.visible;
  const byRoad = showing(zones.road!, 6);
  detailView.drone = wasDrone;
  const sheetNo = signMesh.geometry.attributes.aSheet.array as Float32Array;
  check('the printed signs share one draw call, and each still shows within its own reach only (the canteen board with its stall)',
    SIGN_SHEETS.every((_, i) => sheetNo.includes(i)) && farOff.join() === 'news' && farHides && byCanteen.includes('canteen') && nearShows && byRoad.includes('road'),
    `far off: ${farOff.join(', ')}; at the canteen: ${byCanteen.join(', ')}; at the road boards: ${byRoad.join(', ')}`);
  const ends = [-1, 1].map((k): [number, number] => [SPEED_BREAKER.x + SPEED_BREAKER.across[0] * k * (SPEED_BREAKER.width / 2 - 0.1), SPEED_BREAKER.z + SPEED_BREAKER.across[1] * k * (SPEED_BREAKER.width / 2 - 0.1)]);
  check('the speed breaker spans the carriageway, kerb to kerb', ends.every(([x, z]) => roadClearance(x, z) < 0.15) && roadClearance(SPEED_BREAKER.x, SPEED_BREAKER.z) < -2.2);

  // Handheld screens: the HUD keeps clear of a notch or camera cut-out on a phone held sideways
  const hud = readFileSync('src/ui/CampusHUD.tsx', 'utf8') + readFileSync('src/core/controller/MobileControls.tsx', 'utf8');
  check('the HUD and the touch controls respect the left and right safe areas', hud.includes('env(safe-area-inset-left)') && hud.includes('env(safe-area-inset-right)'));
}

// ================================================================ Living world: walking feel, the snack in hand, Biscuit
console.log('\n== Walking feel, snack in hand, Biscuit ==');
{
  // ---- Walking feel (controller/walkFeel.ts)
  const walkFor = (feel: WalkFeel, speed: number, seconds: number) => {
    let steps = 0;
    let maxY = 0;
    let maxSide = 0;
    let maxFov = 0;
    for (let i = 0; i < seconds * 60; i++) {
      const o = feel.update({ dt: 1 / 60, moved: speed / 60, vy: 0, onGround: true, yawRate: 0, time: i / 60 });
      if (o.step > 0) steps++;
      if (i > 60) {
        maxY = Math.max(maxY, Math.abs(o.y));
        maxSide = Math.max(maxSide, Math.abs(o.side));
        maxFov = Math.max(maxFov, o.fov);
      }
    }
    return { steps, maxY, maxSide, maxFov };
  };
  const stroll = walkFor(new WalkFeel(), PLAYER_MOTION.walk, 6);
  const dash = walkFor(new WalkFeel(), PLAYER_MOTION.run, 6);
  const expected = (speed: number) => cadenceAt(speed) * 6;
  check('walking is a stroll now and the sprint is unchanged, so every errand still times the same', PLAYER_MOTION.walk <= 4 && PLAYER_MOTION.walk >= 3 && PLAYER_MOTION.run >= 10, `walk ${PLAYER_MOTION.walk}, run ${PLAYER_MOTION.run} units/s`);
  check('steps follow the distance walked: about 2 a second strolling, 3 sprinting', Math.abs(stroll.steps - expected(PLAYER_MOTION.walk)) <= 1.5 && Math.abs(dash.steps - expected(PLAYER_MOTION.run)) <= 1.5, `${stroll.steps} and ${dash.steps} steps in 6 s`);
  check('the head bob is small at a walk, bigger at a sprint, and the sprint widens the lens', stroll.maxY > 0.01 && stroll.maxY <= FEEL.bob[0] + 0.005 && dash.maxY > stroll.maxY * 1.5 && dash.maxY <= FEEL.bob[1] + FEEL.breath + 0.005 && dash.maxFov > 3 && stroll.maxFov < 1 && stroll.maxSide > 0.005, `bob ${stroll.maxY.toFixed(3)} / ${dash.maxY.toFixed(3)}, lens +${dash.maxFov.toFixed(1)} degrees`);
  const settling = new WalkFeel();
  walkFor(settling, PLAYER_MOTION.run, 3);
  let rest = { y: 1, side: 1, roll: 1, fov: 1 };
  for (let i = 0; i < 90; i++) rest = settling.update({ dt: 1 / 60, moved: 0, vy: 0, onGround: true, yawRate: 0, time: 10 + i / 60 });
  check('stopping settles the view: no bob, sway, roll or wide lens a moment later', Math.abs(rest.y) <= FEEL.breath + 0.002 && Math.abs(rest.side) < 0.002 && Math.abs(rest.roll) < 0.002 && rest.fov < 0.3, `y ${rest.y.toFixed(4)}, roll ${rest.roll.toFixed(4)} after 1.5 s`);
  const lander = new WalkFeel();
  walkFor(lander, 0, 1);
  for (let i = 0; i < 30; i++) lander.update({ dt: 1 / 60, moved: 0, vy: -6, onGround: false, yawRate: 0, time: 0 });
  let dip = 0;
  let landStep = 0;
  let after = { y: 1 };
  for (let i = 0; i < 60; i++) {
    const o = lander.update({ dt: 1 / 60, moved: 0, vy: 0, onGround: true, yawRate: 0, time: 0 });
    dip = Math.min(dip, o.y);
    landStep = Math.max(landStep, o.step);
    after = o;
  }
  check('a landing dips the view and springs back', dip < -0.02 && dip >= -FEEL.dipMax - 1e-6 && Math.abs(after.y) < 0.006 && landStep > 0, `dip ${dip.toFixed(3)}, ${after.y.toFixed(4)} a second later`);
  const calm = new WalkFeel(0);
  const calmWalk = walkFor(calm, PLAYER_MOTION.run, 3);
  const odd = new WalkFeel().update({ dt: NaN, moved: NaN, vy: NaN, onGround: true, yawRate: NaN, time: NaN });
  const odd2 = new WalkFeel().update({ dt: 1 / 60, moved: NaN, vy: NaN, onGround: true, yawRate: Infinity, time: NaN });
  check('reduced motion keeps the view still (footsteps still count), and bad input stays finite', calmWalk.maxY === 0 && calmWalk.maxFov === 0 && calmWalk.steps > 5 && [odd, odd2].every((o) => Object.values(o).every(Number.isFinite)));

  // ---- The snack in the hand (canteen/carry.ts, avatarMesh.ts carryHand)
  const c: CarryState = { id: null, phase: 'empty', t: 0, nonce: 0 };
  const run = (seconds: number) => {
    const done: string[] = [];
    const hands: THREE.Vector3[] = [];
    for (let i = 0; i < seconds * 60; i++) {
      const r = stepCarry(c, 1 / 60);
      if (r) done.push(`${r.done}:${r.id}`);
      hands.push(carryHand(new THREE.Vector3(), carryPose(c).arm, i * 0.15, 0.5, 0));
    }
    return { done, hands };
  };
  const emptyEat = eatHeld(c);
  takeSnack('tea', c);
  const taking = run(TAKE_SECONDS + 0.1);
  const held = c.phase === 'holding' && holding(c);
  const ate = eatHeld(c);
  const eating = run(EAT_ARM_SECONDS + 0.1);
  takeSnack('samosa', c);
  run(TAKE_SECONDS + 0.1);
  giveHeld(c);
  const giving = run(GIVE_SECONDS + 0.1);
  const jumps = [taking, eating, giving].flatMap(({ hands }) => hands.slice(1).map((h, i) => h.distanceTo(hands[i])));
  check('a snack is taken, held, then eaten or given away once each', !emptyEat && held && ate && eating.done.join() === 'eaten:tea' && giving.done.join() === 'given:samosa' && c.phase === 'empty' && c.id === null && !holding(c));
  check('the hand moves smoothly through taking, eating and giving (no jumps)', jumps.every((d) => d < 0.06) && jumps.length > 100, `largest step ${Math.max(...jumps).toFixed(3)} per frame`);
  const handAt = (arm: number) => carryHand(new THREE.Vector3(), arm, 0, 0, 0);
  const [holdHand, mouthHand, offerHand, restHand] = [handAt(1), handAt(2), handAt(3.5), handAt(0)];
  check('held in front of the belt, lifted to the lips, held out low to give', holdHand.y > 0.82 && holdHand.y < 1.0 && holdHand.z > 0.18 && mouthHand.y > 1.08 && mouthHand.y < 1.3 && Math.abs(mouthHand.x) < 0.12 && mouthHand.z > 0.1 && offerHand.z > 0.38 && offerHand.y > 0.8 && restHand.y < 0.7 && carryArm(2.5).elbow === carryArm(1).elbow, `hold (${holdHand.toArray().map((n) => n.toFixed(2))}), lips (${mouthHand.toArray().map((n) => n.toFixed(2))})`);
  const heldFaults = ALL_SNACKS.filter((x) => {
    const g = heldSnackGeometry(x.id);
    const tris = g.attributes.position.count / 3;
    return !(g.attributes.position.array as Float32Array).every(Number.isFinite) || !g.boundingSphere || g.boundingSphere.radius > 0.12 || tris > 300 || tris < 4;
  }).map((x) => x.id);
  check('every snack has a small shape for the hand', heldFaults.length === 0, heldFaults.join(', ') || `${ALL_SNACKS.length} snacks, ${Math.max(...ALL_SNACKS.map((x) => heldSnackGeometry(x.id).attributes.position.count / 3))} triangles at most`);
  const shaderText: string[] = [];
  const fake = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
  getAvatarMaterial().onBeforeCompile(fake as any, null as any);
  shaderText.push(fake.vertexShader);
  check('the avatar shader carries with the same numbers as the hand solver (floats, not ints)', /float cy = .*max\(-iPose\.y/.test(shaderText[0]) && /mix\(mix\(1\.6000, 2\.3500, k2\), 0\.3500, k3\)/.test(shaderText[0]) && shaderText[0].includes('twist(p, n,'));
  const tday = '2026-12-11';
  const tnow = Date.UTC(2026, 11, 11, 6, 30);
  const tiredP = { ...emptyProgress(), coins: 50, energy: changeFreshness(emptyProgress().energy, tday, tnow, -60) };
  const bought = buySnackRule(tiredP, 'rose-milk', 20);
  const drunk = drinkJuice(bought.next, tday, tnow, 60);
  check('a juice refreshes when it is drunk, not when it is paid for', freshnessAt(bought.next.energy, tday, tnow) === freshnessAt(tiredP.energy, tday, tnow) && freshnessAt(drunk.next.energy, tday, tnow) > freshnessAt(bought.next.energy, tday, tnow) && bought.next.coins === 30 && drunk.events.length === 0);

  // ---- Biscuit (world/dog.ts, dogRig.ts)
  const yardFaults: string[] = [];
  for (let gx = -DOG_YARD - 0.4; gx <= DOG_YARD + 0.4; gx += 0.2) for (let gz = -DOG_YARD - 0.4; gz <= DOG_YARD + 0.4; gz += 0.2) {
    if (Math.hypot(gx, gz) > DOG_YARD + 0.4) continue;
    const [x, z] = [DOG_HOME.x + gx, DOG_HOME.z + gz];
    const hit = hitAt(x, z, 0.25, DOG_HOME.y - 0.05, 0.25);
    if (hit || !inWalkable(x, z) || Math.abs(floorAt(x, z, DOG_HOME.y) - DOG_HOME.y) > 0.1) yardFaults.push(`(${x.toFixed(1)}, ${z.toFixed(1)}) ${hit ?? 'floor'}`);
  }
  const crowd = MOCK_NPC_ROSTER.filter((n) => Math.hypot(n.homeAnchor[0] - DOG_HOME.x, n.homeAnchor[2] - DOG_HOME.z) < DOG_YARD + 1.2).map((n) => n.id);
  const benches = SEATS.filter((b) => Math.hypot(b.x - DOG_HOME.x, b.z - DOG_HOME.z) < DOG_YARD + 1).map((b) => b.id);
  check("Biscuit's yard by the canteen is open ground: no wall, trunk, seat or student", yardFaults.length === 0 && crowd.length === 0 && benches.length === 0 && walkable.some(([x, z]) => Math.hypot(x - DOG_HOME.x, z - DOG_HOME.z) < 0.5), [...yardFaults.slice(0, 4), ...crowd, ...benches].join(', ') || `home (${DOG_HOME.x}, ${DOG_HOME.z}), yard ${DOG_YARD}`);
  const dg = getDogGeometry();
  const parts = dg.attributes.part.array as Float32Array;
  check('Biscuit is one mesh with its shadow and heart, within the rig limits of old phones', DOG_PART_COUNT * 4 < 128 && Array.from(parts).every((v) => v >= 0 && v < DOG_PART_COUNT) && (dg.attributes.position.array as Float32Array).every(Number.isFinite) && dg.attributes.position.count / 3 < 1500, `${DOG_PART_COUNT} parts, ${dg.attributes.position.count / 3} triangles`);

  // A walk: the player's feet along a polyline at `speed`, the dog told every 1/60 s
  interface Walk { brain: DogBrain; x: number; z: number; events: string[]; poses: Array<[number, number]>; trail: Array<[number, number]>; bad: number }
  const M = Array.from({ length: DOG_PART_COUNT }, () => new THREE.Matrix4());
  const anim = restingAnim();
  const tickDog = (w: Walk, seconds: number, opts: { to?: [number, number]; speed?: number; holding?: boolean; unseen?: boolean } = {}) => {
    const speed = opts.speed ?? 0;
    for (let i = 0; i < seconds * 60; i++) {
      let moved = 0;
      if (opts.to && speed > 0) {
        const dx = opts.to[0] - w.x;
        const dz = opts.to[1] - w.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, speed / 60);
        if (d > 1e-6) {
          w.x += (dx / d) * step;
          w.z += (dz / d) * step;
          moved = step;
        }
      }
      w.trail.push([w.x, w.z]);
      const ev = w.brain.tick({ dt: 1 / 60, px: w.x, py: DOG_HOME.y, pz: w.z, speed: moved * 60, grounded: true, holding: opts.holding ?? false, unseen: opts.unseen ?? false });
      w.events.push(...ev.map((e: DogEvent) => e.type));
      const p = w.brain.pose;
      w.poses.push([p.x, p.z]);
      anim.stride = Math.min(1, p.speed);
      anim.gait += p.speed / 60;
      poseDog(M, p, anim);
      if (!M.every((m) => m.elements.every(Number.isFinite)) || !Number.isFinite(p.x + p.y + p.z + p.yaw)) w.bad++;
    }
  };
  const fresh = (x = DOG_HOME.x + 12, z = DOG_HOME.z + 6): Walk => ({ brain: new DogBrain(), x, z, events: [], poses: [], trail: [], bad: 0 });

  const w = fresh();
  tickDog(w, 3);
  const lounging = w.brain.mode === 'lounge' && w.brain.pose.lie > 0.9;
  tickDog(w, 4, { to: [DOG_HOME.x + 1.6, DOG_HOME.z + 1.2], speed: PLAYER_MOTION.walk, holding: true });
  const begged = w.brain.mode === 'beg' && w.events.includes('noticed') && w.poses.every(([x, z]) => Math.hypot(x - DOG_HOME.x, z - DOG_HOME.z) <= DOG_YARD + 1e-3);
  const reach = w.brain.distanceTo(w.x, w.z);
  w.brain.feed(GIVE_SECONDS * GIVE_GONE);
  tickDog(w, GIVE_SECONDS * GIVE_GONE + 0.2);
  const dogEating = w.brain.mode === 'eat' && !w.brain.approachable;
  tickDog(w, DOG_EAT_SECONDS);
  const following = w.brain.mode === 'follow' && w.events.includes('followed') && w.events.includes('munch') && w.events.includes('yip');
  check('Biscuit lounges, begs within its yard for a snack in hand, eats it and then follows', lounging && begged && reach < DOG_REACH && dogEating && following, `begged ${reach.toFixed(2)} from you`);

  // Follow along an L-shaped walk: it must stay on the path the player walked (so it cannot cut a corner through a wall)
  const start = w.poses.length;
  w.trail.length = 0;
  // at heel it walks a step to the right of your footsteps: the solids say how far it may
  const solidRoom = (x: number, z: number, dx: number, dz: number, far: number) => {
    for (let t = 0; t <= far; t += 0.05) if (hitAt(x + dx * t, z + dz * t, 0.05, DOG_HOME.y - 0.05, 0.25) || !inWalkable(x + dx * t, z + dz * t)) return t;
    return far;
  };
  w.brain.room = solidRoom;
  const legs: Array<[number, number]> = [[w.x, w.z - 9], [w.x + 10, w.z - 9], [w.x + 10, w.z - 2]];
  for (const leg of legs) tickDog(w, 4, { to: leg, speed: PLAYER_MOTION.walk });
  // (its first second crosses the short gap from where it begged to your first footstep)
  const offPath = w.poses.slice(start + 60).map(([x, z]) => Math.min(...w.trail.map(([a, b]) => Math.hypot(a - x, b - z))));
  const gaps = w.poses.slice(start + 60).map(([x, z], i) => Math.hypot(w.trail[i + 60]?.[0] - x, w.trail[i + 60]?.[1] - z));
  tickDog(w, 2.5);
  const sat = w.brain.pose.sit > 0.8 && w.brain.distanceTo(w.x, w.z) < 1.9;
  // (this walk is a straight line, not a real route, so it passes through the stall: only a wall the heel step itself walks into counts)
  const solidAt = (x: number, z: number) => hitAt(x, z, 0.12, DOG_HOME.y - 0.05, 0.25);
  const inSolid = w.poses.slice(start + 60).filter(([x, z]) => {
    if (!solidAt(x, z)) return false;
    let best = Infinity;
    let near: [number, number] = [x, z];
    for (const [a, c] of w.trail) {
      const d = Math.hypot(a - x, c - z);
      if (d < best) [best, near] = [d, [a, c]];
    }
    return !solidAt(near[0], near[1]);
  }).length;
  check('following, it keeps to your own footsteps at heel, close by, never in a wall, and sits beside you when you stop', Math.max(...offPath) < DOG_HEEL + 0.05 && Math.max(...gaps) < 2.2 && sat && inSolid === 0 && w.brain.distanceTo(w.x, w.z) < 1, `off the path ${Math.max(...offPath).toFixed(2)} at most, ${Math.max(...gaps).toFixed(1)} away at most, sits ${w.brain.distanceTo(w.x, w.z).toFixed(2)} away${sat ? '' : ', not sitting'}${inSolid ? `, ${inSolid} frames stepped into a wall` : ''}`);
  // Along a wall on the right, then past a pillar block: it comes in to keep its distance, smoothly, and goes back out to heel
  {
    const h = fresh(0, 0);
    const wallX = (z: number) => (z < -12 && z > -16 ? 0.45 : 0.9);
    h.brain.room = (x, z, dx, dz, far) => (dx > 1e-6 ? Math.min(far, Math.max(0, (wallX(z) - x) / dx)) : far);
    h.brain.adopt(0, DOG_HOME.y, 0, 0);
    const from = h.poses.length;
    tickDog(h, 7, { to: [0, -25], speed: PLAYER_MOTION.walk });
    const poses = h.poses.slice(from);
    const worst = Math.max(...poses.map(([x, z]) => x - (wallX(z) - 0.28)));
    const sideJump = Math.max(...poses.slice(1).map(([x], i) => Math.abs(x - poses[i][0])));
    const outAgain = poses[poses.length - 1][0];
    check('at heel it keeps clear of a wall on your right and squeezes past a pillar smoothly', worst <= 0.005 && sideJump < 0.1 && outAgain > 0.45 && h.bad === 0, `closest ${(0.28 - worst).toFixed(2)} from the wall, largest sideways step ${sideJump.toFixed(3)}, ${outAgain.toFixed(2)} out after the pillar`);
  }

  // Sprint in one long line: it keeps up for a while, then sits down winded
  const sprintStart = w.events.length;
  let windedAt = -1;
  for (let k = 0; k < (DOG_STAMINA_SECONDS + 10) * 4 && windedAt < 0; k++) {
    tickDog(w, 0.25, { to: [w.x + 100, w.z], speed: PLAYER_MOTION.run });
    if (w.events.slice(sprintStart).some((e) => e === 'winded' || e === 'lost')) windedAt = k * 0.25;
  }
  const how = w.events.slice(sprintStart).find((e) => e === 'winded' || e === 'lost');
  check('a long sprint winds it: it keeps up for a good while, then sits and pants', how === 'winded' && windedAt > DOG_STAMINA_SECONDS - 3 && windedAt < DOG_STAMINA_SECONDS + 3 && w.brain.mode === 'winded', `${how ?? 'never'} after ${windedAt.toFixed(1)} s of sprinting at ${PLAYER_MOTION.run} (sprint counts from ${DOG_SPRINT})`);
  tickDog(w, 1);
  const panted = w.events.slice(sprintStart).includes('pant');
  const dogAt: [number, number] = [w.brain.pose.x, w.brain.pose.z];
  tickDog(w, 6, { to: [dogAt[0] + 1.5, dogAt[1]], speed: PLAYER_MOTION.run });
  check('walk back to it and it follows again', panted && w.events.includes('back') && w.brain.mode === 'follow');

  // Outrun it with the strongest snack: it loses you, waits, then goes home once out of sight
  const lostStart = w.events.length;
  for (let k = 0; k < 80 && !w.events.slice(lostStart).some((e) => e === 'lost' || e === 'winded'); k++) tickDog(w, 0.25, { to: [w.x + 100, w.z], speed: PLAYER_MOTION.run * MAX_SPEED_BOOST });
  const gaveUp = w.events.slice(lostStart).find((e) => e === 'lost' || e === 'winded');
  tickDog(w, WINDED_SECONDS + 0.5, { to: [w.x + 60, w.z], speed: PLAYER_MOTION.walk });
  const headedHome = w.events.slice(lostStart).includes('home') && w.brain.mode === 'home';
  tickDog(w, 1, { unseen: true });
  check('outrun or left behind, it waits, then heads home and is back at the canteen once out of sight', !!gaveUp && headedHome && w.brain.mode === 'lounge' && Math.hypot(w.brain.pose.x - DOG_HOME.x, w.brain.pose.z - DOG_HOME.z) < 0.01, `${gaveUp} (gap limit ${DOG_LOST_GAP})`);

  // A map jump while it follows sends it home at once; horn and whistle; nonsense input
  const v = fresh(DOG_HOME.x + 2, DOG_HOME.z + 2);
  v.brain.adopt(v.x, DOG_HOME.y, v.z, 0);
  tickDog(v, 0.5);
  v.x += 80;
  tickDog(v, 0.2);
  const jumpedHome = v.brain.mode === 'lounge';
  v.brain.adopt(v.x, DOG_HOME.y, v.z, 0);
  const barked = v.brain.cue('horn', false);
  const evBefore = v.events.length;
  tickDog(v, 1);
  const barks = v.events.slice(evBefore).filter((e) => e === 'bark').length;
  const hid = v.brain.cue('whistle', true) && v.brain.act === 'cower';
  tickDog(v, 0.2, { to: [v.x - 6, v.z], speed: PLAYER_MOTION.walk });
  tickDog(v, 1.2);
  const tucked = v.brain.distanceTo(v.x, v.z);
  const z0 = new DogBrain();
  z0.tick({ dt: NaN, px: NaN, py: 0, pz: 0, speed: NaN, grounded: true, holding: true, unseen: false });
  z0.tick({ dt: 1 / 60, px: 1, py: 0, pz: Infinity, speed: 3, grounded: true, holding: false, unseen: false });
  check('the map sends it home, the horn gets two barks, a whistle tucks it in behind your legs', jumpedHome && barked && barks === 2 && hid && tucked < 1.1 && Number.isFinite(z0.pose.x + z0.pose.z), `${tucked.toFixed(2)} behind you`);
  check('every pose of every walk above is finite', w.bad + v.bad === 0, `${w.poses.length + v.poses.length} poses`);

  // Copy and conduct
  const dogCopyOk = (['general', 'local'] as const).every((k) => {
    const d = DOG_COPY[k].dog;
    return d.name === 'Biscuit' && d.fed.length >= 2 && d.pat.length >= 2 && [d.noticed, d.winded, d.lost, d.back, d.home, d.horn, d.whistle, ...d.fed, ...d.pat].every((x) => x.title.trim() && x.body.trim() && x.body.length <= 120) && DOG_COPY[k].hud.spots.feed.includes('Biscuit') && DOG_COPY[k].canteen.handoff.lines.length >= 2;
  });
  const fedOnce = changeConduct(emptyProgress(), tday, 'dog-fed');
  const fedTwice = changeConduct(fedOnce.next, tday, 'dog-fed');
  check('Biscuit and the hand-off speak both voices, and sharing a snack is +2 conduct once a day', dogCopyOk && fedOnce.next.conduct.score === CONDUCT_START + CONDUCT_RULES['dog-fed'].delta && CONDUCT_RULES['dog-fed'].delta > 0 && fedTwice.next === fedOnce.next);

  // Biscuit's model (public/models/dog.glb, dogModel.ts): meshopt + quantized, fitted, painted, one draw call, its clips and moods
  pending.push((async () => {
    const file = readFileSync('public/models/dog.glb');
    const head = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { extensionsRequired?: string[]; animations?: Array<{ name: string }> };
    const packed = ['EXT_meshopt_compression', 'KHR_mesh_quantization'].every((e) => head.extensionsRequired?.includes(e));
    let model: DogModel;
    try {
      model = await parseDogModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    } catch (e) {
      check("Biscuit's model loads (GLTFLoader with the meshopt decoder)", false, String(e));
      return;
    }
    check("Biscuit's model loads through GLTFLoader with the meshopt decoder (EXT_meshopt_compression, KHR_mesh_quantization) and has Idle and Walking", packed && !!head.animations?.some((a) => a.name.endsWith('Idle')) && !!head.animations?.some((a) => a.name.endsWith('Walking')));
    const { mesh, root, size } = model;
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.visible) meshes.push(o as THREE.Mesh);
    });
    const tris = (mesh.geometry.index?.count ?? 0) / 3;
    const finite = (mesh.geometry.attributes.position.array as Float32Array).every(Number.isFinite);
    check("Biscuit's model is ONE skinned mesh with one material (eyes, nose, collar and tag, shadow and heart included), lean enough for a phone",
      meshes.length === 1 && meshes[0] === mesh && (mesh as THREE.SkinnedMesh).isSkinnedMesh && !Array.isArray(mesh.material) && tris > 602 && tris < 1600 && finite && mesh.skeleton.bones.length <= 32,
      `${meshes.length} mesh, ${num(tris)} triangles, ${mesh.skeleton.bones.length} bones`);
    {
      // Christmas: a Santa hat on the head bone, part of the same skinned mesh
      const hatted = await parseDogModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), { hat: true });
      const hatTris = (hatted.mesh.geometry.index?.count ?? 0) / 3;
      let hattedMeshes = 0;
      hatted.root.traverse((o) => void ((o as THREE.Mesh).isMesh && o.visible && hattedMeshes++));
      check("Biscuit's Santa hat (Christmas) is part of the same one mesh and keeps him lean", hattedMeshes === 1 && hatTris > tris + 20 && hatTris < 1600, `${num(hatTris)} triangles with the hat`);
    }
    // pose it as DogLayer does, and measure where the skin really is
    const skinned = () => {
      root.updateMatrixWorld(true);
      const pos = mesh.geometry.attributes.position;
      const v = new THREE.Vector3();
      const box = new THREE.Box3();
      // the model's own vertices only (the extras are the eyes, nose, collar, tag, shadow and heart, appended after them)
      for (let i = 0; i < 1206; i++) box.expandByPoint(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld));
      return box;
    };
    const pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, sit: 0, lie: 0, lookX: 0, lookZ: 1 };
    const an = restingAnim();
    for (let i = 0; i < 30; i++) poseDogModel(model, pose, an, 0, 1 / 60);
    const stand = skinned();
    check("Biscuit stands about the old dog's size, paws on the ground, facing +Z (0.6 units to the top of the head; 1 unit = 1.2 m)",
      Math.abs(size.height - 0.6) < 0.01 && stand.max.y > 0.55 && stand.max.y < 0.65 && Math.abs(stand.min.y) < 0.03 && size.withers > 0.3 && size.withers < 0.5 && stand.max.z > -stand.min.z * 0.7,
      `head ${stand.max.y.toFixed(3)}, paws ${stand.min.y.toFixed(3)}, withers ${size.withers.toFixed(3)}, nose to tail ${size.length.toFixed(2)}`);
    // the walk: the paws move and stay on the ground; quicker ground, quicker cadence
    const walkAnim = { ...restingAnim(), stride: 1 };
    let lowest = 1;
    let highest = -1;
    const paw = (mesh.skeleton.bones.find((b) => b.name === 'Bone016') ?? mesh.skeleton.bones[0]) as THREE.Bone;
    const pawAt = new THREE.Vector3();
    const zs: number[] = [];
    for (let i = 0; i < 100; i++) {
      poseDogModel(model, pose, walkAnim, 1.2 / 60, 1 / 60);
      const box = skinned();
      lowest = Math.min(lowest, box.min.y);
      highest = Math.max(highest, box.min.y);
      zs.push(paw.getWorldPosition(pawAt).z);
    }
    const swing = Math.max(...zs) - Math.min(...zs);
    check("Biscuit's walk is the model's Walking clip: the paws swing and never sink into the ground or float off it", swing > 0.1 && lowest > -0.03 && highest < 0.06, `paw swing ${swing.toFixed(2)}, lowest ${lowest.toFixed(3)}, highest ${highest.toFixed(3)}`);
    // the moods laid over the clips: sitting tips the head up and the rump down; lying puts the belly on the ground
    for (let i = 0; i < 30; i++) poseDogModel(model, { ...pose, sit: 1 }, restingAnim(), 0, 1 / 60);
    const sitting = skinned();
    for (let i = 0; i < 30; i++) poseDogModel(model, { ...pose, lie: 1 }, restingAnim(), 0, 1 / 60);
    const lying = skinned();
    check('Biscuit sits up and lies down on the model (bones turned over the clips), never under the ground',
      sitting.max.y > 0.58 && lying.max.y < stand.max.y - 0.12 && sitting.min.y > -0.04 && lying.min.y > -0.04,
      `sitting ${sitting.min.y.toFixed(2)}..${sitting.max.y.toFixed(2)}, lying ${lying.min.y.toFixed(2)}..${lying.max.y.toFixed(2)}`);
    // the heart: folded away at 0, over the head when happy
    const heartBone = mesh.skeleton.bones.find((b) => b.name === 'dog-heart')!;
    poseDogModel(model, pose, { ...restingAnim(), heart: 0 }, 0, 1 / 60);
    const hidden = heartBone.scale.x === 0;
    poseDogModel(model, pose, { ...restingAnim(), heart: 0.5 }, 0, 1 / 60);
    check("Biscuit's heart is folded away until it is happy, then pops up over its head", hidden && heartBone.scale.x > 0.5 && heartBone.position.y > stand.max.y, `heart at ${heartBone.position.y.toFixed(2)}`);
  })());
}

// ================================================================ PT Sir: the chase, the cut-scene, the redemption lap
console.log('\n== PT Sir ==');
{
  const today = '2026-12-11';
  // ---- When he comes: the meter, the hour, the cooldown, a lap already run today
  const base = { conduct: 32, hour: 10, now: 1000, until: 0, lappedToday: false };
  // any hour below 50: his rounds in his hours, the Night Duty patrol after them
  const whenOk = ptEligible(base) && !ptEligible({ ...base, conduct: PT_CONDUCT }) && ptEligible({ ...base, conduct: PT_CONDUCT - 1 }) && ptEligible({ ...base, hour: PT_HOURS[0] - 0.01 }) &&
    ptEligible({ ...base, hour: 2 }) && ptEligible({ ...base, hour: 23.5 }) && !ptEligible({ ...base, until: 1001 }) && !ptEligible({ ...base, lappedToday: true }) &&
    !ptNightDuty(32, 10) && ptNightDuty(32, PT_HOURS[1]) && ptNightDuty(32, 2) && !ptNightDuty(PT_CONDUCT, 23) && !ptNightDuty(5, 20) && ptNightDuty(5, 22) &&
    PT_CONDUCT > CONDUCT_LOW && PT_CONDUCT < CONDUCT_START;
  const cooldownsOk = PT_COOLDOWN.lap >= 600 && PT_COOLDOWN.escape >= 180 && PT_COOLDOWN.bail >= 180 && PT_COOLDOWN.fail >= 180;

  /** The player walks round a wide circle: the brain is plain rules, the campus comes later */
  type ChaseRun = { brain: PtChase; a: number; events: PtEvent[]; poses: Array<[number, number]>; path: Array<[number, number]>; bad: number; t: number };
  const R = 40;
  const ring = (): ChaseRun => ({ brain: new PtChase(), a: 0, events: [], poses: [], path: [], bad: 0, t: 0 });
  const go = (c: ChaseRun, seconds: number, speed: number, freedom: PtFreedom = 'free', eligible = true, stop?: (e: PtEvent) => boolean, alert = false): number => {
    const from = c.t;
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      c.a += speed / 60 / R;
      c.t += 1 / 60;
      const x = Math.cos(c.a) * R;
      const z = Math.sin(c.a) * R;
      c.path.push([x, z]);
      const ev = c.brain.tick({ dt: 1 / 60, x, y: 0, z, freedom, eligible, alert });
      c.events.push(...ev);
      if (c.brain.shown) c.poses.push([c.brain.pose.x, c.brain.pose.z]);
      if (![c.brain.pose.x, c.brain.pose.y, c.brain.pose.z, c.brain.pose.yaw].every(Number.isFinite)) c.bad++;
      if (stop && ev.some(stop)) break;
    }
    return c.t - from;
  };
  const has = (c: ChaseRun, type: PtEvent['type']) => c.events.some((e) => e.type === type);
  const busy = ring();
  go(busy, 120, PLAYER_MOTION.walk, 'busy');
  const unfit = ring();
  go(unfit, 120, PLAYER_MOTION.walk, 'free', false);
  const waits = ring();
  go(waits, 30, PLAYER_MOTION.walk);
  go(waits, 60, 0, 'paused');
  const waited = !has(waits, 'appear');
  const lateBy = go(waits, 10, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'appear');
  const hidden = ring();
  hidden.brain.unseen = () => false;
  go(hidden, 60, PLAYER_MOTION.walk);
  const inView = has(hidden, 'appear');
  hidden.brain.unseen = () => true;
  go(hidden, 0.1, PLAYER_MOTION.walk);
  check('PT Sir comes only for a meter below 50 (on his rounds by day, on Night Duty after hours), after a while of free roaming, out of sight, never during an errand, match or seat, never in a cooldown or after a lap today',
    whenOk && cooldownsOk && !has(busy, 'appear') && !has(unfit, 'appear') && waited && lateBy > 4 && lateBy < 6 && !inView && has(hidden, 'appear'),
    `below ${PT_CONDUCT}, any hour (Night Duty outside ${PT_HOURS[0]}:00 to ${PT_HOURS[1]}:00), after ${PT.armSeconds} s free; cooldowns ${Object.values(PT_COOLDOWN).join('/')} s`);

  // ---- Sent for: standing still after a trip by the map (no footsteps to come from), or every spot behind in sight, he is dispatched from
  // the nearest open point and runs in; at night sooner. Without a dispatch point he waits; a point too near or too far is refused
  const still = (night: boolean, at: { x: number; y: number; z: number } | null, seen = false) => {
    const b = new PtChase();
    const events: PtEvent[] = [];
    let when = -1;
    let asked = 0;
    b.dispatch = (x, y, z) => {
      asked++;
      return at && { x: x + at.x, y: y + at.y, z: z + at.z };
    };
    if (seen) b.unseen = () => false;
    for (let i = 0; i < 60 * 60; i++) {
      const ev = b.tick({ dt: 1 / 60, x: 5, y: 0, z: 5, freedom: 'free', eligible: true, night });
      events.push(...ev);
      if (when < 0 && ev.some((e) => e.type === 'appear')) when = (i + 1) / 60;
    }
    const sent = events.find((e) => e.type === 'appear');
    return { b, when, sent: sent?.type === 'appear' && sent.dispatched === true, caught: events.some((e) => e.type === 'caught'), asked };
  };
  const dayStill = still(false, { x: 0, y: 0, z: -16 });
  const nightStill = still(true, { x: 12, y: 0, z: 9 });
  const noPoint = still(false, null);
  const tooNear = still(false, { x: 0, y: 0, z: -4 });
  const tooFar = still(false, { x: 0, y: 0, z: -40 });
  check('below 50 PT Sir is sent for even to a player standing still with no footsteps behind them: from the nearest open point, sooner on Night Duty, and he runs in and catches them',
    dayStill.sent && Math.abs(dayStill.when - PT.armSeconds - PT_DISPATCH.after) < 0.1 && dayStill.caught && nightStill.sent && Math.abs(nightStill.when - PT_NIGHT.armSeconds - PT_DISPATCH.after) < 0.1 &&
      nightStill.caught && PT_NIGHT.armSeconds < PT.armSeconds && noPoint.when < 0 && tooNear.when < 0 && tooFar.when < 0 && noPoint.asked < 60 * 2 * 60 / 10 &&
      [dayStill.b, nightStill.b].every((b) => [b.pose.x, b.pose.y, b.pose.z, b.pose.yaw].every(Number.isFinite)),
    `sent after ${dayStill.when.toFixed(1)} s by day, ${nightStill.when.toFixed(1)} s on Night Duty; ${noPoint.asked} searches in a minute with nowhere to come from`);

  // ---- A stroll is caught; a sprint (with a second to react) loses him; both on the player's own footsteps
  const walker = ring();
  const appearAt = go(walker, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'appear');
  const arc = (c: ChaseRun) => {
    let d = Math.atan2(Math.sin(c.a - Math.atan2(c.brain.pose.z, c.brain.pose.x)), Math.cos(c.a - Math.atan2(c.brain.pose.z, c.brain.pose.x)));
    if (d < 0) d += Math.PI * 2;
    return d * R;
  };
  const spawnGap = arc(walker);
  const caughtIn = go(walker, 40, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'caught');
  const caught = has(walker, 'caught') && walker.brain.phase === 'caught';
  const sprinter = ring();
  go(sprinter, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'appear');
  go(sprinter, 1, PLAYER_MOTION.walk);
  const escapedIn = 1 + go(sprinter, 40, PLAYER_MOTION.run, 'free', true, (e) => e.type === 'escaped');
  const escape = sprinter.events.find((e) => e.type === 'escaped');
  const onTrail = (c: ChaseRun) => Math.max(...c.poses.map(([x, z]) => Math.min(...c.path.map(([a, b]) => Math.hypot(a - x, b - z)))));
  const offTrail = Math.max(onTrail(walker), onTrail(sprinter));
  check('a stroll is caught, a sprint loses him, and he only ever runs on the player\'s own footsteps',
    Math.abs(appearAt - PT.armSeconds) < 0.1 && Math.abs(spawnGap - PT.spawnBack) < 0.6 && caught && caughtIn > 4 && caughtIn < 15 && escape?.type === 'escaped' && escape.why === 'gap' && escapedIn < PT.giveUp && escapedIn > 5 && offTrail < 0.1 && PT.speed > PLAYER_MOTION.walk && PT.speed < PLAYER_MOTION.run && walker.bad + sprinter.bad === 0,
    `appears ${spawnGap.toFixed(1)} back, catches a stroller in ${caughtIn.toFixed(1)} s, a sprinter is gone in ${escapedIn.toFixed(1)} s; ${offTrail.toFixed(3)} off the footsteps at most`);

  // ---- The zero-honour alert: sooner, over a longer day, a short grace instead of the cooldown, a reach that takes a corner-cutter
  const zero = { conduct: 0, hour: 10, now: 100_000, until: 100_000 + PT_COOLDOWN.escape * 1000, since: 100_000, lappedToday: false };
  const alertWhen = !ptEligible(zero) && ptEligible({ ...zero, now: zero.since + PT_ALERT.grace * 1000 }) && ptEligible({ ...zero, conduct: PT_ALERT_CONDUCT, now: zero.since + PT_ALERT.grace * 1000 }) &&
    !ptEligible({ ...zero, conduct: PT_ALERT_CONDUCT + 1, now: zero.since + PT_ALERT.grace * 1000 }) && ptEligible({ ...zero, hour: 6, until: 0 }) && ptEligible({ ...zero, hour: 20.9, until: 0 }) &&
    !ptNightDuty(0, 6) && !ptNightDuty(0, 20.9) && ptNightDuty(0, 21) && ptNightDuty(0, 5.9) && ptNightDuty(20, 7) && ptEligible({ ...zero, hour: 23, until: 0 });
  const quick = ring();
  const quickAt = go(quick, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'appear', true);
  const quickCaught = go(quick, 40, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'caught', true);
  const inSight = ring();
  inSight.brain.unseen = () => false;
  const seenAt = go(inSight, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'appear', true);
  const fled = ring();
  go(fled, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'appear', true);
  go(fled, 1, PLAYER_MOTION.walk, 'free', true, undefined, true);
  go(fled, 40, PLAYER_MOTION.run, 'free', true, (e) => e.type === 'escaped', true);
  const fledOk = fled.events.some((e) => e.type === 'escaped' && e.why === 'gap');
  check('at Conduct 15 or less PT Sir comes in 8 s, on his rounds 06:00 to 21:00 (Night Duty after), 45 s after the last chase, catches a stroller sooner, and a sprint still loses him',
    alertWhen && Math.abs(quickAt - PT_ALERT.armSeconds) < 0.1 && has(quick, 'caught') && quickCaught < caughtIn && has(inSight, 'appear') && Math.abs(seenAt - PT_ALERT.armSeconds - PT_ALERT.seenAfter) < 0.1 &&
      fledOk && PT.speed * PT_ALERT.speedBoost < PLAYER_MOTION.run && PT_ALERT.catchReach > PT.catchReach && quick.bad + inSight.bad + fled.bad === 0,
    `appears after ${quickAt.toFixed(1)} s (${seenAt.toFixed(1)} s if always in sight), catches a stroller in ${quickCaught.toFixed(1)} s (normally ${caughtIn.toFixed(1)} s); a sprinter escapes`);

  // ---- An errand, a match or a seat calls a chase off; so does a jump across the map; nonsense input changes nothing
  const off1 = ring();
  go(off1, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'go');
  go(off1, 0.5, PLAYER_MOTION.walk);
  go(off1, 0.2, PLAYER_MOTION.walk, 'busy');
  const calledOff = off1.events.some((e) => e.type === 'escaped' && e.why === 'called-off') && off1.brain.phase === 'off';
  const off2 = ring();
  go(off2, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'go');
  const jumpEv = off2.brain.tick({ dt: 1 / 60, x: 500, y: 0, z: 500, freedom: 'free', eligible: true });
  const jumpedOff = jumpEv.some((e) => e.type === 'escaped' && e.why === 'called-off') && off2.brain.phase === 'off';
  const paused = ring();
  go(paused, 60, PLAYER_MOTION.walk, 'free', true, (e) => e.type === 'go');
  const before = { ...paused.brain.pose };
  go(paused, 3, 0, 'paused');
  const froze = paused.brain.pose.x === before.x && paused.brain.pose.z === before.z && paused.brain.chasing;
  const z0 = new PtChase();
  z0.tick({ dt: NaN, x: NaN, y: 0, z: 0, freedom: 'free', eligible: true });
  z0.tick({ dt: 1 / 60, x: 1, y: 0, z: Infinity, freedom: 'free', eligible: true });
  check('a session or seat calls the chase off, so does the map; a window makes him wait', calledOff && jumpedOff && froze && Number.isFinite(z0.pose.x + z0.pose.z));

  // ---- On the real campus: chased round the Sports Ground, he stands only on free ground, and the lunge sees the solids
  const solidsClear = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
    for (let i = 0; i <= n; i++) if (hitAt(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 0.05)) return false;
    return true;
  };
  const real = new PtChase();
  real.clear = solidsClear;
  const lapPath: Array<[number, number]> = [];
  let [lx, lz] = [LAP_START.x, LAP_START.z];
  for (let lapN = 0; lapN < 3; lapN++) {
    for (const [gx, gz] of LAP_GATES) {
      while (Math.hypot(gx - lx, gz - lz) > 0.5) {
        const d = Math.hypot(gx - lx, gz - lz);
        lx += ((gx - lx) / d) * (PLAYER_MOTION.walk / 60);
        lz += ((gz - lz) / d) * (PLAYER_MOTION.walk / 60);
        lapPath.push([lx, lz]);
      }
    }
  }
  const realFaults: string[] = [];
  let realCaught = false;
  for (const [x, z] of lapPath) {
    const ev = real.tick({ dt: 1 / 60, x, y: 0, z, freedom: 'free', eligible: true });
    if (ev.some((e) => e.type === 'appear') && (hitAt(real.pose.x, real.pose.z, 0.3) || !inWalkable(real.pose.x, real.pose.z, 1))) realFaults.push('appears in a wall');
    if (real.shown && hitAt(real.pose.x, real.pose.z, 0.25)) realFaults.push(`in ${hitAt(real.pose.x, real.pose.z, 0.25)} at (${real.pose.x.toFixed(1)}, ${real.pose.z.toFixed(1)})`);
    if (ev.some((e) => e.type === 'caught')) {
      realCaught = true;
      break;
    }
  }
  check('chased round the Sports Ground, he appears and runs only on free ground and catches a stroller', realFaults.length === 0 && realCaught, [...new Set(realFaults)].slice(0, 3).join('; '));

  // ---- The cut-scene: three beats, finite, the move under black; Skip from anywhere lands on the start line with the lap armed
  const cut = newCut();
  const seen: string[] = [];
  let blackAtMove = false;
  let steps = 0;
  while (!cut.ended && steps < 10000) {
    for (const e of advanceCut(cut, 1 / 60)) {
      seen.push(e);
      if (e === 'move') blackAtMove = cutBlack(cut.t);
    }
    steps++;
  }
  const skips = [0, 1.2, 3.3, 6.5].map((t0) => {
    const r = newCut();
    const early = advanceCut(r, t0);
    const sk = advanceCut(r, 0, true);
    return [...early, ...sk].join() === 'move,end' && r.ended && advanceCut(r, 1).length === 0;
  });
  const nan = newCut();
  advanceCut(nan, NaN);
  const startFree = hitAt(LAP_START.x, LAP_START.z, 0.6) === null && inWalkable(LAP_START.x, LAP_START.z, 2);
  const coachFree = hitAt(LAP_COACH.x, LAP_COACH.z, 0.4) === null && Math.hypot(LAP_COACH.x - LAP_START.x, LAP_COACH.z - LAP_START.z) > 1.5 && Math.hypot(LAP_COACH.x - LAP_START.x, LAP_COACH.z - LAP_START.z) < 4;
  const subtitles = (['general', 'local'] as const).every((k) => COPY[k].pt.cut.length === CUT_BEATS.length);
  check('the cut-scene has three beats, moves the player under black, ends, and Skip from any beat lands on the start line with the lap armed',
    seen.join() === 'move,end' && cut.t === CUT_SECONDS && steps <= Math.ceil(CUT_SECONDS * 60) + 1 && blackAtMove && CUT_BEATS.length === 3 && cutBeat(0) === 0 && cutBeat(CUT_BEATS[0].until) === 1 && cutBeat(CUT_SECONDS) === 2 && skips.every(Boolean) && nan.t === 0 && startFree && coachFree && subtitles,
    `${CUT_SECONDS} s; black ${CUT_FADE.out} to ${CUT_FADE.in} s around the move at ${CUT_FADE.move} s`);

  // ---- The lap: eight gates in order round the ground, on free ground; a run makes it, a stroll does not, a thumb does
  const ang = LAP_GATES.map(([x, z]) => Math.atan2((LAP.cz - z) / LAP.bz, (LAP.cx - x) / LAP.ax));
  const stepAng = ang.map((a, i) => {
    const prev = i ? ang[i - 1] : Math.atan2((LAP.cz - LAP_START.z) / LAP.bz, (LAP.cx - LAP_START.x) / LAP.ax);
    let d = a - prev;
    while (d <= 0) d += Math.PI * 2;
    return d;
  });
  const inOrder = stepAng.every((d) => Math.abs(d - (Math.PI * 2) / LAP.gates) < 0.15);
  const lapFaults: string[] = [];
  for (const [i, [x, z]] of LAP_GATES.entries()) if (hitAt(x, z, 0.8) || !inWalkable(x, z, 2)) lapFaults.push(`gate ${i + 1} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  /** A player heading straight for each gate until it counts */
  const lapWalk = (speed: number) => {
    const run = newRun();
    let [x, z] = [LAP_START.x, LAP_START.z];
    let dist = 0;
    for (let i = 0; i < 60 * 60 && run.phase === 'running'; i++) {
      const t = (PT_LAP_SPEC.steps[run.step].target as { at: [number, number] }).at;
      const d = Math.hypot(t[0] - x, t[1] - z);
      const step = Math.min(d, speed / 60);
      x += ((t[0] - x) / Math.max(d, 1e-6)) * step;
      z += ((t[1] - z) / Math.max(d, 1e-6)) * step;
      dist += step;
      if (hitAt(x, z, 0.32)) lapFaults.push(`the lap line meets ${hitAt(x, z, 0.32)} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      advanceRun(PT_LAP_SPEC, run, 1 / 60, { x, z }, { x: t[0], z: t[1] });
    }
    return { run, dist };
  };
  const ran = lapWalk(PLAYER_MOTION.run);
  const strolled = lapWalk(PLAYER_MOTION.walk);
  const lapDist = ran.dist;
  const thumb = (lapDist * 0.9) / PLAYER_MOTION.run + (lapDist * 0.1) / PLAYER_MOTION.walk + 1.5;
  check('the lap: eight gates in order round the ground on free ground, the last on the start line; a run makes it, a thumb too, a stroll does not',
    inOrder && lapFaults.length === 0 && LAP_GATES.length === 8 && Math.hypot(LAP_GATES[7][0] - LAP_START.x, LAP_GATES[7][1] - LAP_START.z) < LAP.reach && ran.run.phase === 'won' && ran.run.elapsed * 1.35 < LAP.seconds && thumb < LAP.seconds * 0.75 && strolled.run.phase === 'lost' && strolled.run.reason === 'time' && !listActivities().some((a) => a.id === PT_LAP_ID) && ptLap.status === 'open',
    [...new Set(lapFaults)].slice(0, 3).join('; ') || `${lapDist.toFixed(0)} units of ${lapLength().toFixed(0)} round; run ${ran.run.elapsed.toFixed(1)} s, thumb ${thumb.toFixed(1)} s, stroll out of time at ${LAP.seconds} s`);

  // ---- Conduct and copy
  const low = emptyProgress();
  low.conduct.score = 30;
  const lapOnce = changeConduct(low, today, 'lap');
  const lapTwice = changeConduct(lapOnce.next, today, 'lap');
  const lapFrom = (score: number) => {
    const p = emptyProgress();
    p.conduct.score = score;
    return changeConduct(p, today, 'lap').next.conduct.score;
  };
  const lifted = [10, 24, 40, 90].map(lapFrom);
  check('a finished lap lifts the meter by 25 once a day, and always to at least 55, clear of PT Sir', lapOnce.next.conduct.score === 55 && lapTwice.next === lapOnce.next && lifted.join() === '55,55,65,100' && (CONDUCT_RULES.lap.floor ?? 0) > PT_CONDUCT, `10, 24, 40, 90 become ${lifted.join(', ')}`);
  // ---- Sprinting on a keyboard: Shift while held, or the R switch; the hints name the right control on each device
  const runOff = !runsByKey(false) && runsByKey(true);
  toggleRun();
  const runOn = runsByKey(false) && runLock.get();
  toggleRun();
  const hintsOk = (['general', 'local'] as const).every((k) => COPY[k].pt.spotted(false).title.includes('Shift') && !COPY[k].pt.spotted(true).title.includes('Shift') && COPY[k].pt.slow(false).body.includes('Shift') && COPY[k].pt.slow(true).body.toLowerCase().includes('stick') && COPY[k].activity.sprint(false).includes('Shift') && COPY[k].activity.sprint(true).toLowerCase().includes('stick') && COPY[k].hud.pace.run !== COPY[k].hud.pace.walk && !!COPY[k].hud.controls.toggle.trim());
  check('on a keyboard Shift runs while held and R switches running on and off; the chase, the lap card and a lap out of time say how to sprint', runOff && runOn && !runLock.get() && hintsOk && ptLap.sprintHint === true);
  const ptCopyOk = (['general', 'local'] as const).every((k) => {
    const c = COPY[k].pt;
    return c.name === 'PT Sir' && !!c.skip.trim() && !!c.role.trim() && [c.spotted(true), c.spotted(false), c.escaped.gap, c.escaped.time, c.withDog, c.slow(true), c.slow(false), c.bail, c.done(12.3), ...c.shouts].every((x) => x.title.trim() && x.body.trim() && x.title.length <= 48 && x.body.length <= 120) &&
      c.cut.every((l) => l.trim() && l.length <= 84) && c.gate(1, 8) !== c.gate(8, 8) && COPY[k].conduct.banner.lap.every((l) => l.length <= 22) && PT_LAP_SPEC.steps.every((s) => s.objective[k].trim() && (!s.arrived || (s.arrived.title[k].trim() && s.arrived.body[k].trim())));
  });
  check('PT Sir speaks both voices, subtitles fit a phone, and the lap stamp fits too', ptCopyOk, `${PT_LAP_SPEC.steps.filter((s) => s.arrived).length} sideline shouts`);

  // ---- The rig: one mesh, every gesture solves, whistle at his lips
  const G = ptGestures();
  const ptArmFaults: string[] = [];
  for (const [name, hands] of Object.entries(PT_HANDS) as Array<[keyof typeof PT_HANDS, (typeof PT_HANDS)[keyof typeof PT_HANDS]]>) {
    hands.forEach((target, i) => {
      const pose = G[name][i];
      if (!target || !pose) return;
      const d = handPoint(i ? -1 : 1, pose, new THREE.Vector3()).distanceTo(new THREE.Vector3(...target));
      if (d > 0.06) ptArmFaults.push(`${name} ${(d * 100).toFixed(0)} cm off`);
    });
  }
  const ptGeo = buildPtGeometry();
  const parts = ptGeo.attributes.part.array as Float32Array;
  const ptMesh = createPtMesh().mesh;
  check('PT Sir is one mesh and one draw call that casts no shadow, every gesture solves, and his uniforms fit old phones',
    ptArmFaults.length === 0 && Math.max(...parts) === PT_PART_COUNT - 1 && PT_PART_COUNT * 4 < 128 && !ptMesh.castShadow && ptMesh.children.length === 0 && (ptGeo.attributes.position.array as Float32Array).every(Number.isFinite),
    ptArmFaults.join(', ') || `${ptGeo.attributes.position.count / 3} triangles, ${PT_PART_COUNT * 4} uniform vectors`);
}

// ================================================================ Sheru Bhai's VIP corner (vipCorner.ts, sheruRig.ts, SheruLayer.tsx)
console.log('\n== Sheru Bhai ==');
{
  // ---- The rig: one mesh for the three of them, on the guards' program, every gesture solves, Smooth's build lighter
  const SG = sheruGestures();
  const faults: string[] = [];
  for (const [name, hands] of Object.entries(SHERU_HANDS) as Array<[keyof typeof SHERU_HANDS, (typeof SHERU_HANDS)[keyof typeof SHERU_HANDS]]>)
    hands.forEach((target, i) => {
      const d = handPoint(i ? -1 : 1, SG[name][i], new THREE.Vector3()).distanceTo(new THREE.Vector3(...target));
      if (d > 0.06) faults.push(`${name} ${i ? 'right' : 'left'} ${(d * 100).toFixed(0)} cm off`);
    });
  const [hi, lo] = [buildSheruGeometry(true), buildSheruGeometry(false)];
  const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const guardMat = guardMeshes[0].material as THREE.Material;
  const sheruMat = sheruTiers.full.material as THREE.Material;
  const finite = [hi, lo].every((g) => (g.attributes.position.array as Float32Array).every(Number.isFinite) && Math.max(...(g.attributes.part.array as Float32Array)) === SHERU_PART_COUNT - 1);
  check('Sheru Bhai and his two bodyguards are one mesh and one draw call on the guards\' shader program (no new program), casting no shadow',
    finite && sheruTiers.full.children.length === 0 && !sheruTiers.full.castShadow && SHERU_PART_COUNT * 4 < 128 && sheruMat.customProgramCacheKey() === guardMat.customProgramCacheKey(),
    `program ${sheruMat.customProgramCacheKey()}, ${SHERU_PART_COUNT * 4} uniform vectors`);
  check('every Sheru gesture solves (boss, aviators, the selfie poses, the wave, Make It Rain)', faults.length === 0 && SHERU_POSES.every((p) => p in SG), faults.join(', ') || `${Object.keys(SHERU_HANDS).length} gestures`);
  check('Smooth builds Sheru lighter than Full (no chain links, whiskers, tail or mane tufts)', triangles(lo) <= triangles(hi) * 0.75, `${num(triangles(lo))} vs ${num(triangles(hi))} triangles`);

  // ---- Make It Rain: one instanced call, only while a burst plays, and for show (its cooldown is its own; no coins, attendance or conduct)
  const rain = createRainMesh();
  const saved = { ...sheruState };
  Object.assign(sheruState, { rainAt: -1e9, rains: 0 });
  const first = askRain(100);
  const tooSoon = askRain(100 + RAIN.cooldown - 0.5);
  const mid = rainProgress(100 + RAIN.seconds / 2);
  const over = rainProgress(100 + RAIN.seconds + 0.1);
  const again = askRain(100 + RAIN.cooldown + 0.1);
  Object.assign(sheruState, saved);
  check('Make It Rain is one instanced draw call, hidden until a burst, with a cooldown between bursts',
    rain.count === RAIN.count && !rain.visible && !rain.castShadow && first && !tooSoon && Math.abs(mid - 0.5) < 1e-6 && over === -1 && again && RAIN.cooldown > RAIN.seconds,
    `${RAIN.count} passes for ${RAIN.seconds} s, every ${RAIN.cooldown} s at most`);

  // ---- The corner: the car on the paving, off the road and clear of the wall; the posts, box, sofa and people solid
  const carCorners = [-1, 1].flatMap((a) => [-1, 1].map((b) => {
    const [s, c] = [Math.sin(VIP_CAR.yaw), Math.cos(VIP_CAR.yaw)];
    return [VIP_CAR.x + s * VIP_CAR.halfLength * a + c * VIP_CAR.halfWidth * b, VIP_CAR.z + c * VIP_CAR.halfLength * a - s * VIP_CAR.halfWidth * b] as const;
  }));
  const carRoad = Math.min(...carCorners.map(([x, z]) => roadClearance(x, z)));
  const solidAt = (x: number, z: number) => !!hitAt(x, z, 0.05, 0, 0.5);
  const missing = [
    ...VIP_POSTS.filter(([x, z]) => !solidAt(...vipAt(x, z))).map(([x, z]) => `post ${x},${z}`),
    ...VIP_GUARDS.filter((g) => !solidAt(g.x, g.z)).map((g) => `guard ${g.x.toFixed(1)},${g.z.toFixed(1)}`),
    ...(solidAt(...vipWorld(VIP_BOX)) ? [] : ['the Petition Box']),
    ...(solidAt(...SHERU_AT) ? [] : ['Sheru on the sofa']),
    ...(solidAt(...loungeAt(VIP_TABLE.x, VIP_TABLE.z)) ? [] : ['the coffee table']),
  ];
  check('the VIP corner: the car parks on the paving off the road, and the stanchions, Petition Box, sofa, table and bodyguards are solid',
    !VIP_ON || (carRoad > 0.3 && carCorners.every(([x, z]) => inWalkable(x, z)) && missing.length === 0),
    `car ${carRoad.toFixed(2)} off the road; ${missing.join(', ') || 'all solid'}`);

  // ---- The red carpet: one unbroken run from the curb's step up into the dome, walkable all along, laid on what it crosses
  const path = vipCarpetPath();
  const along: Array<readonly [number, number]> = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
    for (let k = 0; k < n; k++) along.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  // up to the coffee table, which stands on its end in front of the sofa
  const lane = along.filter(([x, z]) => loungeLocal(x, z)[1] > VIP_TABLE.z + VIP_TABLE.radius + BODY);
  const blocked = lane.filter(([x, z]) => hitAt(x, z, BODY, vipGroundAt(x, z)));
  const stranded = lane.filter(([x, z]) => !walkable.some(([wx, wz, wy]) => Math.hypot(wx - x, wz - z) < 0.6 && Math.abs(wy - vipGroundAt(x, z)) < 0.2));
  const carpetTop = drawnAround(...path[path.length - 1], 0.2, LOUNGE_FLOOR, LOUNGE_FLOOR + 0.06).length > 0;
  check('the red carpet runs unbroken from the corner steps across the walk into the gazebo, clear and walkable all the way',
    !VIP_ON || (blocked.length === 0 && stranded.length === 0 && carpetTop),
    `${lane.length} of ${along.length} points to the table: ${blocked.length} blocked (${blocked.slice(0, 2).map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)} ${hitAt(x, z, BODY, vipGroundAt(x, z))}`).join('; ')}), ${stranded.length} unreachable${carpetTop ? '' : ', no carpet on the gazebo floor'}`);

  // ---- The lounge: the open seat beside him, close enough for selfies and for the rain, his sofa facing the carpet
  const [fx, fz] = loungeAt(...VIP_FREE_SEAT);
  const sofaSeat = SEATS.find((b) => b.landmark === 'vip');
  const [ex, ez] = loungeAt(0, VIP_CARPET_END);
  const faces = Math.hypot(...loungeAt(VIP_SOFA.x, VIP_SOFA.z + 1).map((v, i) => v - [ex, ez][i])) < Math.hypot(...loungeAt(VIP_SOFA.x, VIP_SOFA.z - 1).map((v, i) => v - [ex, ez][i]));
  check('the open seat on Sheru Bhai\'s sofa sits beside him, in selfie and rain range, and the sofa faces the carpet',
    !VIP_ON || (!!sofaSeat && Math.hypot(sofaSeat.x - fx, sofaSeat.z - fz) < 0.05 && Math.hypot(fx - SHERU_AT[0], fz - SHERU_AT[1]) < Math.min(1.2, SHERU_SELFIE_RANGE) && faces),
    `seat ${sofaSeat?.id ?? 'missing'}, ${Math.hypot(fx - SHERU_AT[0], fz - SHERU_AT[1]).toFixed(2)} m from him`);
}

// ================================================================ The music (audio/soundtrack.ts)
console.log('\n== Music ==');
{
  const at = (o: Partial<Parameters<typeof pickMusic>[0]>) => pickMusic({ title: false, quiet: false, chase: false, watch: false, hour: 10, ...o });
  const hours = [6, 12, 16, 16.5, 18.4, 19.4, 19.6, 23, 2, 4.9].map(musicForHour);
  check('the music follows the moment: the title, the IST hour (day, dusk, night), Sheru Bhai\'s lounge, PT Sir on patrol below 50 and his chase, Ground League, silent in the cut-scene',
    at({ title: true, chase: true }) === 'title' && at({ quiet: true, chase: true, league: true }) === 'off' && at({ league: true, chase: true }) === 'league' && at({ chase: true, watch: true, lounge: true }) === 'chase' && at({ watch: true, hour: 23, lounge: true }) === 'watch' &&
      at({ lounge: true, hour: 11 }) === 'lounge' &&
      at({}) === 'day' && at({ hour: 17 }) === 'dusk' && at({ hour: 22 }) === 'night' && hours.join() === 'day,day,day,dusk,dusk,dusk,night,night,night,night' &&
      musicForHour(-1) === 'night' && musicForHour(36) === 'day',
    hours.join(', '));

  // ---- The classroom: calm through the walls, the chase loop punched in at a high streak (score or wave), calm again once the run ends
  const hud = (o: Partial<Parameters<typeof classroomMusic>[0]>) => classroomMusic({ phase: 'play', score: 0, wave: 0, ...o });
  check('the classroom has its own music: the day track behind its walls, the chase loop punched in once Last Bench Dodge\'s streak runs high (a score of ' + RUSH.score + ' or the third lecturer), calm again after the knockout',
    at({ classroom: 'calm', hour: 22 }) === 'class' && at({ classroom: 'rush' }) === 'chase' && at({ classroom: 'calm', league: true }) === 'league' &&
      hud({}) === 'calm' && hud({ score: RUSH.score - 1 }) === 'calm' && hud({ score: RUSH.score }) === 'rush' && hud({ wave: RUSH.wave }) === 'rush' &&
      hud({ phase: 'out', score: 99 }) === 'calm' && hud({ phase: 'card', score: 99 }) === 'calm' && musicFade('class', 'chase') === MUSIC_FADES.punchIn && musicFade('chase', 'class') === MUSIC_FADES.coolDown,
    `rush at ${RUSH.score} or wave ${RUSH.wave + 1}`);

  // ---- The recorded loops: each file shipped, light, a whole number of bars long and 30 to 60 s; the moments mapped as briefed
  const tracks = Object.entries(MUSIC_TRACKS) as Array<[TrackId, (typeof MUSIC_TRACKS)[TrackId]]>;
  const fileFaults = tracks.flatMap(([id, t]) => {
    const path = `public${t.file}`;
    let bytes = -1;
    try {
      bytes = statSync(path).size;
    } catch {
      return [`${id}: ${path} missing`];
    }
    const loop = t.loopEnd - t.loopStart;
    const beats = (loop * t.bpm) / 60;
    return [
      ...(bytes === t.bytes ? [] : [`${id}: ${bytes} bytes on disk, the manifest says ${t.bytes}`]),
      ...(bytes <= 700_000 ? [] : [`${id}: ${bytes} bytes`]),
      ...(loop >= 30 && loop <= 60 ? [] : [`${id}: a ${loop.toFixed(1)} s loop`]),
      ...(Math.abs(beats - t.bars * 4) < 0.5 ? [] : [`${id}: ${beats.toFixed(2)} beats, not ${t.bars} bars`]),
      ...(t.loopStart >= 0.1 ? [] : [`${id}: no pad before the loop`]),
    ];
  });
  const totalBytes = tracks.reduce((n, [, t]) => n + t.bytes, 0);
  check('the recorded soundtrack: three seamless loops in public/audio, each a whole number of bars, 30 to 60 s and under 700 KB',
    fileFaults.length === 0 && totalBytes < 2_000_000,
    fileFaults.join('; ') || tracks.map(([id, t]) => `${id} ${(t.loopEnd - t.loopStart).toFixed(1)} s / ${t.bars} bars / ${Math.round(t.bytes / 1024)} KB`).join(', '));

  const modes: MusicMode[] = ['title', 'day', 'dusk', 'night', 'lounge', 'watch', 'chase', 'league', 'class'];
  const trackOf = (m: MusicMode) => (m === 'off' ? null : MUSIC_CUES[m]?.track);
  check('the moments map to the tracks: day by day and in the classroom (low-passed through its walls); night for the title, dusk, night and the lounge (low-passed); chase for PT Sir (low-passed on patrol) and Ground League',
    modes.every((m) => MUSIC_CUES[m as Exclude<MusicMode, 'off'>]) && trackOf('day') === 'day' && trackOf('class') === 'day' && !!MUSIC_CUES.class?.lowpass && ['title', 'dusk', 'night', 'lounge'].every((m) => trackOf(m as MusicMode) === 'night') &&
      ['watch', 'chase', 'league'].every((m) => trackOf(m as MusicMode) === 'chase') && !!MUSIC_CUES.lounge?.lowpass && !!MUSIC_CUES.watch?.lowpass && !MUSIC_CUES.chase?.lowpass,
    modes.map((m) => `${m} ${trackOf(m)}`).join(', '));

  const [o0, i0] = equalPower(0);
  const [oh, ih] = equalPower(0.5);
  const [o1, i1] = equalPower(1);
  check('the moves: 3 to 4 s equal-power crossfades between moods, a chase punching in within 0.4 to 0.6 s and a 2.5 s cool-down after it',
    musicFade('day', 'dusk') >= 3 && musicFade('dusk', 'day') <= 4 && musicFade('day', 'chase') >= 0.4 && musicFade('watch', 'chase') <= 0.6 && musicFade('chase', 'day') === 2.5 && MUSIC_FADES.coolDown === 2.5 &&
      o0 === 1 && i0 === 0 && Math.abs(oh * oh + ih * ih - 1) < 1e-9 && Math.abs(o1) < 1e-9 && i1 === 1,
    `mood ${musicFade('day', 'dusk')} s, punch-in ${musicFade('day', 'chase')} s, cool-down ${musicFade('chase', 'night')} s`);

  const t0 = performance.now();
  const quiet = musicDuckLevel(t0);
  holdMusicDuck('verify', MUSIC_DUCKS.dialogue);
  const held = musicDuckLevel(t0);
  duckMusic(MUSIC_DUCKS.bell.depth, MUSIC_DUCKS.bell.seconds);
  const belled = musicDuckLevel(t0);
  holdMusicDuck('verify', null);
  const after = musicDuckLevel(t0 + MUSIC_DUCKS.bell.seconds * 1000 + 50);
  const depths = [MUSIC_DUCKS.dialogue, MUSIC_DUCKS.sheru.depth, MUSIC_DUCKS.bell.depth, MUSIC_DUCKS.shutter.depth];
  const source = ['src/core/audio/sfx.ts', 'src/core/world/SheruLayer.tsx', 'src/App.tsx'].map((f) => readFileSync(f, 'utf8')).join('\n');
  check('the music dips 25 to 35% under a student\'s card, Sheru Bhai\'s lines, the Christmas bell and the shutter, and comes back',
    quiet === 1 && Math.abs(held - (1 - MUSIC_DUCKS.dialogue)) < 1e-9 && Math.abs(belled - (1 - MUSIC_DUCKS.bell.depth)) < 1e-9 && after === 1 &&
      depths.every((d) => d >= 0.25 && d <= 0.35) && ['MUSIC_DUCKS.bell', 'MUSIC_DUCKS.shutter', 'MUSIC_DUCKS.sheru', "holdMusicDuck('dialogue'"].every((k) => source.includes(k)),
    `dips ${depths.map((d) => `${Math.round(d * 100)}%`).join(', ')}`);
}

console.log('\n== Texture recovery ==');
const textures: THREE.Texture[] = [getSurfaceArray(512), getSurfaceArray(256), getNoiseTexture(), getFoliageAtlas(), getRailingTexture(), getSignLetteringTexture(), getDiningSignTexture(), getNewsTexture(), getCanteenTexture()];
const versions = textures.map((t) => t.version);
const opsBefore = canvases.map((c) => c.ops);
canvases.forEach((c) => { c.ops = 0; c.width = 0; });
refreshAllProceduralTextures();
check('canvases are redrawn after a tab resume', canvases.length > 0 && canvases.every((c, i) => c.ops === opsBefore[i] && c.ops > 0 && c.width > 0), `${canvases.length} canvas`);
check('every procedural texture is uploaded again', textures.every((t, i) => t.version > versions[i]), `${textures.length} textures`);
const megabytes = (t: THREE.Texture) => {
  const i = t.image as any;
  return (i.width * i.height * (i.depth ?? 1) * 4 * 1.34) / 1e6; // RGBA8 with mip chain
};
check('textures stay within 1024 px and 24 MB per tier', textures.every((t) => (t.image as any).width <= 1024) && megabytes(textures[0]) < 24, `surfaces: full ${megabytes(textures[0]).toFixed(1)} MB, low-spec ${megabytes(textures[1]).toFixed(1)} MB`);
// ================================================================ MVIT Ground League
console.log('\n== MVIT Ground League ==');
{
  const arenaFull = buildArena(true);
  const arenaLow = buildArena(false);
  const plugin = getActivity(GROUND_LEAGUE_ID);
  check('Ground League is on the board: open, with a lobby, a lazy arena Scene and the campus asleep while it runs',
    !!plugin && plugin === groundLeague && plugin.status === 'open' && plugin.kind === 'arena' && plugin.lobby === 'league' && plugin.hibernate === 'skyline' && !!plugin.Scene && !plugin.reward);

  // ---- The arena's own geometry
  const leagueBad: string[] = [];
  for (const [tier, g] of [['full', arenaFull], ['fast', arenaLow]] as const)
    for (const [name, geo] of Object.entries({ solid: g.solid, print: g.print, glow: g.glow, shade: g.shade, collider: g.collider, thin: g.thinCollider })) {
      const count = geo.attributes.position?.count ?? 0;
      const finite = Object.values(geo.attributes).every((a) => a.count === count && (a.array as Float32Array).every(Number.isFinite));
      const indexOk = !!geo.index && (geo.index.array as Uint32Array).every((i) => i < count);
      if (!count || !finite || !indexOk) leagueBad.push(`${tier} ${name}`);
    }
  check('the arena\'s geometry is complete, finite and indexed in range, in both tiers', leagueBad.length === 0, leagueBad.join(', ') || `${num(trisOf(new THREE.Mesh(arenaFull.solid)))} solid triangles in full, ${num(trisOf(new THREE.Mesh(arenaLow.solid)))} in fast`);

  // ---- On the ground: the barricade inside the Sports Ground's earth, the masts clear of trees and buildings
  const { u: WU, v: WV } = ARENA.wall;
  const corners = ([[-1, -1], [-1, 1], [1, 1], [1, -1]] as const).map(([a, b]) => toWorld(a * WU, b * WV));
  // the pitch sits a little south in its earth, so the two south corners reach just onto the grass verge (the arena floor covers them)
  const verge = offsetPolygon(SPORTS_GROUND, 1.5);
  const outside = corners.filter(([x, z]) => !pointInPolygon(x, z, verge) || !inWalkable(x, z));
  check('the barricade stands on the Sports Ground (its earth and verge), inside the walkable map', outside.length === 0, outside.length ? list(outside) : `${(WU * 2 * 1.2).toFixed(0)} x ${(WV * 2 * 1.2).toFixed(0)} m`);
  const masts = ([[-1, -1], [-1, 1], [1, 1], [1, -1]] as const).map(([a, b]) => toWorld(a * ARENA.floodlight.u, b * ARENA.floodlight.v));
  const mastFaults = masts.filter(([x, z]) => trunks.some((t) => Math.hypot(t.x - x, t.z - z) < t.trunkR + 0.5) || solids.some((s) => (s.tag === 'building' || s.tag === 'fence') && distToSolid(x, z, s) < 0.5));
  check('the four floodlight masts stand clear of trunks, walls and fences', mastFaults.length === 0, list(mastFaults));

  // Nothing of the sleeping campus may stop a player inside the barricade: its colliders stay mounted, its pictures do not
  const campusLeft = solids.filter((s) => s.tag !== 'ground' && s.y1 > 0.3 && s.pts.some(([x, z]) => inArena(x, z, -0.2)));
  const goalPosts = campusLeft.filter((s) => s.pts.every(([x, z]) => Math.abs(Math.abs(z - SPORTS_GROUND_SPEC.pitch.z) - SPORTS_GROUND_SPEC.pitch.hl) < 0.3));
  check('inside the barricade the campus leaves only its goal posts (the arena draws them again, with nets)', campusLeft.length === goalPosts.length && goalPosts.length === 4, campusLeft.filter((s) => !goalPosts.includes(s)).map((s) => `${s.tag} at ${list([s.pts[0]])}`).join(', ') || `${goalPosts.length} posts`);

  // ---- Walking it: from Blue's spawn, the ramp, the roofs, the bridge, the tower, the stage and the bleacher are all reached, and the barricade holds
  const world = [...arenaFull.solids, ...arenaFull.thinSolids, ...campusLeft];
  const grid = new Map<string, Solid[]>();
  for (const s of world) {
    const xs = s.pts.map((p) => p[0]);
    const zs = s.pts.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - 1) / CELL); i <= Math.floor((Math.max(...xs) + 1) / CELL); i++)
      for (let j = Math.floor((Math.min(...zs) - 1) / CELL); j <= Math.floor((Math.max(...zs) + 1) / CELL); j++) {
        const k = `${i},${j}`;
        grid.set(k, [...(grid.get(k) ?? []), s]);
      }
  }
  const near = (x: number, z: number) => grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];
  const blocked = (x: number, z: number, r: number, feet: number, rise: number) =>
    near(x, z).some((b) => b.tag !== 'ground' && b.y1 > feet + rise && b.y0 < feet + 1.6 && distToSolid(x, z, b) < r);
  const floor = (x: number, z: number, feet: number) => near(x, z).reduce((y, s) => (s.y1 > y && s.y1 <= feet + RISE + 1e-6 && distToSolid(x, z, s) === 0 ? s.y1 : y), 0);
  const S = 0.25;
  const spawn = spawnPose('blue', 0).position;
  const seen = new Map<string, readonly [number, number, number]>();
  const queue: Array<readonly [number, number, number]> = [[Math.round(spawn[0] / S), Math.round(spawn[2] / S), 0]];
  let escaped: [number, number] | null = null;
  while (queue.length) {
    const [i, j, feet] = queue.pop()!;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      const x = a * S;
      const z = b * S;
      if (!inArena(x, z, -3)) { escaped ??= [x, z]; continue; }
      if (blocked(x, z, BODY, feet, 0.5) || blocked(x, z, 1e-6, feet, RISE + 1e-6)) continue;
      const y = floor(x, z, feet);
      const k = `${a},${b},${Math.round(y * 12)}`;
      if (seen.has(k)) continue;
      seen.set(k, [x, z, y]);
      queue.push([a, b, y]);
    }
  }
  const stood = [...seen.values()];
  const outsideWall = stood.find(([x, z]) => !inArena(x, z, 0.2));
  const upAt = (u: number, v: number, h: number, reach = 1.2) => {
    const [x, z] = toWorld(u, v);
    return stood.some(([px, pz, py]) => Math.hypot(px - x, pz - z) < reach && Math.abs(py - h) < 0.12);
  };
  const P = PROPS;
  const tops: Array<[string, boolean]> = [
    ['bus 1 roof', upAt(P.bus1.u, P.bus1.v, P.busRoof)],
    ['bus 2 roof (over the bridge)', upAt(P.bus2.u, P.bus2.v, P.busRoof)],
    ['referee tower deck', upAt(P.tower.u, P.tower.v, P.tower.deck)],
    ['DJ stage', upAt(P.stage.u, P.stage.v, P.stage.height)],
    ['top of the bleacher', stood.some(([, , y]) => Math.abs(y - P.bleacher.tiers * P.bleacher.rise) < 0.05)],
    ['Orange\'s spawn', upAt(SPAWNS.orange[0].u, SPAWNS.orange[0].v, 0, 0.6)],
  ];
  const missed = tops.filter(([, ok]) => !ok).map(([n]) => n);
  check('from Blue\'s spawn a player walks up the ramp to both bus roofs, the tower, the stage and the bleacher, and across to Orange',
    missed.length === 0 && !escaped && !outsideWall, missed.join(', ') || (escaped ? `out at ${list([escaped])}` : outsideWall ? `beyond the barricade at ${list([outsideWall])}` : `${num(stood.length * S * S)} square units, ${num(stood.filter(([, , y]) => y > 0.2).length * S * S)} of them up high`));
  const spawnFaults = (['blue', 'orange'] as const).flatMap((t) => [0, 1, 2, 3].map((n) => ({ t, n, p: spawnPose(t, n).position }))).filter(({ p }) => blocked(p[0], p[2], BODY + 0.1, 0, 0.3) || !inArena(p[0], p[2], 1));
  check('all eight spawn spots are free ground inside the arena', spawnFaults.length === 0, spawnFaults.map(({ t, n }) => `${t} ${n + 1}`).join(', '));
  const grids = new Set(stood.map(([x, z]) => gridAt(...toLocal(x, z))));
  check('the HUD\'s eight grids cover the ground', grids.size === 8 && gridAt(-15, -9) === 1 && gridAt(15, 9) === 8, [...grids].sort().join(','));

  // ---- The desk, the return spot and the curtain
  const [rx, , rz] = LEAGUE_RETURN.position;
  check('the Ground League desk answers on the Sports Ground rim, and leaving puts the player back in front of it on walkable ground',
    spotNear(LEAGUE_SPOT.x, LEAGUE_SPOT.z) === 'league' && spotNear(rx, rz) === 'league' && hitAt(rx, rz) === null && !inArena(rx, rz, -1) && walkable.some(([x, z]) => Math.hypot(x - rx, z - rz) < 0.6),
    hitAt(rx, rz) ?? `${spotNear(rx, rz)}`);
  check('the curtain swap takes 0.6 to 0.8 seconds', curtainSeconds() >= 0.6 && curtainSeconds() <= 0.8, `${curtainSeconds().toFixed(2)} s`);

  // ---- Light and cost: the campus asleep (skyline only) plus the arena, from the pitch, the stands and the drone, in both tiers
  const night = leaguePalette();
  const asleep: Record<string, number> = {};
  const awakeCost: Record<string, { calls: number; tris: number }> = {};
  const arenaSun = new THREE.DirectionalLight();
  configureSunShadow(arenaSun, 2048, ARENA_SHADOW.half);
  aimSun(arenaSun, night, ARENA_SHADOW.x, ARENA_SHADOW.z);
  arenaSun.shadow.updateMatrices(arenaSun);
  const arenaStops: Array<[number, number]> = [];
  for (let u = -20; u <= 20; u += 4) for (let v = -12; v <= 12; v += 4) arenaStops.push(toWorld(u, v));
  let arenaLights = 0;
  // Phase 2A: a match in full swing on top of the arena: the seven bots and their gear, splashes in the air, desks open, drums, fx,
  // and the player's own gear (one more call). Forty seconds of an all-bot match, then everyone still up opens a desk and lets fly
  const busyMatch = (hd: boolean) => {
    const m = createMatch(matchWorld(hd), { seed: 11, allBots: true, countdown: 0 });
    const vis = createMatchVisuals(m.athletes.map((a) => ({ team: a.team, name: a.name })), hd);
    for (let i = 0; i < 30 * 40; i++) {
      stepMatch(m, 1 / 30, null);
      vis.update(m, m.events, 1 / 30, i / 30);
      m.events.length = 0;
    }
    for (const a of m.athletes) if (a.state === 'play') { a.desks = 1; a.cool = 0; openDesk(m, a); release(m, a, Math.sin(a.heading), 0.08, Math.cos(a.heading)); }
    // with a target locked and the arc of a throw up, as this screen's player would have them
    vis.update(m, m.events, 1 / 30, 40, { lock: m.athletes.findIndex((a) => a.team === 'orange' && a.state === 'play'), arc: flightPath(m, m.athletes[0], ...lob('paper', 3, 0, 12)), eyes: false });
    m.events.length = 0;
    const gear = new THREE.Mesh(getGearGeometry(), createGearMaterial(false));
    gear.name = 'player-gear';
    gear.frustumCulled = false;
    vis.group.add(gear);
    return { m, vis, gear };
  };
  const matchTris: Record<string, number> = {};
  for (const [tier, scene, hd] of [['full detail', full, true], ['low-spec', low, false]] as const) {
    const arena = createArenaScene({ highDetail: hd, shadows: true });
    const busy = busyMatch(hd);
    arena.group.traverse((o: any) => { if (o.isLight) arenaLights++; });
    scene.applyPalette(night);
    // before: what this tier costs on the ground with the campus awake (the arena is not there then)
    const before = { calls: 0, tris: 0 };
    const views = (f: (cam: THREE.PerspectiveCamera, x: number, z: number) => void) => {
      for (const [x, z] of arenaStops) for (const dist of [0, 8.5, 40]) for (let yaw = 0; yaw < 8; yaw++) {
        const a = (yaw / 8) * Math.PI * 2;
        const cam = new THREE.PerspectiveCamera(dist ? 46 : VIEW_MODES.first.fov[0], 2.2, 0.25, 900);
        cam.position.set(x + Math.sin(a) * dist, dist > 10 ? dist * 0.7 : dist ? 3.8 : 1.35, z + Math.cos(a) * dist);
        if (dist) cam.lookAt(x, 2, z);
        else cam.lookAt(x - Math.sin(a), 1.35, z - Math.cos(a));
        cam.updateMatrixWorld();
        detailView.drone = dist >= 30;
        detailView.fast = !hd;
        detailView.focus.set(x, 0.9, z);
        scene.updateDetail(cam.position);
        f(cam, x, z);
      }
    };
    views((cam) => {
      const c = cost(scene.group, cam);
      const x2 = cost(extras, cam);
      before.calls = Math.max(before.calls, c.calls + x2.calls + AVATAR_CALLS);
      before.tris = Math.max(before.tris, c.tris + x2.tris + 3 * avatarTris);
    });
    awakeCost[tier] = before;
    // the swap: a snapshot of what is drawn, sleep, and later the same picture again
    scene.updateDetail(new THREE.Vector3(ARENA.centre.x, 2, ARENA.centre.z));
    const snapshot = meshesOf(scene.group).map((m) => m.visible);
    scene.setHibernate('skyline');
    scene.updateDetail(new THREE.Vector3(ARENA.centre.x, 2, ARENA.centre.z));
    const awakeNames = meshesOf(scene.group).filter((m) => m.visible && !SKYLINE_SHELL.has(m.name)).map((m) => m.name);
    check(`${tier}: asleep, the campus draws only its skyline shell (ground, the east blocks, trees, sky)`, awakeNames.length === 0, awakeNames.join(', ') || `${meshesOf(scene.group).filter((m) => m.visible).length} meshes left`);
    const worst = { calls: 0, tris: 0, at: '', view: [] as string[] };
    const inPlay = { calls: 0, tris: 0, view: [] as string[] };
    views((cam, x, z) => {
      const c = cost(scene.group, cam);
      const a = cost(arena.group, cam);
      const calls = c.calls + a.calls + AVATAR_CALLS;
      const tris = c.tris + a.tris + avatarTris;
      if (calls > worst.calls || (calls === worst.calls && tris > worst.tris)) Object.assign(worst, { calls, tris, at: list([[x, z]]), view: [...c.names, ...a.names] });
      worst.tris = Math.max(worst.tris, tris);
      const v = cost(busy.vis.group, cam);
      if (calls + v.calls > inPlay.calls) Object.assign(inPlay, { calls: calls + v.calls, view: v.names });
      inPlay.tris = Math.max(inPlay.tris, tris + v.tris);
    });
    scene.refreshShadows(arenaSun.shadow.camera);
    const sc = cost(scene.group, arenaSun.shadow.camera, true);
    const sa = cost(arena.group, arenaSun.shadow.camera, true);
    const sv = cost(busy.vis.group, arenaSun.shadow.camera, true);
    const shadowCalls = sc.calls + sa.calls;
    matchTris[tier] = inPlay.tris;
    const busyNow = `${busy.m.athletes.length} players, ${busy.m.pieces.length} splashes in the air, ${busy.m.desks.length} desks, ${busy.m.drums.filter((d) => d.up).length} drums up`;
    console.log(`INFO  ${tier} Ground League match: ${inPlay.calls} calls, ${num(inPlay.tris)} triangles (${busyNow}; the match adds ${tally(inPlay.view)}); shadow pass ${shadowCalls + sv.calls} calls`);
    check(`${tier}: a match in full swing stays within ${MAX_CALLS} draw calls, also on the frame that redraws the shadow map`, inPlay.calls + shadowCalls + sv.calls <= MAX_CALLS && busy.m.pieces.length > 0 && busy.m.desks.length > 0, `${inPlay.calls} + ${shadowCalls + sv.calls} shadow calls; ${busyNow}`);
    busy.vis.dispose();
    asleep[tier] = worst.tris;
    console.log(`INFO  ${tier} Ground League: busiest view ${worst.calls} calls, ${num(worst.tris)} triangles at ${worst.at}: ${tally(worst.view)}; shadow pass ${shadowCalls} calls (${tally([...sc.names, ...sa.names])}); the open world on the same ground ${before.calls} calls, ${num(before.tris)} triangles`);
    check(`${tier}: Ground League stays within ${MAX_CALLS} draw calls, also on the frame that redraws the shadow map`, worst.calls + shadowCalls <= MAX_CALLS && worst.calls <= before.calls, `${worst.calls} + ${shadowCalls} shadow calls`);
    scene.setHibernate(null);
    scene.updateDetail(new THREE.Vector3(ARENA.centre.x, 2, ARENA.centre.z));
    const restored = meshesOf(scene.group).map((m) => m.visible);
    const changed = restored.flatMap((v, i) => (v === snapshot[i] ? [] : [meshesOf(scene.group)[i].name]));
    check(`${tier}: waking up restores the campus exactly as it was drawn`, changed.length === 0, changed.join(', '));
    // The indoor shell (a room of its own: the classroom): nothing of the campus is drawn at all, sky and shadow casters included, whatever
    // the detail pass, the palette or a change of shell while asleep do meanwhile; waking gives back the same picture
    {
      const drawn = () => meshesOf(scene.group).filter((m) => { for (let o: THREE.Object3D | null = m; o && o !== scene.group; o = o.parent) if (!o.visible) return false; return true; });
      const awakePicture = meshesOf(scene.group).map((m) => m.visible);
      scene.setHibernate('indoor');
      const inRoom = new THREE.Vector3(ARENA.centre.x, 2, ARENA.centre.z);
      scene.updateDetail(inRoom);
      scene.updateDetail(new THREE.Vector3(0, 1.6, 0)); // far enough to re-sort every plant list
      scene.applyPalette(buildWorldPalette('20:30')); // lamps on: the pools must stay dark too
      const leftIndoor = drawn().map((m) => m.name);
      scene.setHibernate('skyline');
      scene.updateDetail(inRoom);
      const skylineAfter = drawn().filter((m) => !SKYLINE_SHELL.has(m.name)).map((m) => m.name);
      scene.setHibernate('indoor');
      const leftAgain = drawn().map((m) => m.name);
      scene.setHibernate(null);
      scene.applyPalette(night);
      scene.updateDetail(new THREE.Vector3(ARENA.centre.x, 2, ARENA.centre.z));
      const back = meshesOf(scene.group).flatMap((m, i) => (m.visible === awakePicture[i] ? [] : [m.name]));
      check(`${tier}: the indoor shell draws nothing of the campus (view and shadow pass), also after a detail pass, a palette and a change of shell`, leftIndoor.length === 0 && leftAgain.length === 0 && skylineAfter.length === 0, [...new Set([...leftIndoor, ...leftAgain, ...skylineAfter])].join(', '));
      check(`${tier}: waking from the indoor shell restores the campus exactly as it was drawn`, back.length === 0, back.join(', '));
    }
    scene.applyPalette(buildWorldPalette('00:30'));
    arena.dispose();
  }
  check(`Ground League: Fast draws at most ${FAST_SHARE * 100}% of Full's triangles`, asleep['low-spec'] <= asleep['full detail'] * FAST_SHARE, `${num(asleep['low-spec'])} against ${num(asleep['full detail'])}`);
  check('the arena adds no lights: floodlights are glow and lamp material only', arenaLights === 0 && night.sunIntensity > 0);
  check(`Ground League match: Fast draws at most ${FAST_SHARE * 100}% of Full's triangles`, matchTris['low-spec'] <= matchTris['full detail'] * FAST_SHARE, `${num(matchTris['low-spec'])} against ${num(matchTris['full detail'])}`);

  // ---- Phase 2A: hide-and-hit. Chest-high cover hides a crouched body from a splash, the cricket nets stop splashes, drums stand clear
  const mw = matchWorld(true);
  const dirs = Array.from({ length: 8 }, (_, i) => [Math.sin((i / 8) * Math.PI * 2), Math.cos((i / 8) * Math.PI * 2)] as const);
  const coverFaults: string[] = [];
  const chest = [
    ['flight case', COVER.flightCase], ['scoreboard', COVER.scoreboard], ['Bisleri crates', COVER.bisleri], ['chair towers', COVER.chairs],
  ] as const;
  for (const [name, c] of chest) {
    const [cx, cz] = toWorld(c.u, c.v);
    // a crouched student (chest 0.74) just behind it, someone standing 6 m out the other side, hand at 1.2: hidden from at least two sides
    const hidden = dirs.filter(([dx, dz]) => {
      const back = c.depth / 2 + 0.45;
      return !mw.cover.clear(cx - dx * 6, MATCH.hand.stand, cz - dz * 6, cx + dx * back, 0.74, cz + dz * back);
    }).length;
    if (hidden < 2) coverFaults.push(`${name} hides a crouch from ${hidden} sides`);
  }
  const [cwx, cwz] = toWorld(COVER.canWall.u, (COVER.canWall.v0 + COVER.canWall.v1) / 2);
  if (dirs.filter(([dx, dz]) => !mw.cover.clear(cwx - dx * 6, MATCH.hand.stand, cwz - dz * 6, cwx + dx * 0.7, 0.74, cwz + dz * 0.7)).length < 2) coverFaults.push('the can wall hides nobody');
  const [mx, mz] = toWorld(COVER.mats.u, COVER.mats.v);
  if (dirs.filter(([dx, dz]) => !mw.cover.clear(mx - dx * 6, MATCH.hand.stand, mz - dz * 6, mx + dx * 0.95, 0.5, mz + dz * 0.95)).length < 2) coverFaults.push('the mats hide nobody kneeling');
  const net = PROPS.nets[0];
  const [nx, nz] = toWorld(net.u, net.v);
  const netBlocks = dirs.filter(([dx, dz]) => !mw.cover.clear(nx, 1.0, nz, nx + dx * 4, 1.0, nz + dz * 4)).length;
  if (netBlocks < 2) coverFaults.push(`the cricket net stops splashes ${netBlocks} ways out`);
  check('hide-and-hit: chest-high cover hides a crouched body, the mats a kneeling one, and the cricket nets stop splashes', coverFaults.length === 0, coverFaults.join('; ') || `${mw.cover.size} cover blocks`);
  const drumFaults = DRUMS.map((d, i) => {
    const [x, z] = toWorld(d.u, d.v);
    const clash = arenaFull.solids.concat(arenaFull.thinSolids).find((s) => s.tag !== 'ground' && s.y1 > 0.3 && distToSolid(x, z, s) < DRUM.radius + 0.25);
    const ring = dirs.filter(([dx, dz]) => mw.nav.cells.size && nearestNode(mw.nav, x + dx * 1.0, 0, z + dz * 1.0, 0.35) >= 0).length;
    return clash ? `drum ${i + 1} touches ${clash.tag}` : ring < 5 ? `drum ${i + 1} walkable round on ${ring} of 8 sides` : '';
  }).filter(Boolean);
  check('the four colour drums stand clear of cover and can be walked round', drumFaults.length === 0, drumFaults.join('; ') || `${DRUMS.length} drums`);

  // ---- The bots' walking map: every role spot is reached, and Orange gets up on bus 2 from its own half by the crate stair
  const navFaults: string[] = [];
  let orangeClimb = 0;
  for (const team of ['blue', 'orange'] as const) {
    const pad = padOf(team, 0);
    const from = nearestNode(mw.nav, pad.x, 0, pad.z);
    for (const spot of ROLE_SPOTS[team]) {
      const [x, z] = toWorld(spot.u, spot.v);
      const to = nearestNode(mw.nav, x, spot.h, z, 1.2);
      const path = from >= 0 && to >= 0 && Math.abs(mw.nav.y[to] - spot.h) < 0.2 ? findPath(mw.nav, from, to) : null;
      if (!path) { navFaults.push(`${team} ${spot.role}`); continue; }
      if (team === 'orange' && spot.role === 'perch') {
        const crossed = path.some((n) => toLocal(mw.nav.x[n], mw.nav.z[n])[0] < -1);
        if (crossed) navFaults.push('Orange reaches bus 2 only through Blue\'s half');
        orangeClimb = path.length;
      }
    }
  }
  check('the bots\' walking map reaches every role spot (roofs, tower, middle, flanks), and Orange climbs bus 2 from its own half', navFaults.length === 0 && mw.nav.count > 1000,
    navFaults.join(', ') || `${num(mw.nav.count)} spots on the map, ${num(Array.from(mw.nav.y).filter((y) => y > 0.2).length)} up high; Orange's climb ${orangeClimb} steps`);

  // ---- A splash from the player lands, and the aim help pulls a near miss onto the target
  const shoot = (assist: number, off: number) => {
    const m = createMatch(mw, { seed: 5, countdown: 0 });
    for (const a of m.athletes) a.brain = null;
    const me = m.athletes[0];
    const target = m.athletes.find((a) => a.team === 'orange')!;
    [me.x, me.z] = toWorld(-9, 4);
    [target.x, target.z] = toWorld(-5, 4);
    // everyone else stands behind the player, out of the aim help's cone
    m.athletes.forEach((a, i) => { if (a !== me && a !== target) [a.x, a.z] = toWorld(-14, -6 + i * 1.5); });
    const [dx, dy, dz] = lob('paper', target.x - me.x, 1.0 - handY(me), target.z - me.z);
    const c = Math.cos(off);
    const sn = Math.sin(off);
    const input: PlayerInput = { x: me.x, y: 0, z: me.z, heading: Math.atan2(target.x - me.x, target.z - me.z), aim: [dx * c + dz * sn, dy, -dx * sn + dz * c], fire: true, gear: 'paper', desk: false, crouch: false, highFive: false, assist };
    let landed = false;
    for (let i = 0; i < 45; i++) {
      stepMatch(m, 1 / 30, input);
      input.fire = false;
      if (m.events.some((e) => e.kind === 'land' && e.by === 0 && e.who === target.id)) landed = true;
      m.events.length = 0;
    }
    return landed && target.clean < 100;
  };
  check('a Paper-Bullet Flick from the player lands on a student 4 m away, and the aim help turns a 0.15 rad miss into a splash', shoot(0, 0) && !shoot(0, 0.15) && shoot(0.24, 0.15));

  // ---- The sticky aim: a student walking across at full pace stays near the crosshair while Splash is held, on a thumb and on a mouse; it lets go
  // behind cover and when the hand turns away
  const openGround = { nav: mw.nav, cover: new CoverIndex([]) };
  const track = (tune: (typeof LOCK)['touch'], firing: boolean, opts: { wall?: boolean; hand?: number } = {}) => {
    const m = createMatch(openGround, { seed: 2, countdown: 0 });
    for (const a of m.athletes) a.brain = null;
    const me = m.athletes[0];
    const o = m.athletes.find((a) => a.team === 'orange')!;
    m.athletes.forEach((a) => { if (a !== me && a !== o) [a.x, a.z] = [200 + a.id, 200]; });
    Object.assign(me, { x: 0, y: 0, z: 0 });
    Object.assign(o, { x: -0.8, y: 0, z: -9 });
    m.phase = 'play';
    const s = newLock();
    let yaw = 0;
    let pitch = 0;
    let worst = 0;
    let held = 0;
    const dt = 1 / 60;
    for (let i = 0; i < 120; i++) {
      o.x += 4.5 * dt * (i < 60 ? 1 : -1);
      if (opts.wall && i === 60) m.world = { nav: mw.nav, cover: new CoverIndex([{ tag: 'prop', pts: [[-9, -5], [9, -5], [9, -4.6], [-9, -4.6]], y0: 0, y1: 3 }]) };
      const look = [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)] as const;
      const on = updateLock(s, m, me, 0.5, 1.4, 2, ...look, tune, dt);
      if (on) {
        held = i;
        const t = lockTurn(s, me, on, 0.5, 1.4, 2, yaw, pitch, tune, firing, opts.hand ?? 0, dt);
        yaw += t.yaw;
        pitch += t.pitch;
      }
      if (i > 30) worst = Math.max(worst, Math.abs(Math.atan2(-(o.x - 0.5), -(o.z - 2)) - yaw));
    }
    return { worst, held, yaw };
  };
  const thumbAim = track(LOCK.touch, true);
  const mouseAim = track(LOCK.mouse, true);
  const mouseIdle = track(LOCK.mouse, false);
  const walled = track(LOCK.touch, true, { wall: true });
  const swiped = track(LOCK.touch, true, { hand: 0.1 });
  check('the sticky aim holds a student walking across 9 m away near the crosshair while Splash is held (thumb and mouse), leaves an idle mouse alone, gives way to a quick hand and lets go behind a wall',
    thumbAim.worst < 0.06 && thumbAim.held === 119 && mouseAim.worst < 0.12 && mouseAim.held === 119 && mouseIdle.yaw === 0 && swiped.yaw === 0 && walled.held >= 60 && walled.held < 60 + 60 * LOCK.lost + 2,
    `thumb ${thumbAim.worst.toFixed(3)}, mouse ${mouseAim.worst.toFixed(3)} rad off at most; behind the wall it holds ${((walled.held - 60) / 60).toFixed(2)} s`);

  // ---- The throwing arc is the throw: the splash lands where the arc ends
  const arcFaults: string[] = [];
  let arcWorst = 0;
  for (const gear of ['paper', 'balloon'] as const)
    for (const [du, up] of [[4, 0.3], [7, 1.0], [9, 0.05]] as const) {
      const m = createMatch(mw, { seed: 8, countdown: 0 });
      m.phase = 'play';
      for (const a of m.athletes) a.brain = null;
      const me = m.athletes[0];
      [me.x, me.z] = toWorld(-9, 4);
      m.athletes.forEach((a) => { if (a !== me) [a.x, a.z] = [300 + a.id, 300]; });
      me.gear = gear;
      const [tx, tz] = toWorld(-9 + du, 4);
      const dir = lob(gear, tx - me.x, up - handY(me), tz - me.z);
      const arc = flightPath(m, me, ...dir);
      const n = arc.points.length;
      release(m, me, ...dir);
      // the throw without its scatter
      const p = m.pieces[0];
      m.pieces = [Object.assign(p, { vx: dir[0] * GEAR[gear].speed, vy: dir[1] * GEAR[gear].speed, vz: dir[2] * GEAR[gear].speed })];
      let at: { x: number; y: number; z: number } | null = null;
      for (let i = 0; i < 150 && !at && m.pieces.length; i++) {
        m.events.length = 0;
        stepMatch(m, 1 / 60, null);
        at = (m.events.find((e) => e.kind === 'splat') as { x: number; y: number; z: number } | undefined) ?? null;
      }
      const off = at ? Math.hypot(at.x - arc.points[n - 3], at.y - arc.points[n - 2], at.z - arc.points[n - 1]) : Infinity;
      arcWorst = Math.max(arcWorst, off);
      if (off > 0.12 || !arc.normal) arcFaults.push(`${gear} ${du} m out: ${off.toFixed(2)} off`);
    }
  check('the throwing arc ends where the splash lands, for the Paper Shot and the balloon', arcFaults.length === 0, arcFaults.join('; ') || `${(arcWorst * 100).toFixed(1)} cm off at most`);

  // ---- The Pop-Up Exam Desk opens on the floor ahead, from anywhere a body can stand, walking, turning or in the middle of a jump
  const deskFaults: string[] = [];
  let tried = 0;
  let opened = 0;
  const dm = createMatch(mw, { seed: 4, countdown: 0 });
  dm.phase = 'play';
  for (const a of dm.athletes) [a.x, a.z] = [300 + a.id * 3, 300];
  const dme = dm.athletes[0];
  for (let n = 0; n < mw.nav.count; n += 23)
    for (let h = 0; h < 8; h++) {
      const heading = (h / 8) * Math.PI * 2 + 0.2;
      Object.assign(dme, { x: mw.nav.x[n], y: mw.nav.y[n], z: mw.nav.z[n] });
      const spot = placeDesk(dm, dme, heading);
      const where = `${list([[dme.x, dme.z]])} at ${dme.y.toFixed(1)}, turned ${heading.toFixed(1)}`;
      if (dme.y < 0.05) tried++;
      if (!spot) continue;
      if (dme.y < 0.05) opened++;
      const gap = Math.hypot(spot.x - dme.x, spot.z - dme.z);
      if (gap < 1.2 || gap > 2.2) deskFaults.push(`${gap.toFixed(2)} m away from ${where}`);
      const [fx, fz] = [Math.sin(heading), Math.cos(heading)];
      for (const s of [-0.55, 0, 0.55]) for (const f of [-0.4, 0]) {
        const [px, pz] = [spot.x + fz * s + fx * f, spot.z - fx * s + fz * f];
        const under = mw.cover.floor(px, pz, spot.y, 0.35);
        if (Math.abs(under - spot.y) > 0.35) deskFaults.push(`hangs or sinks ${(spot.y - under).toFixed(2)} from ${where}`);
        if (mw.cover.inside(px, spot.y + 0.6, pz)) deskFaults.push(`inside something from ${where}`);
      }
      if (dme.y < 0.05) {
        dme.y = 0.7; // mid-jump
        const air = placeDesk(dm, dme, heading);
        if (air && Math.abs(air.y - spot.y) > 0.31 && Math.hypot(air.x - spot.x, air.z - spot.z) < 0.01) deskFaults.push(`floats off a jump from ${where}`);
      }
    }
  // never on top of another student
  const [cx0, cz0] = toWorld(0, 6);
  Object.assign(dme, { x: cx0, y: 0, z: cz0 });
  const free = placeDesk(dm, dme, Math.PI);
  if (free) Object.assign(dm.athletes[1], { x: free.x, y: 0, z: free.z });
  const moved = placeDesk(dm, dme, Math.PI);
  if (!free || Math.abs(Math.hypot(free.x - cx0, free.z - cz0) - 1.8) > 1e-6 || (moved && Math.hypot(moved.x - free.x, moved.z - free.z) < 0.2)) deskFaults.push('opens on top of a teammate, or not 1.8 m ahead on open ground');
  check('the Pop-Up Exam Desk opens 1.2 to 2.2 m ahead on the floor (1.8 m on open ground), never in the player, in a prop, in the air or over an edge', deskFaults.length === 0 && opened > tried * 0.6, deskFaults.slice(0, 4).join('; ') || `${opened} of ${tried} tries on the ground find room`);

  // ---- Duck lets go: a phone sends no click for a second finger, so the kit's buttons must act on pointer-down
  const hudSource = readFileSync('src/ui/league/MatchHUD.tsx', 'utf8');
  check('Duck, Desk and Zoom answer the moment they are touched (a click never comes while a thumb is on the stick)',
    (hudSource.match(/pressProps\(toggleDuck\)/g) ?? []).length === 2 && (hudSource.match(/pressProps\(openDesk\)/g) ?? []).length === 2 && !/onClick=\{[^}]*(crouch|desk\+\+)/.test(hudSource));

  // ---- The shooter camera (tpsCamera.ts), as the player's camera sweeps the arena: its solid and thin colliders, BVH-accelerated like bvhecctrl's
  const sweep = [arenaFull.collider, arenaFull.thinCollider].map((geo) => {
    const g = geo.clone() as THREE.BufferGeometry & { computeBoundsTree: typeof computeBoundsTree };
    g.computeBoundsTree = computeBoundsTree;
    g.computeBoundsTree();
    const mesh = new THREE.Mesh(g);
    mesh.raycast = acceleratedRaycast;
    mesh.updateMatrixWorld(true);
    return mesh;
  });
  const caster = new THREE.Raycaster();
  (caster as THREE.Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
  const rayO = new THREE.Vector3();
  const rayD = new THREE.Vector3();
  let rayCount = 0;
  const arenaRay: RayFn = (ox, oy, oz, dx, dy, dz, far) => {
    rayCount++;
    // both faces count, as in Player.tsx: the colliders are one-sided, and the underside of the ramp's deck must stop the lens too
    caster.set(rayO.set(ox, oy, oz), rayD.set(dx, dy, dz));
    let hit = Infinity;
    for (const m of sweep) {
      const h = (m.geometry as unknown as { boundsTree: { raycastFirst: (r: THREE.Ray, s: THREE.Side, n: number, f: number) => { distance: number } | null } }).boundsTree.raycastFirst(caster.ray, THREE.DoubleSide, 0, far);
      if (h && h.distance <= far) hit = Math.min(hit, h.distance);
    }
    // the arena floor is the campus ground's collider in the app: here it is the plane y = 0
    const ground = dy < -1e-6 && oy >= 0 ? -oy / dy : Infinity;
    return Math.min(hit, ground <= far ? ground : Infinity);
  };
  const openRay: RayFn = () => Infinity;
  const propsIndex = new CoverIndex([...arenaFull.solids, ...arenaFull.thinSolids]);
  const REST_Y = 0.825;
  const DIRS14 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [a, b, c])))].map((d) => {
    const l = Math.hypot(d[0], d[1], d[2]);
    return [d[0] / l, d[1] / l, d[2] / l] as const;
  });
  /** A black or occluded frame: the lens in a prop or under the floor, the near plane cutting a surface, or a quarter of the picture at the lens */
  const frameFault = (f: TpsFrame, aspect: number): string | null => {
    if (!Number.isFinite(f.x + f.y + f.z + f.fx + f.fy + f.fz)) return 'NaN lens';
    if (propsIndex.inside(f.x, f.y, f.z)) return 'lens inside a prop';
    if (f.y < 0.12) return 'lens under the floor';
    const tanH = Math.tan(THREE.MathUtils.degToRad(f.fov / 2));
    const reach = Math.hypot(f.near, f.near * tanH, f.near * tanH * aspect) * 1.15;
    for (const [a, b, c] of DIRS14) if (arenaRay(f.x, f.y, f.z, a, b, c, reach) < reach) return 'the near plane cuts a surface';
    // right = forward x up, up' = right x forward
    let rx = -f.fz;
    let rz = f.fx;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    const ux = -rz * f.fy;
    const uy = rz * f.fx - rx * f.fz;
    const uz = rx * f.fy;
    let close = 0;
    let total = 0;
    for (let gx = -3; gx <= 3; gx++)
      for (let gy = -2; gy <= 2; gy++) {
        const sx = (gx / 3) * tanH * aspect * 0.95;
        const sy = (gy / 2) * tanH * 0.95;
        let dx = f.fx + rx * sx + ux * sy;
        let dy = f.fy + uy * sy;
        let dz = f.fz + rz * sx + uz * sy;
        const l = Math.hypot(dx, dy, dz);
        dx /= l;
        dy /= l;
        dz /= l;
        total++;
        if (arenaRay(f.x, f.y, f.z, dx, dy, dz, 0.25) < 0.25) close++;
      }
    return close / total > 0.25 ? `${Math.round((close / total) * 100)}% of the picture within 0.25 of the lens` : null;
  };
  // where to stand: tight against every face of the props round the DJ stage (its two ground speakers, the stage, its steps and console),
  // the speaker stack in the middle, bus 1, the van, Blue's tent and Orange's can wall; on the ground, on free ground for the body
  const anchors: Array<[string, number, number, number]> = [
    ['DJ stage', ...toWorld(PROPS.stage.u, PROPS.stage.v), 4.2],
    ['speaker stack', ...toWorld(COVER.speakers.u, COVER.speakers.v), 1.6],
    ['bus 1', ...toWorld(PROPS.bus1.u, PROPS.bus1.v), 5.6],
    ['van', ...toWorld(PROPS.van.u, PROPS.van.v), 2.4],
    ['Blue tent', ...toWorld(PROPS.blueTent.u, PROPS.blueTent.v), 3.6],
    ['can wall', ...toWorld(COVER.canWall.u, (COVER.canWall.v0 + COVER.canWall.v1) / 2), 1.6],
  ];
  const spots: Array<{ at: string; x: number; z: number; speaker: boolean }> = [];
  for (const [name, ax, az, r] of anchors)
    for (const s of arenaFull.solids) {
      if (s.tag === 'ground' || s.y1 < 0.5 || s.y0 > 0.4) continue;
      const cx = s.pts.reduce((a, p) => a + p[0], 0) / s.pts.length;
      const cz = s.pts.reduce((a, p) => a + p[1], 0) / s.pts.length;
      if (Math.hypot(cx - ax, cz - az) > r) continue;
      // the stage's two ground speakers: 1.35 tall boxes on the ground in front of it
      const speaker = name === 'speaker stack' || (name === 'DJ stage' && Math.abs(s.y1 - 1.35) < 0.02);
      s.pts.forEach((p, i) => {
        const q = s.pts[(i + 1) % s.pts.length];
        let nx = -(q[1] - p[1]);
        let nz = q[0] - p[0];
        const l = Math.hypot(nx, nz) || 1;
        nx /= l;
        nz /= l;
        if (nx * (cx - p[0]) + nz * (cz - p[1]) > 0) {
          nx = -nx;
          nz = -nz;
        }
        for (const t of [0.25, 0.5, 0.75]) {
          const x = p[0] + (q[0] - p[0]) * t + nx * (BODY + 0.04);
          const z = p[1] + (q[1] - p[1]) * t + nz * (BODY + 0.04);
          if (!inArena(x, z, 0.4) || blocked(x, z, BODY, 0, 0.3) || floor(x, z, 0) > 0.05) continue;
          if (spots.some((o) => Math.hypot(o.x - x, o.z - z) < 0.35)) continue;
          spots.push({ at: name, x, z, speaker });
        }
      });
    }
  const camFaults: string[] = [];
  const speakerFaults: string[] = [];
  let frames = 0;
  let speakerFrames = 0;
  let pulledIn = 0;
  const frame = newTpsFrame();
  for (const sp of spots)
    for (let k = 0; k < 8; k++) {
      const yaw = (k / 8) * Math.PI * 2;
      for (const pitch of [-0.55, 0.06, 0.75])
        for (const eyes of [0, 1])
          for (const crouch of eyes ? [1, 0] : [1, 0])
            for (const aspect of eyes ? [1.6] : [1.6, 844 / 390, 390 / 844]) {
              tpsCamera(frame, { x: sp.x, y: REST_Y, z: sp.z, yaw, pitch, eyes, crouch, zoom: 0, aspect, floor: 0 }, arenaRay);
              const fault = frameFault(frame, aspect);
              frames++;
              if (sp.speaker) speakerFrames++;
              if (frame.back < frame.wanted - 0.05) pulledIn++;
              if (fault) (sp.speaker ? speakerFaults : camFaults).push(`${sp.at} ${list([[sp.x, sp.z]])} yaw ${yaw.toFixed(2)} pitch ${pitch} ${eyes ? 'Eyes' : 'Shoulder'}${crouch ? ' ducked' : ''} ${aspect.toFixed(2)}: ${fault}`);
            }
    }
  const speakerSpots = spots.filter((s) => s.speaker).length;
  check('ducked right against the DJ stage speakers (and the speaker stack), Shoulder and Eyes never give a black or occluded frame',
    speakerSpots >= 8 && speakerFaults.length === 0, speakerFaults.slice(0, 3).join('; ') || `${speakerSpots} spots against the speakers, ${num(speakerFrames)} frames`);
  check('against the stage, bus 1, the van, the tent and the can wall the lens never enters a prop, never cuts a surface with its near plane, and never fills the picture',
    spots.length >= 40 && camFaults.length === 0, camFaults.slice(0, 3).join('; ') || `${spots.length} spots, ${num(frames)} frames (${num(pulledIn)} with the boom pulled in), ${num(rayCount)} rays`);

  // ---- Spawns on open ground facing the middle: the full shoulder boom behind, 10 units of open ground ahead
  const spawnCam: string[] = [];
  for (const team of ['blue', 'orange'] as const)
    for (let n = 0; n < 4; n++) {
      const pose = spawnPose(team, n);
      const [x, , z] = pose.position;
      tpsCamera(frame, { x, y: REST_Y, z, yaw: pose.yaw, pitch: 0, eyes: 0, crouch: 0, zoom: 0, aspect: 1.6 }, arenaRay);
      const ahead = arenaRay(frame.x, frame.y, frame.z, frame.fx, frame.fy, frame.fz, 40) - frame.back;
      // facing (-sin yaw, -cos yaw) within 35 degrees of the way to the middle of the arena
      const [mx, mz] = toWorld(0, 0);
      const toMid = Math.hypot(mx - x, mz - z);
      const facesMiddle = (-Math.sin(pose.yaw) * (mx - x) - Math.cos(pose.yaw) * (mz - z)) / toMid > Math.cos(0.6);
      if (frame.back < frame.wanted - 0.01) spawnCam.push(`${team} ${n + 1}: the boom is pulled in to ${frame.back.toFixed(2)}`);
      else if (ahead < 10) spawnCam.push(`${team} ${n + 1}: only ${ahead.toFixed(1)} open ahead`);
      else if (!facesMiddle) spawnCam.push(`${team} ${n + 1}: not facing the middle`);
      else if (frameFault(frame, 1.6)) spawnCam.push(`${team} ${n + 1}: ${frameFault(frame, 1.6)}`);
    }
  check('all eight spawns stand on open ground facing the middle: the full shoulder boom behind and at least 10 units open ahead', spawnCam.length === 0, spawnCam.join('; '));

  // ---- The crosshair converges: from the lens through the middle of the picture to a student of the other team, and the splash leaves the
  // right hand for that point and lands, near and far, for every gear (no aim help)
  const openWorld = { nav: mw.nav, cover: new CoverIndex([]) };
  const converge = (gear: GearId, dist: number, side: number): string | null => {
    const m = createMatch(openWorld, { seed: 3, countdown: 0 });
    for (const a of m.athletes) a.brain = null;
    const me = m.athletes[0];
    me.gear = gear;
    const target = m.athletes.find((a) => a.team === 'orange')!;
    [me.x, me.z] = toWorld(-12, 0);
    me.y = 0;
    // the target off to one side of straight ahead (-z), at `dist` from the player
    target.x = me.x + Math.sin(side) * -dist;
    target.z = me.z - Math.cos(side) * dist;
    target.y = 0;
    m.athletes.forEach((a) => { if (a !== me && a !== target) [a.x, a.z] = toWorld(-20, -12 + a.id); });
    let yaw = side;
    let pitch = 0;
    for (let i = 0; i < 6; i++) {
      tpsCamera(frame, { x: me.x, y: REST_Y, z: me.z, yaw, pitch, eyes: 0, crouch: 0, zoom: 0, aspect: 1.6 }, openRay);
      const vx = target.x - frame.x;
      const vy = 1.0 - frame.y;
      const vz = target.z - frame.z;
      yaw = Math.atan2(-vx, -vz);
      pitch = -Math.atan2(vy, Math.hypot(vx, vz));
    }
    tpsCamera(frame, { x: me.x, y: REST_Y, z: me.z, yaw, pitch, eyes: 0, crouch: 0, zoom: 0, aspect: 1.6 }, openRay);
    const skip = Math.max(0, (me.x - frame.x) * frame.fx + (REST_Y - frame.y) * frame.fy + (me.z - frame.z) * frame.fz - MATCH.body.r);
    const at = crosshairTarget(m, me.team, frame.x, frame.y, frame.z, frame.fx, frame.fy, frame.fz, skip, skip + GEAR[gear].range * 1.25 + 4);
    if (at.who !== target.id) return `${gear} at ${dist}: the crosshair is not on the student`;
    const [hx, hy, hz] = handAt(me.x, handY(me), me.z, at.x - me.x, at.z - me.z);
    const input: PlayerInput = { x: me.x, y: 0, z: me.z, heading: Math.atan2(frame.fx, frame.fz), aim: lob(gear, at.x - hx, at.y - hy, at.z - hz), fire: true, gear, desk: false, crouch: false, highFive: false, assist: 0 };
    for (let i = 0; i < 75; i++) {
      stepMatch(m, 1 / 30, input);
      if (i > 12) input.fire = false;
      if (m.events.some((e) => e.kind === 'land' && e.by === 0 && e.who === target.id)) return null;
      m.events.length = 0;
    }
    return `${gear} at ${dist} (${side.toFixed(2)} rad off): the splash missed`;
  };
  const convergeFaults: string[] = [];
  const reaches: Record<GearId, number[]> = { paper: [3, 8, 15, 25], bottle: [3, 7, 11], balloon: [4, 8] };
  for (const g of Object.keys(reaches) as GearId[]) for (const d of reaches[g]) for (const side of [0, 0.5, -0.5]) {
    const f = converge(g, d, side);
    if (f) convergeFaults.push(f);
  }
  check('the crosshair converges: the lens\'s ray through the middle of the picture finds the student, and the splash from the right hand lands on them at 3 to 25 units, for every gear',
    convergeFaults.length === 0, convergeFaults.slice(0, 4).join('; ') || `${Object.values(reaches).flat().length * 3} throws`);

  // ---- Shoulder framing and strafing: the right shoulder below-left of the crosshair, the crosshair clear of the body, A/D strafe along the
  // lens's right and W walks into the crosshair, the body facing the aim
  const frameFaultsTps: string[] = [];
  const lensCam = new THREE.PerspectiveCamera();
  const project = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(lensCam);
  for (const aspect of [1.6, 844 / 390, 390 / 844])
    for (const yaw of [0, 0.7, 2.4, -1.9]) {
      const [x, z] = toWorld(-12, 0);
      tpsCamera(frame, { x, y: REST_Y, z, yaw, pitch: 0.06, eyes: 0, crouch: 0, zoom: 0, aspect }, openRay);
      lensCam.fov = frame.fov;
      lensCam.aspect = aspect;
      lensCam.near = frame.near;
      lensCam.position.set(frame.x, frame.y, frame.z);
      lensCam.lookAt(frame.x + frame.fx, frame.y + frame.fy, frame.z + frame.fz);
      lensCam.updateProjectionMatrix();
      lensCam.updateMatrixWorld(true);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      const shoulder = project(x + rx * 0.2, REST_Y + 0.45, z + rz * 0.2);
      const head = project(x, REST_Y + 0.62, z);
      const feet = project(x, 0.05, z);
      const tag = `${aspect.toFixed(2)} yaw ${yaw}`;
      if (!(shoulder.x < -0.02 && shoulder.x > -0.8 && shoulder.y < 0 && shoulder.y > -0.75)) frameFaultsTps.push(`${tag}: right shoulder at ${shoulder.x.toFixed(2)}, ${shoulder.y.toFixed(2)}`);
      if (Math.abs(head.x) > 0.95 || Math.abs(head.y) > 0.95) frameFaultsTps.push(`${tag}: head out of the picture`);
      if (feet.y > -0.3) frameFaultsTps.push(`${tag}: feet too high in the picture`);
      if (hitBody(frame.x, frame.y, frame.z, frame.x + frame.fx * 40, frame.y + frame.fy * 40, frame.z + frame.fz * 40, x, z, MATCH.body.r, 0, MATCH.body.stand) !== Infinity) frameFaultsTps.push(`${tag}: the crosshair runs into your own body`);
      const look = new THREE.Vector3(frame.fx, frame.fy, frame.fz);
      const out = { x: 0, y: 0 };
      moveInCameraFrame(out, 1, 0, yaw, look, false);
      const strafe = Math.abs(out.x - 1) < 1e-6 && Math.abs(out.y) < 1e-6;
      moveInCameraFrame(out, 0, 1, yaw, look, false);
      const forward = Math.abs(out.y - 1) < 1e-6 && Math.abs(out.x) < 1e-6;
      // the body's facing (Player: yaw + pi on the model, which faces its own +z) is the aim's flat direction
      const facing = Math.hypot(Math.sin(yaw + Math.PI) - frame.fx / Math.hypot(frame.fx, frame.fz), Math.cos(yaw + Math.PI) - frame.fz / Math.hypot(frame.fx, frame.fz)) < 1e-6;
      if (!strafe || !forward || !facing) frameFaultsTps.push(`${tag}: ${!strafe ? 'A/D do not strafe' : !forward ? 'W does not walk into the crosshair' : 'the body does not face the aim'}`);
    }
  check('Shoulder view: the right shoulder sits below-left of the crosshair, the crosshair is clear of the body, A/D strafe and W walks into the crosshair while the body faces the aim (laptop, phone sideways and upright)',
    frameFaultsTps.length === 0, frameFaultsTps.slice(0, 4).join('; ') || `${TPS.shoulder.back} back, ${TPS.shoulder.side} right`);

  // ---- Eyes: the gear in hand is small and tucked into the lower right corner
  const vmFaults: string[] = [];
  let vmWorst = 0;
  const gearGeo = getGearGeometry();
  const gpos = gearGeo.attributes.position;
  const gkind = gearGeo.attributes.gearKind;
  const vmMatrix = new THREE.Matrix4();
  const vmLens = new THREE.PerspectiveCamera();
  const v3 = new THREE.Vector3();
  for (const fov of [TPS.eyes.fov, TPS.eyes.fov * TPS.eyes.zoomFov])
    for (const aspect of [1.6, 844 / 390, 390 / 844])
      for (const [name, kind] of Object.entries(GEAR_KIND)) {
        viewmodelMatrix(vmMatrix, fov, aspect);
        Object.assign(vmLens, { fov, aspect, near: TPS.near.eyes, far: 100 });
        vmLens.updateProjectionMatrix();
        let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < gpos.count; i++) {
          if (Math.abs(gkind.getX(i) - kind) > 0.5) continue;
          v3.fromBufferAttribute(gpos, i).applyMatrix4(vmMatrix).applyMatrix4(vmLens.projectionMatrix);
          x0 = Math.min(x0, v3.x);
          x1 = Math.max(x1, v3.x);
          y0 = Math.min(y0, v3.y);
          y1 = Math.max(y1, v3.y);
        }
        const share = (Math.max(0, Math.min(1, x1) - Math.max(-1, x0)) * Math.max(0, Math.min(1, y1) - Math.max(-1, y0))) / 4;
        vmWorst = Math.max(vmWorst, share);
        const corner = (x0 + x1) / 2 > 0.25 && (y0 + y1) / 2 < -0.25;
        if (share >= VIEWMODEL.maxShare || share < 0.002 || !corner) vmFaults.push(`${name} at ${fov.toFixed(0)} deg, ${aspect.toFixed(2)}: ${(share * 100).toFixed(1)}% ${corner ? '' : 'out of the corner'}`);
      }
  check(`Eyes view: the gear in hand stays under ${VIEWMODEL.maxShare * 100}% of the screen, in the lower right corner, on a laptop and a phone either way up, zoomed or not`,
    vmFaults.length === 0, vmFaults.slice(0, 3).join('; ') || `largest ${(vmWorst * 100).toFixed(1)}%`);

  // ---- Controls that need no browser: the look hook (mouse, drag, thumb, the Splash button and the tests all turn the aim through it),
  // the zoom's steadier hand, pitch limits, and the two views of a match. Pointer lock itself is the browser's: a refusal leaves the drag
  leagueAim.yaw = leagueAim.pitch = 0;
  leagueAim.zoom = false;
  lookBy(100, 40, 'locked');
  const plain = { yaw: leagueAim.yaw, pitch: leagueAim.pitch };
  leagueAim.yaw = leagueAim.pitch = 0;
  leagueAim.zoom = true;
  lookBy(100, 40, 'locked');
  const zoomed = leagueAim.yaw;
  leagueAim.yaw = leagueAim.pitch = 0;
  leagueAim.zoom = false;
  lookBy(NaN, 5, 'touch');
  const nanSafe = leagueAim.yaw === 0 && leagueAim.pitch === 0;
  tpsCamera(frame, { x: 0, y: REST_Y, z: 0, yaw: 0, pitch: 9, eyes: 0, crouch: 0, zoom: 0, aspect: 1.6 }, openRay);
  const pitchHeld = frame.fy > -1 && Math.abs(Math.asin(-frame.fy) - TPS.pitch[1]) < 1e-6;
  tpsCamera(frame, { x: NaN, y: REST_Y, z: 0, yaw: NaN, pitch: NaN, eyes: NaN, crouch: 0, zoom: NaN, aspect: 0 }, openRay);
  const finite = Number.isFinite(frame.x + frame.y + frame.z + frame.fx + frame.fy + frame.fz + frame.fov);
  const matchSource = readFileSync('src/core/league/MatchScene.tsx', 'utf8');
  const lockSafe = /requestPointerLock/.test(matchSource) && /pointerLock\.set\('blocked'\)/.test(matchSource) && /__leagueAim/.test(matchSource);
  check('aiming without a browser: the look hook turns the aim (mouse to the right turns right), zoom steadies it, NaN is ignored, pitch never flips, a refused pointer lock falls back to the drag, and a match has Shoulder and Eyes only',
    Math.abs(plain.yaw + 100 * AIM_SPEED.locked) < 1e-9 && plain.pitch > 0 && Math.abs(zoomed - plain.yaw * AIM_SPEED.zoomed) < 1e-9 && nanSafe && pitchHeld && finite && lockSafe &&
      LEAGUE_CAMERA_MODES.join() === 'third,first' && nextLeagueCameraMode('third') === 'first' && nextLeagueCameraMode('first') === 'third' && nextLeagueCameraMode('drone') === 'third',
    `${plain.yaw.toFixed(3)} rad for 100 px, ${zoomed.toFixed(3)} zoomed`);

  // ---- Seven bots a side (the player's seat too): three whole matches, both teams score, nobody leaves, perches held, High-Fives happen
  const simFaults: string[] = [];
  const kinds: Record<string, number> = {};
  let simSteps = 0;
  let simMs = 0;
  let perchTop = 0;
  let towerTop = 0;
  const lengths: number[] = [];
  for (const seed of [1, 2, 3]) {
    const m: MatchState = createMatch(mw, { seed, allBots: true });
    const t0 = performance.now();
    let steps = 0;
    while (m.phase !== 'over' && steps < 30 * 200) {
      stepMatch(m, 1 / 30, null);
      for (const e of m.events) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
      m.events.length = 0;
      for (const a of m.athletes) {
        if (!Number.isFinite(a.x + a.y + a.z + a.clean)) simFaults.push(`${a.name} NaN (seed ${seed})`);
        else if (!inArena(a.x, a.z, 0.2)) simFaults.push(`${a.name} outside (seed ${seed})`);
        const [u, v] = toLocal(a.x, a.z);
        if (a.y > 2.3) perchTop = Math.max(perchTop, a.y);
        if (Math.hypot(u - PROPS.tower.u, v - PROPS.tower.v) < 1.5) towerTop = Math.max(towerTop, a.y);
      }
      steps++;
    }
    simMs += performance.now() - t0;
    simSteps += steps;
    lengths.push(m.time);
    if (m.phase !== 'over') simFaults.push(`seed ${seed} never ended`);
    if (!m.score.blue || !m.score.orange) simFaults.push(`seed ${seed}: ${m.score.blue}-${m.score.orange}`);
  }
  const needed = ['soak', 'highFive', 'respawn', 'drum', 'crate', 'desk'].filter((k) => !kinds[k]);
  check('an all-bot 4v4 plays out: both teams score, nobody leaves the arena, roofs and tower are held, High-Fives, drums, desks and the crate all happen',
    simFaults.length === 0 && needed.length === 0 && perchTop > 2.4 && towerTop > 1.8,
    [...new Set(simFaults)].slice(0, 4).join('; ') || (needed.length ? `never: ${needed.join(', ')}` : '') || (perchTop <= 2.4 ? 'nobody on a roof' : towerTop <= 1.8 ? 'nobody on the tower' : `matches of ${lengths.map((t) => t.toFixed(0)).join(', ')} s; ${kinds.soak} soaks, ${kinds.highFive} High-Fives, ${kinds.desk} desks; ${(simMs / simSteps).toFixed(2)} ms a step`));

  // ---- The words: both voices, and nothing violent anywhere (it is a splash-and-tag Sports Day, not a shoot-out)
  const VIOLENT = /\b(kill\w*|shoot\w*|shot|guns?|weapons?|dead|die[sd]?|dying|death|eliminat\w*|blood\w*|bombs?|grenades?|snipers?|headshots?|ammo|attack\w*|wars?|fight\w*|enem(y|ies)|murder\w*|knife|knives|stab\w*|slaughter\w*|wound\w*|hostage\w*|assault\w*|battle\w*|frag\w*)\b/i;
  const leagueText: string[] = [];
  const gather = (v: unknown) => {
    if (typeof v === 'string') leagueText.push(v);
    else if (typeof v === 'function') leagueText.push(String((v as (...a: unknown[]) => unknown)(3, 'Bus 1')));
    else if (Array.isArray(v)) v.forEach(gather);
    else if (v && typeof v === 'object') Object.values(v).forEach(gather);
  };
  gather([COPY.general.league, COPY.local.league, COPY.general.hud.spots.league, COPY.local.hud.spots.league, groundLeague.title, groundLeague.pitch]);
  // the Local voice's "Backbencher Paper Shot" is the one shot allowed: a folded paper off a rubber band, the classroom's oldest prank
  const violent = leagueText.filter((s) => VIOLENT.test(s.replace(/\bpaper shot\b/gi, 'paper flick')));
  const g = COPY.general.league;
  const l = COPY.local.league;
  const twoVoices = g.name !== l.name && g.hud.grids.length === 8 && l.hud.grids.length === 8 && Object.keys(g.squad.modes).length === Object.keys(l.squad.modes).length && Object.keys(g.squad.errors).length === Object.keys(l.squad.errors).length && leagueText.every((s) => s.trim().length > 0);
  check('Ground League speaks in both voices, and none of it is violent', twoVoices && violent.length === 0, violent.map((s) => `"${s.match(VIOLENT)![0]}" in: ${s.slice(0, 50)}`).join('; ') || `${leagueText.length} texts`);
}

// ---- The Squad Lobby: every mode fields its sides; a room's match played on two screens (the host runs it, a guest draws snapshots)
{
  const mw = matchWorld(false);
  const fielded = SQUAD_MODE_ORDER.map((id) => {
    const mode = SQUAD_MODES[id];
    const m = createMatch(mw, { seed: 1, teamSize: mode.teamSize, target: mode.target });
    const blue0 = m.athletes[0];
    return m.athletes.length === mode.teamSize * 2 && m.athletes.filter((a) => !a.bot).length === 1 && !blue0.bot && blue0.team === 'blue' && m.target === mode.target;
  });
  check("every lobby mode fields its sides (4v4, 2v2, 1v1, practice): you in Blue's first seat, bots in the rest", fielded.every(Boolean), SQUAD_MODE_ORDER.filter((_, i) => !fielded[i]).join(', '));

  // the lobby's roster follows the picked mode at once: 4, 2 or 1 seats a side, you in the first
  const rosterFaults: string[] = [];
  const before = squad.get();
  for (const role of ['solo', 'host'] as const) {
    const members = reseat([0, 1, 2].slice(0, role === 'solo' ? 1 : 3).map((i) => ({ id: `m${i}`, name: `P${i}`, colour: '#fff', host: i === 0, ...BENCH })), 4);
    squad.set({ ...before, role, members });
    for (const id of [...SQUAD_MODE_ORDER, 'duo', 'showdown', 'clash'] as const) {
      setSquadMode(id);
      const r = rosterOf(squad.get());
      const n = SQUAD_MODES[id].teamSize;
      if (r.blue.length !== n || r.orange.length !== n || r.blue[0]?.id !== 'm0') rosterFaults.push(`${role} ${id}: ${r.blue.length} seats`);
      // who already sat on Orange keeps that seat; the third waits
      if (role === 'host' && id === 'showdown' && !r.orange[0]) rosterFaults.push('1v1: no friend across from you');
    }
  }
  squad.set(before);

  // side switching: anyone takes any open seat of either team, never a taken one or one the mode lacks; a full room benches the extra
  const trio = reseat([0, 1, 2].map((i) => ({ id: i ? `p${i}` : 'local', name: `P${i}`, colour: '#fff', host: i === 0, ...BENCH })), 4);
  const seatFaults: string[] = [];
  const crossed = takeSeat(trio, 'p2', { team: 'orange', slot: 3 }, 4);
  if (!sameSeat(crossed[2], { team: 'orange', slot: 3 }) || !sameSeat(crossed[1], trio[1])) seatFaults.push('a guest cannot cross over');
  if (takeSeat(crossed, 'p1', { team: 'orange', slot: 3 }, 4) !== crossed) seatFaults.push('two in one seat');
  for (const slot of [-1, 2, 0.5, NaN]) if (takeSeat(trio, 'p1', { team: 'orange', slot }, 2) !== trio) seatFaults.push(`seat ${slot} of a 2v2 was given away`);
  if (takeSeat(trio, 'p1', { team: 'green' as 'blue', slot: 0 }, 4) !== trio) seatFaults.push('a third team');
  const small = reseat(crossed, 1);
  if (small.filter((m) => m.slot === 0).length !== 2 || small.filter((m) => m.slot === -1).length !== 1 || small[0].slot !== 0) seatFaults.push('1v1 with three: not two seated and one on the bench, host in');
  if (reseat(small, 4).some((m) => m.slot < 0)) seatFaults.push('the bench stays full in a 4v4');

  // Fill Empty Slots with Bots off: a match needs both sides, then fields the players alone, wherever the host sits
  squad.set({ ...before, role: 'host', mode: 'clash', members: trio, self: 'local', bots: true, setup: null });
  setSquadBots(false);
  if (canStart(squad.get()) || startSquadMatch()) seatFaults.push('three on Blue started against nobody');
  pickSeat('orange', 2);
  const lone = startSquadMatch();
  if (!lone || lone.bots || lone.humans.length !== 3 || !sameSeat(lone.humans[0], { team: 'orange', slot: 2 })) seatFaults.push('a 2v1 did not start with the host on Orange');
  setSquadMode('practice');
  if (!canStart(squad.get()) || startSquadMatch()?.bots !== true) seatFaults.push('practice lost its bots');
  squad.set(before);
  check('lobby: any player takes any open seat of either team; with bots off Start waits for a player on each side', seatFaults.length === 0, seatFaults.join('; '));

  const oddFaults: string[] = [];
  const sides = [
    { blue: 2, orange: 1 },
    { blue: 1, orange: 2 },
  ];
  for (const n of sides) {
    const humans = (['blue', 'orange'] as const).flatMap((team) => Array.from({ length: n[team] }, (_, i) => ({ team, slot: i * 3, name: `${team}${i}`, peer: `${team}${i}` })));
    const name = `${n.blue}v${n.orange}`;
    const setup: LeagueSetup = { seed: 4, teamSize: 4, target: 15, humans, bots: false, nonce: 1 };
    const m = createMatch(mw, { seed: 4, teamSize: 4, humans, bots: false, countdown: 0, seconds: 20 });
    const copyOf = createMatch(mw, { seed: 4, teamSize: 4, humans, bots: false, countdown: 0, seconds: 20 });
    if (m.athletes.length !== 3 || m.athletes.some((a) => a.bot)) oddFaults.push(`${name}: ${m.athletes.length} on the pitch`);
    if (seatsOf(setup).length !== 3 || humans.some((h) => m.athletes[athleteAt(setup, h)]?.name !== h.name) || m.athletes.some((a, i) => a.id !== i)) oddFaults.push(`${name}: ids and seats disagree`);
    // the host plays the last athlete; athlete 0 is a guest and must still be driven
    const step = (id: number, t: number): PlayerInput => {
      const a = m.athletes[id];
      const p = padOf(a.team, a.slot);
      const dir = a.team === 'blue' ? -1 : 1;
      return { x: p.x, y: 0, z: p.z + dir * 0.4 * t, heading: p.heading, aim: [0, 0.05, dir], fire: true, gear: null, desk: false, crouch: false, highFive: false, assist: 0 };
    };
    for (let i = 0; i < 30 * 21; i++) stepMatch(m, 1 / 30, null, { 0: step(0, Math.min(3, i / 30)), 1: step(1, Math.min(3, i / 30)), 2: step(2, Math.min(3, i / 30)) });
    applySnapshot(copyOf, JSON.parse(JSON.stringify(snapshotOf(m, []))), 0, newNetTargets(8), true);
    if (Math.abs(m.athletes[0].z - step(0, 3).z) > 0.01) oddFaults.push(`${name}: the guest in Blue 1 does not move`);
    if (m.phase !== 'over' || copyOf.phase !== 'over') oddFaults.push(`${name}: no result at the whistle`);
    // the host gone: the guest's own seat is the one this screen plays on with
    const mine = ownSetup({ ...setup, humans: humans.map((h, i) => ({ ...h, peer: i === 0 ? 'local' : `g${i}` })) }, 'g2').humans;
    if (mine.find((h) => h.peer === 'local')?.name !== humans[2].name) oddFaults.push(`${name}: a guest left alone loses their seat`);
  }
  check('a human 2v1 and 1v2 play to the whistle without bots, the host in any seat', oddFaults.length === 0, oddFaults.join('; '));

  // 👍 Upvote MVIT World: once per device, sent to the campus, and out of the Campus Board's own total
  const sent: string[] = [];
  const send = hypeLink.send;
  const kept = hype.get();
  hype.set({ me: 'aaaaaaaaaa', book: {}, stories: [] });
  hypeLink.send = (added) => void sent.push(...Object.keys(added));
  const cards = [UPVOTE, ...REACTIONS.map((r) => r.card)];
  const once = cards.every((c) => castHype(c) && !castHype(c) && hasHyped(hype.get(), c) && hypeCount(hype.get().book, c) === 1);
  const met = mergeHype(hype.get().book, { [UPVOTE]: ['bbbbbbbbbb', 'aaaaaaaaaa'] }).book;
  hypeLink.send = send;
  hype.set(kept);
  check('the game takes one upvote and one of each reaction per device, sent to every player met', once && sent.join() === cards.join() && hypeCount(met, UPVOTE) === 2, sent.join(', '));
  check('picking 4v4, 2v2 or 1v1 in the lobby redraws the squad with 4, 2 or 1 seats', rosterFaults.length === 0, rosterFaults.join('; '));

  // a 2v2 room of three: the host (Blue 1), a friend (Blue 2) and one more who overflows to Orange
  const humans = [0, 1, 2].map((i) => ({ team: i < 2 ? ('blue' as const) : ('orange' as const), slot: i % 2, name: `P${i}`, peer: i === 0 ? 'local' : `p${i}` }));
  const host = createMatch(mw, { seed: 9, teamSize: 2, target: 10, humans, countdown: 0 });
  const guest = createMatch(mw, { seed: 9, teamSize: 2, target: 10, humans, countdown: 0 });
  const gid = athleteIdOf('orange', 0, 2);
  const targets = newNetTargets(8);
  const pad = (id: number) => padOf(host.athletes[id].team, host.athletes[id].slot);
  const inputFor = (id: number, t: number, walk: number): PlayerInput => {
    const p = pad(id);
    const a = host.athletes[id];
    const towards = a.team === 'blue' ? -1 : 1; // Blue walks to world -z, Orange to +z
    return { x: p.x, y: 0, z: p.z + towards * walk * t, heading: p.heading, aim: [0, 0.05, towards], fire: true, gear: null, desk: false, crouch: false, highFive: false, assist: 0 };
  };
  let bytes = 0;
  let worstGap = 0;
  let first = true;
  const pending: MatchEvent[] = [];
  for (let i = 0; i < 30 * 8; i++) {
    const t = i / 30;
    stepMatch(host, 1 / 30, inputFor(0, t, 0.4), { 1: inputFor(1, t, 0.4), [gid]: inputFor(gid, t, 0.6) });
    pending.push(...host.events.splice(0));
    if (i % 3 === 2) {
      const wire = JSON.stringify(snapshotOf(host, pending));
      bytes = Math.max(bytes, wire.length);
      pending.length = 0;
      applySnapshot(guest, JSON.parse(wire), gid, targets, first);
      first = false;
    }
    const mine = inputFor(gid, t, 0.6);
    Object.assign(guest.athletes[gid], { x: mine.x, y: mine.y, z: mine.z });
    easeGuest(guest, gid, targets, 1 / 30);
    if (i > 30) for (const a of host.athletes) if (a.id !== gid) worstGap = Math.max(worstGap, Math.hypot(a.x - guest.athletes[a.id].x, a.z - guest.athletes[a.id].z));
  }
  const g = host.athletes[gid];
  const sameScore = host.score.blue === guest.score.blue && host.score.orange === guest.score.orange && host.phase === guest.phase;
  const sameStates = host.athletes.every((a, i) => a.state === guest.athletes[i].state && Math.abs(a.clean - guest.athletes[i].clean) < 0.6);
  const guestDriven = !g.bot && Math.abs(g.z - inputFor(gid, 8 - 1 / 30, 0.6).z) < 0.01 && g.stats.hits + host.pieces.filter((p) => p.owner === gid).length > 0;
  check('a room: the host runs the match with each guest\'s input (a guest walks and splashes as themselves, never a bot)', guestDriven && host.athletes.filter((a) => !a.bot).length === 3, `guest at z ${g.z.toFixed(2)}, ${g.stats.hits} landed`);
  check('a guest\'s screen keeps up with the host from snapshots: score, states and every other athlete within a metre (one snapshot of easing)', sameScore && sameStates && worstGap < 1, `score ${guest.score.blue}-${guest.score.orange} vs ${host.score.blue}-${host.score.orange}, ${worstGap.toFixed(2)} m apart at most`);
  check('a snapshot is small enough for a phone on mobile data, a dozen times a second', bytes < 8000, `${bytes} bytes at most`);
}

// ---- Free look in the open world: Follow tilts up to the sky past a low boom, Eyes 80 degrees either way
{
  const [lo] = VIEW_MODES.third.pitchRange;
  const sky = { yawOffset: 0, pitch: lo, dist: VIEW_MODES.third.dist, lift: VIEW_MODES.third.lift, eyes: 0, fov: 46, shoulder: 0.32, ahead: 0.3 };
  const at = viewPositionOf(new THREE.Vector3(), new THREE.Vector3(0, 0.825, 0), 0, sky);
  const lookUp = (-(BOOM_LOW) + skyTiltOf(sky)) * (180 / Math.PI);
  check('Follow looks up as far as the sky (about 65 degrees) while the lens stays above the ground; Eyes reach 80 degrees up and down', lo <= -1.1 && at.y > 0.3 && lookUp > 60 && VIEW_MODES.first.pitchRange[0] <= -1.39 && VIEW_MODES.first.pitchRange[1] >= 1.39, `lens ${at.y.toFixed(2)} above the feet, looks up ${lookUp.toFixed(0)} degrees`);
}

// ---- Ground League feel: the spring arm, the Custom HUD layouts, the packed lean, the gear that holds through a kneel
{
  // the arm comes in quickly, never overshoots inwards, and lets out slowly without passing the boom by more than its slack
  const arm = { len: 2.15, vel: 0 };
  let inAt = -1;
  let undershoot = 0;
  for (let i = 0; i < 60; i++) {
    springArm(arm, 0.7, 1 / 60);
    undershoot = Math.min(undershoot, arm.len - 0.7);
    if (inAt < 0 && arm.len < 0.7 + TPS.spring.slack) inAt = i;
  }
  let outFrames = 0;
  for (; outFrames < 600 && arm.len < 2.1; outFrames++) springArm(arm, 2.15, 1 / 60);
  const nanSafe = (() => { const a = { len: NaN, vel: 0 }; return Number.isFinite(springArm(a, 1.2, 1 / 60)); })();
  check('the spring arm pulls in within a few frames, never past the wall, and eases back out over about half a second or more', inAt >= 0 && inAt <= 6 && undershoot > -0.02 && outFrames > 20 && outFrames < 200 && nanSafe, `in after ${inAt} frames, out after ${outFrames}, ${undershoot.toFixed(3)} past`);

  // a grazed edge keeps the boom off the head: a ray set where only the rim rays meet something close
  const rimOnly: RayFn = (ox, oy, oz, dx, dy, dz, far) => (Math.abs(oy - 1.385) > 0.1 && dz > 0.5 ? 0.3 : Infinity);
  const graze = tpsCamera(newTpsFrame(), { x: 0, y: 0.825, z: 0, yaw: 0, pitch: 0, eyes: 0, crouch: 0, zoom: 0, aspect: 1.6 }, rimOnly);
  check('grazing an edge (a bus corner, a banner) keeps the boom at its floor instead of slamming into the head', graze.back >= Math.min(TPS.floor, graze.wanted) - 1e-6, `boom ${graze.back.toFixed(2)} of ${graze.wanted.toFixed(2)}`);

  // every preset has every control, sizes and opacities in range, both ways up
  const presetFaults: string[] = [];
  for (const [name, both] of Object.entries(HUD_PRESETS))
    for (const [o, layout] of Object.entries(both))
      for (const id of HUD_CONTROLS) {
        const t = (layout as Record<string, { x: number; y: number; size: number; alpha: number }>)[id];
        if (!t || t.size < HUD_LIMITS.size[0] || t.size > HUD_LIMITS.size[1] || t.alpha < HUD_LIMITS.alpha[0] || t.alpha > HUD_LIMITS.alpha[1] || Math.abs(t.x) > 0.6 || Math.abs(t.y) > 0.6) presetFaults.push(`${name}/${o}/${id}`);
      }
  check('the Custom HUD presets (2-Thumb, 3-Finger Claw) place all nine controls (Dash is the ninth), both ways up, sizes 70-140% and opacity 40-100%', presetFaults.length === 0 && HUD_CONTROLS.length === 9, presetFaults.join(', ') || `${Object.keys(HUD_PRESETS).length} presets`);

  // the lean and hip turn survive the packing into the idle channel (the shader decodes the same way)
  const lean = createAvatarMesh([{ shirt: '#fff', trouser: '#000', hair: '#000', skin: '#c98f68', hairStyle: 'crop', backpack: false, kurta: false }]);
  const packFaults: string[] = [];
  for (const [l, h] of [[0.3, -0.5], [-0.2, 0.72], [0, 0], [0.9, 0.9]]) {
    setAvatarLean(lean, 0, l, h);
    const w = (lean.geometry.attributes.iAnim as THREE.InstancedBufferAttribute).getW(0);
    const pv = w - 1000 + 0.5;
    const back = [Math.floor(pv / 256) / 127 - 1, Math.floor(pv % 256) / 127 - 1];
    if (w < 999 || Math.abs(back[0] - l) > 0.01 || Math.abs(back[1] - h) > 0.01) packFaults.push(`${l},${h} came back ${back.map((v) => v.toFixed(3)).join(',')}`);
  }
  setAvatarLean(lean, 0, null, 0, 1.7);
  if (Math.abs((lean.geometry.attributes.iAnim as THREE.InstancedBufferAttribute).getW(0) - 1.7) > 1e-5) packFaults.push('the idle phase did not come back');
  lean.dispose();
  check("the player's lean and hip turn pack into the idle channel and come back within a degree; leaving a match gives the idle phase back", packFaults.length === 0, packFaults.join('; '));

  // a gear picked while kneeling is in the hand on the way back up
  const gm = createMatch(matchWorld(false), { seed: 3, teamSize: 1, target: 7, countdown: 0 });
  const me0 = gm.athletes[0];
  Object.assign(me0, { state: 'down', timer: 5, clean: 0 });
  stepMatch(gm, 1 / 30, { x: me0.x, y: me0.y, z: me0.z, heading: 0, aim: [0, 0, 1], fire: false, gear: 'balloon', desk: false, crouch: false, highFive: false, assist: 0 });
  check('a gear slot tapped while kneeling (or in the countdown) is the gear in hand, never dropped', me0.gear === 'balloon', me0.gear);
}

// ---- Oru Kal (activities/oruKal): the course, the strike window a phone thumb needs, a whole run, the endings and the stone's draw calls
{
  // The course: the avenue's concrete is clear from the chalk cross to the ring (nothing standing on it at a stone's height), and both are walkable
  const courseFaults: string[] = [];
  for (let x = COURSE.minX; x <= COURSE.maxX; x += 0.5)
    for (const dz of [-(COURSE.half - 0.2), 0, COURSE.half - 0.2]) {
      const hit = hitAt(x, COURSE.z + dz, STONE.radius, 0, 0.2);
      if (hit) courseFaults.push(`${hit} at (${x}, ${(COURSE.z + dz).toFixed(1)})`);
    }
  const walkTo = (x: number, z: number) => reached.has(`${key(Math.round(x / STEP), Math.round(z / STEP))},0`) && inWalkable(x, z, 1);
  const ends: Array<[number, number]> = [[START.x, START.z], [START.x - 1.2, START.z], [HOME.x, HOME.z], [HOME.x - HOME.r - 1, HOME.z]];
  const unreached = ends.filter(([x, z]) => !walkTo(x, z) || hitAt(x, z, 0.6) !== null);
  check('Oru Kal: the avenue is clear concrete from the chalk cross to the hostel ring, and a player can walk to both', courseFaults.length === 0 && unreached.length === 0 && stoneOnRoad(START.x, START.z, 1) && stoneOnRoad(HOME.x, HOME.z, 0.5), courseFaults.slice(0, 4).join('; ') || unreached.map((p) => p.join(',')).join('; ') || `${(HOME.x - START.x).toFixed(1)} units, par ${PAR}`);
  check("Oru Kal: the strike waits for the hero's foot (the kick's furthest-forward key)", Math.abs(KICK.contact - HERO_KICK_CONTACT * HERO_KICK_SECONDS) < 0.01, `${KICK.contact} s, the foot at ${(HERO_KICK_CONTACT * HERO_KICK_SECONDS).toFixed(3)} s`);

  // The strike window, frame by frame as StoneLayer runs it: the player moves along +x, then the window is checked, then the stone rolls
  const EAST = Math.PI / 2;
  const press = (ahead: number, speed: number, fps: number, side = 0, stoneSpeed = 0): number | null => {
    const stone: Stone = { ...newStone(), x: ahead, z: COURSE.z + side, vx: stoneSpeed };
    const w = { t: 0 };
    const dt = 1 / fps;
    let px = 0;
    for (;;) {
      w.t += dt;
      px += speed * dt;
      if (strikes(w, stone, px, COURSE.z, EAST, speed)) return w.t;
      if (w.t >= KICK.window) return null;
      stepStone(stone, dt);
    }
  };
  const whiffs: string[] = [];
  for (const fps of [30, 60]) {
    // at a run, Kick pressed with the stone anywhere from under the feet to four units ahead: struck as the feet arrive
    for (let a = 0; a <= 4; a += 0.25) if (press(a, PLAYER_MOTION.run, fps) === null) whiffs.push(`run, ${a} ahead at ${fps} fps`);
    // a touch late: already past it by half a unit
    if (press(-0.5, PLAYER_MOTION.run, fps) === null) whiffs.push(`run, just past at ${fps} fps`);
    // running by a little to the side
    for (const side of [-0.7, 0.7]) if (press(1.2, PLAYER_MOTION.run, fps, side) === null) whiffs.push(`run, ${side} to the side at ${fps} fps`);
    // walking up, and standing at it
    for (let a = 0; a <= 1.6; a += 0.2) if (press(a, PLAYER_MOTION.walk, fps) === null) whiffs.push(`walk, ${a.toFixed(1)} ahead at ${fps} fps`);
    if (press(0.6, 0, fps) === null) whiffs.push(`standing at ${fps} fps`);
  }
  const standing = press(0.6, 0, 60);
  const tooFar = press(7, PLAYER_MOTION.run, 60) === null && press(2.2, 0, 60) === null;
  check('Oru Kal: no frustrating whiffs: a press at a run with the stone up to 4 units ahead, half a unit behind or 0.7 to the side strikes, at 30 and 60 fps; standing, the stone waits for the foot', whiffs.length === 0 && standing !== null && standing >= KICK.contact - 1e-6 && tooFar, whiffs.slice(0, 4).join('; ') || `standing strikes at ${standing?.toFixed(2)} s; far stones still miss`);

  // A stone behind you answers only a press made as you pass it: standing with it at your heels, Kick does nothing
  check('Oru Kal: a stone behind a standing player is not struck (only a press made just as a runner passes it reaches back)', press(-0.4, 0, 60) === null && press(-0.4, 0, 30) === null, '');
  // Only the stone on the cross or in a run answers a kick: a stone left anywhere else is never a toy that follows you round campus
  {
    const loose: Stone = { ...newStone(), x: 3 };
    const won = newStoneRun(5);
    won.phase = 'won';
    check('Oru Kal: only a stone on the chalk cross or in a run answers a kick (none after a run, none knocked loose)', kickable(null, newStone()) && !kickable(null, loose) && kickable(newStoneRun(2), loose) && !kickable(won, loose), '');
  }
  // A running kick pulls clear of the runner (no stone riding at the ankles): two units ahead within 0.6 s with nobody pressing again
  {
    const stone: Stone = { ...newStone(), x: 0.3 };
    kickStone(stone, EAST, PLAYER_MOTION.run);
    let px = 0;
    let gap = 0;
    for (let t = 0; t < 0.6; t += 1 / 60) {
      px += PLAYER_MOTION.run / 60;
      stepStone(stone, 1 / 60);
      gap = Math.max(gap, stone.x - px);
    }
    check('Oru Kal: a running kick pulls clear of the runner, never riding at the ankles', gap >= 2, `${gap.toFixed(1)} units clear`);
  }
  // Dribbling: kick at a run, keep running and press again once the stone is within 3 ahead: the second touch comes, at 30 fps
  const dribble = (() => {
    const stone: Stone = { ...newStone(), x: 0.4, z: COURSE.z };
    kickStone(stone, EAST, PLAYER_MOTION.run);
    let px = 0;
    let w: { t: number } | null = null;
    for (let t = 0; t < 5; t += 1 / 30) {
      px += PLAYER_MOTION.run / 30;
      if (!w && t > 0.6 && stone.x - px < 3) w = { t: 0 };
      if (w) {
        w.t += 1 / 30;
        if (strikes(w, stone, px, COURSE.z, EAST, PLAYER_MOTION.run)) return { t, rolling: speedOf(stone) > KICK.rolling };
        if (w.t >= KICK.window) w = null;
      }
      stepStone(stone, 1 / 30);
    }
    return null;
  })();
  check('Oru Kal: a runner who kicks and chases catches the stone again while it still rolls (a dribble)', dribble !== null && dribble.rolling, dribble ? `second touch ${dribble.t.toFixed(2)} s after the kick` : 'never caught it');

  // A whole run by a tidy player: run-up kicks home, a measured last one; then the same with the worst sway a tired player gets
  const play = (sway: number) => {
    const stone = newStone();
    const run: StoneRun = newStoneRun(0);
    for (let k = 0; k < 20 && run.phase === 'running'; k++) {
      const d = Math.hypot(HOME.x - stone.x, HOME.z - stone.z);
      const yaw = Math.atan2(HOME.x - stone.x, HOME.z - stone.z);
      const speed = Math.max(0, Math.min(PLAYER_MOTION.run, (d - KICK.base) / KICK.perSpeed));
      countKick(run, stone);
      kickStone(stone, kickYaw(yaw, stone, k % 2 ? sway : -sway), speed);
      for (let t = 0; t < 12 && run.phase === 'running'; t += 1 / 60) {
        stepStone(stone, 1 / 60);
        const e = stepRun(run, stone, 1 / 60, 2);
        if (atRest(stone) && e === null && run.offFor === 0) break;
      }
    }
    return run;
  };
  const tidy = play(0);
  const tired = play(0.06);
  check(`Oru Kal: a tidy run gets home well inside par ${PAR}, and a tired one still makes it`, tidy.phase === 'won' && tidy.kicks <= PAR - 2 && tired.phase === 'won' && tired.kicks <= PAR + 2, `tidy ${tidy.kicks} kicks, tired ${tired.kicks} (${tired.drops} dropped back)`);

  // Off the road: dropped back onto the concrete with a kick added. Through the ring at a run: not home. At rest in it: home
  const off = { ...newStone(), x: 10 };
  const offRun = newStoneRun(1);
  kickStone(off, 0, 6); // across the road, onto the palm lawn
  let wentOff = false;
  for (let t = 0; t < 6; t += 1 / 60) {
    stepStone(off, 1 / 60);
    if (!stoneOnRoad(off.x, off.z)) wentOff = true;
    stepRun(offRun, off, 1 / 60, 2);
  }
  const through = { ...newStone(), x: HOME.x - 4 };
  const throughRun = newStoneRun(1);
  kickStone(through, EAST, PLAYER_MOTION.run);
  for (let t = 0; t < 8; t += 1 / 60) {
    stepStone(through, 1 / 60);
    stepRun(throughRun, through, 1 / 60, 2);
  }
  const home = newStoneRun(4);
  const inRing = { ...newStone(), x: HOME.x + 0.8, z: HOME.z - 0.6 };
  check('Oru Kal: a stone off the road comes back onto it with one kick added; a stone rolling through the ring is not home, one resting in it is', wentOff && offRun.drops === 1 && offRun.kicks === 2 && stoneOnRoad(off.x, off.z, 0.4) && atRest(off) && throughRun.phase === 'running' && stepRun(home, inRing, 1 / 60, 1) === 'won', `dropped at (${off.x.toFixed(1)}, ${off.z.toFixed(1)}), through-kick rests ${(through.x - HOME.x).toFixed(1)} past the middle`);

  // The aim: a gentle pull near the way home, none for a kick pointed elsewhere; the sway is at most half the freshness sway
  const along: Stone = { ...newStone(), x: 0 };
  const near = kickYaw(EAST + 0.3, along) - EAST;
  const wide = kickYaw(EAST + 0.9, along) - EAST;
  check('Oru Kal: the aim help is gentle (a third of a near miss straightened, a kick the other way left alone)', Math.abs(near - 0.3 * (1 - ASSIST.pull)) < 0.02 && Math.abs(wide - 0.9) < 1e-6, `0.30 rad off kicks at ${near.toFixed(2)}, 0.90 at ${wide.toFixed(2)}`);

  // Endings: left lying, walked away from; and students' feet stop it
  const cold = newStoneRun(2);
  const lying = { ...newStone(), x: 5 };
  let coldAt = 0;
  for (let t = 0; t < COLD_SECONDS + 2 && cold.phase === 'running'; t += 0.05) {
    stepRun(cold, lying, 0.05, 3);
    coldAt = t;
  }
  const away = newStoneRun(2);
  const feetStone: Stone = { ...newStone(), x: 0 };
  kickStone(feetStone, EAST, PLAYER_MOTION.run);
  let bumped = false;
  for (let t = 0; t < 3 && !bumped; t += 1 / 60) bumped = stepStone(feetStone, 1 / 60, [{ x: 5, z: COURSE.z }]).bumped;
  check('Oru Kal: a stone left lying goes cold, walking off with it ends the run, and a student in the way stops it at their feet', cold.phase === 'cold' && coldAt >= COLD_SECONDS - 0.1 && stepRun(away, lying, 0.05, LEAVE_DISTANCE + 1) === 'left' && bumped && feetStone.x < 5, `cold after ${coldAt.toFixed(1)} s; stopped at x ${feetStone.x.toFixed(2)}`);
  check('Oru Kal: a run-up kick goes far, a standing one is a tap that fits the ring', kickDistance(PLAYER_MOTION.run) > 12 && kickDistance(0) < HOME.r * 2 && kickDistance(99) === KICK.maxDistance, `${kickDistance(0).toFixed(1)} standing, ${kickDistance(PLAYER_MOTION.walk).toFixed(1)} walking, ${kickDistance(PLAYER_MOTION.run).toFixed(1)} running`);

  // Draw calls: the stone and the marks, one material each, near the avenue only (both are in the budget's extras above)
  const stoneTris = trisOf(stoneBudget);
  const marksTris = trisOf(stoneMarks);
  const plugin = getActivity(ORU_KAL_ID);
  check('Oru Kal: two draw calls near the stone (the stone, the chalk and its ring), small, one material each', stoneBudget.userData.zone === STONE_ZONE && stoneMarks.userData.zone === STONE_ZONE && !Array.isArray(stoneBudget.material) && !Array.isArray(stoneMarks.material) && stoneTris < 200 && marksTris < 700, `${stoneTris} + ${marksTris} triangles`);
  check("Oru Kal: on the board, started in person with no Start button, pays like an errand, and is one of Today on Campus's big tasks", !!plugin && plugin.status === 'open' && !!plugin.startsAt && !plugin.lobby && !plugin.immersive && (plugin.reward?.coins ?? 0) > 0 && BIG_TASKS.includes('stone') && TASK_FOR_ACTIVITY[ORU_KAL_ID] === 'stone');
}

// ================================================================ Selfie Mode
console.log('\n== Selfie Mode ==');
{
  // The framing (selfie.ts), on a phone held sideways, an upright one and a desktop: at every bearing, height and reach the face lands where
  // `place` says (low, to one side: the place fills the rest), and the lens is in front of the face
  const faults: string[] = [];
  const head = new THREE.Vector3(3, 1.3, -2);
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const lens = new THREE.PerspectiveCamera();
  const p = new THREE.Vector3();
  const aspects = [950 / 426, 844 / 390, 1280 / 800, 390 / 844];
  const pitches = [SELFIE.pitch.min, SELFIE.pitch.start, SELFIE.pitch.max];
  const reaches = [SELFIE.minReach, SELFIE.reach.arm, SELFIE.reach.stick];
  const aim = (aspect: number) => {
    lens.fov = selfieFov(aspect);
    lens.aspect = aspect;
    lens.near = 0.06;
    lens.position.copy(pos);
    lens.lookAt(look);
    lens.updateMatrixWorld();
    lens.updateProjectionMatrix();
  };
  let worst = 0;
  for (const aspect of aspects) {
    const [fx, fy] = selfiePlace(aspect);
    for (let yaw = -Math.PI; yaw < Math.PI; yaw += Math.PI / 6) {
      for (const pitch of pitches) {
        for (const reach of reaches) {
          selfieLens(pos, look, head, yaw, pitch, reach, aspect);
          aim(aspect);
          p.copy(head).project(lens);
          const at = `aspect ${aspect.toFixed(2)}, yaw ${yaw.toFixed(2)}, pitch ${pitch}, reach ${reach}`;
          const off = Math.hypot(p.x - fx, p.y - fy);
          if (![p.x, p.y, p.z, pos.x, pos.y, pos.z].every(Number.isFinite)) faults.push(`not finite at ${at}`);
          else if (off > 0.01 || p.z > 1) faults.push(`face at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}), not (${fx}, ${fy}), at ${at}`);
          worst = Math.max(worst, off);
          if (Math.abs(pos.distanceTo(head) - reach) > 1e-6) faults.push(`lens ${pos.distanceTo(head).toFixed(2)} from the face at ${at}`);
          // the hero faces the lens over the left shoulder: the lens is `side` round from straight ahead, toward +X (the P hand)
          const face = selfieFacing(yaw);
          const fwd = new THREE.Vector3(Math.sin(face), 0, Math.cos(face));
          const toLens = new THREE.Vector3(pos.x - head.x, 0, pos.z - head.z).normalize();
          if (fwd.dot(toLens) < Math.cos(SELFIE.side) - 1e-6 || fwd.dot(toLens) < 0.5) faults.push(`hero turned away at ${at}`);
        }
      }
    }
  }
  const placed = aspects.map((a) => selfiePlace(a).join(', ')).filter((v, i, all) => all.indexOf(v) === i);
  check('Selfie Mode: the face lands low and to one side at every bearing, height and reach', faults.length === 0 && placed.every((v) => Number(v.split(',')[1]) < 0), faults.slice(0, 3).join('; ') || `at (${placed.join(') / (')}), within ${worst.toFixed(4)}`);

  // The lens is the phone: the P arm runs from the shoulder out of the picture's bottom edge, and the hand (and so the phone) is never in
  // the picture, nor inside the lens. Played through the real rig, in the hero's own frame turned to the lens as Player turns it
  const rig = createHeroRig();
  const base: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 1.3, idle: 0.6, steady: false };
  const armFaults: string[] = [];
  const origin = new THREE.Vector3(-8, 0.2, 21);
  const rot = new THREE.Quaternion();
  const inv = new THREE.Quaternion();
  const quat = new THREE.Quaternion();
  const shoulder = heroShoulderP(new THREE.Vector3());
  const target = new THREE.Vector3();
  const palm = new THREE.Vector3();
  let lowest = -Infinity;
  for (const aspect of aspects) {
    for (const yaw of [-2.4, 0.3, 1.9]) {
      for (const pitch of pitches) {
        for (const reach of reaches) {
          rot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), selfieFacing(yaw));
          inv.copy(rot).invert();
          head.set(0, PLAYER_REST_HEIGHT + SELFIE.head, 0).applyQuaternion(rot).add(origin);
          selfieLens(pos, look, head, yaw, pitch, reach, aspect, quat);
          aim(aspect);
          const lensLocal = pos.clone().sub(origin).applyQuaternion(inv);
          selfieArmTarget(target, lensLocal, inv.clone().multiply(quat), aspect, shoulder, heroArmLength());
          for (let pose = 0; pose < SELFIE_POSES.length; pose++) {
            poseHero(rig, { ...base, selfie: 1, selfiePose: pose, selfiePitch: pitch, selfieHand: target });
            heroHand(rig, palm);
            const world = palm.clone().applyQuaternion(rot).add(origin);
            const seen = world.clone().project(lens);
            const at = `aspect ${aspect.toFixed(2)}, yaw ${yaw}, pitch ${pitch}, reach ${reach}, pose ${SELFIE_POSES[pose]}`;
            if (![seen.x, seen.y, seen.z].every(Number.isFinite)) armFaults.push(`not finite at ${at}`);
            else if (Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1 && seen.z < 1) armFaults.push(`hand in the picture at (${seen.x.toFixed(2)}, ${seen.y.toFixed(2)}), ${at}`);
            else if (world.distanceTo(pos) < 0.1) armFaults.push(`hand in the lens (${world.distanceTo(pos).toFixed(2)}), ${at}`);
            else if (seen.y > -1) armFaults.push(`hand leaves by the side, not the bottom (${seen.x.toFixed(2)}, ${seen.y.toFixed(2)}), ${at}`);
            lowest = Math.max(lowest, seen.y);
          }
        }
      }
    }
  }
  check('Selfie Mode: the phone arm runs out of the bottom of the picture, the hand never in it', armFaults.length === 0, armFaults.slice(0, 3).join('; ') || `palm at most y ${lowest.toFixed(2)} on screen (the bottom edge is -1)`);

  // Flex keeps the elbow by the body, below the shoulder (it once stood straight out, into whoever was beside)
  poseHero(rig, { ...base, selfie: 1, selfiePose: SELFIE_POSES.indexOf('flex') });
  rig.mesh.updateMatrixWorld(true);
  const elbow = new THREE.Vector3().setFromMatrixPosition(rig.bones[HERO_BONE.foreN].matrixWorld);
  const shoulderN = new THREE.Vector3().setFromMatrixPosition(rig.bones[HERO_BONE.armN].matrixWorld);
  rig.dispose();
  const out = Math.abs(elbow.x) - Math.abs(shoulderN.x);
  check('Selfie Mode: Flex keeps the elbow by the body', out < 0.15 && elbow.y < shoulderN.y - 0.08, `elbow ${out.toFixed(2)} out from the shoulder, ${(shoulderN.y - elbow.y).toFixed(2)} below it`);
}

// ================================================================ Campus teases: closed doors, the Bus Yard's trips, the tip jar
console.log('\n== Campus teases ==');
{
  // the yard's buses as build/props.ts places them: the line-up in its bays, and the one on the sand
  const buses = [
    { x: COLLEGE_BUS.position[0], z: COLLEGE_BUS.position[2], rot: COLLEGE_BUS.rotationY },
    ...Array.from({ length: BUS_YARD.count }, (_, i) => ({ x: BUS_YARD.x0 + i * BUS_YARD.pitch, z: BUS_YARD.z, rot: BUS_YARD.rotY })),
  ];
  /** From a point to a bus's footprint (three's Y turn: local u along the bus, v across) */
  const toBus = (x: number, z: number, b: (typeof buses)[number]) => {
    const [dx, dz] = [x - b.x, z - b.z];
    const u = dx * Math.cos(b.rot) - dz * Math.sin(b.rot);
    const v = dx * Math.sin(b.rot) + dz * Math.cos(b.rot);
    return Math.hypot(Math.max(Math.abs(u) - COLLEGE_BUS.length / 2, 0), Math.max(Math.abs(v) - COLLEGE_BUS.width / 2, 0));
  };
  const busFaults: string[] = [];
  BUS_SPOTS.forEach((s, i) => {
    const own = toBus(s.x, s.z, buses[i]);
    const other = Math.min(...buses.filter((_, k) => k !== i).map((b) => toBus(s.x, s.z, b)));
    if (own > 1.6 || other <= own) busFaults.push(`${s.tease.card} is ${own.toFixed(1)} from its bus, ${other.toFixed(1)} from another`);
  });
  check('every bus in the yard teases one trip, the SMV / Mailam group first, each card at its own bus',
    BUS_COUNT === buses.length && BUS_SPOTS.length === BUS_COUNT && BUS_TRIPS.join() === TRIP_ORDER.slice(0, BUS_COUNT).join() &&
      TRIP_ORDER.slice(0, 4).join() === 'smvec,mec,takshashila,smvmch' && busFaults.length === 0,
    busFaults.join('; ') || `${BUS_COUNT} buses: ${BUS_TRIPS.join(', ')}`);

  const placeFaults: string[] = [];
  for (const s of TEASE_SPOTS) {
    const name = s.tease.card;
    if (!inWalkable(s.x, s.z)) placeFaults.push(`${name} is off the walkable area`);
    const hit = hitAt(s.x, s.z, BODY);
    if (hit) placeFaults.push(`${name} stands in ${hit}`);
    if (!walkable.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 0.8)) placeFaults.push(`${name} cannot be walked to from the gate`);
    if (teaseNear(s.x, s.z) !== s) placeFaults.push(`${name} is not the card shown at its own spot`);
    for (const p of SPOTS) if (Math.hypot(p.x - s.x, p.z - s.z) < p.reach + s.reach) placeFaults.push(`${name} overlaps the ${p.action} spot`);
    if (Math.hypot(CL.CLASS_DOOR_SPOT.x - s.x, CL.CLASS_DOOR_SPOT.z - s.z) < 4.5 + s.reach) placeFaults.push(`${name} overlaps the Main Block tease`);
  }
  check('every tease stands on free ground anyone can walk to, clear of every other spot and the Main Block tease', placeFaults.length === 0, [...new Set(placeFaults)].slice(0, 5).join('; ') || `${TEASE_SPOTS.length} spots`);
  check('every closed door has its tease, and every tease card is one the vote server keeps',
    DOOR_IDS.every((id) => DOOR_SPOTS.some((s) => s.tease.kind === 'door' && s.tease.id === id)) && TEASE_CARDS.every((c) => VOTE_CARDS.includes(c)) && TEASE_CARDS.length === DOOR_IDS.length + BUS_COUNT + RIDE_IDS.length + 1 /* the Rock Beach bus */,
    `${TEASE_CARDS.length} cards`);

  const copyFaults: string[] = [];
  for (const [voiceName, c] of Object.entries(COPY)) {
    for (const id of DOOR_IDS) if (!c.teases.doors[id].title.trim() || c.teases.doors[id].body.length > 130) copyFaults.push(`${voiceName}: the ${id} door`);
    for (const id of TRIP_ORDER) if (!c.teases.buses[id].name.trim() || !c.teases.buses[id].line.trim() || c.teases.busTitle(c.teases.buses[id].name).length > 34 || c.teases.buses[id].line.length > 90) copyFaults.push(`${voiceName}: the ${id} bus`);
    if (!c.chai.title.trim() || c.chai.body.length > 130 || !c.chai.cta.includes('☕')) copyFaults.push(`${voiceName}: the tip jar`);
    for (const id of RIDE_IDS) if (!c.teases.rides[id].title.trim() || c.teases.rides[id].title.length > 34 || c.teases.rides[id].body.length > 130 || !c.teases.rideTag.trim()) copyFaults.push(`${voiceName}: the ${id} ride`);
  }
  check('the teases and the tip jar speak in both voices and fit their cards', copyFaults.length === 0, copyFaults.join('; '));

  const book = { [tripCard('pu')]: ['aaaaaaaaaa', 'bbbbbbbbbb'], [tripCard('smvec')]: ['aaaaaaaaaa'], [tripCard('mec')]: ['cccccccccc'] };
  check('the race for the next campus ranks the trips by votes (ties share a place), and says nobody has voted before the first vote',
    racePlace({}, tripCard('smvec')) === null && racePlace(book, tripCard('pu')) === 1 && racePlace(book, tripCard('smvec')) === 2 && racePlace(book, tripCard('mec')) === 2 && racePlace(book, tripCard('acet')) === 4);
  check('the tip jar is one plain https link to the maker\'s page', CHAI_URL === 'https://buymeachai.in/bytebreakers04');
  // a bus card's Share: the link stands the friend at that bus, facing it, its card up
  const linkFaults: string[] = [];
  for (const spot of BUS_SPOTS) {
    const id = spot.tease.id as (typeof BUS_TRIPS)[number];
    const back = readBus(new URL(busLink('https://mvit-world.pages.dev', id)).search);
    const { position: [px, , pz], yaw } = busArrival(spot);
    // the player's forward at this yaw is (-sin, -cos), as movePlayer and the lap's gates use it
    const [fx, fz] = [spot.face![0] - px, spot.face![1] - pz];
    if (back !== spot || teaseNear(px, pz) !== spot || -Math.sin(yaw) * fx - Math.cos(yaw) * fz < 0.9 * Math.hypot(fx, fz)) linkFaults.push(id);
  }
  check('a bus card\'s share link brings a friend to that bus, facing it with its card up; anything else in the link is ignored',
    linkFaults.length === 0 && readBus('?bus=ccet') === null && readBus('?bus=%3Cb%3E') === null && readBus('') === null, linkFaults.join(', '));
  const moreFaults: string[] = [];
  for (const [voiceName, c] of Object.entries(COPY)) {
    for (const id of BUS_TRIPS) if (c.teases.share.button(c.teases.buses[id].name).length > 60 || !c.teases.share.text(c.teases.buses[id].name).trim()) moreFaults.push(`${voiceName}: share ${id}`);
    if (!c.teases.share.copied.trim() || !c.teases.share.copyPrompt.trim()) moreFaults.push(`${voiceName}: copied`);
    if (!c.classroom.news.includes('Last Bench Dodge') || c.classroom.news.length > 52) moreFaults.push(`${voiceName}: the classroom's news toast`);
  }
  check('the share action and the first-visit news toast speak in both voices and fit one line', moreFaults.length === 0, moreFaults.join('; '));
}

// ================================================================ West Parking: the cycles, and the rides coming soon
console.log('\n== West Parking: the cycles ==');
{
  // the stand: three cycles on free ground anyone can walk up to, Ride Cycle offered beside each, clear of every other spot and tease
  const standFaults: string[] = [];
  for (let i = 0; i < BIKE_STAND.count; i++) {
    const b = standBike(i);
    const name = `stand cycle ${i}`;
    for (const t of [BIKE.rear - BIKE.wheel, BIKE.rear, 0, BIKE.front, BIKE.front + BIKE.wheel]) {
      const [x, z] = [b.x + Math.sin(b.yaw) * t, b.z + Math.cos(b.yaw) * t];
      const hit = hitAt(x, z, 0.1);
      if (hit) standFaults.push(`${name} stands in ${hit}`);
      if (!inWalkable(x, z)) standFaults.push(`${name} is off the walkable area`);
    }
    const [rx, rz] = [b.x - Math.sin(b.yaw) * RIDER.back, b.z - Math.cos(b.yaw) * RIDER.back];
    if (!walkable.some(([x, z]) => Math.hypot(x - rx, z - rz) < BIKE_REACH * 0.8)) standFaults.push(`${name} cannot be walked to`);
    if (bikeNear(rx, rz)?.bike !== i || bikeNear(b.x + Math.cos(b.yaw) * 0.9, b.z - Math.sin(b.yaw) * 0.9) === null) standFaults.push(`${name} is not the one offered beside it`);
    for (const p of SPOTS) if (Math.hypot(p.x - b.x, p.z - b.z) < p.reach + BIKE_REACH) standFaults.push(`${name} overlaps the ${p.action} spot`);
    for (const t of TEASE_SPOTS) if (Math.hypot(t.x - b.x, t.z - b.z) < t.reach + BIKE_REACH) standFaults.push(`${name} overlaps the ${t.tease.card} tease`);
  }
  const farOff = bikeNear(BIKE_STAND.x + 3, BIKE_STAND.z + 3) === null && bikeNear(0, 0) === null;
  check('three cycles stand at West Parking on free ground anyone can walk to, Ride Cycle beside each and nowhere else, clear of every spot and tease',
    standFaults.length === 0 && farOff, standFaults.slice(0, 5).join('; ') || `${BIKE_STAND.count} cycles at (${BIKE_STAND.x}, ${BIKE_STAND.z})`);

  // one cycle: one mesh in eight parts, the wheels on the ground, the saddle where the rider sits; Fast's lighter, and every shader piece took
  const hi = bikeGeometry(true);
  const lo = bikeGeometry(false);
  const tris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
  const pos = hi.attributes.position;
  const part = hi.attributes.part;
  const parts = new Set<number>();
  let wheelLow = Infinity;
  let saddleTop = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const k = part.getX(i);
    parts.add(k);
    if (k === BIKE_PART.front || k === BIKE_PART.rear) wheelLow = Math.min(wheelLow, pos.getY(i));
    if (k === BIKE_PART.frame && Math.abs(pos.getX(i)) < 0.07 && Math.abs(pos.getZ(i) - BIKE.saddle[2]) < 0.1) saddleTop = Math.max(saddleTop, pos.getY(i));
  }
  const made = createBikeMesh(true);
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
  (made.mesh.material as THREE.Material).onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
  const shaderTook = ['bikeRotX', 'vColor.rgb = mix(vColor.rgb, aPaint, glow)', 'vec3 transformed = bikePos;', 'objectNormal = spin * objectNormal', 'vec3(0.0, -cos(aRide.z), -sin(aRide.z))'].every((t) => shader.vertexShader.includes(t)) && shader.fragmentShader.includes('uSkyLight');
  check('a cycle is one mesh in eight parts (frame, bars, two wheels, crank, two pedals, side stand), its wheels on the ground and its saddle at the rider\'s seat; Fast builds it lighter, and every piece of its shader takes',
    // (a tyre of 18 sides stands on a corner or a flat as it turns: the flat is R(1 - cos(pi/18)) up, ~4 mm)
    parts.size === 8 && wheelLow > -0.004 && wheelLow < BIKE.wheel * (1 - Math.cos(Math.PI / 18)) + 0.001 && Math.abs(saddleTop - BIKE.saddle[1]) < 0.02 && tris(lo) <= tris(hi) * 0.75 && tris(hi) < 1400 && shaderTook && made.mesh.count === 0 && !made.mesh.castShadow && BIKE_MAX >= BIKE_STAND.count + 1 + MAX_LIVE,
    `${num(tris(hi))} triangles (Fast ${num(tris(lo))}), wheels down to ${wheelLow.toFixed(3)}, saddle ${saddleTop.toFixed(3)}, shader ${shaderTook}`);

  // the crank: a forward turn carries the upper pedal forward (as the wheels turn: the shader's turn about +X), the two half a turn apart
  const top = pedalAt(Math.PI, 1);
  const pedalsOk = top.y > BIKE.bb[1] && pedalAt(Math.PI + 0.05, 1).z > top.z && Math.abs(pedalAt(0.7, 1).y + pedalAt(0.7, -1).y - 2 * BIKE.bb[1]) < 1e-9 && Math.abs(pedalAt(0.7, 1).z + pedalAt(0.7, -1).z - 2 * BIKE.bb[2]) < 1e-9 &&
    Math.abs(pedalAt(0.7, 1).y - (BIKE.bb[1] - Math.cos(0.7) * BIKE.crank)) < 1e-9 && Math.abs(pedalAt(0.7, 1).z - (BIKE.bb[2] - Math.sin(0.7) * BIKE.crank)) < 1e-9;
  // the rider: the ball of each foot on its pedal all the way round, the leg never locked straight nor folded up; the hips over the saddle
  const J = heroJoints();
  const hipY = J.pos[HERO_BONE.hips].y + RIDER.lift;
  const restFoot = rideFoot(J.pos[HERO_BONE.hips].y, 0, 0);
  const legLength = Math.hypot(J.pos[HERO_BONE.hips].y - restFoot.y, J.pos[HERO_BONE.thighP].z - restFoot.z);
  let footMiss = 0;
  let reachLo = Infinity;
  let reachHi = 0;
  for (let k = 0; k < 48; k++)
    for (const side of [1, -1] as const) {
      const p = pedalAt((k / 48) * Math.PI * 2, side);
      const [ty, tz] = [p.y + 0.012, p.z + RIDER.back];
      const [thigh, knee] = rideLeg(hipY, ty, tz);
      const f = rideFoot(hipY, thigh, knee);
      footMiss = Math.max(footMiss, Math.hypot(f.y - ty, f.z - tz));
      const reach = Math.hypot(ty - hipY, tz - J.pos[HERO_BONE.thighP].z) / legLength;
      reachLo = Math.min(reachLo, reach);
      reachHi = Math.max(reachHi, reach);
    }
  const overSaddle = hipY - BIKE.saddle[1] > 0.0 && hipY - BIKE.saddle[1] < 0.1 && Math.abs(BIKE.saddle[2] + RIDER.back) < 0.05;
  // the hands on the grips as the bars turn, both of them (the left the hero's P hand, the right its greeting hand)
  const rig = createHeroRig();
  let handMiss = 0;
  const palm = new THREE.Vector3();
  const grip = new THREE.Vector3();
  for (const steer of [-BIKE.maxSteer, -0.2, 0, 0.3, BIKE.maxSteer]) {
    const ridePose: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false, ride: 1, rideCrank: 1.1, rideSteer: steer };
    poseHero(rig, ridePose);
    rig.mesh.updateMatrixWorld(true);
    rig.bones[HERO_BONE.palmP].getWorldPosition(palm);
    handMiss = Math.max(handMiss, palm.distanceTo(rideGrip(1, steer, grip)));
    heroGreetHand(rig, palm);
    handMiss = Math.max(handMiss, palm.distanceTo(rideGrip(-1, steer, grip)));
  }
  rig.dispose();
  check('a rider pedals with the ball of each foot on its pedal the whole way round (the leg never locked straight nor folded up), sits on the saddle and holds both grips as the bars turn',
    pedalsOk && footMiss < 0.003 && reachHi < 0.97 && reachLo > 0.5 && overSaddle && handMiss < 0.03,
    `feet ${(footMiss * 1000).toFixed(1)} mm off, the leg ${(reachLo * 100).toFixed(0)}-${(reachHi * 100).toFixed(0)}% of its length, hands ${(handMiss * 1000).toFixed(0)} mm off, hips ${((hipY - BIKE.saddle[1]) * 100).toFixed(1)} cm over the saddle`);

  // riding: the Campus Ride's own rules (ride/drive.ts, held by verify-ride.checks.ts), as a cycle: up to its cruise in a breath or two, faster for the boost,
  // never turning on the spot; the wheels roll the ground covered and the crank turns only while pedalling; nothing a broken stick sends makes it NaN
  const cycle = DRIVE_SPECS.cycle;
  const flatOut = { gas: 1, brake: 0, steer: 0, boost: false };
  const open = { walls: () => 0, height: () => 0, paved: () => true, free: () => true };
  const felt: DriveEvent[] = [];
  const d = newDrive(0, 0, 0);
  let up = 0;
  while (d.speed < cycle.cruise * 0.9 && up < 5) {
    stepDrive(d, 'cycle', flatOut, open, 1 / 60, felt);
    up += 1 / 60;
  }
  for (let i = 0; i < 240; i++) stepDrive(d, 'cycle', { ...flatOut, boost: true }, open, 1 / 60, felt);
  const sprint = d.speed;
  const still = newDrive(0, 0, 1);
  for (let i = 0; i < 60; i++) stepDrive(still, 'cycle', { ...flatOut, gas: 0, steer: 1 }, open, 1 / 60, felt);
  const neverOnTheSpot = Math.abs(still.yaw - 1) < 1e-6 && Math.hypot(still.x, still.z) < 1e-6;
  const junk = newDrive(0, 0, 0.5);
  for (const steer of [NaN, Infinity, -Infinity]) stepDrive(junk, 'cycle', { steer, gas: NaN, brake: Infinity, boost: true }, open, 1 / 60, felt);
  const sane = [junk.x, junk.z, junk.yaw, junk.speed].every(Number.isFinite);
  const live = newRide();
  Object.assign(d, { speed: 3, gas: 1, steer: -1, fall: 0 });
  turnParts(live, d, 'cycle', 0.1);
  const treads = live.wheel > 0 && live.crank > 0 && live.steer > 0 && live.steer <= BIKE.maxSteer;
  const [wheelAt, crankWas] = [live.wheel, live.crank];
  d.gas = 0;
  turnParts(live, d, 'cycle', 0.1);
  const freewheels = live.wheel > wheelAt && live.crank === crankWas;
  const r = newRide();
  for (let i = 0; i < 30; i++) stepRide(r, 0.01, 2, 0, true);
  const rolled = Math.abs(r.wheel - (0.6 / BIKE.wheel) % (Math.PI * 2)) < 1e-6 && Math.abs(r.crank - (0.6 / BIKE.wheel) * BIKE.gearing) < 1e-6;
  const crankAt = r.crank;
  for (let i = 0; i < 30; i++) stepRide(r, 0.01, 2, 1.2, false);
  const coasting = r.crank === crankAt && r.steer > 0 && r.steer <= BIKE.maxSteer;
  check('a cycle rides like one, on the Campus Ride\'s own rules: up to its cruise in a second or two, quicker for the boost, never turning on the spot; its wheels roll the ground, and its crank turns only while pedalling, on this screen and on the others\'',
    up > 0.8 && up < 2.2 && sprint > cycle.cruise * 1.25 && sprint <= cycle.boost + 0.1 && neverOnTheSpot && sane && treads && freewheels && rolled && coasting,
    `cruise in ${up.toFixed(2)} s, ${sprint.toFixed(1)} with the boost against ${cycle.cruise}`);

  // the ride travels in a place's bits: the others see the rider on it, pedalling as they go; off it, the cycle stands where they got off
  // (a bike's length ahead of the hips) until they ride again or are far from it; a sitter is never riding; old clients drop the bit
  const c = new LiveCrowd();
  c.roster([{ id: 'r1', card: readCard({ name: 'Ravi' }) }]);
  const yaw = 0.6;
  const rideRow = readPose(packPose(10, 0, 20, yaw, false, false, null, null, true))!;
  c.place('r1', rideRow);
  for (let i = 0; i < 30; i++) c.step(1 / 60);
  const p = c.people.get('r1')!;
  const onIt = p.ride && p.rideOn === 1 && p.stride === 0 && (rideRow[4] & RIDE) !== 0 && RIDE_BLEND < 0.5;
  for (let i = 1; i <= 30; i++) {
    c.place('r1', readPose(packPose(10 + Math.sin(yaw) * i * 0.09, 0, 20 + Math.cos(yaw) * i * 0.09, yaw, false, false, null, null, true))!);
    c.step(1 / 60);
  }
  const pedalled = p.rideParts.wheel > 0.5 && p.rideParts.crank > 0.1 && p.stride === 0 && p.rideSpeed > 2;
  const [ox, oz] = [p.to[0], p.to[2]];
  c.place('r1', readPose(packPose(ox, 0, oz, yaw, false, false))!);
  const parked = !p.ride && p.parked !== null && Math.abs(p.parked.x - (ox + Math.sin(yaw) * RIDER.back)) < 1e-6 && Math.abs(p.parked.z - (oz + Math.cos(yaw) * RIDER.back)) < 1e-6 && p.parked.yaw === yaw;
  for (let i = 0; i < 40; i++) c.step(1 / 60);
  const gotOff = p.rideOn === 0;
  c.place('r1', readPose(packPose(ox + BIKE_RETURN + 5, 0, oz, yaw, false, false))!);
  c.step(1 / 60);
  const returned = p.parked === null;
  const neverSeated = (packPose(0, 0, 0, 0, false, true, null, null, true)[4] & RIDE) === 0 && (packPose(0, 0, 0, 0, false, false, null, null, true)[4] & 65535 & RIDE) === 0;
  const paints = new Set(['aaaaaaaaaa', 'bbbbbbbbbb', 'cccccccccc', 'dddddddddd', 'eeeeeeeeee', 'ffffffffff'].map(paintOf)).size >= 2 && paintOf('x') === paintOf('x');
  check('a ride reaches the others: on the cycle, pedalling as they go; off it, the cycle stands where they left it until they ride again or go far; a seat is never a ride, and clients from before simply see a walker',
    onIt && pedalled && parked && gotOff && returned && neverSeated && paints, `on ${onIt} pedalled ${pedalled} parked ${parked} off ${gotOff} returned ${returned} seat ${neverSeated} paints ${paints}`);

  // the player's own: taken from the stand (the stand shows one fewer), left where they got off and offered again there, back on the stand
  // once they are far away (BikeLayer)
  bikeLive.bike = 1;
  bikeLive.on = false;
  Object.assign(bikeLive.pose, { x: 5, y: 0, z: 5, yaw: 0 });
  const left = bikeNear(5, 4.8)?.bike === 1 && bikeNear(standBike(1).x, standBike(1).z - 0.2)?.bike !== 1;
  bikeLive.on = true;
  const ridden = bikeNear(5, 4.8) === null;
  Object.assign(bikeLive, { on: false, bike: -1 });
  check('your own cycle waits where you got off it and is offered there again; while it is out, its place on the stand is empty', left && ridden);

  // the rides coming soon: motorbikes and cars, each a vote the server keeps, on free ground in the lot, clear of the cycle stand
  const rideFaults = RIDE_SPOTS.filter((t) => !inWalkable(t.x, t.z) || hitAt(t.x, t.z) || [0, 1, 2].some((i) => Math.hypot(standBike(i).x - t.x, standBike(i).z - t.z) < BIKE_REACH + t.reach) || !VOTE_CARDS.includes(t.tease.card)).map((t) => t.tease.card);
  check('West Parking\'s motorbikes and cars tease "Coming soon" with a vote the server keeps, in the lot and clear of the cycle stand',
    rideFaults.length === 0 && RIDE_IDS.every((id) => RIDE_SPOTS.some((t) => t.tease.card === rideCard(id))) && RIDE_SPOTS.every((t) => detectDistrict(t.x, t.z).id === 'parking'),
    rideFaults.join(', ') || `${RIDE_SPOTS.length} spots`);
}

// ================================================================ The Main Block classroom
console.log('\n== The Main Block classroom ==');
{
  const plugin = getActivity(CLASSROOM_ID);
  check('the classroom is on the board: open, started at the Main Block doors, immersive, the campus asleep with nothing kept, a lazy room and its overlay, no coins',
    !!plugin && plugin === classroom && plugin.status === 'open' && plugin.hibernate === 'indoor' && plugin.immersive === true && !!plugin.Scene && !!plugin.Overlay && !!plugin.startsAt && !plugin.reward && !plugin.lobby);
  const { x: dx, z: dz } = CL.CLASS_DOOR_SPOT;
  check('Go to Class answers at the Main Block\'s glass doors, and the tease there takes a vote the server knows',
    spotNear(dx, dz) === 'classroom' && spotNear(dx, dz + 1.2) === 'classroom' && VOTE_CARDS.includes(MAIN_BLOCK_CARD) && inWalkable(dx, dz));

  // ---- The framing: every view and pose on every screen, checked by projecting with a real camera (not the solver's own sums)
  const SCREENS: Array<[string, number, number, boolean]> = [
    ['phone upright 390x844', 390, 844, true], ['phone upright 360x780', 360, 780, true], ['phone sideways 844x390', 844, 390, true],
    ['phone sideways 800x360', 800, 360, true], ['tablet 4:3', 1024, 768, true], ['laptop 1280x800', 1280, 800, false], ['laptop 16:9', 1920, 1080, false],
  ];
  const boxes = CL.furnitureBoxes();
  const insideBox = (p: THREE.Vector3, pad = 0.06) => boxes.some(([x0, y0, z0, x1, y1, z1]) => p.x > x0 - pad && p.x < x1 + pad && p.y > y0 - pad && p.y < y1 + pad && p.z > z0 - pad && p.z < z1 + pad);
  /** a segment's first entry into a box (slab test), as a share of its length; Infinity if it misses */
  const hitsBox = (a: THREE.Vector3, b: THREE.Vector3, [x0, y0, z0, x1, y1, z1]: number[]) => {
    let t0 = 0, t1 = 1;
    for (const [o, d, lo, hi] of [[a.x, b.x - a.x, x0, x1], [a.y, b.y - a.y, y0, y1], [a.z, b.z - a.z, z0, z1]]) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return Infinity; continue; }
      let u = (lo - o) / d, v = (hi - o) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      if (t0 > t1) return Infinity;
    }
    return t0;
  };
  const faults: string[] = [];
  const fovs: string[] = [];
  for (const [name, w, h, touch] of SCREENS) {
    const aspect = w / h;
    const kind = CF.screenKind(aspect, touch);
    const benchFov = new Set<string>();
    for (const view of ['door', 'board', 'bench'] as const)
      for (const pose of view === 'bench' ? CL.POSES : (['up'] as const)) {
        const shot = CF.classShot(view, aspect, touch, pose);
        const rect = CF.SAFE[kind][view];
        const spec = view === 'door' ? CF.doorSpec() : view === 'board' ? CF.boardSpec(aspect, rect, CF.BOARD_LENS[kind]) : CF.benchSpec(pose);
        const at = `${name} ${view}${view === 'bench' ? ` ${pose}` : ''}`;
        const cam = new THREE.PerspectiveCamera(shot.fov, aspect, 0.12, 50);
        cam.position.copy(shot.position);
        cam.quaternion.copy(shot.quaternion);
        cam.updateMatrixWorld();
        const hfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.fov) / 2) * aspect));
        const lo = Math.max(CF.FOV[kind].min, CF.VIEW_MIN_FOV[view][kind]) - 0.01;
        if (!shot.ok) faults.push(`${at}: the solver could not fit it (worst ${shot.worst.toFixed(3)})`);
        if (shot.fov < lo || shot.fov > CF.FOV[kind].max + 0.01 || hfov > CF.MAX_HFOV) faults.push(`${at}: lens ${shot.fov.toFixed(1)} deg tall, ${hfov.toFixed(1)} across`);
        if (!CL.inRoom(shot.position.toArray() as CL.V3, 0.15)) faults.push(`${at}: the lens is outside the room or in a wall`);
        if (insideBox(shot.position)) faults.push(`${at}: the lens is inside the furniture`);
        for (const p of spec.points) {
          const v = new THREE.Vector3(...p).project(cam);
          if (v.z > 1 || v.x < rect.x0 - 0.025 || v.x > rect.x1 + 0.025 || v.y < rect.y0 - 0.025 || v.y > rect.y1 + 0.025) faults.push(`${at}: (${p.map((n) => n.toFixed(2)).join(', ')}) lands at (${v.x.toFixed(2)}, ${v.y.toFixed(2)}), outside the free part of the picture`);
        }
        if (view === 'bench') benchFov.add(shot.fov.toFixed(3));
        else fovs.push(`${at} ${shot.fov.toFixed(0)}`);
        if (view === 'bench' && pose === 'up') fovs.push(`${name} bench ${shot.fov.toFixed(0)}`);
        // what the door's view offers is in plain sight: nothing of the room stands between the lens and the Digital Board or the back bench
        if (view === 'door') {
          const own = [CL.BENCH.columns[1] - CL.BENCH.width / 2, 0, CL.deskZ(CL.BACK_ROW) - 0.3, CL.BENCH.columns[1] + CL.BENCH.width / 2, 1, CL.seatZ(CL.BACK_ROW) + 0.3];
          const mine = (b: number[]) => b[0] >= own[0] - 0.01 && b[3] <= own[3] + 0.01 && b[2] >= own[2] && b[5] <= own[5];
          // what a standing eye can see over the rows in front: the board, the back bench's backrest (not its feet or the desk behind it)
          for (const p of spec.points.filter((q) => q[1] >= 0.85)) {
            const end = new THREE.Vector3(...p);
            const blocked = boxes.filter((b) => !mine(b)).find((b) => hitsBox(shot.position, end, b) < 0.97);
            if (blocked) faults.push(`${at}: furniture stands between the door's view and (${p.map((n) => n.toFixed(2)).join(', ')})`);
          }
        }
        // the board's Concept card: over the screen on a wide picture, under it upright with room to read
        if (view === 'board') {
          const r = CF.boardOnScreen(shot, aspect);
          if (r.x0 < rect.x0 - 0.03 || r.x1 > rect.x1 + 0.03 || r.y0 < rect.y0 - 0.03 || r.y1 > rect.y1 + 0.03) faults.push(`${at}: the screen spills out of its place (${[r.x0, r.x1, r.y0, r.y1].map((n) => n.toFixed(2)).join(', ')})`);
          if (kind === 'portrait' && r.y0 < 0.2) faults.push(`${at}: the board comes down to ${r.y0.toFixed(2)}, leaving the card too little room`);
          if (kind !== 'portrait' && (r.x1 - r.x0) * w < 300) faults.push(`${at}: the screen is only ${((r.x1 - r.x0) * w / 2).toFixed(0)} px wide for the card`);
        }
      }
    if (benchFov.size !== 1) faults.push(`${name}: the bench's lens zooms between poses (${[...benchFov].join(', ')})`);
  }
  check('the classroom\'s framing: door, board and bench (up, left, right, duck) fit the free part of the picture on 7 screens, the lens in the room and clear of the furniture, the door\'s two choices in plain sight, one lens per screen at the bench',
    faults.length === 0, faults.slice(0, 4).join('; ') || fovs.join(', '));

  // the poses are where the rules and the camera expect them: apart, at a seated height, and the duck down on the player's own desk
  const H = CL.HEAD;
  check('Last Bench Dodge\'s poses: the leans a head\'s width and more to either side, the duck down on the desk',
    H.left[0] < H.up[0] - 2 * CL.HEAD_RADIUS - 0.1 && H.right[0] > H.up[0] + 2 * CL.HEAD_RADIUS + 0.1 && H.duck[1] < H.up[1] - 0.25 && H.duck[1] > CL.BENCH.desk.top + CL.HEAD_RADIUS * 0.9 && Math.abs(H.duck[2] - CL.deskZ(CL.BACK_ROW)) < CL.BENCH.desk.d / 2 + 0.05 && H.up[2] < CL.ROOM.d - 0.8);

  // ---- The room's cost: both tiers, from every shot the framing can take, with the campus asleep (its indoor shell draws nothing, above)
  const roomTris: Record<string, number> = {};
  for (const hd of [true, false]) {
    const tier = hd ? 'Full' : 'Fast';
    const room = createClassroomScene({ highDetail: hd });
    const meshes = meshesOf(room.group);
    let lights = 0;
    room.group.traverse((o) => { if ((o as THREE.Light).isLight) lights++; });
    let worst = { calls: 0, tris: 0, at: '' };
    for (const [name, w, h, touch] of SCREENS)
      for (const view of ['door', 'board', 'bench'] as const)
        for (const pose of view === 'bench' ? CL.POSES : (['up'] as const)) {
          const shot = CF.classShot(view, w / h, touch, pose);
          const cam = new THREE.PerspectiveCamera(shot.fov, w / h, 0.12, 50);
          cam.position.set(...CL.toWorld(shot.position.toArray() as CL.V3));
          cam.quaternion.copy(shot.quaternion);
          cam.updateMatrixWorld();
          const c = cost(room.group, cam);
          if (c.calls > worst.calls || (c.calls === worst.calls && c.tris > worst.tris)) worst = { ...c, at: `${name} ${view}` };
        }
    roomTris[tier] = meshes.reduce((n, m) => n + trisOf(m), 0);
    // the closed skin round the room: from outside, above and below, any line to the middle of the room meets the skin's outer face first
    // (never the inside of a wall through a culled face, the "cut-away box" a lens outside would see)
    if (hd) {
      const solid = meshes.find((m) => m.name === 'class-solid')!;
      const mid = new THREE.Vector3(...CL.toWorld([0, CL.ROOM.h / 2, CL.ROOM.d / 2]));
      const ray = new THREE.Raycaster();
      const leaks: string[] = [];
      for (const [dx, dy, dz] of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0.6, 0.3, 0.74], [-0.5, 0.2, 0.84]]) {
        const from = mid.clone().add(new THREE.Vector3(dx, dy, dz).normalize().multiplyScalar(14));
        ray.set(from, mid.clone().sub(from).normalize());
        const hit = ray.intersectObject(solid, false)[0];
        const local = hit && hit.point.clone().sub(new THREE.Vector3(...CL.CLASS_ORIGIN));
        const onSkin = !!local && (Math.abs(local.x) > CL.ROOM.w / 2 + 1 || local.y < -1 || local.y > CL.ROOM.h + 1 || local.z < -1 || local.z > CL.ROOM.d + 1);
        if (!onSkin) leaks.push(`from ${[dx, dy, dz].join(',')}`);
      }
      check('the classroom is closed: from outside it, any line to the middle meets the dark skin first, never the inside of a wall', leaks.length === 0, leaks.join('; ') || '8 directions');
    }
    // the seated hero's clone and the lecturers (Step 5) come on top: a dozen calls at most, so the room keeps well under half the budget
    check(`${tier}: the classroom is ${meshes.length} draw calls from any shot (${worst.calls} at most, ${MAX_CALLS} allowed with the players), no lights, no shadows cast or taken, every mesh finite`,
      meshes.length <= 6 && worst.calls <= 6 && worst.calls + 12 <= MAX_CALLS && lights === 0 && meshes.every((m) => !m.castShadow && !m.receiveShadow) && meshes.every((m) => { m.geometry.computeBoundingSphere(); return Number.isFinite(m.geometry.boundingSphere!.radius); }),
      `${meshes.map((m) => `${m.name} ${num(trisOf(m))}`).join(', ')}; worst ${worst.calls} calls, ${num(worst.tris)} triangles at ${worst.at}`);
    room.dispose();
  }
  check('Fast\'s classroom is clearly lighter than Full\'s (<= 90% of its triangles), and both are small next to the campus they stand in for',
    roomTris.Fast <= roomTris.Full * 0.9 && roomTris.Full < 20000, `Full ${num(roomTris.Full)}, Fast ${num(roomTris.Fast)} (${((100 * roomTris.Fast) / roomTris.Full).toFixed(1)}%)`);
  // the atlas's pictures never bleed into each other: every rect inside the canvas, none overlapping
  const rects = Object.entries(CLASS_ATLAS);
  const clash = rects.flatMap(([a, r], i) => rects.slice(i + 1).filter(([, q]) => r[0] < q[2] - 1e-6 && q[0] < r[2] - 1e-6 && r[1] < q[3] - 1e-6 && q[1] < r[3] - 1e-6).map(([b]) => `${a}/${b}`));
  check('the classroom atlas: every picture inside the canvas and apart from the others', clash.length === 0 && rects.every(([, r]) => r[0] >= 0 && r[1] >= 0 && r[2] <= 1 && r[3] <= 1 && r[0] < r[2] && r[1] < r[3]), clash.join(', '));

  // ---- Last Bench Dodge in the room: the knockout's camera, the lecturers, the bench that tumbles and the floor under it
  const knock: string[] = [];
  // the player's own bench (it is what falls): x0, z0 and x1 of its seat, with a hair to spare
  const ownSeat = [CL.BENCH.columns[1] - CL.BENCH.width / 2 - 0.01, CL.seatZ(CL.BACK_ROW) - CL.BENCH.seat.d / 2 - 0.01, CL.BENCH.columns[1] + CL.BENCH.width / 2 + 0.01];
  for (const [name, w, h, touch] of SCREENS) {
    const shot = CF.knockoutShot(w / h, touch);
    if (!shot.ok) knock.push(`${name}: not fitted (worst ${shot.worst.toFixed(3)})`);
    if (!CL.inRoom(shot.position.toArray() as CL.V3, 0.15) || insideBox(shot.position)) knock.push(`${name}: the lens is in a wall or the furniture`);
    // nothing but the bench itself between the lens and the middle of its fall
    const mid = new THREE.Vector3(CL.BENCH.columns[1], 0.45, CL.seatZ(CL.BACK_ROW) + 0.45);
    const blocked = boxes.filter((b) => !(b[0] >= ownSeat[0] && b[3] <= ownSeat[2] && b[2] >= ownSeat[1] && b[5] <= CL.ROOM.d)).find((b) => hitsBox(shot.position, mid, b) < 0.97);
    if (blocked) knock.push(`${name}: furniture stands between the lens and the fall`);
  }
  check('Last Bench Dodge\'s knockout camera: behind the back row above head height on every screen, in the room, clear of the furniture and of the scorecard, the fall in plain sight',
    knock.length === 0, knock.slice(0, 3).join('; ') || `${SCREENS.length} screens`);

  // the lecturers: original, one call each on the guards' program (no new shader), posed finite and inside the room through every act
  const lecturers = Array.from({ length: LECTURER_COUNT }, (_, i) => createLecturer(i));
  const lectFaults: string[] = [];
  const keys = new Set(lecturers.map((l) => (l.mesh.material as THREE.Material).customProgramCacheKey()));
  for (const [i, l] of lecturers.entries())
    for (const act of ['write', 'walk', 'windup', 'throw', 'enter'] as LecturerAct[])
      for (const k of [0, 0.3, 0.7, 1]) {
        const at = CL.toWorld([CL.LECTURER_WALK.x0 + i, CL.PODIUM.h, CL.LECTURER_WALK.z]);
        poseLecturer(l, { x: at[0], y: at[1], z: at[2], yaw: act === 'write' ? Math.PI : 0.2, act, k, holds: act === 'windup' ? 'chalk' : null, lob: k > 0.5, stride: k * 3, time: k * 2, mark: act === 'windup' });
        for (const m of l.uniforms.uParts.value) {
          if (!m.elements.every(Number.isFinite)) lectFaults.push(`${i} ${act}: a part's matrix is not finite`);
          const p = new THREE.Vector3().setFromMatrixPosition(m).sub(new THREE.Vector3(...CL.CLASS_ORIGIN));
          if (m.determinant() !== 0 && !CL.inRoom([p.x, p.y, p.z], 0.02)) lectFaults.push(`${i} ${act}: a part leaves the room`);
        }
      }
  const lectTris = lecturers.map((l) => trisOf(l.mesh));
  check('the lecturers: three looks, each one draw call on the guards\' program (guard-rig, 15 parts: compiled already), posed finite and inside the room through writing, walking, the wind-up and the throw',
    lecturers.length === 3 && keys.size === 1 && [...keys][0] === 'guard-rig-15' && lectFaults.length === 0 && lectTris.every((n) => n > 300 && n < 3000), lectFaults[0] ?? `${lectTris.join(', ')} triangles`);
  lecturers.forEach((l) => l.dispose());

  // the scene at its fullest: the room, three lecturers, the hero at the bench and the effects (one instanced call that never runs out)
  const fxWorst = 3 * (13 + 2) + 3 * 10 + 2 + 3;
  check('Last Bench Dodge draws 9 calls at most (the room 4, three lecturers, the seated hero, the effects), and its effects fit their one instanced mesh at the busiest moment',
    4 + LECTURER_COUNT + 1 + 1 <= 9 && fxWorst <= FX_MAX, `effects ${fxWorst} of ${FX_MAX}`);

  // the bench going over stays in the room and on the floor; the floor under it changes with it, inside its own pictures
  const geo = buildClassroom(true);
  geo.own.computeBoundingBox();
  const bb = geo.own.boundingBox!;
  const tumbleFaults: string[] = [];
  for (const a of [0, CL.TUMBLE.angle * 0.5, CL.TUMBLE.angle]) {
    const m = new THREE.Matrix4().makeTranslation(...geo.ownAt).multiply(new THREE.Matrix4().makeTranslation(0, 0, CL.TUMBLE.pivot)).multiply(new THREE.Matrix4().makeRotationX(a)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -CL.TUMBLE.pivot));
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(m);
      if (p.y < -0.08 || p.z > CL.ROOM.d - 0.05 || Math.abs(p.x) > CL.ROOM.w / 2) tumbleFaults.push(`at ${a.toFixed(2)} rad a corner reaches (${p.toArray().map((n) => n.toFixed(2)).join(', ')})`);
    }
  }
  const uvIn = (state: 'up' | 'bare' | 'fallen', r: readonly number[]) => {
    setOwnFloor(geo, state);
    const uv = geo.print.getAttribute('uv');
    return [0, 1, 2, 3].every((i) => { const u = uv.getX(geo.ownFloor.first + i), v = uv.getY(geo.ownFloor.first + i); return u >= r[0] - 1e-6 && u <= r[2] + 1e-6 && v >= r[1] - 1e-6 && v <= r[3] + 1e-6; });
  };
  const floorOk = uvIn('bare', CLASS_ATLAS.benchBare) && uvIn('fallen', CLASS_ATLAS.benchFallen) && uvIn('up', CLASS_ATLAS.floor);
  const F = CL.OWN_FLOOR, D = CL.OWN_FALLEN;
  // the fallen shadow fades out inside the patch (its soft edge and its lean too), so the patch never shows as a rectangle on the floor
  const S = CL.FALLEN_SOFT;
  const patchOk = F.z0 > CL.deskZ(CL.BACK_ROW) + CL.BENCH.desk.d / 2 && F.z1 < CL.ROOM.d && D.x0 - S.edge + Math.min(0, S.lean) >= F.x0 + 0.02 && D.x1 + S.edge <= F.x1 - 0.02 && D.z0 - S.edge >= F.z0 + 0.02 && D.z1 + S.edge <= F.z1 - 0.02;
  check('the bench\'s tumble stays in the room and on the floor; the floor under it shows its shadow upright, bare as it goes over, then fallen, each from its own picture, behind the desk\'s shadow',
    tumbleFaults.length === 0 && floorOk && patchOk, tumbleFaults[0] ?? (floorOk && patchOk ? `patch ${(F.x1 - F.x0).toFixed(2)} x ${(F.z1 - F.z0).toFixed(2)} m` : 'the patch or its pictures are off'));
}

// ================================================================ Last Bench Dodge: the rules (core/classroom/rules.ts)
console.log('\n== Last Bench Dodge ==');
{
  const src = readFileSync('src/core/classroom/rules.ts', 'utf8');
  check('Last Bench Dodge\'s rules are pure: no three.js, no React, no clock of their own', !/from 'three'|from 'react'|Date\.now|performance\.now|Math\.random/.test(src));
  // every throw kind catches what it says, and some pose always gets out of any one throw
  const kinds: Array<[DR.ThrowKind, DR.Lane]> = [['lob', 'centre'], ['straight', 'left'], ['straight', 'centre'], ['straight', 'right'], ['duster', 'centre']];
  check('three ways out: a lob is beaten by a lean, a straight by any other pose (ducking always), the duster only by ducking',
    DR.safePoses([{ kind: 'lob', lane: 'centre' }]).join() === 'left,right' && DR.safePoses([{ kind: 'duster', lane: 'centre' }]).join() === 'duck' &&
    (['left', 'centre', 'right'] as const).every((lane) => DR.safePoses([{ kind: 'straight', lane }]).includes('duck')) && kinds.every(([kind, lane]) => DR.safePoses([{ kind, lane }]).length > 0));

  // The perfect bot: knows only what the screen shows (a throw from its wind-up on), plays generated runs at 30 and 60 fps and on an uneven
  // clock; never hit, never needs the notebook; every landing in the record has a safe pose, reachable in time from any pose safe before it
  type Run = { label: string; hit: boolean; score: number; waves: number[]; unlock: number; charges: number; seconds: number; bad: string[] };
  const play = (seed: number, label: string, dtAt: (i: number) => number, seconds = 150): Run => {
    const s = DR.newDodge(seed);
    const seen = new Map<number, DR.Throw>();
    const run: Run = { label, hit: false, score: 0, waves: [], unlock: -1, charges: 0, seconds: 0, bad: [] };
    for (let i = 0; s.time < seconds && s.phase !== 'out'; i++)
      for (const e of DR.stepDodge(s, { want: DR.perfectWant(s), cover: false }, dtAt(i))) {
        if (e.type === 'warn') seen.set(e.throw.id, e.throw);
        if (e.type === 'hit') run.hit = true;
        if (e.type === 'wave') run.waves.push(e.wave);
        if (e.type === 'unlock') {
          run.unlock = s.score;
          run.charges = s.cover.charges;
        }
      }
    run.score = s.score;
    run.seconds = s.time;
    // the record: landings grouped, each with a way out, far enough apart, shown long enough before
    const groups = new Map<number, DR.Throw[]>();
    for (const t of seen.values()) groups.set(t.impact, [...(groups.get(t.impact) ?? []), t]);
    const at = [...groups.keys()].sort((a, b) => a - b);
    for (let g = 0; g < at.length; g++) {
      const ts = groups.get(at[g])!;
      if (!DR.safePoses(ts).length) run.bad.push(`no way out at ${at[g].toFixed(2)}`);
      if (g > 0 && at[g] - at[g - 1] < DR.MOVE.across + DR.DODGE.margin) run.bad.push(`landings ${(at[g] - at[g - 1]).toFixed(2)} s apart at ${at[g].toFixed(2)}`);
      for (const t of ts) if (t.impact - t.warn < DR.DODGE.react + DR.MOVE.across) run.bad.push(`shown ${(t.impact - t.warn).toFixed(2)} s ahead`);
      if (new Set(ts.map((t) => t.lecturer)).size !== ts.length) run.bad.push('one lecturer, two throws at once');
    }
    return run;
  };
  const runs: Run[] = [];
  for (let k = 0; k < 6; k++) {
    const seed = 1000 + k * 7717;
    runs.push(play(seed, `seed ${seed} 30 fps`, () => 1 / 30));
    runs.push(play(seed, `seed ${seed} 60 fps`, () => 1 / 60));
    runs.push(play(seed, `seed ${seed} uneven`, (i) => [1 / 24, 1 / 90, 1 / 45, 1 / 60, 1 / 30][i % 5]));
  }
  const lost = runs.filter((r) => r.hit || r.bad.length);
  check('Last Bench Dodge is always solvable: a perfect bot plays 18 generated runs (6 seeds at 30 fps, 60 fps and an uneven clock, 150 s each) and is never hit, without the notebook',
    lost.length === 0, lost.length ? `${lost[0].label}: ${lost[0].hit ? `hit at ${lost[0].seconds.toFixed(1)} s, score ${lost[0].score}` : ''} ${lost[0].bad.slice(0, 3).join('; ')}` : `scores ${Math.min(...runs.map((r) => r.score))}-${Math.max(...runs.map((r) => r.score))}`);
  check('the waves go one, two, three lecturers (at 10 and 25), and the Notebook Cover unlocks at 15 with 2 charges, in every run',
    runs.every((r) => r.waves.join() === '1,2' && r.unlock >= DR.COVER.unlockAt && r.unlock <= DR.COVER.unlockAt + 2 && r.charges === DR.COVER.charges) && DR.WAVES.map((w) => w.lecturers).join() === '1,2,3',
    runs.map((r) => `${r.waves.join('>')}/${r.unlock}`).slice(0, 3).join(' '));
  // the game is not free: sitting still is caught within the first few landings, on every seed
  const lazy = [3, 17, 99, 2024].map((seed) => {
    const s = DR.newDodge(seed);
    while (s.phase !== 'out' && s.time < 60) DR.stepDodge(s, { want: 'up', cover: false }, 1 / 30);
    return s.score;
  });
  check('sitting still loses: a player who never moves is hit within the first six throws', lazy.every((n) => n < 6), `scores ${lazy.join(', ')}`);

  // the Notebook Cover: blocks what lands while it is up, two charges, then nothing; it only works once unlocked
  const s = DR.newDodge(5150);
  while (s.score < DR.COVER.unlockAt && s.phase !== 'out') DR.stepDodge(s, { want: DR.perfectWant(s), cover: false }, 1 / 60);
  const locked = DR.newDodge(1);
  DR.stepDodge(locked, { want: 'up', cover: true }, 1 / 60);
  let presses = 0;
  let blocks = 0;
  while (s.phase !== 'out' && s.time < 400) {
    // sit up, and raise the notebook just before anything that would catch you
    const soon = s.throws.find((t) => t.state === 'coming' && t.impact - s.time < 0.2 && DR.hitPoses(t.kind, t.lane).includes(s.body.to));
    const ev = DR.stepDodge(s, { want: 'up', cover: !!soon }, 1 / 60);
    presses += ev.filter((e) => e.type === 'cover').length;
    blocks += ev.filter((e) => e.type === 'block').length;
  }
  check('the Notebook Cover blocks what lands while it is up: two charges a run, then the next throw lands; it never rises before it unlocks',
    presses === DR.COVER.charges && blocks >= 2 && s.phase === 'out' && locked.cover.until < 0 && locked.cover.charges === 0, `${presses} raised, ${blocks} blocked, then out at ${s.score}`);

  // every flight stays inside the room, from the hand over the podium to the bench
  const p: [number, number, number] = [0, 0, 0];
  const outside: string[] = [];
  for (const [kind, lane] of kinds)
    for (const from of [CL.LECTURER_WALK.x0, 0, CL.LECTURER_WALK.x1])
      for (let u = 0; u <= 1.0001; u += 0.05) {
        DR.throwAt({ kind, lane, from }, u, p);
        if (!CL.inRoom(p, 0.1)) outside.push(`${kind} ${lane} from ${from} at ${u.toFixed(2)}`);
      }
  check('every throw\'s flight stays inside the room (under the ceiling, between the walls)', outside.length === 0, outside[0]);
}

check('nothing logged an error', errors.length === 0, errors[0]);

// ================================================================ The Digital Board: Concept of the Day (core/data/concepts.ts)
console.log('\n== The Digital Board ==');
{
  const file = conceptFile as unknown as ConceptFile;
  const bad: string[] = [];
  const ids = new Set<string>();
  for (const id of CONCEPT_DEPTS) {
    const dept = file.departments.find((d) => d.id === id);
    if (!dept) { bad.push(`${id}: missing`); continue; }
    if (dept.concepts.length < 5) bad.push(`${id}: ${dept.concepts.length} concepts`);
    if (!dept.name.general.trim() || !dept.name.local.trim()) bad.push(`${id}: its name needs two voices`);
    for (const c of dept.concepts) {
      if (ids.has(c.id)) bad.push(`${c.id}: twice`);
      ids.add(c.id);
      if (!c.subject.trim()) bad.push(`${c.id}: no subject`);
      for (const k of ['title', 'gist', 'example'] as const) if (!c[k].general.trim() || !c[k].local.trim()) bad.push(`${c.id}: ${k} needs two voices`);
      for (const v of ['general', 'local'] as const) {
        if (c.title[v].length > 60) bad.push(`${c.id}: the ${v} title is ${c.title[v].length} long`);
        if (c.gist[v].length > 230) bad.push(`${c.id}: the ${v} gist is ${c.gist[v].length} long`);
        if (c.example[v].length > 140) bad.push(`${c.id}: the ${v} example is ${c.example[v].length} long`);
      }
    }
  }
  if (file.departments.some((d) => !(CONCEPT_DEPTS as readonly string[]).includes(d.id))) bad.push('a department the pills do not show');
  if (CONCEPT_DEPTS.join() !== DEPT_OPTIONS.map((d) => d.dept).filter((d) => d !== 'Visitor').join()) bad.push('not the landing screen\'s departments');
  check('the Digital Board has the landing screen\'s departments (CSE, IT, AI&DS, ECE, EEE, MECH), five concepts or more each, in both voices, short enough for the card',
    bad.length === 0, bad.slice(0, 4).join('; ') || `${ids.size} concepts`);

  // the board turns over every day (at the press hour), every department on its own step, the same for everyone on a day
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 11, 14 + i)).toISOString().slice(0, 10) as PressDay);
  const boards = days.map((d) => selectBoard(file, d));
  const whole = boards.every((b) => CONCEPT_DEPTS.every((d) => b[d]?.dept === d && !!b[d].concept));
  const turns = boards.slice(1).every((b, i) => CONCEPT_DEPTS.every((d) => b[d].concept.id !== boards[i][d].concept.id));
  const same = JSON.stringify(selectBoard(file, days[3])) === JSON.stringify(boards[3]);
  const seen = CONCEPT_DEPTS.every((d) => new Set(boards.slice(0, 5).map((b) => b[d].concept.id)).size === 5);
  const whose = conceptDept('Visitor') === 'CSE' && conceptDept(undefined) === 'CSE' && conceptDept('ECE') === 'ECE' && conceptDept('AI&DS') === 'AI&DS';
  check('the board turns over daily (a new concept for every department each day, all five in five days, the same for everyone on a day) and opens on the player\'s department (a Visitor\'s on CSE)',
    whole && turns && same && seen && whose, `${days[0]}: ${CONCEPT_DEPTS.map((d) => boards[0][d].concept.id).join(', ')}`);

  // the screen in the room repaints from the same concept (the canvas is a stand-in here: it must simply not throw)
  let painted = true;
  try {
    getClassroomTexture(false);
    const c = boards[0].ECE.concept;
    setClassScreen({ depts: CONCEPT_DEPTS, dept: 'ECE', subject: c.subject, title: c.title.local, gist: c.gist.local });
    setClassScreen({ depts: ['TODAY', ...CONCEPT_DEPTS], dept: 'TODAY', subject: 'DSA', title: 'Hash maps', gist: c.gist.general, code: 'index = hash(key) % size', tip: { label: 'Exam tip', text: 'Average O(1), worst O(n).' }, fresh: 'NEW' });
    setClassScreen(null);
  } catch (e) {
    painted = false;
    console.log(e);
  }
  check('the Digital Board\'s screen repaints its pills and the concept in the room\'s atlas (no new texture, no new call)', painted);
}

// ================================================================ The gameplay films
console.log('\n== The gameplay films ==');
{
  // each cut's shots run end to end (no frame between two shots goes black); every cue is one the app registers (cine.ts `rain`,
  // mate.ts's), every key a real key, a friend cued only where one is staged
  const shotFaults = (shots: FilmShot[], length: number) => {
    const faults: string[] = [];
    shots.forEach((s, i) => {
      const prev = shots[i - 1];
      if (prev && Math.abs(prev.at + prev.len - s.at) > 1e-6) faults.push(`${s.id} does not start where ${prev.id} ends`);
      if (!(s.len > 0.9)) faults.push(`${s.id} is too short`);
      for (const c of s.cues ?? []) if (!['rain', 'mate-in', 'mate-wave', 'mate-shake', 'mate-selfie', 'mate-race'].includes(c.name)) faults.push(`${s.id}: no cue ${c.name}`);
      if ((s.cues ?? []).some((c) => c.name.startsWith('mate-')) && !s.q.includes('mate=')) faults.push(`${s.id} cues a friend it has not staged`);
      for (const k of s.keys ?? []) if (!/^(Key[A-Z]|ShiftLeft|Space|Digit\d)$/.test(k.code)) faults.push(`${s.id}: key ${k.code}`);
    });
    if (new Set(shots.map((x) => x.id)).size !== shots.length) faults.push('two shots share an id');
    const last = shots[shots.length - 1];
    if (shots[0].at !== 0 || Math.abs(last.at + last.len - length) > 1e-6) faults.push('the shots do not fill the film');
    for (let n = 0; n < Math.round(length * FILM_FPS); n++) if (!filmAt(n / FILM_FPS, shots, length)) faults.push(`frame ${n} has no shot`);
    if (shots.filter((s) => s.outro !== undefined).length !== 1) faults.push('no single end card');
    return faults;
  };
  const day = shotFaults(FILM, FILM_LENGTH);
  const app = readFileSync('src/App.tsx', 'utf8');
  const wired = app.includes('stageMate(') && app.includes("cineStage.cues.rain") && readFileSync('src/main.tsx', 'utf8').includes("'film'");
  check('the day film runs its shots end to end in 30-45 s, every cue and key one the game answers, the friend staged only with solo',
    day.length === 0 && FILM_LENGTH >= 30 && FILM_LENGTH <= 45 && wired && CUTS.day.shots === FILM,
    day.join('; ') || `${FILM.length} shots, ${FILM_LENGTH.toFixed(1)} s`);

  // the architecture cut: 58-62 s, every cut on one of the song's downbeats, the song's pieces on downbeats too (a straight cut from a
  // bar of the same parity, so the bass's two-bar line never jumps), the song kept out of the site (no copy in public/, never fetched by the game)
  const sa = CUTS.sa;
  const saFaults = shotFaults(sa.shots, sa.length);
  const onBar = (t: number) => Math.abs((t - SA_ONE) / SA_BAR - Math.round((t - SA_ONE) / SA_BAR)) < 1e-6;
  for (const s of sa.shots.slice(1)) if (!onBar(s.at)) saFaults.push(`${s.id} is not cut on a bar`);
  const music = sa.music;
  if (music.kind !== 'song' || music.file !== SA_EDIT.file) saFaults.push('the cut is not edited to its song');
  SA_EDIT.pieces.forEach((p, i) => {
    if (i && !(onBar(p.at) && onBar(p.from))) saFaults.push(`song piece ${i} is off the bars`);
    // (straight on from the piece before it; after the tape stop's silence the song may come back anywhere)
    const straight = i && i - 1 !== SA_EDIT.tapeStop;
    if (straight && Math.round((p.at - SA_ONE) / SA_BAR) % 2 !== Math.round((p.from - SA_ONE) / SA_BAR) % 2) saFaults.push(`song piece ${i} jumps half a phrase`);
  });
  if (!sa.shots.some((s) => s.knock) || !SA_EDIT.pieces[SA_EDIT.tapeStop + 1]) saFaults.push('no knockout for the tape stop');
  const inPublic = existsSync('public') && readdirSync('public', { recursive: true }).some((f) => /\.mp3$/i.test(String(f)) && String(f).includes(SA_EDIT.file.replace(/\.mp3$/i, '')));
  if (inPublic) saFaults.push('the song is in public/');
  check('the architecture film runs 58-62 s cut on its song\'s bars, the song edited on downbeats and kept out of the site',
    saFaults.length === 0 && sa.length >= 58 && sa.length <= 62,
    saFaults.join('; ') || `${sa.shots.length} shots, ${sa.length.toFixed(1)} s, ${SA_EDIT.pieces.length} pieces of the song`);
}

// a clean console for crawlers (Google Search Console's page test): no deprecated three.js Clock, no deprecated BVH option, no third-party
// font, no read-back of the 3D canvas outside the selfie shutter
{
  // R3F's store clock: the build swaps fiber's `new THREE.Clock()` for a Timer-backed one (scripts/timerClock.mjs, a Vite plugin)
  const fiberDir = 'node_modules/@react-three/fiber/dist';
  const swapped = readdirSync(fiberDir).filter((f) => isFiberDist(`${fiberDir}/${f}`)).map((f) => swapFiberClock(readFileSync(`${fiberDir}/${f}`, 'utf8')));
  const viteWired = /plugins:\s*\[timerClock\(\)/.test(readFileSync('vite.config.ts', 'utf8'));
  const TimerClock = new Function('THREE', `return ${TIMER_CLOCK};`)(THREE) as new () => { getDelta(): number; getElapsedTime(): number; stop(): void; elapsedTime: number; running: boolean };
  const realNow = performance.now.bind(performance);
  let now = 1000;
  Object.defineProperty(performance, 'now', { value: () => now, configurable: true });
  const clock = new TimerClock();
  const first = clock.getDelta();
  now += 16;
  const d1 = clock.getDelta();
  now += 34;
  const d2 = clock.getDelta();
  now += 10;
  clock.stop();
  now += 500;
  const afterStop = clock.getDelta();
  Object.defineProperty(performance, 'now', { value: realNow, configurable: true });
  const likeClock = first === 0 && Math.abs(d1 - 0.016) < 1e-9 && Math.abs(d2 - 0.034) < 1e-9 && Math.abs(clock.elapsedTime - 0.06) < 1e-9 && !clock.running && afterStop === 0;
  check('R3F\'s clock runs on THREE.Timer (fiber\'s Clock swapped in the build and dev, timed exactly as Clock was)',
    viteWired && swapped.some((s) => s !== null && s.includes('THREE.Timer')) && swapped.every((s) => s === null || !s.includes('THREE.Clock')) && likeClock,
    `${swapped.filter((s) => s !== null).length} fiber file(s) swapped, deltas ${first}/${d1.toFixed(3)}/${d2.toFixed(3)}, elapsed ${clock.elapsedTime.toFixed(3)}`);

  // every StaticCollider builds its BVH with targetLeafSize (bvhecctrl's own default still says maxLeafTris, which its three-mesh-bvh warns about)
  const srcFiles = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => ({ f, code: readFileSync(`src/${f}`, 'utf8') }));
  const colliders = srcFiles.flatMap(({ f, code }) => [...code.matchAll(/<(StaticCollider|KinematicCollider|InstancedStaticCollider)\b[^>]*>/g)].map((m) => ({ f, tag: m[0] })));
  const bare = colliders.filter((c) => !c.tag.includes('BVHOptions={BVH_OPTIONS}'));
  const bvhLib = readFileSync('node_modules/bvhecctrl/node_modules/three-mesh-bvh/src/core/build/buildTree.js', 'utf8');
  check('every collider builds its BVH with targetLeafSize, never the deprecated maxLeafTris',
    colliders.length >= 5 && bare.length === 0 && !('maxLeafTris' in BVH_OPTIONS) && BVH_OPTIONS.targetLeafSize === 10 && bvhLib.includes('targetLeafSize'),
    bare.map((c) => c.f).join(', ') || `${colliders.length} colliders`);

  // fonts: self-hosted woff2, nothing from fonts.googleapis.com / fonts.gstatic.com
  const html = readFileSync('index.html', 'utf8');
  const css = readFileSync('src/index.css', 'utf8');
  const fontUrls = [...html.matchAll(/url\((\/fonts\/[^)]+\.woff2)\)/g)].map((m) => m[1]);
  const fontFaults = [
    ...(/fonts\.(googleapis|gstatic)\.com/.test(html + css) ? ['a Google Fonts link'] : []),
    ...fontUrls.filter((u) => !existsSync(`public${u}`) || readFileSync(`public${u}`).subarray(0, 4).toString('latin1') !== 'wOF2').map((u) => `${u} missing or not woff2`),
    ...(['DM Sans', 'Bricolage Grotesque'].every((f) => html.includes(`font-family: '${f}'; font-style: normal`)) ? [] : ['a family without a face']),
  ];
  check('fonts are self-hosted woff2 (DM Sans, Bricolage Grotesque), no third-party font request', fontFaults.length === 0 && fontUrls.length >= 4,
    fontFaults.join('; ') || `${fontUrls.length} faces`);

  // the 3D canvas is read back only by the selfie shutter (captureFrame), never per frame, and never with preserveDrawingBuffer
  const readers = srcFiles.filter(({ code }) => /readPixels|readRenderTargetPixels|preserveDrawingBuffer\s*[:=]\s*true/.test(code)).map(({ f }) => f);
  check('no readPixels or preserveDrawingBuffer in the game (the selfie shutter copies one frame with drawImage)', readers.length === 0, readers.join(', '));
}

// ---- Campus realism pass (overnight Phase 2): the numbered trees, the Rock Beach bus, the slanted rotunda, the far surroundings
console.log('\n== Realism pass: walk, bus, rotunda, surroundings ==');
{
  const plan = buildFoliagePlan(context);
  const missing = NUMBERED_TREES.filter((t) => !plan.near.some((p) => Math.hypot(p.x - t.x, p.z - t.z) < 0.01 && p.s === 1 && p.rot === 0));
  const crowded = NUMBERED_TREES.filter((t) => [...plan.near, ...plan.palms].some((p) => Math.hypot(p.x - t.x, p.z - t.z) > 0.01 && Math.hypot(p.x - t.x, p.z - t.z) < 2.2));
  check('the five numbered shade trees (241-245) stand on the Black Steps walk at their own size, nobody crowding them',
    missing.length === 0 && crowded.length === 0 && NUMBERED_TREES.map((t) => t.n).join() === '241,242,243,244,245',
    `${missing.map((t) => t.n).join(', ') || 'all'} planted, ${crowded.length} crowded`);
  const signs = ['ROCK BEACH', 'COMING SOON', 'SPEED', 'LIMIT', '10', 'KMPH', ...NUMBERED_TREES.map((t) => String(t.n))];
  const glyphs = new Set(strokeGlyphs());
  const unknown = [...new Set(signs.join('').split(''))].filter((c) => !glyphs.has(c));
  check('every painted sign letter has a stroke in the font', unknown.length === 0, unknown.join(' '));
  const B = ROCK_BEACH_BUS;
  const roadsNear = roads.filter((r) => r.pts.some(([x, z]) => Math.hypot(x - B.x, z - B.z) < 30));
  const busOnRoad = [-B.length / 2, 0, B.length / 2].some((u) => {
    const [x, z] = [B.x + u * Math.cos(B.rotY), B.z - u * Math.sin(B.rotY)];
    return roadsNear.some((r) => r.pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < r.half + B.width / 2 - 0.05));
  });
  const spotFree = !blocking.some((s) => distToSolid(BEACH_SPOT.x, BEACH_SPOT.z, s) < 0.35) && inWalkable(BEACH_SPOT.x, BEACH_SPOT.z);
  check('the Rock Beach bus parks off the asphalt, its card shows on open ground in front of its nose, and its vote is in VOTE_CARDS',
    !busOnRoad && spotFree && VOTE_CARDS.includes(ROCK_BEACH_CARD) && TEASE_CARDS.includes(ROCK_BEACH_CARD) && SPOTS.every((sp) => Math.hypot(sp.x - BEACH_SPOT.x, sp.z - BEACH_SPOT.z) > sp.reach + BEACH_SPOT.reach),
    `bus at (${B.x}, ${B.z}), card at (${BEACH_SPOT.x}, ${BEACH_SPOT.z})`);
  check('the distant surroundings (fields, treeline, the far hall, pond and block) all lie outside the walkable map, with no collider',
    surroundingsOutside() && surroundingsPoints().length > 20, `${surroundingsPoints().length} points checked`);
}

// ================================================================ The measured main block (docs/main-block-spec)
console.log('\n== The measured main block ==');
{
  type J2 = readonly [number, number];
  // the survey as it was measured, and as it is built: with what was set by eye laid over it (mainBlockOverrides.ts)
  const RAW = JSON.parse(readFileSync('docs/main-block-spec/main_block_layout.json', 'utf8')) as typeof BLOCK.LAYOUT;
  const J = BLOCK.LAYOUT;
  const { SITE } = BLOCK;
  const [sc, ss] = [Math.cos(SITE.turn), Math.sin(SITE.turn)];
  /** Campus units back to the plan's metres */
  const metres = (x: number, z: number): [number, number] => {
    const [px, pz] = [(x - SITE.x) / SITE.scale, (z - SITE.z) / SITE.scale];
    return [sc * px + ss * pz, -ss * px + sc * pz];
  };
  // Every triangle of the block as it is built, back in the plan's metres: what is counted below is what is drawn
  interface Tri { pts: Array<[number, number, number]>; n: [number, number, number]; c: [number, number, number]; y0: number; y1: number; wide: number; hue: string; surf: number }
  const near = campus.mainBlock.near;
  const [P, C, SF, I] = [near.attributes.position, near.attributes.color, near.attributes.surf, near.index!];
  const HUES: Record<string, THREE.Color> = { ...Object.fromEntries((['yellow', 'maroon', 'grey', 'white'] as const).map((k) => [k, new THREE.Color(BLOCK_PAINT[k])])), gate: new THREE.Color(GATE_RED) };
  const SLOT_INK = new THREE.Color('#2e2917');
  const hueOf = (v: number): string => {
    const [r, g, b] = [C.getX(v), C.getY(v), C.getZ(v)];
    if (Math.abs(r - SLOT_INK.r) + Math.abs(g - SLOT_INK.g) + Math.abs(b - SLOT_INK.b) < 0.004) return 'slot';
    for (const [k, h] of Object.entries(HUES)) {
      const m = Math.max(r / h.r, g / h.g, b / h.b);
      if (m > 0.6 && m < 1.02 && Math.abs(r / h.r - m) + Math.abs(g / h.g - m) + Math.abs(b / h.b - m) < 0.05) return k;
    }
    return '';
  };
  const tris: Tri[] = [];
  for (let i = 0; i < I.count; i += 3) {
    const v = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
    const pts = v.map((k): [number, number, number] => { const [x, z] = metres(P.getX(k), P.getZ(k)); return [x, P.getY(k) / SITE.scale, z]; });
    const [a, b, c] = pts;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: [number, number, number] = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(...n) || 1;
    const ys = pts.map((p) => p[1]);
    const wide = Math.max(...pts.flatMap((p) => pts.map((q) => Math.hypot(p[0] - q[0], p[2] - q[2]))));
    tris.push({ pts, n: [n[0] / l, n[1] / l, n[2] / l], c: [(a[0] + b[0] + c[0]) / 3, (ys[0] + ys[1] + ys[2]) / 3, (a[2] + b[2] + c[2]) / 3], y0: Math.min(...ys), y1: Math.max(...ys), wide, hue: hueOf(v[0]), surf: SF.getX(v[0]) });
  }
  /** Runs of a sorted list of numbers further apart than `gap` */
  const runs = (list: number[], gap: number) => { const s = [...list].sort((p, q) => p - q); return s.filter((x, i) => i === 0 || x - s[i - 1] > gap).length; };
  /** How far along a wall a point lies, how far out of it, and whether a triangle faces the same way */
  const onWall = (w: { a: J2; e: J2 }) => {
    const l = Math.hypot(w.e[0] - w.a[0], w.e[1] - w.a[1]);
    const d = [(w.e[0] - w.a[0]) / l, (w.e[1] - w.a[1]) / l];
    const o = [-d[1], d[0]];
    return { l, s: (x: number, z: number) => (x - w.a[0]) * d[0] + (z - w.a[1]) * d[1], out: (x: number, z: number) => (x - w.a[0]) * o[0] + (z - w.a[1]) * o[1], faces: (n: readonly number[]) => n[0] * o[0] + n[2] * o[1] > 0.94 };
  };
  const front = (w: { a: J2; e: J2 }, t: Tri, slack = 0.5) => { const f = onWall(w); const s = f.s(t.c[0], t.c[2]); return f.faces(t.n) && s > -slack && s < f.l + slack && Math.abs(f.out(t.c[0], t.c[2])) < 1.5; };

  // ---- Counts, off the triangles themselves
  const tall = tris.filter((t) => t.hue === 'yellow' && t.y1 - t.y0 > 15 && Math.abs(t.n[1]) < 0.1 && t.wide > 0.9);
  const stations: J2[] = [...BLOCK.YELLOW_S.map((s) => BLOCK.curveAt(s)), BLOCK.Y8];
  const onC = stations.map((p) => tall.filter((t) => Math.hypot(t.c[0] - p[0], t.c[2] - p[1]) < 1.3).length);
  const strayC = tall.filter((t) => t.c[2] < -14 && !stations.some((p) => Math.hypot(t.c[0] - p[0], t.c[2] - p[1]) < 1.3)).length;
  const bay = (i: number) => { const [p, q] = [BLOCK.curveAt(BLOCK.YELLOW_S[i]), BLOCK.curveAt(BLOCK.YELLOW_S[i + 1])]; return tris.filter((t) => t.surf === SURF.WINDOW && front({ a: p, e: q }, t, -0.7)); };
  const rows = [0, 1, 2, 3, 4, 5].map((i) => runs(bay(i).filter((t) => t.y1 - t.y0 > 1).map((t) => t.y0), 1.5));
  check('C has 8 yellow pilasters (Y1 to Y7 on the curve, Y8 past the fold) and 5 rows of windows in every bay between them',
    stations.length === 8 && onC.every((n) => n > 0) && strayC === 0 && rows.every((n) => n === 5) && J.levels.wingFloors === 5, `${onC.filter((n) => n > 0).length} pilasters, ${rows.join('/')} rows`);
  const alongEnd = tall.filter((t) => front(BLOCK.A_WALLS.end, t)).map((t) => onWall(BLOCK.A_WALLS.end).s(t.c[0], t.c[2]));
  // round the corner only the first one's edge shows, half a metre of it
  const alongOuter = tris.filter((t) => t.hue === 'yellow' && t.y1 - t.y0 > 15 && Math.abs(t.n[1]) < 0.1 && t.wide > 0.4 && front(BLOCK.A_WALLS.outer, t)).map((t) => onWall(BLOCK.A_WALLS.outer).s(t.c[0], t.c[2]));
  check('A\'s end face has 3 yellow pilasters and its courtyard wall 3 more, the first of them round the corner', runs(alongEnd, 1.2) === 3 && runs(alongOuter, 1.2) === 3, `${runs(alongEnd, 1.2)} and ${runs(alongOuter, 1.2)}`);
  const slots = tris.filter((t) => t.hue === 'slot');
  const slotC = BLOCK.YELLOW_S.map((s) => { const p = BLOCK.curveAt(s); return runs(slots.filter((t) => Math.hypot(t.c[0] - p[0], t.c[2] - p[1]) < 1.3).map((t) => t.y0), 1.5); });
  const slotA = slots.filter((t) => t.c[2] > 14);
  const want = BLOCK.YELLOW_S.map((_, i) => (J.facades.C_curved_east.slotWindowsOn.includes(`Y${i + 1}`) ? 5 : 0));
  check('slot windows only in Y2, Y4 and Y6, one to a floor, and a single one on A: the top floor of the yellow after the grey pier',
    slotC.join() === want.join() && want.join() === '0,5,0,5,0,5,0' && slotA.length === 2 && slotA.every((t) => t.y0 > BLOCK.floorY(4)) && slots.length === 2 * 15 + 2, slotC.join('/'));
  // the tower: the glass of the flat facet to C (levels 1 to 5), the lobby's under it, the lantern's over it
  const facet = { a: BLOCK.fromTower(BLOCK.TOWER_FRONT.right[0]), e: BLOCK.fromTower(BLOCK.TOWER_FRONT.right[1]) };
  const curtain = tris.filter((t) => t.surf === SURF.CURTAIN);
  const facetRows = runs(curtain.filter((t) => front(facet, t) && t.y1 < J.tower.glassRangesY.L6[0]).map((t) => t.y0), 1.5);
  const lantern = curtain.some((t) => Math.hypot(t.c[0], t.c[2]) < 5 && t.y0 > J.tower.glassRangesY.L5[1]);
  const ground = tris.some((t) => t.surf === SURF.INDOOR);
  const folds = [J.tower.glassRangesY.L2, J.tower.glassRangesY.L3, J.tower.glassRangesY.L4, J.tower.glassRangesY.L5].map(([y0, y1]) => curtain.some((t) => {
    const [x, z] = BLOCK.toTower([t.c[0], t.c[2]]);
    return t.y0 > y0 - 0.1 && t.y1 < y1 + 0.1 && Math.abs(x) < 2.5 && z > 3.4 && z < 4.6;
  }));
  check('the tower has 7 levels: the lobby, five storeys of glass with the bay folded into a V only on 3 to 5, and the lantern under the disc',
    facetRows === 5 && lantern && ground && J.tower.levels.length === 7 && folds.join() === 'false,true,true,true', `${facetRows + Number(lantern) + Number(ground)} levels`);
  // C's front is an arc of 95 m that bows into the building; the stack leans out over it
  const [p, m, q] = [0, 18.75, 37.5].map((s) => BLOCK.curveAt(s));
  const chord = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const sag = Math.hypot(m[0] - mid[0], m[1] - mid[1]);
  const radius = (chord * chord) / 8 / sag + sag / 2;
  const inwards = pointInPolygon(mid[0] + (m[0] - mid[0]) * 3, mid[1] + (m[1] - mid[1]) * 3, [...BLOCK.OUTLINE]);
  const stackWall = { a: BLOCK.curveAt(BLOCK.STACK_S - 1.7), e: BLOCK.curveAt(BLOCK.STACK_S + 1.7) };
  const st = onWall(stackWall);
  const reachAt = (y: number) => Math.max(...tris.filter((t) => t.hue === 'maroon').flatMap((t) => t.pts).filter(([x, py, z]) => Math.abs(py - y) < 0.05 && st.s(x, z) > -0.1 && st.s(x, z) < st.l + 0.1).map(([x, , z]) => st.out(x, z)));
  const [foot, head] = [reachAt(J.maroonStack.bottomY), reachAt(J.maroonStack.topY)];
  check('C\'s yellow wall is an arc of 95 m that bows into the building, and the maroon stack leans out a metre further at the top than at the foot, 3.5 m to 4.5 m as tuned against the photo',
    Math.abs(radius - 95) < 0.5 && inwards && Math.abs(foot - J.maroonStack.projectionAtBottom) < 0.1 && Math.abs(head - J.maroonStack.projectionAtTop) < 0.1, `radius ${radius.toFixed(1)} m, stack ${foot.toFixed(2)} to ${head.toFixed(2)} m`);
  // the solar rows
  const panels = tris.filter((t) => t.surf === SURF.SOLAR);
  const skew = panels.map((t) => {
    const [a, b] = t.pts.flatMap((u, i) => t.pts.slice(i + 1).map((w) => [u, w] as const)).filter(([u, w]) => Math.abs(u[1] - w[1]) < 0.01).sort((u, w) => Math.hypot(w[0][0] - w[1][0], w[0][2] - w[1][2]) - Math.hypot(u[0][0] - u[1][0], u[0][2] - u[1][2]))[0];
    const bearing = (Math.atan2(b[0] - a[0], -(b[2] - a[2])) / Math.PI) * 180;
    return Math.abs(((bearing - J.solar.rowBearing + 270) % 180) - 90);
  });
  const wingOf = (x: number, z: number) => (['A', 'B', 'C'] as const).filter((id) => { const b = (J.wings[id].bearing / 180) * Math.PI; const u = x * Math.sin(b) - z * Math.cos(b); const v = x * Math.cos(b) + z * Math.sin(b); return u > 8 && u < 72 && Math.abs(v) < 28; });
  const wingsWithSun = new Set(panels.flatMap((t) => wingOf(t.c[0], t.c[2])));
  check('every solar row on all three wings lies along bearing 100, whatever its wing\'s angle', panels.length > 60 && Math.max(...skew) < 0.5 && wingsWithSun.size === 3, `${panels.length / 2} rows, at most ${Math.max(...skew).toFixed(2)} degrees off`);

  // ---- One source, one transform, nothing invented
  const files = readdirSync('src/core/world/build/mainBlock').map((f) => [f, readFileSync(`src/core/world/build/mainBlock/${f}`, 'utf8')] as const);
  const retyped = files.filter(([f]) => f !== 'mainBlockOverrides.ts').flatMap(([f, src]) => src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).flatMap((l) => [21.3, 20.25, 27.5, 24.5, 23.9, 26.3, 25.6, 3.93].filter((n) => new RegExp(`(?<![\\d.-])${String(n).replace('.', '\\.')}(?!\\d)`).test(l.replace(/\/\/.*$/, ''))).map((n) => `${n} in ${f}`)));
  const heights = near.boundingBox ?? (near.computeBoundingBox(), near.boundingBox!);
  const T = SITE.scale;
  const importers = files.filter(([, src]) => /from '[./]+docs\/main-block-spec\/main_block_layout\.json'/.test(src)).map(([f]) => f);
  check('the measurements come from main_block_layout.json by way of mainBlockOverrides.ts: imported there and nowhere else, no height typed again, one parent transform for the whole block',
    importers.join() === 'mainBlockOverrides.ts' && retyped.length === 0 && files.filter(([, s]) => /SITE\.scale|new THREE\.Vector3\(s, s, s\)/.test(s)).length <= 3 && Math.abs(heights.max.y - J.levels.towerDiscTopY * T) < 0.02,
    retyped.join(', ') || `${T} units to the metre, disc top ${heights.max.y.toFixed(2)}`);
  const said = String(J.lobby.frame.toWorld);
  const [r0, i0] = [2, 3];
  const [lx, lz] = BLOCK.lobby([r0, i0]);
  const nums = (said.match(/-?\s*\d+\.\d+/g) ?? []).map((s) => Number(s.replace(/\s/g, '')));
  const framed = nums.length >= 6 && Math.abs(lx - (nums[0] + nums[1] * r0 + nums[2] * i0)) < 1e-6 && Math.abs(lz - (nums[3] + nums[4] * r0 + nums[5] * i0)) < 1e-6;
  const colourOnPlain = tall.filter((t) => BLOCK.PLAIN_WALLS.some((w) => w.wing === 'B' && front(w, t, -1.5))).length;
  check('the walls nobody has photographed stay neutral: B is plain white modules marked "TODO: verify B facade"', /TODO: verify B facade/.test(files.find(([f]) => f === 'facade.ts')![1]) && colourOnPlain === 0 && framed, framed ? '' : `lobby frame: ${said}`);

  // ---- What was set by eye: every line says what the survey had, and the survey file itself is as it came
  const dig = (o: unknown, keys: readonly string[]): unknown => keys.reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], o);
  const kindOf = (v: unknown): string => (Array.isArray(v) ? 'list' : typeof v);
  const tuned = Object.entries(TUNED);
  const badLines = tuned.filter(([path, [survey, now]]) => {
    const keys = path.split('.');
    return JSON.stringify(dig(RAW, keys)) !== JSON.stringify(survey) || JSON.stringify(survey) === JSON.stringify(now) || kindOf(survey) !== kindOf(now) || JSON.stringify(dig(J, keys)) !== JSON.stringify(now) || /matchCamera|^frame|bearing/i.test(path);
  }).map(([path]) => path);
  const undone = JSON.parse(JSON.stringify(J)) as Record<string, unknown>;
  for (const [path, [survey]] of tuned) { const keys = path.split('.'); (dig(undone, keys.slice(0, -1)) as Record<string, unknown>)[keys[keys.length - 1]] = survey; }
  check('every dimension set by eye is a line of mainBlockOverrides.ts that quotes the survey beside it; with those lines taken away the survey is back, untouched, its cameras never tuned',
    badLines.length === 0 && tuned.length > 20 && JSON.stringify(undone) === JSON.stringify(RAW), badLines.join(', ') || `${tuned.length} lines tuned`);
  // ---- The solids stand where the walls were moved to: a hand's width inside every wall of the block stops you, on the ground
  const soft = BLOCK.OUTLINE.map((a, i) => [a, BLOCK.OUTLINE[(i + 1) % BLOCK.OUTLINE.length]] as const).filter(([a, e]) => BLOCK.dist(a, e) > 0.6).filter(([a, e]) => {
    const mid = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2] as const;
    const n = [-(e[1] - a[1]) / BLOCK.dist(a, e), (e[0] - a[0]) / BLOCK.dist(a, e)];
    const inner = [0.15, -0.15].map((d): [number, number] => [mid[0] + n[0] * d, mid[1] + n[1] * d]).find(([x, z]) => pointInPolygon(x, z, [...BLOCK.OUTLINE]));
    if (!inner || Math.hypot(...mid) < 14) return false; // the hub: glass, doors and the lobby have checks of their own
    const [x, z] = BLOCK.toCampus(inner);
    if (Math.hypot(x - STACK_DOORWAY.at[0], z - STACK_DOORWAY.at[1]) < 1.2) return false; // the doorway under the maroon stack is open
    return !hitAt(x, z, 0.02);
  });
  const turret = BLOCK.TURRETS.find((t) => t.wing === 'A')!;
  const round = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2).map((a): [number, number] => [turret.p[0] + Math.cos(a) * turret.r * 0.9, turret.p[1] + Math.sin(a) * turret.r * 0.9]);
  const hollow = round.filter((q) => !hitAt(...BLOCK.toCampus(q), 0.02)).length;
  check('collision follows the tuned plan: every outer wall and A\'s slimmer stair turret stop you where they now stand', soft.length === 0 && hollow === 0,
    [...soft.map(([a]) => `wall from ${a.map((v) => v.toFixed(1)).join(', ')}`), hollow && `turret open on ${hollow} sides`].filter(Boolean).join('; ') || `${BLOCK.OUTLINE.length} corners, turret ${turret.r} m`);

  // ---- Walkable: up the porch steps, in at both doorways, all along under the canopy
  const at = (tp: J2) => BLOCK.toCampus(BLOCK.fromTower(tp as [number, number]));
  const reachable = ([x, z]: J2, r = 0.45) => walkable.find(([wx, wz]) => Math.hypot(wx - x, wz - z) < r);
  const door = BLOCK.toCampus(BLOCK.lobby([0, 0.75]));
  const under = [-6.5, -4, -1.5, 1.5, 4, 6.5].map((x) => at([x, 6.4]));
  const stackIn: J2 = [STACK_DOORWAY.at[0] - STACK_DOORWAY.out[0] * 0.5, STACK_DOORWAY.at[1] - STACK_DOORWAY.out[1] * 0.5];
  const steps = PORCH.map((s) => at([0, s.z + s.r - 0.35]));
  const climbed = steps.every((s, i) => { const w = reachable(s, 0.35); return w && Math.abs(w[2] - PORCH[i].y * T) < 0.17; });
  const doorAt = reachable(door);
  check('the porch steps, the glass doorway, the canopy zone and the doorway under the stack can all be walked',
    climbed && !!doorAt && Math.abs(doorAt[2] - J.levels.plinthY * T) < 0.08 && under.every((u) => !!reachable(u)) && !!reachable(stackIn),
    [climbed ? '' : 'steps', doorAt ? '' : 'doorway', under.every((u) => !!reachable(u)) ? '' : 'canopy', reachable(stackIn) ? '' : 'stack doorway'].filter(Boolean).join(', ') || `lobby floor at ${doorAt![2].toFixed(2)}`);
  // ---- The back gate, opposite the auditorium: up the brick path from the avenue, up its steps, to the doors under the red tower, and nothing grown in the way
  const [gx, gz] = BACK_GATE.door;
  const [px, pz] = BACK_GATE.foot;
  const [hallX, , hallZ] = AUDITORIUM_SPEC.position;
  const onPath = BACK_GATE.path.slice(0, -1).flatMap((a, i) => { const b = BACK_GATE.path[i + 1]; return [0, 0.25, 0.5, 0.75].map((t): J2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); });
  const shut = [...onPath, BACK_GATE.foot].filter((q) => !reachable(q));
  const step = Math.hypot(gx - px, gz - pz);
  const porch = [0.6, 1.2, 2].map((d): J2 => [gx + ((px - gx) * d) / step, gz + ((pz - gz) * d) / step]);
  const high = porch.every((q) => { const w = reachable(q); return w && Math.abs(w[2] - J.levels.plinthY * T) < 0.08; });
  const ring = BACK_GATE.outline.map(([x, z]) => metres(x, z));
  const [rx0, rx1] = [Math.min(...ring.map((q) => q[0])) - 0.1, Math.max(...ring.map((q) => q[0])) + 0.1];
  const [rz0, rz1] = [Math.min(...ring.map((q) => q[1])) - 0.1, Math.max(...ring.map((q) => q[1])) + 0.1];
  const red = tris.filter((t) => t.hue === 'gate' && t.y0 > 4 && t.c[0] > rx0 && t.c[0] < rx1 && t.c[2] > rz0 && t.c[2] < rz1);
  check('the red tower of the back gate stands on the block\'s rear opposite the auditorium, four balconies up to the roof, and its porch is walked up to from the avenue',
    Math.abs(gx - hallX) < HALL_HALF * AUDITORIUM_SPEC.scale && gz > hallZ && pz < gz && red.length > 40 && Math.max(...red.map((t) => t.y1)) > BLOCK.WALL_TOP - 1 && shut.length === 0 && high,
    shut.length ? `blocked at ${shut.map((q) => q.map((v) => v.toFixed(1)).join(', ')).join('; ')}` : high ? `${red.length} triangles of red, doors at (${gx.toFixed(1)}, ${gz.toFixed(1)})` : 'no way up to the porch');
  const own = solids.filter((s) => s.tag === 'building' && s.pts.some(([x, z]) => { const [mx, mz] = metres(x, z); return Math.hypot(mx, mz) < 75 && mx < 30; }));
  check('its collisions are simple prisms, never the drawn mesh', own.length > 10 && own.length < 80 && own.reduce((n, s) => n + s.pts.length, 0) < 900, `${own.length} prisms, ${num(own.reduce((n, s) => n + s.pts.length, 0))} corners`);

  // ---- Distance: one mesh object that is always drawn, the instanced parts beside it; a gap keeps it from flickering
  const faults: string[] = [];
  const said3: string[] = [];
  for (const [name, scene, reach] of [['Full', full, BLOCK_LOD.BLOCK_REACH.full], ['Fast', low, BLOCK_LOD.BLOCK_REACH.fast]] as const) {
    const mesh = scene.group.children.find((o) => o.name === 'chunk-mainBlock') as THREE.Mesh;
    const parts = scene.group.children.find((o) => o.name === 'main-block-parts') as THREE.InstancedMesh;
    if (!mesh || !parts) { faults.push(`${name}: no mesh`); continue; }
    const drawn = (z: number) => {
      scene.updateDetail(new THREE.Vector3(0, 2, z));
      const g = mesh.geometry;
      const n = Math.min(g.index!.count - g.drawRange.start, g.drawRange.count) / 3;
      return { n, parts: parts.visible ? parts.count : 0, mesh: mesh.visible };
    };
    const back = (d: number) => { let z = 0; while (BLOCK_LOD.blockDistance(0, 2, z) < d) z += 1; return z; };
    const [a, b, c] = [drawn(-6), drawn(back(reach.near + 9)), drawn(back(reach.far + 9))];
    if (!a.mesh || !b.mesh || !c.mesh) faults.push(`${name}: a level without its block`);
    if (!(a.n > b.n && b.n > c.n && c.n > 300) || !(a.parts > b.parts && b.parts > 0 && c.parts === 0)) faults.push(`${name}: ${a.n}+${a.parts}, ${b.n}+${b.parts}, ${c.n}+${c.parts}`);
    if (c.n > 5000 || b.n + b.parts * 12 > 40000 || a.n + a.parts * 12 > 150000) faults.push(`${name}: over the spec's triangles`);
    // walking to and fro across a line changes the level once each way at most
    let turns = 0;
    let was = BLOCK_LOD.blockLevel(reach.near, 'near', reach);
    for (let i = 0; i < 40; i++) { const now = BLOCK_LOD.blockLevel(reach.near + (i % 2 ? 1 : 0.2), was, reach); if (now !== was) turns++; was = now; }
    if (turns > 1) faults.push(`${name}: flickers ${turns} times`);
    said3.push(`${name} ${num(a.n + a.parts * 12)} / ${num(b.n + b.parts * 12)} / ${num(c.n)}`);
    scene.updateDetail(new THREE.Vector3(0, 2, 8));
  }
  check('the block has three distances that never show two of it or none, inside the spec\'s triangles, with a gap against flicker', faults.length === 0, faults.join('; ') || `triangles near / mid / far: ${said3.join(', ')}`);

  // ---- The survey cameras are for Preview; the film never leaves the disk
  const app = readFileSync('src/App.tsx', 'utf8');
  const shot = surveyShot('match2017');
  check('?survey= works on Preview and the local server only, and the college\'s film is ignored by git',
    /isPreviewHost\(\) && hasArrived \? surveyShot\(/.test(app) && !!shot && surveyShot('constructor') === null && Math.abs(shot.fov - J.matchCamera2017.verticalFovDeg) < 1e-6 && /^tmp_infra\/\s*$/m.test(readFileSync('.gitignore', 'utf8')));
}

// ================================================================ The main block's lobby (docs/main-block-spec, `lobby`)
console.log('\n== The lobby of the main block ==');
{
  type RawWing = { rooms: Array<{ no: string; name: string | null }>; unnumbered?: string[] };
  const raw = JSON.parse(readFileSync('docs/main-block-spec/main_block_rooms.json', 'utf8')) as { floors: Record<string, Record<string, RawWing>>; directoryBoard: Record<string, Record<string, string[]>> };
  const J = BLOCK.LAYOUT.lobby;
  const { toCampus, lobby, units } = BLOCK;
  const here = (r: number, i: number) => toCampus(lobby([r, i]));

  // ---- The rooms: what the college's signs say, and not a word more
  const cells = FLOOR_IDS.flatMap((f) => WING_IDS.map((w) => ({ f, w, cell: DIRECTORY[f][w], src: raw.floors[f][w] })));
  const nos = cells.flatMap(({ cell }) => cell.rooms.map((r) => r.no));
  const broken = cells.filter(({ f, cell, src }) => JSON.stringify(cell.rooms) !== JSON.stringify(src.rooms.map(({ no, name }) => ({ no, name }))) || cell.unnumbered.length !== (src.unnumbered ?? []).length ||
    cell.rooms.some((r) => !new RegExp(`^${f}\\d\\d$`).test(r.no) || (r.name !== null && !r.name.trim())));
  check('the room list is whole: five floors of three wings, every number on its own floor and used once',
    cells.length === 15 && broken.length === 0 && new Set(nos).size === nos.length && Object.keys(raw.floors).length === 5 && FLOOR_IDS.every((f) => WING_IDS.every((w) => JSON.stringify(LOBBY_BOARD[f][w]) === JSON.stringify(raw.directoryBoard[f][w]))),
    broken.map((b) => b.f + b.w).join(', ') || `${nos.length} rooms`);
  const unread = cells.flatMap(({ cell }) => cell.rooms.filter((r) => r.name === null));
  // what the windows really show, floor by floor
  const said = (el: any): string[] => {
    if (el === null || el === undefined || typeof el === 'boolean') return [];
    if (typeof el !== 'object') return [String(el)];
    if (Array.isArray(el)) return el.flatMap(said);
    return typeof el.type === 'function' ? said(el.type(el.props)) : said(el.props?.children);
  };
  const words = new Set([...cells.flatMap(({ cell }) => [...cell.rooms.flatMap((r) => [r.no, r.name ?? r.no, roomLabel(r)]), ...cell.unnumbered])]);
  const shown = FLOOR_IDS.map((f) => said(<DirectoryWindow onClose={() => undefined} start={f} />));
  const lifts = FLOOR_IDS.map((f) => said(<LiftWindow onClose={() => undefined} onClass={() => undefined} start={f} />));
  const holes: string[] = [];
  FLOOR_IDS.forEach((f, k) => WING_IDS.forEach((w) => {
    for (const r of DIRECTORY[f][w].rooms) {
      const at = shown[k].indexOf(r.no);
      const after = shown[k][at + 1];
      if (at < 0 || (r.name ? after !== r.name : words.has(after) && !nos.includes(after) && !DIRECTORY[f][w].unnumbered.includes(after))) holes.push(`directory ${r.no}`);
      if (!lifts[k].some((t) => t.split(' · ').includes(roomLabel(r)))) holes.push(`lift ${r.no}`);
    }
    for (const u of DIRECTORY[f][w].unnumbered) if (!shown[k].some((t) => t.split(' · ').includes(u))) holes.push(`directory ${f}${w} ${u}`);
  }));
  check('the Directory and the lift list every room of every floor as the signs do; a room nobody has read shows its number and nothing else', unread.length > 0 && unread.every((r) => roomLabel(r) === r.no) && holes.length === 0,
    holes.slice(0, 5).join(', ') || `${unread.length} rooms by number alone`);
  const soon = COPY.general.lobby.lift.soon;
  check('the lift offers the classroom that exists (the concept, Bench Dodge) on every floor, and wears a quiet "Phase 2" over each of the four that are not built',
    lifts.every((t) => t.includes(COPY.general.lobby.lift.concept) && t.includes(COPY.general.lobby.lift.dodge)) && soon === 'Phase 2' && COPY.local.lobby.lift.soon === soon && lifts.map((t) => t.includes(soon)).join() === 'false,true,true,true,true');
  const signs = (['A', 'B', 'C'] as const).map((w) => signLines(DIRECTORY.G[w]));
  const printed = signs.flat().map((l) => l.trim());
  const known = new Set(cells.flatMap(({ cell }) => [...cell.rooms.flatMap((r) => (r.name ? r.name.split(' / ').flatMap((n, i) => [i ? n : `${r.no} - ${n}`]) : [r.no])), ...cell.unnumbered]).map((t) => t.toUpperCase()));
  const paint = readFileSync('src/core/world/build/mainBlock/lobbyPaint.ts', 'utf8');
  check('the hanging signs print the ground floor\'s rooms from the same list, and nothing in the lobby carries a phone number or a person\'s name',
    printed.every((l) => known.has(l)) && printed.some((l) => l.startsWith('G01')) && signs[2].some((l) => l.startsWith('G17')) && ![paint, readFileSync('src/core/world/build/mainBlock/lobby.ts', 'utf8'), JSON.stringify(COPY.general.lobby), JSON.stringify(COPY.local.lobby)].some((t) => /\d{8,}|\d{5}[ -]\d{5}|\b(Dr|Mr|Mrs|Ms|Prof)\.? [A-Z]/.test(t.replace(/#[0-9a-f]{6}/gi, ''))) && !/<img|new Image|\.(png|jpe?g|mp4|webp)/.test(paint),
    printed.filter((l) => !known.has(l)).join(', ') || `${printed.length} lines`);

  // ---- One sheet for the board, the signs and the plates
  const art = Object.entries(LOBBY_ART) as Array<[string, readonly [number, number, number, number]]>;
  const clash = art.flatMap(([a, [x, y, w, h]], i) => [
    ...(x < 0 || y < 0 || x + w > LOBBY_SHEET || y + h > LOBBY_SHEET ? [`${a} off the sheet`] : []),
    ...art.slice(i + 1).filter(([, [u, v, p, q]]) => x < u + p && u < x + w && y < v + q && v < y + h).map(([b]) => `${a} over ${b}`),
  ]);
  check('one canvas holds the directory board, the three wing signs, the lift plates and the letters, none over another', clash.length === 0 && ['board', 'signA', 'signB', 'signC', 'lift1', 'lift2', 'lettering'].every((k) => k in LOBBY_ART) && SIGN_SHEETS.includes('lobby'), clash.join(', '));

  // ---- The camera of the drone clip, and the numbers from the JSON
  const m = J.matchCamera;
  const shot = surveyShot('lobby');
  const [mx, mz] = here(m.position[0], m.position[1]);
  const fwd = new THREE.Vector3(0, 0, -1);
  if (shot) fwd.applyQuaternion(shot.quaternion);
  const bearing = ((J.frame.axisBearing + m.yawRightDeg) * Math.PI) / 180;
  const [bx, bz] = toCampus([Math.sin(bearing), -Math.cos(bearing)]);
  const [ox, oz] = toCampus([0, 0]);
  const flat = Math.hypot(fwd.x, fwd.z) || 1;
  check('?survey=lobby stands where the drone clip was filmed (lobby.matchCamera) and looks the same way, with the same lens',
    !!shot && Math.hypot(shot.position.x - mx, shot.position.z - mz) < 1e-3 && Math.abs(shot.position.y - units(BLOCK.LAYOUT.levels.plinthY + m.position[2])) < 1e-3 && Math.abs(shot.fov - m.verticalFovDeg) < 1e-6 &&
    (fwd.x * (bx - ox) + fwd.z * (bz - oz)) / flat / Math.hypot(bx - ox, bz - oz) > 0.9999 && Math.abs((Math.asin(-fwd.y) * 180) / Math.PI - m.pitchDownDeg) < 0.05);
  const plan = readFileSync('src/core/world/build/mainBlock/mainBlockOverrides.ts', 'utf8');
  check('what nobody has measured is marked: it all stands in EST, "by eye", and C\'s corridor says "TODO: verify C corridor alignment"', /TODO: verify C corridor alignment/.test(plan) && /by eye\. Replace them when somebody measures[^\n]*\*\/\nexport const EST = \{/.test(plan.replace(/\r/g, '')));

  // ---- Where it can be walked
  const room = LOBBY.ROOM.map(toCampus);
  const floorY = units(BLOCK.LAYOUT.levels.plinthY);
  const inRoom = walkable.filter(([x, z, y]) => pointInPolygon(x, z, room) && Math.abs(y - floorY) < 0.05);
  const near = ([x, z]: readonly [number, number], r: number) => inRoom.some(([wx, wz]) => Math.hypot(wx - x, wz - z) < r);
  const middle = (pts: readonly (readonly [number, number])[]) => toCampus([pts.reduce((n, q) => n + q[0], 0) / pts.length, pts.reduce((n, q) => n + q[1], 0) / pts.length]);
  const places: Record<string, readonly [number, number]> = {
    'the doorway': here(0, 0.9), 'the middle of the ring': toCampus(LOBBY.RING.centre), 'the directory board': [LOBBY.BOARD_SPOT.x, LOBBY.BOARD_SPOT.z], 'the lifts': [LOBBY.LIFT_SPOT.x, LOBBY.LIFT_SPOT.z],
    'A\'s corridor': middle(LOBBY.CORRIDORS.A), 'B\'s corridor': middle(LOBBY.CORRIDORS.B), 'C\'s corridor': middle(LOBBY.CORRIDORS.C),
  };
  const cut = Object.entries(places).filter(([, q]) => !near(q, 0.45)).map(([k]) => k);
  check('on foot from the gate: in through the glass doors to the ring, the board, the lifts and all three corridor mouths', cut.length === 0 && inRoom.length > 300, cut.join(', ') || `${num(inRoom.length * STEP * STEP)} square units of floor`);
  // solid things: nobody stands in them, nobody passes the glass beside the doors or the walls
  const poly = (pts: readonly (readonly [number, number])[]) => pts.map((q) => toCampus([q[0], q[1]]));
  const things: Array<[string, Array<[number, number]>]> = [
    ['reception desk', poly([...LOBBY.DESK_FRONT, ...[...LOBBY.DESK_BACK].reverse()])], ...LOBBY.BENCHES.map((b, i): [string, Array<[number, number]>] => [`bench ${i + 1}`, poly(b)]),
  ];
  const through = things.filter(([, q]) => walkable.some(([x, z, y]) => y < 2 && pointInPolygon(x, z, q))).map(([k]) => k);
  const glass = [LOBBY.GLASS_LINES.left, LOBBY.GLASS_LINES.right].flatMap((l) => l.slice(1).flatMap((e, i) => Array.from({ length: 9 }, (_, k): [number, number] => toCampus([l[i][0] + ((e[0] - l[i][0]) * (k + 0.5)) / 9, l[i][1] + ((e[1] - l[i][1]) * (k + 0.5)) / 9]))));
  const open = glass.filter(([x, z]) => !hitAt(x, z, 0.05, floorY));
  const columns = LOBBY.INNER_COLUMNS.map(toCampus).filter(([x, z]) => !hitAt(x, z, 0.05, floorY));
  const [boardAt, slatsAt] = [middle([LOBBY.BOARD.a, LOBBY.BOARD.e]), middle(LOBBY.SLATS)];
  const walls = LOBBY.ROOM_WALLS.filter((w) => { const [x, z] = middle([w.a, w.e]); const [cx, cz] = toCampus(BLOCK.offWall(w.a, w.e, Math.hypot(w.e[0] - w.a[0], w.e[1] - w.a[1]) / 2, -0.12)); return !hitAt(x, z, 0.12, floorY) && !hitAt(cx, cz, 0.12, floorY); }).length;
  check('the reception desk, the benches, the columns, the board, the slats, the walls and the glass beside the doors all stop you',
    through.length === 0 && open.length === 0 && columns.length === 0 && !!hitAt(...boardAt, 0.05, floorY) && !!hitAt(...slatsAt, 0.05, floorY) && walls === 0 && !hitAt(...here(0, 0), 0.3, floorY),
    [...through, open.length && `${open.length} gaps in the glass`, columns.length && 'columns', walls && `${walls} walls`].filter(Boolean).join(', ') || `${solids.length} solids on the campus`);
  const wrongIn = inRoom.filter(([x, z, y]) => !LOBBY.inLobby(x, y + 0.8, z, true)).length + walkable.filter(([x, z, y]) => LOBBY.inLobby(x, y + 0.8, z, false) && !pointInPolygon(x, z, room)).length;
  check('the room knows who is in it: the whole floor, not the porch or the roof, with a step to spare in the doorway against flicker',
    wrongIn === 0 && !LOBBY.inLobby(...((q) => [q[0], 1.2, q[1]] as const)(here(0, -2))) && !LOBBY.inLobby(...((q) => [q[0], 12, q[1]] as const)(here(0, 8))) && LOBBY.inLobby(here(0, 0)[0], 1.2, here(0, 0)[1], true) && !LOBBY.inLobby(here(0, 0)[0], 1.2, here(0, 0)[1], false), `${wrongIn} wrong`);

  // ---- The board and the lifts answer E, the button and a tap; so does nothing else near them
  const app = readFileSync('src/App.tsx', 'utf8');
  const b = LOBBY.BOARD_SPOT;
  const l = LOBBY.LIFT_SPOT;
  const face = (q: readonly [number, number]) => !hitAt(q[0], q[1], BODY, floorY);
  check('E, the button or a tap opens the Directory at the board and the lift\'s floors at the lifts, with words in both voices',
    spotNear(b.x, b.z) === 'directory' && spotNear(l.x, l.z) === 'lift' && spotNear(...here(0, 6)) === null && face([b.x, b.z]) && face([l.x, l.z]) &&
    Math.hypot(LOBBY_TAPS.directory.position[0] - b.x, LOBBY_TAPS.directory.position[2] - b.z) < 1.2 && Math.hypot(LOBBY_TAPS.lift.position[0] - l.x, LOBBY_TAPS.lift.position[2] - l.z) < 1.8 && app.includes('<LobbyLayer onDirectory={openDirectory} onLift={openLift} onWing={askWing} parcel=') &&
    app.includes("openWindow === 'directory' && <DirectoryWindow") && app.includes("openWindow === 'lift' && <LiftWindow onClass={liftToClass}") && COPY.general.hud.spots.directory !== COPY.local.hud.spots.directory && COPY.general.hud.spots.lift !== COPY.local.hud.spots.lift);
  // ---- The corridors' closed doors: solid, with the Main Block's own card (and its one vote) in front of them, and no word of "coming soon" left
  const doorFaults = LOBBY.WING_SPOTS.flatMap(({ wing: w, x, z }) => {
    const { a, e } = LOBBY.WING_DOORS[w];
    const span = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const along = (t: number, off: number) => toCampus(BLOCK.offWall(a, e, span * t, off));
    const shut = [0.05, 0.3, 0.5, 0.7, 0.95].every((t) => !!hitAt(...along(t, 0), 0.05, floorY));
    const clear = !hitAt(x, z, BODY, floorY) && near([x, z], 0.45) && !hitAt(...along(0.5, 0.75), BODY, floorY);
    const beyond = walkable.some(([wx, wz, wy]) => { const [bx2, bz2] = along(0.5, -1); return Math.abs(wy - floorY) < 0.1 && Math.hypot(wx - bx2, wz - bz2) < 0.5; });
    const [tx, , tz] = WING_TAPS[w].position;
    const mid = along(0.5, 0);
    return [!shut && 'can be walked through', !clear && 'cannot be walked up to', beyond && 'open behind', (LOBBY.wingAt(x, z) !== w || spotNear(x, z) !== null) && 'without its card', Math.hypot(tx - mid[0], tz - mid[1]) > 0.5 && 'no tap', span < 2 && 'narrow'].filter(Boolean).map((t) => `${w} ${t}`);
  });
  check('every corridor ends in a pair of closed doors: solid from wall to wall, room to walk right up to them, a tap on them and the Main Block card in front of them, and that card nowhere else in the lobby',
    doorFaults.length === 0 && [[LOBBY.BOARD_SPOT.x, LOBBY.BOARD_SPOT.z], [LOBBY.LIFT_SPOT.x, LOBBY.LIFT_SPOT.z], here(0, 3), toCampus(LOBBY.RING.centre)].every(([x, z]) => LOBBY.wingAt(x, z) === null) &&
    app.includes('(indoors ? wingHere : atMainBlock)') && app.includes('wingAt(x, z)'), doorFaults.join(', '));
  const slatRun = Array.from({ length: 12 }, (_, i): [number, number] => { const [p0, p1] = [LOBBY.SLATS[0], LOBBY.SLATS[LOBBY.SLATS.length - 1]]; const t = (i + 0.5) / 12; return toCampus([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]); });
  const liftRun = [0.05, 0.25, 0.5, 0.75, 0.95].map((t) => toCampus(BLOCK.offWall(LOBBY.LIFT_WALL[0], LOBBY.LIFT_WALL[1], BLOCK.dist(LOBBY.LIFT_WALL[0], LOBBY.LIFT_WALL[1]) * t, 0)));
  // nothing unseen in the way: a step clear of everything that is drawn on the floor, nothing stops you
  const drawnThings = [...LOBBY.ROOM_WALLS.map((w) => [w.a, w.e]), LOBBY.SLATS, [LOBBY.BOARD.a, LOBBY.BOARD.e], LOBBY.GLASS_LINES.left, LOBBY.GLASS_LINES.right, [...LOBBY.DESK_FRONT, ...[...LOBBY.DESK_BACK].reverse(), LOBBY.DESK_FRONT[0]], ...LOBBY.BENCHES.map((q) => [...q, q[0]]), ...LOBBY.INNER_COLUMNS.map((q) => [q, q])];
  const fromLine = (q: readonly [number, number], l: readonly (readonly [number, number])[]) => Math.min(...l.slice(1).map((e, i) => { const a = l[i]; const d2 = (e[0] - a[0]) ** 2 + (e[1] - a[1]) ** 2; const t = d2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * (e[0] - a[0]) + (q[1] - a[1]) * (e[1] - a[1])) / d2)) : 0; return Math.hypot(q[0] - a[0] - (e[0] - a[0]) * t, q[1] - a[1] - (e[1] - a[1]) * t); }));
  const roomBox = [0, 1].map((k) => [Math.min(...LOBBY.ROOM.map((q) => q[k])), Math.max(...LOBBY.ROOM.map((q) => q[k]))]);
  const unseen: string[] = [];
  let freeSpots = 0;
  for (let x = roomBox[0][0]; x < roomBox[0][1]; x += 0.4) for (let z = roomBox[1][0]; z < roomBox[1][1]; z += 0.4) {
    if (!pointInPolygon(x, z, LOBBY.ROOM as Array<[number, number]>) || things.some(([, q]) => pointInPolygon(...toCampus([x, z]), q)) || drawnThings.some((l) => fromLine([x, z], l as never) < 0.62)) continue;
    freeSpots++;
    if (hitAt(...toCampus([x, z]), 0.05, floorY)) unseen.push(`${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  check('the tuned lobby stops you where it looks solid and nowhere else: the slats from the column to the wall, the granite round the lifts, and no invisible wall in the open',
    slatRun.every(([x, z]) => !!hitAt(x, z, 0.06, floorY)) && liftRun.every(([x, z]) => !!hitAt(x, z, 0.2, floorY)) && unseen.length === 0 && freeSpots > 400, unseen.slice(0, 5).join('; ') || `${freeSpots} open spots`);

  // ---- The vote: the same card as ever, wherever it is shown, with everybody's votes in it
  {
    const teaser = readFileSync('src/ui/classroom/MainBlockTease.tsx', 'utf8');
    const crowd = Array.from({ length: 169 }, (_, i) => `mb${String(i).padStart(8, '0')}`);
    const [stateWas, linkWas, keepWas] = [hype.get(), hypeLink.send, hypeLink.keep];
    const went: string[][] = [];
    Object.assign(hypeLink, { send: (added: object) => void went.push(Object.keys(added)), keep: () => {} });
    hype.set({ me: 'freshvoter', book: { [MAIN_BLOCK_CARD]: crowd }, stories: [] });
    const porch = said(<MainBlockTease onGo={() => undefined} />);
    const atDoors = WING_IDS.map((w) => said(<MainBlockTease wing={w} />));
    const cast = castHype(MAIN_BLOCK_CARD);
    const now = hype.get().book[MAIN_BLOCK_CARD];
    const again = castHype(MAIN_BLOCK_CARD);
    const kept = cast && !again && now.length === 170 && crowd.every((v) => now.includes(v)) && went.length === 1 && went[0].includes('main-block-interiors');
    hype.set({ me: 'freshvoter', book: {}, stories: [] });
    const unheard = said(<MainBlockTease />);
    hype.set(stateWas);
    Object.assign(hypeLink, { send: linkWas, keep: keepWas });
    const shows = [porch, ...atDoors].every((t) => t.some((q) => q.includes('169')) && t.includes(COPY.general.classroom.tease.title));
    check('the Main Block\'s vote is the card it always was: the id main-block-interiors, one card for it and no second one, its count shown at the porch and at every corridor, a new vote added to the old ones (169 becomes 170, once a device), and no false 0 before the count is in',
      MAIN_BLOCK_CARD === 'main-block-interiors' && VOTE_CARDS.filter((c) => /main|lobby|wing/i.test(c)).join() === 'main-block-interiors' && kept && shows && !unheard.some((q) => /\d/.test(q)) &&
      (teaser.match(/card=\{MAIN_BLOCK_CARD\}/g) ?? []).length === 2 && !/card=\{(?!MAIN_BLOCK_CARD)/.test(teaser), `kept ${kept}, shown ${shows}, cards ${VOTE_CARDS.filter((c) => /main|lobby|wing/i.test(c)).join()}`);
    const voices = (['general', 'local'] as const).map((v) => [COPY[v].classroom.tease.tag, COPY[v].classroom.tease.body, ...WING_IDS.map((w) => COPY[v].classroom.tease.wing(w)), COPY[v].lobby.lift.soon, COPY[v].lobby.lift.hereNote, COPY[v].lobby.lift.soonNote]);
    const stale = /coming soon|opening soon|seekiram/i;
    const files = ['src/core/world/build/mainBlock/lobbyPaint.ts', 'src/core/world/build/mainBlock/lobbyAtlas.ts', 'src/core/world/build/mainBlock/lobbySigns.ts', 'src/core/world/build/mainBlock/lobby.ts', 'src/ui/classroom/MainBlockTease.tsx', 'src/ui/mainBlock/LiftWindow.tsx'];
    const plates = WING_IDS.map((w) => wingRange(w));
    check('nothing in or about the Main Block says "coming soon" any more: the card says the lobby is open and asks for the wings, in both voices and on a phone held sideways too, and the plates over the doors give each wing\'s real rooms',
      voices.every((lines) => lines.every((t) => t.length > 0 && !stale.test(t))) && voices[0].slice(1, 5).every((t, i) => t !== voices[1][i + 1]) && voices.every((lines) => /lobby/i.test(lines[1]) && /open/i.test(lines[1]) && /A, B & C/.test(lines[1]) && /Main Block/.test(lines[1])) &&
      !stale.test(JSON.stringify([COPY.general.lobby, COPY.local.lobby])) && files.every((f) => !stale.test(readFileSync(f, 'utf8'))) && /\.mb-tease-body\.mb-tease-say \{\s*display: block;/.test(readFileSync('src/index.css', 'utf8')) &&
      plates.join() === 'G01 – G06,G07 – G09,G10 – G17' && (['plateA', 'plateB', 'plateC'] as const).every((k) => k in LOBBY_ART), plates.join(', '));
  }
  const lit = ['src/core/characters/heroRig.ts', 'src/core/characters/avatarMesh.ts', 'src/core/world/dogModel.ts', 'src/core/world/pattaniRig.ts'].filter((f) => !/\$\{LOBBY_LAMPS_GLSL\}/.test(readFileSync(f, 'utf8')) || !/lobbyLamps\(vViewPosition, vNormal\)/.test(readFileSync(f, 'utf8')));
  const lampTop = LOBBY.LOBBY_LIGHT.top;
  const strayLight = walkable.filter(([x, z, y]) => y < lampTop && z < LOBBY.LOBBY_LIGHT.glass && insideLamps(x, z) > 0.02 && distToSolid(x, z, { pts: room } as never) > 1.1); // a step from the glass, some of it falls on you
  const dark = inRoom.filter(([x, z]) => insideLamps(x, z) < 0);
  check('people in the lobby stand in its lamp light with no light object, and nobody outside does', lit.length === 0 && LAMP_EDGE.length < 14 && (LOBBY_LAMPS_GLSL.match(/d = min\(/g) ?? []).length === LAMP_EDGE.length && !/- -|NaN/.test(LOBBY_LAMPS_GLSL) && strayLight.length === 0 && dark.length === 0,
    lit.join(', ') || `${LAMP_EDGE.length} edges; ${strayLight.length} spots lit outside, ${dark.length} dark inside${strayLight.length ? `: ${strayLight.slice(0, 5).map((q) => q.map((v) => v.toFixed(1)).join(' ')).join(', ')}` : ''}`);

  // ---- How it looks: the floor's reflections, the walls, the signs, the light
  const tint = (hex: string) => new THREE.Color(hex);
  for (const [tier, scene] of [['Full', full], ['Fast', low]] as const) {
    const [roomMesh, mirror, polished] = ['chunk-lobby', 'lobby-mirror', 'lobby-floor'].map((k) => scene.group.children.find((o) => o.name === k) as THREE.Mesh);
    if (tier === 'Fast') {
      const mats = [roomMesh, polished].map((o) => o.material as THREE.Material);
      check('Fast: the lobby is one pass: no mirror image of the room, a solid floor that works out what it reflects, and still no sun, shadow map or lamp object',
        !mirror && mats.every((q) => (q as THREE.MeshBasicMaterial).isMeshBasicMaterial && q.depthTest && q.depthWrite && !q.transparent && q.blending === THREE.NormalBlending) && !roomMesh.receiveShadow && !polished.receiveShadow);
      continue;
    }
    const level = floorY + units(LOBBY_FLOOR);
    const top = (mesh: THREE.Mesh) => { mesh.updateMatrixWorld(true); const box = new THREE.Box3(); const v = new THREE.Vector3(); const P = mesh.geometry.attributes.position; for (let i = 0; i < P.count; i++) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld)); return box; };
    const [m0, f0] = [top(mirror), top(polished)];
    const mats = [roomMesh, mirror, polished].map((o) => o.material as THREE.Material);
    check(`${tier}: the floor's reflection is the room itself, upside down strictly under the terrazzo and seen only through it, with nothing painted over what stands there: benches, lines and people keep their depth`,
      m0.max.y < level + units(LOBBY_FLOOR) + 0.001 && Math.abs(f0.min.y - level) < 0.002 && f0.max.y < level + units(0.01) && roomMesh.renderOrder < mirror.renderOrder && mirror.renderOrder < polished.renderOrder && polished.renderOrder < scene.group.children.find((o) => o.name === 'chunk-ground')!.renderOrder &&
      mats.every((q) => q.depthTest && q.depthWrite && !q.transparent) && mats[0].blending === THREE.NormalBlending,
      `mirror top ${(m0.max.y - level).toFixed(4)} over the floor, floor ${(f0.max.y - f0.min.y).toFixed(4)} thick`);
    check(`${tier}: the lobby lights itself: no sun, no shadow map and no lamp object in its three materials, daylight by day and its own lamps after dark`,
      mats.every((q) => (q as THREE.MeshBasicMaterial).isMeshBasicMaterial) && !/uSun(Dir|Color)/.test(LOBBY_GLSL) && (LOBBY_GLSL.match(/uNight/g) ?? []).length > 5 && !roomMesh.receiveShadow);
  }
  {
    // the dark stripes on the yellow walls: two quads to a wall, corner to corner, nothing cut out of them
    const g = (full.group.children.find((o) => o.name === 'chunk-lobby') as THREE.Mesh).geometry;
    const [P, C, I] = [g.attributes.position, g.attributes.color, g.index!];
    const stripe = tint(LOBBY_INK.stripe);
    const yellow = LOBBY.ROOM_WALLS.filter((w) => w.kind === 'yellow' && !w.plain && Math.hypot(w.e[0] - w.a[0], w.e[1] - w.a[1]) >= 0.15);
    const seen = yellow.map(() => ({ tris: 0, from: Infinity, to: -Infinity }));
    for (let i = g.drawRange.start; i < Math.min(I.count, g.drawRange.start + g.drawRange.count); i += 3) {
      const k = [0, 1, 2].map((j) => I.getX(i + j));
      if (Math.abs(C.getX(k[0]) - stripe.r) + Math.abs(C.getY(k[0]) - stripe.g) + Math.abs(C.getZ(k[0]) - stripe.b) > 0.004) continue;
      const hs = k.map((q) => (P.getY(q) - floorY) / units(1));
      if (Math.min(...hs) < 0.9 || Math.max(...hs) > 1.4) continue;
      yellow.forEach((w, n) => {
        const [[ax, az], [ex, ez]] = [toCampus(w.a), toCampus(w.e)];
        const len = Math.hypot(ex - ax, ez - az);
        const at = k.map((q) => [((P.getX(q) - ax) * (ex - ax) + (P.getZ(q) - az) * (ez - az)) / len, ((P.getX(q) - ax) * (ez - az) - (P.getZ(q) - az) * (ex - ax)) / len]);
        if (at.some(([t, off]) => Math.abs(off) > units(0.03) || t < -0.02 || t > len + 0.02)) return;
        seen[n].tris++;
        for (const [t] of at) { seen[n].from = Math.min(seen[n].from, t); seen[n].to = Math.max(seen[n].to, t - len); }
      });
    }
    const torn = seen.filter((q) => q.tris !== 4 || q.from > 0 || q.to < 0).length;
    check('the waist-high stripes run unbroken from corner to corner of every yellow wall but those round C\'s mouth, which have none on the film either', yellow.length > 5 && torn === 0, torn ? `${torn} of ${yellow.length} torn: ${seen.map((q) => q.tris).join(' ')}` : `${yellow.length} walls`);
  }
  const lum = (hex: string) => { const c = tint(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
  const thin = Object.values(WING_COLOURS).filter((hex) => 1.05 / (lum(forWhitePrint(hex)) + 0.05) < 4.5);
  const [sign, sill] = [LOBBY.EST.sign, LOBBY.EST.serviceWindow];
  check('the hanging signs are easy to read and clear of everything: white on a deep colour (4.5 to 1 or better), over head height, a hand\'s width and more above B\'s service window',
    thin.length === 0 && Object.values(LOBBY.SIGNS).every((q) => q.h[0] > 2.2 && q.h[1] < LOBBY.HEIGHTS.corridor + 0.2) && sign.top - sign.height - sill.h[1] > 0.25 && LOBBY_ART.signB[2] / sign.width > 600, `${(sign.top - sign.height - sill.h[1]).toFixed(2)} m over the window, ${Math.round(LOBBY_ART.signB[2] / sign.width)} pixels to the metre`);
  // the small light map: a lamp nowhere outside, daylight by the glass and hardly any at the lifts, a glow under the desk
  const light = bakeLobby();
  const texel = ([x, z]: readonly [number, number], half: 0 | 1, ch: number) => {
    const [i, j] = [((x - LOBBY_MAP_BOX.x) / LOBBY_MAP_BOX.side) * LOBBY_MAP_SIZE, ((z - LOBBY_MAP_BOX.z) / LOBBY_MAP_BOX.side) * LOBBY_MAP_SIZE].map(Math.floor);
    return light[((j + half * LOBBY_MAP_SIZE) * LOBBY_MAP_SIZE + i) * 4 + ch] / 255;
  };
  const lamp0 = toCampus(LOBBY.LAMPS[0].at);
  const desk = BLOCK.offWall(LOBBY.DESK_FRONT[1], LOBBY.DESK_FRONT[2], 1, 0.12);
  const lift = [LOBBY.LIFT_SPOT.x, LOBBY.LIFT_SPOT.z] as const;
  check('the light map knows the room: lamps where they hang and none past the walls, daylight at the doors and hardly any by the lifts, a warm strip under the desk, shade under the benches',
    light.length === LOBBY_MAP_SIZE * LOBBY_MAP_SIZE * 8 && light[2] === 255 && texel(lamp0, 0, 2) < 0.12 && texel(here(0, 2.5), 1, 2) > 0.5 && texel(lift, 1, 2) < 0.2 && texel(toCampus([desk[0], desk[1]]), 1, 0) > 0.5 && texel(middle(LOBBY.BENCHES[0]), 0, 0) < 0.4,
    [texel(lamp0, 0, 2), texel(here(0, 2.5), 1, 2), texel(lift, 1, 2), texel(toCampus([desk[0], desk[1]]), 1, 0), texel(middle(LOBBY.BENCHES[0]), 0, 0)].map((v) => v.toFixed(2)).join(', '));
  const added = [512, 256].map((size) => (size * size * 4 * 1.34 * Object.keys(STONES).length + LOBBY_MAP_SIZE * LOBBY_MAP_SIZE * 8) / 1e6);
  check('its stone, wood and light cost little memory: three layers more on the surface array and one small map, at most 5 MB on Full and 2 MB on Fast', SURFACE_LAYERS === 12 + Object.keys(STONES).length && added[0] <= 5 && added[1] <= 2 && (getLobbyMap().image as { width: number }).width === LOBBY_MAP_SIZE, added.map((v) => `${v.toFixed(1)} MB`).join(', '));
  const bare = everyPlant.filter((plants) => PORCH_SHRUBS.some((q) => !plants.shrubs.some((b) => Math.hypot(b.x - q.x, b.z - q.z) < 0.02 && Math.abs(b.y - q.y) < 0.02))).length;
  check('the planters either side of the doors carry the campus\'s own leafy shrubs, not turned shapes', PORCH_SHRUBS.length >= 6 && bare === 0, `${PORCH_SHRUBS.length} shrubs`);

  // ---- What it costs: the dearest frame anywhere inside, with everything a season can add, a shadow redraw and seven other players
  const wasView = { drone: detailView.drone, fast: detailView.fast, focus: detailView.focus.clone() };
  for (const [tier, scene] of [['Full', full], ['Fast', low]] as const) {
    const pick = <T,>(k: { full: T; fast: T }) => (scene === full ? [k.full, k.fast] : [k.fast, k.full]);
    for (const k of [sheruTiers, bikeTiers, mountTiers, sleighTiers, nyTiers] as Array<{ full: THREE.Object3D; fast: THREE.Object3D }>) { const [on, off] = pick(k); on.visible = true; off.visible = false; }
    motoBudget.visible = scene === full;
    detailView.drone = false;
    detailView.fast = scene === low;
    const lobbyMesh = scene.group.children.find((o) => o.name === 'chunk-lobby') as THREE.Mesh;
    const blockMesh = scene.group.children.find((o) => o.name === 'chunk-mainBlock') as THREE.Mesh;
    // the shell comes last in the block's index
    const shellDrawn = () => { const { start, count } = blockMesh.geometry.drawRange; return start + count > campus.mainBlock.fineCount + campus.mainBlock.coreCount; };
    const worst = { calls: 0, tris: 0, at: '', names: [] as string[] };
    const view = { calls: 0, frames: 0 };
    const faults: string[] = [];
    const stand = inRoom.filter((_, i) => i % 9 === 0);
    stand.push(...inRoom.filter(([x, z]) => Math.hypot(x - here(0, 1.5)[0], z - here(0, 1.5)[1]) < 1.2).slice(0, 6));
    for (const [x, z, y] of stand) {
      stoneAtWorst(x);
      aimSun(sun, day, x, z);
      sun.shadow.updateMatrices(sun);
      detailView.focus.set(x, y + 0.9, z);
      let shadow: { calls: number; tris: number; names: string[] } | null = null;
      // from the eyes, then behind the player as far as the room (or the glass, which the camera looks through) lets it
      for (const back of [0, 1.8, 4.6]) for (let yaw = 0; yaw < 16; yaw++) {
        const a = (yaw / 16) * Math.PI * 2;
        const cam = new THREE.PerspectiveCamera(back ? 46 : VIEW_MODES.first.fov[0], 2.2, 0.25, 900);
        cam.position.set(x + Math.sin(a) * back, y + (back ? 1.5 + back * 0.12 : 1.35), z + Math.cos(a) * back);
        const outside = back > 0 && cam.position.z > LOBBY.LOBBY_LIGHT.glass;
        if (back && !outside && !LOBBY.inLobby(cam.position.x, cam.position.y, cam.position.z, true)) continue;
        cam.lookAt(x - (back ? 0 : Math.sin(a)), y + (back ? 1.2 : 1.35), z - (back ? 0 : Math.cos(a)));
        cam.updateMatrixWorld();
        scene.updateDetail(cam.position);
        if (LOBBY.inLobby(x, y + 0.9, z) && (!lobbyMesh.visible || shellDrawn())) faults.push(`the shell shows at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        const [c, x2] = [cost(scene.group, cam), cost(extras, cam)];
        if (!shadow) {
          scene.refreshShadows(sun.shadow.camera);
          const [s1, s2] = [cost(scene.group, sun.shadow.camera, true), cost(extras, sun.shadow.camera, true)];
          shadow = { calls: s1.calls + s2.calls, tris: s1.tris + s2.tris, names: [...s1.names, ...s2.names] };
        }
        const calls = c.calls + x2.calls + AVATAR_CALLS + shadow.calls + HERO_REMOTES;
        view.calls = Math.max(view.calls, c.calls + x2.calls + AVATAR_CALLS + HERO_REMOTES);
        view.frames++;
        if (calls > worst.calls) Object.assign(worst, { calls, at: `${x.toFixed(1)}, ${z.toFixed(1)}, ${back} back`, names: [...c.names, ...x2.names, ...shadow.names.map((n) => `${n} (shadow)`)] });
        worst.tris = Math.max(worst.tris, c.tris + x2.tris + shadow.tris);
      }
    }
    funBudget.lobby[tier] = worst.calls;
    console.log(`INFO  ${tier} lobby profile: ${worst.calls} at ${worst.at}: ${tally(worst.names)}`);
    check(`${tier}: the dearest frame inside the lobby stays within ${ROOMY_CALLS} draw calls too, with a shadow redraw, a season's own and ${HERO_REMOTES} other players`, worst.calls <= ROOMY_CALLS && view.frames > 300,
      `${worst.calls} with the shadow redraw, ${view.calls} without, at ${worst.at}; ${num(worst.tris)} triangles over ${num(view.frames)} views`);
    // from the porch, close to the glass, the real room; from the courtyard the shell, which rides in the block's own call and costs nothing
    detailView.focus.set(0, 0.9, -11);
    scene.updateDetail(new THREE.Vector3(0, 1.8, -10));
    if (!lobbyMesh.visible || shellDrawn()) faults.push('only the shell shows from the porch');
    detailView.focus.set(0, 0.9, -5);
    scene.updateDetail(new THREE.Vector3(0, 2.2, -1));
    const outside = [lobbyMesh.visible, shellDrawn()];
    const shellTris = campus.mainBlock.shellCount / 3;
    const hiddenAgain = ['chunk-auditorium', 'trees-far', 'pond'].filter((k) => !scene.group.children.find((o) => o.name === k)!.visible);
    check(`${tier}: outside, only the peek-through shell is drawn, inside the block's own draw call; inside, the whole room in its place, never both, and the campus comes back on the way out`,
      faults.length === 0 && outside[0] === false && outside[1] === true && shellTris > 200 && shellTris < 9000 && hiddenAgain.length === 0, faults[0] ?? (hiddenAgain.join(', ') || `shell ${num(shellTris)} triangles, room ${num(trisOf(lobbyMesh))}`));
    scene.updateDetail(new THREE.Vector3(0, 2, 8));
  }
  // ---- What only the doors need stays at the doors, and what cannot be seen from inside is not drawn
  for (const [tier, scene] of [['Full', full], ['Fast', low]] as const) {
    const mesh = (n: string) => scene.group.children.find((o) => o.name === n) as THREE.Mesh;
    const wears = (n: string) => (mesh(n).material as THREE.Material).name;
    const at = (x: number, y: number, z: number) => { scene.updateDetail(new THREE.Vector3(x, y, z)); return [wears('chunk-ground'), wears('chunk-mainBlock')].join(' '); };
    const { door, glass } = LOBBY.LOBBY_LIGHT;
    const spares = ['spare-ground', 'spare-block', 'spare-porch'].map(mesh);
    const compiled = spares.map((o) => o.userData.compiled);
    detailView.focus.set(0, 0.9, 40);
    spares.forEach((o) => { o.userData.compiled = false; });
    const unready = at(0, 2, 0);
    spares.forEach((o) => { o.userData.compiled = true; });
    const [byDoors, atCar, roomIn] = [at(0, 2, 0), at(-35, 2.4, 42), at(door.x, 2, glass + 4)];
    let turns = 0;
    let was = at(door.x, 2, glass + LOBBY_REACH - 2);
    for (let i = 0; i < 20; i++) { const now = at(door.x, 2, glass + LOBBY_REACH + (i % 2 ? 1 : -1)); if (now !== was) turns++; was = now; }
    spares.forEach((o, i) => { o.userData.compiled = compiled[i]; });
    check(`${tier}: the lobby's own shaders are only worn near its doors and only once they are compiled; the road at the gazebo has the plain ground's, and a step to and fro changes nothing`,
      spares.every((o) => !o.visible) && unready === 'surface-ground surface-campus' && /surface-block$/.test(byDoors) && atCar === 'surface-ground surface-campus' && /surface-porch$/.test(roomIn) && turns <= 1, [unready, byDoors, atCar, roomIn, `${turns} turns`].join(' | '));

    // facing into the building the campus is not drawn, facing the glass it is, and it is all back outside
    const see = (x: number, z: number, yaw: number) => {
      const cam = new THREE.PerspectiveCamera(50, 2.2, 0.25, 900);
      cam.position.set(x, 2.2, z);
      cam.rotation.set(0, yaw, 0);
      cam.updateMatrixWorld();
      detailView.frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      detailView.focus.set(x, 1.3, z);
      scene.updateDetail(cam.position);
      return OUTDOORS.filter((n) => mesh(n).visible).length;
    };
    const [inwards, outwards, porchIn, porchOut] = [see(0, -26, 0), see(0, -26, Math.PI), see(0.3, glass + 0.4, 0), see(0.3, glass + 0.4, Math.PI)];
    detailView.focus.set(0, 0.9, 2);
    const yard = see(0, 8, 0);
    detailView.frustum = null;
    check(`${tier}: in the lobby, with its glass out of the picture, nothing of the campus outside is drawn; turn round and it is there`, inwards === 0 && outwards > 6 && porchIn === 0 && porchOut > 6 && yard >= outwards && !seesOnlyIn(new THREE.Vector3(0, 2, 0), null), [inwards, outwards, porchIn, porchOut, yard].join(', '));
  }
  {
    // the lean ground shader draws every surface the ground is made of, and none of the five carries what it has no use for
    const kinds = new Set(Array.from(campus.chunks.ground.attributes.surf.array as Float32Array).filter((_, i) => i % 2 === 0));
    const strange = [...kinds].filter((k) => !GROUND_SURFACES.includes(k));
    const source = (use: Parameters<typeof createSurfaceMaterial>[1]) => {
      const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' };
      createSurfaceMaterial(false, use).onBeforeCompile(shader as never, null as never);
      return ['SURF_GROUND', 'LOBBY_GLOW', 'LOBBY_SHELL'].filter((d) => shader.fragmentShader.includes(`#define ${d}\n`)).join('+');
    };
    const cuts = (['campus', 'porch', 'block', 'ground', 'groundGlow'] as const).map(source);
    check('the road and the lawns do not pay for the lobby: five cuts of the surface shader, the ground\'s with every surface the ground has', strange.length === 0 && cuts.join() === ',LOBBY_GLOW,LOBBY_GLOW+LOBBY_SHELL,SURF_GROUND,SURF_GROUND+LOBBY_GLOW', `${strange.join(', ')} ${cuts.join(' | ')}`);
  }
  detailView.drone = wasView.drone;
  detailView.fast = wasView.fast;
  detailView.focus.copy(wasView.focus);
  // the rain is one more, and Cinema's passes come on top of a computer's Full frame
  check('in the rain, and in Cinema, the dearest frame is still within the limit', worstCalls['full detail'].frame + HERO_REMOTES + 1 + CINEMA_PASSES <= MAX_CALLS && worstCalls['low-spec'].frame + HERO_REMOTES + 1 <= ROOMY_CALLS,
    `Full ${worstCalls['full detail'].frame + HERO_REMOTES}, rain 1, Cinema ${CINEMA_PASSES}`);
  check('outside, Fast stays within 50 draw calls at its dearest frame', worstCalls['low-spec'].frame + HERO_REMOTES <= 50, `${worstCalls['low-spec'].frame + HERO_REMOTES}, Full ${worstCalls['full detail'].frame + HERO_REMOTES}`);
}

// ---- HUD (overnight Phase 1): the contextual action slot and sheet focus
console.log('\n== HUD: action slot and sheet focus ==');
{
  const live = { kind: 'live' as const, name: 'Asha' };
  const npc = { kind: 'npc' as const, name: 'Divya' };
  const cases: Array<[Parameters<typeof actionSlot>[0], string]> = [
    [{ spot: null, talk: null, wave: null }, '-/-'],
    [{ spot: 'board', talk: null, wave: null }, 'spot/-'],
    [{ spot: 'board', talk: 'Divya', wave: npc }, 'spot/wave'],
    [{ spot: 'board', talk: null, wave: live }, 'spot/meet'],
    [{ spot: null, talk: null, wave: live }, 'meet/wave'],
    [{ spot: null, talk: 'Divya', wave: npc }, 'talk/wave'],
    [{ spot: null, talk: 'Divya', wave: live }, 'talk/meet'],
    [{ spot: null, talk: null, wave: npc }, 'wave/-'],
  ];
  const wrong = cases.filter(([input, want]) => {
    const got = actionSlot(input);
    return `${got.primary ?? '-'}/${got.secondary ?? '-'}` !== want;
  });
  check('the action slot ranks place > student > live player > wave, one primary and at most one chip, never two places', wrong.length === 0,
    wrong.map(([i, w]) => `${JSON.stringify(i)} wanted ${w}`).join('; ') || `${cases.length} cases`);
  const steps = [setSheetOpen('chat', true), setSheetOpen('settings', true), setSheetOpen('chat', false), sheetFocus.get(), setSheetOpen('settings', false), sheetFocus.get()];
  check('sheet focus stays on while any sheet is open and lets go when the last one closes', steps.join(',') === 'true,true,true,true,false,false', steps.join(','));
  const mc = readFileSync('src/core/controller/MobileControls.tsx', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  const hud = readFileSync('src/ui/CampusHUD.tsx', 'utf8');
  const focusWired = mc.includes('useSheetFocused()') && /const visible = shown && !focused/.test(mc) &&
    app.includes("useSheetFocus('profile'") && readFileSync('src/ui/chat/ChatSheet.tsx', 'utf8').includes("useSheetFocus('chat', !gone)") &&
    readFileSync('src/ui/LiveCard.tsx', 'utf8').includes("useSheetFocus('live-card', !gone)") && ['settings', 'map'].every((id) => hud.includes(`useSheetFocus('${id}'`));
  check('the thumb stick and the action slot hide while the chat, a card, the settings or the map is open', focusWired);
}

// ================================================================ The MVIT Auditorium and its Hype Stage (overnight Phase 3)
console.log('\n== The MVIT Auditorium: Hype Stage ==');
{
  const plugin = getActivity(HALL_ID);
  check('the Hype Stage is registered (open, immersive, the campus asleep with nothing kept, a lazy hall and its overlay, a small daily reward) but parked: on the board only with ?play=hall',
    !!plugin && plugin === auditoriumStage && plugin.status === 'open' && plugin.hibernate === 'indoor' && plugin.immersive === true && !!plugin.Scene && !!plugin.Overlay &&
    !!plugin.startsAt && !!plugin.reward && plugin.reward.coins > 0 && plugin.reward.coins <= 25 && plugin.reward.paidPerDay <= 3 && !plugin.lobby &&
    !boardActivities(devFlagsOf('')).includes(plugin) && boardActivities(devFlagsOf('?play=hall')).includes(plugin) && !boardActivities(devFlagsOf('?cricket=1')).includes(plugin));
  const { x: hx, z: hz } = HALL_DOOR_SPOT;
  const audDoors = DOOR_SPOTS.filter((d) => d.tease.kind === 'door' && d.tease.id === 'auditorium');
  const middle = audDoors.find((d) => Math.hypot(d.x - hx, d.z - hz) < 0.01);
  const appSrc = readFileSync('src/App.tsx', 'utf8');
  check('on foot the auditorium is as before the Hype Stage: no spot enters the hall, the middle and east doorways both take votes (reach 3 and 2.2), and only ?play=hall goes in',
    spotNear(hx, hz) === null && audDoors.length === 2 && middle?.reach === 3 && audDoors.some((d) => d !== middle && d.reach === 2.2) &&
    !/which === 'auditorium'/.test(appSrc) && /play === 'hall'/.test(appSrc) &&
    [COPY.general, COPY.local].every((c) => !/hype stage/i.test(c.teases.doors.auditorium.body)),
    `middle doorway (${hx.toFixed(1)}, ${hz.toFixed(1)})`);

  // the framing: every view on every screen stands inside the hall, the door and the seat look at the stage, the stage looks at the crowd
  const HSCREENS: Array<[string, number, number]> = [['phone upright', 390, 844], ['phone sideways', 844, 390], ['small sideways', 800, 360], ['tablet', 1024, 768], ['laptop', 1920, 1080]];
  const badShots: string[] = [];
  for (const [name, w, h] of HSCREENS)
    for (const view of ['door', 'stage', 'seat'] as HallView[]) {
      const shot = hallShot(view, w / h);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(shot.quaternion);
      const p = shot.position;
      const facing = view === 'stage' ? fwd.z > 0.6 : fwd.z < -0.6;
      if (!inHall([p.x, p.y, p.z], 0.4) || !facing || !(shot.fov > 30 && shot.fov <= 80)) badShots.push(`${name} ${view}`);
      // the LED screen is in the door's and the seat's picture
      if (view !== 'stage') {
        const cam = new THREE.PerspectiveCamera(shot.fov, w / h, 0.1, 80);
        cam.position.copy(p);
        cam.quaternion.copy(shot.quaternion);
        cam.updateMatrixWorld();
        const c = new THREE.Vector3(HALL_SCREEN.x, HALL_SCREEN.y, HALL_SCREEN.z).project(cam);
        if (Math.abs(c.x) > 0.9 || Math.abs(c.y) > 0.9 || c.z > 1) badShots.push(`${name} ${view}: screen off the picture`);
      }
    }
  check('the hall\'s framing: door, stage and seat stand inside the hall on 5 screens, the door and the seat see the LED screen, the stage faces the crowd', badShots.length === 0, badShots.join(', ') || '15 shots');

  // the cost: both tiers, from every shot; the campus asleep (indoor shell) draws nothing meanwhile
  const hallTris: Record<string, number> = {};
  for (const hd of [true, false]) {
    const tier = hd ? 'Full' : 'Fast';
    const hall = createHallScene({ highDetail: hd });
    const meshes = meshesOf(hall.group);
    let lights = 0;
    hall.group.traverse((o) => { if ((o as THREE.Light).isLight) lights++; });
    let worst = { calls: 0, tris: 0, at: '' };
    for (const [name, w, h] of HSCREENS)
      for (const view of ['door', 'stage', 'seat'] as HallView[]) {
        const shot = hallShot(view, w / h);
        const cam = new THREE.PerspectiveCamera(shot.fov, w / h, 0.12, 80);
        cam.position.set(...toHallWorld(shot.position.toArray() as HallV3));
        cam.quaternion.copy(shot.quaternion);
        cam.updateMatrixWorld();
        const c = cost(hall.group, cam);
        if (c.calls > worst.calls || (c.calls === worst.calls && c.tris > worst.tris)) worst = { ...c, at: `${name} ${view}` };
      }
    hallTris[tier] = meshes.reduce((n, m) => n + trisOf(m), 0);
    check(`${tier}: the auditorium is ${meshes.length} draw calls from any shot (${worst.calls} at most), no lights, no shadows cast or taken, every mesh finite`,
      meshes.length <= 6 && worst.calls <= 6 && lights === 0 && meshes.every((m) => !m.castShadow && !m.receiveShadow) &&
      meshes.every((m) => { m.geometry.computeBoundingSphere(); return Number.isFinite(m.geometry.boundingSphere!.radius); }),
      `${meshes.map((m) => `${m.name} ${num(trisOf(m))}`).join(', ')}; worst ${worst.calls} calls, ${num(worst.tris)} triangles at ${worst.at}`);
    // nothing of the hall pokes out of its walls
    const box = new THREE.Box3().setFromObject(hall.group);
    const [ox, , oz] = HALL_ORIGIN;
    check(`${tier}: the auditorium stays inside its own walls and roof`,
      box.min.x >= ox - HALL.w / 2 - 0.01 && box.max.x <= ox + HALL.w / 2 + 0.01 && box.min.z >= oz - 0.01 && box.max.z <= oz + HALL.d + 0.01 && box.min.y >= -0.01 && box.max.y <= HALL.ridgeH + 0.5,
      `x ${box.min.x.toFixed(1)}..${box.max.x.toFixed(1)}, y ${box.min.y.toFixed(1)}..${box.max.y.toFixed(1)}, z ${box.min.z.toFixed(1)}..${box.max.z.toFixed(1)}`);
    hall.dispose();
  }
  check('Fast\'s auditorium is clearly lighter than Full\'s (<= 90% of its triangles), and both are small next to the campus',
    hallTris.Fast <= hallTris.Full * 0.9 && hallTris.Full < 60000, `Full ${num(hallTris.Full)}, Fast ${num(hallTris.Fast)} (${((100 * hallTris.Fast) / hallTris.Full).toFixed(1)}%)`);

  // the rules: a perfect performer passes every act with an S; one who never presses, or presses all the time, does not
  const DAY = '2026-12-21';
  const play = (act: HY.ActId, how: 'perfect' | 'idle' | 'spam' | 'late') => {
    const run = HY.newRun(act, DAY);
    const dt = 1 / 60;
    let frame = 0;
    while (!run.done) {
      if (how === 'perfect') {
        const next = run.cues.findIndex((c, i) => run.judged[i] === null && c.t <= run.t + dt);
        if (next >= 0) HY.press(run, run.cues[next].t);
      } else if (how === 'spam' && frame % 3 === 0) HY.press(run);
      else if (how === 'late') {
        const due = run.cues.findIndex((c, i) => run.judged[i] === null && c.t + 0.12 <= run.t);
        if (due >= 0) HY.press(run, run.t);
      }
      HY.stepRun(run, dt);
      frame++;
    }
    return run;
  };
  const results = HY.ACT_IDS.map((act) => ({ act, perfect: play(act, 'perfect'), idle: play(act, 'idle'), spam: play(act, 'spam'), late: play(act, 'late') }));
  const ruleFaults = results.flatMap(({ act, perfect, idle, spam, late }) => [
    ...(HY.passed(perfect) && HY.letter(perfect) === 'S' && HY.hits(perfect) === perfect.cues.length ? [] : [`${act}: the perfect run ${HY.letter(perfect)}`]),
    ...(HY.passed(idle) ? [`${act}: never pressing passed`] : []),
    ...(HY.passed(spam) ? [`${act}: pressing all the time passed (${Math.round(spam.hype)} hype, ${HY.hits(spam)} hits)`] : []),
    ...(HY.letter(late) === 'S' ? [`${act}: always late still scored an S`] : []),
  ]);
  check('the Hype Stage: a perfect performer passes every act with an S; never pressing, or pressing all the time, fails; always late is never an S', ruleFaults.length === 0,
    ruleFaults.join('; ') || results.map((r) => `${r.act} ${r.perfect.score}`).join(', '));
  const cueFaults = HY.ACT_IDS.flatMap((act) => {
    const cues = HY.cuesFor(act, DAY);
    const gaps = cues.slice(1).map((c, i) => c.t - cues[i].t);
    const same = JSON.stringify(cues) === JSON.stringify(HY.cuesFor(act, DAY));
    const other = JSON.stringify(cues) !== JSON.stringify(HY.cuesFor(act, '2026-12-22'));
    return [
      ...(cues.length >= 18 && cues.length <= 60 ? [] : [`${act}: ${cues.length} cues`]),
      ...(gaps.every((g) => g >= HY.HYPE.minGap - 1e-6) ? [] : [`${act}: two cues closer than ${HY.HYPE.minGap} s`]),
      ...(cues[0].t >= HY.HYPE.travel && cues[cues.length - 1].t <= HY.HYPE.seconds - HY.HYPE.tail ? [] : [`${act}: a cue outside the run`]),
      ...(same && other ? [] : [`${act}: not the same all day, or the same every day`]),
    ];
  });
  check('every act\'s beats: 18 to 60 a run, never closer than a thumb can tap, each seen sliding in, the same for everyone all day and new tomorrow', cueFaults.length === 0, cueFaults.join('; '));

  // the coins: only the activity's own reward, paid once on leaving with an act passed, under its daily limit (progressRules)
  const app = readFileSync('src/App.tsx', 'utf8');
  const sceneSrc = readFileSync('src/core/auditorium/HallWorld.tsx', 'utf8') + readFileSync('src/ui/auditorium/HallOverlay.tsx', 'utf8');
  check('the Hype Stage pays only through the activity\'s reward when the player leaves with an act passed; the hall never pays coins itself',
    /finish\(passedAct \? \{ outcome: 'won', seconds: HYPE\.seconds \} : \{ outcome: 'left' \}\)/.test(app) && !/coins|win\(|gift\(/.test(sceneSrc.replace(/\/\/.*$/gm, '')));
  // the copy: both voices, every act
  const hallCopy = [COPY.general.hall, COPY.local.hall];
  check('the auditorium\'s copy in both voices: every act named and described, the door, the play HUD and the scorecard',
    hallCopy.every((c) => HY.ACT_IDS.every((a) => c.pick.acts[a].name && c.pick.acts[a].line) && c.door.perform && c.card.pass && c.card.fail && c.play.grade.stray) &&
    COPY.general.hall.card.pass !== COPY.local.hall.card.pass);
}

// ================================================================ Gully Cricket: Super Over (overnight Phase 4)
console.log('\n== Gully Cricket: Super Over ==');
{
  const plugin = getActivity(SUPER_OVER_ID);
  check('the Super Over is registered (open, started in person at the stumps, the player waiting beside the strip, a small daily reward) but parked: on the board only with ?cricket=1',
    !!plugin && plugin === superOver && plugin.status === 'open' && plugin.immersive === true && !plugin.hibernate && !!plugin.Scene && !!plugin.Overlay && !!plugin.startsAt &&
    !!plugin.reward && plugin.reward.coins <= 25 && plugin.reward.paidPerDay <= 3 &&
    !boardActivities(devFlagsOf('')).includes(plugin) && boardActivities(devFlagsOf('?cricket=1')).includes(plugin) && !boardActivities(devFlagsOf('?cricket=0&play=hall')).includes(plugin));
  const { x: cx, z: cz, reach } = CRICKET_SPOT;
  const clear = Math.min(...blocking.map((b) => distToSolid(cx, cz, b)));
  check('Bat a Super Over is a dev-only spot (?cricket=1): absent for ordinary players, and where the flag puts it, beside the batter\'s stumps on open ground, clear of every other spot',
    !SPOTS.some((sp) => sp.action === 'cricket') && spotNear(cx, cz) !== 'cricket' && CRICKET_DEV_SPOT.x === cx && CRICKET_DEV_SPOT.z === cz &&
    inWalkable(cx, cz) && clear > 0.3 && SPOTS.every((sp) => Math.hypot(sp.x - cx, sp.z - cz) > sp.reach + reach - 0.5),
    `(${cx.toFixed(1)}, ${cz.toFixed(1)}), ${clear.toFixed(2)} clear`);
  const lensFaults: string[] = [];
  for (const aspect of [390 / 844, 844 / 390, 1920 / 1080]) {
    const sh = overShot(aspect);
    const [ex, ey, ez] = sh.eye;
    if (blocking.some((b) => distToSolid(ex, ez, b) < 0.2 && b.y1 > ey - 0.3 && b.y0 < ey + 0.3)) lensFaults.push(`${aspect.toFixed(2)}: lens in a solid`);
    if (!(ez > STUMPS_NEAR_Z && sh.look[2] < STUMPS_NEAR_Z && sh.look[2] > STUMPS_FAR_Z - 1)) lensFaults.push(`${aspect.toFixed(2)}: not down the strip`);
  }
  check('the Super Over\'s lens stands behind the batter\'s stumps, in the open, looking down the strip on 3 screens', lensFaults.length === 0, lensFaults.join('; '));

  const DAYS = ['2026-12-21', '2026-12-22', '2027-01-01', '2027-02-14'];
  const bat = (day: string, how: 'loft' | 'ground' | 'none' | 'early' | 'late') => {
    const o = SO.newOver(day);
    const dt = 1 / 60;
    for (let n = 0; n < 5000 && o.phase !== 'done'; n++) {
      if (o.phase === 'bowling') {
        const travel = SO.DELIVERY[o.balls[o.ball].kind].travel;
        if ((how === 'loft' || how === 'ground') && o.t + dt >= travel) SO.swing(o, how, travel);
        else if (how === 'early' && o.t >= 0.05) SO.swing(o, 'loft', o.t);
        else if (how === 'late' && o.t >= travel + 0.2) SO.swing(o, 'ground', o.t);
      }
      SO.stepOver(o, dt);
    }
    return o;
  };
  const faults = DAYS.flatMap((day) => {
    const runs = { loft: bat(day, 'loft'), ground: bat(day, 'ground'), none: bat(day, 'none'), early: bat(day, 'early'), late: bat(day, 'late') };
    const { target, balls } = SO.overFor(day);
    return [
      ...(SO.won(runs.loft) && runs.loft.wickets === 0 ? [] : [`${day}: perfect lofts lost`]),
      ...(SO.won(runs.ground) && runs.ground.wickets === 0 ? [] : [`${day}: perfect ground shots lost (${runs.ground.runs}/${target})`]),
      ...(SO.won(runs.none) || SO.won(runs.early) || SO.won(runs.late) ? [`${day}: no swing, a swing at the release or a late one won`] : []),
      ...(runs.none.phase === 'done' && runs.early.phase === 'done' ? [] : [`${day}: an over that never ended`]),
      ...(target >= SO.OVER.target[0] && target <= SO.OVER.target[1] && balls.length === SO.OVER.balls && balls.filter((b) => b.kind === 'yorker').length <= 1 && balls[0].kind !== 'yorker' ? [] : [`${day}: the over is malformed`]),
      ...(JSON.stringify(SO.overFor(day)) === JSON.stringify({ target, balls }) ? [] : [`${day}: not the same all day`]),
    ];
  });
  const loftEdge = SO.judge({ kind: 'medium', onStumps: false, line: 0 }, 'loft', 0.12);
  const groundSafe = [0, 0.04, 0.09, 0.15, 0.3].every((e) => !SO.judge({ kind: 'medium', onStumps: false, line: 0 }, 'ground', e).out);
  check('the Super Over\'s rules: perfect timing chases every day\'s target with either shot; no swing, a swing at the release or a late one never does; a mistimed loft is caught, a ground shot never is',
    faults.length === 0 && loftEdge.label === 'caught' && groundSafe, faults.join('; ') || `${DAYS.length} days`);
  const ovl = readFileSync('src/ui/superOver/SuperOverOverlay.tsx', 'utf8');
  check('the Super Over pays only through the activity\'s reward, on leaving after a won over',
    /onFinish\(overHud\.get\(\)\.wonAny \? \{ outcome: 'won', seconds: OVER\.balls \} : \{ outcome: 'left' \}\)/.test(ovl) && !/coins|gift\(/.test(readFileSync('src/core/activities/superOver/SuperOverScene.tsx', 'utf8')));
  const sc = [COPY.general.superOver, COPY.local.superOver];
  check('the Super Over\'s copy in both voices: the calls, the shots, the lines and the card',
    sc.every((c) => Object.values(c.calls).every(Boolean) && c.ground && c.loft && c.lines.big.length >= 3 && c.lines.out.length >= 3 && c.card.won && c.card.lost) && COPY.general.superOver.ground !== COPY.local.superOver.ground);
}

// ================================================================ Polish pass: the visit counter, the chat's tap-outside, the sleigh sign
console.log('\n== Polish: visits, chat backdrop, sleigh sign ==');
const earlierChecks = [...pending]; // the client test below stubs fetch: it waits for the other async checks, which stub it too
pending.push((async () => {
  await Promise.all(earlierChecks);
  // the endpoint: counts on POST, reads on GET, our pages only (a typed URL reads but never counts), null (200) when Supabase is not there
  const SB = { SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_TESTKEY0000' };
  const at = (method: 'GET' | 'POST', headers: Record<string, string>, host = 'mvit-world.pages.dev') => new Request(`https://${host}/api/visits`, { method, headers });
  const ours = { origin: 'https://mvit-world.pages.dev' };
  let total = 100;
  const rpcs: string[] = [];
  let broken = false;
  const sb = (async (url: string, init: RequestInit) => {
    const name = String(url).split('/rpc/')[1];
    rpcs.push(name);
    if ((init.headers as Record<string, string>).apikey !== SB.SUPABASE_SECRET_KEY) return new Response('{}', { status: 401 });
    if (broken) return new Response('{"message":"function public.increment_visit() does not exist"}', { status: 404 });
    if (name === 'increment_visit') total++;
    return new Response(JSON.stringify(name === 'visit_count' ? String(total) : total), { status: 200 }); // a bigint may come as a string
  }) as unknown as typeof fetch;
  const body = async (r: Promise<Response>) => { const x = await r; return { status: x.status, cache: x.headers.get('cache-control'), json: (await x.json()) as { visits?: unknown; error?: unknown } }; };
  const faults: string[] = [];
  forgetVisits();
  const first = await body(visitsReply(at('POST', ours), SB, sb));
  const second = await body(visitsReply(at('POST', { 'sec-fetch-site': 'same-origin' }), SB, sb));
  const read = await body(visitsReply(at('GET', ours), SB, sb));
  if (first.json.visits !== 101 || second.json.visits !== 102 || read.json.visits !== 102 || first.status !== 200 || first.cache !== 'no-store') faults.push(`count ${JSON.stringify([first.json, second.json, read.json])}`);
  // Preview shares Production's Supabase: a POST there reads, never counts
  forgetVisits();
  const pv = 'preview.mvit-world.pages.dev';
  const pvPost = await body(visitsReply(at('POST', { origin: `https://${pv}` }, pv), SB, sb));
  const pvSame = await body(visitsReply(at('POST', { 'sec-fetch-site': 'same-origin' }, 'e83cb7aa.mvit-world.pages.dev'), SB, sb));
  if (pvPost.status !== 200 || pvPost.json.visits !== 102 || pvSame.json.visits !== 102 || total !== 102) faults.push(`a preview deploy counted (${total})`);
  forgetVisits();
  const typed = await body(visitsReply(at('GET', { 'sec-fetch-site': 'none' }), SB, sb));
  if (typed.status !== 200 || typed.json.visits !== 102) faults.push(`a typed URL cannot read: ${typed.status}`);
  for (const [method, headers, host] of [
    ['POST', { origin: 'https://evil.example' }], ['POST', { 'sec-fetch-site': 'cross-site' }], ['POST', { 'sec-fetch-site': 'none' }], ['POST', {}],
    ['GET', { origin: 'https://evil.example' }], ['GET', { 'sec-fetch-site': 'cross-site' }], ['GET', {}], ['POST', { 'sec-fetch-site': 'same-origin' }, 'evil.example'],
    ['POST', { origin: 'https://mvit-world.pages.dev.evil.example' }],
  ] as Array<['GET' | 'POST', Record<string, string>, string?]>) {
    const r = await body(visitsReply(at(method, headers, host), SB, sb));
    if (r.status !== 403 || 'visits' in r.json) faults.push(`${method} ${JSON.stringify(headers)} ${host ?? ''}: ${r.status}`);
  }
  if (total !== 102) faults.push(`a refused request counted (${total})`);
  forgetVisits();
  const off = await body(visitsReply(at('POST', ours), {}, sb));
  broken = true;
  const unrun = await body(visitsReply(at('POST', ours), SB, sb));
  broken = false;
  if (off.status !== 200 || off.json.visits !== null || unrun.status !== 200 || unrun.json.visits !== null) faults.push(`off ${JSON.stringify(off)}, before 003 ${JSON.stringify(unrun)}`);
  if (rpcs.some((n) => n !== 'increment_visit' && n !== 'visit_count')) faults.push(`called ${rpcs.join(', ')}`);
  if (!['12', '0', 7, '1e3', -1, 1.5, null, {}, '99999999999999999999'].every((v, i) => (readVisits(v) === null) === (i >= 3))) faults.push('readVisits takes a bad total');
  check('/api/visits: POST counts one visit and answers the total, GET reads it, both 200 and never kept; foreign pages and bare requests get 403 and never count; a typed URL reads but never counts; a Preview deploy only reads (it shares the live Supabase); without Supabase or before 003_visits.sql the total is null, still 200',
    faults.length === 0, faults.slice(0, 4).join('; ') || `101, 102, read 102, ${rpcs.length} calls`);

  // the client: once a session it counts, a refresh in the same tab only reads, nothing asked off our hosts, a null total stays hidden
  const realFetch = globalThis.fetch;
  const g = globalThis as Record<string, unknown>;
  const had = { location: g.location, sessionStorage: g.sessionStorage };
  const bag = new Map<string, string>();
  const methods: string[] = [];
  let answer: unknown = { visits: 101 };
  const clientFaults: string[] = [];
  try {
    g.sessionStorage = { getItem: (k: string) => bag.get(k) ?? null, setItem: (k: string, v: string) => void bag.set(k, v) };
    (globalThis as any).fetch = (url: unknown, init?: RequestInit) => {
      if (String(url) !== '/api/visits') return realFetch(url as RequestInfo, init);
      methods.push(init?.method ?? 'GET');
      return Promise.resolve(new Response(JSON.stringify(answer), { status: 200 }));
    };
    const settle = async () => { for (let k = 0; k < 6; k++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 5)); };
    const load = async (host: string, search = '') => { g.location = { hostname: host, search }; forgetVisitsAsk(); visits.set(null); loadVisits(); loadVisits(); await settle(); return visits.get(); };
    answer = { visits: null };
    const hidden = await load('preview.mvit-world.pages.dev');
    answer = { visits: 101 };
    const firstLoad = await load('preview.mvit-world.pages.dev');
    const refresh = await load('preview.mvit-world.pages.dev');
    const local = await load('localhost');
    const wrangler = await load('localhost', '?visits=1');
    if (hidden !== null) clientFaults.push('a null total shows');
    if (firstLoad !== 101 || refresh !== 101) clientFaults.push(`totals ${firstLoad}, ${refresh}`);
    // before 003 the tab was not marked, so it counted again once the counter answered; then the refresh only read
    if (methods.join(',') !== 'POST,POST,GET,GET') clientFaults.push(`asked ${methods.join(',')}`);
    if (local !== null || wrangler !== 101) clientFaults.push(`vite dev ${local}, wrangler with ?visits=1 ${wrangler}`);
  } finally {
    (globalThis as any).fetch = realFetch;
    g.location = had.location;
    g.sessionStorage = had.sessionStorage;
  }
  check('the game counts a visit once per browser session (sessionStorage) and a refresh in the same tab only reads; it asks only on our Pages hosts (or ?visits=1), and a null total never shows',
    clientFaults.length === 0, clientFaults.join('; ') || 'POST once, then GET');
})());
{
  // the migration: idempotent, seeded at 100 once, an atomic SECURITY DEFINER increment, the service role only
  const sql = readFileSync('supabase/003_visits.sql', 'utf8');
  check('supabase/003_visits.sql: site_stats created if missing, campus_visits seeded at 100 ON CONFLICT DO NOTHING (never reset), increment_visit() one atomic SECURITY DEFINER upsert, EXECUTE only for the service role',
    /create table if not exists public\.site_stats \(\s*key text primary key,\s*count bigint not null default 0/.test(sql) &&
    /values \('campus_visits', 100\) on conflict \(key\) do nothing;/.test(sql) &&
    /create or replace function public\.increment_visit\(\)\s*returns bigint[\s\S]*?security definer\s*set search_path = ''[\s\S]*?on conflict \(key\) do update set count = s\.count \+ 1[\s\S]*?returning s\.count;/.test(sql) &&
    /revoke execute on function public\.increment_visit\(\) from public, anon, authenticated;/.test(sql) && /revoke execute on function public\.visit_count\(\) from public, anon, authenticated;/.test(sql) &&
    /alter table public\.site_stats enable row level security;/.test(sql) && /revoke all on public\.site_stats from anon, authenticated;/.test(sql) &&
    !/drop |delete |truncate |update public\.site_stats/i.test(sql));
  // no badge service, and the pill is plain HTML: its client never names a host
  const client = ['src/core/data/visits.ts', 'src/ui/VisitPill.tsx', 'src/ui/title/TitleScreen.tsx', 'index.html'].map((p) => readFileSync(p, 'utf8')).join('\n');
  check('the visit pill makes no third-party request (no komarev, hits or badge host; only our /api/visits) and draws no mesh',
    !/komarev|hits\.|shields\.io|visitor-badge|counterapi|https?:\/\/(?!mvit-world)/i.test(readFileSync('src/core/data/visits.ts', 'utf8') + readFileSync('src/ui/VisitPill.tsx', 'utf8')) &&
    !/komarev|visitor-badge|hits\.seeyoufarm/i.test(client) && !/three|@react-three/.test(readFileSync('src/ui/VisitPill.tsx', 'utf8')) &&
    /<VisitPill \/>/.test(readFileSync('src/ui/title/TitleScreen.tsx', 'utf8')));

  // the chat card closes on a tap outside it: a full-screen layer under the card takes the press (down, up, the click), presses on the card
  // never reach it, and it lies over the thumb stick and the canvas
  const chat = readFileSync('src/ui/chat/ChatSheet.tsx', 'utf8');
  const css = readFileSync('src/index.css', 'utf8');
  const layer = /<div\s+data-ui-control="true"\s+aria-hidden="true"\s+className="chat-backdrop"\s+onPointerDown=\{swallow\}\s+onPointerUp=\{swallow\}\s+onTouchStart=\{swallow\}[\s\S]*?onClick=\{\(e\) => \{\s*e\.stopPropagation\(\);\s*onClose\(\);/.test(readFileSync('src/ui/chat/ChatForm.tsx', 'utf8'));
  const before = [chat, readFileSync('src/ui/chat/RoomChat.tsx', 'utf8')].every((c) => c.indexOf('<ChatBackdrop onClose={onClose} />') > 0 && c.indexOf('<ChatBackdrop') < c.indexOf('className="chat-sheet'));
  const z = (sel: string) => [...css.matchAll(new RegExp(`\\${sel} \\{[^}]*?z-index: (\\d+)`, 'g'))].map((m) => Number(m[1]));
  const [bz, sz] = [z('.chat-backdrop'), z('.chat-sheet')];
  check('both chats close on a tap or click outside its card: a transparent full-screen layer just under the card swallows the press, so the thumb stick, camera, a player pick or the world never get it',
    layer && before && bz.length === 2 && sz.length === 2 && bz.every((v, i) => v <= sz[i] && v > 30) && /\.chat-backdrop \{\s*position: fixed;\s*inset: 0;/.test(css) && /pointer-events: auto/.test(css.slice(css.indexOf('.chat-backdrop {'), css.indexOf('.chat-backdrop {') + 200)),
    `layer z ${bz.join('/')}, card z ${sz.join('/')}`);

  // the sleigh's sign: one line that ellipsises inside the middle of the screen, and never above the HUD's status strip
  const sign = readFileSync('src/seasons/christmas/SleighLayer.tsx', 'utf8');
  const signCss = css.slice(css.indexOf('.sleigh-sign {'), css.indexOf('.sleigh-sign {') + 600);
  check('the sleigh\'s sign by APJ Space never reaches the top-right HUD: capped width with an ellipsis (narrower on a 360-430 px tall landscape phone), placed no higher than under the status strip',
    /className="name-plate sleigh-sign"/.test(sign) && /calculatePosition=\{signPlace\}/.test(sign) && /hud-top-strip/.test(sign) && /Math\.max\(/.test(sign) &&
    /max-width: min\(56vw, 420px\);\s*overflow: hidden;\s*text-overflow: ellipsis;/.test(signCss) && /max-height: 430px\)[\s\S]*?max-width: min\(40vw, 300px\)/.test(signCss));
}

// ================================================================ New Year 2027 (seasons/newYear, docs/NEW_YEAR_PLAN.md)
console.log('\n== New Year 2027 ==');
{
  const IST = 5.5 * 3600e3;
  const at = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s) - IST;
  // ---- when: the phases by IST, the year computed, on from Dec 30 and off from Jan 3
  const phases: Array<[number, NyPhase]> = [
    [at(2026, 12, 23), 'off'], [at(2026, 12, 29, 23, 59, 59), 'off'], [at(2026, 12, 30), 'eve'], [at(2026, 12, 31, 18), 'eve'],
    [at(2026, 12, 31, 23, 58, 59), 'eve'], [at(2026, 12, 31, 23, 59), 'countdown'], [at(2026, 12, 31, 23, 59, 59), 'countdown'], [at(2027, 1, 1), 'midnight'],
    [at(2027, 1, 1, 0, 2, 59), 'midnight'], [at(2027, 1, 1, 0, 3), 'day1'], [at(2027, 1, 2, 23, 59, 59), 'day1'], [at(2027, 1, 3), 'off'], [at(2027, 6, 1), 'off'],
  ];
  const wrong = phases.filter(([t, p]) => nyPhaseAt(t) !== p).map(([t, p]) => `${new Date(t + IST).toISOString().slice(5, 19)} ${nyPhaseAt(t)}, not ${p}`);
  const years = nyYear(at(2026, 12, 31, 20)) === 2027 && nyYear(at(2027, 1, 1, 12)) === 2027 && nyYear(at(2027, 12, 31, 20)) === 2028 && nyTarget(at(2026, 12, 31, 23)) === at(2027, 1, 1);
  // the season and the party turn on and off at the same second, in every year
  const sameEdges = [2026, 2027, 2030].every((y) => [at(y, 12, 29, 23, 59, 59), at(y, 12, 30), at(y, 12, 31, 20), at(y + 1, 1, 1), at(y + 1, 1, 2, 23, 59, 59), at(y + 1, 1, 3)].every((t) => (seasonOn(new Date(t)) === 'newyear') === nyLive(nyPhaseAt(t))));
  check('New Year runs by itself in IST: on at Dec 30 00:00 as Christmas goes, the ring the last minute, HAPPY NEW YEAR and the grand show for 3 minutes, then on to the end of Jan 2; nothing from Jan 3',
    wrong.length === 0 && years && sameEdges && nySecondsLeft(at(2026, 12, 31, 23, 59, 30)) === 30 && nyLive('eve') && nyLive('day1') && !nyLive('off'), wrong.join('; ') || '2027, then 2028 next December');

  // ---- the shows: every quarter hour at night (18:00 to 05:59), but 23:45 on the eve; the grand one at midnight; the World Countdown's by day
  const quarter = (h: number, mi: number, d = 31, mo = 12, y = 2026) => showBeginsAt(at(y, mo, d, h, mi));
  const showFaults: string[] = [];
  for (const [h, mi, want] of [[18, 0, true], [18, 15, true], [21, 30, true], [23, 30, true], [23, 45, false], [17, 45, false]] as const) if (quarter(h, mi) !== want) showFaults.push(`eve ${h}:${mi}`);
  for (const [h, mi, want] of [[0, 15, true], [3, 0, true], [5, 45, true], [6, 0, true], [6, 15, false], [12, 0, true], [12, 15, false], [17, 30, true], [17, 45, false], [18, 0, true], [23, 45, true]] as const) if (quarter(h, mi, 1, 1, 2027) !== want) showFaults.push(`Jan 1 ${h}:${mi}`);
  for (const [d, h, mi, want] of [[29, 21, 0, false], [30, 0, 15, true], [30, 12, 0, false], [30, 23, 45, true], [31, 3, 0, true]] as const) if (quarter(h, mi, d) !== want) showFaults.push(`Dec ${d} ${h}:${mi}`);
  if (!quarter(18, 0, 2, 1, 2027) || quarter(0, 15, 3, 1, 2027) || showBeginsAt(at(2026, 12, 31, 20, 7)) || !showBeginsAt(at(2026, 6, 1, 12, 15), true)) showFaults.push('off days, odd minutes or the preview');
  const grand = showAt(at(2027, 1, 1, 0, 0, 10));
  const mini = showAt(at(2026, 12, 31, 21, 0, 20));
  if (!grand?.grand || grand.seconds !== NY.grand || !mini || mini.grand || mini.seconds !== NY.show || showAt(at(2026, 12, 31, 21, 0, 45)) !== null || showAt(at(2027, 1, 1, 12, 15, 5)) !== null) showFaults.push('showAt');
  if (nextShow(at(2026, 12, 31, 23, 50)) !== at(2027, 1, 1) || nextShow(at(2026, 12, 31, 21, 1)) !== at(2026, 12, 31, 21, 15)) showFaults.push('nextShow');
  // ≤ 3 bursts begin in any second; shells stay over the campus core and high over the Red Tower's top; the same show on every screen
  let busiest = 0;
  let bursts = 0;
  for (const [start, isGrand] of [[at(2027, 1, 1), true], [at(2026, 12, 31, 21), false], [at(2026, 12, 31, 18), false], [at(2027, 1, 1, 22, 15), false]] as const) {
    const shells = showShells(start, isGrand);
    bursts += shells.length;
    for (const s of shells) busiest = Math.max(busiest, shells.filter((o) => o.launch + o.rise >= s.launch + s.rise && o.launch + o.rise < s.launch + s.rise + 1).length);
    if (JSON.stringify(shells) !== JSON.stringify(showShells(start, isGrand))) showFaults.push('a show differs between two screens');
    if (shells.some((s) => s.y < SHOW_SKY.floor || s.y > 50 || s.rise !== SHELL_RISE || s.size >= 10 || Math.hypot(s.x - 4, s.z + 2) > 60)) showFaults.push('a shell out of the sky box');
    if (shells.length < (isGrand ? 150 : 20)) showFaults.push(`only ${shells.length} shells`);
  }
  check('fireworks every 15 minutes on all four nights, by day only for the World Countdown\'s half hours (never at 23:45 on the eve: midnight stays special), the grand show at midnight; never more than three bursts a second, the same show on every screen',
    showFaults.length === 0 && busiest <= SHOW_SKY.perSecond, showFaults.join('; ') || `${bursts} bursts in four shows, at most ${busiest} in a second`);

  // ---- the flags and the clock
  const load = at(2026, 6, 10, 15);
  const cd = new NyClock(readNyFlags('?newyear=1&nycountdown=1'), load);
  const ring = cd.at(load + 5000);
  const mid = cd.at(load + 31_000);
  const sh = new NyClock(readNyFlags('?newyear=1&nyshow=15'), load);
  const s0 = sh.at(load);
  const prev = new NyClock(readNyFlags('?newyear=1'), load).at(load);
  const off = new NyClock(readNyFlags('?newyear=0'), at(2026, 12, 31, 21)).at(at(2026, 12, 31, 21));
  const flagsOk = ring.phase === 'countdown' && Math.round(ring.secondsLeft) === 25 && mid.phase === 'midnight' && mid.show?.grand === true && s0.show !== null && s0.showT === 15 && prev.phase === 'eve' && prev.live && prev.preview &&
    off.phase === 'off' && readNyFlags('?nyshow=15').force === 'on' && readNyFlags('').force === null && readNyFlags('?nyshow=99').show === NY.show - 1 && readNyFlags('?newyear=1&nyshow=5&nyfreeze=1').freeze &&
    requestedSeason('?newyear=1', new Date(load), undefined, true) === 'newyear' && requestedSeason('?nycountdown=1', new Date(load), undefined, true) === 'newyear' && requestedSeason('', new Date(load), undefined, true) === 'default' &&
    nyPreview(readNyFlags('?nyshow=3')) && !nyPreview(readNyFlags('?newyear=0')) && !nyPreview(readNyFlags('?newyear=soon'));
  const clockOk = offsetFrom(new Date(load + 60_000).toUTCString(), load, load + 200) !== null && Math.abs(offsetFrom(new Date(load + 60_000).toUTCString(), load, load + 200)! - 60_000) < 1500 &&
    offsetFrom(new Date(load).toUTCString(), load, load + 100) === 0 && offsetFrom(null, load, load) === null && offsetFrom(new Date(load).toUTCString(), load, load + 5000) === null;
  check('?newyear=1 previews the party any day (the New Year campus), &nycountdown=1 plays the last 30 s and midnight, &nyshow=N a mini-show from second N; the server\'s Date fixes a phone clock that is off',
    flagsOk && clockOk, `countdown ${Math.round(ring.secondsLeft)} s left, then ${mid.phase}; show at ${s0.showT} s`);

  // ---- the instances: all in the Christmas lights' one draw call; Fast a real subset; Full's sized pools
  const { fast: nyFast, extra: nyExtra } = newYearBulbs(2027);
  const xmasCount = fairyBulbs(CAMPUS_ANCHORS).length + SPARKS.length;
  const fullTier = nyTiers.full;
  const fastTier = nyTiers.fast;
  const decoded = [...nyFast, ...nyExtra].map((b) => ({ kind: Math.floor(b.wake + 0.001), slot: Math.round((b.wake - Math.floor(b.wake + 0.001)) * 100) }));
  const poolOf: Record<number, number> = { [NY_KIND.lantern]: NY_POOLS.lantern.full, [NY_KIND.shell]: SHELL_SLOTS, [NY_KIND.chakkar]: NY_POOLS.chakkar.full, [NY_KIND.pot]: NY_POOLS.pot.full, [NY_KIND.sparkler]: NY_POOLS.sparkler.full };
  const slotsOk = decoded.every((d) => d.kind === NY_KIND.year || d.kind === NY_KIND.ring ? d.slot === 0 : d.slot >= 0 && d.slot < poolOf[d.kind]);
  const fastSlots = nyFast.filter((b) => b.wake > 4.5 && b.wake < 10).map((b) => Math.round((b.wake % 1) * 100));
  const subset = nyFast.every((b) => b.wake >= 10 || Math.round((b.wake % 1) * 100) < (b.wake < 6 ? NY_POOLS.lantern.fast : b.wake < 7 ? 99 : b.wake < 8 ? NY_POOLS.chakkar.fast : b.wake < 9 ? NY_POOLS.pot.fast : NY_POOLS.sparkler.fast));
  const instOk = meshesOf(fullTier).length === 1 && fullTier.count === xmasCount + nyFast.length + nyExtra.length && fastTier.count === xmasCount + nyFast.length && fullTier.name === 'fairy-lights' && !fullTier.castShadow &&
    yearBulbs(2027).length > 40 && ringBulbs().length === COUNTDOWN_RING.count && fastSlots.length > 0 && subset && slotsOk && christmas.lights.count === xmasCount && christmas.lights.userData.newYear.year === 0;
  // the New Year campus itself (Dec 30 to Jan 2, without the tree): the roof's lights and the party, one mesh, one call
  const roofOnly = roofBulbs(CAMPUS_ANCHORS).length + SPARKS.length;
  const [ownFull, ownFast] = [createNewYearMesh(CAMPUS_ANCHORS, true, 2027), createNewYearMesh(CAMPUS_ANCHORS, false, 2027)];
  const ownOk = ownFull.count === roofOnly + nyFast.length + nyExtra.length && ownFast.count === roofOnly + nyFast.length && !ownFull.castShadow && ownFull.children.length === 0 && ownFull.count < fullTier.count;
  check('New Year draws one call in all, and none of its own inside Christmas: every lantern, shell, rocket, chakkar, pot, sparkler, the 2027 bulbs and the 60-bulb ring are instances of the Christmas lights, Fast a real subset of Full\'s',
    instOk && ownOk, `${nyFast.length + nyExtra.length} instances in Full, ${nyFast.length} in Fast; ${num(trisOf(fullTier) - trisOf(christmas.lights))} triangles more in Full`);

  // ---- the shader: the uniforms fit an old phone's 128 vertex vectors, and every New Year uniform is declared and given
  const mat = fullTier.material as THREE.ShaderMaterial;
  const declared = [...mat.vertexShader.matchAll(/uniform\s+(float|vec2|vec3|vec4|mat3|mat4)\s+(\w+)(?:\[(\d+)\])?;/g)];
  const vectors = declared.reduce((n, m) => n + (m[1] === 'mat4' ? 4 : m[1] === 'mat3' ? 3 : 1) * Number(m[3] ?? 1), 0) + 4 * 4 + 3 + 2; // three's own: four mat4, the normal matrix, the camera
  const given = declared.every((m) => m[2] in mat.uniforms && (!m[3] || (Array.isArray(mat.uniforms[m[2]].value) && mat.uniforms[m[2]].value.length === Number(m[3]))));
  const balanced = [mat.vertexShader, mat.fragmentShader].every((s) => s.split('{').length === s.split('}').length && s.split('(').length === s.split(')').length);
  const nyVaryings = ['vKind', 'vRole'].every((v) => mat.vertexShader.includes(`varying float ${v};`) && mat.fragmentShader.includes(`varying float ${v};`));
  check('the lights\' shader keeps under 128 vertex uniform vectors with New Year in (an old phone\'s floor), every uniform declared is given, its braces balance',
    vectors < 128 && given && balanced && nyVaryings && !/\$\{/.test(mat.vertexShader), `${vectors} vectors, ${declared.length} uniforms`);

  // ---- from eye level: the follow camera standing at each celebration spot, with the sky look (as Player.tsx draws it), has the show in frame
  const follow = (x: number, z: number, yaw: number, sky: boolean) => {
    const r = new ViewRig('third');
    if (sky) for (let i = 0; i < 60 * 8; i++) r.gaze(1 / 60, SKY_LOOK.pitch, SKY_LOOK.rate);
    const p = { ...r.update(1 / 60, 1.95) };
    const centre = new THREE.Vector3(x, 0.9, z);
    const cam = new THREE.PerspectiveCamera(p.fov, 1.95, 0.25, 900);
    viewPositionOf(cam.position, centre, yaw, p);
    const reach = Math.hypot(cam.position.x - x, cam.position.z - z);
    const aim = aimHeight('third', p.dist, reach, false);
    cam.lookAt(viewAim(new THREE.Vector3(), centre, yaw, p, aim.y, p.ahead * (1 - aim.wide)));
    const tilt = skyTiltOf(p);
    if (tilt > 1e-4) cam.rotateX(tilt);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  };
  const shellsSeen = (sky: boolean) => {
    const shells = showShells(at(2026, 12, 31, 21), false);
    const per: string[] = [];
    let least = 1;
    let sum = 0;
    for (const s of NY_SPOTS) {
      const [x, z] = [s.x + (s.r0 + s.r1) / 2, s.z];
      let seen = 0;
      for (let k = 0; k < 8; k++) {
        const f = follow(x, z, (k / 8) * Math.PI * 2, sky);
        seen += shells.filter((b) => f.containsPoint(new THREE.Vector3(b.x, b.y, b.z))).length / shells.length;
      }
      least = Math.min(least, seen / 8);
      sum += seen / 8;
      per.push(`${s.id} ${Math.round((seen / 8) * 100)}%`);
    }
    return { least, mean: sum / NY_SPOTS.length, per };
  };
  const level = shellsSeen(false);
  const up = shellsSeen(true);
  // the tower's year and ring from the courtyard and the gate, facing it
  const towerSeen = [[0, 6.8], [0, 16.2]].every(([x, z]) => {
    const f = follow(x, z, 0, true);
    return f.containsPoint(new THREE.Vector3(COUNTDOWN_RING.r * 0 + ROTUNDA_SPEC.position[0], COUNTDOWN_RING.y, ROTUNDA_SPEC.position[2] + COUNTDOWN_RING.r)) && f.containsPoint(new THREE.Vector3(YEAR_SIGN.x, YEAR_SIGN.bottom + 1, YEAR_SIGN.z));
  });
  // and nothing of the tower is in front of it: from eye level the lowest row clears the halo's front edge
  const [ringY, ringFront] = [COUNTDOWN_RING.y, ROTUNDA_SPEC.position[2] + COUNTDOWN_RING.r];
  const overEdge = [2, 10, 16.2, 27, 46, 60].every((z) => {
    const k = (z - ringFront) / (z - YEAR_SIGN.z);
    return 1.7 + (YEAR_SIGN.bottom - 1.7) * k > ringY + 0.25;
  });
  // a lantern of one's own: in frame for its first seconds from every way the player faces
  let lanternMiss = 0;
  for (const s of NY_SPOTS)
    for (let k = 0; k < 8; k++) {
      const yaw = (k / 8) * Math.PI * 2;
      const x = s.x + (s.r0 + s.r1) / 2;
      const f = follow(x, s.z, yaw, true);
      for (const t of [1, 2, 3, 4]) if (!f.containsPoint(new THREE.Vector3(...lanternAt(t, x, LANTERN.from, s.z)))) lanternMiss++;
    }
  check('from eye level at every celebration spot the sky look puts the show in the frame (the level follow view sees its bottom edge at best), the 2027 bulbs and the ring face the courtyard and the gate, a lantern stays in view as it rises',
    up.least >= 0.2 && up.mean >= 0.3 && up.mean > level.mean * 1.5 && towerSeen && overEdge && lanternMiss === 0,
    `with the sky look ${up.per.join(', ')}; level ${level.per.join(', ')}; tower ${towerSeen}, over its edge ${overEdge}; lantern misses ${lanternMiss}`);
  // the sky look: on with a show or one's own lantern, off once a hand moves the camera, never pulling past the follow view's range
  skyLook.hold = false;
  skyLook.until = 0;
  skyLook.handAt = -1e9;
  lookUp(9, 1000);
  const wantOwn = skyLookWanted(5000) && !skyLookWanted(11_000);
  skyLook.handAt = 6000;
  const handWins = !skyLookWanted(7000);
  skyLook.hold = true;
  lookUp(0, 8000);
  const holdOk = skyLookWanted(20_000);
  skyLook.hold = false;
  const rr = new ViewRig('third');
  for (let i = 0; i < 600; i++) rr.gaze(1 / 60, -5, SKY_LOOK.rate);
  const pitchNow = rr.update(1 / 60, 1.6).pitch;
  check('the sky look eases the follow camera up while it stands still (a show, the countdown, one\'s own lantern), a drag takes over, walking levels it',
    wantOwn && handWins && holdOk && Math.abs(pitchNow - VIEW_MODES.third.pitchRange[0]) < 1e-3 && pitchNow >= VIEW_MODES.third.pitchRange[0] && /rig\.gaze\(dt, SKY_LOOK\.pitch, SKY_LOOK\.rate\)/.test(readFileSync('src/core/controller/Player.tsx', 'utf8')) && /!calm && spawned/.test(readFileSync('src/core/controller/Player.tsx', 'utf8')));

  // ---- where: the celebration spots are open ground in the Christmas zone; a cracker goes down in front, in the ring, clear of everybody
  const spotFaults: string[] = [];
  for (const s of NY_SPOTS) {
    if (Math.hypot(s.x - CHRISTMAS_ZONE.x, s.z - CHRISTMAS_ZONE.z) > CHRISTMAS_ZONE.radius + 30) spotFaults.push(`${s.id} far from the zone`);
    for (let k = 0; k < 32; k++)
      for (const r of [s.r0 + 0.25, (s.r0 + s.r1) / 2, s.r1 - 0.25]) {
        const a = (k / 32) * Math.PI * 2;
        const hit = hitAt(s.x + Math.cos(a) * Math.max(0, r), s.z + Math.sin(a) * Math.max(0, r), 0.3);
        if (hit) spotFaults.push(`${s.id}: ${hit} at ${Math.round((a * 180) / Math.PI)} deg r ${r.toFixed(1)}`);
      }
  }
  const c0 = crackerSpot(0, 7, 0, [[0, 7]]);
  const crowdAround = Array.from({ length: 24 }, (_, i) => [Math.cos(i / 3.8) * (1 + (i % 4) * 0.5), 7 + Math.sin(i / 3.8) * (1 + (i % 4) * 0.5)] as [number, number]);
  const crackersOk = c0 !== null && Math.abs(Math.hypot(c0[0], c0[1] - 7) - CRACKER.ahead) < 0.4 && nySpotAt(c0[0], c0[1])?.id === 'courtyard' && crackerSpot(0, 30, 0, [[0, 30]]) === null &&
    crackerSpot(0, 7, 0, [[0, 7], ...crowdAround]) === null && crackerSpot(33.8 + 4.4, -6.9, Math.PI / 2, [[38.2, -6.9]])!.every(Number.isFinite) && nySpotAt(33.8 + 3, -6.9)?.id === 'apj' && nySpotAt(33.8, -6.9) === null;
  check('the four celebration spots (APJ Space, the courtyard\'s brick ring, the gate apron, the globe\'s plaza) are open ground by the Christmas zone; a cracker goes down in front, inside the ring, never on anybody',
    spotFaults.length === 0 && crackersOk, spotFaults.slice(0, 4).join('; ') || `${NY_SPOTS.length} spots`);

  // ---- the limits and the pools: a burst of taps never floods the sky; a full pool recycles its oldest
  const lim = new NyLimiter();
  const goes = [0, 5, 20, 40, 41, 61, 80, 100].map((t) => lim.take('lantern', t));
  const lim2 = new NyLimiter();
  const ground = [lim2.take('chakkar', 0), lim2.take('pot', 3), lim2.take('pot', 6), lim2.take('rocket', 6), lim2.take('rocket', 8), lim2.take('rocket', 10)];
  const pool = new SlotPool(3);
  const slots = [0, 1, 2, 3, 70].map((t) => pool.claim(t, 60));
  const lifeOk = lanternUp(30, LANTERN.from) && !lanternUp(LANTERN.life, LANTERN.from) && lanternAt(40, 0, 2, 0)[1] < LANTERN.ceiling && lanternAt(10, 0, 2, 0)[1] > 8;
  check('a player\'s lanterns go one every 20 s and three a minute at most, crackers one every 6 s, rockets one every 4 s; a full pool recycles its oldest slot; a lantern climbs and is gone after a minute',
    goes.join() === 'true,false,true,true,false,true,false,true' && ground.join() === 'true,false,true,true,false,true' && slots.join() === '0,1,2,0,0' && lifeOk && NY_LIMITS.ownLanterns === 3,
    `lanterns ${goes.map((g) => (g ? 1 : 0)).join('')}`);

  // ---- the acts and the sparkler bit: numbers, never typed text, in both voices; older clients drop them
  const nyActs = [...Array.from({ length: NY_WISHES }, (_, i) => NY_LANTERN_ACT + i), NY_CRACKER_ACT.chakkar, NY_CRACKER_ACT.pot, NY_CRACKER_ACT.rocket, ...Array.from({ length: NY_CHEERS }, (_, i) => NY_CHEER_ACT + i)];
  const lines = [COPY.general, COPY.local].flatMap((c) => nyActs.map((a) => actLine(c.person, a)));
  const sp = readPose(packPose(1, 0, 2, 0.5, false, false, null, null, false, false, -1, true))!;
  const spRide = packPose(1, 0, 2, 0.5, false, false, null, null, true, false, -1, true);
  const live = new LiveCrowd();
  live.roster([{ id: 'p1', card: readCard({ name: 'Divya', dept: 'CSE' }) }]);
  live.place('p1', sp);
  const actsOk = nyActs.every((a) => readAct(a) === a) && LAST_ACT === 30 && lines.every((l) => l.length > 0 && l.length <= 34 && !/undefined/.test(l)) && (sp[4] & SPARKLER) !== 0 && (spRide[4] & SPARKLER) === 0 &&
    live.people.get('p1')!.sparkler && ((sp[4] & 4194303) & SPARKLER) === 0 && lines.some((l) => l.includes('2027'));
  check('lanterns (one act per wish), chakkar, flower pot, rocket and the two cheers are acts 20 to 30; a sparkler in hand is a pose bit (never on a cycle or the sleigh); older clients drop both; every bubble reads in both voices',
    actsOk, `${nyActs.length} acts, e.g. "${lines[0]}" / "${lines[nyActs.length]}"`);
  // the sparkler's crackle is at the right hand, in front of the body
  const tip = sparklerTip(0, 0, 0, 0);
  check('a sparkler burns at the right hand, at chest height, a little in front of the body', tip[0] > 0.2 && tip[2] < -0.2 && tip[1] > 1 && tip[1] < 1.6);

  // ---- the copy, the day's first lantern, the HUD
  const voices = [COPY.general, COPY.local];
  const copyOk = voices.every((c) => c.person.ny.wishes.length === NY_WISHES && c.person.ny.cheers.length === NY_CHEERS && c.hud.spots.celebrate.length <= 18 && c.newYear.chip(countdownText(2520), 2027).includes('42:00') &&
    /Pondicherry/.test(c.newYear.chip('42:00', 2027)) && c.newYear.chip('42:00', 2027).length <= 42 && /Pondicherry.*MVIT/.test(c.newYear.home) && /Pondicherry/.test(c.newYear.card.body) &&
    c.newYear.card.title(2027) === 'HAPPY NEW YEAR 2027' && c.newYear.stamp(2027, 'APJ Space').includes('2027') && c.newYear.lanterns(12).includes('12') && Object.values(c.newYear).every((v) => typeof v !== 'string' || v.trim().length > 0)) &&
    COPY.general.person.ny.wishes.join() !== COPY.local.person.ny.wishes.join();
  const app = readFileSync('src/App.tsx', 'utf8');
  const payOk = FESTIVE_PAY.lantern.coins === 10 && FESTIVE_PAY.lantern.paidPerDay === 1 && FESTIVE_PAY.lantern.id === 'ny-lantern' && /gift\(day, FESTIVE_PAY\.lantern\)/.test(app) &&
    /dogNear \? 'pat' : nyOn && nySpot && !seat && !nearestNpc \? 'celebrate' : null/.test(app);
  const nySrc = ['src/seasons/newYear/schedule.ts', 'src/seasons/newYear/sky.ts', 'src/seasons/newYear/nyLights.ts', 'src/seasons/newYear/bridge.ts', 'src/seasons/newYear/index.tsx', 'src/seasons/newYear/NewYearLayer.tsx', 'src/ui/festive/CelebrateBar.tsx', 'src/ui/festive/NewYearCountdown.tsx', 'src/core/net/serverClock.ts', 'src/core/data/lanterns.ts', 'src/core/controller/skyLook.ts'].map((p) => readFileSync(p, 'utf8')).join('\n');
  const cleanOk = !/https?:\/\//.test(nySrc) && !/votes|VOTES|\/api\/votes|localStorage\.setItem\('mvit-vote/.test(nySrc) && !/new THREE\.(Mesh|Points|Line|InstancedMesh)\(/.test(nySrc) && !/CanvasTexture|createElement\('canvas'\)/.test(nySrc);
  const m0 = new NyClock(readNyFlags('?newyear=1'), load).at(load);
  const chipOk = chipFor(new NyClock(readNyFlags(''), at(2026, 12, 31, 23, 20)).at(at(2026, 12, 31, 23, 20)))?.kind === 'count' && chipFor(new NyClock(readNyFlags(''), at(2026, 12, 31, 21, 5)).at(at(2026, 12, 31, 21, 5)))?.kind === 'show' &&
    chipFor(new NyClock(readNyFlags(''), at(2026, 12, 31, 20, 0, 10)).at(at(2026, 12, 31, 20, 0, 10))) === null && !new NyClock(readNyFlags(''), at(2026, 12, 29)).at(at(2026, 12, 29)).live && chipFor(new NyClock(readNyFlags(''), at(2026, 12, 29)).at(at(2026, 12, 29))) === null && m0.live;
  check('🎆 Celebrate is the action slot\'s last choice at a spot (a student to talk to comes first); the day\'s first lantern pays 10 Canteen Coins once a day with no vote or KV write; no URL, mesh or canvas in New Year\'s code; the chip shows the countdown from 23:00, else the next show',
    copyOk && payOk && cleanOk && chipOk, `copy ${copyOk}, pay ${payOk}, clean ${cleanOk}, chip ${chipOk}`);
}

console.log('\n== New Year: lanterns tonight (functions/api/lanterns.ts, 004_lanterns.sql) ==');
const beforeLanterns = [...pending];
pending.push((async () => {
  await Promise.all(beforeLanterns);
  const IST = 5.5 * 3600e3;
  const eve = Date.UTC(2026, 11, 31, 21) - IST;
  const june = Date.UTC(2026, 5, 1, 12) - IST;
  const SB = { SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_TESTKEY0000' };
  const req = (method: 'GET' | 'POST', headers: Record<string, string>, host = 'mvit-world.pages.dev') => new Request(`https://${host}/api/lanterns`, { method, headers });
  const ours = (ip: string) => ({ origin: 'https://mvit-world.pages.dev', 'cf-connecting-ip': ip });
  let released = 0;
  let broken = false;
  const years: unknown[] = [];
  const sb = (async (url: string, init: RequestInit) => {
    const name = String(url).split('/rpc/')[1];
    years.push(JSON.parse(String(init.body)).p_year);
    if ((init.headers as Record<string, string>).apikey !== SB.SUPABASE_SECRET_KEY) return new Response('{}', { status: 401 });
    if (broken) return new Response('{"message":"function public.release_lantern(integer) does not exist"}', { status: 404 });
    if (name === 'release_lantern') released++;
    return new Response(JSON.stringify(released), { status: 200 });
  }) as unknown as typeof fetch;
  const body = async (r: Promise<Response>) => { const x = await r; return { status: x.status, cache: x.headers.get('cache-control'), json: (await x.json()) as { lanterns?: unknown } }; };
  const faults: string[] = [];
  forgetLanterns();
  const a = await body(lanternsReply(req('POST', ours('1.1.1.1')), SB, sb, () => eve));
  const b = await body(lanternsReply(req('POST', ours('1.1.1.1')), SB, sb, () => eve + 2000)); // the same caller a moment later: read, not counted
  const c = await body(lanternsReply(req('POST', { 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': '2.2.2.2' }), SB, sb, () => eve + 3000));
  if (a.json.lanterns !== 1 || b.json.lanterns !== 1 || c.json.lanterns !== 2 || a.cache !== 'no-store') faults.push(`count ${JSON.stringify([a.json, b.json, c.json])}`);
  forgetLanterns();
  const pv = await body(lanternsReply(req('POST', { origin: 'https://preview.mvit-world.pages.dev', 'cf-connecting-ip': '3.3.3.3' }, 'preview.mvit-world.pages.dev'), SB, sb, () => eve));
  forgetLanterns();
  const out = await body(lanternsReply(req('POST', ours('4.4.4.4')), SB, sb, () => june)); // ?newyear=1 in June: never counted
  if (pv.json.lanterns !== 2 || out.json.lanterns !== 2 || released !== 2) faults.push(`a preview deploy or a day off counted (${released})`);
  for (const [method, headers, host] of [
    ['POST', { origin: 'https://evil.example' }], ['POST', { 'sec-fetch-site': 'cross-site' }], ['POST', { 'sec-fetch-site': 'none' }], ['POST', {}], ['GET', { origin: 'https://evil.example' }], ['GET', {}],
    ['POST', { 'sec-fetch-site': 'same-origin' }, 'evil.example'],
  ] as Array<['GET' | 'POST', Record<string, string>, string?]>) {
    const r = await body(lanternsReply(req(method, headers, host), SB, sb, () => eve + 60_000));
    if (r.status !== 403 || 'lanterns' in r.json) faults.push(`${method} ${JSON.stringify(headers)}: ${r.status}`);
  }
  forgetLanterns();
  const offSb = await body(lanternsReply(req('GET', ours('5.5.5.5')), {}, sb, () => eve));
  broken = true;
  const unrun = await body(lanternsReply(req('POST', ours('6.6.6.6')), SB, sb, () => eve + 90_000));
  broken = false;
  if (offSb.status !== 200 || offSb.json.lanterns !== null || unrun.status !== 200 || unrun.json.lanterns !== null) faults.push('not set up: not a quiet null');
  if (years.some((y) => y !== 2027)) faults.push(`year ${years.join()}`);
  const parsed = lanternsOf({ lanterns: 7 }) === 7 && lanternsOf({ lanterns: null }) === null && lanternsOf({ lanterns: -1 }) === null && lanternsOf('x') === null;
  const sql = readFileSync('supabase/004_lanterns.sql', 'utf8');
  const sqlOk = /create table if not exists public\.ny_lanterns/.test(sql) && /enable row level security/.test(sql) && !/create policy/i.test(sql) && !/\bdrop\b|\btruncate\b|\bdelete\b/i.test(sql) &&
    (sql.match(/security definer/g) ?? []).length === 2 && (sql.match(/set search_path = ''/g) ?? []).length === 2 && /revoke execute on function public\.release_lantern\(integer\) from public, anon, authenticated;/.test(sql) &&
    /grant execute on function public\.lantern_count\(integer\) to service_role;/.test(sql) && /revoke all on public\.ny_lanterns from anon, authenticated;/.test(sql) && !/values \(\d/.test(sql);
  check('/api/lanterns counts a lantern only on Production during the party, by the server\'s clock and year, once per caller in a few seconds; a Preview deploy, another day, another site or bare curl never counts; null (200) before 004_lanterns.sql',
    faults.length === 0 && parsed, faults.join('; ') || `${released} counted, all for 2027`);
  check('004_lanterns.sql is idempotent and locked down like 003: RLS with no policies, service-role functions only (security definer, empty search_path), nothing seeded, nothing dropped', sqlOk);
})());

// ================================================================ ₹0 multiplayer: the true online count (PeerJS) and the campus room (Sprint 1)
console.log('\n== Online count across channels, campus room ==');
// ---- 🟢 X online on PeerJS: the whole channel, not the name tags; and the hubs' summed total across channels (presenceTotal.ts)
pending.push((async () => {
  // ten on one channel: every pill says 10 (MOST_TAGS = 6 name tags and HERO_REMOTES = 7 heroes are drawing caps, not the count)
  {
    const w = new FakeWorld();
    const ten = Array.from({ length: 10 }, (_, i) => w.device(`P${i}`));
    ten.forEach((d) => d.enter());
    await w.run(30);
    const counts = ten.map((d) => onlineCount(d.campus.status.get()));
    const live = readFileSync('src/core/presence/LiveLayer.tsx', 'utf8');
    const pill = readFileSync('src/ui/OnlinePill.tsx', 'utf8');
    check('🟢 X online counts the whole channel (hub and every guest, up to 16): ten players on one channel read 10 on every screen, never the 6 name tags or 7 heroes drawn',
      counts.every((n) => n === 10) && ten.every((d) => d.campus.where().channel === 0) && /MOST_TAGS = 6/.test(live) && !/MOST_TAGS|HERO_REMOTES/.test(pill),
      counts.join(','));
  }
  // a slow mobile path to the first hub (11 s, past CONNECT_MS): players 11-18 hop to the next channel and stay there (their knock back is as
  // slow), so channel 0 alone would look stuck at 10. With the hubs' reports every screen reads 18; only the hubs ask, about every 45 s
  {
    const w = new FakeWorld();
    w.presence = { rows: new Map(), calls: [], down: false };
    const near = Array.from({ length: 10 }, (_, i) => w.device(`N${i}`));
    const far = Array.from({ length: 8 }, (_, i) => w.device(`F${i}`, 0, false, '', [hubIdOf(0)]));
    near.forEach((d) => d.enter());
    await w.run(10);
    far.forEach((d) => d.enter());
    await w.run(90);
    const all = [...near, ...far];
    const where = all.map((d) => d.campus.where().channel).join('');
    const split = near.every((d) => d.campus.where().channel === 0) && far.every((d) => d.campus.where().channel === 1);
    const locals = all.map((d) => d.campus.status.get().others + 1);
    const pills = all.map((d) => onlineCount(d.campus.status.get()));
    const splits = all.map((d) => onlineSplit(d.campus.status.get()));
    const callers = new Set(w.presence.calls.map((c) => c.by));
    const hubNames = all.filter((d) => d.campus.where().hub).map((d) => w.presence!.calls.find((c) => c.channel === d.campus.where().channel)?.by);
    const perHour = (w.presence.calls.length / 100) * 3600;
    check('split channels (10 on the first, 8 on a slow path to the next) each read 18: their own count is 10 and 8, the hubs\' summed total 18; "10 in this view · 18 total" in the hint',
      split && locals.slice(0, 10).every((n) => n === 10) && locals.slice(10).every((n) => n === 8) && pills.every((n) => n === 18) &&
      splits[0]?.here === 10 && splits[0]?.total === 18 && splits[10]?.here === 8 && COPY.general.hud.onlineSplit(10, 18) === '10 in this view · 18 total',
      `channels ${where}, local ${locals.join(',')}, pills ${pills.join(',')}`);
    check('only a channel\'s hub reports (guests make no request): 2 callers here, about 80 requests an hour per channel, the channel and count it sends are its own',
      callers.size === 2 && hubNames.every((n) => n && callers.has(n)) && w.presence.calls.length <= 6 && perHour <= 2 * (3600 / (TALLY.everyMs / 1000)) * 1.5 &&
      w.presence.calls.every((c) => readHubId(c.hub)?.channel === c.channel && c.count >= 1 && c.count <= 16),
      `callers ${[...callers].join(',')}, ${w.presence.calls.length} calls in 100 s, counts ${w.presence.calls.map((c) => `${c.channel}:${c.count}`).join(' ')}`);
    // the first channel's hub leaves: through the hand-over its old guests never read less than the 17 still here
    const hub0 = near.find((d) => d.campus.where().hub)!;
    const rest = near.filter((d) => d !== hub0);
    hub0.campus.sleep();
    let lowest = Infinity;
    for (let i = 0; i < 80; i++) {
      await w.run(0.1);
      for (const d of rest) lowest = Math.min(lowest, onlineCount(d.campus.status.get()) ?? 0);
    }
    // Supabase off or 005 never run: no total comes, and after TALLY.keepMs each channel reads its own count again
    w.presence.down = true;
    await w.run(TALLY.keepMs / 1000 + 50);
    const back = [...rest, ...far].map((d) => onlineCount(d.campus.status.get()));
    check('through a hub hand-over the pill never drops below the players still here (the total is kept, the max taken); with no total (no Supabase, 005 not run) it falls back to the channel\'s own count',
      lowest >= 17 && back.slice(0, rest.length).every((n) => n === 9) && back.slice(rest.length).every((n) => n === 8),
      `lowest ${lowest}, after ${back.join(',')}`);
  }
  // the pill's sums: the larger of the two, so a stale or low total never hides the players next to you
  const floor = [onlineCount({ on: true, others: 9, total: 5 }), onlineCount({ on: true, others: 9, total: 18 }), onlineCount({ on: true, others: 0 }), onlineCount({ on: false, others: 0, total: 18 })];
  check('the pill shows max(this channel, total): 10 with a stale total of 5, 18 with 18, nothing off campus; totals outside 1..64 are never taken',
    floor.join() === '10,18,1,' && onlineSplit({ on: true, others: 9, total: 5 }) === null && [0, 65, 1.5, '18', null, -1].every((v) => readTotal(v) === null) && readTotal(64) === 64 &&
    presenceAsked('mvit-world.pages.dev', '') && presenceAsked('e83cb7aa.mvit-world.pages.dev', '') && !presenceAsked('localhost', '') && presenceAsked('localhost', '?presence=1') &&
    (['general', 'local'] as const).every((v) => COPY[v].hud.onlineSplit(10, 18).includes('10') && COPY[v].hud.onlineSplit(10, 18).includes('18')) &&
    /\?net=1|get\('net'\) === '1'/.test(readFileSync('src/ui/OnlinePill.tsx', 'utf8')));
})());

// ---- /api/presence and 005_presence.sql: lanes never mix, only our pages write, null (200) when Supabase is not ready
pending.push((async () => {
  const SB = { SUPABASE_URL: 'https://abcdefgh.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_TESTKEY0000' };
  const rows = new Map<string, { players: number; at: number }>();
  const calls: string[] = [];
  let broken = false;
  let clock = 5_000_000;
  const sum = (lane: string) => {
    const fresh = [...rows].filter(([k, r]) => k.startsWith(`${lane}:`) && clock - r.at < 100000);
    return { total: fresh.reduce((a, [, r]) => a + r.players, 0), channels: fresh.length };
  };
  const sb = (async (url: string, init: RequestInit) => {
    const name = String(url).split('/rpc/')[1];
    const args = JSON.parse(String(init.body)) as { p_lane: string; p_channel?: number; p_players?: number };
    calls.push(`${name}(${args.p_lane}${args.p_channel !== undefined ? `,${args.p_channel},${args.p_players}` : ''})`);
    if ((init.headers as Record<string, string>).apikey !== SB.SUPABASE_SECRET_KEY) return new Response('{}', { status: 401 });
    if (broken) return new Response('{"message":"function public.presence_beat does not exist"}', { status: 404 });
    if (name === 'presence_beat') rows.set(`${args.p_lane}:${args.p_channel}`, { players: args.p_players!, at: clock });
    return new Response(JSON.stringify(sum(args.p_lane)), { status: 200 });
  }) as unknown as typeof fetch;
  const post = async (host: string, body: unknown, headers: Record<string, string> = { origin: `https://${host}` }, env = SB) => {
    const r = await presenceReply(new Request(`https://${host}/api/presence`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), env, sb, () => clock);
    return { status: r.status, json: (await r.json()) as { total?: unknown; channels?: unknown; error?: unknown } };
  };
  const live = 'mvit-world.pages.dev';
  const pv = 'feat-room.mvit-world.pages.dev';
  const faults: string[] = [];
  forgetPresence();
  const a = await post(live, { channel: 0, hubId: hubIdOf(0), count: 10 }, { origin: `https://${live}`, 'cf-connecting-ip': '1.1.1.1' });
  const b = await post(live, { channel: 1, hubId: hubIdOf(1), count: 8 }, { 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': '1.1.1.1' });
  if (a.json.total !== 10 || b.json.total !== 18 || b.json.channels !== 2) faults.push(`live ${JSON.stringify([a.json, b.json])}`);
  const p = await post(pv, { channel: 0, hubId: hubIdOf(0, 'pv'), count: 3 });
  if (p.json.total !== 3 || sum('live').total !== 18) faults.push(`preview wrote ${JSON.stringify(p.json)} / live ${sum('live').total}`);
  const before = calls.length;
  const pvLive = await post(pv, { channel: 2, hubId: hubIdOf(2), count: 16 }); // `?chan=live` on a Preview deploy: reads the live total only
  const livePv = await post(live, { channel: 1, hubId: hubIdOf(1, 'pv'), count: 16 });
  if (pvLive.json.total !== 18 || livePv.json.total !== 3 || calls.slice(before).some((c) => c.startsWith('presence_beat')) || rows.has('live:2') || rows.get('pv:1')) faults.push(`crossed lanes ${calls.slice(before).join(' ')}`);
  const priv = await post(pv, { channel: 0, hubId: hubIdOf(0, 'duel1'), count: 4 });
  if (priv.status !== 200 || priv.json.total !== null) faults.push(`a private lane ${JSON.stringify(priv.json)}`);
  // the count is clamped, the channel must be the hub id's own, junk writes nothing
  clock += 30000;
  const big = await post(live, { channel: 0, hubId: hubIdOf(0), count: 99 });
  clock += 30000;
  const small = await post(live, { channel: 0, hubId: hubIdOf(0), count: 0 });
  const junk = await Promise.all([
    post(live, { channel: 1, hubId: hubIdOf(0), count: 5 }), post(live, { channel: 4, hubId: 'mvit-campus-v2-hub-4', count: 5 }), post(live, { channel: 0, hubId: hubIdOf(0), count: 'ten' }),
    post(live, { channel: 0, hubId: 'somebody-else', count: 5 }), post(live, 'not json'),
  ]);
  if (big.json.total !== 16 + 8 || small.json.total !== 1 + 8 || junk.some((j) => j.status !== 200 || j.json.total !== null)) faults.push(`clamp ${JSON.stringify([big.json, small.json, junk.map((j) => j.json)])}`);
  // a caller writing the same channel again within PRESENCE_GAP_S only reads
  forgetPresence();
  const n0 = calls.length;
  await post(live, { channel: 3, hubId: hubIdOf(3), count: 2 }, { origin: `https://${live}`, 'cf-connecting-ip': '9.9.9.9' });
  await post(live, { channel: 3, hubId: hubIdOf(3), count: 12 }, { origin: `https://${live}`, 'cf-connecting-ip': '9.9.9.9' });
  if (calls.slice(n0).join() !== 'presence_beat(live,3,2),presence_total(live)' || rows.get('live:3')?.players !== 2) faults.push(`spun ${calls.slice(n0).join(' ')}`);
  // other sites and bare calls: 403, nothing written
  for (const h of [{ origin: 'https://evil.example' }, { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'none' }, {}, { origin: 'https://mvit-world.pages.dev.evil.example' }]) {
    const r = await post(live, { channel: 2, hubId: hubIdOf(2), count: 5 }, h);
    if (r.status !== 403 || 'total' in r.json) faults.push(`${JSON.stringify(h)} ${r.status}`);
  }
  if (rows.has('live:2')) faults.push('a refused call wrote');
  // Supabase not set up, or 005 not run: { total: null }, 200, and the pill keeps its own count
  const off = await post(live, { channel: 0, hubId: hubIdOf(0), count: 5 }, { origin: `https://${live}` }, {});
  broken = true;
  clock += 30000;
  const unrun = await post(live, { channel: 0, hubId: hubIdOf(0), count: 5 });
  broken = false;
  if (off.status !== 200 || off.json.total !== null || unrun.status !== 200 || unrun.json.total !== null) faults.push(`not ready ${JSON.stringify([off, unrun])}`);
  const read = await presenceReply(new Request(`https://${live}/api/presence`, { headers: { origin: `https://${live}` } }), SB, sb, () => clock);
  const readJson = (await read.json()) as { total: unknown };
  if (read.status !== 200 || typeof readJson.total !== 'number') faults.push(`GET ${read.status} ${JSON.stringify(readJson)}`);
  if (calls.some((c) => !/^presence_(beat|total)\((live|pv)/.test(c))) faults.push(`called ${calls.join(' ')}`);
  check('/api/presence: a hub\'s POST writes its channel and answers the lane\'s summed total; Production writes only the live lane and a Preview deploy only its own pv lane (each reads the other), private lanes nothing; counts clamped to 1..16, a channel must be its hub id\'s own, one write per caller and channel in 20 s; foreign pages 403; without Supabase or before 005_presence.sql { total: null } with 200',
    faults.length === 0, faults.slice(0, 4).join('; ') || `${calls.length} calls`);
})());
{
  const sql = readFileSync('supabase/005_presence.sql', 'utf8');
  const fn = readFileSync('functions/api/presence.ts', 'utf8');
  check('supabase/005_presence.sql: idempotent (created if missing, nothing seeded), RLS on with no policy, nothing for anon or authenticated, both functions SECURITY INVOKER with an empty search_path, EXECUTE only for the service role, no IP or player stored',
    /create table if not exists public\.campus_presence \(/.test(sql) && /alter table public\.campus_presence enable row level security;/.test(sql) &&
    /revoke all on public\.campus_presence from anon, authenticated;/.test(sql) && !/create policy/i.test(sql) && !/security definer/i.test(sql) &&
    (sql.match(/security invoker\s*set search_path = ''/g) ?? []).length === 2 &&
    /revoke execute on function public\.presence_total\(text\) from public, anon, authenticated;/.test(sql) &&
    /revoke execute on function public\.presence_beat\(text, integer, integer\) from public, anon, authenticated;/.test(sql) &&
    /grant execute on function public\.presence_beat\(text, integer, integer\) to service_role;/.test(sql) &&
    /players between 1 and 16/.test(sql) && /channel between 0 and 3/.test(sql) && /interval '100 seconds'/.test(sql) && !/\bip\b|device|peer|name text|drop |truncate /i.test(sql.replace(/--[^\n]*/g, '')));
  check('/api/presence agrees with the game: 4 channels, a beat clamped to 16, the hub id read back to its lane and channel; it never touches votes, visits or chat',
    PRESENCE_CHANNELS === CAMPUS_CHANNELS && readHubId(hubIdOf(2))?.channel === 2 && readHubId(hubIdOf(1, 'pv'))?.lane === 'pv' && readHubId('mvit-campus-v2-hub-12') === null &&
    readBeat({ channel: 0, hubId: hubIdOf(0), count: 40 })?.count === TALLY.maxChannel && readBeat({ channel: 1, hubId: hubIdOf(0), count: 3 }) === null &&
    !/VOTES|votes|visit_count|increment_visit|chat_/.test(fn.replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/import[^\n]*\n/g, '')) && laneOf('feat-room.mvit-world.pages.dev', '') === 'pv');
}

// ---- the campus room (workers/campus-room, src/core/room/roomCore.ts): played on a made-up runtime
{
  const T0 = Date.UTC(2026, 11, 21, 6, 0, 0);
  const makeRoom = (o: { seats?: Seat[]; budget?: Budget | null; limit?: { refuse: number; close: number } } = {}) => {
    const box = {
      t: T0,
      timerAt: 0,
      inbox: new Map<string, Array<Record<string, any>>>(),
      closed: new Map<string, number>(),
      kept: new Map<string, Seat>(),
      saves: [] as Budget[],
      pings: new Map<string, number>(),
      room: null as unknown as RoomCore,
    };
    const port: RoomPort = {
      send: (id, text) => void (box.inbox.get(id) ?? box.inbox.set(id, []).get(id)!).push(JSON.parse(text)),
      close: (id, code) => void box.closed.set(id, code),
      keep: (s) => void box.kept.set(s.id, structuredClone(s)),
      lastPing: (id) => box.pings.get(id) ?? 0,
      later: (at) => void (box.timerAt = box.timerAt && box.timerAt <= at ? box.timerAt : at),
      save: (b) => void box.saves.push({ ...b }),
    };
    box.room = new RoomCore(port, () => box.t, o.seats ?? [], o.budget ?? null, o.limit ?? ROOM_LIMITS['']);
    const run = (ms: number) => {
      const end = box.t + ms;
      while (box.timerAt && box.timerAt <= end) {
        box.t = box.timerAt;
        box.timerAt = 0;
        box.room.tick();
      }
      box.t = end;
    };
    const say = (id: string, msg: unknown) => box.room.message(id, typeof msg === 'string' ? msg : JSON.stringify(msg));
    const join = (id: string, name = id, at: [number, number] | null = null) => {
      box.room.open(id);
      say(id, { t: 'hi', card: { name, dept: 'CSE', colour: '#123456', style: 'neutral', duel: 1 } });
      if (at) say(id, { t: 'p', p: [at[0], 0, at[1], 0, 0] });
    };
    const got = (id: string, t?: string) => (box.inbox.get(id) ?? []).filter((m) => !t || m.t === t);
    return { box, run, say, join, got };
  };

  // joining: the newcomer gets everyone (cards read through readCard), the others a '+'; a move is batched with others of the moment
  {
    const r = makeRoom();
    r.join('a', 'Agi<script>');
    r.join('b', 'Bala');
    const all = r.got('b', 'all')[0];
    const plus = r.got('a', '+');
    r.say('a', { t: 'p', p: [1, 0, 1, 0, 0] });
    r.box.t += 50;
    r.say('a', { t: 'p', p: [2, 0, 1, 0, 0] });
    r.box.t += 50;
    r.say('b', { t: 'p', p: [5, 0, 5, 0, 0] });
    r.say('a', { t: 'p', p: [3, 0, 1, 0, 0] });
    const sentBefore = r.box.room.stats.out;
    r.run(200);
    const toB = r.got('b', 's');
    const flushes = r.box.room.stats.flushes;
    check('the room: a newcomer gets everyone here once (cards through readCard: no markup), the others a "+"; three moves inside 150 ms go out as one combined update with the latest place',
      all?.me === 'b' && all.who.length === 1 && all.who[0][1].name === 'Agiscript' && plus.length === 1 && plus[0].id === 'b' &&
      toB.length === 1 && JSON.stringify(toB[0].s) === JSON.stringify([['a', 3, 0, 1, 0, 0]]) && flushes === 1 && r.box.room.stats.out - sentBefore === 2,
      `${JSON.stringify(toB)} flushes ${flushes}`);
    // quiet: the flush, the far rows' second and the save run out, then no timer is left (the runtime can hibernate)
    r.run(10000);
    const quiet = !r.box.timerAt && !r.box.room.wantsTimer() && r.box.saves.length >= 1;
    // a seat on the socket carries the place: a room rebuilt from the sockets alone (after hibernation) shows it to the next newcomer exactly
    const seats = [...r.box.kept.values()];
    const woke = makeRoom({ seats, budget: r.box.saves.at(-1) ?? null });
    woke.box.t = r.box.t + 60000;
    for (const s of seats) woke.box.pings.set(s.id, woke.box.t); // standing, still saying ping (answered by the runtime)
    woke.join('c', 'Chitra');
    const seen = woke.got('c', 'all')[0]?.who.map((w: any[]) => `${w[0]}:${w[1].name}:${JSON.stringify(w[2])}`).sort().join(' ');
    check('a quiet room holds no timer (one-shot flushes only, nothing repeating), and a room rebuilt from its sockets\' seats after hibernation shows every standing player where they stood, with no SQLite write per move',
      quiet && seen === 'a:Agiscript:[3,0,1,0,0] b:Bala:[5,0,5,0,0]' && woke.box.room.counted() >= (r.box.saves.at(-1)?.units ?? 0),
      `quiet ${quiet} (timer ${r.box.timerAt}), saw ${seen}`);
    const src = readFileSync('src/core/room/roomCore.ts', 'utf8') + readFileSync('workers/campus-room/src/index.ts', 'utf8');
    check('the room never runs a repeating timer: no setInterval anywhere in it, one setTimeout (re-armed only when the core asks), the keepalive answered by the runtime (setWebSocketAutoResponse ping/pong), sockets accepted for hibernation and seats kept on them',
      !/setInterval/.test(src) && (src.match(/setTimeout\(/g) ?? []).length === 1 && /setWebSocketAutoResponse\(new runtime\.WebSocketRequestResponsePair\('ping', 'pong'\)\)/.test(src) &&
      /this\.ctx\.acceptWebSocket\(server\)/.test(src) && /serializeAttachment\(seat\)/.test(src) && /deserializeAttachment\(\)/.test(src) && /getWebSocketAutoResponseTimestamp/.test(src));
  }
  // nearby in full, everyone else rounded and at most once a second
  {
    const r = makeRoom();
    for (let i = 0; i < 30; i++) r.join(`p${i}`, `P${i}`, [i * 10.123, 0]);
    r.run(1100);
    r.box.inbox.clear();
    for (let i = 0; i < 30; i++) r.say(`p${i}`, { t: 'p', p: [i * 10.123, 0, 0.5, 0, 0] });
    r.run(160);
    const first = r.got('p0', 's');
    const nearIds = (first[0]?.s ?? []).map((w: any[]) => w[0]);
    const farRows = first[0]?.f ?? [];
    r.box.inbox.clear();
    for (let i = 0; i < 30; i++) r.say(`p${i}`, { t: 'p', p: [i * 10.123, 0, 0.75, 0, 0] });
    r.run(160);
    const second = r.got('p0', 's');
    r.run(1000);
    const third = r.got('p0', 's');
    const rounded = farRows.every((w: any[]) => Number.isInteger(w[1]) && Number.isInteger(w[3]));
    check(`each player gets the moves of their ${ROOM.near} nearest in full every flush, and everyone else's rounded at most once a second`,
      nearIds.length === ROOM.near && nearIds.every((id: string, k: number) => id === `p${k + 1}`) && farRows.length === 30 - 1 - ROOM.near && rounded &&
      second.length === 1 && !second[0].f && third.length === 2 && third[1].f?.length === 30 - 1 - ROOM.near && !third[1].s.length,
      `near ${nearIds.length}, far ${farRows.length} rounded ${rounded}, then ${second.length}/${third.length} messages`);
  }
  // duels: five fields to the addressee alone, paced; no text, no names
  {
    const r = makeRoom();
    ['a', 'b', 'c'].forEach((id) => r.join(id));
    r.say('a', { t: 'duel', to: 'b', d: { k: 'invite', id: 'abcde12345', g: 'pen', room: 'fghij67890', text: 'hello there' } });
    r.say('a', { t: 'duel', to: 'b', d: { k: 'cancel', id: 'abcde12345', g: 'pen', room: 'fghij67890' } }); // too soon
    r.box.t += ROOM.duelGapMs;
    r.say('a', { t: 'duel', to: 'nobody', d: { k: 'invite', id: 'abcde12345', g: 'pen', room: 'fghij67890' } });
    r.say('a', { t: 'duel', to: 'a', d: { k: 'invite', id: 'abcde12345', g: 'pen', room: 'fghij67890' } });
    r.box.t += ROOM.duelGapMs;
    r.say('a', { t: 'duel', to: 'b', d: { k: 'invite', id: 'NOT VALID', g: 'pen', room: 'fghij67890' } });
    const b = r.got('b', 'duel');
    check('a duel crosses the room to its addressee alone with its five checked fields (typed text dropped, the sender is the room\'s id), one per 0.4 s; to nobody, to oneself or malformed it goes nowhere',
      b.length === 1 && b[0].from === 'a' && Object.keys(b[0].d).sort().join() === 'g,id,k,room' && r.got('c', 'duel').length === 0 && r.got('a', 'duel').length === 0,
      JSON.stringify(b));
    // a client that floods is closed, before it can eat the day's requests
    for (let i = 0; i < 40; i++) r.say('c', { t: 'p', p: [1, 0, 1, 0, 0] });
    check('a client sending faster than 8 a second (a burst of 16) is closed (4002); moves at 4 a second never are', r.box.closed.get('c') === CLOSE.fast && !r.box.closed.has('a'));
  }
  // the budget: counted per connect and message (pings too), saved now and then, new players refused past `refuse`, all closed past `close`
  {
    const r = makeRoom({ limit: { refuse: 3, close: 5 } });
    r.join('a');
    r.box.room.open('b'); // 4 requests counted (two connects): past 3
    const refused = r.box.closed.get('b') === CLOSE.budget && !r.box.room.seats.has('b');
    for (let i = 0; i < 25; i++) {
      r.box.t += 200;
      r.say('a', { t: 'p', p: [i, 0, 0, 0, 0] });
    }
    const allClosed = r.box.closed.get('a') === CLOSE.budget && r.box.room.seats.size === 0;
    r.box.t = Date.UTC(2026, 11, 22, 0, 0, 1); // a new UTC day
    r.join('c');
    const nextDay = !r.box.closed.has('c') && r.box.room.seats.has('c');
    check('the room counts its own requests (a connect 2, a message 1/20): past the lane\'s refuse limit a newcomer is closed with 4029 (back to PeerJS), past close everyone is; the count starts again at 00:00 UTC',
      refused && allClosed && nextDay, `refused ${refused} closed ${allClosed} next day ${nextDay}`);
    const s = makeRoom();
    s.join('a', 'A', [0, 0]);
    s.run(10000);
    const u0 = s.box.room.counted();
    s.box.t += 60000; // standing 70 s in all: seven pings answered by the runtime
    s.box.pings.set('a', s.box.t);
    s.join('b');
    const pinged = s.box.room.counted() - u0 - ROOM.connectUnits - 1;
    // a busy minute: hundreds of messages, a handful of SQLite writes
    const w0 = s.box.saves.length;
    for (let i = 0; i < 240; i++) {
      s.box.t += 250;
      s.say('a', { t: 'p', p: [i / 10, 0, 0, 0, 0] });
      s.run(0);
    }
    const writes = s.box.saves.length - w0;
    check('a standing player\'s auto-answered pings are counted as if billed (one per 10 s standing), and the count is saved to SQLite now and then, never per message (240 moves: at most 14 writes)',
      pinged === 7 && writes >= 1 && writes <= 14 && ROOM_LIMITS[''].close + ROOM_LIMITS.pv.close <= 80000, `pings ${pinged}, writes ${writes}`);
  }
  // the room's files: a separate Worker with SQLite, no public address; the root wrangler.jsonc untouched; the way in answers 503 until bound
  pending.push((async () => {
    const wr = readFileSync('workers/campus-room/wrangler.jsonc', 'utf8');
    const root = readFileSync('wrangler.jsonc', 'utf8');
    const ask = (host: string, headers: Record<string, string>, search = '') => new Request(`https://${host}/api/room${search}`, { headers });
    const up = (host: string) => ({ upgrade: 'websocket', origin: `https://${host}` });
    const forwarded: string[] = [];
    const ns = { idFromName: (n: string) => n, get: (id: unknown) => ({ fetch: async (req: Request) => (forwarded.push(`${id} ${new URL(req.url).search}`), new Response('ok', { status: 200 })) }) };
    const status = async (req: Request, env: object) => (await roomReply(req, env)).status;
    const codes = [
      await status(ask('mvit-world.pages.dev', { origin: 'https://mvit-world.pages.dev' }), { CAMPUS_ROOM: ns }),
      await status(ask('mvit-world.pages.dev', { upgrade: 'websocket', origin: 'https://evil.example' }), { CAMPUS_ROOM: ns }),
      await status(ask('mvit-world.pages.dev', up('mvit-world.pages.dev')), {}),
      await status(ask('feat-room.mvit-world.pages.dev', up('feat-room.mvit-world.pages.dev'), '?chan=duel1'), { CAMPUS_ROOM: ns }),
      await status(ask('mvit-world.pages.dev', up('mvit-world.pages.dev'), '?lane=pv'), { CAMPUS_ROOM: ns }),
      await status(ask('feat-room.mvit-world.pages.dev', up('feat-room.mvit-world.pages.dev')), { CAMPUS_ROOM: ns }),
    ];
    check('/api/room passes a WebSocket from our pages straight to its lane\'s room (Production the live room, Preview its own; a client\'s ?lane= is ignored); a plain GET is the probe (200), 403 from other sites, 503 { room: null } until the binding exists or for a private lane, so the game stays on PeerJS',
      codes.join() === '200,403,503,503,200,200' && forwarded.join('|') === 'campus:live ?lane=|campus:pv ?lane=pv', `${codes.join()} ${forwarded.join('|')}`);
    check('the room is its own Worker: a SQLite-backed Durable Object (new_sqlite_classes), no workers.dev or preview address, no third-party host; the root wrangler.jsonc stays without Durable Objects or pages_build_output_dir',
      /"new_sqlite_classes": \["CampusRoom"\]/.test(wr) && /"workers_dev": false/.test(wr) && /"preview_urls": false/.test(wr) && !/"routes"|"route"/.test(wr) &&
      !/durable_objects|pages_build_output_dir/.test(root) && /"binding": "VOTES"/.test(root) &&
      !/https?:\/\/(?!127\.0\.0\.1|localhost)/.test(readFileSync('workers/campus-room/src/index.ts', 'utf8') + readFileSync('src/core/room/roomCore.ts', 'utf8') + readFileSync('src/server/roomRoute.ts', 'utf8') + readFileSync('functions/api/room.ts', 'utf8')));
  })());
}

// ---- the campus room from the browser (room/roomClient.ts, behind ?net=do): 50 on one campus, the glide, duels, the fall back to PeerJS
pending.push((async () => {
  const byName = (d: { campus: { crowd: LiveCrowd } }, name: string) => [...d.campus.crowd.people.values()].find((p) => p.card.name === name);
  // fifty phones in one room: everyone placed on every screen, 🟢 50 online, nothing on the PeerJS broker
  {
    const w = new FakeWorld();
    const room = new FakeRoom(w);
    const fifty = Array.from({ length: 50 }, (_, i) => w.device(`R${i}`, 0, false, 'pv', [], room));
    fifty.forEach((d, i) => {
      d.campus.pose(packPose((i % 10) * 6, 0, Math.floor(i / 10) * 6, 0, false, false));
      d.enter();
    });
    await w.run(12);
    const counts = fifty.map((d) => onlineCount(d.campus.status.get()));
    const placed = fifty.map((d) => [...d.campus.crowd.people.values()].filter((p) => p.placed).length);
    const onRoom = fifty.every((d) => d.via.get().via === 'room' && d.campus.hubDuels());
    check('fifty players in one campus room: every screen draws the 49 others and reads 🟢 50 online; nobody touches the PeerJS broker',
      counts.every((n) => n === 50) && placed.every((n) => n === 49) && onRoom && w.broker.size === 0 && room.core.seats.size === 50,
      `counts ${[...new Set(counts)].join('/')}, placed ${[...new Set(placed)].join('/')}, broker ${w.broker.size}`);
    // their bodies: the 49 share the one instanced body and blob (as many slots as the room holds), the nearest 7 heroes one call each,
    // name tags and bubbles for the 6 nearest only (HTML): the busiest Full frame still fits
    const npcs = readFileSync('src/core/npcs/CampusNPCs.tsx', 'utf8');
    const bodies = createAvatarMesh([...MOCK_NPC_ROSTER.map((n) => n.look), ...Array.from({ length: MAX_CROWD }, () => MOCK_NPC_ROSTER[0].look)]);
    const blobs = createBlobMesh(MOCK_NPC_ROSTER.length + MAX_CROWD);
    const full = worstCalls['full detail'];
    check(`with 50 in the room the Full tier stays within ${MAX_CALLS} draw calls: the others share one instanced body and one blob mesh (${MOCK_NPC_ROSTER.length} + ${MAX_CROWD} slots), at most ${HERO_REMOTES} heroes, the busiest frame with its shadow redraw included`,
      (bodies as THREE.InstancedMesh).isInstancedMesh === true && (bodies as THREE.InstancedMesh).count >= MOCK_NPC_ROSTER.length + 49 && (blobs as THREE.InstancedMesh).count >= MOCK_NPC_ROSTER.length + 49 &&
      /Array<number>\(MAX_CROWD\)\.fill\(-1\)/.test(npcs) && /createBlobMesh\(MOCK_NPC_ROSTER\.length \+ MAX_CROWD\)/.test(npcs) && MAX_CROWD + 1 === ROOM.maxPlayers &&
      HERO_REMOTES === 7 && /const MOST_TAGS = 6;/.test(readFileSync('src/core/presence/LiveLayer.tsx', 'utf8')) && !!full && full.frame + HERO_REMOTES <= MAX_CALLS,
      `busiest Full frame ${full?.frame} + ${HERO_REMOTES} heroes = ${(full?.frame ?? 0) + HERO_REMOTES}`);
    // a duel invite, a line and a wave cross the room to the one they are for
    const [a, b, c] = fifty;
    const bId = byName(a, 'R1')!.id;
    a.campus.duel(bId, { k: 'invite', id: 'abcde12345', g: 'pen', room: 'fghij67890' });
    await w.run(0.5);
    a.campus.act(bId, 1);
    await w.run(1);
    a.campus.wave(bId);
    await w.run(0.5);
    check('through the room a duel invite (five fields), a ready-made line and a wave reach the one they are for, signed by the room with the sender\'s card; nobody else is called',
      b.heard.join('|') === 'duel invite abcde12345 R0|1 R0|wave R0' && !c.heard.some((h) => h.startsWith('duel')) && byName(c, 'R0')?.said === 1,
      `${b.heard.join('|')} / ${c.heard.join('|')}`);
    // a mover sends at most 4 places a second; a stander only pings
    const sock = [...room.sockets.values()].find((s) => s.id === room.core.seats.get([...room.core.seats.keys()][3])?.id);
    const sentBefore = [...room.sockets.values()].map((s) => s.sent.length);
    for (let i = 0; i < 100; i++) {
      a.campus.pose(packPose(i * 0.06, 0, 0, 0, false, false));
      await w.run(0.05);
    }
    const sentAfter = [...room.sockets.values()].map((s) => s.sent.length);
    const most = Math.max(...sentAfter.map((n, i) => n - sentBefore[i]));
    check('a moving player sends its place at most 4 times a second (5 s: about 20), only when it changed', most <= 22 && most >= 15 && !!sock, `${most} in 5 s`);
  }
  // the glide: an update every 150 ms (the room's flush), or a far one each second rounded to a metre, reads as one steady walk
  {
    const card = readCard({ name: 'Glide' });
    const walk = PLAYER_MOTION.walk;
    const glide = (every: number, round: boolean) => {
      const c = new LiveCrowd();
      c.roster([{ id: 'g', card }]);
      const p = c.people.get('g')!;
      const steps: number[] = [];
      const strides: number[] = [];
      let lag = 0;
      for (let f = 0; f <= 60 * 8; f++) {
        const t = f / 60;
        if (f % Math.round(every * 60) === 0) {
          const x = walk * t;
          c.place('g', packPose(round ? Math.round(x) : x, 0, 0, Math.PI / 2, false, false));
        }
        const x0 = p.x;
        c.step(1 / 60);
        if (t > 2.5) {
          steps.push(p.x - x0);
          strides.push(p.stride);
          lag = Math.max(lag, walk * t - p.x);
        }
      }
      const mean = steps.reduce((s, v) => s + v, 0) / steps.length;
      return { back: Math.min(...steps), ratio: Math.max(...steps) / mean, lag, stride: Math.max(...strides) - Math.min(...strides) };
    };
    const near = glide(0.15, false);
    const quarter = glide(0.25, false);
    const far = glide(1, true);
    // a turn across the back (3.0 to -3.0 rad) goes the short way round
    const c = new LiveCrowd();
    c.roster([{ id: 't', card }]);
    const t = c.people.get('t')!;
    c.place('t', packPose(0, 0, 0, 3.0, false, false));
    let turned = 0;
    c.place('t', packPose(0.1, 0, 0, -3.0, false, false));
    for (let f = 0; f < 60; f++) {
      const y0 = t.yaw;
      c.step(1 / 60);
      turned += Math.abs(Math.atan2(Math.sin(t.yaw - y0), Math.cos(t.yaw - y0)));
    }
    check('others glide between updates: at the room\'s 150 ms, a 4-a-second phone and a far player\'s 1 s rounded to a metre, the pace stays even (never backwards, no pulse), the walk steady, near ones one update (plus 0.1 s) behind and far ones one update; a turn goes the short way',
      ([[near, 0.15], [quarter, 0.25]] as const).every(([g, gap]) => g.back > 0 && g.ratio < 1.3 && g.stride < 0.05 && g.lag / walk < gap + 0.1) && far.back > 0 && far.ratio < 1.8 && far.lag < walk * 1.25 + 0.5 && turned < 0.35 && GLIDE.maxGap >= 1.2,
      [['150 ms', near], ['250 ms', quarter], ['1 s', far]].map(([n, g]) => { const v = g as typeof near; return `${n}: x${v.ratio.toFixed(2)} lag ${v.lag.toFixed(2)} back ${v.back.toFixed(4)} stride ±${v.stride.toFixed(3)}`; }).join('; ') + `; turn ${turned.toFixed(2)} rad`);
  }
  // the fall back to PeerJS: not bound here, no answer in 5 s, refused (a 503), the day's budget, or two drops; one drop only reconnects
  {
    const fallsTo = async (set: (r: FakeRoom) => void, limit = ROOM_LIMITS.pv) => {
      const w = new FakeWorld();
      const room = new FakeRoom(w, limit);
      set(room);
      const pair = [w.device('Ana', 0, false, 'pv', [], room), w.device('Bo', 0, false, 'pv', [], room)];
      pair.forEach((d) => d.enter());
      await w.run(4);
      const early = pair.map((d) => d.via.get().via).join();
      await w.run(16);
      return { early, via: pair.map((d) => `${d.via.get().via}:${d.via.get().why}`).join(), met: pair[0].sees() === 'Bo · CSE' && pair[1].sees() === 'Ana · CSE', on: pair.every((d) => d.campus.status.get().on) };
    };
    const unbound = await fallsTo((r) => (r.bound = false));
    const timeout = await fallsTo((r) => (r.silent = true));
    const refused = await fallsTo((r) => (r.refuse = true));
    const budget = await fallsTo(() => {}, { refuse: 1, close: 100 });
    const ok = (r: typeof unbound, why: string) => r.via === `peer:${why},peer:${why}` && r.met && r.on;
    check('the room falls back to the PeerJS channels by itself: not bound here (the probe), no socket within 5 s, refused (a 503), or past the day\'s budget (4029); the two players then meet on PeerJS',
      ok(unbound, 'unbound') && ok(timeout, 'timeout') && timeout.early === 'room,room' && ok(refused, 'refused') && ok(budget, 'budget'),
      [unbound, timeout, refused, budget].map((r) => `${r.via} met ${r.met}`).join(' | '));
    // one drop: back in the room, the other never blinks out (held for the grace); a second drop: PeerJS
    const w = new FakeWorld();
    const room = new FakeRoom(w);
    const [ana, bo] = [w.device('Ana', 0, false, 'pv', [], room), w.device('Bo', 0, false, 'pv', [], room)];
    ana.enter();
    bo.enter();
    await w.run(3);
    const anaId = () => [...room.sockets.values()].find((s) => s.sent.some((m) => m.includes('"Ana"')))?.id ?? '';
    room.drop(anaId());
    let blinks = 0;
    for (let i = 0; i < 40; i++) {
      await w.run(0.1);
      if (!byName(bo, 'Ana')?.placed) blinks++;
      if (!byName(ana, 'Bo')?.placed) blinks++;
    }
    const back = ana.via.get().via === 'room' && room.core.seats.size === 2 && ana.sees() === 'Bo · CSE' && bo.sees() === 'Ana · CSE';
    room.drop(anaId());
    await w.run(20);
    check('one dropped link reconnects to the room with nobody blinking out (held 8 s, taken back by card); a second drop hands the campus to PeerJS',
      back && blinks === 0 && ana.via.get().via === 'peer' && ana.via.get().why === 'drops' && ana.campus.status.get().on && ROOM_CLIENT.graceMs === GRACE_MS,
      `back ${back} blinks ${blinks} then ${ana.via.get().via}:${ana.via.get().why}`);
  }
  // only with ?net=do, never on the live site; the read-out; no console output; probes, never a red 503
  const client = readFileSync('src/core/room/roomClient.ts', 'utf8');
  const pill = readFileSync('src/ui/OnlinePill.tsx', 'utf8');
  check('the room is the default on the live site and Preview deploys (?net=peer or a ?chan= lane: PeerJS), with ?net=do elsewhere (local); ?net=1 or ?net=do shows DO Room with its latency, or PeerJS and the channel, in both voices; the client never writes to the console',
    roomWanted('mvit-world.pages.dev', '?net=do') && roomWanted('mvit-world.pages.dev', '') && roomWanted('MVIT-WORLD.pages.dev', '') && !roomWanted('mvit-world.pages.dev', '?net=peer') && !roomWanted('mvit-world.pages.dev', '?chan=live') && roomWanted('feat-room.mvit-world.pages.dev', '?net=do') && roomWanted('localhost', '?net=do') &&
    roomWanted('feat-room.mvit-world.pages.dev', '') && roomWanted('d00dd3da.mvit-world.pages.dev', '?net=1') && !roomWanted('feat-room.mvit-world.pages.dev', '?net=peer') && !roomWanted('feat-room.mvit-world.pages.dev', '?net=do&net=peer') &&
    !roomWanted('feat-room.mvit-world.pages.dev', '?chan=live') && !roomWanted('feat-room.mvit-world.pages.dev', '?chan=test1') && roomWanted('feat-room.mvit-world.pages.dev', '?chan=live&net=do') && !roomWanted('localhost', '') && !roomWanted('192.168.1.5', '') && !roomWanted('mvit-world.pages.dev.evil.com', '') &&
    !roomWanted('localhost', '?net=1') && roomWanted('localhost', '?net=1&net=do') && roomWanted('localhost', '?net=do&net=1') && roomWanted('mvit-world.pages.dev', '?net=1&net=do') &&
    (['general', 'local'] as const).every((v) => COPY[v].hud.netRoom(85).includes('85') && COPY[v].hud.netRoom(null).length > 0 && COPY[v].hud.netPeer(0).includes('1') && COPY[v].hud.netWhy('drops').includes('drops')) &&
    /useStore\(campusVia\)/.test(pill) && /NET_DETAIL/.test(pill) && !/console\./.test(client) && /probe: async/.test(readFileSync('src/core/presence/campusNet.ts', 'utf8')));
})());

// ---- Enter Campus with ?net=do (the blank phone screen of 2026-12-21): the online pill rendered nothing off campus, then on Enter Campus
// called one hook more (useStore(campusVia) after its early return): React error #310, and with no top-level boundary the page went blank
pending.push((async () => {
  const hooks = (ReactStub as any).hookCount as { n: number };
  const was = campusNetStore.get();
  const wasVia = campusViaStore.get();
  const draw = () => {
    hooks.n = 0;
    const el = OnlinePill({} as never) as any;
    return { n: hooks.n, el };
  };
  const counts: string[] = [];
  let shows = false;
  let same = true;
  try {
    // the title screen (off campus), then Enter Campus on the room with 49 others, then on PeerJS after a fall back, then off again
    const states: Array<[{ on: boolean; others: number; total: number }, { via: 'room' | 'peer'; ms: number | null; why: string }]> = [
      [{ on: false, others: 0, total: 0 }, { via: 'peer', ms: null, why: '' }],
      [{ on: true, others: 49, total: 0 }, { via: 'room', ms: 84, why: '' }],
      [{ on: true, others: 9, total: 18 }, { via: 'peer', ms: null, why: 'timeout' }],
      [{ on: false, others: 0, total: 0 }, { via: 'peer', ms: null, why: '' }],
    ];
    const runs = states.map(([net, via]) => {
      campusNetStore.set(net);
      campusViaStore.set(via as never);
      return draw();
    });
    counts.push(...runs.map((r) => String(r.n)));
    same = runs.every((r) => r.n === runs[0].n && r.n > 0);
    shows = runs[0].el === null && runs[1].el !== null && JSON.stringify(runs[1].el).includes('50') && runs[3].el === null;
  } finally {
    campusNetStore.set(was);
    campusViaStore.set(wasVia);
  }
  check('Enter Campus (?net=do): the online pill calls the same hooks off campus and on (room with 49 others, PeerJS after a fall back), so React never throws #310 and blanks the page; it shows 50 on campus',
    same && shows, `hooks ${counts.join(', ')}`);

  // every component in src: no hook after an early return at its own top level (the same mistake anywhere else)
  const walkTsx = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkTsx(`${d}/${e.name}`) : e.name.endsWith('.tsx') ? [`${d}/${e.name}`] : []));
  const hookAfterReturn = (text: string): string[] => {
    const found: string[] = [];
    let inComp = false;
    let returned = 0;
    text.replace(/\r/g, '').split('\n').forEach((l, i) => {
      if (/^(export )?(const|function) [A-Z]\w*.*(=>|\{)\s*\{?$|^(export )?(default )?function [A-Z]/.test(l)) {
        inComp = true;
        returned = 0;
        return;
      }
      if (/^\}[);]*$/.test(l)) {
        inComp = false;
        return;
      }
      if (!inComp) return;
      if (/^ {2}(if \(.*\) )?return\b/.test(l) && !/^ {2}return \(/.test(l) && !returned) returned = i + 1;
      if (returned && /^ {2}(const|let|\[|[a-z]).*\buse[A-Z]\w*\(/.test(l)) found.push(`${i + 1}`);
    });
    return found;
  };
  const offenders = walkTsx('src').flatMap((p) => hookAfterReturn(readFileSync(p, 'utf8')).map((line) => `${p}:${line}`));
  const caught = hookAfterReturn('export const Pill: React.FC = () => {\n  const a = useStore(x);\n  if (!a) return null;\n  const b = useStore(y);\n  return <b />;\n};\n');
  check('no component in src calls a hook after an early return (the scan catches the pill\'s old order)', offenders.length === 0 && caught.length === 1, offenders.join(', ') || 'none');

  // the Preview crash box: Preview and local hosts only, never the live site; message + two stack lines; text only; wired at the top
  const err = new Error('boom at Enter Campus');
  err.stack = 'Error: boom at Enter Campus\n    at OnlinePill (index.js:2:31420)\n    at renderWithHooks (vendor.js:48:51808)\n    at third (x.js:1:1)';
  const lines = crashLines(err);
  const main = readFileSync('src/main.tsx', 'utf8');
  const box = readFileSync('src/ui/crashBox.ts', 'utf8');
  const boundary = new CrashBoundary({ children: 'game' } as never);
  const caughtState = CrashBoundary.getDerivedStateFromError();
  const before = boundary.render();
  boundary.state = caughtState;
  const boxTerms: Array<[string, boolean]> = [
    ["!crashBoxOn('mvit-world.pages.dev')", !crashBoxOn('mvit-world.pages.dev')],
    ["!crashBoxOn('MVIT-WORLD.PAGES.DEV')", !crashBoxOn('MVIT-WORLD.PAGES.DEV')],
    ["crashBoxOn('feat-room.mvit-world.pages.dev')", crashBoxOn('feat-room.mvit-world.pages.dev')],
    ["crashBoxOn('3b1ebf69.mvit-world.pages.dev')", crashBoxOn('3b1ebf69.mvit-world.pages.dev')],
    ["crashBoxOn('localhost')", crashBoxOn('localhost')],
    ["crashBoxOn('192.168.1.5')", crashBoxOn('192.168.1.5')],
    ["!crashBoxOn('example.com')", !crashBoxOn('example.com')],
    ["!crashBoxOn('mvit-world.pages.dev.evil.com')", !crashBoxOn('mvit-world.pages.dev.evil.com')],
    ["lines?.message === 'boom at Enter Campus'", lines?.message === 'boom at Enter Campus'],
    ["lines.stack.length === 2", lines.stack.length === 2],
    ["lines.stack[0].startsWith('at OnlinePill')", lines.stack[0].startsWith('at OnlinePill')],
    ["crashLines(new Error('ResizeObserver loop completed with und", crashLines(new Error('ResizeObserver loop completed with undelivered notifications.')) === null],
    ["crashLines('plain text')?.message === 'plain text'", crashLines('plain text')?.message === 'plain text'],
    ["before === 'game'", before === 'game'],
    ["caughtState.failed", caughtState.failed],
    ["boundary.render() === null", boundary.render() === null],
    ["/<CrashBoundary>[\\s\\S]*<App \\/>[\\s\\S]*<\\/CrashBoundary>/.tes", /<CrashBoundary>[\s\S]*<App \/>[\s\S]*<\/CrashBoundary>/.test(main)],
    ["/installCrashBox\\(\\)/.test(main)", /installCrashBox\(\)/.test(main)],
    ["/'unhandledrejection'/.test(box)", /'unhandledrejection'/.test(box)],
    ["/'error'/.test(box)", /'error'/.test(box)],
    ["!/innerHTML|backdrop-filter/.test(box)", !/innerHTML|backdrop-filter/.test(box)],
    ["/location\\.reload\\(\\)/.test(box)", /location\.reload\(\)/.test(box)],
    ['both voices have the crash strings', (['general', 'local'] as const).every((v) => COPY[v].hud.crashTitle.length > 0 && COPY[v].hud.crashReload.length > 0 && COPY[v].hud.crashClose.length > 0)],
  ];
  check('Preview crash box: on feat-room / hash Preview deploys and local copies, never mvit-world.pages.dev; the message and the first two stack lines; harmless noise ignored; the top boundary and window errors feed it; text only, both voices',
    boxTerms.every(([, ok]) => ok), boxTerms.filter(([, ok]) => !ok).map(([n]) => n).join(' | ') || 'all');
})());

// ---- 50 phones vanish at once (the 51 "errors" on the Preview room's dashboard were 51 connections that ended without a close frame,
// Cloudflare's `canceled`, not exceptions): on a runtime that throws for a dead socket, the Worker's guarded port lets nothing escape
{
  const playVanish = (guard: boolean) => {
    let t = Date.UTC(2026, 11, 21, 9, 0, 0);
    let timerAt = 0;
    const alive = new Map<string, boolean>();
    const heard = new Map<string, string[]>();
    let thrownAt = 0;
    // as the runtime: a socket that is gone throws on send, close and its attachment
    const raw = {
      send: (id: string, text: string) => {
        if (!alive.get(id)) {
          thrownAt++;
          throw new Error("WebSocket send() after close");
        }
        (heard.get(id) ?? heard.set(id, []).get(id)!).push(text);
      },
      close: (id: string) => {
        if (!alive.get(id)) {
          thrownAt++;
          throw new Error('WebSocket already closed');
        }
        alive.set(id, false);
      },
      keep: (seat: Seat) => {
        if (!alive.get(seat.id)) {
          thrownAt++;
          throw new Error('attachment on a closed socket');
        }
      },
    };
    const port: RoomPort = {
      ...(guard ? guardSockets(raw) : raw),
      lastPing: () => t,
      later: (at) => void (timerAt = timerAt && timerAt <= at ? timerAt : at),
      save: () => {},
    };
    const room = new RoomCore(port, () => t, [], null, ROOM_LIMITS.pv);
    const run = (ms: number) => {
      const end = t + ms;
      while (timerAt && timerAt <= end) {
        t = timerAt;
        timerAt = 0;
        room.tick();
      }
      t = end;
    };
    let escaped = 0;
    const tryIt = (f: () => void) => {
      try {
        f();
      } catch {
        escaped++;
      }
    };
    const ids = Array.from({ length: 51 }, (_, i) => `v${i}`);
    for (const [i, id] of ids.entries()) {
      alive.set(id, true);
      tryIt(() => room.open(id));
      tryIt(() => room.message(id, JSON.stringify({ t: 'hi', card: { name: `Bot ${i}`, dept: 'CSE', colour: '#123456', style: 'neutral' } })));
      tryIt(() => room.message(id, JSON.stringify({ t: 'p', p: [i % 10, 0, Math.floor(i / 10), 0, 0] })));
    }
    tryIt(() => run(2000));
    // the 50 lines die together; the runtime notices them one by one (each close event a broadcast to sockets that are already dead)
    for (const id of ids.slice(1)) alive.set(id, false);
    tryIt(() => run(200));
    for (const id of ids.slice(1)) {
      tryIt(() => room.leave(id));
      tryIt(() => run(40));
    }
    tryIt(() => run(3000));
    const gone = (heard.get('v0') ?? []).filter((m) => m.includes('"t":"-"')).length;
    return { escaped, thrownAt, seats: room.seats.size, gone };
  };
  const guarded = playVanish(true);
  const bare = playVanish(false);
  const replies = [closeReply(1000, true), closeReply(1001, true), closeReply(4030, true), closeReply(1005, true), closeReply(1015, true), closeReply(1004, true), closeReply(1006, false), closeReply(1000, false)];
  const worker = readFileSync('workers/campus-room/src/index.ts', 'utf8');
  const bots = readFileSync('scripts/room-bots.mjs', 'utf8');
  check('50 of 51 phones vanish at once: the runtime throws on every dead socket, the Worker\'s guarded port lets 0 errors escape, the room empties to the one left, who hears all 50 go; a line that died gets no close answer, a real close its own code (else 1000); a stopped bot run closes its sockets',
    guarded.escaped === 0 && guarded.thrownAt > 0 && guarded.seats === 1 && guarded.gone === 50 && bare.escaped > 0 &&
    replies.join() === '1000,1001,4030,1000,1000,1000,,' &&
    /\.\.\.guardSockets\(/.test(worker) && /closeReply\(code, wasClean\)/.test(worker) && /process\.on\('SIGINT', quitClean\)/.test(bots),
    `guarded: ${guarded.escaped} escaped of ${guarded.thrownAt} throws, ${guarded.seats} left, ${guarded.gone} told; unguarded: ${bare.escaped} escaped`);
}

// ---- Last Bench Dodge 1v1 (Throw vs Dodge) and its global scorecard (scripts/verify-dodge.checks.ts)
pending.push(dodgeDuelChecks(check));
pending.push(updateChecks(check));
// The daily autopilot: the paper, the concept, the switches and the morning robot (scripts/verify-daily.checks.ts)
pending.push(dailyChecks(check));
pending.push(weatherChecks(check));
// Pongal 2027, the quick reactions and the three Spider-Men (scripts/verify-pongal.checks.ts)
pongalChecks(check);
emoteChecks(check);
console.log('\n== Christmas week: Three Santas, the parcel, the carol ==');
xmasFunChecks(check, funBudget, (x, z, feet) => hitAt(x, z, BODY, feet));
console.log('\n== New Year 2027 activities: the World Countdown, Tomorrow\'s Daily, Chai Cheers, Arrear Clearance ==');
newYearFunChecks(check, funBudget, (x, z, feet) => hitAt(x, z, BODY, feet), walkable);
console.log('\n== The Campus Ride, the feel of a match, the player\'s own look ==');
rideChecks(check, (x, z, r) => hitAt(x, z, r));
combatFeelChecks(check, BODY);
lookChecks(check);
mountFeelChecks(check);
highwayChecks(check);
// The girl and the neutral character beside the OG (scripts/verify-figure.checks.ts), each part in a block of its own
{
  figureLookChecks(check);
  figureMotionChecks(check);
}
{
  figureRigChecks(check);
}
{
  figureCampusChecks(check);
  ogChecks(check);
}
console.log('\n== South of the junction: the avenue, the public roads, the swap ==');
southChecks(check, { full, low, walkable, solids, trunks: trunks.length, areas: areaCalls, lobby: funBudget.lobby, zoned: [steam, restingPens, pattaniMesh, ...guardMeshes, stoneBudget, stoneMarks, rainBudget, sheruTiers.full], season: [christmas.decor, christmas.lights] });
console.log('\n== The owner\'s /ops page, its visit counter and the locked test links ==');
pending.push(opsChecks(check, funBudget));
// The Beta launch polish (scripts/verify-launch.checks.ts); last, on its own: it swaps the page's canvas and share sheet for its own for a moment
pending.push(Promise.all([...pending]).then(() => launchChecks(check)));

Promise.all(pending).then(() => {
  console.log(`\n${failures ? `${failures} CHECK(S) FAILED` : 'ALL CHECKS PASSED'}`);
  if (failures) process.exitCode = 1;
});
