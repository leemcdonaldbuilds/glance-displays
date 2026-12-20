"""Builds one animation's GIF, WebP and poster from its frames. render.mjs runs this.

    python assemble.py <name> <frames dir> <fps> <poster frame> <repo root>

Needs Pillow. The GIF takes every second frame at 720 px wide with one shared palette and
no dithering, which suits flat drawings. The WebP keeps every frame at 960 px wide."""
import sys
from pathlib import Path
from PIL import Image

GIF_WIDTH, GIF_STEP = 720, 2
# Colours the palette must hold exactly, however little of the picture they cover:
# the accent, the display tints, the warning yellow, white and black.
KEY_COLOURS = ['4cc2ff', '6ccb5f', 'f2b84b', 'f7894a', 'fce100', 'ffffff', '000000', '7ad3ff', '9a9a9a', '202020', '272727', '1c1c1c', '2a2a2a', '323232']
WEBP_WIDTH, WEBP_QUALITY = 960, 82


def fit(im, width):
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


def main():
    name, frames_dir, fps, poster, root = sys.argv[1], Path(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), Path(sys.argv[5])
    files = sorted(frames_dir.glob('*.png'))
    docs = root / 'docs' / 'img' / 'anim'
    site = root / 'site' / 'img' / 'anim'
    docs.mkdir(parents=True, exist_ok=True)
    site.mkdir(parents=True, exist_ok=True)

    # GIF: one palette made from a sheet of frames spread across the whole loop.
    small = [fit(Image.open(f).convert('RGB'), GIF_WIDTH) for f in files[::GIF_STEP]]
    picks = small[::max(1, len(small) // 16)]
    sheet = Image.new('RGB', (GIF_WIDTH, picks[0].height * len(picks)))
    for i, im in enumerate(picks):
        sheet.paste(im, (0, i * im.height))
    free = 256 - len(KEY_COLOURS)
    found = sheet.quantize(free, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).getpalette()[:free * 3]
    found += [0] * (free * 3 - len(found))
    palette = Image.new('P', (1, 1))
    palette.putpalette(found + [int(c[i:i + 2], 16) for c in KEY_COLOURS for i in (0, 2, 4)])
    flat = [im.quantize(palette=palette, dither=Image.Dither.NONE) for im in small]
    gif = docs / f'{name}.gif'
    flat[0].save(gif, save_all=True, append_images=flat[1:], duration=round(1000 * GIF_STEP / fps), loop=0, optimize=False, disposal=1)

    # WebP: every frame, more colours, smaller file.
    big = [fit(Image.open(f).convert('RGB'), WEBP_WIDTH) for f in files]
    webp = docs / f'{name}.webp'
    big[0].save(webp, save_all=True, append_images=big[1:], duration=round(1000 / fps), loop=0, quality=WEBP_QUALITY, method=4, minimize_size=True)
    (site / f'{name}.webp').write_bytes(webp.read_bytes())

    still = Image.open(files[min(poster, len(files) - 1)]).convert('RGB')
    still.save(docs / f'{name}-poster.png', optimize=True)
    still.save(site / f'{name}-poster.webp', quality=88, method=6)

    print(f'  {name}: gif {gif.stat().st_size / 1024:.0f} KB, webp {webp.stat().st_size / 1024:.0f} KB, {len(flat)} gif frames, {len(big)} webp frames')


main()
