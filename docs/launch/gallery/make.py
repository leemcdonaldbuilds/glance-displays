"""Builds the Product Hunt gallery images (1270x760) from the demo-mode screenshots.

    python docs/launch/gallery/make.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent
IMG = ROOT / "site" / "img"
W, H = 1270, 760
BG = (243, 245, 247)
TEXT = (20, 24, 29)
TEXT2 = (70, 80, 91)
ACCENT = (0, 95, 184)
FONTS = Path("C:/Windows/Fonts")
BOLD = str(FONTS / "segoeuib.ttf")
REG = str(FONTS / "segoeui.ttf")
SEMI = str(FONTS / "seguisb.ttf")

# (colour, centre x, centre y, radius, strength) after site.css .glow-*
GLOWS = [((0, 136, 214), 120, -60, 620, 0.20), ((58, 158, 52), 1300, 260, 600, 0.14),
         ((214, 146, 14), 40, 820, 560, 0.12), ((226, 104, 60), 1200, 860, 560, 0.12)]


def backdrop():
    img = Image.new("RGB", (W, H), BG)
    for c, cx, cy, r, a in GLOWS:
        layer = Image.new("RGB", (W, H), c)
        mask = Image.new("L", (W, H), 0)
        ImageDraw.Draw(mask).ellipse((cx - r * 0.55, cy - r * 0.55, cx + r * 0.55, cy + r * 0.55), fill=int(255 * a))
        mask = mask.filter(ImageFilter.GaussianBlur(r * 0.28))
        img.paste(layer, (0, 0), mask)
    return img


def wrap(draw, text, font, width):
    lines, cur = [], ""
    for word in text.split():
        t = (cur + " " + word).strip()
        if draw.textlength(t, font=font) <= width:
            cur = t
        else:
            lines.append(cur)
            cur = word
    lines.append(cur)
    return lines


def shot(img, path, box):
    """Fit a screenshot into box with rounded corners and a soft shadow, centred."""
    x0, y0, x1, y1 = box
    s = Image.open(path).convert("RGB")
    k = min((x1 - x0) / s.width, (y1 - y0) / s.height)
    s = s.resize((round(s.width * k), round(s.height * k)), Image.LANCZOS)
    x = x0 + (x1 - x0 - s.width) // 2
    y = y0 + (y1 - y0 - s.height) // 2
    mask = Image.new("L", s.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s.width - 1, s.height - 1), 14, fill=255)
    sh = Image.new("L", (W, H), 0)
    ImageDraw.Draw(sh).rounded_rectangle((x, y + 14, x + s.width, y + s.height + 14), 16, fill=70)
    sh = sh.filter(ImageFilter.GaussianBlur(22))
    img.paste(Image.new("RGB", (W, H), (16, 24, 32)), (0, 0), sh)
    img.paste(s, (x, y), mask)
    ImageDraw.Draw(img).rounded_rectangle((x, y, x + s.width - 1, y + s.height - 1), 14, outline=(214, 219, 224), width=1)


def pixel(img, name, scale, pos):
    m = Image.open(IMG / "mascot" / f"{name}.png").convert("RGBA")
    m = m.resize((m.width * scale, m.height * scale), Image.NEAREST)
    img.paste(m, pos, m)


def slide(n, slug, head, sub, path, note=None, mascot=None, tw=420):
    img = backdrop()
    d = ImageDraw.Draw(img)
    logo = Image.open(IMG / "logo.png").convert("RGBA").resize((40, 40), Image.LANCZOS)
    img.paste(logo, (56, 46), logo)
    d.text((106, 66), "Glance", font=ImageFont.truetype(SEMI, 26), fill=TEXT, anchor="lm")
    hf, sf, nf = ImageFont.truetype(BOLD, 48), ImageFont.truetype(REG, 24), ImageFont.truetype(SEMI, 19)
    hl, sl = wrap(d, head, hf, tw), wrap(d, sub, sf, tw)
    block = len(hl) * 58 + 22 + len(sl) * 34 + (54 if note else 0)
    y = (H - block) // 2 + 10
    for line in hl:
        d.text((56, y), line, font=hf, fill=TEXT)
        y += 58
    y += 22
    for line in sl:
        d.text((56, y), line, font=sf, fill=TEXT2)
        y += 34
    if note:
        y += 18
        bw = d.textlength(note, font=nf) + 28
        d.rounded_rectangle((56, y, 56 + bw, y + 34), 17, fill=(255, 255, 255), outline=(0, 95, 184))
        d.text((70, y + 17), note, font=nf, fill=ACCENT, anchor="lm")
    if path:
        shot(img, path, (56 + tw + 50, 48, W - 48, H - 48))
    if mascot:
        mascot(img)
    img.save(OUT / f"{n:02d}-{slug}.png", optimize=True)


slide(1, "hero", "Save your screen layouts. Switch with one click.",
      "A free tray app for Windows desks with more than one screen, more than one computer or a TV on a long cable.",
      IMG / "hero-light.webp", mascot=lambda i: pixel(i, "wave", 1, (56, H - 150)))
slide(2, "tray", "One click, every screen",
      "Pick a scene from the tray. Displays, the main screen and the sound output all follow. The menu warns you before a scene can't fully start.",
      IMG / "tray-menu.webp")
slide(3, "inputs", "Send a monitor to the work laptop",
      "Changes the input over the display cable, on monitors that accept DDC/CI. If a KVM feeds that socket, the KVM decides, and Glance tells you so.",
      IMG / "monitor.webp")
slide(4, "cables", "Draw what is plugged into what",
      "Computers, sockets, switch boxes and KVMs. Drag a cable from a computer to a socket.",
      IMG / "cables.webp")
slide(5, "tv", "The TV turns on with the scene",
      "Pair once with a Sony TV. Scenes switch it on, off and to the right HDMI input. Tested on one Bravia.",
      IMG / "use-tv.webp", note="In the next build, not 0.2.1")
slide(6, "phone", "Switch from your phone",
      "A small page on your home network. The same key works for a Stream Deck plugin and a plain HTTP API, so Home Assistant can join in.",
      IMG / "phone.webp", note="Stream Deck plugin: not tried on a real one yet", tw=470)
slide(7, "sound", "Sound follows the scene",
      "Each scene picks an output, so the couch scene plays through the TV. Per-app volume sliders sit in the sidebar and the tray.",
      IMG / "hero-dark.webp", note="Per-app volume: next build")
slide(8, "free", "Free, open source, no account",
      "MIT licence, one developer, built in the open. Tested on Windows 11. Mac and Linux builds are experimental.",
      IMG / "keep.webp", note="glance-displays.netlify.app",
      mascot=lambda i: pixel(i, "cheer", 1, (W - 180, H - 170)))
