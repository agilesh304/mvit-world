# MVIT World — Verified Architectural Pattern Library

All patterns below are verified directly against real MVIT walkthrough videos (`reference/1000128999.mp4`, `1000129008.mp4`, `1000129012.mp4`, `1000129014.mp4`) and satellite imagery (`reference/1000129017.jpg`). Reuse these exact visual recipes across all updates.

## Pattern 1: Central Crimson Glass Rotunda
- **Silhouette:** Proud, freestanding-looking 5-story cylindrical tower (`h ≈ 15.8m`) projecting noticeably forward (`+Z`) ahead of the flanking lower-aspect white wings (`h ≈ 12.4m`).
- **Materials:** Deep crimson matte bands (`#9e1f2c`), reflective blue-grey curtain glass (`#3b5e7a`, NOT pitch black), crisp grey steel rooftop halo ring.
- **Key Details:** 5 bold crimson horizontal spandrel rings, 2 full-height crimson vertical center piers framing a recessed central glass bay, a sleek curved crimson entrance canopy supported by **2 thick round crimson columns** over **curved dark-granite entrance steps** (`1000128999.mp4` `01:04`), and an overhanging open circular steel roof halo.

## Pattern 2: MVIT White-and-Yellow Academic Wings
- **Proportions (`1000128999.mp4` `00:04`):** Broad, sweeping horizontal frontage (`h ≈ 12.4m`) so standing at the Gate shows generous sky headroom above the rotunda halo. Asymmetric footprint matching `1000129017.jpg` (Left Wing swept sharply forward-left with stepped rear wing; Right Wing stretching further `+X` with deep rear wing).
- **Color Rhythm (Critical):** The 2 bays immediately adjacent to both sides of the Crimson Rotunda are **pure crisp white (`#f4f3ee`)** with NO yellow stripes. The bold **canary-yellow vertical pilasters (`#f2c41a`)** begin further outward along both wings.
- **Windows:** 4 neat horizontal ribbon-window floors in **medium blue-grey glass (`#354c61`)** with subtle thin white horizontal/vertical mullions—never heavy solid black bars. In night mode (`20:30`), only ~30% of window panes glow soft warm amber.
- **Left Wing Specials:** Open white concrete rooftop pergola beams spanning the front roofline + rounded white stairwell corner on the far `-X` end (`1000128999.mp4` `00:04`).
- **Right Wing Specials:** Protruding 4-story **crimson external staircase tower** jutting out midway along the `+Z` front facade, crowned by a small white arched rooftop pergola frame directly above it.
- **Rooftops:** Dense, broad contiguous dark photovoltaic solar panel banks (`InstancedMesh`) covering ~75% of roof surfaces.

## Pattern 3: Circular Courtyard, Buddha & Organic APJ Space
- **Main Courtyard:** Warm tan/sandstone interlocking paver circle (`#d8ba8f` procedural paver texture), stepped grey-granite circular ring, bright manicured lawn ring with low yellow-green shrubs, and seated grey-stone Buddha statue with subtle flower garland facing strictly `+Z` (toward the Gate).
- **APJ Space (`+X` Sweeping Terrace, `1000129012.mp4` `00:02` & `1000128999.mp4` `00:52`):** Continuous `THREE.Shape` curved **red-terracotta brick paved terrace (`#b5654b`)** connecting seamlessly to the courtyard's `+X` rim, **stepped grey-concrete curved seating ledges**, angled white-curbed trapezoidal garden beds with shrubs, alternating light/dark **striped green lawn**, a sleek dark-metal open pergola frame, and the **second smaller circular tan plaza** integrated smoothly into the brick curve.

## Pattern 4: MVIT Main Entrance Gate Assembly
- **Portal Frame:** Matte slate-grey architectural beam & columns (`#7d838c`) with a **crimson inner border trim (`#9e1f2c`)** and black vertical-bar iron gate leaves (positioned slightly open so players walk straight in cleanly).
- **Left Side (`-X`):** Compact slate-and-crimson security cabin tucked inside the left portal leg.
- **Right Side (`+X`):** Tall light-grey/slate monolith wall featuring a **large circular cutout** crossed by a bold crimson architectural band behind it.
- **Signage Wall:** Low dark-charcoal **stacked-stone slate wall** (`#2a2b2e`) just in front (`+Z`) of the right pylon bearing crisp metallic silver uppercase text: `MANAKULA VINAYAGAR INSTITUTE OF TECHNOLOGY`.

