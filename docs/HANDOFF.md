# Handoff

_Last updated: 2026-12-11. Update this file at the end of every session._

## Status
- **Sprint 1 (campus core):** hardened and deployed to https://mvit-world.pages.dev. Ready for **Sprint 2 (Christmas Starlight
  Courtyard)** once the user has checked the items under "Needs a real device".
- Latest code commit: `32a3603`. Earlier: `5112616` (blank-screen fix), `4d81115` (playtest fixes).

## Last session: auditorium rebuilt from photos (LOCAL ONLY: not committed, pushed or deployed)
- Both earlier roofs had the trusses splaying outward at the ground. The photos show the opposite: they lean outward `24.5°` as they
  rise, and the round shoulder overhangs the walkway. Measured specs are in Pattern 5 of `docs/VERIFIED_PATTERNS.md`.
- `kit.tsx`: 9 solid arched fins, recessed corrugated bays, lattice trusses, tie-beams, new hall, hedges and verge (`AUD` constant).
- `textures.ts`: stronger corrugation contrast. `CampusWorld.tsx`: collider now stops at the hedges (`z +-9.15`), so the verge is walkable.
- `scripts/verify-world.checks.tsx`: the auditorium check reads the real collider instead of the layout spec.
- Verified with `npm run verify`, `tsc`, and an offline render compared with both photos. **Awaiting the user's local check.**
- Leftover: `wallHeight`, `eaveY`, `apexY`, `roofWidth`, `depth`, `hallLength` in `AUDITORIUM_SPEC` no longer describe the model (only
  `wallHeight` is still read, for the collider height).

## Earlier session: mobile playtest hardening
| # | Problem | Cause | Fix |
|---|---|---|---|
| 1 | Textures black after returning to the tab on Android | Canvas pixels and GPU memory are purged in the background (inferred from the symptom) | All canvas textures go through a registry that can redraw them; `ContextRecovery.tsx` redraws, re-uploads and re-bakes lighting on resume or context restore, and remounts the Canvas if the context never returns (player keeps their position) |
| 2 | Courtyard flat grey | The kerb disc's top (`y=0.080`) covered the brick circle (`y=0.062`) | Kerb top lowered to `y=0.040` |
| 3 | Fence crossed the road | Hand-typed waypoints, up to 1.26m onto asphalt | Fence and sidewalk are generated from the road splines; min clearance 1.78m; colliders 4.2m |
| 4 | Palm in the parking lot, jammed cars | Palm at `(-31, -16)`; 3 cars and a collider also stood on the west road | Palm moved, rows 0.7m off the pilasters, 3.8m aisle, 2.6m colliders; west road moved out to `x ~ -37`, closer to the satellite |
| 5 | Players under the auditorium trusses | Footings and hedges stood 1.4m inside the service road | Auditorium moved back to `z=-55.0`; collider covers footings and hedges and stops before the curb |
| 6 | Camera inside canopies | The old test sphere was centred 0.55m too high (per unit of tree scale) | `canopyCamera.ts`: sightline + containment tests with spheres checked against the real meshes; palms included |
| 7 | Midnight lit like 4 PM | `Number("00") \|\| 16` | `0` is kept, `24` is normalised, `hourCycle: 'h23'` |

Also changed: gazebo to `(-19.0, 13.4)` with its arches turned toward W/SW so the fence fits between them and the road; trees are
placed by site rules in `foliage.ts`; bus and 3 lamps moved off the asphalt; 3 facade cypresses on APJ paving have raised planters.

## Verification
`npm run verify` builds the real scene in Node (no browser): all checks pass. Static world with nothing culled, main pass only:
59 meshes, ~35.6k triangles. NPCs, player, sky post-effects and the shadow pass are not included, so read live totals with `?debug`.

## Needs a real device
1. Android Chrome: leave the tab for a few minutes, return, and confirm grass, road and gate keep their textures.
2. Courtyard bricks, fence line, parking lot and auditorium look right.
3. `?debug` shows `<= 60` calls and `< 55k` triangles; `?time=00:30` shows night.

## Next steps
Start **Sprint 2: Christmas plugin** in `src/seasons/christmas/`, registered in `src/seasons/registry.ts`. It activates
automatically 18-27 December IST; preview with `?season=christmas`.
