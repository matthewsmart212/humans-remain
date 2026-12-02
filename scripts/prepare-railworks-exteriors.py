"""Build registered 8× exteriors out of the depot's original painted material and prop plates.

Coordinates below are survey/donor percentages. Gauge lines follow actual eaves, piers,
shelf edges and boiler feet, so a change of camera scale never moves the buildings.
Run from the repository root with Pillow, NumPy and SciPy installed.
"""
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
from scipy.spatial import Delaunay

ROOT = Path('public/survival')
OUT = ROOT / 'reclamation-depot-v12'
BICUBIC = Image.Resampling.BICUBIC


@lru_cache(maxsize=None)
def art(version, name):
    return Image.open(ROOT / f'reclamation-depot-v{version}' / f'{name}.webp').convert('RGBA')


def points(text):
    return np.array([list(map(float, p.split(','))) for p in text.split()])


def pixels(shape, pts):
    return np.asarray(pts) * np.asarray(shape) / 100


def panel(canvas, source, source_points, target_points):
    """Project a single painted face without altering the grain outside its silhouette."""
    src = pixels(source.size, points(source_points) if isinstance(source_points, str) else source_points)
    dst = pixels(canvas.size, points(target_points) if isinstance(target_points, str) else target_points)
    lo = np.maximum(0, np.floor(dst.min(axis=0) - 1)).astype(int)
    hi = np.minimum(canvas.size, np.ceil(dst.max(axis=0) + 1)).astype(int)
    size = tuple(hi - lo)
    if min(size) <= 0:
        return
    dst = dst - lo
    if len(src) == 3:
        trans = np.linalg.solve(np.column_stack((dst, np.ones(3))), src).T.ravel()
        patch = source.transform(size, Image.Transform.AFFINE, trans, BICUBIC)
    else:
        matrix = []
        for (x, y), (u, v) in zip(dst, src):
            matrix.extend([[x, y, 1, 0, 0, 0, -x*u, -y*u], [0, 0, 0, x, y, 1, -x*v, -y*v]])
        trans = np.linalg.solve(matrix, src.ravel())
        patch = source.transform(size, Image.Transform.PERSPECTIVE, trans, BICUBIC)
    mask = Image.new('L', size)
    ImageDraw.Draw(mask).polygon([tuple(p) for p in dst], fill=255)
    patch.putalpha(Image.fromarray(np.minimum(np.asarray(patch.getchannel('A')), np.asarray(mask))))
    canvas.alpha_composite(patch, tuple(lo))


def warped(canvas, source, src, dst):
    """Piecewise affine registration. Each pin lies on a surveyed structural feature."""
    src, dst = points(src), points(dst)
    for ii in Delaunay(dst).simplices:
        panel(canvas, source, src[ii], dst[ii])


def clip(source, contour):
    mask = Image.new('L', source.size)
    ImageDraw.Draw(mask).polygon([tuple(p) for p in pixels(source.size, points(contour))], fill=255)
    out = source.copy()
    out.putalpha(Image.fromarray(np.minimum(np.asarray(mask), np.asarray(source.getchannel('A')))))
    return out


FRAME = '0,0 100,0 100,100 0,100'
SIGNAL_ROOF = '14,2 97,2 88,36 1,36'
SIGNAL_FRONT = '2,36 89,36 86,97 3,95'
RACK_ROOF = '21,2 96,2 86,33 8,32'
RACK_FRONT = '12,32 85,33 84,97 12,96'


def engine(canvas):
    # Three bay piers, the little shunter's rails, the two ridges and the water tower.
    src = FRAME + ' 2,57 12,59 32.5,45 50,60 67.5,55 68,63 90,42 68,6 72,7 79,3 80,34 70,42 46,18 27,39 35,41 52,25 54,42 54,49 66,39 13,85 27,88 34,88 50,91 68,92 87,76 96,87 76,86'
    dst = FRAME + ' 2.6,60 13.5,62 33.8,47.8 50.8,63 68.2,58 69,65 89,43 64.5,8 69,7 76,4 77,37 65,44 45,20 27,40.5 37,43 54,28 54,43 55.5,51 66,41 14.5,91 27.8,94 34.3,94 51,97 68,98 87,80 96,90 76,89'
    warped(canvas, art(8, 'engine-shed'), src, dst)


