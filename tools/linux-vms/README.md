# Linux test VMs

Three desktop VMs on the home Proxmox host for testing Glance on Linux. The machine-readable inventory is [`vms.json`](vms.json); automated tests should read it instead of hard-coding hosts.

| VMID | Name | IP | Desktop | Session | Package |
|---|---|---|---|---|---|
| 901 | glance-ubuntu-gnome | 192.168.1.24 | Ubuntu 24.04, GNOME | Wayland | deb |
| 902 | glance-fedora-kde | 192.168.1.92 | Fedora 45, KDE Plasma 6 | Wayland | rpm |
| 903 | glance-mint-x11 | 192.168.1.11 | Mint 22.3, Cinnamon | X11 | deb |

All three have 3 GB RAM, 2 cores and a 32 GB disk. Each logs in to the desktop as `tester` automatically.

## Rules

- **At most two running at once.** The host's RAM is shared with Home Assistant, Plex and the rest of the homelab. Stop VMs when a run ends.
- **Start every run from the `clean` snapshot:** `qm rollback <vmid> clean`, then `qm start <vmid>`.
- **No secrets in the repo.** SSH uses this PC's key. The `tester` password is in `Documents\homelab\glance-vm-creds.txt`, and is only needed for the console.
- The IPs come from DHCP. Reserve them on the router by MAC (listed in `vms.json`) so they don't change.

## A test run, by hand

```sh
ssh root@192.168.1.100 'qm rollback 901 clean && qm start 901'
# wait for SSH
until ssh -o ConnectTimeout=3 tester@192.168.1.24 true; do sleep 5; done
scp dist-linux/Glance_*_amd64.deb tester@192.168.1.24:/tmp/
ssh tester@192.168.1.24 'sudo apt install -y /tmp/Glance_*_amd64.deb'
# launch it in the desktop session
# (the desktop's own variables matter: without XDG_CURRENT_DESKTOP Glance can't tell GNOME from Sway)
ssh tester@192.168.1.24 'export XDG_RUNTIME_DIR=/run/user/$(id -u); export WAYLAND_DISPLAY=wayland-0 DBUS_SESSION_BUS_ADDRESS=unix:path=$XDG_RUNTIME_DIR/bus XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=ubuntu:GNOME; nohup glance >/tmp/glance.log 2>&1 &'
# or start it as part of the session, with all its variables: systemd-run --user --unit=glance-test glance
# screenshot from the host
ssh root@192.168.1.100 'qm monitor 901 <<< "screendump /tmp/901.ppm"'
ssh root@192.168.1.100 'qm stop 901'
```

On Mint (X11), use `DISPLAY=:0` instead of `WAYLAND_DISPLAY`. On Fedora KDE use `XDG_CURRENT_DESKTOP=KDE`.

GNOME blanks and locks the screen during long runs, which spoils screenshots. Turn that off first: `gsettings set org.gnome.desktop.session idle-delay 0; gsettings set org.gnome.desktop.screensaver lock-enabled false` (in the session environment above).

Glance saves kept GNOME layouts in `~/.config/monitors.xml` (the original is copied once to `monitors.xml.before-glance`, or, if there was none, `monitors.xml.made-by-glance` says so). On X11 (Mint) it keeps the last kept layout in `~/.config/app.glance.displays/kept-layout.json` and puts it back at login. Roll back to `clean` between runs so a saved layout doesn't carry over.

## Known limits

- **Second screen:** 901 and 902 have a virtual GPU with two outputs, but the Proxmox noVNC console only shows the first, and doesn't work at all with that display setup. Take screenshots with `qm monitor` `screendump` instead. 903 uses the standard display and its console works.
- **Monitor control:** DDC/CI and input switching need real monitors. A VM has no I²C bus, so test them on real hardware.
- **Sway/wlroots:** not covered. VM 904 was deleted after its install hung.