## Pattern 5: MVIT Auditorium (Back Hall)
- **Placement:** Centered behind the Main Block (`(+16, 0, -50.5)`, `w = 32m`) directly across the back service road (`1000129017.jpg` & `1000129008.mp4` `00:12`).
- **Roof Structure (Signature Landmark):** Long barrel-vaulted roof built from alternating **wide curved off-white/cream corrugated sheet bays (`#ebe8df`)** separated by raised **royal-blue curved arch ribs (`#244b9a`)** along its entire length.
- **Side Supports:** Angled grey **exterior steel lattice truss legs** sloping outward from each blue arch rib down to the ground curb alongside the service road.
- **Lower Wall & Landscaping:** **Olive/lime-green concrete lower walls (`#7b9e3b`)** beneath the dark overhanging eaves, bordered by neat trimmed dark-green box hedges along the road edge.

## Pattern 6: SW Domed Gazebo & Red Brick Portal Arches
- **Pavilion:** Open circular pavilion with 6 slender white columns, low circular base, and a smooth **warm cream/terracotta dome** topped with a small finial.
- **Backdrop Wall:** Curved low garden retaining wall + a clean arc of **5 tall terracotta/red-brick rectangular open portal frames** flanking the gazebo along the SW corner road.

## Pattern 7: Neighboring Backdrop Silhouettes & Organic Open Ground
- **3 Square Hostels (`+X`):** Merged static courtyard-square blocks with muted beige walls (`#cfc7b8`) and hollow terracotta-brown hipped roofs (`#8a4534`).
- **SMVMCH Medical College (`+Z` distant):** Low-poly distant campus silhouettes behind the south tree belt featuring warm beige facades (`#d6c7ad`) and distinctive **muted teal-blue hipped roofs (`#3e7b82`)**.
- **Organic Open Green Ground (NW):** Slightly irregular natural meadow clearing (`THREE.Shape`, `x: -33..-7, z: -86..-50`) framed by organic multi-toned tree clusters and a simple grass/earth walking edge—no artificial pitch lines or red bleachers.

## Pattern 8: Diorama Ground, Spline Roads & Foliage
- **Curved Spline Roads (`THREE.CatmullRomCurve3`):** Smooth ribbon geometry in soft warm charcoal-grey asphalt (`#4a4e54`) with continuous matching concrete curb ribbons (`#ebe5db`) following the true bends of `reference/1000129017.jpg`.
- **Campus Lawn:** Soft stylized meadow green (`#6a994e`) with subtle tonal variation.
- **Trees:** Instanced multi-puff stylized canopy trees in 3 natural tropical green shades (`#3d6e35`, `#4e8240`, `#2f5a2b`) framing the South gate avenue and perimeter.

## Pattern 9: Continuous Perimeter Compound Wall & Brick Sidewalk (`1000129014.mp4` `00:52`)
- **Dwarf Wall & Pillars:** Low grey concrete dwarf wall (`h = 0.65m`, `#848990`) punctuated every `~4.5m` by square grey stone pillars (`h = 1.65m`).
- **Wrought-Iron Railings:** Sleek black vertical-picket wrought-iron railing panels (`h = 0.90m`, `#23262b`) spanning between pillars atop the dwarf wall.
- **Continuity & Collisions:** Extends seamlessly from BOTH the left guard cabin (curving toward the SW Gazebo corner) and the right stacked-stone nameplate wall (curving around APJ Space along the outer road) with matching BVH colliders so players must enter through the Main Gate.
- **Sidewalk:** Warm muted terracotta-brick sidewalk strip (`#b87d68`) running cleanly outside the compound fence along the South approach road.

## Pattern 10: `peopleofcity`-Grade Lookdev & Lighting (`src/core/scene/Lookdev.tsx`)
- **Zero-Download Baked IBL:** `<Environment resolution={256} frames={1}>` with `<Lightformer>` panels (warm sunlit ceiling key, coastal sky dome ring, warm sandstone ground bounce).
- **2-Light + Texel-Snapped Shadows:** 1 `HemisphereLight` + 1 player-following `DirectionalLight` snapped to shadow-texel increments (`±34m` frustum, `2048` desktop / `1024` mobile / off in Low-Spec, `shadow-bias=-0.0004`, `shadow-normalBias=0.03`).
- **Horizon & Ground Continuity:** `600m`-radius circular ground plane with procedural grass-noise texture + `THREE.FogExp2` synced to `palette.skyHorizon` (`SkyDome` scaled to `720m`, `camera.far=900`).
- **Tiered Post-Processing:** Desktop (`!lowSpec && !isMobile`) mounts `<EffectComposer multisampling={0}>` with `<N8AO halfRes>`, `<Bloom mipmapBlur luminanceThreshold={1.08} intensity={0.32} />`, `<Vignette />`, and `<ToneMapping mode={ToneMappingMode.ACES_FILMIC} />`. Auto-disabled on mobile and Low-Spec.

