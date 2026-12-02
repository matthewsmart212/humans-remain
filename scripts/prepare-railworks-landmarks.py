"""Register the four-times walking artwork to the original yard component paintings."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, map_coordinates

ROOT = Path("public/survival")
SURVEY = ROOT / "reclamation-depot-v7"
DETAIL = ROOT / "reclamation-depot-v8"
OUTPUT = ROOT / "reclamation-depot-v11"
SCALE = 4


def expanded_rgb(art):
    # Extend edge colours through transparency before filtering. Compositing a
    # Lanczos ringing fringe against transparent black stains rooflines.
    pixels = np.asarray(art)
    nearest = distance_transform_edt(pixels[..., 3] == 0, return_distances=False, return_indices=True)
    return Image.fromarray(pixels[nearest[0], nearest[1], :3])


def register(name):
    survey = Image.open(SURVEY / f"{name}.webp").convert("RGBA")
    detail = Image.open(DETAIL / f"{name}.webp").convert("RGBA")
    assert detail.size == tuple(n*SCALE for n in survey.size)
    survey_rgb, detail_rgb = expanded_rgb(survey), expanded_rgb(detail)
    coarse = detail_rgb.resize(survey.size, Image.Resampling.LANCZOS)
    target = survey_rgb.resize(detail.size, Image.Resampling.LANCZOS)
    coarse_hd = np.asarray(coarse.resize(detail.size, Image.Resampling.LANCZOS)).astype("f")
    target_hd = np.asarray(target).astype("f")
    residual = np.asarray(detail_rgb).astype("f") - coarse_hd
    # The independent walking repaint sometimes shifts a bolt or a brick.
    # Preserve fine engraved detail where the component colours coincide.
    confidence = np.exp(-np.mean(abs(target_hd-coarse_hd), axis=2, keepdims=True)/42)
    rgb = target_hd + residual * confidence
    result = Image.fromarray(np.rint(rgb).clip(0, 255).astype("uint8"))
    result.putalpha(survey.getchannel("A").resize(detail.size, Image.Resampling.LANCZOS))
    return result


def outline(art, points, feather=0):
    mask = Image.new("L", art.size)
    ImageDraw.Draw(mask).polygon([(round(x*SCALE), round(y*SCALE)) for x,y in points], fill=255)
    if feather:
        mask = mask.filter(ImageFilter.GaussianBlur(feather*SCALE))
    alpha = np.asarray(mask).astype("f") * np.asarray(art.getchannel("A"))/255
    return Image.fromarray(np.rint(alpha).astype("uint8"))


def smoke_cycle(plume):
    # A soft two-texel plume fits the original mobile atlas budget. A wave
    # travels up its painted billows while the mouth remains fixed in every cel.
    width, height = 156, 184
    smoke = plume.crop((0, 0, width*2, height*2)).resize((width,height), Image.Resampling.LANCZOS)
    pixels = np.asarray(smoke)
    y, x = np.mgrid[:height,:width].astype("f")
    rise = np.clip((180-y)/180, 0, 1)
    sheet = Image.new("RGBA", (4*width, 3*height))
    for frame in range(12):
        phase = 2*np.pi*frame/12
        dx = rise*3.2*(np.sin(phase-rise*5) + np.sin(rise*5))
        dy = rise*2.8*(np.sin(phase-rise*7) + np.sin(rise*7))
        channels = [map_coordinates(c, (y+dy,x+dx), order=1, mode="nearest") for c in pixels.transpose(2,0,1)]
        cel = Image.fromarray(np.stack(channels, axis=2))
        sheet.paste(cel, (frame%4*width, frame//4*height))
    sheet.save(OUTPUT / "stack-smoke.webp", quality=92, method=6)


def split_stack(art):
    # The original plume cut includes the wall and olive earth between its
    # lobes. Matte only the smoke and retain the complete rim on the chimney.
    plume = art.copy()
    plume.putalpha(outline(art, [
        (15.5,90),(15,85),(14,79),(14,72),(13,68),(12,65),(13.5,60),
        (11,57),(11,50),(12,47),(16,45),(17,38),(21,36),(24,32),
        (28,29),(30,24),(33,19),(39,17),(41,12),(46,9),(52,8),
        (59,10),(63,13),(64,19),(67,22),(65,27),(61,31),(56,32),
        (57,36),(55,40),(51,44),(52,49),(50,53),(45,56),(46,60),
        (43,63),(40,65),(39,70),(36,72),(33,75),(32,79),(29,82),
        (29,87),(27,90),(22,91),
    ], 1.4))
    chimney = art.copy()
    chimney.putalpha(outline(art, [
        (8.7,89),(11,87),(15,85.7),(20,85.3),(26,85.4),(32,86),(36,87.2),
        (41,89.5),(41,94),(39,98),(39,139),(77,139),(77,173),
        (0,173),(0,101),(10,101),
    ], .18))
    # Fill the flue underneath the animated plume using the dark iron on its lip.
    ImageDraw.Draw(chimney).ellipse((15.0*SCALE,87*SCALE,31*SCALE,90.2*SCALE), fill=(56,40,30,255))
    smoke_cycle(plume)
    return chimney


def pack_survey(names):
    # Pack the original files with transparent gutters for bilinear sampling.
    # Each record still has its own render depth and player/editor transform.
    positions = {}
    sprites = []
    x, y, row_height = 2, 2, 0
    for name in names:
        sprite = Image.open(SURVEY / f"{name}.webp").convert("RGBA")
        if name == "hall-stack":
            sprite = Image.open(OUTPUT / "hall-stack.webp").resize(sprite.size, Image.Resampling.LANCZOS)
        width, height = sprite.size
        if x+width+2 > 1024:
            x, y, row_height = 2, y+row_height+4, 0
        positions[name] = [x,y,width,height]
        sprites.append((sprite, (x,y)))
        x += width+4
        row_height = max(row_height, height)
    atlas = Image.new("RGBA", (1024,y+row_height+2))
    for sprite, origin in sprites:
        atlas.paste(sprite, origin)
    atlas.save(OUTPUT / "landmarks-overview.webp", lossless=True, method=5)
    rows = [f' "{name}":{json.dumps(rect)}' for name, rect in positions.items()]
    Path("src/railworks-survey-atlas.json").write_text("{\n" + ",\n".join(rows) + "\n}\n")


def main():
    OUTPUT.mkdir(exist_ok=True)
    parts = json.loads(Path("src/railworks-paintings.json").read_text())
    names = [p["id"] for p in parts] + ["entry"]
    for name in names:
        layered = register(name)
        if name == "hall-stack":
            layered = split_stack(layered)
        layered.save(OUTPUT / f"{name}.webp", quality=94, method=6)
    pack_survey(names)


if __name__ == "__main__":
    main()
