# Launch trailer storyboard

A 60 second trailer for Product Hunt (as a YouTube link), the site and YouTube, plus a 15 second cut for X, Bluesky and Mastodon. Sound off is the default on social, so every line of meaning is in the captions. The voice-over is optional; the trailer works without it.

Everything on screen comes from demo mode or the existing site animations. Never record the real desktop.

## Research notes

- **Length.** Product Hunt sets no length limit and treats video as optional. Its own advice is that a quick demo of the product doing its thing works without polish (https://help.producthunt.com/en/articles/17834537-4-build-your-product-page). Launch guides land on 30 to 90 seconds (https://screenhance.com/blog/product-hunt-launch-checklist-2026, https://fliki.ai/blog/how-to-create-a-product-hunt-launch-video). 60 seconds sits in the middle.
- **Structure.** Product Hunt's "5 pro tips" piece: bold hook, the problem and what it costs you, a demo with a specific use case, a call to action (https://producthunt.com/stories/5-pro-tips-for-making-a-great-product-demo-video). Descript says the same and adds: no logo intro, hook in the first three seconds (https://descript.com/blog/article/product-launch-videos).
- **Captions.** Burned in, because most feeds autoplay muted (same Descript piece, and https://www.atlassian.com/blog/loom/product-launch-video).
- **What well-known dev tool videos do** (from watching them, not from a source): Raycast and Linear show the real UI almost the whole time, zoom in on the one thing that changed, and keep text to a few words. Arc spends longer on story. Warp leads with the terminal itself. None of them open with a logo.

## Direction (second cut)

The first cut used hand-drawn HTML illustrations and the site's drawn animations; it looked like developer art. This cut uses two things only:

1. **Pixel-art scenes** made with PixelLab in R4's style (the monitor-headed robot from `site/img/mascot`). They tell a small story with R4 as the hero. Saved in `tools/trailer/art/` so rebuilds need no PixelLab.
2. **The real interface**, recorded from demo mode (`?demo=home`, `?demo=tv`, the phone page) by driving the app in headless Edge (`tools/trailer/capture.mjs`). Real clicks, real motion, made-up desks. Purple scene photos and screen pictures are swapped for blue ones in the recording only.

The timings follow R4's voice-over script in `docs/launch/voiceover.md`. Until a voice is recorded, captions carry trimmed lines from it; a voice file dropped in at `tools/trailer/voice.wav` is mixed in on rebuild with the music ducked under it, and a version without captions is exported for that.

## Main cut, 55 seconds

| Time | On screen | Kind | Caption |
|---|---|---|---|
| 0 to 4 | R4 at a cluttered desk: three monitors, a laptop, cables everywhere, a TV across the room. Slow pan. | Pixel art (`desk.png`) | This is a desk. Allegedly. |
| 4 to 8 | R4 on tiptoe reaching behind a dark monitor, sweat drop. | Pixel art (`reach.png`) | Reaching behind a monitor, hoping. |
| 8 to 12 | A laptop and a PC tugging one monitor between them, small shakes. | Pixel art (`tug.png`) | Two computers. One screen. Badly. |
| 12 to 15 | Close on the TV across the room, the long cable on the floor. | Pixel art (`desk.png`, closer) | And the TV. On a twelve metre cable. |
| 15 to 18 | The messy room dissolves block by block into a tidy one; Glance logo. | Pixel art (`desk.png` to `tidy.png`) | So. Glance. |
| 18 to 24 | Tray menu over the desktop, hover down the scenes; then the main window: pick Couch, make it live, monitors off, TV on. Chime. | Real UI (`tray`, `switch`) | Save a layout. Switch with one click. |
| 24 to 30 | Main monitor's page: click Work laptop under Sharing. Chime. | Real UI (`send`) | Send a monitor to the other computer. |
| 30 to 35 | Same page, closer on the HDMI switch caution. | Real UI (`send`) | Got a KVM? It tells you. |
| 35 to 40 | Computers and cables: the wiring map. | Real UI (`cables`) | Draw what plugs into what. |
| 40 to 42.5 | R4 on the sofa, TV on. | Pixel art (`sofa.png`) | It can even switch the TV on. |
| 42.5 to 45 | TV desk: Couch picked, Living room TV at 3840 by 2160, 120 Hz. Tag "Sony TVs, next build". | Real UI (`tv`) | Sony only, for now. |
| 45 to 50 | The phone page held up in R4's tidy room: tap Couch, it becomes Now. Chime. | Real UI (`phone`) on pixel art | From your phone, or anything on your network. |
| 50 to 55 | Tidy room, R4 cheering, logo, "Free and open source.", glance-displays.netlify.app, the GitHub address, "Windows. Early test builds." Music ends, hold still. | Pixel art and end card | none |

## Social cut, 15 seconds

From the 15 second lines in the voice-over script.

| Time | On screen | Caption |
|---|---|---|
| 0 to 3 | Messy desk | Your desk is a mess. |
| 3 to 5 | R4 reaching behind the monitor | Glance can't fix you. |
| 5 to 7.5 | Dissolve to the tidy room | It can fix the screens. |
| 7.5 to 11 | Real UI: Couch made live | One click. Every screen. |
| 11 to 12.5 | R4 on the sofa | No crawling. |
| 12.5 to 15 | End card | You're welcome. |

Exported at 1920 by 1080, 1080 by 1080 and 1080 by 1920 (pixel art at 3x, UI in the middle, captions above it).

## Music and sound

- Original chiptune bed from `tools/trailer/audio.py`: square-wave melody, triangle bass, soft noise drums, about 110 bpm, mixed low with room for a voice. No samples. PixelLab's music tool needs a higher plan, so it was not used.
- The two-note chime (784 Hz then 1175 Hz) on the switch moments.
- Music ends about a second before the end so the last frame is still and quiet.

## Rebuilding

See `tools/trailer/README.md`. `capture.mjs` needs the Vite dev server in `ui/`; the recordings go to `tools/trailer/capture/` (not in git, about 230 MB of frames).
