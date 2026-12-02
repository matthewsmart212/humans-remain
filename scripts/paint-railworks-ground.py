"""Repaint six-by-four streaming tiles from the yard's own unoccupied ground.

The registered v8 survey supplies the shape of the worn flags, earth and moss.
The v9 surface supplies fine-scale relief, surveyed ballast and the edge blend.
Only bare ground enters the material bank. Gates, buildings, foliage and tracks
continue to be independent game objects. Run from the repository root.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

ROOT = Path("public/survival")
ARCHIVE = ROOT / "reclamation-depot-v8"
BASE = ROOT / "reclamation-depot-v9"
OUTPUT = ROOT / "reclamation-depot-v10"
SIZE = (1536, 1024)
SCALE = 6
CELL = 256


def survey():
    script = """
    import {DEPOT_RAIL} from './src/depot-rail-plan';
    import {yardPoint,yardUnit} from './src/depot-space';
    const origin=yardPoint(0,0);
    console.log(JSON.stringify(DEPOT_RAIL.map(line=>
      line.map(p=>[(p.x-origin.x)/yardUnit,(p.y-origin.y)/yardUnit]))));
    """
    bundle = subprocess.check_output(
        ["node_modules/.bin/esbuild", "--loader=ts", "--bundle", "--platform=node"],
        input=script.encode(),
    )
    return json.loads(subprocess.check_output(["node"], input=bundle))


def archived_ground():
    result = Image.new("RGB", (SIZE[0] * 4, SIZE[1] * 4))
    for row in range(4):
        for col in range(6):
            left, top = int(col > 0) * 2, int(row > 0) * 2
            with Image.open(ARCHIVE / f"ground-{col}-{row}.webp") as tile:
                result.paste(tile.crop((left, top, left+1024, top+1024)), (1024*col, 1024*row))
    return result


painting = archived_ground()


def swatch(box):
    return np.asarray(painting.crop(tuple(n * 4 for n in box)))


# Two sets of stones from the broad gate approach, loose earth behind the shed,
# and a mossy shoulder south of the tracks. These samples have no prop shadows.
stones = [swatch((625,639,690,687)), swatch((683,749,725,779))]
earth = [swatch((1091,452,1170,533)), swatch((1129,324,1215,377))]
moss = swatch((947,674,1008,722))

# Worn road centrelines traced in survey coordinates. The outer patrol lane
# rounds the yard; the cross lane widens at the freight siding and hall door.
lanes = [
    (84, [(571,1040),(635,963),(653,887),(657,810),(674,741),(662,687),(663,625),(671,579),(690,542)]),
    (28, [(40,535),(57,450),(78,395),(111,359),(162,336),(249,318),(343,294),(446,285)]),
    (27, [(40,532),(55,583),(67,635),(105,694),(188,729),(301,753),(438,777),(557,801),(657,809),
          (805,803),(936,789),(1051,762),(1157,724),(1218,676),(1283,616),(1370,571),(1414,524)]),
    (30, [(177,537),(235,508),(323,473),(386,443),(443,397),(500,375),(556,349),(611,327),(693,314),
          (776,307),(870,320),(959,345),(1002,366),(1035,397),(1066,414)]),
    (36, [(373,448),(426,477),(493,520),(568,553),(646,574),(721,579),(807,556),(882,519),
          (954,492),(1031,444),(1119,418),(1195,406),(1308,411),(1387,427),(1436,455)]),
    (26, [(60,542),(177,569),(296,597),(418,620),(539,637),(663,649),(784,648),(905,627),
          (1022,614),(1161,601),(1264,581),(1380,550)]),
    (22, [(200,191),(293,187),(417,187),(530,186),(624,187),(727,192),(776,179),(818,163),
          (930,157),(1044,143),(1149,146),(1304,153)]),
    (16, [(137,281),(249,263),(393,263),(454,239),(567,235),(700,241),(817,241),(961,243),(1021,245)]),
    (18, [(285,873),(333,893),(398,914),(491,932),(576,943),(645,941),(719,932),(788,925)]),
]


def edge_distance(lines):
    image = Image.new("L", SIZE)
    brush = ImageDraw.Draw(image)
    for width, points in lines:
        brush.line([tuple(p) for p in points], fill=255, width=width, joint="curve")
        radius = width/2
        for x, y in (points[0], points[-1]):
            brush.ellipse((x-radius, y-radius, x+radius, y+radius), fill=255)
    inside = np.asarray(image) > 0
    return (distance_transform_edt(inside) - distance_transform_edt(~inside)).astype("f")


# Hand-traced clear regions in the registered painting. A negative mask removes
# lamp bases, leftover sleepers, crate corners and the former workshop footprint.
# A relocated or deleted object must never leave its silhouette on the ground.
def ramp(value):
    t = np.clip(value, 0, 1)
    return t*t*(3-2*t)

def open_ground():
    mask = Image.new("L", SIZE)
    pen = ImageDraw.Draw(mask)
    for region in [
        [(356,144),(444,112),(548,112),(567,154),(554,183),(375,187)],
        [(280,185),(398,182),(544,165),(614,182),(701,180),(703,204),(511,202),(432,198),(284,193)],
        [(822,75),(948,83),(963,140),(989,151),(972,158),(820,151)],
        [(1097,97),(1210,93),(1256,115),(1254,146),(1100,142)],
        [(1061,256),(1330,224),(1344,251),(1391,281),(1410,319),(1426,339),
         (1422,387),(1400,393),(1321,391),(1302,404),(1166,397),(1086,379),(1049,322)],
        [(37,508),(53,437),(73,382),(115,345),(185,319),(245,304),(345,316),
         (346,364),(378,377),(439,372),(484,356),(568,351),(587,312),(938,317),
         (959,337),(1019,351),(1053,369),(1096,388),(1178,399),(1290,396),
         (1412,398),(1432,427),(1423,520),(1392,572),(1351,610),(1256,647),
         (1245,693),(1200,720),(1140,744),(1018,782),(881,802),(761,809),
         (690,793),(602,797),(508,800),(390,778),(260,753),(166,714),
         (116,685),(86,640),(53,589)],
        [(607,795),(705,794),(712,914),(760,927),(791,924),(782,945),(701,955),
         (657,1023),(548,1023),(587,956),(536,947),(504,933),(568,931),(603,910)],
        [(267,875),(307,890),(398,910),(485,924),(549,944),(518,954),(407,937),(323,910)],
    ]:
        pen.polygon(region, fill=255)
    for bounds in [
        (552,763,607,817),(706,763,758,818),(601,802,716,951),
        (48,497,111,543),(1396,310,1435,349),(520,373,545,405),
        (632,360,667,388),(665,337,713,371),(707,318,736,347),(864,356,914,399),
        (1016,689,1052,709),(1009,709,1110,751),(263,613,324,634),(167,584,200,605),
        (436,153,514,182),(1190,389,1334,411),(937,386,1015,435),
        (327,811,398,912),(1180,427,1304,449),
        (296,148,379,186),(423,180,450,207),(498,178,528,204),(549,124,605,175),
        (562,177,597,207),(652,149,718,189),(660,182,690,207),(625,122,662,180),
        (114,357,151,412),(99,416,128,470),(209,324,235,355),(144,323,195,355),
        (137,429,311,547),(306,458,341,520),(448,419,482,483),(407,515,435,577),
        (100,588,144,650),(287,714,324,779),(1107,238,1148,284),(1096,244,1112,266),
        (1039,321,1097,381),(1078,371,1117,395),(1337,377,1403,420),(1397,396,1431,451),
        (1305,452,1354,524),(1021,492,1081,561),(1133,693,1168,766),(1284,593,1340,687),
        (843,420,858,479),(358,641,383,671),(493,651,581,704),(482,719,563,766),
        (738,655,944,731),(872,722,951,772),(941,381,1018,430),(634,906,658,953),
        (317,859,414,908),(121,651,466,724),(975,553,1116,613),
    ]:
        pen.rectangle(bounds, fill=0)
    for remnants in [
        [(147,359),(174,350),(332,383),(388,352),(408,366),(361,408),(338,421),(170,386)],
        [(438,490),(500,499),(584,536),(640,548),(723,550),(817,503),(842,467),
         (899,476),(910,498),(815,539),(732,580),(620,578),(553,556),(461,525)],
        [(181,396),(212,397),(203,431),(168,427)],
        [(315,548),(414,547),(420,566),(362,571),(313,566)],
    ]:
        pen.polygon(remnants, fill=0)
    for line in survey_rails:
        pen.line([tuple(p) for p in line], fill=0, width=46, joint="curve")
    # A siding in the original survey turned more sharply than its playable
    # replacement. Clear both footprints around the switches.
    pen.line([(65,531),(267,575),(441,607),(575,627),(826,628),(1041,608),
              (1180,574),(1335,547)], fill=0, width=38, joint="curve")
    return ramp(distance_transform_edt(np.asarray(mask) > 0).astype("f") / 8)

survey_rails = survey()
keep = open_ground()

# Exposed corners of the workshop hardstands and the stone terrace aprons.
paved_areas = Image.new("L", SIZE)
pen = ImageDraw.Draw(paved_areas)
for polygon in [
    [(285,177),(409,150),(568,148),(599,164),(551,196),(389,202),(282,193)],
    [(598,166),(709,145),(814,146),(903,151),(1021,143),(1030,178),(772,199),(635,194)],
    [(1055,133),(1178,118),(1286,133),(1260,167),(1095,174)],
    [(478,477),(534,410),(722,382),(827,410),(889,479),(802,531),(723,564),(611,567),(510,531)],
    [(1060,384),(1171,348),(1360,319),(1394,378),(1321,408),(1162,416)],
    [(1019,559),(1299,473),(1373,478),(1350,531),(1097,593)],
    [(114,483),(237,458),(295,509),(275,548),(141,536)],
]:
    pen.polygon(polygon, fill=255)
aprons = gaussian_filter(np.asarray(paved_areas).astype("f") / 255, 4)
road = edge_distance(lanes)
ballast = edge_distance([(22, points) for points in survey_rails])
rng = np.random.default_rng(907)
def noise(length):
    width, height = SIZE
    data = rng.uniform(-1, 1, (height//length + 2, width//length + 2)).astype("f")
    return np.asarray(Image.fromarray(data).resize(SIZE, Image.Resampling.BICUBIC))

# Independent noise fields keep paths broken up at both wheel-rut and stone scale.
weather = noise(64) + .45*noise(24)
wear = noise(18) + .56*noise(7) + .29*noise(3)
warp = noise(34)
def blend(a, b, mask):
    return a + (b-a)*mask[..., None]

def material(bank, u, v):
    h, w = bank.shape[:2]
    def reflect(index, size):
        index = np.abs(index) % (2*(size-1))
        return np.minimum(index, 2*(size-1)-index)
    # Fine source texture comes from the registered six-texel-per-unit tile
    # below; these four-texel swatches carry the larger painted forms.
    return bank[reflect(np.rint(v*4).astype("i"), h), reflect(np.rint(u*4).astype("i"), w)].astype("f")

def paint(col, row):
    left = col*CELL*SCALE - 2*(col > 0)
    top = row*CELL*SCALE - 2*(row > 0)
    original = Image.open(BASE / f"ground-{col}-{row}.webp").convert("RGBA")
    w, h = original.size
    y, x = np.mgrid[top:top+h,left:left+w].astype("f") / SCALE
    coords = np.stack((y, x))

    def field(image):
        return map_coordinates(image, coords, order=1, mode="nearest", prefilter=False)
    large, small, curve = field(weather), field(wear), field(warp)
    u = x + 5.5*curve + .15*y
    v = y + 2.1*large - .04*x
    soil = blend(material(earth[0], u, v), material(earth[1], x-.17*y, y+.08*x), ramp(.5+large))
    green = ramp(.42 + .6*large + .22*small)
    soil = blend(soil, material(moss, x+.11*y, v), green*.92)
    flags = blend(material(stones[0], u, v), material(stones[1], x-.09*y, y+.11*x), ramp(.1+1.65*curve))
    # Cobbles disappear into soil at the margins and in the occasional hollow.
    road_edge = field(road) + 4.8*small + 3.5*large
    laid = ramp((road_edge+5)/11) * (1-.68*ramp((small+.58*large-.52)*2))
    surface = blend(soil, flags*.95, field(aprons) * ramp(.91+.48*small))
    surface = blend(surface, flags, laid)
    surface *= (1 + .115*large + .034*small)[..., None]

    # Retain the sharp mineral grain without reproducing the old path layout.
    rgb = np.asarray(original)[...,:3].astype("f")
    luma = rgb.mean(axis=2)
    grain = luma - gaussian_filter(luma, 3)
    # Registered archive pixels reconnect the intact runs of worn paving and
    # irregular moss. The feathered fallback extends underneath movable art.
    old = np.asarray(painting.transform((w,h), Image.Transform.AFFINE,
        (4/SCALE,0,left*4/SCALE,0,4/SCALE,top*4/SCALE),
        Image.Resampling.BICUBIC)).astype("f")
    surface = blend(surface, old, field(keep))
    surface += grain[..., None]*.5
    surface = blend(surface, rgb, ramp((field(ballast)+3.3*small+2)/5))
    output = np.asarray(original).copy()
    output[...,:3] = surface.clip(0,255).astype("uint8")
    return Image.fromarray(output)


def save_inspection_pit():
    # Extract the recessed rail bed in front of the west sheds from the
    # four-texel survey. The outline follows its buffer and stone coping.
    pit = painting.crop((500, 2644, 1060, 2884)).convert("RGBA")
    mask = Image.new("L", pit.size)
    ImageDraw.Draw(mask).polygon([
        (49,90),(52,83),(69,63),(68,58),(108,25),(116,17),(130,18),
        (133,9),(151,7),(184,12),(212,18),(264,28),(309,42),(355,51),
        (386,59),(433,72),(470,84),(496,94),(534,104),(548,113),(536,127),
        (510,147),(491,163),(460,182),(428,202),(416,203),(382,195),
        (342,186),(302,176),(265,166),(225,155),(187,147),(151,136),
        (118,128),(115,120),(122,108),(105,107),(55,97),
    ], fill=255)
    pit.putalpha(mask)
    pit.save(OUTPUT / "inspection-pit.webp", quality=92, method=6)


def survey_track():
    # Railheads in the full painting are only seven pixels wide. Preserve the
    # glint of worn steel when a whole rail is narrower than a screen pixel.
    track = np.array(Image.open(ROOT / "reclamation-depot-v1/track.webp").convert("RGBA"))
    for left, right in [(50, 61), (163, 174)]:
        head = track[:, left:right, :3].astype("f")
        grain = head.mean(axis=2, keepdims=True)
        steel = np.array([220, 191, 154]) + (grain - 128) * .22
        track[:, left:right, :3] = np.clip(steel, 0, 255)
    Image.fromarray(track).resize((28, 50), Image.Resampling.LANCZOS).save(
        OUTPUT / "track-overview.webp", lossless=True)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    save_inspection_pit()
    survey_track()
    overview = Image.new("RGBA", SIZE)
    side = CELL*SCALE
    for row in range(4):
        for col in range(6):
            tile = paint(col, row)
            tile.save(OUTPUT / f"ground-{col}-{row}.webp", quality=86, method=4)
            x, y = 2*(col > 0), 2*(row > 0)
            core = tile.crop((x, y, x+side, y+side))
            overview.paste(core.resize((CELL,CELL), Image.Resampling.LANCZOS), (CELL*col,CELL*row))
    overview.save(OUTPUT / "yard.webp", quality=90, method=5)

if __name__ == "__main__":
    main()
