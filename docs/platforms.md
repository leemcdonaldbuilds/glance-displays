# Platforms, testing and how it works

## Platform support

| Platform | State |
| --- | --- |
| Windows 10 and 11 | In daily use on Windows 11. Not tried on Windows 10. |
| macOS | In daily use on one Mac: a Mac Studio with Apple silicon and three monitors. Not tried on an Intel Mac or a MacBook. |
| Linux | New in 0.3. Tried in virtual machines on Ubuntu 24.04 (GNOME, Wayland), Fedora (KDE Plasma 6, Wayland) and Linux Mint (Cinnamon, X11). Not yet on real monitors. |

What the macOS and Linux versions do. The macOS one has run on one real Mac, and [the hardware notes](hardware-notes.md) say what its monitors answered. The Linux one has run in virtual machines only, so input switching there is untried:

- **macOS.** Layouts, resolution, sound output and volume. Screens that take their sound over HDMI or DisplayPort have no volume the computer can set. A display that a scene turns off shows a copy of the main display, because macOS has no supported way to switch a connected display off. Input switching and monitor power work on Macs with Apple silicon, over DisplayPort and USB-C. They are not written for Intel Macs yet, and the HDMI socket on some Macs does not pass the commands on. The "Right now" pictures need the Screen Recording permission.
- **Linux.** Glance drives the tool your desktop already has: `xrandr` on X11, `wlr-randr` on Sway and Hyprland, `kscreen-doctor` on KDE, and `gdbus` on GNOME. Input switching and power need `ddcutil` and access to the i2c devices. Sound needs `pactl`. There are no "Right now" pictures. The tray icon opens the desktop's own menu, with the scenes, sound, Send and Bring back, other inputs and each linked computer, and Quick controls opens Glance's full menu. Messages come as desktop notifications. GNOME on Wayland gives apps no global shortcuts, so bind a desktop shortcut to `glance --scene "Desk"` instead. That works on every system: a second start hands the scene to the copy already running.

The interface is the same code on every platform. Only the layer that talks to the displays, and the tray menu on Linux, are written per platform. So far only the Windows and macOS ones have run on real screens.

## What has been tested

Used on real screens by a person, on one Windows 11 PC with three monitors and a TV: switching scenes, the automatic undo, and switching a monitor's input.

Linked computers have been tried between that PC and one Mac: pairing with the PIN, and starting scenes in both directions. Asking the other computer to hand a monitor back is newer and has had little real use. The Stream Deck plugin has not been used with a physical Stream Deck.

Built on that same PC, with less real use behind them: hold my layout, suggestions when a display comes or goes, the on-screen Identify, shortcuts, start with Windows, per-scene resolution and sound, the wiring screen, the TV standby check and the phone remote.

Displays vary a lot. If something does not work on yours, please [open an issue][issues] with the details the template asks for.

## Updates

Glance tells you when a newer version exists. A copy installed with the Windows installer, the macOS disk image or the AppImage can then update itself when you press Update and restart: it downloads the new version, checks it carries this project's signature, installs it and starts again. A copy installed from a `.deb`, an `.rpm` or a package manager is updated the way it was installed.

Updating itself has been through one real update so far, from 0.2.2 to 0.2.3 on Windows. Packages for winget, Scoop, Homebrew and the AUR are being prepared in [`packaging/`](../packaging/) and none is published yet.

## How it works

- **Layouts.** On Windows, Glance reads and sets the display configuration through the CCD API (`QueryDisplayConfig` and `SetDisplayConfig`). It recognises a display by its monitor device path, which survives reboots, and not by the adapter id, which does not.
- **Inputs and power.** DDC/CI commands go over the display cable: VCP code `0x60` selects the input and `0xD6` sets the power mode.
- **Undo.** Before a change, Glance saves the layout Windows had. If you do not keep the new one in time, it puts the old one back.
- **The app.** [Tauri 2](https://tauri.app): a Rust core ([`core/`](../core/)), a Rust shell with the tray and the small windows (`ui/src-tauri/`), and a React and TypeScript interface (`ui/src/`).

[issues]: https://github.com/leemcdonaldbuilds/glance-displays/issues
