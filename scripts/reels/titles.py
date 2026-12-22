"""
The words. Chromium sets every line (its HarfBuzz shapes the Tamil properly) as a picture with a clear background, in open fonts fetched
from Google Fonts' own repository; encode.py moves them. No line may leave Instagram's safe area: a long one is set smaller, and one that
still does not fit stops here with its name.

  python titles.py --sound sound --fonts fonts --out titles --reel santa
"""
import argparse
import html
import json
import os
import sys
import urllib.parse
import urllib.request

from common import H, SAFE, W, settings

SOURCE = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
FONTS = {
    'sofia-italic.ttf': 'sofiasansextracondensed/SofiaSansExtraCondensed-Italic[wght].ttf',
    'sofia.ttf': 'sofiasansextracondensed/SofiaSansExtraCondensed[wght].ttf',
    'rozha.ttf': 'rozhaone/RozhaOne-Regular.ttf',
    'bricolage.ttf': 'bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf',
    'tamil.ttf': 'notosanstamil/NotoSansTamil[wdth,wght].ttf',
}
PAD = 30

CSS = """
@font-face { font-family: Ride; src: url(FONTS/sofia-italic.ttf); font-weight: 100 1000; font-style: italic; }
@font-face { font-family: Ride; src: url(FONTS/sofia.ttf); font-weight: 100 1000; font-style: normal; }
@font-face { font-family: Wish; src: url(FONTS/rozha.ttf); }
@font-face { font-family: Plain; src: url(FONTS/bricolage.ttf); font-weight: 200 800; }
@font-face { font-family: Tamil; src: url(FONTS/tamil.ttf); font-weight: 100 900; }
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 1080px; height: 1920px; background: transparent; overflow: hidden; -webkit-font-smoothing: antialiased; }
.block { position: absolute; display: flex; flex-direction: column; }
.left { left: 60px; width: 900px; align-items: flex-start; }
.mid { left: 120px; width: 840px; align-items: center; text-align: center; }
.line { white-space: pre; width: max-content; }
.mid .line { margin: 0 auto; }
.head { padding: 0 18px 0 9px; /* the slant leans out of its box */ font: italic 900 290px/0.79 Ride, Tamil; letter-spacing: -0.012em; color: #fff3da; }
.head .line:last-child:not(:first-child) { color: #ffc64b; }
.pill { font: 800 41px/1 Ride, Tamil; letter-spacing: 0.075em; color: #fff3da; background: #a3172e; padding: 13px 22px 12px; border-radius: 9px; }
.call { padding: 0 18px 0 9px; font: italic 900 250px/0.8 Ride, Tamil; letter-spacing: -0.012em; color: #fff3da; }
.note { font: 800 72px/1 Ride, Tamil; letter-spacing: 0.16em; color: #ffc64b; margin: 26px 0 40px; }
.plate { font: 850 118px/1 Ride, Tamil; letter-spacing: 0.004em; color: #8d1226; background: #fff3da; padding: 19px 34px 25px; border-radius: 16px; }
.wish .line { font: 400 212px/1.0 Wish, Tamil; color: #fff1d2; letter-spacing: -0.006em; } /* every line as wide as the block */
.tamil { font: 600 58px/1.35 Tamil, Plain; color: #ffce6b; margin-top: 34px; }
.invite { font: 650 84px/1.15 Plain, Tamil; font-stretch: 88%; color: #fff1d2; letter-spacing: -0.012em; }
.address { font: 700 72px/1 Plain, Tamil; font-stretch: 90%; letter-spacing: -0.006em; color: #8d1226; background: #fff1d2; padding: 26px 42px 29px; border-radius: 999px; margin-top: 34px; }
.teaser { font: 600 38px/1.2 Plain, Tamil; color: #ffce6b; letter-spacing: 0.01em; }
"""
# a block's lines are all set in one size, the largest that its widest line and its height allow; the wish sets each line to the full width
FIT = """() => { for (const l of document.querySelectorAll('.wish .line')) { let size = parseFloat(getComputedStyle(l).fontSize);
  while (l.getBoundingClientRect().width > l.parentElement.parentElement.clientWidth && size > 20) l.style.fontSize = (size -= 1) + 'px'; }
  for (const b of document.querySelectorAll('.block > *')) { const lines = [...b.querySelectorAll('.line')]; const wide = b.parentElement.clientWidth;
  let size = parseFloat(getComputedStyle(b).fontSize); const pad = () => { const c = getComputedStyle(b); return parseFloat(c.paddingLeft) + parseFloat(c.paddingRight); };
  const over = () => Math.max(...lines.map((l) => l.getBoundingClientRect().width)) + pad() > wide || (b.dataset.high && b.getBoundingClientRect().height > b.dataset.high);
  while (over() && size > 20) b.style.fontSize = (size -= 1) + 'px'; } }"""


