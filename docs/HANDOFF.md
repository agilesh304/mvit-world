# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **Sprint 1 (campus core):** built and deployed to https://mvit-world.pages.dev.
- **Blank-screen regression from `4d81115`:** root cause fixed in the commit titled "Fix blank screen regression and add
  shared agent handoff docs" (find it with `git log --oneline -- docs/HANDOFF.md`). **Awaiting the user's visual check in Chrome.**

## Last session: blank cream screen
**Root cause:** `RoadNetworkAndLamps` in `src/core/world/kit.tsx`. `4d81115` added the NW cul-de-sac (`CircleGeometry`) and
bollards (`CylinderGeometry`), which are indexed, to the same merge as the non-indexed road and curb ribbons.
`mergeGeometries` returned `null` for both, and the renderer threw `Cannot read properties of null (reading 'boundingSphere')`
on every frame. Nothing was drawn, so the page's cream body colour (`#f5efe6`) showed through. The HUD and NPC pill are DOM
elements, so they stayed visible.

**Changed**
- `kit.tsx`: local null-safe `mergeGeometries` wrapper that un-indexes mixed inputs and never returns `null`.
- `Player.tsx`: `Number.isFinite` guards on camera distance, follow target, and camera position (hardening; not the cause).
- Added `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, and this file.

**Checked and ruled out**
- Colliders: every one added in `4d81115` is `visible={false}`, and none encloses the spawn point.
- Palette: no `NaN` at 11:44, 15:30, or 20:30 IST; fog density is 0.0038 by day and 0.0058 by night.
- Light pools, tree positions: instance matrices are finite with non-zero scale.

**Verification:** a Node script using the real `kit.tsx` found 2 null geometries before the fix and 0 of 30 after it.
Type-check and build pass. Not checked: the rendered scene, draw calls, and triangle count (no browser was launched).

## Known issues
- `getCurrentISTHour()` in `palette.ts` uses `Number(x) || fallback`, so a real `0` is replaced: 00:xx IST is lit as 16:xx,
  and any HH:00 is lit as HH:30 for that minute. Predates `4d81115`; not fixed.

## Next steps
1. User confirms the campus renders on desktop and mobile, and checks `?debug` for `<= 60` calls and `< 55k` triangles.
2. Then start **Sprint 2: Christmas plugin** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`.
   It activates automatically 18-27 December IST; preview with `?season=christmas`.
