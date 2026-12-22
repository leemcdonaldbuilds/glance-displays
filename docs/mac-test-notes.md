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
- CI passes on Windows, macOS and Linux with these changes in.

Seen by a person in the dev build (`npx tauri dev`), tests B1 to B5:

- First run opens the tour with the robot. Six slides, with their animations. Icons and text
  look right.
- After the tour Glance lists all three screens by name. The cables screen and Done lead to
  "You're all set" with confetti, then the main window.
- The menu bar icon is there. Its menu opens under it with the scene and closes on a click elsewhere.
- Closing the window keeps Glance in the menu bar, and Open Glance brings the window back.
- The map shows the three screens in desk order and in proportion, with the middle one as Main.
- "Right now" shows small pictures of each screen.
- Identify puts the number and name on the correct real screen, on all three (C10).
- Each monitor's page lists its inputs with the one in use marked (D1).
- A new scene can be made and named, with the celebration the first time (C1).
- Turning a screen off in a scene makes it show a copy of the main screen, as designed for macOS,
  and the main screen keeps its own resolution (C2).
- "Keep this?" shows on the screens still in use. Letting it run out puts everything back (C3, C4).
- Keep it holds the layout, and the scene does not ask again (C5).
- Dragging a screen to the other side changes which way the pointer crosses (C6).
- Switching from the menu bar menu works and the tick moves (C8).
- macOS asked for Screen Recording and named Visual Studio Code, because a dev build is started
  from there. An installed copy should be asked under its own name. Not yet checked.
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

### Every icon was blank

The window's icons were glyphs from Segoe Fluent Icons, a font that only Windows has and that
nobody else may ship. On a Mac all 51 of them drew as nothing. Windows still uses the font. Other
systems now draw the same icons from shapes in `ui/src/icons.ts`, taken from Microsoft's Fluent UI
System Icons (MIT), so the two look alike. The file says how to add one.

Headings also fell back to Helvetica on a Mac, because their font list went from Segoe UI
straight to "any sans-serif". They now fall back to the system font.

### Windows words on a Mac

The window said "this PC", "Match Windows", "Windows adds it", "the tray", "by the clock" and
"firewall". `ui/src/os.ts` now works out the system and holds the words that differ. On Windows
every sentence is as it was. On a Mac they say "this Mac", "macOS", "the menu bar" and so on. The
phone page is served with "Mac" in place of "PC" too.

Add `?os=mac` to a demo address to see the Mac wording and icons in a browser on any system,
for example `http://localhost:5273/?demo=home&os=mac`.

Glance also calls this computer "This PC" inside its saved data, to mark which input is its own.
On a Mac that marker is now "This Mac". A backup moved between a PC and a Mac would not line up,
but it would not fit anyway, because the two systems name the screens differently.

### Per-app volume

It only exists on Windows. The choice in Settings, Sound and the mixers are now left out on other
systems, where before the choice was offered and then showed nothing.

### Shortcuts

- Recording a shortcut ignored the Command key, so Command, Shift and 1 was saved as Shift and 1,
  which would then fire while typing. Command is now recorded on a Mac, and Shift alone is refused there.
- Shortcuts show as Mac symbols on a Mac (for example ⌥1). They are still stored as "Alt + 1".

### Menu bar and Dock

- The menu bar icon was the light blue app icon, which is hard to see on a light menu bar. It is
  now a template image, so macOS draws it in its own menu bar colour.
- Glance sat in the Dock all the time, window or no window. It is now in the Dock only while its
  window is open, and not at all when started at login.
- With the window closed, clicking Glance in the Dock or opening it again from Finder did
  nothing. It now brings the window back.

Seen on screen: the menu bar icon and its menu, and the Dock icon leaving when the window
closes. The Dock icon did not come back when the window was reopened. The first try used
`set_dock_visibility`, which reported the app as back in the foreground while the Dock showed
nothing. It now switches the app's activation policy instead, and with that the Dock icon comes
back. In a dev build it is a plain "exec" icon, because a dev build is a bare program and not an
app. The built app has its own icon.

### Identify twice in a row

Pressing Identify on a second screen within a couple of seconds did nothing, and the log said
`a webview with label identify already exists`. A window that has been told to close is still
there for a moment, and the next one had the same name. Each Identify window now gets a name of
its own (`identify-0`, `identify-1`). This part is not Mac only, so it is worth one check on Windows.

