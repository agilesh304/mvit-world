"""
Contact sheets of the hero shots (run after `npm run shots -- hero-...`): crops each tmp_shots/<name>.png round the hero, labels it, and
writes tmp_shots/<sheet>.png. Usage: python scripts/hero-sheet.py <sheet> <name> [<name> ...]   (`--box x0,y0,x1,y1` to set the crop)
"""
import sys
import os
from PIL import Image, ImageDraw

args = sys.argv[1:]
box = None
if '--box' in args:
    i = args.index('--box')
    box = tuple(int(v) for v in args[i + 1].split(','))
    del args[i:i + 2]
sheet, names = args[0], args[1:]
tiles = []
for n in names:
    path = os.path.join('tmp_shots', f'{n}.png')
    if not os.path.exists(path):
        continue
    im = Image.open(path).convert('RGB')
    w, h = im.size
    b = box or ((int(w * 0.33), int(h * 0.3), int(w * 0.67), int(h * 0.9)) if w > h else (0, int(h * 0.25), w, int(h * 0.85)))
    im = im.crop(b)
    im = im.resize((int(im.width * 520 / im.height), 520), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 8 + 7 * len(n), 20), fill=(0, 0, 0))
    d.text((5, 4), n, fill=(255, 255, 255))
    tiles.append(im)
cols = min(len(tiles), 4)
rows = (len(tiles) + cols - 1) // cols
tw = max(t.width for t in tiles)
out = Image.new('RGB', (tw * cols, 520 * rows), (20, 20, 24))
for k, t in enumerate(tiles):
    out.paste(t, ((k % cols) * tw, (k // cols) * 520))
out.save(os.path.join('tmp_shots', f'{sheet}.png'))
print(os.path.join('tmp_shots', f'{sheet}.png'), out.size)
