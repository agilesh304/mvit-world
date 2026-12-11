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
Measured from `reference/1000129016.jpg` (perspective-rectified, 1.6m eye height, so roughly +-10%) and checked against `reference/frames/1000129008_0012.png`. All values live in the `AUD` constant in `kit.tsx`; `z` is distance from the hall centerline.
- **Key silhouette:** trusses stand close to the hall wall and lean **outward `24.5°` as they rise**. The round shoulder overhangs the hedges by `2.6m` and is the widest point. NEVER splay the legs outward at the ground, and never model a tent or a plain barrel.
- **Placement:** `AUDITORIUM_SPEC.position` `(14, 0, -55)`, `30m` long, across the back service road.
- **Roof outline:** straight leg line `(z 5.95, y 1.0)` to `(8.38, 6.33)`, true circular shoulder `R 1.85` centred `(6.70, 7.10)` (outermost `z 8.55`), then an almost flat crown at `8.95m`, `9.1m` in the middle.
- **Fins:** 9 solid slate-teal blades (`#2b4a5e`), `0.40m` thick, `0.75m` deep, `3.7m` apart, ending at `y 4.4`, with a pale bracket where leg meets shoulder. Real spacing measures `~4.2-4.6m`; it is tightened to fit the 30m footprint.
- **Bays:** corrugated off-white sheets recessed `0.58m` behind the fin edge, ribs every `~0.2m`, weathered yellow-green over the shoulder, lower edge `y 4.65` (longer skirt on the road-side `+X` end bay). Dark soffit recessed `0.67m`.
- **Trusses:** four-chord zig-zag lattice on `1.0m` olive pedestals; one continuous horizontal tie-beam per side at `y 4.24`, just below the fins.
- **Hall:** walls at `z +-5.0`, `6.05m` high, cream with olive columns on every truss line, white dado, low dark windows (`0.9-2.4m`), ledge at `2.6m`, vent band at `3.05m`. Dark infill above the walls closes the gap to the roof (not visible in the photos).
- **Landscaping:** one hedge per bay, `2.6 x 1.25 x 0.85m`, outer face `z 9.1`, then a packed-earth verge to the road curb at `z 10.5`.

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
- **MVIT Auditorium:** superseded, see Pattern 5 (photo-measured rebuild).
- **Courtyard, Palms & Windows:** **1024×1024 Radial Interlocking Brick Courtyard + 4-Arc Hedge Ring + Mullioned Glass** — 18 concentric staggered sandstone/terracotta brick rings (`#d49b6e`–`#be7e54`) with `#dcd8cf` coping ring, **4 continuous curved manicured box-hedge arc blocks** (`innerR = 4.35m, outerR = 5.18m, h = 0.78m`) with N/S/E/W `1.4m` openings, reflective `256×128` mullioned glass (`getWindowMullionTexture()`) across Main Block + Rotunda + Auditorium-facing rear pilasters/*chajjas*, `getGateConcreteTexture()` panel seams + guard cabin windows on Main Gate, and always-on soft directional shadows (`mvit_lowspec_v2`).
