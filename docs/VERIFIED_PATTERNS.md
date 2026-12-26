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

## Pattern 3: Courtyard (`build/courtyard.ts`) and APJ Space (`build/apj.ts`, `APJ_SPACE_SPEC`)
- Courtyard: warm brick laid in rings, grey stone rim, low kerb, yellow-green shrubs around a grey stone Buddha that faces the gate.
- APJ Space is **one set of concentric arcs**. From the plaza outwards: fan-laid pavers (`SURF.FAN`) with a round grey pedestal, dark
  granite steps, grey concrete deck with plastered end walls and side steps, brick path, lawn with radiating white pebble strips, outer
  brick walk with stone benches.
- The black portal frames are separate inverted U's on radial lines, one inner and one outer post each. You walk **through** them, along
  the deck. Never join them into a pergola roof.
- The crimson stair tower hangs clear of the ground and leans out as it rises. Below it is a white wall with a grey door, so nobody ends
  up staring at black.

## Pattern 4: Main gate (`build/gate.ts`)
- Slate portal `#59636b` with a crimson inner reveal, downlights in the lintel, two black picket leaves standing open.
- Security cabin on the left. On the right a tall monolith with a **round hole lined in crimson**, then a low stacked-slate wall with steel
  lettering and croton bushes at its foot. The lettering is backlit at night.

## Pattern 5: Auditorium (`build/auditorium.ts`, constant `AUD`)
Measured in metres from `reference/1000129016.jpg` (about +-10%), drawn at `AUDITORIUM_SPEC.scale 1.11`. The roof's fall and its back are from the user's balcony photo of December 2026.
- Trusses stand close to the wall and lean **outward 24.5 degrees as they rise**. The round shoulder overhangs the hedges and is the widest
  point. Never splay the legs outward at the ground; never model a tent or a plain barrel.
- Outline: leg line from `(z 5.95, y 1.0)`, circular shoulder `R 1.85` at `y 7.1` on the **avenue side only**, then **one straight slope down to the back** (`AUD.slope` 8.5 degrees; the photo allows 5 to 10)
  to a low square-ended eave. Never a second shoulder at the back, never a flat crown. Anything that has to meet the roof asks `slopeY(z, inset)`.
- Behind: upright lattice columns under the eave. The canteen end's gable: cream over blue sheet, two air conditioners and a duct.
- 10 fins, blue in 2014 (`#34629f`), faded to a violet grey by December 2026 (`#8f919f`), 4.6 apart, with recessed corrugated cream bays, lattice trusses on ochre pedestals, a tie-beam along the avenue side.
- Ochre-tan wall with darker ochre pilasters on the truss lines and louvred vents under the cream panels.
- The space between wall and trusses on the avenue side is a **real veranda** (`AUD.veranda`): raised floor, steps in bays 1, 4 and 7, hanging
  lamps, dining hall across the far end (`DINING`) with its door sign and "No food waste" banner.
- Truss legs collide through the `thin` set: people bump into them, the camera ignores them.

## Pattern 6: Gazebo garden (`build/gate.ts`, `buildGazebo`)
- White columns, stepped round base, cream ribbed dome with a finial.
- Terracotta portal frames stand in an arc on the **building side**, open in the middle. Croton beds on the road side.

## Pattern 7: Neighbours (`build/neighbours.ts`)
- Boxes with one `FACADE` surface: the shader draws floors, windows, slabs and lit rooms, so a block costs a few dozen triangles.
- Hostels: pale walls, clay roofs, central light well, hipped corner turrets. SMVMCH: muted teal roofs. SMVEC: white roof pergolas.
- `landmark` on a `BuildingSpec` adds a modelled front: `twinTower` (blue glass stairwells, round crown emblem) or `archedGlass` (yellow,
  arched glazing, terracotta roof).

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
- Types: broadleaf near, broadleaf far (12 cards), palms with arching fronds, shrubs and crotons. Far trees are split at `z -50` for culling.
- **Level of detail** (`updateDetail()` in `campusScene.ts`, each frame): trees and palms switch to light models beyond 36 units, shrubs stop at
  62, parked vehicles at 48, the canteen stall at 70. Fast uses 22, 40, 32 and 45 (`DETAIL_REACH`). Buffers are only rewritten when a plant crosses its line. Both models must fill the same canopy sphere.
- Avenue palms lean over the road (`lean`); their canopy sphere and trunk (`foot`) follow the lean.
- Placement is seeded and rule-based (`createSiteTest`): clear of paving, buildings, walls, the pond and the hero axis.

## Pattern 12: People (`characters/avatarMesh.ts`, `npcs/`)
- One 482-triangle body. Limbs swing in the vertex shader; shirt, trousers, hair, skin and options (backpack, kurta, long hair, bun) are
  instance attributes. All students are 1 draw call, plus 1 for their ground shadows.
