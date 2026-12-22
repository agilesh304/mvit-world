"""
Records the Beta reels' raw frames in a headless Chromium, one page a shot, the page's clock stepped by hand (`clock.js`), so every frame
is exactly 1/fps after the last however slow the machine is. Each frame gives a 1080 x 1920 JPEG, a half-size PNG of its depth and the
riders' mask (src/reel/passes.ts) and its camera. They are packed into plain zips of PART frames as they come: a run that is cut off
carries on from its last zip.

  python capture.py --dist dist --out packs --reel santa            every shot of a reel
  python capture.py --url https://preview.example.pages.dev ...     a deployed build instead of a folder
  python capture.py --dist dist --reel santa --stills 0:1.2,3:1.8   single frames (shot:seconds) into --out, no zips

The page must be a build that has `?reel=` (src/reel/), on any host but the live site.
"""
import argparse
import base64
import functools
import http.server
import json
import os
import re
import sys
import threading
import time
import urllib.request
import zipfile

W, H = 1080, 1920
PART = 90
HERE = os.path.dirname(os.path.abspath(__file__))


def clock_file():
    """The stepped clock: beside this file in Colab, the trailer's own in the repo"""
    for p in (os.path.join(HERE, 'clock.js'), os.path.join(HERE, '..', 'trailer', 'clock.js')):
        if os.path.exists(p):
            return p
    sys.exit('clock.js is missing')


class Site(http.server.SimpleHTTPRequestHandler):
    """The built game: unknown paths give its page, as Cloudflare Pages does"""
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'}

    def send_head(self):
        if not os.path.exists(self.translate_path(self.path)):
            self.path = '/index.html'
        return super().send_head()

    def log_message(self, *_):
        pass


def serve(dist):
    if not os.path.exists(os.path.join(dist, 'index.html')):
        sys.exit(f'No build in {dist}')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Site, directory=dist))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/'


# Which way Chromium reaches a GPU differs by machine: the first that answers with real hardware wins, software drawing is the last resort
COMMON = ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb']
WAYS = [
    ('vulkan', 'chromium', ['--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface']),
    ('egl', 'chromium', ['--use-gl=angle', '--use-angle=gl-egl']),
    ('egl-shell', None, ['--use-gl=angle', '--use-angle=gl-egl']),
    ('software', None, ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
]
if os.name == 'nt':
    WAYS = [('edge', 'msedge', ['--use-angle=d3d11'])]
RENDERER = """() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return '';
  gl.clearColor(1, 0.5, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); const px = new Uint8Array(4); gl.readPixels(9, 9, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (px[0] !== 255 || !px[1]) return '';
  const x = gl.getExtension('WEBGL_debug_renderer_info'); return String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); }"""


def launch(p, first=0):
    """(browser, the renderer's name, whether it is a real GPU, which way it was), from WAYS[first] on"""
    for i, (name, channel, args) in enumerate(WAYS[first:], first):
        browser = None
        try:
            browser = p.chromium.launch(channel=channel, headless=True, args=COMMON + args, timeout=60000)
            page = browser.new_page()
            what = page.evaluate(RENDERER)
            page.close()
            hard = bool(what) and not re.search(r'swiftshader|llvmpipe|software|basic render', what, re.I)
            print(f'  WebGL by {name}: {what or "none"}', flush=True)
            if hard or (what and i == len(WAYS) - 1):
                if not hard:
                    print('  NO GPU: drawn in software, which takes hours. Better: frame packs filmed on another computer (cell 5 says how)', flush=True)
                return browser, what, hard, i
        except Exception as e:  # this way does not start here: the next one
            print(f'  WebGL by {name}: did not start ({str(e).splitlines()[0][:110]})', flush=True)
        if browser:
            browser.close()
    sys.exit('No WebGL in this Chromium at all: use frame packs recorded elsewhere (see the notebook, CAPTURE = "packs")')


def open_shot(browser, base, reel, shot, ss, hard, extra=''):
    """A page standing at the shot's first frame, its clock held"""
    context = browser.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1)
    context.add_init_script(path=clock_file())
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    slow = 1 if hard else 6
    page.goto(f'{base}?reel={reel}&shot={shot}&ss={ss}{extra}', wait_until='load', timeout=180000 * slow)
    try:
        page.wait_for_function('() => !!window.__reel && !!window.__cine', timeout=180000 * slow, polling=250)
    except Exception:
        sys.exit(f'This build has no ?reel= in it (or the page failed: {errors[:1]}). Use the branch chore/mvit-beta-christmas-reels')
    # the player stands at the shot's own spot (the shadows are drawn round them), then every material has compiled
    page.wait_for_function(
        """() => { const [x, z] = new URLSearchParams(location.search).get('at').split(',').map(Number); const p = window.__cine.player();
        return Math.hypot(p[0] - x, p[2] - z) < 2.5 && !document.querySelector('#boot:not(.boot-out)'); }""", timeout=120000 * slow, polling=250)
    page.wait_for_load_state('networkidle', timeout=120000 * slow)  # the season, the effects and the reel are chunks of their own
    page.wait_for_timeout(5000 if hard else 20000)
    page.evaluate('() => window.__vt.hold()')
    # a second on the first frame: shadows, the palette and the exposure settle
    for _ in range(24 if hard else 6):
        page.evaluate('() => { window.__reel.at(0); window.__vt.step(1000 / 24); }')
    # and nothing is recorded until the picture is really there: on a cold machine the last pieces come in now (real time passes between tries)
    for n in range(60):
        if not page.evaluate('() => { window.__vt.step(1000 / 24); return window.__reel.grab(108, 192, 0.5).blank; }'):
            break
        page.wait_for_timeout(1000)
    else:
        raise RuntimeError(f'the picture stays black {errors[:2]}')
    if n:
        print(f'    the first picture took {n} s more to come', flush=True)
    return context, page, errors


