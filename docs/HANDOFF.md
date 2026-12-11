# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **Full redesign of layout, graphics, avatars and UI: LOCAL ONLY. Not committed, pushed or deployed.** It sits in the working tree on
  top of `49c0fc5` (auditorium rebuild).
- The live site, https://mvit-world.pages.dev, still shows the older version.
- `npm run verify`, `npx tsc --noEmit` and `npm run build` all pass.

## What changed
- **Layout** re-measured from the satellite image, the photos and 3 new drone videos. New scale (1 unit is about 1.2 m), new positions for
  everything, spawn moved outside the gate. See `docs/CAMPUS_BLUEPRINT.md`.
- **Geometry**: `kit.tsx` is gone. `src/core/world/build/` has one builder per area, each emitting its own colliders.
- **Graphics**: one GLSL surface material over a generated texture array, new sky, water, foliage, railings and lamp light. The baked
  environment map was removed (too slow on the laptop). The shadow map is cached.
- **People**: one instanced avatar mesh animated in the vertex shader, 14 students.
- **UI**: new HUD, minimap and campus map (`M`), spawn screen, student drawer, touch controls.
- **Performance**: `AdaptiveResolution` lowers the pixel ratio in steps, down to 0.7, when frames are slow.
- **Checks**: `scripts/verify-world.checks.tsx` rewritten for the new world, including a walkability flood fill and collider-versus-geometry tests.

## Measured cost
| View | Draw calls | Triangles |
|---|---|---|
| Street level, all map destinations | 16-24 | 28k-53.1k |
| Worst view found (whole map sampled, night) | 24 | 53.6k |
| Same, low-spec | 24 | 47.7k |
| Frame that redraws the shadow map | up to 34 | up to 90k |

The last row happens on one frame per 6 units walked, so `?debug` can briefly show more than 55k. There are about 1,400 triangles of
headroom in the worst view, so **a season plugin must bring its own savings** or stay small (see Next steps). With `?ultra=1` the
overlay reads 0 calls, because the last post-effect pass hides the count.

## How it was checked
The real app was run in Node with a headless WebGL context (no browser): spawn, walking, every teleport, joystick with a camera
drag, jump, talking to a student, the low-spec switch, tab resume and Canvas remount. Screenshots of the 3D view were inspected by day, in
the afternoon, at 20:30 and at 00:30.

**Not checked:** how the HTML interface looks (only that it works), and anything on a real phone or in a real browser.

## Needs a real device
1. HUD, map, spawn screen, student drawer and touch controls: spacing, fonts, overlaps, on laptop and phone.
2. Frame rate on the laptop and on Android, at full detail and low-spec.
3. Android Chrome: leave the tab for a few minutes, return, and confirm textures and shadows are intact.

Useful URLs: `?debug`, `?time=00:30`, `?lowspec=1`, `?touch=1`, `?debug=map` (satellite overlay), `?ultra=1` (desktop post effects).

## Next steps
1. User playtest, then commit.
2. **Sprint 2: Christmas plugin** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates automatically 18-27
   December IST; preview with `?season=christmas`. Make triangle room first, for example fewer far trees (40 triangles each).
