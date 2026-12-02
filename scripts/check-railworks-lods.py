"""Compare registered map, streaming and walking artwork on a common pixel grid."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "public/survival"
LATEST = ART / "reclamation-depot-v13"
PREVIOUS = ART / "reclamation-depot-v12"
LANCZOS = Image.Resampling.LANCZOS
FRAMES = json.loads((ROOT / "src/railworks-survey-atlas.json").read_text())
REVISED = json.loads((ROOT / "src/railworks-revised-landmarks.json").read_text())


def registered_error(a, b, size):
    # Composite over the same neutral soil. Transparent corner RGB has no
    # effect on screen; mismatched silhouettes and darker cutout halos do.
    layers = []
    for image in (a, b):
        rgba = image.convert("RGBA").resize(size, LANCZOS)
        ground = Image.new("RGBA", size, (92, 79, 61, 255))
        layers.append(np.asarray(Image.alpha_composite(ground, rgba), dtype=float))
    return np.abs(layers[0][:, :, :3] - layers[1][:, :, :3]).mean()


def landmarks():
    atlas = Image.open(LATEST / "landmarks-overview.webp")
    worst = 0
    for name, (x, y, w, h) in FRAMES.items():
        high = Image.open((LATEST if name in REVISED else PREVIOUS) / (name + ".webp"))
        mid = Image.open(LATEST / ("preview-" + name + ".webp"))
        assert mid.size == (4*w, 4*h) and high.size == (8*w, 8*h), name
        low = atlas.crop((x, y, x+w, y+h))
        error = max(registered_error(low, high, (w, h)), registered_error(mid, high, (w, h)))
        assert error < 3, (name, error)
        worst = max(worst, error)
    print(f"{len(FRAMES)} landmark silhouettes at all three resolutions, maximum mean RGB error {worst:.2f}/255")


def ground():
    cases = 0
    worst = 0
    for bare in (False, True):
        low = Image.open(LATEST / ("bare-yard.webp" if bare else "yard.webp"))
        mid = Image.open(LATEST / ("bare-medium.webp" if bare else "yard-medium.webp"))
        assert low.size == (1536, 1024) and mid.size == (3072, 2048)
        for row in range(4):
            for col in range(6):
                suffix = f"{col}-{row}.webp"
                tile = LATEST / (("bare-" if bare else "ground-") + suffix)
                if bare and not tile.exists() and col in range(1, 5) and row in (1, 2) and (col, row) != (3, 2):
                    tile = LATEST / ("ground-" + suffix)
                left, top = 2 * bool(col), 2 * bool(row)
                with Image.open(tile) as walking:
                    high = walking.crop((left, top, left+1536, top+1536))
                    for density, source in ((1, low), (2, mid)):
                        s = 256 * density
                        patch = source.crop((col*s, row*s, (col+1)*s, (row+1)*s))
                        error = registered_error(high, patch, (96, 96))
                        assert error < 3, (tile.name, source.filename, error)
                        worst = max(worst, error)
                cases += 1
    print(f"{cases} ground cells including hidden foliage, maximum mean RGB error {worst:.2f}/255")


if __name__ == "__main__":
    landmarks()
    if "--landmarks-only" not in sys.argv:
        ground()
