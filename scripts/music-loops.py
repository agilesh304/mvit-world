"""
Cuts the soundtrack's seamless loops from the full-length tracks (the raw files stay in tmp_audio/, never committed):

  python scripts/music-loops.py            # writes public/audio/{day,night,chase}.mp3 and prints the loop points for musicManifest.ts

For each track:
  1. the tempo from its onset envelope (a comb over the beat's harmonics), so the loop is a whole number of 4-bar phrases;
  2. the loop's two ends by self-similarity: for a start A at a beat inside the track's full section and a length of N bars, the end B
     within half a beat of A + N bars whose surroundings (4 s before, 4 s after, 24 bands) look most like A's, then sample-exact by
     cross-correlating the waveforms around them;
  3. the body x[A:B], its first 0.25 s crossfaded with x[B:B+0.25] (raised cosine), so the end runs into the start as the song would;
  4. the file: the body's last PAD seconds, the body, its first PAD seconds. Any loop start within the pads loops seamlessly, so a
     decoder that keeps or trims an mp3's encoder delay (some tens of ms) changes nothing: the engine plays [PAD, PAD + body);
  5. loudness: ffmpeg's loudnorm in two passes (linear) to -16 LUFS, true peak -1.5 dB, then mp3 (libmp3lame CBR, 44.1 kHz stereo).

Needs ffmpeg on the PATH and numpy.
"""
import json
import os
import subprocess
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'tmp_audio')
OUT = os.path.join(ROOT, 'public', 'audio')
SR = 48000
PAD = 0.2
XF = 0.25

# name: (raw file, tempo search range in BPM, lengths in bars to try, where the full section is (s), bitrate)
TRACKS = {
    'day': ('track3-day.mp3', (93.0, 97.0), (16, 20), (14, 150), '96k'),
    'night': ('track2-night.mp3', (91.0, 95.0), (16, 20), (14, 160), '96k'),
    'chase': ('track1-chase.mp3', (125.5, 128.5), (16, 24), (14, 150), '112k'),  # 127 BPM: its 4-bar phrase repeats every 7.56 s
}


def load(path, sr=SR, mono=False):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1' if mono else '2', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)
    return x if mono else x.reshape(-1, 2)


def spectrogram(mono, sr, hop, n=2048):
    frames = np.lib.stride_tricks.sliding_window_view(mono, n)[::hop] * np.hanning(n)
    mag = np.abs(np.fft.rfft(frames, axis=1))
    f = np.fft.rfftfreq(n, 1 / sr)
    edges = np.geomspace(40, 11000, 25)
    bands = np.stack([mag[:, (f >= lo) & (f < hi)].sum(1) for lo, hi in zip(edges[:-1], edges[1:])], 1)
    return np.log1p(10 * bands), f


def onset(logb):
    flux = np.maximum(0, np.diff(logb, axis=0)).sum(1)
    flux = flux - np.convolve(flux, np.ones(32) / 32, 'same')
    return np.maximum(flux, 0)


def tempo(env, fps, lo, hi):
    t = np.arange(len(env)) / fps
    best = (0, lo)
    for bpm in np.arange(lo, hi, 0.01):
        f = bpm / 60
        s = sum(abs((env * np.exp(2j * np.pi * t * f * k / 4)).sum()) for k in (1, 2, 4, 8, 16)) / env.sum()
        best = max(best, (s, bpm))
    bpm = best[1]
    phase = (np.angle((env * np.exp(2j * np.pi * t * bpm / 60)).sum()) / (2 * np.pi) * 60 / bpm) % (60 / bpm)
    return bpm, phase


def cut(name):
    raw, (lo, hi), bars_options, (sec_lo, sec_hi), rate = TRACKS[name]
    x = load(os.path.join(RAW, raw))
    mono = x.mean(1)
    hop = 480  # 10 ms
    fps = SR / hop
    logb, _ = spectrogram(mono[::2], SR // 2, hop // 2, 1024)
    env = onset(logb)
    bpm, phase = tempo(env, fps, lo, hi)
    beat = 60 / bpm
    bar = 4 * beat
    # context vectors: 4 s either side, every 50 ms, each band level-normalised
    ctx = np.arange(-400, 400, 5)
    z = (logb - logb.mean(0)) / (logb.std(0) + 1e-6)
    best = None
    beats = np.arange(phase + sec_lo, sec_hi, beat)
    for n in bars_options:
        length = n * bar
        for a_t in beats:
            if a_t + length + 6 > len(mono) / SR or a_t + length > sec_hi + 30:
                continue
            a = int(round(a_t * fps))
            va = z[a + ctx].ravel()
            b0 = int(round((a_t + length) * fps))
            cands = range(b0 - int(beat / 2 * fps), b0 + int(beat / 2 * fps) + 1)
            vb = np.stack([z[b + ctx].ravel() for b in cands])
            sims = vb @ va / (np.linalg.norm(vb, axis=1) * np.linalg.norm(va) + 1e-9)
            k = int(np.argmax(sims))
            score = sims[k] + 0.004 * n  # a longer loop repeats less: worth a little similarity
            if best is None or score > best[0]:
                best = (score, sims[k], a, list(cands)[k], n)
    _, sim, a, b, n = best
    # sample-exact: cross-correlate 120 ms around the two ends (±12 ms)
    A, B = a * hop, b * hop
    w, lag = int(0.12 * SR), int(0.012 * SR)
    ref = mono[A:A + w]
    scores = [np.dot(ref, mono[B + d:B + d + w]) / (np.linalg.norm(mono[B + d:B + d + w]) + 1e-9) for d in range(-lag, lag + 1)]
    B += int(np.argmax(scores)) - lag
    body = x[A:B].copy()
    xf = int(XF * SR)
    ramp = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, xf))[:, None]
    body[:xf] = x[A:A + xf] * ramp + x[B:B + xf] * (1 - ramp)
    pad = int(PAD * SR)
    loop = np.concatenate([body[-pad:], body, body[:pad]])
    seam = float(np.abs(np.diff(np.concatenate([body[-64:], body[:64]]), axis=0)).max())
    os.makedirs(OUT, exist_ok=True)
    wav = os.path.join(RAW, f'_{name}.f32')
    loop.astype(np.float32).tofile(wav)
    src = ['-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', wav]
    measure = subprocess.run(['ffmpeg', '-hide_banner', *src, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
                             capture_output=True, text=True, check=True).stderr
    m = json.loads(measure[measure.rindex('{'):measure.rindex('}') + 1])
    af = ('loudnorm=I=-16:TP=-1.5:LRA=11:linear=true:'
          f"measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}")
    mp3 = os.path.join(OUT, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *src, '-af', af, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', rate, mp3], check=True)
    os.remove(wav)
    return {
        'name': name, 'file': f'/audio/{name}.mp3', 'bytes': os.path.getsize(mp3), 'bpm': round(bpm, 2), 'bars': n,
        'from': round(A / SR, 3), 'to': round(B / SR, 3), 'loopStart': PAD, 'loopEnd': round(PAD + (B - A) / SR, 4),
        'similarity': round(float(sim), 3), 'seamStep': round(seam, 4), 'inputLUFS': m['input_i'], 'kbps': rate,
    }


if __name__ == '__main__':
    for track in sys.argv[1:] or TRACKS:
        print(json.dumps(cut(track)))
