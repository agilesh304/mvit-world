# MVIT World — Canonical Spatial Blueprint (Single Source of Truth)

## 1. Canonical Map Orientation (Locked to `reference/1000129017.jpg`)
Ignore compass North rotations from different phone screenshots. All 3D coordinates are locked strictly to the upright orientation of `reference/1000129017.jpg` (calibrated at `0.28 m/px` against `public/debug/satellite-mvit.jpg`):
- **Origin `(0, 0, 0)`:** Center of the Buddha statue plinth in the Circular Courtyard.
- **`-Z` (Up on map):** Behind the Main Block → Back Service Road (`z ≈ -41`) → MVIT Auditorium → Organic Open Green Ground.
- **`+Z` (Down on map):** MVIT Main Entrance Gate (`z = +13.0`) → Compound Wall & Brick Sidewalk → Curved South Road → Tree Buffer → Distant SMVMCH Medical College backdrop.
- **`-X` (Left on map):** Left Wing (swept forward-left with rooftop pergola) → SW Domed Gazebo + Brick Portal Arches → NW Open Green Ground.
- **`+X` (Right on map):** Sweeping APJ Space + Stepped Brick Terrace + 2nd Circular Plaza (`+26.5, -5.2`) → Longer Right Wing (with crimson stair core & deep rear wing) → East Perimeter Road (`x ≈ +41.5`) → 3 Square Hostel Blocks backdrop.

## 2. Hard Zone Boundaries (Satellite-Calibrated `X, Z`)
| Zone | Status | Canonical Position (`X, Z`) | Notes |
|---|---|---|---|
| **Circular Courtyard & Buddha** | Walkable Core | `(0, 0)`, `r = 10.6` | Spawn zone; warm sandstone pavers. |
| **MVIT Main Gate** | Walkable Core | `(0, +13.0)` facing `-Z` | Embedded directly on the `+Z` edge of the courtyard (`rotationY = 0`). |
| **Perimeter Compound Wall** | Walkable Boundary | Generated in `layout.ts` (`traceInsideRoad`) from the cabin `(-6.1, +13)` west to `(-32, -2)` and from the sign wall `(+9.8, +14.6)` east to `(+37, -17)` | Always on the campus side of the road, `1.85m` from the asphalt edge (`>= 1.6m` required), brick sidewalk hugging its outside face; `4.2m` colliders; forces entry through Main Gate. |
| **Compact Crimson Rotunda** | Walkable Core | `(0, -12.6)` facing `+Z` (`r = 3.4, h = 14.8, halo = 4.2`) | 5-story curved glass tower merging cleanly into the front face of Central Core Block. |
| **Central Lobby Core Block** | Walkable Core | `x: [-7.5, +5.5], z: [-21.5, -12.2]` (`h = 12.0`) | Solid lobby core behind Rotunda with `3.8 × 3.8 × 2.4m` rooftop stairhead/penthouse; zero grass gap. |
| **Left Academic Wing (`LeftWingComplex`)** | Walkable Core | `pos: (-3.5, 0, -12.8), rotY: +0.66 rad (+38°)` | Front Bar `lx: [-22, +2], lz: [-9.0, 0]`; Rear L-Return `lx: [-13, -1], lz: [-23.5, -8.5]`; Flush Stairwell `(-22, -4.5)`. |
| **Right Academic Wing (`RightWingComplex`)** | Walkable Core | `pos: (+3.2, 0, -13.2), rotY: -0.28 rad (-16°)` | Front Bar `lx: [-2, +28], lz: [-9.5, 0]`; Inner Rear `lx: [0, +13], lz: [-15.5, -9.0]`; Deep Rear `lx: [+13, +27], lz: [-24.5, -9.0]`; Crimson Stair `(+15.5, +1.0)`. |
| **APJ Space & 2nd Plaza** | Walkable Core | `x: +6.5..+30.2, z: -6.2..+10.6` | Sweeping sandstone-terracotta plaza, trapezoidal planter w/ 3 stone tree rings, 2nd plaza `(23.5, -4.0)` w/ 4 stepped amphitheater seating arcs, 2 curved striped-lawn terraces & footpaths. |
| **Domed Gazebo + Brick Arches** | Walkable Core | `(-19.0, +13.4)` | SW corner, inside the compound fence with the 5 arches on its W/SW side; MUST NOT block Gate. |
| **Curved Spline Road Loop** | Walkable Core | `CatmullRomCurve3` ribbons | SW Gazebo bend → Gate avenue (`X = 0`) → SE APJ bend → East road (`x ≈ +41.5`) → Back service road (`z ≈ -41`). |
| **MVIT Auditorium** | Walkable Core | `(+14.0, -55.0)` (`w = 30`, footprint `30.4 x 20.5`) | Directly behind Main Block; truss footings and hedges (`z = -44.9`) stand clear of the back service road curb (`z = -44.5`). |
| **Open Green Ground** | Walkable Core | `x: -33..-7, z: -86..-50` | Irregular organic `THREE.Shape` meadow clearing NW behind Left Wing and left (`-X`) of Auditorium. |
| **3 Square Courtyard Hostels** | Backdrop Only | `x ≈ +59`, spaced at `z: -45, -21, +5.5` | Strictly across East Perimeter Road; non-colliding silhouettes. |
| **SMVMCH / SMVEC Medical College** | Backdrop Only | `x: -10..+28, z: +56..+64` | Across South road behind dense tree belt; muted teal roofs; non-colliding. |

## 3. Non-Negotiable Sightline & Geometry Invariants
1. **The Hero Axis (`X = 0`):** Standing outside the Main Gate at `(0, 0.8, +21.5)` looking toward `-Z`, the camera MUST see **Main Gate → Buddha Statue → Crimson Rotunda** aligned straight down the center.
2. **Gate Orientation & Closure:** Gate frame runs parallel to the `X` axis (`rotationY = 0`), with the guard cabin on `-X`, circular-cutout monolith on `+X`, stacked-stone nameplate wall facing `+Z`, and continuous compound walls extending from both sides so players enter through the Gate.
3. **Zero Neighbor Intrusion:** Neither the 3 Hostel blocks nor SMVMCH Medical College may sit inside the MVIT road loop or beside the Open Green Ground.
4. **Performance Ceiling:** Entire scene MUST stay `<= 60` draw calls, `1 HemisphereLight + 1 DirectionalLight`, zero dynamic `PointLight`s.
