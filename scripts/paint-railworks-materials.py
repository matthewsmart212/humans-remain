"""Render the v12 walking surfaces onto the registered v11 ground.

Source atlas cells in row-major order are Poly Haven CC0 surface scans:
cobblestone_floor_08, cobblestone_floor_04, brown_mud_rocks_01, brown_mud_dry
and grass_path_2 by Rob Tuytel, and leafy_grass by Charlotte Baglioni. The gate
crossing uses weathered_brown_planks, photographed by Dimitrios Savva and
processed by Rico Cilliers.
Asset pages and authors are available at https://polyhaven.com/a/<asset_id>
and the license at https://polyhaven.com/license. The walking build uses
the checked-in scans. The optional --bake-scans step combines albedo, normal,
occlusion and cobble displacement maps from the local source directory.
"""
import argparse
import json
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from scipy.interpolate import CubicSpline
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, maximum_filter
from scipy.spatial import cKDTree
from railworks_track_detail import paint_tracks, protection as track_protection
from railworks_verge_detail import verge_clear_mask, verge_stamps

ROOT = Path("public/survival")
OLD = ROOT / "reclamation-depot-v11"
OUT = ROOT / "reclamation-depot-v12"
SOURCE = Path("art-source/railworks/walking-materials.webp")
ATLAS_WIDTH = 768
MATERIALS = ("cobblestone_floor_08", "cobblestone_floor_04", "brown_mud_rocks_01",
             "brown_mud_dry", "grass_path_2", "leafy_grass")
SCALE, CELL, GUTTER = 6, 256, 2
SIZE = (1536, 1024)
# The same source-space road survey used by the playable yard, also including
# the bypass lanes and the second terrace. Widths indicate likely man-made
# surfaces. The original painting defines the actual broken edges.
ROADS = [
    (95, [(571,1040),(635,963),(653,887),(657,810),(674,741),(662,687),(663,625),(671,579),(690,542)]),
    (32, [(40,535),(57,450),(78,395),(111,359),(162,336),(249,318),(343,294),(446,285)]),
    (38, [(40,532),(55,583),(67,635),(105,694),(188,729),(301,753),(438,777),(557,801),(657,809),
          (805,803),(936,789),(1051,762),(1157,724),(1218,676),(1283,616),(1370,571),(1414,524)]),
    (40, [(177,537),(235,508),(323,473),(386,443),(443,397),(500,375),(556,349),(611,327),(693,314),
          (776,307),(870,320),(959,345),(1002,366),(1035,397),(1066,414)]),
    (48, [(373,448),(426,477),(493,520),(568,553),(646,574),(721,579),(807,556),(882,519),
          (954,492),(1031,444),(1119,418),(1195,406),(1308,411),(1387,427),(1436,455)]),
    (30, [(60,542),(177,569),(296,597),(418,620),(539,637),(663,649),(784,648),(905,627),
          (1022,614),(1161,601),(1264,581),(1380,550)]),
    (48, [(200,191),(293,187),(417,187),(530,186),(624,187),(727,192),(776,179),(818,163),
          (930,157),(1044,143),(1149,146),(1304,153)]),
    (25, [(137,281),(249,263),(393,263),(454,239),(567,235),(700,241),(817,241),(961,243),(1021,245)]),
    (22, [(285,873),(333,893),(398,914),(491,932),(576,943),(645,941),(719,932),(788,925)]),
]


def lit_scan(directory,name):
    base = np.asarray(Image.open(directory / f"{name}-colour.jpg").convert("RGB")).astype("f")
    normal = np.asarray(Image.open(directory / f"{name}-normal.jpg").convert("RGB")).astype("f")/127.5-1
    azimuth = np.clip(normal @ np.array([-.45,.53,.72],"f"), -.5, 1.)
    occlusion = np.asarray(Image.open(directory / f"{name}-occlusion.jpg").convert("L")).astype("f")/255
    shade = (.62+.53*azimuth)*(.62+.38*occlusion)
    return Image.fromarray(np.uint8(np.clip(base*shade[...,None],0,255)))


