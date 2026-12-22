# New Year 2027 on MVIT World: Event Plan

> **As built (2026-12-22, `feat/daily-autopilot`), where it differs from the plan below:** New Year is a season of its own that comes and goes by
> itself in IST, **December 30 00:00 to January 2 23:59**, every year; Christmas goes home at the end of December 29. There is no `soon` sign.
> Mini-shows run at night only (18:00 to 05:59) on all four nights. `?newyear=1` and its companions answer on Preview and local hosts only;
> Supabase's `campus_seasons` can hold it on or off (docs/DAILY_AUTOPILOT.md). The code is `src/seasons/newYear/schedule.ts` and `calendar.ts`.

_Written 2026-12-20 for execution by a fresh session. **Plan only: nothing here is built yet.** Read `AGENTS.md` and `docs/HANDOFF.md`
first, as always. Ask the user the four questions in section 9 before writing code._

## 0. Where the code stands (read this first)

- `main` at the time of writing: `cde2c00` (riding doubles, portrait, Instagram helper). **The Santa Sleigh Ride (Dec 24-26) is planned
  but not built**: its plan lives in Appendix A. This plan is written to work whether or not the sleigh lands first; every number below
  says which case it assumes.
- In code today: `LAST_ACT = HOP_ACT = 18`, pose `BITS = 262143` (bits 0-17), Christmas runs `[12, 1]` to `[1, 1]` IST
  (`seasons/calendar.ts`), `SeasonId` already has `'newyear'` but no plugin and no calendar row.
- `npm run verify` on `cde2c00`: ALL CHECKS PASSED. Draw calls (worst case, measured):

| Tier | Worst view | + 7 remote heroes | Shadow-redraw frame + 7 heroes |
|---|---|---|---|
| Full | 46 | 53 | **57** |
| Fast | 42 | 49 | 53 |

  With the sleigh's one mesh (Appendix A) these become **58** and **54**. That leaves **2 calls on Full**. This plan spends **zero**.

## 1. The event in one paragraph

From the evening of **Dec 31 (IST)** to the end of **Jan 1**, the Christmas campus turns into a New Year's Eve party. A glowing **"2027"**
stands on the Red Tower's roof. Players release **wish lanterns** with a preset wish, light **crackers** (a hand-held sparkler, a ground
chakkar, a flower pot, a sky rocket) that everyone near sees and hears, and watch a **fireworks show over the Red Tower** every 15
minutes. At midnight the tower's steel halo becomes a 60-second countdown ring, big 10-to-1 numbers fill the screen, and **HAPPY NEW YEAR
2027** opens a 3-minute grand show. Everything is local, procedural and shared by the IST clock and tiny act numbers.

## 2. What makes the cut

| Feature | Verdict | How (cost) |
|---|---|---|
| Wish lanterns, 6 preset wishes | **Yes** | Act number per wish; instances in `fairy-lights` (0 calls) |
| Sparkler held in the hand | **Yes** | One pose bit (lasts, late joiners see it); sparks at `heroHand()` (0 calls) |
| Chakkar, flower pot, sky rocket | **Yes** | One act each; instances in `fairy-lights` (0 calls) |
| Synced 15-min mini-shows + midnight grand show | **Yes** | Seeded from the IST clock, no network; instances in `fairy-lights` (0 calls) |
| Countdown chip, 10-1 overlay, HAPPY NEW YEAR card | **Yes** | HTML (0 calls) |
| Red Tower halo countdown ring (the last 60 s) | **Yes, our idea** | 60 bulbs on the halo `r 6`, in `fairy-lights` (0 calls) |
| "2027" in bulbs on the Red Tower roof, facing the gate | **Yes** | Dot-matrix bulbs, digits made from the year (0 calls) |
| Selfie stamp "New Year 2027 · MVIT World" | **Yes** | Caption text in `selfieCard.ts` during the window |
| Two cheer acts (🎆 Happy New Year!, 🥳 2027!) | **Yes** | New act numbers, not swapped phrase text (old readers would misprint them) |
| Biscuit runs home from the booms | **Yes, our idea** | `DogBrain` home state when a boom lands within 10 u; back after 20 s; a whimper |
| Server-time offset for the countdown | **Yes, our idea** | `Date` header of a same-origin HEAD request; see section 5 |
| A global "lanterns tonight" counter | **No** | Would need KV: off limits |
| Free-text wishes | **No** | Presets only, sent as numbers |
| A new mesh for snow, smoke or a solid 2027 sign | **No** | No call to spare |
| Crackers anywhere on campus | **No** | Only at the celebration spots (section 6), so they stay inside the Christmas zone |

