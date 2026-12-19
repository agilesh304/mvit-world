"""
The playable hero's atlas and body shape, from the turnaround picture (front, right side, back):

    python scripts/hero-atlas.py [path/to/hero_turnaround.png]

Writes `public/textures/hero-atlas.webp` (1024 x 1024, one texture) and `src/core/characters/heroShape.ts` (the silhouette rings the rig
lofts, the joints, and where each part's strip sits in the atlas). Needs Pillow, numpy and opencv-python. Nothing here runs in the game.
A copy of the picture is kept outside the repo in `%USERPROFILE%/mvit-hero-backup/tmp_hero/`.

How it works:
- each figure is cut from the grey backdrop by its difference from the row's own backdrop colour (the backdrop has a gradient), holes filled
- the silhouette is read row by row: the front gives each part's width, the side its depth, which is what the rig lofts
- every part (head, torso, each arm, each leg) gets one cylindrical strip, seam on the back's midline: each texel is the point of the lofted
  body it lands on, coloured from the front, side (mirrored for the left) and back views, feather-blended by how squarely each sees it.
  The views share the picture's own scale and soles, so eyes, chin and hairline meet at the same heights. Arms take front and back only
- the side torso is baked with the near arm painted out, the front torso once more with the ID painted out (`?id=0`); the neck under the
  jaw, and the throat in the collar's V, painted one skin (the side view's own neck), so the chin's shadow and the nape's hair never ring it
- the head is measured down to the jaw's angle; under it the chin slopes back to the throat and a near-round neck drops inside the collar.
  The torso's top ring hugs the neck (no ledge round it) and the shoulders slope out from there
- a stylize pass (edge-aware smoothing, eased contrast and saturation, softly stepped tones, matte highlights) so it sits beside the NPCs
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


# ---- head: front width, side depth, down to the jaw's angle (under it the front view holds the collar's points and the side view the
# collar's back, so neither measures the head any more)
JAW_ROW = 272
head = []
for py in [TOP + 3, 90, 102, 118, 138, 160, 185, 210, 235, 255, JAW_ROW]:
    f = span((FRONT[0] + 300, FRONT[1] - 300), py)
    s = span(SIDE, py)
    head.append(ring_v(py, f, s))


def side_edges(py):
    """The side view's back and front edge at a row, world z"""
    a, b = span(SIDE, py)
    return (a - SCX) * K, (b - SCX) * K


def ring_z(py, hw, back, front):
    return [round(wy(py), 4), 0.0, round(hw, 4), round((front + back) / 2, 4), round((front - back) / 2, 4)]


# ---- the chin and the neck. The nape is the side view's back edge at the jaw's row (the hair ends there); the throat its front edge under
# the chin. The chin rounds back to the throat on a slope (no flat shelf under it), then the neck is a near-round tube, a touch wider at its
# base, that drops inside the collar. It used to be measured from rows that held the collar too: a jaw-sized block standing on a ledge,
# shaded dark under the chin
NAPE = side_edges(JAW_ROW)[0]
CHIN = side_edges(288)[1]
THROAT = side_edges(306)[1]
JAW_HW = head[-1][2]
NECK_HW = 0.045
for py, hw, front in [(289, NECK_HW + 0.004, CHIN - 0.004), (296, NECK_HW + 0.001, CHIN - 0.024),
                      (302, NECK_HW, THROAT + 0.007)]:
    head.append(ring_z(py, hw, NAPE, front))
NECK_RING = len(head)  # from here down the head's rings are neck: the rig gives them radial normals
NECK_BASE = [(311, 0.001, THROAT - 0.001), (328, 0.003, THROAT - 0.008)]  # rings cost triangles (the hero's budget): two will do
for py, grow, front in NECK_BASE:
    head.append(ring_z(py, NECK_HW + grow, NAPE - grow, front))

# ---- torso: collar to crotch. Its top ring hugs the neck at the sides and back (the collar's edge, no ledge round it) and sits inside the
# chin in front, where the throat comes out over it; the shoulders slope out from there as the picture's do. Above the armpits the front run
# takes the arms in: clamp it to the shoulders
SHOULDER_HALF = 150
COLLAR_GAP = 0.004
# The front stays inside the throat down to the collar's V (row 320 or so), so the throat shows in it as the picture's does
torso = [
    ring_z(296, NECK_HW + COLLAR_GAP, NAPE - COLLAR_GAP, THROAT - 0.016),
    ring_z(304, NECK_HW + 0.015, NAPE - 0.010, THROAT - 0.012),
    ring_z(310, NECK_HW + 0.027, NAPE - 0.016, THROAT - 0.008),
]
_r = ring_v(318, central(FRONT, 318, int(FCX), SHOULDER_HALF), span(SIDE, 318))
_back = _r[3] - _r[4]
torso.append(ring_z(318, _r[2], _back, min(_r[3] + _r[4], THROAT - 0.005)))
COLLAR_RINGS = len(torso)  # the collar's own rings: the rig turns their front (the throat in the V) as the neck faces
for py in [334, 352, 375, 405, 440, 480, 530, 590, 650, 710, 770, 820, 850, 872, 890]:
    f = central(FRONT, py, int(FCX), SHOULDER_HALF)
    s = span(SIDE, py)
    if py >= 885:  # the crotch: the legs part in front, keep the hips' width
        f = central(FRONT, 870, int(FCX), SHOULDER_HALF)
    torso.append(ring_v(py, f, s))


