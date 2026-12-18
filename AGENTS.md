# MVIT World: Agent Guide

Shared brief for every coding agent on this repo (Claude Code, Antigravity IDE).

## Read before any edit
1. `docs/HANDOFF.md`: current status, last change, next goal
2. `docs/CAMPUS_BLUEPRINT.md`: canonical coordinates and zone boundaries
3. `docs/VERIFIED_PATTERNS.md`: approved visual recipes

## Hard constraints (low-end Windows laptop)
- NEVER open a visible browser window, run Chrome QA, or use browser subagents. The user checks in one Chrome tab.
  The one exception: **headless** screenshots with `npm run shots`, on demand (see Verify and deploy). No window opens.
- `dpr <= 1.15`, draw calls `<= 60`. The user can read live numbers with `?debug`.
- Triangles have no fixed ceiling. Spend them where players stand close, and keep the practical habits: merge into chunks, instance repeats,
  drop or simplify what is far away (`DETAIL_REACH` in `campusScene.ts`). **Fast must stay clearly lighter than Full**: `npm run verify`
  fails when Fast draws more than 90% of Full's triangles.
- Lights: 1 `HemisphereLight` + 1 `DirectionalLight`. No `PointLight`s.

## Architecture (Vite + React + R3F + bvhecctrl + SeasonPlugin)
| Path | Role |
|---|---|
| `src/App.tsx` | Canvas, HUD, app state, URL params (`?debug`, `?time=HH:MM`, `?season=`, `?lowspec=1`, `?touch=1`, `?autospawn`, `?view=first\|front\|drone` (for shots from above, `&zoom=N&dpitch=N`: the drone's distance and pitch), `?vibe=local`, `?day=YYYY-MM-DD`, and for shots `?at=x,z,yaw` (with `&look=N` for the Follow pitch, negative up), `?seat=<id>`, `?play=pens`, `?id=1\|0` (arrive with the ID lanyard on or off), `?hold=<snack>`, `?dog=follow`, `?pt=chase\|cut\|lap` with `&beat=0..2` or `&gate=N` (`?pt=chase` is a live chase to test by hand; `&ptfreeze=1` holds him still for the shot), `?arena=1` or `?play=league` (Ground League, with `&at=x,z,yaw,y` to stand elsewhere on the ground, `&clock=N` for an N-second match, `&gear=paper\|bottle\|balloon`, `&firing=1` to hold the trigger, `&duck=1` to start crouched, `&pitch=N` for the opening look in radians, positive down; `&autostart=1` skips the Squad Lobby into a 4v4 with bots, `&room=XXXX` joins a friend's room, `&hud=edit` opens the Custom HUD editor, and for shots `&down=1` kneels you and `&feed=demo` fills the kill-feed), `?open=paper\|board\|canteen` (opens that window on arrival). Without `autospawn` the live title screen opens |
| `src/core/world/layout.ts` | Positions, splines, bounds, spawn |
| `src/core/world/build/` | One builder per area (gate, main block, auditorium...). Each adds its geometry **and** its colliders to a `CampusContext`. `frontCampus.ts` holds the black steps, the Central Park globe and walks, and the entry-road signs (all inside `ctx.later`) |
| `src/core/world/geo.ts` | `GeoBuilder` (merged geometry), `ColliderSet`, surface ids (`SURF`) |
| `src/core/world/materials.ts`, `surfaces.ts` | All GLSL (surface, foliage, water, sky, lamp pools) and the generated texture array |
| `src/core/world/campusScene.ts` | `createCampusScene()`: the static world as plain three.js objects, used by the app and by `npm run verify` |
| `src/core/world/CampusWorld.tsx` | Mounts that scene, the three `StaticCollider`s (world, slim posts, tree trunks), lights and the season layers |
| `src/core/world/palette.ts` | IST time-of-day keyframes: sky, fog, lights. Blue hour at 19:12 (teal sky and ambient, amber windows and lamps, `afterglow`: a thin warm band low over the sunset side). Windows: `windowWake` (0..1 through the evening) lights each room at its own moment with a brief blink (`wakeLight` in the surface shader), all in one lamp colour; `windowEmissive*` no longer drive the shader |
| `src/core/world/foliage.ts` | Tree placement with site rules, and the canopy spheres used by the camera |
| `src/core/world/textures.ts` | Registry that restores every procedural texture after a GPU purge |
| `src/core/scene/` | `Lookdev.tsx` (2 lights, cached shadow map), `sun.ts`, `ContextRecovery.tsx` (Android tab-resume) |
| `src/core/controller/` | `Player.tsx` (BVHEcctrl + camera), `motion.ts` (walk 3.6, run 10.2), `walkFeel.ts` (the eye camera's distance-driven step bob, landing dip, sprint lens, footsteps; off with reduced motion), `viewModes.ts` (the four views; Follow is the close over-the-shoulder framing with `shoulder`, `ahead`, `portraitDist` and `aimHeight()`), `turnFollow.ts` (A/D or the stick to a side turns the view with you, in proportion to the steering; a hand on the camera holds it for `LOOK_HOLD`), `cameraShot.ts` (lets a scene borrow the camera), `canopyCamera.ts`, `MobileControls.tsx`, `sprintStick.ts` (thumb stick: walk, run, sprint lock) |
| `src/core/npcs/`, `src/core/characters/` | NPC roster and walks, `greeter.ts` (the friend who waves at the pen bench), one instanced avatar mesh. `iPose` carries fade, wave and sit; 15 of 16 vertex attributes are in use, so pack new per-person values into it. Optional parts are look bits in `iAnim.z` (1 long hair, 2 backpack, 4 kurta, 8 bun, 16 ID lanyard) |
| `src/core/characters/heroRig.ts`, `heroShape.ts`, `heroCrowd.ts`, `scripts/hero-atlas.py`, `scripts/hero-sheet.py`, `public/textures/hero-atlas.webp` | The player's hero (the 'boy' look): one `SkinnedMesh`, one material, 12 bones, about 1,700 triangles with the Santa hat, lofted from the turnaround's silhouette. The atlas holds one cylindrical strip per part (head, torso, arms, legs), baked round from the back midline by blending front, side (mirrored for the left) and back by the surface normal, so the only seam is at the back; then smoothed and softly posterized to sit with the flat NPCs. The hat is in the same mesh (red/white swatch texels), collapsed unless `uHat`. `heroCrowd.ts`: remote heroes, `SkeletonUtils.clone` of one cached rig into a pool (a material each, shared geometry and atlas, never disposed), off-screen ones skipped, far ones posed every 3rd frame; `CampusNPCs` draws the nearest `HERO_REMOTES` (7) live 'boy' players with `skin` 0, `matchVisuals` the league bots (team jersey). `hero-sheet.py` makes contact sheets from the shots. `heroShape.ts` and the atlas are generated: change the picture or `hero-atlas.py`, then `python scripts/hero-atlas.py` (Pillow, numpy, opencv; reads `tmp_hero/hero_turnaround.png`). `poseHero()` takes the old avatar's channels (stride, carry, wave, sit, lean, hip) plus speed (walk, run, sprint) and a kick (K, or `heroKick()`); `heroHand()` places the snack and gear. Jersey tint keys the shirt's cyan in the shader. `?hero=0` (kept on the device, `?hero=1` back) draws the old instanced body; shots: `?orbit=N` swings the camera round the player, `?kick=0..1` holds a kick, `?gait=walk|run|sprint&phase=N` holds a stride, `?hat=1` the Santa hat, `&team=orange` (with `autostart`) plays for Orange |
| `src/core/selfie/`, `src/ui/selfie/` | Selfie Mode (P, or the HUD's camera chip; not in Ground League, on a seat, in Holiday Snap, a cut-scene or a PT Sir chase: App's `selfieAllowed`). `selfie.ts`: the state (`selfieOn`, `selfiePose`, `selfieReach`), the rig (`selfieRig`: the lens's bearing, height and reach, `shown` 0..1, `shots`, and the lens Player last placed) and `selfieLens()`, the framing (pure): **the lens is the phone** (nothing of a phone is drawn), the view turned so the face lands on `SELFIE.place` (low, to one side). Player draws the lens over its own view (`SELFIE.blend`), pulls it in for walls and leaves, holds the player still (no stick, jump, run or kick) and turns the hero to it. The phone arm is aimed each frame (AvatarKit: `selfieArmTarget()`, a point the stretched arm reaches just past the picture's bottom edge; heroRig's `selfieArm()` solves the shoulder in closed form), the other arm from `SELFIE_FREE`; verify checks the face's place, that the hand never enters the picture and Flex's elbow. `selfieHidesOverlays()`: the game's marks in the world (guards' cones, Oru Kal's ring and chevron, an errand's beacon, the papers' flags) step aside while it is out. `capture.ts`: the shutter (`SelfieShutter` inside the Canvas). `ui/selfie/`: `SelfieHUD` (1-3 poses, X stick, Space or Enter shoots, Esc or P leaves), `SelfiePreview` (Wide / Square / Story, Clean / Stamp / Polaroid, kept on the device; Share through `shareFile`, Save, long-press on the `<img>`), `selfieCard.ts` (the JPEG). Shots: `?selfie=1` with `&pose=wave\|flex`, `&reach=stick`, `&syaw=N`, `&spitch=N`, `&snap=1` (the frame and look from the shot's `storage`); `npm run shots -- selfie` |
| `src/core/copy/` | `dictionary.ts`: every text of the app in two voices (`general`, `local`). Components use `useCopy()` and never branch on the mode |
| `src/core/data/` | News feed and player progress behind repository interfaces; `index.ts` picks the implementation (localStorage and JSON now, Supabase later). `progressRules.ts` is pure, `editions.json` is the feed, `freshness.ts` is the tiredness every game shares, `pens.ts` holds the pens and Bench Ranks, `conduct.ts` is Campus Conduct (0..100, starts at 75) and the ID lanyard (worn while `conduct.idDay` is today). `dailyTasks.ts` picks Today on Campus (3 tasks a day, seeded by the day; finishing them moves the streak and attendance, `completeTask` in `progressRules.ts`), `taskSignals.ts` carries the tasks whose moment is in the scene, `wardrobe.ts` is the hero's wardrobe (cap, backpack, glasses, press badge, gold lanyard; bits 1-16 on `LiveCard.wear`) |
| `src/ui/TodayOnCampus.tsx`, `src/ui/Wardrobe.tsx` | The day's checklist (profile card and Campus Board) and the wardrobe on the profile card |
| `src/core/fullscreen.ts`, `src/ui/ScreenButton.tsx` | Fullscreen with the webkit fallback and a landscape lock, on Play and on entering Ground League on a touch device, and the ⛶ toggle in both HUDs. `public/manifest.webmanifest` asks for fullscreen when installed |
| `src/core/audio/` | `sfx.ts`: synthesized sounds and vibration, with one mute switch. `ambience.ts`: the soundscape of a bench (breeze, leaves, water, crickets, birds, tea stall). `worldAmbience.ts`: the roaming soundscape (`roamAmbience`): day breeze and birds, night crickets with chimes by APJ, the arena crowd with a drum for the countdown and the final points; it starts on the first tap or key and follows the one mute switch. `voiceClips.ts`: where recorded student voices go later, and `playReaction()`, which reads `public/voices/manifest.json` on first use (empty now; drop recordings in without a build). `soundtrack.ts`: the music, synthesised (title theme, day/dusk/night by the IST hour, `watch` below 50, `chase`), its own volume (`musicVolume`, ⚙ and title Settings) under the one mute switch; App picks the mood with `pickMusic()`. No audio files yet, and never machine speech |
| `src/core/world/newsStands.ts` | Stand positions and the canteen site. `build/newsStands.ts` builds the racks, `NewsStandLayer.tsx` draws the flags |
| `src/core/world/spots.ts` | Every place that answers to `E` or a tap (paper, canteen, campus board, pen bench, seats, Prof. Bora and his horn). Add new interactive places here. `WindowId` is a `SpotAction` that opens a window; `sit`, `horn` and `pattani` do not |
| `src/core/world/pattani.ts`, `pattaniRig.ts`, `PattaniLayer.tsx`, `pattaniCues.ts` | Prof. Bora, the silent lecturer in West Parking (an original character), his lime hatchback (`build/props.ts`), Kutty and its six hiding spots. The rig is one mesh, one draw call: parts follow `uParts` matrices posed on the CPU; `reach()` solves an arm for a hand position |
| `src/core/world/guards.ts`, `guardWatch.ts`, `guardRig.ts`, `GuardLayer.tsx` | Campus security. `guards.ts`: the three guards (gate, parking, ground patrol) as data, their cones, patrol, and the line-of-sight test against parked cars. `guardWatch.ts`: the rules without three.js (gate ID check, suspicion, catches, horn alert); App turns its events into conduct, sounds and toasts, verify plays it through. `guardRig.ts`: one draw call per guard on Prof. Bora's skeleton (`RigBuilder`, `createRigMaterial` and `reach()` are shared from `pattaniRig.ts`), plus every vision cone in one instanced draw call |
| `src/core/world/seats.ts`, `src/core/scenic/`, `src/ui/scenic/` | Sit and chill: the seats and their camera pictures; the part of the day, the order of the subtitles and the seat camera; the overlay |
| `src/core/canteen/` | Snacks, prices and perks. `snacks.ts` is the data, `perks.ts` is pure, `usePerks.ts` runs the clock. `carry.ts`: the snack in the hand (taken, held, eaten or given), one shared object like `livePlayer`; `heldSnack.ts`: its little shapes. The arm pose rides in `iPose.y` below zero (`carryArm`/`carryHand` in `avatarMesh.ts`) |
| `src/core/world/dog.ts`, `dogRig.ts`, `DogLayer.tsx` | Biscuit, the canteen dog: the rules without three.js (lounge, beg, eat, follow on the player's own footsteps, winded, home), one rig draw call with its own shadow and heart, and the layer that feeds it the player and plays its sounds. App offers `feed` / `pat` next to it |
| `src/core/world/vipCorner.ts`, `build/vipCorner.ts`, `sheruRig.ts`, `sheru.ts`, `SheruLayer.tsx`, `rainMesh.ts` | Sheru Bhai's VIP corner at the gazebo garden's front steps (all year, Christmas included; `VIP_ON` switches it off). `vipCorner.ts`: the data in the entrance's own frame (`vipAt`, `vipLocal`): the carpet up the steps, the stanchions, the Petition Box, the reception line on the terrace (Sheru beside the carpet's head, a bodyguard across and one at his shoulder: the carpet stays the steps' way in) and the car on the plaza paving. `build/vipCorner.ts`: the static props in the courtyard and vehicles chunks (no new calls) and their colliders (people and posts thin). `sheruRig.ts`: Sheru and both bodyguards as ONE rig call on the guards' program (`guard-rig`, 15 parts), Full and Smooth builds, his gestures (`SHERU_HANDS`, solved by `reach()`). `sheru.ts`: Make It Rain's clock and cooldown (no three.js). `SheruLayer.tsx`: poses them (boss stance, a wave as you come up, the aviators, a pose per shutter for a selfie within `SHERU_SELFIE_RANGE`, the fling), his lines in an HTML card (`.sheru-say`, never in a photo, hidden while the selfie is out) and the rain: `rainMesh.ts`, one instanced call only while a burst plays. Spots 'rain' and 'petition' (App's `sheruActs`): **for show only, never coins, attendance or conduct**. Shots: `?rain=0.4` holds a burst; `npm run shots -- vip` |
| `src/core/world/ptSir.ts`, `ptRig.ts`, `PtSirLayer.tsx`, `src/core/activities/ptLap.ts`, `src/ui/cutscene/` | PT Sir. `ptSir.ts`: the rules without three.js (when he comes, the chase on the player's own footsteps, the cooldown, the cut-scene timeline, the lap's gates round the Sports Ground). `ptRig.ts`: one draw call on the guards' skeleton, with his own ground shadow. `PtSirLayer.tsx`: ticks the chase, poses him, and drives the cut-scene's camera beats through `cameraShot`. `ptLap.ts`: the lap, a mission that is not on the board. `Cutscene.tsx`: letterbox, subtitles, the fade and Skip |
| `src/core/activities/` | `ActivityPlugin` contract (`types.ts`), `registry.ts`, the mission runner (`mission.ts`, `MissionScene.tsx`), the Tea Run, Kutty Is Missing (`lostElephant.ts`) and `penFight/` |
| `src/core/presence/` | Live students. `campusNet.ts`: the shared campus channel over PeerJS (the first one in is the hub under a well-known id and passes positions on; 16 to a channel, 4 channels; a later channel's hub knocks on the earlier ones and moves everybody over, so nobody stays split; Ground League keeps the place but hides the player (`setCampusAway`); given up on `pagehide`, in a hidden tab and with `?solo=1`). `createCampus(io)` takes its clock and broker from outside: verify plays several devices on `scripts/fake-broker.ts`. `crowd.ts`: checks every field a stranger sends and eases people between messages (pure). `LiveLayer.tsx`: name tags and who is near enough to wave at. `flair.ts`: the wave's timing and the Santa hat. Bodies are drawn in `CampusNPCs`' own instanced mesh: no extra draw call |
| `src/core/data/hype.ts`, `src/ui/HypeVote.tsx`, `src/ui/HypeTotal.tsx` | Votes for `soon` board cards and students' stories. Devices merge sets of voter ids when they meet on the campus channel, and with the vote server: `hypeBook.ts` (pure, shared), `voteSync.ts` (asks on opening, every minute, after a vote; stops where there is no server, as in `vite dev`), `functions/api/votes.ts` (Pages Function, one KV key per voter). A new card that takes votes must be added to `VOTE_CARDS`; verify says so. Every student's Support Story counts in **one** card, `npc-stories` (`STORY_CARD`, "NPC Stories & Quests"): `supportStory(npcId)` remembers whose card was tapped (`HypeState.stories`, this device only) and votes once; the old per-student cards (`npc-divya`...) fold into it wherever they arrive (`cardOf` in `mergeHype`, the server's `cardsOf`, the saved copy). Never give a student a card of their own again Every card shows its count from the first vote; the Campus Board opens with the total and the three leaders (`rankHype`, real cards only). `UPVOTE` and `REACTIONS` are the votes for the game itself at the bottom of the ⚙ drawer (`SettingsDrawer.tsx`), kept out of that total. Never seed or invent a number |
| `src/ui/LiveCard.tsx`, `src/core/presence/chit.ts` | Another live player's card (T, the chat chip or a tap on them): fist bump and four ready-made lines. A line travels as a number (`Act` in `crowd.ts`) and is printed in the reader's voice (`person.lines`), as a bubble over the speaker. `chit.ts`: the Christmas fortunes, also sent as a number (`festive.chits`, `CHIT_COUNT` in both voices); the latest one hangs on the tree as HTML, no draw call |
| `src/ui/SettingsDrawer.tsx` | The HUD's ⚙ drawer: voice and graphics. Players read `Smooth` / `High`; in code and docs the tiers stay Fast / Full (`lowSpec`). Phones and tablets start on Smooth (`detectAutoLowSpec`) |
| `src/seasons/festive.ts`, `src/seasons/christmas/treasure.ts`, `src/ui/festive/` | The wish star, the wish link (`?xmas=1&from=Name&dept=CSE`, which also turns Christmas on), the instant catch, Holiday Snap. `festive.ts` is the only bridge between the season's layer and App |
| `src/core/league/`, `src/ui/league/` | MVIT Ground League (Local: Ground-u Gethu Cup), the 4v4 arena on the Sports Ground. `arenaLayout.ts`: the arena frame (u along the pitch, v across), spawns, every prop's place, the 8 grids, the desk, the curtain timing. `buildArena.ts`: GeoBuilder geometry and colliders for the whole arena, cached per tier. `arenaScene.ts`: four meshes plus one shadow proxy. `ArenaWorld.tsx` is the lazy chunk (`React.lazy` in `groundLeague.tsx`). `leaguePalette.ts`: the floodlit evening. UI: the Squad Lobby (`ui/league/LeagueLobby.tsx`: 4v4 / 2v2 / 1v1 / practice, Team Blue and Team Orange side by side, any open seat a tap away for host and guests, the host's Fill Empty Slots with Bots switch, a 4-digit room code, an invite link `?arena=1&room=XXXX`), curtain, HUD with the ground's mini-map. **Rooms**: `squad.ts` (the lobby store, PeerJS loaded lazily, peer id `mvit-ground-league-<code>`; the host runs the match, guests send input 20 times a second and get snapshots 12 times a second; a seat that drops becomes a bot, with bots off too), `seats.ts` (pure: `seatsOf` gives the seats a match fields in athlete id order, `athleteAt` a seat's id, `reseat`/`takeSeat` the lobby's moves; the host may sit anywhere and a bots-off match has fewer athletes, so never assume athlete 0 is the host or that ids are `teamSize + slot`) and `matchNet.ts` (pure, shared with verify: `snapshotOf`, `applySnapshot`, `easeGuest`). **The match (Phase 2A)**, pure and shared with verify: `leagueRules.ts` (gear, `MATCH` numbers), `leagueMatch.ts` (`createMatch`/`stepMatch`: splashes, Cleanliness, kneel and High-Five, desks, drums, crate, score), `leagueBots.ts` (roles, peeking, reviving), `navGrid.ts` (the bots' walking map, verify's rules, A*), `splash.ts` (segment vs cover prisms), `matchWorld.ts` (both, cached per tier). Drawn by `matchVisuals.ts` (seven instanced meshes, one call each) and `gearMesh.ts` (the hand kit, one mesh for all three gear); `MatchScene.tsx` reads the keys, the mouse (pointer lock) and the camera and runs it; `leagueLive.ts` stores carry it to `AvatarKit`, `Player` and `ui/league/MatchHUD.tsx`. **The shooter camera**: `tpsCamera.ts` (pure, shared with verify) places the Shoulder and Eyes lens; `leagueAim` in `leagueLive.ts` holds the aim yaw and pitch that mouse, drag and touch feed through `lookBy` |
| `src/core/activities/oruKal/` | Oru Kal (General: One Stone Home), kick one stone down the avenue from the chalk cross (`START`, x -16) to the ring at the hostel end (`HOME`), par 8. `rules.ts` is pure (the roll, the **strike window**, the run, its endings; verify plays it). `live.ts`: the one stone and its run (`stoneGame`, module state, survives a Canvas remount) and `stoneNear`. `StoneLayer.tsx` (mounted with the campus, not in Ground League) moves and draws the stone in and out of a run; the first kick off the cross starts the activity (App `kickOff`). `index.tsx`: the plugin, its copy in both voices and the Scene, which only scores. `stoneMesh.ts`: 2 draw calls near the avenue (`COURSE_ZONE`). Kick is `heroActions.kick` (K for every look, the touch Kick button beside Jump); only the hero swings a leg. Only a stone on the cross or in a run answers a kick (`kickable`): a loose stone is never a toy that follows the player round campus, it goes back to the cross. Shots: `?stone=x,z` puts the stone there, `?play=stone` starts a run |
| `src/core/activities/penFight/` | `physics.ts`, `match.ts`, `bots.ts`, `slingshot.ts` are plain rules without three.js; `PenFightScene.tsx` draws them, `benchShot.ts` frames them. The bench itself: `world/penBench.ts` and `build/apj.ts` |
| `src/ui/daily/`, `src/ui/canteen/`, `src/ui/penFight/` | The MVIT Daily; the canteen menu and the perk chips; lobby, scoreboard, result and share card of the pen fight. `shareImage.ts` holds what the 1080 x 1920 share cards use (these two and the Christmas postcard, `ui/festive/chitCard.ts`) |
| `src/ui/conduct/` | The conduct stamp (`ConductBanner`), the HUD ID chip and the meter on the profile card (`IdChip.tsx`) |
| `src/ui/` (`CampusBoard`, `ActivityCard`, `Sheet`, `ScrollArea`) | Activity board, running-activity card, shared window frame, scrolling area with a fade and a "More below" cue |
| `src/core/perf/` | `quality.ts` (tiers), `AdaptiveResolution.tsx` (lowers the resolution when frames are slow), `detailZones.ts` (viewport load balancing: what is drawn and how often it animates, by distance, screen and Drone view), `BootCompile.tsx` (compiles every material a few frames after mount, hidden zone-gated meshes included, then any mesh added later: no shader compiles on first sight), `FrameMeter.tsx` (`?fps=1`: FPS, worst frame in 2 s, our JS vs `gl.render` ms, GPU ms of the scene and of the last shadow redraw where the browser has timer queries (`gpuTimer.ts`), dpr, programs, long tasks, spikes over 25 ms and 1.6x the median (marked when they drew the shadow map), the last hitch over 100 ms split into js / render / other with any program compiled in it; `&adapt=0` holds one resolution, `&cut=foliage,buildings,ground,shade,pools,sky,water,rails` leaves that out of the camera's view to see its cost; `npm run shots -- gpu-` prints the meter for the gate and the avenue on a 950 x 426 Smooth phone, whole and cut) |
| `src/core/scene/shadowCasters.ts` | The shadow pass's own layer and casters: one merged proxy of all static architecture and two tree meshes refilled when the map is redrawn (3 calls, plus the season's) |
| `index.html` `#boot`, `src/ui/title/` | The boot screen: plain HTML/CSS painted before any script, with `window.__boot.stage(p)` / `.done()`; `BootProbe` (inside the Canvas) fills its tips from the dictionary and lifts it after the first real frames. `TitleScreen.tsx`: the live title at the Main Gate (menu, quick bar for name / dept / avatar, Customize, Settings, Credits); `core/scenic/titleShot.ts` frames the avatar (`titleStage` turns the body to the lens). The title is at night (`TITLE_HOUR` in App) unless `?time=` names an hour. The old card (`SpawnModal`) is now only the profile card from the HUD |
| `src/core/league/hudLayout.ts`, `src/ui/league/HudEditor.tsx` | Ground League's Custom HUD (phone kit only): per-control offset (share of the screen), size 70-140% and opacity 40-100%, landscape and portrait saved apart in localStorage; presets `thumbs` (2-Thumb) and `claw` (3-Finger Claw). Controls take `hudStyle()` (CSS `translate`/`scale`, which stack on a class's own `transform`). The editor draws its own copy of the kit with the match's classes; `hudEditing` hides the live kit meanwhile. Opened from the Squad Lobby or the match menu (⚙ in LeagueHUD; `&hud=edit` for shots) |
| `src/ui/Sheet.tsx` (`tac-*` in `index.css`) | The V2 tactical window frame: angled banner (`tone` crimson / slate / gold), voice pills, `sections` that tab on a phone (full height) and stack on a larger screen. The Daily uses the same classes; its card is `tac-news`, which recolours the print classes for a dark page |
| `src/seasons/` | `SeasonPlugin` contract (`types.ts`) and registry; seasons plug in without editing core. `calendar.ts` says when each is on (IST; `?season=` overrides). `christmas/`: the Starlight Tree and light canopy at APJ Space, paper stars, roof festoon, plum cake |
| `src/teaser/`, `scripts/trailer.mjs`, `scripts/trailer/clock.js` | The teaser "The Campus Never Closes", rendered offline (`npm run trailer`, into `tmp_trailer/`, gitignored): `mvit-world-teaser-16x9.mp4` and `-9x16.mp4` (1080p, two-pass, under 25 MB) plus `-master.mp4`. `edit.ts` is the film as data (shots with their clock, place, staging params, camera moves, keys, `cues` and `hours`; lines, slams, ticks; 120 BPM, so the clock's tick is every other beat) and is read by Node as it is (erasable types only). The recorder runs **one** headless page per shot with `?cine=1` (`cine.ts`: no AdaptiveResolution; `window.__cine` drives `cameraShot` with `snap` (no glide), moves the hour for the timelapse (`cineStage.hour`, App rebuilds the palette; `?time=` takes seconds) and fires App's staging cues (`?pt=chase&cue=1`)) and `clock.js` (owns `performance.now`, `Date.now`, timers and rAF: live while the game boots and stages, then stepped 1/30 s per frame, each picture read from the canvas in the same task). It waits for the player to reach `at=` before holding the clock (a slow boot delays that teleport). **The player's controller covers only two thirds of a 1/30 s step**: a shot where the player moves is stepped twice a frame. **Under `?cine=1` a run keeps its heading whatever way the lens looks** (Player.tsx); in the game a shot holds the player still. `Compositor.ts` (`?teaser=1&fmt=land\|port`, DOM only) lays the hour's grade, the clock badge and big clock, the words, slams and cards over those frames, piped to ffmpeg with `score.ts` rendered offline. `?teaser=1` alone plays `trailer.mp4` if the site carries one. `?nosound=1` mutes the game |
| `src/reel/reel.ts`, `scripts/reel.mjs` | The showcase reel, opening on the real drone clip (`tmp_real/1000133406.mp4`, not in git; 1920 x 1080, 24 fps; a watermark top right from 0:17, so 16:9 never shows the clip past it). `npm run reel` records `reel.ts`'s shots like the teaser's recorder but at **24 fps** (the clip's), sets the hour and the lens's exposure every frame (`__cine.exposure`, App's `gl` through `cineStage.gl`), and cuts with the real footage in ffmpeg into `tmp_reel/` (gitignored). The flare cut: the clip burns to white under the canopy (cut at 9.7 s), the game picks up the same pull-back burnt out (`burn`) and recovers like auto-exposure. 9:16 is a centre crop of the clip, so the game's shots keep the same vertical field of view in both formats. `--onion` lays the game's first 1.5 s at 50% over the clip after the cut (match a camera by it). `--only=sundial,pullback` records those shots only; a shot without `burn` is cut on its own (`reel-<id>-<fmt>.mp4`, grain and clock). Shots take keys, a warm-up and orbit / track cameras as the teaser's (`portFov` widens 9:16's lens). `--share` writes smaller `*-share.mp4` copies for posting. Films hide Oru Kal's ring and chevron and the newsstands' flags. `--edit` joins the shots by `EDIT` (reel.ts) into `reel-edit-<fmt>.mp4` with grain, clocks, an end card and a cue track (`reel-cues-*.wav`, cut times in `reel-beats-*.txt`), from frames already recorded. Under `?cine=1` the palette takes `{ cinematic: true }` (`PaletteLook`): a lower golden-hour sun and low-lying haze (`lowAir`, `uLowAir` in the campus fog); the game's light is unchanged |

## Rules learned from bugs
- The surface shader is one uber-shader for every building pixel: new branches cost every pixel in registers and compile time, even where
  they do not run. Put High-only work under `#ifdef SURF_HIGH` (the lobby's traced room, the windows' blink) and film-only work under
  `CINE` (low air); Smooth gets a flat stand-in. Smooth also reads the shadow map with four fixed hardware-filtered taps and no trigonometry
  (`SMOOTH_SHADOW`, surface and foliage), casts tree and palm shadows with the far models and redraws the map every 18 units (`SHADOW_STEP_SMOOTH`). A prop drawn with `createSurfaceMaterial` takes the campus tier (`highDetail`, as the
  season `PropsLayer`s do), or High compiles the whole shader a second time.
- Build static geometry with `GeoBuilder` into a chunk of `CampusContext`, not with three's `mergeGeometries`: it returns `null` for mixed
  indexed and non-indexed parts, and one `null` geometry blanks the whole canvas.
- Add the collider in the same builder as the geometry. `npm run verify` fails on walls you can walk through and on invisible walls.
- Posts thinner than a person go into `ctx.thin`, not `ctx.colliders`, or the camera jumps forward each time one passes behind you.
- Collider-only meshes must have `visible={false}` and must not enclose the spawn point `(0, 0.9, 15.4)`.
- Create canvas textures only through `proceduralTexture()`, and register typed-array textures with `registerDataTexture()` (both in
  `textures.ts`), or they turn black after an Android tab resume.
- The shadow map is drawn only on request. Anything that moves needs its own ground shadow (see the avatar blobs), or must set
  `sun.shadow.needsUpdate`.
- Adding paved ground? Call `ctx.pave()` with its outline, or trees will grow on it.
- Move objects clear of a road rather than growing a collider over it.
- Keep the `Number.isFinite` guards on the camera in `Player.tsx`.
- New text goes into `core/copy/dictionary.ts` in both voices, or into the feed as `{ general, local }`. Never write it in a component.
- News must be real: check every story at its source before it goes into `editions.json`, 50 to 60 words each.
- A window that covers the campus must pause the player and hide the touch controls (`busy` in `App.tsx`).
- Anything new that opens, covers the screen or moves the player must call `thumbStick.release()` (`sprintStick.ts`), or a locked sprint runs on behind it.
  Windows, immersive activities, seats, errand starts, the map and student cards do this already.
- Students walk a circle round `homeAnchor`. `npm run verify` checks the whole body against walls, frames, hedges, kerbs, shrubs, seats and the
  floor height. Standing on a raised floor needs that height in `homeAnchor`.
- Anything worn over the shirt takes its depth from `chestZ()` plus `STRAP_AIR` in `avatarMesh.ts`, or it pokes through up close.
- Local copy must be safe for college: no word that reads as something else in Pondicherry. `npm run verify` has a list; add to it. The jump button
  says "Jump" in both voices.
- `ctx.pave()` after the first pass re-rolls every tree on campus. To clear a small spot, filter the finished plan (`inPenBenchView`, `inSeatView` in `foliage.ts`).
  To add a whole place, build it inside `ctx.later(() => ...)`: the original groves roll as if it were not there, whatever it displaces is dropped,
  and its own trees come from a separate seeded pass (`GROUND_GROVES` in `foliage.ts`). The sports ground is built this way.
- The walkable area is two rectangles (`WALKABLE_AREAS` in `layout.ts`): test with `inWalkable()`, never with `WORLD_BOUNDS` alone.
- A type-check and build do not prove the scene renders. Say what was not visually checked. `npm run shots` renders the real GLSL on the
  laptop's GPU, which is closer, but it is still not a phone GPU. Framing params for a shot: `?at=x,z,yaw`, `?seat=<id>`, `?play=pens`, `?play=kutty`.
- A new way for conduct to move: add a reason to `CONDUCT_RULES` (`data/conduct.ts`) with its change and a daily limit, a stamp line in both voices
  (`conduct.banner`), and call `conduct(day, reason)` from App. Conduct events become the stamp, never a toast.
- A new guard: add a `GuardSpec` to `GUARDS` (post or patrol, cone, look). Verify walks his post or patrol for walls, students and the walkable area.
  Rig uniforms are 15 matrices (60 vectors): stay under 128 for old phones.
- **Something drawn or animated only near the camera** (a prop, a rig, seasonal decor, a V2 vehicle): describe it with a `ZoneSpec` and use a
  `DetailZone` (`perf/detailZones.ts`): `zone.update().drawn` for `visible`, `zone.tick(delta)` for the time to animate by (0 = skip this frame).
  `tagZone(mesh, spec)` so verify counts it as the app draws it. `skyline: true` keeps landmarks and festive glow in Drone view. Never write
  your own `camera.distanceTo` check; verify's draw-call budget cannot see it.
- **Shadows**: visible meshes never cast. The sun's shadow camera draws only `SHADOW_LAYER`: static architecture is in `shadow-proxy` (built
  from the chunks, so a new building casts by itself), trees in `shadow-trees` / `shadow-palms`. A separate caster: `layers.enable(SHADOW_LAYER)`
  plus `castShadow`, and `requestShadowRedraw()` when it appears (the map is cached).
- Christmas sparks (the rising burst, the star and the cake to catch) are extra quads in the `fairy-lights` mesh (`SPARKS` in `lights.ts`, told apart by `iWake` >= 2,
  moved by `uBurst` / `uDrop`): add a kind there, not a mesh.
- Anything from another player's browser or from a link goes through `readCard()`, `readPose()`, `mergeHype()` or `cleanText()` before it is kept or shown.
- Decorative lights are instanced quads with their glow in a shader (`seasons/christmas/lights.ts`), never light objects. `SURF.LAMP` glows in
  its own colour after dark.
- Anything that rides along with the player reads `livePlayer` (`controller/livePlayer.ts`, every frame), not `playerPosRef` (10 Hz, it stutters).
- The hero's poses must keep the old avatar's meaning of every channel (`CARRY`, wave, sit, lean, hip turn): the old body is still posed every
  frame behind the switch. A seated hero is lifted by the old hip height's difference (`OLD_HIP_Y`), because seats place bodies by it. Verify
  holds the triangle range (800-2,600, about 2,500 with the hat and the wardrobe), one material, the 300 KB budget, where the hand lands, the remote pool and 7 remote heroes inside the
  draw-call budget. Each remote hero is one draw call: raise `HERO_REMOTES` only with that check. Presence cards carry `skin` (0 hero, 1 classic).
- Something held by the player is a child of the avatar group, placed from the same numbers that pose the arm (`carryHand`): a separate world-space
  mesh posed in another `useFrame` lags a frame behind the hand at a run. Change the carry pose in `CARRY` only, the shader reads it from there.
- A companion that follows the player walks the player's own footsteps (`DogBrain` trail), never straight at them: a straight line cuts through walls.
  At heel it steps to the side only as far as `room()` (a ray against the colliders) allows.
- Follow aims at the shoulders (`SHOULDER_AIM`, 1.4 m), looks down about 30 degrees at most (`pitchRange`) and levels itself while the player walks with no
  hand on the camera (`ViewRig.level`). Steep views from above belong to Drone.
- Person cards (`.person-card`) and the Daily are at most 340 px and 40% wide on a phone on its side, with a fixed head and ✕: only the body scrolls.
- Nothing a player types ever reaches another player except the name on their card: new messages carry numbers, checked on arrival.
- Follow framing is tuned so the whole body sits above the bottom buttons with a dog at heel in view, on desktop and on a 360 px phone. Change
  `VIEW_MODES.third` or `aimHeight()` in `viewModes.ts` only; verify projects the body and the dog and fails if either leaves the picture.
- Tactical windows (`.tac-panel`) are capped in `index.css`, not by Tailwind `max-h`/`h` utilities: the unlayered `.tac-panel` rules beat
  any utility, which is how the Daily once grew past a landscape phone and lost its ✕. A phone on its side (`min-width: 600px` and
  `max-height: 519px`, `useShortLandscape()` in `Sheet.tsx`) gets 8 px round the window, a slimmer header, lists two across (`.tac-grid`)
  and the Sheet footer inside the scroll. Keep new short-landscape rules after the rules they override in the file.
- The follow camera's spring arm pulls in at once for walls, and for a post only when it is close to the lens (`POST_NEAR_LENS` in `Player.tsx`),
  then lets out gently (`ARM_RELEASE`). Posts near the player are ignored on purpose.
- PT Sir never starts and never keeps chasing during an activity or a seat (`PtFreedom` 'busy'), waits while a window is open ('paused'),
  and stays away for `PT_COOLDOWN` after a chase or a lap (kept on the device) and for the rest of the day after a finished lap. At Conduct
  `PT_ALERT_CONDUCT` (15) or less the zero-honour alert (`PT_ALERT`) applies: 8 s to arm, rounds 06:00 to 21:00, a 45 s grace after the last
  chase instead of the cooldown, catch reach 1.8, 15% faster (still under a sprint, so a sprint always loses him). Below 50 he comes at
  **any hour**: outside his rounds it is Night Duty (`ptNightDuty`, `PT_NIGHT`). With no footsteps to come from (or all in sight) he is
  dispatched from an open point 12-24 m away (`PT_DISPATCH`, `brain.dispatch` in `PtSirLayer`). The HUD says so (`PtWarningChip`). A new
  cut-scene: put its beats in a pure timeline like `advanceCut()` (Skip jumps to the end state), make App's `busy` cover it, and drive the
  camera through `cameraShot` (`cut: true` jumps, best under the fade). Skip on key up, so a held Space never becomes a jump.
- Keyboard running is Shift while held or the R switch (`runToggle.ts`). App lets go of every key when the window loses focus (drei's
  `KeyboardControls` would keep it pressed); a key-up handler that must not fire then checks `isTrusted`. Hints that name a control take
  the device (`touch`) and say Shift or the stick's edge.
- **Scene swap (Ground League)**: an `ActivityPlugin` with `hibernate: true` puts the campus to sleep while it runs. `campusScene.setHibernate()`
  hides everything but `SKYLINE_SHELL` (ground, the east blocks, trees, sky) and restores the exact picture on waking. App unmounts the people,
  stands, guards, Biscuit (sent home), PT Sir and the seasonal layers, and pins the shadow square to the arena (`shadowPin`). Campus colliders stay
  mounted, so nothing of the campus may stand inside the arena's barricade except the goal posts (verify checks it). Swap behind the curtain
  (`CURTAIN`, 0.6 to 0.8 s): close, swap, wait for `arenaReady` and the player's landing, open. Arena copy is never violent: verify has a word list
  (the Local "Backbencher Paper Shot" is its one exception). The match keeps to verify's walking rules: a new climb needs rises of at most
  0.3 on the bots' 0.3 m map, and new cover goes in `ArenaGeometry.cover` (stops splashes) or `rails` (stops the player, not splashes).
  Avatar poses in a match: carry 4.5 is the aiming arm, sit 1 plus a 0.3 drop is the crouch, a forward tilt with the arm at 2 is kneeling.
- **Ground League is a shooter** (the `tps-combat-feel` skill in `.claude/skills/`): only Shoulder and Eyes (`LEAGUE_CAMERA_MODES`), the
  body always faces the camera's yaw (W forward, S back, A/D strafe), the crosshair is the middle of the picture, and a splash leaves the
  right hand (`handAt`) for the point the lens's ray finds (`crosshairTarget`). Place the lens only through `tpsCamera()`: a probe ball on a
  boom, a floor guard, and `settleLens` pushing it off anything within `TPS.clear` in 14 directions. Its rays must be double-sided
  (`tpsRay` in Player, `arenaRay` in verify): the colliders are one-sided. Raised colliders (`y0 > 0.5`) get an underside in
  `ColliderSet.build` for the same reason. Verify ducks the lens against every face of the stage, speakers, bus, van, tent and can wall.
  Spawns must keep the full boom behind and 10 units open ahead. Laptop: the first click only takes the pointer lock; where it is refused
  (headless, iframes) drag-to-look takes over (`pointerLock` store). `window.__leagueAim(yaw, pitch)` aims for tests. Touch: the
  floating stick lives in `MobileControls` (`arena` prop, left 45%), the right of the screen aims, and the arc buttons are placed by
  `--dx/--dy` in `index.css`. `npm run shots -- tps` checks that no HUD control or panel overlaps another. Dark props under the floodlights
  go black on their shaded side: give a big dark one something lit (`SURF.LAMP` bands, `cabinetRings`).
- **The player's lean and hip turn** (Ground League) ride in `iAnim.w`, packed from 1000 up by `setAvatarLean` (the idle phase otherwise):
  no 17th attribute. AvatarKit's `LOCOMOTION` holds the feel (arm up/down rates; the arm hangs and swings until a splash or the zoom raises it, through `raisedArm()`, which skips the lips;
  hip turn, aim and sprint lean, the landing). `carryHand(..., lean)` follows the same bend, so the gear stays in the hand.
- **The shooter camera's spring arm** is `springArm()` in `tpsCamera.ts` (critically damped, `TPS.spring`): never set the boom straight from
  `_tps.back`. `TPS.floor` keeps the boom off the head when only a rim ray grazes an edge. Aim turns go in over a few frames (`TPS.turn`).
- **Sticky aim** is `aimLock.ts` (`LOCK.touch`, `LOCK.mouse`): it only adds turn to `leagueAim`, never sets the camera, and gives way to a quick hand.
  The lock's id goes along in `PlayerInput.lock`, so the host's aim help picks the same student. The throwing arc is `flightPath()`, which shares
  `firstTouch()` with `flyPieces()`: change a flight in one place only.
- **Every Ground League effect is one draw call** (`league-fx` in `matchVisuals.ts`): clouds, ink drops, stains, the lock diamond and the arc are
  kinds (`FX`) of one premultiplied quad, pooled per tier (`FX_POOL`). Add a kind, not a mesh.
- **Desks** open only where `placeDesk()` says (floor, room, nobody there). A guest's own gear and crouch are set on its own screen, not by snapshots.
- **Every button of the match kit answers on pointer-down** (`holdProps`, `pressProps`), never on click; gear slots too (a thumb that slides or a second finger lost the click), and a pick is held in
  `MatchScene` (`wantGear`) until the athlete holds it; `drive()` takes a pick in every state.
- **Match notices that come and go** (the crate) are feed lines with their own `seconds`; nothing in the match HUD is pinned.
- **A press that has to meet something** (Oru Kal's kick) opens a short window and is checked every frame against a generous zone, never one
  moment at the animation's contact: at a run 0.27 s is 2.8 units. Verify presses at 30 and 60 fps from many distances and fails on a whiff.
  Local copy says "kal" for a stone, never "kallu" (reads as toddy; on verify's list).
- **Reading the 3D canvas** (a photo): draw the frame again and `drawImage` it into a 2D canvas in the same task (`captureFrame` in
  `selfie/capture.ts`). Never turn on `preserveDrawingBuffer` (a full-screen copy every frame; switching it means a new canvas and every
  program again) and never read back through a render target (three tone-maps and converts to sRGB only on the way to the screen). A
  share sheet on iOS opens only straight from a tap: make the file first, then offer the button.
- In Eyes view the held snack is drawn in the picture's lower right corner by `onBeforeRender` on the same mesh (`liveView.eyes`): keep it there,
  not in a `useFrame`, or it lags the camera.

## Adding an activity or a snack
- **Task mission**: write a `MissionSpec` (steps with a target, an objective and an optional thank-you), wrap it in `createMission()` like
  `teaRun.ts`, and list it in `registry.ts`. The board card, timer, beacon, minimap marker, payout and saved record follow.
  Several specs are **routes**: each run plays one, never the one before (`pickRoute`), each with its own `seconds`; verify walks every route.
  A step with `hidden: true` shows no beacon, arrow or map dot (something to find). `startsAt` makes an errand start in person: the board says where
  and has no Start button. `reward.milestone` gives a badge once, shown on the profile card.
- **Anything else** (Ground League, pen fight): write an `ActivityPlugin` with its own `Scene`, mounted inside the Canvas. It sets `session.status`, stops its
  clock while `paused`, keeps its run in `session.memory` (survives an Android tab resume) and calls `onFinish` once. `Overlay` adds HUD.
- **Choices before the start** (rival, pen): set `lobby` to a `WindowId`; the board opens that window, and the window calls `start(plugin, options)`.
- **The whole screen**: `immersive: true` makes the player wait and hides the HUD and the touch controls. Set `cameraShot.current` to take the
  camera and to `null` to give it back; never move the camera yourself.
- **Tiredness**: call `tire(points)` after a round, and read `steadiness(vitals)` or `aimSway()` for anything that needs a steady hand.
  It may make a game harder, never lock it. Every juice steadies the hand in every game.
- Activities never touch coins. They declare `reward`, or call `onMatch(report)` when one session holds several matches; the host pays through
  `progressRules.ts`.
- **Snack**: add it to `SNACKS`. Perks take the strongest boost, they never multiply, and stay under `MAX_SPEED_BOOST` and `MAX_JUMP_BOOST`.
  Higher values let the player pass through thin walls in one frame, or jump the fence; `npm run verify` checks both.
- **Daily task** (Today on Campus): add the id to `TaskId`, `TASK_IDS` and `BIG_TASKS` or `SMALL_TASKS` (`dailyTasks.ts`), its line in both voices
  (`progress.daily.tasks`), and book it in one place only: inside the rule's own call in `hooks.ts` (`withTask`) when a progress rule already
  runs at that moment, else `signalTask(id)` from the scene. A task must be doable by anyone on any day (no low-Conduct chase, no second
  player online). The paper is asked for only on a day with a fresh edition: the streak must never wait on `editions.json`.
- **A room seen through glass** (the rotunda's lobby): interior mapping in the surface shader (`SURF.LOBBY`, `shadeLobby` in `materials.ts`,
  the box in `ROTUNDA_LOBBY`): each pixel of the glass traces its view ray into a box that is never built. The glass must lie inside the
  box. No geometry, texture or draw call; it is lit on its own (warm at night). Use it for any interior a camera can look into.
- **Wardrobe piece**: a `WEARABLES` entry with a new bit (never renumber one: other players' cards carry them), geometry in `buildWardrobe()`
  (`heroRig.ts`) on its own `partKind` with its fold rule in the vertex shader and its colour in the fragment shader, and copy in both voices.
  It is folded, not removed, when off: its triangles count in verify's hero range all the time. A milestone piece (`milestone:` in
  `WEARABLES`) also needs its `toasts.milestone` line to say it is in the wardrobe. The gold lanyard folds with the ID too (`uNoId`).

## Adding a bench to sit on, or a voice
- **Bench**: add a `seat()` to `SEATS` in `seats.ts`: landmark, position, and the camera and look points measured from the bench (right, up, forward).
  Button, seated pose, camera glide, subtitles and sounds follow. Plants in front of the picture are left out by themselves, and `npm run verify`
  fails when the camera is in a wall, the player is out of the picture or a student stands in front.
- Landmarks so far: apj, pond, courtyard, canteen, park, ground and `steps` (the black granite steps by Central Park). A new landmark needs a `Landmark` entry, an `ambience.ts` mix and subtitle lines.
- **Subtitle**: `scenic.lines` in the dictionary, by landmark and part of the day, same count in both voices, at most 84 characters.
- **Recorded voice**: put the file in `public/voices/` and list it in `VOICE_CLIPS` under its subtitle, for example `pond/night/0/local`.

## Verify and deploy
```sh
npm run verify   # headless geometry, layout, camera, lighting checks (no browser)
npx tsc --noEmit && npm run build
npm run shots    # headless Edge, about 46 shots into tmp_shots/ (gitignored); fails on console or shader errors. Read the PNGs
npm run og       # the link preview public/og-cover.jpg (the tags' picture) and .png (1200 x 630, headless): blue hour from over the gate plus the title. Read it
npx wrangler pages deploy dist --project-name=mvit-world --branch=main
```
Live: https://mvit-world.pages.dev

Link previews: the Open Graph and Twitter tags in `index.html` point at `https://mvit-world.pages.dev/og-cover.png`. Shared links (room invite, wish link) are built
on `shareBase()` (`core/siteUrl.ts`): always the main site, except on localhost or the LAN, where they keep the test copy's address.

Votes last only with a KV namespace bound as `VOTES` (Cloudflare dashboard: Storage, KV, create one; then Workers & Pages, mvit-world, Settings,
Bindings, add KV namespace, name `VOTES`; deploy again). Without it `/api/votes` works from memory and forgets.

At session end, update `docs/HANDOFF.md`.

## Local-First Workflow (Token Saver)
- Never run `git push` or `wrangler pages deploy` unless I explicitly say "deploy" or "push".
- After edits, run only `npm run verify` and `npx tsc --noEmit`, then stop so I can test locally on `npm run dev -- --host`.
- Keep changes scoped strictly to the requested files; do not read `src/core/world/build/` when building inside `src/seasons/`; `anchors.ts` is enough.
