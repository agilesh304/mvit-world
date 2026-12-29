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


# ==== the sculpt: every piece is a grid of points (rows down the piece, columns round it) in the picture's A-pose, read from the silhouettes and
# shaped by hand where a silhouette cannot say (the nose's width, the ears, the fingers). The rig loads the grids as they are (heroRig.ts); the
# baker below lays the same points over the picture's views, so paint and shape always agree
from collections import OrderedDict
GRIDS = OrderedDict()
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
se = lambda t, e: np.sign(t) * np.abs(t) ** (2 / e)
gauss = lambda x, w: np.exp(-(np.asarray(x) / w) ** 2)


def add(name, part, strip, pts, s=None, t=None, views='fsb', lock=False, thin=True):
    """One closed tube: pts [rows, columns, 3]; s, t its place on its strip (0..1). `thin`: every other row and column goes for the light body"""
    pts = np.asarray(pts, float)
    R, C = pts.shape[:2]
    s = np.arange(C) / C if s is None else np.asarray(s, float)
    if t is None:
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts.mean(1), axis=0), axis=1) + 0.35 * np.abs(np.diff(np.ptp(pts, axis=1).max(1))))]
        t = d / d[-1]
    # outward or inward: the signed volume of the tube says
    a, b, c, d = pts[:-1], np.roll(pts, -1, 1)[:-1], pts[1:], np.roll(pts, -1, 1)[1:]
    m = pts.reshape(-1, 3).mean(0)
    vol = lambda p, q, r: np.einsum('...i,...i', p - m, np.cross(q - m, r - m)).sum()
    GRIDS[name] = dict(part=part, strip=strip, pts=pts, s=s, t=np.asarray(t, float), views=views, flip=bool(vol(a, b, c) + vol(b, d, c) < 0), lock=lock, thin=thin)


# ---- the head. Thin stray hairs are opened out of the silhouette (the locks below draw them)
solid = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))


def edges(view, py, m=None):
    r = np.nonzero((solid if m is None else m)[int(round(py)), view[0]:view[1]])[0]
    return (view[0] + r[0], view[0] + r[-1]) if len(r) else None


rows = np.arange(TOP + 4, 289)
prof = [(py, edges(SIDE, py)) for py in rows]
prof = [(py, e) for py, e in prof if e]
ROWS = np.array([p for p, _ in prof], float)
zB = cv2.GaussianBlur(np.array([(e[0] - SCX) * K for _, e in prof], np.float32)[:, None], (1, 7), 0)[:, 0]
zF = cv2.GaussianBlur(np.array([(e[1] - SCX) * K for _, e in prof], np.float32)[:, None], (1, 3), 0)[:, 0]
HTOP = ROWS[0]
hr = [(py, edges((FRONT[0] + 300, FRONT[1] - 300), py)) for py in range(int(HTOP), 176)]
hr = [(p, e) for p, e in hr if e]
hrow = np.array([p for p, _ in hr], float)
hL = cv2.GaussianBlur(np.array([(e[0] - FCX) * K for _, e in hr], np.float32)[:, None], (1, 9), 0)[:, 0]
hR = cv2.GaussianBlur(np.array([(e[1] - FCX) * K for _, e in hr], np.float32)[:, None], (1, 9), 0)[:, 0]
# the face's own half width under the hair, ears left out, front and back of the ear (world y, falling)
FY = [1.385, 1.368, 1.350, 1.330, 1.307, 1.288, 1.275, 1.262, 1.250, 1.238, 1.10]
FW = [0.0775, 0.0710, 0.0660, 0.0635, 0.0580, 0.0515, 0.0455, 0.0360, 0.0255, 0.0370, 0.0460]
BW = [0.0775, 0.0730, 0.0690, 0.0660, 0.0600, 0.0550, 0.0520, 0.0490, 0.0470, 0.0460, 0.0460]
up = lambda y, X, V: np.interp(-np.asarray(y), [-v for v in X], V)
CHIN_Y = wy(289)


def head_half(y):
    """left and right edge, front and back half width, at height y"""
    py = SOLE - y / K
    f, b = up(y, FY, FW), up(y, FY, BW)
    k = sm(wy(178), wy(160), y)  # into the hair's own silhouette
    l, r = np.interp(py, hrow, hL), np.interp(py, hrow, hR)
    c = (l + r) / 2 * k
    w = (r - l) / 2
    return c, f * (1 - k) + w * k, b * (1 - k) + w * k


# the profile without the nose and the lips, which stand on it only near the midline
anchor = np.array([1.402, 1.386, 1.370, 1.352, 1.330, 1.305, 1.285, 1.270, 1.256])
fz = lambda y: np.interp(SOLE - np.asarray(y) / K, ROWS, zF)
aF = fz(anchor)
aF[3] = aF[2] - 0.004  # beside the bridge
aF[4] = (aF[2] + aF[7]) / 2 - 0.001
aF[5] = (aF[2] + aF[7]) / 2 - 0.002
aF[6] = aF[7] - 0.001
ELL = 2.25


def profile(y):
    """back, front without the features, and what the features add at the midline"""
    py = SOLE - y / K
    if y < CHIN_Y:  # under the chin: back to the throat, then the neck
        f = np.interp(-y, [-CHIN_Y, -wy(296), -wy(302), -wy(311), -wy(328), -wy(345)], [CHIN - 0.004, CHIN - 0.030, THROAT + 0.006, THROAT - 0.001, THROAT - 0.010, THROAT - 0.022])
        return NAPE, f, 0.0
    b = np.interp(py, ROWS, zB) if py < 262 else NAPE
    full = float(fz(y))
    if y > anchor[0]:
        return b, full, 0.0
    base = float(np.interp(-y, -anchor, aF)) if y > anchor[-1] else full
    return b, base, full - base


EAR = dict(y=1.3355, z=(1355 - SCX) * K, h=0.030, w=0.0185)