# ---- the neck's base stays inside the torso, a few millimetres in, whichever way the head turns (its open end hidden in the shirt)
def _torso_at(y):
    ys = [r[0] for r in torso][::-1]
    return [float(np.interp(y, ys, [r[i] for r in torso][::-1])) for i in range(5)]


for r in head[NECK_RING:]:
    t = _torso_at(r[0])
    if r[0] < torso[0][0]:
        inset = 0.006
        back, front = r[3] - r[4], r[3] + r[4]
        back = max(back, t[3] - t[4] + inset)
        if r[0] < wy(322):  # in front, under the collar's V (above it the throat stands out of it)
            front = min(front, t[3] + t[4] - inset)
        r[2] = round(min(r[2], t[2] - inset), 4)
        r[3], r[4] = round((front + back) / 2, 4), round((front - back) / 2, 4)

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


# ---- the sources: every view of the picture, off-body pixels grown over from the nearest body pixel (no backdrop halo anywhere)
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


src = bleed(img.astype(np.float32), core)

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
src_side_torso = src.copy()
src_side_torso[sy0:sy1, sx0:sx1] = grown * (1 - hole) + soft * hole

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
src_front_noid = src.copy()
src_front_noid[fy0:fy1, fx0:fx1] = cv2.inpaint(np.clip(src[fy0:fy1, fx0:fx1], 0, 255).astype(np.uint8), idm, 9, cv2.INPAINT_TELEA).astype(np.float32)

# the shirt's own colour: the back view's collar and shoulders
_sb = img[300:340, int(BCX) - 60:int(BCX) + 60].reshape(-1, 3).astype(np.float32)
SHIRT = np.median(_sb[_sb[:, 2] > _sb[:, 0] + 15], axis=0)

# ---- the parts, as the rig lofts them (heroRig.ts `loft`): rings, segments, superellipse exponent, caps
PARTS = {
    'head': {'rings': head, 'seg': 10, 'exp': 2.1, 'caps': [True, False], 'axis': 'y'},
    'torso': {'rings': torso, 'seg': 12, 'exp': 2.6, 'caps': [True, True], 'axis': 'y'},
    'armR': {'rings': arms[-1]['rings'], 'seg': 7, 'exp': 2.1, 'caps': [True, True], 'axis': 'arm'},
    'armL': {'rings': arms[1]['rings'], 'seg': 7, 'exp': 2.1, 'caps': [True, True], 'axis': 'arm'},
    'legR': {'rings': legs[-1], 'seg': 8, 'exp': 2.3, 'caps': [True, True], 'axis': 'y'},
    'legL': {'rings': legs[1], 'seg': 8, 'exp': 2.3, 'caps': [True, True], 'axis': 'y'},
}
# texels per world unit: the face gets the most
DENSITY = {'head': 820, 'torso': 470, 'armR': 470, 'armL': 470, 'legR': 400, 'legL': 400}


def frames(part):
    """Each ring's centre and its two axes (u across, v depth), as heroRig.ts builds them"""
    rings = PARTS[part]['rings']
    out = []
    for i, r in enumerate(rings):
        c = np.array([r[1], r[0], r[3]], np.float64)
        if PARTS[part]['axis'] == 'arm':
            nxt, prv = rings[min(len(rings) - 1, i + 1)], rings[max(0, i - 1)]
            along = np.array([nxt[1] - prv[1], nxt[0] - prv[0], 0.0])
            along /= np.linalg.norm(along)
            u = np.array([-along[1], along[0], 0.0])
        else:
            u = np.array([1.0, 0.0, 0.0])
        out.append((c, u, np.array([0.0, 0.0, 1.0]), r[2], r[4]))
    return out


