---
name: Bug report
about: Something does not work, or works differently from what you expected
title: ''
labels: bug
assignees: ''
---

## What happened

<!-- What you did, what you expected, and what happened instead. -->

## Steps to make it happen again

1.
2.
3.

## Your setup

- Glance version, or the commit you built from:
- Operating system and version (for example Windows 11 24H2):
- Graphics card and driver version:

## Your displays

<!-- One line per display. -->

| Display (make and model) | Connected by (DisplayPort, HDMI, USB-C, dock, adapter) | Through a switch box or KVM? | Other computers plugged into it |
| --- | --- | --- | --- |
|  |  |  |  |

## What Glance can see

<!--
Run this and paste the output. It only reads, it changes nothing.

  cargo run -p glance-core -- list

If the problem is with switching inputs or power, also paste the output of

  cargo run -p glance-core -- ddc

The output contains monitor names and hardware ids. Remove anything you would not want public.
-->

```json

```

## The log

<!--
Anything from around the time of the problem in the log next to the settings file:
%APPDATA%\app.glance.displays\glance.log on Windows.
-->

## Anything else

<!-- Pictures help. Please do not post a screenshot that shows private things on your desktop. -->