def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    for name, path in FONTS.items():
        to = os.path.join(folder, name)
        if not os.path.exists(to):
            with urllib.request.urlopen(SOURCE + urllib.parse.quote(path), timeout=60) as r:
                data = r.read()
            with open(to + '.part', 'wb') as f:
                f.write(data)
            os.replace(to + '.part', to)


def on_beat(beats, t, late=0.45):
    """The first beat from `t` on, if one comes soon enough"""
    return next((b for b in beats if t - 0.03 <= b <= t + late), t)


def script(reel, cut, words):
    """(blocks of HTML, when each part shows): the parts are (name, class, text, at, out, move, one picture a line)"""
    c, beats, end = cut['cuts'], cut['beats'], cut['cuts'][-1] + 1
    if reel == 'santa':
        blocks = [('left', 160, [('badge', 'pill', words['badge'], 0.45, c[-2], 'wipe', None)]),
                  ('left', 256, [('hook', 'head', words['hook'], [-0.2, 0.05], c[1], 'rise', 600)])]
        for i, text in enumerate(words['features']):
            n = len(text.split('\n'))
            at, t = [], c[i + 1]
            for _ in range(n):  # a line a beat, all of them up in time to be read
                at.append(min(on_beat(beats, t), c[i + 1] + 1.3))
                t = at[-1] + 0.36
            blocks.append(('left', 256, [(f'feature{i}', 'head', text, at, c[i + 2], 'rise', 640)]))
        t = [on_beat(beats, c[-2] + d) for d in (0.0, 0.7, 1.25)]
        blocks.append(('mid', 176, [('call', 'call', words['call'], [t[0], t[0] + 0.12], end, 'rise', 430), ('note', 'note', words['note'], t[1], end, 'wipe', None), ('url', 'plate', words['url'], t[2], end, 'pop', None)]))
        return blocks
    turn = c[1]
    blocks = [('mid', 268, [('wish', 'wish', words['wish'], [0.5, 1.2], turn - 0.15, 'bloom', None)])]
    if words['tamil_on']:
        blocks[0][2].append(('tamil', 'tamil', words['tamil'], 2.5, turn - 0.05, 'bloom', None))
    blocks.append(('mid', 330, [('invite', 'invite', words['invite'], turn + 0.55, end, 'bloom', None), ('address', 'address', words['url'], turn + 1.15, end, 'bloom', None)]))
    if words['teaser_on']:
        blocks.append(('mid', 1600, [('teaser', 'teaser', words['teaser'], turn + 2.2, end, 'bloom', None)]))
    return blocks