## Pattern 11: Procedural PBR Textures, Stylized Trees & Street Life (`src/core/world/textures.ts`, `kit.tsx`)
- **Cached `512×512` `CanvasTexture`s:** Grass noise, sun-bleached asphalt, sandstone pavers (+ bump), terracotta running-bond pavers (+ bump), solar silicon cell grid, and backdrop Hostel/SMVMCH window grids (`SRGBColorSpace` for color, linear for bump, `anisotropy=4`).
- **Architectural Relief:** 3D concrete sunshade ledges (*chajjas*) above every floor + flush rounded stairwell tower (`LEFT_STAIRWELL_CORNER`) + square mitered SW wings.
- **Stylized Painterly Trees:** 4-blob `IcosahedronGeometry(r, 2)` canopies with deterministic displacement, 45% upward-biased vertex normals, and `onBeforeCompile` vertex wind sway (`uTime`) in 2 `InstancedMesh`es.
- **Street Props:** 10 concrete-and-teak benches, MVIT Notice Board, layered shrubs, and 1 stylized yellow MVIT college bus along the SW road.

## Pattern 12: `peopleofcity`-Style Student Avatars (`src/core/characters/AvatarKit.tsx`)
- **Articulated Proportions:** Rounded head, neck/collar, 4 hair cap variants (`crop`, `part`, `bun`, `wavy`), torso + optional backpack, swinging arms & trouser/sneaker legs, grounded contact shadow.
- **Instanced NPCs:** All 12 NPCs share `AvatarKit` geometries in 5 `InstancedMesh`es with sinusoidal walk/idle motion and compact `Name · Dept · "quote"` floating nameplates.

## Pattern 13: Diorama Roof Terraces, Slim Solar Strips, Parking & Unified Splines (`kit.tsx`, `layout.ts`, `textures.ts`)
- **Recessed Terracotta Roofs & Parapets:** Continuous recessed clay-tile roof terraces (`y = 11.76m`) framed by ivory outer perimeter parapets (`0.42m` thick, internal seams open), dual outer stairwell turrets (`LEFT_STAIRWELL_LOCAL` & `RIGHT_STAIRWELL_LOCAL`), Central Core penthouse + roof-access stair strip, and 3 rooftop utility boxes.
- **Slim Tilted Solar Strips:** `1` `InstancedMesh` of ~115 slim photovoltaic strips (`0.95m` depth, `1.42m` pitch, `0.16 rad` tilt) with `16×6` cell sub-grid & `6px` aluminum frame.
- **Tiered Ribbed Rotunda Dome:** *Superseded by Video-Verified Ground Truth:* **Rotunda = Flat Roof + Open Steel Halo (NO Dome)** — recessed glazed top penthouse drum (`r = 3.05m, h = 1.6m`), flat crimson roof slab (`r = 3.45m, top = 14.8m`), and overhanging open steel halo ring (`r = 4.35m`) on 8 radial struts.
- **Gate Right Monolith & Fence Split:** **Gate Right Monolith = Open Circular Hole** (`THREE.Shape` + `THREE.Path` circular aperture, `depth = 0.85m`, zero plug bar); widened `6.6 × 2.0m` stacked-stone sign wall (`1024×320`, `96px` margins); hard fence exclusion gap across `x = -6.5..+10.1` with left fence routed cleanly outside the SW Gazebo arches.
- **MVIT Auditorium:** **Open Hooded Barrel Roof + Recessed Cream/Olive Hall + Collinear Box-Trusses** — `30m`-long open-ended corrugated off-white shell (`(-7.85, 4.65) -> (0, 11.25) -> (+7.85, 4.65)` with `#2e333b` dark underside soffit and NO solid end-plug wall), 11 royal-blue ribs (`#244d9c`) with white clamp bands, overhanging `1.6m` past a `26.8 × 11.2 × 5.8m` cream/olive inner hall (`#e6e2d5` + 11 `#7a9b40` pilasters + clerestory/mullioned windows), 22 collinear parallel-chord steel box-truss legs (`z = ±7.85, y = 4.65 -> z = ±9.65, y = 0`), terracotta-brick verge, and rectangular trimmed box hedges.
- **Courtyard, Palms & Windows:** **1024×1024 Radial Interlocking Brick Courtyard + 4-Arc Hedge Ring + Mullioned Glass** — 18 concentric staggered sandstone/terracotta brick rings (`#d49b6e`–`#be7e54`) with `#dcd8cf` coping ring, **4 continuous curved manicured box-hedge arc blocks** (`innerR = 4.35m, outerR = 5.18m, h = 0.78m`) with N/S/E/W `1.4m` openings, reflective `256×128` mullioned glass (`getWindowMullionTexture()`) across Main Block + Rotunda + Auditorium-facing rear pilasters/*chajjas*, `getGateConcreteTexture()` panel seams + guard cabin windows on Main Gate, and always-on soft directional shadows (`mvit_lowspec_v2`).
