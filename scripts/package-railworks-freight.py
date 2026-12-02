"""Register the newly painted industrial cutouts on their existing eight-texel survey canvases.

Usage: python scripts/package-railworks-freight.py [WAGON_SHEET STATION_SHEET GANTRY PLATFORM]
The first sheet has a wagon in each quadrant. The second contains a shunter,
signal cabin and shear trolley in three columns. Inputs are full, transparent
paintings. Registration retains transparent openings and never copies the soil
that surrounded the industrial objects on the original overview.
"""
from argparse import ArgumentParser
from pathlib import Path

from PIL import Image, ImageDraw

ART = Path('public/survival')
SURVEY = ART/'reclamation-depot-v7'
OUTPUT = ART/'reclamation-depot-v12'
SOURCES = Path('art-source/railworks')
SCALE = 8
# Extents of the actual steel, roof and feet, measured inside each survey
# component. The transparent pad keeps the saved rail and building pivots.
EXTENTS = {
    'incoming-1': (2.3, 1.7, 84.5, 41.0),
    'incoming-2': (2.3, 1.8, 82.1, 43.0),
    'incoming-3': (2.4, 1.8, 85.6, 42.7),
    'incoming-4': (2.3, 1.8, 82.8, 40.4),
    'dispatch-engine': (4.8, 2.3, 89.8, 69),
    'points-cabin': (2.3, 6.5, 88.4, 81.4),
    'salvage-shear': (6.3, 2, 45.8, 38.1),
    'wreck-crane': (3.0, 1.8, 187, 126),
    'dispatch-platform': (3, 1.5, 326.5, 152),
}


def cells(sheet, cols, rows):
    for row in range(rows):
        for col in range(cols):
            bounds = (sheet.width*col//cols, sheet.height*row//rows,
                      sheet.width*(col+1)//cols, sheet.height*(row+1)//rows)
            yield sheet.crop(bounds)


def platform_wheel(image):
    # The front dolly grazes the source canvas. Complete its lower bearing
    # and flange from the same wheel so the slope of the frame ends in air.
    bottom = image.getchannel('A').crop((0,image.height-1,image.width,image.height))
    box = bottom.point(lambda a: 255 if a>40 else 0).getbbox()
    if not box:
        return image
    left,_,right,_ = box
    height = round((right-left)*.24)
    extended = Image.new('RGBA',(image.width,image.height+height))
    extended.paste(image)
    edge = image.crop((left,image.height-height,right,image.height))
    edge = edge.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    mask = Image.new('L',edge.size)
    ImageDraw.Draw(mask).ellipse((0,-height,right-left,height-1),fill=255)
    extended.paste(edge,(left,image.height),mask)
    return extended


def register(name, picture):
    if picture.mode != 'RGBA':
        raise ValueError(f'{name} requires a genuine transparent cutout')
    if name == 'dispatch-platform':
        picture = platform_wheel(picture)
    box = picture.getchannel('A').point(lambda a: 255 if a>16 else 0).getbbox()
    if not box:
        raise ValueError(f'Empty {name} painting')
    # Preserve the antialiased fringe outside the measured object.
    pad = 2
    cropped = picture.crop((box[0]-pad,box[1]-pad,box[2]+pad,box[3]+pad))
    left,top,right,bottom = [round(v*SCALE) for v in EXTENTS[name]]
    art = cropped.resize((right-left,bottom-top),Image.Resampling.LANCZOS)
    with Image.open(SURVEY/f'{name}.webp') as original:
        canvas = Image.new('RGBA',(original.width*SCALE,original.height*SCALE))
    canvas.alpha_composite(art,(left,top))
    canvas.save(OUTPUT/f'{name}.webp',quality=95,method=6)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('wagons',type=Path,nargs='?',default=SOURCES/'freight-wagons.webp')
    parser.add_argument('station',type=Path,nargs='?',default=SOURCES/'rail-service.webp')
    parser.add_argument('gantry',type=Path,nargs='?',default=SOURCES/'wreck-crane.webp')
    parser.add_argument('platform',type=Path,nargs='?',default=SOURCES/'dispatch-platform.webp')
    args = parser.parse_args()
    OUTPUT.mkdir(exist_ok=True)
    with Image.open(args.wagons) as sheet:
        for i, part in enumerate(cells(sheet,2,2),1):
            register(f'incoming-{i}',part)
    with Image.open(args.station) as sheet:
        for name, part in zip(('dispatch-engine','points-cabin','salvage-shear'),cells(sheet,3,1)):
            register(name,part)
    for name, path in [('wreck-crane',args.gantry),('dispatch-platform',args.platform)]:
        with Image.open(path) as part:
            register(name,part)


if __name__ == '__main__':
    main()