## 3. Draw-call budget: how New Year fits in 0 calls

**Rule: everything New Year draws is an instance of the existing `fairy-lights` InstancedMesh** (`seasons/christmas/lights.ts`, one
call, already counted in every view by verify). The file already does this for the catch's star, cake and burst (`SPARKS`, told apart by
`iWake >= 2`, moved by uniforms). New Year adds **kinds** and nothing else.

### 3.1 New kinds in `fairy-lights` (`iWake` values)

| `iWake` | Kind | Pool (Full / Fast) | Quads Full | Driven by |
|---|---|---|---|---|
| 5 | Wish lantern (paper body + flame, lantern-shaped mask in the fragment shader) | 16 / 10 slots × 2 | 32 | `uLantern[16]`: xyz at release, t0 |
| 6 | Rocket: trail + burst | 4 / 2 slots × 60 | 240 | `uRocket[4]`: xyz at launch, t0 |
| 7 | Chakkar (spinning ring of sparks) | 3 / 2 × 24 | 72 | `uChakkar[3]` |
| 8 | Flower pot (fountain) | 3 / 2 × 32 | 96 | `uPot[3]` |
| 9 | Sparkler (sparks round a hand) | 8 / 4 × 16 | 128 | `uSparkler[8]`: hand xyz, on |
| 10 | Show shell (peony, ring or willow by a pattern id) | 8 / 4 × 64 | 512 | `uShell[8]`: xyz, t0 + `uShellLook[8]`: rgb, pattern |
| 1 (a plain bulb) | Halo countdown ring, 60 bulbs | 60 / 60 | 60 | `uCountdown` (seconds left); bulb i is on while `i < left` |
| 1 (a plain bulb) | "2027" dot matrix, 4 digits × 5 × 7 | about 72 / 72 | 72 | Lit after dark, during the window only (`uNewYear` 0/1) |

**Totals:** about 1,210 extra quads (**about 2,420 triangles**) on Full and about 640 (about 1,280) on Fast. That is small beside the
86,073 Full worst-view triangles.

**Fast stays lean:** lay the instance buffer out as `[strung bulbs][SPARKS][NY Fast pool][NY Full-only extras]`, and on Fast set
`mesh.count` to stop before the Full-only extras. The Fast pools are then real subsets, and verify counts Fast's triangles from the
same `mesh.count`.

**Uniform pressure:** 16 + 4 + 3 + 3 + 8 + 8 + 8 + 2 = **52 vec4**, plus about 6 existing and 8 for matrices: about **66 of 128** vertex
uniform vectors (the old-phone rule in `AGENTS.md`). Verify must count them (section 8).

**Bounding sphere:** `createFairyLights` builds the sphere from the strung bulbs only. Grow it to cover the show volume (up to y 64 over
the Red Tower) and the lantern ceiling (y 90 at Central Park), or the shell bursts are frustum-culled when only sky is in view.

**Seen from everywhere during a show:** `fairy-lights` is gated by `CHRISTMAS_ZONE` (centre (12, 6, -4), radius 45, reach [150, 105],
`skyline`). From the far east (Sports Ground) on Fast the zone is out of reach, so the show would vanish. Add `NY_SHOW_ZONE`
(`skyline: true`, reach 400) and set `lights.visible = campus.drawn || (showOn && showZone.drawn)`. Verify then counts `fairy-lights` at
**every** stop while a show is on (section 8). Those far views are well below the worst view, so nothing nears 60.

**Shadows:** nothing new casts. The 2027 bulbs are plain bulbs, not geometry. The shadow pass stays at 4 calls.

### 3.2 The parked sleigh (Dec 27 - Jan 1)

If the sleigh is built and stays parked after Dec 26 (Appendix A, decision 2), Full is at **58/60** and New Year adds 0: **58/60**. If
anything ever needs one more call during New Year, hide the parked sleigh from Dec 31 18:00 IST (a one-line check in its layer): back to
57. No other swap is needed.

**Rejected alternatives:** a separate lantern mesh (+1, Full at 59), a separate firework mesh (+1, 59 or 60), particle systems (more than
one call each), a `PointLight` for flashes (lights are 1 hemisphere + 1 sun only).

### 3.3 GPU and CPU

