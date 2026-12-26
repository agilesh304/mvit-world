# MVIT World: Campus Blueprint

The plan below lives in `src/core/world/layout.ts`, which is the source of truth. If this file and the code disagree, the code wins.

## 1. Orientation and scale
- 1 unit is about **1.2 m**. Origin `(0, 0)` is the Buddha plinth.
- `+Z` points to the Main Gate and the gate road, `-Z` to the auditorium and pond, `-X` to the west road, `+X` to the east road.
- Positions were measured on `public/debug/satellite-mvit.jpg` at **0.34 units per pixel** (`SATELLITE_CALIBRATION`), with roof lean
  removed, then checked against the drone footage and the photos in `reference/`. `?debug=map` lays the photo over the model.
- Walkable area: the campus `x -52..60`, `z -152..64` (`WORLD_BOUNDS`) plus the east annex round the sports ground `x 56..128`, `z -190..-126`
  (`EAST_ANNEX`; they join across the east road at `z -152..-126`) plus the avenue to the Arch Gate `x -52..-0.6`, `z 60..185` (`AVENUE_ANNEX`). Use `inWalkable()` / `clampWalkable()` / `walkableEdges()`, never one rectangle.
  Everything outside is backdrop.

## 2. Zones
| Zone | Where `(x, z)` | What is there |
|---|---|---|
| Main Gate | `(0, 11.9)`, opening 6.8 | Slate portal with crimson reveal, two open iron leaves, cabin on `-X`, monolith with round eye and slate sign wall on `+X` |
| Buddha Courtyard | `(0, 0)`, brick to `r 9.7`, rim `r 11` | Radial brick, kerbed shrub ring, seated Buddha facing the gate |
| Entrance tower | `(0, -18.2)`, `r 3.9`, disc top `y 19.5` | Seven levels, as measured (the main block note below): a curved front bay between two full-height maroon columns at `x -1.8` and `2.1`, a flat reflective facet back to C, V-folded glass on 3 to 5, the round lantern and the thin disc with its steel ring `r 5.5`; maroon crescent canopy (underside `y 2.9`) over three curved black granite steps. The glass doors stand open at `z -14.7` and lead into the lobby |
| Main block, lobby | from the doors `(0.1, -14.7)` in to `z -39.5`, `x -12.3..6.9`, floor `y 0.43`, open to `y 8.5` | Built from `lobby` in the JSON (`lobbyPlan.ts`): terrazzo with circuit lines, the dark granite ring round `(-0.5, -28.1)` under a ring of light, orange balconies on levels 1 and 2, the white name wall and the black reception desk on the right, slats and benches on the left, the directory board at `(1.9, -25.6)` (stand at `(1.5, -25)`), the two lifts (stand at `(-5.3, -33.2)`), and the mouths of the corridors of A (`x -12`), B (`z -39`) and C (`x 6.9`), closed after a few steps |
| Main block, A wing | outer wall `(-24.8, 4.7)` to `(-12.7, -5.8)`, then 3.2 back to the tower at `(-4.6, -17.0)` | Yellow pilasters and one grey pier on the outer wall, all white on the inner one; three yellow pilasters on the end face; wrap-around pergola ending in a fin; the one-storey maroon prow round the corner; stair turret at `(-31.2, -4.8)` |
| Main block, C wing | from `(9.3, -18.8)` round the curve `(17.4, -15.6)` to `(43.2, -9.8)`, the fold and Y8 at `(46.7, -10.1)` | White section, then an arc of 95 m with Y1 to Y7; the leaning maroon stack beside Y3 with its open doorway at `(26.5, -14.7)`; roof frame with the arch; stair turret at `(49.3, -23.4)` |
| Main block, B wing and the rear | to `z -53.6` | One measured outline (`MAIN_BLOCK_OUTLINE`). C's rear is from the balcony photo: white piers, a blind shaft, and the **back gate** (`BACK_GATE`): a red tower of four balconies over a porch at `(25.6, -35.0)`, opposite the auditorium, a brick path to it from the avenue. Nobody has photographed B: plain white modules, `TODO: verify B facade`. Stair turret at `(-10.4, -52.9)` on the avenue |
| APJ Space | `x 9..48, z -13..10` | Brick terrace; concentric arcs around the plaza `(33.8, -6.9)`, `r 4.95`: 4 dark granite steps, deck (0.64 up, to `r 8.8`) under 11 black portal frames, brick path, striped lawn (0.48 up), outer walk to `r 16.6`; planter wedge with sculpture at `(13.9, -6.2)` |
| Gazebo Garden | `(-25, 18.6)` | Domed pavilion, terracotta portals on the building side, croton beds, fenced garden |
| West Parking | around `(-36, -32)` | Car park behind the left wing, 9 cars, two-wheeler rows; Prof. Bora's lime hatchback in the bay by the wing (`pattani.ts`) |
| MVIT Auditorium | `(26.2, -76.4)` | 10 fins, 43 long, across the avenue; roof high over the avenue, sloping down to the back; walkable veranda (0.5 up) on the avenue side with the dining hall at its east end |
| Avenue | `z -61.4`, palms at `z -57.4` | Concrete service road between main block and auditorium, coconut palm row, two-wheeler strip; closed at the east end by the twin-tower hostel |
| Campus Pond | `(-17.5, -98)` | Traced shoreline, shrubs, benches |
| Bus Yard | around `(22, -124)` | Packed beige lot behind the auditorium: 9 buses in painted bays at `z -142.5`, one more on the sand, clay court beside the auditorium |
| Sports Ground | `(102.8, -158.2)`, about 35 x 50 | The real ground (drone photo): red-brown earth east of the yellow arched block, beside the two blue-roofed sheds. Faint pitch lines, goals, cricket strip with stumps; shade trees by the sheds, palms on the far edges, a bus on the rim under the red-roofed block, 2 benches. Footpath from the east road at `z -142`, between the yellow arched block and the north-east block (`SPORTS_GROUND_SPEC`) |
| Arch Gate Avenue | from the junction `(-33, 55)` to the barricades at `z 184` | Placed off the user's satellite pictures. Tree-lined concrete road along `x -26`, brick footpath; the SMVMCH Hospital Block's steps and canopy at `(-31, 100)` to the west between two yards, the medical college's plaza with its still pond at `(-14.1, 84.5)` to the east; the wide forecourt from `z 133` with the Vinayagar Temple at `(-27, 156)` and two side roads shut by booms; Arch Gate at `(-41, 169)`; the main road and the village beyond. Measurements and phases: `docs/surroundings-spec/` |
| Central Park | `(6.6, 45)` | The wire globe on its round island, brick round it, paths and flower beds, between the gate road and SMVMCH. Straight across to the south, at `(11, 66)`, Nandhini Canteen between the college's rose tower and white stairs; the terracotta frame at `(21, 60)` |