def ring_points(part, i, s):
    """Points of ring i at strip columns s (0..1 round, from the back's midline)"""
    c, u, v, hw, hd = frames(part)[i]
    e = 2 / PARTS[part]['exp']
    a = -np.pi / 2 + 2 * np.pi * s
    se = lambda t: np.sign(t) * np.abs(t) ** e
    return c[None] + u[None] * (hw * se(np.cos(a)))[:, None] + v[None] * (hd * se(np.sin(a)))[:, None]


def layout(part):
    """Where each ring sits down the strip (0..1), the caps included; and the strip's length and girth in world units"""
    fr = frames(part)
    caps = PARTS[part]['caps']
    cap = lambda f: 0.7 * (f[3] + f[4]) / 2
    d = [0.0]
    for a, b in zip(fr, fr[1:]):
        d.append(d[-1] + float(np.linalg.norm(b[0] - a[0])))
    start = cap(fr[0]) if caps[0] else 0.0
    end = cap(fr[-1]) if caps[1] else 0.0
    length = start + d[-1] + end
    t = [(start + x) / length for x in d]
    girth = max(np.sum(np.linalg.norm(np.diff(ring_points(part, i, np.linspace(0, 1, 65)), axis=0), axis=1)) for i in range(len(fr)))
    return t, start / length, end / length, length, girth


