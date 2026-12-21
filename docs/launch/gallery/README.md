# Product Hunt gallery

Eight images at 1270 by 760, Product Hunt's recommended gallery size. Every screenshot is from demo mode. Rebuild them with `python docs/launch/gallery/make.py` (needs Pillow and the Segoe UI fonts that come with Windows).

Put 01 first: Product Hunt says the first image should show the product in use, not the logo.

| File | Alt text | Suggested caption |
|---|---|---|
| 01-hero.png | The Glance window with scenes on the left, a map of two monitors in the middle and the scene's settings on the right, next to the headline "Save your screen layouts. Switch with one click." The pixel robot waves in the corner. | Each layout is a scene. Pick one and every screen follows. |
| 02-tray.png | The tray menu: five scenes with pictures and shortcuts, warnings on the scenes that need a TV that is off, volume sliders and commands to send a monitor to another computer. | The tray menu does most of the work. Scenes that can't fully start say so before you click. |
| 03-inputs.png | A monitor's page with its three inputs and the computer plugged into each, and a note that an HDMI switch picks the computer on HDMI 2. | Send the main monitor to the work laptop in one click, on monitors that support DDC/CI. |
| 04-cables.png | The computers and cables page: a PC, a work laptop and a console wired into monitor sockets, one through an HDMI switch. | Tell Glance what is plugged into what, KVMs and switch boxes included. |
| 05-tv.png | The Couch scene, which uses only the living room TV at 3840 by 2160 and 120 Hz, with sound going to the TV. | Pair a Sony TV once and scenes can switch it on and off. Next build, tested on one TV. |
| 06-phone.png | The phone page: buttons for five scenes and, for each screen, buttons to pick which computer it shows or turn it off. | A page for your phone on your home network, plus an HTTP API and a Stream Deck plugin. |
| 07-sound.png | The Glance window in dark mode, with sound outputs and a volume slider for each app in the sidebar. | Each scene picks where sound comes out. Per-app volume is in the next build. |
| 08-free.png | The "Keep this?" prompt that puts screens back after 10 seconds, with the headline "Free, open source, no account" and the cheering robot. | MIT licence, no account. If a layout leaves you looking at a black screen, it undoes itself. |
