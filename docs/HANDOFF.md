# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **Canteen and activities pass: local only, NOT committed, NOT pushed, NOT deployed.** It sits in the working tree on top of `12530f3`
  (Dual-Mode, MVIT Daily, Christmas teaser). Add the commit hash here once it is committed.
- Live site: https://mvit-world.pages.dev (Cloudflare Pages project `mvit-world`, deployed by hand with wrangler).
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass.

## What changed
- **Small Canteen** in the corridor between the auditorium's west end and the blue-roofed shed: stall, keeper (Anna), canopy, three benches,
  steps up to the veranda. Campus board and the veranda paper stand are in the last bays beside it; the dining hall end is bare again. `E` or tap opens the menu; keys `1` to `5` order.
- **Snacks and perks** (`src/core/canteen/`), paid with Canteen Coins. A chip in the HUD counts down; the clock stops while a window is open.

  | Snack | Coins | Perk |
  |---|---|---|
  | Tea | 10 | speed x1.15, 60 s |
  | Samosa | 15 | speed x1.25, 45 s |
  | Medu Vada | 15 | jump x1.2, 60 s |
  | Egg Puff | 20 | speed and jump x1.15, 60 s |
  | Bajji | 25 | speed x1.35, 30 s |

- **Activities** (`src/core/activities/`): plugin contract, registry, mission runner, campus board beside the canteen. Open: **Tea Run**
  (ground, pond, main gate in 45 s, 25 coins, 3 paid runs a day). Announced as coming: Stationery Clash Squad, Campus Tasks.
  How to add one: `AGENTS.md`, "Adding an activity or a snack".
- **Interface fixes**: NEW EDITION flag stays clear of the pilaster; the floating name plate hides while its "Talk to" button shows; the Back
  Page has a fade and a "More below" button when there is more to read.
- **Performance rule**: no fixed triangle ceiling. Fast uses shorter view distances for detail and must stay at or under 90% of Full.

## Rules worth knowing
- Perks take the strongest boost and never multiply. The caps exist so nobody runs through a wall or jumps the fence.
- Using the map to travel during an errand ends it. Boosts are allowed and help.
- Perks are not saved: a reload ends them. Coins, snacks eaten and best times are saved.
- The day turns over at 7:00 AM IST (`pressDay.ts`). Three stories read make a briefing: +50 coins, +5% attendance, once a day.
- Attendance starts at 75%, stops at 100%, loses 5% per missed day but never goes below 75%.
- Milestones are stored only: `press-badge`, `reader-glasses` (7-day streak), `gold-lanyard` (100% attendance).
- `editions.json` holds **one real edition, 11 December 2026**. Later days show it as "Latest edition". Add an object to `editions` for a new day.
- Poll votes stay on the device. The interface says so and shows no invented totals.

## Measured cost (worst view found, night)
| View | Draw calls | Triangles |
|---|---|---|
| Full | 35 | 52.5k |
| Fast | 35 | 46.3k |
| Frame that redraws the shadow map | up to 50 | not counted against a limit |

## Not checked
The canteen was drawn at its new place by an offline software renderer (shape and colours only: no lettering, lighting or shaders). **Nothing from this
pass has been seen in the running app**, and neither has the paper or the share image from the pass before.

## Needs a real device
1. Canteen: lettering on sign, menu and campus board; dusk glow at `?time=18:30`; steam; the corridor and steps, also with the
   follow camera under the canopy. The site was placed from a description; the reference screenshots did not reach the session.
2. Ordering by touch and with `1` to `5`; the perk chip on a 360 px phone.
3. Tea Run: is 45 s fair on a phone? Walking alone misses it by design (47 s); running takes about 26 s plus detours.
4. Interface fixes: flag at the veranda stand from all sides, name plates, Back Page cue on a short phone.
5. Fast against Full on the laptop: frame rate, and whether detail visibly pops at the shorter distances.
6. From before: newspaper swipes, share sheet, HUD sideways, Tanglish read aloud by students, Android tab resume.

Useful URLs: `?vibe=local`, `?day=2026-12-12` (next press day), `?debug`, `?view=first`, `?time=18:30`, `?lowspec=1`, `?touch=1`, `?debug=map`,
`?ultra=1`.

## Next steps
1. Playtest (list above), then commit.
2. **Christmas Starlight Courtyard** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates 18 to 27 December IST;
   preview with `?season=christmas`. Finish the star that is standing there now.
3. More errands with `createMission()`, then the Clash Squad prototype: a `Scene` on `CAMPUS_ANCHORS.CLASH_ARENA`, first against bots.
4. Supabase: implement the two repositories, add the 7:00 AM feed job, then show real poll totals. Coins are client-side until then.
