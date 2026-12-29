# Handoff

_Last updated: 2026-12-30 (Production: `main` `e6bc569`, deployment `8b5f55be`, room Worker `c50d9e20`; roll back to `d3a3924b`. On Preview: `feat/hero-from-turnaround`. Parked: `feat/main-block-floors`). Update this file at the end of every session._

## Status
- **2026-12-30 (latest): the main character modelled again from the turnaround picture. ON PREVIEW ONLY, waiting for the user's word.** Branch `feat/hero-from-turnaround` off `main` `89dd5b3`, commit `f323728`, https://feat-hero-from-turnaround.mvit-world.pages.dev. Production is untouched: still `8b5f55be`, roll back to `d3a3924b`.
  - **Changed:** `scripts/hero-atlas.py` now sculpts the body from `tmp_hero/hero_turnaround.png` (face, ears, hair, collar, rolled cuffs, fingers, wristband, shoes, ID card) and paints a sharper atlas (92 KB). `heroRig.ts` loads it; same 12 bones, same poses, still one draw call. Cap, glasses, badge and gold lanyard refitted.
  - **Cost:** about 9,970 triangles for the player's own body, on Fast too, on purpose (phones start on Fast); other players about 4,310 each. It was about 2,750 for everyone.
  - **Checks:** tsc and build clean, verify 877 PASS, 0 FAIL. Verify changes: `OG_PRINTS` body and shader retaken (the poses' print did not change), triangle limits raised, the glasses' height range moved 5 mm down because the new eyes sit lower. In-game shots looked at: front, three-quarter, face, no ID.
  - **Not done:** no real phone has run it, and frame rate was not measured. Small leftovers: a thin pale stripe on the outer forearm, faint bands on the shirt, a faint smudge where the ID hung when it is off with a team jersey. The girl and the neutral character keep their old, simpler look beside him.
  - **Next:** the user looks at it on their phone; then fixes, or merge to `main` and Production on their word.
- **2026-12-30 (earlier): how the site looks to Google, and the about page: SHIPPED to Production on the user's word.** `feat/search-appearance` (`b12c9f1`) merged into `main` as **`e6bc569`**. **Production deployment `8b5f55be`**, serving `index-DK6zHtlh.js`. **To go back: roll back to `d3a3924b`** (`d3a3924b-516d-462a-b415-98b746a44f57`) in the Cloudflare dashboard. `preview` was not asked for and stays at `3603240`.
  Google Search showed the site name "Cloudflare" and a grey globe. The user's Search Console does show our logo, so Google can read the icon.
  - **Found:** without WebGL (as crawlers usually render) the page stopped at "MVIT / WALK AROUND / LOADING CAMPUS", with no heading, no link and no "MVIT World". With WebGL its only `<h1>` said "MVIT Walk Around". The first icon offered was the SVG, a format Google Search does not list. `WebSite` data, `og:site_name`, canonical, robots.txt and the PNG icons were already right.
  - **Changed:** name, one line and an `/about` link as visible text on the boot screen; `<h1>` "MVIT World"; PNG icons first; fuller title and description; domain as a fallback `alternateName`; new plain page `public/about.html` (`/about`), linked from Credits and in the sitemap; the share picture's description now matches the picture.
  - **`/about`, second pass:** the opening is the real campus at the hour it is in Puducherry, with a slider through the day; the page's colours follow. One plain file (`public/about.html`), no library, readable without JavaScript. Pictures: `node scripts/about-shots.mjs` after a build. Links to Agilesh's portfolio.
  - **Keep:** the icon addresses and the name "MVIT World" stable. `/ops` stays out of all of this.
  - **Checks:** tsc and build clean, verify 877 PASS, 0 FAIL on `main`. Production, read only: 920 votes on 31 cards before and after, none missing; `/ops` 200 and noindex, its data 401; seasons on `auto`, chat on; `/about`, sitemap and icons 200; no page errors.
  - **Next (the user, by hand), in Search Console:** URL inspection of `/` and `/about`, Request indexing, and resubmit `sitemap.xml`. Google says days to weeks, and it chooses the name and icon itself. If "Cloudflare" stays after that, an own domain is the next step.
- **2026-12-30 (earlier): where things stood, what is left open, and the Main Gate to lobby lag (still open). Production has moved on since, see above. Docs only: no code changed, nothing deployed.**
  - **Production:** `main` `da2fda0`, deployment **`d3a3924b`**, room Worker `c50d9e20`. **Roll back to `10b8ca1e`** (`10b8ca1e-e764-4d7d-996c-94db41672a67`) in the Cloudflare dashboard. Commits on `main` after `da2fda0` are handoffs only.
  - **Main Gate to lobby lag: measured, not fixed.** Production's build, headless, 390x844, Fast (`lowspec=1`), processor slowed 4 times, two walks from the gate (z 12) through the doors (z -15); one went on to z -25.
    - Most of the walk is steady: median frame 17 ms, 95th percentile 33 ms, nothing fetched on the way.
    - **The repeated hitches are near the lobby:** one frame of 50 to 67 ms at about (-1, -9.5), on the way up to it, and one or two of 50 to 67 ms at about (-0.4, -15), in the doorway. Both walks had both.
    - **No single culprit in the profile.** Those frames hold a normal draw, React and other library work, and 15 to 41 ms the profiler only calls "(program)", which is browser or graphics driver time. No safe quick fix came out of it, so none was made.
    - The 283 ms frame at the end of each run is the profiler stopping, not the game.
    - **Not measured:** Full quality, shadow redraws on the walk (the game's own meter showed one of about 300 ms, during loading), night against day, and a real phone's graphics chip. The lag the user feels may be in any of these.
  - **Next for the lag, in this order:**
    1. Ask which phone, Fast or Full, day or night, and whether it is a jerk at one spot or slow all the way.
    2. Repeat the walk on Full and log each shadow redraw with its position.
    3. In `src/core/world/campusScene.ts`, log on the two hitch frames what changes: the lobby's `reach` (18 on Fast, 26 on Full), `updateLobby`, the night doorway light's shader swap, and shader or buffer counts in `renderer.info`. These are suspects from reading the code, not proven causes.
    4. If one is confirmed, spread that work over several frames or do it during warm-up. Then a Preview, and Production only on the user's word.
    - Measuring tip: the camera turns with the player, so held keys walk in a curve. Steer by the direction actually travelled, and start at `&at=0,16,0` to miss the gate pier.
  - **Left open:**
    - The auditorium's inside: needs a clip from inside.
    - The engine's sound does not follow the revs; the new sounds have not been listened to.
    - The scooter still has painted mirrors.
    - The unfinished building and the blue and grey blocks are placed by eye.
    - `preview` is one release behind (`3603240`): bring it up to `main` before new work there. `feat/main-block-floors` stays parked.
  - **New Year's Eve watch:** chat reports (`chat_devices.blocked`). To slow the chat without a deploy, set the `chat` row of `app_config` to `{"enabled": true, "slow": 3}`. Telemetry and the live room share one daily request limit.
- **2026-12-29 (earlier): the bike's view, the auditorium and the surroundings: SHIPPED to Production on the user's word**, after their test of `feat-pov-and-surroundings` on their phone.
  `feat/pov-and-surroundings` (`633ad79`) merged into `main` as **`da2fda0`**, no conflicts; tsc clean, verify 877 PASS, 0 FAIL, build clean on `main`. **Production deployment `d3a3924b`**, serving `index-D5UiHR-q.js`. `origin/main` pushed.
  **To go back: roll back to `10b8ca1e`** (`10b8ca1e-e764-4d7d-996c-94db41672a67`) in the Cloudflare dashboard. `preview` was not asked for and stays at `3603240`; bring it up before the next work there.
  - **Read-only checks on Production** (headless, every request that is not a GET stopped, `?solo=1`): 918 votes on 31 cards before and after, none missing; `/ops` 200 and noindex, its data 401 without the passcode; all three seasons on `auto`; the chat switch on; the ride link does nothing; with the date moved past midnight (IST) going into Dec 30, "2027" shines over the tower. No page errors.
  - **Next:** open ideas: the auditorium's inside (needs a clip from inside), the engine's sound following the revs. Watch the chat's reports on New Year's Eve (`chat_devices.blocked`).
- **2026-12-29 (earlier; since shipped, see above): the bike's view, the auditorium and the surroundings after the user's screenshot and four clips. On Preview only. Branch `feat/pov-and-surroundings` off `main` `3603240`, commit `633ad79`, deployment `5af4723b`, https://feat-pov-and-surroundings.mvit-world.pages.dev.**
  `main`, Production (`10b8ca1e`), `preview`, the votes, `/ops`, the room Worker, SQL, secrets, the season calendar and the New Year switch are as they were. Nothing pushed to GitHub.
  - **What they gave** (`tmp_infra/`, not in Git): `1000138700.jpg`, a cafe racer game's first-person view (a reference for the layout, nothing copied from it), and `1000138147`, `152`, `155`, `561.mp4`, filmed from the Main Block's back balconies. The clips show the auditorium from outside only: its inside is unchanged.
  - **Motorbike's view** (`ride/cockpitMesh.ts`): speed and rev clocks side by side, a bolted yoke with the key, the long tank with its filler, tan leather gloves, a red kill switch, wider mirrors. It stands higher, so on an upright phone the clocks clear the buttons. The revs follow the speed through five made-up gears; the sound does not change with them. Scooter, auto and cycle as before.
  - **Auditorium** (`build/auditorium.ts`): broad pale ribs, greenish cream sheets, the blue annexe and cream wall at the canteen's end, round bushes on red paving with white kerbs.
  - **Surroundings** (`build/northView.ts`, `neighbours.ts`, `foliage.ts`): the unfinished concrete building behind the auditorium, the blue and the grey block past the north wall, the orange block with its arcades and blue arch, the pond under duckweed with wild bushes, yellowing palms, woods to the horizon.
  - **Set by eye:** the unfinished building stands some 10 units further north than on the clips, because the clay court is there and activities stand on it. The blue and the grey block are placed by their bearing and size on the clips, not on the satellite picture.
  - **Checks:** tsc clean, verify 877 PASS, 0 FAIL (new: the balconies' view, the revs, the tank in every lens), build clean. Worst view 43 calls on Full, 39 on Fast; 197,101 and 157,565 triangles (Fast 80%). Main Gate, processor slowed 4 times: 34 ms worst in one run, a single 67 ms frame in the other. Looked at headless, day and night, both phone ways up, and the deployed page with writes blocked. **Not on a real phone.**
  - **Try it:** `/?autospawn&ride=6&seen=first`; `?autospawn&survey=hallEnd`, `ribs` or `pond` stands where the clips were filmed.
  - **Next, on the user's word:** they try it on their phone; then merge into `main`, push and deploy Pages.
- **2026-12-29 (earlier): chat pacing, the smooth Main Gate, the Arch road, the motorbike and the fixes after the user's phone test: SHIPPED to Production on the user's word.**
  `feat/chat-guard-arch` (`ba7db8f`, `06e92f5`, `e67524e`) merged into `main` as **`31cabaa`**, no conflicts; tsc clean, verify 876 PASS lines, 0 FAIL, build clean on `main`. **Production deployment `10b8ca1e`**, serving `index-DZ0s4iZP.js`. `origin/main` and `origin/preview` pushed, `preview` deployed (`d91efbf5`).
  **To go back: roll back to `0e0b9f9c`** (`0e0b9f9c-95da-4645-a448-4cc6dd482e77`) in the Cloudflare dashboard. Not touched: the room Worker, SQL, secrets, `/ops`, the season calendar, the votes.
  - **Put right after the phone test (`e67524e`):**
    - **Helmet:** open face, smoked see-through visor on the player's own; nothing crosses the mouth or shades the eyes.
    - **Rider:** astride, both elbows out alike, soles on the pegs (`characters/twoBone.ts`); both mirrors whole.
    - **Motorbike:** round tyres and rims, dark finned engine, black engine bar, side panels, black-spring shocks, shorter silencer, glass headlight with a bulb, indicators on stalks, a side stand that folds while ridden. 10,814 triangles on Full, 4,590 on Fast.
    - **Cockpit:** curved bars, gloves, switch housings, small low mirrors that reflect the sky, a clock with numbers 0 to 140, the km/h chip in every view. The scooter keeps its painted mirrors.
    - **Road:** the black bars were a black barrier seen through a railing whose texture faded to black; now solid yellow. Smaller, worn zebra. Gravel, grass and a paved strip between the road and the shops.
  - **Checks:** headless pictures from the final build (front, side, cockpit, night, upright phone, zebra): 24 to 39 draw calls. Main Gate at phone size, processor slowed 4 times: 33 to 34 ms worst in three runs of four, one 67 ms frame in the other (533 ms before).
  - **Read-only checks on Production** (headless, every request that is not a GET stopped, `?solo=1`): 908 votes on 31 cards before and after, none missing; `/ops` 200 and noindex, its data 401 without the passcode; all three seasons on `auto`; the chat switch on; the ride link does nothing; with the browser's date moved past midnight (IST) going into Dec 30, the gate's stars are gone and "2027" shines over the tower. No page errors. The first load after the deploy still got the old version, every later one the new.
  - **Not on a real phone since these fixes; the sounds not listened to.**
  - **Next:** the user rides it on their phone. Watch the chat's reports on New Year's Eve (a wrongly blocked sender: `chat_devices.blocked`). If requests run high, slow the chat without a deploy: the `chat` row of `app_config` = `{"enabled": true, "slow": 3}`.
- **2026-12-29 (earlier; since shipped, see above): chat pacing, the Main Gate lag, the Arch road and a new motorbike. On Preview only. Branch `feat/chat-guard-arch` off `main` `740f6b7`, commits `ba7db8f` (chat pacing, alone) and `06e92f5` (the rest), deployment `c4872b88`, https://feat-chat-guard-arch.mvit-world.pages.dev.**
  Asked for as a run while the user was out. `main`, Production, `preview`, the votes, `/ops`, the room Worker, SQL, secrets, the season calendar and the New Year switch on Dec 30 are as they were. Nothing pushed to GitHub.
  - **Try it:** `/?autospawn&ride=6&seen=chase` (on the bike inside the Arch, facing out); add `&time=16:30` or `&time=19:45` for day or night.
  - **Chat pacing (`ba7db8f`, can ship by itself):** `PACE` in `roomChat.ts` stretches the asking with the number on campus: 3,720 asks an hour in total with 10, 25 or 60 people, by the check. A brake without a deploy: the `chat` row of `app_config` = `{"enabled": true, "slow": 3}`. Not covered: the telemetry beats (some 60 requests an hour per player, part of `/ops`) and the live room's own allowance of up to 80,000 a day share the same 100,000.
  - **Main Gate lag, the cause:** coming near the parked scooter or auto loaded and set up the whole 4.86 km highway in one go, half of it testing whether each plant stood clear of every road. Now the highway loads only when riding or near the Arch, and is laid piece by piece (`highway/prepare.ts`, `route.ts` `nearRoad`). Phone size, processor slowed 4 times: worst frame 533 ms before, 33 to 34 ms now, median 17 ms (the slow frame at the very end of a run is the profiler stopping).
  - **Arch to highway** (`highway/lane.ts`): worn tar, tea stall, fruit cart, kiosk, coconut stall, bus shelter, people, cows, lamps, wires, trees, wall flowers. No names on the shops. 24 to 37 draw calls there.
  - **Motorbike** (`ride/motoMesh.ts`, `ride/shine.ts`): new model, turning wheels, paint and chrome that reflect the sky, a better cockpit; handling in `DRIVE_SPECS.moto`. 6,542 triangles on Full, 3,033 on Fast.
  - **Checks:** tsc clean, verify 884 checks, 0 FAIL, build clean. Deployed page looked at headless on a phone size with writes blocked: no page errors. One load just after the deploy got 404 from `/api/config` and `/api/votes`; five loads after it were all 200 (most likely the deployment still spreading). Production still serves `index-BoH2ph9-.js`. **Not on a real phone, the sounds not listened to, no real chat line sent.**
  - **Next, on the user's word:** they try it on their phone; then either `ba7db8f` alone or the whole branch goes into `main` and Pages.
- **2026-12-29 (earlier): the highway, the open campus chat and its filter, the real weather and the visual pass: SHIPPED to Production on the user's word**, after their test of `feat-highway` on their phone (ride, headlight, rain, two-device chat).
  `feat/highway` merged into `main` as **`e7f80ac`**, no conflicts; tsc clean, verify 874 checks, 0 FAIL, build clean on `main`. **Production deployment `0e0b9f9c`**, serving `index-BoH2ph9-.js`. `origin/main` and `origin/preview` pushed, `preview` deployed (`926a0d54`).
  To go back: roll back to `29bdf81e` in the Cloudflare dashboard. Not touched: the room Worker, SQL, secrets, `/ops`, the season calendar.
  - **Decided by the user:** the OG character stays as he is (no subsurface light); the invitation keeps Dec 31, 11:30 PM IST.
  - **Read-only checks on Production** (headless, every request that is not a GET stopped): votes 865 on 31 cards before and after, none missing; `/ops` 200 and noindex, its data 401 without the passcode; all three seasons on `auto`; the chat switch on; `/api/weather` answers and the clock shows it; the test links do nothing;
    with the browser's clock moved, the title shows "2027" after midnight (IST) going into Dec 30. No page errors.
  - **Next:** the user posts reels 6 and 7. Watch the chat's reports on New Year's Eve (a wrongly blocked sender: `chat_devices.blocked`).
- **2026-12-29 (earlier; since shipped, see above): the chat filter, the real weather, the visual pass and two more reels. On Preview only. Branch `feat/highway`, commits `b564ac4` (filter) and `b970e12`, deployment `194dbb42`, https://feat-highway.mvit-world.pages.dev.**
  Asked for as a run over night. `main`, Production, `preview`, the votes, `/ops`, the room Worker, the season calendar, the New Year switch on Dec 30 and `feat/main-block-floors` are as they were. Nothing pushed to GitHub. **Nothing to turn on: no Action, Worker, SQL or secret.**
  - **Chat filter** (`src/server/chatWords.ts`): spaced, dotted, emoji-split and cut-up words, number and symbol swaps, respellings, English, Tamil, Tanglish and Hindi, and one player's last lines read together. No filter catches everything: report, mute and the block stay.
  - **Weather** (`src/core/weather`, `functions/api/weather.ts`): Open-Meteo's forecast for the campus through our own Pages Function (no key; an Action was not used because schedules only run from `main` and would need a commit or a secret). Clear, partly, cloudy, fog, drizzle, rain, storm; wet ground and puddles that dry, rain outside only, sound, thunder far off, an icon and the degrees by the clock. It follows the hourly **forecast**, not a sensor. If the fetch fails: the device's kept forecast, the edge's last good one for 12 h, then the usual fair sky. `?weather=rain` and so on on Preview.
  - **Looks:** the distance haze never worked (the fog sat in a group; mended), a lower and longer golden hour, the sun's sheen by roughness and light through leaves on High, lit cloud rims, wet reflections. **Cinema**: a third graphics choice, computers only, by hand: contact shade, bloom, mist, motion blur, ACES. Phones keep Smooth and High. Left out: subsurface light on the OG's skin (his shader is locked by `OG_PRINTS` until the owner says so).
  - **Reels** (`tmp_infra/reels/`, not in Git): `mvit-reel-6-new-year-together.mp4` (the invitation: Dec 31, 11:30 PM IST) and `mvit-reel-7-cinematic-after-the-rain.mp4`. The friends and chat lines in reel 6 are staged with the campus's made-up students. **They show the open chat, the highway and the weather: post them after these are on Production.**
  - **Checks:** tsc clean, verify 874 checks, 0 FAIL, build clean. Dearest frame in rain and in Cinema within the limit. Looked at headless on phone and desktop sizes; the deployed page got the live forecast from the edge and showed it (drizzle, 25 degrees). Production still serves `index-DZC0T_1z.js`. **Not on a real phone, no real chat line sent, sounds measured and not listened to.**
  - **Next, on the user's word:** they try it on their phone; then merge into `main`, push and deploy Pages, and post the reels.
- **2026-12-29 (earlier): the highway like the real stretch, both sides of the road, the headlight, upright controls, and an open campus chat. On Preview only. Branch `feat/highway`, commit `f966e53`, deployment `6dec02c2`, https://feat-highway.mvit-world.pages.dev.**
  Asked for after the user rode Step 1 on their phone. `main`, Production, `preview`, the votes, `/ops`, the room Worker, the season calendar, the New Year switch on Dec 30 and `feat/main-block-floors` are as they were. Nothing pushed to GitHub.
  - **The road after the user's recording** (`tmp_infra/highway/`, one video, no photos were in the folder; it ends near Madagadipet, further south is the same style, not a copy): concrete slabs, striped kerbs and barriers, bushes and blinds down the middle, steel rails, green signs over the road, tin-roofed shops with boards saying what is sold (no real or made-up names), painted walls, parked vehicles, masts, poles, cows.
  - **The other side:** 11 gaps in the middle; ride over and along either carriageway either way. The railing between the service road and the highway stays closed (a gap there would be a short cut for the best time).
  - **Headlight:** it lay back to front; now narrow at the lamp, wide ahead, along the slope.
  - **Upright phone:** bars and pedals higher, a longer and softer way to full lock, an AUTO switch that holds the throttle until the brake is touched, the rest in one row below.
  - **Chat:** no more 5 notes. Private notes without a quota, and a new open chat for everybody on campus: 💬 or C, a count on the button, the newest line passing by, a bubble over the sender's head. Kept: word filter, no links, handles or phone numbers, 3 s pacing, report, mute, block after two reporters, the switch in `app_config`. **No room Worker deploy and no SQL needed.** Lines arrive within some 3 to 15 s (the game asks again; a Worker change could make it instant). Preview's lines stay on Preview.
  - **Worth knowing:** one report hides a line for everybody and two different devices block a sender for good; undo it in `chat_devices.blocked`. Asking again uses Pages Functions requests: `askAgain` in `roomChat.ts` sets how often.
  - **Checks:** tsc clean, verify 857 checks, 0 FAIL (new: every gap crossed from both sides, the beam's direction, AUTO, the open chat on the server and on the device), build clean. 20 to 30 draw calls seen on the road, Fast 58% of Full's road triangles. Looked at headless: day, night, all ways up, two phone sizes, the deployed page with writes blocked. On the deployed Preview the open chat's read answers from the real database (empty, 1.4 to 2.1 s from here). **Not on a real phone. Sending was only tried against a made-up database (rule: no fake chat rows): the first real message on Preview is its first real test.**
  - **Next, on the user's word:** they ride and chat on Preview from two devices. Then merge into `main` and deploy Pages; the room Worker need not change.
- **2026-12-28 (earlier): the highway, Step 1: a motorbike from the Arch Gate to Thiruvandarkoil. On Preview only. Branch `feat/highway` off `main` `6da5789`, commits `98ea699` (browser rule) and `e4fc814`, deployment `0dbd0a4d`, https://feat-highway.mvit-world.pages.dev.**
  `main`, Production, `preview`, the votes, `/ops`, the room Worker, the season calendar, the New Year switch on Dec 30 and `feat/main-block-floors` are as they were. Nothing pushed to GitHub.
  - **What there is:** a motorbike inside the arch and one by the Main Gate. Ride out through the open barricade, right, right at the junction, 683 m of service road, round the hairpin onto NH332, 4.86 km in all at true size; about 3:15 to 3:30. No menu, teleport or load. Traffic both ways, overtaking, close passes and the calm behind a bus or lorry fill the boost, a tumble and up again, lamps and headlights after dark, own best time on the device. Back to MVIT asks twice.
  - **Guesses, to be put right from the user's video (Step 2):** height of the raised stretches (4.4 units), widths, median gaps, where the lamps stand, fields and trees. No shop, sign or building out there is real yet; the temple is only an outline.
  - **Limits:** the others in the room do not see you past 396 units (`readPose` in the Worker, left alone). Only the way south is open; other road ends are barricaded.
  - **Checks:** tsc clean, verify 853 checks, 0 FAIL (new: `scripts/verify-highway.checks.ts`, which rides the whole way with and without traffic), build clean. 18 to 33 draw calls seen on the way, 23,000 to 95,000 triangles, Fast at 82 to 83% of Full. Looked at headless: day, night, both phone ways up, all four views, the finish, the way home, the 8:25 Rush; the deployed page with every write stopped. **Not on a real phone, and the sound was not listened to.**
  - **Numbers to turn if it feels wrong:** `DRIVE_SPECS.moto` (drive.ts: `cruise`, `boost`, `brake`, `lock`, `answer`, `safe`), `GO` and `createFlow`'s slots (flow.ts: traffic), `MIX.engine.moto` (rideMix.ts).
  - **Next, on the user's word:** they ride it on their phone, then film the roadside into `tmp_infra/highway/` for Step 2. No merge or Production before they say so.
- **2026-12-27 (latest): the living rides, the girl and the neutral character, free views and a horn you can hear: all SHIPPED to Production on the user's word, after their test of `feat-girl-neutral` on their phone.**
  `feat/girl-neutral` (which held `feat/ride-alive`) merged into `main` as **`469716d`**, no conflicts; tsc clean, verify 845 checks, 0 FAIL, build clean on `main`. **Production deployment `29bdf81e`** (https://29bdf81e.mvit-world.pages.dev), serving `index-DZC0T_1z.js`.
  `origin/main` and `origin/preview` pushed, `preview` deployed (`6b15baff`). To go back: roll back to `14c9c1ae` in the Cloudflare dashboard. The room Worker was not touched (`c50d9e20`).
  - **Three things the user asked for with the go-ahead, done before the merge (`4aa6948`), so they have not been on their phone yet:**
    - **Views in the free ride:** all four of the campus (V or the view button: behind, over the bars, in front with your face in the picture, drone), each all the way round, up to the sky and down to the road, near and far (drag, wheel or two fingers; two taps put it back). A look stays where it is put;
      only from behind or over the bars does the road come back, after 3.5 s of riding on. Before: two views, 143 degrees either way, back at once. The 8:25 Rush keeps its two.
    - **Horn and bell:** on a phone the engine went through a boost for small speakers and the horn did not, so flat out the scooter was within 3 dB of its own horn; the cycle's bell was 20 dB below the horns. Now a real "tring-tring" as loud as the horns, and the engine and the music step back while either sounds.
    - **The scooter too loud:** engines some 9 dB down on a phone (about half as loud), 7 dB on bigger speakers, a little less bright. All levels are in `rideMix.ts` (`MIX`): `engine`, `horn`, `shelf`, `hush`. Verify holds the horn at least 9 dB over the engine as a phone plays it (`scripts/verify-mount.checks.ts`).
  - **Read-only checks on Production** (headless, every request that is not a GET stopped on this computer, `?solo=1`): votes 821 on 31 cards before and after; `/ops` 200; `/api/config` with all three seasons on `auto`; `/api/daily`, `/api/visits` 200; the test links (`?autospawn`, `?play=`, `?open=`, `?debug`, `?seen=`, `?emote=`, `?mates=` and so on) do nothing;
    with the browser's clock moved, the stars give way to "2027" at midnight (IST) going into Dec 30 without a reload; the free ride as the girl goes Eyes, Front, Drone, Follow by V, no errors.
    `functions/`, `workers/`, `wrangler.jsonc`, `.github/`, the season calendar: no change against the last release.
  - **Not on a real phone:** the new sound levels and the views. **Next:** the user listens and looks; if the engine is still too loud or now too soft, `MIX.engine`.
- **2026-12-27 (earlier): the girl and the neutral character, as extra choices beside the OG. On Preview only. Branch `feat/girl-neutral` off `feat/ride-alive` `d190956` (so it has the rides too), commit `562ab99`, deployment `4b5ab661`, https://feat-girl-neutral.mvit-world.pages.dev.**
  Asked for by the user ("a clean fresh Preview branch ... extra choices alongside the OG, OG completely untouched as default"). `main`, Production, `preview`, the votes, `/ops`, the room Worker, the season calendar and the New Year switch on Dec 30 are as they were. Nothing pushed to GitHub.
  - **(Since answered: shipped, see above.)** The user's message about `feat-ride-alive` came with its template unfilled ("[feels great, go ahead and ship it ... / tweak these first: ...]"), so nothing was merged or deployed on a guess; they were asked again.
  - **What there is:** Boy, Girl, Neutral on the title and the profile card as before. Boy is the OG, the default, same body, shader and poses number for number (`OG_PRINTS`). Girl and Neutral are now whole characters of their own: real faces and hair, 25 joints, clothes that fit.
    Taken over from `feat/avatar-2-locomotion` (`c245240`): the body, the painter, the gait. Not taken over: everything there that replaced the OG.
  - **Movement:** feet stay where they are planted (within 3 mm in the checks), the stride goes with the speed, a lean into a turn, a landing, blinks, eyes and head that look about. Every seat, ride, reaction, selfie, kick and wipeout works, because `poseFigure()` takes the OG's own pose.
  - **Your Look works for them** (`FigureSheet.tsx`): sets, face (skin, eyes, brows, nose, mouth, beard), twelve hairstyles, clothes, extras, Surprise me. Each of the two keeps its own look on the device. Others online see it: it travels in the card's `look` number, so the room Worker need not change.
  - **Cost:** one draw call each, as before; dearest frame still 50 of 60 on Fast and 53 on Full. A file of its own (30 KB packed) that only loads when a girl or neutral character is on the screen.
  - **Same limit as the OGs:** the seven nearest online players are drawn in full, whoever they are; farther ones as the small instanced figures. Campus students (not players) keep the simple figure.
  - **In a Ground League match** everyone wears the team's kit; the league's girls are drawn as the new character. Mended on the way: the team's colour also tinted the bare forearm.
  - **To see it on one phone:** `?emote=spiderman&mates=figures` puts a girl and a neutral friend beside you; `?wearing=fest`, `lab`, `placement`, `gethu` and so on dress your own.
  - **Checks:** tsc clean, verify 842 checks, 0 FAIL (new file `scripts/verify-figure.checks.ts`), build clean. In a match the girl runs as fast as the OG on the same computer (same 33 ms middle frame, measured one after the other while the computer was busy).
    Looked at headless: the look editor on desktop and phone for both, all hairstyles and sets, walk, sprint, cycle, scooter, auto, first person, bench, dodge, league, selfie, reactions, title, profile, a wipeout. **Not on a real phone.**
  - **If something looks off:** proportions and clothes `body.ts` (`CUTS`, `ARM`), faces `paint.ts`, walking `gait.ts`, hands on the bars `RIDE_REACH` in `rig.ts`, the sets `SETS` in `figure.ts`.
  - **Next, on the user's word:** (1) ship `feat/ride-alive`, or tweak it first; (2) they try the characters on their phone, then merge `feat/girl-neutral` as well (it contains the ride, so merging it alone ships both).
- **2026-12-27 (earlier): the vehicles come alive. On Preview only. Branch `feat/ride-alive` off `main` `8ab3d27`, commit `ab62b14`, deployment `9ae02ec4`, https://feat-ride-alive.mvit-world.pages.dev.**
  Asked for after the user's ride on the live site. `main`, Production (`14c9c1ae`), `preview`, the votes, `/ops`, the room Worker, the season calendar and the New Year switch on Dec 30 are as they were.
  - **Sounds** (`rideSynth.ts`, worked out sample by sample after the user's clip in `tmp_infra/inspo/`; the clip itself is not used): the scooter's two kicks, putt-putt idle, revs through its gears, a throttle shut that crackles, peep-peep. The auto: lever start, a slow gallop, pom-pooom. Cars and the bus have horns of their own; the cycle rings twice. Squeal, landing, spill, dust.
    A sound button on the ride's sheet and in every ride (key N): it is the game's own switch.
  - **Physics** (`drive.ts`): a speed breaker at speed throws a scooter 0.5 units up at its cruise and 0.8 flat out (cycle 0.3 / 0.4, auto 0.3 / 0.55), and the springs give under the landing. Full bars too fast and it lets go: a squeal, over it goes, a slide, a laugh with a line in both voices, up again by itself after 2.4 s.
    Cycle 0.6 < scooter 1 < auto 2.6 < car 7.5 << bus 45: a bus does not budge.
  - **Free Ride:** the Campus Ride's sheet has "8:25 Rush | Free Ride". A scooter and an auto stand left of the Main Gate for anyone (`MOUNT_STAND`); get on (E), off anywhere, no clock. Cycles, scooter and auto ride on the same rules, first person or from behind (V), others online see which one you ride and see you go over; hop on the back works on all three.
    The cycle has its own bars, bell, basket and knees in first person. Students and guards step aside, the two nearest wave at a honk, Biscuit barks.
  - **Mended on the way:** wheels' treads were inside out on every ride vehicle (also live today), gaps at the auto hood's corners.
  - **Girl and Neutral, asked about, not built:** the improved characters are whole on `feat/avatar-2-locomotion` (`c245240`, Preview `feat-avatar`), never merged: they waited for the user's phone check. As built they **replace** the original for everyone, and they conflict with today's `main` in 13 files. Offered: bring them in on a fresh branch as extra choices beside the original, which stays the default.
  - **Numbers to turn if it feels wrong on a phone:** `DRIVE_SPECS` (`hop`, `leap`: the jump; `safe`, `wild`: how soon it lets go), `DRIVE.risk`, `DRIVE.fall` (drive.ts), `ENGINES`, `HORNS` (rideSynth.ts), the shelf for small speakers in `rideSound.ts`.
  - **Checks:** tsc clean, verify 814 checks, 0 FAIL (new: leaps, wipeouts, weights, the sounds' levels, seams and pitches, the parked pair, a free ride on each, hands and feet, who steps aside), build clean; dearest frame outside 53 of 60 draw calls on Full, 50 on Fast. The deployed page was looked at headless with every write stopped on this computer (`?solo=1`): up to the scooter, on, off, the sound switch; no errors but the stopped writes. Nothing pushed to GitHub. **Not on a real phone; the sounds were measured against the clip, not listened to.**
  - **Next, on the user's word:** they try it on their phone. Then merge into `main` and deploy (the room Worker need not change). And their answer about Girl and Neutral.
- **2026-12-27 (earlier the same day): the Campus Ride is the player's own to drive, and everything of the last two days SHIPPED to Production on the user's word.**
  `feat/ride-pov-custom` (ride upgrade `483ab4f`) merged into `main` as **`02331e1`**, no conflicts, then `d0a330d` (the map sets you down within reach of the stand). tsc clean, verify 806 PASS, 0 FAIL, build clean on `main`.
  **Production deployment `14c9c1ae`** (https://14c9c1ae.mvit-world.pages.dev), serving `index-nz2XuLl0.js`; for some minutes before it `74e63f78`. `origin/main` and `origin/preview` at the same commit, `preview` deployed (`965d7fe8`). To go back: roll back to `cd3bc4b4` in the Cloudflare dashboard.
  **Room Worker `mvit-campus-room`: version `c50d9e20-04bf-45e1-9fe3-69352ee4699d`** (was `86182bc1`; restarted the room once). It passes a chosen look on: seen with three sockets in the Preview room, by the player already there and by the one who came later.
  - **The ride, as it was asked for: real physics, full control, only a direction indicator (as in Dr. Driving).** `route.ts` and its rails are gone. `drive.ts`: throttle, brake, reverse, grip, a scooter that leans in, an auto that rolls out, springs over both axles, glancing off walls. `rideGround.ts`: the campus's own walls, kerbs, paving and trees, six speed breakers. `roads.ts`: roads, ten stops (new: the Main Block's steps), the way, the sign.
  - **The sign:** a green road sign with the next turn and its metres; it blinks when the turn is there, says turn around, and goes amber with "Back to the road" off it. The stop's gate only shows from near by. No chevrons, no beam.
  - **Controls:** phone: bars under the left thumb, Go, Brake (backs up at a standstill), Boost and horn under the right, a finger presses the nearest. Keys: W A S D or arrows, Space or Shift, H, R (back to the road), V. Wedged or far off, a "Back to the road" button comes up.
  - **Numbers to turn if it feels wrong on a phone:** `DRIVE_SPECS` and `DRIVE.steer` (drive.ts), `RIDE.bell`, `RIDE.goal` (time), `RIDE.bump` (rideRules.ts), `REACH` in `RideHUD.tsx` (the thumb's way to full lock).
  - **Checked:** verify drives the ride at 120, 60, 30 and 20 pictures a second, by the bot and into walls from all over the campus; clumsy hands too (on and off keys, 0.15 s late; a scratch script, not in verify): 1 to 6 stops with keys, 2 to 11 with a thumb. At most 28 draw calls seen in the ride. **Not on a real phone, and the sounds were not listened to.**
  - **Read-only checks on Production** (headless, every request that is not a GET stopped on this computer, `?solo=1`): votes 820 before and after, none lost, 31 cards; `/ops` 200 and noindex, 401 without the passcode; `/api/config` with all three seasons on `auto`; `/api/room` bound, socket opens, ping answered (no hello); `/api/daily`, `/api/visits` 200.
    From the title screen by the map to the stand, a ride by the keys, and back: no errors, no other hosts. `?autospawn&play=ride&go=1&wearing=&open=look&time=&debug&season=pongal&at=&view=` opens like the plain link. With the browser's clock moved, the stars give way to "2027" at midnight (IST) going into Dec 30 without a reload.
  - **Unchanged against the live commit before:** `functions/`, `workers/`, `wrangler.jsonc`, `supabase/`, `.github/`, `src/ops`, telemetry, `src/core/room`, `src/seasons`, `hypeBook.ts`. `package.json` has one more script (`insta`). No VOTES key written by us.
  - **Next:** nothing to do for Dec 30. The user tries the ride on their phone; all five reels can be posted (reel 5 shows the scooter from outside, without any of the ride's screen, so it still holds).
- **2026-12-27 (earlier the same day; shipped, see above): the Campus Ride (8:25 Rush), Your Look, a snappier Ground League, and five Instagram reels. On Preview only. Branch `feat/ride-pov-custom` off `main` `0dc3b17`, commits `dd4cc7e` and `4881330`, deployment `3ce16f60`, https://feat-ride-pov-custom.mvit-world.pages.dev.**
  The user slept and left the whole of it to us, with two reference clips (`tmp_infra/inspo/`). `main`, Production, `preview`, the votes, `/ops`, the room Worker, the season calendar and the New Year switch on Dec 30 are as they were. Nothing pushed to GitHub.
  - **Ground League:** a match opens in Eyes; the view button (or V) goes back to Shoulder and is remembered. Kick, sway and step in the hands, a dash (X, or its own button, the ninth control of the Custom HUD), numbers that pop off a splash, streak calls, ink on the glass. `src/core/league/combatFeel.ts`, pure, stepped by verify.
  - **Campus Ride, the "8:25 Rush":** a scooter or an auto, from the stand by the Main Gate (`src/core/ride/stand.ts`). One goal after the other against the 8:30 bell; every goal holds the bell back, near passes build a chain and the boost, errands (canteen, a friend at the Arch Gate). First person, or from behind. Works sideways and upright.
  - **Your Look:** profile card, "Change your look": shirt, pattern, trousers, hair, bag, cap, eight sets, Surprise me. The original is the default and drawn as before to the pixel. No face and no skin options, on purpose: the hero's face is a real person's. **Other players see a chosen look across the campus room only once the room Worker is deployed again (it was left alone).**
  - **Five reels** (1080 x 1920, 30 fps, own scores, `tmp_infra/reels/`, not in Git): `mvit-reel-1-new-year.mp4`, `-2-kick-the-stone.mp4`, `-3-sitting-vibes.mp4`, `-4-back-bench-dodge.mp4`, `-5-cinematic-campus.mp4`. `npm run insta` makes them again (`scripts/insta/`, see AGENTS.md). Reels 2 to 5 are filmed without Christmas, so they do not date. **Reel 5 shows the scooter ride and its end card names the live site, which has no ride yet: post it after the merge.** Every take was scanned for one-frame jumps.
  - **Checks:** tsc clean, verify 803 PASS, 0 FAIL, build clean, the deployed page looked at headless with every write stopped on this computer. **Not on a real phone.** The reels' sound was measured (-14 LUFS, level by the second, spectrum), not listened to.
  - **Next, on the user's word:** they try the Preview on their phone and post the reels. Then merge into `main` and deploy; the room Worker with it if looks should show to others.
- **2026-12-26: the surroundings SHIPPED to Production on the user's word, before New Year (they walked `feat-surroundings` on their phone).**
  `feat/surroundings-phase1` (tip `585b919`) merged into `main` as **`d826209`**, no conflicts, the user's own README commit `cb9a0f3` kept; tsc clean, verify 792 PASS, 0 FAIL, build clean on `main`. **Production deployment `cd3bc4b4`**
  (https://cd3bc4b4.mvit-world.pages.dev), serving `index-BHVu5qZb.js`, the very file the user tested. `preview` fast-forwarded to the same commit and deployed (`726c3805`). To go back: roll back to `0407ca52` in the Cloudflare dashboard.
  - **Live now:** the avenue to the Arch Gate, the hospital's and the college's fronts, the temple, RUSI, the globe's yard with Nandhini Canteen, the auditorium's sloping roof, the red back gate, and the "Building in progress" notices.
  - **Unchanged against the live commit before it:** `functions/`, `workers/`, `wrangler.jsonc`, `supabase/`, `.github/`, `daily-autopilot.mjs`, `src/ops`, telemetry, votes, room, presence, the season calendar, `package.json`. No VOTES key written by us.
  - **Read-only check on Production** (headless, every POST stopped on this computer, `?solo=1`): votes 820 from 250 voters, Main Block 176, the same before and after, none lost, no new card; `/ops` 200 and noindex, 401 without the passcode; `/api/room` bound, socket 101;
    `/api/config` with all three seasons on `auto`; `/api/daily`, `/api/visits` 200. Christmas is up; with the browser's clock moved, the stars give way to "2027" at midnight (IST) going into Dec 30 without a reload, and that is gone at midnight going into Jan 3.
    A link with `?autospawn&survey=&at=&time=&season=&day=&debug&open=&view=&play=&hold=` opens like the plain one; `?parcel=laps` opens at reception, `?xmas=1&from=` brings the star. From the map to the avenue and on foot to the temple: its notice shows. No errors, no other hosts.
  - **Next:** nothing to do for Dec 30. Then "Still to build" in the spec. Offered, not asked for: a vote on the notices (a new card in `hypeBook.ts`, additive), the back gate as a way into the lobby.
- **2026-12-26: "Building in progress · Coming soon" at everything in the surroundings that is not open yet. On Preview first (shipped the same day, see above). Branch `feat/surroundings-phase1`, commit `1f28c62`, deployment `75944e27`, https://feat-surroundings.mvit-world.pages.dev.**
  The user walked the surroundings, liked them, and asked in one message for two things: ship to Production now instead of after Jan 3, and **first** these notices on Preview for a quick look. So `main`, Production, `preview`, the votes, `/ops` and the
  New Year switch are as they were.
  - **What:** `SOON_SPOTS` in `south/soonSpots.ts`, `ui/SoonNotice.tsx`: 12 places, 11 notices (barricades, both booms, hospital, college, temple's shrine, sunken garden's wall, Nandhini Canteen, the court, the two wings, the Main Block's back gate).
    The teases' card in hazard stripes, General and Local, with a hype line that takes turns (none at the temple). It takes no touches, goes after 9 seconds, comes back when you come back. HTML and CSS: no draw call, no timer.
  - **No vote button, on purpose:** the root `wrangler.jsonc` binds one `VOTES` store for Preview and the live site, so a new card's votes from Preview would land among the live ones. Could be offered once it is live.
  - **Checks:** tsc clean, verify 792 PASS, 0 FAIL (two new ones), build clean, draw calls unchanged (MVIT 48 / 51 at worst). Headless pictures of all 12 places, both voices, upright and sideways. **Not on a real phone.**
  - **Next, on the user's go:** merge into `main`, deploy Production, sync `preview`. Their guardrails: Preview-only test links stay off on the live site (`?survey=`, `?at=`, `?time=`, `?autospawn` are behind `isPreviewHost`, verify holds it), `?parcel=` and
    `?from=` keep working; votes, `/ops`, the room Worker, Christmas and the switch to New Year on Dec 30 untouched, and looked at after the deploy. `origin/main` has one commit of the user's own (`cb9a0f3`, a README): merge, never overwrite.
- **2026-12-26: Nandhini Canteen is straight across from the globe, with the whole yard round it; the temple is an open hall; the gate has its road side. On Preview only. Branch `feat/surroundings-phase1`, commit `f491dbe`, deployment `4d1aea81`, https://feat-surroundings.mvit-world.pages.dev.**
  The user sent eight more photos and one correction: the canteen was in the wrong spot. It was: we had it in the college's front by the plaza, where Google's pin is. `main`, Production, the votes and the paths they listed are as they were.
  - **Nandhini Canteen** (`YARD` in `south/yard.ts`, `build/globeYard.ts`): in the foot of the block across from the globe, between the rose tower with the blue glass and the white stairs, open to the yard under a white slab. A brick walk goes straight to its
    counter. `YARD_ANNEX` in `layout.ts` moves the invisible edge at `z 64` back to the wall. The old one is gone from `southCollege.ts` (that wing has plain doors). Board: their spelling, NANDHINI. **A guess:** its inside.
  - **The yard:** tan bricks, the globe on a round island with a white kerb (radius 3.3, so the New Year crackers' ring round it is as it was), more rings, brown steel plates and a black foot, crotons and round-headed trees; the terracotta frame you walk
    through into the court; the palm lawn with yellow flowers; the east wing's blue pilasters, round end and pergolas; the north wing's bowed end with balconies. Blocks can have a `base` colour for their two lower floors.
  - **Temple:** open pillars, the shrine under a golden tower, a hall you walk through, two benches. **Gate:** paler terracotta, a cream wall with pierced stars and a red coping on each side, a blue cash machine, motorbikes, the crests on the road side of
    the blue board, slimmer pines.
  - **RUSI stays** where the drive-through shows it. Google's own pin is on the roof next to it.
  - **Trees:** three shade trees and two palms in the way of the bricks and the north wing's end are gone, eight palms are new. No other tree moved; the bushes round the pond got slightly other sizes.
  - **Worst-case calls, Fast / Full:** unchanged: MVIT 44 / 47, New Year 45 / 48, Christmas 48 / 51, Pongal 46 / 50; avenue 40 / 42, 41 / 43, 44 / 46, 42 / 44; lobby 46 / 49. Triangles, worst view: Full 150,908, Fast 133,410 (before: 143,410 and 125,958). Textures on a phone: Fast 25.5 MB, Full 40.5 MB.
  - **Checks:** tsc clean, verify 790 PASS, 0 FAIL (two new ones: the canteen is straight across from the globe, in plain sight and reachable; the temple's hall is open and its shrine shut; 21 places held on the satellite), build clean. Headless pictures by
    day, by night, on Fast, at Christmas and of the map; the deployed page looked at too (six places, no errors, `&time=11:00` for daylight). **Not on a real phone.** `?survey=globe` and `?survey=palms` stand where two of the user's photos were taken, `?survey=canteen` looks over the globe at the canteen.
  - **Next:** the user walks it on their phone. Then "Still to build" in the spec. Merge only after Jan 3, on their word.
- **2026-12-26: the auditorium's roof slopes to the back, the Main Block has its red back gate, RUSI has both names. On Preview only. Branch `feat/surroundings-phase1`, commit `9ef4d26`, deployment `02ecbb4a`, https://feat-surroundings.mvit-world.pages.dev.**
  The user's word: MVIT's buildings **stay where they are** so no activity breaks, their looks may follow the photos. Nothing was moved; `main`, Production, the votes and the paths they listed are as they were.
  - **Auditorium** (`build/auditorium.ts`): the round shoulder is on the avenue side only, then one straight slope of 8.5 degrees to a low eave at the back (their balcony photo allows 5 to 10). Upright lattice columns behind, cream gables, blue
    sheet and air conditioners at the canteen end. `slopeY(z, inset)` is the roof's height for anything that has to meet it. Same footprint, veranda, doors and solids on the ground. The far skyline has the same roof.
  - **Back gate** (`build/mainBlock/backGate.ts`, `EYE.backGate`, `BACK_GATE` in `layout.ts`): a red tower of four open balconies on C's rear at `(25.6, -35.0)`, where the user circled it, opposite the auditorium; a brick path from the avenue, steps and a
    porch you can stand on, doors that stay shut. C's rear has its white piers and the blind shaft with slits. On the map too. **A guess:** its ground floor (trees hide it in every picture).
  - **RUSI's roof:** ருசி பாலகம் and ஐஸ் பார்லர்.
  - **Trees:** two are gone, `(23.3, -56.7)` on the path and `(22.2, -39.4)` before the tower. No other tree moved.
  - **Worst-case calls, Fast / Full:** unchanged: MVIT 44 / 47, New Year 45 / 48, Christmas 48 / 51, Pongal 46 / 50; avenue 40 / 42, 41 / 43, 44 / 46, 42 / 44; lobby 46 / 49. Triangles, worst view: Full 143,410, Fast 125,958. Textures on a phone: Fast 25.5 MB, Full 40.5 MB.
  - **Checks:** tsc clean, verify 788 PASS, 0 FAIL (two new ones: the roof falls to the back, the back gate is where it belongs and can be walked up to), build clean. Headless pictures by day, by night, on Fast, at Christmas and of the map.
    **Not on a real phone.** `?survey=balcony` stands where the user's photo was taken, `?survey=backGate` over the lawn.
  - **Next:** the user walks it on their phone. A photo of the back gate from the ground would replace the guess. Could be offered: the back gate as a way through to the lobby. Merge only after Jan 3, on their word.
- **2026-12-26: the surroundings set out again on the user's four satellite pictures, on Preview only. Branch `feat/surroundings-phase1`, commit `98623ea`, deployment `d37b9dee`, https://feat-surroundings.mvit-world.pages.dev.**
  The user saw that the road and the layout were off. They were. `main`, Production, the votes and the paths they listed are as they were.
  - **What was wrong, now moved:** the avenue bent through the place where the hospital's canopy stands (it runs straight along `x -26` and bends only at the forecourt); the canopy and the Arch Gate were about 10 units out; the
    college's ring 15; the main road 4; the college's front and plaza 1.5; the hospital was a slab (it is a comb with light wells and wings).
  - **What was missing, now there:** the hospital's two yards, the wide forecourt inside the gate with the **Vinayagar Temple**, the sunken garden, the college's round garden, the long island with the pines outside the gate.
  - **From the new photos and video:** the college's front, the still pond with lotus ponds round it, Nandhni Canteen in the foot of the north wing, magenta light on the front after dark, the hospital's blue bands and tall window, the
    MEDICAL COLLEGE BLOCK board, the auditorium's fins faded to grey violet.
  - **How it holds:** every position in `south/avenue.ts` and `south/shell.ts` is read off the pictures (good to a unit or so). verify keeps 17 places there, 0.9 units off at most. OpenStreetMap's roads are pulled onto the same pictures
    (`DRIFT`). Method and table: `docs/surroundings-spec/SURROUNDINGS_SPEC.md`. `west-road` in `layout.ts` now follows the avenue past `z 47`; `FORMER_ROAD` keeps the old strip for the planting, and no tree of the campus moved.
  - **Worst-case calls, Fast / Full:** as before: MVIT 44 / 47, Christmas 48 / 51, New Year 45 / 48, Pongal 46 / 50; avenue 40 / 42, 44 / 46, 41 / 43, 42 / 44; lobby 46 / 49. Triangles, worst view: Full 140,482, Fast 123,036.
    **Textures on a phone:** Fast 25.5 MB, Full 40.5 MB (the names' sheet kept its size).
  - **Checks:** tsc clean, verify 786 PASS, 0 FAIL, build clean. Headless pictures by day, by night, in both festive looks, on Fast and of the map. **Not on a real phone.**
  - **Left alone on purpose:** on the same pictures MVIT's own auditorium is about 8 units off, and the clay court, bus yard, north hostels, pond and park corner a little. That ground is live and activities stand on it.
  - **Next:** the user walks it on their phone. Then "Still to build" in the spec. Merge only after Jan 3, on their word.
- **2026-12-26: the surroundings, phase 1, first version (its positions are superseded by the entry above). Branch `feat/surroundings-phase1` (off `main` `2ffb587`), commits `1f3adfd` and `bb2a458`, deployment `cdf0f4ca`, https://feat-surroundings.mvit-world.pages.dev.**
  The user's two boundaries: stay on this Preview, and leave `main`, Production and the live votes alone until after New Year (**nothing of this ships before Jan 3, 2027, and then only on their word**). `main`, `preview`, `workers/`,
  `functions/`, root `wrangler.jsonc`, `.github/workflows/`, `daily-autopilot.mjs` and the wrapped character are as they were.
  - **What is new:** from the junction by the Black Steps you walk down a tree-lined concrete avenue to the Arch Gate and stop at the police barricades on the main road. On the way: the SMVMCH Hospital Block's front (two flights of
    granite steps you can climb, a deck under the dark canopy, columns, ambulance, pylon, lawn with palms), the medical college's front (plaza, fountain, a white portico you can stand in, Nandhni Canteen), the gate with its name in
    English and Tamil, RUSI across the road. Behind it all, the hospitals, the college ring, the main road and the village as simple blocks on OpenStreetMap's roads, with its credit on the title, in the credits and under the map.
  - **How it is built:** `docs/surroundings-spec/SURROUNDINGS_SPEC.md` and the "South of the junction" row of `AGENTS.md`. Past `z 97` MVIT becomes a skyline and its courtyard, hall, canteen, parking and pond are not drawn; back at `z 87`.
  - **Worst-case calls, Fast / Full:** MVIT 44 / 47, Christmas 48 / 51, New Year 45 / 48, Pongal 46 / 50 (as on the live site). Avenue 40 / 42, 44 / 46, 41 / 43, 42 / 44. Lobby 46 / 50.
    **Textures on a phone:** Fast **25.5 MB**, Full **40.5 MB** (one new sheet with the names, 1.4 MB). Smooth at 844x390 on this laptop's Intel HD 520: 61 fps, 7.5 ms of GPU a frame, half way down the avenue.
  - **Checks:** tsc clean, verify 784 PASS, 0 FAIL (new ones in `scripts/verify-south.checks.ts`: steps, deck, plaza and portico walked, the names), build clean. Headless pictures by day, by night, in the Christmas and New Year looks and of the
    map looked at and deleted. **Not on a real phone.** The raw photos and video stay in the gitignored `tmp_infra/`.
  - **To ask the user:** RUSI's roof letters are ருசி ஐஸ் பார்லர் as they confirmed, but in the drive-through they look like ருசி பாலகம். One string in `getSouthSignTexture` (textures.ts).
  - **Next:** the user walks it on their phone. Then what is left in the spec's "Still to build". Merge only after Jan 3, on their word.
- **2026-12-26: `/ops`, the visit counter, the test-link lock and the polish pass SHIPPED to Production on the user's word (they checked `feat-ops` on their phone and ran `004_ops_analytics.sql`).**
  `feat/overnight-ops-polish` (tip `d34dc9b`) merged into `main` as **`ccd847a`**, no conflicts; tsc clean, verify 766 PASS, 0 FAIL, build clean on both. **Production deployment `0407ca52`**
  (https://0407ca52.mvit-world.pages.dev), serving `index-BP--N9-k.js`. `main` is then merged into `preview` and deployed there. `workers/`, root `wrangler.jsonc`, `functions/api/votes.ts`, `.github/workflows/`,
  `daily-autopilot.mjs`, `feat/avatar-2-locomotion` and the wrapped character untouched; no VOTES key written, changed or deleted by us.
  - **`/ops` is live:** https://mvit-world.pages.dev/ops, on real Supabase data (`why: ok`, no demo banner). Production has `SUPABASE_URL` and `SUPABASE_SECRET_KEY`; that second one is the name our code reads, there is no
    `SUPABASE_SERVICE_ROLE_KEY` and none is needed. The live count starts from zero at this deployment. Preview visits are under the Preview button.
  - **Passcode:** still the temporary `DEFAULT_PASSCODE` in `functions/api/ops-stats.ts`. To replace it, set the Pages secret `ADMIN_STATS_KEY` (Production and Preview separately) and deploy again.
  - **The last old test links are off on the live site:** `?view=`, `?debug`, `?ride=`, `?dog=`, and `?id=` (only ever put the ID card on or off for pictures; no share link or profile uses it). App.tsx reads them from
    `TEST_PARAMS`, empty there. **Still answered there**, not asked to be locked: `?fps=1` and the League's and pictures' framing options (`&clock=`, `&gear=`, `&orbit=`, `&look=`...).
    `?parcel=`, `?from=`, `?bus=` and a match invite's `?arena=1&room=` work everywhere.
  - **Baselines, worst-case calls Fast / Full:** ordinary **44 / 47**, New Year **45 / 48**, Christmas **48 / 51**, Pongal **46 / 50**, lobby **46 / 50**. **Textures on a phone:** Full **39.1 MB**, Fast **24.1 MB**.
  - **Read-only check on Production:** `/` on the Christmas campus; `/api/daily`, `/api/config`, `/api/visits` 200; `/api/room` 101; `/api/votes` 31 cards, 816 votes, Main Block 175, none lost; `/ops` 200 and noindex, 401 without the
    passcode. Headless, the nine test links (`?ride=` by itself, the rest together) leave the page exactly as the plain one, `?parcel=laps` opens at the reception, no errors, no other hosts.
  - **Next:** nothing to do for Dec 30, New Year comes on by itself. After a week of figures, pick the Campus Bell's hour from "Peak hours". The multiplayer roadmap stays paused.
- **2026-12-26: `/ops`, the visit counter, the test-link lock and a polish pass, on Preview first (shipped the same day, see above).** Branch `feat/overnight-ops-polish` (off `main` `db260e7`), commit **`1fa2be1`**, deployment **`e29c03a0`**,
  https://feat-ops.mvit-world.pages.dev and https://feat-ops.mvit-world.pages.dev/ops. Not merged; `main`, `preview` and Production are as they were. `workers/`, `functions/api/votes.ts`, root `wrangler.jsonc`,
  `.github/workflows/`, `daily-autopilot.mjs`, the wrapped character and the VOTES KV untouched.
  - **The owner has one thing to do (done Dec 26):** paste `supabase/004_ops_analytics.sql` into Supabase's SQL Editor and Run. Until then `/ops` shows made-up figures under a yellow "Demo data" banner and the game's reports are
    dropped in silence (204). It was run twice on an in-memory Postgres, never on the real one. `004_lanterns.sql` is another file, for another feature.
  - **Passcode:** `DEFAULT_PASSCODE` in `functions/api/ops-stats.ts`, until `ADMIN_STATS_KEY` is set on the Pages project (Production and Preview each have their own variables).
  - **What is counted, and how to add to it:** the two telemetry rows of `AGENTS.md`. The live site counts nobody until this branch is merged and 004 is run; Preview visits are kept apart (`is_preview`, the Preview button on `/ops`).
  - **Test links off on the live site now too (once merged):** `?day=`, `?pt=`, `?hold=`, `?cricket=1`. `?parcel=` and `?from=` played on the live address with this build: both work. **Still answered there**, never asked to be
    locked: `?id=`, `?ride=`, `?dog=`, `?view=`, `?debug`, `?fps=1`, the League's shot options.
  - **Draw calls, worst case, Fast / Full:** the lamp pools ride in the contact shade's mesh and the far trees are one mesh. Ordinary 46 / 49 to **44 / 47**, New Year 47 / 50 to **45 / 48**, Christmas 50 / 53 to
    **48 / 51**, Pongal 48 / 52 to **46 / 50**, lobby 48 / 52 to **46 / 50**. Triangles and pictures as before.
  - **Textures on a phone:** Full 58.1 to **39.1 MB**, Fast 27.1 to **24.1 MB** (the lobby's print sheet and the road signs at half size on handhelds only; a computer keeps the large ones). The ground and wall
    surfaces stay at 512: at half size the ground near the feet goes soft.
  - **Put right on the way:** a reward toast covered "Who's the real Santa?", Cheers and the big digits of midnight's last ten seconds (it waits now); the place's line was cut off with dots on phones (whole or not at all now, and the courtyard's line is shorter);
    the arrears card lost the end of "Shred them at the Main Block reception"; the sleigh's sign was cut on an upright phone and lay under toasts on a sideways one.
  - **Checks:** tsc clean, verify 765 PASS, 0 FAIL (new: `scripts/verify-ops.checks.ts`), build clean. Headless pictures at 844x390 and 390x844 of Christmas, New Year, Pongal, the lobby and `/ops` looked at and deleted.
    Not on a real phone.
  - **Next:** the user looks at `feat-ops` on their phone and runs 004; on their word merge into `main`, deploy Production, sync `preview`. After a week of figures, pick the Campus Bell's hour from "Peak hours". The multiplayer roadmap stays paused.
- **2026-12-25: New Year 2027 SHIPPED to Production on the user's word, ahead of Dec 30.** `feat/new-year-fun` (tip `ee73ac0`) merged into `main` as **`b1fd15f`**, no conflicts; tsc clean, verify 736 PASS,
  0 FAIL, build clean on both. **Production deployment `14c4dd51`** (https://14c4dd51.mvit-world.pages.dev), serving `index-Ce5nC3Lh.js`. `main` is then merged into `preview` and deployed there. `workers/`, `functions/`,
  root `wrangler.jsonc`, `.github/workflows/`, `daily-autopilot.mjs`, `feat/avatar-2-locomotion` and the wrapped character untouched; no VOTES key written, changed or deleted by us.
  - **What comes on by itself (IST, all three switches on `auto`):**

    | When | On the campus |
    |---|---|
    | Dec 24 00:00 to Dec 29 23:59:59 | Christmas, with Three Santas, the Secret Santa Parcel, the Lift Carol. The sleigh flies Dec 24 to 26, parked Dec 27 to 29 |
    | Dec 30 00:00 to Jan 2 23:59:59 | New Year: Tomorrow's MVIT Daily, Chai Cheers, Arrear Clearance, lanterns and crackers, mini-shows every 15 min from 18:00 to 05:59 |
    | Dec 31 15:30 to Jan 1 17:30 | World Countdown every half hour (34 real clocks, 18 encores) |
    | Dec 31 23:00 to Jan 1 00:10 | "Pondicherry hits 2027" chip; 23:55 lobby nudge; 00:00 the ten, HAPPY NEW YEAR and the 3 minute show; postcard stamp for 10 minutes |
    | Jan 3 to Jan 13 | Ordinary campus |
    | Jan 14 00:00 to Jan 17 23:59:59 | Pongal |
    | Jan 18 on | Ordinary campus |

  - **World Countdown kept as it is** (the user's choice). India's own midnight now names Pondicherry and MVIT in the chip, under the ten (`newYear.home`) and on the card, in both voices. On an upright phone the chip
    moved below the place's name, which it covered, and it is away during the ten.
  - **More test links locked:** `?time=`, every `?play=` and `?sleigh=` / `?sleighat=` still answered on the live site until now. With `?autospawn`, `?seat=`, `?season=`, `?world=`, `?midnight=`, `?nycountdown=`, `?duel=`,
    `?open=`, `?emote=` and `?at=` they now do nothing there. `?parcel=`, `?from=`, `?bus=` and a match invite's `?arena=1&room=` work everywhere. **Still answered on the live site** (never asked to be locked):
    `?day=`, `?pt=`, `?hold=`, `?id=`, `?ride=`, `?dog=`, `?cricket=1`, `?view=`, `?debug` and the League's shot options.
  - **Read-only check on Production:** `/` on the Christmas campus; `/api/daily`, `/api/config`, `/api/visits` 200; `/api/room` 101; `/api/votes` 31 cards, 816 votes, Main Block 175, none lost. In a headless page the test
    links leave the title screen and the season alone, `?parcel=laps` opens at the reception, a wish link greets at the tree. Dec 31 at 23:20 and 23:59 were played on the built files with the page's clock moved.
  - **Worst-case calls, Fast / Full:** outdoors ordinary 46 / 49, New Year 47 / 50, Christmas 50 / 53; lobby 48 / 52.
  - **Next:** nothing to do for Dec 30, it changes over by itself. Not tried on a real phone since the Pondicherry label. The multiplayer roadmap stays paused.
- **2026-12-24: New Year 2027's four activities and the last changeover fixes, on Preview first (shipped Dec 25, see above).** Branch `feat/new-year-fun` (off `main` `98ec941`), commit `4602fec`, deployment `210de2d6`, deployed to
  https://feat-newyear.mvit-world.pages.dev. Not merged, Production and `preview` untouched; `workers/`, `functions/`, root `wrangler.jsonc`, `.github/workflows/`, `daily-autopilot.mjs` untouched, no VOTES key written.
  - **New:** the World Countdown (daytime sky dimmed for it, PT Sir's rehearsal, the midnight stamp), Tomorrow's MVIT Daily at the lobby's reception, Chai Cheers, Arrear Clearance 2026. How they work and their
    test links: the "New Year's four activities" row of `AGENTS.md`.
  - **Changeover:** midnight is counted down in the classroom, Bench Dodge, the League and over windows too; from 23:55 the lobby offers the way out to the courtyard; the reception changes hands by the server's clock at Dec 30 00:00:00.
  - **Test links off on Production once merged:** `?autospawn`, `?seat=`, every `?season=`, `?sleigh=`, `?pongal=1`. Film and picture scripts must run against a local copy or a Preview.
  - **To know:** between Dec 31 15:30 and Jan 1 17:30 IST there are 52 half hours besides India's midnight, but only 34 of them have a clock somewhere turning to 2027. The other 18 are shown as encores of the last city, not as a made-up one.
  - **Fixed on the way:** fireworks were lost among the stars (stars turned down, sparks a little larger, all shows); the small countdown sat on the duel's and the League's score.
  - **Checks:** tsc clean, verify 736 PASS, 0 FAIL, build clean. Worst-case calls Fast / Full: New Year outdoors 47 / 50, lobby 48 / 52. Looked at headless in 844x390 and 390x844, not on a real phone.
  - **Next:** the user checks it on their phone; on their word, before Dec 30, merge into `main`, deploy Production, sync `preview`. The multiplayer roadmap stays paused.
- **2026-12-24: Three Santas, the Secret Santa Parcel, the Lift Carol and the changeover SHIPPED to Production on the user's word (they checked `feat-xmas` on their phone).**
  `feat/christmas-fun` (tip `dc98b1d`) merged into `main` as **`05dcad1`**, no conflicts; tsc clean, verify 712 PASS, 0 FAIL, build clean on both. **Production deployment `bfe9c043`**
  (https://bfe9c043.mvit-world.pages.dev), serving `index-B8k6qGx8.js`. `main` is then merged into `preview` and deployed there. `workers/`, `functions/`, root `wrangler.jsonc`, `.github/workflows/`,
  `daily-autopilot.mjs` and `feat/avatar-2-locomotion` untouched; no VOTES key written, changed or deleted by us.
  - **Test links are off on the live site:** `?at=` and `?open=` are now read on Preview and local hosts only (`isPreviewHost`), as `?emote=`, `?newyear=1` and a bare `?xmas=1` already were. For
    pictures or films use a local copy or a Preview. A friend's `?parcel=<id>` and `?xmas=1&from=` work on every host. Older test parameters (`?autospawn`, `?seat=`, `?play=`, `?season=christmas`, `?sleigh=`) are as before.
  - **Read-only check on Production:** `/`, the bundle, `/api/daily`, `/api/config`, `/api/visits` 200; `/api/room` 101 with the page's Origin; `/api/votes` 31 cards, 804 votes, Main Block 172, none lost.
    In a headless page: the five test links do nothing, `?parcel=laps` opens at the reception, a made-up label is a smudged one, a wish link greets at the tree.
  - **Worst-case calls, Fast / Full:** outdoors 46 / 49 ordinary, 47 / 50 New Year, 50 / 53 Christmas alone or with New Year; the lobby 48 / 52.
  - **Next:** nothing to do for Dec 30, it changes over by itself. New Year's picks are plans only; the multiplayer roadmap stays paused.
- **2026-12-24: Three Santas, the Secret Santa Parcel, the Lift Carol and the Dec 29 to 30 changeover, on Preview first (shipped the same day, see above).** Branch `feat/christmas-fun` (off `main` `7822968`), commit
  **`9652af8`**, deployment **`5f3d465d`** (https://feat-xmas.mvit-world.pages.dev), serving `index-CMQx4NXY.js`. Not merged; `main`, `preview` and Production are as they were (`index-nShXSDbc.js`).
  Nothing touched in `workers/`, `functions/`, root `wrangler.jsonc`, `.github/workflows/`, `daily-autopilot.mjs`, the VOTES KV or `feat/avatar-2-locomotion`.
  - **When:** Dec 24 00:00 to Dec 29 23:59:59 IST, off by themselves (`xmasFunOn` in `src/seasons/christmas/fun.ts`; AGENTS.md has the row). `?xmas=1` shows them on other days on Preview and local hosts.
  - **Changeover:** `requestedSeason` no longer lets `?xmas=1` or `?sleigh=` bring Christmas back over New Year or Pongal: an old wish link shows `festive.friendLate` on that day's campus; an old
    `?parcel=` opens where the player stands. `?xmas=1` without `from=` is no longer a friend's wish, only the season's preview, and on the live site it turns nothing on out of season.
  - **Also fixed on the way:** a friend's link could be lost on a slow start (the move was sent before the player existed): `bringTo` sends it again until they land. The friend's banner on a phone on
    its side had its button over the words. The standoff's shout was off the top of a sideways phone.
  - **Test links:** `?xmas=1&emote=santa`, `?xmas=1&emote=point` (alone), `?xmas=1&parcel=laps`, `?xmas=1&at=3.3,-20.8,-0.86` (the desk, your own parcel), `?xmas=1&open=lift`,
    `?xmas=1&from=Agi&dept=CSE&newyear=1` (the changeover), `?newyear=1&parcel=attendance` (a late parcel).
  - **Worst-case calls, Fast / Full:** outdoors ordinary 46 / 49, New Year 47 / 50, Christmas alone or with New Year 50 / 53; the lobby in any season 48 / 52. The activities add none. Fast outdoors at
    Christmas still has no call to spare.
  - **Checked:** tsc clean, verify 710 PASS, 0 FAIL (22 new in `scripts/verify-xmasfun.checks.ts`), build clean, headless pictures at 844x390 and 390x844 looked at and deleted. Not tried on a real
    phone: shaking the phone itself, the share sheet, the sound of the bells.
  - **Next:** the user checks it on their phone; on their word merge into `main`, deploy Production, sync `preview`. It is for Dec 24 to 29, so it is worth little after that. On Preview a parcel's
    link stays on the Preview host; on the live site it points there. The multiplayer roadmap stays paused; New Year's picks (World Countdown, Tomorrow's MVIT Daily, Chai Cheers, Arrear Clearance) are plans only.
- **2026-12-24: the frame-rate pass SHIPPED to Production on the user's word (they checked `feat-perf` on their phone: good and smooth).** `feat/perf-mainblock-gazebo` (tip `f83121f`)
  merged into `main` as **`a2d11db`**, no conflicts; on `main` tsc clean, verify 688 PASS, 0 FAIL, build clean. **Production deployment `87def7cc`**
  (https://87def7cc.mvit-world.pages.dev), serving `index-nShXSDbc.js`. `main` is then merged into `preview` and deployed there. `workers/`, `functions/`, root `wrangler.jsonc`, `.github/workflows/`,
  `daily-autopilot.mjs` and `feat/avatar-2-locomotion` untouched; no VOTES key written, changed or deleted by us.
  - **New baseline, worst-case calls, everything counted:** outdoors Fast 46 ordinary / 47 New Year / 48 Pongal / 50 Christmas with New Year (of 50, NO call to spare), Full 49 / 50 / 52 / 53 (of 55);
    inside the lobby Fast 48 (of 50), Full 52 (of 55). Worst triangles: Fast 97,397, Full 114,751.
  - **Textures:** 27.1 MB Fast, 58.1 MB Full. **Shaders:** the surface shader is split into 5 cuts, so programs are 38 on Fast (was 35) and 40 on Full (was 36).
  - **Read-only check on Production:** `/` and its bundle 200; `/api/daily`, `/api/config`, `/api/visits` 200 with valid JSON; `/api/votes` 31 cards, 799 votes, Main Block 171, the same before and after;
    `/api/room` upgrades (101) with the page's Origin. It answers 403 without one, by design, so a bare Node `WebSocket` test fails.
  - **Next:** nothing open from this pass.
- **2026-12-24: phone frame rate at the Main Block and on the Gazebo road, on Preview first (shipped the same day, see above).** Branch `feat/perf-mainblock-gazebo` (off `main` `e5892c8`), commit **`2e9637d`**,
  deployment **`3dcaacbe`** (https://feat-perf.mvit-world.pages.dev). Nothing touched in `workers/`, `functions/`, `wrangler.jsonc`, `.github/workflows/` or `daily-autopilot.mjs`.
  - **Cause, Gazebo road:** not the car. The road fills the screen, and every road pixel ran one surface shader that also held the whole lobby interior and the porch glow.
  - **Cause, Main Block:** the same shader; the room shaded before the walls that hide it; a second, mirrored copy of the room for the floor; the outdoors drawn even when facing inwards;
    and a one-off freeze (290-430 ms with the CPU slowed 5x) when the vote card was first laid out on the doorstep.
  - **Fix:** the surface shader is cut five ways (`SurfaceUse` in `materials.ts`), the near-door cuts are lent only once compiled (`compileLater.ts`, `BootCompile.tsx`); Fast's lobby floor is one pass
    (a sheen worked out in `lobbyShade.ts`, no mirror), Full keeps its mirror; from inside, the outdoors is hidden when no glass is in view; the LOD band is 10 units (was 6);
    the vote card is laid out once, unseen, after arrival (`WarmCards.tsx`); anisotropy lower on touch.
  - **Measured, main against this branch, both open and alternated, 844x390 on an Intel HD 520 laptop, not a phone:** Fast porch 19:03 9.1 to 6.4 ms, porch 12:00 9.0 to 6.7, lobby 8.8 to 6.5,
    Gazebo road 9.0 to 7.6. Full 11.2 to 9.1, 10.4 to 8.8, 9.9 to 8.6, 13.3 to 11.0. Lobby calls in those views: Fast 32 to 16, Full 34 to 17. Cold start settles sooner: Fast 11.0 to 8.1 s, Full 12.8 to 9.3 s.
  - **Worst-case calls:** outdoors Fast 50 / Full 53 as before; inside the lobby Fast 48 (was 49), Full 52.
  - **Checked:** tsc clean, verify 688 PASS, 0 FAIL, build clean; the alias serves `index-nShXSDbc.js`, Production then `index-CrteICU1.js`.
- **2026-12-23: the Main Block SHIPPED to Production on the user's word (they checked `feat-mainblock` on their phone).** `feat/main-block-v2` (tip `82a7381`, pushed)
  merged into `main` as **`4915f3d`**, no conflicts; on `main` tsc clean, verify 684 PASS, 0 FAIL, build clean. **Production deployment `f525b70d`**
  (https://f525b70d.mvit-world.pages.dev), serving `index-CrteICU1.js`. `workers/campus-room`, root `wrangler.jsonc` and `functions/` unchanged; no VOTES key written, changed or deleted by us.
  - **Draw calls, worst case, everything counted: Fast outdoors is at 50 of its 50, NO call to spare** (Christmas with New Year switched on as well; an ordinary day 46, New Year 47,
    Pongal 48). Anything new outdoors on Fast has to join an existing mesh or replace a call. Full outdoors 53 (49 / 50 / 52) and inside the lobby 52 Full, 49 Fast, of 55.
  - **Checked before the merge:** `?survey=` is off on the live host (`isPreviewHost`; the same build opened under both addresses, every request answered locally: the gate as always on
    Production, the lobby on Preview). The vote retry stops after three (5, 20, 60 s), then the usual 5 minutes; a success resets it.
  - **Read-only checks on Production (no test votes):** `/` 200, its bundle byte for byte the build; the room socket opens in 259 ms; `/api/votes` 200 (KV, then HIT), 31 cards and 796 votes, none
    lost against a snapshot taken just before, Main Block 169; `/api/daily` 200 HIT, `/api/config` 200 (the season switches answer now, all `auto`; no notice), `/api/visits` 200 (701).
  - **Room Worker `mvit-campus-room`: NO redeploy needed before Dec 30.** The live version `86182bc1` was built from `7ebce8d` with New Year's acts 20 to 30 in it, and none of its 19
    source files has changed since.
  - **Characters:** the wrapped character is as it was; its material (and the avatars') only gained the lobby's lamp light (`lobbyLamps.ts`).
  - **Branches:**
    | Branch | State |
    | --- | --- |
    | `main` | Production |
    | `preview` | brought up to `main` right after this entry, Preview-only deploy |
    | `feat/main-block-v2`, `feat/pongal-and-emotes` | merged, pushed (Pongal is NOT waiting: it shipped in `7ebce8d`) |
    | `feat/avatar-2-locomotion` `c245240` | NOT merged, untouched, Preview `feat-avatar`; cut before the Main Block: merge `main` into it first (conflicts today in `heroRig.ts`, `verify-world.checks.tsx` and the two docs) |
    | `chore/mvit-beta-christmas-reels` `834cb5c` | NOT merged (promo reels) |
    | every other branch | merged, nothing in it that `main` lacks |
- **2026-12-23 (earlier): the Main Block's polish pass, same branch `feat/main-block-v2`, commit `ae25970`. PREVIEW ONLY, not merged:** deploy `6c34e0ce`
  (alias https://feat-mainblock.mvit-world.pages.dev). tsc clean, verify 684 PASS, 0 FAIL, build clean. `main`, `preview`, Production,
  `feat/avatar-2-locomotion`, `workers/`, `functions/api/votes.ts`, the VOTES KV and root `wrangler.jsonc` untouched.
  - **No "Coming soon" in the building:** A, B and C's corridors run on further and end in closed frosted-glass doors (cream panels, maroon rail, steel handles) under a small framed
    plate ("A Wing, G01 – G06, Rooms: Phase 2"). The lift's floors 1 to 4 wear a quiet "Phase 2"; the Concept of the Day and Bench Dodge stay as they were.
  - **The vote is the same one:** `main-block-interiors`, untouched (read only, before the deploy: 169 votes on Production). `MainBlockTease` now says the lobby is open and asks for the wings, at the
    porch and (new, `wing`) at each corridor's doors or on a tap on them; its line shows on a phone held sideways too, and no "0" shows before the server's count is in.
    **Preview has its own, empty vote store**, so no number shows there until somebody votes on Preview; Production's count appears once this is on `main`.
  - **Dimensions are free now:** the survey JSON is untouched and `mainBlockOverrides.ts` holds everything set by eye, each line with the survey's value beside it and the reason. Tuned
    against the 2017 photo: A's end face and turret, the maroon stack, the canopy, the disc, C's fold and arch, the roof rooms. Against the film: the lift wall, the slats, the columns,
    the benches, how far the corridors go, C's mouth. Collision, minimap, taps and light map follow by themselves.
  - **Also fixed:** a hanging sign fades while the camera passes through it (at C's doors its back filled the screen); a vote count lost while the campus loads (the page is too busy to read it
    within the request's 10 seconds) is asked for again after 5, 20 and 60 seconds (`RETRY_MS` in `voteSync.ts`), not in five minutes; the roof's string lights go round the moved piers.
  - **Budget:** outside 53 calls on Full, 50 on Fast (unchanged; Fast has no spare call), inside 52 / 49 (was 51 / 49). Worst view 114,751 / 102,855 (was 112,220 / 100,342) triangles.
  - **Next:** the user checks Preview on a phone; on their word, merge to `main`. Phase 2 is the wings behind those doors.
- **2026-12-23 (earlier): the Main Block's look-dev and realism pass, same branch `feat/main-block-v2`, commit `c995221`. PREVIEW ONLY, not merged:**
  deploy `d1787772` (alias https://feat-mainblock.mvit-world.pages.dev). tsc clean, verify 677 PASS, 0 FAIL, build clean. `main`, `preview`, Production,
  `feat/avatar-2-locomotion`, `workers/`, `functions/api/votes.ts`, the VOTES KV and root `wrangler.jsonc` untouched.
  - **Colours are by eye now**, from stills of the campus film (since deleted), no longer the JSON's hex codes: `INK` in `lobby.ts`, `PAINT` in `kit.ts`. The JSON still gives every dimension and room name.
  - **Lobby:** terrazzo with chips, joints and a real mirror image of the room in it; brown granite lift wall with steel frames, wood cabin and red floor indicator;
    painted plaster, skirtings, clad orange balconies with an open slot, deep slat screen, raised brass letters, bevelled granite desk and benches with a glow under the desk,
    tiled lift-hall ceiling, recessed downlights. Lit by daylight by day and by the ring and downlights in the evening (`lobbyShade.ts`, `lobbyLight.ts`; see `AGENTS.md`).
  - **The five bugs from the phone screenshots:** no painted ring any more (reflections live under the floor), waist stripes are one piece from corner to corner,
    the hanging signs are 0.37 m clear of B's window with larger, darker print, evening light, and the campus's leafy shrubs in the porch planters.
  - **Outside:** browner maroon, weathered plaster under the ledges, softer yellow, darker glass, granite steps, lobby light spilling over the porch after dark.
  - **Budget:** outside 53 calls on Full, 50 on Fast (unchanged; Fast has no spare call). Inside 51 / 49 (was 49 / 47). Worst view 112,220 / 100,342 triangles (was 109,500 / 96,874).
    About 4.7 MB more texture memory on Full, 1.6 MB on Fast. Graphics time on this laptop, per megapixel, before and after: lobby 10.7 and 13.1 ms, Fast 10.5 and 12.5, porch 12.2 and 15.6.
  - **To look with:** `npm run shots -- lobby-` now also takes noon and 19:03.
  - **Next:** the user checks Preview on a phone at noon and in the evening (frame rate there is not measured); on their word, merge to `main`.
- **2026-12-23 (earlier): the Main Block's lobby, PASS 2, same branch `feat/main-block-v2`, commit `e33d09e`. PREVIEW ONLY, not merged:** deploy `b98e736e`
  (alias https://feat-mainblock.mvit-world.pages.dev). tsc clean, verify 668 PASS, 0 FAIL, build clean. `main`, `preview`, Production,
  `feat/avatar-2-locomotion`, `workers/`, `functions/api/votes.ts`, the VOTES KV and root `wrangler.jsonc` untouched.
  - **What it is:** walk in through the open glass doors to the three-storey lobby (circuit-line terrazzo, dark granite ring under a ring of light,
    orange balconies, slats, benches, reception desk, white name wall), the mouths of the A, B and C corridors with their hanging signs, and the
    twin lifts. Plan in `lobbyPlan.ts`, geometry in `lobby.ts`, signs on one 2048 canvas (`lobbyAtlas.ts`, `lobbyPaint.ts`). See `AGENTS.md`.
  - **Directory board** (E, button or tap): every floor and room out of `main_block_rooms.json`; 12 rooms whose names nobody has read show their number alone.
    **Main Block Lift**: straight to the classroom (Concept of the Day, Bench Dodge; leaving brings you back to the lifts); floors 1 to 4 say "Coming soon" over their real rooms.
  - **Budget:** outside the worst frame is still 53 calls on Full and 50 on Fast: the lobby seen through the glass is a shell of 1,557 triangles inside the
    block's own call. Inside, 49 on Full and 47 on Fast (shadow redraw, season and 7 players counted): the room is one chunk of 4,302 triangles, and six far props are hidden while the camera
    is in there. The outdoor worst view is 109,500 triangles on Full, 96,874 on Fast.
  - **Light:** the walls by the lobby's own lamps in the shader (`SURF.INDOOR`), people by `lobbyLamps.ts`; still one hemisphere and one sun.
  - **Estimated, not measured** (`EST` in `lobbyPlan.ts`): where C's corridor leaves the lobby (`TODO: verify C corridor alignment`), the lifts' exact
    place, the service window, the lobby's far left corner, how deep the desk and benches are, the hanging signs' width. The corridors are closed after a few steps.
  - **To look with:** `?survey=lobby|lobbyLeft|lobbyRing|lobbyA|lobbyLifts|lobbyC|lobbyGlass`, `?open=directory|lift`, or `npm run shots -- lobby-`.
  - **Next:** the user checks Preview on a phone (frame rate there is not measured); photos of C's mouth and B's outer wall would settle the estimates; then, on
    the user's word, merge to `main`. After that: the corridors themselves.
- **2026-12-23 (earlier): the Main Block rebuilt from its survey, PASS 1 (exterior), branch `feat/main-block-v2` (cut from `main` `824bcb1`), commit
  `ddefcfb`. PREVIEW ONLY, not merged:** deploy `e0d11a79` (alias https://feat-mainblock.mvit-world.pages.dev). tsc clean, verify 651 PASS, 0 FAIL, build clean.
  `main`, `preview`, Production, `feat/avatar-2-locomotion`, `workers/`, `functions/api/votes.ts`, the VOTES KV and root `wrangler.jsonc` untouched.
  - **What it is:** `docs/main-block-spec/main_block_layout.json` (committed with its spec, plan and elevations) drives the new `src/core/world/build/mainBlock/`;
    the old `build/mainBlock.ts` is gone. One parent transform (`SITE` in `footprint.ts`: 0.71 units to the metre, turned 83 degrees, tower on `(0, -18.2)`),
    so the Buddha circle, gate, plaza and planter stayed where they were. `layout.ts` takes its old names (`ROTUNDA_SPEC`, `MAIN_BLOCK_OUTLINE`...) from it.
  - **Counted off the drawn triangles by verify** (new section "The measured main block"): C has 8 yellow pilasters and 5 window rows, A's end face 3,
    the tower 7 levels, slot windows only on Y2/Y4/Y6 and one on A, the curve 95.0 m, the stack leaning 1.90 to 2.90 m, 48 solar rows all at bearing 100.
    Laid over the 2017 photo from its own camera, the tower, C, the stack and the arch fall on it; A's end face and turret are up to about 1.5% of the
    picture's width off, because they follow the JSON's numbers.
  - **Budget:** worst frame 53 calls on Full, 50 on Fast (was 52 / 49): one new call, `main-block-parts`. Windows, glass and solar panels are merged into
    the block's chunk (no call of their own); ledges, beams, slats, posts, rails and brackets are the 600 instances. Worst view 107,713 triangles on Full and
    95,087 on Fast (was 96,060 / 83,885). The block itself: 18,500 near, 11,900 mid, about 1,200 far.
  - **Walkable:** three porch steps, the open glass doors (1 unit in: the lobby behind is still drawn, not built), the canopy zone, the doorway under the stack.
  - **Moved to fit the new walls:** the class-door spot (now on the porch's top step), Kutty's wing-wall hiding place, the Open Labs tease, the planters, the
    compound wall's ends, festoon and banner anchors, New Year's ring, Pongal's thoranam line.
  - **By eye, not measured:** the directions of B's and C's turret openings, pier depth, the slot windows' size. B's walls and the backs of A and C are plain
    placeholders (`TODO: verify B facade`): photos from the car park would settle them.
  - **To look with:** `?survey=match2017|plan|courtyard|tower|porch|stack|aEnd|rear` on Preview, or `npm run shots -- block-`.
  - **Then:** PASS 2, above.
- **2026-12-23 (earlier): Pongal 2027 and the quick reactions with the three Spider-Men SHIPPED to Production on the user's word (they checked
  `feat-pongal` on their phone), and the room Worker redeployed.** `feat/pongal-and-emotes` (tip `875e3ae`, pushed) merged into `main` as
  **`7ebce8d`**, no conflicts; tsc clean, verify 640 PASS, 0 FAIL and build clean on the branch and again on `main`. **Production deployment
  `0b40bd57`** (https://0b40bd57.mvit-world.pages.dev), serving `index-BkA5GOFt.js`. Root `wrangler.jsonc`, `functions/` and the Worker's own files
  unchanged; no VOTES key written, changed or deleted by us.
  - **Room Worker `mvit-campus-room` redeployed from `main`: version `86182bc1-7483-4f1d-bfa7-fe9044ef7e3a`** (was `baa7e293-31e5-4f73-af88-9f260cf40cd9`, from `785df2c`;
    restarted the room once). New Year's lanterns, crackers and cheers (acts 20 to 30)
    now reach the other players: with two sockets on the Preview lane (`pv`, the same Worker) acts 20 and 30 arrive, which the old version dropped;
    the reaction bits arrive as sent.
  - **`?pongal=1` and `?emote=spiderman` are off on the live site:** the same build opened headless under both addresses with every request answered
    locally: nothing at `mvit-world.pages.dev`, both work at `preview.mvit-world.pages.dev`. Pongal comes by its date: Jan 14 00:00 IST.
  - **Read-only checks on Production (no test votes):** `/` 200, its bundle byte for byte the build; the room socket opens in 454 ms on the new
    version, ping/pong 58 ms (no `hi`); `/api/daily` 200 MISS then HIT, 403 for another site; `/api/votes` 200 HIT, 31 cards and 758 votes, none lost
    against a snapshot taken just before the deploy; `/api/config` 200 (`seasons` and `notice` null); `/api/visits` 200 (643).
  - **`preview` synced:** it had nothing `main` lacked, so it moved up to `main` (`14cd02f`); tsc clean, verify 640 PASS, 0 FAIL, build clean, pushed;
    Preview-only deploy `312ac4a9` (alias https://preview.mvit-world.pages.dev, the same `index-BkA5GOFt.js`; both preview flags work there).
  - **To do (user):** `campus_seasons` and `campus_notices` answer null in `/api/config` until `supabase/003_daily_autopilot.sql` has been run; without
    it the seasons still run by their dates, only the switches do nothing. The morning robot also still needs its two GitHub secrets (entry below).
  - **Not tested:** two real people pointing at each other on two phones.
  - **Branches:** `main` = Production; `feat/pongal-and-emotes` merged and pushed; `chore/mvit-beta-christmas-reels` `834cb5c` still NOT merged.
- **2026-12-23 (earlier): Pongal 2027 and the quick reactions with the three Spider-Men, branch `feat/pongal-and-emotes` (cut from `main` `047b257`),
  commit `d0761c7`. Preview first** (shipped in the entry above). Preview deploy `012c1f9d` (alias
  https://feat-pongal.mvit-world.pages.dev; `?pongal=1` for Pongal today, `?emote=spiderman` for the standoff on one phone, `&friends=1` for two
  people, `?emote=laugh` and the like for one pose over and over). tsc clean, verify 640 PASS, 0 FAIL, build clean. `votes.ts`, the VOTES KV,
  root `wrangler.jsonc` and `workers/` untouched.
  - **Draw calls (dearest shadow frame with 7 other players): Pongal 51 on Full, 47 on Fast** (limit 55); ordinary day 48 / 45, New Year 49 / 46,
    Christmas 52 / 49. Pongal is 3 calls at most (decor, its shadow, the pot's steam); reactions and the standoff add none.
  - **Pongal** runs by itself Jan 14 00:00 to Jan 17 23:59 IST, after New Year. Big kolam, clay pot that boils over when you shout (coins once a
    day, a fortune each time), sugarcane, plantains, clay lamps, a painted bull, thoranam on the gate and the red tower, golden mornings, a greeting
    for each of the four days. **To hold it on or off: `campus_seasons.pongal` in Supabase** (auto / on / off, through `/api/config`, next to
    `campus_notices`; `/api/daily` only carries the paper). The dates were 12 to 18 January before; 14 to 17 is what the user asked for.
  - **Reaction bar** (👉 chip or B): Point, Wave, Laugh, Hype, PT Sir!, 1v1?; the six old phrases are behind its 💬 tab. Two or three who Point
    within 5 m of each other are turned into the meme's triangle, with the shout and Snap Postcard (Story and wide).
  - **The room Worker needs no redeploy for the reactions:** they travel inside the place a player already sends. Checked on the wire with two sockets on the
    Preview lane (`pv`): the reaction bits arrive as sent.
  - **New Year's acts 20 to 30** were dropped by the room Worker deployed then (built from `785df2c`); fixed by the redeploy above.
  - **Bug fixed on the way:** bubbles over other players' heads always came out in the General voice; now in the reader's.
  - **Not tested:** a real phone, and two real people pointing at each other (the standoff was played with made-up friends and by verify).
- **2026-12-22 (earlier): the daily autopilot, New Year on its own dates and the five phone fixes SHIPPED to Production on the user's word (they
  checked `feat-autopilot` on their phone).** `feat/daily-autopilot` (tip `434c071`, pushed) merged into `main` as **`01f60ee`**, no conflicts; on
  `main` tsc clean, verify 609 PASS, 0 FAIL, build clean. **Production deployment `858976d4`** (https://858976d4.mvit-world.pages.dev), serving
  `index-sWjMqb7a.js`. Root `wrangler.jsonc`, `workers/campus-room`, `functions/api/votes.ts` untouched; no VOTES key written, changed or deleted
  by us.
  - **Read-only checks on Production (no test votes):** `/` 200, its bundle byte for byte the build; `/api/daily` 200 MISS then HIT (the bank's
    edition No. 12 and concept), 403 for another site; `/api/votes` 200 HIT, 31 cards and 755 votes, none lost against a snapshot taken just before
    the deploy; `/api/config` 200 (`seasons` and `notice` null until the SQL is run); `/api/visits` 200 (636); the room socket opens in 89 ms, ping/pong
    51 ms (no `hi`).
  - **`?newyear=1` is off on the live site:** the same build opened headless under both addresses with every request answered locally: nothing of
    New Year at `mvit-world.pages.dev`, the countdown chip at `preview.mvit-world.pages.dev`. New Year comes by its date: Dec 30 00:00 IST.
  - **To do (user): the morning robot is on `main` now and starts at about 05:47 IST each day. Until `supabase/003_daily_autopilot.sql` has been run
    and the GitHub Actions secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are there, each run fails on purpose and GitHub may mail about it.** The
    site is not affected: it shows the bank's pages. Then: Actions, "Run workflow" once, and look at `/api/daily`.
  - **`preview` synced:** it had nothing `main` lacked, so it moved up to `main` (`a59252e`); tsc clean, verify 609 PASS, 0 FAIL, build clean, pushed;
    Preview-only deploy `9501aafa` (alias https://preview.mvit-world.pages.dev, the same `index-sWjMqb7a.js`; `?newyear=1` works there).
  - **Pongal** (January): built since, see the entry above.
  - **Branches:** `main` = Production; `feat/daily-autopilot` merged and pushed; `chore/mvit-beta-christmas-reels` `834cb5c` still NOT merged; the
    others as in the beta-launch entry below.
- **2026-12-22 (earlier): five fixes from the user's phone on `feat/daily-autopilot`, commit `98ae7ee`** (shipped in the entry above).
  Preview deploy `0bf50057` (alias https://feat-autopilot.mvit-world.pages.dev). tsc clean, verify 609 PASS, 0 FAIL, build clean. Draw calls on
  Full 48 on an ordinary day, 49 at New Year, 52 at Christmas (the flags were one call); Fast 45 / 46 / 49.
  - **Toasts never lie on an open window.** `ui/toastSpot.ts` (pure, played by verify on eight screens) puts the column beside the window, else
    under or over it, 10 px clear, words whole and wrapped. A window over the whole screen: the toast waits until it closes.
  - **The MVIT Daily is four pages, all today's:** campus lead, three tech bytes, the concept, the back page (notices, events, campus in numbers,
    a tip, the poll). The stories of 11 December, their categories, share card and `editions.json` are gone; `backPage.json` keeps the polls and
    one real event (Hackcelerate, off the page after Jan 29). Dashes = pages, all gold once the briefing (3 pages) is done.
  - **"More below"** has its own strip under the words and goes at the end or when all fits.
  - **NEW EDITION flags deleted** (the board says NEW). Behind the title screen no name tag, bubble or sign of the world shows.
  - **Classroom TV:** the words are as large as the screen has room for and spread to the bottom edge, on the wall and on the card. CIVIL is gone:
    the six departments are the landing screen's, held by verify. Nobody checked whether MVIT offers Civil.
  - **Cron `17 0 * * *`** (about 05:47 IST).
- **2026-12-22 (earlier): the daily autopilot and New Year on its own dates, branch `feat/daily-autopilot` (cut from `main`, New Year 2027 merged in from
  `preview` as `7e1899f`), commit `ecc0fa6`** (shipped in the entry at the top). Preview deploy
  `fb1b7a86` (alias https://feat-autopilot.mvit-world.pages.dev, `?newyear=1` for the party). tsc clean, verify 608 PASS, 0 FAIL, build clean.
  How it all works, and how to post from a phone: **[DAILY_AUTOPILOT.md](DAILY_AUTOPILOT.md)**.
  - **To switch it on (user):** run `supabase/003_daily_autopilot.sql`; add the GitHub Actions secrets `SUPABASE_URL` and
    `SUPABASE_SERVICE_ROLE_KEY`; approve the merge to `main` (GitHub runs a schedule only from the default branch) and a Production deploy.
    **For New Year to reach players this must be on Production before Dec 30 00:00 IST**: Production today still ends Christmas on Jan 1 and has no
    New Year.
  - **Daily:** `/api/daily` (today's rows from Supabase, 15 min edge copy) over a bank of 64 concepts, 32 + 17 editions and 60 tips that ships with
    the app, so nothing is ever blank. Shown on a new headline board over each newspaper stand (same meshes and sheet), as the first three cards
    of The MVIT Daily, on the classroom wall (new TODAY pill), on one slip of the campus board. NEW dots until read on the device. The tree's
    fortunes turn by the date too. `editions.json`'s long reads stay for 14 days after their date, then leave the paper by themselves.
  - **Robot:** `scripts/daily-autopilot.mjs` + `.github/workflows/daily-mvit-update.yml`, 06:00 IST; manual rows are never touched. A live
    `--dry-run` fetched real headlines (2 Hacker News, 1 DEV) and planned both days.
  - **`/api/config`** also carries `seasons` (campus_seasons: auto / on / off) and `notice` (the newest announcement); an outage changes nothing.
  - **Seasons:** Christmas now ends Dec 29 23:59 IST; New Year is a season of its own, Dec 30 00:00 to Jan 2 23:59 IST, every year; the `soon` sign is
    gone; `?newyear=1` works on Preview and local hosts only. **Pongal has its dates and its switch but no decor yet.**
  - **Bug fixed on the way:** the glowing 2027 stood on the middle of the tower's roof, where the halo's edge hid it from everyone on the ground. It
    now stands on the halo's front, larger; verify holds the line of sight.
  - **Instagram's browser:** a small dismissible line on the title screen; the postcard says "Long-press to save for Story" and is a `data:` picture
    there. `?inapp=1` shows both on Preview.
  - **Draw calls (Full, dearest shadow frame with 7 remote heroes):** Christmas 53, New Year 50, an ordinary day 49; Fast 50 / 47 / 46.
  - **Not tested:** a real phone, the real Instagram browser, the SQL and the robot against the live Supabase (the SQL ran three times over on a local
    Postgres), the workflow on GitHub.
- **2026-12-22 (earlier): Beta launch polish SHIPPED to Production on the user's word.** `feat/beta-launch-polish` (tip `e18c455`, pushed)
  merged into `main` as **`84fca5d`**; tsc / verify 571 / build clean on the branch and again on `main`. **Production deployment `e77368c4`**
  (https://e77368c4.mvit-world.pages.dev), serving `index-BQ4aorUS.js`. Root `wrangler.jsonc` and `workers/campus-room` untouched; no voter key
  in VOTES KV was written, changed or deleted by us.
  - **Draw calls 59 -> 53 of 60** (`e18c455`; dearest frame on Full: shadow redraw with 7 remote heroes near; Fast 50). The five printed-sign
    meshes are one (`signs`, `createSignMaterial`; every sheet keeps its own reach) and the light chunks props, APJ Space and the north and south
    neighbours are one (`JOINED_CHUNKS`). Verify now fails above 55. Every sign was looked at headless (`npm run shots -- signs-`). The rings were
    already one call and PT Sir's red mark is HTML (none).
  - **Votes:** `functions/api/votes.ts` needed no change: the voter key is written first and a refused summary write only leaves the vote `owed`. New
    verify check: 20 voters at once at four data centres while KV answers 429 for, then refuses, the summary key (none lost, none counted twice,
    no new listing).
  - **Read-only checks on Production (no test votes):** `/` and its bundle 200; the room socket opens in ~100 ms, ping/pong ~60 ms (no `hi`);
    `/api/votes` 200, 31 cards and 753 votes, none lost against a snapshot taken just before the deploy; `/api/config` 200, `/api/visits` 200
    (623) with our Origin (403 without, as designed). **The summary key seeded cleanly:** the edge copy
    from the old code answered (`HIT`) until its 5 minutes were up, then one `MISS` at 19:20 (the one listing, which wrote `summary:v1`), `HIT`,
    and at 19:25 `KV` (one `get()` of the summary): the same 31 cards and 753 votes each time.
  - **`preview` synced:** `main` merged as `7b798cb` (three small conflicts, both sides kept; New Year CSS, sparklers, DO room, Bench Dodge, update
    check, postcard, rings and PT Sir's cue all in). **With New Year on: 53 of 60 draw calls** on Full, 50 on Fast. tsc / verify 585 / build clean,
    pushed; Preview-only deploy `6f48265d` (alias https://preview.mvit-world.pages.dev, `index-AF1iYChB.js`).
  - **Supabase:** `supabase/002_nextgen.sql` **now answers**: `/api/board/top?game=dodge` returns real rows with names for `all` and `today`
    (it was `{"rows":null}` / PGRST202 earlier today), so the Bench Dodge scoreboard shows. If it ever reads null again: run the whole of 002 in
    the SQL Editor (idempotent), read any error, then `notify pgrst, 'reload schema';`. `snitch_record` in it is still called by nothing.
  - **`tmp_osm/` deleted** (never tracked by git).
  - **Branches:**
    | Branch | Where it stands |
    |---|---|
    | `main` | Production, `84fca5d` + this handoff |
    | `preview` | New Year 2027, synced with `main` as `7b798cb`, deploy `6f48265d`; never on Production until the user approves New Year |
    | `feat/beta-launch-polish` `e18c455` | merged, pushed |
    | `chore/mvit-beta-christmas-reels` `834cb5c` | pushed, **NOT merged** (2 commits: `?reel=santa`, `?reel=xmas`, the Colab T4 notebook in `scripts/reels/`; not run on a real Colab yet). Its own `docs/HANDOFF.md` has the details; expect a conflict there if it is ever merged |
    | `fix/pwa-update-check`, `feat/dodge-duel-board`, `feat/campus-room`, `feat/duel-invites` | merged, pushed |
    | `feat/ground-league`, `feat/trailer`, `feat/ux-polish`, `fix/votes-kv-list`, `fix/fullscreen-presence`, `hotfix/chat-send-lock` | merged, local only; safe to delete when the user says so |
  - **Not tested:** sharing the postcard from a real iPhone and Android (Instagram Stories, WhatsApp Status, inside Instagram's own browser).
- **2026-12-22 (earlier): Beta launch polish for the Instagram Reel traffic, branch `feat/beta-launch-polish` (from `main` `5b64370`), commit
  `f940f91`** (shipped in the entry above).
  Preview deploy **`a39c9c6c`** (https://a39c9c6c.mvit-world.pages.dev, alias https://feat-launch.mvit-world.pages.dev, `index-BQW36S7r.js`). tsc clean, verify ALL CHECKS PASSED (568: 13 new in `scripts/verify-launch.checks.ts`, one old vote check replaced), build exit 0.
  Worst view 48 draw calls, 52 on a shadow frame, 59 with 7 remote heroes in it at that point (the rings are the one new call).
  - **Campus postcard:** the camera button opens Postcard first (C or the switch: Selfie). One press takes a 9:16 Story and a 16:9 landscape
    through their own lens; brand, place, optional name and address printed inside Instagram's safe zone, no border. Phones share the PNG file
    alone (Instagram and WhatsApp take it), everything else downloads. A new spot in the courtyard ("postcard", pink ring) opens it lined up on
    the Buddha and the tower. A campus student standing in the lens's way is not drawn while the camera is out.
  - **What can be played now:** `playables.ts` is the one list behind the ground rings, the minimap and map dots, the map's Play now rows and the
    first visit's nudge (nearest live player within 26 units, else the nearest thing to play).
  - **PT Sir:** he had no vision cone, so `ptSight.ts` adds one **for the cue only** (his running is unchanged): red mark pointing at him, grey
    behind a corner, "Out of sight!" / "That was close!", two new sounds that keep to the mute button.
  - **Landing and first buttons:** one clear Enter Campus banner, no brackets or bars, full finger-high rows, brighter menu, toasts below the HUD
    rows on phones, tidier Tanglish.
  - **Votes (code only):** `functions/api/votes.ts` reads one summary key (`summary:v1`) with `get()`; `list()` runs once, to seed it. Voter keys are
    written exactly as before and nothing is ever deleted. (Preview has no `VOTES` binding, so it only works on Production.)
  - **Next (user):** try the postcard on a real iPhone and Android (share sheet to Instagram Stories and WhatsApp Status, and inside Instagram's own
    browser, where a long press on the picture saves it).
- **2026-12-22 (earlier): PWA update check shipped to Production on the user's word; Pondy Ride scrapped.**
  - **Pondy Ride dropped:** the local branch `feat/pondy-open-road` (never pushed) was deleted at the user's request. Its Preview alias
    https://feat-pondy.mvit-world.pages.dev (deploy `58546d29`) still exists on Cloudflare; the raw Overpass cache `tmp_osm/` was
    deleted later the same day.
  - **`fix/pwa-update-check`** gained `5db099b`: `?update=1` (the pill for pictures) answers on Preview and local hosts only, never on
    mvit-world.pages.dev (`updateDemoAllowed` in `core/pwa/updateCheck.ts`, 1 new verify check). tsc / verify 556 / build clean; pushed.
  - **Merged into `main` as `1fe3518`** (no conflicts; tsc / verify 556 / build clean), pushed. **Production deployment `f7355aef`**
    (https://f7355aef.mvit-world.pages.dev), serving `index-Cr990nFC.js`. Root `wrangler.jsonc`, `votes.ts`, `workers/campus-room` and VOTES KV
    untouched.
  - **Read-only checks on Production:** `/` 200 with its entry bundle 200; the room socket with our Origin opens in 339 ms, ping/pong 71 ms (no
    `hi`); `/api/votes` 200 MISS then HIT, 31 cards and 704 votes, none lost since a snapshot just before the deploy (697 then); `/api/config`
    200 `{"chat":{"enabled":true}}` and `/api/visits` 200 (537) with our Origin (403 without, as designed).
  - **`preview` synced:** `main` merged as `5b65419` (no conflicts; New Year 2027 CSS, sparklers, DO room, Bench Dodge and the update check all
    in), tsc / verify 570 / build clean, pushed; Preview-only deploy `fb7edc1c` (alias https://preview.mvit-world.pages.dev, `index-BSoAd4Q8.js`).
- **2026-12-22 (later): PWA update check, branch `fix/pwa-update-check` (from `main` `4d7196b`), commit `873a14e`. NOT pushed, NOT merged;
  Production (`index-CLb7vF_a.js`), `preview` (`index-yUvv2ZhB.js`), `workers/campus-room`, `votes.ts` and KV untouched.** Preview deploy
  **`b50259c1`** (https://b50259c1.mvit-world.pages.dev, alias https://fix-pwa.mvit-world.pages.dev, `index-DkoH4sXe.js`). tsc clean, verify
  ALL CHECKS PASSED (555: 4 new in `scripts/verify-update.checks.ts`), build exit 0. No service worker.
  - **`core/pwa/updateCheck.ts`:** on `visibilitychange` / `pageshow` (at most once every 2 min) and every 10 min while in view, `fetch('/',
    { cache: 'no-store' })` and compare its `/assets/index-*.js` with the running one (off in `vite dev`); offline, errors and odd pages are
    silent.
  - **What happens:** on the title screen (before Enter Campus, no scene, not typing) one reload, with the build written to sessionStorage
    (`mvit-update-reload`) first, so an old cached copy can never loop: it falls back to the pill. Anywhere else (campus, a game, a duel, a
    window, the chat) never a reload, only the pill.
  - **`ui/UpdatePill.tsx`:** "Update available · Tap to reload" with ×. It sits under `--strip-clear` at the first spot that covers no button
    or HUD block (top centre, left, right, the middle, the foot), re-placed when something mounts and every 1.5 s. Strings in both voices.
    `?update=1` shows it for pictures.
  - **Headless Edge checks (temp script, deleted):** 0 overlaps in 144 samples (campus 844x390 and 390x844, both duel roles, the bench, the
    League lobby). Title flow: one reload, then the pill (guard set). Campus flow: no reload, pill.
  - **Next (user):** test on the installed app (open fix-pwa, deploy something newer to fix-pwa, switch back to the app); approve the merge
    to `main` separately. (Supabase `002_nextgen.sql` took effect later the same day, see the top entry.)
- **2026-12-22: Last Bench Dodge 1v1 + global scorecard shipped on the user's approval** (after their two-phone `?net=peer` test).
  - Branch `feat/dodge-duel-board` (tip `785df2c`, pushed) adds a last guard: the bot duel `?play=class&duel=` is off on mvit-world.pages.dev
    (verify also checks no duel file sends a score or pays coins; the solo HUD, the only score sender, never mounts in a duel; the classroom
    pays no coins). tsc / verify 551 / build clean on the branch.
  - **Room Worker `mvit-campus-room` redeployed, version `baa7e293-31e5-4f73-af88-9f260cf40cd9`** (restarted the room once). Checked on the
    feat-dodge Preview's `pv` room with two headless sockets: cards keep `dodge: 1`, a `g: 'dodge'` invite is relayed, so 🎯 is on without `?net=peer`.
  - **Merged into `main` as `1ec2a7d`** (no conflicts; tsc / verify 551 / build clean), pushed. **Production deployment
    `7637819b-d468-4d5c-a9d4-dd704cf5745a`** (https://7637819b.mvit-world.pages.dev), serving `index-CLb7vF_a.js`. Root `wrangler.jsonc`,
    `votes.ts`, `visits.ts` unchanged.
  - **Read-only checks on Production:** room socket with our Origin opens in ~150 ms, ping/pong 53 ms (no `hi`); `/api/votes` 200 MISS then
    HIT; `/api/config` 200; `/api/visits` GET 200 (504); `/api/board/top?game=dodge` 200 for `all` and `today`, but **`{"rows":null}`**:
    Supabase answers PGRST202, only the old `board_top(p_day, p_game, p_limit)` exists, so **`supabase/002_nextgen.sql` has not taken effect**.
    The game hides the board until it does. Fix (user): run the whole of 002 in the SQL Editor, read any error, then `notify pgrst, 'reload schema';`.
  - **`preview` synced:** `main` merged as `8c388d1` (HANDOFF the only conflict, both kept; New Year CSS, sparklers, DO room and Bench Dodge all
    in), tsc / verify 565 / build clean, pushed; Preview-only deploy `1b25df25` (alias https://preview.mvit-world.pages.dev, `index-yUvv2ZhB.js`).
  - **PWA audit (read-only, nothing changed):** there is no service worker and no `_headers`; the manifest only makes it installable. Every
    file, `index.html` included, is served `max-age=0, must-revalidate`, so a fresh launch always gets the new bundle. An installed app goes
    stale because the phone resumes the old page from memory instead of reloading it. Suggested fix (not built): on `visibilitychange` to
    visible and every ~10 min, fetch `/` with `cache: 'no-store'`, compare its `index-*.js` with the running one, and show an "Update available
    — Tap to reload" pill (or reload by itself when not in a game or duel). No service worker needed.
- **2026-12-22 (later): Bench Dodge 1v1 fixes from the user's phone test, branch `feat/dodge-duel-board`, commit `336a077`. NOT pushed, NOT
  merged; Production (still `index-BFq41iXo.js`), `preview`, `workers/campus-room`, root `wrangler.jsonc`, `votes.ts` and VOTES KV untouched.**
  Preview deploy **`955119ce`** (https://955119ce.mvit-world.pages.dev, alias https://feat-dodge.mvit-world.pages.dev, `index-D3Ij17YQ.js`).
  tsc clean, verify ALL CHECKS PASSED (551: 4 new in `duelViewChecks`), build exit 0. The local branch `feat/main-block-interior` (never pushed)
  was deleted at the user's request; its Preview alias feat-interior still exists.
  - **Thrower's view** (`framing.ts` `throwerShot`, `THROW_EYE`/`THROW_SAFE`; `classThrower` store; `ClassroomWorld` cuts on a role change):
    from the front over the lecturer's shoulder facing the back bench; swaps automatically in Half 2. Lanes: `THROWER_SCREEN` maps the kit's
    screen Left/Middle/Right (and A W D) to the dodger's right/centre/left, so a throw lands on the side of the thrower's screen it was aimed at.
    The dodger's duel shot frames below the top HUD (`DUEL_BENCH_SAFE`).
  - **Hits and the knockout on both screens:** each hit flinches the dodger (`HIT`, `flinchAt` in `DodgeLayer.tsx`), a red/white burst, a
    callout ("Hit!" / "Hit! +2"), a red edge flash for the dodger. The third hit sets `outAt` (sent in the snapshot, `v` now 11 numbers) and the
    solo knockout fall plays on both (the knockout camera for both, `DUEL_SLOW`), held `DUEL_DODGE.outHold` 1.4 s before the swap or result; no
    throws meanwhile.
  - **Top HUD:** one `.dduel-top` column under `--strip-clear`: the bar, one role line with 3 lives, the callout. The half-start banner is gone.
    Headless Edge at 844x390, 800x360, 932x430: zero box overlaps, the block ends at 109 px (138 with a callout).
  - **Headless pictures:** `?play=class&duel=throw|dodge` runs a local bot duel (`duelLoopback.ts`, no network); the temp shot script and
    screenshots were deleted.
  - **Still pending:** the `mvit-campus-room` Worker is NOT redeployed (invites on the default room show "Needs updated app"; test the duel with
    `?net=peer` on both phones). Next: the user tests on two phones; then says whether to redeploy the Worker and whether to merge to `main`.
- **2026-12-22: Last Bench Dodge 1v1 (Throw vs Dodge) + global scorecard. Branch `feat/dodge-duel-board` (cut from `main` `92f7028`), commit
  `94dcdb2`. NOT pushed, NOT merged; Production, `preview` (New Year 2027), root `wrangler.jsonc`, `votes.ts` and VOTES KV untouched.**
  Preview deploy **`c1e15dd6`** (https://c1e15dd6.mvit-world.pages.dev, alias https://feat-dodge.mvit-world.pages.dev, `index-Gsk4k94e.js`).
  tsc clean, verify ALL CHECKS PASSED (547: 8 new in `scripts/verify-dodge.checks.ts`, the Duel row check now expects three buttons), build exit 0.
  Draw calls unchanged: the duel draws with the classroom's own meshes (4 room calls + lecturer, fx, hero); Full outdoor worst view 47 (58 with
  7 heroes on a shadow frame), 50 in the room within 60.
  - **The duel** (`duelDodge.ts`, `dodgeDuelNet.ts`, `DuelDodgeHud.tsx`): intro 3 s, Half 1 the inviter throws and the other dodges, a 4 s swap,
    Half 2 reversed, 30 s each, 3 lives a half. Thrower: kind (Lob / Chalk / Duster), lane (Left / Middle / Right), power from a sweeping meter;
    one wind-up at a time, landings >= 0.55 s apart, none past the bell; an idle thrower gets automatic throws worth nothing to them. Score:
    dodge 1, hit 2, survived 5; ties to hits, then close dodges, else Draw; 0 coins. Phone to phone over the duel link (no room quota), numbers
    only, host authoritative (a remote dodger judged 0.22 s late with the pose held at the landing). Leave / Esc / pagehide send the bye: "<Name>
    left the duel", back after 6 s, never a bot; the result card goes back after 12 s.
  - **Invites:** `g: 'dodge'` in the duel wire, offered only to cards with `dodge: 1` (today's Production app: ✏️ ⚡ on, 🎯 "Needs updated app").
    Entry from the live card (three buttons in one row) and from the classroom door's *Challenge a live player* (head row, scrolling body with
    two columns on a phone on its side, slim foot).
  - **The `mvit-campus-room` Worker is NOT redeployed.** Its deployed build strips `dodge: 1` from cards and drops `g: 'dodge'`, so on the room
    (the default) 🎯 shows "Needs updated app"; test with `?net=peer` on both phones. Redeploying the Worker with this code is additive (verify
    relays a dodge invite through RoomCore and keeps the flag in its roster) but restarts the room once: every live player reconnects. Waiting
    for the user's go-ahead: `npx wrangler deploy -c workers/campus-room/wrangler.jsonc`.
  - **Global board:** `GET /api/board/top?game=dodge&scope=today|all` (edge 30 s, `x-board-cache`), `POST /api/board/submit` (our pages only,
    `checkRun` plausibility, word-list names with "Explorer", Production-only writes, 40 runs a device and 300 an IP hash a day). On the solo
    scorecard: Global #1, Top 10 with Today / All-Time, "New Global #1!"; Personal Best stays local and offline. Checks on the deploy: top 200
    `{"rows":null}` (MISS) for both scopes, 403 for another site; a Preview submit `{"ok":true,"saved":false,"preview":true}`, 900 in 20 s
    `implausible`, bare POST 403.
  - **Next (user):** paste `supabase/002_nextgen.sql` into the Supabase SQL Editor (idempotent; adds `name`, `tries`, `board_rate`, the new
    `board_submit` / `board_top`) so the board shows; test the duel on two phones at https://feat-dodge.mvit-world.pages.dev/?net=peer; say
    whether to redeploy the room Worker; approve a merge to `main` separately.
- **2026-12-21: `main` (`92f7028`: campus room + votes edge cache) merged into `preview` as `8292898`, pushed `origin/preview`; Preview-only
  deploy `907ffe19`** (https://907ffe19.mvit-world.pages.dev, alias https://preview.mvit-world.pages.dev, `index-BiofvFqM.js`). Conflicts: `crowd.ts`
  (the new person keeps `sparkler: false` plus the glide fields and the room cap; `BITS = 16777215` on both sides, so sparklers pass the room),
  verify (New Year and room sections both kept), HANDOFF (both kept). tsc clean, verify ALL CHECKS PASSED (553), build exit 0. Headless check:
  Enter Campus loads, "DO Room" (pv lane). Production not touched by this step.
- **2026-12-21: Campus room shipped to Production on the user's approval** (after their phone + laptop test of feat-room: movement, duel
  invites, 20 s sleep/wake; the user bound `CAMPUS_ROOM` on Production). `main` (7e10bf8) merged into `feat/campus-room` (a8aa3c4), the room made
  the default on the live site too (`roomWanted`; `?net=peer` / `?chan=` keep PeerJS; fall back on unbound, 5 s, refused, 65k/70k budget, full,
  two drops), `feat/campus-room` pushed, merged into `main` as **`9eb51c0`** (tsc clean, verify ALL CHECKS PASSED (539), build exit 0 on both),
  pushed `origin/main`. **Production deployment `0516cb35-a1e5-4a49-b6e7-ee6f4a14d687`** (https://0516cb35.mvit-world.pages.dev), serving `index-BFq41iXo.js`.
  Root `wrangler.jsonc`, `votes.ts`, `visits.ts` unchanged by the merge.
  - **Checks after the deploy (read-only):** `/api/room` GET `{"room":true}`; `wss://mvit-world.pages.dev/api/room` with our Origin opened in 624 ms,
    ping 53 ms (no `hi` sent: never shown as a player); no Origin and another Origin refused. `/api/votes` `x-votes-cache` HIT, HIT; 31 cards,
    668 votes before and after, none missing, `kept: true`. `/api/config` `{"chat":{"enabled":true}}`; `/api/visits` 200 `{"visits":488}`, bare 403;
    `/api/presence` 200 `{"total":null}` (no PeerJS hub reporting: everyone is in the room now).
  - **Rollout note:** phones still on the old bundle stay on the PeerJS channels until they reload, so for a while the two groups do not see
    each other. Watch mvit-campus-room Metrics (live lane budget 65k refuse / 70k close per UTC day).
- **2026-12-21: Votes KV `list()` fix shipped to Production on the user's approval.** `fix/votes-kv-list` merged into `main` as **`0f54cb6`**
  (on `main`: tsc clean, verify ALL CHECKS PASSED (509), build exit 0), pushed `origin/main`. **Production deployment
  `8af7d099-0957-4ab7-95e6-665d47e18388`** (https://8af7d099.mvit-world.pages.dev); https://mvit-world.pages.dev serves `index-DEJjMLlR.js`.
  - **Checks after the deploy (read-only, no test votes):** `/api/votes` twice: `x-votes-cache` MISS then HIT (MAA); 31 cards, 663 votes before
    the deploy and 666 after (3 live votes in between), none of the 663 missing, `kept: true`. `/api/config` `{"chat":{"enabled":true}}`;
    `/api/visits` 200 `{"visits":486}` from our page, a bare request 403.
  - **Watch:** Workers KV, VOTES, Metrics: Lists should fall from ~900/day to at most 288 per data centre per day.
  - **Untouched:** `feat/campus-room` (room work, Preview `feat-room`), `preview` (New Year 2027).
- **2026-12-21: Votes KV `list()` fix, branch `fix/votes-kv-list` (cut from `main` `275b661`), commit `73f6a55`. NOT pushed, NOT merged,
  Production untouched (`index-DMQ5TlxA.js`).** Preview `b1aa1953` (alias https://fix-votes.mvit-world.pages.dev). tsc clean, verify ALL
  CHECKS PASSED (509: 1 new), build exit 0. (The campus room work is on `feat/campus-room`, see its own HANDOFF.)
  - **Why lists ran ~900/day:** every open page GETs `/api/votes` every 60 s (and on each tab return); the server's 120 s list throttle lived
    in one isolate's memory, so each fresh isolate listed at once.
  - **Fix:** `functions/api/votes.ts`: GET serves the listed summary from `caches.default` for 5 min from its listing (per data centre and
    host); POST writes the voter key exactly as before (same key, '' value, `{ cards }` metadata), then adds the vote to the cached copy,
    never lists, never stretches its expiry; a vote KV refuses is left out so the device resends it. `x-votes-cache` HIT / MISS / MEM.
    `src/core/data/voteSync.ts`: every 5 min, a tab return only past 2.5 min, a vote at once.
  - **Preview tests:** Preview has **no `VOTES` binding** (`kept: false`, MEM: Preview never lists KV), so the cache path cannot run there.
    A temporary probe (never committed, deployed then removed) showed `caches.default` works on `*.pages.dev`: MISS, then HIT, HIT.
  - **Next (user):** approve merge to `main` + Production deploy; after it, `curl -sD- https://mvit-world.pages.dev/api/votes` twice:
    MISS then HIT; KV Lists should drop to a few hundred a day at most (288 per data centre per day, only while pages are open).
- **2026-12-21: Room default on Preview, dashboard "errors" explained, KV list audit. Branch `feat/campus-room`, commit `2543b8c`. NOT pushed,
  NOT merged.** Room Worker redeployed (version `c15ac43e-7bfd-4ccb-a335-bc41182f5e0f`); Pages Preview `1a9b8e9f` (alias feat-room,
  `index-0w13_wwF.js`). Production untouched (`index-DMQ5TlxA.js`); `votes.ts` and KV untouched. tsc clean, verify ALL CHECKS PASSED
  (538), build exit 0.
  - **The 51 "Errors" on CampusRoom:** `wrangler tail` while one socket closed cleanly and one process was killed: the clean one's upgrade
    request ends `ok`, the killed one's `canceled` (counted in Errors). 51 = the first, interrupted bot run's 50 (killed mid-run) + one
    phone tab; the 5-minute run's 50 clean closes added none. No exception in the room's code. Hardened anyway: `guardSockets` and
    `closeReply` in roomCore.ts (the Worker uses both; no close answer for a dead line), bots close on Ctrl+C; verify: 50 of 51 sockets
    die at once on a runtime that throws, 0 escape (49 would without the guard). Phones already close on `pagehide` / `freeze`; an OS kill
    or lost signal will always show as `canceled`.
  - **Room default on Preview:** `roomWanted`: Preview deploys use the room with no flag; `?net=peer` or `?chan=` keeps PeerJS; local
    needs `?net=do`; never `mvit-world.pages.dev`. Headless check on the deploy: `?net=1` "DO Room · 138 ms", `?net=peer` "PeerJS · ch1".
  - **KV `list()` audit (read-only, nothing changed):** `functions/api/votes.ts` lists all `voter:` keys whenever its 120 s throttle has run
    out, but the throttle (`listedAt`) lives in one isolate's memory: every fresh isolate (cold start, another data centre) lists at once,
    and every GET and POST can trigger it. Every open page GETs `/api/votes` on opening, every 60 s while visible, on each return to the tab
    and after a vote (`src/core/data/voteSync.ts`), so one open tab keeps an isolate listing about every 2 min (~30/hour). Proposed (for
    approval, its own commit): GET served from the Cache API for 5 min per data centre (fallback: today's path if the cache is unavailable on
    pages.dev), POST never lists (adds to the book and refreshes the cached copy), client polls every 3-5 min. Zero data loss: votes are
    still written per voter key on POST; only how fresh others' counts look changes.
  - **Next:** user approval for the votes change; Production room only after the Production `CAMPUS_ROOM` binding and merge approval.
- **2026-12-21: Blank screen on Enter Campus fixed, branch `feat/campus-room`, commit `2148cfd`. NOT pushed, NOT merged. Preview deploy
  `d00dd3da`** (https://d00dd3da.mvit-world.pages.dev, alias https://feat-room.mvit-world.pages.dev, `index-c0H0-yYW.js`). Production
  untouched (`index-DMQ5TlxA.js`). `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS PASSED (537: 3 new), `npm run build` exit 0.
  - **Cause (from this branch, Sprint 2):** `OnlinePill` called `useStore(campusVia)` after `if (n === null) return null`. Off campus the
    pill renders nothing; on Enter Campus it appears and calls one hook more, React throws #310 and, with no top-level boundary, unmounts the
    whole page. Every page of the branch, not only `?net=do`, and nothing to do with 50 players. Reproduced headless (Edge via
    playwright-core, phone size, tapping Enter Campus) on the old deploy; the fixed one loads campus on the room ("DO Room · 230 ms").
  - **Audit:** a scan of every component in `src` found no other hook after an early return; the 50-player paths are capped (CampusNPCs
    `MAX_CROWD` slots, bikes `BIKE_MAX`, 7 heroes).
  - **Added:** verify counts hooks (React stub `hookCount`) for the pill off campus and on (room with 49 others, PeerJS fall back), and
    scans `src` for hooks after early returns. Preview-only crash box (AGENTS.md row `crashBox.ts`): window errors, unhandled rejections
    and the top-level `CrashBoundary`, red box with message + 2 stack lines + Reload/Close; never on `mvit-world.pages.dev`. With
    `?net=1` / `?net=do` an upright phone shows the read-out as a bottom-centre badge (the strip had no room at 360 px).
  - **User confirmed on their phone:** campus loads, "DO Room" badge at the bottom.
  - **Preview 50-bot run (5 min, real Cloudflare room):** 50/50 joined and stayed open, closed by the room: none. In 61.6 msg/s (3.5
    pings), out 263 msg/s; per player 41 B/s up, 905 B/s down; a move reaches the others in 177 ms median, 247 ms 95th (208,334 rows,
    laptop to Cloudflare and back). ~11,100 req/hour = ~6 h/day of 50 players at the live 65k limit (this run ~1,000 of pv's 8k). Duel
    relay OK. (The earlier 49/50 was the join count taken 20 ms after the last open; now counted after the 2 s settle.)
  - **Next:** the user reviews mvit-campus-room Metrics (requests, duration, errors) and the phone feel; Production only on approval
    (bind `CAMPUS_ROOM` on Production, merge, then `?net=do` still opt-in until approved as default).
- **2026-12-21: Campus room on Pages Preview, branch `feat/campus-room`, commit `63a784d`. NOT pushed, NOT merged.** The user bound
  `CAMPUS_ROOM` (Preview) in the dashboard and ran `005_presence.sql`. `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS PASSED
  (534), `npm run build` exit 0, then **Preview deploy `3b1ebf69`** (https://3b1ebf69.mvit-world.pages.dev, alias
  https://feat-room.mvit-world.pages.dev). Production, `main`, `preview`, root `wrangler.jsonc`, `votes.ts`, KV untouched.
  - **Changes:** `scripts/room-bots.mjs --url https://feat-room.mvit-world.pages.dev` (Preview mode: our Origin, the game's probe first,
    bots round the spawn, 300 s default, at most 600 s / 55 bots, progress every 30 s, live host refused; walkers now face the way they
    walk). `?net=do&net=1` works in either order (`getAll('net')`); `?net=do` alone already shows the read-out.
  - **Smoke after the deploy:** Preview `GET /api/room` `{"room":true}`, another site's Origin 403; `wss://feat-room…/api/room` opened
    in 637 ms, got `all` (0 others), ping 54 ms from this laptop; no Origin: refused. `/api/presence` GET 200 `{"total":null}` (no hub
    yet); Supabase `presence_total('pv')` answers 200 `{total 0}` (005 installed). **Production `/api/room` answers 200 text/html (the
    SPA page), not 503:** Production's build (`main` 275b661) has no `/api/room` function at all, so nothing reaches the room;
    bundle still `index-DMQ5TlxA.js`.
  - **Next:** the user's phone on https://feat-room.mvit-world.pages.dev/?net=do, then (on their "go") `node scripts/room-bots.mjs --url
    https://feat-room.mvit-world.pages.dev` for 5 min; watch mvit-campus-room Metrics. Production only after approval.
- **2026-12-21: Campus room Sprint 2, branch `feat/campus-room`. Commit `e798b7f`. NOT pushed, NOT merged. Deployed: ONLY the room
  Worker `mvit-campus-room`** (version `ae8080d5-1eef-4078-8089-0cded859de1f`, no route, no workers.dev: reachable only through a
  binding). No Pages deploy (Preview or Production), root `wrangler.jsonc`, `votes.ts`, `VOTES` KV, `/api/visits`, Demo Chat and
  `preview` untouched. `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS PASSED (534: 8 new), `npm run build` exit 0.
  - **Client (AGENTS.md row `roomClient.ts`):** only with `?net=do`, never on `mvit-world.pages.dev`. One shared crowd for both
    campuses; `createNetSwitch` uses the room while it runs and hands over to PeerJS (8 s hold) on: probe unbound, no open in 5 s, 503 /
    closed before open, 4029 budget, 4030 full, or a second drop. Room now relays duel invites, waves, acts, notes, chits (match stays P2P).
    Up to 59 others (`MAX_CROWD`); still 7 heroes + one instanced body: Full outdoor 58 calls with 50 in the room. Glide interpolation
    (`GLIDE`): steady at 150 ms, 250 ms and 1 s rounded updates. `?net=1`: "DO Room · N ms" / "PeerJS · chN" and the fallback reason.
  - **Local bot re-run after the relay changes** (50 bots, 30 s): in 61.5 msg/s, out 257 msg/s, 44 B/s up / 952 B/s down per player,
    118 ms median / 182 ms 95th, ~11,000 req/hour (~6 h/day at 65k), duel relay OK, empty room no timer, rebuild INTACT.
  - **Waiting on the user (Cloudflare dashboard):** Workers & Pages → mvit-world → Settings → Bindings → **Preview** → Add → Durable Object
    namespace: variable `CAMPUS_ROOM`, Worker `mvit-campus-room`, class `CampusRoom`; Save. Also run `supabase/005_presence.sql` in the
    Supabase SQL Editor (for the PeerJS total).
  - **Next (only on the user's word):** `npx wrangler pages deploy dist --branch=feat-room`, check `/api/room` GET `{"room":true}` and a
    101 upgrade on Preview, then the short Preview 50-bot test (room-bots needs a Preview-host mode first: it refuses non-local hosts today)
    and a two-phone `?net=do` walk (it shows the read-out too); watch mvit-campus-room Metrics for a day before Production.
- **2026-12-21: Campus room Sprint 1 + true online count, branch `feat/campus-room` (cut from `main` `275b661`; no New Year work). Commit
  `9a62fd4`. NOT pushed, NOT merged, NOTHING deployed** (no Pages deploy, no Worker deploy, no Supabase SQL run, root `wrangler.jsonc`,
  `votes.ts`, `VOTES` KV, `/api/visits` and Demo Chat untouched). `npx tsc --noEmit` clean (now also checks `workers/`), `npm run verify`
  ALL CHECKS PASSED (526: 18 new), `npm run build` exit 0 (the room's code is not in the game's bundle).
  - **Room (AGENTS.md row `src/core/room/`):** `workers/campus-room/` (own wrangler.jsonc, SQLite DO `CampusRoom`, Hibernation API, no route,
    no workers.dev), rules in `src/core/room/roomCore.ts`, `functions/api/room.ts` (503 `{ room: null }` until bound). The game does not use
    it yet (Sprint 2: `?net=do` client with PeerJS fallback).
  - **Measured locally** (`wrangler dev` + `node scripts/room-bots.mjs`, 50 bots for 120 s: 15 moving at 4/s, 35 standing with a ping every 10 s):
    in 61.3 msg/s (3.5 pings), out 255 msg/s; per player 44 B/s up, 939 B/s down; a move reaches the others in 135 ms median, 243 ms 95th
    (no network); 5.2 flushes/s; 23 SQLite writes in 120 s. **About 11,000 requests/hour** (10,400 if pings are not billed) = **about 6 hours
    a day** of 50 players at the live room's 65k limit. Duel relay OK (addressee alone, 4 fields). Empty and one-player rooms: no timer pending.
    A standing player's place survived `/__test/forget` (the room rebuilt from its sockets, as after hibernation), and the socket still got
    messages. Real hibernation and request billing can only be seen on Cloudflare (Sprint 2: Preview dashboard).
  - **Online count audit:** the pill already counted the whole channel (`others + 1`, up to 16; `MOST_TAGS = 6` and `HERO_REMOTES = 7` only
    limit name tags and heroes). The real "stuck at 6" cause: a phone whose path to the hub takes longer than `CONNECT_MS` (10 s, slow TURN)
    goes to the next channel and its knock back is as slow, so the channels stay split and each pill counted only its own.
  - **Fix:** `/api/presence` + `supabase/005_presence.sql` (AGENTS.md row `presenceTotal.ts`): hubs report every 45 s, the summed total goes
    to guests over PeerJS (`tot`), pill = `max(channel, total)`, hint / `?net=1` "10 in this view · 18 total". Until 005 is run, nothing
    changes on screen (`{ total: null }`).
  - **To turn the total on (needs the user):** run `supabase/005_presence.sql` in the Supabase SQL Editor (idempotent), then a Preview deploy;
    Preview hubs write only the `pv` lane.
  - **Sprint 2 binding steps (user, Cloudflare dashboard, Preview first):** 1) deploy the room Worker once: `npx wrangler deploy -c
    workers/campus-room/wrangler.jsonc` (only on approval); 2) Workers & Pages, mvit-world, Settings, Bindings, **Preview** environment, Add,
    Durable Object namespace: variable name `CAMPUS_ROOM`, Worker `mvit-campus-room`, class `CampusRoom`; save; 3) redeploy Preview; 4) check
    `wss://<preview>/api/room` answers 101 (and Production still 503); 5) watch Workers & Pages, mvit-campus-room, Metrics (requests,
    duration) for a day before Production.
  - **Next:** Sprint 2: client adapter behind `?net=do` (room first, PeerJS on 503 / close 4029 / no answer in 5 s), Preview two-phone test.
- **2026-12-21: `main` (`275b661`) merged into `preview`** as **`7eb7a5a`**. Conflicts: `crowd.ts` (kept both: `SPARKLER` bit 22 and the duels'
  `IN_MATCH` bit 23, `BITS = 16777215`, `sparkler` and `inMatch` on every person), `App.tsx` imports (New Year and duels), verify's two
  BITS checks (2**24, plus `SPARKLER` 2**22 and `IN_MATCH` 2**23), AGENTS.md's sleigh row and this file. `npx tsc --noEmit` clean,
  `npm run verify` ALL CHECKS PASSED (522), clean `npm run build` exit 0 (`.ny-card-lanterns` intact). Pushed `origin/preview`.
  Preview deployment **`ce6bc219`** (https://ce6bc219.mvit-world.pages.dev, https://preview.mvit-world.pages.dev, `index-B4fzgnd2.js`);
  Production untouched (`index-DMQ5TlxA.js`). Preview players meet on the `-pv-` lane (amber dot), not Production's campus.
  - **Next:** the user tests New Year 2027 on Preview (and runs `004_lanterns.sql`), then approves merging `preview` into `main` before Dec 30.
- **2026-12-21: Shipped `feat/duel-invites` to Production on the user's approval** (after their two-device test of `c6d8682a`).
  - **1v1 League leave fix (`ba03679`):** in a duel, when the guest left, the host's `gone()` pushed a `netDrop` and MatchScene handed the
    guest's athlete to a bot; when the host left, the guest took the match over locally (`ownSetup`) against bots. Nothing was sent on
    leaving, so the other end waited for WebRTC to notice. Now `afterLeave` (squad.ts, pure) pushes no drop and no takeover in a duel and
    records `left` (name, time); the match stands still (`dt` 0), MatchHUD shows "<Name> left the duel" with "Back to campus (n)", and App
    leaves after `DUEL_LEFT_MS` (6 s). A `{ t: 'bye' }` (DUEL_LEAVE) goes out before the links close (`squadClose`, `leaveRoom`, `pagehide`;
    `teardown` lingers 250 ms); either end takes it as a leave. A duel host losing the broker mid-match ends the same way. Regular rooms
    keep the bot hand-over. `applyDrops` moved to `league/drops.ts`; verify plays host-leave and guest-leave (zero bots, 6 s back).
  - **Merge:** `feat/duel-invites` pushed to `origin`, merged into `main` as **`25a191e`** (no conflicts). On `main`: `npx tsc --noEmit`
    clean, `npm run verify` ALL CHECKS PASSED (508), `npm run build` exit 0. Pushed `origin/main`.
  - **Production deployment `7b572e4f-977c-48d4-b1d2-76f0c1a64bd0`** (https://7b572e4f.mvit-world.pages.dev); https://mvit-world.pages.dev
    serves `index-DMQ5TlxA.js`. The bare host resolves to lane '' (the live `mvit-campus-v2-hub-N`, green dot); `-pv-` only on
    `*.mvit-world.pages.dev` subdomains and local copies.
  - **Checks after the deploy:** `/api/config` `{"chat":{"enabled":true}}`; `CHAT_PREVIEW_ON` is not among Production's secrets, and nothing
    under `functions/` or `wrangler.jsonc` changed in the merge. `/api/votes` 31 cards, 569 votes before and after, none missing
    (`votes.ts` untouched). `/api/visits` 200 `{"visits":390}` from our page, a bare request 403; no test POST sent.
  - **Rollout note:** Production phones still on the old bundle act as older hubs until they reload; cards behind one say "Hub on older app".
- **2026-12-21: Fix and popup UX pass on `feat/duel-invites`, NOT merged, Production untouched.** Commit **`30472dc`**. Preview deploy
  **`c6d8682a`** (https://c6d8682a.mvit-world.pages.dev, alias https://feat-duels.mvit-world.pages.dev, `index-DPMHTDiu.js`);
  Production still `index-C9CGwZcH.js`. `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS PASSED (507: 4 new), `npm run build` exit 0
  before the deploy. No 3D change (draw calls as before). `votes.ts`, KV and `preview` untouched.
  - **Why the duel buttons were missing on the user's phone:** (1) the card only drew them for `duel: 1` cards; (2) Preview and Production
    shared the hub ids `mvit-campus-v2-hub-N`, and a Production hub (older build) rebuilds every card in its roster with the fields it knows
    (`readCard` on `main` has no `duel`), so even two Preview phones lost the flag behind it, and it has no `'duel'` relay case, so invites
    were dropped too. The other players (`fayas · IT`, `Explorer · CSE`) were most likely on Production anyway.
  - **Fix:** Preview deploys and local copies use their own lane `mvit-campus-v2-pv-hub-N` (`campusLane`, amber online dot);
    `?chan=live` joins the live campus, `?chan=<name>` a private lane. The hub's roster says `duel: 1`, so a card tells an older hub
    (`'hub'`) from an older app (`'old'`). The Duel row is always on another player's card, off with a short reason in both voices.
  - **Pen Fight:** "Challenge a live player" in Choose a match (closes the window, then invites from the campus). On a phone on its side: one
    header row (title, General | Local, coins, ✕), two columns, Start on a pinned footer (`Sheet` `compact` / `pinFooter`).
  - **Live card:** `rgb(20 24 30 / 0.97)` (no blur: the no-backdrop-filter rule), the place title and chips hidden while it, a student's card
    or the chat is open (`body.sheet-<id>`), 👋 Wave labelled, compact rows so the Duel row, Message and Mute fit at 360 px tall.
  - **Your progress:** head (title, ✕) / scrolling body / slim footer; two columns on a phone on its side (progress and Daily Tasks left;
    Conduct, ID and Wardrobe right). It uses the full height: the HUD and its strip are off while it is open. **Squad Lobby:** Start moved
    out of the scroll into its own footer (it was sticky over the rows). Settings was fine (one scroll, no footer).
  - **Not tried on devices.** Test with two phones on https://feat-duels.mvit-world.pages.dev (both on the same link, or both with
    `?chan=duel1` for a private lane). Production players are not visible there by design.
  - **Before merging to `main`:** the lane rule keeps `mvit-world.pages.dev` on the old hub ids, so Production is unaffected; until every
    Production client has updated, cards behind an older hub say "Hub on older app".
- **2026-12-21: Sprint 2 on branch `feat/duel-invites` (cut from `main` `62bd48c`; no New Year work), NOT merged, Production untouched.**
  Commit **`8128e68`**. Preview deploy **`2606ee09`** (https://2606ee09.mvit-world.pages.dev, alias https://feat-duels.mvit-world.pages.dev,
  `index-COUnYbXm.js`). `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS PASSED (503), `npm run build` exit 0 before the deploy;
  draw calls unchanged (Full worst 47, 58 with 7 remote heroes on a shadow frame). `functions/api/votes.ts` and KV untouched.
  - **Duels** (AGENTS.md row `src/core/duel/`): ✏️ Pen Fight / ⚡ 1v1 League on a live player's card (`duel: 1` cards only), off while
    either is in a match (`IN_MATCH` pose bit 8388608, `BITS` now 2**24-1), muted, busy, an invite is out, or the 18 s per-player
    cooldown runs. `{ t: 'duel' }` relayed by the hub to the addressee alone, 5 checked fields (`readDuel`), no names or text; the
    sender's name is the hub's roster card. 15 s answer; decline / busy (auto) / timeout / cancel / gone / in a match / hub hand-over
    (same card, new id) all handled in `duel.ts` `tick()`. `DuelBar` at `top: var(--strip-clear)` (in the invariants scan).
  - **Pen Fight online:** `mode: 'online'`, both deal from `duelSeed(room)`, flicks over a direct link `mvit-duel-<room>` (`duelLink.ts`,
    numbers only, `penWire.ts`), the host's settle snapshot is taken by the guest so the two never drift; booked as `duo` (no coins).
    Result card: only *Back to campus*, by itself after 12 s; the other leaving shows "<Name> left the duel" and goes back after 6 s.
  - **1v1 League:** `hostDuel`/`joinDuel` (squad.ts: showdown room on the 10-char duel code, bots off, auto-start once both are in, the
    guest knocks for 20 s); `DuelWait` replaces the lobby; never started in 25 s → back to campus with a note. End card: only Back, 12 s.
  - **Hub load:** `tickFor` 110 ms up to 6 guests → 200 ms at 15; phones defer a re-election to a laptop known on the channel
    (`desk: 1` on its card, `PHONE_LAG_MS` 1.6-2.4 s scaled by the same back-off; 40/40 runs); phone-only channels re-elect as before.
  - **Not tried on devices** (no browser in these sessions): the two-phone flow (invite, accept, both into Pen Fight / 1v1 League, back) is
    covered by verify on fake brokers only. Please test on two devices: https://feat-duels.mvit-world.pages.dev
  - **Merge note for `preview`:** crowd.ts `BITS` conflicts with the New Year `SPARKLER` (bit 22): keep both, `BITS = 16777215`.
  - **Next (on approval):** merge `feat/duel-invites` into `main` and deploy Production; then merge `main` into `preview`.
- **2026-12-21: `main` merged into `preview`** (merge **`6045026`**; conflicts in `crowd.ts` (kept `sparkler` and `heldUntil`), `index.css`
  and HANDOFF). The CSS resolution first dropped the closing brace of `.ny-card-lanterns` (fixed in the next commit); `npm run verify` does not
  parse CSS, only `npm run build` caught it, so **always build before a deploy and stop on its exit code**. A first Preview deploy
  (`fd3eef27`) went out with the stale `main` dist by mistake and was replaced at once. `npx tsc --noEmit` clean, verify 510 passed.
- **2026-12-21 (New Year 2027 sprint, on `preview` only, NOT merged, Production untouched).** Commit **`ee6d8a0`**, Preview deployment
  **`cad7dd21`** (https://cad7dd21.mvit-world.pages.dev, https://preview.mvit-world.pages.dev). `npx tsc --noEmit` clean; `npm run verify`
  **ALL CHECKS PASSED, 501** (487 before). Draw calls: Full **47/60**, its worst shadow-redraw frame **51 + 7 remote heroes = 58** (the
  parked sleigh and Full's New Year pools counted, the lights culled against the whole sky); Fast **43/60**, **47 + 7 = 54**; Fast's
  triangles 82,431 vs Full's 94,614 (87%). `functions/api/votes.ts` and the `VOTES` KV untouched; `dist/` scanned: no new host.
  - **Built from `NEW_YEAR_PLAN.md` with the Section 9 choices locked:** retire Jan 1 23:59 IST with Christmas; mini-shows every 15 min (on
    the eve 18:00-23:30, 23:45 skipped; on Jan 1 at night only, 18:00-05:59), lanterns and crackers by day too; the day's first lantern pays
    10 Canteen Coins (`FESTIVE_PAY.lantern`, no KV); the sleigh stays parked as decor.
  - **What it is:** see AGENTS.md's New Year row. Every effect is an instance of the Christmas `fairy-lights` mesh (no new call): wish
    lanterns, show shells and rockets, chakkar, flower pot, sparkler, the 2027 bulbs on the Red Tower's roof, the 60-bulb ring on its halo.
    🎆 **Celebrate** is the action slot's last choice inside four open rings (APJ Space, the courtyard's brick ring, the gate apron, the
    globe's plaza); it opens a bar like the reaction bar. Acts 20-30 and a sparkler pose bit travel as numbers.
  - **Improvements on the plan:** (1) the **sky look**: from eye level the show was out of frame (verify measured 0% of a show's bursts in
    the level follow view at every spot), so a standing follow camera near the core eases up while a show plays, in the countdown and after
    one's own lantern (26-34% of all bursts in frame per direction, 0 lantern misses); a drag wins, walking levels it, none with reduced
    motion. (2) Shells burst over five sites across the core, not only the tower, so every spot has some of the sky. (3) The server's
    `Date` (a HEAD of our own manifest) fixes a phone clock that is off. (4) `/api/lanterns` also refuses to count outside the party by the
    server's clock and once per caller in 8 s.
  - **Test URLs (Preview):** https://preview.mvit-world.pages.dev/?newyear=1 (the party any day),
    `?newyear=1&nycountdown=1&time=23:59` (ring, 10-to-1, HAPPY NEW YEAR, grand show within 30 s), `?newyear=1&nyshow=15&time=21:00`
    (a mini-show from second 15, again every minute; `&nyfreeze=1` holds it), `?newyear=soon` (the sign toast), `?newyear=0` off.
  - **Lantern counter:** `supabase/004_lanterns.sql` is **ready, not run** (the user pastes it). Until then Preview answers
    `{"lanterns":null}` (checked live: our origin 200 null, a foreign origin 403) and the 🏮 pill stays hidden. Preview never counts.
  - **Not seen in a browser** (no-visible-browser rule; the sprint ran tsc and verify only): the shader's New Year branch was reviewed by
    hand (GLSL ES 1.0-safe: uniform arrays indexed in the vertex stage only) and verify checks its uniforms, braces and sizes, but a phone
    test of `?newyear=1&nyshow=15&time=21:00` is the first real look. If the fairy lights vanish there, the shader failed to compile.
  - **Docs:** AGENTS.md (New Year row, the fairy-lights rule), NEXT_GEN_ROADMAP.md (team notes: cricket as a 3D scene switch, the Auditorium as
    a spectator live show, the order after New Year), SUPABASE_PLAN.md (the counter is built).
  - **Next:** the user tests Preview on a phone (and runs 004), then approves the merge to `main` and the Production deploy before Dec 30;
    then Daily Missions on finished activities.
- **2026-12-21: Shipped the chat hotfix and Sprint 1 to Production on the user's approval** (after their check of `fix-presence` `337ae1ee`).
  Merges into `main`, in order: **`6c69f49`** (`hotfix/chat-send-lock`), then **`9b977b3`** (`fix/fullscreen-presence`; only HANDOFF conflicted).
  `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS PASSED (496) on `main`. Pushed `origin/main`. Production deployment
  **`754a40cf-9543-4262-8017-423bdcac3a32`** (https://754a40cf.mvit-world.pages.dev); https://mvit-world.pages.dev serves `index-C9CGwZcH.js`.
  - **`CHAT_PREVIEW_ON` not on Production:** with the row still off after the deploy, Production `/api/config` answered `{"chat":{"enabled":false}}`.
  - **Votes untouched:** `/api/votes` 457 before, 458 after (one real new vote), 31 cards, no earlier vote missing; `votes.ts` unchanged.
  - **`/api/visits`:** `200 {"visits":278}` from our page (277 before: one real visit); a bare request still 403. No test POST sent.
  - **Demo Chat back on:** `app_config` `chat` PATCHed to `enabled: true` (cap 5, gap_s 3, max_len 60, per_ip_day 40 kept); `/api/config`
    answers `{"chat":{"enabled":true}}` (after its 60 s memo).
  - **Next:** merge `main` into `preview` (New Year 2027) and redeploy Preview only.
- **2026-12-21: Sprint 1 on branch `fix/fullscreen-presence` (cut from `main` `5db16c0`; no New Year work, no chat hotfix), NOT merged,
  Production untouched.** Commit **`e297451`**. Preview deploy **`dd0c60cc`** (https://dd0c60cc.mvit-world.pages.dev, alias
  https://fix-presence.mvit-world.pages.dev). `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS PASSED (492); draw calls unchanged
  (Full worst 47, Fast 43).
  - **Fullscreen:** the "turn your phone" helper (`.screen-help`, z 70) sat over the top status strip on an upright phone and took every
    later tap on ⛶ and ⚙; it now sits 3rem lower. The handler itself was already synchronous. Also: a rejected `{ navigationUI }` request
    is retried plainly, exit falls back to WebKit's, and the icon resyncs from the document on resize, focus and visibility too.
  - **Presence:** every reconnect called `crowd.clear()` and every connection gets new ids, so all remote players vanished together and
    respawned. Now `drop(true)` holds the crowd for `GRACE_MS` (8 s, crowd.ts `hold`/`expire`), the next roster adopts each by their card
    onto the new id; `leave`/`sleep` still clear. Lost-hub reconnects use `relink()` (jitter + back-off up to 1.6^4); `CONNECT_MS` 10 s.
    React effects never restart PeerJS (`joinCampus` re-runs only re-send the card).
  - **🟢 X online:** `ui/OnlinePill.tsx` in the status strip (`onlineCount`: others + 1, hidden off-channel).
  - **Polish + docs lock (`6afcc61`, deploy `337ae1ee`, same alias, verify 495):** strip hairlines instead of arrows; touch: gear only,
    no key hints, quick buttons as an icon cluster beside the minimap; tighter short-landscape sizes; ⛶ arrows outward/inward;
    `--strip-clear` for the help, toasts and every tap-outside backdrop; AGENTS.md **Fullscreen & Top-Strip Invariants** + verify guard;
    a newcomer finding all 4 channels full waits 30-60 s per lap. Capacity: 16 a channel (hub + `MAX_LIVE` 15), 4 channels;
    7 remote heroes drawn (58 calls on Full's shadow frame), the rest on the shared instanced body (0 calls).
  - **Merge order:** `hotfix/chat-send-lock` first (a re-keyed peer would close an open chat sheet; with the hotfix it closes cleanly).
  - **Next (on approval):** merge both branches into `main`, deploy Production; later merge `main` into `preview`.
- **2026-12-21: chat Send soft-lock hotfix, on branch `hotfix/chat-send-lock` (cut from `main` `5db16c0`; no New Year work in it), NOT
  merged, Production untouched.** Commit **`b3e40d6`**. Preview deploy **`1f5cc746`** (https://1f5cc746.mvit-world.pages.dev,
  alias https://hotfix-chat.mvit-world.pages.dev, wrangler `--branch=hotfix-chat`). `npx tsc --noEmit` clean, `npm run verify` ALL CHECKS
  PASSED (488).
  - **Bug (Production):** after Send the chat card vanished and the thumb stick and Jump stayed hidden. **Cause:** Sheet Focus was held
    by App from `chatWith` alone, while ChatSheet returned `null` for a gone or `away` peer without telling App and never re-drew on
    crowd changes, so the next re-render (the send's store updates) blanked the card with the focus still on. The send also called
    `input.focus()` after the await, outside a tap and without `preventScroll`, which re-raises a phone's keyboard and can pan the page
    under the fixed HUD. Not reproduced on a device (no browser in these sessions); the real-React render of a 200 OK send does not throw.
  - **Fix:** ChatSheet and LiveCard own their Sheet Focus (`useSheetFocus` while really shown); ChatSheet closes on a gone peer;
    OverlayBoundary `sheet=` clears the focus and the page scroll before `onError`; no refocus on touch, `preventScroll` otherwise;
    `resetPageScroll()` on blur and close. New verify check plays a mocked 200 OK send end to end.
  - **Chat paused:** the `app_config` `chat` row was already `enabled:false` (other fields intact: cap 5, gap_s 3, max_len 60,
    per_ip_day 40) when this started, so no PATCH was sent. Production `/api/config` answers `{"chat":{"enabled":false}}`; the Preview shows
    chat (`CHAT_PREVIEW_ON`) but a Send follows the row, so it is refused as "off" while paused.
  - **Next (on approval):** merge `hotfix/chat-send-lock` into `main`, deploy Production, then set the row back to `enabled:true`. Then
    merge `main` into `preview` so the New Year branch carries the fix (expect conflicts in App.tsx and the verify checks).
- **2026-12-21: Shipped to Production on the user's approval** (after their phone test of Preview `ea80708f`; they ran
  `supabase/003_visits.sql` first). `preview` pushed to `origin/preview`, merged into `main` with the merge commit **`624f4ef`**, pushed
  to `origin/main` (same tree as `preview` `65012fb`). Production deployment **`eed5d1aa-dbc8-4261-a532-733c41882561`**
  (https://eed5d1aa.mvit-world.pages.dev, `main`); https://mvit-world.pages.dev serves the new bundle (`index-DFLr0v_T.js`).
  - **Production variables**, names only (Cloudflare API): `CHAT_SALT`, `METERED_API_KEY`, `SUPABASE_SECRET_KEY` (secrets), `METERED_DOMAIN`,
    `SUPABASE_URL`. **No `CHAT_PREVIEW_ON`** (Preview only). `VOTES` KV bound to the same namespace (`489cb39e…`); Preview has no KV.
  - **Chat still on:** `/api/config` answers `200 {"chat":{"enabled":true}}`.
  - **Votes untouched:** `/api/votes` read 29 cards and 271 votes before and after the deploy, no voter missing; `rock-beach` is a new card
    in `VOTE_CARDS` only (no entry yet until someone votes), `functions/api/votes.ts` unchanged.
  - **`/api/visits` live:** GET from our page and from a typed URL `200 {"visits":102}` (`no-store`): the seed of 100 plus two real visits
    since the deploy. A foreign Origin's POST and a typed URL's POST get 403 and did not count. No test POST from our origin was sent (it
    would have added a fake visit).
  - **Next:** keep to Preview-First; the Auditorium spectator-show rebuild (`?play=hall`) and the real 3D cricket sprint (`?cricket=1`);
    New Year 2027 ([NEW_YEAR_PLAN.md](NEW_YEAR_PLAN.md)).
- **2026-12-21 (polish pass, on `preview` only, NOT merged, Production untouched).** Commits **`c9c289a`** (the four changes) and
  **`52b9bf4`** (only Production counts visits). Preview deployment **`ea80708f`** (https://ea80708f.mvit-world.pages.dev,
  https://preview.mvit-world.pages.dev). `npx tsc --noEmit` clean; `npm run verify` **ALL CHECKS PASSED, 487** (481 before; the hall and
  cricket checks rewritten for the flags). Draw calls unchanged: Full **47/60**, Fast **43/60**. `functions/api/votes.ts` and the
  `VOTES` KV untouched; `dist/` scanned: no `supabase.co`, `sb_` key, badge service or OSM host.
  - **Auditorium as before `46ff0b0`:** both veranda doorways keep the vote tease (original copy, reach 3 and 2.2), no spot enters the hall.
    The interior and Hype Stage are **parked** (`core/devFlags.ts`): only `?play=hall` goes in (and only then is it on the board), until
    it is rebuilt as a spectator show.
  - **Super Over parked** for its real 3D cricket sprint: the stumps spot (`CRICKET_DEV_SPOT`) and the board card only with `?cricket=1`.
  - **Visit counter:** `supabase/003_visits.sql` (**not yet run**: the user pastes it), `functions/api/visits.ts`, `core/data/visits.ts`,
    `ui/VisitPill.tsx` (👀 pill on the title screen and in the ⚙ drawer). POST once per browser session, GET on a refresh; **only
    `mvit-world.pages.dev` counts** (Preview shares the live Supabase, so a Preview POST only reads). Until 003 is run the endpoint answers
    `{"visits":null}` (200) and the pill stays hidden; checked live on Preview: our origin 200 null, a foreign origin 403.
  - **Chat:** a tap or click outside the card closes it (`.chat-backdrop`).
  - **Sleigh sign** (the "Santa's Sleigh · takes off Dec 24" plate by APJ Space, a world-anchored `Html`, not the HUD's place header):
    width capped with an ellipsis, never placed above the HUD's status strip.
  - **Not seen in a browser** (no-visible-browser rule): the pill, the backdrop and the sign are checked by verify's source, CSS and
    endpoint checks only. **Next:** the user runs 003, tests Preview, then approves the merge to `main` and the Production deploy.
- **2026-12-21 (overnight autonomous run): five phases on `preview`, deployed to Preview only, NOT merged, Production untouched.**
  Preview deployment **`bda10a10`** (https://bda10a10.mvit-world.pages.dev, https://preview.mvit-world.pages.dev), built from
  `77aab73`. `functions/api/votes.ts` and the live KV votes were not touched; no third-party browser request (dist scanned for
  `supabase.co`, OSM hosts, `sb_` keys: none). `npx tsc --noEmit` clean; `npm run verify` **ALL CHECKS PASSED, 481** (454 before the run).
  Draw calls unchanged outdoors: Full worst view **47/60** (58 with the shadow frame and 7 remote heroes), Fast **43/60**; the Auditorium
  is a scene of its own at **5** calls (Full 34.9k triangles, Fast 25.8k = 74%); the Super Over adds **0**.
  - **`7617df6` Phase 1, HUD:** one contextual action slot bottom-right (`ui/actionSlot.ts`: place > student > live player > wave, one
    primary plus at most one chip); **sheet focus** (`ui/hudFocus.ts`): the joystick and action pills step aside while the chat, a live
    card, a student's profile, Settings or the map is open; clamp() sizes for short landscape phones (360-430 px tall).
  - **`cb4c514` Phase 2, realism** (from the user's photos and videos in `refs/`, gitignored; the extracted frames were deleted): APJ
    Space's dwarf wall is now an open **gateway** to the east road (Tea Run route 2 tightened to 40 s for the shortcut); the rotunda's
    right flank is a **flat slanted face** into the white wing; Black Steps to Main Gate: terracotta pavers, **numbered trees 241-245** with
    white plates, lamps on plinths with yellow bands, a red-white **boom barrier**, SPEED LIMIT 10 KMPH lettering (stroke glyphs as
    geometry); the **Bus to Rock Beach** with its boards, card and new vote `rock-beach` (additive in `VOTE_CARDS`); a distant
    **surroundings** ring (fields, treelines, the long white hall, the oval pond, a rear block). All merged into existing chunks.
  - **`46ff0b0` Phase 3, the MVIT Auditorium + Hype Stage** (`core/auditorium`, AGENTS.md row): the middle veranda doorway is now
    **Enter the Auditorium** (the east doorway keeps its vote tease, reworded); Perform (four acts, 24 s rhythm, lights and crowd react),
    Find a seat (the LED screen shows the top real votes), Leave. Coins: 20, twice a day, only when leaving with an act passed.
  - **`6dfa20c` Phase 4, Gully Cricket: Super Over** (solo v1) at the batter's stumps on the Sports Ground's strip: ground shot or loft,
    six balls, two wickets, the day's target. Coins: 20, twice a day, on leaving after a won over. Lagori is queued (roadmap).
  - **`77aab73` Phase 5:** `docs/NEXT_GEN_ROADMAP.md` (Campus Snitch, Daily Missions, Story Quests, two-player Super Over and boards,
    Culturals Calendar, Rock Beach trip, the Supabase tables and RPCs) and **`supabase/002_nextgen.sql`**, a draft that nothing calls yet:
    idempotent, safe to paste any time (`board_scores`, `snitch_matches`, three service-role functions, an `app_config` row `hall`).
  - **New Year 2027 not started** (left queued, `NEW_YEAR_PLAN.md` unchanged).
  - **Not seen in a browser** (the no-visible-browser rule; no screenshots were taken): the new geometry, the Auditorium interior, both
    overlays and the HUD focus mode are checked by verify's geometry, framing and rules checks only. **Test on Preview:**
    `?play=hall` (straight into the Auditorium; add `&hype=bot` to watch a perfect run), the Super Over at the Sports Ground's cricket strip
    (north end, "Bat a Super Over"), the Black Steps walk and the Rock Beach bus west of it, the APJ gateway behind the terrace, the
    rotunda from the east, the HUD on a phone with the chat or the map open.
  - **Next:** the user tests Preview on phones; nothing goes to `main` or Production without their explicit approval (Preview-First).
    Then the roadmap's order (§6).
- **2026-12-21: Chat switch fix shipped to Production on the user's approval (after their Preview test of `bf14618b`).** `preview`
  merged into `main` with the merge commit **`ec22dbf`**, pushed. Production deployment **`99fefff3-26c7-4551-98dd-79b6bf5f887c`**
  (https://99fefff3.mvit-world.pages.dev).
  - **Checked live:** `/api/config` answers `200 {"chat":{"enabled":true}}` to a URL typed in a tab (`Sec-Fetch-Site: none`), to the game with a
    Referer, and to the game without one (`same-origin`). Another site (`cross-site`) and bare curl get `403 {"error": ...}`.
  - Production variables are unchanged, names only: `CHAT_SALT`, `METERED_API_KEY`, `SUPABASE_SECRET_KEY`, `METERED_DOMAIN`,
    `SUPABASE_URL`. **No `CHAT_PREVIEW_ON`**, which is in Preview only. The `VOTES` KV binding is the same namespace. `/api/votes` read
    29 cards and 237 votes both before and after the deploy (it was 231 last night: real players are voting), and nothing was written.
- **2026-12-21: "/api/config says false" diagnosed; the fix went to Preview first (`bf14618b`, commit `c977706`), then shipped (above).**
  - **Found from the command line:** the `app_config` row is `enabled: true`, and the RPC `app_config_read` answers 200 in 0.28 s (no timeout).
    The live endpoint gives the game's request (with a Referer) `200 {"chat":{"enabled":true}}`, `cache-control: private, max-age=60`, with no
    `cf-cache-status`: Pages Functions are not edge-cached, and failures were already `no-store`. **The `false` the user saw** came from
    opening `/api/config` in a tab: that sends neither Origin nor Referer, so `ourPage` answered **403** with the off default as its body.
  - **Why Message could still be missing in the game:** `loadChatConfig` asked only **once per visit**, so a tab opened during the pause stayed
    off until reloaded, and one failed ask meant off for the whole visit. A Referer stripped by a privacy setting would also have 403'd the
    game's own fetch. Separately, Message shows only on the cards of players whose game sends `chat: 1` (8979386 or newer) and who aren't muted.
  - **Fix on `preview`:** the client asks again when a player's card opens and when the tab comes back, at most once a minute (15 s after a
    failure), and a failed ask keeps the last answer. `/api/config` also accepts the browser's `Sec-Fetch-Site` on our hosts (`same-origin`
    for the game, `none` for a typed URL). `cross-site` and bare requests still get 403, and the 403 body is now
    `{"error": ...}`, never something that reads as "off". verify: 454, 2 of them new.
- **2026-12-21: Shipped to Production on the user's approval (after their Preview test).** `preview` merged into `main` with the
  merge commit **`c0653f2`**, pushed. Production deployment **`f5719943-77f1-4387-9f9c-300bedaefd1d`** (https://f5719943.mvit-world.pages.dev,
  `main`), built from the same tree as the tested Preview `a793fa9e`.
  - Production variables after the deploy, names only: `CHAT_SALT`, `METERED_API_KEY`, `SUPABASE_SECRET_KEY` (secrets), `METERED_DOMAIN`,
    `SUPABASE_URL`. **No `CHAT_PREVIEW_ON`**, which is in Preview only and ignored on the main host anyway. The `VOTES` KV binding is
    unchanged (the same namespace). A read of `/api/votes` before and after gave the same 29 cards and 231 votes, and nothing was written.
  - **Chat back ON:** the `app_config` row `chat` was PATCHed to `{"enabled": true, "cap": 5, "max_len": 60, "gap_s": 3, "per_ip_day": 40}`.
    Live `https://mvit-world.pages.dev/api/config` answers `{"chat":{"enabled":true}}`.
  - **Next:** keep to Preview-First (AGENTS.md); watch `chat_funnel` and `chat_reports`; New Year 2027 ([NEW_YEAR_PLAN.md](NEW_YEAR_PLAN.md)).
- **2026-12-20 (late night): PREVIEW-FIRST from now on; chat paused; the Cancel blank screen fixed (on Preview only).** Branch
  **`preview`**, not merged. Commit `fa7bd25`, deployed **only to Preview**: deployment **`a793fa9e-ddde-4916-a009-6cfbfb2cf723`** (https://preview.mvit-world.pages.dev, https://a793fa9e.mvit-world.pages.dev). Verify passed ALL CHECKS (452). Production stays at `e83cb7aa` with chat
  **paused**.
  - **Chat paused on Production:** the `app_config` row `chat` was PATCHed through Supabase REST to `{"enabled": false, "cap": 5, "max_len": 60, "gap_s": 3,
    "per_ip_day": 40}` (the other fields kept). Live `/api/config` answers `{"chat":{"enabled":false}}`.
  - **Rule:** AGENTS.md now opens with **Preview-First**. Work on a branch, run tsc and verify, deploy `--branch=preview`, then wait for the
    user to test https://preview.mvit-world.pages.dev and approve explicitly before merging to `main` or deploying Production.
  - **Root cause of the blank screen:** `ChatSheet` had `useEffect(() => end.current?.scrollIntoView({ block: 'end' }), …)`, an expression body,
    so the effect returned what `scrollIntoView` returns. Current Chrome and Edge return a **Promise** from it. React stored that Promise as the
    effect's cleanup and called it when the sheet unmounted (✕, Escape): `TypeError: destroy is not a function`. With no error boundary, React 19
    unmounts the whole root, so the canvas and HUD both go and only a reload brings them back. (In dev StrictMode it already fails on open.)
    Reproduced headless (`?solo=1`, a fake peer injected through vite dev's modules, `/api` mocked, never on the hub).
  - **Fix:** that effect now has a block body and sets `scrollTop` on the thread itself (it can't scroll the page behind). 15 more effects that
    returned a value only by accident now have block bodies; the 4 that return a real cleanup (`onTaskSignal`, `startVoteSync`,
    `onShadowRefresh`, `playVoiceClip`) are unchanged. New **`ui/OverlayBoundary.tsx`** wraps ProfileDrawer, LiveCard, ChatSheet, GreetInvite,
    SayBar, the Newspaper/Canteen/Board windows and PenLobby. The boundary stays mounted around the condition, so a closing overlay's cleanup
    error lands there. An overlay that throws is logged and closed through its own close handler, the campus carries on, and the boundary is
    ready again once the overlay is closed or gets a new key.
  - **Second bug found while testing:** on a device that had never sent a note, the sheet opened **locked** (0 left, the vote card), because
    `Number(localStorage.getItem(...))` turns `null` into `0`. `savedLeft` now treats "nothing saved" as the full 5.
  - **Preview testability:** `ourPage` already accepted `https://*.mvit-world.pages.dev`, including `preview.`, and still refuses foreign
    pages and `mvit-world.pages.dev.evil…`. Verify now proves it for config, send, msg and report. The **Preview** environment of the Pages
    project now has `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, its own `CHAT_SALT` and **`CHAT_PREVIEW_ON=1`**, set through the Cloudflare API with
    only `deployment_configs.preview` sent; Production's variables are unchanged. With that variable `/api/config` shows chat on preview hosts,
    never on `mvit-world.pages.dev`. Sends still follow the row, so while chat is paused a send on Preview answers "off" and writes nothing.
    Preview has **no KV binding**: votes cast there stay in memory and never touch the live `VOTES`.
  - **verify:** new checks for Preview origins and the switch; the sheet played through open → ✕/Escape → cleanups (each effect returns
    nothing or a function, no listener left behind); a scan of `src` for expression effects; `OverlayBoundary` recovery; the fresh-device quota.
  - **To finish (needs the user's approval):** after testing Preview, merge `preview` into `main`, deploy `--branch=main`, then set the row
    back to `"enabled": true` when chat should come back.
- **2026-12-20 (late night): Fullscreen on Play fixed. Commit `9681ff6`, pushed and deployed:** Cloudflare Pages deployment
  **`e83cb7aa-bd18-4a4f-956d-4432422be659`** (https://e83cb7aa.mvit-world.pages.dev, Production, `main`). `tsc` is clean. Verify passed
  ALL CHECKS (449, 3 of them new); there were no screenshot suites. KV votes were not touched, and chat is still on.
  - **Cause:** the title screen's Play (`ui/title/TitleScreen.tsx` `go`) ran its 380 ms fade timer before calling `onEnter`, and `onEnter`
    was where full screen was asked. By then the request was outside the tap, so a browser could refuse it.
  - **Fix:** Play now calls a new `onTap` first, inside the tap: `sfx.unlock()` and `fullscreenOnTouch`. Then it fades. `onEnter` no
    longer asks for anything. In `core/fullscreen.ts`, `enterFullscreen` sends the request synchronously and first. It uses
    `navigationUI: 'hide'`, falls back to a plain request if that option throws, then to WebKit's own. The landscape lock runs once full
    screen has begun (from the promise or from `fullscreenchange`, whichever comes first), in its own try/catch with its own catch on the
    rejection, so it can never stop full screen.
  - **`isInAppBrowser`** is now case-sensitive and matches whole tokens: `Instagram <digit>`, `FBAN/`, `FBAV/`, `FB_IAB/`. Verify runs
    real user agents through it: Chrome, Edge, Safari, Firefox, Samsung Internet and Chrome on iPhone, on phone and desktop, never match;
    Instagram on iOS and Android, Facebook on iOS and Android, and Messenger do. The Instagram helper banner is unchanged.
  - **Unchanged on purpose:** a laptop still keeps its window on Play; only the ⛶ button puts it in full screen.
  - Also restored: `supabase/001_chat.sql` had been emptied in the working tree, and verify reads it.
- **2026-12-20 (late night): Demo chat is ON in Production.** No code changed. The deployment is a rebuild of `35b4473`, made so the
  new secret takes effect: Cloudflare Pages deployment **`48ca9de6-21e4-44fb-92d7-a074d54c8a39`** (https://48ca9de6.mvit-world.pages.dev, Production, `main`).
  - **Done from the terminal, in order:** the user had already run `supabase/001_chat.sql`. Next, a 32-byte hex **`CHAT_SALT`** was made and put as a
    Production secret (`wrangler pages secret put`, through stdin, never printed). It is also kept in **`.dev.vars`**, which is gitignored, for
    `wrangler pages dev`. **`SUPABASE_URL`** was already in Production as a plain-text variable. Read through the Cloudflare API (names only), it
    matches `.env.local` and Supabase REST answers 200 with the secret key, so it was not re-pushed. Production now has `CHAT_SALT`,
    `METERED_API_KEY` and `SUPABASE_SECRET_KEY` (secrets), plus `METERED_DOMAIN` and `SUPABASE_URL` (plain). Then the redeploy. Then the
    `app_config` row `chat` was PATCHed through Supabase REST from `{"enabled": false}` to `{"enabled": true, "cap": 5, "max_len": 60,
    "gap_s": 3, "per_ip_day": 40}`. Last, `https://mvit-world.pages.dev/api/config` answered `{"chat":{"enabled":true}}` 200 on the first try.
    No votes were cast and no chat rows were written.
  - **About `cap`, `max_len`, `gap_s` and `per_ip_day` in that row:** these are labels only. `/api/config` passes only `chat.enabled` to the
    client. The limits themselves are fixed in code: 5 per device, 40 per IP-day and 3 s between sends in the SQL `chat_send`, and 60 characters
    in `src/core/chat/chatShape.ts`. Changing the numbers in the row changes nothing; change them in the code and SQL.
  - **`chatWords.ts`** is kept as it is, on the user's word.
  - **To pause:** the same row, `value.enabled` set to `false`. This takes effect within about 60 s (the config cache) and on every send at once.
  - **Next:** watch `chat_funnel` and `chat_reports` over the first days; New Year 2027 as in [NEW_YEAR_PLAN.md](NEW_YEAR_PLAN.md).
- **2026-12-20 (late night): Supabase Ops and the 5-message demo chat, deployed with chat OFF. Commit `8979386`, pushed and
  deployed on the user's word:** Cloudflare Pages deployment **`acf2f099-e499-4192-92be-1fd06408c979`** (https://acf2f099.mvit-world.pages.dev, Production, `main`). Checked from the command line after deploy: `/api/config` answers `{"chat":{"enabled":false}}`, 403 to a foreign Origin, and a send answers `off`. Verify ALL CHECKS PASSED (the filter, the endpoints,
  the hub relay, the SQL, and `dist/` read for leaks); nothing was looked at on screen. Deployments today: sleigh `5947a501-88fd-426d-8441-8a5f81a74707`,
  chat `acf2f099-e499-4192-92be-1fd06408c979`.
  - **Built** ([docs/SUPABASE_PLAN.md](SUPABASE_PLAN.md), its section 4 lists the files): `GET /api/config` (the live switch, whitelisted,
    kept 60 s); `POST /api/chat/send`, `GET /api/chat/msg`, `POST /api/chat/report` (our pages only, 1 KB bodies, off without Supabase or
    the salt); `supabase/001_chat.sql`; the sheet (*💬 Message* on a live player's card, 5 dots, the lock card's *Vote for Full Campus
    Chat*), the `chat: 1` card field, `{ t: 'note' }` relayed by the hub to the addressee alone (UUID only, one per 2 s per guest), Mute and
    Report on the card (⚑ on a note), `full-chat` in `VOTE_CARDS` (additive: no KV entry rewritten), and Sheru's Petition Box now casts that
    vote. Riding the sleigh, E no longer opens a student's card and the ground's spots and teases stay quiet (Step 2's follow-up).
  - **The word list to review:** **`src/server/chatWords.ts`** (`WHOLE` and `STEMS`; server only, never in the client bundle). verify
    runs disguises through it and a list of ordinary words and names that must pass (`scripts/verify-world.checks.tsx`, search "the
    server's word filter"); add any word you want tested there.
  - **To turn chat on (in this order):**
    1. Supabase Dashboard, project `mvit-world`, **SQL Editor**: paste all of **`supabase/001_chat.sql`**, Run. It is idempotent and
       leaves chat off. If the `pg_cron` line errors: Database, Extensions, enable `pg_cron`, then run the file again.
    2. Cloudflare Pages, `mvit-world`, Settings, Variables and Secrets, **Production**: `SUPABASE_SECRET_KEY` is already a secret;
       make sure `SUPABASE_URL` is set (plain text is fine), and add **`CHAT_SALT`** as a secret (any long random string, e.g. from
       `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, or `npx wrangler pages secret put CHAT_SALT
       --project-name=mvit-world`). It was missing on 2026-12-20. A new value only reaches a **new deployment**: redeploy `dist` after.
    3. Review `src/server/chatWords.ts` (above).
    4. Supabase **Table Editor**, table `app_config`, row `chat`: set `value` to `{"enabled": true}`, Save. Players see *💬 Message*
       within about a minute (the config is kept 60 s), on the cards of players whose client is this build or newer.
    5. **To pause** (NYE midnight, abuse): the same row back to `{"enabled": false}`; sends stop at once (checked on every send).
    6. Demand: `select step, count(*) from public.chat_funnel group by step;` and the `full-chat` count on the vote server.
  - **Next:** New Year 2027 as planned in [NEW_YEAR_PLAN.md](NEW_YEAR_PLAN.md) (acts 20-30 and bit 22 are still free; `LAST_ACT` is
    19, `BITS` 4194303); in January the rest of SUPABASE_PLAN.md section 2.
- **2026-12-20 (late night): Santa's Sleigh Ride. Commit `a019f78`, pushed and deployed on the user's word:** Cloudflare Pages
  deployment **`5947a501-88fd-426d-8441-8a5f81a74707`** (https://5947a501.mvit-world.pages.dev, Production, `main`). Verify ALL CHECKS PASSED; nothing was looked at on screen (no screenshots or browser captures, as asked).
  - **What (Appendix A of [NEW_YEAR_PLAN.md](NEW_YEAR_PLAN.md), the user's answers):** `seasons/christmas/sleighRide.ts` (pure),
    `sleighMesh.ts` (one call, no shadow), `SleighLayer.tsx` (in ChristmasCampus). The pad is the open terrace east of the tree (`PAD`
    42, -6.5, 8.2 u from it, nose west). A 75 s lap from each screen's own clock: 15 s boarding, a 3 s lift, 53 s round the Buddha
    Courtyard, the Red Tower, the Avenue and Auditorium, the Bus Yard and the East Road (426 u, lowest clearance 4.81 over the bounds wall,
    top 24.1), a 4 s landing. **Dates (IST):** a countdown sign through Dec 23, live Dec 24-26, parked with "See you next Christmas" Dec 27
    to Jan 1. `?sleigh=1|soon|parked|0` previews it any day (and turns Christmas on); `?sleighat=0..1` holds a moment of the lap.
  - **Riding:** *Board Santa's Sleigh* by the parked sleigh while it boards (lowest free seat of six; full says when the next one boards);
    *Step off* before the lift; *Drop Gift 🎁* once a lap in flight (act `GIFT_ACT` 19: the gift falls from the seat on every screen near,
    and pays `FESTIVE_PAY.catch` 15 coins under its own 10-a-day cap; no KV, no votes). **At landing everyone steps off** onto their
    seat's own spot (`stepOffSpot`, all six open ground), then *Fly Again ✨* boards the next lap. A seat, scene, sleep or map trip takes
    the player off onto the pad. Player holds the body on the cushion like the back seat (controller held, the view and a selfie's lens
    turn with it, the body leans with it). Santa's lines as a caption for riders (`captionAt`, 7 places), the selfie stamp *Sky Selfie*.
  - **Network:** the seat is pose bits `SLEIGH` 262144 + seat in three bits from 524288 (`BITS` 4194303, exported). Riders are shown
    only where the sleigh flies today (`crowd.sleighShown`), so a `?sleigh=1` tester is never in the public sky; an old client sees a
    sitter in the air. Every screen seats remote riders on its own sleigh (`crowd.sleighSeat`).
  - **Santa hats (0 calls):** Biscuit (`dogModel.ts` `hat`, +96 triangles on the head bone, 1,236 in all) and Sheru Bhai (`sheruRig.ts` `hat`, head
    part, +164 triangles) at Christmas. The sleigh: 3,244 triangles on Full, 2,478 on Fast.
  - **Budget:** Full worst view 47 calls, 58 on a shadow-redraw frame with 7 remote heroes (<= 60); Fast 43/54, 87% of Full's triangles.
  - **Next:** Step 3 (Supabase Ops and the demo chat) below; watch the first live laps on Dec 24 for riders' seats and the gift.
- **2026-12-20 (late night): Supabase plan, docs only.** **[docs/SUPABASE_PLAN.md](SUPABASE_PLAN.md)**: Option A for everything
  (Pages Functions to Supabase; the browser never calls `*.supabase.co`, no `supabase-js` in the bundle), votes stay on KV, the
  5-message demo chat (addressee only, server filter and quota, a device secret, 40/day hashed-IP backstop, 7-day retention, the
  `full-chat` vote card), and the ranked ideas (Campus Ops, Department War, Campus Pass, lantern counter). Decisions locked in its
  section 6. AGENTS.md's chat rule now allows demo notes as server ids only. `.gitignore` keeps `.env.local` untracked.
  Order: Santa Sleigh, then the demo chat (deployed with chat off), then New Year.
- **2026-12-20 (late night): plans only, no game code.** **[docs/NEW_YEAR_PLAN.md](NEW_YEAR_PLAN.md)** is the New Year 2027 event
  (Dec 31 18:00 - Jan 1 IST): wish lanterns, crackers, synced shows over the Red Tower, the midnight countdown. It adds **0 draw calls**
  (everything is new kinds in `fairy-lights`), reserves act 19 and pose bits 18-21 for the sleigh, and uses acts 20-30 and bit 22.
  Its Appendix A summarises the **Santa Sleigh Ride** plan (Dec 24-26), which is **not built**. Both wait on the user's answers to the
  decision lists there. Code on `main` is unchanged since `0cfd96c` (`LAST_ACT` 18, `BITS` 262143); verify ALL CHECKS PASSED, Full 57/60
  on its worst shadow-redraw frame with 7 remote heroes.
- **2026-12-20 (night): riding doubles, a playable portrait and the Instagram fullscreen helper. Commit `0cfd96c`, pushed and deployed on
  the user's word:** Cloudflare Pages deployment **`888de880-ba30-4133-a8d4-c80ffaf84f7b`** (https://888de880.mvit-world.pages.dev,
  Production, `main`, from `0cfd96c`); the live `index-CDMF7-xi.js` is the local build's. The user asked for no screenshot suites or
  headless captures: **nothing was looked at on screen**; they test on their phone and laptop.
  - **Back seat (`presence/pillion.ts`, pure):** walking within `HOP.reach` 2.1 u (2.5 m) of a live rider who is stopped or under
    `HOP.slow` 1.5 u/s with a free back seat, the action button offers *Hop on Back* / *Pinnaadi eru da!* (`hop-on`); on it, *Dismount* /
    *Keela irangu* (`hop-off`, E). The passenger sits side-saddle on the carrier (`CARRIER` y 0.626, z -0.46, the rack bikeMesh.ts
    already had), facing the bike's left, in the bench sit pose. Network: the sit bit plus `PILLION` (131072; `BITS` now 262143; bench
    bits dropped); `HOP_ACT` 18 (`LAST_ACT`) tells the rider (toast) and floats *🚲 Doubles!* over the passenger. **Every screen seats
    the passenger on the bike it draws** (`carrierSeat`): their own Player from the eased rider (`backSeat` ref: controller held, stick
    off, a 0.35 s glide, the view and a selfie's lens turn with the bike's heading); the rider's from `bikeLive.pose` (`crowd.step(delta,
    me)`, `ME`, `myPassenger()`); everyone else from their eased rider (`pairPillions`: nearest carrier to the reported place within
    `HOP.match` 3, kept within `HOP.keep` 4.5). LiveLayer's `useFrame` now runs at priority -1, so the crowd is eased before Player seats
    the passenger even after a remount (it used to depend on mount order).
  - **Separation:** `pairWith` + `solidOthers` take the partner out of Player's solid list while riding together and `HOP.grace` 1.5 s
    after (the step down); everyone else stays solid. (Riding and seated already skipped the solver; this makes it explicit and covers
    the step off.)
  - **Never stuck:** App's `hopOff` steps the passenger down (`stepOffSpot`: 0.8 to the bike's left, 0.35 back; 0.87 from the seat,
    1.01 from the rider) on Dismount; when the rider's ride bit drops (got off, indoors, a scene, their Selfie Mode), they go away or
    leave the channel (`riderHolds`, every 0.1 s in `handlePlayerMove`); and on the passenger's own seat, scene, map trip or move
    together. Selfie Mode, waves, the reaction bar and camera drag all work on the back seat; Jump hides.
  - **Portrait:** `ViewMode.portraitDist` (additive) became `portraitPull` (a factor): Follow on an upright screen stands 1.38x back
    (5.66 vs 4.55 at the default zoom, +24%), fov 52 -> 56. Measured with the verify framing maths: the hero 31% -> 23% of the height,
    feet at 0.69 (were 0.76), a 12 m block 20 u ahead now fits (top at 0.02, was cut off). Desktop and phones on their side unchanged;
    Front, Eyes and Drone unchanged. CSS (end of `index.css`, `max-width: 430px` and portrait): the action prompt keeps right of the stick,
    top rows close up, reaction pills a little smaller.
  - **Fullscreen helper:** `isInAppBrowser()` (`Instagram|FBAN|FBAV`), `askFullscreen()` (⛶ button and the match's rotate prompt) and
    `ui/ScreenHelp.tsx`: in Instagram/Facebook the button stays (iPhone too) and shows one dismissible line, "Instagram locks portrait
    mode — tap ⋮ (top right) → Open in external browser for full landscape", with Copy Link (clipboard, else a hidden field, else the
    link shown selected). No fullscreen is requested there, nor on Play (`fullscreenOnTouch`): it would hide Instagram's ⋮ menu.
    Elsewhere, a touch phone still upright 1.2 s after the ask gets "Turn your phone sideways"; it clears on turning. Chrome and Safari
    otherwise unchanged.
  - **Checks:** `tsc` clean; `npm run build` clean; verify ALL CHECKS PASSED (428, 8 new: the hop offer, the carrier seat, the bit
    through a hub, the passenger seated exactly on the rider's carrier for 237 of 240 frames of a fast turn with reports lagging 0.25 s,
    the rider's own screen, the separation exemption and its grace, never stuck, the in-app detection and copy; the Follow framing check
    now holds upright phones to 20-30% tall with the 12 m block in). No screenshots, no two-tab test this time (per the brief).
  - **Votes:** read-only GET before and after: kept true, 27 people, 65 entries, 0 missing.
  - **Not visually checked (test on the phone):** the side-saddle pose on the carrier (hips vs the rider's back, legs clear of the
    wheel), the step down, the back-seat selfie framing, the helper banner at 360 px, the portrait framing in-game.
  - **Next:** after the user's phone test, tune `CARRIER.z` or the seat's sideways offset if the passenger clips the rider; a hand on
    the rider's shoulder would need an arm target like `greetArm`.
- **2026-12-20 (evening): a clean console for Google Search Console (its 4 page-test issues). Commit `8b0c003`, pushed and deployed on
  the user's word:** Cloudflare Pages deployment **`e53ddf29-fd8f-4138-a333-910db0277815`** (https://e53ddf29.mvit-world.pages.dev,
  Production, `main`, from `8b0c003`); the live `index-U2uDZjtO.js` is the local build's.
  - **ReadPixels GPU stall:** audited; nothing to move. No `readPixels`, `readRenderTargetPixels` or `preserveDrawingBuffer` anywhere in
    `src/`; the 3D canvas is read back only by the selfie shutter (`captureFrame`, one `drawImage` on the tap), `toBlob` runs on 2D share
    cards after a tap, `toDataURL` only in the offline film/trailer/og scripts. GSC's warning is its renderer screenshotting the WebGL
    canvas (software GL); a GPU-backed headless load of the live site never logs it.
  - **THREE.Clock -> THREE.Timer:** the app had no Clock; R3F 9.8.2 (latest) builds its store clock with `new THREE.Clock()`.
    `scripts/timerClock.mjs` (a Vite plugin, in the build and the dev pre-bundle) swaps that line for a Clock-shaped object driven by
    `THREE.Timer` (`timer.update()` once per `getDelta()`, which fiber calls once a frame; not connected to the document, so deltas match
    Clock's), so every `state.clock` read and fiber's `frameloop="never"` writes are unchanged. It throws on a fiber upgrade it no longer
    matches. (three-stdlib's Water2 / EffectComposer also construct a Clock but the app never runs them.)
  - **maxLeafTris -> targetLeafSize (5x):** bvhecctrl's `StaticCollider` default still says `maxLeafTris` and its nested three-mesh-bvh
    0.9.18 warns per collider. Every collider (9 in src) now takes `BVHOptions={BVH_OPTIONS}` (`world/bvhOptions.ts`: bvhecctrl's
    defaults with `targetLeafSize: 10`, SAH, depth 40), so the trees are built exactly as before.
  - **Fonts:** DM Sans (normal + italic) and Bricolage Grotesque self-hosted in `public/fonts/` (variable woff2 from Google Fonts,
    latin + latin-ext, 320 KB in all, OFL texts beside them), `@font-face` inline in `index.html`, the two latin boot faces preloaded.
    No CSP or `_headers` exists, so nothing else needed changing. `scripts/og-cover.mjs` (offline) still pulls Google Fonts for its card.
  - **Checks:** `tsc` clean; verify ALL CHECKS PASSED (420: four new, the Timer clock against fiber's installed dist and timed like Clock,
    every collider's `BVH_OPTIONS`, self-hosted woff2 with no Google Fonts link, no readPixels/preserveDrawingBuffer). Headless console
    audit (scratchpad `console-audit.mjs`: title as a crawler lands, and `?autospawn`, both `solo=1`, vote writes intercepted): live
    **before** 1 Clock + 5 maxLeafTris warnings and requests to fonts.googleapis.com / fonts.gstatic.com; live **after: zero warnings,
    zero errors, zero failed requests, no third-party host**, both fonts loaded.
  - **Votes:** read-only GET after deploy: kept, 27 people, 65 entries. Nothing wrote to KV.
  - **Next:** in GSC, run the live URL test again, then Request Indexing.
- **2026-12-20 (afternoon): the architecture film, 61 s, re-filmed from scratch on the fixed build. Commit `7f66e52`, pushed (not
  deployed: it changes nothing in the game).** `tmp_launch/mvit-world-gta-san-andreas-16x9.mp4`: 1920 x 1080, 30 fps, 61.000 s,
  23.4 MB, -14.2 LUFS (true peak -0.7 dBFS). Master `tmp_launch/film/mvit-world-gta-san-andreas-master.mp4` (crf 17, 167 MB), music
  `tmp_launch/film/sa/music.wav`, contact sheet `tmp_launch/film/sa/sheet.jpg`; frames deleted. The song and the videos stay untracked
  in `tmp_launch/`; the song is never copied into `public/` or `dist/` (film.mjs serves it to the compositor at `/__song/`; verify checks).
  - **The song** (measured: 97 BPM, first beat 0.285 s, grid steady to 5 ms; drop at bar 2 = 5.23 s; the lead at bar 14; final chord
    bar 146): bars 0-10 as they are, then straight to bar 14 at 25.03 s (the lead under the cycle), tape-stopped on the knockout
    (48.20 s), then bar 144 on from 52.24 s, its final chord at 57.19 s under the end card. Every cut and every song edit lands on a
    downbeat; a synthesised noise riser carries the quiet intro into the drop; the bell on the H press; slow motion: boom, heartbeat and
    a G minor pad. The edits measured click-free.
  - **Shots** (`FILM_SA`): skyline flight (09:30) > the rotunda orbit, *Main Block* (10:00) > Central Park down to the Main Gate, you
    walking in with Biscuit (10:15) > Arjun live: wave, handshake (separated), selfie with the phone raised, *Main Gate* > Sheru Bhai's
    Lounge with the rain > West Parking: mount, bell, ride off (steered round the parking guard, who stands still in the stand's line
    5 m on) > the west road, the drone rising to look on past the rooftops to the pond and the buses (16:00) > the Bus Yard from above
    to beside you at golden hour (16:50) > the Main Block at sunset (17:45) > the classroom with the Digital Board (17:50) > Last Bench
    Dodge > the knockout in slow motion > the lit campus at dusk (18:45, exposure 1.25), MVIT WORLD / mvit-world.pages.dev on the chord.
    Radar on the gameplay shots, italic place tags bottom right.
  - **QA:** blackdetect finds only the planned fade-in (0.13 s) and fade-out (0.17 s); tsc clean; verify ALL CHECKS PASSED (416, two
    new film checks). The day cut is unchanged and still renders with `npm run film -- --cut=day`.
  - **Note:** the theme is commercial music; posting the video publicly may draw copyright claims (Content ID). The `day` cut's
    synthesised score has no such issue.
  - **Next:** none needed. To retime the music without composing again: `npm run film -- --music`.
- **2026-12-20 (day): players are solid, properly. Commit `5dfee33`, pushed and deployed on the user's word:** Cloudflare Pages
  deployment **`e0d604e1-d5c5-4abd-9b26-0b5523edc10e`** (https://e0d604e1.mvit-world.pages.dev, Production, `main`, from `5dfee33`);
  the live `index-C40k32cy.js` is the local build's.
  - **Why they still merged:** Player.tsx's frame runs *before* bvhecctrl's step (the controller mounts after the colliders are ready,
    so it subscribes later). cc8ef90 eased the player out at up to 1.5 u/s, then bvhecctrl walked them back in at 3.6 u/s: walking on
    always won, by design ("walking on simply slides past"), so anyone walked straight through anyone.
  - **Now (`presence/personalSpace.ts`, all pure):** 0.8 m centre to centre (`SPACE.gap` 0.66 = `GREET.gap`, so a handshake stands
    exactly at the solid distance). `steerAround()` bends the walk before the controller reads it (the joystick turned into the
    ground frame bvhecctrl uses, the part heading into a body turned along their shoulder from 0.95 out; dead on, the tie picks a side),
    so you slide round someone and walk on; `keepOut()` trims bvhecctrl's velocity of what still heads in; `holdApart()` puts back any
    overlap left: walking, all of it but at most 0.1 u a frame (under the capsule's 0.32 radius, and bvhecctrl pushes out of walls the
    same frame, so nobody is shoved through a fence); standing, a gentle spring (being walked into nudges, never shoves). Doorways:
    pressing the stick with someone within 0.95 and getting nowhere for 0.9 s squeezes past, solid again 0.4 s clear. Seated players
    are in a walker's way (bench places are 0.50-0.56 apart, wider than a 0.42 body: verify checks every bench); players a floor apart
    are not; a cycle, a match and a move together are left out.
  - **Remote selfie phone:** others now see the phone hand raised halfway from the owner's own aim to the lens (`REMOTE_RAISE` 0.5 in
    heroCrowd.ts): palm at 1.36 (arm, face height) and 1.24 (stick, chest to face, the stick reaching up to the lens) instead of 1.31 /
    1.09, where the stick's phone hung by the hip.
  - **Checks:** `tsc` clean; verify ALL CHECKS PASSED (415; the old "walking on always gets through" check replaced: at 60 Hz with
    bvhecctrl's acceleration, walking past someone holds 0.70+ (0.84 m) off-centre, dead on both ways and past a seated player, two
    shoulder to shoulder are gone round or squeezed through, a doorway with someone in it squeezes through in 3.6 s and is solid again,
    upstairs is not in the way, the hold's steps; the remote arm check now expects the raise). **Two-tab test**
    (`scratchpad space/walk2.mjs`: B at the spawn, A 4 units behind facing it holds W straight into B for 4 s, then S back through for
    4 s; positions read off each other's data channel): local build closest **0.82 m** over 77 rows, live closest **0.82 m** over 84
    rows (A slid round B's left shoulder to x -0.72 and walked on), **zero page errors, console errors or failed requests**.
  - **Votes:** read-only before and after: kept true, 25 people, 57 entries, **0 missing** (a deploy uploads the site and functions;
    KV is never touched).
- **2026-12-20 (overnight, autonomous): Biscuit GLB, moves together, solid players, the West Parking cycle, one global upvote count,
  and the 44 s gameplay video.
  Pushed `fed5954..e9f8915` and deployed (the user's brief asked for both), then pushed the handoff and the film tooling (`e893c06`,
  not deployed: it changes nothing in the game):** Cloudflare Pages deployment
  **`c65983a5-1efd-4291-99dc-41ab45183e6f`** (https://c65983a5.mvit-world.pages.dev, Production, `main`, from `e9f8915`); the live
  `index-4_jSnUqe.js` is the local build's. Commits:
  - `5e31b75` **Biscuit is the Quaternius dog** (skinned GLB, Idle and Walking, `public/models/dog.glb`).
  - `f045328` **Handshake, fist bump and selfie together; the reaction bar (B); the phone in hand** (presence/greet.ts: OFFER/YES acts).
  - `cc8ef90` **Benches seat three side by side; players are solid, softly** (seats.ts slots, personalSpace.ts).
  - `5b6f6be` **The West Parking cycle.** Three cycles stand at (-41.0, -23.7) (`BIKE_STAND`); *Ride Cycle / Cycle eduthukko* (E) mounts
    one. The hero sits the saddle, pedals with the ball of each foot on its pedal (2-bone IK, `rideLeg`), holds both grips as the bars
    turn (`rideGrip`, the bars swept back to 0.31 so both hands reach at full lock), and leans into turns. Feel (`driveBike`, pure): cruise
    5.4 u/s in ~1 s, sprint 7.2, a turn no tighter than radius 2.2 at speed (the rate now from the speed after braking into it), coasts
    1.1/s, brakes. Bell: H or the 🔔 chip (`BELL` act 17, others hear it within 24 u). *Get off* anywhere leaves the cycle there; it goes
    back to the stand when you are 40 u away or travel by the map. Seats, Selfie Mode, a match, indoors and map trips get you off first;
    no Jump on a cycle (the phone's Jump button hides). Others see it: pose bit `RIDE` (65536), pedalling at the speed they move, the cycle
    parked where they got off; old clients see a walker. One instanced mesh for every cycle (`bikeMesh.ts`, 8 parts in one shader, no
    shadow, Fast 728 / Full 1,132 triangles): +1 draw call. The parked motorbikes and cars tease *Coming soon. Hype it!* (`ride-bikes`,
    `ride-cars` in `VOTE_CARDS`). `paintOf` is FNV-1a now (the old *31 hash gave every repeated-letter id one colour).
  - `e9f8915` **One global upvote count** (Task 5, the vote reconciliation, below).
  - **Vote reconciliation (zero data loss):** the live book (read-only GET, saved before any change) had 16 people: 11 on Main Block, 8 on
    NPC Stories, but only 4 on `game-upvote`, the one card the ⚙ drawer counted ("5" on a device that had pressed it). Now MVIT World's
    upvotes are **derived**: `upvoteCount(book)` = every voter id on any card in `VOTE_CARDS`, once each (3 buses = 1 upvote). The ⚙ drawer
    and the Campus Board (a new line under the total, `hype.upvotes`) print that same number: **16 at deploy time**. Nothing in KV was
    reset, rewritten or deleted, and no script wrote to it: the stored `game-upvote` catches up only through each device's own additive
    POSTs (`castHype` sends `UPVOTE` with any new hype; `readHype` adds this device's own `UPVOTE` if it hyped before, `withUpvote`; the
    server only ever unions a voter's cards). Checked: before deploy kept true, 16 people, 31 entries; after deploy and the tests, kept
    true, **every earlier vote still there**, and 6 real new voters within 15 minutes (each with its upvote; one already on `ride-bikes`).
    Last read-only check (morning, after the film): kept true, 23 people, 51 entries.
  - **Checks**: `tsc` clean; verify ALL CHECKS PASSED (414; new: the cycle stand, mesh, rider pose, ride feel, bits, own cycle, ride
    teases, the global upvote). The `5b6f6be` commit was verified on its own in a scratch worktree (413). Shots `bike-stand`, `bike-ride`,
    `bike-ride-back`, `bike-ride-old`, `bike-ride-phone`, `ride-tease` viewed. Two-tab headless check (`scratchpad mp/ride2.mjs`), local
    preview then live: B sees A's tag, A's rows carry `RIDE` while riding and drop it on getting off, B sees A pedalling the red cycle
    with *Tring tring!* over them and the cycle left parked; **zero page errors, console errors or failed requests** on both. On live a
    slow boot can miss the `at=` staging timer (1 s after arrival): the script then travels by the map, as a player would.
  - **Incident (fixed, no harm to the site):** removing the scratch worktree followed its `node_modules` junction and deleted most of
    the project's `node_modules`; `npm ci` could not run while the user's own `npm run dev -- --host` and `vite preview --port 4173`
    held files open (left running, not touched). Restored with `npm install`; `package-lock.json` checked out unchanged from git. **If
    those two servers misbehave, restart them.** Extraneous `tslib` in `node_modules` is harmless.
  - **The video (Task 7): `tmp_launch/mvit-world-gta-16x9.mp4`** (absolute: `C:\AntigravityWorks\mvit-world\tmp_launch\mvit-world-gta-16x9.mp4`):
    1920 x 1080, 30 fps, **44.0 s**, H.264 + AAC, 22.1 MB (two-pass, under 25 MB for posting), music at -14 LUFS.
    *A Day on Campus*: the Main Gate (crane over the arch, *Main Gate*), in through it with Biscuit at heel; a friend comes online
    (*Arjun is on campus*), waves, shakes hands and takes a selfie with you, phone up; the red cycle out of West Parking with the bell;
    Sheru Bhai's lounge with Make It Rain; a race with Arjun past the buses in the Bus Yard at sunset; Last Bench Dodge, the chalk hits,
    **GOT YOU!**, the knockout falls in slow motion as the music tape-stops; then up over the gate at dusk to **MVIT WORLD /
    mvit-world.pages.dev**. Third person throughout, the campus map turning in a ring bottom left (outdoors), place names bottom right,
    no fast cuts (90 BPM, one cut a bar or slower). Everything is the real game recorded headless (no visible browser); the music is
    synthesised offline (`filmScore.ts`: electric-piano tines, boom-bap drums, a whistled hook, vinyl crackle). Re-render with
    **`npm run film`** (keeps takes whose staging did not change; `--only=bus` records one shot again; `--tidy` deletes the frames
    after). The friend is `?mate=Arjun&solo=1` (`teaser/mate.ts`), a scripted player put through the crowd, so the wave, handshake and
    selfie run the real greet code. Commit `e893c06` (film tooling only; not deployed: nothing in it changes the game, and the live
    site stays the verified `e9f8915` build). Found on the way: one frame at 30.67 s belonged to no shot (bar times rounded to the ms,
    black for a frame): bar times are exact now (80 frames a bar) and verify checks every frame has a shot.
    Checked on the file: 1320 frames, no black frame but the fade in (0.1 s) and out, -14.0 LUFS, LRA 3.3, peak -0.8 dBFS. `tsc`
    clean; verify ALL CHECKS PASSED (415; new: the film's shots meet, every frame has a shot, every cue and key is one the game
    answers). The frames were deleted after (790 MB to 179 MB); `tmp_launch/film/` keeps `master.mp4` (102 MB, the full-quality copy
    for sites that re-encode), `music.wav` and `sheet.jpg`. The two `mvit-world-launch-9x16*.mp4` in `tmp_launch/` are from 12-19,
    left as they were.
  - **Next**: watch the video; to change a shot, edit `src/teaser/film.ts` and `npm run film -- --only=<id>` (the first run after the
    tidy records all nine again, ~20 min, then ~18 min to compose). If the user's own dev / preview servers act up, restart them (the
    `node_modules` reinstall above). The stored `game-upvote` card keeps catching up as people come back (no action needed).
- **2026-12-19 (late night): live selfies reach the others, and a grounded jump. Pushed `44fe782..c5b990c`, deployed on the user's
  word:** Cloudflare Pages deployment **`35fb68fa-4256-43db-9f8c-e6985f84bdde`** (https://35fb68fa.mvit-world.pages.dev, Production,
  `main`, from `c5b990c`). Found on two real devices:
  - **Selfie Mode was invisible to others.** Presence never paused (LiveLayer stays mounted, `asleep` is only `shell`); the pose row had no
    room for it. Now bits 8..256 of a row (`crowd.ts`: `SNAP_ON`, pose x `SNAP_POSE`, `SNAP_STICK`, shutter presses mod 4 x `SNAP_SHOT`, so
    a press is never lost between rows; `readPose` keeps `& 511`). Remote heroes raise the phone and pose (`CampusNPCs`, the phone arm aimed
    by `remoteSelfieHand()` in heroCrowd.ts: their lens over the left hand at the opening pitch, as their own game aims it); the old body
    holds the arm out (carry 4.5) or waves; the name tag shows 📸 and flashes on a press (`.name-plate-snap`, HTML only). No flash for
    arriving or raising the phone. Clients from before keep the first three bits (and an old tab acting as hub strips the selfie bits for
    its channel until it reloads).
  - **The jump went 1.9 m up and 10.8 m from a run** (launch 5.4 against bvhecctrl's 9.81, fall x4). Now `JUMP` in motion.ts: 0.75 units
    (0.9 m), gravity 16 up, x2.25 down, a run's speed past a walk cut to 55% on take-off (`jumpKeep`, Player via `addLinVel`), air steering
    0.12. `jumpArc()` models bvhecctrl's own frame step (first frame damped by the float spring, one more before gravity, velocity first)
    and `jumpFor(hz)` picks the launch speed for the measured frame rate (to 5 Hz, 45..240, with 4 Hz of hysteresis): same height, same
    distance within 0.6% at 45-240 Hz; 0.53 s in the air, 4.6 m from a run, 2.3 m from a walk. `PLAYER_MOTION.jump` is gone. Remote
    heights ease at `EASE.height` 16 (ground 9) and never pass the last row: a hop lands 0.17 s after it really did, never floats.
  - **Checks**: `tsc` clean; verify ALL CHECKS PASSED (5 new: the jump at eight rates against bvhecctrl's source text, the selfie bits,
    the remote phone arm against the local one in three poses, a remote hop's landing; the fence and treasure checks use the new arc).
    Headless 2-tab check (`scratchpad selfiejump/sj.mjs <url> full 1.2,18,0`; B reads A's rows off its data channel, PeerJS JSON is
    UTF-8 bytes on `addEventListener('message')`), local preview then live: B's tag for A shows 📸 (bits 40: on, flex), flashes on A's
    press (bits 168, shots 1), clears when A leaves (bits 0); B's screenshot shows A's phone arm out and the flex. A's hops top out
    0.71-0.75 units over the ground (old: 1.58). Zero page errors, console errors or failed requests on live. Headless renders near
    19 fps, so bvhecctrl's 1/45 s step runs it slow: air times there mean nothing (verify's model covers them).
  - **Next**: the user retries both on two devices before sharing the link; a third live player (in Ground League) was on the channel
    during the test, and my test tabs may have shown up for them for a few seconds.
- **2026-12-19 (late night): live players meet again: TURN relay on Metered, pushed `c5e0991..89e6c6f` and deployed on the user's word.**
  Cloudflare Pages deployment **`a4cc3896-19e1-4477-96a0-1ecbe66da07b`** (https://a4cc3896.mvit-world.pages.dev, Production, `main`,
  from `89e6c6f`). Carries `cd281f2` (below) with `/api/turn` switched from Cloudflare TURN (needs a card) to Metered:
  - **`functions/api/turn.ts`** fetches `https://mvit-world.metered.live/api/v1/turn/credentials?apiKey=…` with the Pages secret
    `METERED_API_KEY` (Production, encrypted; never returned or logged), passes it through `readRelays` (TURN only, :53 dropped, up to 6
    URLs an entry) and returns `{ iceServers, ttl: 3600 }`, memoised an hour. Only pages of `https://mvit-world.pages.dev` and
    `https://*.mvit-world.pages.dev` (Origin, else Referer) get it; anything else is 403 + empty list (protects the 500 MB/month). No key,
    wrong key, cap reached (402) or Metered down: 200 + empty list, so clients play STUN only. `iceTransportPolicy` stays 'all'.
    Origin/Referer stop other websites, not a script that fakes the header: the real ceiling is Metered's monthly cap.
  - **Checks**: verify ALL CHECKS PASSED (relay filter, Metered `/api/turn` incl. strangers/no key/cap/down, client fallback); `tsc` clean.
    Live: `/api/turn` with no header or another origin is 403; from our page 200 with 4 relays (`turn:global.relay.metered.ca:80`,
    `:80?transport=tcp`, `:443`, `turns:…:443?transport=tcp`, all with credentials). Relay-only two-tab test
    (`scratchpad presence/two.mjs <live> relay 8`, tab B forced to `iceTransportPolicy: 'relay'`): ICE connected in 0.7 s, selected
    path **local relay/udp**, both tabs see each other from ~6 s for the whole run, zero page errors, console errors or failed requests.
  - **Next**: ask the user to retry the two devices (phone on mobile data + laptop); watch Metered usage in its dashboard for the first
    week. The `cd281f2` entry's "to finish" (Cloudflare key) no longer applies.
- **2026-12-19 (late night): live players not meeting, diagnosed; relay fix committed locally as `cd281f2` (not pushed or deployed: waits
  for the user's TURN key and go).** The user's two devices could not see each other.
  - **Root cause**: no working TURN relay since `b4be14e` (2026-12-15). `PEER_OPTIONS` was STUN only, because PeerJS's default relays
    (`eu-0` / `us-0.turn.peerjs.com`) have no DNS record (rechecked 2026-12-19: SOA only). Devices with no direct path (mobile data,
    carrier-grade NAT: the user's ISP hands one device different public IPv4s) never open a data channel. The guest then calls the hub
    `silent()` after 8 s, hops to the next channel and becomes a hub alone, and its probes back fail the same way. Both play alone,
    with no error shown. **Not** the classroom work: `setCampusAway(asleep)` is a straight rename of `arenaOn`, `asleep` is false
    outdoors, `LiveLayer` mounts, and the presence files are unchanged since `7324400`.
  - **Evidence** (headless Edge on live, `RTCPeerConnection` instrumented): two tabs on this laptop meet and render (name plates and
    bodies); the user's device on the same Wi-Fi (192.168.1.5, "Agilesh") connects within 0.3 s; a ghost hub-0 (registered, offers
    `EXPIRE`) spread players over channels 0-2 until probes regrouped them; a tab forced to relay-only ICE (a strict NAT) sees nobody
    for the whole run, and its probes die (it had no relay candidates at all).
  - **Fix** (`cd281f2`): `core/net/iceServers.ts` (STUN + relays from `/api/turn`, checked, port 53 dropped, cached near expiry, STUN
    only on any failure or in `vite dev`), `functions/api/turn.ts` (Cloudflare TURN `generate-ice-servers`, 24 h credentials,
    memoised 12 h, empty list without secrets; the token never reaches the browser). Campus channel and league rooms both use it.
    Verify ALL CHECKS PASSED (3 new); `tsc` clean; on a preview build with a stand-in relay, every game `RTCPeerConnection` carries
    STUN + the relay, and two tabs meet, zero errors.
  - **To finish (user)**: Cloudflare dashboard, Realtime, TURN Server, create a key; on the Pages project `mvit-world`, Settings,
    Variables and Secrets (Production), add `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` (encrypted). Then push + deploy, and rerun the
    relay-only two-tab check (`scratchpad presence/two.mjs <live> relay`) on live: tab B should see tab A.
- **2026-12-19 (late night): v1 demo live. Pushed `a5a425f..de66ecb` to `origin/main` and deployed on the user's word.** Cloudflare Pages
  deployment **`24f4a8b4-0f20-44dc-91dc-725d81f3a29d`** (https://24f4a8b4.mvit-world.pages.dev, Production, `main`, from `de66ecb`);
  https://mvit-world.pages.dev serves the same `index--PFXD5gg.js` as the local build; `/api/votes` still `kept: true`. Shipped: the
  campus teases, Bus Yard trips and tip jar (`0efee7b`, below) and the polish in `de66ecb`:
  - **Sheru Bhai's line** (`SheruLayer.tsx`, `.sheru-say`): anchored just over his mane (neck joint + 0.5 x `SHERU_SCALE`) and hung up
    from its bottom edge with a tail (`translate: -50% calc(-100% - 9px)`, no `center`), 190 px wide, slimmer padding. Checked
    headless from the red carpet, in the lounge and seated on the sofa: his face and aviators stay clear.
  - **Chai card** stacks (copy full width, button below) in the ⚙ drawer always and under 480 px on the Campus Board: 2 lines.
  - **Bus share**: "Get your friends to vote for <campus>" / "Gang ah <campus> ku vote panna sollu" under the race line: `?bus=<trip>`
    (`busLink`, `readBus`, `busArrival`: stood at that bus, facing it, its card up), the share sheet on touch, else the clipboard with
    "Link copied!", else a prompt.
  - **First-visit toast** "New: Last Bench Dodge at the Main Block doors 🏫" (Local "Pudhusu: ..."), once per device 4 s after arriving
    (`classNewsSeen`/`markClassNews`, key `mvit_world_class_news_v1`; entering the classroom marks it; off with `autospawn` unless
    `&news=1`, off in films). A title-only toast now wraps instead of truncating.
  - **Upright phones**: every tease card sits above the hero (`top: max(13.5rem, calc(51dvh - 10.5rem))`) instead of across the chest. A
    straight 3rem lift would have put it on the face. The bus card (taller, with the share row) ends at the hero's hairline on 390 x 844.
  - **Checked**: verify ALL CHECKS PASSED (2 new: the share link round trip and arrival, the copy); `tsc` clean; one headless pass on
    the preview (toast once, `?bus=pu` arrival, Copied, the stacked chai card in ⚙ and on a phone's board, tease placement upright,
    Sheru x 3) and a short one on live (the same desktop path + the lounge): **zero console errors**.
  - **Next**: watch the race and the Hype totals; V1.1 ideas below (PT Sir cameo, share card with the impact frame, ceiling fans).
- **2026-12-19 (late night): the pre-launch UI/spots pass, committed locally as `0efee7b` (not pushed or deployed: waiting for the
  user's go).** HTML only: no geometry, colliders, shaders or draw calls.
  - **Door teases** (`world/teases.ts`, `ui/CampusTease.tsx`, the Main Block card's classes): MVIT Auditorium (middle and east
    doorways), Hostel Dining Hall (its door at the veranda's east end), Department Labs (the grey door under the crimson stair),
    Central Library (the rear stair tower on the avenue), Hostel Block (across the east road from the avenue's end, facing
    hostel-1). Cards `open-<id>`.
  - **Bus Yard**: 10 buses (9 in the bays + 1 on the sand), so 10 trips in `TRIP_ORDER`: SMVEC (the bus on the sand, the first you
    meet), Mailam, Takshashila, SMVMCH, PTU (PEC), Pondicherry University, NIT Puducherry, SVCET, RGCET, ACET. CCET and SMV
    Arts/Pharmacy/Poly have copy and server cards and get a bus if the yard grows. Each card shows its place in the race
    (`racePlace`). Cards `bus-<id>`.
  - All 17 new cards are in `VOTE_CARDS` (29 cards, 421 of KV's 1000 metadata bytes), and the Campus Board's total and leaders now
    count the teases and the Main Block too.
  - **Buy Me a Chai** (`ui/ChaiJar.tsx`, `CHAI_URL`): "Made by a student", a new-tab link at the foot of the Campus Board (under the
    sneak peeks' votes) and in the ⚙ drawer (under the upvotes). Both voices.
  - **Checked**: verify ALL CHECKS PASSED (new section "Campus teases": free ground, walkable from the gate, no overlap with `SPOTS`
    or the Main Block tease, each card at its own bus, copy in both voices, the race, the link); `tsc` clean; `npm run build`. One
    headless pass on `vite preview` (no screenshot suite, at the user's request): the SMVEC bus card -> Hype -> 1 and "#1 of 10",
    the board's leaders show it, the chai link on the board and in ⚙ (`target=_blank`, `rel=noopener noreferrer`), the Local
    auditorium card on a phone: **zero console errors**. Not checked: a phone held sideways (the card uses the Main Block tease's
    short-landscape rules).
  - **Next**: the user's go to push and deploy.
- **2026-12-19 (late night): the classroom is live. Pushed `696b108..cdabb1e` to `origin/main` and deployed on the user's word.**
  Cloudflare Pages deployment **`87fc113f-419a-4e5a-bc3a-823f3955df33`** (https://87fc113f.mvit-world.pages.dev, Production, branch
  `main`, from `cdabb1e`); https://mvit-world.pages.dev serves the same `index-BDtGcVsH.js`, and the `ClassroomWorld` and `concepts`
  chunks match the local build byte for byte. Before: the side branches (`feat/ground-league`, `feat/trailer`, `feat/ux-polish`) hold
  nothing that main lacks, so nothing was merged; `tmp_refs/`, `tmp_hero/`, `tmp_audio/`, `tmp_shots/` are gitignored, untracked and
  not in `dist` (`dist/trailer.mp4` is the tracked teaser from `public/`). `tsc` clean; verify had passed on `219e702`, and only this
  file changed since. Live, headless (Edge): the tease at the Main Block doors -> Go to Class -> the hub -> the Digital Board (CSE,
  then MECH by its pill) -> the back bench -> caught -> the scorecard -> R retries; a phone upright (touch kit, bot) and sideways (the
  board in Local, the two-thumb kit): **zero console errors, page errors or failed requests**.
- **2026-12-19 (night): Last Bench Dodge playable end to end, the Digital Board live: Steps 4-7 committed locally (`41d7562` rules,
  `6940566` scene, `8bdf349` board, `219e702` HUD/touch/audio/shots; not pushed or deployed: the user tests on a phone via
  `npm run dev -- --host`).** Before them, `18fb121`: the entry cuts inside the closed room (dark `INDOOR_CLEAR`, the skin box,
  `classReady` only once the lens stands inside) and the board's card waits for `classSettled`.
  - **Step 5 (scene)**: `lecturerRig.ts` (three original lecturers on the guards' `guard-rig-15` program: senior in pale blue with
    spectacles, a maroon saree with jasmine, a young lecturer with a lanyard; chalk in the whistle slot, duster in the torch slot, a "!"
    mark), `dodgeFx.ts` (one instanced mesh, 96 max: telegraph dots, chalk, dusters, puffs, shadows, the notebook), `DodgeLayer.tsx` (the
    run in `session.memory.dodge`, keys, sounds, slow-mo knockout: the bench tips on its back legs, `setOwnFloor` up -> bare -> fallen,
    `knockoutShot` from behind the right-hand pair's back bench, `KNOCK_SAFE` keeps the fall clear of the scorecard). Telegraph dots
    fade out within 0.9 m of the lens (the arc ends on the player). Floor copies are padded 3 px against atlas bleed; the fallen
    shadow is soft (`FALLEN_SOFT`) and verify proves it fades inside the patch. 9 calls max for the dodge on top of the room's 4.
  - **Step 6 (board)**: `core/data/concepts.json` (CSE, IT, AI&DS, ECE, EEE, MECH, CIVIL; 5 each, General + Local) behind
    `ConceptRepository` (`conceptBoard` in `data/index.ts`: swap one line for an API). Daily turnover at the press hour, the player's
    department first (Visitor -> CSE), pills + arrow keys; `setClassScreen` repaints the in-room screen (pills, subject, title, gist)
    in the same voice, kept through texture refreshes.
  - **Step 7 (HUD, touch, audio)**: `DodgeHud.tsx` touch kit (upright: lean | duck | lean bar with the notebook above; sideways:
    leans under the left thumb, duck + notebook under the right; pointer capture, released on up/cancel/unmount), toasts (close one,
    blocked, wave, notebook ready, the knockout), touch hint, score panel (top-right when sideways, so the "!" stays clear), scorecard
    with close calls / saves / wave reached, PB (`dodgeBest.ts`) and instant Retry (R / Enter). Music: `class` mode (day track,
    1100 Hz low-pass) punched into `chase` by `classroomMusic()` at score 20 or the third lecturer; App subscribes to that answer only.
  - **Measured**: verify ALL CHECKS PASSED on each commit (Step 6 checked from an exported snapshot of the index). `npm run shots --
    class`: tease, curtain, door, board (+ Local), bench (bot) and knockout on phone / landscape / desktop, 0 overlaps;
    `gpu-classroom` (Smooth, 950 x 426, bot mid-run): 60 fps, GPU 3.1 ms/frame, 7 calls. `music-class` (low-pass 1100) and
    `music-class-rush` (chase).
  - **Tuning knobs** if the phone test says too hard / too easy: `rules.ts` `DODGE` (`gap` 1.55 -> 0.62 s between throws, `windup`
    0.95 -> 0.5, `fullAt` 60 s to full pace), `WAVES` (10 / 25), `COVER` (15, 2 charges); `classMusic.ts` `RUSH`.
  - **Next**: the user's phone test; then V1.1 (PT Sir cameo, share card with the impact frame, ceiling fans turning).
- **2026-12-19 (late): tones, light and contact shadows matched to the clip (`c571fa5`, local; not pushed or deployed). Step 4 waits for
  the user's green light.** The user found the pass below washed out. Tones were sampled from the clip's frames (median colours per
  surface; script idea: crop regions of `ffmpeg` stills and of `tmp_shots`, compare) and matched within ~10%: walls ~147-164 lum
  (clip 155-165), desk tops ~155-170, under the desks ~35 (clip 35). How: `classroomPalette` (warm sun `[62, 58, -10]` 1.4, fill
  `#f3ede5`/`#a69f96` 2.6); `bakeDaylight` in `buildClassroom.ts` multiplies the solid and own meshes' vertex colours (window-side
  falloff, front corner, the window wall against the light, contact near the floor, warm shade); the floor print (atlas `floor`,
  `textures.ts` now imports `BENCH`/`PODIUM`/`ROOM` from the layout) is slate cement with a pool under every desk and bench and dark
  wall/podium edges; colours in `ROOM_COLOURS`; print emissive 0.1. Poster `POSTER` z 3.95, 0.9 x 1.125 m from 1.42 m. Short landscape
  hides the hub badge's hint. Note for Step 5: the player's bench's pool is painted on the floor, so it stays put when the bench tumbles.
  Verify ALL CHECKS PASSED, `tsc` clean, `npm run shots -- class` 15 / 15 PASS, 0 overlaps, compared side by side with the clip.
- **2026-12-19 (evening): the classroom's visual and HUD pass (`3764d83`, local; not pushed or deployed). Step 4 is on hold until the
  user has looked.** The user's phone test of Step 3: the UI and the room felt like another game. Fixed against the clip's frames:
  - **Room**: cream walls (`#f5e4d0`), ceiling 3.75 m, polished grey cement floor as a print (atlas `floor`, the windows' daylight painted
    across it), concrete podium; the right wall one long bank of dark grilled windows (`WINDOWS` 0.75-4.45 and 5.05-9.35 either side of
    the pillar, sill 0.9, transom 2.62, head 3.22, ventilators above the transom), soft daylight + sky beyond (atlas `outside`, `sky`),
    narrow gathered denim curtains in the **glow** mesh (atlas `curtain`: backlit cotton); open desks and benches on charcoal tubes,
    light laminate tops, off-white backrests, 5 muted terracotta (`TERRACOTTA`); open teacher's table; black projector. Palette: sun from
    the windows and behind the students (`[70, 50, 30]`) so the front and door walls get light; neutral bright hemisphere.
  - **Digital Board** on the front wall, left of the chalkboard (`DIGITAL_BOARD.x -3.0`, faces +z; the chalkboard moved to x -0.15,
    whiteboard 2.28, notice 3.06; `LECTURER_WALK.x0` -1.9). The **hub** (`ClassView 'door'`, `doorSpec`) now stands behind the back
    bench on the line from the board through the player's seat (`HUB_EYE`), since nowhere near the door sees both; the rows moved forward
    (`BENCH.z0` 2.65, pitch 1.03) so that view fits a phone held sideways. The board view looks at it square on from the rows.
  - **UI** in the outdoor HUD's language, no colours of its own: hub title = `.hud-loc` badge; choices = the HUD's glass chips with
    `[1]` `[2]` `[Esc]` tags and line icons, Back Bench = the crimson `.hud-action` look; Back = `.hud-chip`; cards and the tease =
    dark glass with a crimson edge; the tease's Go to Class = crimson action, hidden while the HUD's own GO TO CLASS spot action is up
    (`onGo` optional); the curtain = two obsidian halves on a crimson | gold seam around a large place badge. `?curtain=class|league`
    holds the curtain shut for shots.
  - Still 4 calls; Full 4,314 / Fast 3,296 triangles (76.4%). Verify ALL CHECKS PASSED; `tsc` clean; `npm run shots -- class` 15 / 15
    PASS, 0 overlaps (new: `class-tease-far-phone`, `class-curtain-phone`, `class-curtain-desktop`), viewed against the clip.
  - **Next**: the user's look; then Step 4 (`rules.ts` and the perfect-bot check) as planned below.
- **2026-12-19: Last Bench Dodge + the classroom, Steps 1-3 committed locally (`aecc890`, `b2de00c`, `1f616dc`; not pushed or
  deployed: the user tests on a phone first via `npm run dev -- --host`).** A
  chalk-dodge mini-game in a stylized MVIT classroom (refs: `tmp_refs/Mvit_classroomV.mp4`, `tmp_refs/last_bench_dodge_idea.mp4`; we take
  only the mechanic from the second, never its look or characters).
  - **Swap**: a `hibernate` plugin like Ground League, but with the **indoor shell** (`hibernate: 'indoor'`: the campus hides completely,
    sky included, 0 calls) and the player **never moves**: the capsule waits at the Main Block door (`immersive: true`), `cameraShot`
    (cut, under the curtain) takes the camera into a lazy-loaded room, and a seated `heroCrowd` clone plays the part. Leave = curtain,
    `cameraShot` null, the campus wakes exactly as it was. App's `arenaOn` is split into `asleep` (any scene of its own) and `leagueOn`.
  - **The user's five additions (2026-12-19), designed in from the start**:
    1. **3-way dodge**: Left / Right / **Duck** onto the desk (S / Down; swipe down or the centre-down button). `rules.ts` poses L, C, R,
       D; throw kinds: low lobs (land on the desk: hit C and D, lean out), high straight throws across lanes (hit the upright poses, duck
       under). Verify plays generated waves with a perfect bot at 30 and 60 fps: one safe, reachable pose for every throw, always.
    2. **Notebook Cover**: unlocks at score 15, 2 charges a run, Space / a thumb button; a short block window with a chalk-puff
       deflection. Solvability never relies on it. The notebook is one more instance in the chalk mesh (0 calls); the hero raises it on the
       carry arm.
    3. **Digital Board ("Concept of the Day", by department)** on a side wall. Entering class lands on a **hub shot** (from the door):
       tap the board (or its chip) for a `cameraShot` glide onto it, or the back bench for Last Bench Dodge. The text is a DOM card laid
       over the board (crisp, 0 calls) with department pills; the 3D screen shows the same title in a region of the room's print atlas
       (`proceduralTexture`, 0 calls). Data: a local mock JSON in `core/data` behind a repository interface (an API can replace it later),
       `{ general, local }`, seeded by the day, every department covered (verify).
    4. **Main Block entrance**: no "Opening Soon" tease exists in the code yet (checked): build it as HTML only (a tease card with a
       `HypeVote` on a new vote card, added to `VOTE_CARDS`) plus a **"Go to Class"** chip beside it, from a new spot at the door. No
       campus geometry, so the campus Fast share (89.1%) doesn't move.
    5. **Portrait + landscape + laptop**: no orientation lock for the classroom (the league's landscape lock stays league-only). One pure
       `classroomFraming(state, aspect)` (hub, board, dodge upright / lean / duck, knockout), shared with verify, which projects the
       chalkboard, the lecturers' walk, the player's head in every pose, the throws' warnings and the board onto 9:19.5, 19.5:9, 16:9 and 4:3
       and fails if any leaves the picture or sits under a control. Touch: landscape two thumbs (left: lean; right: duck and notebook),
       portrait one thumb (a bottom bar of lean, duck, lean, with the notebook above); drag to lean and swipe down to duck anywhere;
       pointer-down; `npm run shots -- class` checks overlaps in both orientations.
  - **Budget** (estimate): about 13-16 calls at peak, 0 shadow calls, 0 campus calls, roughly 22-28k triangles Full. The five additions
    add no draw calls. The campus Fast/Full check doesn't change (the room is not in the campus scene); the room gets its own 90% check.
    Smooth at 60 fps is to be measured with `gpu-classroom` shots, not assumed.
  - **Build order**: (1) `arenaOn` split + indoor shell; (2) entrance tease, "Go to Class", plugin stub, curtain swap into an empty room
    box, `classroomFraming` with the hub, board and dodge shots per aspect; (3) the room 1:1 from the clip (desk height for the duck, the
    digital board, print atlas), budgets in verify; (4) `rules.ts` (L/R/D, throw kinds, cover, waves) and the perfect-bot check;
    (5) the dodge scene (lecturers, chalk, hero poses, tumble, camera); (6) the Digital Board (concepts JSON, repository, DOM card, pills,
    zoom); (7) HUD and touch for both orientations, copy, audio (`class` mood into `chase`), scorecard and best score, shots.
    V1.1: duster, PT Sir cameo, share card with the impact frame, fans.
  - **Step 1 done (uncommitted)**: `ActivityPlugin.hibernate` is now a `CampusShell` (`'skyline' | 'indoor'`, `campusScene.ts`
    `CAMPUS_SHELLS`); Ground League says `'skyline'`. `setHibernate(shell | null)` saves the picture once on falling asleep, can change
    shell while asleep, and keeps zoned props hidden as before. `CampusWorld.hibernate` takes the shell. App: `shell` / `asleep` /
    `asleepRef` (campus asleep: people and layers unmounted, no spots, PT Sir, selfie, live cards or wish arrival, `setCampusAway`, the
    campus HUD hidden) and `leagueOn` / `leagueRef` (night palette, `ARENA_SHADOW`, LeagueHUD, the arena's touch kit, team colour, Shoulder /
    Eyes, league music and crowd, HUD editor, the lobby; the plugin `Overlay` is hidden only for the league now). An indoor scene gets no
    world ambience (`worldScene` null) until the classroom brings its own. Verify: 4 new checks (per tier, the indoor shell draws no
    campus mesh, view or shadow, after a detail pass, a lamp-lit palette and a shell change; waking restores the exact picture); ALL CHECKS
    PASSED (354); campus unchanged (45 / 41 calls, Fast 89.1% of Full); `tsc` clean. Committed `aecc890` after `npm run shots -- league`
    (league-player, league-hud-phone, league-desk PASS and look right; the batch's first shot sometimes fails with GL_INVALID_VALUE
    warnings on the Intel HD 520, and did so on a clean `696b108` too: a pre-existing flake, rerun it alone).
  - **Step 2 done (`b2de00c`)**: `core/classroom/`: `classroomLayout.ts` (the room's frame: x across, door wall at -4, windows at +4; z
    from the front wall 0 to the back wall 10; placed at `CLASS_ORIGIN` [0,0,-40], well under the campus; poses up/left/right/duck,
    benches 3 x 6), `framing.ts` (the pure solver: `classShot(view, aspect, touch, pose)` for door / board / bench, safe rects per screen
    kind, one bench lens per screen so a lean never zooms), `classroomState.ts` (view, pose, ready stores), `classroomPalette.ts` (a fixed
    10:30 class), `classroom.tsx` (plugin `classroom`: arena kind with empty `teamSizes`, `immersive`, `hibernate: 'indoor'`), lazy
    `ClassroomWorld.tsx` (cameraShot from the solver, invisible tap targets on the board and back bench in the door view, `cutOut` on the
    way out). `cameraShot.cutOut` makes the return a cut, not a glide. Entrance: spot `classroom` at the Main Block glass doors
    (`CLASS_DOOR_SPOT`), the `MainBlockTease` card (Opening soon + `HypeVote` on `main-block-interiors` + a Go to Class chip), the
    curtain in a class colourway. Overlay: door view title + Digital Board / Back Bench / Leave buttons (both orientations), Back chip,
    placeholder cards. Keys 1 / 2 / Esc. `?play=class&class=board|bench` for shots. Verify: plugin shape, spot, vote card, the framing on
    7 screens with a real camera projection (lens in the room, clear of furniture, door choices in plain sight, board card room).
  - **Step 3 done (`1f616dc`)**: the room from the clip, `buildClassroom.ts`, four meshes and four calls: `class-solid` (campus surface
    shader: shell, podium, skirting, chalkboard frame and tray, whiteboard / notice frames, tube battens, the half-glass door (closed),
    switchboard, poster frame, window frames, grilles with diamonds, navy curtains on rods, the Digital Board's bezel, pillars, 4 fans,
    projector, the teacher's table, 17 desks and benches), `class-print` (Lambert: chalkboard with Unit 3 Stacks & Queues, Ratan Tata
    poster as a stylised portrait + quote, notice board, whiteboard, timetable, door glass), `class-glow` (unlit: tube lights, daylight
    beyond the windows, the Digital Board's screen), `class-bench-own` (the player's back bench, middle column, its own frame at
    `ownAt` for the tumble). One atlas, `getClassroomTexture(hi)` / `CLASS_ATLAS` in `textures.ts` (1024 Full, 512 Fast). Full 4,956
    triangles, Fast 2,552 (51.5%); Fast drops the grilles' fine bars and diamonds, the curtains' folds, the desks' rails. Verify (per
    tier): 4 calls from every framing shot, no lights, no shadows, Fast <= 90%, atlas rects apart. ALL CHECKS PASSED; `tsc` clean;
    `npm run shots -- class` 12 / 12 PASS, 0 overlaps (tease, door, board, bench on phone, landscape, desktop), viewed.
  - **Next (Step 4)**: `core/classroom/rules.ts` (poses L/C/R/D, throw kinds low lob / high straight, Notebook Cover from 15 with 2
    charges, waves 1 -> 2 -> 3 lecturers) and the perfect-bot solvability check at 30 and 60 fps; then Step 5 (lecturers on the guard
    rig, chalk instances, the seated hero clone on `class-bench-own`, tumble, the bench camera's poses). The user wants to try the room
    on a phone first; fold their notes in before Step 4. Still not pushed or deployed.
- **Morning, 2026-12-19: the hero's neck, redone (`f92f641`); the overnight batch pushed and deployed.** The user's reference
  (`tmp_hero/neck_ref.jpg`, gitignored) showed the overnight neck still wrong: a jaw-sized block on a flat ledge above the collar, a dark
  triangle in front, a severed pinch from the side. Cause: the head's lowest rings were measured from rows where the side view holds the
  collar's back and the front view the collar's points.
  - `scripts/hero-atlas.py`: the head is measured to the jaw's angle (row 272); the chin slopes back to the throat (rows 289-302); a
    near-round neck (half-width 4.5 cm, a touch wider at its base) drops inside the collar. The torso's top ring hugs the neck (4 mm) at
    the sides and back and sits inside the throat in front, so the throat shows in the collar's V; the shoulders slope out from it.
    Neck and V painted one skin tone (between the side view's neck and the face's), following the jaw's line; the collar's top coloured
    from front and back only (shirt, not the side view's neck); the torso's cap shirt-coloured; the head's gamma lift covers its 2 px
    margin (it left a dark seam at the nape). `heroShape.ts` gains `neck` and `collar` (ring indices).
  - `heroRig.ts`: the neck's rings and the V's front get outward normals tipped up 0.4 (`NECK_LIFT`), the collar ring straight out: the
    smoothed normals had tipped the crease down (dark) and lit a rim round the cap. Measured on the front close-up: neck 60 / V 62 (was 57
    against 90).
  - Same budget: 2,588 hero triangles (cap 2,600; a first try at 2,648 failed verify, so two rings went). Verify: ALL CHECKS PASSED (350);
    worst view 45 calls Full, 41 Smooth; Fast 89.1% of Full.
  - Shots (viewed, zero console errors): new close-ups `neck-front`, `neck-045`, `neck-side`, `neck-rear` (`?shotfov=5&shotaim=0.43`,
    Player.tsx `SHOT_LENS`), `selfie-preview-wide` (+photo), `selfie-desk-stick`, `vip-sofa-selfie-night`, `hero-front`, `-side`, `-noid`,
    `-wear-front`, `-hat`, `-seat`, `-walk-1`, `-kick-1`. `tmp_shots/neck-compare.jpg`: the reference's expected front and side beside ours.
  - Pushed `0e9e3c5..f92f641` to `origin/main` (the six overnight commits and this one), on the user's word. Deploy (`npx wrangler pages
    deploy dist --project-name=mvit-world --branch=main`): **deployed** from `f92f641` (deployment
    https://1a0b17a6.mvit-world.pages.dev); live https://mvit-world.pages.dev serves the three loops and the new atlas (byte sizes match).
  - **Next**: if the user sends an audio volume or loop tweak after listening, it's all in `src/core/audio/musicManifest.ts` (gains,
    cues, fades, dips) or `scripts/music-loops.py` (re-cut). The first shot in a `shots` batch sometimes catches the loading screen: run
    it again, or put another shot first.
- **Overnight, 2026-12-19: the hero's neck, the gazebo walks, Sheru Bhai's VIP lounge and the adaptive soundtrack.** Four commits on `main`:
  `7ea2025` neck, `f0d5117` walks, `c10e448` lounge, `217940e` soundtrack (and this handoff after them). **Not pushed, not deployed**, as
  the user asked: test fresh first (`npm run dev -- --host`, or `npx vite build && npx vite preview --host`). Each commit: `tsc`, and
  `npm run verify` all pass (the last run: Full worst view 45 calls / 81,545 triangles, Smooth 41 / 72,680, Fast at 89.1% of Full).
  - **Neck (`7ea2025`)**: the dark band at the collar in a close selfie came from the generator: the torso's top ring (row 296) caught the
    beard in the side view, so its cap made a ledge with a dark pinch under it. `scripts/hero-atlas.py`: the head ends at the chin (row 298),
    the torso starts below it (302), and the head continues as a neck tucked inside the collar (three rings, inset from the torso's).
    `hero-atlas.webp` and `heroShape.ts` regenerated (re-running the old generator reproduced the committed files exactly first).
    Shot: `tmp_shots/selfie-preview-wide-photo.jpg` (clean); also `hero-side`, `hero-135`, `hero-wear-all` viewed.
  - **Gazebo walks (`f0d5117`, `build/gate.ts`)**: the curved path behind the dome was an island in the lawn, the walk from the corner
    steps ended square against the angled step (a lawn wedge) and ran short of the plinth, and the arch slabs read as a broken path. Now
    the walk runs from under the inner step to under the plinth through the ring path, a flare joins it to the step's whole width, and a
    colonnade walk runs round under the arches and eases back into the ring at both ends (one colour, `WALK`). Trees unchanged. Drone
    shots: `?zoom=N&dpitch=N` (AGENTS.md); `gazebo-drone`, `gazebo-drone-wide`.
  - **Sheru Bhai's VIP lounge (`c10e448`)**: he moved into the round gazebo and lounges on a velvet two-seater (gold feet, bolsters,
    tufted cushions) facing the carpet, a gold-trimmed marble coffee table with two samosas and two chai glasses before it, and a lamp
    under the dome. The car and the locked Petition Box stay at the corner steps; the red carpet (gold edges) now drapes up the steps,
    across the walk and the plinth to the table. Bodyguards: one just outside the front column, one at the sofa's end; the carpet is clear.
    - **The open cushion** is a seat (`vip-sofa`): E / Sit there; seated, the overlay offers **Selfie** and **Make It Rain**, and the
      selfie works seated (the lens turns with the seat; the other benches still put the phone away). Near him the selfie HUD offers the
      rain too (E). The rain fans out under the dome and settles on the floor and steps.
    - **The lamp** is no light (Hemisphere + Directional only still): a lamp-pool instance on the floor and a `uWarm` term in the rig and
      hero shaders near it (`loungeWarmth()`), so night sofa selfies pop (`vip-sofa-selfie-night-photo.jpg`).
    - Sheru's seated pose: `SHERU_SEATED` in sheruRig.ts (hips, lean, legs), hands re-solved (`ARM_REST` on the arm, `DRAPE` along the
      back; every gesture within 2.2 cm, verify allows 6).
    - Verify: the carpet runs unbroken and walkable from the steps to the table (52 points), the sofa, table, box and guards are solid,
      the open seat is 0.80 from him and the sofa faces the carpet; the generic seat checks cover the sofa seat (drawn, "Sit", room to
      stand, a clear camera on 7 screen shapes).
    - Shots (viewed): `vip-corner-day`/`-night` (the steps from the plaza), `vip-lounge-day`/`-night`, `vip-rain-phone`, `vip-sofa-seat`,
      `vip-sofa-selfie`, `vip-sofa-selfie-night` and `-rain` (+ `-photo.jpg`). GPU on Smooth 950 x 426 inside the lounge (`gpu-vip`):
      GPU 8.1 ms/frame, 34 calls (35 with the rain), 29 programs. Today's laptop showed 51-54 fps from OS "other" time spikes, the untouched
      `gpu-gate` the same (51 fps, GPU 7.4 ms), so not the lounge.
  - **Adaptive soundtrack (`217940e`)**: the three Suno tracks (raw in `tmp_audio/`, now gitignored with `tmp_hero/`) cut by
    `scripts/music-loops.py` (re-runnable): tempo by an onset comb, loop ends by self-similarity at whole bars, sample-exact by
    cross-correlation, a 0.25 s seam crossfade, padded 0.2 s each side with the loop's own ends (so an mp3 decoder's delay changes nothing),
    two-pass loudnorm to -16 LUFS / -1.5 dBTP, 44.1 kHz stereo mp3:

    | file | from the raw track | tempo | loop | size |
    |---|---|---|---|---|
    | `public/audio/day.mp3` | track3-day 65.47-115.94 s | 95.09 BPM | 20 bars, 50.47 s | 597 KB (96 kbps) |
    | `public/audio/night.mp3` | track2-night 28.81-80.41 s | 93.01 BPM | 20 bars, 51.60 s | 610 KB (96 kbps) |
    | `public/audio/chase.mp3` | track1-chase 19.90-65.49 s | 126.3 BPM | 24 bars, 45.59 s | 630 KB (112 kbps) |

    1.84 MB in all, fetched only after the first tap or key. The chase track is syncopated (3+3+2 kicks): its tempo came from the 7.56 s
    phrase repeat, not the beat. Each seam measured: spectral novelty at the seam within the track's own (31st-77th percentile), the
    sample step there within the raw track's at those points (a drum hit lands on the cut).
    - **Which plays when** (`musicManifest.ts`, one place for paths, gains, loop points, cues, fades, dips): day by day; night for the
      title, golden hour/dusk (from 16:15) and night; **inside the gazebo** the night track behind a 1.5 kHz low-pass (new mood `lounge`,
      any hour); PT Sir's chase and lap on the chase track; on his patrol (Conduct < 50) the chase track low-passed to 650 Hz and low, so a
      chase opens the filter on the same song; Ground League: the chase track low under its crowd (new mood `league`; it was silent).
    - **Moves**: 3.5 s equal-power between moods, 0.5 s punch-in to a chase, 2.5 s cool-down, the campus track resuming on the beat it
      left. **Dips**: a student's card 30% (held while open), Sheru's lines 28% (2.8 s), the Christmas bell 33% (~2.4 s), the shutter 30%
      (0.9 s) (`musicDuck.ts`). **Breaths** between cycles: supported per track (`breath`), off.
    - **Safety**: nothing fetched before the first gesture or while muted; decoded on demand (two calm tracks plus the chase, pinned, so a
      chase never waits on a decode); paused on a hidden tab, mute or volume 0 and resumed in place; the ⚙ music volume and the mute switch
      as before. The synth (`soundtrack.ts`, unchanged songs) plays a mood if its file fails, after 2.5 s of silence if it is slow, or with
      `?music=synth`. Levels trimmed to the synth's (both about -29 dBFS at the default volume).
    - Checked: verify (files and sizes, whole-bar 30-60 s loops, the mapping, the fades, the dips); shots `npm run shots -- music-`
      (title, day, night on a Smooth phone, lounge, chase, synth, muted: each its loop playing, no console errors); a headless run through
      every move (`?musicdebug=1`: `window.__music()`, `__musicSet()`, `__musicDuck()`): silence then the day, the chase on the record at
      once, the day back at its beat, the dusk crossfade, the lounge's filter, a duck, a hidden tab paused and resumed at 8.19 s, and with
      night.mp3 refused (404) dusk falling back to the synth.
  - **Not checked**: anything by ear (headless runs muted: the seams, the levels against the sound effects and the mix under Ground
    League's crowd need listening); a real phone (iOS's audio unlock, memory with two decoded tracks, Safari's mp3 decoder delay, which
    the padding should absorb); Sheru's seated pose and the sofa up close from every side; night sofa selfies on a phone.
  - **To test in the morning**: walk to the gazebo from the main gate (left along the road), up the carpet; sit beside him (E), Selfie,
    Make It Rain; dusk and night there (`?time=20:30`); listen: the title, the day, 16:15 crossfade (`?time=16:14`), the lounge, a chase
    (`?autospawn&pt=chase`), Ground League; mute and unmute, switch tabs. Then say "deploy" or "push" when happy.
  - **Next**: tune by ear (track gains and cue levels in `musicManifest.ts`; loops re-cut with `python scripts/music-loops.py`); maybe a
    lamp-shade glow sprite under the dome if night shots want more; then the deploy, on the user's word.
- **Selfie Mode and Sheru Bhai's VIP corner: the plan, approved by the user 2026-12-18.** Build order: Phases 1-3 (Selfie Mode) first, the
  user tests on a phone (`npm run dev -- --host`), then Phases 4-7 (the VIP corner). The user's decisions:
  - **Capture** without `preserveDrawingBuffer` (a full-screen copy every frame, and changing it means a new canvas and every program again):
    on the shutter, `gl.render()` then `drawImage(gl.domElement)` in the same task (the drawing buffer is still there until the browser
    composites; the reel recorder reads frames the same way). The buffer is small on Smooth (950 x 426 x 0.85), so the shutter's one frame is
    drawn at a raised pixel ratio (long edge up to 1920) and set back, under the flash. AdaptiveResolution pauses while Selfie Mode is on.
    Never through a render target: three tone-maps and converts to sRGB only on the screen's framebuffer, the colours would be wrong.
  - **Share** in two taps (iOS asks for a fresh gesture: the JPEG is ready before the Share tap); in-app browsers (WhatsApp, Instagram)
    get the picture as an `<img>` with "long-press to save". Frames: Wide, Square and Story (9:16, the photo as a card), for Status and
    Stories, since phone players hold the phone sideways; looks: Clean, Stamp (a subtle MVIT World corner) and Polaroid.
  - **Camera**: its own `selfie` rig in Player (not in the V cycle): arm's length in front of the face, to the hero's left (the P arm holds
    the phone), the hero turned to the lens, the background what the player was looking at; drag orbits and tilts, Arm / Stick reach.
    P on a keyboard, 1-3 poses (Chill, Wave, Flex), Space or Enter the shutter, Esc out. Not in Ground League, on a seat, in a cut-scene
    or a PT Sir chase.
  - **Sheru Bhai (Phases 4-7)**: procedural on the guard rig, approved: Sheru and two bodyguards in one rig mesh with the guard's 15 parts
    and material name (whistle, torch and the marks' parts become the bodyguards), so one draw call and no new program. A lighter Smooth
    build (Fast is at about 89% of Full against verify's 90%). Car on the plaza paving by the kerb, not on the gate road; carpet,
    stanchions (`ctx.thin`) and the locked Petition Box at the gazebo garden's entrance gap (about -26.9, 29.8); the garden and its walls
    unchanged. Runs **alongside Christmas** (not a season that replaces it). Make It Rain is cosmetic (never coins, attendance or conduct),
    one instanced draw call, 3D so it is in the selfie. Sheru turns and poses when a selfie is taken near him. Reference pictures:
    `tmp_hero/` (the user's Sheru turnaround and the gazebo corner screenshot).
  - **Phase 8**: `npm run og` stays the campus picture (crimson golden hour or blue-hour Nightfall), not a Sheru selfie.
- **Phase 8 and the deploy, 2026-12-19: commit `cb4ad08`**, on `main`; **pushed and deployed** 2026-12-19 with everything since `c807853` (Pages
  deployment 25f6332c; the live bundle `index-BnPxlsKo.js` matches `dist/`, the live og-cover.jpg checked byte for byte, Sheru's code in it). The user tested Selfie POV and the VIP corner on a phone
  ("look awesome") and asked to refresh the link preview, then push and deploy everything (`2247e4a` Selfie POV, `fb21e1b` Sheru Bhai).
  - **Link preview**: `npm run og` re-rendered with its defaults (blue hour 19:20 over the gate: the crimson rotunda and the lit Red Glass
    Tower right of the title, the Buddha courtyard below), the campus picture as decided, not a Sheru selfie. `public/og-cover.jpg` and
    `.png` (1200 x 630), viewed. `npm run og` builds before it writes the cover, so `dist/` was rebuilt before the deploy.
  - **Polish**: the bodyguards' suits are dark charcoal (`SUIT` `#2b2d33` in sheruRig.ts, was the aviators' near-black), so they keep their
    shape at night (`vip-corner-night` viewed). **Not done**: the hero's thin dark band where the neck meets the collar in a close selfie.
    The head's bottom rings tuck in under the torso's collar ring (heroShape.ts, generated by `scripts/hero-atlas.py`: do not edit by hand),
    so the fix belongs in the generator and its atlas, not a quick edit.
  - Checks: `tsc`; `npm run verify` all pass.
- **Sheru Bhai's VIP corner (Phases 4-7), 2026-12-19: commit `fb21e1b`**, on `main`; pushed and deployed 2026-12-19 (25f6332c). The user to test on a
  phone (`npm run dev -- --host`): walk to the gazebo garden's front steps (from the main gate, left along the road).
  - **The corner** (`vipCorner.ts` data, `build/vipCorner.ts` static props, in the courtyard and vehicles chunks, so no new draw calls): a red
    carpet up the steps between eight brass stanchions with velvet ropes, a gold drum podium, the locked brass Petition Box on a stand left
    of the steps, and his boxy pearl-white car with a gold grille, trim and rims on the plaza paving by the kerb (0.73 off the road).
  - **Layout change from the plan**: Sheru does not stand at the head of the carpet. There he blocked the steps' way into the garden (verify's
    gazebo check failed). It is a reception line now: Sheru on his podium just right of the carpet's head, one bodyguard across the carpet,
    the other at his shoulder. You walk the carpet up between them; Sheru is 1.1 from that lane.
  - **The rig** (`sheruRig.ts`): Sheru (white lion, cream three-piece suit, gold chains and medallion, black aviators with a gold rim, watch,
    ring, white shoes) and both bodyguards (black suits, shades, earpieces) as ONE mesh on the guards' program (`guard-rig-15`, no new
    program), 1,920 triangles Full, 1,328 Smooth (no chain links, whiskers, tail or mane tufts).
  - **What he does** (`SheruLayer.tsx`): the boss's stance, a royal wave as you come up (within 7), the aviators adjusted now and then, head
    and body turned to you; the bodyguards' heads follow you, else scan the plaza. **Selfie with him** (within 6): he turns to the lens and
    strikes thumbs / point / arms folded / aviators, the next one at each shutter, the aviators' glint flashing; a selfie line follows once
    the camera comes down. **His lines** (`copy.sheru`, both voices) by turns every 6.5 s within 9, in a gold-edged HTML card (`.sheru-say`):
    never in a photo, hidden while the selfie is out.
  - **Make It Rain** (spot 'rain', E or the action button by him; `sheru.ts`, `rainMesh.ts`): his right paw flung up, 56 golden passes and
    coupons thrown out over the carpet, fluttering down to lie on the steps and fading; 3.6 s, then 8 s before he throws again (a "reloading"
    toast). One instanced draw call while it plays, 3D, so it is in a selfie. **For show only**: no coins, attendance or conduct.
    **Petition Box** (spot 'petition'): a toast, "locked". `?rain=0.4` holds a burst mid-flight for shots.
  - Checks: `tsc`; `npm run verify` all pass, with a new Sheru Bhai section (one mesh on the guards' program, gestures solve, Smooth lighter,
    the rain's call and cooldown, the corner's car, solids and lane), Sheru (per tier) and the rain counted in every view's budget (Full 45
    calls, Smooth 41; Fast 89.3% of Full, was 89.5%). Shots (`npm run shots -- vip`, viewed): `vip-corner-day`, `vip-corner-night`,
    `vip-rain-phone`, `vip-selfie`. GPU on Smooth 950 x 426 (`gpu-vip`, `gpu-vip-rain`): 60-61 fps, 31 calls, 32 with the rain, GPU 11.1-11.4 ms,
    29 programs either way.
  - Not checked: a real phone; the bodyguards' heads read as blocky boxes close up in a selfie; the reduced-motion path (the passes simply
    lie on the ground) only by reading the code.
  - Next: done; the user tested it on a phone and it went live with Phase 8 (`cb4ad08`).
- **Selfie POV upgrade (the user's phone test of `a3dc6db`), 2026-12-19: commit `2247e4a`**, on `main`; pushed and deployed 2026-12-19 (25f6332c). The user:
  the preview, Stamp, Polaroid and Story look right; the arm held out to the side with a black phone read as someone else filming, and got
  cut off in Square and Story; Flex's elbow stuck out into the people beside; the guards' cones showed in Polaroids.
  - **The lens is the phone now**: no phone mesh (`heldPhoneGeometry` removed), 0.74 from the face (Stick 1.08, wall pull-in down to 0.4),
    a wider lens (64 degrees on a wide screen, 78 upright), a little high (0.3 rad, drag 0.02-0.6). The view is solved so the face lands on
    `SELFIE.place` (-0.5, -0.36) on a wide screen, (-0.3, -0.42) upright: the hero low in the bottom-left corner, the campus in the rest.
  - **The arm runs out of the bottom of the picture**: AvatarKit takes the lens into the hero's frame and `selfieArmTarget()` picks the point
    the stretched arm (0.5 units) reaches on a ray just past the bottom edge (below the shoulder's side, further down if it cannot reach);
    `selfieArm()` in heroRig.ts turns the shoulder to it in closed form (swing to its height, twist to its bearing).
  - **Flex** keeps the elbow by the body (0.11 out from the shoulder, was about 0.24, the upper arm no longer level), fist up in front.
  - **Game marks step out of a selfie** (`selfieHidesOverlays()`): the guards' cones, Oru Kal's ring and chevron, an errand's beacon, the
    papers' NEW EDITION flags, while `selfieRig.shown > 0`.
  - Checks: `tsc`; `npm run verify` all pass, with the selfie checks rewritten: the face on its place within 0.0000 at every bearing,
    height, reach and screen shape; the palm never in the picture (at most y -1.14 on screen, every pose, 4 screens, 3 bearings, 3 heights,
    3 reaches); Flex's elbow. Shots `npm run shots -- selfie` (9, all pass): side wave, upright flex, desk stick, the three previews and
    photos, `selfie-gate-cones` vs `selfie-gate-follow` (the cone round the player in Follow, none in the selfie), the HUD chip. The shots
    harness now reports a page that never shows its canvas (and saves what it showed) instead of stopping every later shot: the laptop
    was slow enough twice for the first shot of a run to miss the 30 s.
  - **Seen, not fixed**: up close the hero's neck shows a dark band where the head meets the collar (the model, not the selfie).
  - **PT Sir on live, checked**: the live bundle (`index-DDeyMVv1.js`, deploy 3c9052ae) has his code and copy; nothing about him depends on
    dev, Smooth or multiplayer. He comes only with Conduct below 50 (`ptEligible`), after his cooldown, never after a finished lap that
    day; Conduct, the cooldown and the lap are kept in localStorage, which is per address: localhost, the LAN address and
    mvit-world.pages.dev each have their own record (new on live: Conduct 75, so no PT Sir). To see him on live: Conduct below 50 there, or
    `?autospawn&pt=chase` for a staged chase.
- **Selfie Mode (Phases 1-3), 2026-12-18: commit `a3dc6db`**, on `main`; not pushed, not deployed. **Next: the user's phone test**
  (`npm run dev -- --host`), then Phases 4-7.
  - **Where**: the HUD's camera chip beside the view chip (icon only on a phone held sideways), or P. App's `selfieAllowed`: roaming, not in
    Ground League, on a seat, in Holiday Snap, a cut-scene or a PT Sir chase; any of those starting puts the phone away. While it is on the
    HUD, the touch controls, toasts, cards and banners step aside, E / Q / K / jump / run do nothing, a tap on a student is ignored, and a
    Drone view drops to Follow first.
  - **Camera** (`core/selfie/selfie.ts`, Player.tsx): the lens starts on the follow camera's side (the hero turns round, the place they
    were looking at behind them), 0.95 from the face (Stick 1.75, the wheel in between), 0.2 rad above, 0.4 rad to the hero's left; the
    view turned 0.36 rad past the face on a wide screen (0.06 upright), so the hero stands left of centre. Drag: sideways walks the lens
    round (all the way), up and down 0.1 to 0.55. Walls and leaves pull it in (never closer than 0.45). Blends in and out over 0.45 s on
    top of the player's own view (`ownCamera`, like a shot). AdaptiveResolution holds still meanwhile (`hold`).
  - **Hero**: the left (P) arm out, nearly straight and level, a phone in the hand (`heldPhoneGeometry()`, swapped into the held-snack mesh,
    no draw call of its own; the snack waits out of sight); the right arm Chill (hand on the hip), Wave or Flex; the head turned to the
    lens. `selfie`, `selfiePose`, `selfiePitch` in `HeroPose` only override arms and head. The old body (`?hero=0`) only waves.
  - **Shutter** (`core/selfie/capture.ts`): waits until the camera is fully in (up to 1 s), draws the frame again at a raised pixel ratio
    (long edge 1920, at most 2.3 MP, ratio 3) and `drawImage`s it in the same task, then sets the ratio back; flash 0.5 s, the
    synthesised `sfx.shutter()`. Measured headless: a 950 x 426 phone gives a 1920 x 861 frame, 1280 x 800 desktop 1918 x 1198.
  - **Preview** (`ui/selfie/SelfiePreview.tsx`, `selfieCard.ts`): Wide (the frame), Square (1080, cropped between the face and the middle),
    Story (1080 x 1920: a 4:5 crop on a card over a blurred copy, MVIT WORLD above, the place and hour, "Walk the campus with me" and the
    address below); Clean / Stamp (a dark pill bottom right: MVIT WORLD, place · hour) / Polaroid (paper border, the place written under).
    Choices kept on the device (`mvit_world_selfie_frame`, `_look`). JPEG 0.9, made before any button; Share where the browser shares
    files (`shareFile`, split out of `shareImage`), Save (download), Retake, Done; on touch "press and hold the photo to save it" for the
    in-app browsers. Copy in both voices (`selfie` in the dictionary).
  - **Checks**: `tsc`; `npm run verify` all pass, with two new: the face stays in the picture at every bearing, height, reach and
    screen shape (left of centre when wide: worst x -0.24), and the phone hand is out, forward and up in
    every pose. Shots `npm run shots -- selfie` (7, all pass, no console or shader errors, no HUD overlaps): live framing on a sideways
    Smooth phone, an upright phone, a desktop with the stick; Story, Square and Wide previews with the finished photos
    (`tmp_shots/selfie-preview-*-photo.jpg`); the HUD chip in the sideways layout. **Not checked**: a real phone (iOS share sheet, an
    in-app browser's long press, the frame time of the raised-ratio shutter frame on a phone GPU), and `?ultra=1` (its post-processing is
    not in the photo: the shutter draws the scene directly).
  - **Cost**: verify unchanged by it, worst view 44 calls Full, 41 Smooth, Smooth at 89.3% of Full's triangles. No new mesh, material or program; the phone is the held-snack mesh (one call while it is out, as a snack in the hand). The
    HUD and the preview are HTML. The only extra GPU work is the one raised-ratio frame per shutter press.
  - First headless run caught a real bug: the shutter fired while the camera was still on its way in (the shot's timer), so the photo
    was the follow view. Fixed by the wait above; the shots' `&snap=1` waits for the selfie to be fully on for 1.5 s.
- **Smooth's GPU pass, 2026-12-18: commit `c807853`**, on `main`; **pushed and deployed** 2026-12-18 (Pages deployment 3c9052ae; the live bundle `index-DDeyMVv1.js` checked against `dist/`). The user's phone test of `c8d5462` (Smooth, 950 x 426, dpr 1,
  18:59): freezes gone (programs flat at 28, no long tasks, no hitch), CPU tiny (js 0.6-0.9, render 1.7-2.0 ms); left: 35-44 ms spikes
  every 1-2 s at a run, and 38-46 fps in wide views by the avenue and the Main Gate with dpr stuck at 1.00.
  **Measured** (headless, Intel HD 520 at the phone's 950 x 426, GPU time by timer queries, `npm run shots -- gpu-`): no one thing
  dominates. Gate 9.8 ms/frame: cutting ground saves 1.9, buildings 1.8, foliage 1.4, sky 0.4, contact shade and lamp pools 0. The avenue
  10.9: ground 3.2, buildings 2.5, foliage 1.7. So it is per-pixel shading over every surface; and a shadow redraw is only ~1 ms of GPU
  there. three r187's PCF is five taps each with sqrt / sin / cos plus a noise rotation, on every shadowed pixel.
  **Shipped for Smooth** (High unchanged):
  1. `SMOOTH_SHADOW` (materials.ts): four fixed hardware-filtered taps, no trigonometry, for the surface and foliage shaders (foliage
     material now tiered, `campus-foliage-${high}`). One tap was tried first: the texels' staircase showed on the far road; four read
     like High (`shadows-smooth-noon` vs `shadows-high-noon`).
  2. Tree and palm shadows cast from the far models on Smooth (40 triangles a tree, not 96; 12 crown cards, not 27): what Smooth draws
     past 22 units anyway. The redraw's GPU time 1.0 -> 0.6 ms on the laptop.
  3. `SHADOW_STEP_SMOOTH` 18 (sun.ts, Lookdev): a redraw a third as often; the square's centre is never more than 9 units off.
  4. AdaptiveResolution `smooth`: steps below 50 fps (20 ms; the default 24 ms never fired at 38-46 fps), by 0.075, floor 0.85.
  5. The meter: GPU ms of the scene and of the last shadow redraw (`gpuTimer.ts`, where the browser has
     `EXT_disjoint_timer_query_webgl2`), spikes over 25 ms and 1.6x the median with their split and whether they drew the shadow map,
     `&adapt=0`, `&cut=...`; the shots harness prints the meter and takes `=name` for an exact shot.
  Laptop GPU after 1-2 (a quiet run): gate 9.8 -> 7.7 ms, avenue 10.9 -> 8.9. Later runs were noisy (the user's own Edge and node busy
  on the machine), so the four-tap numbers are not clean; the phone is the test. Not shipped, the user's call: a 512 shadow map on Smooth,
  shadows off after sunset (toggling `castShadow` recompiles every program), antialias off (needs a new canvas; jaggies at dpr 1).
  **Next**: the user tests `?fps=1` on the phone: if a spike line still says `(shadow redraw)`, 512 is the next lever; if frames stay
  slow with `render` small and no redraw, it is fill (the scaler now steps to 0.85).
- **Phone lag fix pass and the `?fps=1` frame meter, 2026-12-18: commit `c8d5462`**, on `main`; **pushed and deployed** 2026-12-18 (Pages deployment 96260e6f; the live bundle `index-rB3lIcWV.js` checked against `dist/`). Biscuit's ground fix (`d4064fd`) was already live. The user reported micro-stutters
  and 300-400 ms freezes on a phone on Smooth since the Oru Kal / wardrobe / entrance / blue-hour builds (baseline `7a54db2`, the last
  deploy before them). Found and fixed:
  1. **The surface uber-shader** had grown 174 -> 302 fragment lines (8.5 -> 15 KB), all of it compiled into Smooth too. Now
     `#define SURF_HIGH` on High only: the lobby's traced room (`lobbyRoom` and its helpers) and the windows' blink are High-only; Smooth
     draws the lobby as one lit tint (pale floor low, yellow walls, white cove high; the doors' frames kept) and a room fades up over its
     minute without blinking. Low-air fog is compiled only under `CINE` (`?cine=1`); it ran 2 `exp` on every fogged pixel for nothing.
  2. **Shaders compiled on first sight** (no precompile existed). `perf/BootCompile.tsx`: `gl.compileAsync(scene)` 3 frames after mount,
     then every 60 frames any mesh added since. three r187's `compile` walks every mesh, hidden ones included (lights only from visible
     ones), so nothing is unhidden. Measured headless (High, the gate at 17:47): 19 programs at the gate without it, 29 with it, 29 by the
     stone: ten shaders that used to compile mid-walk (the stone and its marks among them) now compile at boot.
  3. **Season props on High** compiled the building shader twice (Christmas decor and the off-season courtyard star used
     `createSurfaceMaterial(false)`): `PropsLayer` now gets `highDetail` and passes it on.
  4. **The windows' wake was frozen** at the load hour (a 17:47 load left about 2.6% of rooms blinking forever). `windowWakeAt(hour)` in
     palette.ts; App sets `uWindowWake` from the live IST clock every 5 s (`setWindowWake`), only on the live palette (not `?time=`, the
     films, the title's night or the arena). The rest of the palette still keeps the load hour.
  5. `setHeadingDeg` rounds to whole degrees: App re-rendered up to 10 times a second on any camera turn.
  - `?fps=1` (`perf/FrameMeter.tsx`): FPS, worst frame in 2 s, our useFrame JS vs `gl.render` CPU ms, dpr and buffer size, calls,
    programs, long tasks, the last hitch over 100 ms as js / render / other and any program compiled in it.
  Checks: `tsc`, `npm run verify` (all pass), shots `fps-meter`, `entrance-*` (High's traced lobby unchanged; new `entrance-smooth-noon`,
  `-night`), `perf-programs-gate`, `-stone`, `bluehour-1945`, `stone-start` seen. Not addressed: the shadow map redraws every 6 units
  (`SHADOW_STEP`, about every 0.6 s at a run) and AdaptiveResolution resizes the canvas at each step; the meter will show if they hitch.
  **Next**: the user tests https://mvit-world.pages.dev/?fps=1 on the phone and sends any hitch line left.
- **Showcase reel: the flare cut and the rotunda's entrance, 2026-12-18: committed** `20c299b` (not pushed, not deployed). The user picked the
  direction from the brainstorm: the flare cut, auto-exposure recovery, the Buddha sundial, windows waking one by one, the day/night bookend;
  no hook text (a minimal "11:30 IST -> 17:40 IST" clock instead); Central Park earlier or warmer so the Reel runs day -> sunset -> night
  without going back to 16:30; keep the windows / blue-hour upgrade in mind for the game too. Built so far:
  - `src/reel/reel.ts` (the reel as data: `REAL` timings, the `pullback` shot, `reelHour`, `reelExposure`) and `scripts/reel.mjs`
    (`npm run reel`, `--onion`, `--fmt`, `--capture`, `--compose`). Output `tmp_reel/reel-flare-16x9.mp4` (14.7 s, real from 3.0 s) and
    `-9x16.mp4` (12.2 s, real from 5.5 s). Clock in Bahnschrift from `C:/Windows/Fonts` (this machine only).
  - Engine, `?cine=1` only: `__cine.exposure(x)`; `buildWorldPalette(..., { cinematic })` with a lower golden-hour sun
    (`3 + 59 sin^1.6`, about 11 degrees at 17:40) and `lowAir` haze (0.55 day, 0.3 night) in the campus fog. `verify` passes; the game's
    palette is unchanged (`lowAir` 0).
  - The match: the clip's frame at the cut was solved for the camera (`--onion`): the canopy band and its height line up; our columns stand
    wider apart than the real ones (our canopy is narrower for them), the band wins. The real canopy is magenta-crimson, ours brick crimson.
  **Seen**: frames across the cut and the climb in both formats, the last frame full size (the drone's 0:22 framing at 17:40).
  **Not yet**: watched in motion by a person. The Buddha's shadow does not read as a sweep from this angle (the sun is behind the camera);
  the sundial needs its own high side shot. In frame: the "NEW EDITION" labels over the newsstands and the gate pillar's top bottom right.
  **Second pass (same day), after the user watched it** ("the real open lobby cuts into a sealed dark glass wall", the game snapped to
  dark after the white, 9:16 cropped the right column):
  - The rotunda's entrance, closer to the real one, **no new draw call** (+240 triangles in the Full worst view; verify passes): the
    whole rotunda and the main block's crimson are now the real magenta-crimson (`#a8174f`); the canopy's edge and the columns are gloss,
    its underside crimson (`#c23d72`, was beige); the columns tucked in to `x ±1.95` (were 2.35; the onion skin now lays them on the real
    ones); a flat frameless glass front between them with closed double doors, a seam, head, patch fittings and silver pull handles;
    granite planters with leafy clumps at the step ends; colliders for the front and planters.
  - The lobby behind every ground-floor pane, by **interior mapping** (`SURF.LOBBY`): a pale floor with the black angled stripes and a
    ring, yellow walls with a dark rail, a white wall of pastel squares, the mezzanine's curved peach front, oval cove lights; seen through
    tinted glass, warm at night. Stills: `npm run shots -- entrance` (noon, dusk, night, side).
  - The decay, fitted to the clip: the clip climbs into white (squared), the game falls out of it under a veil (0.92, time constant 0.4 s)
    and an exposure that falls from 2.4 to 1.18 (0.45 s), then settles to the game's 1.05 over the climb. Measured: the game's brightness
    now falls 224 -> 176 -> 145 -> 130 over about a second (was 234 -> 123 in three frames, settling at 102; the clip settles near 155).
  - 9:16: the clip's crop drifts from centred to the doorway over the 2.5 s before the cut; the game's 9:16 starts on the axis, further
    back and higher (`portKeys`), both columns framing the doors.
  **Polish (the user's notes on the second cut)**: the canopy's gloss edge has smooth normals round the arc and down its profile, 28
  segments, a deeper `#94133f` (its flat facets caught the noon sky in hot-pink stripes); the lobby's balcony is lower (2.75-3.55) so a
  sliver of peach shows at the top of the door glass from eye height; 9:16 starts low over the grey porch with a wider lens (60 degrees
  easing to the shared 46; tan courtyard bricks had popped in at the bottom); the climb ends at z 23.5 (the gate pillar's top had cut
  into the 16:9 corner); the clock fades in 0.35 s after the cut over 0.8 s, and the hour runs from 1.8 s to 7.8 s, half linear and half
  smoothstep (it had raced through the middle).
  **Later**: the teaser still shows the old brick crimson (the link preview was refreshed later the same day).
  **Third pass: commit `680ddab`** (not pushed, not deployed): the user's list after the polish.
  - Films hide the newsstands' "NEW EDITION" flags (`NewsStandLayer unread={!CINE && ...}`).
  - **Windows wake one by one, in the game too**: `WorldPalette.windowWake` (0 by day, smoothstep 17:45 -> 19:36 in the evening, off
    again 5:18 -> 6:42) as `uWindowWake`; every room has its own moment (`wakeLight(id)` in the surface shader: a hash threshold, a few
    fluorescent blinks over 1.2% of the evening) in the wing windows, the rotunda's curtain wall and the neighbours' facades. A lit room is
    one warm lamp colour at every hour (`WINDOW_LAMP` `#ffc873` x 0.95); `windowEmissive` / `windowEmissiveIntensity` stay in the palette
    (verify, the league) but no longer drive the shader.
  - **Blue hour, in the game too**: a new 19:12 keyframe (19.2) with a blue-teal sky (`#16295a` / `#47698f`), teal hemi (`#5079a3`,
    ground `#343a46`), cool moonlike sun, warm lamps; 18.6's lilac hemi is now `#7090b2` (it washed the white walls lavender). An
    `afterglow` (amber `#f2a24e` x 0.45, 18:12 -> 18:54 in, 19:27 -> 20:09 out) adds a thin warm band low over the sunset side of the sky
    (`uAfterglow`; first tried 10x stronger, it turned the whole sky mauve). Stills: `npm run shots -- bluehour` (18:30, 19:15, 19:45,
    and 18:55 from the gazebo garden).
  - **The sundial shot** (`sundial` in `reel.ts`, 6 s, 11:30 -> 17:45, high over the Buddha's front right, drifting round):
    `tmp_reel/reel-sundial-16x9.mp4` and `-9x16.mp4` (`composeShot`: grain and the clock from the first frame). `npm run reel --
    --only=sundial` records one shot. **Honest**: it reads as a light sweep (noon to amber), but the statue's own shadow falls mostly into
    its ring of shrubs, so it is not yet a dial; a lower, side-on angle from the east lawn or a lower shrub ring would show it.
  - The flare cut re-rendered with the polish; its last frame keeps the gate pillar's top off the corner (it now sits small at the bottom
    edge, right of centre).
  **Fourth pass (the user's notes on the third)**: reel shots `bf4df38`; windows denser, `e79950b` (about 78% of the wings' rooms and 85% of the neighbours'
  windows can light, were 42% and 38%; closed curtains glow at 80%; the wake runs 17:24 -> 20:12, most rooms early, a tail near eight;
  the lamp x 1.1; measured at 19:45 before the bump: 56% lit, as the hash predicts, it just read sparse). **Pushed and deployed** 2026-12-18 with everything up to `9eda240` (Pages deployment 612aaf11; the live bundle `index-BsM2KVOF.js` checked against `dist/`). Reel, in the commit after `e79950b`: the flare cut ends further in and higher (z 21.5, y 17.5) to clear the gate
  pillar's cap and the clock; the sundial moved low on the east lawn, square to the late shadow, 14:15 -> 17:20 eased out (fast first);
  new shots `park` (warm 16:20 orbit), `canteen` (Biscuit lying in front, 13:10), `orukal` (the hero walks and kicks with K, a tracking
  camera; films zero the stone's yellow ring and chevron), `nightfall` (the drone frame held, 18:10 -> 19:50), `christmas` (rings the bell
  at the Starlight Tree, 20:20). The recorder takes keys, warm-up and track / orbit cameras (`portFov`); grain 3 (was 5);
  `--share` writes `*-share.mp4` at CRF 22, at most 12 Mb/s (with grain 3 the flare master fell from 116 MB to 37 MB).
  Found on the way: `?at=x,z,yaw` faces -x at yaw pi/2 (forward is -sin, -cos), so the Oru Kal hero needs -pi/2 to go down the avenue;
  a shot's first grab can come back black (`nightfall`), so `composeShot` clones frame 1 over it; the park's orbit at radius 12 went
  through a tree (now 10.5 -> 9.5, higher); 9:16 framings were checked separately (sundial, canteen, christmas have their own keys).
  **Seen** (contact sheets, both formats): every shot. **Not yet**: watched in motion by the user; the edit that joins them.
  **Next**: the user to watch `reel-flare-*`, `reel-sundial-*` and the blue-hour stills. Then Central Park (earlier/warmer), the
  windows-waking shot (a held night-fall frame across the wings), APJ Christmas, the canteen, the avenue with Oru Kal, and the edit that
  joins them; the og-cover / teaser refresh for the new crimson.
- **The reel's edit, 2026-12-18: commit `d4064fd`** (not pushed; the user watched the seven shots; two bugs, then "put the full cinematic edit together"):
  - **Biscuit floated** lying down (in the game too): the lying body dropped 0.2 but its belly is 0.265 up, so from a low camera it hung
    over its shadow. `poseDog` now drops 0.25 and the head only 0.06 (it rests on its paws). The canteen shot is re-staged at 17:50: the
    hero holds a samosa (`hold=samosa`, `player: true` on the camera, or the player is hidden) and Biscuit gets up and sits for it, seen
    over its shoulder with the lit counter beyond (`warm` 2.5 s lets it walk over first).
  - **Oru Kal kicked air** (the walker outran the stone): now one clean kick, released after it, 3.2 s, from low behind the chalk cross
    with a long lens down the avenue (a runner's kick sent the stone out of sight).
  - Christmas: more headroom for the star at the start, the end tilted off the red newsstand.
  - **The edit** (`EDIT` in reel.ts, `npm run reel -- --edit [--share]`): Flare -> Sundial -> Park -> Oru Kal -> Canteen -> (dissolve)
    Nightfall -> Christmas -> card. The clock shows in the flare (11:30 -> 17:40), hides over the golden-hour montage (it would run back),
    returns in Nightfall (18:10 -> 19:50) and Christmas (20:20). Nightfall is the flare's own last frame half an hour later: the callback.
    Cuts on a 100 bpm grid from the flash, in whole frames; 16:9 about 43 s, 9:16 about 35 s. The card: the last frame blurred, "MVIT
    World" and the address. Sound: `reel-cues-*.wav` (whoosh into the flash, a boom, a thump per cut, a swell into night, bells, a chime
    on the card), quiet, muxed in; swap it for music by the cut times in `reel-beats-*.txt`.
  **Locked** by the user as posted ("ready to post as-is"; rendering done). `d4064fd` pushed and deployed (Pages c03e3404, the live
  bundle `index-DJdBucYl.js` checked against `dist/`): Biscuit's ground fix is live.
  - **Link preview refreshed**, `658b794`, pushed and deployed (Pages afe4ec1b, the live og-cover.jpg checked byte for byte): `npm run og` now renders blue hour at 19:20 from the reel's Nightfall frame,
    aimed left so the lit tower stands right of the title (`--cam=3,17.5,25:-8,7.2,-14:52`), and writes `og-cover.jpg` too: the tags in
    index.html point at the JPEG, which the script never wrote (it was converted by hand on 2026-12-16). The old picture's camera is
    in the script's comment. Crawlers cache previews for days: WhatsApp / X / LinkedIn may show the old one until they refetch (LinkedIn's
    Post Inspector and Facebook's Sharing Debugger force it).
- **Milestone wardrobe: Press Badge and Gold Lanyard, 2026-12-18: commit `9ed5f72`**, on `main`; **pushed and deployed to production**
  2026-12-18 (Pages deployment 92e6a3c5; the live bundle `index-BD9kBIWN.js` checked against `dist/`).
  Picked by me after the user said "pick whichever next thing makes MVIT World better": the milestone toast promised "You can wear it in a
  later update" for the Press Badge (3 headlines in a briefing, so most players hold it) and the Gold Lanyard (100% attendance).
  - `wardrobe.ts`: `press-badge` (bit 8) and `gold-lanyard` (bit 16), each given by its milestone; the card mask is now 31.
  - `heroRig.ts`: a crimson card on the left chest (`BADGE`, kind 7, inside the backpack strap) and gold straps over the painted green
    lanyard with a clip over the ID (`GOLD`, kind 8, folds with the ID off too). `uWear` is now a vec4 (badge in `.w`), `uGoldOn`, colours
    `uBadge`/`uGold`. Hero 2,312 -> 2,504 triangles (badge 32, lanyard 160); verify's range is now 800-2,600.
  - Copy: both items in both voices; the press-badge and gold-lanyard toasts now point to the wardrobe (the "later update" line is gone).
  - Verify: all pass; the wardrobe-in-mesh check covers kinds 7 and 8 (bone, place, at least 1 mm outside the shirt by a ray against the
    body: 2.4 mm at the closest). Shots `hero-wear-pins`, `hero-wear-all`, `hero-wear-pins-dusk` (`?wear=` now takes every bit) seen.
  **Next**: the user to try it from the profile card. Then: a cinematography / showcase Reel (brainstorm under way, nothing built).
- **Oru Kal (General: One Stone Home), 2026-12-18: commit `213b8ed`**, on `main`; **pushed and deployed to production** 2026-12-18
  (Pages deployment 76973091; the live bundle `index-BzAC6W5o.js` checked against `dist/`). The user
  approved the sketch with these defaults: Local name "Oru Kal" (never "kallu", which reads as toddy; now on verify's word list), the
  forgiving +1 drop, and `stone` in `BIG_TASKS`.
  1. **The game** (`src/core/activities/oruKal/`): kick one stone down the avenue's concrete from a chalk cross (`START`, -16, -61.4) to a
     chalk ring at the hostel end (`HOME`, 45.5, r 1.5), par 8. The first kick off the cross starts the run (App `kickOff`, only when no
     other activity runs). Power comes from your speed (standing taps 1.4 units, walking about 5.7, running 13.6, max 16). The aim is the
     body's facing, with a gentle pull (30% of a near miss within 0.5 rad, `ASSIST`) and half the freshness sway (`SWAY_SHARE`, 3.5 degrees
     at most). Off the road: dropped back with +1 kick. Home = **at rest** inside the ring. Ends: 25 s untouched (`cold`), 30 units away
     (`left`), map travel. A student's feet stop it ("Sorry!", at most every 10 s). Pays 25 coins (2 a day), books the `stone` task, best
     kicks on the device (`mvit-oru-kal-best`). Dribbles (a kick while it still rolls) are counted on the result line.
  2. **Whiffs** (the user's concern): a press opens a 0.45 s **strike window** (`KICK` in `rules.ts`). The stone is struck on the first
     frame it is in a zone that grows with speed (reach 1 + 0.09 v ahead, 0.3 + 0.06 v behind, 0.8 + 0.03 v wide), at the foot's moment
     (0.27 s, checked against `HERO_KICK_CONTACT`) or at once when a runner (over 2.5 u/s) is about to reach it. A press in a kick's
     follow-through (past 0.6) restarts the leg, for dribbling (`KICK_AGAIN` in AvatarKit). Verify presses at 30 and 60 fps from 0 to 4
     ahead at a run, 0.5 behind, 0.7 wide, walking and standing, and fails on a whiff; a chase-and-dribble and a whole run are played.
  3. **Seeing the stone** (the user's other concern): red-orange laterite (flat-shaded, a little emissive), a soft ground shadow, a
     pulsing yellow ring round it, and a **yellow chevron at 1.3 over it** while you are by it or in a run, because in Follow a stone 1-4
     units ahead is behind the player's hips. Two draw calls (`oru-kal-stone`, `oru-kal-marks`; chevron, ring, shadow and chalk are one
     mesh, the moving parts placed in its shader), drawn near the stone only (`stoneZone`, moved with it). Verify counts them at the course
     point nearest every stop: Full worst view 44 (was 43), with 7 remote heroes 51, shadow frame 55; Fast 41 unchanged.
  4. **Controls**: K for every look (the K listener left the hero-only branch; the old body dips and leans through a kick). Touch: a
     laterite **Kick** button left of Jump (`.hud-kick`), pointer-down, shown by the stone or in a run (`stoneNear`); on a phone held
     sideways "Talk to..." steps one button further left while Kick shows (`.touch-action-kick`). Keyboard: a "K Kick the stone" chip by
     the stone (CampusHUD `kickHint`).
  Checks: `tsc`, `npm run verify` (all pass, 331; 11 new Oru Kal checks), the build (through shots).
  **Seen** (headless, `npm run shots -- stone`): the hero mid-kick on the stone (`stone-kick`), the phone kit with Kick and Jump upright
  and sideways, a run under way on a phone (card "4/8 · 50 m"), the chevron over a stone hidden behind the body, dusk and night (ring and
  chevron read; the stone itself is behind the body in those frames), the home ring. New shot params `?stone=x,z` (stone placed and
  pinned), `?play=stone` (a run at 3 kicks once the player has landed at `at=`).
  **Not played**: a real run with thumbs or keys (shots are stills): the strike window's feel, the power curve, par 8 (a tidy bot needs 5,
  so par may be generous), the drop and cold timings, the sounds (`stoneKick`, `stoneTap`, `whiff` in sfx.ts). Other players do not see
  your stone (not synced). The ActivityCard's ✕ still says "start it again at the campus board" (generic errand copy, as for Kutty).
  **Fix pass after the user's first play (same day)**:
  - *The stone followed the player round campus* (past West Parking, Kick prompt stuck). Nothing moves the stone but a strike, but out of
    a run any press kicked it, a loose stone had no rules (no drop, no reset; it only went home once the player was 15 away, never
    while it sat at the feet), and a running kick left at about 1.05x the runner's speed while the strike zone reached 0.9 behind, so
    each press re-struck it at the ankles. Now: only a stone on the cross or in a run answers (`kickable`); a press from the cross that
    cannot start a run (another errand on) leaves it there; out of a run a stone away from the cross goes home after `RETURN_SECONDS`
    (4) at rest, and straight away after a run that went cold, was left or ended by travel (what the cold line says); the zone reaches
    behind only in the first `KICK.late` (0.12 s) of a press; concrete friction 4.2 -> 10, so a running kick leaves at about 1.6x the
    runner and pulls 2.3 units clear; Kick and the K hint show only in a run or by the stone on its cross; K elsewhere is silent.
  - *Too big and round*: now a flat chip (radius 0.16 -> 0.085, 1.3 long, 0.42 flat), brighter laterite; its ring 0.19-0.3.
  - *Chevron too high on a portrait phone*: now 0.42 over the stone and drawn on the near plane (in the shader), so it shows through
    the legs that hide the stone instead of floating up the road. Seen: on the player's back when the stone is behind him.
  - *Card clipped*: the objective is "Kick it into the ring" / "Ring kulla udhai" (the card already shows 4/8); the sprint hint line is
    gone; the pitch now says a run-up kicks further.
  - Verify: 334 checks, 3 new (standing with the stone behind: no kick; only the cross or a run answers; a running kick pulls clear).
  **Next**: the user played the fix pass and approved it. Still worth tuning from play: `KICK`, `ASSIST`, `PAR`, `STONE.friction`.
- **Today on Campus (daily tasks) + hero wardrobe, 2026-12-18: commit `7324400`**, on `main`; **pushed and deployed to production**
  2026-12-18 (`04988e7`, Pages deployment fade894d; the live bundle checked against `dist/`).
  1. **The streak no longer waits on `editions.json`** (it had one edition, 11 December). `data/dailyTasks.ts` picks 3 tasks a day, seeded by
     the press day (the same for everyone): one errand or match (`tea-run`, `kutty`, `pen-win`, `league`) and two quick ones (`gate-id`,
     `dog`, `snack`, `sit`). The paper (`paper`) is one of the quick ones **only on a day with a fresh edition** (`paper.isToday`). App picks
     the set once the paper has loaded (or after 6 s without it) through `ensureToday`; it is saved in `progress.daily` and holds all day.
     Each task pays 10 coins (`TASK_COINS`); the third pays 40 more (`DAILY_BONUS`), a day of streak and 5% attendance, and the streak's
     milestones (reader glasses at 7 days, gold lanyard at 100%). `readStory` now pays only the briefing's 50 coins and the press badge.
     Booking: inside the existing rule calls in `hooks.ts` (`withTask`: win -> `TASK_FOR_ACTIVITY`, a bought snack, a solo pen-fight win,
     conduct `dog-fed`, the ID clipped on at the gate); from the scene through `taskSignals.ts` / App (`sit` when a seat is taken, `league`
     at a match's final whistle in `MatchScene`, `gate-id` also when the gate guard greets a player who arrived with the ID on).
     UI: `ui/TodayOnCampus.tsx` on the profile card (replaces the "Today's headlines" row) and at the top of the Campus Board; toasts
     `task-done`, `daily-done`. Copy in both voices (`progress.daily`, `toasts.task/daily`); the week bar now reads "7-day streak".
  2. **Wardrobe** (`data/wardrobe.ts`, `ui/Wardrobe.tsx` on the profile card): **Campus Cap** (80 coins, in the department colour; the
     team colour in Ground League), **Backpack** (120 coins, the old avatar's charcoal, straps over the shoulders), **Reader Glasses**
     (given by the `reader-glasses` milestone, the 7-day streak; the old toast's "wear it in a later update" now points here). Saved in
     `progress.wardrobe` (owned, worn). Built like the Santa hat: in the hero mesh, folded to a point unless worn (`partKind` 4 cap,
     5 backpack, 6 glasses; `uWear`, `uCap`, `uPack`; the item shade rides in `shirtPart`). **Draw calls unchanged** (verify: open world
     43 Full / 39 Fast, 50 / 46 with 7 remote heroes). Hero triangles 1,702 -> about 2,310 (verify's range raised to 800-2,400 on purpose:
     folded triangles are degenerate, vertex cost only). The Santa hat replaces the cap while worn. Only the hero look wears it (the
     'boy' look with the hero on); other looks see a note. `dressHero()` dresses the player and the remote pool alike.
     **Multiplayer**: `LiveCard.wear` (bits 1 cap, 2 backpack, 4 glasses, masked by `readCard`); App re-announces the card when it changes.
  Checks: `tsc`, `npm run verify` (all pass, 320 checks; new: the briefing without the streak, the daily pick, task pay and streak, a
  week to the glasses, clock set back, the wardrobe rules and card bits, the wardrobe in the hero mesh), `npm run build`.
  **Seen** (headless shots, `npm run shots -- hero-wear panel-profile panel-board`): the hero in all three pieces from front, 45,
  side, 135, rear, mid-sprint and with the Santa hat; the profile card on a phone (checklist half done, the cap bought, the backpack
  for sale, the glasses locked) and on a desktop; the board with the checklist, seeded and from a fresh save (a stale paper: no paper task).
  New shot param `?wear=N` (wardrobe bits for a shot), `?open=profile`. The round-2 hero shots were copied to
  `%USERPROFILE%/mvit-hero-backup/tmp_shots-round2/` first (`npm run shots` empties `tmp_shots/`).
  **Booked in play (headless)**: `npm run shots -- task-sit` sits the player on the canteen-shed bench with 'sit' open; the board shows it
  ticked (seat -> App effect -> `completeTask`). **Not seen / not played**: the other tasks booked in real play (their rules are in verify),
  a remote player in the wardrobe across two browsers, the Local voice's new lines on screen, a 360 px phone's profile card.
  **Next**: play a day for real (`?autospawn`, then the three tasks on the board); tune `TASK_COINS`, `DAILY_BONUS`, the prices in
  `WEARABLES`; more pieces next (a gold lanyard for the `gold-lanyard` milestone, a cap colour choice, a seasonal piece for Pongal).
- **Hero fix pass, 2026-12-17: commit `107aabb`**, on `main`, **not pushed**; deployed only to the Pages preview branch
  `hero-preview` (production `main` untouched).
  - Arms (`poseHero` in heroRig.ts):
    - Seated: the forearms angle down onto the thighs, turned in palm-down. The shoulder is -0.26 and the extra elbow bend is -0.56,
      with an inward twist mirrored per side.
    - Walk: the forward arm hangs lower and bends less. The run and sprint values are unchanged, blended in by `run`.
    - Kick: the balance arms go down and out with a soft bend.
  - Face: `hero-atlas.py` lifts the head strip by gamma 0.82 after the stylize pass. Atlas 38.9 KB.
  - LeagueHUD: the label shows Team Blue or Team Orange from your squad seat (`copy.league.hud.team` is now `{ blue, orange }`).
  - Campus cull sphere for live students: padded from r 1.1 at +0.75 to r 1.35 at +0.9, so a wave or the hat never pops at the screen
    edge. Hero clones are `frustumCulled = false`, each with its own skeleton (SkeletonUtils), and are shown by that explicit test.
    League clones are not frustum-tested.
  - Checked: tsc, verify (all passed, the same 50/54 Full and 46/50 Fast with 1+7 heroes) and the build. Only 3 shots were retaken
    (hero-walk-3, hero-seat-side, hero-kick-2); the other files in tmp_shots/ are from round 2.
  - Next: the user reviews the preview; then push main and deploy production.
- **Hero round 2 (seams, style, multiplayer), 2026-12-17: commit `9c8befe`**, on `main`. **Not pushed, not deployed** (nor is `941e514`
  below: the user is reviewing the shots first).
  **Seams**: the atlas is no longer per-triangle view projection. `hero-atlas.py` bakes one cylindrical strip per part (head, torso, arms,
  legs) round from the back midline, every texel the lofted surface point coloured by blending front, side (mirrored for the left) and back
  by the normal (|n|^3), so the face, sleeves and hips have no hard cut; the only seam is at the back. The band under the jaw is painted as
  neck skin (no dark ring). The whole atlas is smoothed (bilateral), a little flatter and softly posterized, to sit with the flat NPCs.
  Atlas **37.8 KB** (was 62.4); atlas + heroRig + heroShape + heroCrowd = 81 KB.
  **Hat**: the Santa hat (the old avatar's lathe values) is part of the hero mesh, red/white from a swatch in the atlas, collapsed unless
  `uHat` (the `santaHat` store). **1,702 triangles** with it, still 1 mesh, 1 material.
  **Multiplayer**: `heroCrowd.ts`, a pool of `SkeletonUtils.clone`s of one cached rig (a material each; geometry and atlas shared, never
  disposed), key-based join/leave, off-screen clones not posed, far ones (>18) posed every 3rd frame, no shadow-map cast (blob shadows as
  before). Campus: presence cards carry `skin` (0 hero, 1 classic; `?hero=0` sends 1); the nearest 7 live 'boy' players with skin 0 are drawn
  as heroes in their department colour with one of 6 looks (skin tone, trousers) hashed from their id, plus ID, hat; the rest keep the
  instanced body. Presence already eases at ~110 ms. Ground League: bots are heroes in their team's jersey (girls' names keep the classic body);
  the instanced bot mesh is hidden when nobody is on it. **Draw calls with 1 local + 7 remote**: each remote hero is +1 call; verify checks
  the open world's worst view + 7 stays within 60 (verify: Full 43 + 7 = 50, shadow frame 47 + 7 = 54; Fast 39 + 7 = 46, shadow frame 43 + 7 = 50; a full match 30 + 3 shadow).
  **Fixes found on the way**: the seat shot never sat the player (the move cleared the seat): staging now waits for the move to land;
  `&team=orange` with `autostart` now really plays for Orange.
  **Shots** (`npm run shots -- hero-...`, then `python scripts/hero-sheet.py <sheet> <names>`): `hero-045/135/225/315`, `hero-front/side/rear`,
  `hero-hat`, `hero-noid`, `hero-off`, `hero-hold`, `hero-seat-side` (canteen shed, unblocked) and `hero-seat-old`, `hero-league-blue/orange/
  drone`, motion frames `hero-walk|run|sprint|kick-0..3` (`?gait=walk|run|sprint&phase=N`, `?kick=`). Kick arms softened.
  **Not seen**: a real two-browser session (remote heroes are checked in verify and in the league bots); the remote heroes' look variety
  on campus in a shot. **Known, not changed**: the league HUD always says "Team Blue" (`LeagueHUD.tsx` prints a fixed string); a faint chin
  crease remains; the photo backup is at `%USERPROFILE%/mvit-hero-backup/tmp_hero/`.
  **Next**: the user approves the shots, then push and deploy both commits.
- **Photo-mapped playable hero, 2026-12-17: commit `941e514`**, on `main`. **Not pushed, not deployed.**
  The 'boy' look is now a low-poly hero built in code from `tmp_hero/hero_turnaround.png` (front, right side, back; the picture is not
  committed, `tmp_hero/` stays untracked). `python scripts/hero-atlas.py` cuts the three figures from the backdrop, packs them at half size
  plus the face and side of the head at full size, a side torso with the near arm painted out and a front torso with the ID painted out,
  bleeds every off-body texel to the nearest body colour (no halo), and writes `public/textures/hero-atlas.webp` (1024 px, **62.4 KB**) and
  `src/core/characters/heroShape.ts` (the silhouette rings: front width, side depth). `heroRig.ts` lofts head, torso, arms and legs from
  those rings, turns the picture's A-pose arms down (`ARM_REST` out) and straightens the stance, projects each triangle's UVs from the view it
  faces, and skins it to 12 bones: **1 `SkinnedMesh`, 1 Lambert material, 1,550 triangles, 1 draw call** (it replaces the player's instanced
  body, also one call: **draw-call delta 0**; verify's open world is still 43 Full / 39 Fast). No shadow-map cast; the blob shadow as before.
  Poses (`poseHero`): the old avatar's channels value for value (stride, carry 0-4.5, wave, sit, lean, hip turn), a speed-driven gait (walk,
  run from 4.5, sprint from 8.6 units/s: longer stride, bent running arms, lean, eyes kept level), idle breathing and look, and a **Kick**
  (`K`, or `heroKick()` for Stone Run later; not in a match or on a seat). The snack and the gear go to the palm bone (`heroHand`). Ground
  League tints the shirt to the jersey in the shader (keyed on the cyan, folds kept); free roam keeps the picture's cyan (the department
  colour still dresses the old body). ID off swaps the torso's UVs to the painted-out patch.
  **Fallback**: `?hero=0` draws the old instanced body (kept in localStorage `mvit_world_hero`; `?hero=1` back). The 'girl' and 'neutral'
  looks are unchanged. New shot params: `?orbit=N` (camera round the player), `?kick=0..1` (hold a kick). Shots `hero-front`, `hero-side`,
  `hero-rear`, `hero-kick`, `hero-noid`, `hero-off`, `hero-seat`, `hero-hold`.
  Checks: `tsc`, `npm run verify` (3 new hero checks: one mesh/material, 800-1,800 triangles, UVs in the atlas, under 300 KB with the code,
  hand at hip / aim / lips, sprint and kick finite, seated hips at the old seat height), `npm run build`.
  **Seen** (headless shots): front, side, three-quarter rear, kick, ID off, the fallback, tea in hand, Ground League jersey tint and aiming
  arm. **Not seen**: walking, running, sprinting and a live kick in motion (shots are stills); the seated pose (the seat shot frames the
  player behind the bench, the old body the same; verify checks the numbers). **Not covered**: other players still see you as the instanced
  NPC body (presence draws everyone in `CampusNPCs`); no Santa hat or backpack on the hero; no touch button for the kick.
- **Home-screen icons from the vector mark, 2026-12-17: commit `3383ce3`**, on `main`, pushed and deployed.
  `npm run favicons` also writes `public/icon-192x192.png` and `icon-512x512.png` (transparent, edge to edge, `purpose: "any"`) and
  `icon-maskable-192x192.png` / `-512x512.png` (`#120d24`, `purpose: "maskable"`). The maskable scale is measured, not guessed: the script finds
  the mark's farthest painted pixel (the triangle's top corners, 127.5% of the half side) and scales it onto the 80% safe circle, a hair
  inside: the mark fills 60.9% of the icon. `manifest.webmanifest` lists those four, `background_color` and `theme_color` are `#120d24`, name and
  short name stay "MVIT World". `public/icon.svg` (the old maroon disc) is deleted; nothing else referenced it.
  **Seen**: the maskable 512 with the safe circle drawn on and under a full circle mask (nothing clipped), and the `any` 512.
  **Not changed**: `index.html`'s `<meta name="theme-color">` is still `#a3173a` (the browser bar's colour in a tab); make it `#120d24` too if the
  tab should match the installed app. An already-installed app picks up new icons only when Chrome refreshes the manifest (can take days).
- **PT Sir below 50 at any hour (Night Duty + dispatch), phone top-HUD fix, vector favicon, procedural soundtrack, 2026-12-17: commit
  `646a00c`**, on `main`, pushed and deployed. Draw calls unchanged (no new mesh; open world and arena as before).
  1. **PT Sir** (`ptSir.ts`, `PtSirLayer.tsx`, App): `ptEligible` no longer has hours; a meter under 50 brings him at any hour. Outside his
     duty hours (`PT_HOURS` 08-18, or `PT_ALERT.hours` 06-21 at 15 or less) it is **Night Duty** (`ptNightDuty`, `PT_NIGHT.armSeconds` 20 s)
     with its own toast (`pt.nightDuty`). New **dispatch**: when the footsteps behind the player are too short (just travelled by the map,
     standing still) or every spot behind is in sight, `PT_DISPATCH.after` (6 s) past the wait he is sent from the nearest open point
     12-24 m away (`brain.dispatch`: 16 spokes x 4 rings, knee and waist rays, walkable, floor within 0.6, out of sight first; searched twice a
     second at most). HUD: `ui/conduct/PtWarningChip.tsx` under the ID chip: amber "on patrol", indigo "Night Duty", red "chasing" (App
     `ptWarning`; hidden in Ground League, during his cooldown after an escape, after a lap, and at 50+).
  2. **Phone top HUD** (`CampusHUD.tsx`, `index.css` `.hud-top*`): at 430 px and under the top bar is a grid: the status strip on its own row
     (right), then the place beside the minimap, then the chips. Above 430 px the place's column shrinks (`min-width: 0`, `.hud-loc` max
     100%) and the strip never shrinks. `npm run shots -- hud-3` (360 x 800 and 390 x 844, Conduct 38 seeded through the new `storage` shot
     option) checks overlap; `.hud-loc`, `.hud-strip` and `.pt-warning` are now in the overlap checker.
  3. **Favicon**: `public/favicon.svg` is a hand-drawn vector mark (triangle, striped sunset, bold M as a path; transparent).
     `npm run favicons` is now sharp only (no browser): 48/96/192 PNGs transparent and full-bleed, `favicon.ico` 48+32+16, and
     `apple-touch-icon.png` with the mark at 80% on `#120d24`. `index.html` lists the SVG first.
  4. **Music** (`core/audio/soundtrack.ts`, not `src/audio/`: all audio lives in `core/audio`): synthesised, no files, scheduled 0.2 s ahead
     on sfx's AudioContext. Moods: `title` (82 BPM D-major lo-fi synthwave, a sliding veena-like pluck), `day`, `dusk`, `night` by the IST
     hour (`musicForHour`), `watch` (Conduct under 50: a stopwatch tick), `chase` (PT Sir after you, or his lap), `off` (Ground League,
     cut-scene, `?cine=1`). Crossfades; ducked on a bench; silent and idle when muted, hidden or at 0. Volume: ♪ Music slider in the ⚙
     drawer and the title's Settings (`MusicSlider.tsx`, default 28%, `mvit_world_music_volume`). The title's Teaser item hushes it.
  Also: `sfx.buzz()` skips vibration before the page's first tap (Chrome logged an intervention on a staged `?pt=chase`), and the shots'
  overlap check skips toasts (top-centre, transient, no taps; they cover the strip for a few seconds on any phone, as before).
  Checks: `tsc`, `npm run verify` (all pass; open world 43 Full / 39 Fast, arena 26 + 3), `npm run build`, `npm run shots -- hud-3` (0 overlaps).
  **Seen**: the three HUD shots and the icons at 16-192 px on light and dark. **Not heard**: nobody has listened to the music; levels
  (`trim`, `musicVolume * 1.1`, the note gains) are by arithmetic only. **Not played**: a real dispatch on the campus (verify plays the
  rules with a stand-in point, not the colliders).
- **Favicons from the boot emblem + WebSite JSON-LD, 2026-12-17: commit `57934a3`**, on `main`, pushed and deployed.
  `npm run favicons` (`scripts/favicons.mjs`, headless Edge, no build needed) reads the `.boot-logo` CSS and markup from
  `index.html`, renders it on a `#120d24` square at 1024 px (`tmp_shots/favicon-master.png`) and writes `public/favicon-48x48.png`,
  `-96x96`, `-192x192`, `apple-touch-icon.png` (180) and `favicon.ico` (48 + 32, PNG inside). The inline SVG favicon in `index.html` is gone;
  four `<link>` tags point at the new files. JSON-LD is now an `@graph`: `WebSite` ("MVIT World", alternates "MVIT Walk Around", "MVIT World
  Campus Explorer") and the `VideoGame` (`isPartOf` the site). `<title>`, `og:site_name` and the WebSite name all read "MVIT World".
  **Seen**: master, 96 px (MVIT crisp, WALK AROUND small but readable) and 48 px (MVIT readable, the ribbon text a blur, as expected at that size).
  (The manifest's old `icon.svg` was replaced later the same day, see above.) Google Search shows the new name and icon only after it recrawls (days to weeks; "Request indexing" in Search Console helps).
- **Google Search Console verification file, 2026-12-16: commit `c0b1ef4`**, on `main`, pushed and deployed.
  `public/google6a0b26bac7a636e9.html` (the exact line, no newline). Live: the `.html` URL answers **308** to the extensionless
  `/google6a0b26bac7a636e9` (Cloudflare Pages strips `.html`), which answers 200 with the right text. If Search Console refuses it for the
  redirect, use its HTML-tag method instead: one `<meta name="google-site-verification" ...>` in `index.html`'s `<head>`.
- **Search indexing, 2026-12-16: commit `bdeb466`**, on `main`, **pushed and deployed** (live checked: `/robots.txt` 200 text/plain,
  `/sitemap.xml` 200 application/xml, JSON-LD and noscript in the served page). `public/robots.txt` (allow all, points at the sitemap),
  `public/sitemap.xml` (the home page only), a `VideoGame` JSON-LD block in `index.html` (same name, description and cover as the meta tags;
  author Agilesh S, about MVIT, Puducherry) and a `<noscript>` summary in `<body>`. No 3D code touched. **Next**: submit
  `https://mvit-world.pages.dev/sitemap.xml` in Google Search Console and Bing Webmaster Tools (both free; verify with an HTML file in
  `public/` or a meta tag); check the JSON-LD with Google's Rich Results Test. Bump `<lastmod>` in the sitemap on big releases.
- **Link preview picture + meta tags, NPC stories as one hype feature, 2026-12-16: commit `31f3b55`**, on `main` on top of
  `6f99302`. **Not pushed, not deployed.** (1) `public/og-cover.png` (1200 x 630, `npm run og`): the real game at 16:50, the Main Gate's portal
  with the Buddha inside it, the Red Glass Tower above and the academic blocks either side, under the title MVIT WORLD, a 3D CAMPUS · GROUND
  LEAGUE kicker, "Walk around Manakula Vinayagar Institute of Technology · Puducherry" and the URL. Open Graph and Twitter Card tags in
  `index.html` point at `https://mvit-world.pages.dev/og-cover.png`. The room invite and the Christmas wish link now point at the main site
  (`shareBase()`, except on localhost/LAN, so `npm run dev -- --host` invites still open the test copy); Pen Fight's share text already did.
  (2) Every student's Support Story now counts in one feature, `npc-stories` ("NPC Stories & Quests" / "Campus Kadhaigal & Quests"): each
  card still has its button and remembers whose you tapped; a device counts once; old per-student votes fold in on this device, from peers
  and on the server. **Seen**: the cover at full size and at 400 px wide (title and tagline legible). **Not seen**: the profile card and
  Campus Board with the new bucket on a screen (no `npm run shots`); no scraper has read the tags yet (they need a deploy).
  **Watch**: the cover is 753 KB; WhatsApp is reported to drop preview images over roughly 300-600 KB. If WhatsApp shows no picture after the
  deploy, switch to a JPEG (`og-cover.jpg`, about 150 KB at quality 85) and update the four image tags.
- **New teaser, "THE CAMPUS NEVER CLOSES", 2026-12-16: commit `adcf81d`**, on `feat/trailer` on top of `2f15d39`. **Not pushed, not deployed.**
  Replaces the 60 s act-by-act trailer with a 48 s teaser told by the clock: black, 08:59:56 ticking, the college bell, a late sprint to the
  gate (09:00), samosa and Biscuit (11:20), the gang at the bench (13:40), conduct crashing to 12 and PT Sir's chase (15:10), a real in-engine
  **timelapse 16:00 to 20:00** over the blocks (the palette moves every frame), December at APJ Space (20:00), the floodlights clunking on over
  Ground League (21:00), PAPER. WATER. HIGH-FIVES. ZERO VIOLENCE., the clock spinning round to 08:59, the title (tagline: the game follows real
  Puducherry time), and the edutainment note on the end card as the clock ticks back to 09:00 and the bell cuts to black. 120 BPM: the clock's
  tick is every other beat; the grade follows the hour. Files: `tmp_trailer/mvit-world-teaser-16x9.mp4` and `-9x16.mp4` (1080p, two-pass,
  22.7 MB each, under the 25 MB cap) and `-master.mp4` (CRF 18). Sound: mastered statically (one gain to -14 LUFS, a limiter at -3 dBFS);
  the films measure -17.9 LUFS, true peak -1.7 dBTP, and the drop and the league are the loudest stretches. `--audio` redoes only the sound. The old `mvit-world-trailer-*.mp4` files are still in `tmp_trailer/`.
  **Seen**: contact sheets of every shot and review frames of both finished films. **Not heard**: the score is rendered and mastered, but
  nobody has listened to it, nor watched either cut at full speed.
  **Found and fixed on the way (all `?cine=1` only, gameplay unchanged)**: (a) the player's controller moves only two thirds of a 1/30 s step,
  so every captured walk and run (the old trailer's too) went at two-thirds speed while PT Sir ran at full speed and caught every sprint;
  moving shots now step twice a frame. (b) `ShotBlend` glided 1.15 s into even a `cut` shot, so the first second of a cine shot was a blend;
  `snap` turns that off. (c) under a cine lens the run followed the lens, not the player's heading (the move was worked out in the rig camera's
  frame and applied in the visible one); under `?cine=1` Player now steers in the visible lens's frame. (d) the `at=` teleport can land seconds
  after a slow boot; the recorder now waits for it before holding the clock. (e) `?pt=chase&cue=1` lets the recorder stage the chase at an exact
  frame. The coach's trophy table in the north-west corner of the Sports Ground stops a run from there (PT Sir catches at once).
- **Launch trailer rendered offline (`npm run trailer`), 2026-12-16: commit `341fcbf`**, on `feat/trailer` from `main` at `4269a57`.
  **Not pushed, not deployed.** Replaces the live multi-iframe teaser (it choked this laptop's Intel HD 520 at about 47 s). A 60 s, 128 BPM GTA-style
  trailer in two native formats, `tmp_trailer/mvit-world-trailer-16x9.mp4` (1920 x 1080) and `-9x16.mp4` (1080 x 1920), plus `-share.mp4` copies
  (720p, about 3 Mbit/s) for WhatsApp and Reels. Every picture is the real game; no screen recording, no stickers.
  **How**: `src/teaser/edit.ts` is the film as data (19 shots with staging params, camera moves and keys; captions, slams, cards). `scripts/trailer.mjs`
  opens **one** headless Edge page per shot (`?cine=1&ultra=1`, AO and bloom), `scripts/trailer/clock.js` lets it boot and stage in real time, then
  holds the clock and steps it 1/30 s at a time, reading each picture from the canvas in the same task (about 160 ms a 1080p frame here: slower
  GPU, slower render, never a dropped frame). `src/teaser/cine.ts` lets the recorder drive `cameraShot` (cranes, orbits, dollies). `Compositor.ts`
  (`?teaser=1&fmt=land|port`, DOM only) lays grade, grain, letterbox, lower-thirds, slams, the conduct riser, the Blue/Orange curtain and the cards
  over the frames, deterministically per frame, straight into ffmpeg; `score.ts` (re-cut to the same bars, seeded reverb) renders offline to a WAV.
  Unchanged shots are kept between runs (`--only=a,b` recaptures, `--compose`, `--capture` writes contact sheets, `--fmt=land|port`).
  A full run on this laptop: about 10 min capture per format, about 13 min compose per format.
  **Seen**: every shot's contact sheet in both formats, and review sheets of the finished 16:9 (24 frames) and 9:16 (20 frames) films; `verify`,
  `tsc` and `vite build` pass. Not watched in motion at full speed by a person yet.
  **Not heard**: the score was rendered but nobody has listened to it yet. **Staging notes**: movement follows the lens, so a cine shot with keys must
  look the way the player walks; the gate shot is a push-in on the ID check (the guard holds the player at the gate, so walking in past him was dropped);
  the star catch is real (bell at 2.7 from the tree, a short walk along the drift ring, a jump; the Santa hat appears); a student crossed the portrait
  Buddha orbit's first frame and that one frame was replaced by its neighbour by hand (recapturing changes nothing; a new run brings it back).
  The score is mastered in the mux (limiter, then -14 LUFS, peaks -1.4 dB). Sizes: masters about 84 MB, share copies about 19.5 MB.
  `src/teaser/Teaser.tsx` and `scripts/teaser.mjs` (the old iframe teaser) were left untracked and uncommitted: nothing imports them; delete both. The title's `▶ Teaser`
  item now opens `?teaser=1`, which plays `trailer.mp4` if the site carries one (it does not: the master is too big for Pages' 25 MB limit; a share
  copy would fit).
- **Live campus channel rebuilt, votes through the site (`/api/votes`), Christmas postcard picture, 2026-12-15: commit `b4be14e`**, on
  `feat/ux-polish` on top of `e2aa5ef`. **Not pushed, not deployed, not merged.** `npm run shots` was skipped as asked: the postcard has not been
  seen, and the channel was played on a simulated broker only, not between two real devices. **Before or right after the next deploy: bind a KV
  namespace as `VOTES`** (AGENTS.md, Verify and deploy), or the votes are forgotten. Try two browser profiles (both windows in sight) on `?autospawn`.
- **Two-team lobby with side switching, bots on/off (human 2v1 and 1v2), Upvote the Game in ⚙, 2026-12-15: commit `f3ef04c`**, on
  `feat/ux-polish` on top of `065b0f2`. **Not pushed, not deployed, not merged.** `npm run shots` was skipped as asked: the new lobby and the
  upvote section have not been seen on a screen, and seats have not been switched between two real devices. Try `?autospawn&arena=1` (tap a seat
  on Orange, turn bots off), Create Room with two more browser profiles on the invite link, and ⚙ on campus.
- **UX polish: level Follow camera, ⚙ settings, compact landscape cards, live quick chat, hype totals, Christmas chits, 2026-12-15: commit `53f9fbf`**,
  on `feat/ux-polish` on top of `911efde`. **Not pushed, not deployed, not merged.** `npm run shots` was skipped as asked: no new card, drawer or
  bubble has been seen on a screen yet. Try `?autospawn&touch=1&open=paper` and `&open=board` on a sideways phone, `/` for the title,
  `?autospawn&season=christmas&time=20:00&at=31.3,-10.4,-2.5` (E, then Pull a Christmas Chit), and two browser profiles for quick chat.
- **Live campus players and Wave, APJ Christmas sharing and instant catch, Coming Soon cards and the hype gate, 2026-12-15: commit `2fc59b9`**,
  on `feat/ground-league` on top of `cc160b0`. **Not pushed, not deployed, not merged.** `npm run shots` was skipped as asked: the new spark
  shader, the Santa hat and the cards have not been seen on a GPU yet. Try `?autospawn&season=christmas&time=20:00&at=31.3,-10.4,-2.5` (E lights
  the star), `?xmas=1&from=Divya&dept=CSE`, and two devices or two browser profiles on `?autospawn` for live players.
- **Ground League sticky aim, throwing arc, squeeze bottle and ink, desk and Duck fixes, 2026-12-15: commit `83bc2b2`**, on `feat/ground-league`
  on top of `2b7c59d`. **Not pushed, not deployed, not merged.** `npm run shots` was skipped as asked, so the new effect shader and the gear
  have not been seen on a GPU yet. Try `?autospawn&arena=1&autostart=1&gear=balloon&firing=1` (also `paper`, `bottle`).
- **Landscape window bounds + 2-across lists, PT Sir zero-honour chase, 2026-12-15: commit `47f79ff`**, on `feat/ground-league` on top of
  `c7c4641`. **Not pushed, not deployed, not merged.** Try `?autospawn&touch=1&open=paper` (or `canteen`, `board`) on a phone held sideways,
  and `?autospawn&pt=chase` for a live PT Sir chase.
- **Combat feel, Custom HUD, boot + title screen, HUD V2 and the tactical panels, 2026-12-15: commit `9e1a7d0`**, on
  `feat/ground-league` on top of `aa303ac`. **Not pushed, not deployed, not merged.** Open `/` for the boot screen and the night title at
  the Main Gate. Try `?autospawn&arena=1&autostart=1&touch=1&hud=edit` for the editor, or `?autospawn&open=board` (also `paper`, `canteen`).
- **UX declutter, camera pitch, fullscreen, ambient audio and the Squad Lobby with online rooms, 2026-12-14: commit
  `a243278`**, on `feat/ground-league` on top of `a134012`. **Not pushed, not deployed, not merged.** Try `?autospawn&arena=1` (the lobby),
  `&autostart=1` to skip it, or Create Room on one device and open the invite link on another.
- **Ground League controls, camera and combat-feel overhaul (true third-person shooter, laptop + mobile), 2026-12-14: commit
  `2011aeb`**, on `feat/ground-league` on top of `2250033`. **Not pushed, not deployed, not merged.** Try `?autospawn&arena=1` (click
  the picture to take the mouse) or `&touch=1` on a phone held sideways.
- **MVIT Ground League / Ground-u Gethu Cup, Phase 2A (hide-and-hit cover, splash gear, a playable 4v4 against 7 bots), 2026-12-14: commit
  `b4cb599`**, on `feat/ground-league` on top of `9dac650`. **Not pushed, not deployed, not merged.** Try `?autospawn&arena=1`
  (add `&touch=1` for the phone kit, `&clock=20` for a short match), or walk to the desk on the Sports Ground's west rim.
- **MVIT Ground League / Ground-u Gethu Cup, Phase 1 (scene swap + floodlit arena + practice walk), 2026-12-14: commit `5a71fc6`**, on
  branch `feat/ground-league` from `main` at `2d64926`. **Not pushed, not deployed, not merged** (local-only, as asked). Try it with `?arena=1`
  or `?play=league` (with `&autospawn` to skip the spawn card), or walk to the desk on the Sports Ground's west rim and press E.
- **Sprint on a laptop + the lap's conduct floor, 2026-12-13: commit `d7dafbb`**, on top of `8e572b1`. **Not pushed, not deployed** (local-only).
- **Living-world Part B: PT Sir's chase, the skippable cut-scene and the Sports Ground redemption lap, 2026-12-13: commit `10cac5e`**, on top of
  `0d15bbd`. **Not pushed, not deployed** (local-only, as asked).
- **Follow camera overhaul (open-world framing, steering follow, spring arm, Biscuit at heel), 2026-12-13: commit `4495eaf`**,
  on top of `9e64485`. **Not pushed, not deployed** (local-only, as asked). Part B (PT Sir) is still the plan in Next steps.
- **Living-world gameplay, Part A (walking feel, snack in hand, Biscuit the canteen dog), 2026-12-13: commit `65aad81`**,
  on top of `c0d9ecd`. **Not pushed, not deployed** (local-only, as asked). Part B (PT Sir chase, cut-scene, redemption lap) is planned in
  Next steps, not built. Verify now takes about 6 minutes while a dev server and browser tabs are open (about 1 minute without).
- **Precision correction: steps in the park corner + south bed wall to wall, 2026-12-13: commit `8170b55`**, on top of
  `662a8b5`. **Not pushed, not deployed** (local-only). It supersedes the placement in the polish pass below (the steps' centre and the bed's
  `x = 24.2` cutoff). Targets: `tmp_refs/current-steps.jpg` vs `expected-black-steps.jpg`, `current-apj-corner.jpg` vs `expected-apj-extension.jpg`.
- **Geometry polish: diagonal park black steps + APJ south-west bed, 2026-12-13: commit `faf5b8f`**, on top of `d75e10b`.
  **Not pushed, not deployed** (local-only, as asked). Targets were `tmp_refs/expected-black-steps.jpg` and `expected-apj-extension.jpg`.
- **Front-campus authenticity pass + landscape HUD fix, 2026-12-13: commit `18274dc`**, on top of `76ecf0f`. **Not pushed, not
  deployed** (local-only, as asked). Reference photos live in `tmp_refs/` (gitignored, never committed).
- **Load balancing + Pondicherry Christmas pass, 2026-12-13: the local commit that adds this line**, on top of `c8e9dcf`. **Not pushed, not
  deployed** (local-only, as asked). Christmas is on by the calendar now (December), so the next deploy ships it.
- **Campus Security pass (guards, vision cones, ID lanyard, Campus Conduct), 2026-12-13: commit `c8e9dcf`**, on top of `3566651`.
  Deployed live 2026-12-13 (https://c5e2d0f5.mvit-world.pages.dev); the GitHub push stalled on sign-in and was left for the user to run from
  PowerShell (`git push origin main`). `tsconfig.tsbuildinfo` is now in `.gitignore` and no
  longer tracked.
- **Prof. Bora in West Parking (Pass 2), 2026-12-12: the release commit that adds this line** ("Add West Parking Prof. Bora homage, Kutty hunt,
  rotating Tea Run, and voice hook"), on top of `14b7547`, **deployed live to Cloudflare Pages** with Pass 1 (deployment URL in the release notes of
  that session; https://mvit-world.pages.dev is the main alias). An original homage: the live site carries no outside name, likeness or plate.
  He was first called Prof. Pattani; renamed to **Prof. Bora / Bora Sir** before release (Pattani read as a teasing nickname). Files and
  identifiers keep the old name (`pattani.ts`, `PATTANI`, `pattaniRig.ts`, `PattaniLayer.tsx`, spot id `pattani`) to keep the diff small.
- **Real Sports Ground (Pass 1) and the phone-test polish pass with `npm run shots`: commit `14b7547`**, deployed in the same release.
- **Beta release: thumb stick with sprint lock, commit `c3f26e4`, deployed live on 2026-12-11 (https://f45e0fe6.mvit-world.pages.dev).**
  The immersion and polish pass before it is commit `b0a0c49`.
- Live site: https://mvit-world.pages.dev (Cloudflare Pages project `mvit-world`, deployed by hand with wrangler).
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass. Verify takes about a minute.

## What changed

### Link preview and one NPC stories feature (2026-12-16)
- `scripts/og-cover.mjs` (`npm run og`): one headless page with `?cine=1&ultra=1` and the trailer's clock; `__cine.cam` held every step (one
  step per evaluate: many steps inside one task leave the drawing buffer blank), the canvas read as JPEG (its alpha reads transparent as PNG),
  then a second page lays the type (Bricolage Grotesque / DM Sans) and screenshots 1200 x 630. `--time=` and `--cam=from:at:fov` reframe it;
  the raw render goes to `tmp_shots/og-render.jpg`.
- `index.html`: description, canonical, `og:*` (type, site_name, title, description, url, image with secure_url, type, 1200 x 630, alt) and
  `twitter:*` (summary_large_image, title, description, image, alt). `core/siteUrl.ts`: `SITE_URL`, `shareBase()`; used by `inviteLink()`
  (`squad.ts`) and `FestiveCard`'s wish link.
- `hypeBook.ts`: `STORY_CARD = 'npc-stories'` (a hyphen: the card validator every client runs drops underscores), `legacyStory`, `cardOf`;
  `mergeHype` folds old `npc-<name>` cards into it (several old cards into one `added`); `VOTE_CARDS` lists only it.
  `hype.ts`: `HypeState.stories`, `readHype()` (migrates a saved copy: votes folded, the students this device backed kept as `stories`,
  rewritten at once), `backedStory()`, `supportStory()`. `votes.ts`: `cardsOf` reads old names as `npc-stories`, so old KV keys and devices not
  yet updated count once there. `HypeVote` takes `story={npc.id}`; `ProfileDrawer` shows the shared count; `HypeTotal` lists one entry.
  Copy: `hype.stories` replaces `hype.story(name)` in both voices. Verify: a new check for folding, migration, per-student memory and
  counting once, plus the server with old keys and old clients.

### Teaser "The Campus Never Closes" (2026-12-16)
- `edit.ts`: 16 shots with `clock`, `place`, `cues`, `hours` (timelapse); `LINES` typed in a word a sixteenth with the last word on a sticker,
  `SLAMS`, `TICKS`, `BELLS`, `COPY`. `Compositor.ts`: rolling clock badge, the big clock (open, timelapse with a sun track, spin, close), hour-driven
  grade, letterboxed timelapse, floodlight banks, whips. `score.ts`: ticking clock as the hi-hat, an electric college bell (24 Hz hammer), a D
  I-V-vi-IV groove with a hook, PT Sir's whistle on the drop, birds out and crickets in across the timelapse, 50 Hz floodlight hum.
- `cine.ts`: `__cine.hour(h)`, `__cine.cue(name)`, `snap`; `clockText()`. `palette.ts`: `?time=` takes optional seconds. App: `cineTime` overrides
  the hour, the chase cue. `cameraShot.ts`: `snap`. `Player.tsx`: steering in the visible lens's frame under `?cine=1`.
- `trailer.mjs`: `--only` captures only those shots; cues and the hour per frame; two steps a frame where the player moves; waits for `at=`;
  writes `-master.mp4`, then the share cut by two-pass at a bitrate for about 22 MB, retried lower if it lands over 25 MB.

### Launch trailer, rendered offline (2026-12-16)
- `npm run trailer` (Vite build, then `scripts/trailer.mjs`): capture every shot of `edit.ts` in both formats, compose, mux. ffmpeg must be on PATH.
- Act I campus (gate at dusk crane, Buddha orbit, Red Glass Tower tilt-up, aerial over APJ and the blocks, ONE CAMPUS / EVERY STORY slams), Act II
  life (Selvam Anna's ID check, Small Canteen with Biscuit, the friend at the pen bench waving, pen fight), the CAMPUS CONDUCT riser, the drop on
  PT Sir's chase and the lap, Act III APJ Space at Christmas night (canopy push-in, the bell, the star catch and Santa hat), the Blue/Orange
  curtain (GROUND-U GETHU CUP), Act IV the floodlit arena (aerial, paper shots, Bisleri squirt, exam desk, Give Proxy), NO VIOLENCE / JUST CAMPUS,
  the title with the URL, and the disclaimer at both ends.
- App: `?cine=1` only (no AdaptiveResolution, `window.__cine`). `?nosound=1` mutes a page without touching the saved switch.

### Live campus channel, votes through the site, Christmas postcard (2026-12-15)
- **Why players did not see each other.** `53f9fbf` and the lobby did not break the channel; settings, language and quality never touched it. Faults
  found in `campusNet.ts`: (a) a visitor whose hub did not answer (a sleeping phone keeps its id) moved to the next channel and stayed there, so
  two people could each be alone on a channel of their own; (b) a hub that lost its id to another one stayed an unreachable hub; (c) entering
  Ground League dropped the hub and everybody on it; (d) a broker that never answered hung the attempt for good, any other error meant a minute's
  wait, and a failed PeerJS download was never tried again; (e) PeerJS's two built-in relay servers no longer exist (no DNS entry).
- **Now**: hubs merge (probe, `room`, `move`), timeouts on every step, retries from 2 s, the id handed back on `pagehide`, a place kept through Ground
  League (pose bit 4, `AWAY`), keep-alives also before the first place is known. New ids `mvit-campus-v2-hub-N`: old and new builds do not meet.
- **Not solvable in code: no relay (TURN).** Two devices that cannot reach each other directly (often two phones on mobile data) still will not
  meet, in the campus or in a Ground League room. It takes a TURN server in `PEER_OPTIONS` (`squad.ts`).
- **Votes**: the pure part moved to `hypeBook.ts`; `functions/api/votes.ts` and `voteSync.ts` are new. Another device shows a vote within about
  three minutes (one listing every two minutes for KV's free plan, one question a minute), at once when both are on the channel.
- **Christmas chit**: `chitCard.ts` draws a 1080 x 1920 wine and gold postcard; phones share picture, text and link, elsewhere the picture is saved
  and the text with the link copied.
- Checks: meeting, waving, votes, hub reload, Ground League, a stolen id, a sleeping hub, a full channel, the vote server with and without KV,
  the postcard's words in both voices.

### Two-team lobby, bots on/off, Upvote the Game (2026-12-15)
- **Lobby**: Blue left, Orange right, 4 / 2 / 1 seats each. Every open seat is a button for host, guest and solo player. A guest's tap shows at
  once and goes to the host (`seat` message), whose `roster` has the last word when two tap the same seat. A smaller mode keeps people in the
  seats it still has, moves the rest to free ones, and benches the overflow (the host always plays).
- **Fill Empty Slots with Bots** (host or solo; practice always has bots): off, Start needs a player on each side and only players take the
  pitch. Somebody who leaves mid-match still becomes a bot, so the others can finish. Play Again with a side empty goes back to the lobby.
- **Athlete ids** now come from `seats.ts` on every screen (create, inputs, drops, this screen's own athlete). `stepMatch` drives athlete 0 from
  `remote` when the host sits elsewhere.
- **Two older bugs fixed on the way**: a guest whose host left mid-match took over the host's athlete instead of their own (`ownSetup`), and
  "X is helping you up" only worked for athlete 0.
- **⚙ Upvote**: one upvote and three reactions, once per device, through `castHype`, so they persist and sync like the other votes. The count is the
  votes this device has heard of, not a global total. The drawer scrolls on a short screen.
- Checks: seat moves, Start with bots off, a 2v1 and a 1v2 to the whistle with the host in the last seat, the upvotes.
### UX polish (2026-12-15, local only, branch `feat/ux-polish`)
- **Draw calls**: unchanged, 43 Full / 39 Fast, arena 26 + 3. Bubbles, the pinned chit and the cards are HTML. Fast draws 89.2% of Full's triangles.
- **Camera**: Follow aims at 1.4 m instead of the waist, stands 4.1 back with a 50 / 52 degree lens, and looks down about 30 degrees at most (it could
  reach 77). While you walk with no hand on it, it levels from the floor or the sky (`ViewRig.level`, at most 0.4 rad/s, after the 0.85 s look hold).
  Wheel-zoomed overviews past 24 units are left alone; they can no longer look straight down (Drone does).
- **Smooth / High**: any device whose main pointer is a finger starts on Smooth, iPads included. Somebody who once picked High on a phone keeps it.
- **Settings**: voice and graphics live in the ⚙ drawer; the title screen has General | Local (Tanglish) top right. Sound and full screen stay in the strip.
- **Landscape**: student and player cards on the left edge, the Daily on the right, 340 px or 40% of the width at most, ✕ always in sight.
- **Live players**: chat chip (T) beside Wave; a tap on a player now opens the card instead of waving. Lines: `person.lines`. New messages `act` and `chit`
  in `campusNet.ts`; an older build ignores them. One act per 0.9 s per player at the hub.
- **Hype**: `HYPE_GATE` is gone. Counts are real votes this device has heard of, so a new device starts near zero and catches up on the channel.
- **Chits**: 14 fortunes per voice (`festive.chits`). Share copies the fortune and the wish link. A newcomer gets the pinned chit from the hub.
- **Squad roster**: the seats already followed the mode in code (4 / 2 / 1). What stayed was the four-column row on a sideways phone, with gaps. Now the
  columns follow too, the label counts seats (`1/2`), and `rosterOf()` is checked by verify.
- **Next**: look at everything above on a phone both ways up; two real devices for bubbles, bumps, the pinned chit and the hype total.

### Live campus, Christmas sharing, Coming Soon votes (2026-12-15, local only)
- **Draw calls**: unchanged, 43 Full / 39 Fast. Live players share the students' instanced mesh; sparks, star and cake share the fairy lights' mesh.
  Triangles 76.2k Full, 68.0k Fast (89.2%; verify's limit is 90%, so the next addition should trim Fast).
- **Wish star**: E at the tree (or a tap on it). First of the day +10 coins, then "Ring Christmas Bell". The card has Share Wish Link (copies a
  WhatsApp text), Ring again and Holiday Snap (HUD off; a tap, Esc or H brings it back). A wish link lands the friend by the tree with a banner and Wave Back.
- **Instant catch**: a star or a plum cake drifts round the tree on a bell, and about every 55 s after dark. Jump to catch: +15 coins (**ten paid a
  day**, so a bell cannot be farmed) and a Santa hat for 4 minutes, seen by other players too.
- **Live players**: PeerJS broker only introduces people; positions go browser to browser, so players on one channel can see each other's IP address
  the way any WebRTC call does. Sent: name, department, shirt colour, style, position, votes. `?solo=1` stays off it (the shots use it).
- **Wave**: F or the chip within 3.4 units (about 4 m) of a player or a student; students turn and wave back.
- **Votes**: no server, so each device knows only the votes it has met on the channel. Counts start at zero and will grow slowly; a cleared browser
  can vote again, and a tampered client could invent voters. For real totals move `hype.ts` behind a backend (Supabase is the plan for progress).
- **Naming**: the car drive card is "Prof. Bora's Car Drive", not "Mr. Bean", following the no-outside-names rule of the Pass 2 release. Title: `registry.ts`.
- **Tested**: verify has new checks for all the rules; the channel (three players, hub leaving, offline) was run against a stand-in for PeerJS, **not
  yet over the real broker**.
- **Next**: look at the tree at night on a phone and a laptop, then two real devices on different networks (some mobile networks block WebRTC without a TURN server).

### Ground League sticky aim, arc, campus gear, desk and Duck (2026-12-15, local only)
- **Draw calls**: 26 in a full match, 3 more on a shadow redraw, both tiers. Arc, diamond, ink drops and stains share the old `league-fx` call.
- **Sticky aim** (`aimLock.ts`): locks on someone in sight within 0.30 rad (thumb) or 0.16 rad (mouse), holds through 0.35 s of cover. The thumb is
  helped gently while looking and firmly while Splash is held; the mouse only while splashing. Red-orange diamond on the target, orange crosshair.
  The aim help now leads by where a student really goes (`vx`, `vz`), not by where they face.
- **Arc** (`flightPath`): Paper Shot and balloon, while Splash or Zoom is held. The ring is the balloon's real burst radius. Zoom previews a throw.
- **Gear**: `pichkari` is now `bottle` everywhere (also `&gear=bottle`): Squeeze Bottle / Bisleri Squirt. The Paper Shot is two V-fingers with the
  band, no longer the wooden fork. Ink colours are `INK` in `leagueRules.ts`.
- **Arm**: hangs and swings when idle, snaps up for a splash or Zoom, for bots too. `ARM_HOLD` 0.2 s.
- **Desk** (`placeDesk`): 1.8 m ahead on the real floor, square to the aim; tries 1.5, 2.1 and 1.25 m when blocked; never on a student. With no room
  anywhere it does not open and keeps the charge (no message yet).
- **Duck stuck**: there was no overhead check to fix. On phones the button waited for a click, which a second finger never sends; in a room a guest's own
  crouch and gear never reached their own screen. Both fixed. Jump and getting up from a kneel also stand you up. The capsule never shrinks, so there is
  always room to stand and no nudge was needed.
- Verify: new checks for the sticky aim, arc against flight, desk placement over the whole walking map, and the pointer-down buttons.
- **Next**: look at it on a phone and a laptop (arc brightness, stain size, lock strength), and test Duck and gear as a guest in a real room.

### Landscape window bounds and PT Sir's zero-honour chase (2026-12-15, local only, branch `feat/ground-league`)
- **The Daily lost its header on a landscape phone.** Cause: `.tac-panel` is unlayered CSS, so its `height: auto` at 640 px and up beat
  the Daily's Tailwind `sm:h-[min(760px,88dvh)]`. The window grew to its content and was centred off both edges. The size now lives in
  `index.css`: every tactical window is capped at the screen height between the safe areas, less 2 × 8 px on a short landscape (`--tac-room`),
  `align-items: safe center`, and the header stays put while only the body scrolls. The title screen's Customize / Settings / Credits
  panels now scroll their body under a fixed header (the whole panel used to scroll, ✕ with it), and the match menu is capped too.
- **Short landscape** (`min-width: 600px` and `max-height: 519px`, `useShortLandscape()`): 8 px margins, a slimmer header (20 px title,
  36 px ✕), a wider window (780 px), canteen items and board cards two across (`.tac-grid`) with tighter padding, and the canteen's
  "Earn coins" footer scrolls with the list instead of taking a fixed band. 800 × 360: four snacks whole plus the next row.
- **PT Sir at Conduct 15 or less** (`PT_ALERT` in `ptSir.ts`): arms after 8 s (35 s otherwise), 06:00 to 21:00, a 45 s grace after the
  last chase or lap instead of the 4-minute escape / bail / fail cooldown (`mvit-pt-since` on the device), catch reach 1.8 (1.1), 15%
  faster (9.8, still under the 10.2 sprint), and if every spawn point stays in sight he appears anyway 6 s later. A stroller is caught in
  6.5 s (7.6 s otherwise). `?pt=chase` is now a live chase; the shot adds `&ptfreeze=1`.
- Verify: a new PT Sir check (alert hours, grace, 8 s arm, the in-sight fallback, a sprinter still escapes). Shots: `panel-daily-land`,
  `panel-canteen-land`, `panel-canteen-land360`, `panel-board-land`; `pt-chase` waits 12 s (the boot screen made 7 s too short).

### Combat feel, Custom HUD, boot + title, HUD V2, tactical panels (2026-12-15, local only, branch `feat/ground-league`)
- **Body (AvatarKit `LOCOMOTION`)**:
  - Raise, splash, relax: the arm comes up fast. It stays up 0.6 s after the last splash (`ARM_HOLD` in `MatchScene.tsx`), then eases to a low ready (4.0).
    The low ready is twisted out, so the gear in the right hand shows past the body in Shoulder. The lower 2.4 hold hid it behind the torso.
  - Strafing turns the legs (hip turn up to 0.72 rad) while the chest keeps the aim. Backing off runs the stride backwards.
  - The torso leans with the aim pitch and leans forward in a sprint. Landings bend the knees.
  - Lean and hip turn are packed into `iAnim.w` (from 1000 up; `setAvatarLean`). There is no 17th attribute. Leaving a match restores the idle phase.
- **Gear**:
  - Paper Shot is a wooden Y-fork hand slingshot. Balloon is two team-tinted balloons with knots. Gear in the hand is 1.25× size.
  - Slots pick on pointer-down and stop propagation, so the right-half camera drag never swallows them. `L.wantGear` holds a pick until the match takes it.
    `leagueMatch.drive` now applies picks while kneeling and in the countdown, so auto-switch no longer overrides a tap.
  - A fill bar shows reload or cooldown on each slot, and a conic fill shows it on Desk.
- **Camera (`tpsCamera.ts`, `Player.tsx`)**:
  - A critically damped spring arm (`springArm`, `TPS.spring`: 26/s in, 5.5/s out, 0.16 slack) sits on top of the swept boom.
  - The boom keeps a `TPS.floor` (0.62) when only a rim ray grazes an edge, but only if a short look from the floored lens is clear. Without that check it sat behind the speaker edges.
  - Fast aim deltas are buffered and spent over a few frames (`TPS.turn`).
- **Feed**: the crate notice is a 3 s gold line in the top-right feed ("The crate is glowing: grab it!"). The crate chip is gone.
- **Custom HUD (Ground League only)**: `core/league/hudLayout.ts` and `ui/league/HudEditor.tsx`.
  - Drag Joystick, Splash, Jump, Duck, Desk, Zoom, Weapon Bar and Minimap. Size goes 70-140% and opacity 40-100%.
  - Presets are 2-Thumb Default and 3-Finger Claw. Reset works on one control or the whole layout.
  - Layouts are saved per orientation in localStorage (`mvit_league_hud_v1`).
  - Opened from ⚙ Custom HUD in the Squad Lobby, or from the new ⚙ match menu (Resume, Custom HUD, Leave). The ⚙ replaced the ✕.
- **Boot screen**: inline HTML/CSS in `index.html` (`#boot`, `window.__boot`): "MVIT WALK AROUND" synthwave logo, gold/crimson bar and rotating campus tips.
  `main.tsx` and `ui/title/BootProbe.tsx` drive progress and fade it out on the first frames.
- **Title screen** (`ui/title/TitleScreen.tsx`, `core/scenic/titleShot.ts`): the live campus at 20:40 at the Main Gate, framing the avatar.
  - The left menu has Enter Campus, Ground League (4v4), Customize, Settings and Credits.
  - The quick bar has Name, Dept (CSE, IT, AI&DS, ECE, EEE, MECH, Visitor) and Avatar (Boy, Girl, Neutral).
  - It works in portrait and landscape. The old SpawnModal shows only for a returning profile now.
- **HUD V2 (`CampusHUD.tsx`)**:
  - An angled location card with a crimson compass, and a single top-right strip: name, coins, sound, fullscreen, quality.
  - FOLLOW [V] chip, an angled crimson action banner, a double-ringed JUMP, and a golden toast strip.
- **Tactical panels**: `Sheet.tsx` is rewritten as the V2 frame (banner, General|Local pills, slate cards, tabs on phones with `tab` labels).
  The Campus Board, the Canteen and the MVIT Daily use it.
- **Checks**: verify adds the spring arm, the grazed-edge floor, the HUD presets, the lean packing and the gear pick while kneeling.
  `npm run shots -- title hud-v2 panel hud-editor gear` captures the new screens.
- Budget unchanged: 43 calls on Full and 39 on Fast in the open world. The HUD, editor and title are DOM.

### UX declutter, camera pitch, fullscreen, ambience and the Squad Lobby (2026-12-14, local only, branch `feat/ground-league`)
- **Declutter**:
  - The match kill-feed is a compact top-right list: at most 3 one-line entries at 11px, each fading after 2.2 s (`FEED_SECONDS`, `FEED_LINES` in `MatchScene.tsx`).
    On a sideways phone it sits left of the mini-map. The old centre toast is gone, and "crate ready" is a chip in the feed.
  - Downed and respawn show as a slim centred pill above the gear bar (`.league-down`).
  - The open world shows one toast at a time, compact, top centre. The others wait in a queue of 4, and a waiting one shortens the current one to 2.2 s (`Toasts.tsx`).
  - Conduct stamps render inside the toast column, so they can no longer overlap a toast or the Pen Fight headers.
  - Kutty Is Missing is a corner timer chip (`ActivityCard.tsx`).
- **High ground**: Shoulder lifts the pivot up to 0.28 m when aiming steeply down (`TPS.downLift`).
  The headless shots from the tower and bus at pitch 0.85-1.1, on desktop and a sideways phone, never showed the head under the top-left card.
  The report was not reproduced, so this lift is only a safety margin.
- **Camera pitch**:
  - Follow pitch range is `[-1.13, 1.34]`. Below `BOOM_LOW` (-0.26) the boom stops dropping and the lens tilts up instead (`skyTilt`), giving about 65° of sky view and never going into the ground.
  - Eyes reaches ±80°.
  - `?look=N` sets the opening pitch for shots.
- **Canteen**:
  - Ordering from within 3.2 m first snaps you to `CANTEEN_STAND` (spots.ts), clear of the counter and the roof.
  - Tea and Egg Puff show as the ☕ and 🥐 emoji (`SnackIcon.tsx`).
- **Biscuit**: stamina 15 → 45 s, recovery 5 → 4 s, lost gap 18 → 30 m, home leash 40 → 55 m. He now follows from the canteen to the Main Gate and APJ.
- **Fullscreen** (`core/fullscreen.ts`, `ScreenButton.tsx`):
  - `requestFullscreen` with the webkit fallback, plus `screen.orientation.lock('landscape')`. Touch devices get both on Play, on entering Ground League, and on the "Rotate & Fullscreen" prompt.
  - The ⛶ toggle is in both HUDs and hidden where unsupported. On an upright phone in a match it is also hidden, because the score takes that row and the Rotate & Fullscreen prompt does the same job (`tps-hud-portrait` overlap check).
  - `public/manifest.webmanifest` (display fullscreen) and `icon.svg`.
- **Ambience** (`core/audio/worldAmbience.ts`, `ambience.ts`):
  - One zero-asset Web Audio mix roams with you:
    - day: breeze and birds;
    - night: crickets, with pentatonic chimes at APJ (main_block) at Christmas;
    - arena: crowd murmur, a cheer on a soak, and a 132 bpm drum during the countdown and when a side is 2 points from the target or the clock is at 20 s or less.
  - It starts on the first gesture and follows the 🔊 mute.
- **Squad Lobby** (`ui/league/LeagueLobby.tsx`, `core/league/squad.ts`): opens on every way into Ground League unless `&autostart=1` is given.
  - Modes: 4v4 Clash to 15, 2v2 Duo to 10, 1v1 Showdown to 7, and Practice (offline, bots).
  - Four Blue seats, with Orange shown once humans overflow.
  - Create Room makes a 4-digit code. Join Code joins one, and Copy or Share Invite gives `?arena=1&room=XXXX`.
  - Start Match fills the empty seats with bots. Guests wait for the host, and an end card offers Lobby and Play again.
  - `leagueMatch.ts` now takes `teamSize`, `humans` and `target`. `athleteIdOf` puts the Blue seats first.
- **Online play** (`squad.ts`, `matchNet.ts`):
  - PeerJS (lazy chunk of about 117 KB) on the public PeerJS cloud server, with peer id `mvit-ground-league-<code>`. The host is authoritative.
  - Guests send their input 20 times a second. The host steps everyone (`stepMatch(..., remote)`) and sends a snapshot of under 1.3 KB 12 times a second: positions, aim, states, pieces, desks, crate, score and events.
  - Guests keep their own position and ease the others.
  - A guest who drops becomes a bot. If the host leaves, the guest is told and carries on.
- **Verify**: new checks cover the lobby modes, a three-human 2v2 room run on host and guest (score, states and positions within a metre), the snapshot size and the Follow and Eyes pitch.
- **Shots**: every arena shot now carries `&autostart=1`. New shots: `squad-lobby` (+ `-landscape`, `-phone`), `match-feed` (+ `-desktop`), `match-tower-down` (+ `-phone`), `match-bus1-down` (+ `-phone`) and `follow-sky`.

### Ground League as a true third-person shooter (2026-12-14, local only, branch `feat/ground-league`)
The brief: replace the match's open-world camera, input, aim and combat HUD with a TPS system, following the `tps-combat-feel` skill
(`.claude/skills/tps-combat-feel/SKILL.md`, now committed).
- **Camera** (`src/core/league/tpsCamera.ts`, new, pure, shared with verify): only **Shoulder** and **Eyes** in a match (`LEAGUE_CAMERA_MODES`; V
  toggles them). Shoulder sits 2.15 back and 0.62 right of the head, looking straight down the aim. An upright phone gets 2.6 back and 0.5
  right, so the crosshair never runs through your own body. The lens is a probe ball:
  - an overhead ray, a side ray and a five-ray boom place it;
  - a floor guard keeps it out of the ground when you look up;
  - `settleLens` pushes it off anything within 0.2 m (Eyes 0.13 m) in 14 directions, and falls back along the boom to the head.
  - Player's spring arm comes in at once and goes out gently.
- **Why it clipped before, and what changed under it**:
  - Camera rays were one-sided against one-sided colliders: they are now double-sided BVH casts (`tpsRay` in Player, `arenaRay` in verify).
  - Raised colliders (`y0 > 0.5`, such as the roof bridge deck) had no underside: `ColliderSet.build` now adds one. This also affects campus
    colliders; verify's collider checks still pass.
- **Movement**: the body always faces the camera's yaw. W walks into the crosshair, S backs off, A/D strafe. Sprint only while moving forward.
- **Aim**: the lens's ray through the middle of the picture finds the first of cover, open desks, the ground or an opponent
  (`crosshairTarget`). The splash leaves the **right** hand (`handAt`, shared with `release()`) for that point. The old code took the left hand.
  Touch has gentle magnetism towards an opponent in line of sight within a small cone (stronger while firing).
- **Feedback**: an X hitmarker with a pop (`sfx.marker`), a pink arc pointing to where a splash came from (`L.incoming`), and a Cleanliness bar
  with a team chevron over every opponent (`league-tags`, one instanced billboard, +1 draw call: 26 + 3 shadow in a busy match).
- **Laptop** (`useMatchMouse` in `MatchScene.tsx`):
  - The first click takes the pointer lock ("Click to aim · Esc for cursor"). Where the lock is refused, drag-to-look takes over.
  - Left-click splashes, right-click holds Zoom, 1/2/3 or the wheel pick gear, E or Q opens the desk, C ducks, Space jumps, hold F to High-Five.
  - Hooks for verify and shots: `window.__leagueAim(yaw, pitch)` and `?pitch=`.
- **Phone**:
  - A floating stick on the left 45% (MobileControls' `arena` prop): the inner ring walks, the edge sprints.
  - Dragging anywhere on the right aims, and so does dragging on Splash while firing.
  - Gear bar bottom centre. Splash under the right thumb, with Zoom, Desk, Duck and Jump on an arc round it.
  - Upright, a dismissible "Rotate phone for best arena view". The arc pulls in and the map shrinks on short landscape screens.
- **Eyes viewmodel**: `viewmodelMatrix` in `gearMesh.ts`, bottom right, at most 5% of the screen (the limit is 12%).
- **Spawns** moved to open ground: Blue at u -13.2 on the lane between the DJ stage and bus 1 (v -5.6 to -2.0); Orange at u 13.2 (v ±0.7, ±2.0).
  The full boom fits behind each, with 10+ units open ahead.
- **DJ speakers**: the floodlit night leaves the faces turned to the middle in deep shade, so a near-black cabinet filled the Eyes view as a
  black slab. Speaker cabinets (stage and the mid stack) are now charcoal with glowing LED bands and woofer rings on every face (`cabinetRings`).
- **Copy**: new lines in both voices (views Shoulder/Eyes and Kannu, zoom, jump, the aim prompts, the rotate banner).
- **Checks**:
  - Verify, new:
    - ducked against every face of the stage, its speakers, the speaker stack, bus 1, the van, the tent and the can wall, the lens never enters
      a prop, never cuts a surface with its near plane and never fills a quarter of the picture (76 spots, 14,592 frames);
    - spawns; crosshair convergence for every gear at 3 to 25 units; Shoulder framing on laptop and both phone shapes; viewmodel share;
      the look hooks.
  - `npm run shots -- tps`: strafe framing, Eyes and Shoulder at the DJ speaker, and the touch HUD both ways up. On the touch shots it fails if
    any control or HUD panel overlaps another: 0 overlaps.

### MVIT Ground League, Phase 2A (2026-12-14, local only, branch `feat/ground-league`)
From the walk test of `9dac650`: the arena gets hide-and-hit cover, the player gets three splash gears and a pop-up desk, and the practice walk
becomes a local match: you and three Blue bots against four Orange bots, first to 15 soaks or three minutes. Never a shoot-out: splashes,
Cleanliness, kneeling to wipe off and High-Fives.
- **Cover** (`COVER`, `DRUMS` in `arenaLayout.ts`, built in `buildArena.ts`):
  - **Round the middle**: four odd shapes, none in line:
    - a tilted flight case on a second case (1.02 high);
    - a scoreboard on struts (1.22);
    - three stacked speaker cabs;
    - a pile of PT mats (0.72, hides only someone kneeling).
  - **Bus roofs**: an AC unit and a luggage rack on each bus, on the side facing the middle, so the walkway stays open along the other rail.
  - **Bus 2**: a crate stair (13 rises of 0.2) out of its Orange-facing end. Orange can now get up without crossing to the ramp; verify proves
    the route never enters Blue's half.
  - **DJ stage**: a waist-high console along the front.
  - **Referee tower**: fest banners tied on the -u and -v rails. The +v rail stays a rail.
  - **North flank**: Bisleri crates and two towers of red chairs.
  - **Orange's water cans**: now an L of chest-high peek corners.
  - **Colour drums**: four gulal drums at the choke points. A splash bursts one into a neon cloud that splashes everyone within 2.5 m, and it
    comes back after 25 s.
  - **Centre crate**: wakes at 30 s, then every 40 s. Whoever reaches it first gets 6 s at 1.3x speed and a desk refill.
  - **Rails and nets**: a new `rails` collider set (bridge rails, bleacher back rail, tower +v rail, scoreboard struts) stops the player but not
    splashes. `ArenaGeometry.cover` holds everything that stops splashes, cricket nets included (see-through to the camera).
- **Gear** (`leagueRules.ts`, `gearMesh.ts`; names in both voices):
  - **Paper-Bullet Flick** (Local: *Backbencher Paper Shot*): V fingers, a rubber band that pulls back between shots and snaps, a folded white
    V of paper. Endless, fast, accurate, full walking speed, elastic twang.
  - **Fest Pichkari**: a mid-range stream from a 40-unit tank that refills when you stop squirting.
  - **Double Water-Balloon**: two balloons that refill every 2.8 s; a heavy lob that bursts in a 1.6 m ring.
  - **Pop-Up Exam Desk**: 2 charges, one back every 20 s. It opens in front of you, takes 5 splashes, then folds (14 s at most). It also stops
    the player and the bots (a `StaticCollider` that mounts and unmounts).
  - One mesh draws all three gears (a kind attribute folds the unused parts away). In Eyes view it sits in the lower right of the picture, like a
    snack. The aiming arm is a new carry pose (4.5).
- **Crouch**: C or Duck. Your body drops 0.3 and the camera 0.34, you walk at half speed, and you cannot run or jump. Stand up to splash over
  waist-high cover.
- **The match** (`leagueMatch.ts`, pure, shared with verify):
  - 3-2-1 countdown, then "Splash!".
  - Cleanliness starts at 100 and dries back after 4 s untouched.
  - At 0 you kneel and wipe (5 s). A teammate who holds High-Five (Local: *Give Proxy*) for 1.3 s brings you back at 45; otherwise you
    respawn at your tent after 2.2 s.
  - A soak scores 1 for the other team. The aim help is a cone: 0.24 rad on touch, 0.09 with a mouse.
  - The end card names the winner, the score and the Player of the match (soaks, splashes landed, High-Fives), with **Play again** and
    **Return to campus**.
- **Bots** (`leagueBots.ts`, `navGrid.ts`, `matchWorld.ts`):
  - Seven bots share one avatar draw call, in team jerseys that take the other team's colour as they get soaked.
  - They walk a 0.3 m map flood-filled with verify's own rules (rise 0.3, body 0.34), with A* and string pulling. They climb the ramp, the
    bridge, the crate stair and the tower.
  - Each has a role: a perch on the bus roofs, the tower, the middle, a flank.
  - They peek from cover when hurt, open desks, go for the crate, High-Five kneeling teammates, and pick gear by range.
- **HUD** (`ui/league/MatchHUD.tsx`, CSS under `league-` in `index.css`):
  - **Score and clock:** the header sits top centre. On an upright phone it takes the team chip's place, and LeagueHUD hides the chip and the
    grid label there.
  - **Your state:** Cleanliness under the chip; a feed of who soaked whom; the aim mark with a flash when your splash lands; the countdown.
  - **Events:** a crate toast, the kneeling card, and the High-Five hold (a button on a phone, hold E on a laptop).
  - **Controls:**
    - Laptop: gear slots 1, 2, 3, then Desk (G), Duck (C) and a line of keys. Click or F splashes, Q cycles the gear.
    - Phone: a big Splash button left of Jump, and gear, desk and duck in a row above. On a sideways phone the feed moves under the score.
  - **End card:** it lets go of the thumb stick.
  - **Keys:** Q no longer eats a snack in the arena.
- **Shots** (`npm run shots -- match`, 8): `match-cover` (drone), `match-bus2-climb`, `match-paper-follow`, `match-paper-eyes`,
  `match-desktop`, `match-phone`, `match-landscape`, `match-end`. New URL params: `&clock=N`, `&gear=`, `&firing=1`, `&duck=1`.
- **Verify** (+9 checks, all pass):
  - **Budget:**
    - A busy match per tier (forty seconds of an all-bot game, then every desk open and a splash from everyone): within 60 calls with the
      shadow redraw.
    - Fast stays under 90% of Full in the match too.
  - **Cover and drums:**
    - Chest-high cover hides a crouched body from two sides or more. The mats hide someone kneeling, and the nets stop splashes.
    - The drums stand clear of everything and can be walked round.
  - **Bot walking map:** it reaches every role spot. Orange's climb onto bus 2 never enters Blue's half.
  - **Shooting:**
    - A flick from 4 m lands.
    - A 0.15 rad miss misses, and the aim help turns that miss into a splash.
  - **All-bot matches (three seeds):**
    - Every match ends, and both teams score.
    - Nobody leaves the arena and nothing goes NaN.
    - Roofs and tower get held.
    - Soaks, High-Fives, respawns, drums, desks and the crate all happen.
  - **Words:** the violent-word list allows the one phrase "paper shot" (a folded paper off a rubber band). Two words were caught and changed:
    "a dead heat" became "level at the whistle", and the Local crouch "kunji" (on the college-safe list) became "kuni".

### MVIT Ground League, Phase 1 (2026-12-14, local only, branch `feat/ground-league`)
A 4v4 Sports Day arena on the real Sports Ground, Team Blue vs Team Orange: a splash-and-tag fest fixture, never a shoot-out. Phase 1 (option A
of the brief, plus the HUD shell and the way in and out) builds the place and the scene swap. Bots, gear and scoring are Phase 2 (Next steps).
- **Where**: the arena is laid on the football pitch (`ARENA` in `league/arenaLayout.ts`). In its frame `u` runs the pitch's length (Blue's tent
  at -u, Orange's at +u) and `v` runs across. The blueprints' 60 x 36 m were fitted so the two campus goals stand where the arena's goals stand. The
  barricade is 54 x 35 m; the south corners reach 0.5 to 0.9 units onto the grass verge (the pitch sits south in its earth), and the arena floor
  covers them.
- **The ground** (`buildArena.ts`, GeoBuilder, colliders from the same builders; 8.3k solid triangles Full, 6.4k Fast). Blue half (grids 1 to 4):
  - Blue striped shamiana tent with a team bench.
  - Four-tier bleacher.
  - Bus 1 and bus 2 (the campus bus shape, exported from `props.ts`) on one line, angled. An 18-slice wooden ramp climbs from bus 1's rear to its
    roof (2.58), and a railed plank bridge crosses the 5.6 gap to bus 2.
  - Angled DJ stage with speakers and six steps.
  - Two cricket net cages, tyres, drums and the cricket strip with stumps.

  Orange half (grids 5 to 8):
  - Orange tent.
  - Three fest banners, water cans and a mini van.
  - Four benches and a trunk.
  - A referee tower (12 steps to a 1.9 deck).
  - A tea cart and a food stall.

  Around and in the middle:
  - The glowing supply crate (pulsing smoke) at the centre spot.
  - Barricade boards with printed fest slogans ("PLAY FAIR · STAY DRY", "SPORTS DAY 2026", "GROUND-U GETHU CUP"), and a 6-high thin stop above
    them, so nobody leaves from a bus roof and the camera still looks over.
  - Goals with nets, and four floodlight masts with glowing heads and pools.
- **The swap** (App + `campusScene.setHibernate`). The curtain is a Blue panel and an Orange one closing in 0.26 s, holding about 0.2 s and
  opening in 0.3 s (0.76 s in all; reduced motion cuts).
  - **While the curtain is closed:** the campus sleeps. Only `SKYLINE_SHELL` stays drawn: the ground, the east blocks around the Sports Ground,
    the trees and palms, and the sky. Everything else is hidden in place, with no rebuild.
  - **What App unmounts:** students, news stands, the canteen layer, the pen bench, Prof. Bora, guards, Biscuit (sent home if following),
    PT Sir, and the season layers (Christmas: 990 bulbs, the tree).
  - **Lighting and shadows:** the shadow square pins to the arena (`ARENA_SHADOW`, half 30, sharper than the campus's 52). The palette becomes
    `leaguePalette()`, a floodlit evening.
  - **Loading:** the arena chunk is lazy (`React.lazy`, 9 kB gzip, `ArenaWorld-*.js`). The curtain opens once `arenaReady` is set and the player
    has landed on Blue's first spawn.
  - **Leaving** (✕ Leave) runs the same in reverse: the session ends and the arena unmounts with its colliders, materials and GPU buffers. The
    player stands in front of the desk again, and the campus wakes exactly as it was drawn (verify compares visibility before and after).
  - **Campus colliders** stay mounted all along. Verify proves that nothing of the campus stands inside the barricade except the four goal
    posts.
- **Ways in**:
  - The Campus Board card ("GROUND LEAGUE · Sports Ground" note; Clash Squad's placeholder entry is replaced).
  - The **Ground League desk** on the Sports Ground's west rim, where the footpath arrives: a table in team colours, a trophy, bibs and a
    roll-up banner. It is the `league` spot, and E opens the lobby.
  - The lobby (`LeagueLobby`): what is open today, how it works, "You play for Team Blue", Enter.
- **Arena HUD** (`LeagueHUD`, in place of the campus HUD; the touch stick and Jump stay):
  - **Top left:** a team chip "MVIT Ground League · Practice walk · Team Blue", and the grid label ("Grid 3 · Blue tent") from the blueprints'
    eight grids.
  - **Top right:** View (V) and ✕ Leave, with the arena mini-map under them (tents, buses, stage, tower, crate, the player's arrow).
  - **Keys:** R still switches running.
  - **Layout:** upright on a phone the title wraps to two lines; sideways it fits on one.
- **Lighting**: still one hemisphere and one sun. The sun becomes a cool white key at 0.85 (a little over the 20:00 moon) from the south-west mast's
  side; the hemisphere is night blue over warm earth. Additive glow pools under the masts lift the pitch, and the lamp heads use `SURF.LAMP`.
  No light objects (verify).
- **Copy**: `league` in `dictionary.ts`, both voices (lobby, curtain, HUD, the eight grid names, the desk spot). Verify has a new violent-word
  list (kill, shoot, gun, weapon, dead, die, eliminate, blood, bomb, grenade, sniper, headshot, ammo, attack, war, fight, enemy and more) over all
  league text, on top of the college-safe Local list.
- **Staging**: `?arena=1` or `?play=league` enters after arrival; `&at=x,z,yaw,y` stands elsewhere on the ground (the shots use it).
- **Verify** (+16 checks, all pass):
  - Geometry is finite in both tiers. The footprint sits on the ground. The masts are clear of trees and buildings.
  - The campus leaves only its goal posts inside the barricade.
  - A flood fill from Blue's spawn reaches both bus roofs (ramp, bridge), the tower deck, the stage, the bleacher top and Orange's spawn, and never
    passes the barricade.
  - All eight spawns are free, and the grids cover the ground.
  - Desk spot and the return point; the curtain's length.
  - Per tier: asleep, only the skyline shell is drawn; the calls and the shadow pass fit; waking restores the picture. Fast stays under 90% of Full.
  - No lights; both voices; nothing violent.
  - The react stub in `verify-world.mjs` gained `lazy`.
- **Shots** (`npm run shots -- league`, 9): `league-wide` (drone), `league-player`, `league-ramp`, `league-bridge` (on bus 1's roof), `league-tower`,
  `league-hud-phone`, `league-hud-landscape`, `league-debug`, `league-desk` (the campus desk at 18:30).

### Sprint on a laptop, and a lap that clears a bad record (2026-12-13, local only)
From laptop testing of `8e572b1` with the meter under 25: it was not obvious how to sprint, a stroll lost to PT Sir and to the 18 s lap, and +25
from 15 to 24 still left the player under 50.
- **Shift checked**: `run` is Shift Left and Right by key and by code, so it runs with WASD and with the arrows. Found and fixed: drei's
  `KeyboardControls` never hears a key-up that happens while the window has no focus (Alt+Tab, a browser shortcut, the Windows Sticky Keys
  prompt after five taps of Shift), so Shift or W stayed pressed on return. App now lets go of every mapped key on `blur` and when the tab hides
  (made-up key-ups; the cut-scene's Skip ignores those, `isTrusted`).
- **Run switch for keyboards** (`controller/runToggle.ts`): **R** or a **Walk / Run pill** under the view button (desktop only) keeps you
  running without holding Shift; Shift still runs while held. Lasts for the visit. The controls reminder lists it (`R keep running`).
- **Hints where they matter**: the chase toast names the control for the device (keyboard: "PT Sir is behind you! Hold Shift to sprint" /
  "PT Sir pinnaadi varraaru! Shift amukki odu!"; touch: push the stick to the edge); the lap card shows a sprint line (`sprintHint` on an
  `ActivityPlugin`, so any timed run can have it); a lap out of time says how to sprint through the gates. Bail (✕) is unchanged.
- **Conduct floor**: `CONDUCT_RULES.lap` has `floor: 55`, so a finished lap sets the meter to `max(score + 25, 55)`, capped at 100 (10 or 24
  become 55, 40 becomes 65). Still once a day. `floor` works for any reason.
- Verify: the lap check now covers 10, 24, 40 and 90; a new check covers Shift, the R switch and the device hints. No geometry changed; no shots.

### Living-world Part B (2026-12-13, local only): PT Sir, the cut-scene and the redemption lap
Built from the plan that was the first of Next steps, with one change: PT Sir runs on the **player's own footsteps** (as Biscuit does), not on a
grid built from the solids. Every spot he stands on is one the player stood on, so he cannot cut through a wall, and verify can prove it.
- **When he comes** (`world/ptSir.ts`, pure): meter under `PT_CONDUCT` 50, 08:00 to 18:00 IST, the player free (no window, errand, match, seat or
  cut-scene) for `armSeconds` 35, no cooldown, no lap finished today. He appears `spawnBack` 22 back along the footsteps, only off screen, with a
  red "!", a long whistle (Biscuit tucks in behind your legs, the existing whistle hook) and a toast; 1.3 s later he runs at 8.5 units/s.
- **Chase**: a stroll (3.6) is caught in about 7.6 s; a sprint (10.2) after a second to react loses him in about 7.8 s (the gap along the
  footsteps passes 45); he gives up after 25 s. A short whistle every 3.2 s. The last 2.6 units are a straight lunge, only where a ray says the
  way is clear. Lost, he stands hands on knees, then leaves once out of sight. An errand, a match, a seat or the map calls a chase off at once; a
  window makes him wait.
- **Cut-scene** (`PtSirLayer.tsx` camera beats, `ui/cutscene/Cutscene.tsx` overlay), 8.6 s: (1) over the shoulder, close on him blowing the whistle,
  name card "PT Sir / Physical Education" slammed in, subtitle; (2) a side-on two-shot, him wagging a finger, fading to black while the player
  (and Biscuit, if with you) are moved to the start line; (3) wide from behind the pair, him pointing down the lane (framed further back on a
  portrait phone). Letterbox bars, subtitles in both voices, **Skip always on screen**; Space, Esc or Enter skip too, on key up, so a held Space
  never becomes a jump on the start line. `CameraShot.cut` jumps a framing (used under the black).
- **Lap** (`activities/ptLap.ts`, a mission not on the board): eight beacon gates round an oval inside the pitch (anticlockwise from above, north first),
  the last on the start line, 18 s (a run takes about 7.7 s, a thumb about 10.6 s, a stroll runs out). Sideline shouts at gates 2, 4 and 6, a tick
  at each gate. PT Sir times it from the infield with his stopwatch. Finish: +25 conduct once a day (`CONDUCT_RULES.lap`, stamp "LAP OF HONOUR" /
  "LAP MUDINJIDUCHU!"), his thumbs-up, Biscuit hops with a heart if it came along. Out of time: he shakes his head. ✕ on the card bails: a long
  whistle, the Gate Rebel line, no conduct change.
- **Cooldowns** (`PT_COOLDOWN`, kept on the device so a reload does not bring him back): 10 min after a lap, 4 min after an escape, a bail or a
  lap out of time; and none for the rest of the day once a lap is finished (it counts once a day).
- **Rig** (`ptRig.ts`): one draw call on the guards' skeleton: navy tracksuit with white stripes, red cap, towel, whistle on a yellow cord,
  stopwatch; his own ground shadow and the "!" in the same mesh; casts nothing into the shadow map. A `DetailZone` that follows him (`ptZone`).
- **Staging** (shots and by hand): `?pt=chase` (frozen mid-run behind you), `?pt=cut&beat=0..2` (held on a beat), `?pt=lap` (`&gate=N` steps
  through the first N gates).
- **Verify**: 9 new checks (when he comes and never during anything else; caught or lost, on the footsteps only; called off; on free ground at the
  Sports Ground; the timeline, the move under black and Skip from every beat; the lap's gates, order and timing; +25 once a day, 30 to 55; copy
  both voices; the rig's gestures and uniforms). The lap copy joined the risky-word audit.

### Follow camera overhaul (2026-12-13, local only): the whole body in the picture, the view turns with you
From live play of `9e64485`: in Follow the player sat at the bottom edge, cut off at the chest under the buttons, and A/D turned the body but not
the view. Reference `tmp_refs/ref-gta-pov.jpg` (an open-world over-the-shoulder view; not committed).
- **Framing** (`viewModes.ts`): Follow is now 4.0 back (4.45 on a portrait phone) at pitch 0.15 with lift 0.6, so the camera stands about 2.0 units
  (2.4 m) up; it aims at the waist 0.3 ahead (`aimHeight()`, `viewAim()`), with a 0.32 shoulder offset to the right on landscape screens
  (0.1 on portrait), vertical lens 46 landscape / 50 portrait. Desktop: body 40% of the height, feet at 0.74, player 0.45 across; 360 px phone:
  33% tall, feet at 0.70, clear of the stick and Jump. Was 8.5 back aiming 2.75 above the body. Zoom (wheel) still runs out to the drone.
- **Arrival**: map travel and the first spawn keep their wide view (10.5 / 8.5) and **settle in behind you once you walk** (`ViewRig.settle`;
  a hand-set zoom is kept). A snap move (`?at=`, scenes) goes straight to the follow framing.
- **Steering follow** (`turnFollow.ts`, rewritten): the view turns in proportion to how far the steering points off straight ahead, A or D alone at
  the top rate (2.0 rad/s walking, 2.7 running), W with D about half; it builds in fast and coasts a moment after a key is let go (a tap turns
  about 20 degrees). Backing up, a crooked thumb or pushing a wall still turn nothing. After a drag (mouse or the right-hand touch area) it
  waits `LOOK_HOLD` 0.85 s (was 1.75) and eases back in over 0.7 s.
- **Sprint**: in Follow the camera eases 0.7 further back and the lens 3.5 degrees wider (none of it with reduced motion).
- **Spring arm** (`Player.tsx`): walls pull the camera in at once and it lets out gently (`ARM_RELEASE` 3.5/s) instead of snapping back; a veranda
  post or truss leg (thin colliders) now pulls it in only when it is within `POST_NEAR_LENS` 1.8 of the lens, where it would fill the picture.
- **Biscuit at heel** (`dog.ts`): follows on your footsteps as before, but 0.35 to 0.96 behind and `DOG_HEEL` 0.55 to your right, so the follow
  camera sees it; it squeezes in when a wall or post leaves less room (`room()`, a ray against the colliders in `DogLayer.tsx`), looking a step
  ahead so it moves over smoothly. Sits beside you when you stop. `?dog=follow` now waits until the staged move has landed (on a busy machine
  the old 1.4 s timer adopted it at the gate and the move sent it home: that is why Part A's dog shots showed it begging at the stall).
- **Eyes view**: a held snack peeks into the lower right corner (the same mesh, placed against the camera in `onBeforeRender`: no new draw call,
  no lag); it rises in when taken, goes to the lips and out of sight when eaten, down and away when given.
- Front, Drone, Sit & Chill and Pen Fight are unchanged (their shoulder offset and look-ahead are 0; scenes still borrow the camera).
- **Verify**: new checks for the framing (body, Biscuit at heel and the road ahead projected on desktop, two phones and a sideways phone, also
  sprinting), the arrival settle, the steering rates and the tap, and Biscuit keeping off a wall and squeezing past a pillar.
- **Shots**: `follow-desktop`, `follow-phone` (360 px), `dog-eyes` re-taken.

### Living-world gameplay, Part A (2026-12-13, local only): walking feel, snack in hand, Biscuit the canteen dog
Part B (PT Sir chase, cut-scene and redemption lap) was planned here and is now built: see Living-world Part B above.
- **Walking** (`controller/motion.ts`): walk 5.6 -> **3.6** units/s (about 4.3 m/s, a brisk stroll); run stays 10.2, so every Tea Run and Kutty
  route is timed as before (verify walks them). The avatar's stroll stride is a little slower to match (`AvatarKit.tsx`).
- **Eyes view feel** (`controller/walkFeel.ts`, applied in `Player.tsx` only in proportion to `view.eyes`): a figure-8 head bob driven by the
  distance walked (pi of phase per step, cadence 1.4 + 0.16 x speed steps/s, so 2/s strolling and 3/s sprinting), weight shift and micro-roll,
  soft starts and stops, a lean into turns, a spring dip on landing, breathing when standing, +5 degrees of lens at a sprint. What it adds is taken
  off the camera first thing next frame, so it never accumulates. `prefers-reduced-motion` sets its scale to 0 (no bob, no lens change).
  **Footsteps** (`sfx.step`) fire at each low point of the bob, in every view; the first tap or key anywhere now unlocks sound (App).
- **Snack in hand** (`canteen/carry.ts`, `canteen/heldSnack.ts`): paying at the counter (`buy` no longer adds freshness) plays a hand-off card
  (coins clink, the snack drops in with a bounce, one of Anna's lines, 1.15 s, a tap skips it), the window closes and the player reaches over the
  counter and holds the snack: tea glass, juice glasses with straws, samosa / vada / puff / bajji / plum cake on newspaper. The **HUD chip**
  (`ui/canteen/HeldChip.tsx`, key **Q**) eats or drinks it: hand to the lips, the boost starts then, a juice's freshness is added then
  (`drinkJuice` in `progressRules.ts`), and the snack's own `eaten` line is the toast. Ordering again with one in hand finishes the first one.
  The arm pose rides in the wave channel below zero (`iPose.y`), so no new vertex attribute: `CARRY` in `avatarMesh.ts` holds the three poses,
  the shader and `carryHand()` read the same numbers, and the held mesh is a child of the avatar group placed by `carryHand()` (no lag at a run).
  One draw call while something is held. The purchase toast ("Tea, served") is gone; the hand-off shows the purchase.
- **Biscuit, the canteen dog** (`world/dog.ts` rules, `dogRig.ts` one-call rig with shadow and heart, `DogLayer.tsx`): a fawn campus dog with a curled
  tail, lying at `DOG_HOME` (4.8, -65.2) south of the stall. Hold a snack within 6: it gets up and begs politely inside its 2-unit yard (head tilt,
  wag). **Feed Biscuit** (the action button, or a tap on it) hands it down: it munches, hops with a heart, follows. +2 conduct once a day
  (`dog-fed`, banner "KIND TO CAMPUS DOGS" / "BISCUIT KU BEST FRIEND"). Following, it walks the player's own footsteps (a trail of them, so never through a wall),
  trots or gallops (tongue out, ears back), sits when you stop. **Sprint fatigue**: sprinting (over 7 units/s) drains its stamina, 15 s from fresh,
  5 s to recover at a walk; it keeps full pace until the last fifth, then drops back. Out of breath, or more than 18 units behind (a boosted
  sprint does that), it sits and pants with a toast; walk back within 8 s and it follows again, otherwise it heads home along the trail and is home
  once out of sight. Map travel sends it home at once. **Pat Biscuit** when your hands are empty (wiggle, yip, heart). Prof. Bora's horn gets two
  barks back; a guard's whistle (gate check, a catch, the horn alert) makes it flatten its ears and tuck in behind your legs. All its sounds are
  synthesised (`bark`, `yip`, `pant`, `munch`) and only play within 22 units of the camera.
- **Staging params**: `?hold=<snack id>` arrives with it in hand; `?dog=follow` arrives with Biscuit already following (use with `at=`).
- **Verify** (new section "Walking feel, snack in hand, Biscuit", 22 checks): step counts follow distance, bob sizes, settling, landing, reduced
  motion; carry phases, hand continuity and poses, the shader numbers; juice freshness on drinking; the yard is open ground; Biscuit begs, eats,
  follows on the footsteps of an L-shaped walk, sits, winds after a long sprint, comes back, is outrun by the strongest snack, goes home, is
  sent home by the map, barks at the horn, hides at a whistle; copy and conduct. The draw-call budget counts the dog and the held snack in every view.
- **Shots**: `dog-home`, `canteen-hold`, `dog-follow`, `dog-eyes` (46 in all).

### Front-campus authenticity pass (2026-12-13, local only)
New file `build/frontCampus.ts` (everything inside `ctx.later`, so the original tree groves keep their rolls) plus edits in `gate.ts`,
`courtyard.ts`, `neighbours.ts`, `terrain.ts`. Positions are specs in `layout.ts`.
- **Gazebo garden** (`gate.ts`): hemispherical dome on 8 slender white columns phased to the entrance; the black iron fence is now a low white
  **baluster railing** (`balustrade()`, stucco plinth, hand rail, piers every ~3 units; the railing mesh is still one alpha-tested draw call, now a
  256 px texture with two bands, `RAIL_BANDS` in `geo.ts`: `picket` and `baluster`). A 4.4-wide **entrance** (`GAZEBO_ENTRANCE`) faces the road
  junction: terrace, two steps, a 1.65-wide ramp with a cheek wall, one step down inside and a straight walk to the gazebo. The balustrade collider is
  2.4 high on purpose: the strongest snack's jump apex (2.14) must stay under the lowest `fence` collider. Freestanding square arches are warm
  sandstone (`SANDSTONE`).
- **Curved black granite steps** (`BLACK_STEPS`, `buildBlackSteps`): since the polish pass below, 5 even tiers (rise 0.17) and a taller curved back
  wall, two seats (`steps-west`, `steps-east`, the 7th landmark `steps`, own soundscape mix and 10 subtitles per voice) looking at the gazebo
  entrance and the entry road.
- **Central Park**: the statue is gone; an open **wire globe** (3 meridians, 5 latitude rings of bars, tilted axis, teal continent mosaic) on a low
  circular flowerbed (`buildGlobe`). Two sweeping walks (`PARK_WALKS`) replace the two straight paths (`old: true` in `PARK_SPEC.paths`: not drawn,
  still paved as a no-tree zone, so routes and colliders did not change). The adjacent block `smvec-canteen` is cream + dusty rose with a tall
  dark-blue glass fin and a white portico (`landmark: 'roseGlass'`, `roseGlassFront` in `neighbours.ts`).
- **Main Gate** (`gate.ts`): matte light-grey segmented panels, maroon (`CRIMSON`) inner frame trim, the integrated grey cabin with matching red strips,
  tall grey right tower with a tan-lined circular oculus; the dark stacked-stone name wall is unchanged. Selvam Anna's cone and gate check, and the
  Christmas stars on the road face, are unmoved (verify passes).
- **Entry-road signs** (`ROAD_SIGNS`, `buildRoadSigns`, `roadSigns()` in `campusScene.ts`, `getRoadSignTexture()`): SPEED LIMIT 10 KMPH (double-hump
  icon) and BAN PLASTIC boards on steel posts with thin colliders, a 5-band **speed breaker** across the carriageway (`SPEED_BREAKER`). The `road-signs`
  mesh is zoned with `zoneOf(roadSign, reach.sign)` in `detailZones.ts`. It is its own call because the night emissive glow differs from
  `sign-lettering`.
- **Landscape HUD fix**: the `General | Local` toggle was clipped by the phone notch. `CampusHUD.tsx` now pads by `env(safe-area-inset-left/right)`;
  `MobileControls.tsx` (stick, jump) and `index.css` (`.touch-action`, landscape subtitle padding) do the same. Portrait 360 px is unchanged because
  `max(0.75rem, inset)` falls back to the old spacing.
- **Tooling**: `scripts/shots.mjs` has a `LANDSCAPE` device (844x390, forced 48 px side insets over CDP `Emulation.setSafeAreaInsetsOverride`) and 11
  new `front-*` shots. `scripts/verify-world.checks.tsx` has an 11-check "Front campus" section (entrance lanes walkable, balustrade stops a jump and
  is open at the gap, entrance faces the junction, steps climb evenly, seats on the top tier, globe solid and clear of trunks, walks free, signs clear
  of road and walls, `road-signs` zoned, speed breaker spans the road, HUD source has the insets).

### Precision correction (2026-12-13, local only): steps into the corner, bed wall to wall
- **Steps** (`layout.ts` `BLACK_STEPS`, `stepsApron()`, `stepsEdgeAngles()`): the rings are no longer centred on the gazebo entrance but on the **park
  corner** `(-28.0, 46.4)` (a vertex of `PARK_SPEC.outline`; `edge1`/`edge2` are the next vertices along the gate-road edge and the west-road edge, and
  verify checks all three still match the outline). The arc runs round that corner (-41 to 70 degrees, 12 and 22 degrees short of the two edges, about
  17.6 long at the seat radius), tiers from radius 6.4 to 9.4 (still 5 tiers, rise 0.17), back wall to 9.9. The apron is one polygon from the corner
  itself, flush along both edges (drawn 0.03 rad past them, so no grass sliver), round the first tier and out along each edge (`apronReach` 8.4).
  Seats at 48 and 4 degrees from the corner on the top tier look **at the corner, out over the junction**, not at the gazebo; the `steps` subtitles in
  both voices no longer mention the gazebo or the speed breaker. Trees are cleared out to `clearTo` 12.5. The shots `front-steps` and
  `front-steps-drone` moved to look at the new place.
- **Bed** (`APJ_SOUTH_BED`): the `x = 24.2` wall and cutoff are gone. The lawn now runs from the courtyard rim along the outside of the outer walk
  (r 16.6, 152 down to 30 degrees) to the east fence, down it and back along the south fence, flush under both, so the south-east corner is bed too.
  Only the `front` wall (lamp post, terrace edge, down to the fence) remains. The fan of white strips carries on east of the Pen Fight Arena (its worn
  earth patch, now drawn at lawn level, stays bare).
- **Pen Fight**: the arena's outer side is now the bed lawn instead of lower grass, so `floorBelowBench` (the ground a fallen pen lands on) is the lawn
  top (`ground + 0.01`, 0.45 below the slab, was 0.87). Cameras are relative to the slab and unchanged; `pen-fight` and `xmas-pens` look the same.
- **Verify**: steps checks rewritten (corner vertex match, arc fills the corner and keeps 8 to 30 degrees short of each edge, apron flush along both
  edges and off the road, seats look at the corner); bed checks: one raised floor, lawn reaches the south-east corner, arena outer side is lawn and
  a fallen pen lands on it. New shot `apj-corner` (the user's `Pos: 41.0, 0.9, 13.5` view).

### Geometry polish: park steps and APJ south-west bed (2026-12-13, local only)
No new draw calls: everything goes into existing chunks (`courtyard`, `ground`, `apj`) and the existing shade meshes. (Placement superseded by the
precision correction above.)
- **Black steps, now on the diagonal** (`layout.ts` `BLACK_STEPS`, `stepsApron()`; `frontCampus.ts`): still every ring centred on the gazebo
  entrance (so a seat looks straight at it), but the arc is turned to 26-78 degrees (centre 52, the park corner between the gate road and the junction
  plaza), widened to about 11.5 units and 5 tiers deep (radii 10.0 to 13.0, tops 0.17 to 0.85) with a back wall 1.25 high. The wedge of paving is
  replaced by one **curved paver apron** (`stepsApron().outline`): its inner edge runs straight along the road kerb (`paving: 7.25` from the
  entrance, checked to stay off the carriageway) and its outer edge follows the first tier, then eases back onto the kerb line at both tips
  (`apronTip`), so it melts into the junction sidewalk. Trees are cleared (`ctx.pave`, built `later`) from the first tier out to `clearTo`
  (15.4), which also covers the seat cameras behind the rim. The seats moved to 66 and 38 degrees (`seatDeg`) on the top tier, radius 12.7.
  `PARK_WALKS[1]` was re-routed to arrive at the east end of the apron instead of running into the steps.
- **APJ south-west bed** (`layout.ts` `APJ_SOUTH_BED`, `southBed()` in `build/apj.ts`): the plain grass gap between the brick terrace, the courtyard rim
  and the compound fence is one raised bed at lawn level (0.48) with the same striped grass and white pebble fan. A stone retaining wall with a
  red-brick cap (`front`) starts behind the lamp post at the end of the outer walk, follows the terrace edge and runs down to the fence; a second
  wall (`back`, x = 24.2) closes the east side, short of the Pen Fight Arena. The four trees that grew in the gap are still there (the bed is built
  `later` and its floor is a `ground`-tagged prism, which the tree filter ignores). The dark croton shrubs on its edge stand on the lawn
  (`foliage.ts`). The **outer walk's west end no longer has steps** (the brick path's own steps and the pergola steps are kept); the walk now ends against the new wall.
- **Verify**: 5 new "south-west bed" checks (one raised floor, trees kept and clear of the walls, wall from the lamp to the fence, no treads at the walk
  end and the path steps kept, Pen Fight arena outside the bed) and 3 new black-steps checks (diagonal, five tiers, apron off the road, no trunk on
  the rim); the older steps checks were updated for five tiers.
- **Shots**: new `front-steps-drone`, `apj-right`, `apj-right-drone`, `apj-bed`, `apj-bed-drone` (41 in all; `apj-corner` came with the precision correction, 42).

### Draw-call load balancing (2026-12-13, local only)
Profiled first: verify now prints the meshes behind the busiest view and the busiest shadow pass (`INFO ... profile:` lines).
- **Before**: busiest view 41 calls (a drone-height camera that sees all 11 chunks, 6 plant meshes, 4 sign meshes, both shade meshes and all 10
  runtime props), busiest shadow pass 15 (all 10 non-ground chunks + all 5 plant meshes), so 56 on a frame that redraws the shadow map.
- **Shadow pass, 15 -> 3 calls** (`scene/shadowCasters.ts`, `campusScene.ts`): the sun's shadow camera draws only `SHADOW_LAYER`. Static
  architecture casts through one position-only `shadow-proxy` merged from the chunks, leaving out lamp glass and anything under 12 cm (paint,
  kerb tops). Trees and palms cast through `shadow-trees` / `shadow-palms`, refilled with the full model for every plant inside the sun's square
  only when the map is redrawn (Lookdev calls `refreshShadowCasters` first), so a far tree's shadow no longer changes shape when it turns near.
  Visible meshes cast nothing. Shadow-pass triangles about the same (busiest refresh frame 103k -> 100k).
- **Tree ground blobs baked into `contact-shade`**: one call fewer in every view.
- **`perf/detailZones.ts`, the one rule for "near the camera"**: a `ZoneSpec` (where, how big, reach for Full and Fast, `skyline`) and a
  `DetailZone` per thing: drawn within reach (in Drone view the distance to the player counts too, and skyline zones always draw), animated every
  frame near and on screen, every 2nd frame far, every 8th off screen, with the skipped time handed on. `DetailDirector` (priority -1
  `useFrame` in CampusWorld) writes the view once a frame; `?view=drone` reaches it through CampusWorld's `drone` prop. Moved onto it: parked
  vehicles, canteen and its signs, dining signs, the gate lettering (skyline), canteen steam, resting pens, Prof. Bora (posing throttled except
  while Kutty is out, since Kutty rides on your head) and the three guards (posing throttled; `GuardWatch` still ticks every frame).
  Verify reads `userData.zone`, so its budget is what the app draws.
- **After** (worst views found, night): Full 41 -> **38** (39 with Christmas), Fast 40 -> **35** (36), shadow-refresh frame 56 -> **41** (43 with
  the Christmas tree), pen fight with shadow map 47 -> **35**.

### Pondicherry Christmas (2026-12-13, local only)
- **On**: `seasons/calendar.ts`, all of December and New Year's Day IST (`SEASON_CALENDAR`; set `on: false` to switch it off early).
  `?season=default` shows the campus without it, `?season=christmas` previews it any day. The plugin replaces the default season, so the
  half-made teaser star gives way to a finished one.
- **The Starlight Tree** (`seasons/christmas/`, `site.ts` holds every position): six tiers of boughs with soft undersides on the round pedestal
  in the middle of APJ Space, 36 baubles, gifts under the lowest boughs, a crossed gold star. Collider: a cylinder above the pedestal's own. No
  student stood inside the ring (Kavya at 3.4 and Vigneshwaran at 3.7 from the centre, outside the 1.45 ring); verify checks it.
- **The canopy**: a sagging wire from the star to the inner post of each of the 11 black frames, a row along every beam, a spiral cord with bulbs
  round all 22 posts, a ring round the pedestal, a seven-turn multicolour garland on the tree. **Roof festoon** along `MAIN_ROOF_EDGE`
  (parapet and rotunda halo), the campus skyline from the drone. **Paper stars (natchathiram)**: both sides of the Main Gate on the road face,
  on the Small Canteen's signboard, the finished courtyard star on its trestle; `SURF.LAMP` now glows in its own colour, so they glow red, gold
  and green.
- **Cost**: two draw calls in view (`christmas-decor`, surface material, 6.1k triangles; `fairy-lights`, 990 instanced quads) and one in the
  shadow pass (the decor, for the tree's shadow). No light objects: the bulb, halo and twinkle are in the shader (`lights.ts`). Both meshes are a
  skyline zone, so the drone never loses them.
- **Moments**: lights come on in a **cascade from the star outward as dusk falls** (each bulb wakes at its own night factor). **Tap the tree**
  (or any star) within 18 units: every bulb lights for 9 s, even by day, a ripple of light runs out from where you tapped, a five-note bell run
  plays (`sfx.chime`), and a wish shows over the tree (4 per voice, `copy.festive.wishes`). Walking up after dark plays one soft bell.
  Name tag "Starlight Tree · Tap the tree" / "APJ Christmas Maram · Maram mela tap pannu" within 14 units, not in Drone view.
- **Plum Cake** at the Small Canteen (20 coins, quicker and bouncier for 75 s, within the caps), only in season (`Snack.season`, `SNACKS` is
  filtered by the calendar, `ALL_SNACKS` keeps old records working). In gold as a ninth line on the wall menu, with its own icon.
- **Shots**: `xmas-apj-night`, `xmas-apj-phone` (19:00, halfway through the cascade), `xmas-drone`, `xmas-pens`, `xmas-gate-dusk`,
  `xmas-canteen`, `xmas-apj-day` (25 in all).
- **Verify** (Pondicherry Christmas section): calendar edges and overrides, plum cake in season only, two calls and no lights, skyline in
  Drone view, tree inside the ring and nobody in it, every bulb in the open, and clear sight lines from the pen-fight cameras (solo, duo, arena,
  3 screen shapes) to the bench, its ends and Bala, and from the three APJ benches to the sitter.

### Campus Security pass (2026-12-13, local only)
- **Three guards, each with a different job** (`world/guards.ts`, data; `guardWatch.ts`, the rules without three.js; `guardRig.ts` +
  `GuardLayer.tsx`, the look). One draw call per guard on Prof. Bora's skeleton (`RigBuilder`, `createRigMaterial`, `reach()` now exported from
  `pattaniRig.ts`), light-blue uniform, navy epaulettes, cap or beret, whistle on a red cord, a "?" or "!" over the head. All vision cones are one
  instanced draw call: a fan on the ground with radar rings rippling out, a red fill that grows from the guard as his suspicion rises, the guard's
  ground shadow, teal when relaxed, yellow when he is hunting, orange and pulsing on alert. The gate cone is clipped at the arch (`clipZ`).
  - **Selvam Anna, Main Gate** (beside the cabin corner, `(-3.9, 13.65)`): you arrive inside his cone. After 1 s he whistles, points, a "?" pops
    and the action button becomes **Wear ID card** / **ID podu & button up** (E, the button, or a tap on him). Comply: snap sound, the lanyard
    appears, thumbs-up, **+5 once a day**, stamp CAMPUS READY / MAGIZHCHI! / SIRAPPU! / SEMMA DISCIPLINE! / FIRST BENCH VIBE (rotating).
    1 in 5: "Searching the bag..." then "Found it under the lab record!" (2.2 s). Walk through the arch instead: head shake, finger wag, long
    whistle, **-10**, stamp ATTITUDE-AH? / WALKED PAST SECURITY. Nobody is held: after 4.5 s he only whistles again. Walking back out, or
    travelling by map, is never a skip. With the ID: nod; Model Student: salute plus 10 Canteen Coins once a day; Gate Rebel: arms crossed squint.
  - **Raju Anna, West Parking** (just inside the west-road entrance, looking across the lot at Prof. Bora's car): without the ID, standing in his
    cone fills his suspicion (about 2.5 to 3 s); full means caught (**-5**, whistle, MAATIKITTA!), then 22 s of grace. Parked cars block his view
    (`hiddenFrom`, a slab test against every car): **duck behind the lower row**. Clipping the ID on while he looks smooths it over. A **second
    honk within 6 s** puts him on alert for 16 s: he turns to the car, cone 1.35x longer and 1.25x wider, catches 1.8x faster; the spam also costs **-3**
    (at most once per 10 s, 3 a day).
  - **Velu Anna, Sports Ground**: walks a 110 s loop round the pitch (pauses and looks round at corners), wider sweep. **Bunking patrol** only in
    class hours, 9:00 to 16:15 IST (BUNKING-AH?). Torch in hand after dark. He stops walking while he stares at someone.
- **Campus Conduct** (`data/conduct.ts`, in `PlayerProgress.conduct`, parsed and repaired like the rest, Supabase-ready): 0..100, starts at 75.
  Up: ID at the gate +5 (1/day), morning briefing +3 (1/day), Kutty back +5 (2/day), a solo pen fight played to the end +1 (3/day). Down: walk
  past the gate -10, unhook inside campus -2 (1/day), unhook inside a guard's cone -5, horn spam -3, caught -5 (6/day). Tiers: 85+ Model Student /
  Sirappu Student, 40-84 Regular / Classic Backbencher, under 40 On Watch / Gate Rebel (cones 1.2x longer, 1.15x wider; every student's card shows
  a tease such as "Security anna unna dhaan theduraaru!"). Local names the meter Nalla Paiyan / Nalla Ponnu / Discipline Meter by style.
  Moves show as a stamp (`ui/conduct/ConductBanner.tsx`), never a toast.
- **ID lanyard**: worn while `conduct.idDay` is today, so it survives a reload and every morning starts at the gate again. Avatar look bit 16
  (`avatarMesh.ts`): red cord up both sides of the collar and round the back of the neck, card with the department colour band, photo and two
  print lines. It rides `CORD_AIR` (6 mm more than a strap) so it lies over the straps; verify checks it against the faceted shirt.
  **HUD chip** (lanyard icon, ID on/off, tier dot, score) and **Wear ID / Remove ID** on the profile card toggle it. Unhooking outside the gate is free.
- **Avatar style** (`Boy / Girl / Neutral`, Local `Paiyan / Ponnu / Neutral`) on the landing card and the profile card, saved in the profile.
  Girl: long hair and a kurta over the trousers; Boy: side parting; Neutral: short crop (same body as Boy). Local copy addresses the player
  as thambi / ma / pa.
- **Sounds** (synthesized, `sfx.ts`): whistle (a trilling pea, short or long), lanyard snap, rummage, a soft "hm?" when noticed.
- **Shots** (`npm run shots`, 18 now): `guard-gate`, `guard-gate-phone`, `guard-lanyard`, `guard-parking` (18:45), `guard-ground` (11:00).
  `?id=1` / `?id=0` arrive with the ID on or off.
- **Verify** (Campus security section): posts and patrol on free, reachable ground clear of students; the gate cone covers every way in and the
  spawn; the gate played through (asked, remind, walk past, comply, bag gag, map travel, walking out, salute); parking caught / hidden behind a car /
  waved through with ID / horn alert; ground patrol only in class hours; conduct limits, clamps, reload, Model Student bonus, unhook costs; guard
  gestures (whistle 1 cm from the lips, salute at the brow, 60 uniform vectors); lanyard outside the shirt; copy written and college-safe.

### Prof. Bora, his car and Kutty Is Missing (Pass 2, released 2026-12-12)
- **The car** (`pattaniCar()` in `build/props.ts`, placed by `pattani.ts`): an old-school boxy hatchback in lime green with a matte black bonnet, chrome
  bumpers, round lamps, windows down (seats, dashboard and a right-hand steering wheel show), a brass padlock on a hasp on the driver's door, plates
  `PY 01 BN` drawn as stroke glyphs (white in front, yellow behind) and two orange cones at the front corners (thin colliders). It stands in the empty
  bay at the wing end of the neutral row (`car[4]` minus two bay steps, about `(-27.4, -32.0)`), nose to the west road, built inside `ctx.later` so
  no tree moves. One car collider, shade blobs. The earlier plan's spot at the far end of the row was not used: the bay by the wing is nearer the
  arrival path and he can stand in the empty bay beside his door.
- **Prof. Bora** ("Prof. Bora", Local "Bora Sir"): silent, fussy, tweed jacket with elbow patches, red tie and pocket
  square, side parting, moustache, a nose with opinions. One mesh and one draw call (`pattaniRig.ts`): every vertex has a part, every part a matrix in
  `uParts` posed on the CPU (`PattaniLayer.tsx`); same rim and night light as the students. Arms are solved for hand positions once (`reach()`), so
  the shush lands on his lips (8 cm, verify checks it). He blinks, turns body and head to you within 11 units, squints with arms crossed at anyone
  near the car, and when left alone checks his watch, straightens his tie or raises a brow at nobody.
- **Horn** (spot `horn` in front of the bonnet, `E`, or a tap on the car): a synthesized two-tone meep (`sfx.horn()`), the lamps flash, he hops with arms
  flung out; a second honk within 6 s gets a stern shush instead. A toast teases V2: "The doors are padlocked and Prof. Bora keeps the only key. Campus
  Road Drive arrives in V2." (Local: "Door ku padlock potturukku, key Bora Sir pocket la..."), once per 8 s. With the Car Key it says the first ride is yours.
- **Kutty Is Missing** (`activities/lostElephant.ts`, spot `pattani`, `E` or a tap on him): his little knitted elephant Kutty has left the dashboard. He
  clutches his head, then points at the empty dashboard; a thought bubble shows Kutty. Kutty hides in one of six places round West Parking
  (`HIDING_SPOTS`: behind the parked cars, by the scooters, by the wing wall, at a lamp post by the west road, in the far corner, where the lot meets
  the road), never the same place twice in a row. No beacon, no arrow, no map dot: the card gives a hint, he glances at the spot now and then, and a
  slow sparkle floats over Kutty. Picked up, Kutty rides above your head; brought back, it flies into his arms, he hugs it with his eyes shut, puts it
  back on the dashboard and gives a formal thumbs-up. 60 s, 30 coins twice a day, and the **Car Key Unlocked** badge once (`milestone: 'car-key'`,
  `PlayerProgress.milestones`, shown on the profile card, special toast). Talking to him mid-errand repeats the point; during another errand he raises a
  brow. On the board the card says "Starts in West Parking: talk to Prof. Bora" and has no Start button (`startsAt`).
- **Tea Run rotates**: four routes (Sanjay/Imran, Rohit/Vignesh, Imran/Karthik, Meera/Kavya), the last tea always to Harish at the gate, never the same
  route twice in a row (`pickRoute`, remembered on the device). Limits 45, 45, 41 and 42 s so each is about as hard: running 24 to 26 s, by thumb 30
  to 32 s, strolling 43 to 47 s. Verify walks all four. The board pitch says the people change.
- **Recorded reactions, ready and empty**: `playReaction('react/horn' | 'quest/win' | 'pens/hit', vibe)` in `voiceClips.ts` fetches
  `public/voices/manifest.json` (`{}`) on first use and plays a listed file, General/Local first; wired to the horn, the Kutty win and big pen-fight
  hits. Drop a self-recorded Tamil clip in `public/voices/` and list it; no build, nothing bundled.
- **Also**: `nextRoute` could never pick the last route on a first run (verify caught it); `livePlayer` for things that ride with the player;
  `?play=kutty` for shots; two shots `parking-car` and `parking-kutty` (13 in all).
- **Cost**: worst view 37 draw calls (was 36); Full 58.5k triangles, Fast 51.3k (88%).

### Real Sports Ground and the Bus Yard (`14b7547`)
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

### Phone-test polish pass and headless shots (`14b7547`)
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

### Thumb stick with sprint lock (`c3f26e4`)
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
- The gate never holds anyone: the ID check is a choice. Only crossing the arch near the guard while asked costs conduct; map travel never does.
- Conduct gains have daily limits so nothing can be farmed; the meter is a flavour of campus, never a game over.
- Perks take the strongest boost and never multiply. The caps exist so nobody runs through a wall or jumps the fence.
- Perks, and so the steady hand of a juice, are not saved. Coins, freshness, pens, Bench Rank, snacks eaten and best times are.
- Using the map to travel during an errand ends it. Starting a pen fight during an errand drops the errand without a result.
- The steady-hand clock runs during a match and stands still while a window is open.
- The loser of a round opens the next one. If both pens fall, the round is played again.
- The day turns over at 7:00 AM IST (`pressDay.ts`). Three stories read make a briefing: +50 coins, +5% attendance, once a day.
- Attendance starts at 75%, stops at 100%, loses 5% per missed day but never goes below 75%.
- `editions.json` holds **one real edition, 11 December 2026**. Later days show it as "Latest edition". Add an object to `editions` for a new day.
- Poll votes stay on the device. The interface says so and shows no invented totals.

## Measured cost (worst view found, night, Christmas on)
| View | Draw calls now, after Part A (after the polish pass; before it; before the front-campus pass) | Triangles |
|---|---|---|
| Full | 43 after Part B (42 after Part A; 40; 40; 39) | 74.9k (74.1k; 72.9k; 72.9k; 69.5k) |
| Fast | 39 (38; 36; 36; 36) | 66.6k, 88.9% of Full (65.8k, 88.8%; 64.6k, 88.6%; 64.6k; 60.8k, 87%) |
| Frame that redraws the shadow map | up to 47 (46; 44; 44; 43), Fast 43 | 122.9k (122.1k; 120.9k; 121.0k; 114k), Fast 111.3k, once per 6 units walked |
| Shadow pass alone | 4 (4; 4) | |
| Pen fight, shadow map included | up to 35 (35; 35) | |
| **Ground League** (campus asleep + arena), Full | 17 in the busiest arena view, 13 measured in Chrome at Blue's spawn (`?debug`) | 28.4k (24.4k in Chrome) |
| Ground League, Fast | 17 | 21.3k, 74.9% of Full |
| Ground League, shadow pass alone / frame that redraws it | 3 (shadow-trees, shadow-palms, arena proxy) / up to 20 | |
| Open world on the same ground (for comparison) | Full 33, Fast 32 | 61.4k, 55.7k |
| **Ground League match in full swing** (Phase 2A: 8 players, 26 splashes in the air, 7 desks, 4 drums), Full | 25, plus 3 shadow = 28 on the redraw frame | 42.7k |
| Ground League match, Fast | 25, plus 3 shadow | 33.9k, 79.3% of Full |

Ground League adds no cost to the open world: the campus keeps 43 / 39 calls, and its triangles rose by 0.2k, from the desk (75.1k Full, 66.8k
Fast, 88.9%; the shadow-redraw frame is 47 calls, 123.3k). In the arena the campus draws only its skyline shell: 9 calls (ground, the
east blocks, 5 tree and palm meshes, contact shade, sky). The arena adds 4 calls (solid, print, shade, glow), plus the player. The arena
numbers count 4 avatar calls, as the campus does, though only the player is there.

Part B added one call, PT Sir (about 0.8k triangles), counted in every view; he is drawn only while he is out (a chase, the start line), so
the real cost is the old 42 / 38 most of the time. The shadow pass is unchanged (he casts nothing; his ground shadow is part of his mesh).

Part A added two calls, Biscuit (1.1k triangles, one rig) and the snack in hand. Verify counts both in every view, near the canteen or not and
with something in hand or not, so the real cost away from the canteen with empty hands is the old 40 / 36.

The front-campus pass added the `road-signs` mesh (one call); the extra triangles are mostly the balustrade piers, the globe bars and the black
steps. The polish pass added no call and about 0.1k triangles (two extra tiers against a shorter back wall, the bed's lawn, walls and strips).

## Not checked
**Ground League, Phase 2A**: verify, `tsc`, `build` and the eight `match-*` shots pass and were looked at (Chrome headless, Intel HD 520). Not
seen:
- **Feel**: playing a whole match by hand, aiming with a mouse and with a thumb, ducking behind cover under fire, holding High-Five on a
  teammate, a desk opening in front of you, a drum bursting near you, the crate's boost.
- **The look in motion**: splash pieces, clouds and markers in motion; the pichkari stream and the balloon lob; the desk folding.
- **The rest**: sounds (twang, squirt, splat, the whistle at the end), Local copy rendered, reduced motion, a real phone GPU, Play again
  several times in a row.
- **Match length**: about 85 to 90 s in verify's all-bot games (first to 15), longer with a human on Blue. If it feels short, lower the gear
  `amount` in `GEAR` or raise `MATCH.target`.

**Ground League, Phase 1**: verify, `tsc`, `build` and the nine `league-*` shots pass and were looked at on the laptop GPU (Chrome headless, Intel
HD 520, 56 FPS at the spawn). Not seen:
- **Anything in motion**: the curtain sliding, the swap behind it, ✕ Leave and the campus waking (verify proves the wake per mesh, but the App
  flow was not clicked through), the crate's pulse and smoke, walking up the ramp and across the bridge by hand, jumping from a roof.
- **The way in by hand**: the lobby window, the desk's E prompt pressed, the board card.
- **The rest**: Local copy rendered, reduced motion, sounds (a whistle on entry), and a real phone GPU.

Known: in Follow view at the spawn the camera sits under Blue's tent, so its valance crosses the top of the picture (move `SPAWNS` forward if it
bothers). The mood is an evening, not a black night: the one sun lights the skyline as well as the pitch.

**Sprint on a laptop**: verify, `tsc` and `build` pass; no shots (no geometry changed). Not seen: the Walk / Run pill on screen, R in play, the
let-go on Alt+Tab, the hint line on the lap card, the longer keyboard toast title on a narrow window.

**Part B, PT Sir**: verify, `tsc`, `build` and the shots `pt-chase`, `pt-cut-close`, `pt-cut-wide` (360 px phone), `pt-lap` (with Biscuit),
`pt-lap-gate` (phone, four gates in) pass and were looked at. Not seen: **anything in motion**: his run and arm pump, the lunge, the catch, the
glide between beats, the fade, Skip by key and by tap, the lap played by hand, the finish (thumbs-up, Biscuit's hop), the bail and the out-of-time
reactions; a real chase on campus (he appears only off screen, so verify's walks are the only proof of where), sounds, Local voice on screen,
reduced motion, the landscape phone, a real phone.

**Follow camera overhaul**: verify, `tsc`, `build` and the shots `follow-desktop`, `follow-phone`, `dog-eyes`, `canteen-dusk` (under the veranda),
`gate-arrival` pass and were looked at. Not seen: **anything in motion** (the steering swing and its coast, the drag hold, the arrival settling,
the sprint pull-back, the spring arm letting out, Biscuit trotting at heel and squeezing past posts), a real phone, the landscape phone (checked
by verify's projection only), and how the turn rates feel by hand.

**Living-world Part A**: `npm run verify` (all checks, 22 new), `tsc`, `build` and six headless shots pass; viewed on the laptop GPU: Biscuit
lying by the stall (`dog-home`), the tea held in front with the Drink chip (`canteen-hold`, phone), Biscuit sitting by the canteen with the samosa in
hand and its toast (`dog-follow`, phone), the Eyes view with the chip and Q hint (`dog-eyes`), and `gate-arrival` and `canteen-dusk` for
regressions. Not seen: **anything in motion** (head bob, landing dip, lens widening, the reach over the counter, eating and drinking, the dog's
begging, munching, hop, trot and gallop, winded panting, hiding), **any sound** (footsteps, coins, bark, yip, pant, munch), the hand-off card
animating, the Local copy rendered, reduced motion in a browser, a phone GPU, and how the stroll speed and Biscuit's stamina feel in real play.
In Eyes view Biscuit begs about 1 unit from you, below the bottom of the picture: look down to see it.

**Precision correction**: `npm run verify`, `tsc`, `build` and all headless shots pass; viewed on the laptop GPU: the steps from the junction, from the drone and
from a seat, the bed from the brick walk, the drone over APJ Space and from the south-east corner, `pen-fight` and `xmas-pens`. Not seen: the new
bed's east half from the ground, walking onto it and across it in motion, the seats' pictures at dusk and night, the Local copy, a phone GPU, and whether
the pen-fight viewing spot feels right with the raised lawn (nothing in the code needed it, but nobody has played it).

**Geometry polish pass**: `npm run verify`, `tsc`, `build` and all headless shots pass; viewed on the laptop GPU: the park from the drone and from the
road, a seat on the steps, APJ Space's right side from the brick walk, a close shot of the new bed, the drone over it, and `pen-fight` (clean, the
bed is outside its framing). Not seen: walking onto the bed (it is steppable at 0.48 like the striped lawn) or up the five tiers in motion,
the bed at night, in Local copy or on a phone, `xmas-pens` after the change (it passes; not re-viewed), and whether the user's references want the
bed east of x = 24.2 as well (it stops there to keep the Pen Fight Arena and its cameras clear).

**Front-campus pass**: `npm run verify` (all checks, 11 new), `tsc`, `build` and the headless shots pass; viewed on the laptop GPU: gazebo from the
road, black steps, a seat on them, the gate by day, the globe, both signs and the speed breaker (day and night), the drone, the rose-glass block and
the landscape HUD with a forced 48 px inset. Not seen: any motion (walking up the ramp and steps, sitting down on the steps, the camera glide), the
Local copy rendered, any sound (the new `steps` mix), a phone GPU, and the real notch device itself (the inset was simulated through CDP; the cause
of the clipping is inferred from the cut-out, not reproduced on the user's phone). The older shots outside the regression set were not re-viewed.

**Load balancing + Christmas pass**: `npm run verify`, `tsc`, `build` and 11 headless shots pass and were looked at on the laptop GPU (APJ Space
at night wide and on a phone, the drone at night, the pen fight at night, the gate at dusk, the canteen with the plum cake line, APJ by day, and
`pen-fight`, `drone`, `gate-arrival` for regressions: shadows of trees, palms, posts and buildings render through the new proxy). Not seen: the
dusk cascade and the twinkle in motion, the tap ripple and the boost by day, the wish label, any sound (bell chimes), the Local copy rendered,
a phone GPU (are 990 sprites cheap enough on the oldest phones?), the throttled guard and Prof. Bora posing (every 2nd / 8th frame) at a
distance, and the shadow map being redrawn as you walk. The other 14 older shots were not re-run.

**Campus Security pass**: `npm run verify` (all checks), `tsc`, `build` and 8 headless shots pass (gate-front, gate-arrival, parking-car and the five
guard shots, all looked at on the laptop GPU): the gate guard pointing with "?" and his cone on the bricks with the button (desktop and phone), the
lanyard up close (front view), the parking guard's cone filling red at dusk, the patrol and his sweeping cone at 11:00. Not seen: anything in motion
(whistle, nod, salute, head shake, bag search, the stamp animation, walking legs), the torch at night, the alert, the stamp on a 360 px phone, the
Local copy rendered, the girl and neutral styles, any sound. Verify counts the cone mesh in every view, so the real cost is a call lower away from
the guards. On a portrait phone the gate guard stands just left of the follow camera's view at the spawn (the toast, whistle, button and the cone
under your feet carry the first seconds; he comes into view as you turn or walk).

**Pass 2 (Prof. Bora)**: seen on the laptop GPU: the car from the front (desktop), him wringing his hands with the thought bubble and the quest card
(phone), Kutty at the road-kerb spot from the drone. `npm run verify` (156 checks), `tsc`, `build` and all 13 shots pass.
Not seen in motion (shots are stills): the horn hop, the shush, the lamp flash, the head shake and pointing, Kutty riding on your head and flying home,
the hug and thumbs-up, the sparkle at street level. No sound heard (horn synthesized only). Local copy not rendered. The other five hiding spots
were checked by verify only.

**Sports Ground pass**: the ground from the drone, on arrival, both benches (phone and wide) and the Bus Yard were rendered and looked at on the laptop GPU.
Not seen: the full map panel (its wider view and the new labels), the walk along the footpath at night, and anything on a phone.

**This session**: all seven shots were looked at (gate front and arrival, courtyard seat, shed front, pen fight, canteen at dusk, drone) on the laptop GPU.
Not seen: the Front -> Drone transition in motion (shots are stills), and anything on a phone GPU.

**Before**: **Nothing from either pass, the thumb stick included, has been seen in the running app, and no sound has been heard.** Match, arena, seats, poses and canteen were drawn by an offline
software renderer (shapes and colours only, with a JavaScript copy of the avatar pose, so the GLSL itself has not been compiled). Ambience levels
are calculated. Button positions on small screens are worked out by arithmetic.

**Known limit:** at 65 degrees and steeper the black frames and lights cannot be in the picture during play. The arena shot shows them instead.

## Needs a real device
- **Security first**: arrive on a phone at `?time=09:00`, then (a) wear the ID from the button, (b) reload and walk straight in (-10, ATTITUDE-AH?),
  (c) try a few times for the bag search. Remove the ID from the chip inside campus, then in front of a guard. West Parking without ID: get caught,
  then duck behind the lower row of cars; honk twice and watch Raju Anna turn. Sports Ground at `?time=11:00` and `?time=17:30`. Push the meter
  under 40 (walk past the gate a few times) and open a student's card; above 85 for the salute and the coin bonus. All of it with `?vibe=local`,
  each style, on a 360 px phone (HUD chip, stamp, button). Is the gate cone too faint by day, too loud at night (`CONE_TINT` in `guardRig.ts`)?
- Pass 2: honk twice (hop, then shush; lamps flash; the toast once), talk to him (panic, pointing, bubble), find Kutty at a few spots on a 360 px phone
  (is the sparkle enough?), bring it back (flight, hug, thumbs-up, coins, Car Key toast, badge on the profile), honk again (key line). Board card with
  no Start button. Tea Run a few times (routes change, limits fair by thumb). `?vibe=local` for all of it.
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
- **Listen to the music** (`npm run dev -- --host`): the title (`/`), then `?autospawn&time=10:00`, `17:00`, `22:00`; Conduct under 50
  (`watch`) and `?autospawn&pt=chase` (`chase`). Tune in `soundtrack.ts`: a song's `trim`, `bpm`, `echo`, the note gains in `play()`, and
  `MUSIC_DEFAULT`. If it masks footsteps or the bell, lower `musicVolume * 1.1` in `level()`. On a phone, check it starts with the first tap.
- **Try a dispatch for real**: Conduct under 50 (`localStorage` `mvit_world_progress_v1`, `conduct.score`), clear `mvit-pt-cooldown`, travel by
  the map to APJ Space and stand still: he should whistle in from 12-24 m after about 41 s (26 s at `?time=22:00`). Tune `PT_DISPATCH`, `PT_NIGHT`.
- **After the next deploy**: paste https://mvit-world.pages.dev into WhatsApp, X and Discord (or the Facebook Sharing Debugger) and check
  the picture shows. If WhatsApp leaves it out, switch the cover to JPEG (see Status). Open a profile card, tap Support Story on two
  students, and check the Campus Board lists "NPC Stories & Quests" once with one vote.
- **Teaser**: watch and listen to `tmp_trailer/mvit-world-teaser-16x9.mp4` and `-9x16.mp4` at full speed (the bell's level and the score's mix
  are unheard). Recut by editing `edit.ts` (`--only=<ids>` recaptures, `--compose` re-lays type and sound in about 12 min a format). To host one on
  the site, copy a share cut to `public/trailer.mp4` (under Pages' 25 MB limit) and `?teaser=1` will play it. Delete the untracked
  `src/teaser/Teaser.tsx` and `scripts/teaser.mjs` (the old iframe teaser) when convenient.
0. **Feel-test on a phone**:
   - Sideways: the Daily, the canteen and the board (✕ in reach, two across), and the title's Customize panel.
   - A zero-honour chase round steps and corners: is 1.8 reach plus the 15% burst fair, or too sticky?
   - The 3-Finger Claw preset (`HUD_PRESETS.claw`) and dragging in the editor.
   - Whether the gear slots now always take a tap mid-drag.
   - The low ready arm (`LOCOMOTION.relaxed`, 4.0).
   - The spring arm rates (`TPS.spring`).
   - The title framing on a notch phone (`titleShot`).
0. **Test rooms on two real devices** (never done; headless cannot): `npm run dev -- --host`, Create Room on a laptop, then open the invite
   link on a phone on the same Wi-Fi. Things to watch:
   - The public PeerJS server can be slow or blocked on a campus network. Self-hosting `peerjs-server`, or adding a TURN server for mobile data, are the fixes.
   - Tune `SNAP_RATE` and `INPUT_RATE` in `MatchScene.tsx` and the easing in `matchNet.ts`.
   - Guests feel their own splashes with one round trip of delay, because hits are decided by the host.
1. **High ground on the user's device**: if the head still slides under the top-left card from Bus 1, Bus 2 or the Tower, raise `TPS.downLift.lift` or move the card.
2. **Canteen order animation**: check the stand at `CANTEEN_STAND` on a phone, since it was not shot.
0000000000. **Play the TPS controls for real** (headless shots cannot take the pointer lock or a thumb):
    - Laptop, `npm run dev`, `?autospawn&arena=1`: click to lock, sweep the mouse (`AIM_SPEED` in `leagueLive.ts`), right-click zoom, strafe
      round the crate, duck behind the DJ console and look up and down.
    - Phone, `npm run dev -- --host`, held sideways: floating stick, right-side aim, drag on Splash while firing, aim assist (`ASSIST` and
      `MAGNET` in `MatchScene.tsx`), every arc button with the right thumb.
    - Tune framing in `TPS` (`tpsCamera.ts`) and the arc in `index.css` (`.league-arc-*`). Verify and `npm run shots -- tps` re-check both.
0000000000. **Try Ground League** on `npm run dev -- --host` (phone on the same Wi-Fi): `?autospawn&arena=1`, or `?autospawn&play=league&touch=1`
    on a laptop. Also walk in for real: travel to Sports Ground, walk to the desk by the footpath (E), Enter, then walk the ramp, the bridge, the
    tower, the stage, the bleacher, and ✕ Leave. Check that the campus is intact afterwards (students, Biscuit at the canteen, the Christmas
    lights). Tune:
    - Mood: `leaguePalette.ts` (sun 0.85, hemi 0.95) and the pools in `floodlights()` (`buildArena.ts`).
    - Timing and placement: `CURTAIN`, `SPAWNS`, `PROPS` in `arenaLayout.ts`. Verify re-walks every climb.
000000000000. **Play Ground League Phase 2A** on `npm run dev -- --host`: `?autospawn&arena=1` on a laptop, `&touch=1` or a phone on the same
    Wi-Fi, `&clock=20` to reach the end card quickly. Play two whole matches. Tune:
    - Gear: `GEAR` (speed, cooldown, amount, spread).
    - Match: `MATCH` (target, seconds, downed, highFive, crate, drum, desk).
    - Bots: `skill` in `createBrain` (aim error, reaction time).
    - Cover: `COVER` in `arenaLayout.ts`; verify re-checks every climb and every hiding spot.
0000000000a. **Ground League, Phase 2B (next, not built)**:
    1. **The 9-item stall** between rounds (the brief's list), paid in match points earned by soaks and High-Fives, never coins. A lobby panel
       before the countdown and on Play again.
    2. **PT Whistle Zone**: a chalk ring that shrinks round the crate in the last minute, with PT Sir's whistle as the warning. Outside it,
       Cleanliness drains slowly. A glow ring is one more instance in `league-fx`.
    3. **Rounds**: best of 3 with a short buy time between them, and results through `onMatch` (a badge, never coins directly).
    4. **Multiplayer**, after Supabase: `stepMatch` is already deterministic per seed and takes one `PlayerInput`, so the host runs the match
       and the others send inputs.
    5. **Polish**: a proper splash decal on hit cover (one more instanced mesh), and bots that call out in both voices (feed lines).
00000000000. **Ground League, Phase 2 and on (the earlier plan; Phase 2A built most of 1 to 4)**, in this order:
    1. **Bots and a match loop**: 3 bot teammates and 4 rivals as instanced avatars, one draw call with team-tinted jerseys (the avatar shader's
       accent).
       - They walk on a nav grid flood-filled from `arenaFull.solids`, the same fill verify runs, so they climb the ramp and the tower.
       - Rounds to 5, a round clock, buy time behind the tents.
       - Results through `onMatch`; nothing pays coins directly (AGENTS.md).
    2. **Splash gear**, no guns:
       - Gear: the Pichkari (short spray, quick), the Double Water-Balloon (lob, splash area) and a third later.
       - A hit lowers the **Cleanliness Meter** (100, not HP). At 0 the player is "Soaked", sits on the bench and is out of the round.
       - Shapes are instanced and drops are a particle quad mesh; no lights.
    3. **High-Five revive** ("Give Proxy"): a soaked teammate is brought back by standing beside them for 2 s.
    4. **Pop-Up Exam Desk**: a placeable cover desk (a temporary collider: `StaticCollider` mounts and unmounts cleanly).
    5. **PT Whistle Zone**: the chalk ring that shrinks round the crate, with PT Sir's whistle as the warning. Outside the ring the meter drains.
    6. **Buy shop**, 9 items (the full list in the brief), paid in match points, never coins.
    7. **Multiplayer**, after Supabase: the same `session.memory` contract.
000000000. **Try the Follow camera** on `npm run dev -- --host`: walk with W and tap or hold A/D (does the view turn enough? `GAIN`, `SWING`, `RISE`
    in `turnFollow.ts`), drag to look and let go (`LOOK_HOLD`), sprint the avenue (`SPRINT_CAMERA` in `Player.tsx`), walk the canteen veranda and
    the auditorium colonnade (`POST_NEAR_LENS`, `ARM_RELEASE`), travel by the map and walk off (settle). Framing: `VIEW_MODES.third` in
    `viewModes.ts`. Q/E were not made orbit keys: Q eats the snack and E is the action key.
00000000. **Try PT Sir** on `npm run dev -- --host`: `?pt=cut` to see the cut-scene and play the lap from there, `?pt=lap` for the lap alone, and a
    real chase: get the meter under 50 (walk past the gate guard without the ID a few times, or `localStorage` in devtools), clear
    `mvit-pt-cooldown`, then roam for 35 s between 08:00 and 18:00 (`?time=10:00`). Stroll (caught) and sprint (lost); open a window mid-chase
    (he waits), sit on a bench (called off). Bail with ✕. With Biscuit along, finish a lap. Tune in `ptSir.ts`: `PT` (speed, spawnBack,
    escapeGap, armSeconds), `PT_COOLDOWN`, `LAP` (radii, seconds, reach), `CUT_BEATS`; the look in `ptRig.ts`; the framings in `PtSirLayer.tsx`.
    Ideas next: a "best lap" on the profile card, a recorded whistle in `voiceClips.ts`, PT Sir on the ground in the morning leading a warm-up.
0000000. **Try Part A** on `npm run dev -- --host`: walk and sprint in Eyes view (does the bob feel right? `FEEL` in `walkFeel.ts`), jump off the
    canteen veranda (landing dip), footsteps with sound on; buy a tea (hand-off card, reach over the counter, held in front), drink it with the chip
    or Q; buy a samosa and walk to Biscuit south of the stall (it begs), Feed, then walk, run, stop (it sits), sprint the avenue until it is winded,
    walk back, sprint again with a bajji until it loses you; honk Prof. Bora's horn with Biscuit along; arrive at the gate at `?time=09:00` with it
    following (whistle: it hides). All in `?vibe=local` and with reduced motion on. Tune `PLAYER_MOTION.walk`, `FEEL`, `DOG_STAMINA_SECONDS`,
    `DOG_LOST_GAP`, `CARRY` poses.
000000. Look at the corrected places: from the junction plaza the black steps should wrap the park corner with the apron flush against both sidewalks (sit on
    both seats and check the view across the junction); at APJ Space walk the brick walk to the lamp post, then east along the south fence to the
    corner, and play a Pen Fight. Tune `BLACK_STEPS` (corner, `a0`/`a1`, radii, `seatDeg`) or `APJ_SOUTH_BED` (fence points, `front`) in `layout.ts` only.
00000. Look at the two polish areas on `npm run dev -- --host`: from the gate road the black steps should read as a wide diagonal amphitheatre in the
    park corner (sit on both seats); at APJ Space walk the brick walk to the lamp post and check the new wall and lawn, then play a Pen Fight to confirm
    the arena is unchanged. Tune `BLACK_STEPS` (angles, radii, `seatDeg`) or `APJ_SOUTH_BED` (`xBack`, wall points) in `layout.ts` only.
0000. Phone check of the front-campus pass: walk in from the gate road (speed sign, hump, plastic sign), enter the gazebo by the steps and by the
    ramp, sit on both black-step seats, walk the sweeping park paths round the globe, landscape with a notch (toggle fully visible, stick and Jump
    clear of the cut-out). Then push and deploy when the user says so. Tune `GAZEBO_ENTRANCE` width, `BLACK_STEPS` radii or `ROAD_SIGNS` positions
    in `layout.ts` only; verify re-checks lanes, clearances and seat pictures.
000. Phone check of this pass: `?time=18:15` at APJ Space and wait (cascade), tap the tree by day and night, the canopy and stars on a 360 px
    phone, `?season=default` to compare, the gate stars on arrival, plum cake from the menu (Local too). Watch the guards and Prof. Bora from
    across the lot for stutter (`RHYTHM` in `perf/detailZones.ts`). FPS with `?debug` at APJ Space at night against before.
000b. Christmas, next ideas (not built): a festoon over the courtyard and the canteen avenue (just more bulbs, same call), carol subtitles for
    the APJ benches at night, a "star hunt" errand with `createMission()` (find five paper stars), and the New Year season reusing `lights.ts`.
00. Phone check of the Campus Security pass (list above), then push and deploy when the user says so.
00b. Security, next tier (not built): a "Clean Record" streak (a week of gate check-ins gives a badge, ties in with the `gold-lanyard` milestone);
    a guard-led errand ("Lost & Found run": return a dropped ID card to its owner); late-night curfew sweep in the Bus Yard with Velu Anna's torch;
    recorded guard callouts in `voiceClips.ts` (`guard/whistle`, `guard/check`); Supabase: the `conduct` record is already plain JSON in progress.
0. Phone check of Pass 2 and Pass 1 on the live site (lists above); fixes go in a follow-up. Use `npm run shots` after visual changes and read the PNGs.
   If the sparkle is too faint on a phone: `uGlint` strength in `pattaniRig.ts` and the hidden Kutty's `size` in `PattaniLayer.tsx`.
   `tmp_refs/west-parking.jpg` never arrived; the car stands where the parking geometry allows.
0b. V2 Campus Road Drive: the car faces the west road, and holding `car-key` is the hook for a first ride.
1. Playtest the live beta (list above). Tune `STICK` in `sprintStick.ts` if the thumb says so.
2. Record student voices for a few subtitles and list them in `voiceClips.ts`.
3. Done: the Pondicherry Christmas plugin (see above). Pongal has its own plugin too (14 to 17 January, `src/seasons/pongal/`).
4. More errands with `createMission()`. The Clash Squad idea became MVIT Ground League (Phase 1 built, Phase 2 plan above). Use `tire` and `steadiness` there.
5. Supabase: implement the two repositories, add the 7:00 AM feed job, then show real poll totals. Coins and ranks are client-side until then.