def head_pt(y, s, off=0.0, ear=True):
    a = -np.pi / 2 + 2 * np.pi * np.asarray(s, float)
    cx, wf, wb = head_half(y)
    zb, zf, feat = profile(y)
    cz, hd = (zb + zf) / 2, (zf - zb) / 2
    front = sm(-0.15, 0.55, np.sin(a))
    x = (wf * front + wb * (1 - front)) * se(np.cos(a), ELL)
    z = hd * se(np.sin(a), ELL)
    face = np.sin(a) > 0
    nose_w = np.interp(-y, [-1.366, -1.350, -1.335, -1.320, -1.311, -1.306, -1.296, -1.270], [0.010, 0.0085, 0.0105, 0.0150, 0.0165, 0.022, 0.024, 0.024])
    z = z + np.where(face, feat * gauss(x, nose_w) ** 1.0, 0)
    # the wings of the nose, the eye sockets, the brows, the cheekbones, the corners of the mouth
    for q in (-1, 1):
        z = z + np.where(face, 0.0035 * gauss(x - q * 0.0125, 0.006) * gauss(y - 1.3165, 0.006)
                         - 0.0065 * gauss(x - q * 0.029, 0.013) * gauss(y - 1.351, 0.0085)
                         + 0.0028 * gauss(x - q * 0.028, 0.020) * gauss(y - 1.367, 0.006)
                         + 0.0025 * gauss(x - q * 0.043, 0.012) * gauss(y - 1.330, 0.012)
                         - 0.0020 * gauss(x - q * 0.026, 0.008) * gauss(y - 1.292, 0.010), 0)
    z = z + cz
    if ear:
        # the ears: a rise on the side of the head, steep behind, leaning back a little at the top
        dz = (z - EAR['z'] + 0.12 * (y - EAR['y'])) / EAR['w']
        dy = (y - EAR['y']) / (EAR['h'] * (1 + 0.12 * np.sign(y - EAR['y'])))
        d2 = dz ** 2 + dy ** 2
        rise = np.clip(1 - d2, 0, 1) ** 0.55 * (0.72 - 0.42 * dz)
        x = x + np.sign(x) * 0.0170 * rise
        z = z - 0.004 * rise
    # the hair's waves
    hair = float(sm(1.405, 1.430, y))
    wave = 0.0032 * np.sin(9 * a + 70 * y) + 0.0022 * np.sin(17 * a - 120 * y + 1.0)
    r = off + hair * wave
    n = np.hypot(x / (wf * wf), (z - cz) / (hd * hd)) + 1e-9
    return np.stack([cx + x + r * x / (wf * wf) / n, np.full_like(x, y), z + r * (z - cz) / (hd * hd) / n], -1)


half = [0, .065, .125, .175, .21, .235, .255, .275, .295, .315, .34, .365, .39, .41, .43, .4475, .465, .4825, .5]
hs = np.array(half + [1 - v for v in half[-2:0:-1]])
hy = [wy(HTOP) + 0.002, 1.4735, 1.466, 1.456, 1.444, 1.431, 1.418, 1.406, 1.396, 1.387, 1.379, 1.372, 1.366, 1.360, 1.354, 1.348, 1.341, 1.334, 1.328,
      1.3225, 1.3175, 1.3125, 1.3075, 1.302, 1.296, 1.290, 1.283, 1.275, 1.267, 1.259, 1.252, 1.2445, 1.236, 1.224, 1.205]
hy = [y for y in hy if y <= wy(HTOP) + 0.002]
pts = np.array([head_pt(y, hs) for y in hy])
top = pts[0].mean(0)
pts[0] = top + (pts[0] - top) * 0.55
pts = np.concatenate([np.repeat((top + [0, 0.002, 0])[None, None], len(hs), 1), pts])
add('head', 'head', 'head', pts, s=hs, t=np.r_[0, 0.03 + 0.97 * (hy[0] - np.array(hy)) / (hy[0] - hy[-1])])

# ---- the hair's locks: tapered blades lying on the hair, swept forward and to the hero's left as the picture's, their tips lifting off it
rng = np.random.default_rng(7)
LOCKS = []  # height and place round the head (0 back, .25 the hero's left, .5 the face) of the root, then of the tip; the tip's lift; width
for k in range(15):  # over the top and out to the hero's left and forward, as the picture's hair is brushed
    s0 = (k * 0.381966) % 1
    y0 = 1.466 - 0.030 * ((k * 0.61803) % 1)
    front = np.sin(-np.pi / 2 + 2 * np.pi * s0)
    turn = (-0.10 if s0 > 0.5 else 0.09) * (1 if front > -0.3 else -0.6)
    LOCKS.append((y0, s0, y0 - 0.030 - 0.014 * rng.random(), s0 + turn * (0.7 + 0.6 * rng.random()), 0.006 + 0.008 * rng.random(), 0.0105 + 0.004 * rng.random()))
# the tufts that stand off in the picture: over the hero's left temple, at the crown, and the fringe's loose ends on the brow
LOCKS += [(1.466, .40, 1.452, .285, .024, .009), (1.460, .36, 1.436, .262, .020, .009), (1.462, .44, 1.440, .33, .016, .009), (1.458, .10, 1.446, .985, .020, .009),
          (1.450, .05, 1.440, .955, .016, .009), (1.440, .60, 1.398, .555, .005, .007), (1.440, .54, 1.402, .485, .006, .007), (1.436, .66, 1.400, .625, .004, .007)]
for i, (y0, s0, y1, s1, lift, w) in enumerate(LOCKS):
    y0 = min(y0, hy[0] - 0.003)
    k = np.linspace(0, 1, 5)
    path = np.array([head_pt(y0 + (y1 - y0) * q, np.array([s0 + (s1 - s0) * q ** 0.85]), -0.001 + 0.0055 * np.sin(np.pi * min(q * 1.1, 1)) + lift * q ** 2.0, ear=False)[0] for q in k])
    centre = np.array([0, 1.40, 0.012])
    ring = []
    for j, q in enumerate(k):
        along = path[min(4, j + 1)] - path[max(0, j - 1)]
        along /= np.linalg.norm(along)
        out = path[j] - centre
        out -= along * out.dot(along)
        out /= np.linalg.norm(out)
        wide = np.cross(along, out)
        W = w * (0.55 + 0.45 * np.sin(np.pi * min(1, q * 0.9 + 0.2))) * (1 - q ** 1.8)
        ring.append([path[j] + wide * W, path[j] + out * W * 0.38, path[j] - wide * W, path[j] - out * W * 0.38])
    ring = np.array(ring)
    ring[-1] = path[-1]
    add(f'lock{i}', 'head', 'lock', ring, s=[0, .25, .5, .75], t=k, views='', lock=True, thin=False)

# ---- the torso: the shirt down to its curved hem, turned in at the edge
torso_row = np.arange(334, 900, 4)
tl = [ring_v(int(p), central(FRONT, int(min(p, 870)), int(FCX), SHOULDER_HALF), span(SIDE, int(p))) for p in torso_row]
T = np.array(tl)
for c in (1, 2, 3, 4):
    T[:, c] = cv2.GaussianBlur(np.pad(T[:, c], 6, mode='edge').astype(np.float32)[:, None], (1, 13), 2.2)[6:-6, 0]
