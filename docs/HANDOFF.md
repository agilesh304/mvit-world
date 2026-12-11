# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **V1 release: tag `v1.0`.** APJ Space, auditorium surroundings and the view switcher are in `229a4ae`, on top of `16e6343`
  (full campus redesign). The release commit itself only updates this file.
- Live site: https://mvit-world.pages.dev (Cloudflare Pages project `mvit-world`, deployed by hand with wrangler).
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass.

## What changed
- **APJ Space** rebuilt from the 2024 walk-through clips (`build/apj.ts`): granite crescent, deck with 11 walk-through black frames, fan-paved
  plaza and pedestal, striped lawn, sculpture planter, planter bed along the right wing, shade trees. New arrival point `(24.6, -4.6)`.
- **Auditorium**: walkable veranda with steps, ochre walls, louvres, lamps and dining hall; blue fins; palm avenue; twin-tower hostel at the end of the
  avenue; yellow arched-glass block to the north-east.
- **Four views** (`V`, or the button under the minimap): Follow, Eyes, Front, Drone. `?view=first` starts in one.
- **Budget**: distant trees and palms use light models, distant shrubs and vehicles are skipped, students out of view are not drawn.
- **Checks**: the flood fill now knows floor heights and proves the deck, lawn and veranda can be walked; new section for the views.
- Patterns 3, 5, 7, 11, 12 and 13 in `docs/VERIFIED_PATTERNS.md` are updated.

## Measured cost
| View | Draw calls | Triangles |
|---|---|---|
| Worst view found (whole map, all view distances, night) | 28 | 52.0k |
| Same, low-spec | 28 | 47.2k |
| Frame that redraws the shadow map | up to 42 | up to 91k |

The last row happens on one frame per 6 units walked, so `?debug` can briefly show more than 55k. Headroom in the worst view is about
3,000 triangles and 32 calls. With `?ultra=1` the overlay reads 0 calls, because the last post-effect pass hides the count.

## How it was checked
The real app was run in Node with a headless WebGL context (no browser): all four views, walking speed and direction in each, quick repeated
`V` presses, squeezing against the facade, climbing the crescent, map travel, a 412 x 860 touch screen, joystick with a
camera drag, jump, low-spec switch, tab resume and Canvas remount after a lost context. Screenshots of the 3D view
were inspected at 16:30 and 00:30.

**Not checked:** how the HTML interface looks (only that it works), and anything on a real phone or in a real browser.

## Needs a real device
1. View button: spacing on laptop, phone upright and phone sideways (it must clear Jump and Talk).
2. Feel of the views: turn speed in Eyes, the 0.75 s blend, Front next to walls.
3. Frame rate on the laptop and on Android, at full detail and low-spec.
4. Android Chrome: leave the tab for a few minutes, return, and confirm textures and shadows are intact.

Useful URLs: `?debug`, `?view=first`, `?time=00:30`, `?lowspec=1`, `?touch=1`, `?debug=map` (satellite overlay), `?ultra=1` (desktop post effects).

## Next steps
1. Playtest V1 on a real laptop and phone (list above).
2. **Sprint 2: Christmas plugin** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates automatically 18-27
   December IST; preview with `?season=christmas`. It has about 3,000 triangles to work with in the worst view.
