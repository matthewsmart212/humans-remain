"""Build registered 6× detail tiles for the Reclamation yard from its two art masters.

Run scripts/extract-railworks-foliage.py first. Requires Pillow, NumPy, SciPy
and the installed web build dependencies. The original yard
sets the colour, cutouts and layout. The registered 4× tiles contribute their
painted fine detail, including cinders, rail ties and joints in the masonry.
The two-pixel streaming gutters are cut only after registration to avoid seams.
"""
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter

ART = Path("public/survival")
PAINTING = ART / "reclamation-depot-v7/yard.webp"
CLEAN = ART / "reclamation-depot-v10"
DETAIL = ART / "reclamation-depot-v8"
OUT = ART / "reclamation-depot-v11"
CELL = 256
SCALE = 6
GUTTER = 2
COLUMNS, ROWS = 6, 4
ARCHIVE_SCALE = 4


def assemble_detail():
    size = (COLUMNS*CELL*ARCHIVE_SCALE, ROWS*CELL*ARCHIVE_SCALE)
    archive = Image.new("RGB", size)
    side = CELL*ARCHIVE_SCALE
    for row in range(ROWS):
        for col in range(COLUMNS):
            with Image.open(DETAIL / f"ground-{col}-{row}.webp") as tile:
                x, y = GUTTER*int(col > 0), GUTTER*int(row > 0)
                core = tile.crop((x, y, x+side, y+side)).convert("RGB")
                archive.paste(core, (col*side, row*side))
    return archive


def window(image, box, ratio):
    width, height = box[2]-box[0], box[3]-box[1]
    sample = tuple(v / ratio for v in box)
    return image.resize((width, height), Image.Resampling.LANCZOS, box=sample)


def clear_store_gate(image, scale):
    # The live lifting leaf covers this socket at rest. The gateposts and
    # the foreground handrail belong to the fixed yard and stay on the plate.
    shape = [(1145,149),(1163,148),(1184,149),(1184,177),(1145,177)]
    mask = Image.new("L", (42*scale, 32*scale))
    points = [((x-1144)*scale, (y-147)*scale) for x,y in shape]
    ImageDraw.Draw(mask).polygon(points, fill=255)
    donor = image.crop((1144*scale, 113*scale, 1186*scale, 145*scale))
    image.paste(donor, (1144*scale, 147*scale), mask)


def foliage_mask(size):
    # Use the alpha of the actual shippable sprites to erase their footprints.
    # Atlas rectangles can overlap where a fern grows beside a tree trunk.
    matte = Image.open(OUT / "survey-foliage.webp").getchannel("A")
    occupied = Image.new("L", size)
    for plant in json.loads(Path("src/railworks-foliage.json").read_text()):
        x, y, w, h = plant["crop"]
        part = matte.crop((x,y,x+w,y+h)).point(lambda a: 255 if a>15 else 0)
        part = part.resize((w//ARCHIVE_SCALE,h//ARCHIVE_SCALE), Image.Resampling.BOX)
        u, v = plant["left"], plant["top"]
        bounds = (u,v,u+part.width,v+part.height)
        occupied.paste(ImageChops.lighter(occupied.crop(bounds), part), bounds)
    return occupied.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.65))


def exposed_soil(painting, footprint, detail):
    # Estimate the local forest-floor colour using only pixels beside a root
    # or canopy. A registered, unoccupied soil sample supplies the texture in
    # the exposed clearing after the player harvests that particular plant.
    rgba = np.asarray(painting)
    valid = np.asarray(footprint) < 8
    valid = valid.astype("f") * rgba[...,3].astype("f") / 255
    local = rgba[...,:3].astype("f") * valid[:,:,None]
    weight = gaussian_filter(valid, 20)
    mean = gaussian_filter(local, (20,20,0)) / np.maximum(weight,.001)[:,:,None]
    soil = np.asarray(detail.crop((1091*4,452*4,1169*4,532*4)))
    sample = np.concatenate([soil,soil[:,::-1]], axis=1)
    sample = np.concatenate([sample,sample[::-1]], axis=0)
    sample = Image.fromarray(sample)
    # The local mean is unreliable past the transparent feathered boundary.
    mean[weight<.035] = [61,55,37]
    tone = Image.fromarray(mean.clip(0,255).astype("uint8"))
    return sample,tone


def forest_floor(soil, tone, alpha, box, scale):
    sample_size = tuple(round(n*scale/ARCHIVE_SCALE) for n in soil.size)
    texture = soil.resize(sample_size, Image.Resampling.LANCZOS)
    x,y,right,bottom = box
    region = Image.new("RGB", (right-x,bottom-y))
    sw,sh = sample_size
    for dy in range(-(y%sh),region.height,sh):
        for dx in range(-(x%sw),region.width,sw):
            region.paste(texture, (dx,dy))
    colour = np.asarray(window(tone, box, scale)).astype("f")
    colour += np.asarray(region).astype("f") - np.asarray(soil).mean(axis=(0,1))
    patch = Image.fromarray(colour.clip(0,255).astype("uint8"))
    patch.putalpha(window(alpha, box, scale))
    return patch


