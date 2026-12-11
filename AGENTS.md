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
| `src/App.tsx` | Canvas, HUD, app state, URL params (`?debug`, `?time=HH:MM`, `?season=`, `?lowspec=1`, `?touch=1`, `?autospawn`) |
| `src/core/world/layout.ts` | Positions, splines, bounds, spawn |
| `src/core/world/CampusWorld.tsx` | World composition and all `StaticCollider` meshes |
| `src/core/world/kit.tsx` | Merged and instanced campus geometry |
| `src/core/world/palette.ts` | IST time-of-day keyframes: sky, fog, lights |
| `src/core/world/foliage.ts` | Tree placement with site rules, and the canopy spheres used by the camera |
| `src/core/world/textures.ts` | Registry of every procedural canvas texture |
| `src/core/scene/` | `Lookdev.tsx` (lights, baked environment), `ContextRecovery.tsx` (Android tab-resume) |
| `src/core/controller/` | `Player.tsx` (BVHEcctrl + follow camera), `canopyCamera.ts`, `MobileControls.tsx` |
| `src/core/npcs/`, `src/core/characters/` | NPC roster and avatar geometry |
| `src/core/perf/quality.ts` | DPR, shadow and low-spec tiers |
| `src/seasons/` | `SeasonPlugin` contract (`types.ts`) and registry; seasons plug in without editing core |

## Rules learned from bugs
- In `kit.tsx`, merge only through the local null-safe `mergeGeometries` wrapper. Three's version returns `null` when
  indexed (`Box`/`Circle`/`Cylinder`) and non-indexed (spline ribbon) parts are mixed, and one `null` geometry blanks the whole canvas.
- Collider-only meshes must have `visible={false}` and must not enclose the spawn point `(0, 0.8, 7.6)`.
- Create canvas textures only through `proceduralTexture()` in `textures.ts`, or they turn black after an Android tab resume.
- Solid discs under the courtyard must stay below the brick circle (`y = 0.062`).
- Move objects clear of a road rather than growing a collider over it.
- Keep the `Number.isFinite` guards on the camera in `Player.tsx`.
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
- Keep changes scoped strictly to the requested files; do not read `kit.tsx` in full when building inside `src/seasons/`.