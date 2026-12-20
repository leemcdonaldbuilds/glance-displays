# Hardware notes

What real monitors have reported, kept here because it is hard to find anywhere else. Add yours.

## DDC/CI input codes

The input select control is VCP `0x60`. Power is VCP `0xD6`: 1 is on, 4 and 5 are off. Monitors do not agree on the codes for each input, so Glance reads the list from the monitor.

| Monitor | DDC/CI | Input codes | Notes |
| --- | --- | --- | --- |
| Dell P3421W | Works | `0x1B` USB-C, `0x0F` DisplayPort, `0x11` HDMI | Reported `0x1B` as its current input on one day and `0x0F` on the next while showing the same PC both times. Do not assume which code is "this PC". Read it live. |
| Dell U2515H | Works | `0x0F` DisplayPort, `0x10` Mini DisplayPort, `0x11` HDMI 1, `0x12` HDMI 2 | |

## TVs

TVs do not accept input or power commands over HDMI from a PC. A TV in standby usually still looks connected to Windows. Sony TVs with network control turned on will say over the home network whether they are on.

## Matching displays

Windows changes adapter ids between boots. The monitor device path, which comes from the EDID, stays the same, so Glance matches displays by that.
