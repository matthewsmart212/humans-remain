"""Pack the original railworks' registered wall silhouettes at walking resolution.

Run after restore-railworks-survey.py. The survey stores one depth per narrow
strip, so a survivor can move in front of one end of a curved wall and behind
the other. Baking the registered detail tiles through those same masks keeps
their colour and position continuous with the ground.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = Path("public/survival")
SURVEY = ART / "reclamation-depot-v7"
DETAIL = ART / "reclamation-depot-v8"
OUT = ART / "reclamation-depot-v11"
SCALE = 4
LANCZOS = Image.Resampling.LANCZOS
STRIPS = json.loads(Path("src/railworks-masonry.json").read_text())


def surface(directory, tile_scale):
    stitched = Image.new("RGB", (1536*SCALE, 1024*SCALE))
    side = 256*tile_scale
    for row in range(4):
        for col in range(6):
            with Image.open(directory / f"ground-{col}-{row}.webp") as im:
                x, y = 2*int(col > 0), 2*int(row > 0)
                tile = im.crop((x,y,x+side,y+side))
                stitched.paste(tile.resize((256*SCALE,256*SCALE),LANCZOS),
                               (col*256*SCALE,row*256*SCALE))
    return stitched


def box(x, y, w, h):
    return (SCALE*x,SCALE*y,SCALE*(x+w),SCALE*(y+h))


def foliage_mask(x, y, w, h, survey, alpha):
    # Select the olive leaves only on wall faces. Keep the warm lanterns,
    # black railings, red banners and the cap above each climbing plant.
    rows, cols = np.mgrid[y:y+h,x:x+w]
    rgb = np.asarray(survey.crop((x,y,x+w,y+h))).astype("f")
    red, green, blue = rgb[...,:3].transpose(2,0,1)
    leaves = ((green-blue) > np.maximum(12,green*.36)) & (green > red*.77)
    central = (rows>205)&(rows<300)&(cols>205)&(cols<1004)
    upper = (rows>164)&(rows<238)&(cols>1020)&(cols<1363)
    front = rows>714
    plant = Image.fromarray(((central|upper|front)&leaves).astype("uint8")*255)
    plant = plant.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))
    opacity = np.asarray(plant)*np.asarray(alpha,dtype="f")/255
    # Lanterns share some of the golden leaf hues. Protect their glass,
    # brackets and firelight, including the smaller lamps at each stair.
    for lx,ly in [(282,249),(588,253),(789,266),(953,259),(396,271),(480,272),
                  (374,330),(454,332),(577,801),(730,800),(1308,621),(1398,605)]:
        opacity[((cols-lx)/12)**2+((rows-ly)/17)**2 < 1] = 0
    return Image.fromarray(opacity.astype("uint8"))


def masonry():
    with Image.open(SURVEY / "masonry.webp") as atlas:
        alpha = atlas.getchannel("A")
    survey = Image.open(SURVEY / "yard.webp")
    art = surface(OUT,6)
    hd = Image.new("RGBA",(alpha.width*SCALE,alpha.height*SCALE))
    clean = Image.new("RGBA",hd.size)
    # These unobstructed blocks on the same retaining wall fill only the
    # hidden ivy's footprint. Course edges stay aligned through strip joins.
    donors = [(357,829),(763,857),(255,253),(429,841),(715,251)]
    for u,v,x,y,w,h,_ in STRIPS:
        crop = art.crop(box(x,y,w,h)).convert("RGBA")
        matte = alpha.crop((u,v,u+w,v+h))
        crop.putalpha(matte.resize(crop.size,LANCZOS))
        hd.paste(crop,(u*SCALE,v*SCALE))
        mask = foliage_mask(x,y,w,h,survey,matte)
        if not mask.getbbox():
            continue
        yy, xx = np.mgrid[y*SCALE:(y+h)*SCALE,x*SCALE:(x+w)*SCALE]
        # Offset alternating courses to avoid aligning repeated mortar joints.
        gx = xx+((yy//(16*SCALE))%2)*11*SCALE
        indices = (gx//(24*SCALE) + yy//(16*SCALE))%len(donors)
        fill = np.zeros((h*SCALE,w*SCALE,3),dtype="uint8")
        for i,(px,py) in enumerate(donors):
            block = np.asarray(art.crop(box(px,py,24,16)))
            cells = indices == i
            fill[cells] = block[yy[cells]%(16*SCALE),gx[cells]%(24*SCALE)]
        bare = Image.fromarray(fill)
        bare.putalpha(mask.resize(bare.size,LANCZOS))
        clean.paste(bare,(u*SCALE,v*SCALE))
    hd.save(OUT/"masonry.webp",quality=93,method=4)
    clean.resize((alpha.width*2,alpha.height*2),LANCZOS).save(OUT/"bare-masonry.webp",quality=85,method=4)


def store_gate():
    # The two striped halves are the actual leaf from the painting. The posts
    # and front handrail belong to the fixed yard, behind and in front of it.
    source = surface(DETAIL,4)
    x,y,w,h = 1145,148,40,30
    leaf = source.crop(box(x,y,w,h)).convert("RGBA")
    survey = Image.open(SURVEY / "yard.webp").crop((x,y,x+w,y+h)).convert("RGB")
    coarse = leaf.convert("RGB").resize(survey.size,LANCZOS)
    calibrated = np.asarray(survey.resize(leaf.size,LANCZOS)).astype("int16")
    calibrated += np.asarray(leaf.convert("RGB")).astype("int16")-np.asarray(coarse.resize(leaf.size,LANCZOS)).astype("int16")
    leaf = Image.fromarray(calibrated.clip(0,255).astype("uint8"))
    alpha = Image.new("L",leaf.size)
    ImageDraw.Draw(alpha).polygon([(0,4),(18*4,0),(39*4+3,4),(39*4+3,29*4+3),(0,29*4+3)],fill=255)
    leaf.putalpha(alpha)
    leaf.save(OUT/"store-gate.webp",quality=94,method=4)


if __name__ == "__main__":
    masonry()
    store_gate()
