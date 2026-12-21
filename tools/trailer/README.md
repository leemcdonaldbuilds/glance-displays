# Trailer

Builds the launch trailer in `docs/launch/video/` from the storyboard in `docs/launch/trailer-storyboard.md`.

```
cd tools/trailer
npm install                 # once: puppeteer-core, drives the Edge that is already installed
cd ../..
python tools/trailer/build.py            # all four videos and the poster
python tools/trailer/build.py main       # or one of: main, short, square, vertical, poster
```

Needs Node, Microsoft Edge, ffmpeg on PATH and Python with numpy. Frames go to the system temp folder (or `TRAILER_TMP`). The 60 s cut takes a few minutes.

## How it works

- `trailer.html` is one 1920 by 1080 page (any size via `?w=&h=`). It loads the site's drawn animations from `site/anim/` and the demo screenshots from `docs/img/`, plus a few drawings for the opening (the hand behind the monitor, Win+P, the TV and the shared monitor).
- `shots.js` is the edit: when each shot starts, where each animation starts and how fast it plays, and the captions. Change timings there.
- `trailer.js` builds the shots and exposes `seekTrailer(t)`, which draws any moment exactly. Nothing plays in real time.
- `render.mjs` serves the files, opens the page in headless Edge and takes one screenshot a frame (30 fps). `--still 12,30 --out x.png` grabs single frames for checking.
- `audio.py` writes the music bed (sine-wave synth at 110 bpm, no samples) and the app's two-note chime (784 Hz then 1175 Hz) at the switch moments.
- `build.py` runs both and joins them with ffmpeg (H.264 and AAC).

Everything on screen is a drawing of the app or a demo-mode screenshot; the drawn shots carry a "Drawn to show how it works" note.