GRAB = """([t, ms, w, h, q, shot]) => { window.__reel.at(t, shot); window.__vt.step(ms); let got = window.__reel.grab(w, h, q);
  for (let i = 0; i < 6 && got.blank; i++) { window.__vt.step(0); got = window.__reel.grab(w, h, q); }
  if (got.blank) throw new Error('the GPU handed over a black picture'); return got; }"""


def write(path, data):
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)


def info(browser, base, reel, ss, hard):
    context, page, _ = open_shot(browser, base, reel, 0, ss, hard)
    shots = page.evaluate('() => { const r = window.__reel; return { shots: r.shots, handle: r.handle, dissolve: r.dissolve, depthFar: r.depthFar }; }')
    context.close()
    return shots


def build_id(base):
    """The build's entry bundle: frames of another build are never mixed in"""
    html = urllib.request.urlopen(urllib.request.Request(base, headers={'User-Agent': 'reel-capture'}), timeout=60).read().decode('utf8', 'replace')
    m = re.search(r'/assets/(index-[\w-]+)\.js', html)
    return m.group(1) if m else 'unknown'


def again(work, tries=3):
    """A GPU process that fell over (the first page compiles every shader at once) comes back on a new page; what was saved is kept"""
    for n in range(tries):
        try:
            return work()
        except Exception as e:
            if n == tries - 1:
                raise
            print(f'  once more ({str(e).splitlines()[0][:140]})', flush=True)
            time.sleep(3)


def film(browser, base, reel, i, shot, ss, hard, fps, parts, pack):
    """One shot, from the first pack that is not there yet"""
    todo = [q for q in parts if not os.path.exists(pack(q[0]))]
    if not todo:
        return
    t0 = time.time()
    context, page, errors = open_shot(browser, base, reel, i, ss, hard)
    try:
        if todo[0][0]:
            page.evaluate('() => window.__reel.blind(true)')
            for n in range(todo[0][0]):
                page.evaluate('([t, ms]) => { window.__reel.at(t); window.__vt.step(ms); }', [n / fps, 1000 / fps])
            page.evaluate('() => window.__reel.blind(false)')
        for a, b in parts[parts.index(todo[0]):]:
            tmp = pack(a) + '.part'
            metas = []
            with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_STORED) as z:
                for n in range(a, b):
                    got = page.evaluate(GRAB, [n / fps, 1000 / fps, W, H, 0.96, i])
                    z.writestr(f'{n:05d}.jpg', base64.b64decode(got['beauty']))
                    z.writestr(f'{n:05d}.png', base64.b64decode(got['depth']))
                    metas.append(got['meta'])
                z.writestr('meta.json', json.dumps({'first': a, 'frames': metas}))
            os.replace(tmp, pack(a))
            print(f'  {reel} {shot["id"]}: {b}/{parts[-1][1]} frames, {(time.time() - t0) / (b - todo[0][0]):.2f} s a frame', flush=True)
        if errors:
            print(f'    page errors: {errors[:2]}')
    finally:
        context.close()