def sample(image, px, py):
    return cv2.remap(image, px.astype(np.float32), py.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def bake(part, w, h, front_src=None):
    """The strip: each texel's point on the body, its normal, and the views blended by how squarely each one sees it"""
    t_rings, c0, c1, _, _ = layout(part)
    fr = frames(part)
    n = len(fr)
    s = (np.arange(w) + 0.5) / w
    P = np.zeros((h, w, 3))
    for row in range(h):
        t = (row + 0.5) / h
        if PARTS[part]['caps'][0] and t < c0:
            f = t / c0
            P[row] = fr[0][0][None] * (1 - f) + ring_points(part, 0, s) * f
        elif PARTS[part]['caps'][1] and t > 1 - c1:
            f = (1 - t) / c1
            P[row] = fr[-1][0][None] * (1 - f) + ring_points(part, n - 1, s) * f
        else:
            k = int(np.clip(np.searchsorted(t_rings, t) - 1, 0, n - 2))
            f = np.clip((t - t_rings[k]) / (t_rings[k + 1] - t_rings[k]), 0, 1)
            P[row] = ring_points(part, k, s) * (1 - f) + ring_points(part, k + 1, s) * f
    # normals from the grid, turned outward (away from the part's own centre line at that height)
    du = np.roll(P, -1, axis=1) - np.roll(P, 1, axis=1)
    dv = np.gradient(P, axis=0)
    N = np.cross(du, dv)
    centre = np.array([np.mean([f[0] for f in fr], axis=0)])
    axis_pt = np.zeros_like(P)
    for row in range(h):
        axis_pt[row] = P[row].mean(axis=0)
    flip = np.sum(N * (P - axis_pt), axis=2) < 0
    N[flip] *= -1
    nh = N[..., [0, 2]] / (np.linalg.norm(N[..., [0, 2]], axis=2, keepdims=True) + 1e-6)
    nx, nz = nh[..., 0], nh[..., 1]
    py = SOLE - P[..., 1] / K
    pf = (FCX + P[..., 0] / K, py)
    pb = (BCX - P[..., 0] / K, py)
    ps = (SCX + P[..., 2] / K, py)
    fsrc = front_src if front_src is not None else src
    ssrc = src_side_torso if part == 'torso' else src
    if part.startswith('arm'):
        # arms: front and back only (the side view's arm stands where the shirt is), blended across the outer and inner edge
        wf = np.clip((nz + 0.3) / 0.6, 0, 1)
        wf = wf * wf * (3 - 2 * wf)
        wb, ws = 1 - wf, np.zeros_like(wf)
    else:
        p = 3.0
        wf, wb, ws = np.maximum(nz, 0) ** p, np.maximum(-nz, 0) ** p, np.abs(nx) ** p
        if part == 'torso':
            # the collar round the neck: the side view has the neck's skin there (its collar stands behind), so front and back only
            # (the collar's points, the collar's back) above the shoulders' slope
            top = np.clip((P[..., 1] - wy(322)) / (wy(314) - wy(322)), 0, 1)
            fb = np.clip((nz + 0.3) / 0.6, 0, 1)
            fb = fb * fb * (3 - 2 * fb)
            wf, wb, ws = wf * (1 - top) + fb * top, wb * (1 - top) + (1 - fb) * top, ws * (1 - top)
    tot = wf + wb + ws + 1e-6
    out = (sample(fsrc, *pf) * wf[..., None] + sample(src, *pb) * wb[..., None] + sample(ssrc, *ps) * ws[..., None]) / tot[..., None]
    if part == 'torso' and c0 > 0:
        # the cap over the torso's top: only its rim shows round the neck, the collar's edge. Its normals point up, so no view sees it
        # squarely: the shirt's own colour
        out[: int(np.ceil(c0 * h)) + 1] = SHIRT[None, None]
    return out, P


# ---- strip sizes and packing (shelves, tallest first), one atlas
A = 1024
plan = {}
for part in PARTS:
    _, _, _, length, girth = layout(part)
    plan[part] = [girth, length]
plan['torsoNoId'] = [plan['torso'][0] * 0.5, plan['torso'][1]]  # the front half only: columns 0.25..0.75
dens = dict(DENSITY, torsoNoId=DENSITY['torso'])


def pack(scale):
    sizes = {k: (int(np.ceil(v[0] * dens[k] * scale)), int(np.ceil(v[1] * dens[k] * scale))) for k, v in plan.items()}
    sizes['swatch'] = (24, 48)
    order = sorted(sizes, key=lambda k: -sizes[k][1])
    x = y = 2  # a margin round the atlas: no UV on its very edge
    shelf = 0
    pos = {}
    for k in order:
        w, h = sizes[k]
        if x + w + 4 > A:
            x, y, shelf = 2, y + shelf + 4, 0
        if y + h + 2 > A:
            return None
        pos[k] = (x, y, w, h)
        x += w + 4
        shelf = max(shelf, h)
    return pos


scale = 1.7
while True:
    pos = pack(scale)
    if pos:
        break
    scale *= 0.96

# ---- the neck's one skin: halfway between the side view's lit neck (between the nape's hair and the throat) and the face's own tone in
# front (round the mouth), a touch under both as a neck sits under the chin: neither a pale band under the face nor a dark one
_nb = img[278:304, int(SCX) - 12:int(SCX) + 30].reshape(-1, 3).astype(np.float32)
_fb = img[240:262, int(FCX) - 35:int(FCX) + 35].reshape(-1, 3).astype(np.float32)
NECK_SKIN = 0.97 * (np.median(_nb[(_nb[:, 0] > _nb[:, 2] + 25) & (_nb.sum(1) > 180)], axis=0) + np.median(_fb[_fb[:, 0] > _fb[:, 2] + 20], axis=0)) / 2


def neck_paint(tex, m):
    """Neck skin where `m` (0..1): one tone, shaded a little by the picture's own light (never into the chin's shadow)"""
    shade = np.clip(tex.mean(axis=2, keepdims=True) / NECK_SKIN.mean(), 0.94, 1.03)
    return tex * (1 - m) + NECK_SKIN[None, None] * shade * m


def torso_skin(tex, P):
    """The throat in the collar's V (the torso's own skin): the neck's skin, so neck and V meet in one tone; and where, for the lift"""
    r, g, b = tex[..., 0], tex[..., 1], tex[..., 2]
    m = ((r > b + 18) & (r > g + 8) & (P[..., 1] > wy(350)) & (P[..., 2] > 0.01)).astype(np.float32)
    m = np.clip(cv2.GaussianBlur(m, (0, 0), 1.2) * 1.4, 0, 1)
    out = neck_paint(tex, m[..., None])
    return out * (1 + 0.05 * m[..., None]), m


atlas = np.zeros((A, A, 3), np.float32)
lit = np.zeros((A, A), np.float32)  # the head strip and the throat's skin: the gamma lift below (`lit`)
valid = np.zeros((A, A), np.uint8)
strips = {}
for part in PARTS:
    x, y, w, h = pos[part]
    tex, P = bake(part, w, h)
    if part == 'head':
        # under the jaw the head is neck: one skin, gently shaded by the picture's light, so neither the collar's cyan, the nape's hair nor
        # the chin's shadow rings it. The jaw and the chin keep the picture (the beard along the jaw) down to where they turn under
        yy, zz = P[..., 1], P[..., 2]
        # the jaw's line, as the side view draws it: level under the ear and at the nape's hairline (the back view's row 263), then down
        # along the jaw to the chin's point
        jaw = wy(np.interp(zz, [-0.03, 0.0, 0.03, 0.112], [263, 263, 263, 297]))
        band = np.clip((jaw - yy) / (8 * K), 0, 1)
        tex = neck_paint(tex, band[..., None])
        # the face reads a touch brighter after the stylize pass darkens the highlights
        tex = tex * 1.05
    if part == 'torso':
        tex, skin_m = torso_skin(tex, P)
        lit[y:y + h, x:x + w] = skin_m
    atlas[y:y + h, x:x + w] = tex
    valid[y:y + h, x:x + w] = 1
    t_rings, c0, c1, _, _ = layout(part)
    strips[part] = {'x': x, 'y': y, 'w': w, 'h': h, 't': [round(t, 5) for t in t_rings]}
# the front half of the torso again, without the ID (uvAlt when the ID is off)
x, y, w, h = pos['torsoNoId']
tex, P = bake('torso', w * 2, h, src_front_noid)
tex, skin_m = torso_skin(tex, P)
atlas[y:y + h, x:x + w] = tex[:, w // 2: w // 2 + w]
lit[y:y + h, x:x + w] = skin_m[:, w // 2: w // 2 + w]
valid[y:y + h, x:x + w] = 1
strips['torsoNoId'] = {'x': x - w // 2, 'y': y, 'w': w * 2, 'h': h, 'from': 0.25, 'to': 0.75}
# the Santa hat's red and white, as flat swatches
x, y, w, h = pos['swatch']
atlas[y:y + h // 2, x:x + w] = (198, 32, 50)
atlas[y + h // 2:y + h, x:x + w] = (246, 242, 234)
valid[y:y + h, x:x + w] = 1
strips['swatch'] = {'red': [round((x + w / 2) / A, 5), round(1 - (y + h / 4) / A, 5)], 'white': [round((x + w / 2) / A, 5), round(1 - (y + 3 * h / 4) / A, 5)]}

# ---- the stylize pass: a PS2-era painted look rather than a pasted photo. Grain smoothed edge-aware, contrast and saturation eased,
# the tones gently stepped, and a matte (no studio sheen) so the campus sun does the shading
atlas = bleed(atlas, valid)
paint = atlas.astype(np.float32)
for _ in range(2):
    paint = cv2.bilateralFilter(paint, 7, 22, 4)
mean = paint.reshape(-1, 3).mean(axis=0)
paint = mean + (paint - mean) * 0.9
grey = paint.mean(axis=2, keepdims=True)
paint = grey + (paint - grey) * 0.92
step = np.round(paint / 10) * 10
paint = paint * 0.72 + step * 0.28
highlight = np.clip((paint.mean(axis=2, keepdims=True) - 205) / 50, 0, 1)
paint = paint - highlight * 14
atlas = np.clip(paint, 0, 255)
# the head strip (and the throat in the collar's V, so the two match): a gamma lift (shadows up most, highlights barely) so the eyes and features still read in shade and indoors
hx, hy, hw, hh = pos['head']
lit[max(0, hy - 2):hy + hh + 2, max(0, hx - 2):hx + hw + 2] = 1  # and its margin: the seam at the back samples half from it
lit = lit[..., None]
atlas = atlas * (1 - lit) + 255 * (atlas / 255) ** 0.82 * lit

Image.fromarray(atlas.astype(np.uint8)).save(OUT_TEX, 'WEBP', quality=84, method=6)
if DEBUG:
    Image.fromarray(atlas.astype(np.uint8)).save(os.path.join(DEBUG, 'hero-atlas.png'))
    Image.fromarray(mask * 255).save(os.path.join(DEBUG, 'hero-mask.png'))

shape = {
    'K': round(K, 7), 'sole': SOLE, 'atlas': A,
    'head': head, 'neck': NECK_RING, 'torso': torso, 'collar': COLLAR_RINGS, 'legs': {'right': legs[-1], 'left': legs[1]},
    'arms': {'right': arms[-1], 'left': arms[1]},
    'parts': {k: {'seg': v['seg'], 'exp': v['exp'], 'caps': v['caps']} for k, v in PARTS.items()},
    'strips': strips,
}
ts = f"""/**
 * Generated by `python scripts/hero-atlas.py` from the hero turnaround: do not edit by hand.
 * Rings are [y, cx, hw, cz, hd] in world units (soles at 0, facing +Z, A-pose as in the picture): the front gives the width, the side the depth.
 * `parts` say how the rig lofts each one; `strips` place each part's cylindrical strip in `public/textures/hero-atlas.webp` (atlas pixels,
 * y down; `t` is each ring's place down the strip, caps included; columns run round from the back's midline).
 * In the picture's own words "right" is the hero's right: the -X side here.
 */
export const HERO_SHAPE = {json.dumps(shape, separators=(',', ':'))} as const;
"""
with open(OUT_TS, 'w', newline='\n') as f:
    f.write(ts)
print('atlas', OUT_TEX, os.path.getsize(OUT_TEX), 'bytes; shape', OUT_TS, os.path.getsize(OUT_TS), 'bytes; scale', round(scale, 3))
print({k: v for k, v in pos.items()})
