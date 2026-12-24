# Testing Glance

A script for trying a release on each system, and a way to report what happened. One pass on one
machine takes 20 to 40 minutes, depending on how many screens it has.

The Windows and macOS versions are in daily use, on one Windows 11 PC and one Mac with Apple
silicon. Linux has only run in virtual machines. Anything else here is waiting for its first real
test, so a failure is useful news. Please report it.

## How to use this

1. Pick a machine from the list below.
2. Install the release and work through the sections that apply. Each test has a letter and a number.
3. Open a [test report](https://github.com/leemcdonaldbuilds/glance-displays/issues/new?template=test_report.md)
   and note each test as pass, fail or skipped. For a fail, say what you saw.

Before testing on a computer you rely on, save a backup in Glance (Settings, Backups) if it is
already installed. On a virtual machine, take a snapshot first so you can test the install again.

## Which machines

### What a virtual machine can and cannot tell you

A virtual machine is good for sections A, B, G, H and K: installing, first run, settings, the
network and uninstalling. It usually has one pretend screen and no real monitor behind it, so
sections C to F need real hardware.

To give a Proxmox virtual machine more than one screen, set its Display to "SPICE dual monitor"
(or three or four) and connect with a SPICE viewer such as virt-viewer. That is enough for
section C on Windows and on X11.

### First round

| Machine | Why | Sections |
| --- | --- | --- |
| Windows 11, the PC Glance was built on | The baseline. Upgrade over the copy in daily use. | All |
| Windows 11, clean virtual machine | Proves the installer on a PC that has never had Glance or its build tools. | A, B, G, H, K |
| Windows 10 22H2, clean virtual machine | Never tried. Windows 10 does not ship the WebView2 runtime, so the installer has to fetch it. | A, B, G, H, K |
| A Mac with at least one external monitor | The only real test of the macOS version. | All except D inputs |
| Ubuntu LTS, default desktop (GNOME on Wayland) | The most common Linux desktop. Uses the `gdbus` path. | A, B, C, G, H, K |
| Fedora KDE (Plasma on Wayland) | Uses the `kscreen-doctor` path. | A, B, C, G, H, K |
| Linux Mint (Cinnamon on X11) | Uses the `xrandr` path. | A, B, C, G, H, K |

### Second round

| Machine | Why |
| --- | --- |
| Steam Deck in desktop mode, docked to a monitor or TV | Real screens on Linux KDE, and a read-only system, so only the AppImage works. |
| Arch with Sway or Hyprland | Uses the `wlr-randr` path. Also the place to try the AUR package. |
| A Linux PC with a real monitor on DisplayPort | The only test of input switching on Linux (`ddcutil`). |
| An Intel Mac, and a Mac on macOS 13 | The download is one file for both chips. The oldest supported macOS is 10.15. |
| A laptop that docks | Screens that come and go are what suggestions are for. |
| Windows with scaling other than 100% or 150%, or with one HDR screen | Layout sums and the keep-or-go-back cards depend on scale. |

### Linux: decided, not bugs

Lee has looked at these and chosen to keep them. Don't report them again.

- **GNOME overlays are opaque black.** The keep-or-go-back card and the display numbers sit on a
  black screen on GNOME, not over a dimmed desktop. GNOME does not let them be see-through.
- **"Usual settings" while a scene sets its own mode.** The display panel shows and edits the
  monitor's usual mode, with a note saying the scene sets its own. That is on purpose.
- **Network name is the hostname.** On Linux, Glance's name on the network starts as the
  computer's hostname.

Also expected, on every system:

- **A scene kept before switches without asking.** Once a scene has been kept on the same
  screens, starting it again (from the window, the tray, a shortcut or `glance --scene`) switches
  straight away with a "Switched to ..." message, and no keep-or-go-back card. A scene that has
  never been kept, or whose screens have changed since, always asks.
- **Linux: the card comes to the front.** On KDE, Glance asks KWin (with a small KWin script) to
  keep the card above other windows and give it the keyboard, because a command run from a
  terminal carries no activation token. Where a launcher or shortcut does give `glance --scene`
  a token, Glance uses it for the card. Tested on the VMs from a terminal, with Firefox, Dolphin
  or the terminal in front; the token path is not tested yet.

## Details to note first

Put these at the top of your report:

- Glance version (Settings, About).
- System and version. On Linux also the desktop and whether it is Wayland or X11
  (`echo $XDG_CURRENT_DESKTOP $XDG_SESSION_TYPE`).
- Real machine or virtual machine.
- Each screen: make and model, which socket it is on (HDMI, DisplayPort, USB-C), and whether a
  dock, adapter or KVM sits in between.
- Which file you installed.

Where Glance keeps its settings and log, in case a report needs them:

| System | Folder |
| --- | --- |
| Windows | `%APPDATA%\app.glance.displays` |
| macOS | `~/Library/Application Support/app.glance.displays` |
| Linux | `~/.config/app.glance.displays` |

Do not attach `remote.json` from that folder, or paste the phone link. Both hold the key to your
screens.

`glance.log` in that folder is the file to attach. It lists what Glance did, what it was asked to
do and what the screens did, each line with the date and time in UTC. It names your screens,
scenes and sound devices and the home network addresses that asked Glance to do something. It
holds no key, PIN or pass. When it reaches 512 KB it becomes `glance.old.log` and a new one starts.

## A. Install

| Test | Do this | Expect |
| --- | --- | --- |
| A1 | Download the file for your system from the Releases page. | The download finishes and the file size matches the page. |
| A2 | Run it. | Windows warns "Windows protected your PC" and runs after More info, Run anyway. macOS refuses a double-click and opens after right-click, Open. Linux installs without errors. |
| A3 | Windows `.exe` only: read each page. | The first page has the robot down the left. After the files copy, a "Make it yours" page shows three ticked choices with pictures. |
| A4 | Windows `.exe` only: untick "Start when I sign in" and finish with "Run Glance" ticked. | Glance opens. Later, in Settings, General, "Only when I open it" is the chosen card. |
| A5 | Look for Glance where the system lists apps. | It is in the Start menu, Applications or the app launcher, with its icon. |
| A6 | Linux: install without the helper tools, then start Glance. | It starts and does not crash. Note what it says about the missing tool, if anything. |
| A7 | Windows 10: watch the install. | It fetches the WebView2 runtime if the PC lacks it, then carries on. |

## B. First run

| Test | Do this | Expect |
| --- | --- | --- |
| B1 | Start Glance for the first time. | The robot says hello beside a small desk that moves when you press Work, Focus or Film night. "Show me around first" opens a six-slide tour. "Skip setup" goes straight to the main window. |
| B2 | Press "Set up my screens" and carry on to "Are these your screens?". | Every connected screen is there, placed as on your desk. Press one: its number flashes on the real screen. Rename it and change its colour. Turn on another screen and it appears by itself. |
| B3 | Press "These are right". | Five cards offer a first scene, a phone, another computer, cables and speakers. All are optional. Do one and come back: its card has a tick. The button at the bottom opens the main window with the robot and confetti. |
| B3a | Look at the foot of the sidebar. | "Getting started" lists what is left. Its arrow folds it away, the cross on an item leaves it out, and "Hide this list" removes it. Settings, General brings it back. |
| B3b | Choose "Build your first scene", pick what it is for, press screens on and off, create it. | Your screens do not change yet. The scene opens and its Switch button glows. Switch and keep it: "Switch to it" gets a tick. |
| B3c | Open Glance on your phone from the code. | "Connect your phone" gets a tick when the phone's page opens, not when the code is shown. |
| B3d | Update from an older version with scenes already made. | No setup runs. The list is folded, with what you already have ticked, or is not there if nothing is left. |
| B4 | Find the tray icon (menu bar on macOS). Click it. | A menu opens near the icon with your scenes. Clicking outside closes it. |
| B5 | Close the main window. | Glance keeps running in the tray. The tray menu's Open Glance brings the window back. |
| B6 | Settings, General: try Light, Dark and Match Windows. | The window changes at once and text stays readable in each. |
| B7 | macOS: look at "Right now" in the sidebar. | macOS asks for Screen Recording permission. After you allow it and restart Glance, small pictures of the screens appear. Without it, Glance still works. |

## C. Scenes

Needs two or more screens.

| Test | Do this | Expect |
| --- | --- | --- |
| C1 | Press "New scene". Pick what it is for, press screens on or off, name it and press Create scene. | "Build a scene" opens with the screens of the scene you were on. The new scene appears in the list with its name. The first one gets a small celebration. Cancel goes back and adds nothing. |
| C2 | In the new scene, click a screen on the map and turn it off for this scene. Press the button to use the scene. | That screen goes dark or drops out of the desktop. On macOS it shows a copy of the main screen instead, because macOS cannot switch a connected screen off. |
| C3 | Watch the other screens after C2. | A large "Keep this?" card with a countdown appears on every screen that is still on. |
| C4 | Let the countdown run out. | The screens go back to how they were. |
| C5 | Use the scene again and press Keep it. | The layout stays. Using the same scene later does not ask again. |
| C6 | Drag a screen to the other side of its neighbour on the map and use the scene. | The pointer now crosses between screens the new way round. |
| C7 | Change one screen's resolution or scale in the scene and use it. | The screen changes. Go back and it returns. |
| C8 | Switch scenes from the tray menu. | Same result as from the window. The tick moves to the scene in use. |
| C9 | Set a keyboard shortcut on a scene and press it with another app in front. | The scene switches. |
| C10 | Press Identify. | A large number or name shows on each real screen, not inside the Glance window. |
| C11 | Delete a scene. | The scene goes from the list and the tray menu. Note whether it asked first. |

## D. Inputs and power

Needs a real monitor that takes commands from the computer (DDC/CI). Most monitors on DisplayPort
or HDMI do. Most TVs, and screens behind some docks and KVMs, do not.

| Test | Do this | Expect |
| --- | --- | --- |
| D1 | Open a monitor's page from "Right now". | Its inputs are listed, with the one in use marked. A screen Glance cannot switch says so plainly. |
| D2 | With a second computer on another input, send the monitor to it. | The monitor switches. Glance shows that screen as away, not as broken. |
| D3 | Switch it back from the monitor's own buttons. | Within a few seconds Glance shows the screen as here again, and may suggest a scene. |
| D4 | Turn a monitor off from Glance, then on. | It sleeps, then wakes. |
| D5 | A TV on HDMI: put it in standby with its remote. | Sony TVs on the network show as "Switched off". Other TVs keep looking connected, and Glance says it cannot tell. |
| D6 | Linux: run D1 without access to the i2c devices. | Glance says input switching needs `ddcutil` and access. It does not hang. |

## E. Sound

| Test | Do this | Expect |
| --- | --- | --- |
| E1 | Settings, Sound. | Every output is listed, grouped by the device it belongs to, with a volume slider where the system allows one. On macOS a screen that takes sound over HDMI or DisplayPort has no slider, because only the screen can set its volume. |
| E2 | Star two outputs. | Both appear in the sidebar and the tray menu, one line each. |
| E3 | Click the unselected one in the tray menu. | Sound moves to it. The dot moves with it. |
| E4 | Drag a volume slider in the tray menu. | The system volume for that output follows. The menu stays open. |
| E4b | macOS: drag the slider for the built-in speakers, then for USB or Bluetooth headphones if you have them. Press mute. | The macOS volume in the menu bar follows each time, and back the other way within a few seconds. Never tried on a real Mac, so note exactly what happens for each device. |
| E5 | Press the pencil, give an output your own name and set "Loudest it can go" to 50. | Your name shows everywhere. The slider stops at 50. Turning it up elsewhere gets pulled back within a few seconds. |
| E6 | Give a scene its own sound output and switch to it. | Sound follows the scene. |

## F. Suggestions and "hold my layout"

| Test | Do this | Expect |
| --- | --- | --- |
| F1 | With "Hold my layout" chosen in Settings, plug in or turn on a screen that the current scene does not use. | The layout stays as it was. A small pop-up near the tray offers a scene that uses the new screen. |
| F2 | With "Windows adds it" chosen, do the same. | The system adds the screen as it normally would. |
| F3 | Unplug a screen a scene needs. | That scene shows a warning triangle with the reason on hover, in the window and the tray menu. |
| F4 | Laptop: dock and undock. | Glance suggests the docked scene, then the laptop-only one. It never leaves you with no working screen. |

## G. Settings, backups and starting fresh

| Test | Do this | Expect |
| --- | --- | --- |
| G1 | Settings, Backups, Save backup. Then Open folder. | A dated file is in `Documents\Glance backups` (the Documents folder on macOS and Linux), and it is listed in Glance. |
| G2 | Rename a scene. Then Restore the backup and confirm. | The old name is back. A second backup, "Saved before a restore", is listed. |
| G3 | Start fresh and confirm. | Glance forgets everything and the tour starts again. A "Saved before starting fresh" backup exists. |
| G4 | After G3, restore your first backup. | Scenes, names, colours, cables and sound favourites are all back. |
| G5 | Settings, General: choose "Glance starts by itself", sign out and back in. | Glance is in the tray with no window. |
| G6 | Settings, Your desk, Computers and cables: add a second computer and drag a cable to a monitor's socket. | The cable draws and stays after a restart. |

## H. Network

Needs a phone, and for H6 onwards a second computer with Glance installed. All devices on the
same home network unless the test says otherwise.

| Test | Do this | Expect |
| --- | --- | --- |
| H1 | First start with phone control on. | Windows asks once to allow Glance through the firewall on private networks. macOS may ask to accept incoming connections. Linux with a firewall on needs TCP port 7420 and UDP port 7421 opened by hand. |
| H2 | Phone and network (the phone button in the sidebar), Phone: Copy link. Open it on a phone on the same Wi-Fi. | A page like the tray menu lists your scenes with their pictures and icons, then monitors and sound. |
| H2b | Phone and network, Phone: scan the code with the phone camera. Then press Hide code, and Show code. | The code is there without a click, and the phone page opens already paired. Hide code covers it and Show code brings it back. |
| H3 | Tap a scene on the phone. | The computer switches. The phone page shows the new scene as current. |
| H4 | Phone on mobile data, Wi-Fi off. Open the link. | It does not load. Nothing outside your home can reach Glance. |
| H5 | Press New key, then Make a new key. Reload the old link on the phone. | "Wrong or missing key". The new link works. |
| H6 | On computer B open Phone and network, Computers. | A is listed by name within about two seconds. If not, press Look again, and note whether a firewall prompt appeared on either computer. |
| H6b | Press Pair beside A. | A's Glance window comes to the front showing a six-digit PIN and B's name. |
| H6c | Type a wrong PIN on B. Then the right one. | The wrong one is refused. The right one gives a celebration on both, and each computer now lists the other in its sidebar with a green dot and its scene. |
| H6d | Start pairing, then type a wrong PIN five times. | The PIN stops working and A's PIN screen closes. Pair starts a new one. |
| H6e | Start pairing and wait two minutes. | The PIN has run out and A's PIN screen has closed. |
| H6f | Press Pair, then Cancel on A's PIN screen. | A's screen closes. Note what B says when you then type the PIN. |
| H7 | On B, open A in the sidebar and click one of its scenes. | A's screens switch. B's sidebar follows within a few seconds. |
| H8 | On A, open B in the sidebar and click one of its scenes. | B's screens switch. One pairing links both ways. |
| H9 | Quit Glance on A, or put A to sleep. | Within about 15 seconds B shows A as not reachable. Its scene buttons are greyed. B does not slow down or hang. |
| H10 | Start Glance on A again. | B shows it as reachable again without relinking. |
| H11 | Press New key on A. | B says A made a new key and asks you to link again. |
| H12 | On A, turn phone control Off. | B says the remote is switched off on that computer. The phone link stops too. |
| H13 | On B, open "Not found? Paste its link instead" and paste a link with a public address, such as `http://8.8.8.8:7420/#` followed by 32 zeros. | Glance refuses: it only links to computers on your home network. |
| H14 | On A, press Copy link under Phone and network, send it to B and paste it into the same box on B. | B links to A one way, without a PIN. This is the fallback for networks where the search finds nothing. |
| H15 | Turn a VPN on, on the computer running Glance. Copy the phone link. | The link still shows the home network address, not the VPN's. If the VPN blocks local traffic, the phone cannot connect and other computers cannot find this one. That is the VPN's doing. |
| H16 | One device on wired, one on Wi-Fi, same router. | H2 and H6 work. |
| H17 | Put the phone, or the second computer, on a guest Wi-Fi network. | The phone page does not load and the search finds nothing. Guest networks keep devices apart, and Glance cannot change that. Note it if your router behaves differently. |
| H18 | Two networks joined by a router, for example a mesh in router mode or a separate VLAN. | The search is expected to find nothing, because it only reaches the local network. Pasting a link may still work if the router passes traffic between them. Note what happened. |
| H19 | From any computer on the network: `curl -H "Authorization: Bearer YOUR_KEY" http://ADDRESS:7420/api/state` | JSON with `name`, `scenes` and `displays`. Without the header: 401. |
| H20 | Phone and network, Network: choose "Go by the cable" for TVs, then "Ask the TV". | No errors either way. With no TV on the network, nothing changes. |
| H21 | Two linked computers sharing a DisplayPort monitor. Tray menu: Send to the other one, wait, then Bring back. | The row says "Showing <name>" while it is away. Bring back asks the other computer, and the corner says the monitor is back. If it fails, the corner says so. |
| H22 | The same with Glance closed on the other computer. | No false success. The row or the corner says to use the monitor's own button. |
| H23 | Tray menu, open the linked computer. Switch its scene, send and bring back a monitor. | Same rows as this computer's own. The corner reports what really happened. |
| H24 | Open <name>, Scenes. Rename one, Save. Then change the same scene on both computers and save here second. | The first save shows on the other computer. The second asks "Use theirs" or "Keep mine" and nothing is lost before you choose. |
| H25 | Link a computer that runs 0.2.3 or older and open its page. | Scenes and monitors work. Everything else says "Update Glance on <name>". |
| H26 | Phone page with a linked computer on, then asleep. | A row of computers at the top. Each shows its own scenes, monitors and sound. The one asleep says it is not answering, and the others stay quick. |
| H27 | With nothing linked, look at the tray menu, the sidebar and the phone page. | No send, bring back or other computers anywhere. Each monitor still has its quiet Other inputs line, and its inputs under Sharing on its own page. |
| H28 | Open a linked computer's page, then unlink it from the other window or under Phone and network, Computers. | Its page and menu close, and it goes from the sidebar and the tray menu. |
| H29 | Give a scene a picture of your own. Look at the phone page, here and through a linked computer. Then change the picture. | The phone shows it on that scene's row and follows the change within a few seconds. |
| H30 | Switch the phone between light and dark. Turn it sideways. | The page follows. Nothing sits under the notch or the home bar. |
| H31 | Tray menu and phone page, on a monitor with a spare socket: open Other inputs. | Closed at first, in quiet text. It lists bare sockets by label and unlinked computers by name and socket. The one in use has a tick. A TV, or a monitor that is off or cannot change input, has no such line. |
| H32 | With a second source on a bare socket, pick it under Other inputs. Then come back: Bring back when a computer is linked, or this computer's own row in the list when none is. | The row says "Showing" and the socket. It comes back, or the corner says to use the monitor's own button. Under Computers and cables this computer is still on its old socket. |
| H33 | As the last one, but quit and start Glance while the monitor is on the bare socket. | Still "Showing" that socket, and the cables are unchanged. |
| H34 | On the phone, open a linked computer running this version, then one on 0.2.3. | The first has Other inputs. The second does not, and its named computers keep their Send buttons. |

## I. Stream Deck

Needs Stream Deck software 7.1 or later. A physical Stream Deck is best, and the software's
on-screen keys also work.

| Test | Do this | Expect |
| --- | --- | --- |
| I1 | Double-click `app.glance.displays.streamDeckPlugin`. | Stream Deck offers to install it. A "Glance" group with three actions appears, with the robot as its icon. |
| I2 | Drag "Switch scene" to a key. Paste the Glance link in its settings. | "Connected to Glance" and a count of scenes. The scene list fills. |
| I3 | Choose a scene and press the key. | The computer switches. The key shows the scene's name and a blue outline while that scene is in use. |
| I4 | Switch scenes from Glance itself. | The key's outline follows within about five seconds. |
| I5 | Add "Send a screen to another computer" and "Turn a screen off or on" keys and press them. | Each does what it says. "Turn on" has never been tried, so note what happens. |
| I6 | Quit Glance and press a key. | The key shows an alert mark. It recovers when Glance is back. |
| I7 | Long scene and screen names. | Note whether the text on the key is readable. |

## J. Updates

| Test | Do this | Expect |
| --- | --- | --- |
| J1 | Settings, About. | The version matches the file you installed. |
| J2 | With "Tell me" chosen, on a version older than the newest release. | A note that a newer version exists, with See what's new, which opens the release page. Nothing downloads by itself. |
| J2b | Same, on a copy from the Windows installer, the macOS disk image or the AppImage, version 0.2.1 or later. Press Update and restart. | A progress bar, then Glance closes, installs and starts again on the new version with your scenes intact. |
| J2c | Same, on a copy from a `.deb`, an `.rpm` or a package manager. | No Update and restart button. Glance says to update it the way you installed it. |
| J3 | Install a newer installer over the top. | Your scenes and settings are kept. The installer's "Make it yours" page is skipped. |
| J4 | With Glance running in the tray, start it again from the Start menu, then a copy from another folder. macOS: open a copy from another folder. | The window of the copy already running comes to the front. There is never a second tray icon. |
| J5 | Quit Glance, start it with `--hidden`, then run the same line again. | It sits in the tray, and the second start does nothing you can see. |
| J6 | With 0.2.3 still running from another folder, start this version. | Two tray icons, because 0.2.3 does not know about the lock. Quit the old one. Installing over a running 0.2.3 closes it first. |

## K. Uninstall

| Test | Do this | Expect |
| --- | --- | --- |
| K1 | Quit Glance, then remove it the normal way for the system. | It goes from the app list and no longer starts at sign-in. |
| K2 | Look in the settings folder listed above. | Note whether your settings were kept or removed, and whether you were asked. |
| K3 | Install again. | A clean first run if settings were removed, or your old setup if they were kept. |

## Reporting

Use the test report template. For each failure give the test number, what you expected and what
you saw. A photo of the screens helps more than a screenshot when the problem is on the screens
themselves. Leave out anything that shows your phone link or key.
