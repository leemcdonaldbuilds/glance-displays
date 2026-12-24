# Everything Glance does

The long version, with a picture for each part. The [README](../README.md) has the short one, and the [help pages](https://glancedisplays.com/help/) have step by step guides.

- [Scenes in the tray](#scenes-in-the-tray)
- [A map you can drag](#a-map-you-can-drag)
- [Monitor inputs and power](#monitor-inputs-and-power)
- [Computers and cables](#computers-and-cables)
- [Warnings and suggestions](#warnings-and-suggestions)
- [TVs](#tvs)
- [Sound follows the scene](#sound-follows-the-scene)
- [Pictures, names and colours](#pictures-names-and-colours)
- [Phone, other computers and Stream Deck](#phone-other-computers-and-stream-deck)
- [Settings](#settings)
- [Keep it or go back](#keep-it-or-go-back)
- [Use cases](#use-cases)

The pictures show made-up desks. The moving ones are drawings, not recordings.

## Scenes in the tray

Click the tray icon and pick a scene. Each scene can have a picture, an icon and a global shortcut. If a scene needs a screen that is off or showing another computer, the menu says so before you click.

<img src="img/tray-menu.png" alt="The tray menu: five scenes with pictures and shortcuts, warnings on the scenes that need a TV that is off, two sound outputs with volume sliders, a volume for each app, two shared monitors with Send to Work laptop buttons, and three linked computers." width="420">

## A map you can drag

Arrange displays by dragging them. They snap together the way they do in Windows display settings. Click a display to choose what it does in this scene: on or off, main display, resolution, refresh rate, scale and rotation. Anything left on Default uses the monitor's usual settings.

<img src="img/anim/map.gif" alt="The pointer drags the side monitor from beside the main monitor to above it, where it snaps into line. Then it opens Resolution and picks 1920 by 1080, and the display on the map gets smaller." width="720">

The small "Right now" picture in the corner shows what your real desktop is doing while you edit a scene you have not switched to yet.

<img src="img/scene-settings.png" alt="A scene that uses only the TV, with the TV selected. The right panel sets it to 3840 by 2160 at 120 Hz for this scene." width="920">

## Monitor inputs and power

Many monitors accept commands over the display cable (DDC/CI). For those, Glance can change the input and turn the monitor off, so "send the main monitor to the work laptop" is one click in the tray menu. Each monitor has its own page for its name, colour, picture and usual settings.

<img src="img/anim/input.gif" alt="The tray menu is open. The pointer clicks Send to Work laptop beside Main monitor. On the map the main monitor is marked as away and its badge changes from This PC to Work laptop." width="720">

TVs and some monitors do not accept these commands. Glance tells you which ones it cannot switch.

If a socket is fed through a KVM or switch box, the box picks which computer shows there, so changing the monitor's input may not get you the computer you want. Glance knows this from your cable map and says so on the monitor's page, in the tray menu and on the phone page.

<img src="img/monitor.png" alt="A monitor's own page: name, colour, usual resolution, refresh rate, scale and rotation, and its three inputs with the computer plugged into each. HDMI 2 is fed through an HDMI switch, and a note warns that the switch picks the computer." width="920">

## Computers and cables

Tell Glance what is plugged into what: which computer goes into which socket, directly or through a switch box or KVM. Drag from a computer to a socket to draw a cable. Glance works out this PC's own cables from what it can see.

<img src="img/anim/cables.gif" alt="The pointer drags a cable from the work laptop to the left monitor's HDMI socket, adds a switch, drags from the switch to the right monitor, then from the home PC to the switch." width="720">

<img src="img/cables.png" alt="The Computers and cables screen: a home PC and a work laptop, a desk KVM, and two monitors, joined by coloured cables." width="920">

With the wiring known, Glance can name things properly ("Work laptop", not "HDMI 2"), tell you which button to press when a screen is on the wrong computer, and show which cables and which sound output each scene uses.

<img src="img/cables-preview.png" alt="The cables preview for one scene, with an HDMI switch drawn too. The cable to the TV is solid and the TV plays the sound. Everything the scene does not use is faded." width="920">

## Warnings and suggestions

A scene that cannot fully start says why: the screen is switched off, it is showing another computer, or it sits behind a switch that needs pressing.

<img src="img/warnings.png" alt="The right monitor is away on another computer. It is drawn with a dashed outline and an Away badge, and scenes that need it show a warning." width="920">

When a display appears or goes away, a small pop-up by the tray offers the scene that fits.

<img src="img/anim/suggestion.gif" alt="The living room TV turns on and a small pop-up above the taskbar offers Switch to Couch. The pointer clicks it, the map changes to the TV and sound moves to the TV." width="720">

A scene that wants a screen that is off, or showing another computer, starts straight away with what is there. A pill by the tray then offers to bring the rest back. Ignore it and nothing happens. Say yes and Glance wakes the TV or switches the monitor's input, then applies the scene again.

## TVs

A TV in standby still looks connected to Windows. Glance asks the TV itself, over your home network, whether it is on.

Pair once with a Sony TV by typing the four-digit PIN it shows. After that Glance can switch it on, switch it off and put it on this computer's HDMI input, and a scene that leaves the TV out can switch it off. Tested on one Sony Bravia. Roku is written but untested, other brands are not done yet.

## Sound follows the scene

Each scene can name a sound output. Switch to the TV scene and sound moves to the TV. Give your desk scene the speakers and sound moves back when you return.

You can rename outputs, pick two favourites for the tray menu and set a maximum volume for each. Changing the volume plays a short two-note chime so you can hear the new level. Turn on per-app volume and every app that is making sound gets its own slider and mute, with its icon, in the sidebar, Settings and the tray. Per-app volume is Windows only.

## Pictures, names and colours

Give each scene a picture or an icon so you can tell them apart in the tray menu. Thirty photos are included and you can use your own. Name and colour each display. Identify flashes a display's number and name on the real screen.

<img src="img/pictures.png" alt="The picture chooser: a row of icons and a grid of thirty photos of desks, TVs, code and meeting rooms." width="720">

<img src="img/identify.png" alt="Identify: a large number 2 and the name Side monitor in the middle of the screen, with a green glow round the edge." width="720">

## Phone, other computers and Stream Deck

Link the computers that share your desk, and use your phone as a remote for all of them. Glance answers devices on your home network that have the key in its link.

<img src="img/anim/together.gif" alt="A home PC, a work laptop and one monitor plugged into both. Send to Work laptop is clicked in the tray menu on the home PC and the monitor shows the work laptop. Then Bring back is clicked, the work laptop is asked over the home network, and the monitor returns to the home PC." width="720">

<img src="img/anim/devices.gif" alt="Glance on a home PC, with a phone, a work laptop and a Stream Deck beside it. A tap on the phone switches the PC to Couch. A click on the laptop switches it back to Everyday. A press on a Stream Deck key switches it to Couch again, and the key for the scene in use is lit." width="720">

- **Your phone.** Scan the code under Phone and network, or open the copied link, to get a small page that switches scenes, sends a monitor to another computer, turns a screen off or changes the sound. Linked computers are in a row at the top. See [Phone remote and HTTP API](api.md).
- **Your other computers.** Install Glance on each one and link them. Each can then send monitors to the other and bring them back, switch the other's scenes, and open its page to change its setup. It controls the monitors plugged into the other computer. It does not show you that computer's desktop.
- **A Stream Deck.** A plugin in this repository gives you keys for scenes, inputs and power.
- **Anything else that can make a web request**, such as Home Assistant or a shortcut on your phone, through the same small API.

Nothing here leaves your home network, and there is no account and no cloud. Anyone with the link can switch your screens and change your Glance setup, so keep it to your own devices. **New key** on a computer cuts everyone off until you give them the new link.

Linked computers are new and have been tried between one Windows PC and one Mac. The Stream Deck plugin has not been tested on a physical Stream Deck yet.

### Link two computers

1. Install Glance on both computers.
2. On one, press the phone button at the top of the sidebar, then Computers. Glance lists the computers it finds on your network. Press Pair beside the other one.
3. The other computer shows a six-digit PIN. Type it on the first.

After that each computer lists the other in its sidebar and tray menu, with the scene it is using. The PIN shows you are sitting at both. If a computer does not turn up in the search, you can paste its link instead. That links one way, so do it on both.

<img src="img/tray-computer.png" alt="The tray menu, open on a linked computer called Work laptop. Three scenes, then Side monitor with a Bring back button and Tall monitor with Send to Home PC." width="320">

What it needs:

- Glance running on both computers, on the same home network. Use 0.2.4 or later on both. With 0.2.3 at the other end, scenes and monitors work and the rest asks you to update it.
- A cable from each computer to the shared monitor, and a monitor that accepts input changes over it (DDC/CI). TVs do not. Some monitors stop answering a computer once they show another one, and then Glance asks the other computer to hand the monitor back.

### Stream Deck

The plugin lives in [`streamdeck/`](../streamdeck/) and talks to Glance with the same link. It has three actions:

- **Switch scene.** The key lights while that scene is active.
- **Send a screen to another computer.**
- **Turn a screen off or on.**

[`streamdeck/README.md`](../streamdeck/README.md) has the details.

### From anything else

One request switches a scene. Put your own key and your computer's address in place of these:

```sh
curl -X POST -H "Authorization: Bearer YOUR_KEY" -d '{"scene": "Couch"}' http://192.168.1.50:7420/api/scene
```

The other requests are listed under [Phone remote and HTTP API](api.md).

## Settings

<img src="img/settings.png" alt="Settings, with tabs for General, Your desk, Sound, Backups and About. It is open on General: colours, when you sign in, when a screen turns on, and take the tour again." width="920">

Settings has five tabs: **General**, **Your desk**, **Sound**, **Backups** and **About**. It opens on General, which has colours (follow Windows, or pick light or dark), what happens when you sign in, what happens when a screen turns on, and a button to take the tour again.

**Phone and network** is a page of its own, opened from the phone button at the top of the sidebar or from Settings. It holds phone control, linked computers, this computer's address and port, and how Glance asks about TVs.

Send, bring back and other computers show in the menus only while a computer is linked. Each monitor also has a quiet **Other inputs** line, in the tray menu and on the phone, linked or not. It opens to the sockets with no linked computer on them, such as a bare HDMI 2 or a console.

## Keep it or go back

The first time you switch to a new layout, Glance asks whether to keep it. If nobody answers in 15 seconds, or you press Esc, your screens go back to how they were, so a layout that leaves you looking at a black screen undoes itself. Once you have kept a layout, Glance stops asking.

<img src="img/anim/keep.gif" alt="A drawing of the check on a new layout. A new layout asks Keep this? with a countdown and the pointer presses Keep it. Then another new layout asks, nobody answers, the count runs out and the screens go back." width="720">

## Use cases

These pictures come from the demo desks built into the app.

### A desk shared by a home PC and a work laptop

One monitor has two inputs, so Glance switches it to the laptop for you. The other goes through a KVM, which Glance cannot press, so it tells you when the KVM is on the wrong computer. A "Video call" scene moves sound to the headset.

<img src="img/use-wfh.png" alt="Scenes: Two screens, One big screen, Video call, Laptop has the left. The map shows a large monitor with a spreadsheet and a smaller one with a video call." width="920">

### A gaming PC with a TV in the living room

"Couch" turns the desk monitor off, runs the TV at 4K and 120 Hz and sends sound to the TV. "At the desk" puts everything back. When the TV turns on, Glance offers the couch scene.

<img src="img/use-tv.png" alt="Scenes: At the desk, Couch, Film night, Desk and TV. The Couch scene is live and the TV shows a game." width="920">

### A streamer with a chat monitor on its side

"Going live" turns the chat monitor to portrait and switches on the stream controls monitor. "Just playing" leaves only the main monitor on. A console shares the main monitor's second input.

<img src="img/use-stream.png" alt="Scenes: Going live, Just playing, Editing, Sim racing. The map shows a portrait chat monitor, a gameplay monitor and a stream controls monitor." width="920">

### A laptop that docks at a desk

"Docked" uses the two desk monitors with the lid shut. "Lid open" adds the laptop's own screen underneath. "Away from the desk" is the laptop alone.

<img src="img/use-dock.png" alt="Scenes: Docked, Lid open, On a call, Away from the desk. The map shows two monitors side by side with the laptop screen below them." width="920">
