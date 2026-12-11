# MVIT World: Agent Guide

Shared brief for every coding agent on this repo (Claude Code, Antigravity IDE).

## Read before any edit
1. `docs/HANDOFF.md`: current status, last change, next goal
2. `docs/CAMPUS_BLUEPRINT.md`: canonical coordinates and zone boundaries
3. `docs/VERIFIED_PATTERNS.md`: approved visual recipes

## Hard constraints (low-end Windows laptop)
- NEVER launch automated browser windows, Chrome QA, or browser subagents. The user checks in one Chrome tab.
- `dpr <= 1.15`, draw calls `<= 60`, triangles `< 55,000`. The user can read live numbers with `?debug`.
- Lights: 1 `HemisphereLight` + 1 `DirectionalLight`. No `PointLight`s.

## Architecture (Vite + React + R3F + bvhecctrl + SeasonPlugin)
| Path | Role |
|---|---|
| `src/App.tsx` | Canvas, HUD, app state, URL params (`?debug`, `?time=HH:MM`, `?season=`, `?lowspec=1`, `?touch=1`, `?autospawn`, `?view=first\|front\|drone`, `?vibe=local`, `?day=YYYY-MM-DD`) |
| `src/core/world/layout.ts` | Positions, splines, bounds, spawn |
| `src/core/world/build/` | One builder per area (gate, main block, auditorium...). Each adds its geometry **and** its colliders to a `CampusContext` |
| `src/core/world/geo.ts` | `GeoBuilder` (merged geometry), `ColliderSet`, surface ids (`SURF`) |
| `src/core/world/materials.ts`, `surfaces.ts` | All GLSL (surface, foliage, water, sky, lamp pools) and the generated texture array |
| `src/core/world/campusScene.ts` | `createCampusScene()`: the static world as plain three.js objects, used by the app and by `npm run verify` |
| `src/core/world/CampusWorld.tsx` | Mounts that scene, the three `StaticCollider`s (world, slim posts, tree trunks), lights and the season layers |
| `src/core/world/palette.ts` | IST time-of-day keyframes: sky, fog, lights |
| `src/core/world/foliage.ts` | Tree placement with site rules, and the canopy spheres used by the camera |
| `src/core/world/textures.ts` | Registry that restores every procedural texture after a GPU purge |
| `src/core/scene/` | `Lookdev.tsx` (2 lights, cached shadow map), `sun.ts`, `ContextRecovery.tsx` (Android tab-resume) |
| `src/core/controller/` | `Player.tsx` (BVHEcctrl + camera), `viewModes.ts` (the four views), `canopyCamera.ts`, `MobileControls.tsx` |
| `src/core/npcs/`, `src/core/characters/` | NPC roster and poses, one instanced avatar mesh |
| `src/core/copy/` | `dictionary.ts`: every text of the app in two voices (`general`, `local`). Components use `useCopy()` and never branch on the mode |
| `src/core/data/` | News feed and player progress behind repository interfaces; `index.ts` picks the implementation (localStorage and JSON now, Supabase later). `progressRules.ts` is pure, `editions.json` is the feed |
| `src/core/world/newsStands.ts` | Stand positions, reach, and the reserved Small Canteen site. `build/newsStands.ts` builds them, `NewsStandLayer.tsx` draws the flags |
| `src/ui/daily/` | The MVIT Daily: card stack, Back Page, share image |
| `src/core/perf/` | `quality.ts` (tiers), `AdaptiveResolution.tsx` (lowers the resolution when frames are slow) |
| `src/seasons/` | `SeasonPlugin` contract (`types.ts`) and registry; seasons plug in without editing core |

## Rules learned from bugs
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
- A type-check and build do not prove the scene renders. Say what was not visually checked.

## Verify and deploy
```sh
npm run verify   # headless geometry, layout, camera, lighting checks (no browser)
npx tsc --noEmit && npm run build
npx wrangler pages deploy dist --project-name=mvit-world --branch=main
```
Live: https://mvit-world.pages.dev

At session end, update `docs/HANDOFF.md`.

## Local-First Workflow (Token Saver)
- Never run `git push` or `wrangler pages deploy` unless I explicitly say "deploy" or "push".
- After edits, run only `npm run verify` and `npx tsc --noEmit`, then stop so I can test locally on `npm run dev -- --host`.
- Keep changes scoped strictly to the requested files; do not read `src/core/world/build/` when building inside `src/seasons/`; `anchors.ts` is enough.
