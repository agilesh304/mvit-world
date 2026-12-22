"""
Writes mvit_beta_christmas_reels.ipynb from the scripts beside it, so the notebook needs no other file. Run it after any change here;
`npm run verify` fails while the two differ.

  python scripts/reels/build_notebook.py
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
BOOK = os.path.join(HERE, 'mvit_beta_christmas_reels.ipynb')
SCRIPTS = ['common.py', 'clock.js', 'capture.py', 'vfx.py', 'sound.py', 'titles.py', 'encode.py', 'cycles_snow.py']


def source(name):
    path = os.path.join(HERE, '..', 'trailer', name) if name == 'clock.js' else os.path.join(HERE, name)
    with open(path, encoding='utf8', newline='') as f:
        return f.read().replace('\r\n', '\n').rstrip()


INTRO = """# MVIT World Beta: two Christmas reels

**Santa Ride** (about 17 s) and **Merry Christmas** (about 13 s), 1080 x 1920 at 60 frames a second, filmed in the real MVIT World Beta campus and finished on this GPU.

1. **Runtime > Change runtime type > T4 GPU.**
2. Optional: put your songs into the Drive folder `MyDrive/MVIT_Beta_Reels/` as `santa_bgm.mp3` and `xmas_bgm.mp3`. The cuts then move onto their beats. Without them a small built-in carol plays.
3. **Runtime > Run all**, and allow Google Drive when it asks.

The two finished films land in `MyDrive/MVIT_Beta_Reels/`. Every step is saved there as it goes (about 2 GB, in `packs` and `graded`; delete those two folders once the films are done). If Colab disconnects, press **Run all** again: it carries on where it stopped.

**To change the words:** edit the `words` in cell 2, run that cell, then run cell 7. Nothing is filmed again."""

START = """import json, os, shutil, subprocess, sys, urllib.request

gpu = subprocess.run(['nvidia-smi', '--query-gpu=name,memory.total,driver_version', '--format=csv,noheader'], capture_output=True, text=True) if shutil.which('nvidia-smi') else None
print('GPU:', gpu.stdout.strip() if gpu and gpu.returncode == 0 else 'NONE. Runtime > Change runtime type > T4 GPU, or everything below takes hours')

from google.colab import drive
drive.mount('/content/drive')
os.makedirs('/content/reels', exist_ok=True)
sys.path.insert(0, '/content/reels')


def run(script, *args):
    \"\"\"Runs one of the scripts below with its lines shown as they come; a failure stops Run all\"\"\"
    p = subprocess.Popen([sys.executable, '-u', f'/content/reels/{script}', *map(str, args)], cwd='/content/reels', stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
    for line in p.stdout:
        print(line, end='')
    if p.wait():
        raise RuntimeError(f'{script} stopped: the lines above say why')


def config():
    \"\"\"The settings as cell 2 has them now, and the Drive folders\"\"\"
    import importlib
    import config as c
    c = importlib.reload(c).CONFIG
    folders = {n: os.path.join(c['drive'], n) for n in ('packs', 'graded', 'sound', 'titles', 'cycles', 'cache')}
    for f in folders.values():
        os.makedirs(f, exist_ok=True)
    return c, folders"""

INSTALL = """%%bash
set -e
export DEBIAN_FRONTEND=noninteractive
apt-get -qq update >/dev/null
apt-get -qq install -y ffmpeg libvulkan1 libegl1 libgl1 libgles2 xz-utils >/dev/null
pip -q install playwright librosa scipy
python -c 'import cv2' 2>/dev/null || pip -q install opencv-python-headless
python -m playwright install --with-deps chromium >/dev/null
# lets a browser without a screen find the NVIDIA driver (EGL, and Vulkan)
mkdir -p /usr/share/glvnd/egl_vendor.d /etc/vulkan/icd.d
echo '{"file_format_version": "1.0.0", "ICD": {"library_path": "libEGL_nvidia.so.0"}}' > /usr/share/glvnd/egl_vendor.d/10_nvidia.json
[ -e /usr/share/vulkan/icd.d/nvidia_icd.json ] || echo '{"file_format_version": "1.0.0", "ICD": {"library_path": "libGLX_nvidia.so.0", "api_version": "1.3.0"}}' > /etc/vulkan/icd.d/nvidia_icd.json
[ -d /usr/lib64-nvidia ] && ldconfig /usr/lib64-nvidia || true
# the game builds with Node 22.19 or newer
if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 19) ? 0 : 1)' 2>/dev/null; then
  curl -fsSL https://nodejs.org/dist/v22.24.0/node-v22.24.0-linux-x64.tar.xz | tar xJ -C /usr/local --strip-components=1
