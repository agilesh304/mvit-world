"""
The playable hero's atlas and body shape, from the turnaround picture (front, right side, back):

    python scripts/hero-atlas.py [path/to/hero_turnaround.png]

Writes `public/textures/hero-atlas.webp` (1024 x 1024, one texture) and `src/core/characters/heroShape.ts` (the silhouette rings the rig
lofts, the joints, and where each view sits in the atlas). Needs Pillow, numpy and opencv-python. Nothing here runs in the game.

How it works:
- each figure is cut from the grey backdrop by its difference from the row's own backdrop colour (the backdrop has a gradient), holes filled
- every view is packed at half size, and the head (front and side) again at full size; the side torso is packed once more with the arm
  painted out (the near arm hides it in the side view), and the front torso with the ID lanyard painted out (`?id=0`)
- background texels take the colour of the nearest body texel (no white halo under mipmaps or at a UV edge), and so do the gaps between regions
- the silhouette is read row by row: the front gives each part's width, the side its depth, which is what the rig lofts
"""
import sys
import os
import json
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tmp_hero', 'hero_turnaround.png')
OUT_TEX = os.path.join(ROOT, 'public', 'textures', 'hero-atlas.webp')
OUT_TS = os.path.join(ROOT, 'src', 'core', 'characters', 'heroShape.ts')
DEBUG = os.environ.get('HERO_DEBUG')

img = np.asarray(Image.open(SRC).convert('RGB')).astype(np.int32)
H, W, _ = img.shape

# ---- the figures, cut from the backdrop
backdrop = np.median(img[:, 5:60], axis=1)
diff = np.abs(img - backdrop[:, None, :]).sum(2)
mask = (diff > 60).astype(np.uint8)
mask[:, 2570:] = 0  # the corner mark
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
keep = np.zeros_like(mask)
for i in range(1, n):
    if stats[i, cv2.CC_STAT_AREA] > 3000:
        keep[lab == i] = 1
mask = keep
# fill holes (the gap under the lanyard, between the fingers)
inv = (1 - mask).astype(np.uint8)
n, lab = cv2.connectedComponents(inv, 4)
border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
area = np.bincount(lab.ravel())
for i in range(1, n):
    if i not in border and area[i] < 4000:  # not the gap between the legs (closed under the feet by the floor shadow)
        mask[lab == i] = 1

# the outermost pixels blend into the backdrop: colours are taken from inside them
core = cv2.erode(mask, np.ones((3, 3), np.uint8), iterations=2)

ys, xs = np.nonzero(mask)
TOP = int(ys.min())
# the soles: the floor shadow is soft, the soles are where the row is still solid across a shoe's width
SOLE = 1471
K = 1.48 / (SOLE - TOP)  # world units per pixel; the hero is AVATAR_HEIGHT tall

FRONT = (150, 1030)
SIDE = (1060, 1520)
BACK = (1690, 2570)


def runs(row, a, b, minlen=5):
    r = mask[row, a:b]
    out = []
    i = 0
    while i < len(r):
        if r[i]:
            j = i
            while j < len(r) and r[j]:
                j += 1
            if j - i >= minlen:
                out.append((a + i, a + j - 1))
            i = j
        else:
            i += 1
    return out


def mean_centre(view, rows):
    cs = []
    for y in rows:
        rr = runs(y, *view)
        if rr:
            cs.append((rr[0][0] + rr[-1][1]) / 2)
    return float(np.mean(cs))


# body centre lines: the hips (front, back), the legs (side)
FCX = mean_centre(FRONT, range(900, 1120, 10))
BCX = mean_centre(BACK, range(900, 1120, 10))
SCX = mean_centre(SIDE, range(900, 1120, 10))


def wy(py):
    return (SOLE - py) * K


def central(view, py, centre, clamp=None):
    """The run through the body's centre line, clamped to `clamp` pixels either side"""
    for a, b in runs(py, *view):
        if a <= centre <= b:
            if clamp:
                a, b = max(a, centre - clamp), min(b, centre + clamp)
            return a, b
    return None


