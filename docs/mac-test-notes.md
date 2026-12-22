# Mac test notes

A running log of the first real macOS round, kept so the Windows side can see what happened here.
Newest findings go under the heading they belong to.

## The machine

- Mac Studio (Mac13,1), Apple M1 Max, macOS 27.0.1.
- Three monitors, each on its own Thunderbolt socket, each carrying DisplayPort.
  Nothing is on the Mac's HDMI socket.

| Where | Monitor | In use at | DDC/CI | Inputs it lists |
| --- | --- | --- | --- | --- |
| Left | Dell S2721DS | 2560 x 1440, 75 Hz | Answers | `0x0F`, `0x11`, `0x12` |
| Middle | Dell P3421W | 3440 x 1440, 60 Hz | Answers | `0x1B`, `0x0F`, `0x11` |
| Right | Dell U2515H | 2560 x 1440, 60 Hz | Answers | `0x0F`, `0x10`, `0x11`, `0x12` |

All three report `0x0F` as the input the Mac is on, and power mode 1 (on).
The left monitor's DisplayPort socket is fed through a switch box.
On the right monitor `0x0F` is the Mac and `0x10` is the Windows PC.

- Built with Rust 1.100.1 and Node 22.22.3. Nothing had to be installed to build.
  Two extra Rust targets were added for checking only: `x86_64-pc-windows-msvc` and
  `x86_64-apple-darwin`.

## What works

- `cargo build -p glance` builds on the Mac with no changes.
- `glance-core list` finds all three monitors with the names macOS shows, in the right order
  from left to right, with the right sizes and refresh rates.
- `glance-core settings` lists the modes of each monitor.
- `glance-core audio` lists the sound outputs and marks the one in use.
- `glance-core ddc` reads the current input, the list of inputs and the power mode from all
  three monitors. New, see below.
- `cargo test` and `npx tsc --noEmit` pass.
- `cargo check -p glance-core --target x86_64-pc-windows-msvc` passes, so the shared changes
  below have not broken the Windows build of the core.

## What was fixed

### Monitor inputs and power on Apple silicon

There was no DDC/CI on macOS at all: `ddc_monitors` gave an empty list and `set_vcp` gave an
error. It is now written for Apple silicon in `core/src/macos_ddc.rs`.

- It uses the display driver's own I2C calls (`IOAVServiceReadI2C` and `IOAVServiceWriteI2C`).
  They are private, so they are looked up by name while running. A Mac without them still
  starts Glance and reports that nothing can be switched.
- Finding which socket a display is on took one surprise. The part of the system that talks
  to the monitor and the part that knows what the monitor is sit in different branches of the
  device list. They are joined by a name: the talking end hangs off
  `dispext1:dcpav-service-epic:0` and the display driver hangs off `dispext1`.
- A display is matched to its socket by the place macOS gives for it
  (`IODisplayLocation`), which was an exact match for all three here. If macOS will not say,
  it falls back to maker, model and serial number, and refuses to guess between two that
  look the same.
- The messages themselves (check bytes, reading an answer, reading the capabilities a piece
  at a time) are in `core/src/parse.rs` with tests, so they are checked on every system.
- The first read takes about two seconds a monitor, because the capabilities arrive about 32
  letters at a time. They are remembered after that, as on Windows.
- Displays now report "DisplayPort" or "HDMI" as their connector on Apple silicon. Before,
  every external display said "Other", which also stopped a TV being recognised as a TV.

Only reading has been tried so far. Changing an input and turning a monitor off are next, with
someone at the desk.

## What does not work, and why

- **Intel Macs have no input switching or power.** They need a different, older set of calls
  (IOFramebuffer I2C). There is no Intel Mac here to try it on, so it is not written. Glance
  says so if you try.
- **The HDMI socket on the first Apple silicon Macs does not pass DDC/CI.** Not tested here,
  because nothing is plugged into it. Expect a monitor on that socket to show as one Glance
  cannot switch.

## Still to do

- Run the app itself: first run, the tour, the menu bar icon and its menu.
- Identify, scenes, "Keep this?", rearranging, resolution and scale.
- Send the right monitor to the PC and bring it back. Check the switch box caution on the left.
- Turn a monitor off and on from Glance.
- Sound output and volume. Per-app volume is Windows only and must say so or stay hidden.
- Phone remote, and linking with the Windows PC.
- Sony TV pairing and power.
- Start at login, updates, light and dark.
- The built app from `npx tauri build`, and the 0.2.2 disk image from the release.
- Text in the window that says "Windows" or "This PC" on a Mac.
