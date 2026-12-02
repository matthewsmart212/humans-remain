"""Pack walking-resolution wall strips by the part of the yard they occupy."""
import argparse
import json
import tempfile
from collections import defaultdict
from math import ceil, sqrt
from pathlib import Path

from PIL import Image

STRIPS = json.loads(Path("src/railworks-masonry.json").read_text())
OUT = Path("public/survival/reclamation-depot-v12")
MANIFEST = Path("src/railworks-wall-pages.json")
SCALE = 4
BORDER = 2


def save_webp(image, path, exact=True):
    # Keep a complete asset on disk while a working editor or test is reading it.
    with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.webp', delete=False) as tmp:
        staging = Path(tmp.name)
    try:
        image.save(staging, quality=94, method=6, exact=exact)
        staging.replace(path)
    finally:
        staging.unlink(missing_ok=True)


def pack(atlas=None):
    regions = defaultdict(list)
    for idx, (_, _, x, y, w, h, _) in enumerate(STRIPS):
        regions[(int((x+w/2)//256), int((y+h/2)//256))].append((idx, w*SCALE, h*SCALE))
    frames = [None]*len(STRIPS)
    if atlas is not None:
        # The middle camera uses the same registered overview style as its
        # buildings. Keep the larger repaint local to the approaching player.
        with Image.open(OUT.parent/'reclamation-depot-v11/masonry.webp') as survey:
            size = (survey.width//2, survey.height//2)
            save_webp(survey.resize(size, Image.Resampling.LANCZOS), OUT/'masonry-medium.webp', exact=False)

    for (col,row), entries in sorted(regions.items()):
        area = sum((w+2*BORDER)*(h+2*BORDER) for _,w,h in entries)
        width = max(max(w for _,w,h in entries)+2*BORDER, ceil(sqrt(area)/64)*64)
        page = f"wall-{col}-{row}"
        x = y = row_height = used_width = 0
        for idx,w,h in sorted(entries, key=lambda item: -item[2]):
            if x+w+2*BORDER>width:
                x, y, row_height = 0, y+row_height, 0
            frames[idx] = [col,row,x+BORDER,y+BORDER]
            x += w+2*BORDER
            used_width = max(used_width,x)
            row_height = max(row_height,h+2*BORDER)
        if atlas is None:
            continue
        sheet = Image.new("RGBA", (used_width,y+row_height))
        for idx,w,h in entries:
            u,v = STRIPS[idx][:2]
            u,v = u*SCALE,v*SCALE
            x,y = frames[idx][2:]
            im = atlas.crop((u,v,u+w,v+h))
            sheet.paste(im, (x,y))
            # Every sampling edge sees its own colour and alpha in the gutter.
            for i in range(BORDER):
                sheet.paste(im.crop((0,0,1,h)), (x-1-i,y))
                sheet.paste(im.crop((w-1,0,w,h)), (x+w+i,y))
            for i in range(BORDER):
                sheet.paste(sheet.crop((x-BORDER,y,x+w+BORDER,y+1)), (x-BORDER,y-1-i))
                sheet.paste(sheet.crop((x-BORDER,y+h-1,x+w+BORDER,y+h)), (x-BORDER,y+h+i))
        save_webp(sheet, OUT/(page+'.webp'))
    MANIFEST.write_text('[\n'+',\n'.join(' '+json.dumps(tile,separators=(',',':')) for tile in frames)+'\n]\n')


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("atlas", nargs="?", type=Path, help="Registered 4x masonry atlas")
    parser.add_argument("--manifest-only", action="store_true")
    args = parser.parse_args()
    if args.manifest_only:
        pack()
    elif args.atlas:
        with Image.open(args.atlas) as source:
            pack(source.convert('RGBA'))
    else:
        parser.error("supply the registered atlas or --manifest-only")