def hidden_verge(size):
    # The surveyed perimeter and the trunk railway remain visible when the
    # editor hides greenery. Depth-sorted wall strips can extend above that
    # perimeter. Their masks protect every painted pier and culvert at the edge.
    script = """
    import {YARD_OUTLINE} from './src/railworks-survey';
    import {DEPOT_RAIL} from './src/depot-rail-plan';
    import {yardPoint,yardUnit} from './src/depot-space';
    const origin=yardPoint(0,0);
    const pins=line=>line.map(p=>[(p.x-origin.x)/yardUnit,(p.y-origin.y)/yardUnit]);
    console.log(JSON.stringify({yard:pins(YARD_OUTLINE),trunk:pins(DEPOT_RAIL[0])}));
    """
    bundle = subprocess.check_output(["node_modules/.bin/esbuild", "--loader=ts",
                                      "--bundle", "--platform=node"], input=script.encode())
    survey = json.loads(subprocess.check_output(["node"], input=bundle))
    fixed = Image.new("L", size)
    pen = ImageDraw.Draw(fixed)
    pen.polygon([tuple(p) for p in survey["yard"]], fill=255)
    pen.line([tuple(p) for p in survey["trunk"]], fill=255, width=35, joint="curve")
    # South gate approach and public path to the culvert.
    pen.polygon([(591,877),(720,877),(716,916),(790,922),(787,943),
                 (701,963),(660,1024),(551,1024),(589,962),(524,946),(491,928),(594,921)],
                fill=255)
    pen.line([(271,877),(324,900),(423,924),(546,946),(600,943)], fill=255, width=20)
    for bounds in [
        (124,37,178,70),(34,209,84,236),(148,826,205,857),(36,928,105,958),
        (386,963,443,990),(762,967,803,995),(951,943,1008,973),
        (1129,845,1204,889),(1345,850,1405,881),(1346,883,1404,915),
    ]:
        pen.ellipse(bounds, fill=255)
    atlas = Image.open(ART / "reclamation-depot-v7/masonry.webp").getchannel("A")
    masonry = Image.new("L", size)
    strips = json.loads(Path("src/railworks-masonry.json").read_text())
    for u,v,x,y,w,h,_ in strips:
        piece = atlas.crop((u,v,u+w,v+h))
        box = (x,y,x+w,y+h)
        masonry.paste(ImageChops.lighter(masonry.crop(box), piece), box)
    return ImageChops.invert(ImageChops.lighter(fixed.filter(ImageFilter.GaussianBlur(2)), masonry))


def replace_mask(original, clean, mask):
    # Blending premultiplied colours avoids dark fringes where a far edge is
    # revealing the surrounding world rather than exposing an opaque soil bed.
    return Image.composite(clean.convert("RGBa"), original.convert("RGBa"), mask).convert("RGBA")


def render(destination):
    painting = Image.open(PAINTING).convert("RGBA")
    detail = assemble_detail()
    clear_store_gate(painting, 1)
    clear_store_gate(detail, ARCHIVE_SCALE)
    roots = foliage_mask(painting.size)
    soil, tint = exposed_soil(painting, roots, detail)
    soil_alpha = painting.getchannel("A").filter(ImageFilter.GaussianBlur(7))
    # Replacing the downsampled archive colours with the master prevents
    # variations in the old detail exports from shifting the reference palette.
    low_frequency = detail.resize(painting.size, Image.Resampling.LANCZOS)
    bare_mask = hidden_verge(painting.size)
    clean_overview = Image.open(CLEAN / "yard.webp").convert("RGBA")
    floor = forest_floor(soil, tint, soil_alpha, (0,0,*painting.size), 1)
    overview = replace_mask(painting, floor, roots)
    bare_overview = replace_mask(overview, clean_overview, bare_mask)
    overview.save(destination / "yard.webp", quality=97, method=5)
    bare_overview.save(destination / "bare-yard.webp", quality=97, method=5)
    for row in range(ROWS):
        for col in range(COLUMNS):
            side = SCALE*CELL
            x, y = side*col, side*row
            box = (max(0, x-GUTTER), max(0, y-GUTTER),
                   min(COLUMNS*side, x+side+GUTTER), min(ROWS*side, y+side+GUTTER))
            base = np.asarray(window(painting, box, SCALE)).copy()
            coarse = np.asarray(window(low_frequency, box, SCALE)).astype("int16")
            sharp = np.asarray(window(detail, box, SCALE/ARCHIVE_SCALE)).astype("int16")
            colour = base[...,:3].astype("int16") + sharp - coarse
            base[...,:3] = colour.clip(0,255).astype("uint8")
            tile = Image.fromarray(base)
            cleared = window(roots, box, SCALE)
            if cleared.getbbox():
                floor = forest_floor(soil, tint, soil_alpha, box, SCALE)
                tile = replace_mask(tile, floor, cleared)
            tile.save(destination / f"ground-{col}-{row}.webp", quality=93, method=5)
            if row in (0,ROWS-1) or col in (0,COLUMNS-1):
                clean = Image.open(CLEAN / f"ground-{col}-{row}.webp").convert("RGBA")
                bare = replace_mask(tile, clean, window(bare_mask, box, SCALE))
                bare.save(destination / f"bare-{col}-{row}.webp", quality=91, method=4)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    # A cancelled encode must not leave the runtime with a truncated WebP.
    with tempfile.TemporaryDirectory(dir=OUT) as staging:
        render(Path(staging))
        for asset in Path(staging).iterdir():
            asset.replace(OUT / asset.name)