def bake_materials(directory):
    atlas = Image.new("RGB", (3*ATLAS_WIDTH, 3*ATLAS_WIDTH))
    for index, name in enumerate(MATERIALS):
        surface=lit_scan(directory,name)
        atlas.paste(surface.resize((ATLAS_WIDTH,ATLAS_WIDTH),Image.Resampling.LANCZOS),
                    ((index%3)*ATLAS_WIDTH,(index//3)*ATLAS_WIDTH))
        if index<2:
            height=Image.open(directory/f"{name}-height.jpg").convert("L")
            atlas.paste(height.resize((ATLAS_WIDTH,ATLAS_WIDTH),Image.Resampling.LANCZOS),
                        (index*ATLAS_WIDTH,2*ATLAS_WIDTH))
    SOURCE.parent.mkdir(parents=True,exist_ok=True)
    atlas.save(SOURCE,quality=95,method=6)
    wood=lit_scan(directory,"weathered_brown_planks").resize((768,768),Image.Resampling.LANCZOS)
    wood.save(SOURCE.with_name("crossing-timber.webp"),quality=94,method=5)


def ramp(values):
    t = np.clip(values, 0, 1)
    return t*t*(3-2*t)


def surface_mask():
    mask = Image.new("L", SIZE, 255)
    masonry = Image.open(ROOT / "reclamation-depot-v7/masonry.webp").getchannel("A")
    for u,v,x,y,w,h,_ in json.loads(Path("src/railworks-masonry.json").read_text()):
        crop = masonry.crop((u,v,u+w,v+h))
        mask.paste(0,(x,y,x+w,y+h),crop)
    draw = ImageDraw.Draw(mask)
    # Stairs, lamps, machinery, the inspection pit and store fencing are
    # fixed relief above the floor in the survey. Keep their silhouettes.
    shapes = [
        [(355,364),(359,315),(372,308),(374,285),(390,269),(401,223),(423,205),(511,206),
         (498,257),(479,279),(468,350),(461,364)],
        [(709,203),(713,158),(730,145),(735,126),(752,124),(752,150),(811,151),(822,162),(811,207)],
        [(964,335),(971,313),(1009,276),(1024,275),(1038,296),(1013,338)],
        [(1001,151),(994,118),(1066,89),(1110,90),(1093,110),(1020,135),(1020,156),(1137,159),
         (1137,142),(1191,143),(1198,165),(1308,153),(1308,110),(1223,99),(1221,91),
         (1327,103),(1329,162),(1284,177),(1188,187),(1134,185)],
        [(137,514),(152,440),(169,433),(312,456),(315,535),(261,551)],
        [(123,669),(140,658),(275,682),(465,711),(461,724),(249,705),(136,684)],
        [(146,359),(177,348),(333,383),(388,353),(408,365),(362,409),(339,417),(171,386)],
    ]
    for points in shapes: draw.polygon(points,fill=0)
    for box in [
        (301,146,375,186),(426,182,448,205),(500,182,523,205),(552,127,600,170),
        (567,180,591,206),(646,148,716,187),(662,184,688,209),(625,124,657,177),
        (127,358,150,409),(103,419,128,466),(206,325,233,355),(147,326,193,353),
        (312,460,336,515),(455,425,480,478),(408,519,434,573),(113,591,140,648),
        (292,715,322,777),(1110,238,1145,281),(1043,325,1094,381),(1079,373,1113,396),
        (1339,379,1399,417),(1400,397,1426,447),(1311,460,1344,517),(1025,496,1079,557),
        (1135,698,1165,761),(1292,592,1341,690),(840,419,860,477),(358,643,380,669),
        (556,772,601,834),(708,773,756,830),(265,811,386,901),(1384,581,1441,680),
    ]:
        draw.rectangle(box,fill=0)
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(1.1))).astype("f")/255


def mobile_footprints():
    # The old survey had a second set of chassis, hanging hooks and deck
    # fragments at these sites. Reconstruct their complete footprints from
    # the independent, object-free v10 survey before painting the track.
    mask=Image.new("L",SIZE)
    freight={"wreck-crane","salvage-shear","dispatch-platform","dispatch-engine","parts-library","reclaim-counter"}
    hall={"hall","hall-stores","hall-boilers","hall-stack"}
    for p in json.loads(Path("src/railworks-paintings.json").read_text()):
        name=p["id"]
        x,y,w,h=p["rect"]
        if name in freight or name.startswith("incoming-"):
            ImageDraw.Draw(mask).rectangle((x-3,y-3,x+w+3,y+h+5),fill=255)
        elif name in hall:
            src=Image.open(ROOT/f"reclamation-depot-v7/{name}.webp").getchannel("A")
            # Include the roof overhang and the front sills on the ground.
            crop=Image.new("L",(w+12,h+16))
            crop.paste(src,(6,5))
            crop=crop.point(lambda a: 255 if a>9 else 0).filter(ImageFilter.MaxFilter(11))
            mask.paste(255,(x-6,y-5,x+w+6,y+h+11),crop)
    # Old entry steps extended well beyond the archived roof alpha. Include
    # the shop's crate plinth, boiler footings and their discarded cast shadows.
    pen=ImageDraw.Draw(mask)
    pen.polygon([(442,484),(517,487),(568,502),(627,535),(735,535),(806,498),
                 (850,458),(910,466),(928,512),(841,556),(747,577),(624,577),
                 (549,562),(472,531)],fill=255)
    # The small maintenance pit is fixed even when the sorting shed moves.
    pen.polygon([(123,674),(142,661),(272,681),(252,708),(135,686)], fill=0)
    mask=mask.filter(ImageFilter.GaussianBlur(3))
    # Protect genuine masonry and the freestanding freight lanterns. Crossing
    # timbers outside these moving-object footprints are handled by the rail pass.
    wall=Image.open(ROOT/"reclamation-depot-v7/masonry.webp").getchannel("A")
    for u,v,x,y,w,h,_ in json.loads(Path("src/railworks-masonry.json").read_text()):
        mask.paste(0,(x,y,x+w,y+h),wall.crop((u,v,u+w,v+h)))
    return mask


def roads():
    points, widths = [], []
    for width, vertices in ROADS:
        v=np.array(vertices)
        knots=np.r_[0,np.cumsum(np.linalg.norm(np.diff(v,axis=0),axis=1))]
        curve=CubicSpline(knots,v)
        sample=np.arange(0,knots[-1],1.)
        knots_xy=curve(sample)
        points.extend(knots_xy)
        widths.extend([width]*len(sample))
    points=np.array(points,'f')
    yy,xx=np.indices(SIZE[::-1],dtype='f')
    dist,index=cKDTree(points).query(np.stack((xx,yy),axis=-1),workers=2)
    corridor=ramp((np.array(widths,'f')[index]*.65+13-dist)/17)
    return corridor


class Material:
    def __init__(self,atlas,index,pitch):
        side=ATLAS_WIDTH
        x,y=(index%3)*side,(index//3)*side
        raw=atlas.crop((x,y,x+side,y+side))
        # Integrate texels at destination density, especially fine grass blades.
        n=int(pitch*SCALE*1.23)
        pix=np.asarray(raw.resize((n,n),Image.Resampling.LANCZOS)).astype("f")
        mean=np.mean(pix,axis=(0,1))
        # Relative channel reflectance keeps the survey's lighting and palette.
        self.field=np.clip(pix/mean,.18,2.5)
        self.rate=n/pitch
        self.centre_offset=None
        if index<2:
            # Displacement peaks lie on the individual stone faces. A worn
            # path edge can expose whole setts instead of cutting a sharp
            # texture rectangle across their middles.
            heights=atlas.crop((index*side,2*side,(index+1)*side,3*side)).convert("L")
            heights=np.asarray(heights.resize((n,n),Image.Resampling.LANCZOS)).astype("f")
            heights=gaussian_filter(np.tile(heights,(3,3)),2.)
            peaks=(heights==maximum_filter(heights,size=15))
            nearest=distance_transform_edt(~peaks,return_distances=False,return_indices=True)
            yy,xx=np.indices(heights.shape)
            self.centre_offset=(np.stack((nearest[1]-xx,nearest[0]-yy))[:,n:2*n,n:2*n]/self.rate).astype("f")
            self.height=heights[n:2*n,n:2*n]/255

    def edge_coverage(self,u,v,x,y,roadfield):
        coords=np.stack((v*self.rate,u*self.rate))
        du,dv=[map_coordinates(axis,coords,order=0,mode="grid-wrap",prefilter=False) for axis in self.centre_offset]
        relief=map_coordinates(self.height,coords,order=1,mode="grid-wrap",prefilter=False)
        centre=field(roadfield,x+du,y+dv/1.2)
        return ramp((centre-.34)*2.8+.3*(relief-.53))

    def at(self,u,v):
        coords=np.stack((v*self.rate,u*self.rate))
        return np.stack([map_coordinates(self.field[:,:,c],coords,order=1,mode='grid-wrap',prefilter=False)
                         for c in range(3)],axis=-1)


def rock_mask(source):
    stones = Image.new("L", SIZE)
    brush = ImageDraw.Draw(stones)
    for box in [
        (484,711,569,767),(496,656,579,704),(750,644,956,737),(867,712,965,779),
        (939,373,1024,434),(125,32,183,77),(22,203,92,244),(135,812,219,870),
        (25,915,118,974),(368,950,452,1005),(747,954,825,1009),(925,925,1022,989),
        (1118,828,1217,902),(1326,833,1413,893),(1319,872,1421,934),
        (529,8,590,55),(454,561,506,593),
    ]:
        brush.ellipse(box,fill=255)
    red,green,blue=source.transpose(2,0,1)
    exposed=ramp((blue/np.maximum(1,red)-.55)/.15)*ramp((blue-29)/22)
    expose=exposed*np.asarray(stones)/255
    return gaussian_filter(maximum_filter(expose,size=5),1.1)


def blade_stamps():
    # Short grass tufts with a dark foot, folded blades and dry tips. Paint
    # them above the soil scan so blades remain distinct at a walking camera.
    stamps=[]
    ss=4
    for seed in range(36):
        rng=np.random.default_rng(seed+80264)
        pic=Image.new("RGBA",(48*ss,32*ss))
        d=ImageDraw.Draw(pic)
        def polygon(points,colour):
            d.polygon([(round(x*ss),round(y*ss)) for x,y in points],fill=colour)
        colour=rng.uniform(.76,1.14)
        def ink(shade,alpha):
            return (*[int(v*colour) for v in shade],alpha)
        n=rng.integers(7,16)
        for _ in range(n):
            bx=23+rng.uniform(-6,6)
            by=26+rng.uniform(-1.3,1.8)
            span=rng.uniform(-12,14)
            height=rng.uniform(5,19)*(1-.18*abs(span)/14)
            half=rng.uniform(.55,1.05)
            # Blades flatten as they curl away from the crown.
            mid=(bx+span*.28,by-height*.75)
            tip=(bx+span,by-height)
            polygon([(bx,by),(bx+half,by+1),(tip[0]+4,by+1.7)],(31,27,16,65))
            polygon([(bx-half,by), (mid[0]-.6,mid[1]), tip,
                     (mid[0]+half,mid[1]+.6),(bx+half,by)],ink((75,76,35),209))
            polygon([(bx-.3,by-1),(mid[0]-.5,mid[1]),tip,(mid[0]+.28,mid[1]+.4)],
                    ink((123,119,56),228))
        stamps.append(pic.resize((48,32),Image.Resampling.LANCZOS))
    return stamps


def roots_for_turf(weight,paving,protection):
    rng=np.random.default_rng(109342)
    yy,xx=np.mgrid[0:SIZE[1]:5,0:SIZE[0]:5]
    xx=np.clip(xx+rng.integers(0,5,xx.shape),0,SIZE[0]-1)
    yy=np.clip(yy+rng.integers(0,5,yy.shape),0,SIZE[1]-1)
    density=weight[yy,xx]**2.3*(1-paving[yy,xx])**4*protection[yy,xx]
    keep=(rng.random(xx.shape)<density*.68)
    return np.stack((xx[keep],yy[keep],rng.integers(0,36,keep.sum())),axis=1)


class Survey:
    def __init__(self):
        corridor=roads()
        self.clear=mobile_footprints()
        overview=Image.open(OLD/'yard.webp').convert("RGBA")
        plain=Image.open(ROOT/'reclamation-depot-v10/yard.webp').convert("RGBA")
        self.overview=Image.composite(plain,overview,self.clear)
        self.bare_overview=Image.composite(plain,Image.open(OLD/'bare-yard.webp').convert("RGBA"),self.clear)
        self.protect=np.maximum(surface_mask(),np.asarray(self.clear).astype('f')/255)
        source=np.asarray(self.overview.convert('RGB')).astype('f')
        red,green,blue=gaussian_filter(source,(2.,2.,0)).transpose(2,0,1)
        # Pink-grey paving separates from yellow-green soil.
        self.paving=corridor*ramp((blue-48)/24)*ramp((red-83)/26)
        apron=Image.new("L",SIZE)
        ImageDraw.Draw(apron).polygon([(463,482),(550,424),(741,413),(887,463),
                                       (846,512),(743,558),(635,567),(530,529)],fill=255)
        self.paving=np.maximum(self.paving,np.asarray(apron.filter(ImageFilter.GaussianBlur(3))).astype("f")/255)
        self.herbage=ramp(((green-blue)-15)/15)*ramp(((green-red*.7)-3)/10)
        self.herbage*=1-.9*self.paving
        self.rocks=rock_mask(source)
        self.blades=blade_stamps()
        self.roots=roots_for_turf(self.herbage,self.paving,self.protect*(1-self.rocks))
        # These precise verge footprints are repainted over clean forest soil.
        # Keep scattered short-grass variant selection in other cells stable
        # when a new cast-stone detail is introduced in just one patch.
        accent_clear=verge_clear_mask()
        self.tile_clear=ImageChops.lighter(self.clear,accent_clear)
        self.overview=Image.composite(plain,self.overview,accent_clear)
        self.bare_overview=Image.composite(plain,self.bare_overview,accent_clear)
        mask=np.asarray(accent_clear).astype("f")/255
        self.paving*=1-mask
        self.rocks*=1-mask
        self.herbage+=mask*(.83-self.herbage)
        self.soft=gaussian_filter(np.asarray(self.overview.convert('RGB')).astype('f'),(3.4,3.4,0))
        self.foreground={bare:list(verge_stamps(SCALE,bare=bare)) for bare in (False,True)}
        atlas=Image.open(SOURCE).convert('RGB')
        self.stone=Material(atlas,0,39)
        self.mossy_stone=Material(atlas,1,38)
        self.rock_reach=Material(atlas,2,37)
        self.earth=Material(atlas,3,46)
        self.verge=Material(atlas,4,47)
        self.grass=Material(atlas,5,98)
        granite=Image.open(ROOT/'world-rocks-v1/flat-river-slab.webp').convert('RGB')
        w,h=granite.size
        facet=granite.crop((int(.34*w),int(.36*h),int(.62*w),int(.61*h)))
        facet=facet.resize((ATLAS_WIDTH,ATLAS_WIDTH), Image.Resampling.LANCZOS)
        self.granite=Material(facet,0,14)
        self.stairs=[]
        for entry in json.loads(SOURCE.with_name("treads.json").read_text()):
            art=Image.open(SOURCE.with_name(entry["file"])).convert("RGBA")
            size=tuple(round(n*SCALE/entry["scale"]) for n in art.size)
            self.stairs.append((entry["x"]*SCALE,entry["y"]*SCALE,
                                art.resize(size,Image.Resampling.LANCZOS)))


def mix(a,b,n):
    return a+(b-a)*n[...,None]


def field(surface,x,y):
    return map_coordinates(surface,[y,x],order=1,mode="nearest",prefilter=False)


def paint(image,box,survey,bare=False):
    left,top,right,bottom=box
    x,y=np.meshgrid(np.arange(left,right,dtype='f')/SCALE,np.arange(top,bottom,dtype='f')/SCALE)
    original=np.asarray(image.convert("RGBA"))
    floor=original[...,:3].astype('f')
    soft=np.stack([field(survey.soft[:,:,i],x,y) for i in range(3)],axis=-1)
    base=.75*soft+.25*floor
    paving=field(survey.paving,x,y)
    grass=field(survey.herbage,x,y)
    mask=field(survey.protect,x,y)
    # Broad patches of soil compacted by traffic, and grass at varied density.
    patch=np.sin(.083*x+.046*y)+.6*np.sin(.078*y-.050*x)+.42*np.cos(.11*x-.09*y)
    patch=ramp(.47+.36*patch)
    u=.93*x+.35*y+1.8*np.sin(y*.052)
    v=(.93*y-.35*x)*1.27+.95*np.cos(x*.071)
    gravel=survey.rock_reach.at(u,v)
    loam=survey.earth.at(x-.27*y,y*1.24+.17*x)
    loose=mix(loam,gravel,ramp((patch-.22)*2.1))
    turf=survey.grass.at(u*.99,v*1.08)
    gravel_verge=survey.verge.at(.88*x-.41*y,.39*x+1.1*y)
    turf=mix(gravel_verge,turf,ramp((patch-.16)*2.6))
    material=mix(loose,turf,grass)
    # Continuous rows bend through the yard; worn banks encroach locally at
    # the outside courses. A common frame avoids broken stones at junctions.
    course_x=x+.08*y+7*np.sin(y*.014)+3.5*np.sin((x+y)*.017)
    course_y=(y-.10*x)*1.2+5*np.sin(x*.013)+1.8*np.sin(y*.023)
    dry=survey.stone.at(course_x,course_y)
    moss=survey.mossy_stone.at(course_x,course_y)
    terrace=ramp((244-y)/30)
    setts=mix(dry,moss,terrace)
    # A compacted strip runs beside each road. Looser, pebbled soil lies
    # between the outer courses and the grass at the edge.
    edge=ramp((.85-paving)*3)*ramp(paving*4)
    material=mix(material,gravel_verge,edge*.8)
    dry_edge=survey.stone.edge_coverage(course_x,course_y,x,y,survey.paving)
    moss_edge=survey.mossy_stone.edge_coverage(course_x,course_y,x,y,survey.paving)
    material=mix(material,setts,dry_edge+(moss_edge-dry_edge)*terrace)
    painted=base*(.16+.84*material)
    # Preserve isolated above-ground rocks, lamp posts etc on the original
    # registered plate; the new material should stop at their silhouettes.
    surface=mix(floor,painted,mask)
    # Retain the actual profiles of the shale boulders which lie on the verge.
    # Their faces get a small mineral relief, never a patch of grass.
    facet=survey.granite.at(.97*x-.22*y,.22*x+1.15*y)
    surface=mix(surface,floor*(.66+.34*facet),field(survey.rocks,x,y))
    result=original.copy()
    result[...,:3]=np.uint8(np.clip(surface,0,255))
    rendered=Image.fromarray(result)
    # Sample a shared list of survey-space roots across each two-pixel gutter.
    plants=survey.roots
    near=plants[(plants[:,0]*SCALE>left-32)&(plants[:,0]*SCALE<right+32)&
                (plants[:,1]*SCALE>top-32)&(plants[:,1]*SCALE<bottom+32)]
    for rx,ry,variant in near:
        px,py=int(rx*SCALE-left),int(ry*SCALE-top)
        # Exclude the fading off-world margin as well as its transparent texels.
        if original[min(max(py,0),original.shape[0]-1),min(max(px,0),original.shape[1]-1),3]>240:
            rendered.alpha_composite(survey.blades[variant],(px-24,py-26))
    # The pier and buffer stops stand above the new track bed. Keep their
    # registered faces while sleepers, steel and crossing planks are relaid.
    blockers=255-track_protection(image.size,box,SCALE)
    rendered.paste(image,(0,0),Image.fromarray(blockers))
    rendered=paint_tracks(rendered,box,SCALE)
    for sx,sy,art in [*survey.stairs,*survey.foreground[bare]]:
        if sx<right and sx+art.width>left and sy<bottom and sy+art.height>top:
            rendered.alpha_composite(art,(sx-left,sy-top))
    return rendered


def render(destination,only):
    survey=Survey()
    for name,overview in [("yard",survey.overview),("bare-yard",survey.bare_overview)]:
        size=(SIZE[0]*2,SIZE[1]*2)
        raster=overview.resize(size,Image.Resampling.BICUBIC)
        railway=paint_tracks(raster,(0,0,*size),2).resize(SIZE,Image.Resampling.LANCZOS)
        registered=Image.composite(railway,overview,survey.clear)
        for x,y,art in verge_stamps(1,bare=(name=="bare-yard")):
            registered.alpha_composite(art,(x,y))
        registered.save(destination/(name+'.webp'),quality=97,method=5)
    files=sorted(OLD.glob("ground-[0-9]-[0-9].webp"))+sorted(OLD.glob("bare-[0-9]-[0-9].webp"))
    outputs=[(f,f.stem) for f in files]
    # This interior cell has a removable broadleaf accent. Its neighbouring
    # cell contains just stone and shares the normal version in the editor.
    outputs.append((OLD/"ground-3-2.webp","bare-3-2"))
    for path,stem in outputs:
        if only and stem not in only: continue
        kind,cx,cy=stem.split('-')
        col,row=int(cx),int(cy)
        tile=Image.open(path)
        left=col*CELL*SCALE-GUTTER*int(col>0)
        top=row*CELL*SCALE-GUTTER*int(row>0)
        box=(left,top,left+tile.width,top+tile.height)
        clear=survey.tile_clear.resize(tile.size,Image.Resampling.LANCZOS,
                                  box=tuple(v/SCALE for v in box))
        if clear.getbbox():
            clean=Image.open(ROOT/'reclamation-depot-v10'/f'ground-{col}-{row}.webp').convert("RGBA")
            tile=Image.composite(clean,tile.convert("RGBA"),clear)
        painted=paint(tile,box,survey,bare=kind=="bare")
        painted.save(destination/(stem+".webp"),quality=91,method=4)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--bake-scans',type=Path,help='directory with <id>-{colour,normal,occlusion}.jpg scans')
    parser.add_argument('--only',nargs='+',help='render selected tile stems')
    parser.add_argument('--output',type=Path,default=OUT)
    args=parser.parse_args()
    if args.bake_scans: bake_materials(args.bake_scans)
    args.output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output) as staging:
        render(Path(staging),args.only)
        for asset in Path(staging).iterdir(): asset.replace(args.output/asset.name)


if __name__ == "__main__":
    main()
