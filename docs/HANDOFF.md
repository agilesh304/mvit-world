# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **Beta release: thumb stick with sprint lock, commit `c3f26e4`, deployed live on 2026-12-11 (https://f45e0fe6.mvit-world.pages.dev).**
  The immersion and polish pass before it is commit `b0a0c49`.
- Live site: https://mvit-world.pages.dev (Cloudflare Pages project `mvit-world`, deployed by hand with wrangler).
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass. Verify takes about a minute.

## What changed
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
| Full | 36 | 53.4k |
| Fast | 36 | 47.2k |
| Frame that redraws the shadow map | up to 51 | not counted against a limit |
| Pen fight, shadow map included | up to 47 | |

## Not checked
**Nothing from either pass, the thumb stick included, has been seen in the running app, and no sound has been heard.** Match, arena, seats, poses and canteen were drawn by an offline
software renderer (shapes and colours only, with a JavaScript copy of the avatar pose, so the GLSL itself has not been compiled). Ambience levels
are calculated. Button positions on small screens are worked out by arithmetic.

**Known limit:** at 65 degrees and steeper the black frames and lights cannot be in the picture during play. The arena shot shows them instead.

## Needs a real device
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
1. Playtest the live beta (list above). Tune `STICK` in `sprintStick.ts` if the thumb says so.
2. Record student voices for a few subtitles and list them in `voiceClips.ts`.
3. **Christmas Starlight Courtyard** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates 18 to 27 December IST;
   preview with `?season=christmas`. Finish the star that is standing there now.
4. More errands with `createMission()`, then the Clash Squad prototype on `CAMPUS_ANCHORS.CLASH_ARENA`, first against bots. Use `tire` and `steadiness` there.
5. Supabase: implement the two repositories, add the 7:00 AM feed job, then show real poll totals. Coins and ranks are client-side until then.
