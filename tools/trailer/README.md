# Trailer

Builds the launch trailer in `docs/launch/video/` from `docs/launch/trailer-storyboard.md`, timed to R4's script in `docs/launch/voiceover.md`.

```
cd tools/trailer
npm install                          # once: puppeteer-core, drives the Edge already installed
cd ../../ui && npm run dev           # in another terminal, for the recordings
node tools/trailer/capture.mjs       # records the real interface in demo mode into tools/trailer/capture/
python tools/trailer/build.py        # every video and the poster
python tools/trailer/build.py main   # or one of: main, nocap, short, square, vertical, poster
```

Needs Node, Microsoft Edge, ffmpeg on PATH and Python with numpy. Frames go to the system temp folder (or `TRAILER_TMP`).

## What goes in

- `art/*.png`: the pixel-art scenes, made once with PixelLab in R4's style (344 by 192). Shown at whole-number scales with nearest neighbour only.
- `capture/` (not in git): the real interface, recorded by `capture.mjs`. It opens the app in demo mode (`?demo=home`, `?demo=tv`, and the phone page with a made-up PC), moves a drawn pointer, clicks real buttons and saves Edge's screencast frames with their times. Demo scene photos and screen pictures that are purple are swapped for blue ones in the recording only.
- `shots.js`: the edit. Shot start times, crops and pans, captions.
- `trailer.html`, `trailer.js`, `trailer.css`: one page that can draw any moment exactly (`seekTrailer(t)`); `render.mjs` screenshots it frame by frame at 30 fps. `?nocap=1` leaves out the captions.
- `audio.py`: the music, a quiet chiptune made from square, triangle and noise waves (no samples), plus the app's two-note chime at the switch moments (times in `build.py`).

## Adding R4's voice

Record the lines from `docs/launch/voiceover.md` to the times in its table and save them as `tools/trailer/voice.wav` (main cut, from 0 s) and `tools/trailer/voice-15s.wav` (15 s cut). Rebuild: the voice is mixed on top and the music ducks under it. `glance-trailer-nocaptions.mp4` is the cut to use with a voice.