def control(canvas):
    # Pins tie the independently painted antennae, dish, lintels and staircase
    # landing back to the surveyed signal-house facade.
    src = FRAME + ' 25,24 49,24 70,26 16,26 8,43 26,46 70,45 88,45 79,33 26,65 70,64 12,60 12,85 26,87 70,86 79,86 90,86'
    dst = FRAME + ' 23,36.5 46,33 69,31.2 12,38 2.5,50 25,57 71,48 90,48 79,38 25.5,78 71,66 9,70 8,90 25,96 70,85 80,88 91,84'
    warped(canvas, art(8, 'control-room'), src, dst)


def timber_sheds(canvas, name):
    stores = art(9, 'upper-stores')
    rack = art(9, 'west-shelter')
    shop = art(9, 'parts-library')
    gable = art(8, 'engine-shed')
    truss = '14.5,58.8 32.5,46.2 49.5,60.7'
    # Each tuple is a roof, front elevation and the optional gable/side. The
    # interior is a separately painted face so its rail of tools follows the floor.
    if name == 'parts-library':
        panel(canvas, stores, '89,37 97,12 96,85 88,96', '42.6,42.1 54.6,20 53.6,66 42.6,79.3')
        panel(canvas, gable, truss, '85.9,70.9 94,45.8 97.1,51.5')
        panel(canvas, shop, '7,20 44,33 43,69 7,55', '8.8,23 43,42 43,79 8.8,58')
        panel(canvas, shop, '45,47.7 72.5,61.3 72.1,80.8 44.7,70.5', '45,48 87,69 87,97 45,81')
        panel(canvas, stores, '89,37 97,12 96,85 88,96', '86,70 94,53 93,89 86,98')
        panel(canvas, stores, SIGNAL_ROOF, '18,6 54.8,20 43,42 8.2,23')
        panel(canvas, rack, RACK_ROOF, '52,31 94,46 86.3,71 44.5,50')
        put_crate(canvas, '2.1,43.3 5.4,45.4 5.2,55.3 1.9,53.3', 1)
        for quad, look in [('15,50 19.2,52 19.2,61 15,59', 3), ('21,52.5 25.5,54.8 25.5,64.5 21,62', 2), ('32,60.6 36.4,63 36.4,73.2 32,71', 1), ('50.0,72.0 54.5,74.4 54.5,85.5 50,83', 0), ('57,75.1 61.5,77.6 61.5,87.8 57,85.4', 3), ('73,83.7 78.4,86.2 78.4,96.3 73,93.8', 2)]:
            put_crate(canvas, quad, look)
    if name == 'west-workbench':
        panel(canvas, gable, truss, '4,39 11.8,24.6 20.2,50.7')
        panel(canvas, stores, '89,37 97,12 96,85 88,96', '41.5,19 44,11.1 50.6,36.9 50.6,43')
        panel(canvas, stores, '89,37 97,12 96,85 88,96', '4.8,39 19.8,49.5 19.9,96 5.1,88')
        panel(canvas, shop, '7,21 44,34 43,69 7,56', '19.5,49 50.6,42 50.6,85 19.6,96.4')
        panel(canvas, shop, '45,47.7 72.5,61.3 72.1,80.8 44.7,70.5', '50.5,36.5 94.7,30 94.2,77.5 50.5,86')
        panel(canvas, stores, SIGNAL_ROOF, '11.6,25 42.5,18 50.7,42.5 19.5,50')
        panel(canvas, rack, RACK_ROOF, '43.7,11 85.7,4.8 95.8,30.5 50.6,37.7')
        put_crate(canvas, '5.3,82.1 10.1,83.7 10,93.2 5.3,90.3', 3)
    if name == 'west-shelter':
        panel(canvas, gable, truss, '81.6,55.3 89.6,36.4 95,42.4')
        panel(canvas, rack, '85,32 96,8 95,83 84,96', '47,23 55,15.5 54,55 47,63')
        panel(canvas, shop, '45,47.7 72.5,61.3 72.1,80.8 44.7,70.5', '32.5,22.2 47.4,28.1 47.2,61.4 33,56')
        panel(canvas, rack, RACK_ROOF, '40.3,7.3 54.8,14.5 47.5,28.9 31.6,23.2')
        panel(canvas, stores, '89,37 97,12 96,85 88,96', '81.8,54.6 94.7,42 94.1,77.9 81.7,91')
        panel(canvas, shop, '7,21 44,34 43,69 7,56', '47,36 82.5,54 82.2,91 47.3,73')
        panel(canvas, rack, RACK_ROOF, '56.2,22.5 89.7,36.6 82.5,54.8 46.3,37.6')
        for quad, look in [('19,29 26,31 26,41 19,39', 3), ('5,37 12,39 12,49 5,47', 2), ('12,34 19,36 19,47 12,45', 0), ('11,25 18,27 18,36 11,34', 1), ('17,19 24.5,20.5 24.5,32 17,30', 3), ('27,68 32.2,69.7 32.2,79.5 27,77.3', 1), ('31.5,69.6 38.5,71 38.5,81 31.5,79.5', 0), ('40.1,74.4 47.9,77 47.9,88.4 40.1,86', 2), ('56.4,81.2 65.9,84 65.9,94.4 56.4,91.8', 3)]:
            put_crate(canvas, quad, look)
    if name == 'upper-stores':
        panel(canvas, stores, '89,37 97,12 96,85 88,96', '56.5,38 66,17 65,78 56.5,90')
        panel(canvas, rack, RACK_FRONT, '5.2,27 56.8,38.8 56.8,90.6 5.2,84.8')
        panel(canvas, stores, SIGNAL_ROOF, '14.3,2.6 65.5,12.3 56.7,39.5 3.0,26.2')
        rack_unit(canvas, '61.8,54.2 83.8,56.8 83.8,91.3 61.8,89.3', side=(6.4, -9), top=(5.7, -7), style=7)

