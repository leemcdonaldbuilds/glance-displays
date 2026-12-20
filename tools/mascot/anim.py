"""Builds the robot's animated files from the frames in tools/mascot/frames.

The frames came from PixelLab's animate tool, started from the still poses.
Run from the repo root:  python tools/mascot/anim.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
FRAMES = Path(__file__).resolve().parent / "frames"

# source name, file name (matches the still pose), milliseconds for each frame
LOOPS = [
    ("dance", "cheer", [90] * 8),
    ("wave", "wave", [1400, 110, 110, 130, 260, 260, 130, 110]),
    ("sleep", "sleep", [260] * 8),
    ("point", "point", [1600, 110, 110, 120, 200, 200, 120, 110]),
]


def gif_frame(im: Image.Image) -> Image.Image:
    """GIF has one see-through colour, so soft edges become on or off."""
    alpha = im.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
    flat = im.convert("RGB").quantize(colors=255, method=Image.MEDIANCUT, dither=Image.NONE)
    flat.paste(255, mask=alpha.point(lambda a: 255 - a))
    flat.info["transparency"] = 255
    return flat


for src, name, times in LOOPS:
    frames = [Image.open(FRAMES / f"{src}-{i}.png").convert("RGBA") for i in range(8)]
    for folder in ("ui/public/mascot", "site/img/mascot"):
        frames[0].save(ROOT / folder / f"{name}.webp", save_all=True, append_images=frames[1:],
                       duration=times, loop=0, lossless=True, method=6)
    big = [gif_frame(f.resize((256, 256), Image.NEAREST)) for f in frames]
    big[0].save(ROOT / "docs/img/mascot" / f"{name}.gif", save_all=True, append_images=big[1:],
                duration=times, loop=0, disposal=2, transparency=255, optimize=False)
    print(name, "done")
