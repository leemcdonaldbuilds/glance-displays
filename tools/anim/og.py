"""Makes the social card, site/img/og.png (1200 x 630), with Pillow.

    python tools/anim/og.py

The headline, the dark screenshot and the Glance robot standing on the window.
The robot is pixel art, so it is scaled by a whole number with nearest-neighbour."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
W, H = 1200, 630
ACCENT = (76, 194, 255)


def font(size, style):
    for path in ('C:/Windows/Fonts/SegUIVar.ttf',):
        try:
            f = ImageFont.truetype(path, size)
            f.set_variation_by_name(style)
            return f
        except OSError:
            pass
    return ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf' if 'Semibold' in style else 'C:/Windows/Fonts/segoeui.ttf', size)


def main():
    # Background: near black, with a soft pool of the accent blue in the top left corner.
    card = Image.new('RGB', (W, H), (14, 16, 19))
    glow = Image.new('L', (W // 4, H // 4), 0)
    ImageDraw.Draw(glow).ellipse((-150, -130, 170, 110), fill=150)
    glow = glow.filter(ImageFilter.GaussianBlur(40)).resize((W, H), Image.BICUBIC)
    card.paste(Image.new('RGB', (W, H), (44, 104, 138)), (0, 0), glow)
    draw = ImageDraw.Draw(card)

    # Logo and name
    x, y = 66, 80
    draw.rounded_rectangle((x, y, x + 50, y + 32), radius=6, outline=ACCENT, width=5)
    draw.line((x + 25, y, x + 25, y + 32), fill=ACCENT, width=5)
    draw.rectangle((x + 16, y + 37, x + 34, y + 41), fill=ACCENT)
    draw.text((134, 78), 'Glance', font=font(40, 'Semibold Display'), fill='white')

    head = font(52, 'Semibold Display')
    for i, line in enumerate(['Save your display', 'layouts as scenes.', 'Switch with', 'one click.']):
        draw.text((64, 228 + i * 62, ), line, font=head, fill='white')
    small = font(25, 'Regular Display')
    for i, line in enumerate(['An open-source tray app', 'for Windows.']):
        draw.text((65, 498 + i * 36), line, font=small, fill=(222, 226, 230))

    # The app window, running off the right and bottom edges
    shot = Image.open(ROOT / 'docs' / 'img' / 'hero-dark.png').convert('RGB')
    shot = shot.resize((round(shot.width * 0.8), round(shot.height * 0.8)), Image.LANCZOS)
    sx, sy = 560, 232
    shadow = Image.new('L', (W, H), 0)
    ImageDraw.Draw(shadow).rounded_rectangle((sx - 6, sy + 8, W + 40, H + 40), radius=14, fill=190)
    card.paste((0, 0, 0), (0, 0), shadow.filter(ImageFilter.GaussianBlur(22)))
    mask = Image.new('L', shot.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, shot.width + 20, shot.height + 20), radius=10, fill=255)
    card.paste(shot, (sx, sy), mask)
    ImageDraw.Draw(card).rounded_rectangle((sx - 1, sy - 1, W + 20, H + 20), radius=11, outline=(74, 78, 84), width=1)

    # The robot stands on the top edge of the window. His feet are 16 px above the bottom of the 128 px picture.
    scale = 2
    robot = Image.open(ROOT / 'site' / 'img' / 'mascot' / 'wave.png').convert('RGBA')
    robot = robot.resize((robot.width * scale, robot.height * scale), Image.NEAREST)
    card.paste(robot, (870, sy - (128 - 16) * scale + 2), robot)

    out = ROOT / 'site' / 'img' / 'og.png'
    card.save(out, optimize=True)
    print(f'{out}: {out.stat().st_size / 1024:.0f} KB')


main()