# Cabinet panels straightened from the high-resolution, hand-painted pallet of
# shipping supplies. Keep the stamped arrows, latches and timber end grain.
@lru_cache(maxsize=None)
def crate_face(which):
    source = art(2, 'service-furniture')
    # Coordinates in the original furniture sheet, before any world projection.
    faces = [((513, 264), (598, 199), (598, 327), (513, 374)),
             ((435, 26), (512, 68), (509, 177), (435, 124)),
             ((265, 206), (395, 254), (395, 350), (265, 302)),
             ((429, 248), (491, 274), (490, 331), (427, 304))]
    if which == 1:
        # Painted metal lid with stencilled cog emblem.
        faces[1] = ((348, 86), (435, 48), (530, 99), (443, 144))
    if which == 2:
        faces[2] = ((264, 185), (382, 235), (380, 348), (263, 302))
    src = np.asarray(faces[which%4])/np.asarray(source.size)*100
    im = Image.new('RGBA', (256, 224))
    panel(im, source, src, points(FRAME))
    return im


@lru_cache(maxsize=None)
def plank():
    # Weathered sawn board from the side of a shipping crate. No synthetic grain.
    return crate_face(3).crop((40, 78, 221, 125)).resize((360, 57), BICUBIC).convert('RGB')


def board(canvas, box, light=1.0, vertical=False, bolted=True):
    x0, y0, x1, y1 = map(round, box)
    if min(x1-x0, y1-y0)<2:
        return
    im = plank()
    if vertical:
        im = im.transpose(Image.Transpose.ROTATE_90)
    im = ImageEnhance.Brightness(im.resize((x1-x0, y1-y0), BICUBIC)).enhance(light)
    canvas.paste(im, (x0, y0))
    d = ImageDraw.Draw(canvas)
    d.line((x0, y0, x1-1, y0), fill=(182, 135, 87), width=2)
    d.line((x0, y0, x0, y1), fill=(136, 95, 57), width=2)
    d.line((x0+1, y1-2, x1-1, y1-2), fill=(42, 26, 18), width=3)
    if bolted:
        dx, dy = x1-x0, y1-y0
        holes = [(x0+dx//2, y0+7), (x0+dx//2, y1-8)] if vertical else [(x0+8, y0+dy//2), (x1-9, y0+dy//2)]
        for x, y in holes:
            d.ellipse((x-3, y-3, x+3, y+4), fill=(40, 28, 22))
            d.ellipse((x-2, y-3, x+2, y+1), fill=(116, 108, 88))
            d.point((x-1, y-2), fill=(228, 191, 129))


@lru_cache(maxsize=None)
def cabinet_front(style):
    # Two open middle bays display the sorting stock. A full-width donor
    # would import a roof; lift assigned shelf compartments and add the frame.
    canvas = Image.new('RGBA', (448, 292), (42, 30, 23, 255))
    shelf = art(9, 'west-shelter')
    shelf_faces = ['25,35 57,35 57,60 25,60', '62,38 81,38 81,56 62,56',
                   '24,63 56,63 56,81 24,81', '62,61 81,61 81,79 62,79']
    for k, (x0, x1) in enumerate([(3.5, 49.0), (51.3, 96.4)]):
        idx = (style + k)%4
        dst = np.array([[x0, 4], [x1, 4], [x1, 50], [x0, 50]])
        panel(canvas, shelf, shelf_faces[idx], dst)
        panel(canvas, shelf, '24,83 56,83 56,97 24,97' if idx%2 == 0 else '62,82 81,82 81,97 62,97', np.array([[x0, 55], [x1, 55], [x1, 98], [x0, 98]]))
    board(canvas, (0, 0, 448, 11), 1.08)
    board(canvas, (3, 147, 445, 161), .9)
    board(canvas, (0, 279, 448, 292), .70)
    board(canvas, (0, 3, 11, 292), .88, True)
    board(canvas, (216, 2, 228, 292), .96, True)
    board(canvas, (436, 2, 448, 292), .81, True)
    return canvas


@lru_cache(maxsize=None)
def iron_stock(which):
    # Lift the painter's cast-iron sprocket, three-spoke pinion, coil and fluted
    # bearing from their shelf. The dark apertures show the bed boards beneath.
    if which == 2:
        source = art(9, 'west-shelter')
        bounds = (393, 137, 459, 203)
    else:
        source = art(9, 'upper-stores')
        bounds = [(109, 140, 205, 211), (207, 163, 246, 193), (0, 0, 1, 1), (203, 193, 247, 213)][which]
    tile = source.crop(bounds).resize((196, 196), BICUBIC)
    yy, xx = np.mgrid[-1:1:196j, -1:1:196j]
    radius = np.sqrt(xx*xx+yy*yy)
    red = np.asarray(tile, dtype=float)[..., 0]
    if which == 3:
        shape = (xx/1.0)**4+(yy/1.0)**6
        alpha = np.clip((1.04-shape)*12, 0, 1)*np.clip((red-37)/32, 0, 1)
    else:
        alpha = np.clip((1.03-radius)*31, 0, 1)*np.clip((red-39)/31, 0, 1)
    tile.putalpha(Image.fromarray((alpha*255).astype('uint8')))
    return tile


def put_stock(canvas, x, y, size, which, angle):
    stock = iron_stock(which).rotate(angle, Image.Resampling.BICUBIC).resize((size, size), BICUBIC)
    if which == 3:
        stock = stock.resize((size, max(15, size//2)), BICUBIC)
    shadow = Image.new('RGBA', stock.size, (25, 19, 16, 0))
    shadow.putalpha(stock.getchannel('A').filter(ImageFilter.GaussianBlur(2)))
    canvas.alpha_composite(shadow, (x-size//2+4, y-stock.height//2+5))
    canvas.alpha_composite(stock, (x-size//2, y-stock.height//2))


@lru_cache(maxsize=None)
def bin_top(style):
    im = Image.new('RGBA', (448, 170), (49, 35, 26, 255))
    # Separate loose cogs, hubs and spare iron in the two open compartments.
    for i in range(4):
        board(im, (2, i*42+2, 446, i*42+44), .52, bolted=False)
    d = ImageDraw.Draw(im)
    d.rectangle((7, 7, 440, 159), outline=(38, 26, 22), width=9)
    if style % 2:
        stock = [(62, 61, 64, 1, -13), (130, 97, 95, 0, 15), (165, 47, 41, 3, -12),
               (276, 102, 78, 0, 31), (329, 61, 79, 2, -3), (378, 102, 66, 3, 9)]
    else:
        stock = [(54, 61, 55, 3, -18), (117, 92, 102, 0, -6), (168, 60, 46, 1, 6),
               (264, 62, 60, 1, 12), (322, 99, 95, 2, -10), (389, 75, 64, 0, 31)]
    for item in stock:
        put_stock(im, *item)
    for x in [0, 216, 437]:
        board(im, (x, 0, x+11, 170), .96, True)
    board(im, (0, 0, 448, 10), 1.18)
    board(im, (0, 157, 448, 170), 1.05)
    return im


@lru_cache(maxsize=None)
def side_board():
    im = Image.new('RGBA', (150, 292), (49, 36, 25, 255))
    for j in range(6):
        board(im, (2, j*47+4, 149, j*47+51), .66, bolted=False)
    for x in [0, 136]:
        board(im, (x, 0, x+14, 292), .70, True)
    board(im, (0, 150, 150, 161), .78)
    return im


def rack_unit(canvas, quad, side, top, style):
    f = points(quad)
    su = np.array(side)
    tu = np.array(top)
    panel(canvas, side_board(), FRAME, np.array([f[1], f[1]+su, f[2]+su, f[2]]))
    panel(canvas, cabinet_front(style), FRAME, f)
    panel(canvas, bin_top(style), FRAME, np.array([f[0]+tu, f[1]+tu, f[1], f[0]]))


def put_crate(canvas, quad, look):
    f = points(quad)
    w = f[1, 0]-f[0, 0]
    h = f[3, 1]-f[0, 1]
    di = np.array([w*.56, -h*.33])
    panel(canvas, crate_face(3), FRAME, np.array([f[1], f[1]+di, f[2]+di, f[2]]))
    panel(canvas, crate_face(1 if look == 1 else 3), FRAME, np.array([f[0]+di, f[1]+di, f[1], f[0]]))
    panel(canvas, crate_face(look), FRAME, f)


def counter(canvas):
    rack_unit(canvas, '1.7,31.6 40.3,40.9 40.3,84.0 1.7,70.3', (8.8, -18.0), (9.4, -20), 0)
    rack_unit(canvas, '50.8,42.5 84.1,51.7 84.1,94.6 50.8,87.8', (10.3, -16.5), (9.4, -18.4), 3)


def small_crates(canvas, name):
    if name == 'upper-calibration':
        put_crate(canvas, '18,30.4 45.2,36.1 45.2,73 18,67', 2)
        put_crate(canvas, '32.4,18 59.4,21.5 59.4,49 32.4,44', 1)
        put_crate(canvas, '52,24 77,26.7 77,55.5 52,52.1', 3)
        put_crate(canvas, '15,51.8 43.5,55 43.5,87.7 15,84.6', 3)
        put_crate(canvas, '43.4,53.5 69.1,56.9 69.1,91.3 43.4,88.9', 0)
    else:
        put_crate(canvas, '9,33 44.5,22.8 44.5,72.3 9,80.7', 3)
        put_crate(canvas, '47,49 62,48 62,74 47,76', 2)

CENTRE = '40.3,15.7 43,11 48.5,8 48,4 50.1,2.2 54.7,2 56,3.3 56,7.4 59.2,9.8 62.2,13.9 63.1,18.1 63.4,21.5 62,23 61.5,54.6 59,61.1 55.8,62.8 44,62.4 41.2,60.3 41.3,23.6 40.2,22.5'
LEFT = '18.2,34 19.2,29.9 23.1,26.1 26.8,24.3 26.5,21.2 28.1,20 30.5,20 31.4,21.3 31.3,24.5 34.3,27.1 37.3,30.3 38.9,35.2 38.7,38 37.5,39.7 37.3,59.6 35.1,62.1 21.3,62.1 20.1,59.8 20.2,40.3 18.1,38.5'
RIGHT = '69.4,41.7 71.1,36.9 76.7,33.4 77.1,30 79.1,29.3 81.1,29.6 81.7,31 81.5,33.4 85.3,35 87.8,38.7 88.6,42.5 88.1,45 87.3,45.8 87.1,61.9 84.9,63.7 72.6,63.5 71.4,61.7 71.7,46.6 69.7,45.5'


def pumps(canvas, name):
    bank = art(6, 'pressure-bank')
    centre, left, right = (clip(bank, c) for c in [CENTRE, LEFT, RIGHT])
    if name == 'terrace-pumps':
        # Rim of the plinth and the two survey-aligned returns. The darker face
        # is an exposed course of the original painted pressure-bank foundation.
        panel(canvas, bank, '46,70 96,68 96,89 45,91', '29.6,84.4 94.8,52.3 94.4,58.3 29.6,96.4')
        panel(canvas, bank, '4,69 41,70 40,91 4,89', '6,75.5 29.6,84.4 29.6,96.4 6,85')
        panel(canvas, bank, '4,72 94,70 95,77 3,79', '5.5,74.1 72.3,42.6 94.3,51.2 29.7,84.6')
        panel(canvas, right, '68.5,28 89.5,28 89.5,65 68.5,65', '65,11.8 84.3,11.8 84.3,55.1 65,55.1')
        panel(canvas, centre, '40,1.4 64,1.4 64,64 40,64', '36,8 64,8 64,64.8 36,65.8')
        panel(canvas, left, '18,19.5 39.2,19.5 39.2,64 18,64', '13,9.1 44.6,9.1 44.6,73.3 13,73.3')
        rail(canvas, '5.5,47.5 29.8,56.7 29.8,85 5.5,76.3', 3)
        rail(canvas, '29.5,57 74.6,35.7 74.6,62.6 29.5,85', 5)
    else:
        panel(canvas, centre, '40,1.5 64,1.5 64,64 40,64', '31.5,5.2 75.4,5.2 75.4,86.0 31.5,86.0')
        panel(canvas, right, '69,29.4 89.0,29.4 89.0,64.3 69,64.3', '8.5,47.1 34.3,47.1 34.3,88.1 8.5,88.1')
        panel(canvas, bank, '45,73 91,73 91,82 45,82', '7.6,86 90,81.3 89.2,90.5 7.6,97')
        rail(canvas, '8.3,68.1 47,72.3 47,96 8.3,92.9', 2)
        rail(canvas, '47,72.2 89.4,66.4 89.4,90 47,96', 2)


@lru_cache(maxsize=None)
def iron_rail(posts):
    rail = Image.new('RGBA', (400, 136))
    d = ImageDraw.Draw(rail)
    for y in [12, 71]:
        d.line((1, y+3, 399, y+3), fill=(49, 36, 28), width=9)
        d.line((0, y, 400, y), fill=(106, 86, 64), width=7)
        d.line((0, y-2, 400, y-2), fill=(177, 147, 99), width=2)
    for i in range(posts+1):
        x = max(5, min(395, round(i*400/posts)))
        d.line((x+2, 10, x+2, 131), fill=(50, 36, 27), width=10)
        d.line((x, 10, x, 130), fill=(110, 90, 69), width=6)
        d.line((x-2, 10, x-2, 128), fill=(150, 125, 85), width=2)
        for y in [10, 69, 123]:
            d.rounded_rectangle((x-6, y-2, x+6, y+3), radius=2, fill=(163, 133, 94), outline=(64, 46, 34))
        d.ellipse((x-5, 2, x+5, 11), fill=(120, 95, 64), outline=(196, 158, 105))
    return rail


def rail(canvas, dest, posts):
    panel(canvas, iron_rail(posts), FRAME, dest)


def jib(canvas):
    source = art(9, 'upper-jib')
    arm = clip(source, '16.5,36 19,33.5 24.3,33.5 24.2,26 25.3,22.5 28,21 31.7,21.8 63.5,5.8 65.5,1.9 68.9,1.6 71,3.4 71,7.5 68.4,10.3 65.8,10 37,41.8 36,46 16.4,45.8')
    # The jib is fixed to a cast turntable, not the donor's service trolley.
    # The overlapping ellipses give the recessed holding-down bolts a proper lip.
    draw = ImageDraw.Draw(canvas)
    def oval(bounds, colour, outline=None, width=1):
        corners = pixels(canvas.size, points(bounds))
        draw.ellipse([tuple(p) for p in corners], fill=colour, outline=outline, width=width)
    oval('8.8,78.2 55,96', (50, 40, 30), (37, 31, 25), 5)
    oval('8.8,78 55,92', (112, 88, 59), (150, 119, 76), 4)
    oval('14,79 50,89', (76, 63, 44), (43, 35, 27), 4)
    for x, y in [(12, 83.5), (17, 88), (32, 90), (46, 87.3), (51, 83.5)]:
        oval(f'{x-1},{y-.6} {x+1},{y+.6}', (153, 134, 97), (48, 40, 31), 2)
    base = clip(source, '16,43 37.8,43.7 37.8,48.6 34.8,50.8 34.5,55 36.8,56.8 37,60.7 34,62.3 29,63.0 22,63 17.5,61.1 17.8,58.8 18.8,51.3 16,48.7')
    panel(canvas, base, '15.7,43 38,43 38,63.4 15.7,63.4', '12.3,56 48.8,56 48.8,85.1 12.3,85.1')
    # Cable and hook hang from the actual sheave, independent of the boom.
    hook = clip(source, '64.5,8 67.1,8 67.1,20.3 68.3,21.5 68.3,25.3 66.5,30 67.3,30.4 67.3,35.1 65.2,36.6 63.3,35.2 63,32.8 63.8,31 64.3,33.2 65.6,33.6 65.7,30 63.8,25.3 63.9,22 65.2,20.4')
    panel(canvas, hook, '63,8 69,8 69,37.0 63,37.0', '80.3,10.3 87.4,10.3 87.4,62.4 80.3,62.4')
    poly = '16,36 25.7,22.2 30.4,22 65,4 70,3.8 68,9.5 36,44.8 16.5,45.6 16,32 71,0 72,48 14,48'
    target = '11,42 21.6,34 30,34.1 82.2,8 90.0,5.5 86.6,13.8 38,64.3 13,59 9,36 91,3 92,66 7,64'
    warped(canvas, arm, poly, target)
    # The crane's load line and boom stays run across a transparent opening.
    # Continue the stays between their two sheaves; do not import the donor yard.
    stays = ImageDraw.Draw(canvas)
    for offset, colour in [(0, (81, 62, 37)), (-.15, (149, 119, 74))]:
        for p0, p1 in [((24.1, 34.8), (84.5, 8.9)), ((26.4, 35.4), (84.9, 10))]:
            xy = pixels(canvas.size, [(p0[0], p0[1]+offset), (p1[0], p1[1]+offset)])
            stays.line([tuple(p) for p in xy], fill=colour, width=2)


NAMES = ('control-room', 'upper-stores', 'west-workbench', 'upper-jib', 'upper-power',
       'upper-calibration', 'upper-diagnostics', 'terrace-pumps', 'west-shelter',
       'engine-shed', 'parts-library', 'reclaim-counter')


def paint(name):
    survey = art(7, name)
    canvas = Image.new('RGBA', tuple(x*8 for x in survey.size))
    if name == 'engine-shed':
        engine(canvas)
    elif name == 'control-room':
        control(canvas)
    elif name in ['terrace-pumps', 'upper-power']:
        pumps(canvas, name)
    elif name in ['upper-calibration', 'upper-diagnostics']:
        small_crates(canvas, name)
    elif name == 'upper-jib':
        jib(canvas)
    elif name == 'reclaim-counter':
        counter(canvas)
    else:
        timber_sheds(canvas, name)
    # A single subpixel roll-off on cut metal/timber edges resists stair-steps at
    # a moving camera scale. Interior paint and structural seams stay untouched.
    alpha = canvas.getchannel('A')
    canvas.putalpha(alpha.filter(ImageFilter.GaussianBlur(.42)))
    return canvas


if __name__ == '__main__':
    import sys
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or NAMES:
        image = paint(name)
        image.save(OUT/f'{name}.webp', quality=93, method=5, alpha_quality=100)
        print(name, image.size, flush=True)