def main():
    from playwright.sync_api import sync_playwright
    a = argparse.ArgumentParser()
    a.add_argument('--sound', required=True)
    a.add_argument('--fonts', default='fonts')
    a.add_argument('--out', required=True)
    a.add_argument('--reel', required=True)
    a = a.parse_args()
    cut = json.load(open(os.path.join(a.sound, f'{a.reel}.json')))
    fetch(a.fonts)
    os.makedirs(a.out, exist_ok=True)
    blocks = script(a.reel, cut, settings()['words'][a.reel])
    body, parts = [], []
    for where, top, items in blocks:
        inner = ''
        for name, style, text, at, out, move, high in items:
            lines = text.split('\n')
            inner += f'<div class="{style}" id="{name}"' + (f' data-high="{high}"' if high else '') + '>' + ''.join(f'<div class="line">{html.escape(l)}</div>' for l in lines) + '</div>'
            if isinstance(at, list):  # a picture a line, each with its own time (more lines than times: the same step on)
                step = at[1] - at[0] if len(at) > 1 else 0.3
                times = [at[i] if i < len(at) else at[-1] + step * (i - len(at) + 1) for i in range(len(lines))]
                parts += [(f'{name}-{i}', f'#{name} .line:nth-child({i + 1})', t, out, move) for i, t in enumerate(times)]
            else:
                parts.append((name, f'#{name}', at, out, move))
        body.append(f'<div class="block {where}" style="top:{top}px">{inner}</div>')
    folder = 'file:///' + os.path.abspath(a.fonts).replace('\\', '/').lstrip('/')
    page_file = os.path.join(os.path.abspath(a.out), f'{a.reel}.html')
    with open(page_file, 'w', encoding='utf8') as f:
        f.write(f'<!doctype html><meta charset="utf8"><style>{CSS.replace("FONTS", folder)}</style>{"".join(body)}')
    made = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel='msedge' if os.name == 'nt' else None)
        page = browser.new_page(viewport={'width': W, 'height': H})
        page.goto('file:///' + page_file.replace('\\', '/').lstrip('/'))
        page.evaluate('() => document.fonts.ready')
        missing = page.evaluate("() => [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family)")
        if missing:
            sys.exit(f'These fonts did not load: {missing}')
        page.evaluate(FIT)
        page.add_style_tag(content='.block * { visibility: hidden; } .show, .show * { visibility: visible !important; }')
        faults = []
        for name, find, at, out, move in parts:
            box = page.evaluate("""(q) => { for (const e of document.querySelectorAll('.show')) e.classList.remove('show'); const e = document.querySelector(q); e.classList.add('show'); const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }""", find)
            x0, y0, x1, y1 = int(box[0]) - PAD, int(box[1]) - PAD, int(box[2] + 1) + PAD, int(box[3] + 1) + PAD
            x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
            page.screenshot(path=os.path.join(a.out, f'{a.reel}-{name}.png'), omit_background=True, clip={'x': x0, 'y': y0, 'width': x1 - x0, 'height': y1 - y0})
            made.append({'name': name, 'x': x0, 'y': y0, 'at': at, 'out': out, 'move': move})
        browser.close()
    # judged by the ink itself, not by the boxes round it
    import cv2
    import numpy as np
    for m in made:
        ink = np.argwhere(cv2.imread(os.path.join(a.out, f'{a.reel}-{m["name"]}.png'), cv2.IMREAD_UNCHANGED)[:, :, 3] > 24)
        if not len(ink):
            sys.exit(f'{m["name"]} came out empty')
        (y0, x0), (y1, x1) = ink.min(0), ink.max(0)
        m['ink'] = [int(m['x'] + x0), int(m['y'] + y0), int(m['x'] + x1), int(m['y'] + y1)]
        if m['ink'][0] < SAFE['left'] - 2 or m['ink'][1] < SAFE['top'] or m['ink'][2] > SAFE['right'] or m['ink'][3] > SAFE['bottom']:
            faults.append(f'{m["name"]} {m["ink"]}')
    if faults:
        sys.exit(f'Out of the safe area ({SAFE}): {"; ".join(faults)}. Make those lines shorter in the config cell')
    json.dump(made, open(os.path.join(a.out, f'{a.reel}.json'), 'w'), indent=1)
    box = [min(m['ink'][0] for m in made), min(m['ink'][1] for m in made), max(m['ink'][2] for m in made), max(m['ink'][3] for m in made)]
    print(f'  {a.reel}: {len(made)} pieces of type, all inside {box} (safe: {list(SAFE.values())})')


if __name__ == '__main__':
    main()
