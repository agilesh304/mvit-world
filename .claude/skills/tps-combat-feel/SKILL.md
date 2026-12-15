---
name: tps-combat-feel
description: Enforce true third-person shooter (PUBG / Free Fire / PointerLock TPS) camera, camera-locked strafing, crosshair parallax convergence, laptop mouse-aim, and mobile dual-zone touch controls in MVIT Ground League.
---

# Third-Person Shooter (TPS) Controls & Camera Standard (Laptop + Mobile)

Whenever building or modifying Ground League combat, cameras, aiming, weapons, or match HUDs, enforce every rule below:

## 1. Camera-Locked Strafe Movement (Never Use Exploration Follow Cam in Combat)
- In Ground League `Shoulder` (3rd-person) and `Eyes` (1st-person) views, **camera aim yaw controls the player's facing direction** at all times.
- `W` / stick-up = forward along camera aim; `S` / stick-down = backpedal while still facing the crosshair; `A`/`D` / stick-left/right = **lateral strafe** while facing the crosshair. The player character must NEVER turn their back or side to the crosshair while moving.
- Remove `Front` and `Drone` camera modes during active matches—only allow `Shoulder` (default over-the-right-shoulder TPS view) and `Eyes`.

## 2. Parallax-Corrected Crosshair Aiming
- Always compute `aimTarget` via a raycast from the **camera position through center screen `(0, 0)`** (ignoring self and friendly triggers, capped at max weapon range).
- Spawn and orient projectiles from the player's hand/muzzle toward `aimTarget` so shots land accurately on whatever sits under the center crosshair at both close and long range.

## 3. Proper Laptop / Desktop TPS Controls
- Use HTML5 `canvas.requestPointerLock()` when clicking inside the match viewport (with a clean `"Click to aim · Esc for cursor"` prompt when unlocked, plus drag-to-look fallback if pointer lock is blocked in headless/restricted browsers).
- Standard TPS bindings:
  - **Mouse Move:** Smooth yaw/pitch aim (clamped pitch so camera never flips).
  - **Left-Click (Hold/Tap):** Fire active gear (`Paper Shot`, `Squeeze Bottle`, `Double Balloon`).
  - **Right-Click (Hold):** Over-the-shoulder precision zoom (narrower FOV + tighter aim).
  - **`1` / `2` / `3` or Mouse Wheel:** Switch gear slots (`Paper Shot` / `Squeeze Bottle` / `Balloon`).
  - **`E` or `Q`:** Deploy `Pop-Up Exam Desk` cover.
  - **`C`:** Toggle Crouch/Duck; **`Space`:** Jump; **`F`:** `High-Five` / `Give Proxy` revive.

## 4. Mobile Free Fire / PUBG Touch Ergonomics
- **Left 45% Floating Joystick:** Touching anywhere on the left side spawns the virtual thumbstick at the touch point (outer ring = sprint, inner = walk/strafe).
- **Right 55% Look + Aim-While-Firing:** Dragging on the right side orbits aim; **pressing and dragging on the primary `Splash` button itself also rotates aim continuously while firing**.
- **Smart Aim Assist:** Apply subtle reticle magnetism / cone-assist toward the nearest enemy in line-of-sight on touch devices so mobile duels feel responsive, not frustrating.
- **Uncluttered Layout:** Keep at least 75% of the screen clear. Place weapon slots as a compact bottom-center bar (PUBG/Free Fire style) and right-thumb actions in a clean arc (`Splash` large primary button, `Zoom/Aim`, `Desk`, compact `Duck` & `Jump`), with a dismissible `"Rotate phone for best arena view"` hint in portrait.

## 5. Zero Black-Box Clipping & Combat Readability
- Clamp camera distance with a sphere/ray check against arena geometry (speakers, DJ stage, buses, walls) in both `Shoulder` and `Eyes` so crouching or hugging cover NEVER clips inside a dark mesh.
- Keep `Eyes` viewmodels small (<12% screen area, tucked bottom-right).
- Provide instant combat feedback: crosshair hitmarker flash + pop SFX, directional red/orange splash indicator when hit from off-screen, and clean overhead Cleanliness bars on opponents.