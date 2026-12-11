# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **Focused beta pass: local only, NOT committed, NOT pushed, NOT deployed.** It sits in the working tree on top of `8153a8b` (Small Canteen, Tea Run).
  Add the commit hash here once it is committed.
- Live site: https://mvit-world.pages.dev (Cloudflare Pages project `mvit-world`, deployed by hand with wrangler).
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass. Verify takes about a minute: it plays several hundred pen fights.

## What changed
- **Pen Fight** (`src/core/activities/penFight/`, `src/ui/penFight/`), first on the campus board and at a chalk-marked bench at APJ Space (`E` or tap).
  Best of three against Fresher, Hostel Pro or Bench Legend, or two players on one phone. Touch the pen, pull back, let go: the middle rams, the ends spin.

  | Rival | Coins for a win | XP win / loss |
  |---|---|---|
  | Fresher | 10 | 30 / 12 |
  | Hostel Pro | 20 | 50 / 20 |
  | Bench Legend | 35 | 80 / 30 |

  Five paid wins a day, experience always. Bonus for a clean sweep, a won decider and edge saves. A two-player match pays 15 XP and no coins.
- **Pens** (`src/core/data/pens.ts`): Campus Ballpoint is free; Gel Spinner 60, Metal Clicker 120, Marker Tank 180 coins, or free at Bench Rank 3, 4, 5 of 6.
- **Freshness** (`src/core/data/freshness.ts`), shared by all games: a pen round costs 4, the Tea Run 1.5 every 10 s. Below 60 the aim drifts, by 7 degrees at
  worst. Back at 1.5 a minute, full again every press day. It never locks anything.
- **Juices** at the canteen: Fresh Lime (10 coins, +35, 90 s steady), Rose Milk (20, +60, 150 s), Sugarcane (30, +100, 240 s). Keys `1` to `8` order.
- **Camera**: in Follow (and in Eyes on a touch stick) the view swings behind a player who turns. Looking by hand pauses that for 1.75 s. Touch look is faster
  than mouse look. Scenes can borrow the camera (`cameraShot.ts`).
- **Tanglish sweep**: Jump stays "Jump" in both voices, the "Kudhi" lines are gone, other risky or stiff lines reworded (dictionary, snacks, errands, one headline).
  `npm run verify` now refuses a list of such words.
- **Smaller**: synthesized sounds with a mute button in the match, Bench Rank and freshness on the profile card, a bench marker on the map, gaps
  under the APJ lawn kerbs closed, menu board and campus board repainted.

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
| Full | 36 | 53.3k |
| Fast | 36 | 47.0k |
| Frame that redraws the shadow map | up to 51 | not counted against a limit |
| Pen fight, shadow map included | up to 50 | |

## Not checked
**Nothing from this pass has been seen or played in the running app.** Bench and match framing were drawn by an offline software renderer (shapes and
colours only). Rules, physics, camera maths and payouts are covered by `npm run verify`; the feel of the flick, the sounds and the layout on a phone are not.
The canteen, the paper and the share images from earlier passes have not been confirmed on a device either.

## Needs a real device
1. Pen Fight by thumb: is the pen easy to grab, is full power comfortable, is the Fresher beatable on the first try? Upright and sideways.
2. Camera: walk round APJ Space with one thumb. Too eager or too lazy: `SWING` in `turnFollow.ts`. Touch look speed: `LOOK_SPEED` in `Player.tsx`.
3. Two players on one phone: is the handoff banner clear and long enough?
4. Tired hand: play five matches, see the aim drift, drink a Rose Milk, play again.
5. Glide to the bench and back from all four views; switch tabs in the middle of a match on Android.
6. Share card after a win; sounds and vibration; the mute button.
7. Canteen menu with eight items and the profile card on a 360 px phone.
8. Tanglish read aloud by students. Fast against Full on the laptop. From before: Tea Run limit (45 s), newspaper swipes.

Useful URLs: `?vibe=local`, `?day=2026-12-12` (next press day, fresh again), `?debug`, `?view=first`, `?time=18:30`, `?lowspec=1`, `?touch=1`, `?debug=map`,
`?ultra=1`.

## Next steps
1. Playtest (list above), then commit.
2. **Christmas Starlight Courtyard** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates 18 to 27 December IST;
   preview with `?season=christmas`. Finish the star that is standing there now.
3. More errands with `createMission()`, then the Clash Squad prototype on `CAMPUS_ANCHORS.CLASH_ARENA`, first against bots. Use `tire` and `steadiness` there.
4. Supabase: implement the two repositories, add the 7:00 AM feed job, then show real poll totals. Coins and ranks are client-side until then.