- **Fill rate:** cap each spark quad's screen size (`uPixel` keeps far ones a dot; add a maximum), keep the halos small, `depthWrite:
  false` as now. Check on the phone with `?fps=1`; the shot suite is off limits.
- **CPU:** only the uniform arrays are written, at most once a frame and only while something flies. The show's shell table is made
  once per show (seeded), not per frame.
- **Photosensitivity:** no full-screen white flash; at most 3 bursts a second across the show; with reduced motion, bursts are smaller
  and dimmer and the shell count is halved.

## 4. Presence and the act-bit budget

The channel stays as it is (`campusNet.ts`): acts are `{ t: 'act', id, act, you? }`, a single number, checked on arrival by `readAct`
(0..`LAST_ACT`), relayed by the hub through the same check, and paced at one per 0.95 s (App). **No new message type, no payload field,
no TURN load worth measuring** (a few bytes a second at most).

### 4.1 Act numbers (fixed whether or not the sleigh is built)

| Act | Meaning | Notes |
|---|---|---|
| 0-18 | Today's acts | Lines, phrases (`PHRASE`..), `OFFER`/`YES` 11-16, `BELL` 17, `HOP_ACT` 18 |
| **19** | **Reserved: the sleigh's Drop Gift** | Leave it unused if the sleigh is not built; `readAct` accepts gaps |
| 20-25 | Wish lantern with wish 0-5 | `LANTERN = 20`, wish = act - 20 |
| 26 | Chakkar | |
| 27 | Flower pot | |
| 28 | Sky rocket | |
| 29 | Cheer: "🎆 Happy New Year!" | Bubble in the reader's voice |
| 30 | Cheer: "🥳 2027!" | Bubble in the reader's voice |
| **`LAST_ACT = 30`** | | Move it in `crowd.ts`, or older hubs and readers drop the new acts |

**Placing what an act makes:** the receiver uses the **sender's eased position and yaw** (crowd.ts): a ground cracker 1.2 u in front of
them on the ground, a rocket from the same spot, a lantern from just above their head. Everything after that is deterministic from the
time of arrival (latency under 0.3 s is invisible here).

**The receiver decides:** a New Year act is drawn only if the **receiver's own** New Year is live (or previewed). A tester with
`?newyear=1` on the live site therefore never shows lanterns to the public before the date.

**Per-player limits** (on top of the 0.95 s pace): a lantern every 20 s with at most 3 of your own in the air; a rocket every 4 s; a
ground cracker every 6 s. The pools recycle the oldest slot, so a busy plaza never breaks; it only drops the oldest effect.

### 4.2 Pose bits

| Bits | Use |
|---|---|
| 0-17 | Today (hat, sit, away, selfie, bench, `RIDE`, `PILLION`) |
| 18-21 | **Reserved for the sleigh** (`SLEIGH` 262144 and a 3-bit seat, Appendix A) |
| **22** | **`SPARKLER` = 4194304**: a lit sparkler in the hand. It is a bit, not an act, because it lasts and late joiners must see it |

`BITS` becomes `2^23 - 1 = 8388607`. **Stay under bit 31**: `readPose` masks with `&`, which works on 32-bit signed integers. Older hubs
mask the new bit away, so the others see a player with no sparkler (harmless).

**The sparkler's arm:** reuse the carry arm (`CARRY` / `carryHand`, already in both bodies). The sparks sit at `heroHand()` for the hero,
`carryHand` for the classic body and `remoteSelfieHand`'s neighbour for remote heroes. No snack while it is lit (lighting it puts the
snack away). It goes out after 45 s, in Selfie Mode's shutter frame never (it should be in the photo), and on a seat, a cycle, a scene or
a map trip.

## 5. The IST schedule and preview flags

All times are IST (UTC+5:30). Add `NEW_YEAR_ON = true` (the kill switch) and `newYearPhase(nowMs, search)` to a new pure module
`seasons/newYear/schedule.ts`, built on `istMonthDay` from `calendar.ts`. The year shown is **computed** (the Jan 1 that follows), so the
code reads 2027 now and still works next year.

| Phase | From | To | What is on |
|---|---|---|---|
| `soon` | Dec 27 00:00 | Dec 31 17:59:59 | HTML sign by the tree: "New Year's Eve on campus · Dec 31 from 6 PM", and a once-per-device toast |
| `eve` | Dec 31 18:00 | Dec 31 23:59:49 | Everything: 2027 bulbs, lanterns, crackers, cheers, stamp, mini-shows. Countdown chip from 23:00 |
| `countdown` | 23:59:00 | 23:59:59 | Halo ring counts down 60 bulbs; at **23:59:50** the HTML 10-to-1 overlay and a drum roll (the arena drum in `worldAmbience.ts`) |
| `midnight` | Jan 1 00:00:00 | 00:03:00 | **HAPPY NEW YEAR 2027** card (8 s), the 3-minute grand show, a local cheer bubble over the player (not sent: no burst of acts), crowd cheer (the arena crowd synth) |
| `day1` | 00:03:00 | Jan 1 23:59:59 | Everything but the countdown; mini-shows resume |
| off | Jan 2 00:00 | | Retires with Christmas (`calendar.ts` ends Christmas on `[1, 1]`) |

**Mini-shows:** 40 s each at :00, :15, :30 and :45 of every hour from Dec 31 18:00 to Jan 1 23:45, **except 23:45 on Dec 31** (keep
midnight special). Whether daylight hours on Jan 1 get shows is decision 2.

**Shell table:** `showShells(showStartMs)` uses a seeded PRNG (mulberry32 seeded by the show's start minute) to give each shell its
launch time, place (within 25 u of the Red Tower (0, -18.2), bursting at y 28-60, never below 22: the tower's top is 19.45), colour and
pattern. Every client computes the same show.

**Live updates:** re-check the phase each second while the window is near (the countdown needs whole seconds). A tab open across 18:00 or
midnight changes phase without a reload.

**Clock skew:** phones usually agree within a second, but a few run minutes off, and a countdown must not be wrong. Add
`core/net/serverClock.ts`: one `HEAD` on a same-origin file (`/manifest.webmanifest`, `cache: 'no-store'`), read the `Date` header,
`offset = date + rtt / 2 - Date.now()`, used only if the offset is more than 2 s. It is fetched once, only from Dec 31 on. No third party,
no KV, nothing on `functions/`. Offline or in `vite dev` the offset is 0. (The sleigh may adopt it later.)

**Preview and filming flags** (never kept on the device):

| Flag | Effect |
|---|---|
| `?newyear=1` | Live regardless of the date. Also turns Christmas on (the meshes live there) |
| `?newyear=soon` | The `soon` sign |
| `?newyear=0` | Off |
| `&nycountdown=1` | The New Year clock starts at Dec 31 23:59:30 on load: the halo ring, 10-to-1 and the grand show play within 30 s. Pair with `?time=23:59` for a night sky (the palette's own clock is separate) |
| `&nyshow=N` | Holds the mini-show at second N (shots, reels) |

Under `?cine=1` the recorder's `clock.js` owns `Date.now`, so films of the show are frame-exact (`npm run film` / `npm run reel`). Shot
suites are not part of this work.

## 6. Interaction design

- **Celebrate chip** 🎆 in the HUD during `eve`, `countdown`, `midnight` and `day1` (beside the 💬 chip; a free key, check `App.tsx`'s
  key map first). It opens a small bar: **Sparkler** (on/off), **Chakkar**, **Flower Pot**, **Rocket**, **Lantern** (opens the wish
  picker), **Cheer** ×2. Touch buttons answer on pointer-down. It calls `thumbStick.release()` and does not cover the campus.
- **Where:** crackers and lanterns only at the **celebration spots**: APJ Space's plaza and outer walk, the Buddha Courtyard, the
  Central Park plaza, and the Main Gate apron (all inside `CHRISTMAS_ZONE`). Elsewhere the buttons are dimmed with "Light it at a
  celebration spot". A ground cracker needs free, walkable ground in front (`inWalkable`, a short ray against the colliders like the
  dog's `room()`) and nobody within 1.5 u.
- **Not while:** seated, cycling, on a back seat or the sleigh, in Selfie Mode (the sparkler is allowed there), in a scene, Ground
  League or the classroom (season layers sleep there). PT Sir and the guards **never** react; conduct never changes.
- **Wish lanterns:** pick one of 6 wishes; the lantern rises at 1.2 u/s with a shared drift (a constant wind across the campus), sways,
  dims and retires at y 90 or after 60 s. Your own lantern shows its wish for 4 s (HTML); others see the act's bubble over you.
- **Wishes** (General / Local, final words to be checked against verify's Local word list):
  1. Arrear-Free 2027 / Arrear illa 2027 da!
  2. Dream Placement / Dream company la placement!
  3. Pondy Trip with the Gang / Gang oda Pondy trip!
  4. Good Vibes Only / Full-aa good vibes!
  5. Topper This Sem / Indha sem topper naan dhaan!
  6. Healthy & Happy / Healthy-aa happy-aa iru!
- **Sound** (`sfx.ts`, synthesized, under the one mute switch): sparkler fizz (filtered noise, quiet, looped while lit), chakkar whirr
  (a rising sawtooth through a band-pass), flower-pot hiss, rocket whistle (a rising sine), crackle (short noise grains), boom (a falling
  sine plus noise, delayed by distance and fainter with it). At most 3 booms at once; far ones are skipped. Booms dip the music through
  `duckMusic()`.
- **Selfie:** "New Year 2027 · MVIT World" on the Stamp and Polaroid looks during the window. Fireworks are not overlays, so
  `selfieHidesOverlays()` leaves them in: a selfie under the show just works.
- **Portrait and Instagram:** the countdown overlay and the bar must fit 360 px upright and sit clear of the stick and the action
  button (the end of `index.css` has the portrait rules).

## 7. File map

**Create:**
- `src/seasons/newYear/schedule.ts`: pure. Phases, flags, the year, mini-show times, `showShells()`, the PRNG.
- `src/seasons/newYear/sky.ts`: pure. Lantern flight, cracker lifetimes, per-player limits, slot pools (recycle the oldest), celebration
  spots and the placement test.
- `src/seasons/newYear/NewYearLayer.tsx`: inside the Christmas layer. Writes the uniforms, plays the sounds, scares Biscuit.
- `src/seasons/newYear/bridge.ts`: like `seasons/festive.ts` (App <-> layer): `newYear.fire(kind)`, `newYear.news(...)`.
- `src/core/net/serverClock.ts`: the `Date`-header offset.
- `src/ui/festive/NewYearCountdown.tsx`: the chip, the 10-to-1 overlay, the HAPPY NEW YEAR card (HTML, `pointer-events: none`,
  `aria-live`).
- `src/ui/festive/CelebrateBar.tsx`: the bar and the wish picker.

**Touch:**
- `src/seasons/christmas/lights.ts`: the kinds, the shader branches and the lantern mask, uniforms, bounding sphere, Fast `count`, the
  halo ring and 2027 bulbs.
- `src/seasons/christmas/index.tsx`: mount `NewYearLayer`; `lights.visible` during a show.
- `src/seasons/calendar.ts`: `NEW_YEAR_ON`; leave Christmas's `[1, 1]` end (decision 1).
- `src/core/presence/crowd.ts`: acts 20-30, `LAST_ACT = 30`, `SPARKLER`, `BITS`, `packPose`'s new argument, `LivePerson.sparkler`.
- `src/core/presence/campusNet.ts`: nothing expected (it uses `readAct` / `readPose`); confirm.
- `src/core/characters/` (AvatarKit / `heroCrowd.ts`): the sparkler's arm and hand point.
- `src/core/audio/sfx.ts`: the new sounds.
- `src/core/world/dog.ts`, `DogLayer.tsx`: home from booms.
- `src/core/copy/dictionary.ts`: every new string in both voices (wishes, cheers, chip, bar, countdown, card, `soon` sign, the
  celebration-spot hint, the stamp).
- `src/ui/selfie/selfieCard.ts`: the stamp line.
- `src/ui/CampusHUD.tsx`, `src/index.css`, `src/App.tsx`: the chip and the bar, acts in and out, limits, `busy` rules, mounting the
  countdown, the local midnight bubble.
- `scripts/verify-world.checks.tsx`: section 8.
- `AGENTS.md` (an architecture row), `docs/HANDOFF.md`.

**Do not touch:** `functions/` (votes, TURN), `src/core/data/hype*.ts`, `voteSync.ts`, `VOTE_CARDS`, anything under
`src/core/world/build/`.

## 8. Verification plan

Run **`npx tsc --noEmit` and `npm run verify` only.** No `npm run shots`, no headless captures, no visible browser, no deploy without the
user's word. New checks:

1. **Schedule:** the phase at Dec 30 23:59:59, Dec 31 17:59:59 / 18:00:00, 23:58:59 / 23:59:00, 23:59:49 / 23:59:50, Jan 1 00:00:00,
   00:03:00, 23:59:59, Jan 2 00:00:00 (all IST, given as UTC instants); every flag; `NEW_YEAR_ON = false`; the year is 2027 for Dec 2026.
2. **Shows:** 15-minute spacing, none at Dec 31 23:45, none overlapping the grand show, 40 s / 180 s long; two "devices" 300 ms apart get
   the same shells; every burst within 25 u of the tower and y 28-60; at most 3 bursts a second.
3. **Draw calls:** the budget sweep with New Year on and the pools full: Full worst + 7 heroes (+ the sleigh, if built) **<= 60 on a
   shadow-redraw frame**; `fairy-lights` counted at every stop while a show is on; Fast at most 90% of Full's triangles; Fast's
   `mesh.count` drops the Full-only extras.
4. **Shader:** `fairy-lights`' vertex uniform vectors < 128; the bounding sphere holds the show volume and the lantern ceiling; still one
   material, no light, no shadow cast.
5. **Acts:** 19 is reserved and never sent; 20-30 are distinct; `LAST_ACT = 30`; a hub relays them; a receiver outside the window draws
   nothing; per-player limits hold under a burst of presses.
6. **Pose bit:** `SPARKLER` survives `packPose` -> hub -> `readPose`; `BITS = 8388607`; every bit below 2^31; an old mask drops it
   cleanly.
7. **Lanterns:** deterministic flight, retired by y 90 or 60 s, pools recycle the oldest, at most 3 of a player's own in the air.
8. **Crackers:** only at celebration spots, on walkable free ground, never within 1.5 u of a player, never inside a collider.
9. **Biscuit** goes home from a boom within 10 u and returns.
10. **Copy:** both voices complete, 6 wishes in each, Local word list clean, no free text anywhere.
11. **No third party:** no `http://` or `https://` in the new files; `serverClock` asks a relative, same-origin path.
12. **Votes untouched:** `VOTE_CARDS` unchanged and no file under `functions/` changed in the diff.
13. **Reduced motion:** smaller, dimmer bursts and half the shells.

