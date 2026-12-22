"""
Puts the film together: the graded shots cut on the beats (sound.py), the words moving over them (titles.py), the sound, and the file that
is posted: 1080 x 1920, 60 frames a second, H.264 (the GPU's encoder, else x264 at CRF 17), yuv420p, AAC 192k, faststart.

  python encode.py --graded graded --sound sound --titles titles --out . --reel santa
  python encode.py --still frame.png --shot 3 --t 1.2 ... --out x.jpg      the words over one graded picture, to look at
"""
import argparse
import glob
import itertools
import json
import os
import sys
import time

import cv2
import numpy as np

from common import H, W, video_frames, video_writer

FINAL = {'santa': 'MVIT_World_Beta_Santa_Ride_1080x1920_60fps.mp4', 'xmas': 'MVIT_World_Beta_Merry_Christmas_1080x1920_60fps.mp4'}
NAVY = np.array([5, 9, 30], np.float32)
# the evening deepens a little behind the words: how much, and down to which row
SCRIM = {'santa': (0.50, 1060), 'xmas': (0.26, 1000)}
SOFT = 80


def smooth(k):
    k = min(1.0, max(0.0, k))
    return k * k * (3 - 2 * k)


def out_expo(k):
    return 1.0 if k >= 1 else 1 - 2 ** (-10 * max(0.0, k))


def out_back(k):
    k = min(1.0, max(0.0, k)) - 1
    return 1 + 2.3 * k ** 3 + 1.3 * k ** 2


