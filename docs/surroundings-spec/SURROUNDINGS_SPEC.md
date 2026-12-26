# The surroundings: Sri Manakula Vinayagar campus and Kalitheerthalkuppam

What stands round MVIT, in four phases. Notes and measurements only: the photos, the drive-through and the satellite picture they were read from stay in `tmp_infra/surroundings/`, which is gitignored. **Never commit a raw
picture or video here.**

## Confirmed by the user (26 Dec 2026)
- **Main Block:** keep the one we have (measured, `docs/main-block-spec/`). Only missing outside details come later, such as the red-and-white pylon.
- **Globe:** keep the one at `(6.6, 45)`. No second globe. Its island, its steel and the brick yard round it follow their photo of November 2014 (done).
- **Nandhini Canteen:** beside the globe, **straight across from it**, in the foot of the block with the rose tower. Not in the college's front by the plaza, where Google's pin has it. Their spelling, too.
- **Arch Gate:** terracotta side piers, as in the recent drive-through. Not the bright orange of the 2014 photo.
- **Hospitals:** the SMVMCH Hospital Block and the SMV Super Speciality Hospital are **two different buildings**. The one with the great canopy on the avenue is the SMVMCH Hospital Block: the satellite picture has its name on that very spot.
- **RUSI's rooftop board:** both names, ருசி பாலகம் and ஐஸ் பார்லர்.
- **MVIT's own buildings stay where they are**, so no activity breaks. Their looks may follow the photos (the auditorium's sloping roof and the Main Block's red back gate, done).
- **The temple's front:** their photo from across the forecourt has it: an open pillared hall beside the shrine (done).
- **Release:** first planned for after New Year. On 26 Dec, after walking it, the user asked to ship it before New Year instead: into `main`, Production, `preview` synced. First they look at the "Building in progress" notices on this Preview, then they say go.

## Two kinds of thing
| | Where | Rule |
|---|---|---|
| Tier 1, faithful | What you walk past: the Arch Gate, the hospital's front, the college's front and plaza, RUSI | From the user's own photos and video: real details, colours and lettering |
| Tier 2, simple | Everything behind and beyond | Roads from OpenStreetMap, the rest low blocks set by hand |

Neither has a mesh or a material of its own: solid things go into `chunk-props`, flat and far ones into the ground, names on the one signs' mesh.

**OpenStreetMap's data is kept apart from ours.** Baked file: `src/core/data/osm/surroundings-roads.json` (15 ways, 207 points, longitude and latitude as mapped, ODbL). Only `src/core/world/south/osmRoads.ts` reads it. What we
placed by hand is in `south/avenue.ts` and `south/shell.ts` and holds no OSM data. The game asks no map server for anything. To bake again: `node scripts/osm-roads.mjs path/to/overpass.json`.
The credit "© OpenStreetMap contributors" is on the title screen, in the credits (with its link) and under the campus map. Keep it there.

## Where things stand: the satellite pictures
**Every position is measured on the user's four satellite pictures of 26 Dec 2026.** Each was laid over the campus plan by places both have (the courtyard, APJ Space, the plaza's pond, the corners of the hospital's
canopy), then the edges were read off. Good to about a unit (1.29 m). What things look like comes from the drive-through and the photos; where they stand never does.
- The first plan of phase 1 was set out from the drive-through and OpenStreetMap. It had the avenue bending through the place of the canopy, the hospital and the gate about 10 units out, the college's ring 15 and the main road 4.
- verify holds 17 places to the measurements ("everything outside stands where the user's satellite pictures have it"). Change a number there only with a new picture.
- The game's `+z` points to the compass's **east**, more or less, `+x` to its **north**. "South" in the code and in these notes means `+z`: down the avenue, away from MVIT.
- MVIT's own ground, live since long before, was left alone. On the same pictures the auditorium is about 8 units off, and the clay court, bus yard, north hostels, pond and park corner a little. The user has decided: they stay where
  they are, because players know them and activities stand on them.

**OpenStreetMap's roads** go from metres east and north of `79.627, 11.9223` to campus units by one turn and one scale (**0.773 units a metre**), least squares over five places known in both. Left over: 1 to 4 units. By the main road they
lie 7 to 12 units further out than on the satellite pictures, more towards the west: `DRIFT` in `osmRoads.ts` takes that off, from nothing at `z 110` to all of it at `z 195`. After that the main road is within 2 units of ours and the avenue
within 6. **Where the two differ, the satellite picture wins.**