def span(view, py):
    rr = runs(py, *view)
    return (rr[0][0], rr[-1][1]) if rr else None


def ring_v(py, fx, sz):
    """[y, cx, hw, cz, hd] in world units, A-pose, facing +Z"""
    (fa, fb), (sa, sb) = fx, sz
    return [round(wy(py), 4), round(((fa + fb) / 2 - FCX) * K, 4), round((fb - fa) / 2 * K, 4), round(((sa + sb) / 2 - SCX) * K, 4), round((sb - sa) / 2 * K, 4)]


# ---- head and neck: front width, side depth
head = []
for py in [TOP + 3, 90, 102, 118, 138, 160, 185, 210, 235, 255, 272, 288, 300]:
    f = span((FRONT[0] + 300, FRONT[1] - 300), py)
    s = span(SIDE, py)
    head.append(ring_v(py, f, s))

# ---- torso: collar to crotch. Above the armpits the front run takes the arms in: clamp it to the shoulders
SHOULDER_HALF = 150
torso = []
for py in [296, 306, 318, 334, 352, 375, 405, 440, 480, 530, 590, 650, 710, 770, 820, 850, 872, 890]:
    f = central(FRONT, py, int(FCX), SHOULDER_HALF)
    s = span(SIDE, py)
    if py >= 885:  # the crotch: the legs part in front, keep the hips' width
        f = central(FRONT, 870, int(FCX), SHOULDER_HALF)
    torso.append(ring_v(py, f, s))

# ---- legs: each run of its own in front, both legs as one in the side view
leg_rows = [875, 905, 960, 1040, 1110, 1150, 1200, 1280, 1360, 1392, 1410, 1428, 1450, SOLE]
legs = {-1: [], 1: []}
for py in leg_rows:
    src = min(py, 1432)  # under that the floor shadow joins the shoes
    rr = runs(src, *FRONT)
    rr = [r for r in rr if r[1] > FCX - 260 and r[0] < FCX + 260]
    if py < 885:
        rr = runs(885, *FRONT)
        rr = [r for r in rr if r[1] > FCX - 260 and r[0] < FCX + 260]
    left = [r for r in rr if (r[0] + r[1]) / 2 < FCX][0]
    right = [r for r in rr if (r[0] + r[1]) / 2 > FCX][-1]
    s = span(SIDE, src)
    if py >= 1440:  # the soles: rounded in, a hair narrower than the shoe's widest
        lift = (py - 1432) / (SOLE - 1432)
        shrink = 0.04 * lift
        left = (left[0] + (left[1] - left[0]) * shrink, left[1] - (left[1] - left[0]) * shrink)
        right = (right[0] + (right[1] - right[0]) * shrink, right[1] - (right[1] - right[0]) * shrink)
        s = (s[0] + 6 * lift, s[1] - 10 * lift)
    legs[-1].append(ring_v(py, left, s))
    legs[1].append(ring_v(py, right, s))

