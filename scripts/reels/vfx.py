"""
The film's look, on the GPU (PyTorch; the CPU runs it too, slowly). For every recorded frame, with its depth, its riders' mask and its
camera: focus (a real circle of confusion, highlights opening into discs), motion blur from the exact motion of each point between
frames, haze lit by the red tower, the tree and Santa's headlight, snow that is really in the campus (each flake a point in the world,
behind and in front of things), glow, a warm-against-cool grade and grain.

  python vfx.py --packs packs --out graded --reel santa
  python vfx.py --still santa-1-1.20 --out .                     one still of capture.py's (its .jpg, .png and .json)
"""
import argparse
import concurrent.futures as cf
import glob
import json
import math
import os
import sys
import time
import zipfile

import cv2
import numpy as np
import torch
import torch.nn.functional as F

from common import H, W, settings, video_writer

DEV = 'cuda' if torch.cuda.is_available() else 'cpu'
LUMA = torch.tensor([0.2126, 0.7152, 0.0722], device=DEV).view(1, 3, 1, 1)
TOWER = (0.0, 8.5, -18.2)
TREE = (33.8, 3.6, -6.9)


def rgb(r, g, b):
    return torch.tensor([r, g, b], device=DEV, dtype=torch.float32).view(1, 3, 1, 1)


def smooth(a, b, x):
    k = ((x - a) / (b - a)).clamp(0, 1)
    return k * k * (3 - 2 * k)


def resize(x, h, w):
    return F.interpolate(x, size=(h, w), mode='bilinear', align_corners=False)


def blur(x, sigma):
    r = max(1, int(math.ceil(sigma * 2.6)))
    k = torch.exp(-0.5 * (torch.arange(-r, r + 1, device=DEV, dtype=torch.float32) / sigma) ** 2)
    k = (k / k.sum()).repeat(x.shape[1], 1, 1)
    x = F.conv2d(F.pad(x, (r, r, 0, 0), mode='replicate'), k[:, :, None, :], groups=x.shape[1])
    return F.conv2d(F.pad(x, (0, 0, r, r), mode='replicate'), k[:, :, :, None], groups=x.shape[1])


class Grid:
    """Pixel centres at one size: -1..1 for sampling, and the camera's own x and y (up)"""
    def __init__(self, h, w):
        ys, xs = torch.meshgrid(torch.arange(h, device=DEV) + 0.5, torch.arange(w, device=DEV) + 0.5, indexing='ij')
        self.h, self.w = h, w
        self.x = xs / w * 2 - 1
        self.y = ys / h * 2 - 1
        self.at = torch.stack([self.x, self.y], -1)[None]

    def sample(self, img, dx, dy):
        """`img` read `dx`, `dy` pixels away (of this grid's size)"""
        off = torch.stack([dx * 2 / self.w, dy * 2 / self.h], -1)
        return F.grid_sample(img, self.at + off, mode='bilinear', padding_mode='border', align_corners=False)