fi
echo "node $(node -v), $(ffmpeg -version | head -1 | cut -d' ' -f1-3)"
"""

CAPTURE = """C, D = config()
film, dist, live = C['capture'], '/content/dist', 'https://mvit-world.pages.dev'
where = []


def sh(command, **more):
    r = subprocess.run(command, shell=True, capture_output=True, text=True, **more)
    if r.returncode:
        raise RuntimeError(f'{command}\\n{(r.stdout + r.stderr)[-3000:]}')
    return r.stdout


def unpack(z):
    shutil.rmtree(dist, ignore_errors=True)
    shutil.unpack_archive(z, dist)
    if not os.path.exists(f'{dist}/index.html') and os.path.exists(f'{dist}/dist/index.html'):  # zipped with its folder
        shutil.move(f'{dist}/dist', dist + '-in'); shutil.rmtree(dist); shutil.move(dist + '-in', dist)


if film['from'] == 'build':
    commit = sh(f"git ls-remote {film['repo']} refs/heads/{film['branch']}").split()
    if not commit:
        raise RuntimeError(f"There is no branch {film['branch']} in {film['repo']}")
    kept = f"{D['cache']}/dist-{commit[0][:10]}.zip"
    if not os.path.exists(kept):
        print('building the game (about 3 minutes)')
        sh(f"rm -rf /content/game && git clone -q --depth 1 -b {film['branch']} {film['repo']} /content/game")
        sh('npm ci --no-audit --no-fund && npx vite build', cwd='/content/game')
        shutil.make_archive('/content/dist-new', 'zip', '/content/game/dist')
        shutil.copy('/content/dist-new.zip', kept)
    unpack(kept)
    where = ['--dist', dist]
elif film['from'] == 'dist':
    unpack(f"{C['drive']}/dist.zip")
    where = ['--dist', dist]
elif film['from'] == 'url':
    where = ['--url', film['url']]
    live = film['url'].rstrip('/')
elif film['from'] != 'packs':
    raise ValueError("capture 'from' is 'build', 'dist', 'url' or 'packs'")

for reel in C['reels']:
    if where:
        run('capture.py', *where, '--out', D['packs'], '--reel', reel, '--fps', film['fps'], '--ss', film['supersample'])
    elif not os.path.exists(f"{D['packs']}/{reel}.json"):
        raise RuntimeError(f"No frame packs for {reel} in {D['packs']}")

# the app's own tracks, should config ask for one
os.makedirs('/content/audio', exist_ok=True)
for reel in C['reels']:
    track = C['music'][f'{reel}_app_track']
    if track and not os.path.exists(f'/content/audio/{track}.mp3'):
        if os.path.exists(f'{dist}/audio/{track}.mp3'):
            shutil.copy(f'{dist}/audio/{track}.mp3', '/content/audio/')
        else:
            with urllib.request.urlopen(urllib.request.Request(f'{live}/audio/{track}.mp3', headers={'User-Agent': 'reel-capture'})) as r, open(f'/content/audio/{track}.mp3', 'wb') as f:
                shutil.copyfileobj(r, f)"""

LOOK = """C, D = config()
for reel in C['reels']:
    run('vfx.py', '--packs', D['packs'], '--out', D['graded'], '--reel', reel)
