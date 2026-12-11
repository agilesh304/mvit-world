# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **Feature pass after V1: local only, NOT committed, NOT pushed, NOT deployed.** It sits in the working tree on top of `0bfde84` (tag `v1.0`).
  Add the commit hash here once it is committed.
- Live site (still V1): https://mvit-world.pages.dev (Cloudflare Pages project `mvit-world`, deployed by hand with wrangler).
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass.
- `.claude/settings.json` was already modified before this session and was left alone.

## What changed
- **General / Local switch** in the HUD and on the newspaper. All text is in `src/core/copy/dictionary.ts`; the choice is saved
  (`mvit_world_vibe`). Student quotes and view names moved there from `mockRoster.ts` and `viewModes.ts`.
- **The MVIT Daily**: 3 stands, NEW EDITION flags, five stories plus the Campus Back Page with a poll, and a 1080 x 1920 share image.
  Open with `E`, the touch button, or a tap on a stand.
- **Data layer** (`src/core/data/`): `NewsFeedRepository` and `ProgressRepository`, chosen in `index.ts`.
- **Progress**: coins, attendance, streak, 7-day reader, votes and milestones. Shown on the profile button and the profile card.
- **Christmas glimpse**: a half-papered star by the courtyard notice board and a note on the Back Page. The courtyard itself is unchanged.
- **Touch fix**: the joystick lets go when a window opens over it. Before, the player could keep walking.

## Rules worth knowing
- The day turns over at 7:00 AM IST (`pressDay.ts`). A story counts as read after 2 seconds on top. Three make a briefing:
  +50 coins, +5% attendance, once a day.
- My choice, not in the brief: attendance starts at 75%, stops at 100%, and loses 5% per missed day but never goes below 75%.
- Milestones are stored only: `press-badge` (first briefing), `reader-glasses` (7-day streak), `gold-lanyard` (100% attendance).
- `editions.json` holds **one real edition, 11 December 2026**, checked at its sources. On later days the paper shows it as "Latest edition, from
  11 December", with a new poll each day. Add an object to `editions` for a new day.
- Poll votes stay on the device. The interface says so and shows no invented totals.

## Measured cost
| View | Draw calls | Triangles |
|---|---|---|
| Worst view found (whole map, all view distances, night) | 31 | 52.4k |
| Same, low-spec | 31 | 47.7k |
| Frame that redraws the shadow map | up to 45 | up to 92k |

The last row happens on one frame per 6 units walked. Headroom in the worst view is about 2,600 triangles and 29 calls.

## Not checked
Nothing from this session has been looked at. Geometry, rules, feed and texts are covered by `npm run verify`, but nobody has seen the stands,
the star, the newspaper or the share image on a screen. An offline render of them was attempted and blocked by the permission system.

## Needs a real device
1. Newspaper: swipe, vertical scroll on small phones, buttons inside a card that is being swiped.
2. Share: the sheet on Android and iPhone, the PNG download on the laptop, line breaks in both voices.
3. HUD on a 360 px phone and sideways: place name, switch, minimap and view button must not touch.
4. Stands: lettering, flag size from across the plaza, and the star by day and at `?time=19:30`.
5. The Tanglish: have two or three students read it aloud.
6. Still open from V1: feel of the four views, frame rate on laptop and Android, Android tab resume.

Useful URLs: `?vibe=local`, `?day=2026-12-12` (next press day), `?debug`, `?view=first`, `?time=00:30`, `?lowspec=1`, `?touch=1`, `?debug=map`,
`?ultra=1`.

## Next steps
1. Playtest (list above), then commit.
2. **Sprint 2: Christmas Starlight Courtyard** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates 18 to 27 December
   IST; preview with `?season=christmas`. Finish the star that is standing there now. About 2,600 triangles to work with.
3. Small Canteen on its reserved site beside the veranda stand.
4. Supabase: implement the two repositories, add the 7:00 AM feed job, then show real poll totals.