With that fixed, a second Identify still seemed to wait for the first to fade. Two more changes:
the command no longer sleeps for 2.6 seconds before returning, and a new Identify no longer
closes the one before it, so several screens can show their number at once. Measured through the
real command path, two calls 0.6 seconds apart each had their overlay painted about 0.2 seconds
after the call, and the main window kept focus throughout. Waiting on a second look by a person.

### No way to apply changes to the scene in use

Not Mac only. Dragging a screen in the scene that is live changed the scene but not the screens,
and the button at the top stayed on "Live" and greyed out. The only way to apply was to switch to
another scene and back. The window now remembers what the live scene asked for when the screens
last took it. If the scene differs from that, the button reads "Apply changes" and the line beside
the name says the screens have not followed yet. It goes through the same "Keep this?" check as
any new layout, and going back leaves the button on "Apply changes". The code is in
`ui/src/App.tsx`, next to `proof`. Worth a check on Windows.

### A log of what happened, on every system

Asked for after the two display scene started flicking (see "Open problems"). Not Mac only.
Glance now writes what it did, what it was asked to do and what the screens did to `glance.log`
beside the settings, each line with the date and time in UTC:

- `started`, with the version and the system.
- `screens`, whenever the set of screens or their places changes, with names, sizes and places.
- `monitors say`, whenever a monitor's answer about its input or power changes.
- `apply`, with what was asked for and what the screens were before, then how it went and what
  they are now.
- `keep-or-go-back`: asking, kept, went back, or nobody answered.
- `size`, `scale`, `input`, `power` and `sound`, with how each went.
- `asked over the network by` an address, for the phone remote and linked computers.
- `window:` lines, for what the main window made of each change to the screens (left alone
  because Glance caused it, put back by "Hold my layout", or a different scene now in use), each
  scene start and why it did or did not ask "Keep this?", and each shortcut press.

Screens are named, not given by id, because an id can hold a serial number. No key, PIN or
pass goes in. At 512 KB the log becomes `glance.old.log` and a new one starts. Before this the
log held only errors from the windows and was deleted when it filled.

### Shortcuts could not be recorded

Clicking "Set" and pressing keys did nothing. A button in a Mac web view does not take the
keyboard when it is clicked, so its key handler never ran. While recording, the window now
listens for keys itself. A click anywhere else stops recording. The shortcuts already set are
switched off while a new one is being chosen, so pressing one does not switch scenes. Shared
code, so worth one check on Windows.

### No way to throw away changes to a scene

Not Mac only. After editing the scene in use there was "Apply changes" and nothing else. A
"Discard changes" button now sits beside it and puts the scene back to what the screens are
doing.

### Deleting a scene did not ask first

Not Mac only. "Delete this scene" now asks "Delete (name)?" with Cancel and Delete.

### Sockets with nothing plugged in were too easy to pick

Not Mac only. On a monitor's page every socket had the same weight, in the monitor's own order,
and the main monitor was sent to an empty HDMI socket by mistake. The list now leads with the
sockets that have a computer on them, each headed by the computer's name with the socket below.
Sockets with nothing plugged in sit behind a link ("2 more sockets with nothing plugged in") and
are drawn more quietly when shown. A line below links to Computers and cables, for saying what
is plugged into a socket.

## What does not work, and why

- **Intel Macs have no input switching or power.** They need a different, older set of calls
  (IOFramebuffer I2C). There is no Intel Mac here to try it on, so it is not written. Glance
  says so if you try.
- **The HDMI socket on the first Apple silicon Macs does not pass DDC/CI.** Not tested here,
  because nothing is plugged into it. Expect a monitor on that socket to show as one Glance
  cannot switch.

### Batch 6: sending monitors to the PC and back (D1 to D3)

All passed in the dev build on 22 December.

- Drawing the PC's cables in Computers and cables made sense and saved (G6).
- A monitor's page then lists "This Mac" and the PC first, with the empty sockets behind the link.
- Clicking the PC's row switched the monitor to the PC, and Glance showed it as away.
- Clicking "This Mac" brought it back from this Mac, with no need for the monitor's buttons.
  The log shows the middle monitor going to 0F and back to 1B, each confirmed by what the
  monitor answered a few seconds later.
- The left monitor's page has the note about the switch box.
- One notification per switch from the menu bar menu, and no blue ring.

### Batch 7: sound (E1 to E6, E4b)

All passed in the dev build on 22 December, on a Mac Studio with its own speakers, a USB
amplifier and three monitors on DisplayPort.

