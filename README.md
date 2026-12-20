# Glance (working name)

A tray app for display scenes: saved layouts, input switching, and suggestions when a
display turns on, turns off or moves to another computer. Replaces Monitor Profile Switcher.

## State (20 Dec 2026)

- `ui/` is a clickable prototype of the interface (React, TypeScript, Vite, Framer Motion).
  It runs in a browser on mock data that mirrors the real setup. `npm run dev`, then
  http://localhost:5273. Add `?view=main` to skip setup and `?still=1` to skip animations.
- `core/` is the Rust display library. So far it is read-only: `glance-core list` prints the
  connected displays (name, stable id, position, size, refresh) and `glance-core ddc` prints
  what each monitor reports over DDC/CI. Nothing changes the screens yet.
- The two are not connected yet. Next: a Tauri 2 shell that feeds `core` into the UI, then
  applying layouts and switching inputs.

## Building

Use `build.cmd` in place of `cargo` (for example `build.cmd build`). Rust picks the Visual
Studio 2022 linker by default, and that install has no C++ libraries, so the script loads
the Visual Studio 2019 Build Tools environment first.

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
