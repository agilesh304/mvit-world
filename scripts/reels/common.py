"""What the finishing scripts share: the settings in config.py, and ffmpeg with the GPU's encoder where there is one"""
import functools
import os
import subprocess
import sys

W, H = 1080, 1920
# Instagram's own buttons and captions cover these: no word ever goes there
SAFE = {'left': 60, 'top': 150, 'right': W - 120, 'bottom': H - 250}


def settings():
    """The notebook's config cell (config.py, beside this file)"""
    from config import CONFIG
    return CONFIG


@functools.lru_cache(None)
def has_nvenc():
    """A driver can list NVENC and still refuse a session: try a real frame"""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=320x320:d=0.1:r=30', '-c:v', 'h264_nvenc', '-f', 'null', '-'],
                       capture_output=True)
    return r.returncode == 0


def h264(master):
    """Encoder arguments: `master` for the file that is posted, else the near-lossless step between two cells"""
    if has_nvenc():
        q = ['-rc', 'vbr', '-cq', '17', '-b:v', '0', '-maxrate', '45M', '-bufsize', '90M'] if master else ['-rc', 'constqp', '-qp', '10']
        return ['-c:v', 'h264_nvenc', '-preset', 'p7', '-tune', 'hq', '-profile:v', 'high', *q, '-spatial-aq', '1', '-bf', '2']
    return ['-c:v', 'libx264', *(['-crf', '17', '-preset', 'slow', '-maxrate', '45M', '-bufsize', '90M'] if master else ['-crf', '9', '-preset', 'veryfast']), '-profile:v', 'high']


COLOUR = ['-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
TO_709 = 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int'


def video_writer(path, fps, master=False, extra_in=(), extra_out=()):
    """A pipe that takes raw RGB frames and writes `path` (through a .part name, so a file that is there is whole)"""
    part = f'{os.path.splitext(path)[0]}.part.mp4'
    cmd = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', *extra_in,
           '-vf', TO_709, *h264(master), *COLOUR, *extra_out, '-movflags', '+faststart', part]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    def close():
        p.stdin.close()
        if p.wait() != 0:
            sys.exit(f'ffmpeg could not write {path}')
        os.replace(part, path)
    return p.stdin.write, close


def video_frames(path):
    """The frames of a video, raw RGB arrays, one after another"""
    import numpy as np
    p = subprocess.Popen(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', path, '-vf', 'scale=in_color_matrix=bt709:in_range=tv:out_range=pc', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         stdout=subprocess.PIPE, bufsize=W * H * 3)
    try:
        while True:
            raw = p.stdout.read(W * H * 3)
            if len(raw) < W * H * 3:
                return
            yield np.frombuffer(raw, np.uint8).reshape(H, W, 3)
    finally:
        p.kill()
        p.wait()