FULL, QUARTER = Grid(H, W), Grid(H // 4, W // 4)
SOFT = torch.rand(1, 1, H, W, device=DEV, generator=torch.Generator(DEV).manual_seed(3))


class Camera:
    def __init__(self, meta):
        m = lambda k: torch.tensor(np.array(meta[k], dtype=np.float64).reshape(4, 4).T.astype(np.float32), device=DEV)
        self.world, self.proj = m('world'), m('projection')
        self.view_proj = self.proj @ torch.linalg.inv(self.world)
        self.pos = self.world[:3, 3]
        self.focal = float(self.proj[1, 1]) * H / 2  # pixels
        self.focus = float(meta['focus'])
        self.clock = float(meta['clock'])  # the film's time, slow where the shot is: the snow falls by it
        self.santa = None if meta['santa'] is None else torch.tensor(meta['santa'], device=DEV, dtype=torch.float32)
        self.lamp = None if meta['lamp'] is None else torch.tensor(meta['lamp'], device=DEV, dtype=torch.float32)

    def rays(self, g):
        """World directions through a grid's pixels, one unit deep"""
        d = torch.stack([g.x / self.proj[0, 0], -g.y / self.proj[1, 1], -torch.ones_like(g.x)], -1)
        return d @ self.world[:3, :3].T

    def project(self, p):
        """World points to pixels of the full frame, and how deep they lie"""
        q = p @ self.view_proj[:3, :3].T + self.view_proj[:3, 3]
        w = p @ self.view_proj[3, :3] + self.view_proj[3, 3]
        s = w.clamp(min=1e-3)
        return (q[..., 0] / s + 1) * W / 2, (1 - q[..., 1] / s) * H / 2, w


def heading(prev, cam, nxt):
    """Which way the headlight points: where he goes"""
    a, b = (prev or cam).santa, (nxt or cam).santa
    if cam.lamp is None or a is None or b is None or float((b - a).norm()) < 1e-4:
        return None
    d = (b - a) / (b - a).norm() + torch.tensor([0.0, -0.075, 0.0], device=DEV)
    return d / d.norm()


def light_at(p, cam, ahead):
    """The light the haze and the flakes catch at world points (..., 3): the tower's lit storeys, the tree, the headlight's cone"""
    r = (torch.hypot(p[..., 0] - TOWER[0], p[..., 2] - TOWER[2]) - 4.3).clamp(min=0)
    storeys = smooth(-3, 2, p[..., 1]) * (1 - smooth(15, 24, p[..., 1]))
    tower = storeys / (1 + 0.16 * r * r)
    tree = 1 / (1 + 0.30 * ((p - torch.tensor(TREE, device=DEV)) ** 2).sum(-1))
    warm = torch.tensor([1.0, 0.60, 0.27], device=DEV)
    out = (tower * 0.75 + tree * 1.0)[..., None] * warm
    if ahead is not None:
        v = p - cam.lamp
        d = v.norm(dim=-1).clamp(min=1e-3)
        cone = smooth(0.955, 0.995, (v * ahead).sum(-1) / d) / (1 + 0.045 * d * d)
        out = out + cone[..., None] * torch.tensor([1.0, 0.84, 0.56], device=DEV) * 3.2
    return out


class Haze:
    """Low haze in slow drifts, walked through along every pixel's ray at a quarter of the size"""
    STEPS = 14

    def __init__(self):
        g = torch.Generator(DEV).manual_seed(11)
        n = sum(F.interpolate(torch.rand(1, 1, s, s, s, device=DEV, generator=g), size=(48, 48, 48), mode='trilinear', align_corners=False) * a for s, a in ((6, 0.55), (12, 0.3), (24, 0.15)))
        self.noise = (n - n.min()) / (n.max() - n.min())

    def __call__(self, cam, depth, t, ahead, amount):
        rays = cam.rays(QUARTER)
        z = F.interpolate(depth, size=(QUARTER.h, QUARTER.w), mode='nearest')[0, 0].clamp(max=70)
        jitter = SOFT[0, 0, :QUARTER.h, :QUARTER.w]
        glow = torch.zeros(QUARTER.h, QUARTER.w, 3, device=DEV)
        clear = torch.ones(QUARTER.h, QUARTER.w, device=DEV)
        edge = [(i / self.STEPS) ** 1.7 for i in range(self.STEPS + 1)]
        for a, b in zip(edge, edge[1:]):
            s = z * (a + (b - a) * jitter)
            p = cam.pos + rays * s[..., None]
            q = p * torch.tensor([1 / 26, 1 / 11, 1 / 26], device=DEV) + torch.tensor([t * 0.012, -t * 0.006, t * 0.008], device=DEV)
            q = 1 - ((q % 2) - 1).abs()  # there and back: no seam where the pattern repeats
            n = F.grid_sample(self.noise, (q * 2 - 1).view(1, 1, QUARTER.h, QUARTER.w, 3), align_corners=False)[0, 0, 0]
            thick = torch.exp(-p[..., 1].clamp(min=0) / 3.4) * (0.2 + 1.6 * n * n) * 0.0105 * amount * z * (b - a)
            glow += (clear * thick)[..., None] * (light_at(p, cam, ahead) * 1.7 + torch.tensor([0.012, 0.045, 0.12], device=DEV))
            clear = clear * torch.exp(-thick)
        both = blur(torch.cat([glow.permute(2, 0, 1), clear[None]])[None], 1.6)
        both = resize(both, H, W)
        return both[:, :3], both[:, 3:]


class Snow:
    """
    Flakes that live in the world round the lens (a box they wrap round in, so there is always the same snow however far the lens goes):
    the many small ones, and a few close to the glass that melt into discs. Each is drawn where it is, unless something stands before it.
    """
    def __init__(self, amount):
        g = torch.Generator('cpu').manual_seed(24)
        def layer(n, box, size, fall):
            n = max(1, int(n * amount))
            r = torch.rand(n, 8, generator=g).to(DEV)
            return {'box': torch.tensor(box, device=DEV), 'at': r[:, :3], 'size': size[0] + (size[1] - size[0]) * r[:, 3] ** 2, 'fall': fall[0] + (fall[1] - fall[0]) * r[:, 4], 'phase': r[:, 5:7] * 6.2832, 'light': 0.5 + 0.7 * r[:, 7]}
        self.layers = [
            layer(5200, (46.0, 20.0, 46.0), (0.016, 0.034), (0.9, 1.5)),
            layer(1500, (17.0, 10.0, 17.0), (0.010, 0.022), (0.8, 1.4)),
            layer(150, (4.6, 5.4, 4.6), (0.007, 0.013), (0.6, 1.0)),
        ]
        r = 4
        ys, xs = torch.meshgrid(torch.arange(-r, r + 1, device=DEV), torch.arange(-r, r + 1, device=DEV), indexing='ij')
        self.dx, self.dy = xs.flatten(), ys.flatten()

    def where(self, l, t, middle):
        """Every flake's place at time `t`, wrapped round `middle`"""
        p = l['at'] * l['box']
        sway = torch.stack([torch.sin(t * 0.9 + l['phase'][:, 0]) * 0.35 + t * 0.55, -l['fall'] * t, torch.cos(t * 0.7 + l['phase'][:, 1]) * 0.35 + t * 0.2], -1)
        return ((p + sway - middle) % l['box']) - l['box'] / 2 + middle

    def draw(self, cam, nxt, depth, t, dt, shutter, ahead):
        canvas = torch.zeros(3, H * W, device=DEV)
        big = []
        for l in self.layers:
            middle = cam.pos + cam.world[:3, :3] @ torch.tensor([0.0, 0.0, -1.0], device=DEV) * float(l['box'][2]) * 0.46
            p = self.where(l, t, middle)
            x, y, z = cam.project(p)
            # where the same flake is as the shutter closes, seen by the lens as it then stands
            q = p + (self.where(l, t + 1e-2, middle) - p).clamp(-0.05, 0.05) * (dt * shutter / 1e-2)
            pos1 = cam.pos + ((nxt.pos - cam.pos) * shutter if nxt else 0)
            x1, y1, _ = cam.project(q - (pos1 - cam.pos))
            keep = (z > 0.25) & (x > -80) & (x < W + 80) & (y > -80) & (y < H + 80)
            if not bool(keep.any()):
                continue
            p, x, y, z, x1, y1 = p[keep], x[keep], y[keep], z[keep], x1[keep], y1[keep]
            ix, iy = x.long().clamp(0, W - 1), y.long().clamp(0, H - 1)
            seen = smooth(-0.25, 0.1, depth[0, 0][iy, ix] - z) * smooth(0.02, 0.6, p[:, 1])
            size = l['size'][keep] * cam.focal / z
            coc = (min(30.0, 62.0 / max(cam.focus, 2.0)) * (1 - cam.focus / z).abs()).clamp(max=46)
            r = torch.sqrt((size * 0.55) ** 2 + coc ** 2 + 0.55 ** 2)
            tone = light_at(p, cam, ahead) * 2.2 + torch.tensor([0.30, 0.40, 0.56], device=DEV)
            # the same light however far it spreads, a little kinder to the big soft ones or they would vanish
            power = seen * l['light'][keep] * (size * 0.55 + 0.35) ** 2 / r ** 1.65
            small = r <= 2.6
            n = 3
            for k in range(n):
                s = (k + 0.5) / n
                a, b = x[small] + (x1 - x)[small].clamp(-60, 60) * s, y[small] + (y1 - y)[small].clamp(-60, 60) * s
                px = a.floor()[:, None] + self.dx
                py = b.floor()[:, None] + self.dy
                d2 = (px + 0.5 - a[:, None]) ** 2 + (py + 0.5 - b[:, None]) ** 2
                w = torch.exp(-d2 / (r[small][:, None] ** 2)) * power[small][:, None] * (0.9 / n)
                inside = (px >= 0) & (px < W) & (py >= 0) & (py < H)
                at = (py.clamp(0, H - 1) * W + px.clamp(0, W - 1)).long()[inside]
                for c in range(3):
                    canvas[c].index_add_(0, at, (w * tone[small][:, c:c + 1])[inside])
            wide = ~small
            for (a, b, c, d), one in zip(torch.stack([(x + x1) / 2, (y + y1) / 2, r, power], 1)[wide].tolist(), tone[wide]):
                big.append((a, b, c, d, one))
        out = canvas.view(1, 3, H, W)
        for x, y, r, power, tone in big:
            if power < 1e-3:
                continue
            m = int(r * 1.25) + 2
            x0, x1, y0, y1 = max(0, int(x) - m), min(W, int(x) + m), max(0, int(y) - m), min(H, int(y) + m)
            if x0 >= x1 or y0 >= y1:
                continue
            d = torch.hypot(FULL.x[y0:y1, x0:x1] * W / 2 + W / 2 - x, FULL.y[y0:y1, x0:x1] * H / 2 + H / 2 - y) / r
            disc = (1 - smooth(0.82, 1.1, d)) * (0.72 + 0.4 * d * d)  # a lens's disc: a brighter rim
            out[0, :, y0:y1, x0:x1] += tone[:, None, None] * disc * min(power, 0.5)
        return out


class Look:
    def __init__(self, o, fps):
        self.o, self.fps = o, fps
        self.haze, self.snow = Haze(), Snow(o['snow'])
        ang = torch.arange(30, device=DEV) * 2.39996
        rad = torch.sqrt((torch.arange(30, device=DEV) + 0.5) / 30)
        self.disc = torch.stack([torch.cos(ang) * rad, torch.sin(ang) * rad, rad], -1).tolist()

    def focus(self, x, depth, cam):
        reach = min(17.0, 58.0 / max(cam.focus, 2.0)) * self.o['depth_of_field']
        if reach < 0.8:
            return x
        coc = (reach * (1 - cam.focus / depth).abs() - 0.7).clamp(0, reach * 1.25)
        both = torch.cat([x, coc, depth.clamp(max=300)], 1)
        total, weight = both[:, :3].clone(), torch.ones_like(coc)
        near = depth
        for dx, dy, r in self.disc:
            s = FULL.sample(both, coc[0, 0] * dx, coc[0, 0] * dy)
            # a sharp thing never smears over the soft ground behind it: a sample counts if its own disc reaches here, or it lies behind
            w = torch.maximum(smooth(0.6, 1.0, s[:, 3:4] / (coc * r + 0.4)), (s[:, 4:5] > near * 0.96).float())
            total += s[:, :3] * w
            weight += w
        return torch.lerp(x, total / weight, smooth(0.2, 1.0, coc))

    def motion(self, x, depth, mask, cam, prev, nxt):
        shutter = self.o['shutter_seconds'] * self.fps
        if shutter <= 0 or (prev is None and nxt is None):
            return x
        z = F.interpolate(depth, size=(QUARTER.h, QUARTER.w), mode='nearest')[0, 0]
        m = (F.interpolate(mask, size=(QUARTER.h, QUARTER.w), mode='nearest')[0, 0] > 0.5)[..., None]
        p = cam.pos + cam.rays(QUARTER) * z[..., None]
        ends = []
        for other in (prev or cam, nxt or cam):
            # the riders carry their own points along; everything else stands still in the world
            q = p if cam.santa is None or other.santa is None else torch.where(m, p + (other.santa - cam.santa), p)
            ends.append(other.project(q)[:2])
        span = 2.0 if prev is not None and nxt is not None else 1.0
        v = torch.stack([(ends[1][0] - ends[0][0]) / span, (ends[1][1] - ends[0][1]) / span])[None] * shutter
        length = v.norm(dim=1, keepdim=True)
        v = v * (length.clamp(max=74) / length.clamp(min=1e-4))
        if float(length.max()) < 0.8:
            return x
        v = resize(v, H, W)
        total, weight = torch.zeros_like(x), torch.zeros_like(mask)
        both = torch.cat([x, mask], 1)
        n = 17
        for i in range(n):
            s = (i + SOFT[0, 0]) / n - 0.5
            q = FULL.sample(both, v[0, 0] * s, v[0, 1] * s)
            w = 1 - (q[:, 3:4] - mask).clamp(0, 1)  # the world behind never picks the riders up
            total += q[:, :3] * w
            weight += w
        return torch.where(weight > 0.5, total / weight.clamp(min=0.5), x)

    def glow(self, x):
        bright = x * smooth(0.55, 1.3, (x * LUMA).sum(1, keepdim=True) + 0.35 * (x[:, :1] - x[:, 2:3]).clamp(min=0))
        out = torch.zeros_like(x)
        level = bright
        for i, (a, tint) in enumerate([(0.26, (1, 0.93, 0.82)), (0.22, (1, 0.86, 0.66)), (0.17, (1, 0.76, 0.48)), (0.13, (1, 0.66, 0.38)), (0.10, (1, 0.58, 0.34))]):
            level = blur(F.avg_pool2d(level, 2), 2.0)
            out += resize(level, H, W) * rgb(*tint) * a
        return out * self.o['glow']

    def grade(self, x):
        k = self.o['grade']
        y = (x * LUMA).sum(1, keepdim=True)
        x = torch.lerp(y, x, 1 + 0.16 * k)
        dark = 1 - smooth(0.02, 0.32, y)
        light = smooth(0.18, 0.85, y)
        x = x * (1 + k * (dark * rgb(-0.04, 0.02, 0.10) + light * rgb(0.06, 0.005, -0.09)))
        x = x + k * dark * rgb(0.0, 0.0016, 0.0040)
        # to the screen: a soft shoulder, then a little more bite in the middle
        x = x.clamp(min=0)
        x = torch.where(x > 0.72, 0.72 + 0.28 * torch.tanh((x - 0.72) / 0.34), x)
        s = x.clamp(0, 1) ** (1 / 2.2)
        s = torch.lerp(s, s * s * (3 - 2 * s), 0.24 * k)
        far = torch.hypot(FULL.x * 0.72, FULL.y * 0.86)
        return s * (1 - 0.17 * k * smooth(0.55, 1.25, far))

    def __call__(self, image, depth, mask, cam, prev, nxt, t):
        """One frame: `image` (1, 3, H, W) as recorded, 0..1; `depth` and `mask` at half size"""
        ahead = heading(prev, cam, nxt)
        z = F.interpolate(depth, size=(H, W), mode='nearest')
        m = resize(mask, H, W)
        x = image ** 2.2
        x = x + 1.4 * smooth(0.72, 1.0, x) * x  # what the screen clipped shines again
        x = self.focus(x, z, cam)
        x = self.motion(x, z, m, cam, prev, nxt)
        if self.o['haze'] > 0:
            lit, clear = self.haze(cam, depth, t, ahead, self.o['haze'])
            x = x * clear + lit
        if self.o['snow'] > 0:
            x = x + self.snow.draw(cam, nxt, z, t, nxt.clock - cam.clock if nxt else 0.4 / self.fps, self.o['shutter_seconds'] * self.fps, ahead)
        x = x + self.glow(x)
        return self.grade(x)

    def grain(self, s, n):
        """Film grain, softened a touch, strongest in the middle tones; it also keeps the night sky from banding"""
        g = torch.randn(1, 1, H, W, device=DEV, generator=torch.Generator(DEV).manual_seed(1000 + n))
        g = 0.62 * g + 0.95 * blur(g, 0.8)
        y = (s * LUMA).sum(1, keepdim=True)
        return s + g * (0.003 + 0.0085 * self.o['grain'] * (4 * y * (1 - y)).clamp(0.18, 1))


def unpack(jpg, png, far):
    img = cv2.cvtColor(cv2.imdecode(np.frombuffer(jpg, np.uint8), cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
    p = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_COLOR)  # B mask, G low bits, R high bits
    code = p[:, :, 2].astype(np.float32) * 16 + p[:, :, 1].astype(np.float32) / 16
    return img, np.exp2(code / 4095 * math.log2(1 + far)) - 1, p[:, :, 0].astype(np.float32) / 255


def upload(frame):
    img, depth, mask = frame
    return (torch.from_numpy(img).to(DEV).permute(2, 0, 1)[None].float() / 255,
            torch.from_numpy(depth).to(DEV)[None, None].clamp(min=0.05), torch.from_numpy(mask).to(DEV)[None, None])


def to_bytes(s):
    return (s[0].clamp(0, 1) * 255 + 0.5).byte().permute(1, 2, 0).contiguous().cpu().numpy()


def between(a, b):
    """The frame half way between two (30 to 60 fps): dense optical flow both ways, each picture carried half of it, the two laid together"""
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    small = [cv2.cvtColor(cv2.resize(i, (W // 2, H // 2), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY) for i in (a, b)]
    up = lambda f: resize(torch.from_numpy(f).to(DEV).permute(2, 0, 1)[None], H, W) * 2
    f, g = up(dis.calc(small[0], small[1], None)), up(dis.calc(small[1], small[0], None))
    ta, tb = (torch.from_numpy(i).to(DEV).permute(2, 0, 1)[None].float() / 255 for i in (a, b))
    return (FULL.sample(ta, -f[0, 0] / 2, -f[0, 1] / 2) + FULL.sample(tb, -g[0, 0] / 2, -g[0, 1] / 2)) / 2


def shot_frames(packs, reel, i, shot):
    """(every frame's camera, a generator of the frames), read a few ahead by other threads"""
    files = sorted(glob.glob(os.path.join(packs, f'{reel}_{i}_{shot}_p*.zip')))
    metas = []
    for f in files:
        with zipfile.ZipFile(f) as z:
            metas += json.loads(z.read('meta.json'))['frames']

    def frames(far):
        with cf.ThreadPoolExecutor(4) as pool:
            for f in files:
                with zipfile.ZipFile(f) as z:
                    names = sorted(n for n in z.namelist() if n.endswith('.jpg'))
                    queue = []
                    for n in names:
                        queue.append(pool.submit(unpack, z.read(n), z.read(n[:-4] + '.png'), far))
                        if len(queue) > 6:
                            yield queue.pop(0).result()
                    for q in queue:
                        yield q.result()
    return metas, frames


@torch.inference_mode()
def main():
    a = argparse.ArgumentParser()
    a.add_argument('--packs')
    a.add_argument('--out', required=True)
    a.add_argument('--reel')
    a.add_argument('--still', default='')
    a = a.parse_args()
    o = settings()['look']
    print(f'  drawing on the {torch.cuda.get_device_name() if DEV == "cuda" else "CPU (slow: choose a GPU runtime)"}', flush=True)
    os.makedirs(a.out, exist_ok=True)
    if a.still:
        meta = json.load(open(a.still + '.json'))
        cam = Camera(meta)
        prev = nxt = None
        if os.path.exists(a.still + '.next.json'):
            nxt = Camera(json.load(open(a.still + '.next.json')))
        look = Look(o, 60)
        s = look(*upload(unpack(open(a.still + '.jpg', 'rb').read(), open(a.still + '.png', 'rb').read(), 900)), cam, prev, nxt, cam.clock + 20)
        path = os.path.join(a.out, os.path.basename(a.still) + '-look.png')
        cv2.imwrite(path, cv2.cvtColor(to_bytes(look.grain(s, 0)), cv2.COLOR_RGB2BGR))
        return print('  wrote', path)

    plan = json.load(open(os.path.join(a.packs, f'{a.reel}.json')))
    double = plan['fps'] == 30 and o['smooth_30_to_60']
    fps = plan['fps'] * (2 if double else 1)
    stamp = json.dumps({'look': o, 'build': plan['build'], 'fps': fps}, sort_keys=True)
    look = Look(o, plan['fps'])
    for i, shot in enumerate(plan['shots']):
        path = os.path.join(a.out, f'{a.reel}_{i}_{shot["id"]}.mp4')
        note = path[:-4] + '.json'
        if os.path.exists(path) and os.path.exists(note) and open(note).read() == stamp:
            print(f'  {a.reel} {shot["id"]}: kept', flush=True)
            continue
        metas, frames = shot_frames(a.packs, a.reel, i, shot['id'])
        want = int(round((shot['len'] + plan['handle']) * plan['fps']))
        if len(metas) < want:
            sys.exit(f'{a.reel} {shot["id"]}: {len(metas)} of {want} frames are there. Run the capture cell again, it carries on')
        cams = [Camera(m) for m in metas]
        write, close = video_writer(path, fps)
        t0, last = time.time(), None
        for n, frame in enumerate(frames(plan['depthFar'])):
            s = look(*upload(frame), cams[n], cams[n - 1] if n else None, cams[n + 1] if n + 1 < len(cams) else None, 20 + i * 9 + cams[n].clock)
            if double:
                now = to_bytes(s)
                if last is not None:
                    write(to_bytes(look.grain(between(last, now), 2 * n - 1)).tobytes())
                last = now
            write(to_bytes(look.grain(s, 2 * n)).tobytes())
            if n % 60 == 59 or n + 1 == len(cams):
                print(f'  {a.reel} {shot["id"]}: {n + 1}/{len(cams)}, {(time.time() - t0) / (n + 1):.2f} s a frame', flush=True)
        if double:
            write(to_bytes(look.grain(s, 2 * n + 1)).tobytes())
        close()
        with open(note, 'w') as f:
            f.write(stamp)


if __name__ == '__main__':
    main()
