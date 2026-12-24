<div align="center">

<img src="ui/src-tauri/icons/128x128.png" alt="The Glance logo: a blue outline of a monitor." width="80">

# Glance

### Set up every screen with one click

Save how your monitors, TV and sound are arranged for work, games or a film.<br>
Then switch from the tray, a shortcut or your phone.

<a href="https://glancedisplays.com/download/windows"><img src="docs/img/button/windows.svg" alt="Download for Windows" height="44"></a>
<a href="https://glancedisplays.com/download/mac"><img src="docs/img/button/macos.svg" alt="Download for macOS" height="44"></a>
<a href="#install"><img src="docs/img/button/linux.svg" alt="Download for Linux" height="44"></a>

Free and open source. No account. Early test builds, not signed, so [expect a warning](#install).

[Website](https://glancedisplays.com) · [Features](#what-it-does) · [Install](#install) · [Help](https://glancedisplays.com/help/) · [What's new](https://glancedisplays.com/whats-new) · [Contributing](CONTRIBUTING.md)

<img src="docs/img/anim/tray.gif" alt="The tray icon is clicked and a menu of scenes opens. The pointer picks Couch. On the map the two monitors turn off, the TV turns on and sound moves to the TV." width="720">

</div>

## Stop fixing your screens by hand

- **The TV comes on and Windows moves everything.** Pick your scene. Every screen goes back to its place, size and refresh rate.
- **You reach behind a monitor to change its input.** Send the monitor to your laptop from the tray menu, and bring it back the same way.
- **The film starts and the sound is still at the desk.** Each scene picks its own sound output, so the TV scene plays through the TV.
- **You are in display settings again.** Arrange it once and save it. After that it is one click or a keyboard shortcut.

## How it works

1. **Arrange your screens.** Drag them into place on a map and choose which ones are on.
2. **Save it as a scene.** Give it a name, a picture and a shortcut. Then make one for the sofa.
3. **Switch in one click.** Every screen and the sound change together.

<div align="center">
<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/img/hero-light.png">
  <img src="docs/img/hero-dark.png" alt="The Glance window. Scenes on the left with sound outputs and a volume for each app below them, a map of the displays in the middle, the open scene's settings on the right." width="920">
</picture>
</div>

## Swap screens between computers

Two computers, one set of monitors. Send a monitor to the laptop and bring it back without touching its buttons.

<div align="center">
<img src="docs/img/anim/together.gif" alt="A home PC, a work laptop and one monitor plugged into both. Send to Work laptop is clicked in the tray menu on the home PC and the monitor shows the work laptop. Then Bring back is clicked, the work laptop is asked over the home network, and the monitor returns to the home PC." width="720">
</div>

This works with monitors that are plugged into both computers and accept input commands over the display cable (DDC/CI). TVs and some monitors do not, and Glance tells you which. On a Mac it needs Apple silicon. [How to set it up](https://glancedisplays.com/help/switch-monitor).

## A bad layout undoes itself

The first time you try a layout, Glance asks whether to keep it. If the screen went black and you cannot answer, your screens go back after 15 seconds.

<div align="center">
<img src="docs/img/anim/keep.gif" alt="A drawing of the check on a new layout. A new layout asks Keep this? with a countdown and the pointer presses Keep it. Then another new layout asks, nobody answers, the count runs out and the screens go back." width="720">
</div>

## What it does

<table>
<tr>
<td width="33%" valign="top">
<a href="docs/features.md#scenes-in-the-tray"><img src="docs/img/thumb/tray-menu.png" alt="" width="260"></a><br>
<b><a href="docs/features.md#scenes-in-the-tray">Scenes in the tray</a></b><br>
One click switches every screen. Warnings show before you click.
</td>
<td width="33%" valign="top">
<a href="docs/features.md#phone-other-computers-and-stream-deck"><img src="docs/img/thumb/phone.png" alt="" width="260"></a><br>
<b><a href="docs/features.md#phone-other-computers-and-stream-deck">Your phone as a remote</a></b><br>
Scan a code and switch from the sofa. Nothing to install on the phone.
</td>
<td width="33%" valign="top">
<a href="docs/features.md#sound-follows-the-scene"><img src="docs/img/thumb/cables-preview.png" alt="" width="260"></a><br>
<b><a href="docs/features.md#sound-follows-the-scene">Sound follows the scene</a></b><br>
Each scene can name a sound output. On Windows, each app has its own volume.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<a href="docs/features.md#monitor-inputs-and-power"><img src="docs/img/thumb/monitor.png" alt="" width="260"></a><br>
<b><a href="docs/features.md#monitor-inputs-and-power">Monitor inputs and power</a></b><br>
Change a monitor's input, or turn it off, over the display cable.
</td>
<td width="33%" valign="top">
<a href="docs/features.md#computers-and-cables"><img src="docs/img/thumb/cables.png" alt="" width="260"></a><br>
<b><a href="docs/features.md#computers-and-cables">It knows your cables</a></b><br>
Draw what is plugged into what, KVMs included. Glance can say which button to press.
</td>
<td width="33%" valign="top">
<a href="docs/features.md#tvs"><img src="docs/img/thumb/use-tv.png" alt="" width="260"></a><br>
<b><a href="docs/features.md#tvs">Sony TVs on and off</a></b><br>
Pair once with a PIN and scenes can switch the TV on, off and to the right input.
</td>
</tr>
</table>

It also takes requests from tools like Home Assistant through a [small HTTP API](docs/api.md), and has a [Stream Deck plugin](streamdeck/README.md) that has not been tried on a physical Stream Deck yet.

**[See everything it does](docs/features.md)**, with a picture for each part.

## Which desk is yours?

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/features.md#a-desk-shared-by-a-home-pc-and-a-work-laptop"><img src="docs/img/thumb/use-wfh.png" alt="" width="400"></a><br>
<b>A desk shared by a home PC and a work laptop</b><br>
Hand a monitor to the laptop for the working day.
</td>
<td width="50%" valign="top">
<a href="docs/features.md#a-gaming-pc-with-a-tv-in-the-living-room"><img src="docs/img/thumb/use-tv.png" alt="" width="400"></a><br>
<b>A gaming PC with a TV in the living room</b><br>
Desk monitor off, TV at 4K and 120 Hz, sound on the TV.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/features.md#a-streamer-with-a-chat-monitor-on-its-side"><img src="docs/img/thumb/use-stream.png" alt="" width="400"></a><br>
<b>A streamer with a chat monitor on its side</b><br>
Turn chat to portrait and switch on the controls monitor to go live.
</td>
<td width="50%" valign="top">
<a href="docs/features.md#a-laptop-that-docks-at-a-desk"><img src="docs/img/thumb/use-dock.png" alt="" width="400"></a><br>
<b>A laptop that docks at a desk</b><br>
One scene with the lid shut, one with it open, one for away.
</td>
</tr>
</table>

Using something else now? See how Glance compares with [Windows display settings](https://glancedisplays.com/compare/windows), [DisplayFusion](https://glancedisplays.com/compare/displayfusion), [Monitor Profile Switcher](https://glancedisplays.com/compare/monitor-profile-switcher) and [others](https://glancedisplays.com/compare/).

## Install

| System | Download | State |
| --- | --- | --- |
| Windows 10 and 11 | **[Windows installer](https://glancedisplays.com/download/windows)** | In daily use on Windows 11. Not tried on Windows 10. |
| macOS 10.15 or later | **[macOS disk image](https://glancedisplays.com/download/mac)** | In daily use on Apple silicon. Not tried on Intel Macs, where input switching does not work. |
| Linux | **[.deb](https://glancedisplays.com/download/deb)**, **[.rpm](https://glancedisplays.com/download/rpm)** or **[AppImage](https://glancedisplays.com/download/appimage)** | Experimental. Tried in virtual machines, not yet on real monitors. |

The builds are not signed yet, so expect a warning the first time.

- **Windows** shows "Windows protected your PC". Choose **More info**, then **Run anyway**. It installs for your user only and needs no administrator password.
- **macOS** says the app cannot be opened. Open **System Settings, Privacy & Security**, scroll down and choose **Open Anyway**.
- **Linux** needs the display tool for your desktop, and `ddcutil` for monitor inputs. The [install guide](https://glancedisplays.com/help/install) lists them.

Older versions, the `.msi` for all users and the Stream Deck plugin are on the [Releases page][releases]. Next, [make your first scene](https://glancedisplays.com/help/first-scene).

### What has been tested

Glance is young. One person uses it every day, on a Windows 11 PC with three monitors and a TV, and on a Mac with Apple silicon. Displays vary a lot, so if something does not work on yours, please [open an issue][issues]. [Platforms and testing](docs/platforms.md) has the detail.

## Privacy

Glance has no account, no telemetry and no server of its own. Your scenes and settings stay in one file on your computer.

It uses the network for three things, and you can turn each of them off:

- **Phone remote.** A page on port 7420, for devices on your home network that have the key in its link. Linked computers and the Stream Deck plugin use the same port and key. So that computers can find each other, Glance also answers a search on UDP port 7421 from your own network with its name, and nothing else. Make a new key at any time to stop old links working. Do not forward these ports on your router.
- **TV check.** Glance asks TVs on your home network whether they are on. The first time, it tries each address on your network once to find the TV.
- **New versions.** Glance asks GitHub whether a newer release exists, when it starts and once a day. It sends nothing about you or your screens, and downloads a new version only when you press Update and restart. This is the only request that leaves your home network.

The small pictures of your screens in "Right now" are taken on your computer and shown in the Glance window. They go nowhere else. The pictures you choose for scenes also show on the phone page, to devices that have the key.

## Build from source

You need [Rust](https://rustup.rs), [Node.js](https://nodejs.org) and, on Windows, the Visual Studio C++ build tools.

```sh
git clone https://github.com/leemcdonaldbuilds/glance-displays.git
cd glance-displays/ui
npm install
npx tauri build
```

On Windows the app is then at `target\release\glance.exe` in the repository folder. It is built with [Tauri 2](https://tauri.app), Rust, React and TypeScript. [How it works](docs/platforms.md#how-it-works) explains how it talks to your displays, and [CONTRIBUTING.md](CONTRIBUTING.md) covers working on it.

## Contributing

Contributions are welcome, including first ones. The most useful help right now:

- Tell us how it behaves on your screens, good or bad.
- Try Linux on real monitors, or an Intel Mac. The [test guide](docs/TESTING.md) says what to check.
- Try the Stream Deck plugin on a physical Stream Deck.
- Help the TV check work with makes other than Sony.

[CONTRIBUTING.md](CONTRIBUTING.md) says how to build, where things live and what a pull request should include.

## Licence and credits

[MIT](LICENSE). The pictures on this page show made-up desks, and the moving ones are drawings, not recordings. The desk photos are from [Unsplash](https://unsplash.com), and each photographer is credited in [`index.json`](ui/public/art/index.json). The robot was made with [PixelLab](https://pixellab.ai). Outside Windows, the icons are [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) by Microsoft, under the MIT licence.

<div align="center">

<img src="docs/img/mascot/cheer.gif" alt="The Glance robot cheering." width="128">

If Glance saves you a trip to display settings, please [star the repo][repo]. It is how other people find it.

</div>

[repo]: https://github.com/leemcdonaldbuilds/glance-displays
[releases]: https://github.com/leemcdonaldbuilds/glance-displays/releases
[issues]: https://github.com/leemcdonaldbuilds/glance-displays/issues