- Every output is listed and grouped. The monitors have no slider, the rest do.
- Starred outputs show in the sidebar and the menu bar menu.
- Clicking the other output in the menu moves sound and the dot.
- The slider in the menu sets the macOS volume and the menu stays open.
- Changing volume or mute in macOS shows in Glance within a few seconds.
- A name of your own shows everywhere, and "Loudest it can go" at 50 stops the slider at 50.
- A scene with its own output moves sound when it starts, and the log shows it going back when
  the next scene starts.

To check: the log has seven requests to move sound to a virtual output (Hue Sync Audio) in ten
seconds, each reported ok by macOS. Either it was clicked seven times or macOS said yes and did
not switch.

After the dev build was restarted, each scene started once per click in the log.

### Batch 8: backups, starting fresh and colours (G1 to G4, B6)

Passed in the dev build on 22 December: saving a backup into Documents, restoring it, starting
fresh and the tour running again. Light and dark were both readable.

The light colours were too flat: the sidebar and the middle panel were nearly the same grey,
and the soft glow behind the window that dark has could not be seen. Not Mac only. Light now has
a slightly darker, cooler window background, a whiter middle panel, firmer outlines and dividers,
and a glow of its own in blue and teal. The band under the map ("Not in this scene") was a heavy
grey in light and is now a faint one.

### Batch 9: phone remote and the Windows PC (H2, H3, H6 to H8, D4)

In the dev build on 22 December, with the Mac on a cable and the PC on the same router.

- The phone page loads from the copied link and lists scenes and screens. Tapping a scene
  switches the Mac and the page follows.
- The PC is found under "Other computers". Pairing with the six digit PIN works, both celebrate
  and each lists the other.
- Each computer can start the other's scenes. Mac to Windows and Windows to Mac both work.
- Turning a monitor off from the phone worked. Turning it back on did not, because there was
  nothing to press. See below.

### A monitor turned off from the phone could not be turned on again

Not Mac only. The phone page had "Turn off" and no "Turn on". The middle monitor went dark,
stayed in the Mac's desktop, and the page went on offering "Turn off". It only woke when an input
button was pressed.

A monitor that still answers after it is turned off now counts as switched off: the phone page
and the main window say "Switched off", and the page offers "Turn on". The middle monitor
(P3421W on USB-C) is one of these, and the log shows it answering "power 4" while off. A monitor
that stops answering when it is off cannot be woken from the computer at all. Those still show
as off or unplugged with no button, and need their own power button.

The log lines for requests from the phone and linked computers gave the screen's id, which
holds its serial number. They name the screen now.

### Batch 10: power again, staying in step, and the TV

- Restoring the first backup after "Start fresh" brought everything back (G4).
- A scene change on the PC shows on the Mac within a few seconds (H7, H8).
- With Glance quit on the PC, the Mac shows it as not reachable, and it comes back without
  relinking (H9, H10).
- Both the middle monitor (USB-C) and the right one (DisplayPort) keep answering this Mac after
  they are turned off, so both can be turned on again from it.
- The main window said "Switched off" but the phone page did not, and neither had a way to turn
  the monitor on. Fixed below.
- A PC scene started from the Mac did not turn the TV on or fetch a monitor. Fixed below, once
  the PC has the new build.

### Turning a monitor on, second go

The phone was showing a copy of the page it had kept, from before "Turn on" existed. The page
and every answer are now sent with "do not keep a copy". The monitor's own page in the main
window had no power button at all. It now has "Turn off" beside Identify, which becomes "Turn
on" when the monitor says it is off. Not Mac only.

### A scene started from somewhere else asked a question nobody could see

Not Mac only, and it matters most on the computer that is not being looked at. When a scene
wants a screen that is off or showing another computer, Glance starts the scene without it and
asks, in a corner pop-up, whether to bring the screen back. A scene started from the phone or
from a linked computer asked the same question, on a computer whose screens may all be showing
something else. So the TV stayed off and the monitor stayed where it was.

A scene started from a phone, a linked computer or the web address no longer asks. It fetches
every screen it wants that it can: it wakes a TV, turns on a monitor that says it is off, and
presses the input button of a monitor that is showing another computer. Then it starts the scene
again with them. Scenes started at the computer itself (window, menu, shortcut) still ask.

What it still cannot do: fetch a monitor that has stopped answering this computer. Many monitors
on DisplayPort drop the link to the computer they are not showing, and then only the computer
that has the monitor can send it over. "Bring back" now asks
the linked computer to do that. Not tried on real hardware yet.

### Batch 11: power buttons and fetching screens