## Phase 1, built
| What | Where `(x, z)` | Notes |
|---|---|---|
| Junction | round `(-33, 55)` | Wide concrete before the hospital's corner. The campus's west road ends in it at `z 47`, and the avenue takes over |
| Avenue | `(-28.7, 65.5)`, straight along `x -26.2` from `z 74` to `110`, then bending over to the gate; 5.6 wide between its kerbs to `z 133` | `AVENUE_LINE`. College side: raised kerb (0.1) at 3.12 from the middle, black and yellow beside the plaza, dark red brick with big trees in square pits, wall at 8.2. Hospital side: a narrow brick walk, then a hedge in a low bed (`z 65..81`), the canopy, palms on a lawn (`z 119..132`) (`SECTION`, `KERBS`, `YARD_BEDS`) |
| Hospital's yards | `x -40.8..-30.4`, north `z 66..84` and south `z 116..132` of the canopy | Concrete, both walkable: two college buses in the north one, the ambulance under the canopy. The stair tower stands at the south corner, `(-49, 130)` |
| SMVMCH Hospital Block | front `x -49.4..-40.8, z 67.6..128`; behind it three arms with light wells, a cross building with two pale round tents, three more arms, and a wing out of each end, to `x -107` | 5 storeys, cream with violet-blue ends, tiled roofs |
| Its front | `(-31, 100.2)`, deck 32 long, 9.8 deep | `build/southHospital.ts`. Granite deck at 0.96 with two flights of steps, both walkable, its edge just behind the kerb. Eight columns wider at the head under the dark canopy with a pale rim. Behind: a middle part round `HOSPITAL.axis` with one tall vivid blue window under a steel hood, grey louvres, pale pink boards, two round windows and white studs, between two grey portal fins; to each side a wing of five blue bands, each further out than the one below, with a trellis of fins on top |
| SMV Super Speciality Hospital | `x -158..-131, z 61..153` | 4 storeys, long red roof, west of the lane behind the hospital |
| Forecourt | `z 133..169`, about 25 wide | `build/southForecourt.ts`. One open floor of concrete inside the gate. Low grey wall on the hospital's side, the WAY TO board, a guard's cabin, two cars, posters, one tall palm in a round white planter before the gate at `(-41, 162.4)` |
| Two side roads | east mouth `(-23, 140)`, west mouth `(-51, 161.5)` (`SIDE_MOUTHS`) | Round the south of the college, and south of the hospital. Red and white booms are down across both: this phase stops there |
| Vinayagar Temple | `x -31.9..-23, z 149.6..161.6` | `TEMPLE`, `build/southForecourt.ts`. Size and brick paving off the satellite, the rest off two of the user's photos: a flat roof with a deep pale ledge and little golden pots, on slim square pillars, open all round; the dark shrine under the golden tower in its north half, in the other a hall you walk through (floor 0.28), a low wall and two stone benches before it. The shrine's doors stay shut. **A guess:** which way they open |
| Sunken garden | round `(-55.6, 143)`, radius 7.8 | Round brick floor among white curved walls, a small pond; seen over the low wall |
| College's round garden | `(6.6, 122.5)` | Brick rings and lawns in a fan; seen over the wall |
| Arch Gate | `(-40.6, 168.9)`, square to the way, 7.6 high, 4.5 clear, 18.5 wide | `build/southGate.ts`. Two ways for traffic (4 each) round a middle pier (2.4) of blue glass behind a steel ladder of X's, its ends sloping out to 4.4; white portals, a strip of glass, terracotta blocks with a door for people, the olive roof that slopes on both sides. English over the way in, Tamil over the other. A little larger than the real one, so that the camera passes under it |
| Mouth | `z 170..184` | White low walls leading out from the gate's ends; between the two ways a long island with two slim dark araucaria pines and the blue board (THANK YOU to whoever leaves, the group's emblem and its colleges' crests to whoever comes); a tin shed; on each side of the gate a cream wall with terracotta panels, pierced stars and a red coping (`creamWall`), against the college's side a blue cash machine and motorbikes; yellow police barricades from `(-47.8, 184.2)` to `(-35.8, 183)`. **This is where the walk ends** |
| Main road | middle at `z 191` in front of the gate, `186` at `x -20`, `173.5` at `x 46`, `153` at `x 164` | 6.4 wide, OSM way 340086975 |
| Medical college | ring round `(40.3, 82.9)`, radius 18; south wings `z 97..137` | Joins the two college blocks the campus already had. In `layout.ts` `smvec-south` was shortened to `z 73.6` (it ran on through the ring) and `smvec-canteen`, the block behind the college's front, moved 1.5 along |
| Its front and plaza | front `x 0, z 67.5..101.5` round `z 84.5`, plaza `z 67.6..102.3`, facing the avenue | `build/southCollege.ts`. Off two drone pictures of 2024 and the night film. Taupe panels with pale blue ones between the windows, the tall blue window in a pale round-headed reveal, a white gable under an olive barrel roof, a wing each side under a golden roof that rises outwards; the white portico with its fan and emblem, on a terrace (0.64) with black granite steps to each side of it. The plaza (`PLAZA`): a floor two steps up (0.32) round a **still** round pond at `(-14.1, 84.5)`, no jets, four lotus ponds round it, dark steps between them at the four corners with crotons and garden lanterns, a palm in a planter at each end, a lawn with an agave. After dark the front stands in magenta light, bright on the portico and the wings' eaves, violet higher up, with a thin line of it along the ponds (a few lines of the surface shader, `materials.ts`) |
| The globe's yard | from the globe `(6.6, 45)` to the block's north wall at `z 67.5` | `YARD`, `YARD_*` in `south/yard.ts`, `build/globeYard.ts`. Off the user's photos of November 2014, placed on the satellite. Tan bricks round the globe's island (white kerb, radius 3.3), in from the park road, straight on to **Nandhini Canteen** (`x 6.9..15.1`: a white slab on slim columns, its counter at `z 66.4`, its board on the slab), and round to the tall terracotta frame at `(21.2, 60)`, which nothing holds up at its corner: you walk through it into the court with the open corridors. Beside the canteen the rose tower with its strip of blue glass (`x 1.1..6.9`) and the white stairs. East of it all the palm lawn behind a white kerb with yellow flowers, the wing with blue pilasters, its round end and the pergolas; the north wing's bowed end with four balconies. The block's two lower floors are rose, the upper ones white (`BuildingSpec.base`). `YARD_ANNEX` in `layout.ts` is the strip that lets you up to the wall. **Guesses:** the canteen's inside, the bottom of the blue tower |
| Village | both sides of the lanes past the main road | About 60 low houses and shops, light poles, clumps of plain trees |
| RUSI, Melting Mouth | `x -47.6` and `x 18.6`, far side of the main road | RUSI is to the right as you leave by the gate, with its blue board, the Tamil letters on the roof, freezers and motorbikes. Melting Mouth: a plain front with its board |
| Pond | `x 115..178, z -11..32` | East of the hostels |