if C['USE_BLENDER_CYCLES']:
    run('cycles_snow.py', '--out', D['cycles'])"""

EXPORT = """C, D = config()
for reel in C['reels']:
    run('sound.py', '--packs', D['packs'], '--music', C['drive'], '--audio', '/content/audio', '--out', D['sound'], '--reel', reel)
    run('titles.py', '--sound', D['sound'], '--fonts', '/content/fonts', '--out', D['titles'], '--reel', reel)
    run('encode.py', '--graded', D['graded'], '--sound', D['sound'], '--titles', D['titles'], '--out', C['drive'], '--reel', reel, *(['--flakes', D['cycles']] if C['USE_BLENDER_CYCLES'] else []))"""

SHOW = """import base64
from IPython.display import HTML, display
C, D = config()
from encode import FINAL
for reel in C['reels']:
    film = os.path.join(C['drive'], FINAL[reel])
    facts = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_name,width,height,avg_frame_rate,pix_fmt:format=duration,size', '-of', 'json', film], capture_output=True, text=True, check=True).stdout)
    v = facts['streams'][0]
    print(f"{FINAL[reel]}: {v['width']} x {v['height']}, {v['codec_name']} {v['pix_fmt']}, {v['avg_frame_rate']} fps, {float(facts['format']['duration']):.1f} s, {int(facts['format']['size']) / 1e6:.0f} MB")
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', film, '-vf', 'scale=360:-2', '-c:v', 'libx264', '-crf', '27', '-c:a', 'aac', '/content/look.mp4'], check=True)
    display(HTML(f'<video controls loop width="360" src="data:video/mp4;base64,{base64.b64encode(open("/content/look.mp4", "rb").read()).decode()}"></video>'))"""


def main():
    cells = []

    def add(kind, text, **meta):
        cell = {'cell_type': kind, 'id': f'mvit-{len(cells):02d}', 'metadata': meta, 'source': text.rstrip().splitlines(keepends=True)}
        if kind == 'code':
            cell.update(execution_count=None, outputs=[])
        cells.append(cell)
        return cell['id']

    add('markdown', INTRO)
    add('markdown', '## 1. Start: the GPU and your Drive')
    add('code', START)
    add('markdown', '## 2. The words, the music and the look\nThe one block to edit. Run it after a change.')
    add('code', '%%writefile /content/reels/config.py\n' + source('config.py'))
    folded = [add('markdown', '## 3. The scripts (nothing to change here)\nEach cell writes one file. They are the files of `scripts/reels/` in the repo.')]
    for name in SCRIPTS:
        add('code', f'%%writefile /content/reels/{name}\n{source(name)}')
    add('markdown', '## 4. Install (about 3 minutes, once a session)')
    add('code', INSTALL)
    add('markdown', '## 5. Film it in the real campus\nSaved to Drive every 90 frames. The first lines say how Chromium reached the GPU. If they end with `software`, do not wait for it: film the packs on another computer (`python scripts/reels/capture.py --dist dist --out packs --reel santa`), upload the `packs` folder and set `from` to `packs`.')
    add('code', CAPTURE)
    add('markdown', '## 6. The GPU look: snow, haze, glow, focus, motion blur, grade')
    add('code', LOOK)
    add('markdown', '## 7. Titles, cut and export')
    add('code', EXPORT)
    add('markdown', '## 8. Watch them')
    add('code', SHOW)
    book = {'nbformat': 4, 'nbformat_minor': 5, 'metadata': {
        'accelerator': 'GPU', 'colab': {'name': os.path.basename(BOOK), 'provenance': [], 'gpuType': 'T4', 'collapsed_sections': folded},
        'kernelspec': {'name': 'python3', 'display_name': 'Python 3'}, 'language_info': {'name': 'python'}}, 'cells': cells}
    with open(BOOK, 'w', encoding='utf8', newline='\n') as f:
        json.dump(book, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'{BOOK}: {len(cells)} cells, {os.path.getsize(BOOK) / 1024:.0f} KB')


if __name__ == '__main__':
    main()
