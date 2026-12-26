# The surroundings: Sri Manakula Vinayagar campus and Kalitheerthalkuppam

What stands round MVIT, in four phases. Notes and measurements only: the photos, the drive-through and the satellite picture they were read from stay in `tmp_infra/surroundings/`, which is gitignored. **Never commit a raw
picture or video here.**

## Confirmed by the user (26 Dec 2026)
- **Main Block:** keep the one we have (measured, `docs/main-block-spec/`). Only missing outside details come later, such as the red-and-white pylon.
- **Globe:** keep the one at `(6.6, 45)` and improve it in phase 4. No second globe.
- **Arch Gate:** terracotta side piers, as in the recent drive-through. Not the bright orange of the 2014 photo.
- **Hospitals:** the SMVMCH Hospital Block and the SMV Super Speciality Hospital are **two different buildings**.
- **RUSI's rooftop board:** ருசி ஐஸ் பார்லர்.
- **Release:** every phase stays on Preview. Nothing of this goes to Production before Jan 3, 2027, after New Year.

## Two kinds of thing
| | Where | Rule |
|---|---|---|
| Tier 1, faithful | Phases 2 to 4, from the user's own photos and video | Real details, colours and lettering |
| Tier 2, simple | Phase 1 | Roads from OpenStreetMap, everything else low blocks set by hand. **No draw call, no texture, no material of its own** |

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
| Arch Gate | `(-41, 159)`, 8.8 high | Stand-in: right place, size and colours. Two ways for traffic (5.2 each) round a middle pier (2.6) with a blue X, 6.4 clear, a way for people at each end. Blank header |
| Mouth | `z 160..183` | White planters with a hedge, then 14 yellow police barricades from `(-51.3, 183.2)` to `(-21, 178.4)`. **This is where the walk ends** |
| Main road | middle at `z 187` in front of the gate, `176` at `x 19`, `152` at `x 162` | 6.4 wide, OSM way 340086975 |
| SMVMCH Hospital Block | front `x -76..-46, z 70..122`; rear `x -112..-82`; link, north and south wings | 5 storeys, cream with violet-blue ends, tiled roofs |
| SMV Super Speciality Hospital | `x -155..-129, z 60..150` | 4 storeys, long red roof, west of the lane behind the hospital |
| Medical college | ring at `(41, 98)`, south wing `z 105..134` | Joins the two college blocks the campus already had |
| Village | both sides of the lanes past the main road | About 60 low houses and shops, light poles, clumps of plain trees |
| RUSI, Melting Mouth | `x -33.4` and `x 18.6`, far side of the main road | Plain fronts, blank boards |
| Pond | `x 115..178, z -11..32` | East of the hostels |

**Two halves of the world.** Past `z 97` MVIT is a skyline: the Main Block's far massing plus plain silhouettes of the tall neighbours in the same mesh, and the courtyard, auditorium, canteen, parking, east blocks, pond and signs
are not drawn. Back at `z 87` it all returns. The player decides; a drone still over the campus keeps the campus (`SOUTH_SWAP`, `isSouth` in `south/avenue.ts`). The gazebo, the Black Steps and the globe are in the mesh that is
always drawn, because they close the view back up the avenue. Christmas's and New Year's lights reach the barricades (`reach 165`).

**Trees.** 13 on the avenue on Full, 8 on Fast, 11 to 16 units apart: leaf cards are the dearest thing on a phone. The far clumps are solid low shapes in the ground's mesh, with nothing to blend.

## Still to build
- **Phase 2, the Arch Gate and the hospitals.** The gate's lettering (Tamil and English) and slanted header. The hospital's front: canopy, tapered silver columns, black granite steps, planters with scooters, blue glass bands, the
  curved arched window, the orange and white pylon. **Ask first which building has that front.** The satellite picture labels the long building at `x -155..-129` "SMV Super Speciality Hospital", while the block on the avenue
  is the SMVMCH Hospital.
- **Phase 3, the college:** SMVMCH's front, the fountain at `(-14.8, 82)`, Nandhni Canteen, the round garden at `(-5, 121)`. Flat stand-ins mark both places now.
- **Phase 4, the rest:** RUSI Ice Parlour with its board, Melting Mouth, the Main Block's pylon, the better globe.
- Every phase keeps the ceilings below. New lettering goes into the one sign mesh, new solid things into a chunk that is already drawn.

## Ceilings
50 draw calls on Fast and 55 on Full, at worst, in every season: MVIT, the lobby and the avenue (a shadow redraw, PT Sir, Biscuit, the rings and seven other players counted). Phone textures near 25 MB on Fast and 42 MB on Full.
`scripts/verify-south.checks.ts` holds all of this.