- "Turn off" and "Turn on" on the monitor's page in the main window work for the middle and
  right monitors, and the status reads "Switched off" in between.
- A scene that wants a monitor that is off turns it on (asked first, because the scene was
  started at the Mac).
- The phone page still showed "Turn off" for a monitor that was off. What the Mac sends the
  phone was right (checked: each screen has its "switched off" flag). The phone was still
  running the old copy of the page. The page now carries a mark, every answer carries the app's
  mark, and a page that sees a different one reloads itself. A phone holding a page from before
  this needs one reload by hand.

### Pop-ups that need an answer did not stand out

Not Mac only. A pop-up that asks ("Bring it back?", "Switch to Couch") looked the same as one
that only tells, and was easy to miss on a big desk. One that asks now has a dashed edge in the
accent colour that keeps moving, a soft halo, and its button filled in. With "reduce motion" on
the edge is solid and still.

### 0.2.3 and the macOS build

0.2.3 was tagged on 22 December with everything above in it. The Windows and Linux installers
built. The macOS job never got a machine from GitHub, three times, so 0.2.3 was published at
20:13 UTC with no `.dmg` and no Mac entries in `latest.json`. Until the job is run again, a Mac
on the installed 0.2.2 is told about 0.2.3 and cannot install it from inside the app.

Glance looks for a new version 20 seconds after it starts and then once a day.

### Batch 12 and the PC's update

Lee ran these on 22 December and all of them passed.

- The PC's installed 0.2.2 noticed 0.2.3 and updated itself.
- The phone shows "Switched off" and "Turn on" for a monitor that is off, and "Turn on" works.
- A Mac scene started from the phone turns on a monitor that is off, and fetches one that was
  sent to the PC, without asking.
- The "Bring it back?" pop-up's moving edge is easy to spot.
- The PC's TV scene started from the Mac's sidebar turns the TV on.

### After pulling 0.2.4

The PC side added a package (`uqr`, for the code the phone scans). Run `npm install` in `ui`
after pulling, or the dev window fails with "Failed to resolve import". With it installed the
Mac passes `cargo test` (30 app tests, 26 core tests), `npx tsc --noEmit` and `npm test` (23),
and the dev build starts as 0.2.4. Nothing in 0.2.4 has been tried by hand on the Mac yet.

## Open problems

- In a scene that leaves a monitor out, that monitor came back into the desktop and was pushed
  out again about every 15 seconds. It happened once, in the dev build, and a second try with the
  log running did not show it: the two display scene held for over a minute with no change to the
  screens. One suspect is fixed (see "Everything happened twice in the dev build"). If it comes
  back, the log will show whether macOS or Glance moves first.

## Seen in the log

- Setting an input works on Apple silicon. The log has `input: DELL P3421W to 11, ok`, and eight
  seconds later the monitor answered input 11. The U2515H took 10 and then 0F two seconds apart,
  both reported ok. A person still needs to say what the screens did.
- The middle monitor (P3421W) keeps answering this Mac while it shows the PC, and the Mac keeps
  counting it as in use. Showing the PC it answered input 0F, and when the PC stopped sending a
  picture it answered power 4. Back on the Mac it answers input 1B. So on that monitor the Mac
  looks to be on USB-C (1B) and the PC on DisplayPort (0F). To confirm with a person.
- "Apply changes" asks "Keep this?" for a layout not kept before and skips it for one that was.
  The log line for each start says which and why. The earlier report of no question was a layout
  already kept.

### Everything happened twice in the dev build

Not Mac only, dev build only. The log showed each menu click starting its scene twice, two
applies a few milliseconds apart, and "kept" twice. React runs set-up code twice in development
to catch mistakes, and the main window's listeners from the first run were never removed, because
they were still being put in place when the clean-up ran. They are removed now. The installed app
does not run set-up twice, so it never had this. It explains the two notifications on top of each
other.

### Blue ring on the first scene in the menu bar menu

The menu's first button had the keyboard, and the Mac web view drew its focus ring. The menu now
shows a ring only after Tab has been pressed.

### Cancel and Delete did not line up

The delete question now sits on a line of its own with the two buttons side by side below it,
the same width.

## Still to do

- Scale. Retest shortcuts, discard changes and the delete question.
- Sony TV pairing and power.
- Start at login, updates, light and dark.
- The built app from `npx tauri build`, and the 0.2.2 disk image from the release.
- The app icon is a bare outline with no background, which looks out of place in the Dock and
  Finder next to other Mac apps. It needs a drawn Mac icon.
- The tour's moving pictures show a Windows taskbar.