# ---- arms: the run's centre per row from the armpit down gives the axis; the width across it, the thickness
arms = {}
for side in (-1, 1):
    pts = []
    for py in range(505, 900, 6):
        rr = runs(py, *FRONT)
        rr = [r for r in rr if (r[1] < FCX - 150 if side < 0 else r[0] > FCX + 150)]
        if not rr:
            continue
        a, b = (rr[0][0], rr[-1][1])
        pts.append((py, (a + b) / 2, b - a))
    pts = np.array(pts)
    end = pts[-1, 0]
    # the axis: a line through the upper arm and forearm (to the wrist), fitted x = m*y + c
    upper = pts[pts[:, 0] < 720]
    m, c = np.polyfit(upper[:, 0], upper[:, 1], 1)
    ang = float(np.arctan(m))  # x per y in the picture: the arm's angle from the vertical
    cosA = float(np.cos(ang))
    # the shoulder joint: inside the deltoid's outer edge (the line through the forearm passes inside it: the arm bends a little)
    sh_py = 372.0
    sh = (FCX + side * 152, sh_py)
    x505 = m * 505 + c
    rings = []
    # along the axis, measured as the picture's row; t is the distance from the shoulder joint
    rows = [sh_py - 18, sh_py, 410, 450, 495, 545, 600, 650, 695, 722, 745, 780, 815, end - 8, end]
    width_at = lambda py: float(np.interp(py, pts[:, 0], pts[:, 2]))
    for py in rows:
        cx = m * py + c
        if py < 505:
            cx = sh[0] + (x505 - sh[0]) * (py - sh_py) / (505 - sh_py)  # in the shoulder: from the deltoid's cap to the upper arm's measured width
            w0 = width_at(505) * cosA
            k = (py - (sh_py - 18)) / (505 - (sh_py - 18))
            w = w0 * (0.55 + 0.45 * min(1, k * 1.6))
        else:
            w = width_at(py) * cosA
            # below the wrist the run's centre leaves the axis: follow the hand
            cx = float(np.interp(py, pts[:, 0], pts[:, 1])) if py > 722 else cx
        hand = py > 728
        # the depth: round in the arm, flat in the hand, a fingertip's point at the end
        hd = w / 2 * (0.42 if hand else 0.9)
        if py >= end - 1:
            w *= 0.4
            hd *= 0.6
        rings.append([round(wy(py), 4), round((cx - FCX) * K, 4), round(w / 2 * K, 4), 0.0, round(hd * K, 4)])
    # the arm's depth in the side view runs from the shoulder (the torso's centre) to the hand (in front of the hips)
    sh_z = ring_v(372, (0, 1), span(SIDE, 372))[3] - 0.012
    hand_z = (1430 - SCX) * K
    for r in rings:
        k = min(1, max(0, (wy(sh_py) - r[0]) / (wy(sh_py) - wy(end))))
        r[3] = round(sh_z + (hand_z - sh_z) * k * k, 4)
    arms[side] = {'angle': round(ang, 4), 'shoulder': [round((sh[0] - FCX) * K, 4), round(wy(sh[1]), 4)], 'rings': rings, 'wristY': round(wy(722), 4)}

# ---- the atlas
A = 1024
atlas = np.zeros((A, A, 3), np.float32)
valid = np.zeros((A, A), np.uint8)


