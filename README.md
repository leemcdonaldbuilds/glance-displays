# Glance (working name)

A tray app for display scenes: saved layouts, input switching, and suggestions when a
display turns on, turns off or moves to another computer. Replaces Monitor Profile Switcher.

## State (20 Dec 2026)

Working on the real screens (Lee tried them): switching scenes, the 10 second undo, and switching a monitor's input.

Built but not yet tried by a person: hold my layout, suggestions when a display comes or goes, the on-screen identify flash, shortcuts, start with Windows.

- `core/` reads displays, applies a layout, puts one back, and sends DDC/CI input and power commands.
- `ui/src-tauri/` is the app: tray icon, main window, a small menu window and a small pop-up window by the tray. The main window is the brain and stays loaded while hidden; the small windows only draw what it tells them.
- `ui/src/` is the interface. In a plain browser it runs as a mockup on made-up data (`data.ts`); inside the app it uses real data (`live.ts`).
- Settings are saved to `%APPDATA%\app.glance.displays\glance.json`.

Not done: resolution and refresh rate changes, wallpaper and screenshot grabbing in the real app, the setup flow on real data, bringing over the old Monitor Profile Switcher profiles, an installer, macOS and Linux.

## Building

Rust needs the VS 2019 build tools environment, which the two scripts set up.

- `build.cmd build -p glance` builds the development app at `target\debug\glance.exe`. It loads the interface from the dev server, so run `npm run dev` in `ui/` first.
- `dev.cmd build` builds the standalone app at `target\release\glance.exe`.
- `target\debug\glance-core.exe list | ddc | check <name words>` are read-only checks. `check` asks Windows whether it would accept a layout without applying it.

## Plan

Tauri 2: Rust backend, this web UI in the window, tray menu and pop-ups. Tauri runs on
Windows, macOS and Linux, so only the display layer needs writing per platform.

Rust side on Windows:
- Layouts: QueryDisplayConfig / SetDisplayConfig. Match displays by monitor device path
  (EDID), not adapter id, which changes between boots.
- Inputs and power: DDC/CI through dxva2 (VCP 0x60 input select, 0xD6 power).
- Events: WM_DISPLAYCHANGE and monitor device arrival and removal.
- "Hold my layout": re-apply the current scene when Windows adds a display by itself.

## Measured on this PC

- Dell P3421W (main): DDC works. Inputs 0x1B USB-C, 0x0F DisplayPort, 0x11 HDMI. It reported
  current input 0x1B on 19 Dec and 0x0F on 20 Dec while showing this PC both times, so which
  input is "this PC" is not settled. Setup should read it live and let Lee confirm.
- Dell U2515H (right): DDC works. Inputs 0x0F DP, 0x10 mDP, 0x11 HDMI 1, 0x12 HDMI 2.
- Dell S2721DS (left, via switch box) and the Sony TV were not connected when tested.
- Old profiles: Normal (main only, Alt+L), Working (main + right), Working All (left +
  main + right + TV), Gaming (TV only, 1080p 60 Hz).