T = np.concatenate([np.array(torso[:4]), T])


def torso_at(y):
    return [float(np.interp(-y, -T[:, 0], T[:, i])) for i in range(1, 5)]


def torso_ring(y, a, grow=0.0):
    """y per column"""
    cx, hw, cz, hd = [np.interp(-y, -T[:, 0], T[:, i]) for i in range(1, 5)]
    # the shoulder's end is the arm's to round: the yoke comes in a little there
    hw = hw - 0.005 * sm(1.120, 1.175, y) * sm(1.235, 1.205, y)
    e = 2.6 - 0.25 * sm(1.0, 1.15, y)
    return np.stack([cx + (hw + grow) * se(np.cos(a), e), y, cz + (hd + grow) * se(np.sin(a), e)], -1)


TC = 28
ta = -np.pi / 2 + 2 * np.pi * np.arange(TC) / TC
sn = np.sin(ta)
HEM = np.where(sn > 0, 0.757 - 0.050 * np.abs(sn) ** 1.6, 0.757 - 0.054 * np.abs(sn) ** 1.6)
ty = [torso[0][0], torso[1][0], torso[2][0], torso[3][0], 1.2165, 1.204, 1.190, 1.172, 1.150, 1.124, 1.095, 1.065, 1.030, 0.995, 0.960, 0.925, 0.890, 0.855, 0.825]
rowsT = [torso_ring(np.full(TC, y), ta) for y in ty]
for f in (0.35, 0.7, 1.0):
    rowsT.append(torso_ring(ty[-1] + (HEM - ty[-1]) * f, ta, 0.003 * f))
ht = [y for y in ty] + [ty[-1] + (0.703 - ty[-1]) * f for f in (0.35, 0.7, 1.0)]
rowsT.append(torso_ring(HEM + 0.002, ta, -0.004))
rowsT.append(torso_ring(HEM + 0.035, ta, -0.010))
tt = (ht[0] - np.array(ht)) / (ht[0] - ht[-1])
add('torso', 'torso', 'torso', rowsT, t=np.r_[tt * 0.985, 0.992, 1.0])

# ---- the trousers' seat, under the shirt
HC = 20
ha = -np.pi / 2 + 2 * np.pi * np.arange(HC) / HC
leg_cut = 0.612 + 0.075 * np.abs(np.cos(ha)) ** 1.4  # cut like a brief: low between the legs, high at the hips, where the thigh takes over
hips = [torso_ring(np.full(HC, 0.80), ha, -0.015), torso_ring(np.full(HC, 0.755), ha, -0.0095)]
for f in (0.25, 0.5, 0.75, 1.0):
    hips.append(torso_ring(0.755 + (leg_cut - 0.755) * f, ha, -0.0095 + 0.0065 * min(1, f * 2) - 0.005 * f ** 3))
hips.append(np.repeat((hips[-1].mean(0) + [0, 0.02, 0])[None, None], HC, 1)[0])
add('hips', 'hips', 'hips', hips, thin=False)

# ---- the legs, to the hem over the shoe
LC = 14
la = -np.pi / 2 + 2 * np.pi * np.arange(LC) / LC
LR = [790, 796, 822, 850, 885, 915, 950, 990, 1035, 1080, 1115, 1145, 1175, 1210, 1250, 1290, 1325, 1355, 1380, 1398]
for side, nm in ((-1, 'legR'), (1, 'legL')):
    raw = []
    for py in range(886, 1396, 3):
        rr = [r for r in runs(py, *FRONT) if r[1] > FCX - 260 and r[0] < FCX + 260]
        run = [r for r in rr if (r[0] + r[1]) / 2 < FCX][0] if side < 0 else [r for r in rr if (r[0] + r[1]) / 2 > FCX][-1]
        raw.append(ring_v(py, run, span(SIDE, py)))
    raw = np.array(raw)
    for c in (1, 2, 3, 4):
        raw[:, c] = cv2.GaussianBlur(np.pad(raw[:, c], 6, mode='edge').astype(np.float32)[:, None], (1, 9), 1.8)[6:-6, 0]

    def leg_ring(y, grow=0.0):
        cx, hw, cz, hd = [float(np.interp(-y, -raw[:, 0], raw[:, i])) for i in range(1, 5)]
        return np.stack([cx + (hw + grow) * se(np.cos(la), 2.2), np.full(LC, y), cz + (hd + grow) * se(np.sin(la), 2.2)], -1)
    rl = [leg_ring(wy(p), -0.0140 * float(sm(0.655, 0.715, wy(p)))) for p in LR]
    rl[0] = np.repeat((rl[0].mean(0) + [0, 0.004, 0])[None], LC, 0)  # closed on top: it shows when he sits
    rl += [leg_ring(wy(1396), -0.005), leg_ring(wy(1380), -0.012)]
    lt = (LR[0] - np.array(LR)) / (LR[0] - LR[-1])
    add(nm, 'leg', nm, rl, t=np.r_[np.abs(lt) * 0.985, 0.992, 1.0])

    # ---- the shoe: sections from the heel to the toe, a flat cream sole under a leather upper, turned out a little
    zz0, zz1 = (1268 - SCX) * K, (1490 - SCX) * K
    f = edges(FRONT if side < 0 else FRONT, 1436, mask)
    rr = [r for r in runs(1430, *FRONT) if r[1] > FCX - 280 and r[0] < FCX + 280]
    run = rr[0] if side < 0 else rr[-1]
    sx = ((run[0] + run[1]) / 2 - FCX) * K
    ank = float(np.interp(-0.09, -raw[:, 0], raw[:, 1]))
    L = zz1 - zz0
    stations = [0.0, 0.03, 0.10, 0.22, 0.36, 0.48, 0.58, 0.68, 0.78, 0.87, 0.94, 0.985, 1.0]
    wid = np.interp(stations, [0, .03, .10, .22, .36, .48, .58, .68, .78, .87, .94, .985, 1], [.018, .027, .0345, .0365, .036, .0375, .041, .0435, .0435, .040, .032, .019, .008])
    hgt = np.interp(stations, [0, .03, .10, .22, .36, .48, .58, .68, .78, .87, .94, .985, 1], [.064, .076, .088, .092, .096, .093, .083, .069, .057, .0495, .043, .034, .026])
    shoe = []
    for u, w, h in zip(stations, wid, hgt):
        sole = 0.021 + 0.004 * sm(0.75, 1, u)
        lift = 0.008 * sm(0.80, 1, u)
        h = max(h, sole + lift + 0.003)
        prof2 = [(0, lift), (0.88 * w, lift), (w, lift + 0.004), (w, sole), (0.955 * w, sole + 0.003), (0.93 * w, sole + (h - sole) * 0.42), (0.70 * w, sole + (h - sole) * 0.80), (0.34 * w, h - 0.001), (0, h)]
        col = [(x, y) for x, y in prof2] + [(-x, y) for x, y in prof2[-2:0:-1]]
        z = zz0 + L * u
        yaw = side * 0.13
        shoe.append([(ank + (sx - ank) * 0.55 + x + (z - zz0 - 0.09) * np.sin(yaw), y, z) for x, y in col])
    shoe = np.array(shoe)
    cap0, cap1 = shoe[0].mean(0), shoe[-1].mean(0)
    n = shoe.shape[1]
    shoe = np.concatenate([np.repeat(cap0[None, None], n, 1), shoe, np.repeat(cap1[None, None], n, 1)])
    add('shoeR' if side < 0 else 'shoeL', 'shoe', 'shoeR' if side < 0 else 'shoeL', shoe, views='shoe')

