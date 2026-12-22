"""
The music and the cut. Finds the beats and the drop of the reel's song (librosa), moves each cut onto a beat it can reach without leaving
the film's length, lays whooshes and chimes, and writes sound/<reel>.wav and sound/<reel>.json (cuts, beats, length) for titles and encode.

  python sound.py --packs packs --music /content/drive/MyDrive/MVIT_Beta_Reels --audio dist/audio --out sound --reel santa

The song is <reel>_bgm.mp3 in --music; without one, the app track named in config.py; without that, a carol made here note by note
(Jingle Bells, 1857; Silent Night, 1818), whose beats are known, so nothing has to be guessed.
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np
from scipy import signal

from common import settings

SR = 48000
FPS = 60
LIMITS = {'santa': (15.0, 18.0), 'xmas': (12.0, 15.0)}


# ---- the cut

def lengths(cuts, dissolve):
    """How long each shot is on screen when the pictures change at `cuts` (0 first, the film's end last); a dissolve lies half on either side"""
    n = len(cuts) - 1
    return [cuts[i + 1] - cuts[i] + dissolve / 2 * ((i > 0) + (i < n - 1)) for i in range(n)]


def fit(plan, beats, weight, limits):
    """The cuts: each on the beat that costs the shots least of their own length, strong beats first. No beat in reach: the plain timing"""
    want = [s['len'] for s in plan['shots']]
    d, n = plan['dissolve'], len(want)
    plain = [0.0]
    for i, w in enumerate(want):
        plain.append(plain[-1] + w - d / 2 * ((i > 0) + (i < n - 1)))
    best = [float('inf'), plain]

    def walk(cuts, cost):
        i = len(cuts) - 1
        if cost >= best[0]:
            return
        own = want[i] - d / 2 * ((i > 0) + (i < n - 1))
        if i == n - 1:  # the end needs no beat: the last shot keeps its length, or gives a little so the film keeps to its limits
            end = min(max(cuts[-1] + own, limits[0] + 0.1), limits[1] - 0.1)
            if own - 0.9 <= end - cuts[-1] <= own + plan['handle']:
                c = cost + 2 * (end - cuts[-1] - own) ** 2
                if c < best[0]:
                    best[:] = [c, cuts + [end]]
            return
        t = cuts[-1] + own
        for b, w in zip(beats, weight):
            if t - 0.6 <= b <= t + plan['handle'] - 0.05:
                walk(cuts + [b], cost + (b - t) ** 2 + 0.12 * (1 - w))
        walk(cuts + [t], cost + 0.6)

    walk([0.0], 0.0)
    return [round(c * FPS) / FPS for c in best[1]], plain


def listen(y, sr):
    """Beat times, how strong each is (0..1, the bar's first beat favoured), and the drop, seconds"""
    import librosa
    env = librosa.onset.onset_strength(y=y, sr=sr)
    _, frames = librosa.beat.beat_track(onset_envelope=env, sr=sr, trim=False)
    frames = np.atleast_1d(frames).astype(int)
    if len(frames) < 4:
        raise ValueError('no beat found')
    times = librosa.frames_to_time(frames, sr=sr)
    hit = np.array([env[max(0, f - 2):f + 3].max() for f in frames])
    hit = np.clip(hit / (np.percentile(hit, 95) + 1e-9), 0, 1)
    # the bar: of the four ways to count, the one whose first beats carry the most bass
    low = librosa.onset.onset_strength(y=signal.sosfilt(signal.butter(4, 160, 'low', fs=sr, output='sos'), y).astype(np.float32), sr=sr)
    first = int(np.argmax([np.mean([low[max(0, f - 2):f + 3].max() for f in frames[k::4]]) for k in range(4)]))
    weight = 0.75 * hit + 0.25 * (np.arange(len(frames)) % 4 == first)
    rms = librosa.feature.rms(y=y, frame_length=4096, hop_length=512)[0]
    at = librosa.time_to_frames(times, sr=sr)
    span = int(4 * sr / 512)
    # two seconds in at the least: every song rises out of its own silence
    rise = np.array([rms[a:a + span].mean() - rms[max(0, a - span):a].mean() if span // 2 <= a < len(rms) - span else -1 for a in at])
    return times, weight, float(times[int(np.argmax(rise + 0.05 * rms.max() * (weight > 0.8)))])


def decode(path, start=0.0, seconds=None, rate=SR, channels=2):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{start:.4f}', *(['-t', f'{seconds:.4f}'] if seconds else []), '-i', path, '-f', 'f32le', '-ac', str(channels), '-ar', str(rate), '-'], capture_output=True)
    if r.returncode or not r.stdout:
        raise ValueError(f'{os.path.basename(path)} cannot be read: {r.stderr.decode()[-200:]}')
    return np.frombuffer(r.stdout, np.float32).reshape(-1, channels).copy()


# ---- the carol

NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
# each: beats a minute, beats a bar, the tune (note, beats), the chords (one a bar)
CAROLS = {
    'santa': (126, 4, 'E5 1 E5 1 E5 2 | E5 1 E5 1 E5 2 | E5 1 G5 1 C5 1.5 D5 .5 | E5 4 | F5 1 F5 1 F5 1.5 F5 .5 | F5 1 E5 1 E5 1.5 E5 .5 | G5 1 G5 1 F5 1 D5 1 | C5 4 | C6 4',
              ['C3 E4 G4 C5', 'C3 E4 G4 C5', 'C3 E4 G4 C5', 'A2 E4 A4 C5', 'F2 F4 A4 C5', 'C3 E4 G4 C5', 'G2 F4 G4 B4', 'C3 E4 G4 C5', 'C3 E4 G4 C5']),
    'xmas': (106, 3, 'G4 1.5 A4 .5 G4 1 | E4 3 | G4 1.5 A4 .5 G4 1 | E4 3 | D5 2 D5 1 | B4 3 | C5 2 C5 1 | G4 3 | C5 3',
             ['C3 G3 C4 E4', 'C3 G3 C4 E4', 'C3 G3 C4 E4', 'C3 G3 C4 E4', 'G2 G3 B3 F4', 'G2 G3 B3 D4', 'C3 G3 C4 E4', 'C3 G3 C4 E4', 'C3 G3 C4 E4']),
}


def hz(name):
    return 440 * 2 ** ((NAMES[name[0]] + 12 * int(name[1:]) - 57) / 12)


def decay(n, tau):
    return np.exp(-np.arange(n) / SR / tau)


def bell(f, seconds, bright=1.0):
    """A struck bar (celesta, music box): the modes of a free bar, each dying at its own pace"""
    n = int(SR * seconds)
    t = np.arange(n) / SR
    out = sum(a * np.sin(2 * np.pi * f * k * t) * decay(n, tau) for k, a, tau in ((1, 1, 0.85), (2, 0.22, 0.6), (2.756, 0.24 * bright, 0.28), (5.404, 0.10 * bright, 0.10)) if f * k < 18000)
    return out * np.minimum(1, t / 0.0015)


def pad(f, seconds):
    n = int(SR * seconds)
    t = np.arange(n) / SR
    out = sum(np.sin(2 * np.pi * f * d * k * t + k + d) / k ** 1.9 for d in (0.9965, 1.0035) for k in range(1, 7))
    return out * np.minimum(1, t / 0.25) * np.minimum(1, (seconds - t) / 0.35).clip(0)


def noise_band(n, lo, hi, rng):
    return signal.sosfilt(signal.butter(2, [lo, hi], 'band', fs=SR, output='sos'), rng.standard_normal(n))


def carol(reel, seconds, drums_from):
    """(stereo, beat times, weights): the tune on bells over warm strings; for the ride sleigh bells and drums from the first cut on"""
    bpm, bar, tune, chords = CAROLS[reel]
    beat = 60 / bpm
    rng = np.random.default_rng(25)
    out = np.zeros((int(SR * (seconds + 4)), 2))

    def put(sound, at, gain, pan=0.0):
        a = int(at * SR)
        b = min(len(out), a + len(sound))
        if a < b:
            out[a:b, 0] += sound[:b - a] * gain * np.cos((pan + 1) * np.pi / 4)
            out[a:b, 1] += sound[:b - a] * gain * np.sin((pan + 1) * np.pi / 4)

    ride = reel == 'santa'
    t = 0.0
    for i, (note, beats) in enumerate(zip(*[iter(tune.replace('|', ' ').split())] * 2)):
        f, long = hz(note), max(1.6, float(beats) * beat + 1.2)
        put(bell(f, long), t, 0.30, 0.12 * (-1) ** i)
        put(bell(f * (2 if ride else 0.5), long, 0.6), t, 0.10, -0.25)
        t += float(beats) * beat
    for i, chord in enumerate(chords):
        at, long = i * bar * beat, bar * beat + 0.3
        bass, *upper = chord.split()
        for k, name in enumerate(upper):
            put(pad(hz(name), long), at, 0.045 if ride else 0.06, (k - 1) * 0.55)
        if not ride:
            put(pad(hz(bass), long), at, 0.10)
            for k in range(bar * 2):  # a slow music box under the tune
                put(bell(hz(upper[k % len(upper)]) * 2, 1.4, 0.5), at + k * beat / 2, 0.055, 0.5 * (-1) ** k)
        elif at + long > drums_from:
            for k, step in enumerate((0, 1.5, 2, 3.5)):
                if at + step * beat >= drums_from - 0.02:
                    put(pad(hz(bass), 0.42) * decay(int(SR * 0.42), 0.16) * 3, at + step * beat, 0.16)
    if ride:
        n = int(SR * 0.3)
        tt = np.arange(n) / SR
        shakes = [(sum(np.sin(2 * np.pi * f * tt + p) for f, p in zip(rng.uniform(3200, 9800, 22), rng.uniform(0, 6, 22))) / 22 + 0.25 * noise_band(n, 5000, 12000, rng)) * decay(n, 0.055) for _ in range(4)]
        kick = np.sin(2 * np.pi * np.cumsum(46 + 95 * decay(n, 0.028)) / SR) * decay(n, 0.10)
        snap = noise_band(n, 1100, 4200, rng) * decay(n, 0.045)
        for k in range(int(seconds / beat * 2) + 1):
            at = k * beat / 2
            put(shakes[k % 4], at, 0.5 if k % 2 == 0 else 0.26, 0.3)
            if at >= drums_from - 0.02 and at < seconds - 2.2:
                if k % 2 == 0:
                    put(kick, at, 0.42)
                if k % 4 == 2:
                    put(snap, at, 0.16, -0.1)
    # the hall
    n = int(SR * 1.9)
    hall = np.stack([signal.sosfilt(signal.butter(1, 4200, 'low', fs=SR, output='sos'), rng.standard_normal(n)) * decay(n, 0.42) for _ in range(2)], 1)
    hall /= np.sqrt((hall ** 2).sum(0))
    wet = np.stack([signal.fftconvolve(out[:, c], hall[:, c])[:len(out)] for c in range(2)], 1)
    beats = np.arange(0, seconds + 1, beat)
    return out + 0.55 * wet, beats, np.where(np.arange(len(beats)) % bar == 0, 1.0, 0.45)


# ---- effects

def whoosh(rng, seconds=0.75):
    n = int(SR * seconds)
    k = np.linspace(0, 1, n)
    out = np.zeros(n)
    for lo, hi, at in ((250, 700, 0.42), (600, 1800, 0.56), (1500, 4800, 0.66)):
        out += noise_band(n, lo, hi, rng) * np.exp(-((k - at) / 0.15) ** 2)
    return out / np.abs(out).max()


def effects(out, reel, cuts, gain):
    rng = np.random.default_rng(7)

    def put(sound, at, g, pan=0.0):
        a = max(0, int(at * SR))
        b = min(len(out), a + len(sound))
        if a < b:
            out[a:b, 0] += sound[:b - a] * g * (1 - max(0, pan))
            out[a:b, 1] += sound[:b - a] * g * (1 + min(0, pan))

    if reel == 'santa':
        for i, c in enumerate(cuts[1:-1]):
            put(whoosh(rng), c - 0.42, 0.34 * gain, 0.4 * (-1) ** i)
        notes, at = ('C6', 'E6', 'G6', 'C7'), cuts[-2] + 0.12
    else:
        notes, at = ('G5', 'C6', 'E6', 'G6'), cuts[1] + 0.2
    for i, n in enumerate(notes):
        put(bell(hz(n), 2.2, 0.8), at + i * 0.09, 0.16 * gain, 0.5 * (-1) ** i)


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--packs', required=True)
    a.add_argument('--music', required=True)
    a.add_argument('--audio', default='')
    a.add_argument('--out', required=True)
    a.add_argument('--reel', required=True)
    a = a.parse_args()
    o, reel = settings()['music'], a.reel
    plan = json.load(open(os.path.join(a.packs, f'{reel}.json')))
    limits = LIMITS[reel]
    os.makedirs(a.out, exist_ok=True)
    first = plan['shots'][0]['len'] - plan['dissolve'] / 2
    song = os.path.join(a.music, f'{reel}_bgm.mp3')
    borrowed = o[f'{reel}_app_track']
    if not os.path.exists(song):
        song = os.path.join(a.audio, f'{borrowed}.mp3') if borrowed else ''
        if song and not os.path.exists(song):
            sys.exit(f'The app has no track "{borrowed}": day, night or chase')
    sound = None
    if song:
        try:
            mono = decode(song, rate=22050, channels=1)[:, 0]
            beats, weight, drop = listen(mono, 22050)
            total = len(mono) / 22050
            start = o[f'{reel}_start']
            start = max(0.0, drop - first) if start is None else float(start)
            start = max(0.0, min(start, total - limits[1])) if total > limits[1] else 0.0
            cuts, plain = fit(plan, [b - start for b in beats], weight, limits)
            sound = decode(song, start, cuts[-1] + 1).astype(np.float64)
            if len(sound) < cuts[-1] * SR:
                sound = np.tile(sound, (int(cuts[-1] * SR / len(sound)) + 1, 1))
            beats = [float(b - start) for b in beats]
            name = f'{os.path.basename(song)} from {start:.1f} s, {60 / np.median(np.diff(beats)):.0f} beats a minute, the drop at {drop:.1f} s'
            sound[:int(SR * 0.03)] *= np.linspace(0, 1, int(SR * 0.03))[:, None]
        except Exception as e:  # a song that cannot be used never stops the film
            print(f'  {os.path.basename(song)} is left out ({e}); the built-in carol plays')
            sound = None
    if sound is None:
        bpm, bar, *_ = CAROLS[reel]
        beats = np.arange(0, limits[1] + 1, 60 / bpm)
        cuts, plain = fit(plan, beats, np.where(np.arange(len(beats)) % bar == 0, 1.0, 0.45), limits)
        sound, beats, _ = carol(reel, cuts[-1], cuts[1])
        beats = beats.tolist()
        name = 'the built-in carol'
    out = sound[:int(cuts[-1] * SR)]
    out = out / (np.sqrt((out ** 2).mean()) + 1e-9) * 0.13
    effects(out, reel, cuts, float(o['effects']))
    n = int(SR * (1.1 if reel == 'santa' else 1.8))
    out[-n:] *= (np.cos(np.linspace(0, np.pi, n)) * 0.5 + 0.5)[:, None]
    out = np.tanh(out * 1.15) / 1.15
    lens = lengths(cuts, plan['dissolve'])
    for s, l in zip(plan['shots'], lens):
        assert l <= s['len'] + plan['handle'] + 1e-6, f'{s["id"]} is asked for more than was filmed'
    assert limits[0] <= cuts[-1] <= limits[1], cuts
    path = os.path.join(a.out, f'{reel}.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-c:a', 'pcm_s16le', path], input=out.astype(np.float32).tobytes(), check=True)
    json.dump({'reel': reel, 'fps': FPS, 'cuts': cuts, 'lengths': lens, 'dissolve': plan['dissolve'], 'beats': [round(b, 4) for b in beats if -0.01 <= b <= cuts[-1]], 'music': name}, open(path[:-4] + '.json', 'w'), indent=1)
    print(f'  {reel}: {name}; {cuts[-1]:.2f} s, cuts at {", ".join(f"{c:.2f}" for c in cuts[1:-1])} (plain timing {", ".join(f"{c:.2f}" for c in plain[1:-1])})')


if __name__ == '__main__':
    main()
