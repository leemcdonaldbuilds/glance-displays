# Launch trailer storyboard

A 60 second trailer for Product Hunt (as a YouTube link), the site and YouTube, plus a 15 second cut for X, Bluesky and Mastodon. Sound off is the default on social, so every line of meaning is in the captions. The voice-over is optional; the trailer works without it.

Everything on screen comes from demo mode or the existing site animations. Never record the real desktop.

## Research notes

- **Length.** Product Hunt sets no length limit and treats video as optional. Its own advice is that a quick demo of the product doing its thing works without polish (https://help.producthunt.com/en/articles/17834537-4-build-your-product-page). Launch guides land on 30 to 90 seconds (https://screenhance.com/blog/product-hunt-launch-checklist-2026, https://fliki.ai/blog/how-to-create-a-product-hunt-launch-video). 60 seconds sits in the middle.
- **Structure.** Product Hunt's "5 pro tips" piece: bold hook, the problem and what it costs you, a demo with a specific use case, a call to action (https://producthunt.com/stories/5-pro-tips-for-making-a-great-product-demo-video). Descript says the same and adds: no logo intro, hook in the first three seconds (https://descript.com/blog/article/product-launch-videos).
- **Captions.** Burned in, because most feeds autoplay muted (same Descript piece, and https://www.atlassian.com/blog/loom/product-launch-video).
- **What well-known dev tool videos do** (from watching them, not from a source): Raycast and Linear show the real UI almost the whole time, zoom in on the one thing that changed, and keep text to a few words. Arc spends longer on story. Warp leads with the terminal itself. None of them open with a logo.

## Main cut, 60 seconds

Pace: about 110 bpm music, cuts on the beat, no shot longer than 6 seconds. Captions in Segoe UI Variable bold, white on a dark pill, bottom third, at most 7 words.

| Time | On screen | Caption | Voice-over | Transition | Source |
|---|---|---|---|---|---|
| 0:00 to 0:03 | A hand reaches behind a monitor, fumbling for the input button. Quick, slightly comic. | Reaching behind the monitor again? | none | hard cut | New: phone footage of a real desk, 3 s. Or an illustrated version in the site anim style. |
| 0:03 to 0:06 | Win+P menu flicking through Duplicate, Extend, Second screen only. | Win+P roulette. | "Every multi-screen desk has this problem." | hard cut on beat | New: screen recording of the Win+P overlay in a VM or on a spare account, nothing personal visible. |
| 0:06 to 0:09 | Split: a TV in another room showing "No signal"; a work laptop and a PC both on one monitor. | The TV on a long cable. Two computers, one monitor. | "Windows keeps one layout and moves it about on its own." | hard cut | New: two short clips, or a still of `docs/img/use-tv.png` and `docs/img/use-wfh.png` with a slow push in. |
| 0:09 to 0:13 | Black. Then the Glance logo and the robot waving, small. | Glance | "This is Glance." | fade from black, 0.3 s | `site/img/logo.png`, `docs/img/mascot/wave.gif` |
| 0:13 to 0:20 | Tray icon clicked, scene menu opens, Couch picked. Map: monitors go off, TV comes on, sound moves. | Save a layout. Switch with one click. | "Save each layout as a scene. Switch from the tray." | zoom from full frame into the tray | `site/anim/tray.html` rendered at 1920 wide (see below), or demo capture T1 |
| 0:20 to 0:26 | The full window, the map. Side monitor dragged above the main one, snaps. Resolution set. | Drag it where it sits on your desk. | "Position, resolution, refresh rate, scale." | slow push in | `site/anim/map.html` or capture T2 |
| 0:26 to 0:32 | Tray: Send Main monitor to the Work laptop. Badge changes from This PC to Work laptop. | Send a monitor to another computer. | "Flip a monitor's input over the cable." | cut | `site/anim/input.html` or capture T3 |
| 0:32 to 0:36 | Monitor page: HDMI 2 behind a switch, the amber note. | Behind a KVM? It tells you. | none | cut, zoom to the note | `docs/img/monitor.png` with a pan, or capture T4 |
| 0:36 to 0:41 | Cable map: a cable dragged from the work laptop to a socket. | Draw what plugs into what. | none | cut | `site/anim/cables.html` or capture T5 |
| 0:41 to 0:46 | Couch scene, TV turning on. Corner label. | The TV turns on with the scene. Small label: "Sony, next build" | "It can even switch a Sony TV on." | cut | `docs/img/use-tv.png` push in; capture T6 |
| 0:46 to 0:51 | Phone, laptop and Stream Deck each switching the scene. | From your phone, a Stream Deck or the API. | "From your phone, too." | cut | `site/anim/devices.html` |
| 0:51 to 0:55 | "Keep this?" with the 10 second countdown. | Goes black? It undoes itself. | "And if it goes wrong, it puts it back." | cut | `site/anim/keep.html` or capture T7 |
| 0:55 to 1:00 | Site background glows, logo, cheering robot. | Free and open source. glance-displays.netlify.app | "Glance. Free and open source." | fade up, hold 3 s, end on silence | `site/img/logo.png`, `site/img/mascot/cheer.png` at 2x or 3x, nearest neighbour |

Small print in the last frame, if there is room: "Windows. Early test builds."

## Social cut, 15 seconds

| Time | On screen | Caption |
|---|---|---|
| 0:00 to 0:02 | Win+P flicking | Win+P roulette again? |
| 0:02 to 0:07 | Tray click, Couch, TV on, monitors off | One click. Every screen. |
| 0:07 to 0:10 | Send Main monitor to the Work laptop | Monitors to other computers too. |
| 0:10 to 0:12 | Phone tap switching scenes | Or from your phone. |
| 0:12 to 0:15 | Logo, robot, URL | Free and open source. glance-displays.netlify.app |

Export square (1080 by 1080) and vertical (1080 by 1920) versions. In the vertical one put the UI in the middle third and captions above it.

## Music and pace

- Light, low electronic or lo-fi with a clear beat, around 100 to 115 bpm. Nothing with vocals. YouTube Audio Library and Pixabay Music are free; check the licence allows commercial-ish use and note the credit in the video description.
- Cut on beats. Let the hook be fast (three cuts in 9 seconds) and the product part a bit slower so people can read the UI.
- Duck the music under any voice-over. If no voice-over, raise the music slightly and lean on captions.
- Soft UI sounds (a click on the tray, the two-note volume chime) help, but keep them quiet. The chime is next build.
- End on the URL for 3 full seconds, still.

## Demo mode shot list

Run the Vite dev server (`npm run dev` in `ui/`, http://localhost:5273) in demo mode. Window at 1600 by 1000, 125% scale or so, light theme for most shots and dark for T7 contrast. Hide bookmarks and anything personal in the browser; better, use an app-mode window (`msedge --app=http://localhost:5273`). Record at 60 fps, cursor visible and slowed down.

| Id | Record | Notes |
|---|---|---|
| T1 | Open the tray menu, hover Everyday, Focus, then click Couch. Map updates. | Hold 1 s on the warnings under Couch before the click. |
| T2 | Drag the side monitor above the main monitor, let it snap. Open Resolution, pick 1920 by 1080. | Move slowly, pause after the snap. |
| T3 | Tray: Send Main monitor to the Work laptop. Badge changes. | |
| T4 | Open Main monitor's page, scroll to Sharing, rest on the HDMI switch note. | |
| T5 | Computers and cables: drag a cable from the work laptop to a socket. | |
| T6 | Couch scene selected, TV settings at 3840 by 2160 and 120 Hz, sound to Sony Bravia. | Label "next build" in the edit. |
| T7 | Apply a scene, the "Keep this?" prompt counts down, press Go back. | |
| T8 | Phone page on a narrow window (430 by 900), tap Couch then Everyday. | Or the real phone pointed at the demo server, filmed straight on. |
| T9 | Settings, sound: per-app sliders moving. | Next build; only use if 0.3 is out by launch. |

Spare B-roll: hover each scene in the sidebar, the "Right now" mini map, scene pictures changing.

## How to make it

### Recommended for a solo developer on Windows: Cap plus DaVinci Resolve or CapCut

- Record with **Cap** (https://cap.so), which runs on Windows, is open source (AGPL) and has a free personal tier. It adds auto zoom on clicks and a padded background like Screen Studio. Check https://cap.so/pricing for whether a free tier covers a public launch video; paid Pro is for commercial use.
- Edit and caption in **DaVinci Resolve** (free, Windows, proper timeline) or **CapCut** desktop (free tier, quick auto captions, but some features and exports sit behind a subscription and the terms are worth a read).
- Why this route: everything runs on Windows, it costs nothing or close to it, and the real UI is the star.

### Code-driven route: reuse the site animations

The site already has scripted animations in `site/anim/scenes/*.js` with a `seek(t)` hook, and `tools/anim/render.mjs` already steps them frame by frame in headless Edge at 25 fps. That is most of a video pipeline already.

1. Add a 1920 by 1080 viewport and a PNG-only output (the `--frames` flag already stops after the frames in `target/anim-frames/<name>/`).
2. Write a small "trailer" scene file that strings together tray, map, input, cables, devices and keep, with caption overlays in HTML and CSS.
3. Join frames and music with ffmpeg: `ffmpeg -framerate 25 -i %05d.png -i music.mp3 -c:v libx264 -pix_fmt yuv420p -shortest trailer.mp4`.
4. If you want a real timeline in code, **Remotion** (React, free for individuals and teams of up to 3, https://www.remotion.dev/docs/license) can host the same HTML scenes. **Motion Canvas** (MIT, TypeScript) is the other option but means redrawing the UI in its own primitives.

Pros: captions, timing and branding stay in the repo and re-render when the UI changes; no clicks to fake. Cons: these are drawn animations, not recordings, so say so in the description ("the moving pictures are drawn to show how it works", as the README already does), and it takes a day or two of fiddling.

### Other tools, briefly

| Tool | Windows? | Good for | Catches | Price (check before buying) |
|---|---|---|---|---|
| Screen Studio | No, Mac only | The best-known polished auto zoom recordings | Mac only, no plans for Windows (https://supademo.com/blog/screen-studio-pricing) | About $9 a month billed yearly, $29 monthly |
| Rotato | No, Mac only | 3D device mockups | Mac only; a laptop mockup adds little to a tray app | One-off licence |
| Arcade, Supademo | Browser | Clickable demos for the Product Hunt "demo" slot | Exported video looks like a click-through, not a trailer; free tiers carry branding | Free tiers, paid from about $30 a month |
| Tella | Browser | Talking-head plus screen | Subscription; recording the desktop app means recording the real screen, so use the demo window | Paid plans |
| Descript | Windows and Mac | Edit by transcript, good for voice-over | Subscription, heavier than needed for 60 s | Free tier, paid plans |
| Canva | Browser | Title cards and the end card | Weak for timing UI motion | Free, Pro paid |
| After Effects | Windows and Mac | Anything | Subscription and a learning curve | Adobe plan |
| Fiverr or Contra | n/a | Hand it to a motion designer | Quality varies; you still need to supply clean demo captures and the script | Roughly $100 to $1,000 for 60 s |

Prices above are from vendor and comparison pages and were not checked against each vendor's own pricing page on the day.