# ---- the arms: measured square to their own line, so the rolled cuff stands off the forearm as it does in the picture; then the hands
AC = 14
aa = -np.pi / 2 + 2 * np.pi * np.arange(AC) / AC
for side in (-1, 1):
    R0 = np.array(arms[side]['rings'])
    line = np.stack([R0[:, 1], R0[:, 0], R0[:, 3]], -1)[:11]  # the axis: shoulder to wrist
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    at = lambda q: np.array([np.interp(q, d, line[:, i]) for i in range(3)])
    WR = d[9] - 0.008  # the wrist
    dirn = at(WR) - at(d[4])
    dirn[2] = 0
    dirn /= np.linalg.norm(dirn)
    across = np.array([-dirn[1], dirn[0], 0.0])

    def reach(q):
        p = at(q)
        o = []
        for sg in (-1, 1):
            e = 0.0
            while e < 0.09:
                x, y = p[0] + sg * across[0] * e, p[1] + sg * across[1] * e
                if not mask[int(SOLE - y / K), int(FCX + x / K)]:
                    break
                e += 0.0005
            o.append(e)
        return o
    qs = np.arange(d[4] + 0.010, WR + 0.002, 0.002)
    ext = np.array([reach(q) for q in qs])
    ext = cv2.GaussianBlur(ext.astype(np.float32), (1, 3), 0.8)
    # the cuff's end: where the picture's cyan turns to skin along the axis
    cy = []
    for q in qs:
        p = at(q)
        c = img[int(SOLE - p[1] / K), int(FCX + p[0] / K)]
        cy.append(min(c[1], c[2]) - c[0] > 5)
    CUFF = float(qs[np.nonzero(cy)[0][-1]])
    first = ext[0]
    w0 = float(first.sum() / 2)

    def arm_ring(q, grow=0.0):
        p = at(q)
        if q < qs[0]:
            k = np.clip(q / qs[0], 0, 1)
            hw, off = float(np.interp(k, [0, .25, .6, 1], [.0400, .0470, .0505, w0])), float(first[1] - first[0]) / 2 * k
        else:
            e = [np.interp(q, qs, ext[:, i]) for i in (0, 1)]
            hw, off = (e[0] + e[1]) / 2, (e[1] - e[0]) / 2
        hw += grow
        hd = hw * (0.98 if q <= CUFF else 0.90)
        c = p + across * off
        return c + across * (hw * se(np.cos(aa), 2.1))[:, None] + np.array([0, 0, 1.0]) * (hd * se(np.sin(aa), 2.1))[:, None]
    rl, q_at = [], []
    # the shoulder's round top
    base = 0.022
    cap_c = at(0.0)
    for ang in (0.0, 0.30, 0.62, 0.95, 1.28):
        rg = arm_ring(base)
        c = rg.mean(0)
        rr2 = 0.068
        rl.append(c + (rg - c) * max(0.0, np.sin(ang)) - dirn * rr2 * 0.50 * np.cos(ang))
        q_at.append(base - rr2 * 0.50 * np.cos(ang))
    for q in list(np.linspace(base, CUFF - 0.040, 6)) + [CUFF - 0.030, CUFF - 0.018, CUFF - 0.006]:
        rl.append(arm_ring(q, 0.002 if q > CUFF - 0.032 else 0))
        q_at.append(q)
    fore0 = float(np.interp(CUFF + 0.012, qs, ext.sum(1) / 2))
    cuffr = arm_ring(CUFF - 0.004, 0.001)
    cc = cuffr.mean(0)
    size = float(np.interp(CUFF - 0.004, qs, ext.sum(1) / 2))
    rl.append(cc + (cuffr - cc) * 0.98 + dirn * 0.004)
    q_at.append(CUFF)
    rl.append(cc + (cuffr - cc) * min(0.95, (fore0 * 0.97) / size) + dirn * 0.001)
    q_at.append(CUFF + 0.004)
    for q in list(np.linspace(CUFF + 0.014, WR, 6)):
        rl.append(arm_ring(q, -0.0035 if q > WR - 0.001 else 0))
        q_at.append(q)
    end = arm_ring(WR, -0.0035)
    rl.append(end.mean(0) + (end - end.mean(0)) * 0.6 + dirn * 0.007)  # into the hand
    q_at.append(WR + 0.007)
    q_at = np.array(q_at)
    nm = 'armR' if side < 0 else 'armL'
    add(nm, 'arm', nm, rl, t=(q_at - q_at[0]) / (q_at[-1] - q_at[0]), views='fb')

    # the hand, relaxed: the palm faces the thigh, the thumb forward, the fingers bent in a little
    wrist = rl[-2].mean(0)
    inn = across * (-1 if across[0] * side > 0 else 1)  # towards the body
    fwd = np.array([0, 0, 1.0])
    wr_w = float(ext[-1].sum() / 2)

    def tube(path, rads, seg, nm2, flat=1.0, side_axis=fwd, uv=(0, 1), thin=False):
        path = np.array(path, float)
        g = []
        for j, p in enumerate(path):
            al = path[min(len(path) - 1, j + 1)] - path[max(0, j - 1)]
            al /= np.linalg.norm(al)
            u = side_axis - al * side_axis.dot(al)
            u /= np.linalg.norm(u)
            v = np.cross(al, u)
            if v.dot(inn) < 0:
                v = -v
            th = -np.pi / 2 + 2 * np.pi * np.arange(seg) / seg
            r = rads[j]
            rw, rt = r if isinstance(r, tuple) else (r, r * flat)
            g.append(p + u * (rw * np.cos(th))[:, None] + v * (rt * np.sin(th))[:, None])
        g = np.array(g)
        g = np.concatenate([g, np.repeat((path[-1] + (path[-1] - path[-2]) * 0.12)[None, None], seg, 1)])
        tv = np.linspace(uv[0], uv[1], len(g))
        add(nm2, 'arm', 'hand', g, t=tv, views='', thin=thin)
    tag = 'R' if side < 0 else 'L'
    H0 = wrist
    n0 = len(GRIDS)
    tube([H0 - dirn * 0.012, H0 + dirn * 0.008, H0 + dirn * 0.026 + inn * 0.001, H0 + dirn * 0.044 + inn * 0.002, H0 + dirn * 0.055 + inn * 0.004],
         [(wr_w * 0.74, wr_w * 0.68), (0.0168, 0.0128), (0.0235, 0.0125), (0.0245, 0.0110), (0.0215, 0.0085)], 10, 'palm' + tag, uv=(0, 0.45))
    for k, (oz, ln, r) in enumerate([(0.0168, 0.044, .0063), (0.0056, 0.049, .0066), (-0.0056, 0.045, .0063), (-0.0160, 0.036, .0056)]):
        b = H0 + dirn * 0.050 + inn * 0.003 + fwd * oz
        spread = fwd * oz * 0.10
        p1 = b + dirn * ln * 0.42 + inn * ln * (0.13 + 0.03 * k) + spread
        p2 = p1 + dirn * ln * 0.30 + inn * ln * (0.20 + 0.03 * k)
        p3 = p2 + dirn * ln * 0.20 + inn * ln * (0.21 + 0.02 * k)
        tube([b - dirn * 0.010, p1, p2, p3], [r * 1.05, r, r * 0.92, r * 0.72], 6, f'finger{k}{tag}', uv=(0.5, 1))
    b = H0 + dirn * 0.012 + fwd * 0.014 + inn * 0.004
    p1 = b + dirn * 0.020 + fwd * 0.015 + inn * 0.006
    p2 = p1 + dirn * 0.017 + fwd * 0.005 + inn * 0.006
    p3 = p2 + dirn * 0.012 + fwd * 0.000 + inn * 0.005
    tube([b, p1, p2, p3], [0.0095, 0.0080, 0.0072, 0.0055], 6, 'thumb' + tag, side_axis=inn, uv=(0.5, 1))
    for nm2 in list(GRIDS)[n0:]:  # to the picture's size: wrist to fingertip
        GRIDS[nm2]['pts'] = H0 + (GRIDS[nm2]['pts'] - H0) * 1.24
    if side < 0:  # the black band on the right wrist
        bq = WR - 0.020
        rg = arm_ring(bq, 0.0008)
        c = rg.mean(0)
        g = [c + (rg - c) * f + dirn * o for f, o in ((0.96, -0.004), (1.09, -0.003), (1.09, 0.003), (0.96, 0.004))]
        add('band', 'arm', 'dark', np.array(g), views='', thin=True)

