"""Builds the trailer videos into docs/launch/video/.

    python tools/trailer/build.py            everything
    python tools/trailer/build.py main       only the 60 s cut (also: short, square, vertical, poster)

Needs Node (npm install in tools/trailer once), Edge, ffmpeg on PATH, Python with numpy.
Frames go to a temp folder (TRAILER_TMP, or the system temp).
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / 'docs' / 'launch' / 'video'
TMP = Path(os.environ.get('TRAILER_TMP') or tempfile.gettempdir()) / 'glance-trailer'
FPS = 30

# name: (cut, width, height, file, chime times)
JOBS = {
    'main': ('main', 1920, 1080, 'glance-trailer.mp4', '15.3,27.2'),
    'short': ('short', 1920, 1080, 'glance-trailer-15s.mp4', '3.85,7.8'),
    'square': ('short', 1080, 1080, 'glance-trailer-15s-square.mp4', '3.85,7.8'),
    'vertical': ('short', 1080, 1920, 'glance-trailer-15s-vertical.mp4', '3.85,7.8'),
}
DURATION = {'main': 60, 'short': 15}


def run(*cmd):
    print('>', ' '.join(str(c) for c in cmd))
    subprocess.run([str(c) for c in cmd], check=True)


def build(name):
    cut, w, h, file, chimes = JOBS[name]
    frames = TMP / f'{name}-frames'
    wav = TMP / f'{name}.wav'
    TMP.mkdir(parents=True, exist_ok=True)
    run('node', HERE / 'render.mjs', '--cut', cut, '--w', w, '--h', h, '--fps', FPS, '--out', frames)
    run(sys.executable, HERE / 'audio.py', DURATION[cut], wav, chimes)
    OUT.mkdir(parents=True, exist_ok=True)
    run('ffmpeg', '-y', '-loglevel', 'error', '-framerate', FPS, '-i', frames / '%05d.jpg', '-i', wav,
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', FPS,
        '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', OUT / file)


def poster():
    png = TMP / 'poster-full.png'
    TMP.mkdir(parents=True, exist_ok=True)
    run('node', HERE / 'render.mjs', '--cut', 'main', '--still', '16.2', '--out', png)
    run('ffmpeg', '-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=1280:720:flags=lanczos', OUT / 'poster.png')


if __name__ == '__main__':
    todo = sys.argv[1:] or [*JOBS, 'poster']
    for n in todo:
        poster() if n == 'poster' else build(n)
