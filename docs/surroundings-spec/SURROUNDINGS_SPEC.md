# The surroundings: Sri Manakula Vinayagar campus and Kalitheerthalkuppam

What stands round MVIT, in four phases. Notes and measurements only: the photos, the drive-through and the satellite picture they were read from stay in `tmp_infra/surroundings/`, which is gitignored. **Never commit a raw
picture or video here.**

## Confirmed by the user (26 Dec 2026)
- **Main Block:** keep the one we have (measured, `docs/main-block-spec/`). Only missing outside details come later, such as the red-and-white pylon.
- **Globe:** keep the one at `(6.6, 45)` and improve it in phase 4. No second globe.
- **Arch Gate:** terracotta side piers, as in the recent drive-through. Not the bright orange of the 2014 photo.
- **Hospitals:** the SMVMCH Hospital Block and the SMV Super Speciality Hospital are **two different buildings**. The one with the great canopy on the avenue is the SMVMCH Hospital Block: the satellite picture has its name on that very spot.
- **RUSI's rooftop board:** ருசி ஐஸ் பார்லர்.
- **Release:** every phase stays on Preview. Nothing of this goes to Production before Jan 3, 2027, after New Year.

## Two kinds of thing
| | Where | Rule |
|---|---|---|
| Tier 1, faithful | What you walk past: the Arch Gate, the hospital's front, the college's front and plaza, RUSI | From the user's own photos and video: real details, colours and lettering |
| Tier 2, simple | Everything behind and beyond | Roads from OpenStreetMap, the rest low blocks set by hand |

Neither has a mesh or a material of its own: solid things go into `chunk-props`, flat and far ones into the ground, names on the one signs' mesh.

**OpenStreetMap's data is kept apart from ours.** Baked file: `src/core/data/osm/surroundings-roads.json` (15 ways, 207 points, longitude and latitude as mapped, ODbL). Only `src/core/world/south/osmRoads.ts` reads it. What we
placed by hand is in `south/avenue.ts` and `south/shell.ts` and holds no OSM data. The game asks no map server for anything. To bake again: `node scripts/osm-roads.mjs path/to/overpass.json`.
The credit "© OpenStreetMap contributors" is on the title screen, in the credits (with its link) and under the campus map. Keep it there.

## Lining the two up
- Metres east and north of `79.627, 11.9223` go to campus units by one turn and one scale (**0.773 units a metre**), least squares over five places known in both: two corners of the service road, two of the gate road, the Main
  Gate. Left over: 1 to 4 units.
- The game's `+z` points to the compass's **east**, more or less. "South" in the code and in these notes means `+z`: down the avenue, away from MVIT.
- Past `z 40` the roads as mapped drift from the satellite picture the campus was measured on, 11 units by the main road. They are drawn back evenly (7% of the distance past `z 40`), `DRIFT` in `osmRoads.ts`.
- Result: the avenue by hand and OSM's avenue are at most 3.3 units apart, the two main roads 0.4. verify holds them together.

## Phase 1, built
| What | Where `(x, z)` | Notes |
|---|---|---|
| Avenue | from the west road's end `(-31, 100)` to `(-43.4, 184.8)`, 5.6 wide | Kerb at 3.15 from the middle, trees at 4.15, brick footpath 5.2 to 7.6, wall at 8.4 |
| Arch Gate | `(-41, 159)`, 7.6 high, 4.5 clear, 19.4 wide | `build/southGate.ts`. Two ways for traffic (4.4 each) round a middle pier (2.8) of blue glass behind a steel ladder of X's, its ends sloping out to 4.6; white portals, a strip of glass, terracotta blocks with a door for people, the olive roof that slopes on both sides. English over the way in, Tamil over the other. A third larger than the real one (7.5 m, 4.2 m clear), so that the camera passes under it |
| Mouth | `z 160..183` | White planters with a hedge, two araucaria pines and the blue THANK YOU board on the west one, a tin shed on the east; then 14 yellow police barricades from `(-51.3, 183.2)` to `(-21, 178.4)`. **This is where the walk ends** |
| Main road | middle at `z 187` in front of the gate, `176` at `x 19`, `152` at `x 162` | 6.4 wide, OSM way 340086975 |
| SMVMCH Hospital Block | front `x -76..-46, z 70..122`; rear `x -112..-82`; link, north and south wings | 5 storeys, cream with violet-blue ends, tiled roofs |
| SMV Super Speciality Hospital | `x -155..-129, z 60..150` | 4 storeys, long red roof, west of the lane behind the hospital |
| Its front | `(-40.9, 106.3)`, 32 long, 9 deep | `build/southHospital.ts`. Granite deck at 0.96 with two flights of steps, both walkable; eight columns wider at the head, the dark canopy 3.5 over the deck and up to 7 at its south corner; cream panels, bands of blue glass, the tall window with its round head; ambulance, scooters. South of it the lawn with palms, the red and white pylon, the stair tower, WAY TO |
| Medical college | ring at `(41, 98)`, south wing `z 105..134` | Joins the two college blocks the campus already had |
| Its front and plaza | `x 0, z 66..100`, facing the avenue | `build/southCollege.ts`. Taupe wall with the arched blue window, white portico (walkable, 0.32) with columns in threes; the fountain at `(-17.4, 83)`, octagon planters, crotons in pots, Nandhni Canteen at `(-4, 101)` |
| Village | both sides of the lanes past the main road | About 60 low houses and shops, light poles, clumps of plain trees |
| RUSI, Melting Mouth | `x -47.6` and `x 18.6`, far side of the main road | RUSI is to the right as you leave by the gate, with its blue board, the Tamil letters on the roof, freezers and motorbikes. Melting Mouth: a plain front with its board |
| Pond | `x 115..178, z -11..32` | East of the hostels |

**Two halves of the world.** Past `z 97` MVIT is a skyline: the Main Block's far massing plus plain silhouettes of the tall neighbours in the same mesh, and the courtyard, auditorium, canteen, parking, east blocks and pond
are not drawn (the signs' mesh is: the avenue's own names are on it). Back at `z 87` it all returns. The player decides; a drone still over the campus keeps the campus (`SOUTH_SWAP`, `isSouth` in `south/avenue.ts`). The gazebo, the Black Steps and the globe are in the mesh that is
always drawn, because they close the view back up the avenue. Christmas's and New Year's lights reach the barricades (`reach 165`).

**Trees.** 13 on the avenue on Full, 7 on Fast, 10 units apart or more, none under the canopy or before the fountain: leaf cards are the dearest thing on a phone. The far clumps are solid low shapes in the ground's mesh, with nothing to blend.

**Names.** One sheet, `getSouthSignTexture` (1024 x 1024, 512 on a phone), laid out in `south/signArt.ts`, put on the boards by `build/southSigns.ts`. RUSI's roof letters are cut out of it; everything else is a solid board.

## Still to build
- **The hospitals:** the SMV Super Speciality Hospital's own front (blocks only now; we have no picture from close by).
- **The college:** the round garden at `(-5, 121)` is a flat stand-in.
- **The rest:** the yellow-banded block, Melting Mouth's shop front, the Main Block's red-and-white pylon, the better globe at `(6.6, 45)`.
- Every phase keeps the ceilings below. New lettering goes on the south sheet, new solid things into a chunk that is already drawn.

## Ceilings
50 draw calls on Fast and 55 on Full, at worst, in every season: MVIT, the lobby and the avenue (a shadow redraw, PT Sir, Biscuit, the rings and seven other players counted). Phone textures: 25.5 MB on Fast and 40.5 MB on Full.
`scripts/verify-south.checks.ts` holds all of this.
