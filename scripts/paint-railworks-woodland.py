"""Register the full-size botanical paintings to the yard's existing harvest and sway anchors."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps

ART = Path("public/survival")
OUTPUT = ART / "reclamation-depot-v12" / "woodland.webp"
PLANTS = json.loads(Path("src/railworks-foliage.json").read_text())
LANCZOS = Image.Resampling.LANCZOS


def box(rect):
    x, y, w, h = rect
    return x, y, x+w, y+h


def frame(sheet, spec):
    return sheet.crop(box(spec["crop"])), spec["anchor"]


def registered(image, anchor, size, target, mirror=False):
    if mirror:
        image = ImageOps.mirror(image)
        anchor = image.width-anchor[0], anchor[1]
    # Register the planted end of the trunk and the crown height independently.
    # Some survey specimens are clipped by the edge of the district.
    w = size[0]
    h = max(1, round(image.height*target[1]/max(1, anchor[1])))
    x = round(target[0]-anchor[0]*w/image.width)
    y = round(target[1]-anchor[1]*h/image.height)
    result = Image.new("RGBA", size)
    result.alpha_composite(image.resize((w,h), LANCZOS), (x,y))
    return result


def autumn(image, survey):
    pixels = np.asarray(image).copy()
    target = np.asarray(survey)
    visible = pixels[:,:,3] > 180
    original = target[:,:,3] > 180
    if visible.any() and original.any():
        # The leaves retain the vein and light values in the botanical drawing.
        # Follow each grove's lighting with a bounded pigment correction.
        offset = np.median(target[original,:3],0)-np.median(pixels[visible,:3],0)
        delta = np.clip(offset, -24, 24)*.6
        pixels[:,:,:3] = np.clip(pixels[:,:,:3]+delta,0,255)
    return Image.fromarray(pixels)


def cut_trunk(standing, rect):
    patch = standing.crop(box(rect))
    alpha = np.asarray(patch.getchannel('A'))
    h,w = alpha.shape
    # Follow the exposed trunk rather than drawing the axe stroke through air.
    mid = h*.55
    draw = ImageDraw.Draw(patch)
    for y in range(round(h*.24),round(h*.75)):
        solid = np.where(alpha[y]>185)[0]
        if not len(solid):
            continue
        left,right = int(solid[0]),int(solid[-1])
        reach = max(0,1-abs(y-mid)/(h*.26))
        tip = round(left + reach*(right-left)*.72)
        if tip<=left:
            continue
        draw.line((left,y,tip,y), fill=(104,69,39,255) if y<mid else (180,139,79,255))
        draw.line((left,y,left+int((tip-left)*.37),y),fill=(0,0,0,0))
    return patch


def main():
    survey = Image.open(ART/'reclamation-depot-v11/survey-foliage.webp').convert('RGBA')
    result = Image.new('RGBA',survey.size)
    species = [a for a in json.loads(Path('src/tree-art.json').read_text()) if 'birch' in a['id']]
    trees = [(item, Image.open('public'+item['image']).convert('RGBA')) for item in species]
    leaves = [Image.open(ART/s).convert('RGBA') for s in [
        'foliage-v1/fern.webp', 'foliage-v2/copper-fern.webp', 'foliage-v1/broadleaf.webp',
        'world-scenery-v1/ground-ivy.webp', 'world-scenery-v1/blue-sword-fern.webp']]
    for i,p in enumerate(PLANTS):
        x,y,w,h = p['crop']
        root = [(p['root'][0]-p['left'])*4,(p['root'][1]-p['top'])*4]
        mirror = bool(i%2)
        if p['tree']:
            species,sheet = trees[i%len(trees)]
            im,anchor = frame(sheet,species['frames'][0])
        else:
            im = leaves[i%len(leaves)]
            anchor = (im.width*.5,im.height*.87)
        standing = registered(im,anchor,(w,h),root,mirror)
        standing = autumn(standing,survey.crop(box(p['crop'])))
        result.paste(standing,(x,y))
        if p['tree']:
            notch = p['notch']['crop']
            result.paste(cut_trunk(standing,p['damageRect']),(notch[0],notch[1]))
            stump = p['stump']
            im,anchor = frame(sheet,species['frames'][2])
            patch = registered(im,anchor,tuple(stump['crop'][2:]),stump['anchor'],mirror)
            result.paste(autumn(patch,survey.crop(box(stump['crop']))),tuple(stump['crop'][:2]))
    OUTPUT.parent.mkdir(exist_ok=True)
    result.save(OUTPUT,quality=93,method=6,exact=True)


if __name__=='__main__':
    main()