# ---- the collar: a band that stands at the neck, folds over and lies on the shoulders, open in front with two points
CC = 25
cth = np.linspace(-1, 1, CC)  # -1 the hero's right front end, 0 the back, 1 the left front end
ab = np.abs(cth)
sg = np.sign(cth)
A_ = ab * 0.80 * np.pi  # round the neck from the back
key = lambda xs, ys: np.interp(ab, xs, ys)
foldX = sg * key([0, .2, .4, .6, .8, 1], [0, .030, .0505, .0560, .0530, .0430])
foldZ = key([0, .2, .4, .6, .8, 1], [NAPE - .010, NAPE - .003, NAPE + .020, .010, .042, 0])
foldY = key([0, .2, .4, .6, .8, 1], [1.2700, 1.2690, 1.2650, 1.2570, 1.2370, 1.2080])
edgeX = sg * key([0, .2, .4, .6, .8, 1], [0, .041, .0730, .0890, .0920, .0820])
edgeY = key([0, .2, .4, .6, .8, 1], [1.2400, 1.2380, 1.2310, 1.2220, 1.2080, 1.1850])
edgeZ = key([0, .2, .4, .6, .8, 1], [NAPE - .024, NAPE - .017, NAPE + .008, .004, .040, 0])


def chest_z(x, y, side=1):
    cx, hw, cz, hd = torso_at(y)
    return cz + side * hd * (1 - min(1, abs(x - cx) / hw) ** 2.45) ** (1 / 2.45)


front_z = lambda x, y: chest_z(x, y)
foldZ[[0, -1]] = [front_z(foldX[i], 1.208) + 0.010 for i in (0, -1)]
edgeZ[[0, -1]] = [front_z(edgeX[i], 1.185) + 0.012 for i in (0, -1)]
for i in range(CC):
    if ab[i] > 0.6:  # lying on the chest: never under the shirt
        foldZ[i] = np.interp(ab[i], [.6, 1], [.010, foldZ[-1]])
        edgeZ[i] = max(edgeZ[i], np.interp(ab[i], [.6, 1], [.004, edgeZ[-1]]))
fold = np.stack([foldX, foldY, foldZ], -1)
edge = np.stack([edgeX, edgeY, edgeZ], -1)
midc = (fold + edge) / 2 + np.stack([sg * 0.004 * np.sin(np.pi * np.clip(ab * 1.1, 0, 1)), np.full(CC, .0045), np.where(ab < .4, -.003, .003)], -1)
inner = fold * [0.93, 1, 1] + np.stack([np.zeros(CC), np.full(CC, -.018), np.where(ab < .4, .005, -.004)], -1)
under = edge * [0.965, 1, 0.965] + [0, -0.004, 0]
topc = fold + [0, 0.0015, 0]
col = np.stack([inner, topc, midc, edge, under], 1)  # along the collar: rows; round its section: columns
for i in range(CC):
    for j, air in ((1, .007), (2, .010), (3, .008), (4, .005)):
        x_, y_, z_ = col[i, j]
        if ab[i] > 0.45:
            col[i, j, 2] = max(z_, chest_z(x_, y_) + air)
        elif ab[i] < 0.35:
            col[i, j, 2] = min(z_, chest_z(x_, y_, -1) - air * 0.5)
ends = [np.repeat(col[i].mean(0)[None, None], 5, 1) for i in (0, -1)]
add('collar', 'torso', 'collar', np.concatenate([ends[0], col, ends[1]]), s=[0, .2, .45, .75, .9], thin=False)

