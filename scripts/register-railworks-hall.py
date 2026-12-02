"""Register the six full-resolution hall and gate paintings to their surveyed footprints.

Edit art-source/railworks/painting-{id}.webp and run this script. Supply one or
more piece IDs to rebuild only those exports. Each source keeps the artist's
original resolution, alpha and aspect ratio independently of the game canvas.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "art-source/railworks"
SURVIVAL = ROOT / "public/survival"
GUIDE = SURVIVAL / "reclamation-depot-v11"
OUTPUT = SURVIVAL / "reclamation-depot-v12"
NAMES = ("hall", "hall-stores", "hall-boilers", "hall-stack", "entry", "gate")


def ink_bounds(painting):
    return painting.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()


def register_piece(painting, guide):
    # The 50%-alpha extents register the transparent painting to its physical
    # footprint. Keep edge coverage outside that box for texture filtering.
    left, top, right, bottom = ink_bounds(guide)
    x0, y0, x1, y1 = ink_bounds(painting)
    scale_x = 2 * (right - left) / (x1 - x0)
    scale_y = 2 * (bottom - top) / (y1 - y0)
    x = round(2 * left - 2 * scale_x)
    y = round(2 * top - 2 * scale_y)
    width = round(2 * right + 2 * scale_x) - x
    height = round(2 * bottom + 2 * scale_y) - y
    inset = painting.crop((x0 - 2, y0 - 2, x1 + 2, y1 + 2))
    inset = inset.resize((width, height), Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", (guide.width * 2, guide.height * 2))
    frame.paste(inset, (x, y))
    return frame


def smooth_step(value):
    t = max(0.0, min(1.0, value))
    return t * t * (3 - 2 * t)


def register_chimney(painting, guide):
    # Positions in this registration are v11 guide pixels (four per survey
    # pixel). The rim at (99, 351) stays fixed under its separate animated
    # smoke. Lower the elbow by up to 14 px as it turns behind the hall.
    left, top, right, bottom = ink_bounds(guide)
    x0, y0, x1, y1 = ink_bounds(painting)
    width, height = guide.width * 2, guide.height * 2

    def source_point(x, y):
        x, y = x / 2, y / 2
        elbow = smooth_step((x - 125) / 76)
        elbow *= smooth_step((y - 528) / 47) * smooth_step((687 - y) / 89)
        return (x0 + (x - left) * (x1 - x0) / (right - left),
                y0 + (y - 14 * elbow - top) * (y1 - y0) / (bottom - top))

    mesh = []
    for x in range(0, width, 16):
        for y in range(0, height, 16):
            edge_x, edge_y = min(width, x + 16), min(height, y + 16)
            corners = ((x, y), (x, edge_y), (edge_x, edge_y), (edge_x, y))
            quad = tuple(value for corner in corners for value in source_point(*corner))
            mesh.append(((x, y, edge_x, edge_y), quad))
    frame = painting.transform((width, height), Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)

    # The lower left side of the shaft is cut away where the adjoining roof
    # obscures it. Recover that occlusion from the guide, leaving the new brick
    # painting, crown and the far side of the pipe untouched.
    guide_ink = np.asarray(guide.getchannel("A")) > 128
    left_edge = np.where(guide_ink.any(axis=1), guide_ink.argmax(axis=1), 0)
    rows = np.arange(height) / 2
    edge = np.interp(rows, np.arange(guide.height), gaussian_filter1d(left_edge.astype(float), 1))
    coverage = np.clip((np.arange(width)[None, :] - 2 * edge[:, None] + 1) / 1.5, 0, 1)
    junction = np.clip((rows[:, None] - 492) / 12, 0, 1)
    alpha = np.asarray(frame.getchannel("A")) * (1 - junction * (1 - coverage))
    frame.putalpha(Image.fromarray(np.rint(alpha).astype("uint8")))
    return frame


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pieces", nargs="*", help="one or more of " + ", ".join(NAMES))
    pieces = parser.parse_args().pieces or NAMES
    OUTPUT.mkdir(exist_ok=True)
    for name in pieces:
        if name not in NAMES:
            parser.error(f"unknown hall painting: {name}")
        painting = Image.open(SOURCE / f"painting-{name}.webp").convert("RGBA")
        guide = Image.open(GUIDE / f"{name}.webp").convert("RGBA")
        register = register_chimney if name == "hall-stack" else register_piece
        frame = register(painting, guide)
        frame.save(OUTPUT / f"{name}.webp", quality=92, method=6)


if __name__ == "__main__":
    main()
