# Glance for Stream Deck

Keys for an Elgato Stream Deck that drive [Glance](../README.md): switch scenes, send a screen to another computer, and turn a screen off or on.

**Not yet tested on a physical Stream Deck.** The plugin passes Elgato's own validator and its tests run against a pretend Stream Deck and a pretend Glance, but nobody has pressed a real key with it yet. If you try it, please say how it went.

It needs Stream Deck 7.1 or later on Windows or macOS, and Glance running on a PC on the same home network. Glance itself runs on Windows; the Stream Deck can be plugged into any computer on the network.

## Install

1. Build the plugin (see below), or take `app.glance.displays.streamDeckPlugin` from `dist/`.
2. Double-click the file. Stream Deck opens and asks whether to install it.
3. The three actions appear in the actions list under **Glance**.

## Connect it to Glance

1. In Glance, open Phone and network (the phone button in the sidebar) and press **Copy link**. The link looks like `http://192.168.1.50:7420/#` followed by a long key.
2. In Stream Deck, drag any Glance action onto a key and select the key.
3. Paste the link into **Glance link**. The line underneath says `Connected to Glance, 3 scenes` or tells you what went wrong, for example `Could not reach Glance at that address`.

You do this once. Every Glance key uses the same link. **Test** tries the saved link again.

If you make a new key in Glance, the old link stops working. Copy the phone link again and paste it in.

The link is kept in Stream Deck's own settings on your computer. The plugin sends the key only to Glance, in a request header. It never writes the key to a log.

## The actions

### Switch scene

Choose a scene from the list. The key shows the scene's name and lights up with a blue outline while that scene is the current one. The plugin asks Glance every five seconds while a key is on show, and again just after a press, so the keys also follow a switch made from the tray or a phone.

### Send a screen to another computer

Choose a screen, then where to send it. The list shows the inputs Glance knows for that screen, by the name of the computer plugged in where it has one. The key lights up while the screen is on that input and showing this PC.

Only screens with inputs set up in Glance appear here.

### Turn a screen off or on

Choose a screen and what a press does: turn it off, turn it on, or turn it off if it is on and on if it is off.

### When a press does not work

The key shows Stream Deck's yellow warning sign. Select the key and press **Test** to see why.

## Build from source

You need [Node.js](https://nodejs.org) 20 or later. Python 3 with Pillow is needed only to redraw the images.

```
cd streamdeck
npm install
npm run build      # bundles src/ into app.glance.displays.sdPlugin/bin/plugin.js
npm test           # runs the tests against a pretend Glance and a pretend Stream Deck
npm run validate   # Elgato's checker, from @elgato/cli
npm run pack       # builds, then writes dist/app.glance.displays.streamDeckPlugin
npm run art        # redraws the images with art.py
```

What is where:

| Path | What it is |
| --- | --- |
| `app.glance.displays.sdPlugin/` | The plugin as Stream Deck sees it: `manifest.json`, images, the settings panels in `ui/`, and the built code in `bin/` |
| `src/glance.js` | Reads the link and talks to Glance. Knows nothing about Stream Deck |
| `src/hub.js` | Asks Glance for its state every few seconds and shares the answer between keys |
| `src/actions/` | The three actions |
| `src/plugin.js` | Starts everything and answers the settings panels |
| `art.py` | Draws every image |
| `test/fake-glance.mjs` | A pretend Glance. `node test/fake-glance.mjs` runs it on port 7421 and prints a link to paste |

The plugin uses Elgato's `@elgato/streamdeck` SDK, version 3, and runs on the Node.js that Stream Deck provides.

## How it talks to Glance

Four requests, all described at the top of [`ui/src-tauri/src/remote.rs`](../ui/src-tauri/src/remote.rs):

- `GET /api/state` for the scenes and screens
- `POST /api/scene` with `{"scene": id}`
- `POST /api/input` with `{"display": id, "input": code}`
- `POST /api/power` with `{"display": id, "on": false}`

Each carries `Authorization: Bearer <key>`.
