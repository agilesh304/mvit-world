# MVIT Main Block (A, B, C wings): build brief for Claude Code

Goal: make the main block in our WebGL campus game match the real building at Manakula Vinayagar Institute of Technology, Puducherry.

Files that go with this brief:

| File | Use |
|---|---|
| `main_block_layout.json` | Source of truth for every dimension, lobby included. Read it at build time; do not retype the numbers. |
| `main_block_rooms.json` | Room numbers and names per floor and wing, and the lobby board text |
| `lobby_plan.png` | Measured lobby plan, name wall, balcony heights |
| `main_block_plan.png` | Measured plan, 10 m grid, lobby shown in place |
| `main_block_elevations.png` | C courtyard side, A courtyard side, A end face, tower |

Before coding: inspect the repo, find the engine and the code that builds the current main block, and keep the engine, camera, controls, minimap and naming conventions as they are.

---

## 1. What is measured and what is not

| Part | Confidence | Basis |
|---|---|---|
| Plan of A, B, C, tower, courtyard | High, about ±1 m | 2026 satellite view, checked against a top-down drone shot |
| Heights, C and A courtyard faces, A end face, tower | High, about ±0.5 m | Layout projected back onto a 2017 photo; most reference lines land within 1 to 2 pixels |
| **Lobby and entrance** | **High near the doors, about ±0.5 m; ±1.5 m past the floor ring** | 3D reconstruction from the lobby drone clip, drawn back onto four of its frames |
| **Room names and numbers** | **High for 11 of 15 wing-floors** | Hanging wing signs read from the 48-minute video |
| Corridor position in A and B | Medium, about ±1.5 m | Follows from the lobby walls |
| **B wing façades, back of C wing** | **Low** | Only seen from above |
| **Room sizes, and which side of the corridor each room is on** | **Unknown** | Do not invent. See section 8 |

---

## 2. Timestamps

### 2a. Lobby drone clip (0:57, the file the student uploaded)

One continuous shot flying backwards from the lobby to the sky. Best reference for the entrance.

| Time | What you see | Copy this |
|---|---|---|
| 0:00 to 0:04 | Lobby, facing in | Floor ring, ring light, A and B signs, yellow walls, directory board |
| **0:05 to 0:06** | **Whole lobby** | **Balcony, floor lines, name wall, desk, benches, slat screen** |
| 0:07 | Through the open glass doors | Upper balcony, coloured squares on the name wall |
| 0:08 to 0:09 | Under the canopy | Maroon columns with joints, glass wall, maroon soffit with radiating joints |
| 0:10 to 0:11 | Canopy front | Rounded canopy edge, curved granite steps with step lights, plants |
| 0:12 to 0:17 | Tower levels 1 to 3 | Glass bays, bands, balcony rail |
| 0:18 to 0:22 | Tower top, wings beside it | Ledges, vents, disc and halo |
| **0:24 to 0:34** | **Both courtyard façades** | **Pilasters, stack, arch, pergola, planters, paving** |
| 0:36 to 0:56 | High aerial | Massing, roofs |

### 2b. "MIT- Puducherry - Infrastructure", 48:11

https://youtu.be/rQL1SXP3Mfs. Every time below was read from the player, and each one is a link that opens at that second. Times fall inside the shot, so scrub a few seconds either way. The main block runs from 0:00 to about 39:00.

**Outside and ground floor**