class Part:
    """One piece of type and its soft shadow"""
    def __init__(self, folder, reel, m):
        rgba = cv2.cvtColor(cv2.imread(os.path.join(folder, f'{reel}-{m["name"]}.png'), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA).astype(np.float32)
        self.a = rgba[:, :, 3:] / 255
        self.rgb = rgba[:, :, :3] * self.a  # premultiplied: it can be moved and blurred without a dark rim
        self.m, self.h, self.w = m, *rgba.shape[:2]
        wide = np.pad(self.a[:, :, 0], SOFT)
        self.shadow = (0.62 * cv2.GaussianBlur(wide, (0, 0), 24) + 0.30 * cv2.GaussianBlur(wide, (0, 0), 6))[:, :, None] * 0.72

    def draw(self, frame, t):
        m = self.m
        k = t - m['at']
        if k < 0 or t >= m['out']:
            return
        rgb, a, x, y, shade, show = self.rgb, self.a, m['x'], m['y'], 1.0, 1.0
        if m['move'] == 'rise':  # up from behind its own line, a touch from the left
            e = out_expo(k / 0.5)
            if e < 1:
                shift = np.float32([[1, 0, -46 * (1 - e)], [0, 1, self.h * 0.96 * (1 - e)]])
                rgb, a = (cv2.warpAffine(i, shift, (self.w, self.h), flags=cv2.INTER_LINEAR).reshape(self.h, self.w, -1) for i in (rgb, a))
            shade = e ** 3
        elif m['move'] == 'wipe':
            e = out_expo(k / 0.6)
            if e < 1:
                edge = np.clip((e * (self.w + 60) - np.arange(self.w, dtype=np.float32)) / 60, 0, 1)[None, :, None]
                rgb, a = rgb * edge, a * edge
            shade = e ** 2
        elif m['move'] == 'pop':
            e = out_back(k / 0.36)
            if k < 0.36:
                s = 0.8 + 0.2 * e
                around = np.float32([[s, 0, self.w / 2 * (1 - s)], [0, s, self.h / 2 * (1 - s)]])
                rgb, a = (cv2.warpAffine(i, around, (self.w, self.h), flags=cv2.INTER_LINEAR).reshape(self.h, self.w, -1) for i in (rgb, a))
            show = shade = smooth(k / 0.12)
        else:  # bloom: out of a blur, like a light coming on; and away again before the picture changes
            e = smooth(k / 1.0)
            show = shade = e * smooth((m['out'] - t) / 0.5)
            blur = 13 * (1 - e) ** 1.5
            if blur > 0.35:
                rgb, a = (cv2.GaussianBlur(i, (0, 0), blur).reshape(self.h, self.w, -1) for i in (rgb, a))
            y += 18 * (1 - e)
        lay(frame, self.shadow * shade, None, x - SOFT, y - SOFT + 5)
        lay(frame, a * show, rgb * show, x, y)


def lay(frame, a, rgb, x, y):
    """`rgb` (premultiplied; None: the shadow's navy) over the frame at x, y; a fraction of a row is kept, so slow moves do not step"""
    y0 = int(np.floor(y))
    if y - y0 > 0.02:
        down = np.float32([[1, 0, 0], [0, 1, y - y0]])
        size = (a.shape[1], a.shape[0] + 1)
        a = cv2.warpAffine(a, down, size).reshape(size[1], size[0], 1)
        rgb = None if rgb is None else cv2.warpAffine(rgb, down, size)
    h, w = a.shape[:2]
    t, l, b, r = max(0, y0), max(0, x), min(len(frame), y0 + h), min(W, x + w)
    if t >= b or l >= r:
        return
    cut = np.s_[t - y0:b - y0, l - x:r - x]
    under = frame[t:b, l:r]
    under[:] = under * (1 - a[cut]) + (NAVY * a[cut] if rgb is None else rgb[cut])


class Words:
    def __init__(self, folder, reel):
        self.parts = [Part(folder, reel, m) for m in json.load(open(os.path.join(folder, f'{reel}.json')))]
        much, last = SCRIM[reel]
        k = np.clip(1 - np.arange(last, dtype=np.float32) / last, 0, 1)
        self.scrim = (much * k * k * (3 - 2 * k))[:, None, None]

    def over(self, rgb, t):
        """The shade and the words over one picture. Only the rows that carry either are worked on"""
        out = rgb.copy()
        n = len(self.scrim)
        on = [p for p in self.parts if p.m['at'] <= t < p.m['out']]
        rows = min(H, max([n] + [int(p.m['y'] + p.h + SOFT + 24) for p in on]))
        frame = rgb[:rows].astype(np.float32)
        frame[:n] += (NAVY - frame[:n]) * self.scrim
        for p in on:
            p.draw(frame, t)
        out[:rows] = np.clip(frame + 0.5, 0, 255).astype(np.uint8)
        return out


def pictures(graded, reel, cut):
    """The film's frames in order: each shot from its first, a dissolve where the reel has one"""
    fps, d = cut['fps'], cut['dissolve']
    files = [sorted(glob.glob(os.path.join(graded, f'{reel}_{i}_*.mp4')))[0] for i in range(len(cut['lengths']))]
    mixed = int(round(d * fps))
    marks = [int(round(c * fps)) for c in cut['cuts']]
    first = [m - (mixed // 2 if i else 0) for i, m in enumerate(marks[:-1])]
    stop = [m + (mixed - mixed // 2 if i < len(marks) - 2 else 0) for i, m in enumerate(marks[1:])]
    readers = [video_frames(f) for f in files]
    held = [None] * len(files)

    def take(i):
        got = next(readers[i], None)
        if got is not None:
            held[i] = got
        if held[i] is None:
            sys.exit(f'{files[i]} is empty')
        return held[i]

    for n in range(marks[-1]):
        on = [i for i in range(len(files)) if first[i] <= n < stop[i]]
        a = take(on[0])
        if len(on) > 1:
            k = smooth((n - first[on[1]] + 0.5) / mixed)
            a = cv2.addWeighted(a, 1 - k, take(on[1]), k, 0)
        yield a


def flakes(folder):
    """Blender's glass snow, if that pass was drawn (cycles_snow.py): a loop of clear pictures laid over the film"""
    files = sorted(glob.glob(os.path.join(folder, '*.png'))) if folder else []
    if not files:
        return None
    loop = [cv2.cvtColor(cv2.imread(f, cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA) for f in files]
    return itertools.cycle(loop)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--graded', default='')
    a.add_argument('--sound', required=True)
    a.add_argument('--titles', required=True)
    a.add_argument('--flakes', default='')
    a.add_argument('--out', required=True)
    a.add_argument('--reel', required=True)
    a.add_argument('--still', default='')
    a.add_argument('--shot', type=int, default=0)
    a.add_argument('--t', type=float, default=0)
    a = a.parse_args()
    cut = json.load(open(os.path.join(a.sound, f'{a.reel}.json')))
    words = Words(a.titles, a.reel)
    if a.still:
        at = cut['cuts'][a.shot] - (cut['dissolve'] / 2 if a.shot else 0) + a.t
        cv2.imwrite(a.out, cv2.cvtColor(words.over(cv2.cvtColor(cv2.imread(a.still), cv2.COLOR_BGR2RGB), at), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 93])
        return print(f'  {a.out}: {at:.2f} s into the film')
    path = os.path.join(a.out, FINAL[a.reel])
    fps, total = cut['fps'], int(round(cut['cuts'][-1] * cut['fps']))
    write, close = video_writer(path, fps, True, ['-i', os.path.join(a.sound, f'{a.reel}.wav')],
                                ['-map', '0:v', '-map', '1:a', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-g', str(fps), '-t', f'{total / fps:.4f}'])
    glass, t0 = flakes(a.flakes), time.time()
    for n, frame in enumerate(pictures(a.graded, a.reel, cut)):
        if glass:
            g = cv2.resize(next(glass), (W, H), interpolation=cv2.INTER_LINEAR).astype(np.float32)
            frame = np.clip(frame * (1 - g[:, :, 3:] / 255) + g[:, :, :3] * (g[:, :, 3:] / 255), 0, 255).astype(np.uint8)
        write(words.over(frame, n / fps).tobytes())
        if n % 240 == 239 or n + 1 == total:
            print(f'  {a.reel}: {n + 1}/{total} frames, {(n + 1) / (time.time() - t0):.0f} a second', flush=True)
    close()
    print(f'  {path}: {os.path.getsize(path) / 1e6:.1f} MB, {total / fps:.2f} s')


if __name__ == '__main__':
    main()
