"""Rebuild the Reclamation survey from the corrected walking master.

Use the registered v12 walk as a base. Each repaint is in survey coordinates:
fixtures removed from the flat plate can move independently in the game. The
exterior vegetation and the interior removable plant retain their bare variants.
"""
from argparse import ArgumentParser
from functools import lru_cache
import json
from importlib import import_module
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter

from railworks_boundary_ground import boundary_ground_mask, PIER_BACKDROPS, STORE_LEDGE
from railworks_track_detail import paint_tracks

SURVIVAL = Path("public/survival")
BASE = SURVIVAL / "reclamation-depot-v12"
OUT = SURVIVAL / "reclamation-depot-v13"
SCALE = 6
CELL = 256 * SCALE
SIZE = (1536, 1024)
LANCZOS = Image.Resampling.LANCZOS


def bounds_mask(vertices, feather=1.7):
    mask = Image.new("L", SIZE)
    ImageDraw.Draw(mask).polygon(vertices, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(feather))


@lru_cache(maxsize=6)
def scan(index):
    cell = 768
    at = (index%3 * cell, index//3 * cell)
    with Image.open("art-source/railworks/walking-materials.webp") as atlas:
        crop = atlas.crop((*at, at[0]+cell, at[1]+cell))
    rgb = np.asarray(crop, dtype="float32")
    return np.clip(rgb / np.mean(rgb, axis=(0,1)), .19, 2.5)


def sample(index, u, v, pitch):
    coords = [v * 768/pitch, u * 768/pitch]
    return np.stack([map_coordinates(ch,coords,order=1,mode="grid-wrap",prefilter=False)
                     for ch in scan(index).transpose(2,0,1)],axis=-1)


@lru_cache(maxsize=1)
def paving_field():
    # Use the same road survey and pigment classification as the previously
    # approved walking terrain around each repaired cutout. The local fill
    # continues the adjacent course across the part hidden by the old fixture.
    m=import_module("paint-railworks-materials")
    plate=Image.open(SURVIVAL / "reclamation-depot-v11/yard.webp").convert("RGB")
    r,_,b=gaussian_filter(np.asarray(plate,dtype="float32"),(2,2,0)).transpose(2,0,1)
    return m.roads()*m.ramp((b-48)/24)*m.ramp((r-83)/26)


@lru_cache(maxsize=1)
def original_walk():
    stitched=Image.new("RGB",SIZE)
    for row in range(4):
        for col in range(6):
            with Image.open(BASE/f"ground-{col}-{row}.webp") as tile:
                x,y=2*(col>0),2*(row>0)
                core=tile.crop((x,y,x+CELL,y+CELL))
                stitched.paste(core.resize((256,256),LANCZOS),(col*256,row*256))
    return np.asarray(stitched,dtype="float32")


def surroundings(mask,box):
    # Continue the actual light and hue on each side of an erased object.
    # A normalized multiscale filter samples only untouched terrain. This
    # prevents a tall rectangular lamp footprint reappearing as darker turf.
    l,t,r,b=box
    ex=(max(0,l-62),max(0,t-62),min(SIZE[0],r+62),min(SIZE[1],b+62))
    x,y,xx,yy=ex
    area=original_walk()[y:yy,x:xx]
    raw=np.asarray(mask.crop(ex),dtype="float32")/255
    known=1-maximum_filter((raw>.13).astype("float32"),size=5)
    material=paving_field()[y:yy,x:xx,None]
    data=np.concatenate((area,material),axis=2)
    field=np.zeros_like(data)
    for radius in (29,15,7,3):
        confidence=gaussian_filter(known,radius,mode="nearest")
        signal=gaussian_filter(data*known[...,None],(radius,radius,0),mode="nearest")
        estimate=signal/np.maximum(.000001,confidence[...,None])
        amount=np.minimum(1,confidence/.12)[...,None]
        field=estimate if radius==29 else field+(estimate-field)*amount
    return field[t-y:b-y,l-x:r-x]


def enlarge(channels,size):
    return np.stack([np.asarray(Image.fromarray(ch).resize(size,Image.Resampling.BICUBIC))
                     for ch in channels.transpose(2,0,1)],axis=-1)


def pigment(x, y, kind, road_field):
    # Match the course direction used across the existing walking plate.
    course_x=x+.08*y+7*np.sin(y*.014)+3.5*np.sin((x+y)*.017)
    course_y=(y-.10*x)*1.2+5*np.sin(x*.013)+1.8*np.sin(y*.023)
    light=np.sin(x*.089+y*.065)*2.8+np.cos(x*.037-y*.071)*2.4
    patch=np.clip(.5+.34*np.sin(x*.078+y*.032)+.24*np.sin(y*.091-x*.023),0,1)[...,None]
    if kind in ("pavers","apron","yard","landing"):
        terrace = kind in ("yard","landing")
        reflect=sample(1 if terrace else 0,course_x,course_y,38 if terrace else 39)
        # The stores are a hardstanding with repair patches and darker mortar.
        colour={"pavers":(124,106,84),"apron":(128,111,90),
                "landing":(120,103,80),"yard":(106,90,70)}[kind]
        return (np.array(colour)+light[...,None])*(.17+.83*reflect)
    u=.93*x+.35*y+1.8*np.sin(y*.052)
    v=(.93*y-.35*x)*1.27+.95*np.cos(x*.071)
    if kind in ("grit","store"):
        rough=sample(2,u,v,37)*patch+sample(3,x-.27*y,1.24*y+.17*x,46)*(1-patch)
        dirt=(np.array((92,77,53))+light[...,None])*(.15+.85*rough)
        if kind=="store":
            # A compacted storage yard shows through the links. Traffic has
            # exposed a short tongue of worn paving between the gateposts.
            reach=166+(x-1164)*.045+3.1*np.sin(x*.19)
            forward=np.clip((y-reach)/8,0,1)
            width=18+np.maximum(0,y-159)*.37+2*np.sin(y*.18)
            across=np.clip((width-np.abs(x-1164))/4,0,1)
            worn=(forward*across)[...,None]
            setts=(np.array([118,100,80])+light[...,None])*(.15+.85*sample(1,course_x,course_y,38))
            dirt+=(setts-dirt)*worn
        return dirt
    grass=sample(5,u*.99,v*1.08,98)
    verge=sample(4,.88*x-.41*y,.39*x+1.1*y,47)
    rough=patch*grass+(1-patch)*verge
    colour=(np.array([76,71,42])+light[...,None]+patch*np.array([5,2,-1]))
    ground=colour*(.12+.88*rough)
    if kind=="roadside":
        weight=road_field
        # Complete the outermost stones by sampling eligibility in small
        # blocks the size of a sett instead of slicing through their centers.
        snapped=weight[(np.round(np.arange(weight.shape[0])/16)*16).astype(int).clip(0,weight.shape[0]-1)[:,None],
                       (np.round(np.arange(weight.shape[1])/22)*22).astype(int).clip(0,weight.shape[1]-1)[None,:]]
        weight=np.clip((.3*weight+.7*snapped-.28)*2.35,0,1)[...,None]
        sett=sample(0,course_x,course_y,39)
        pavers=(np.array([121,102,80])+light[...,None])*(.16+.84*sett)
        return ground+(pavers-ground)*weight
    return ground


def surface(mask,kind,*,rails=False,lamp=None):
    box=mask.getbbox()
    if not box:
        raise ValueError("empty restoration mask")
    left,top,right,bottom=(v*SCALE for v in box)
    y,x=np.mgrid[top:bottom,left:right].astype('float32')/SCALE
    reference=surroundings(mask,box)
    if lamp is not None:
        # A broad mask is needed to replace blurry old coping stones, but
        # the narrow lamp was the only physical interruption to the road.
        # Reconstruct paving weights across its post from either side of the
        # same row. In particular this keeps the ring road continuous in H2.
        lamp_x,lamp_y,top_y=lamp
        iy,ix=np.mgrid[box[1]:box[3],box[0]:box[2]]
        ix=ix.astype("float32")
        left_x=np.full(ix.shape,lamp_x-9,dtype="float32")
        right_x=np.full(ix.shape,lamp_x+10,dtype="float32")
        weight=np.clip((ix-left_x)/19,0,1)
        road=paving_field()
        original=original_walk()
        yy=iy.astype("float32")
        width=map_coordinates(road,[yy,left_x],order=1)*(1-weight)+map_coordinates(road,[yy,right_x],order=1)*weight
        is_lamp=(ix>left_x)&(ix<right_x)&(yy>=top_y-1)&(yy<=lamp_y+3)
        reference[...,3]=np.where(is_lamp,width,road[iy,ix.astype(int)])
        # The colour of the previous giant pavers is useful only at scales
        # broader than an individual sett. Remove all lamp pixels first.
        for ch in range(3):
            plate=original[...,ch]
            interp=map_coordinates(plate,[yy,left_x],order=1)*(1-weight)+map_coordinates(plate,[yy,right_x],order=1)*weight
            base=np.where(is_lamp,interp,plate[iy,ix.astype(int)])
            reference[...,ch]=gaussian_filter(base,3.2)
    hint=enlarge(reference,(right-left,bottom-top))
    colour=pigment(x,y,kind,hint[...,3])
    # Use the *texture* from the new surface and the broad illumination from
    # the adjacent floor. Match both sides where a lane meets grass. Wider
    # purpose-built courts keep a little of their own limestone colouring.
    broad=Image.fromarray(np.uint8(np.clip(colour,0,255))).resize(
          (box[2]-box[0],box[3]-box[1]),Image.Resampling.BOX)
    broad=broad.filter(ImageFilter.GaussianBlur(2.4))
    broad=np.asarray(broad.resize((right-left,bottom-top),Image.Resampling.BICUBIC),dtype="float32")
    amount=.96 if kind in ("roadside","turf","grit") else .66
    colour=colour+(hint[...,:3]-broad)*amount
    art=Image.fromarray(np.uint8(np.clip(colour,0,255))).convert('RGBA')
    if rails:
        # The short detached western switch in v12 has no corresponding
        # railway in depot-rail-plan. Keep the surveyed maintrack continuous.
        art=paint_tracks(art,(left,top,right,bottom),SCALE,omit=("west_points",))
    art.putalpha(mask.crop(box).resize(art.size,LANCZOS))
    return (left,top,art)


def polygon(points,kind,feather=1.7,*,rails=False):
    return surface(bounds_mask(points,feather),kind,rails=rails)


@lru_cache(maxsize=7)
def painted_rock(index):
    source=Path("art-source/railworks")
    if index==6:
        return Image.open(source/"verge-fieldstones.webp").convert("RGBA")
    with Image.open(source/"quarry-fieldstones.webp") as sheet:
        x,y=(index%3)*492,(index//3)*396
        cell=sheet.crop((x,y,x+492,y+396)).convert("RGBA")
    return cell.crop(cell.getbbox())


def rock(box, specimen, *, flip=False, lift=0):
    x,y,r,b=box
    art=painted_rock(specimen)
    if flip: art=ImageOps.mirror(art)
    rgba=np.asarray(art).copy()
    # Preserve the paint's mineral inclusions, lichen and broken planes.
    # Only the broad exposure changes between the open yard and north shade.
    rgba[...,:3]=np.clip(rgba[...,:3]*[.88,.86,.80]+np.array([3,2,0])+lift,0,255)
    art=Image.fromarray(rgba).resize(((r-x)*SCALE,(b-y)*SCALE),LANCZOS)
    return (x*SCALE,y*SCALE,art)


# Individual faces and clusters preserve the footprint recorded in the original
# yard. Several perimeter stones used to end halfway through the rock at a
# previously removed tree trunk; each now has a complete toe and footing.
OUTCROPS = [
    ((130,39,178,69),3,True),
    ((40,204,89,238),5,False),
    ((535,20,578,51),2,False),
    ((946,387,1000,414),1,True),
    ((970,411,1001,428),6,False),
    ((460,569,496,589),6,True),
    ((510,663,533,678),0,True),
    ((520,677,570,700),2,True),
    ((487,731,553,760),5,True),
    ((857,661,921,695),0,False),
    ((825,698,876,721),1,True),
    ((887,724,913,740),1,False),
    ((886,744,948,769),4,True),
    ((147,830,191,854),3,True),
    ((37,918,109,959),4,False),
    ((392,959,439,985),6,True),
    ((761,962,810,997),0,False),
    ((945,943,1008,977),3,True),
    ((1125,849,1205,895),5,True),
    ((1346,844,1402,875),2,False),
    ((1350,888,1413,921),6,True),
]


def ground_repairs():
    # Replace the old soil pixels that had been flattened with each grate,
    # fence and sorting prop. Both low LODs use these same physical surfaces.
    fence=boundary_ground_mask()
    fence_mask=Image.new("L",SIZE)
    fence_mask.paste(fence.crop((970,60,1370,202)),(970,60))
    yield surface(fence_mask,"store")
    # The little circulation aisle in front of the mesh meets the retaining
    # wall as a narrow paved land. Its separate open metal railing must show
    # the restored paving (and the properly depth-sorted survivor) between
    # every pair of uprights.
    yield polygon([(x,y-18.2) for x,y in STORE_LEDGE]+
                  [(x,y+.8) for x,y in reversed(STORE_LEDGE)],"apron",1.2)
    upper_barrier=Image.new("L",SIZE)
    upper_barrier.paste(fence.crop((550,110,709,148)),(550,110))
    if upper_barrier.getbbox(): yield surface(upper_barrier,"landing")

    pipe_mask=Image.new("L",SIZE)
    pipe_mask.paste(fence.crop((305,804,398,917)),(305,804))
    yield surface(pipe_mask,"turf")
    # The gate towers also carried broad strips of giant painted stones
    # outside their silhouettes. Restore the continuous small sett courses
    # while retaining the actual parapet, rail bars and coping below each cap.
    wall_atlas=Image.open(SURVIVAL/"reclamation-depot-v7/masonry.webp").getchannel("A")
    wall=Image.new("L",SIZE)
    for u,v,x,y,w,h,_ in json.loads(Path("src/railworks-masonry.json").read_text()):
        part=wall_atlas.crop((u,v,u+w,v+h))
        wall.paste(ImageChops.lighter(wall.crop((x,y,x+w,y+h)),part),(x,y))
    ImageDraw.Draw(wall).rectangle((0,0,SIZE[0],793),fill=0)
    towers=[(579,(552,769,604,836)),(731,(704,770,760,836))]
    for (x,rect),contour in zip(towers,PIER_BACKDROPS):
        broad=Image.new("L",SIZE)
        ImageDraw.Draw(broad).rounded_rectangle(rect,radius=4,fill=255)
        approach=ImageChops.subtract(broad.filter(ImageFilter.GaussianBlur(1.8)),wall)
        # The masonry pages use this same precise contour. Older strip masks
        # contained triangles of the old road alongside the stone cap. Only
        # the actual coping and railing survive this removal in either layer.
        exposed=bounds_mask(contour,.7)
        approach=ImageChops.lighter(approach,exposed)
        yield surface(approach,"roadside",lamp=(x,797,775))
    # The exposed lamps had a painted rectangle of fuzzy ground all the way
    # around their stems. Foreground now owns their housings, independent of
    # the road; reconstruct each footing and verges from the original lane.
    for x,y,rx,ry in [
        (139,400,13,357),(115,463,13,418),(321,510,17,457),
        (465,471,16,424),(422,567,15,518),(126,641,17,590),
        (308,766,18,714),(1041,547,16,495),(1057,371,15,323),
        (1412,445,16,396),(1150,752,17,697),
    ]:
        mask=Image.new("L",SIZE)
        ImageDraw.Draw(mask).rounded_rectangle((x-rx,ry,x+rx,y+9),radius=3,fill=255)
        yield surface(mask.filter(ImageFilter.GaussianBlur(1.4)),"roadside",lamp=(x,y,ry))
    # Detached oversized slabs along the engine approach and sorting-shed
    # verge came from the old painted road, crossing the new courses.
    yield polygon([(958,351),(984,354),(1004,361),(1026,367),(1037,375),
                   (1024,384),(996,386),(966,372)],"roadside",2.2)
    yield polygon([(485,724),(505,714),(531,723),(523,742),(498,749),
                   (478,739)],"turf",2)
    yield polygon([(962,411),(977,403),(1000,408),(1014,423),(1007,432),
                   (976,427)],"turf",1.8)

    # A small battered landing follows the culvert arch, then dissolves into
    # the dirt track. Stop below masonry and the iron bars.
    yield polygon([(257,867),(278,869),(289,871),(309,875),(321,881),
                   (331,890),(309,894),(318,902),(306,905),(281,897),
                   (268,887),(249,881)],"apron",2.1)
    # Upper workbench and crane. The formerly separated crates, crane toe,
    # oil drum and lantern are supplied by independent correctly sorted art.
    yield polygon([(296,157),(317,148),(344,139),(378,137),(381,152),
                   (402,174),(378,185),(337,187),(302,184)],"landing",1.3)
    yield polygon([(550,127),(572,124),(601,125),(601,160),(594,173),
                   (561,172),(548,164)],"landing",1.5)
    yield polygon([(622,125),(651,124),(657,142),(708,144),(720,154),
                   (712,180),(700,186),(664,184),(632,177),(621,166)],"landing",1.25)
    # The crane and workbench share a single foundation. Join the pad around
    # both machines, including underneath their removable frames and the
    # lower freight landing. No intervening strips of grass inside that pad.
    yield polygon([(293,165),(324,149),(367,139),(412,145),(453,144),
                   (503,144),(546,137),(560,125),(607,123),(641,125),
                   (702,124),(719,151),(719,165),(710,184),(678,185),
                   (647,183),(614,185),(575,183),(527,187),(486,185),
                   (447,188),(408,184),(371,188),(331,187),(298,182)],
                  "landing",2.0)
    # Join the apron through the floor of the west shelter. The upper line
    # is the rear of the pavilion, the lower line its coping on the low wall.
    yield polygon([(151,329),(195,323),(234,320),(276,333),(302,340),
                   (357,343),(366,343),(363,359),(352,371),(337,382),
                   (306,379),(265,372),(208,361),(172,357),(143,350)],
                  "apron",1.05)
    # Old sacks at the foot of the great west staircase.
    yield polygon([(494,309),(511,297),(537,294),(548,300),(571,302),
                   (574,322),(563,334),(534,337),(519,347),(495,344),(486,335)],
                  "turf",1.85)
    # Shed-side crates were only the hollow fringes of an earlier building
    # cutout. The replacement supply stack is its own depth-sorted sprite.
    yield polygon([(1113,240),(1129,245),(1142,255),(1145,278),(1123,279),
                   (1116,265),(1107,258)],"turf",1.65)
    yield polygon([(1068,338),(1086,336),(1094,358),(1120,369),(1126,386),
                   (1104,396),(1078,388),(1066,375)],"roadside",1.9)
    yield polygon([(1342,379),(1365,373),(1395,377),(1401,397),(1386,418),
                   (1354,416),(1339,405)],"roadside",1.8)
    # Fill the false charcoal stripe present alongside the *true* independent
    # dispatch siding. Under the platform the loading court continues to the
    # track. The thin fringe at the bank remains grassy.
    yield polygon([(963,604),(1005,580),(1072,570),(1129,549),(1203,531),
                   (1293,506),(1339,499),(1364,507),(1350,525),(1291,542),
                   (1191,571),(1103,590),(1022,611),(973,617)],"grit",3.9,rails=True)
    # Remove a duplicate short track section with an unsupported square end.
    yield polygon([(396,573),(424,568),(453,577),(472,595),(482,610),
                   (473,623),(443,614),(415,608),(398,597)],"grit",2.5,rails=True)
    # The old survey preserved a single opaque rectangular strip across this
    # shed front, extending way past the actual inspection well.
    yield polygon([(121,667),(136,658),(153,657),(192,662),(242,676),
                   (283,687),(328,693),(381,700),(446,708),(468,712),
                   (464,724),(419,724),(365,716),(300,708),(251,714),
                   (211,706),(159,694),(133,687)],"turf",1.75)
    # The weathered coping, rear masonry, ochre bolted buffer and rails form
    # a single registered fixed relief. The 10× master retains the exact four
    # corners of the survey while its transparent nicks expose soil beneath.
    with Image.open("art-source/railworks/inspection-trench.webp") as well:
        art=well.convert("RGBA").resize((132*SCALE,55*SCALE),LANCZOS)
    yield 134*SCALE,660*SCALE,art
    # Complete the gate road across the thin excavation which formerly read
    # as a rectangular notch in the pavers outside the main entrance.
    yield polygon([(615,892),(637,888),(665,895),(674,918),(666,945),
                   (637,958),(616,949),(601,936),(611,913)],"pavers",3.5)
    # Original stones are first removed to avoid seeing a blurry double at
    # their outlines. Use silhouettes, not rectangular patches of soil.
    for i,(box,stone,flip) in enumerate(OUTCROPS):
        x,y,r,b=box
        mask=Image.new("L",SIZE)
        ImageDraw.Draw(mask).ellipse((x-5,y-3,r+5,b+4),fill=255)
        # Keep the original raised parapet in front of the distant north rock.
        if i==2:
            ImageDraw.Draw(mask).polygon([(520,45),(551,43),(551,55),(595,55),
                                         (595,80),(520,80)],fill=0)
        yield surface(mask.filter(ImageFilter.GaussianBlur(1.5)),"turf")
    # Place a small, horizontally flattened cast shadow on the side opposite
    # the upper-left light. It also beds the contact edge into the soil.
    for box,_,_ in OUTCROPS:
        x,y,r,b=box
        w,h=(r-x)*SCALE,(b-y)*SCALE
        shadow=Image.new("L",(w+8*SCALE,h+8*SCALE))
        d=ImageDraw.Draw(shadow)
        d.ellipse((w*.09,h*.59,w*1.01,h*.99+SCALE),fill=99)
        shade=Image.new("RGBA",shadow.size,(34,29,21))
        shade.putalpha(shadow.filter(ImageFilter.GaussianBlur(SCALE*.82)))
        yield x*SCALE,y*SCALE,shade
    for i,(box,name,flip) in enumerate(OUTCROPS):
        px,py,art=rock(box,name,flip=flip,lift=-2 if i in (0,1) else 0)
        if i==2:
            mask=art.getchannel("A")
            draw=ImageDraw.Draw(mask)
            draw.polygon([((x*SCALE-px),(y*SCALE-py)) for x,y in
                          [(520,45),(551,43),(551,55),(595,55),(595,80),(520,80)]],fill=0)
            art.putalpha(mask)
        yield px,py,art


def write_terrain(only=None):
    patches=list(ground_repairs())
    OUT.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=OUT) as tmp:
        staging=Path(tmp)
        for f in sorted([*BASE.glob("ground-?-?.webp"),*BASE.glob("bare-?-?.webp")]):
            if only and f.stem not in only:
                continue
            _,c,r=f.stem.split("-")
            col,row=int(c),int(r)
            left=col*CELL-2*(col>0)
            top=row*CELL-2*(row>0)
            with Image.open(f) as source:
                relevant=[(x-left,y-top,im) for x,y,im in patches if
                          x<left+source.width and y<top+source.height and
                          x+im.width>left and y+im.height>top]
                if relevant:
                    picture=source.convert("RGBA")
                    for x,y,im in relevant: picture.alpha_composite(im,(x,y))
                    picture.save(staging/f.name,quality=92,method=4)
                else:
                    # Unchanged cores remain byte-identical to v12.
                    (staging/f.name).write_bytes(f.read_bytes())
        for f in staging.glob("*.webp"):
            f.replace(OUT/f.name)


if __name__ == "__main__":
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("--only",nargs="+",help="restrict production to named tile stems")
    args=parser.parse_args()
    write_terrain(args.only)