# ---- the ID: two straps down the chest, the clip and the card, hanging just off the shirt
for side in (-1, 1):
    path = []
    for x, y in [(.0530, 1.218), (.0500, 1.190), (.0420, 1.155), (.0310, 1.110), (.0195, 1.065), (.0070, 1.018)]:
        path.append((side * x, y, chest_z(x, y) + 0.0035))
    path = np.array(path)
    g = []
    for j, p in enumerate(path):
        al = path[min(5, j + 1)] - path[max(0, j - 1)]
        al /= np.linalg.norm(al)
        u = np.cross(al, [0, 0, 1.0])
        u /= np.linalg.norm(u)
        n_ = np.cross(u, al)
        n_ *= np.sign(n_[2])
        g.append([p - u * .0050, p + n_ * .0018, p + u * .0050, p - n_ * .0014])
    add('strap' + ('R' if side < 0 else 'L'), 'id', 'green', np.array(g), views='', thin=True)
zc = max(chest_z(0, y) for y in (0.99, 0.955, 0.92)) + 0.004
sect = lambda y_, hw_: [(-hw_, y_, zc + .0035), (hw_, y_, zc + .0035), (hw_, y_, zc), (-hw_, y_, zc)]
card = np.array([sect(.9955, .0200), sect(.9935, .0212), sect(.9185, .0212), sect(.9165, .0200)])
card = np.concatenate([np.repeat(card[0].mean(0)[None, None], 4, 1), card, np.repeat(card[-1].mean(0)[None, None], 4, 1)])
add('card', 'id', 'card', card, s=[0, .85, .9, .97], t=[0, .001, .027, .973, .999, 1], views='flat', thin=False)
clip = np.array([[(x_ * .0030, y_, zc + z_) for x_, z_ in ((1, 0), (0, .004), (-1, 0), (0, -.003))] for y_ in (1.018, 1.006, .994)])
add('clip', 'id', 'white', clip, views='', thin=False)

# ==== the paint: one atlas, a strip per piece, each texel the picture's own colour at the point of the body it lands on
A = 1536
SLOTS = {'torso': (3, 3, 687, 575), 'legR': (700, 3, 405, 430), 'legL': (1113, 3, 405, 430), 'hips': (700, 441, 405, 130), 'collar': (1113, 441, 405, 130),
         'armR': (3, 586, 240, 365), 'armL': (251, 586, 240, 365), 'shoeR': (499, 586, 300, 220), 'shoeL': (807, 586, 300, 220), 'card': (1115, 586, 110, 200),
         'hand': (1233, 586, 120, 200), 'lock': (1361, 586, 60, 200), 'green': (1429, 586, 24, 60), 'dark': (1429, 654, 24, 24), 'red': (1429, 686, 24, 24), 'white': (1429, 718, 24, 24),
         'head': (3, 960, 1000, 570)}
_nb = img[278:304, int(SCX) - 12:int(SCX) + 30].reshape(-1, 3).astype(np.float32)
_fb = img[240:262, int(FCX) - 35:int(FCX) + 35].reshape(-1, 3).astype(np.float32)
NECK_SKIN = 0.97 * (np.median(_nb[(_nb[:, 0] > _nb[:, 2] + 25) & (_nb.sum(1) > 180)], axis=0) + np.median(_fb[_fb[:, 0] > _fb[:, 2] + 20], axis=0)) / 2


def neck_paint(tex, m):
    shade = np.clip(tex.mean(axis=2, keepdims=True) / NECK_SKIN.mean(), 0.90, 1.05)
    return tex * (1 - m) + NECK_SKIN[None, None] * shade * m


