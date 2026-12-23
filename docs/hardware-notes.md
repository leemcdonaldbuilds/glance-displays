# Hardware notes

What real monitors have reported, kept here because it is hard to find anywhere else. Add yours.

## DDC/CI input codes

The input select control is VCP `0x60`. Power is VCP `0xD6`: 1 is on, 4 and 5 are off. Monitors do not agree on the codes for each input, so Glance reads the list from the monitor.

| Monitor | DDC/CI | Input codes | Notes |
| --- | --- | --- | --- |
| Dell P3421W | Works | `0x1B` USB-C, `0x0F` DisplayPort, `0x11` HDMI | Reported `0x1B` as its current input on one day and `0x0F` on the next while showing the same PC both times. Do not assume which code is "this PC". Read it live. |
| Dell U2515H | Works | `0x0F` DisplayPort, `0x10` Mini DisplayPort, `0x11` HDMI 1, `0x12` HDMI 2 | |
| Dell S2721DS | Works | `0x0F` DisplayPort, `0x11` HDMI 1, `0x12` HDMI 2 | |

The P3421W over USB-C and the U2515H over DisplayPort go on answering after they are turned off, so the computer can turn them on again. The P3421W also goes on answering while it shows another computer. A monitor that stops answering when it is off needs its own power button.

## Macs

- Tried on a Mac Studio (M1 Max) with the three monitors above, each over DisplayPort. Reading and changing the input work, and so does power.
- The first answer takes about two seconds a monitor, because the list of inputs arrives about 32 letters at a time. Glance remembers it after that.
- The HDMI socket on the first Apple silicon Macs does not pass DDC/CI on. Expect a monitor there to show as one Glance cannot switch. Not tried.
- Intel Macs need a different, older set of calls that nobody has written yet.

## TVs

TVs do not accept input or power commands over HDMI from a PC. A TV in standby usually still looks connected to Windows. Sony TVs with network control turned on will say over the home network whether they are on.

## Matching displays

Windows changes adapter ids between boots. The monitor device path, which comes from the EDID, stays the same, so Glance matches displays by that.