def capture(args):
    from playwright.sync_api import sync_playwright
    base = args.url.rstrip('/') + '/' if args.url else serve(args.dist)
    os.makedirs(args.out, exist_ok=True)
    first = 0
    while True:  # a way that starts but then fails on the real scene: the next one carries on from the packs that are there
        with sync_playwright() as p:
            browser, renderer, hard, way = launch(p, first)
            try:
                return record(browser, renderer, hard, base, build_id(base), args)
            except Exception as e:
                if way == len(WAYS) - 1:
                    raise
                print(f'  {WAYS[way][0]} does not hold ({str(e).splitlines()[0][:140]}): the next way', flush=True)
                first = way + 1


def record(browser, renderer, hard, base, build, args):
    """Every shot of the reel, or the stills asked for"""
    fps = args.fps or (60 if hard else 30)
    ss = args.ss or (1.5 if hard else 1)
    if args.stills:
        # all from one page (the shadows stand where the first shot's do): quick, for looking, not for the film
        specs = [(int(s), float(t)) for s, t in (q.split(':') for q in args.stills.split(','))]

        def stills():
            context, page, errors = open_shot(browser, base, args.reel, specs[0][0], ss, hard, args.extra)
            try:
                while specs:
                    shot, t = specs[0]
                    t0 = time.time()
                    name = os.path.join(args.out, f'{args.reel}-{shot}-{t:.2f}')
                    got = page.evaluate(GRAB, [t, 100, W, H, 0.95, shot])
                    write(name + '.jpg', base64.b64decode(got['beauty']))
                    write(name + '.png', base64.b64decode(got['depth']))
                    write(name + '.json', json.dumps(got['meta']).encode())
                    write(name + '.next.json', json.dumps(page.evaluate(GRAB, [t + 1 / 60, 1000 / 60, W >> 3, H >> 3, 0.5, shot])['meta']).encode())
                    print(f'  {name}: {time.time() - t0:.0f} s {errors[:2] or ""}', flush=True)
                    specs.pop(0)
            finally:
                context.close()
        again(stills)
        return browser.close()

    plan = os.path.join(args.out, f'{args.reel}.json')
    old = json.load(open(plan)) if os.path.exists(plan) else {}
    want = {'reel': args.reel, 'build': build, 'fps': fps, 'width': W, 'height': H}
    if {k: old.get(k) for k in want} != want:
        if old:
            print(f'  the packs there are of another build or frame rate ({old.get("build")}, {old.get("fps")} fps): recording again')
        for f in os.listdir(args.out):
            if re.fullmatch(rf'{args.reel}_\d+_\w+_p\d+\.zip', f):
                os.remove(os.path.join(args.out, f))
        old = {**want, **again(lambda: info(browser, base, args.reel, ss, hard)), 'renderer': renderer, 'ss': ss}
        write(plan, json.dumps(old, indent=1).encode())
    for i, shot in enumerate(old['shots']):
        total = int(round((shot['len'] + old['handle']) * fps))
        parts = [(k, min(total, k + PART)) for k in range(0, total, PART)]
        pack = lambda k: os.path.join(args.out, f'{args.reel}_{i}_{shot["id"]}_p{k // PART:02d}.zip')
        if all(os.path.exists(pack(q[0])) for q in parts):
            print(f'  {args.reel} {shot["id"]}: kept', flush=True)
            continue
        again(lambda: film(browser, base, args.reel, i, shot, ss, hard, fps, parts, pack))
    browser.close()


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('--reel', required=True, choices=['santa', 'xmas'])
    a.add_argument('--dist', default='dist')
    a.add_argument('--url', default='')
    a.add_argument('--out', required=True)
    a.add_argument('--fps', type=int, default=0, help='0: 60 on a GPU, 30 in software')
    a.add_argument('--ss', type=float, default=0, help='drawn this many times larger; 0: 1.5 on a GPU, 1 in software')
    a.add_argument('--stills', default='')
    a.add_argument('--extra', default='', help='more address params, for look-dev')
    capture(a.parse_args())