| Time | What you see | Copy this |
|---|---|---|
| [0:10](https://youtu.be/rQL1SXP3Mfs?t=10) | Aerial of tower and courtyard with the Buddha | Present-day courtyard |
| [0:30](https://youtu.be/rQL1SXP3Mfs?t=30) | Main gate | Black bar gate, grey frame, maroon trim, guard cabin on the left |
| [0:50](https://youtu.be/rQL1SXP3Mfs?t=50) | C wing from the ground | **Best view of maroon stack and arch** |
| [1:10](https://youtu.be/rQL1SXP3Mfs?t=70) | Lobby, left side | Slat screen, benches, orange balcony |
| [1:26](https://youtu.be/rQL1SXP3Mfs?t=86) to [1:30](https://youtu.be/rQL1SXP3Mfs?t=90) | Directory board, readable | Text is in `main_block_rooms.json` |
| [1:35](https://youtu.be/rQL1SXP3Mfs?t=95) | A ground corridor and wing sign | Bright yellow walls, dark grey stripes, white notice cases |
| [1:49](https://youtu.be/rQL1SXP3Mfs?t=109) to [2:09](https://youtu.be/rQL1SXP3Mfs?t=129) | Principal's office | Reception first at 1:39 |
| [2:39](https://youtu.be/rQL1SXP3Mfs?t=159) to [3:09](https://youtu.be/rQL1SXP3Mfs?t=189) | Conference hall (G01) | Long wood table, black chairs, award shelves, brown curtains |
| [3:19](https://youtu.be/rQL1SXP3Mfs?t=199) | Lounge | Red and frosted glass partition, black sofas |
| [4:49](https://youtu.be/rQL1SXP3Mfs?t=289) to [4:59](https://youtu.be/rQL1SXP3Mfs?t=299) | Food analysis lab (G03) | Black worktops, white and yellow cabinets, hexagon lights |
| [5:29](https://youtu.be/rQL1SXP3Mfs?t=329) to [6:09](https://youtu.be/rQL1SXP3Mfs?t=369) | Thermal lab (G04) | Yellow walls, open floor of machines |
| [6:29](https://youtu.be/rQL1SXP3Mfs?t=389) | Fluid mechanics lab (G06) | Blue steel frames |
| [6:39](https://youtu.be/rQL1SXP3Mfs?t=399) | **B corridor mouth, wing sign, lifts** | Lifts on the left, service window on the right wall |
| [6:49](https://youtu.be/rQL1SXP3Mfs?t=409) | The two lifts, straight on | Brown granite surround, black band, wood-panel cabins |
| [7:29](https://youtu.be/rQL1SXP3Mfs?t=449) | Auditorium (G09) | Tiered floor, wooden seats, red curtains, central steps |
| [7:49](https://youtu.be/rQL1SXP3Mfs?t=469) | Administrative office (G08) | Green-tint glass partitions |
| [8:43](https://youtu.be/rQL1SXP3Mfs?t=523) to [8:48](https://youtu.be/rQL1SXP3Mfs?t=528) | C ground corridor, then its wing sign | Angled wall at the corridor entry |
| [9:09](https://youtu.be/rQL1SXP3Mfs?t=549) | Metallurgy and dynamics lab (G10) | Heavy lab layout |
| [10:49](https://youtu.be/rQL1SXP3Mfs?t=649) to [11:09](https://youtu.be/rQL1SXP3Mfs?t=669) | Machine shop, then CNC | Lathes, yellow safety lines on the floor |

**First floor**

| Time | What you see | Copy this |
|---|---|---|
| [13:17](https://youtu.be/rQL1SXP3Mfs?t=797) to [14:02](https://youtu.be/rQL1SXP3Mfs?t=842) | Central library | Red board at the entrance, grey-green shelves, long tables, red-brown chairs |
| [14:04](https://youtu.be/rQL1SXP3Mfs?t=844) | MBA classroom | Projector screen left of a green board |
| [14:49](https://youtu.be/rQL1SXP3Mfs?t=889) | 105 Electronic Devices Lab, door sign | Sign design: coloured number tab, white panel |
| [15:49](https://youtu.be/rQL1SXP3Mfs?t=949) to [15:52](https://youtu.be/rQL1SXP3Mfs?t=952) | **C first-floor corridor, then its wing sign** | **Best corridor reference for floors 1 to 4** |
| [16:29](https://youtu.be/rQL1SXP3Mfs?t=989) | Audio-visual room (109) | Red chairs, dark columns, blinds |
| [17:09](https://youtu.be/rQL1SXP3Mfs?t=1029) to [17:29](https://youtu.be/rQL1SXP3Mfs?t=1049) | PLC and robotics lab | White and yellow desks |

**Second floor**

| Time | What you see | Copy this |
|---|---|---|
| [19:36](https://youtu.be/rQL1SXP3Mfs?t=1176) to [19:38](https://youtu.be/rQL1SXP3Mfs?t=1178) | **A second-floor corridor beside the void, then the sign** | **Orange balcony rail and blue-grey column on the left, 208 on the right** |
| [19:46](https://youtu.be/rQL1SXP3Mfs?t=1186) to [19:56](https://youtu.be/rQL1SXP3Mfs?t=1196) | Incubation lab (208) | Yellow round column with black rings |
| [21:09](https://youtu.be/rQL1SXP3Mfs?t=1269) | Classroom | Green board, benches |
| [22:43](https://youtu.be/rQL1SXP3Mfs?t=1363) | 211 Advanced Communication Lab, door sign | Blue tab = B wing |
| [23:09](https://youtu.be/rQL1SXP3Mfs?t=1389) to [23:20](https://youtu.be/rQL1SXP3Mfs?t=1400) | Simulation lab | Cubicles, window into the next room |
| [23:22](https://youtu.be/rQL1SXP3Mfs?t=1402) | C second-floor wing sign | Room list |
| [26:09](https://youtu.be/rQL1SXP3Mfs?t=1569) | Workshop | Workshop layout |

**Third floor**

| Time | What you see | Copy this |
|---|---|---|
| [26:35](https://youtu.be/rQL1SXP3Mfs?t=1595) to [26:44](https://youtu.be/rQL1SXP3Mfs?t=1604) | Canteen sign and counters | Cool drinks, stationery, xerox |
| [26:45](https://youtu.be/rQL1SXP3Mfs?t=1605) | A third-floor wing sign | Room list |
| [27:49](https://youtu.be/rQL1SXP3Mfs?t=1669) to [28:00](https://youtu.be/rQL1SXP3Mfs?t=1680) | Computer Lab II (301) | Orange and black floor tiles, yellow columns with black rings |
| [28:05](https://youtu.be/rQL1SXP3Mfs?t=1685) | B third-floor wing sign | Room list |
| [28:49](https://youtu.be/rQL1SXP3Mfs?t=1729) to [29:35](https://youtu.be/rQL1SXP3Mfs?t=1775) | Computer Lab III (308) | Yellow cubicles |
| [29:43](https://youtu.be/rQL1SXP3Mfs?t=1783) | C third-floor wing sign | Room list |
| [32:49](https://youtu.be/rQL1SXP3Mfs?t=1969) to [34:39](https://youtu.be/rQL1SXP3Mfs?t=2079) | Newer computer labs | Grey-white walls, white desks |
| [34:44](https://youtu.be/rQL1SXP3Mfs?t=2084) to [34:59](https://youtu.be/rQL1SXP3Mfs?t=2099) | White wall with black stick-figure doodles | Accent wall |

**Fourth floor**

| Time | What you see | Copy this |
|---|---|---|
| [35:04](https://youtu.be/rQL1SXP3Mfs?t=2104) to [35:09](https://youtu.be/rQL1SXP3Mfs?t=2109) | **Lounge inside the tower** | **Double height, zigzag glass, black mullions, steel rail, faceted black benches** |
| [35:29](https://youtu.be/rQL1SXP3Mfs?t=2129) | B fourth-floor wing sign | Room list |
| [36:00](https://youtu.be/rQL1SXP3Mfs?t=2160) | C fourth-floor wing sign | Room list |
| [36:09](https://youtu.be/rQL1SXP3Mfs?t=2169) | Chemistry lab (411) | Blue shelving |
| [38:09](https://youtu.be/rQL1SXP3Mfs?t=2289) | Physics lab (419) | Blue benches, yellow walls |
| [38:29](https://youtu.be/rQL1SXP3Mfs?t=2309) to [38:43](https://youtu.be/rQL1SXP3Mfs?t=2323) | Girls common room (420) | Two beds, yellow curtains |
| [38:48](https://youtu.be/rQL1SXP3Mfs?t=2328) | Drawing hall | White drawing tables, high windows, printed banner wall |

From [39:09](https://youtu.be/rQL1SXP3Mfs?t=2349) on, the video shows other buildings: lecture block, large auditorium, hostels, gym, sports ground. Ignore it for this task.

### 2c. College drone film, 1:45

Where: Google Maps → "Manakula Vinayagar Institute of Technology" → Photos → the 1:45 video by the college (filmed 2019).
A 1:32 cut, "MVIT Infrastructure", is on the college YouTube channel: https://www.youtube.com/watch?v=MoSgfBcDNCU. Its times will be shifted.

| Time | Shot | Copy this |
|---|---|---|
| 0:14 to 0:17 | High aerial from the east | Overall massing, tower height against the wings, wing angles |
| 0:19 to 0:22 | Name wall beside the gate | Stacked slate cladding, steel letters, grey wall |
| 0:23 to 0:28 | Entrance lobby | Orange curved balcony, yellow walls, floor pattern, directory board |
| 0:29 | Very high aerial | How the block sits with courtyard, garden and roads |
| **0:35** | **Straight top-down** | **Plan shape, solar rows, roof rooms, C wing curve** |
| **0:40 to 0:41** | **Best oblique view** | **All bays, pilasters, pergolas, arch, maroon prow** |
| 0:48 to 0:50 | Reception wall | White wall with beige, blue and orange squares, black desk |
| 0:52 to 0:55 | Aerial from the south-east | A end face, stair turret, dome gazebo, brick frames |
| **0:58 to 1:00** | **Gate, straight at the tower** | **Tower bays, canopy, gate frame with round hole** |
| 1:19 | Computer lab | Yellow cubicle frames, black desks, white grid ceiling |
| 1:22 to 1:25 | Seminar hall | Red chairs, beige blinds, dark columns, wooden podium |
| 1:28 to 1:31 | Ground level from the garden | Taper of the maroon stack, tower side facet |

Skip 0:00 to 0:13 (logo), 0:45 (event), 1:03 to 1:05 (basketball court), 1:33 onwards (end card). 1:06 to 1:12 was not checked.

The Buddha statue is newer than this film. The film shows a bare plinth.

---

## 3. Coordinates and key numbers

- 1 unit = 1 m. Origin = tower centre at ground. +x east, +z south, +y up.
- Each wing has its own axes: `u` runs outward from the tower along the wing bearing, `v` is 90° clockwise from `u`.
- `world = ( u*sin(b) + v*cos(b),  -u*cos(b) + v*sin(b) )`, with `b` = bearing.
- In C's footprint, `["arc", 95]` between two points means a 95 m radius arc bowing **into** the building.

| Item | Value |
|---|---|
| Floors, wings | G + 4 (5 levels) |
| Floor to floor | 3.93 m, on a 0.6 m plinth |
| Top of wing walls | 21.3 m |
| Tower | 7 levels, disc top 27.5 m |
| Bearings | A 146°, B 236°, C 10° |
| Tower disc / steel halo | 14 m / 15.5 m diameter |
| Tower to Buddha centre | about 24 m |

If the game uses another scale or origin, wrap the block in one parent transform. Do not rescale individual parts.

---

## 4. The building, part by part

### Shape
Three five-storey wings meet at a hub. The round entrance tower stands in front of the hub and faces east to the Buddha circle and gate. From the gate, **A is on the left, C on the right, B hidden behind**. A and B are at right angles.

### Window module (used everywhere)
Heights above each floor: sill 0.9 m, sliding window 1.3 m, white bar 0.2 m, dark ventilator strip 0.7 m, then a thin white ledge that sticks out 0.6 m. White wall fills the rest. Full bays have 4 panes, small ones 2. Recess the glass 0.2 m. The two-part window plus ledge shadow is what makes the façade read as real.

### C wing, courtyard side
From the tower going north:
1. Blank white recess with ledges, then a broad grey pier.
2. White section, two windows per floor.
3. Grey return stepping forward about 3.5 m.
4. **Curved** yellow section, 95 m radius, concave to the courtyard, with pilasters Y1 to Y7. Centres are in the JSON.
5. The façade folds about 30°, one narrower bay, then Y8, then a blank white gable with one small square window per floor.

Details that matter:
- Small vertical slot windows appear **only on Y2, Y4 and Y6**, one per floor.
- **Maroon stack** right after Y3: open balconies on floors 1 to 4 with steel rails, open on the front and on the tower side. It projects about 2.9 m at the top and 1.9 m at the bottom, so the front leans outward as it rises. Dark doorway underneath.
- A **full window bay** sits between the stack and Y4.
- Roof frame: thin white posts on the pilasters carry one beam. It is almost level from Y1 to the stack, becomes a **round arch** over the stack, then **rises steadily** to the north end.

### A wing
Courtyard side, from the outer corner to the tower:
1. Yellow corner, small window, post, large window, wide grey pier, window, yellow, window, yellow.
2. The wall steps back 4.5 m. The rest is all white: window, pier, stair bay with one small vertical window per floor, pier, window, pier, window, then the tower.

End face (south-east): stair turret, narrow white wall with small square windows, then **three** yellow pilasters with one wide and one narrower window bay.

- **Stair turret**: curved white tower, open on each floor with the dark stair visible, a round porthole beside each opening, curved solid bands at each level. Rises to 25.7 m.
- **Pergola**: white, 3.2 m above the wall top. Two long beams with closely spaced cross slats between them, tapered posts. It **wraps the corner** onto the end face and stops at a white triangular fin.
- **Maroon prow**: one-storey maroon volume with dark windows that wraps the outer corner at ground level and comes to an angled point, not a plain box. Outline is `maroonProw` in the JSON.

### B wing
Plain white rear wing, about 37 × 27 m, G + 4, no yellow seen. Rounded stair turret at the west corner, 8 × 8 m room on the roof, car park in the corner between A and B. Use the white window module with piers about every 4.5 m as a **placeholder**, and mark it `TODO: verify B facade`.

### Entrance tower
It is **not a plain cylinder**:
- Front bay: curved, 5.5 m wide, between two full-height round maroon columns.
- Left: narrow glass facet joining A. Right: flat reflective glass facet running back to C.
- Levels 1 and 2: flush curved glass.
- Levels 3, 4 and 5: glass folded into a V-shaped zigzag, recessed behind the maroon bands. Level 3 has a white steel balcony rail.
- Level 6: clear round lantern set back under the disc.
- Maroon metal-panel bands between levels, with fine vertical joints about every 0.6 m.
- Thin maroon-edged disc on top, circled by a light steel pipe ring on brackets.
- Canopy: wide maroon crescent, about 19 m across, rounded front edge, underside at 4.1 m, on two maroon columns. Dark glass entrance set back below.
- White lift-room box behind, on the C side.

### Extra façade details from the lobby drone clip (0:18 to 0:34)
- A stair bay: small dark louvre vents at both ends of every ledge.
- A last bay next to the tower: windows on floors 1 to 4 only, and the wall there rises about one storey above the roof line.
- C blank recess next to the tower: one long louvre strip at first-floor level.
- Tower right side: the level 5 glass runs further back than the levels below, because it clears the C roof.
- Raised triangular planter with grey stone edges in front of the C white section.

### Roof
Brick-red floor, white parapet, small white roof rooms, a few AC units. Solar rows on **all three wings run in the same direction**, roughly east to west, whatever the wing angle.

### Courtyard
Buddha circle (14 m radius) in buff paving with a grass ring and grey stone plinth, dark curved strip on the tower side, wedge planter with three round shrubs, north plaza circle, curved black-post pergola and striped lawn beyond it. Gate: grey panel frame with maroon inner trim, guard cabin on the left, tall right-hand pier with a **round hole**, slate name wall to its right.

### Entrance and lobby
All positions and sizes are in `lobby` in the JSON, drawn in `lobby_plan.png`. The lobby has its own frame, `[r, i]`: `i` runs into the building, `r` to the right. Convert with `lobby.frame.toWorld`.

**Porch.** Two curved black granite steps with small square step lights. Two maroon round columns 5.5 m apart carry the canopy, with two more at the outer ends. A frameless glass wall stands between the columns and angles back on both sides. The two glass doors open outwards, with vertical steel handles and a college seal sticker on each. The canopy soffit is maroon panels with radiating joints. A dark mural panel stands on the C side, plants and a white notice stand on the A side.

**Space.** The front of the lobby is **open from the ground to the underside of level 3**, not two storeys. It is close to symmetrical about the centre line. Everything curved shares one centre: the dark floor ring, the ring light above it and the balcony edge.

**Balcony, floors 1 and 2.** Solid orange front, one long horizontal slot, thin black rail on top. Curved in the middle, then straight at 45° over the A side. Blue-grey round columns pass through it. The A corridor on floor 2 looks into the void over this rail ([19:36](https://youtu.be/rQL1SXP3Mfs?t=1176)).

**Floor.** Pale polished terrazzo with strong reflections. Dark lines 0.14 m wide run from the doors towards the ring and jog sideways like circuit tracks. Build them as one mesh from `floorLines.paths`, not as a texture.

**Right side.** White name wall at 45°, full height, with 0.53 m squares in beige, orange and pale blue, raised lettering in two lines, and a TV. A long black faceted reception desk stands in front of it. The directory board stands beside the inner column.

**Left side.** Blue-grey slat screen under the balcony with the yellow A corridor wall behind it. Black faceted benches on both sides.

**Behind the ring.** Yellow walls with one thick and one thin dark stripe. The B corridor leaves diagonally to the left, with a service window in its right-hand wall and **two lifts in a brown granite wall on its left**. The A corridor leaves on the left of the ring. The C corridor starts behind the name wall.

**People.** The framed portrait by the desk and the mural show real people. Use a generic framed picture and an abstract panel. Do not copy staff names or phone numbers from any board.

### Rooms and signs
Use `main_block_rooms.json`. Numbers run A, then B, then C on each floor. In A the highest number is nearest the lobby, in C the lowest is. Rooms with `null` were not seen: show the number only.

- **Hanging wing sign:** white board on two wires, wing letter and floor on the left, coloured panel with one large rounded corner on the right listing the rooms. A red-pink, B blue, C green.
- **Door sign:** small white panel sticking out above the door, coloured tab with the number, name in black capitals.

### Interior style kit

| Space | Build it like this | See |
|---|---|---|
| Ground-floor corridors | Bright yellow walls, thick and thin dark stripe at waist height, cream floor, flat ceiling with downlights | [6:39](https://youtu.be/rQL1SXP3Mfs?t=399) |
| Corridors, floors 1 to 4 | Cream upper wall, tan lower wall to about 1.2 m, dark skirting, pale glossy floor with dark rectangles down the middle, cream doors with a maroon kick strip, angled walls at the corridor entry | [15:50](https://youtu.be/rQL1SXP3Mfs?t=950) |
| Classroom | Cream walls, green board on a low platform, projector screen, bench desks in rows, exposed beams, ceiling fans, high ventilator strip above the windows | [14:04](https://youtu.be/rQL1SXP3Mfs?t=844) |
| Computer lab | Yellow and black cubicles, or white desks in the newer rooms | [28:49](https://youtu.be/rQL1SXP3Mfs?t=1729), [32:49](https://youtu.be/rQL1SXP3Mfs?t=1969) |
| Science and engineering lab | Lemon-yellow walls, black or blue benches | [4:49](https://youtu.be/rQL1SXP3Mfs?t=289), [38:09](https://youtu.be/rQL1SXP3Mfs?t=2289) |
| Tower lounge | Double height behind the V-fold glass, probably levels 4 and 5 | [35:04](https://youtu.be/rQL1SXP3Mfs?t=2104) |

### Colours (starting values)

| Part | Hex |
|---|---|
| White walls | `#EEF1F5` |
| Grey piers | `#AEB9CC` |
| Yellow | `#E3B21C` |
| Maroon panels | `#8A1F33` |
| Canopy edge | `#A83A52` |
| Dark glass / reflective glass | `#26323D` / `#5E8FB5` |
| Gate grey | `#9EA8AF` |

A September 2025 photo shows the yellow looking paler and the maroon looking redder, but it is heavily edited. Confirm with a fresh phone photo.

---

## 5. What to change in the current game model

Compared with the in-game screenshot:

| # | Now | Should be |
|---|---|---|
| 1 | Tower is a full cylinder with even glass | Curved bay, two columns, flat side facets, V-fold glass on levels 3 to 5 |
| 2 | Tower disc is thick, bright pink rim | Thin maroon edge, lighter steel ring |
| 3 | Pink-magenta accents | Deep maroon |
| 4 | C pergola is one flat beam | Arch over the stack, beam rising to the north |
| 5 | Stack is a straight box | Leans outward towards the top |
| 6 | Y4 sits right against the stack | Full window bay between them |
| 7 | Slot windows on every pilaster | C: only Y2, Y4, Y6. A: one, top floor of the first yellow after the grey pier |
| 8 | Windows are one thin strip | Window + bar + ventilator + deep ledge |
| 9 | A end face has no yellow | Three yellow pilasters |
| 10 | A first bay has one window | Small window, post, large window |
| 11 | A pergola has wide-spaced slats, one side only | Close slats, wraps the corner, ends in a fin |
| 12 | Maroon base is a box | Angled prow wrapping the corner |
| 13 | Drum on the roof edge is a plain cylinder | Open stair turret with portholes and curved bands |
| 14 | C façade looks straight | 95 m radius curve |
| 15 | Entrance is a flat dark opening | Glass wall between and beside the columns, outward doors, curved steps with lights |

---

## 6. How to build it

**Data-driven.** One `buildMainBlock(layout)` reads the JSON. Suggested modules: `footprint`, `facade`, `tower`, `pergola`, `stairTurret`, `maroonStack`, `roof`, `lobby`.

**Façades.** Treat each façade as a path plus a sequence of modules. A straight wall and the C arc then share the same code: `path.at(s)` returns position and outward normal. Place each window flat (as a chord) on the arc; at 95 m radius the gap is invisible.

**Geometry**
- Walls: extruded footprint with real openings only where the player can get close. Elsewhere, put recessed window modules on a solid wall.
- Instance repeated parts: window, ledge, slat, post, solar panel, rail.
- Merge static one-off parts by material.
- Bevel the edges players walk past (canopy, columns, planters) by 2 to 3 cm.

**Materials.** About 8 shared materials for the whole block. Colour from a small palette texture or vertex colour. Glass outside is opaque: dark, low roughness, environment map, slight per-pane brightness variation, some panes with curtain colour. Avoid real transparency on phones.

**Light and shadow.** One directional sun. The ledge shadows matter, so either fit the shadow map to the block or bake ambient occlusion under ledges, behind pilasters and under the canopy.

**Performance targets on a mid-range phone**

| Level | Distance | Triangles | Draw calls |
|---|---|---|---|
| Near | under 60 m | 150k or less | 40 or less |
| Mid | 60 to 150 m | 40k or less | 15 or less |
| Far | over 150 m | 5k or less | 3 or less |

Mid drops rails, panes and slats. Far is massing with a baked façade texture. Use a small gap between switch distances to stop flicker.

**Collision.** Simple boxes and prisms only, never render meshes. The C curve needs 6 to 8 boxes. Keep the canopy zone, lobby door and stack doorway walkable.

**Interiors.** Load the lobby and floors only when the player enters. Keep them as separate chunks from the exterior. From the porch, players can see into the lobby, so keep a light version (floor, ring, balcony, name wall, desk) loaded within about 30 m.

**Signs.** Draw wing signs, door signs and the lobby board to canvas textures from `main_block_rooms.json`, packed in one atlas.

**Lobby floor.** Fake the reflection with a mirrored low-detail copy or a static environment map. Skip real-time reflections on phones.

---

## 7. Order of work and checks

Finish and check each step before the next. Take a screenshot at each check.

1. **Grey massing** from the JSON. Top-down view must match `main_block_plan.png`.
2. **Match camera.** Add a debug camera from `matchCamera2017` in the JSON, aspect 3216:2136, and compare with the 2017 photo (section 9). Wall tops, tower and pilasters should line up within about 1% of image width. Fix massing now, not later.
3. **Window module**, then C white section, C curve, A courtyard side, A end face. Compare with the elevations and 2c 0:40.
4. **Tower and canopy.** Compare with 2c 0:58 to 1:00.
5. **Stack, arch, pergolas, prow, turrets.** Compare with 2c 0:52 and 1:28.
6. **Roof and solar.** Compare with 2c 0:35.
7. **Colour and light.**
8. **LOD, instancing, collision.** Report triangles, draw calls and frame time before and after.
9. **Porch and lobby.** Add a debug camera from `lobby.matchCamera` in the JSON and compare with the lobby drone clip at exactly 0:05. Floor lines, balcony, desk and board should line up.
10. **Signs and one test corridor** (C, first floor). Compare with 15:49. Then ask before building more floors.
11. **Regression.** Minimap, "Buddha Courtyard" zone, NPC paths and spawn points still work.

Done when: counts are right (C has 8 yellow pilasters and 5 window rows, A end face has 3, tower has 7 levels), the match camera lines up, and the targets in section 6 are met.

---

## 8. Open questions: do not invent answers

- **B wing façades.** The 48-minute video does not show them from the ground. A few phone photos from the car park would settle it.
- **The back of C wing** is known from the first floor up (a balcony photo of December 2026: white piers, a blind shaft with slits, the red tower of balconies over the back gate; `EYE.backGate`, `EYE.shaft`, `EYE.rearPier` in `mainBlockOverrides.ts`). Trees hide its ground floor in every picture: the porch, steps, doors and the path are our guess until there is a photo taken from the ground.
- **Four wing signs:** A first, B first, B second, A fourth. 12 of 100 rooms have no name yet.
- **G14** appears with two names. See the note in the rooms file.
- Which side of the corridor each room is on, and room sizes.
- C corridor position, main stair position, exact lift position.
- Present paint colours.

Use neutral placeholders with a `TODO: verify` note until photos arrive.

---

## 9. References and usage

- 2017 photo, "Mvitimage.jpg" by Mvitpdy, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:Mvitimage.jpg
- Map outline: OpenStreetMap way 675205002. The C wing drawn there is out of date; use our JSON.
- Google Maps imagery and visitor photos were used for looking and measuring only. **Do not use them as textures or ship them in the game.**
- The college videos are for looking and measuring only. Do not use their frames as textures.
- For textures, use our own phone photos or procedural materials.
