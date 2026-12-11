# MVIT World: Verified Patterns

Visual recipes checked against the photos and walkthroughs in `reference/` and the December 2026 drone videos
(`C:\AntigravityWorks\mvit`). Dimensions are in world units (about 1.2 m) unless noted. Exact values live in the files named.

## Pattern 1: Rotunda (`build/mainBlock.ts`)
- Half-stadium plan: round front, straight glass flanks running back into the wings. Never a free-standing drum.
- Five storeys above the canopy: crimson bands `#8c1238`, 0.95 high, with curtain glass between. Two full-height crimson piers frame the
  middle bay, which has a balcony rail.
- **Flat roof, glazed lantern and an open steel halo. No dome.**
- Sweeping crimson canopy on 2 round crimson columns over dark granite steps.

## Pattern 2: White and yellow wings (`build/mainBlock.ts`, bay lists in `layout.ts`)
- Five storeys of `FLOOR_H 2.75`. The bays beside the rotunda are pure white; canary pilasters `#f0c51c` start further out.
- Windows are recessed 0.42 with sills, soffits and a sunshade per storey, so depth is real geometry, not texture.
- Pilasters rise past the parapet and carry one slit window per floor.
- Left wing: white rooftop pergola and stepped west end. Right wing: concave sweep and crimson stair tower.
- Roofs: clay-red terraces with rows of tilted solar strips, water tanks, stair rooms and white round stair towers.

## Pattern 3: Courtyard and APJ Space (`build/courtyard.ts`)
- Warm brick laid in rings, grey stone rim, low kerb, yellow-green shrubs around a grey stone Buddha that faces the gate.
- APJ Space is one terracotta polygon that follows the curve of the right wing, with a white-kerbed planter wedge, a second round plaza
  with stepped seating, and a striped lawn in front.

## Pattern 4: Main gate (`build/gate.ts`)
- Slate portal `#59636b` with a crimson inner reveal, downlights in the lintel, two black picket leaves standing open.
- Security cabin on the left. On the right a tall monolith with a **round hole lined in crimson**, then a low stacked-slate wall with steel
  lettering and croton bushes at its foot. The lettering is backlit at night.

## Pattern 5: Auditorium (`build/auditorium.ts`, constant `AUD`)
Measured in metres from `reference/1000129016.jpg` (about +-10%), drawn at `AUDITORIUM_SPEC.scale 1.11`.
- Trusses stand close to the wall and lean **outward 24.5 degrees as they rise**. The round shoulder overhangs the hedges and is the widest
  point. Never splay the legs outward at the ground; never model a tent or a plain barrel.
- Outline: leg line from `(z 5.95, y 1.0)`, circular shoulder `R 1.85` at `y 7.1`, then an almost flat crown.
- 10 slate-blue fins, 4.6 apart, with recessed corrugated cream bays, lattice trusses on olive pedestals, one tie-beam per side.
- Cream hall with olive columns on the truss lines, low windows, one hedge per bay, open gable ends with dark infill.

## Pattern 6: Gazebo garden (`build/gate.ts`, `buildGazebo`)
- White columns, stepped round base, cream ribbed dome with a finial.
- Terracotta portal frames stand in an arc on the **building side**, open in the middle. Croton beds on the road side.

## Pattern 7: Neighbours (`build/neighbours.ts`)
- Boxes with one `FACADE` surface: the shader draws floors, windows, slabs and lit rooms, so a block costs a few dozen triangles.
- Hostels: pale walls, clay roofs, central light well, hipped corner turrets. SMVMCH: muted teal roofs. SMVEC: white roof pergolas.

## Pattern 8: One surface material (`materials.ts`, `surfaces.ts`, `geo.ts`)
- All static geometry shares one patched `MeshLambertMaterial`. Each vertex carries a surface id (`SURF` in `geo.ts`), a tint and a seed.
- Ids 0-11 are layers of a generated `DataArrayTexture` (512 px full detail, 256 px low-spec). Windows, curtain glass, solar cells,
  neighbour facades and lamps are drawn in the shader.
- World-scale noise breaks up tiling, ground contact darkens walls, glass reflects the analytic sky and the sun.
- Lambert was a measured choice: the PBR version took 26.8 ms per frame against about 18 ms on the laptop's HD 520 at 1570 x 883.

## Pattern 9: Compound wall
- Dwarf wall, stone pillars, black picket panels (one alpha-tested railing mesh). Colliders are 4 high and continuous.

## Pattern 10: Light and sky (`scene/Lookdev.tsx`, `scene/sun.ts`, `palette.ts`)
- 1 hemisphere light and 1 sun, which becomes the moon at night. The sun path is art-directed: it stays on the gate side all day.
- **The shadow map is cached.** It is redrawn only when the player crosses a 6-unit cell, or after a context loss. Frustum +-52.
- Sky dome: gradient, two cloud layers, sun or moon disc, stars, far tree line. Fog uses the same haze function, so there is no seam.
- Night: lit windows per room, backlit sign, lamp heads, and additive pools of light on the ground instead of point lights.

## Pattern 11: Trees and planting (`foliage.ts`)
- Crowns are camera-facing leaf cards around a dark core; wood, cards and fronds share one material and one wind function in GLSL.
- Types: broadleaf near, broadleaf far (12 cards), palms with arching fronds, shrubs and crotons. Near trees are split at `z -50` for culling.
- Placement is seeded and rule-based (`createSiteTest`): clear of paving, buildings, walls, the pond and the hero axis.

## Pattern 12: People (`characters/avatarMesh.ts`, `npcs/`)
- One 482-triangle body. Limbs swing in the vertex shader; shirt, trousers, hair, skin and options (backpack, kurta, long hair, bun) are
  instance attributes. All students are 1 draw call, plus 1 for their ground shadows.
- `npcPose()` is the only source of student positions, so the renderer, the talk prompt and the checks agree.

## Pattern 13: Follow camera (`controller/Player.tsx`, `canopyCamera.ts`)
- Pulls in front of walls, trunks and leaves. Looks in from under the gate lintel instead of staring at it.
- Aims above the player's head for a wide view, and levels out when something pushes the camera in close.

## Pattern 14: Interface (`src/ui`, `index.css`)
- Colours come from the gate: slate panels, crimson for the main action, canary for highlights. Bricolage Grotesque for headings, DM Sans
  for text. Solid panels, no backdrop blur (it is expensive over WebGL).
- The map is drawn from `layout.ts`. It opens from the minimap or with `M`, and every destination is a teleport.