**Two halves of the world.** Past `z 97` MVIT is a skyline: the Main Block's far massing plus plain silhouettes of the tall neighbours in the same mesh, and the courtyard, auditorium, canteen, parking, east blocks and pond
are not drawn (the signs' mesh is: the avenue's own names are on it). Back at `z 87` it all returns. The player decides; a drone still over the campus keeps the campus (`SOUTH_SWAP`, `isSouth` in `south/avenue.ts`). The gazebo, the Black Steps and the globe are in the mesh that is
always drawn, because they close the view back up the avenue. Christmas's and New Year's lights reach the barricades (`reach 165`).

**Trees.** 11 on Full, 6 on Fast (one of them in the plaza), 10 units apart or more, where the satellite has the big crowns: down the college's side past the plaza, at both ends of the hospital's hedge, before the temple, by the gate, one in red
flower over the garden's wall. None under the canopy or before the pond: leaf cards are the dearest thing on a phone. Five palms and the tall one before the gate (`FORECOURT_PALMS`). The far clumps are solid low shapes in the ground's mesh, with nothing to blend.
The campus's own trees are still rolled round what stood here before (`FORMER_BLOCKS`, `FORMER_ROAD`), so not one of them moved. Eight palms stand on the lawn beside the globe (`YARD_PALMS`).

**Names.** One sheet, `getSouthSignTexture` (1024 x 1024, 512 on a phone), laid out in `south/signArt.ts`, put on the boards by `build/southSigns.ts`. RUSI's roof letters are cut out of it; everything else is a solid board.

## Still to build
- **The hospitals:** the SMV Super Speciality Hospital's own front (blocks only now; we have no picture from close by).
- **The two gardens** (the sunken one and the college's fan) are simple, read off the satellite pictures and seen only over a wall.
- **The rest:** Melting Mouth's shop front, the Main Block's red-and-white pylon.
- Not to build: the "yellow-banded block" of the walk-through is MVIT's own Main Block, and what the drone picture of the auditorium shows (its vault, the palm avenue, the yellow arched block, the white one with turrets) stands there already.
- Every phase keeps the ceilings below. New lettering goes on the south sheet, new solid things into a chunk that is already drawn.

## What is not finished says so
`SOON_SPOTS` (`south/soonSpots.ts`), 12 places with 11 notices: the barricades, the two booms, the hospital's face, the college's doors, the temple's shrine, the low wall before the sunken garden, Nandhini Canteen's counter, the court behind the
terracotta frame, the college's two wings, the Main Block's back gate. Whoever opens one of them takes its line and its words out.

## Ceilings
50 draw calls on Fast and 55 on Full, at worst, in every season: MVIT, the lobby and the avenue (a shadow redraw, PT Sir, Biscuit, the rings and seven other players counted). Phone textures: 25.5 MB on Fast and 40.5 MB on Full.
`scripts/verify-south.checks.ts` holds all of this.

## Comparing with the pictures
On Preview and the local server `?autospawn&survey=college|plaza|hospital|forecourt|south` puts the camera where the user's drone and satellite pictures were taken (`south`: straight above, `+z` down; `forecourt`: over the gate). The pictures themselves stay in the
gitignored `tmp_infra/`. `npm run shots -- south-` takes the lot.