def bleed(rgb, m):
    """Every texel off the body takes the nearest body texel's colour"""
    if m.all():
        return rgb
    _, labels = cv2.distanceTransformWithLabels((1 - m).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    idx = np.zeros(labels.max() + 1, np.int64)
    yy, xx = np.nonzero(m)
    idx[labels[yy, xx]] = yy * m.shape[1] + xx
    flat = rgb.reshape(-1, 3)
    return flat[idx[labels]].reshape(rgb.shape)


regions = {}


def place(name, x0, y0, x1, y1, scale, ox, oy, rgb=None, m=None):
    rgb = img[y0:y1, x0:x1].astype(np.float32) if rgb is None else rgb
    m = core[y0:y1, x0:x1] if m is None else m
    rgb = bleed(rgb, m)
    w, h = round((x1 - x0) * scale), round((y1 - y0) * scale)
    small = cv2.resize(rgb, (w, h), interpolation=cv2.INTER_AREA)
    assert ox + w <= A and oy + h <= A, name
    atlas[oy:oy + h, ox:ox + w] = small
    valid[oy:oy + h, ox:ox + w] = 1
    # the source rectangle (picture pixels) and where it lands (atlas pixels, y down)
    regions[name] = {'x0': x0, 'y0': y0, 'x1': x1, 'y1': y1, 's': scale, 'ox': ox, 'oy': oy}


S = 0.5
place('front', 170, 75, 1010, 1475, S, 0, 0)
place('side', 1232, 75, 1496, 1475, S, 428, 0)
place('back', 1705, 75, 2545, 1475, S, 568, 0)
place('face', 500, 75, 680, 312, 1.0, 0, 708)
place('sideHead', 1262, 88, 1478, 312, 1.0, 188, 708)

# the side torso without the near arm: skin (and the band on the wrist) taken out, the shirt round it grown over the hole
sx0, sy0, sx1, sy1 = 1232, 285, 1496, 885
crop = img[sy0:sy1, sx0:sx1].astype(np.float32)
r, g, b = [crop[..., i] for i in range(3)]
skin = (r > g + 8) & (r > b + 22) & (r < 235)
skin[: 470 - sy0] = False
dark = (r + g + b) < 150
arm = cv2.dilate(skin.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
arm |= dark & cv2.dilate(skin.astype(np.uint8), np.ones((25, 25), np.uint8)).astype(bool)
arm = cv2.dilate(arm.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)
keep_m = core[sy0:sy1, sx0:sx1].astype(bool) & ~arm
grown = bleed(crop, keep_m.astype(np.uint8))
soft = cv2.GaussianBlur(grown, (0, 0), 5)
hole = cv2.GaussianBlur(arm.astype(np.float32), (0, 0), 3)[..., None]
fill = grown * (1 - hole) + soft * hole
place('sideTorso', sx0, sy0, sx1, sy1, S, 410, 708, fill, np.ones_like(keep_m, np.uint8))
if DEBUG:
    Image.fromarray((arm * 255).astype(np.uint8)).save(os.path.join(DEBUG, 'hero-sidearm.png'))

# the front torso without the ID: the green cord, its clip and the card painted out
fx0, fy0, fx1, fy1 = 430, 285, 760, 885
crop = img[fy0:fy1, fx0:fx1].astype(np.uint8)
r, g, b = [crop[..., i].astype(np.int32) for i in range(3)]
green = (g > r + 22) & (g > b + 8)
green[: 320 - fy0] = False  # the collar
gy, gx = np.nonzero(green)
# the card has green bands of its own: its bottom is the lowest green, and it hangs about 75 px tall under the clip
bottom, cx = int(gy.max()), int(np.median(gx[gy > gy.max() - 40]))
shirt_key = np.minimum(g, b) - r
card = np.zeros_like(green)
t0, x0c = max(0, bottom - 120), max(0, cx - 44)
card[t0: bottom + 12, x0c: cx + 44] = shirt_key[t0: bottom + 12, x0c: cx + 44] < 30
idm = cv2.dilate((green | card).astype(np.uint8), np.ones((7, 7), np.uint8))
fill = cv2.inpaint(crop, idm, 9, cv2.INPAINT_TELEA)
place('frontNoId', fx0, fy0, fx1, fy1, S, 550, 708, fill.astype(np.float32), core[fy0:fy1, fx0:fx1])

# the gaps between regions take the nearest region's colour too
atlas = bleed(atlas, valid)
Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8)).save(OUT_TEX, 'WEBP', quality=84, method=6)
if DEBUG:
    Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8)).save(os.path.join(DEBUG, 'hero-atlas.png'))
    Image.fromarray(mask * 255).save(os.path.join(DEBUG, 'hero-mask.png'))

shape = {
    'K': round(K, 7), 'sole': SOLE, 'fcx': round(FCX, 2), 'bcx': round(BCX, 2), 'scx': round(SCX, 2), 'atlas': A,
    'head': head, 'torso': torso, 'legs': {'right': legs[-1], 'left': legs[1]},
    'arms': {'right': arms[-1], 'left': arms[1]},
    'regions': regions,
}
ts = f"""/**
 * Generated by `python scripts/hero-atlas.py` from the hero turnaround: do not edit by hand.
 * Rings are [y, cx, hw, cz, hd] in world units (soles at 0, facing +Z, A-pose as in the picture): the front gives the width, the side the depth.
 * `regions` place each view of the picture in `public/textures/hero-atlas.webp` (source pixels x0..x1, y0..y1, scale s, atlas origin ox, oy).
 * In the picture's own words "right" is the hero's right: the -X side here.
 */
export const HERO_SHAPE = {json.dumps(shape, separators=(',', ':'))} as const;
"""
with open(OUT_TS, 'w', newline='\n') as f:
    f.write(ts)
print('atlas', OUT_TEX, os.path.getsize(OUT_TEX), 'bytes; shape', OUT_TS, os.path.getsize(OUT_TS), 'bytes')
print('centres', FCX, BCX, SCX, 'K', K, 'arm angles', arms[-1]['angle'], arms[1]['angle'])
