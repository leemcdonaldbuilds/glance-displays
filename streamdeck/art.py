"""Draws every image the Stream Deck plugin needs.

Run from the streamdeck folder:  python art.py

Sizes follow the Stream Deck manifest reference:
  plugin icon      256 and 512 px, PNG
  category icon     28 and  56 px, white on transparent
  action list icon  20 and  40 px, white on transparent
  key image         72 and 144 px
"""

from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
OUT = HERE / "app.glance.displays.sdPlugin" / "imgs"
MASCOT = HERE.parent / "docs" / "img" / "mascot" / "wave.png"

TOP = (16, 42, 58)
BOTTOM = (10, 20, 30)
ACCENT = (76, 194, 255)
WHITE = (255, 255, 255)

SS = 8  # glyphs are drawn this many times too big, then shrunk, so edges come out smooth


def background(size):
    """Dark teal at the top fading to near black at the bottom."""
    img = Image.new("RGBA", (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        row = tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)) + (255,)
        for x in range(size):
            px[x, y] = row
    return img


class Pen:
    """Draws in units of a 100 x 100 box placed somewhere on a large canvas."""

    def __init__(self, size, box, colour):
        self.img = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)
        x, y, w = box
        self.x, self.y, self.k = x * SS, y * SS, w * SS / 100
        self.colour = colour + (255,)
        self.size = size

    def p(self, x, y):
        return (self.x + x * self.k, self.y + y * self.k)

    def w(self, v):
        return max(1, round(v * self.k))

    def line(self, pts, width):
        pts = [self.p(*q) for q in pts]
        w = self.w(width)
        self.d.line(pts, fill=self.colour, width=w, joint="curve")
        r = w / 2
        for x, y in (pts[0], pts[-1]):  # round ends
            self.d.ellipse((x - r, y - r, x + r, y + r), fill=self.colour)

    def frame(self, x0, y0, x1, y1, radius, width):
        self.d.rounded_rectangle((*self.p(x0, y0), *self.p(x1, y1)), radius=self.w(radius), outline=self.colour, width=self.w(width))

    def arc(self, cx, cy, r, start, end, width):
        w = self.w(width)
        x, y = self.p(cx, cy)
        rr = r * self.k + w / 2
        self.d.arc((x - rr, y - rr, x + rr, y + rr), start, end, fill=self.colour, width=w)

    def dot(self, x, y, r):
        x, y = self.p(x, y)
        r = r * self.k
        self.d.ellipse((x - r, y - r, x + r, y + r), fill=self.colour)

    def done(self):
        return self.img.resize((self.size, self.size), Image.LANCZOS)


def monitor(pen, s):
    """A monitor outline on a stand."""
    pen.frame(6, 14, 94, 72, 9, s)
    pen.line([(50, 72), (50, 88)], s)
    pen.line([(30, 89), (70, 89)], s)


def swap(pen, s):
    """Two monitors with an arrow each way between them."""
    for x0 in (1, 65):
        pen.frame(x0, 24, x0 + 34, 50, 5, s)
        pen.line([(x0 + 17, 50), (x0 + 17, 59)], s)
        pen.line([(x0 + 9, 60), (x0 + 25, 60)], s)
    pen.line([(43, 30), (57, 30)], s)
    pen.line([(52.5, 24.5), (58, 30), (52.5, 35.5)], s)
    pen.line([(43, 45), (57, 45)], s)
    pen.line([(47.5, 39.5), (42, 45), (47.5, 50.5)], s)


def swap_small(pen, s):
    """The same idea for the 20 px list icon: one screen, an arrow each way inside it."""
    pen.frame(3, 12, 97, 88, 10, s)
    a = s * 0.85
    pen.line([(27, 37), (71, 37)], a)
    pen.line([(61, 27), (72, 37), (61, 47)], a)
    pen.line([(29, 63), (73, 63)], a)
    pen.line([(39, 53), (28, 63), (39, 73)], a)


def power(pen, s):
    """The usual power symbol: a ring open at the top with a bar through the gap."""
    pen.arc(50, 54, 32, -90 + 32, 270 - 32, s)
    pen.line([(50, 12), (50, 48)], s)
    # round the two ends of the ring
    import math

    for deg in (-90 + 32, 270 - 32):
        r = math.radians(deg)
        pen.dot(50 + 32 * math.cos(r), 54 + 32 * math.sin(r), s / 2)


def save(img, name, size):
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    assert img.size == (size, size), (name, img.size)
    img.save(path)
    print(f"{size:>4} px  {path.relative_to(HERE)}")


def list_icon(glyph, folder, base, stroke):
    """White on transparent, for the actions list."""
    for scale, suffix in ((1, ""), (2, "@2x")):
        size = base * scale
        pen = Pen(size, (size * 0.04, size * 0.04, size * 0.92), WHITE)
        glyph(pen, stroke)
        save(pen.done(), f"{folder}{suffix}.png", size)


def key(glyph, name, active=False, width=0.5, top=0.09, stroke=7):
    """What sits on the key. The glyph stays in the upper part so a title fits underneath."""
    for scale, suffix in ((1, ""), (2, "@2x")):
        size = 72 * scale
        img = background(size)
        box = size * width
        pen = Pen(size, ((size - box) / 2, size * top, box), ACCENT if active else WHITE)
        glyph(pen, stroke)
        img.alpha_composite(pen.done())
        if active:
            ring = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
            inset, w = 2 * scale * SS, 3 * scale * SS
            ImageDraw.Draw(ring).rounded_rectangle((inset, inset, size * SS - inset - 1, size * SS - inset - 1), radius=9 * scale * SS, outline=ACCENT + (255,), width=w)
            img.alpha_composite(ring.resize((size, size), Image.LANCZOS))
        save(img.convert("RGB"), f"{name}{suffix}.png", size)


def plugin_icon():
    """The mascot on the plugin background. Scaled by whole numbers so its pixels stay square."""
    src = Image.open(MASCOT).convert("RGBA")
    art = src.crop(src.getbbox())
    # The drawing is made of 4 px blocks; go back to one pixel per block first.
    small = art.resize((art.width // 4, art.height // 4), Image.NEAREST)
    for size, times, suffix in ((256, 2, ""), (512, 4, "@2x")):
        img = background(size)
        big = small.resize((small.width * times, small.height * times), Image.NEAREST)
        img.alpha_composite(big, ((size - big.width) // 2, (size - big.height) // 2))
        save(img, f"plugin/icon{suffix}.png", size)


def main():
    plugin_icon()
    list_icon(monitor, "plugin/category", 28, 8)
    list_icon(monitor, "actions/scene/icon", 20, 9)
    list_icon(swap_small, "actions/input/icon", 20, 9)
    list_icon(power, "actions/power/icon", 20, 10)
    key(monitor, "actions/scene/key")
    key(monitor, "actions/scene/key-active", active=True)
    key(swap, "actions/input/key", width=0.78, top=0.04, stroke=4.4)
    key(swap, "actions/input/key-active", active=True, width=0.78, top=0.04, stroke=4.4)
    key(power, "actions/power/key")


if __name__ == "__main__":
    main()
