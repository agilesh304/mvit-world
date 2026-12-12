# Handoff

_Last updated: 2026-12-12. Update this file at the end of every session._

## Status
- **Real Sports Ground (Pass 1), 2026-12-12: not committed yet**, on top of the phone-test polish pass below (also uncommitted). Not deployed.
  Mr. Bean in West Parking (Pass 2) is **not built**: plan and an open question under Next steps.
- **Phone-test polish pass and `npm run shots`, 2026-12-12: not committed yet.** The user checks on the phone, then commits. Not deployed.
- **Beta release: thumb stick with sprint lock, commit `c3f26e4`, deployed live on 2026-12-11 (https://f45e0fe6.mvit-world.pages.dev).**
  The immersion and polish pass before it is commit `b0a0c49`.
- Live site: https://mvit-world.pages.dev (Cloudflare Pages project `mvit-world`, deployed by hand with wrangler).
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass. Verify takes about a minute.

## What changed
### Real Sports Ground and the Bus Yard (this session, uncommitted)
- **Where**: the plot the user marked (`tmp_refs/ground-marked.jpg`, drone photo `ground-aerial.jpg`): the lawn east of the yellow arched block and the
  north-east block, beside the two blue-roofed sheds at x 112. It was outside the walkable area, so there is now a second walkable rectangle,
  `EAST_ANNEX` (x 56..128, z -190..-126), joined to the campus across the east road. `inWalkable()`, `clampWalkable()`, `walkableEdges()` in
  `layout.ts` replace every single-rectangle test (player clamp, bounds walls, foliage, verify).
- **The ground** (`SPORTS_GROUND`, `SPORTS_GROUND_SPEC`, `buildSportsGround` in `terrain.ts`): red-brown earth about 35 x 50, ragged dry-grass border,
  surviving tufts, worn goal mouths and middle, faint touch lines, halfway line, centre circle and boxes, a paler cricket strip with creases and stumps,
  goals as slim posts (`ctx.thin`). Footpath from the east road at z -142, between the two red-roofed blocks, with 3 lamps. A yellow bus parked on the
  rim under the north-east block. The two lone trees are gone.
- **Trees without re-rolling the campus**: everything for the ground is built inside `ctx.later()` (new in `context.ts`). The original groves roll
  as if it were not there, whatever it displaces is dropped, and the ground gets its own seeded pass (`GROUND_GROVES`, `GROUND_FAR_GROVES`,
  `GROUND_PALMS` in `foliage.ts`): a dense shade row between sheds and earth, trees and coconut palms on the far east and north edges, dense green
  beyond. Checked against renders from before the change: every tree by the east road and the yellow block stands where it stood. Light-model trees
  inside the annex are promoted to full ones (the player can reach them now).
- **Yellow arched block**: its west-front pavilions and arch stood 1.4 to 2.2 proud of the footprint collider; harmless before, walkable now. Colliders added.
- **Sit and chill**: new landmark `ground`, benches `ground-west` (west rim by the footpath, looking along the earth) and `ground-east` (shady east edge,
  looking at the bus and the red roofs into the sunset). 10 subtitles per voice, an open-sky soundscape (`ambience.ts`).
- **Bus Yard**: the old beige lot behind the auditorium (`BUS_YARD_LOT`) keeps its 9 buses, now in painted bays, the bus on the sand and the Clash Squad clay
  court. Football lines and goals moved to the real ground. New map destination `bus_yard` ("Bus Yard" in both voices).
- **Systems**: `open_ground` ("Sports Ground", Local "Ground") teleports to the west rim facing the pitch; `OPEN_GROUND_CENTER` anchor is the pitch centre.
  Minimap and map draw the ground, the footpath, the blue sheds and the Bus Yard; the full map's view widened to x -78..130, z -194..72.
- **Tea Run**: Sanjay stays in the Bus Yard ("Tea for Sanjay, Bus Yard"; he is off to a match on the team bus). The real ground would double the walk and break the
  45 s errand that was tuned by thumb. Route unchanged: 26 s running, 32 s by thumb. **Priya** moved to the real ground (her kolam line fits the drone photo).
- **Shots**: `ground-drone`, `ground-arrival`, `ground-seat`, `bus-yard` added (11 in all).
- **Cost**: worst view still 36 draw calls; Full 57.0k triangles, Fast 49.8k (was 54.0k / 47.8k). Verify's view grid now covers the annex too.

### Phone-test polish pass and headless shots (this session, uncommitted)
- **Body dither** (`viewModes.ts` `bodyFadeAt`, `Player.tsx`, `AvatarKit.tsx`): outside first person the body fades only closer than 1.0 to the head
  (was 1.5), below `MIN_CAMERA_DISTANCE` 1.35, so a tree or wall that pulls the camera in no longer dissolves the player. While a view blends
  (`!rig.settled`), trees between player and camera are ignored; the camera still never stands inside leaves. Under 0.1 the body is hidden.
- **Camera through walls** (`Player.tsx`): only the goal was tested against walls. Now one ray from the head to the smoothed camera each frame;
  blocked means the camera jumps to the goal. **Front against a long wall**: `FRONT_SIDESTEPS` gained ±1.6 (beside the player). Shed corridor:
  16 of 3840 sampled views faded the player before, 1 now (a tight corner).
- **Avatar** (`avatarMesh.ts`): the sleeve leans in (`SLEEVE_LEAN`) so its top sits on the shoulder, and its hem turns in under itself to a cuff
  narrower than the slimmer forearm. Straps 4.6 cm wide (`STRAP_HALF`), the rows over the shoulder follow `chestZ`, plus a row at 1.17, where the flat
  strap cut 1 mm into the shirt (the blue fleck in the render). The strap check in verify now covers the shoulder rows too.
- **Bench shard** (`build/props.ts`): the slanted iron bar ran through the back rest plank. Now a brace out of the leg and an upright 1 cm behind
  the plank (`BENCH_POST_Z`); the bench collider grew backwards to cover it.
- **Seated stick** (`MobileControls.tsx`): invisible on a bench until touched; a push still stands you up.
- **NEW EDITION flag: no change, on purpose.** A distance lift was tried and reverted: the gate lintel's underside is at 3.62, the leaf tops at 2.75,
  and from the follow camera the flag already sits in the gap between them (see `gate-arrival.png`). A lift above about 0.4 hides it behind the lintel.
  Bars cross it only from eye-height cameras (first person, Front), where they really are in front.
- **`npm run shots`** (`scripts/shots.mjs`, `playwright-core` 14 MB, no browser download): builds, serves `dist/`, opens headless Edge on the
  laptop GPU (ANGLE D3D11, Intel HD 520), takes 7 shots into `tmp_shots/` (gitignored), fails on page, console or shader errors. About 2 minutes
  with the build. `npm run shots -- seat gate` takes some only. New URL params for framing: `?at=x,z,yaw`, `?seat=<id>`, `?play=pens` (App.tsx,
  applied a second after arrival). `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`: headless shots on demand are the one exception to the no-browser rule.
- **Verify**: front view by the blue shed shows head and chest from every sampled spot and heading (the hip may hide behind a counter or stool,
  80 of 3840), keeps the player solid there, bench iron clear of the plank, fade thresholds.

### Thumb stick with sprint lock (this session)
- `sprintStick.ts` holds the rules without React; `MobileControls.tsx` draws them; `Player.tsx` reads `thumbStick`. Distances are CSS pixels from the middle
  of the ring (radius 47).
- **Walk** anywhere in the ring, 2.2 to 5.6 units/s, full pace at 40 px. The stride follows the pace. Sideways and back is always a walk.
- **Run** from 52 px out, within 50 degrees of straight up (ends under 46 px or beyond 62 degrees). The lock sign appears.
- **Lock**: 74 px up, within 32 degrees, the sign turns yellow; let go there. Steer with the right thumb, jump as usual.
- **Ends the lock**: touching the stick or the sign, a movement key, any window, the map, a student's card, sitting, the start of an errand or match, travel,
  leaving the tab or losing focus.
- `bvhecctrl` ignores how far a stick is pushed, so `Player.tsx` scales `maxWalkSpeed` in steps of 10%. Snack boosts multiply walk and run alike.
- Tea Run by thumb is estimated at 32 of 45 s. The limit was not changed.

### Immersion and polish pass
- **Pen Fight camera** (`benchShot.ts`): upright phones look along the bench from the player's end, 65 degrees down, bench 70% of the width, rival at the
  top. Two players: 75 degrees with the phone flat between them, player 1 at the bottom, player 2 at the top. The camera never turns, and player 2's
  texts are upside down for them. Wide screens look from the long side. A low **arena shot** with the black frames opens round one and returns with
  the result.
- **Bala Murugan** stands at the far end of the pen bench, turns to whoever comes within 17 units and waves. The bubble, Bala or the bench open the match.
- **Win card**: brag lines by how the match went (clean sweep, decider, streak of three), in English or Tanglish.
- **Sit and chill**: 16 seats at APJ Space, pond, Buddha courtyard, park and Small Canteen. `E` or tap sits down, the camera glides to a picture made for that
  bench, drag looks around a little. Subtitles after 2.6 s, tap for the next. Hide the buttons with the frame icon or `H`, any tap brings them back.
  Walking, jumping, `E` or the button stands up.
- **Subtitles**: 50 per voice, by landmark and part of the day (morning, day, golden from 16:15, night from 18:30).
- **Ambience** (`ambience.ts`): synthesized breeze, leaves, water at the pond, crickets from dusk, birds by day, a far tea stall. Follows the mute switch,
  fades in and out, silent in a hidden tab. `voiceClips.ts` is ready for recorded voices and empty.
- **Phone fixes**: Nivedha, Aarav and Kavya moved (raised lawn, courtyard bench, between the steel frames). Backpack straps lie outside the shirt. The action button
  sits beside Jump on short screens, with a smaller minimap. Canteen awning lifted and shortened, menu board lower. The "More below" pill goes
  for good after 24 px of scrolling.
- **Verify**: whole-body check of every student's walk (with five bad routes it must catch), framing of match, arena and seats, straps, awning, subtitles,
  soundscapes, win card, and a longer list of refused words.
- Seven of 94 near trees and a few shrubs are gone at full density: they stood in front of the seat cameras.

## Rules worth knowing
- Perks take the strongest boost and never multiply. The caps exist so nobody runs through a wall or jumps the fence.
- Perks, and so the steady hand of a juice, are not saved. Coins, freshness, pens, Bench Rank, snacks eaten and best times are.
- Using the map to travel during an errand ends it. Starting a pen fight during an errand drops the errand without a result.
- The steady-hand clock runs during a match and stands still while a window is open.
- The loser of a round opens the next one. If both pens fall, the round is played again.
- The day turns over at 7:00 AM IST (`pressDay.ts`). Three stories read make a briefing: +50 coins, +5% attendance, once a day.
- Attendance starts at 75%, stops at 100%, loses 5% per missed day but never goes below 75%.
- `editions.json` holds **one real edition, 11 December 2026**. Later days show it as "Latest edition". Add an object to `editions` for a new day.
- Poll votes stay on the device. The interface says so and shows no invented totals.

## Measured cost (worst view found, night)
| View | Draw calls | Triangles |
|---|---|---|
| Full | 36 | 57.0k |
| Fast | 36 | 49.8k |
| Frame that redraws the shadow map | up to 51 | not counted against a limit |
| Pen fight, shadow map included | up to 47 | |

## Not checked
**Sports Ground pass**: the ground from the drone, on arrival, both benches (phone and wide) and the Bus Yard were rendered and looked at on the laptop GPU.
Not seen: the full map panel (its wider view and the new labels), the walk along the footpath at night, and anything on a phone.

**This session**: all seven shots were looked at (gate front and arrival, courtyard seat, shed front, pen fight, canteen at dusk, drone) on the laptop GPU.
Not seen: the Front -> Drone transition in motion (shots are stills), and anything on a phone GPU.

**Before**: **Nothing from either pass, the thumb stick included, has been seen in the running app, and no sound has been heard.** Match, arena, seats, poses and canteen were drawn by an offline
software renderer (shapes and colours only, with a JavaScript copy of the avatar pose, so the GLSL itself has not been compiled). Ambience levels
are calculated. Button positions on small screens are worked out by arithmetic.

**Known limit:** at 65 degrees and steeper the black frames and lights cannot be in the picture during play. The arena shot shows them instead.

## Needs a real device
- Sports Ground: travel there from the map, walk the footpath from the east road, sit on both benches (Local too), the full map panel on a 360 px phone.
- This session first: Front -> Drone near trees (no dither flash), Front by the blue shed and other walls, sleeves and straps up close, the courtyard
  bench back from the seat, the stick gone while seated and a push on its spot still standing you up.
0. Thumb stick: is the lock sign easy to reach without looking, does a normal push stay a walk, Tea Run with the sprint lock, and the phone sideways (sign against the chips at
   the top left).
1. Pen Fight upright: pen easy to grab, full power comfortable, score clear of the rival's head? Then sideways, then two players with the phone flat.
2. Sit on one bench per landmark: glide, subtitle size, looking around, hide and bring back the buttons, stand up with the stick.
3. Sounds with earphones and on the phone speaker, at `?time=12:00` and `?time=21:00`, pond and canteen first. Too loud or too soft: `LEVEL` in `ambience.ts`.
4. Walk up to Bala from the steps: is the bubble readable, is the wave friendly or too much?
5. Phone sideways: action button, minimap, Jump, and the buttons while seated.
6. Android tab switch while seated and in the middle of a match.
7. Win card in both voices. Tanglish lines read aloud by students.
8. From before: camera follow (`SWING` in `turnFollow.ts`), tired hand after five matches, canteen menu and profile card on a 360 px phone, Tea Run limit (45 s).

Useful URLs: `?vibe=local`, `?time=17:30`, `?time=21:00`, `?day=2026-12-12` (next press day, fresh again), `?debug`, `?view=first`, `?lowspec=1`, `?touch=1`,
`?debug=map`, `?ultra=1`.

## Next steps
**Pass 2, Mr. Bean in West Parking: not built, waiting on one decision.** The live site is public, and a recognisable Mr. Bean (name, likeness,
the `STE 952R` plate, Teddy) is a copyrighted and trademarked character. Recommended: an original homage, a silent, fussy lecturer in a tweed
jacket with a lime-green hatchback and a padlock on its door, with the same silent gags but no name, plate or Teddy. Ask the user first.
`tmp_refs/west-parking.jpg` was not in the folder (the other four refs were).
- **Place**: the three neutral cars in `PARKING_LOT.cars` (indices 4 to 6, rotY -0.85) continue to about `(-35.4, -41.0, -0.85)`, inside the outline and
  facing the west road for V2. Verify ("parked cars stand in the car park") checks it.
- **Car**: a variant of `car()` in `props.ts` (rounder roof, matte black bonnet, padlock box on the driver's door, two cones), in the `vehicles` chunk.
  Headlight flash: two quads in a small `InstancedMesh` or emissive uniform, not a light (1 hemisphere + 1 directional only).
- **NPC**: a roster entry with a new hair style and jacket colour; silent reactions (startle hop, squint, shush) through the existing `iPose` packing
  (15 of 16 attributes used, so pack, do not add). New `SpotAction` `car` in `spots.ts`: horn from `sfx.ts` (synthesized), flash, reaction, then the V2 teaser line.
- **Mini-game**: stone-paper-scissors, best of 3, as an `ActivityPlugin` with `lobby` (3 tap buttons, his reaction between rounds, a peek on a tie).
  Pays through `progressRules.ts`; `carKey` badge in progress data (`src/core/data/`, with a parse/repair case in verify) and on the profile card.
- **Copy**: both voices in `dictionary.ts`, risky-word check, and a shot `parking-car` in `shots.mjs`.

0. Phone check of this pass, then commit (and deploy when the user says so). Use `npm run shots` after visual changes and read the PNGs.
1. Playtest the live beta (list above). Tune `STICK` in `sprintStick.ts` if the thumb says so.
2. Record student voices for a few subtitles and list them in `voiceClips.ts`.
3. **Christmas Starlight Courtyard** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates 18 to 27 December IST;
   preview with `?season=christmas`. Finish the star that is standing there now.
4. More errands with `createMission()`, then the Clash Squad prototype on `CAMPUS_ANCHORS.CLASH_ARENA`, first against bots. Use `tire` and `steadiness` there.
5. Supabase: implement the two repositories, add the 7:00 AM feed job, then show real poll totals. Coins and ranks are client-side until then.