def sample(image, px, py):
    return cv2.remap(image, px.astype(np.float32), py.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def spread(name, w, h):
    """The piece's points at every texel of its strip"""
    g = GRIDS[name]
    P0, s, t = g['pts'], np.r_[g['s'], 1.0], g['t']
    P0 = np.concatenate([P0, P0[:, :1]], 1)
    u, v = (np.arange(w) + .5) / w, (np.arange(h) + .5) / h
    ci = np.clip(np.searchsorted(s, u, side='right') - 1, 0, len(s) - 2)
    cf = np.clip((u - s[ci]) / (s[ci + 1] - s[ci]), 0, 1)[None, :, None]
    ri = np.clip(np.searchsorted(t, v, side='right') - 1, 0, len(t) - 2)
    rf = np.clip((v - t[ri]) / np.maximum(t[ri + 1] - t[ri], 1e-6), 0, 1)[:, None, None]
    a, b = P0[ri], P0[ri + 1]
    return (a[:, ci] * (1 - cf) + a[:, ci + 1] * cf) * (1 - rf) + (b[:, ci] * (1 - cf) + b[:, ci + 1] * cf) * rf


def bake(name, w, h):
    g = GRIDS[name]
    P = spread(name, w, h)
    # the way each texel faces, softened so a nose or a fold never flips it to another view
    Q = cv2.GaussianBlur(np.concatenate([P[:, -40:], P, P[:, :40]], 1), (0, 0), 7 if name == 'head' else 3)
    N = np.cross(np.gradient(Q, axis=1), np.gradient(Q, axis=0))[:, 40:-40]
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
    if g['views'] in ('fsb', 'fb'):
        mid = P.mean(axis=1, keepdims=True)
        if np.sum(N * (P - mid)) < 0:
            N = -N
    elif g['flip'] != (np.sum(N * (P - P.mean((0, 1)))) < 0):
        pass
    if g['views'] == 'shoe' and np.sum(N * (P - P.mean(axis=1, keepdims=True))) < 0:
        N = -N
    if name == 'collar':
        N = P - np.array([0, 1.225, 0.005])
        N /= np.linalg.norm(N, axis=2, keepdims=True)
    nx, ny, nz = N[..., 0], N[..., 1], N[..., 2]
    hl = np.hypot(nx, nz) + 1e-6
    nx, nz = nx / hl, nz / hl
    py = SOLE - P[..., 1] / K
    pf, pb, ps = (FCX + P[..., 0] / K, py), (BCX - P[..., 0] / K, py), (SCX + P[..., 2] / K, py)
    if g['views'] == 'flat':
        return sample(img.astype(np.float32), *pf), P
    fsrc = src_front_noid if name in ('torso', 'collar') else src
    ssrc = src_side_torso if name in ('torso', 'hips') else src
    if g['views'] == 'fb':
        wf = sm(-0.35, 0.35, nz)
        wb, ws = 1 - wf, np.zeros_like(wf)
    else:
        p = 5.0 if name == 'head' else 3.0
        fr = 1.05 if name == 'head' else 1.0
        wf, wb, ws = np.maximum(nz * fr, 0) ** p, np.maximum(-nz, 0) ** p, np.abs(nx) ** p
        if name == 'torso':
            # near the armpit the side view shows the sleeve, and at the top the neck: front and back only there
            topw = np.maximum(sm(wy(330), wy(314), P[..., 1]), sm(0.90, 1.0, P[..., 1]))
            fb = sm(-0.3, 0.3, nz)
            wf, wb, ws = wf * (1 - topw) + fb * topw, wb * (1 - topw) + (1 - fb) * topw, ws * (1 - topw)
        if name == 'collar':
            ws = ws * 0
            wf, wb = sm(-0.25, 0.35, nz), 1 - sm(-0.25, 0.35, nz)
        if g['views'] == 'shoe':
            wf = wf + 0.9 * np.maximum(ny, 0) * (P[..., 2] > (1390 - SCX) * K)
    tot = wf + wb + ws + 1e-6
    out = (sample(fsrc, *pf) * wf[..., None] + sample(src, *pb) * wb[..., None] + sample(ssrc, *ps) * ws[..., None]) / tot[..., None]
    if g['views'] == 'fb':
        # the outer and inner edge: neither view sees it, only the outline's own pixels, half backdrop. The cloth's (or the skin's) own colour
        cloth = (np.median(np.minimum(out[..., 1], out[..., 2]) - out[..., 0], axis=1) > 5)[:, None, None]
        tone = np.median(out.mean(2), axis=1)[:, None, None]
        own = np.where(cloth, SHIRT, SKIN)
        own = own * np.clip(tone / own.mean(-1, keepdims=True), 0.85, 1.08)
        own = cv2.GaussianBlur(own.astype(np.float32).repeat(w, 1) if own.shape[1] == 1 else own.astype(np.float32), (0, 0), 1.5)
        e = np.clip(1.25 * gauss(nz, 0.58), 0, 1)[..., None]
        out = out * (1 - e) + own * e
    return out, P


SKIN = np.median(img[655:700, 262:300].reshape(-1, 3).astype(np.float32), axis=0)  # the forearm
if not (SKIN[0] > SKIN[2] + 20 and SKIN[0] < 230):
    SKIN = NECK_SKIN
SKIN = SKIN * 0.92


def even(tex):
    """The shirt's broad light and shade evened out (the views were lit apart), its folds and seams kept"""
    m = (np.minimum(tex[..., 1], tex[..., 2]) - tex[..., 0] > 10).astype(np.float32)
    lum = tex.mean(2)
    blur = lambda q: cv2.GaussianBlur(q.astype(np.float32), (0, 0), 26)
    near = blur(lum * m) / (blur(m) + 1e-3)
    gain = np.clip((SHIRT.mean() * 0.86 / np.maximum(near, 1)) ** 0.72, 0.7, 1.5)
    return tex * (1 + (gain - 1) * m)[..., None]


atlas = np.zeros((A, A, 3), np.float32)
valid = np.zeros((A, A), np.uint8)
for nm, (x, y, w, h) in SLOTS.items():
    vv, uu = np.mgrid[0:h, 0:w].astype(np.float32)
    vv, uu = vv / h, uu / w
    if nm in GRIDS:
        tex, P = bake(nm, w, h)
        yy, zz = P[..., 1], P[..., 2]
        r, g, b = tex[..., 0], tex[..., 1], tex[..., 2]
        if nm == 'head':
            jaw = wy(np.interp(zz, [-0.03, 0.0, 0.03, 0.085, 0.112], [264, 264, 270, 290, 298]))
            tex = neck_paint(tex, np.clip((jaw - yy) / (7 * K), 0, 1)[..., None])
            # the crown: no view sees it squarely (the studio's light and the backdrop show there); dark hair with a soft strand to it
            crown = sm(1.462, 1.473, yy)[..., None]
            hairc = np.array([30., 29.5, 28.]) + 7 * np.sin(uu * 120 + 5 * np.sin(vv * 30))[..., None]
            tex = tex * (1 - crown) + hairc * crown
            grey = (np.ptp(tex, axis=2) < 26) & (tex.mean(2) > 78) & (yy > 1.385)
            gm = cv2.GaussianBlur(grey.astype(np.float32), (0, 0), 2)[..., None]
            tex = tex * (1 - np.clip(gm * 1.6, 0, 1)) + hairc * np.clip(gm * 1.6, 0, 1)
        if nm == 'torso':
            m = ((r > b + 14) & (r > g + 5) & (yy > wy(352)) & (zz > 0.0)).astype(np.float32)
            m = np.clip(cv2.GaussianBlur(cv2.dilate(m, np.ones((3, 3))), (0, 0), 1.0), 0, 1)[..., None]
            tex = neck_paint(tex, m)
            # the shirt's inside at the very top, and anything not shirt or skin at the hem
            low = (yy < 0.83) & (np.minimum(g, b) - r < 12)
            lm = np.clip(cv2.GaussianBlur(low.astype(np.float32), (0, 0), 2) * 1.6, 0, 1)[..., None]
            tex = tex * (1 - lm) + SHIRT * 0.86 * lm
            # the picture's collar is a piece of its own here: plain cloth under it, beside the V
            under_c = (sm(1.150, 1.195, yy) * sm(0.028, 0.040, np.abs(P[..., 0])))[..., None] * (1 - m)
            tex = tex * (1 - under_c) + SHIRT * 0.90 * under_c
            # the armpits: the views see the sleeve and the gap beside it there
            gap = (tex.mean(2) > 195) & (np.abs(P[..., 0]) > 0.09)
            gap = np.clip(cv2.GaussianBlur(cv2.dilate(gap.astype(np.float32), np.ones((9, 9))), (0, 0), 2), 0, 1)[..., None]
            tex = tex * (1 - gap) + SHIRT * 0.84 * gap
            pit = (gauss(np.minimum(np.abs(uu - .25), np.abs(uu - .75)), .062) * sm(0.90, 0.98, yy) * sm(1.20, 1.14, yy))[..., None]
            tex = tex * (1 - pit) + SHIRT * 0.84 * pit
        if nm == 'collar':
            bad = np.clip(cv2.GaussianBlur((np.minimum(g, b) - r < 14).astype(np.float32), (0, 0), 1.5) * 1.8, 0, 1)[..., None]
            tex = tex * (1 - bad) + SHIRT * bad
            inside = sm(0.10, 0.02, uu)[..., None]
            tex = tex * (1 - 0.18 * inside)
            tex = (tex * 0.25 + SHIRT * 0.75) * 0.97
        if nm in ('legR', 'legL', 'hips'):
            bad = (np.minimum(g, b) - r > 12) | (tex.mean(2) > 95) | (r > b + 11)
            bm = np.clip(cv2.GaussianBlur(bad.astype(np.float32), (0, 0), 2) * 1.8, 0, 1)[..., None]
            tex = tex * (1 - bm) + np.array([42., 42., 41.]) * bm
        if nm in ('shoeR', 'shoeL'):
            solem = (yy < 0.0215 + 0.004 * sm(0.75, 1, vv)).astype(np.float32)[..., None]
            line = gauss(yy - 0.0115, 0.0012)[..., None]
            cream = np.array([204., 197., 182.]) * (1 - 0.13 * line)
            off = np.clip(cv2.GaussianBlur((tex.mean(2) > 84).astype(np.float32), (0, 0), 2.5) * 2, 0, 1)[..., None]
            leather = np.clip(tex * 0.9 * (1 - off) + np.array([47., 46., 45.]) * off, 20, 76)
            tex = leather * (1 - solem) + cream * solem
        if nm in ('armR', 'armL'):  # the wristband is a piece of its own: skin under it, and the wrist runs into the hand in one tone
            wrist_m = sm(0.86, 0.92, vv)[..., None]
            tex = tex * (1 - wrist_m) + SKIN * wrist_m
        if nm in ('torso', 'armR', 'armL', 'collar'):
            tex = even(tex)
    elif nm == 'hand':
        # the back of the hand and the outer fingers in the arm's brown, the palm's side paler and warmer; creases at the joints
        inner_side = np.maximum(np.sin(-np.pi / 2 + 2 * np.pi * uu), 0)[..., None]
        tex = SKIN * (1 - inner_side * 0.55) + np.array([176., 121., 96.]) * inner_side * 0.55
        for c_ in (.62, .76, .88):
            tex = tex * (1 - 0.10 * gauss(vv - c_, .012))[..., None]
        nail = (gauss(vv - .945, .030) * gauss(np.minimum(uu, 1 - uu), .09))[..., None]
        tex = tex * (1 - nail * .6) + np.array([184., 134., 112.]) * nail * .6
    elif nm == 'lock':
        strand = 0.5 + 0.5 * np.sin(uu * 2 * np.pi * 6 + 1.5 * np.sin(vv * 5))
        shine = gauss(vv - .42, .22)
        tex = (np.array([22., 21.5, 20.5]) + (strand * (7 + 14 * shine) + 9 * shine)[..., None] * np.array([1.0, .98, .95]))
    elif nm == 'green':
        tex = np.array([66., 134., 70.]) * (1 - 0.12 * (np.abs(uu - .25) > .18))[..., None]
    else:
        tex = np.ones((h, w, 3)) * {'dark': (30, 28, 28), 'red': (198, 32, 50), 'white': (246, 242, 234)}[nm]
    atlas[y:y + h, x:x + w] = tex
    valid[y:y + h, x:x + w] = 1

atlas = bleed(atlas, valid)
# the picture's grain out, its colours kept; the brightest studio light eased, so the campus sun does the shading
paint = cv2.bilateralFilter(np.clip(atlas, 0, 255).astype(np.float32), 5, 14, 3)
lum = paint.mean(axis=2, keepdims=True)
paint = lum + (paint - lum) * 1.06
# the campus light is dimmer than the studio's and the game's film curve deepens the darks: the skin, the hair and the trousers are lifted to
# meet the picture on screen; the shirt, which is light already, hardly at all
shirt_m = np.clip((np.minimum(paint[..., 1], paint[..., 2]) - paint[..., 0]) / 14, 0, 1)[..., None]
gam = 0.82 * (1 - shirt_m) + 0.95 * shirt_m
paint = 255 * (np.clip(paint, 0, 255) / 255) ** gam
atlas = np.clip(paint, 0, 255)
Image.fromarray(atlas.astype(np.uint8)).save(OUT_TEX, 'WEBP', quality=88, method=6)
if DEBUG:
    Image.fromarray(atlas.astype(np.uint8)).save(os.path.join(DEBUG, 'hero-atlas.png'))

q4 = lambda v: [int(round(x * 10000)) for x in np.asarray(v).reshape(-1)]
grids = [dict(name=n, part=g['part'], strip=g['strip'], rows=g['pts'].shape[0], cols=g['pts'].shape[1], flip=g['flip'], lock=g['lock'], thin=g['thin'],
              s=[round(float(v), 4) for v in g['s']], t=[round(float(v), 4) for v in g['t']], p=q4(g['pts'])) for n, g in GRIDS.items()]
shape = {
    'K': round(K, 7), 'sole': SOLE, 'atlas': A, 'torsoExp': 2.6,
    'head': head, 'torso': torso, 'legs': {'right': legs[-1], 'left': legs[1]}, 'arms': {'right': arms[-1], 'left': arms[1]},
    'strips': {k: dict(x=v[0], y=v[1], w=v[2], h=v[3]) for k, v in SLOTS.items()},
}
ts = f"""/**
 * Generated by `python scripts/hero-atlas.py` from the hero turnaround: do not edit by hand.
 * `HERO_SHAPE`: rings [y, cx, hw, cz, hd] in world units (soles at 0, facing +Z, A-pose as in the picture), which place the joints and the
 * wardrobe; `strips` place each piece's paint in `public/textures/hero-atlas.webp` (atlas pixels, y down).
 * `HERO_GRIDS`: the body itself, piece by piece: rows x cols points (tenths of a millimetre), and their place on the strip (s across, t down).
 * In the picture's own words "right" is the hero's right: the -X side here.
 */
export const HERO_SHAPE = {json.dumps(shape, separators=(',', ':'))} as const;

export interface HeroGrid {{ name: string; part: 'head' | 'torso' | 'hips' | 'arm' | 'leg' | 'shoe' | 'id'; strip: string; rows: number; cols: number; flip: boolean; lock: boolean; thin: boolean; s: number[]; t: number[]; p: number[] }}
export const HERO_GRIDS: HeroGrid[] = {json.dumps(grids, separators=(',', ':'))};
"""
with open(OUT_TS, 'w', newline='\n') as f:
    f.write(ts)
tris = sum(2 * (g['rows'] - 1) * g['cols'] for g in grids)
print('atlas', os.path.getsize(OUT_TEX), 'bytes; shape', os.path.getsize(OUT_TS), 'bytes; triangles about', tris)
