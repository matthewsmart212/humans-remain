"""Register the restored railworks fixtures and their physical ground contacts.

The close paintings and removable service-court pieces have genuine cutout alpha.
Coordinates in the contact table identify supported parts of each silhouette;
roof overhangs, the hanging grapple and suspended wheels outside supports cast no
painted footprint. Run at the repository root with Pillow, NumPy and SciPy.
"""
from functools import lru_cache
from pathlib import Path
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import maximum_filter1d

SOURCE = Path('art-source/railworks')
ART = Path('public/survival')
OLD = ART / 'reclamation-depot-v12'
OUT = ART / 'reclamation-depot-v13'
SCALE = 8
LANCZOS = Image.Resampling.LANCZOS


@lru_cache(maxsize=None)
def source(name):
    return Image.open(SOURCE / (name + '.webp')).convert('RGBA')


def quarter(image, index):
    x, y = index % 2, index // 2
    return image.crop((x*image.width//2, y*image.height//2,
                       (x+1)*image.width//2, (y+1)*image.height//2))


def trim(image):
    alpha = image.getchannel('A')
    left, top, right, bottom = alpha.point(lambda v: 255 if v > 16 else 0).getbbox()
    return image.crop((left-1, top-1, right+1, bottom+1))


def register(image, size, box):
    # Keep the original frame, pivot and depth. Only the painted object inside
    # the frame changes. Leave a few survey texels for its contact falloff.
    x, y, right, bottom = [round(c*SCALE) for c in box]
    piece = trim(image).resize((right-x, bottom-y), LANCZOS)
    layer = Image.new('RGBA', size)
    layer.alpha_composite(piece, (x, y))
    return layer


def clipped(image, points):
    mask = Image.new('L', image.size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    clipped = image.copy()
    clipped.putalpha(Image.fromarray(np.minimum(np.asarray(mask), np.asarray(image.getchannel('A')))))
    return clipped


def contact(image, supports):
    """Add occlusion only along genuine feet and sills, following perspective."""
    mask = np.asarray(image.getchannel('A')) > 128
    contact = Image.new('L', image.size)
    strokes = ImageDraw.Draw(contact)
    for x0, x1, y0, y1 in supports:
        left, right = round(x0*image.width/100), round(x1*image.width/100)
        top, bottom = round(y0*image.height/100), round(y1*image.height/100)
        band = mask[top:bottom, left:right]
        if band.size == 0:
            continue
        # Prevent the occasional pale fringe at corners from steering a foot.
        last = bottom - 1 - band[::-1].argmax(axis=0)
        last = maximum_filter1d(last, 3)
        present = band.any(axis=0)
        for x, y in enumerate(last):
            if present[x]:
                strokes.line((left+x, int(y)-4, left+x, int(y)+4), fill=245)
    small = contact.filter(ImageFilter.GaussianBlur(.46*SCALE))
    shade = Image.new('RGBA', image.size, (37, 29, 21, 255))
    shade.putalpha(small.point(lambda a: round(a*.66)))
    ambient = Image.new('RGBA', image.size, (49, 38, 27, 255))
    ambient.putalpha(contact.filter(ImageFilter.GaussianBlur(1.20*SCALE)).point(lambda a: round(a*.61)))
    layer = Image.new('RGBA', image.size)
    layer.alpha_composite(ambient, (round(.55*SCALE), round(.34*SCALE)))
    layer.alpha_composite(shade)
    layer.alpha_composite(image)
    return layer


# Each window is (left %, right %, upper %, lower %). Disjoint ranges keep
# individual wheels, crate stacks, gantry shoes and the open shop bays separate.
SUPPORTS = {
    'control-room': [(8,77,78,99), (82,90,83,99), (91,98,81,97)],
    'west-workbench': [(3,22,69,99), (22,52,70,99), (52,94,56,91)],
    'west-shelter': [(3,30,28,56), (28,47,68,86), (46,70,73,98), (38,92,51,90)],
    'parts-library': [(2,13,43,63), (9,45,50,84), (44,97,65,99)],
    'upper-jib': [(5,59,76,98)],
    'upper-calibration': [(5,94,54,98)],
    'upper-diagnostics': [(7,94,53,99)],
    'upper-stores': [(5,56,70,94), (61,92,78,98)],
    'engine-shed': [(4,18,75,99), (24,34,80,99), (46,54,80,99), (64,75,80,99), (76,98,76,96)],
    'terrace-pumps': [(5,93,56,97)],
    'upper-power': [(8,90,72,98)],
    'reclaim-counter': [(2,48,56,88), (51,94,72,98)],
    'wreck-crane': [(3,24,62,86), (71,98,75,99)],
    'points-cabin': [(3,91,60,99)],
    'hall-stores': [(7,74,77,99)],
    'hall-boilers': [(5,94,78,99)],
    'salvage-shear': [(16,41,66,87), (61,83,72,99)],
}
REPAINT = {
    'west-workbench': (0, (6, 3, 217, 85)),
    'west-shelter': (1, (3.2, 4, 206, 86)),
    'parts-library': (2, (3.8, 3, 244, 103)),
    'upper-jib': (3, (7, 3, 84, 86.3)),
}


def single_crate():
    # A complete front-right packing case; the coloured tins and adjacent pallet
    # belong to the larger fixture, so they are outside this cut.
    return clipped(source('service-court-props'), [(416,303),(514,270),(631,289),(632,409),
                   (538,440),(532,441),(416,424)])


def restore(name):
    old = Image.open(OLD / (name + '.webp')).convert('RGBA')
    if name in REPAINT:
        cell, rect = REPAINT[name]
        image = register(quarter(source('repair-sheds-and-jib'), cell), old.size, rect)
    elif name == 'control-room':
        image = register(source('signal-house'), old.size, (6, 3, 197.5, 150))
    elif name == 'engine-shed':
        # The donor has complete, straight roof seams and bay piers. Preserve
        # its linear perspective instead of deforming independent triangles.
        donor = Image.open(ART/'reclamation-depot-v8/engine-shed.webp').convert('RGBA')
        image = register(donor, old.size, (2, 2, 345, 208.4))
    elif name in ('terrace-pumps', 'upper-power'):
        equipment = source('pressure-equipment')
        split = round(equipment.width*.43)
        if name == 'upper-power':
            pressure = equipment.crop((0, 0, split, equipment.height))
            bounds = (3.5, 2.8, 62.8, 60.5)
        else:
            pressure = equipment.crop((split, 0, equipment.width, equipment.height))
            bounds = (4.1, 4.5, 109, 75.0)
        image = register(pressure, old.size, bounds)
    elif name == 'upper-calibration':
        image = register(quarter(source('service-court-props'), 2), old.size, (3.8, 3.0, 40.2, 28.8))
    elif name == 'upper-diagnostics':
        image = register(single_crate(), old.size, (3.5, 5, 25.8, 27.7))
    elif name == 'hall-stores':
        # The old cutout included an opaque triangular fan of a second paving
        # material extending past the doorway and beneath the open awning.
        contour = [(0,0),(100,0),(100,100),(73.8,100),(73.8,97.2),(67.0,97.2),
                   (61.0,96.4),(60.8,89.1),(56.6,90.0),(50,88.8),(48.6,87.1),
                   (44,87.0),(41.8,88.4),(36.2,90),(32.6,89.2),(28,87.4),
                   (24.3,87.3),(22.9,85.4),(14,85.5),(10.2,84.4),(7.4,83.6),
                   (7.4,57.1),(0,57.1)]
        image = clipped(old, [(round(x*old.width/100),round(y*old.height/100)) for x,y in contour])
    else:
        image = old
    return contact(image, SUPPORTS[name])


# Frames are eight native texels per survey pixel. Source lenses and feet
# register independently of the palette crop and continue to work after edits.
FIXTURES = {
    'west-workshop-stores': (0, (72, 51), (2, 2, 69, 48)),
    'jib-service-tank': (1, (81, 47), (2, 2, 78, 44)),
    'stair-stores': (2, (77, 56), (2, 2, 74, 53)),
    'service-lamp': ('lamp', (17, 49), (2, 1, 15, 47)),
    'service-bollard': ('bollard', (10, 19), (1, 1, 9, 17.5)),
    'engine-spares': ('engine', (44, 28), (2, 2, 42, 26)),
}


def fixture_sheet():
    atlas = Image.new('RGBA', (1416, 1024))
    sheet = source('service-court-props')
    frames = {}
    left, top, shelf_height = 2, 2, 0
    for name, (part, size, rect) in FIXTURES.items():
        if isinstance(part, int):
            painting = quarter(sheet, part)
        elif part == 'lamp':
            painting = sheet.crop((1026, 567, 1151, 1018))
        elif part == 'bollard':
            painting = sheet.crop((929, 819, 1027, 1019))
        else:
            # Two adjacent boxes bolted to a skid, lifted intact from the front
            # of the shed painting, provide the engine-house tool stores.
            painting = quarter(source('repair-sheds-and-jib'), 1).crop((199, 308, 334,398))
        image = register(painting, tuple(round(d*SCALE) for d in size), rect)
        image = contact(image, [(4, 97, 51, 100)])
        width, height = image.size
        if left+width+2 > atlas.width:
            left, top, shelf_height = 2, top+shelf_height+4, 0
        frames[name] = [left, top, width, height]
        atlas.paste(image, (left, top))
        left += width+4
        shelf_height = max(shelf_height, height)
    actual = Image.new('RGBA', (atlas.width, top+shelf_height+2))
    # Disallow accidental cropping of a future taller fixture.
    if actual.height > atlas.height:
        raise ValueError('Service fixture atlas exceeds its working canvas')
    actual.paste(atlas)
    actual.save(OUT/'yard-fixtures.webp', quality=94, method=5)
    manifest = {'size': list(actual.size), 'frames': frames}
    Path('src/railworks-yard-fixture-atlas.json').write_text(json.dumps(manifest, indent=1)+'\n')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name in SUPPORTS:
        image = restore(name)
        image.save(OUT/(name+'.webp'), quality=94, method=5)
    fixture_sheet()
