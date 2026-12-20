# Flatpak: deferred

There is no Flatpak of Glance, and no template here, on purpose. Glance's job on Linux does not
fit inside the Flatpak sandbox yet. This note records why, so the question does not have to be
worked out again.

## What gets in the way

- **Glance runs the desktop's own tools.** It reads and changes layouts by running `xrandr`,
  `wlr-randr` or `kscreen-doctor`, and switches sound with `pactl`. A Flatpak cannot see
  programs installed on the host. The ways round it are to ship copies of all of them inside the
  package, which then have to match every desktop, or to run host commands with
  `flatpak-spawn --host`. That needs the `org.freedesktop.Flatpak` permission, which lets the
  app run anything at all on the host. It makes the sandbox pointless, and Flathub turns down
  apps that ask for it without a very good reason.
- **Monitor inputs need raw device access.** Switching inputs uses `ddcutil`, which talks to
  `/dev/i2c-*`. The sandbox hides those devices unless the app is given `--device=all`, which is
  access to every device on the PC.
- **Start at login works differently.** Glance writes a file to `~/.config/autostart`. In a
  Flatpak that folder is the sandbox's own, so the desktop never sees it. It would have to be
  rewritten to ask the desktop through the Background portal.
- **The tray icon and the phone remote** need extra permissions too (talking to the desktop's
  tray service, and listening on a network port). These two are ordinary and would be accepted,
  but they add to the list.

## What to use instead

The `.deb`, `.rpm` and AppImage from the release page, or the AUR package. All of them run
outside a sandbox and can reach the tools and devices above.

## When to look again

If the Linux display code moves from running commands to talking to the desktop directly
(for example the GNOME and KDE display D-Bus services), most of the first problem goes away.
Monitor inputs would still need device access, so a Flatpak would probably ship without
input switching. Decide then whether that is worth publishing.