Say in the handoff what was **not** seen on screen (the shell look, the lantern mask, sound levels, the portrait overlay).

## 9. Decisions to confirm with the user before building

1. **End of the event:** retire everything at **Jan 1 23:59 IST together with Christmas** (recommended: every New Year visual lives in
   Christmas's mesh), or run through Jan 2 (Christmas's calendar row then also runs to `[1, 2]`)?
2. **Mini-shows:** every **15 minutes** (recommended) or 10? And on Jan 1 in daylight: **night only (18:00-05:59)** (recommended:
   fireworks look weak on a bright sky; crackers and lanterns still work by day), or all day?
3. **Coins:** none (purely for fun), or the day's **first lantern pays 10 Canteen Coins**, once a day, through a new `FESTIVE_PAY`
   entry like the wish star (recommended: a small reason to come back)?
4. **The parked sleigh on New Year's Eve** (only if the sleigh is built): leave it parked as decor (recommended: New Year costs 0 calls
   anyway), or hide it from Dec 31 18:00 for a spare call?

---

## Appendix A: the Santa Sleigh Ride plan (not built; its own decisions still open)

Planned in chat on 2026-12-20 and waiting for the user's answers. Summary, so its reservations above make sense:

- **When:** live Dec 24-26 IST; parked with a countdown sign before; `?sleigh=1` / `soon` / `0`, `&sleighat=0..1` to hold the loop.
  A `SLEIGH_ON` kill switch.
- **Loop:** 75 s from `Date.now() % 75000`: 15 s boarding at a pad by the tree (APJ Space), then a flight over the Buddha Courtyard, a
  banked arc round the Red Tower (radius about 14, y 22-24), the avenue and the Auditorium, a low sweep over the Bus Yard, up the east
  road and back to land. About 370 u, cruising at most y 34 (`readPose` rejects y > 40).
- **Mesh:** **one** call (sleigh, a seated Santa, reindeer, lights, a star-dust trail, flurries round the sleigh, the gift), its own
  small shader, no shadow cast. Full 57 -> **58**, Fast 53 -> 54.
- **Presence:** pose bits 18-21 (`SLEIGH` 262144 + a 3-bit seat for 6 seats). Every screen seats riders on the sleigh it draws, like
  riding doubles. Act **19** is the optional Drop Gift. Riders are left out of the separation solver while aboard and 1.5 s after.
- **Never stuck:** every exit goes through one `leaveSleigh()`, which lands you at your seat's spot by the pad. Exit in mid-air is a
  fade to the pad.
- **Its open decisions:** the pad (APJ Space or Central Park), parked or hidden Dec 27 - Jan 1, Drop Gift (pays / cosmetic / skip),
  and stepping off at every landing or staying aboard.
