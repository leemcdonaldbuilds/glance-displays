"""Builds the trailer videos into docs/launch/video/.

    python tools/trailer/build.py            everything
    python tools/trailer/build.py main       one of: main, nocap, short, square, vertical, poster

Needs Node (npm install in tools/trailer once), Edge, ffmpeg on PATH, Python with numpy, and the
recordings in tools/trailer/capture/ (node tools/trailer/capture.mjs, with the ui dev server up).

Voice: put R4's lines at tools/trailer/voice.wav (main cut, starting at 0 s) and/or
tools/trailer/voice-15s.wav (15 s cut). They are mixed in on rebuild with the music ducked under them.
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

MAIN_CHIMES = '16.0,22.8,25.55,46.75'
SHORT_CHIMES = '6.0,9.7'
# name: (cut, width, height, file, chime times, captions, voice file)
JOBS = {
    'main': ('main', 1920, 1080, 'glance-trailer.mp4', MAIN_CHIMES, True, 'voice.wav'),
    'nocap': ('main', 1920, 1080, 'glance-trailer-nocaptions.mp4', MAIN_CHIMES, False, 'voice.wav'),
    'short': ('short', 1920, 1080, 'glance-trailer-15s.mp4', SHORT_CHIMES, True, 'voice-15s.wav'),
    'square': ('short', 1080, 1080, 'glance-trailer-15s-square.mp4', SHORT_CHIMES, True, 'voice-15s.wav'),
    'vertical': ('short', 1080, 1920, 'glance-trailer-15s-vertical.mp4', SHORT_CHIMES, True, 'voice-15s.wav'),
}
DURATION = {'main': 55, 'short': 15}


def run(*cmd):
    print('>', ' '.join(str(c) for c in cmd))
    subprocess.run([str(c) for c in cmd], check=True)


def build(name):
    cut, w, h, file, chimes, caps, voice = JOBS[name]
    frames = TMP / f'{name}-frames'
    music = TMP / f'{name}-music.wav'
    TMP.mkdir(parents=True, exist_ok=True)
    run('node', HERE / 'render.mjs', '--cut', cut, '--w', w, '--h', h, '--fps', FPS, '--out', frames, '--nocap', '0' if caps else '1')
    run(sys.executable, HERE / 'audio.py', DURATION[cut], music, chimes)
    OUT.mkdir(parents=True, exist_ok=True)
    video = ['-framerate', FPS, '-i', frames / '%05d.jpg']
    enc = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', FPS,
           '-c:a', 'aac', '-b:a', '160k', '-t', DURATION[cut], '-movflags', '+faststart', OUT / file]
    v = HERE / voice
    if v.exists():
        # duck the music under the voice, then lay the voice on top
        mix = ('[2:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[vk][vm];'
               '[1:a][vk]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[bed];'
               '[bed][vm]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.89[a]')
        run('ffmpeg', '-y', '-loglevel', 'error', *video, '-i', music, '-i', v, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', *enc)
    else:
        run('ffmpeg', '-y', '-loglevel', 'error', *video, '-i', music, '-map', '0:v', '-map', '1:a', *enc)


def poster():
    png = TMP / 'poster-full.png'
    TMP.mkdir(parents=True, exist_ok=True)
    run('node', HERE / 'render.mjs', '--cut', 'main', '--still', '17.6', '--out', png)
    run('ffmpeg', '-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=1280:720:flags=lanczos', OUT / 'poster.png')


if __name__ == '__main__':
    todo = sys.argv[1:] or [*JOBS, 'poster']
    for n in todo:
        poster() if n == 'poster' else build(n)