- Students outside the picture or within 0.75 of the lens take no instance slot (`npcInView()`).
- `npcPose()` is the only source of student positions, so the renderer, the talk prompt and the checks agree.

## Pattern 13: One camera, four views (`controller/viewModes.ts`, `Player.tsx`, `canopyCamera.ts`)
- Follow, Eyes (first person), Front (facing you) and Drone are sets of plain numbers: yaw offset, pitch, distance, lift, eye weight, lens.
  `ViewRig` blends between any two in 0.75 s, also when interrupted. To add a view, add an entry to `VIEW_MODES`.
- The heading (`camYaw`) is shared, so a change of view never turns you round. Keys and stick go through `moveInCameraFrame()`: forward is
  always the heading. In Front view left and right follow the picture. The controller's own key bindings are off.
- Eyes: the camera sits on the capsule axis, 0.32 from any wall, near plane 0.12, and does not lag the body.
- Your avatar fades by screen-door dither whenever the lens comes within 1.5 of the head, in any view, also when a wall pushes it in.
- Front: if a wall or tree takes the space, the camera sidesteps (`FRONT_SIDESTEPS`) before it moves in close.
- Pulls in front of walls, trunks and leaves, but not posts and truss legs (`THIN_COLLIDER`). Looks in from under the gate lintel.
- Turn the avatar by quaternion. Euler angles read back from the controller are flipped past 90 degrees.

## Pattern 14: Interface (`src/ui`, `index.css`)
- Colours come from the gate: slate panels, crimson for the main action, canary for highlights. Bricolage Grotesque for headings, DM Sans
  for text. Solid panels, no backdrop blur (it is expensive over WebGL).
- The map is drawn from `layout.ts`. It opens from the minimap or with `M`, and every destination is a teleport.
- The view button sits under the minimap, same width, with icon and one-word label; `V` does the same. On a phone held sideways (height
  under 480 px) it moves beside the map, clear of Jump and Talk.

## Pattern 15: News stands and the half-made star
- Racks are merged into the chunk of their area (no extra draw calls). Mastheads and headline boards are one mesh on one 512 x 448 canvas
  texture. NEW is said on the board itself: nothing floats over a stand.
- The December star (`src/seasons/teaser/`) belongs to the default season, so the Christmas plugin replaces it without any clean-up. Papered points
  use `SURF.LAMP` and glow at night.
- On the title screen no HTML of the world (name tags, bubbles, signs) shows behind the menu (`.on-title .campus-canvas`, `index.css`).

## Pattern 16: Small Canteen (`build/canteen.ts`, `CanteenLayer.tsx`)
Checked in an offline render only, not yet in the app.
- Teal counter with a canary stripe and cream panels, dark top, crimson and cream awning, crimson sign, hanging slate menu board. Steel tea urn
  with a brass lid, clay cups, two-tier snack case, jars on a shelf, bananas on a hook.
- It leans on the blue-roofed shed west of the auditorium and faces along the veranda. A tin canopy, blue above like the shed, covers the
  corridor; a second signboard under its edge faces the avenue. Benches stand against walls and edges, never in the walking line.
- Place parts with `atCanteen(x, z)` (the stall's own axes), never with offsets on world X and Z.
- The canopy has a collider, so the follow camera stays under it.
- The lettering of sign, menu and campus board is one mesh with one canvas texture.
- Bulbs are `SURF.LAMP` plus one additive pool on the floor. No point light. Steam only in Full detail.
- Own chunk (`chunk-canteen`), so it disappears by distance without touching the auditorium.

## Pattern 17: Name plates
- A student's floating plate shows only on mouse hover, and never for the student named on the "Talk to" button. On touch there are no plates.

## Pattern 18: Pen Fight bench (`build/apj.ts`, `penBench.ts`, `activities/penFight/`)
Checked in an offline render only (shapes and colours), not yet in the app.
- One of the stone benches with a deeper slab, thin chalk lines, a tally and a worn patch of earth where people stand. The resting pens are one mesh and vanish
  beyond 24 units.
- Draw calls of a match: two pens, one dynamic chalk layer (aim, ghost path, dust, contact shadows), rival and blob shadow. The resting pens and the
  mission beacon are gone meanwhile.
- The camera distance is worked out from the screen shape so that the slab stays inside `SAFE`. Its lower limit leaves room to pull back a thumb.
- Physics runs at a fixed 1/300 s in the axes of the bench. The preview uses the same code as the flick, and the flick is what the arrow showed at release.
- Slow motion, hops and camera shake are off with reduced motion.

## Pattern 19: Turn-follow (`controller/turnFollow.ts`)
- Only sideways steering swings the view, by how far the stick is turned and how fast the body really moves. Straight back turns nothing.
- Looking around by hand pauses it for 1.75 s after release; it returns over 0.8 s, and only while the player steers.
- The heading grows to the left: steering right returns a negative change.
