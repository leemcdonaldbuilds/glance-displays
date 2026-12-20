"""Draws the pictures the Windows installer shows. Run from the repo root: python tools/installer/art.py
NSIS only reads 24-bit BMP files, so everything is flattened onto a background here."""
from PIL import Image, ImageDraw, ImageFont
OUT = 'ui/src-tauri/installer/'
TOP, BOTTOM = (16, 42, 58), (10, 20, 30)          # deep teal to near black, the app's dark background
ACCENT = (76, 194, 255)

def font(size, bold=False):
    return ImageFont.truetype('C:/Windows/Fonts/' + ('seguisb.ttf' if bold else 'segoeui.ttf'), size)

def ease(t):  # smoothstep, so the gradient has no visible band
    return t * t * (3 - 2 * t)

def gradient(w, h, glow=None):
    img = Image.new('RGB', (w, h))
    px = img.load()
    for y in range(h):
        t = ease(y / (h - 1))
        row = tuple(round(a + (b - a) * t) for a, b in zip(TOP, BOTTOM))
        for x in range(w):
            c = row
            if glow:
                gx, gy, gr = glow
                d = min(1, (((x - gx) ** 2 + (y - gy) ** 2) ** 0.5) / gr)
                k = (1 - ease(d)) * 0.28
                c = tuple(round(v + (a - v) * k) for v, a in zip(row, ACCENT))
            px[x, y] = c
    return img

def robot(pose, size):
    return Image.open(f'docs/img/mascot/{pose}.png').convert('RGBA').resize((size, size), Image.NEAREST)

# Welcome and finish pages: a tall strip down the left. Drawn at twice the size NSIS asks for.
side = gradient(328, 628, glow=(164, 250, 230))
r = robot('wave', 256)
side.paste(r, (36, 130), r)
d = ImageDraw.Draw(side)
d.text((164, 420), 'Glance', font=font(46, True), fill=(255, 255, 255), anchor='mm')
d.text((164, 466), 'Your screens, in one click', font=font(19), fill=(190, 214, 226), anchor='mm')
side.save(OUT + 'sidebar.bmp')

# The small picture at the top right of the other pages.
head = gradient(300, 114, glow=(240, 57, 110))
r = robot('wave', 112)
head.paste(r, (188, 4), r)
head.save(OUT + 'header.bmp')

def card(src, name, box=None):
    img = Image.open(src).convert('RGB')
    if box:
        img = img.crop(box)
    img.resize((384, 240), Image.LANCZOS).save(OUT + name)

card('docs/img/thumb/tray-menu.png', 'choice-start.bmp', (112, 20, 448, 230))
card('docs/img/thumb/keep.png', 'choice-hold.bmp')
upd = gradient(384, 240, glow=(192, 120, 170))
r = robot('cheer', 192)
upd.paste(r, (96, 20), r)
ImageDraw.Draw(upd).rounded_rectangle((250, 36, 344, 68), 16, fill=ACCENT)
ImageDraw.Draw(upd).text((297, 51), 'New: 0.3', font=font(17, True), fill=(8, 28, 40), anchor='mm')
upd.save(OUT + 'choice-updates.bmp')

sheet = Image.new('RGB', (328 + 384 * 3 + 40, 628), (60, 60, 60))
sheet.paste(side, (0, 0))
for i, n in enumerate(['choice-start', 'choice-hold', 'choice-updates']):
    sheet.paste(Image.open(OUT + n + '.bmp'), (338 + i * 394, 0))
sheet.paste(head, (338, 260))
sheet.save('target/shots/installer-art.png')
