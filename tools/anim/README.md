# Animations

The moving pictures on the site, in the README and in the app's onboarding come from one source each: a small HTML scene in [`site/anim/`](../../site/anim/). They are drawings of the app, not recordings, and no real desktop appears in them.

## The scenes

| Scene | Length | What it shows |
| --- | --- | --- |
| `tray` | 6.5 s | The tray icon is clicked, the menu opens, the pointer picks Couch and the map rearranges. |
| `keep` | 7 s | "Keep this?" with the count running. First the pointer presses Keep it. Then nobody answers and the screens go back. |
| `map` | 6.5 s | A display is dragged on the map and snaps into line. Then its resolution is changed for this scene. |
| `cables` | 7 s | A cable is drawn from a computer to a socket. A switch is added and wired in. |
| `input` | 6 s | "Send to Work laptop" beside Main monitor in the tray menu. The monitor's badge changes. |
| `suggestion` | 6.5 s | The TV turns on, a pop-up offers Couch, the pointer clicks it and sound moves to the TV. |
| `devices` | 9 s | A phone, a second computer and a grid of keys each switch the desk's scene in turn. |
| `phone` | 9 s | A tap on the phone page switches the scene on the desk behind it. Then the phone opens the work laptop and switches that. |
| `together` | 11 s | A monitor is sent to the work laptop from the tray menu, then brought back by asking the laptop. |

## How a scene is built

- `site/anim/anim.css` holds every style. `site/anim/anim.js` is the player and the parts the scenes share: the pointer, a display on the map, the Glance window, the tray menu, the desktop.
- `site/anim/scenes/<name>.js` is one scene. It builds its elements once and returns `render(t)`, which sets everything that moves for the time `t` in seconds. Nothing moves by CSS transition or timer, so any moment can be drawn exactly.
- `site/anim/<name>.html` is the scene on its own page. It plays on a loop. Add `?t=1.25` to hold it at that second.
- The last 0.4 seconds of every loop fade back to the first frame, so the loop does not jump.
- There are no inline scripts or styles, so the site's Content-Security-Policy holds. The site draws the scenes inside the page itself (`GlanceAnim.mount` in `site/js/site.js`), not in frames.

To look at one while you work on it, serve `site/` with any static server and open `/anim/tray.html`. Opening the file straight from disk works too.

## Rendering

You need Node.js, Python with Pillow, and Microsoft Edge (or set `EDGE_PATH` to another Chromium-based browser). `puppeteer-core` drives the browser that is already installed. It downloads none.

```sh
cd tools/anim
npm install
cd ../..

node tools/anim/render.mjs              # every scene
node tools/anim/render.mjs tray keep    # only these
node tools/anim/render.mjs --frames     # stop after the frames
```

Every scene takes about two minutes in all. For each scene this writes:

| File | Use |
| --- | --- |
| `docs/img/anim/<name>.gif` | The README. 720 px wide, 12.5 frames a second, one 256-colour palette, no dithering. |
| `docs/img/anim/<name>.webp` | Animated WebP. 960 px wide, 25 frames a second. |
| `docs/img/anim/<name>-poster.png` | One still frame, 1440 x 900. |
| `site/img/anim/<name>.webp` | A copy of the animated WebP for the site. |
| `site/img/anim/<name>-poster.webp` | The still the site shows before a scene starts, and when the visitor has asked for less motion. |

The frames are 1440 x 900 screenshots in `target/anim-frames/<name>/`, which git ignores. `render.mjs` serves `site/` with the Content-Security-Policy from `netlify.toml` while it works, and stops without writing anything if a page reports an error.

The second shown in each poster is set in `SCENES` at the top of `render.mjs`. Sizes and quality are set at the top of `assemble.py`.

## The social card

`python tools/anim/og.py` remakes the sharing pictures, `site/img/og*.png` (1200 x 630), from screenshots in `docs/img` and the robot. It uses the Segoe UI Variable font, so run it on Windows.
