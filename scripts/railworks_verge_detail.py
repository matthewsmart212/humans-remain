"""Two surveyed ground details just below the eastern Restoration Hall approach."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


SOURCE = Path(__file__).resolve().parents[1] / "art-source/railworks"
SURVEY_SIZE = (1536, 1024)
# Coordinates are on the same survey as the six-texel walking terrain.
FIELDSTONES = (750.0, 664.7, 768.3, 675.2)
PLANTAIN = (769.0, 659.0, 840.0, 696.5)


def verge_clear_mask():
    # The original lawn here includes an enlarged soft-edged rosette, a group
    # of stones and detached pale flecks next to the rail. Paint them out with
    # the object-free survey before applying the new road/grass materials.
    # Stop short of the separate plant to the south and the large east boulder.
    mask = Image.new("L", SURVEY_SIZE)
    ImageDraw.Draw(mask).polygon([
        (745, 651), (775, 646), (802, 646), (824, 642), (847, 644),
        (849, 660), (845, 680), (832, 690), (818, 693), (810, 694),
        (797, 699), (780, 698), (772, 697), (751, 684), (742, 672),
    ], fill=255)
    return mask.filter(ImageFilter.GaussianBlur(2))


def verge_stamps(scale, bare=False):
    """Yield registered RGBA inserts in export pixels; bare ground keeps stone."""
    items = [("fieldstones", FIELDSTONES)]
    if not bare:
        items.append(("plantain", PLANTAIN))
    for name, bounds in items:
        left, top, right, bottom = (round(value * scale) for value in bounds)
        with Image.open(SOURCE / f"verge-{name}.webp") as painting:
            art = painting.convert("RGBA").resize((right - left, bottom - top), Image.Resampling.LANCZOS)
        yield left, top, art
