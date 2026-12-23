"""Copies the demo pictures from docs/img to the site as WebP, with the small ones for phones,
and remakes the README's thumbnails. Run it after docs/take-screenshots.sh.

    python tools/site/pictures.py"""
import pathlib, shutil
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
DOCS, SITE = ROOT / 'docs' / 'img', ROOT / 'site' / 'img'
# picture: also a 720 px wide copy?
SITE_PICTURES = {**{n: True for n in ['hero-dark', 'hero-light', 'scene-settings', 'cables', 'cables-preview', 'pictures', 'monitor', 'warnings', 'keep',
                                     'use-wfh', 'use-tv', 'use-stream', 'use-dock', 'computer', 'code']},
                 **{n: False for n in ['tray-menu', 'tray-computer', 'phone', 'suggestion']}}
THUMBS = ['cables', 'cables-preview', 'monitor', 'phone', 'pictures', 'scene-settings', 'tray-menu', 'use-dock', 'use-stream', 'use-tv', 'use-wfh', 'warnings']

def save(im, name):
    im.save(SITE / f'{name}.webp', 'WEBP', quality=84, method=6)

for name, small in SITE_PICTURES.items():
    im = Image.open(DOCS / f'{name}.png').convert('RGB')
    save(im, name)
    if small:
        save(im.resize((720, round(im.height * 720 / im.width)), Image.LANCZOS), f'{name}-720')
for name in ['hero-dark', 'hero-light']:
    shutil.copyfile(DOCS / f'{name}.png', SITE / f'{name}.png')

def thumb(im, name):
    """560 x 350, the full width and as much from the top as fits."""
    im = im.convert('RGB')
    im.crop((0, 0, im.width, round(im.width * 350 / 560))).resize((560, 350), Image.LANCZOS).save(DOCS / 'thumb' / f'{name}.png', optimize=True)

for name in THUMBS:
    thumb(Image.open(DOCS / f'{name}.png'), name)
thumb(Image.open(DOCS / 'anim' / 'together-poster.png'), 'together')
print('done')
