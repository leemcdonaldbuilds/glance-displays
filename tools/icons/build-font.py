"""Build ui/src/glance-icons.woff2, the icon font Glance falls back to where Windows' own
Segoe Fluent Icons is not installed (Linux, macOS, phones).

Each glyph sits at the same code point as the Segoe icon it stands in for, so the app keeps
using the Segoe code points and Windows looks exactly as before: the browser only reaches this
font when the Segoe fonts are missing.

The drawings are Microsoft's Fluent UI System Icons (MIT licence, see fluent/LICENSE), 20 px
regular style, one SVG per code point in fluent/<CODE>.svg. map.txt says which Fluent icon
each code point uses. To add an icon: put its SVG in fluent/ named by code point, add a line to
map.txt, and run

    pip install fonttools brotli
    python tools/icons/build-font.py
"""
import pathlib
import re

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent / "ui" / "src" / "glance-icons.woff2"
EM = 2048  # the same box as Segoe Fluent Icons: 2048 units, all above the baseline
# The Fluent drawings are 20 by 20 with a margin Segoe does not have, so they are drawn a little
# larger, about the centre, to come out the same size as the Segoe icons beside the same text.
SCALE = EM / 20 * 1.15
OFFSET = (EM - 20 * SCALE) / 2


def main():
    codes = [line.split()[0] for line in (HERE / "map.txt").read_text().splitlines() if line.strip()]
    names = [".notdef"] + [f"uni{c}" for c in codes]
    strings = {".notdef": T2CharStringPen(EM, None).getCharString()}
    for code in codes:
        svg = (HERE / "fluent" / f"{code}.svg").read_text()
        pen = T2CharStringPen(EM, None)
        # SVG counts y downwards from the top, fonts upwards from the baseline.
        flip = TransformPen(pen, (SCALE, 0, 0, -SCALE, OFFSET, EM - OFFSET))
        for d in re.findall(r'<path[^>]*\sd="([^"]+)"', svg):
            parse_path(d, flip)
        strings[f"uni{code}"] = pen.getCharString()
    fb = FontBuilder(EM, isTTF=False)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap({int(c, 16): f"uni{c}" for c in codes})
    fb.setupCFF("GlanceIcons", {"FullName": "Glance Icons"}, strings, {})
    fb.setupHorizontalMetrics({n: (EM, 0) for n in names})
    fb.setupHorizontalHeader(ascent=EM, descent=0)
    fb.setupNameTable({"familyName": "Glance Icons", "styleName": "Regular", "copyright": "Icons from Fluent UI System Icons, Copyright (c) 2020 Microsoft Corporation, MIT licence"})
    fb.setupOS2(sTypoAscender=EM, sTypoDescender=0, sTypoLineGap=0, usWinAscent=EM, usWinDescent=0)
    fb.setupPost()
    fb.font.flavor = "woff2"
    fb.save(str(OUT))
    print(f"{OUT}: {len(codes)} icons, {OUT.stat().st_size} bytes")
    # Every Segoe code point the app names should have a drawing here.
    used = set()
    for src in (HERE.parent.parent / "ui" / "src").glob("*.ts*"):
        used |= set(re.findall(r"(?<![0-9A-Fa-f])(E[0-9A-F]{3})(?![0-9A-Fa-f])", src.read_text(encoding="utf-8")))
    missing = sorted(used - set(codes))
    if missing:
        print("No drawing yet for:", " ".join(missing))


if __name__ == "__main__":
    main()
