<div align="center">

<img src="docs/img/mascot/wave.gif" alt="The Glance robot: a small pixel-art robot with a monitor for a head, waving." width="128">

<img src="ui/src-tauri/icons/128x128.png" alt="The Glance logo: a blue outline of a monitor." width="96">

# Glance

**Save your display layouts as scenes and switch between them with one click.**

A tray app for Windows, macOS and Linux, for desks with more than one screen, more than one computer, or a TV on a long cable.

[Website](https://glance-displays.netlify.app) · [Download][releases] · [Features](#features) · [Use cases](#use-cases) · [Build from source](#build-from-source) · [Contributing](CONTRIBUTING.md)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/img/hero-light.png">
  <img src="docs/img/hero-dark.png" alt="The Glance window. Scenes on the left with sound outputs and a volume for each app below them, a map of the displays in the middle, the open scene's settings on the right." width="920">
</picture>

<img src="docs/img/anim/tray.gif" alt="The tray icon is clicked and a menu of scenes opens. The pointer picks Couch. On the map the two monitors turn off, the TV turns on and sound moves to the TV." width="720">

<sub>The moving pictures in this file are drawn to show how it works. They are not recordings.</sub>

If Glance is useful to you, please [star the repo][repo]. It is how other people find it.

</div>

## At a glance

<table>
<tr>
<td width="33%" valign="top">
<a href="#scenes-in-the-tray"><img src="docs/img/thumb/tray-menu.png" alt="" width="260"></a><br>
<b>Scenes in the tray</b><br>
One click switches every screen. Warnings show before you click.
</td>
<td width="33%" valign="top">
<a href="#a-map-you-can-drag"><img src="docs/img/thumb/scene-settings.png" alt="" width="260"></a><br>
<b>A map you can drag</b><br>
Position, resolution, refresh rate, scale and rotation, per scene.
</td>
<td width="33%" valign="top">
<a href="#tvs"><img src="docs/img/thumb/use-tv.png" alt="" width="260"></a><br>
<b>TVs on and off</b><br>
Pair once with a Sony TV and scenes can switch it on, off and to the right HDMI input.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<a href="#monitor-inputs-and-power"><img src="docs/img/thumb/monitor.png" alt="" width="260"></a><br>
<b>Inputs and power</b><br>
Send a monitor to another computer, or turn it off, over the display cable.
</td>
<td width="33%" valign="top">
<a href="#computers-and-cables"><img src="docs/img/thumb/cables.png" alt="" width="260"></a><br>
<b>Computers and cables</b><br>
Draw what is plugged into what, switch boxes and KVMs included.
</td>
<td width="33%" valign="top">
<a href="#warnings-and-suggestions"><img src="docs/img/thumb/warnings.png" alt="" width="260"></a><br>
<b>Warnings and suggestions</b><br>
See why a scene can't fully start. Get offered the right scene when a screen appears.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<a href="#sound-follows-the-scene"><img src="docs/img/thumb/cables-preview.png" alt="" width="260"></a><br>
<b>Sound follows the scene</b><br>
Each scene can pick a sound output, so the TV scene plays through the TV.
</td>
<td width="33%" valign="top">
<a href="#pictures-names-and-colours"><img src="docs/img/thumb/pictures.png" alt="" width="260"></a><br>
<b>Pictures, names and colours</b><br>
Tell scenes and screens apart with photos, icons, names and colours.
</td>
<td width="33%" valign="top">
<a href="#phone-other-computers-and-stream-deck"><img src="docs/img/thumb/together.png" alt="" width="260"></a><br>
<b>Phone, other computers and Stream Deck</b><br>
Share monitors between linked computers and switch it all from your phone.
</td>
</tr>
</table>

### Who it is for

<table>
<tr>
<td width="50%" valign="top">
<a href="#a-desk-shared-by-a-home-pc-and-a-work-laptop"><img src="docs/img/thumb/use-wfh.png" alt="" width="400"></a><br>
<b>A desk shared by a home PC and a work laptop</b>
</td>
<td width="50%" valign="top">
<a href="#a-gaming-pc-with-a-tv-in-the-living-room"><img src="docs/img/thumb/use-tv.png" alt="" width="400"></a><br>
<b>A gaming PC with a TV in the living room</b>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="#a-streamer-with-a-chat-monitor-on-its-side"><img src="docs/img/thumb/use-stream.png" alt="" width="400"></a><br>
<b>A streamer with a chat monitor on its side</b>
</td>
<td width="50%" valign="top">
<a href="#a-laptop-that-docks-at-a-desk"><img src="docs/img/thumb/use-dock.png" alt="" width="400"></a><br>
<b>A laptop that docks at a desk</b>
</td>
</tr>
</table>

## Contents

- [What it is](#what-it-is)
- [Features](#features), each with a larger screenshot, and a moving picture where the feature is an action
- [Phone, other computers and Stream Deck](#phone-other-computers-and-stream-deck): what else on your network can switch your screens
- [Use cases](#use-cases)
- [Install](#install) and [build from source](#build-from-source)
- [Platform support](#platform-support) and [what has been tested](#what-has-been-tested)
- [How it works](#how-it-works)
- [Privacy and network](#privacy-and-network)
- [Roadmap](#roadmap)
- [Contributing](#contributing) and [licence](#licence)

## What it is

Windows has one display layout at a time, and it changes that layout on its own whenever a screen turns on, turns off or moves to another computer. If you work on two monitors, play on the TV and lend a monitor to a work laptop, you end up in display settings several times a day.

Glance saves each arrangement as a scene: which displays are on, where they sit, their resolution, refresh rate, scale and rotation, and where sound comes out. You switch scenes from the tray icon, with a keyboard shortcut, or from your phone. If a new layout leaves you looking at a black screen, it undoes itself.

It started as a replacement for Monitor Profile Switcher and can bring your profiles over from it.

Glance is young. One person uses it every day on one Windows 11 PC. See [what has been tested](#what-has-been-tested) before you rely on it.

## Features

### Scenes in the tray

Click the tray icon and pick a scene. Each scene can have a picture, an icon and a global shortcut. If a scene needs a screen that is off or showing another computer, the menu says so before you click.

<img src="docs/img/tray-menu.png" alt="The tray menu: five scenes with pictures and shortcuts, warnings on the scenes that need a TV that is off, two sound outputs with volume sliders, a volume for each app, two shared monitors with Send to Work laptop buttons, and three linked computers." width="420">

### A map you can drag

Arrange displays by dragging them. They snap together the way they do in Windows display settings. Click a display to choose what it does in this scene: on or off, main display, resolution, refresh rate, scale and rotation. Anything left on Default uses the monitor's usual settings.

<img src="docs/img/anim/map.gif" alt="The pointer drags the side monitor from beside the main monitor to above it, where it snaps into line. Then it opens Resolution and picks 1920 by 1080, and the display on the map gets smaller." width="720">

The small "Right now" picture in the corner shows what your real desktop is doing while you edit a scene you have not switched to yet.

<img src="docs/img/scene-settings.png" alt="A scene that uses only the TV, with the TV selected. The right panel sets it to 3840 by 2160 at 120 Hz for this scene." width="920">

### Monitor inputs and power

Many monitors accept commands over the display cable (DDC/CI). For those, Glance can change the input and turn the monitor off, so "send the main monitor to the work laptop" is one click in the tray menu. Each monitor has its own page for its name, colour, picture and usual settings.

<img src="docs/img/anim/input.gif" alt="The tray menu is open. The pointer clicks Send to Work laptop beside Main monitor. On the map the main monitor is marked as away and its badge changes from This PC to Work laptop." width="720">

TVs and some monitors do not accept these commands. Glance tells you which ones it cannot switch.

If a socket is fed through a KVM or switch box, the box picks which computer shows there, so changing the monitor's input may not get you the computer you want. Glance knows this from your cable map and says so on the monitor's page, in the tray menu and on the phone page.

<img src="docs/img/monitor.png" alt="A monitor's own page: name, colour, usual resolution, refresh rate, scale and rotation, and its three inputs with the computer plugged into each. HDMI 2 is fed through an HDMI switch, and a note warns that the switch picks the computer." width="920">

### Computers and cables

Tell Glance what is plugged into what: which computer goes into which socket, directly or through a switch box or KVM. Drag from a computer to a socket to draw a cable. Glance works out this PC's own cables from what it can see.

<img src="docs/img/anim/cables.gif" alt="The pointer drags a cable from the work laptop to the left monitor's HDMI socket, adds a switch, drags from the switch to the right monitor, then from the home PC to the switch." width="720">

<img src="docs/img/cables.png" alt="The Computers and cables screen: a home PC and a work laptop, a desk KVM, and two monitors, joined by coloured cables." width="920">

With the wiring known, Glance can name things properly ("Work laptop", not "HDMI 2"), tell you which button to press when a screen is on the wrong computer, and show which cables and which sound output each scene uses.

<img src="docs/img/cables-preview.png" alt="The cables preview for one scene, with an HDMI switch drawn too. The cable to the TV is solid and the TV plays the sound. Everything the scene does not use is faded." width="920">

### Warnings and suggestions

A scene that cannot fully start says why: the screen is switched off, it is showing another computer, or it sits behind a switch that needs pressing.

<img src="docs/img/warnings.png" alt="The right monitor is away on another computer. It is drawn with a dashed outline and an Away badge, and scenes that need it show a warning." width="920">

When a display appears or goes away, a small pop-up by the tray offers the scene that fits.

<img src="docs/img/anim/suggestion.gif" alt="The living room TV turns on and a small pop-up above the taskbar offers Switch to Couch. The pointer clicks it, the map changes to the TV and sound moves to the TV." width="720">

A scene that wants a screen that is off, or showing another computer, starts straight away with what is there. A pill by the tray then offers to bring the rest back. Ignore it and nothing happens. Say yes and Glance wakes the TV or switches the monitor's input, then applies the scene again.

### TVs

A TV in standby still looks connected to Windows. Glance asks the TV itself, over your home network, whether it is on.

Pair once with a Sony TV by typing the four-digit PIN it shows. After that Glance can switch it on, switch it off and put it on this computer's HDMI input, and a scene that leaves the TV out can switch it off. Tested on one Sony Bravia. Roku is written but untested, other brands are not done yet.

### Sound follows the scene

Each scene can name a sound output. Switch to the TV scene and sound moves to the TV. Give your desk scene the speakers and sound moves back when you return.

You can rename outputs, pick two favourites for the tray menu and set a maximum volume for each. Changing the volume plays a short two-note chime so you can hear the new level. Turn on per-app volume and every app that is making sound gets its own slider and mute, with its icon, in the sidebar, Settings and the tray. Per-app volume is Windows only.

### Pictures, names and colours

Give each scene a picture or an icon so you can tell them apart in the tray menu. Thirty photos are included and you can use your own. Name and colour each display. Identify flashes a display's number and name on the real screen.

<img src="docs/img/pictures.png" alt="The picture chooser: a row of icons and a grid of thirty photos of desks, TVs, code and meeting rooms." width="720">

<img src="docs/img/identify.png" alt="Identify: a large number 2 and the name Side monitor in the middle of the screen, with a green glow round the edge." width="720">

### Phone, other computers and Stream Deck

Link the computers that share your desk, and use your phone as a remote for all of them. Glance answers devices on your home network that have the key in its link.

<img src="docs/img/anim/together.gif" alt="A home PC, a work laptop and one monitor plugged into both. Send to Work laptop is clicked in the tray menu on the home PC and the monitor shows the work laptop. Then Bring back is clicked, the work laptop is asked over the home network, and the monitor returns to the home PC." width="720">

<img src="docs/img/anim/devices.gif" alt="Glance on a home PC, with a phone, a work laptop and a Stream Deck beside it. A tap on the phone switches the PC to Couch. A click on the laptop switches it back to Everyday. A press on a Stream Deck key switches it to Couch again, and the key for the scene in use is lit." width="720">

- **Your phone.** Press **Show code** under Phone and network and scan it, or open the copied link, to get a small page that switches scenes, sends a monitor to another computer, turns a screen off or changes the sound. Linked computers are in a row at the top. See [Phone remote and HTTP API](#phone-remote-and-http-api).
- **Your other computers.** Install Glance on each one and link them. Each can then send monitors to the other and bring them back, switch the other's scenes, and open its page to change its setup. It controls the monitors plugged into the other computer. It does not show you that computer's desktop.
- **A Stream Deck.** A plugin in this repository gives you keys for scenes, inputs and power.
- **Anything else that can make a web request**, such as Home Assistant or a shortcut on your phone, through the same small API.

Nothing here leaves your home network, and there is no account and no cloud. Anyone with the link can switch your screens and change your Glance setup, so keep it to your own devices. **New key** on a computer cuts everyone off until you give them the new link.

Linked computers are new and have been tried between one Windows PC and one Mac. The Stream Deck plugin has not been tested on a physical Stream Deck yet.

#### Link two computers

1. Install Glance on both computers.
2. On one, press the phone button at the top of the sidebar, then Computers. Glance lists the computers it finds on your network. Press Pair beside the other one.
3. The other computer shows a six-digit PIN. Type it on the first.

After that each computer lists the other in its sidebar and tray menu, with the scene it is using. The PIN shows you are sitting at both. If a computer does not turn up in the search, you can paste its link instead. That links one way, so do it on both.

<img src="docs/img/tray-computer.png" alt="The tray menu, open on a linked computer called Work laptop. Three scenes, then Side monitor with a Bring back button and Tall monitor with Send to Home PC." width="320">

What it needs:

- Glance running on both computers, on the same home network. Use 0.2.4 or later on both. With 0.2.3 at the other end, scenes and monitors work and the rest asks you to update it.
- A cable from each computer to the shared monitor, and a monitor that accepts input changes over it (DDC/CI). TVs do not. Some monitors stop answering a computer once they show another one, and then Glance asks the other computer to hand the monitor back.

#### Stream Deck

The plugin lives in [`streamdeck/`](streamdeck/) and talks to Glance with the same link. It has three actions:

- **Switch scene.** The key lights while that scene is active.
- **Send a screen to another computer.**
- **Turn a screen off or on.**

[`streamdeck/README.md`](streamdeck/README.md) has the details.

#### From anything else

One request switches a scene. Put your own key and your computer's address in place of these:

```sh
curl -X POST -H "Authorization: Bearer YOUR_KEY" -d '{"scene": "Couch"}' http://192.168.1.50:7420/api/scene
```

The other requests are listed under [Phone remote and HTTP API](#phone-remote-and-http-api).

### Phone remote and HTTP API

Glance serves a small page on port 7420 for the devices on your home network. Every request needs the key that is part of its link. Scan the code under **Phone and network** to open it on your phone. It looks like the tray menu: your scenes with their pictures, then monitors and sound, light or dark as the phone is. Sending and bringing back monitors shows once a computer is linked.

<img src="docs/img/anim/phone.gif" alt="A phone shows the Glance page with a list of scenes. A tap on Couch switches the desk behind it: the monitors turn off and the TV turns on. A tap on Work laptop at the top shows that computer's scenes, and a tap on Just the laptop switches it." width="720">

<img src="docs/img/phone.png" alt="The phone page. Home PC and Work laptop at the top, five scenes with pictures, then monitors with Send to Work laptop, Bring back and Turn on buttons, then sound sliders." width="320">

The same port takes plain HTTP requests, so a Stream Deck or Home Assistant can drive it:

```sh
# what scenes and screens there are
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/state

# switch scene, by id or name
curl -X POST -H "Authorization: Bearer <key>" -d '{"scene": "Couch"}' http://<this-pc>:7420/api/scene

# change a monitor's input, by code, label or the computer plugged in
curl -X POST -H "Authorization: Bearer <key>" -d '{"display": "Main monitor", "input": "Work laptop"}' http://<this-pc>:7420/api/input

# turn a monitor off
curl -X POST -H "Authorization: Bearer <key>" -d '{"display": "Side monitor", "on": false}' http://<this-pc>:7420/api/power

# sound: use an output, set its volume (0 to 1) or mute it. The ids are in /api/state
curl -X POST -H "Authorization: Bearer <key>" -d '{"id": "<output id>", "volume": 0.4}' http://<this-pc>:7420/api/sound

# a scene's picture as a small JPEG, for scenes whose entry in /api/state has a "pic"
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/art/<scene id>

# the computers linked to this one, and any of the requests above passed on to one of them
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/peers
curl -H "Authorization: Bearer <key>" http://<this-pc>:7420/api/peer/<id>/state
```

A key for one computer also reaches the computers linked to it, for scenes, scene pictures, monitors and sound. It never shows their keys.

Tools that can only open a link can use `GET` with `?key=<key>&scene=Couch` instead. Scenes started this way skip the keep-or-go-back question, because nobody is at the screen to answer it.

### Settings

<img src="docs/img/settings.png" alt="Settings, with tabs for General, Your desk, Sound, Backups and About. It is open on General: colours, when you sign in, when a screen turns on, and take the tour again." width="920">

Settings has five tabs: **General**, **Your desk**, **Sound**, **Backups** and **About**. It opens on General, which has colours (follow Windows, or pick light or dark), what happens when you sign in, what happens when a screen turns on, and a button to take the tour again.

**Phone and network** is a page of its own, opened from the phone button at the top of the sidebar or from Settings. It holds phone control, linked computers, this computer's address and port, and how Glance asks about TVs.

Send, bring back and other computers show in the menus only while a computer is linked. Each monitor also has a quiet **Other inputs** line, in the tray menu and on the phone, linked or not. It opens to the sockets with no linked computer on them, such as a bare HDMI 2 or a console.

### Keep it or go back

The first time you switch to a new layout, Glance asks whether to keep it. If nobody answers in 15 seconds, or you press Esc, your screens go back to how they were, so a layout that leaves you looking at a black screen undoes itself. Once you have kept a layout, Glance stops asking.

## Use cases

These pictures come from the demo desks built into the app. See [Screenshots](#screenshots).

### A desk shared by a home PC and a work laptop

One monitor has two inputs, so Glance switches it to the laptop for you. The other goes through a KVM, which Glance cannot press, so it tells you when the KVM is on the wrong computer. A "Video call" scene moves sound to the headset.

<img src="docs/img/use-wfh.png" alt="Scenes: Two screens, One big screen, Video call, Laptop has the left. The map shows a large monitor with a spreadsheet and a smaller one with a video call." width="920">

### A gaming PC with a TV in the living room

"Couch" turns the desk monitor off, runs the TV at 4K and 120 Hz and sends sound to the TV. "At the desk" puts everything back. When the TV turns on, Glance offers the couch scene.

<img src="docs/img/use-tv.png" alt="Scenes: At the desk, Couch, Film night, Desk and TV. The Couch scene is live and the TV shows a game." width="920">

### A streamer with a chat monitor on its side

"Going live" turns the chat monitor to portrait and switches on the stream controls monitor. "Just playing" leaves only the main monitor on. A console shares the main monitor's second input.

<img src="docs/img/use-stream.png" alt="Scenes: Going live, Just playing, Editing, Sim racing. The map shows a portrait chat monitor, a gameplay monitor and a stream controls monitor." width="920">

### A laptop that docks at a desk

"Docked" uses the two desk monitors with the lid shut. "Lid open" adds the laptop's own screen underneath. "Away from the desk" is the laptop alone.

<img src="docs/img/use-dock.png" alt="Scenes: Docked, Lid open, On a call, Away from the desk. The map shows two monitors side by side with the laptop screen below them." width="920">

## Install

Glance is in early test releases. Download the file for your system from the newest entry on the [Releases][releases] page. The site is at [glance-displays.netlify.app](https://glance-displays.netlify.app).

| System | File | How to install |
| --- | --- | --- |
| Windows 10 and 11 | the file ending `_x64-setup.exe` | Run it. Installs for you only, no admin needed. |
| Windows, all users | the file ending `.msi` | Run it as an administrator. |
| macOS 10.15 or later, Apple silicon and Intel | the file ending `.dmg` | Open it and drag Glance to Applications. |
| Debian, Ubuntu, Mint | the file ending `.deb` | `sudo apt install ./Glance_*_amd64.deb` |
| Fedora, openSUSE | the file ending `.rpm` | `sudo dnf install ./Glance-*.x86_64.rpm` |
| Other Linux | the file ending `.AppImage` | `chmod +x` the file, then run it. |
| Stream Deck 7.1 or later | `app.glance.displays.streamDeckPlugin` | Double-click it. See [`streamdeck/`](streamdeck/README.md). |

The installers are not signed yet, so each system warns you the first time:

- **Windows** shows "Windows protected your PC". Choose More info, then Run anyway.
- **macOS** says the app cannot be opened. Right-click Glance in Applications and choose Open, or run `xattr -dr com.apple.quarantine /Applications/Glance.app`.
- **Linux** needs the tool for your desktop: `xrandr` on X11, `wlr-randr` on Sway and Hyprland, `kscreen-doctor` on KDE. GNOME needs nothing extra. Add `ddcutil` for input switching and `pactl` for sound. If a firewall is on, open TCP port 7420 and UDP port 7421 for the phone page and linked computers.

The Windows version is the one in daily use. The macOS one has been tried on one Mac, and the Linux one on GNOME, KDE Plasma and Cinnamon in virtual machines but not yet on real monitors. If you try either, [`docs/TESTING.md`](docs/TESTING.md) lists what to check and how to report it.

Glance tells you when a newer version exists. A copy installed with the Windows installer, the macOS disk image or the AppImage can then update itself when you press Update and restart: it downloads the new version, checks it carries this project's signature, installs it and starts again. A copy installed from a `.deb`, an `.rpm` or a package manager is updated the way it was installed. Updating itself has been through one real update so far, from 0.2.2 to 0.2.3 on Windows. Packages for winget, Scoop, Homebrew and the AUR are being prepared in [`packaging/`](packaging/) and none is published yet.

### Build from source

You need [Rust](https://rustup.rs), [Node.js](https://nodejs.org) and, on Windows, the Visual Studio C++ build tools. Windows 11 already has the WebView2 runtime the window uses.

Clone the repository, then from its folder:

```sh
cd ui
npm install
npx tauri build
```

The app is then at `target\release\glance.exe`. It is one file and needs no installer.

To work on it:

```sh
cd ui
npm run dev            # the interface, on http://localhost:5273
cargo build -p glance  # in another terminal: builds target\debug\glance.exe, which loads the interface from the dev server
```

`build.cmd` and `dev.cmd` in the repository root wrap `cargo` and `npx tauri` in the Visual Studio 2019 build tools environment, for machines where Rust would otherwise pick a linker that is not installed. `build.cmd build -p glance` and `dev.cmd build` are the same two builds as above.

A small command line tool reads your displays without changing anything, which helps when reporting a problem:

```sh
cargo run -p glance-core -- list       # what this PC can see, as JSON
cargo run -p glance-core -- ddc        # what each monitor reports over DDC/CI
cargo run -p glance-core -- check dell # would Windows accept a layout of the displays with "dell" in their name?
cargo run -p glance-core -- settings   # resolution, rotation and scale of each display in use
cargo run -p glance-core -- audio      # sound outputs
```

Settings are saved to `%APPDATA%\app.glance.displays\glance.json`, with a log next to it.

## Platform support

| Platform | State |
| --- | --- |
| Windows 10 and 11 | In daily use on Windows 11. Not tried on Windows 10. |
| macOS | In testing on one Mac: a Mac Studio with Apple silicon and three monitors. Not tried on an Intel Mac or a MacBook. |
| Linux | New in 0.3. Tried in virtual machines on Ubuntu 24.04 (GNOME, Wayland), Fedora (KDE Plasma 6, Wayland) and Linux Mint (Cinnamon, X11). Not yet on real monitors. |

What the macOS and Linux versions do. The macOS one has run on one real Mac, and [the notes from that](docs/mac-test-notes.md) say what was tried. The Linux one has run in virtual machines only, so input switching there is untried:

- **macOS.** Layouts, resolution, sound output and volume. Screens that take their sound over HDMI or DisplayPort have no volume the computer can set. A display that a scene turns off shows a copy of the main display, because macOS has no supported way to switch a connected display off. Input switching and monitor power work on Macs with Apple silicon, over DisplayPort and USB-C. They are not written for Intel Macs yet, and the HDMI socket on some Macs does not pass the commands on. The "Right now" pictures need the Screen Recording permission.
- **Linux.** Glance drives the tool your desktop already has: `xrandr` on X11, `wlr-randr` on Sway and Hyprland, `kscreen-doctor` on KDE, and `gdbus` on GNOME. Input switching and power need `ddcutil` and access to the i2c devices. Sound needs `pactl`. There are no "Right now" pictures. The tray icon opens the desktop's own menu, with the scenes, sound, Send and Bring back, other inputs and each linked computer, and Quick controls opens Glance's full menu. Messages come as desktop notifications. GNOME on Wayland gives apps no global shortcuts, so bind a desktop shortcut to `glance --scene "Desk"` instead. That works on every system: a second start hands the scene to the copy already running.

The interface is the same code on every platform. Only the layer that talks to the displays, and the tray menu on Linux, are written per platform. So far only the Windows and macOS ones have run on real screens.

### What has been tested

Used on real screens by a person, on one Windows 11 PC with three monitors and a TV: switching scenes, the automatic undo, and switching a monitor's input.

Linked computers have been tried between that PC and one Mac: pairing with the PIN, and starting scenes in both directions. Asking the other computer to hand a monitor back is newer and has had little real use. The Stream Deck plugin has not been used with a physical Stream Deck.

Built on that same PC, with less real use behind them: hold my layout, suggestions when a display comes or goes, the on-screen Identify, shortcuts, start with Windows, per-scene resolution and sound, the wiring screen, the TV standby check and the phone remote.

Displays vary a lot. If something does not work on yours, please [open an issue][issues] with the details the template asks for.

## How it works

- **Layouts.** On Windows, Glance reads and sets the display configuration through the CCD API (`QueryDisplayConfig` and `SetDisplayConfig`). It recognises a display by its monitor device path, which survives reboots, and not by the adapter id, which does not.
- **Inputs and power.** DDC/CI commands go over the display cable: VCP code `0x60` selects the input and `0xD6` sets the power mode.
- **Undo.** Before a change, Glance saves the layout Windows had. If you do not keep the new one in time, it puts the old one back.
- **The app.** [Tauri 2](https://tauri.app): a Rust core (`core/`), a Rust shell with the tray and the small windows (`ui/src-tauri/`), and a React and TypeScript interface (`ui/src/`).

## Privacy and network

Glance has no account, no telemetry and no server of its own. Your scenes and settings stay in one file on your PC.

It uses the network for three things, and you can turn each of them off:

- **Phone remote.** A page on port 7420 on this PC, for devices on your home network. Linked computers and the Stream Deck plugin use the same port and the same key. So that computers can find each other, Glance also answers a search on UDP port 7421 from your own network with its name, and nothing else. Every request needs the key, and you can make a new key at any time, which stops old links working. Do not forward this port on your router.
- **TV check.** Glance asks TVs on your home network whether they are on. The first time, it tries each address on your network once to find the TV.
- **New versions.** Glance asks GitHub whether a newer release exists, when it starts and once a day. It sends nothing about you or your screens, and it downloads a new version only when you press Update and restart. This is the only request that leaves your home network.

The small pictures of your screens in "Right now" are taken on your PC and shown in the Glance window. They go nowhere else. The pictures you choose for scenes are shown on the phone page, to devices that have the key.

## Roadmap

- A first release with a Windows installer
- Linux tested on real monitors, and macOS on more than one Mac
- The Stream Deck plugin tested on a physical Stream Deck
- Packages: winget, Scoop, Homebrew, AUR
- The TV standby check for makes other than Sony

## Screenshots

No picture in this file shows a real desktop. Open the interface in a browser with `?demo=home` (or `wfh`, `tv`, `stream`, `dock`) and it runs on a made-up desk from [`ui/src/demo.ts`](ui/src/demo.ts), with drawn stand-ins for what each screen is showing. [`docs/take-screenshots.sh`](docs/take-screenshots.sh) retakes them all.

The moving pictures are drawings too. Each one is a small HTML scene in [`site/anim/`](site/anim/), drawn in the app's colours, and [`tools/anim/render.mjs`](tools/anim/render.mjs) turns the scenes into the GIFs here. [`tools/anim/README.md`](tools/anim/README.md) says how.

The desk photos offered as scene pictures are from [Unsplash](https://unsplash.com). Each photographer is credited in [`ui/public/art/index.json`](ui/public/art/index.json) and when you hover a picture in the app.

The robot was made with [PixelLab](https://pixellab.ai).

On Windows the icons come from Segoe Fluent Icons, which Windows provides. Elsewhere they come from [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) by Microsoft (MIT licence), built into a small font by [`tools/icons/build-font.py`](tools/icons/build-font.py).

## Contributing

Contributions are welcome, including first ones. [CONTRIBUTING.md](CONTRIBUTING.md) says how to build, where things live and what a pull request should include.

## Licence

[MIT](LICENSE).

---

<div align="center">

<img src="docs/img/mascot/cheer.gif" alt="The Glance robot cheering." width="128">

If Glance saved you a trip to display settings, please [star the repo][repo]. Thank you.

</div>

<!-- The one place repository links live. Replace leemcdonaldbuilds/glance-displays here once the project is on GitHub. -->
[repo]: https://github.com/leemcdonaldbuilds/glance-displays
[releases]: https://github.com/leemcdonaldbuilds/glance-displays/releases
[issues]: https://github.com/leemcdonaldbuilds/glance-displays/issues