The main block is built from its survey, `docs/main-block-spec/` (metres, origin under the tower): `footprint.ts` in `build/mainBlock/` reads
the JSON and `SITE` there is the one transform into campus units (0.71 to the metre, turned 83 degrees). Move or turn the block only in `SITE`;
change a measurement only in the JSON.

Roads (`ROAD_SPLINES`): gate road, east road `x ~53`, north service road `z -61.4`, west road `x -31..-47`, medical road, park lane.

Backdrop: 3 square hostels east of the east road (`hostel-1` is the white twin-tower block facing the avenue), the yellow arched-glass
block `yellow-arch` north-east of the auditorium, 2 north hostels west of the west road, SMVEC blocks south-east, SMVMCH (curved front,
teal roofs) south-west, north-east block, school, staff quarters, blue sheds.

## 3. Arrival points
Spawn is `(0, 15.4)` on the brick apron **outside** the gate, looking along `-Z`. Map destinations are in `DISTRICTS`. Each one needs free
ground (or a raised deck at the height of the arrival point), at least 5 units of clear air behind the player for the camera, and no student standing on it. `npm run verify` checks all three.

### News stands, canteen and activity ground
Stands are in `src/core/world/newsStands.ts`, all interactive places in `spots.ts`, anchors in `anchors.ts`.

| What | Where `(x, z)` |
|---|---|
| Stand, Main Block | `(5.6, -10.4)`, right of the rotunda entrance |
| Stand, APJ Space | `(27.5, -9.1)`, between planter and plaza |
| Stand, veranda | `(10.1, -73.2)`, 0.5 up, at the west end beside the campus board |
| Pen Fight bench | `(29.9, 8.65)`, on the outer walk of APJ Space at 104 degrees, slab 1.45 x 1.0 (`PEN_BENCH` in `penBench.ts`, `CAMPUS_ANCHORS.PEN_BENCH`). The match camera looks down at 65 to 75 degrees: along the bench on upright phones, from the outer long side on wide screens. A low arena shot with the black frames opens and closes the match. Bala stands at the far end (`RIVAL_SPOT`). Keep plants out of `inPenBenchView` and `inArenaView` |
| Seats | 18, in `SEATS` (`seats.ts`): APJ Space 3, Buddha courtyard 4, pond 2, central park 4, Small Canteen 3, Sports Ground 2. The pond bench at `(-12.6, -83.6)` faces the water |
| Small Canteen | `(2.4, -72.35)`, 3.4 x 1.35, against the blue-roofed shed and facing `+X` along the veranda (`CAMPUS_ANCHORS.SMALL_CANTEEN`). Canopy over the corridor, three benches. Also a map destination |
| Canteen corridor | `x 3.1..5.2, z -84..-64`, between shed and auditorium. Keep it open: it leads from the avenue to the bus yard, and steps at `x 5.2..6.1` join it to the veranda |
| Campus board | `(8.3, -74)`, on the veranda wall in its westernmost bay (`CAMPUS_ANCHORS.CAMPUS_BOARD`) |
| Dining hall end of the veranda | Kept bare, as in the photos |
| Oru Kal course | The avenue's concrete road, `x -21..50.5`, `z -61.4 +/- 2.3`: chalk cross at `(-16, -61.4)`, home ring `r 1.5` at `(45.5, -61.4)` (`activities/oruKal/rules.ts`). Keep the road clear of posts and props; verify walks it |
| **Reserved: Clash Squad** | Clay court `(22, -95)`, 18 x 8 (`CAMPUS_ANCHORS.CLASH_ARENA`). Keep it open |
| December star | `(-10.5, 1.9)`, 1 to 26 December, until the Christmas plugin exists |

## 4. Invariants
1. **Hero axis (`x = 0`)**: from the spawn, gate, Buddha and rotunda line up. Nothing is planted in `|x| < 7.6, 11 < z < 30`.
2. The gate is the only opening in the front wall between the cabin and the sign wall.
3. The compound wall stays off the asphalt on every side.
4. Every district can be reached on foot from the spawn, and nobody can leave the walkable area (`WALKABLE_AREAS`).
5. The APJ deck, the striped lawn and the whole veranda can be walked end to end, with no rise above 0.3.
6. `<= 60` draw calls, Fast clearly lighter than Full, 1 hemisphere and 1 directional light, no point lights.
