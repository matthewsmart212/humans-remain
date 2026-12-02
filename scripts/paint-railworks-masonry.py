"""Repaint the depot's registered architectural surfaces from their detailed masonry paintings.

All destination coordinates are in the original 1536 by 1024 survey. The stair
treads use the ground pass so characters stand on them and the railings remain
in front. The wall page packer retains the existing physical depth of each strip.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = Path('public/survival')
DONORS = ART / 'reclamation-depot-v9'
ORIGINAL = ART / 'reclamation-depot-v11'
OUT = ART / 'reclamation-depot-v12'
SOURCE = Path('art-source/railworks')
SCALE = 4
RESAMPLE = Image.Resampling
STRIPS = json.loads(Path('src/railworks-masonry.json').read_text())

# Each face is measured separately. The upper/lower flights of the west stair
# and its level landing have different grades. The eastern service stair is
# narrower and more heavily oxidized than either stone terrace.
UPPER = [(315,106),(683,106),(662,474),(221,474)]
LOWER = [(220,523),(659,523),(724,1012),(144,1012)]
LANDING = [(242,478),(642,478),(650,521),(220,521)]
STAIR_FACES = {
    'west': [
        (UPPER,[(435,231.5),(499,234),(474,285.8),(418.3,283.3)]),
        (LANDING,[(414.8,284),(474.1,286.5),(472.4,293.1),(402.8,290.1)]),
        (LOWER,[(403,290.5),(472,293.4),(450.4,359.1),(379.5,355.8)]),
    ],
    'north': [
        (UPPER,[(751.8,156),(809.7,157.8),(789.9,205.9),(722.4,204.2)]),
    ],
    'service': [
        ([(407,132),(632,132),(602,469),(359,469)],
         [(1006.3,291.3),(1024.7,294),(1002.8,334),(975.8,330.8)]),
    ],
}


def project(canvas, origin, picture, source_quad, target_quad, feather=.7, opacity=1):
    # The donor is already in perspective. Fit its individual face to the
    # surveyed plane using an inverse homography and antialias only its edge.
    dest = (np.array(target_quad)-origin)*SCALE
    x0,y0 = np.floor(dest.min(axis=0)-3).astype(int)
    x1,y1 = np.ceil(dest.max(axis=0)+3).astype(int)
    dest -= (x0,y0)
    matrix, expected = [], []
    for (x,y),(u,v) in zip(dest, source_quad):
        matrix.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]])
        expected.extend((u,v))
    coeff = np.linalg.solve(matrix,expected)
    patch = picture.transform((x1-x0,y1-y0),Image.Transform.PERSPECTIVE,coeff,RESAMPLE.BICUBIC)
    alpha = Image.new('L',patch.size)
    ImageDraw.Draw(alpha).polygon([tuple(p) for p in dest],fill=round(255*opacity))
    if feather:
        alpha = alpha.filter(ImageFilter.GaussianBlur(feather))
    a = np.asarray(alpha,dtype='f')*np.asarray(patch.getchannel('A'))/255
    patch.putalpha(Image.fromarray(a.astype('uint8')))
    canvas.alpha_composite(patch,(x0,y0))


def tint(picture, gain, offset=0):
    rgb = np.asarray(picture.convert('RGB'),dtype='f')*gain+offset
    im = Image.fromarray(rgb.clip(0,255).astype('uint8'))
    im.putalpha(picture.getchannel('A'))
    return im


def draw_stairs():
    source = Image.open(DONORS/'stairs.webp').convert('RGBA')
    patches = []
    for name, faces in STAIR_FACES.items():
        pts = np.array([p for _,dst in faces for p in dst])
        origin = np.floor(pts.min(axis=0)-1).astype(int)
        size = (np.ceil(pts.max(axis=0)+1).astype(int)-origin)*SCALE
        result = Image.new('RGBA',tuple(size))
        gain = [.85,.88,.88] if name!='service' else [.60,.63,.62]
        donor = tint(source,gain)
        for src,dst in faces:
            project(result,origin,donor,src,dst,feather=1.1)
        # The inward edge of a flight runs behind these surveyed gateposts.
        # Leave their original base, lamp/cap and slim upper finial exposed.
        posts = {
            'west': [
                [(450.3,359.7),(450.3,334),(451.9,330),(456.5,329.4),(456.5,324.4),
                 (458.2,322.8),(458.2,318),(460.7,317),(462.2,312.9),(464.3,316.3),
                 (468,318.9),(467.8,324.5),(469.3,327.5),(470.4,331),(470.4,362)],
                [(472.8,286.5),(472.8,278),(477.4,277),(478,274),(479,273),
                 (479.3,267),(481.8,265),(483.4,259.8),(485.4,263),(489.3,265),
                 (489.7,272.3),(491.1,276.2),(491.7,291)],
            ],
            'north': [[(789.8,206.2),(789.8,185.4),(791.3,182),(803.9,182.3),(804,208)]],
        }
        alpha = result.getchannel('A')
        for polygon in posts.get(name,[]):
            ImageDraw.Draw(alpha).polygon([tuple(p) for p in (np.array(polygon)-origin)*SCALE],fill=0)
        result.putalpha(alpha)
        filename = f'treads-{name}.webp'
        result.save(SOURCE/filename,lossless=True,method=5)
        patches.append({'file':filename,'x':int(origin[0]),'y':int(origin[1]),'scale':SCALE})
    (SOURCE/'treads.json').write_text(json.dumps(patches,indent=2)+'\n')



def rectangle(x0,y0,x1,y1):
    return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]


def component(im, hull):
    alpha = Image.new('L',im.size)
    ImageDraw.Draw(alpha).polygon(hull,fill=255)
    part = im.copy()
    matte = np.asarray(alpha.filter(ImageFilter.GaussianBlur(.65)),dtype='f')
    part.putalpha(Image.fromarray((matte*np.asarray(im.getchannel('A'))/255).astype('uint8')))
    return part


def draw_store_gate():
    # The materials stores use a short, two-part counterweighted grille.
    # Sample the brace, rolled edges and warning signs independently so the
    # oversized main gate's proportions don't displace the small gate posts.
    donor = Image.open(SOURCE/'painting-gate.webp').convert('RGBA')
    # Normalized drawing grid of the full source painting.
    scale = np.array(donor.size)/[400,328]
    result = Image.new('RGBA',(160,120))
    def panel(box, dest):
        quad = [tuple(v) for v in np.array(rectangle(*box))*scale]
        project(result,(0,0),donor,quad,dest)
    for offset, x0 in [(0,26),(20,214)]:
        panel((x0,52,x0+157,152),[(offset,1),(offset+19.8,.6),
              (offset+19.8,14),(offset,14.5)])
        panel((x0+4,155,x0+99,204),[(offset,13.2),(offset+19.8,13.2),
              (offset+19.8,29.9),(offset,29.9)])
    # Continuous steel uprights, an unambiguous center separation and the
    # anchor bolts on each sliding leaf.
    for left,width,x0 in [(0,1.2,9),(18.8,1.15,188),(20.2,1.15,205),(38.6,1.4,382)]:
        panel((x0,54,x0+8,243),rectangle(left,1.3,left+width,29.8))
    mask = Image.open(ORIGINAL/'store-gate.webp').getchannel('A')
    result.putalpha(mask)
    result.save(OUT/'store-gate.webp',quality=96,method=6)


# Surveyed intersections of the lower coping with the piers and their footings.
# Every span is an independent oblique face, preserving the curved plan and
# outward batter of the original. The steep, almost edge-on returns keep their
# original block geometry and receive hewn surface detail separately.
BAYS = [
    ((109,722),(133,740),(133,782),(109,766)),
    ((148,746),(181,762),(181,810),(148,796)),
    ((196,771),(239.5,786),(239.5,844),(196,825)),
    ((257.5,792),(318,806),(318,869),(257.5,857)),
    ((337.5,810),(394,822),(394,880),(337.5,871)),
    ((412,823),(469,832),(469,886),(412,881)),
    ((488.5,833),(562,824),(562,897),(488.5,888)),
    ((744,826),(861.5,838),(861.5,896),(744,906)),
    ((883.5,840),(966,824),(966,875),(883.5,893)),
    ((985,822),(1048.2,808),(1048.2,850),(985,871)),
    ((1067.5,808),(1108,793),(1108,829),(1067.5,846)),
    ((1124.5,791),(1176,772),(1176,802),(1124.5,826)),
    ((1190,771),(1235.5,748),(1235.5,770),(1190,799)),
    ((1251.5,742),(1281.5,722),(1281.5,739),(1251.5,766)),
    ((235,218),(397,230),(397,287),(235,266)),
    ((516,236),(747,242),(746,298),(516,293)),
    ((747,242),(897.5,241),(897.5,300),(747,298)),
    ((919,245),(982,244),(980,302),(919,300)),
    ((1057,194),(1170,200),(1171,236),(1057,230)),
    ((1170,200),(1283,198),(1283,228),(1171,236)),
]
# The two visible planes of a buttress meet at its lit corner, including
# the taper. Only wall bodies are painted; the registered coping stays intact.
PIERS = [
    ((134,731),(144,734),(144,796),(134,790)),
    ((183,752),(193,756),(193,816),(183,812)),
    ((240,777),(252,780),(252,853),(240,847)),
    ((320.5,796),(337,799),(337,872),(320.5,868.5)),
    ((395,810.6),(409.7,810.5),(409.7,879.8),(395.5,877.7)),
    ((471.1,817),(485.6,816.8),(485.9,888),(471.2,886.6)),
    ((863.7,829.6),(880.2,827.1),(880.5,891),(864.3,895.6)),
    ((969.2,811.8),(983.1,809.2),(983.1,871.2),(969.2,875.2)),
    ((1049.8,797.1),(1065.8,792.6),(1065.8,844.8),(1049.8,851.1)),
    ((1109.9,782.5),(1121.5,777),(1121.5,824.8),(1109.9,830.6)),
    ((1177.7,758.9),(1189.8,754.7),(1189.8,795.6),(1177.9,802.6)),
]
# The original lamp, climbing ivy, ironwork and broad swallowtail flags
# cast their own shadows and must remain in front of any stone rework.
PROTECT = [
    [(260,808),(321,816),(322,872),(260,861)],
    [(315,812),(352,819),(351,846),(379,854),(381,879),(349,876),(344,860),(326,852),(328,832),(313,827)],
    [(508.4,818),(537,816.8),(537,874.8),(507.8,875)],
    [(818,825.7),(848,827),(848,876.7),(819,876.7)],
    [(1006.2,806),(1031,803.3),(1031,850),(1006.2,855)],
    [(333,216.4),(361.5,217),(361.5,271.8),(333,273)],
    [(624.3,225),(651.5,225),(651.5,277),(623.5,277)],
    [(807,228),(838,229),(837,283),(807,283)],
]
LAMPS = [(282.2,249.4),(394.5,266.2),(584.1,262),(791.8,268),(954.4,267)]


def assembled_wall():
    old = Image.open(ORIGINAL/'masonry.webp').convert('RGBA')
    world = Image.new('RGBA',(1536*SCALE,1024*SCALE))
    for u,v,x,y,w,h,_ in STRIPS:
        b = (u*SCALE,v*SCALE,(u+w)*SCALE,(v+h)*SCALE)
        world.alpha_composite(old.crop(b),(x*SCALE,y*SCALE))
    return world,old


def repaint_face(world, quad, source, src, stone_mask, strength=1):
    pts = np.asarray(quad)
    origin = np.floor(pts.min(axis=0)-1).astype(int)
    edge = np.ceil(pts.max(axis=0)+1).astype(int)
    size = tuple((edge-origin)*SCALE)
    bounds = tuple(origin*SCALE)+tuple(edge*SCALE)
    before = world.crop(bounds)
    layer = Image.new('RGBA',size)
    project(layer,origin,source,src,quad)
    # Keep the surveyed cast shadows, ivy colour, red lamps and light at the
    # top edges. The actual joints, broken block edges and surface of each
    # panel come from the high-resolution stone donor.
    rgb = np.asarray(layer.convert('RGB'),dtype='f')
    old = np.asarray(before.convert('RGB'),dtype='f')
    new_blur = np.asarray(layer.convert('RGB').filter(ImageFilter.GaussianBlur(14)),dtype='f')
    old_blur = np.asarray(before.convert('RGB').filter(ImageFilter.GaussianBlur(7)),dtype='f')
    # Donor raster is transparent outside the quadrilateral. Near its edges
    # use the facade's palette, not a blurred black halo from the clear area.
    coverage = np.asarray(layer.getchannel('A').filter(ImageFilter.GaussianBlur(14)),dtype='f')/255
    new_blur = new_blur/np.maximum(.1,coverage[...,None])
    rgb += .78*(old_blur-new_blur)
    art = Image.fromarray(rgb.clip(0,255).astype('uint8'))
    alpha = np.asarray(layer.getchannel('A'),dtype='f')*np.asarray(stone_mask.crop(bounds),dtype='f')/255
    layer = art.convert('RGBA')
    layer.putalpha(Image.fromarray((alpha*strength).clip(0,255).astype('uint8')))
    before.alpha_composite(layer)
    world.paste(before,(int(origin[0])*SCALE,int(origin[1])*SCALE))


def material_mask(world):
    # Evaluate chroma at one survey texel, then refine the edge around leaves.
    small = world.resize((1536,1024),RESAMPLE.LANCZOS)
    rgba = np.asarray(small,dtype='f')
    r,g,b,a = rgba.transpose(2,0,1)
    olive = (g>.79*r)&(g-b>np.maximum(10,.32*g))
    rust = (r-g>np.maximum(24,.40*r))&(r>57)
    mask = Image.fromarray(255-(255*(olive|rust)).astype('uint8'))
    mask = mask.filter(ImageFilter.MinFilter(3)).resize(world.size,RESAMPLE.BICUBIC)
    dr = ImageDraw.Draw(mask)
    for polygon in PROTECT[2:]:
        dr.polygon([(round(x*SCALE),round(y*SCALE)) for x,y in polygon],fill=0)
    for x,y in LAMPS:
        dr.ellipse(((x-7)*SCALE,(y-12)*SCALE,(x+7)*SCALE,(y+10)*SCALE),fill=0)
        dr.polygon([(round(p*SCALE),round(q*SCALE)) for p,q in [(x-2.4,y),(x+2.4,y),(x+2.4,y+26),(x-2.4,y+26)]],fill=0)
    return mask.filter(ImageFilter.GaussianBlur(3))


def fine_stone(world, mask):
    # Sample actual cleaved surfaces from eight stones within the master,
    # with alternating reflected slices to avoid a repeated, regular pattern.
    donor = Image.open(DONORS/'wall.webp').convert('RGB')
    samples = [(180,160),(309,218),(481,277),(882,169),(1051,214),(797,327),(1158,274),(987,368)]
    patches = []
    for x,y in samples:
        cut = donor.crop((x,y,x+65,y+33)).resize((78,48),RESAMPLE.LANCZOS)
        vals = np.asarray(cut,dtype='f')
        smooth = np.asarray(cut.filter(ImageFilter.GaussianBlur(2.4)),dtype='f')
        patches.append((vals-smooth).clip(-35,35))
    for row in range(4):
        for col in range(6):
            x,y = col*1024,row*1024
            cell = (x,y,x+1024,y+1024)
            tile = world.crop(cell)
            if not tile.getbbox():
                continue
            yy,xx = np.mgrid[y:y+1024,x:x+1024]
            # Follow the main face's local inclination around the boundary.
            tangent = np.clip((768-xx/SCALE)/1250,-.5,.5)
            sy = np.floor(yy-tangent*xx*.48).astype(int)
            sx = xx+((sy//48)%2)*36
            block_id = ((sx//78)*733+(sy//48)*103)%len(patches)
            surf = np.zeros((1024,1024,3),dtype='f')
            for i,p in enumerate(patches):
                select = block_id==i
                iy,ix = sy[select]%48,sx[select]%78
                if i&1: ix=77-ix
                surf[select] = p[iy,ix]
            rgb = np.asarray(tile.convert('RGB'),dtype='f').copy()
            soft = np.asarray(tile.convert('RGB').filter(ImageFilter.GaussianBlur(2.5)),dtype='f')
            opacity = np.asarray(mask.crop(cell),dtype='f')/255
            # Stone troughs retain dark grout. Cut facets in surrounding
            # surfaces and hand-painted fractures receive the material.
            trough = (rgb-soft).mean(axis=2)
            opacity *= np.clip((trough+19)/20,.12,1)
            rgb += surf*.45*opacity[...,None]
            rgba = Image.fromarray(rgb.clip(0,255).astype('uint8'))
            rgba.putalpha(tile.getchannel('A'))
            world.paste(rgba,(x,y))


def draw_culvert(world):
    donor = Image.open(DONORS/'culvert.webp').convert('RGBA')
    arch = component(donor,[(210,429),(210,323),(216,271),(234,218),(266,173),(307,139),
        (348,116),(400,104),(445,101),(486,106),(534,118),(573,139),(612,166),(640,205),
        (661,246),(673,286),(677,324),(677,430)])
    arch = tint(arch,[.76,.81,.82],1)
    project(world,(0,0),arch,rectangle(210,101,677,430),
            [(262.0,807.2),(320.5,819.8),(319.7,868.9),(262.3,859.1)])
    # The survey pipe has two different bends. Lay the donor's genuine forged
    # copper casting and bolted collars along their curved centerline, so the
    # barrel stays joined at both elbows and terminates at the footing.
    from scipy.interpolate import CubicSpline
    from scipy.spatial import cKDTree
    line = np.array([(315.7,821.9),(321.8,824),(330.2,826),(337.2,828),(343.4,831.6),
                     (346.3,835.8),(346.7,842.5),(347.1,847.8),(349.4,852.7),
                     (355,856),(362.2,858.2),(368.2,860.9),(372,865.1),
                     (373.1,870.2),(373.4,878.4)])
    lengths = np.r_[0,np.cumsum(np.linalg.norm(np.diff(line,axis=0),axis=1))]
    curve = CubicSpline(lengths,line,axis=0)
    t = np.linspace(0,lengths[-1],round(lengths[-1]*40))
    centers,directions = curve(t),curve(t,1)
    directions /= np.linalg.norm(directions,axis=1)[:,None]
    origin = np.array((306,813))
    h,w = 72*SCALE,78*SCALE
    yy,xx = np.mgrid[0:h,0:w]
    points = np.stack((xx+.5,yy+.5),axis=2)/SCALE+origin
    dist,idx = cKDTree(centers).query(points)
    travel = t[idx]
    delta = points-centers[idx]
    offset = delta[...,1]*directions[idx,0]-delta[...,0]*directions[idx,1]
    along = (delta*directions[idx]).sum(axis=2)
    source = np.asarray(donor.convert('RGB'))
    radius = np.full((h,w),5.95)
    dx = np.abs((travel*5.3)%139-69)
    sx = (644+dx).astype(int)
    uv = (offset/radius+1)*.5
    sy = (105+uv.clip(0,1)*69).astype(int)
    copper = source[sy,sx].astype(float)
    # Bolted socket, spool collars, bend seams and final foot collar.
    for center,width in [(2.4,2.7),(16,1.65),(27.9,2.35),(42,1.35),(53.5,1.7),(65.3,1.7),(82,2)]:
        distance = travel-center
        rings = np.abs(distance)<width
        radius[rings]=7
        tx = ((distance[rings]/width+1)*.5*42+727).astype(int)
        ty = np.clip(95+(offset[rings]/7+1)*.5*101,95,195).astype(int)
        copper[rings]=source[ty,tx]
    copper *= [.92,.94,.95]
    coverage = np.clip((radius-dist)*SCALE+.5,0,1)
    end = ((idx==0)&(along<-.5))|((idx==len(t)-1)&(along>.55))
    coverage[end] = 0
    copper = Image.fromarray(copper.clip(0,255).astype('uint8'))
    matte = Image.fromarray((coverage*255).astype('uint8'))
    shade = Image.new('RGBA',(w,h),(30,20,18))
    shade.putalpha(matte.filter(ImageFilter.GaussianBlur(4.5)).point(lambda a:a*0.55))
    world.alpha_composite(shade,tuple(origin*SCALE+[4,6]))
    copper.putalpha(matte)
    world.alpha_composite(copper,tuple(origin*SCALE))


def fixtures(world, master):
    # Swallowtail banners retain the district's drop inside its cog. The
    # bronze pinning, stitched canvas and worn lower hem come from its HD wall.
    cloth = component(master,[(605,139),(737,139),(737,352),(705,327),
        (671,367),(641,327),(605,353)])
    cloth = tint(cloth,[.94,.88,.9])
    d = ImageDraw.Draw(cloth)
    d.polygon([(672,218),(674,224),(680,232),(681,237),(678,242),(673,244),
               (668,243),(664,241),(663,237),(665,231),(669,225)],
              fill=(105,61,44,255))
    d.line([(672,222),(668,232),(667,236),(669,240)],fill=(190,147,105,255),width=1)
    flags = [
        [(510.9,825.7),(533,823.8),(533,872),(510.9,874)],
        [(820.3,832),(844.8,833.1),(844.8,879),(820.3,878)],
        [(1008.3,811.8),(1029.7,809.9),(1029.7,855),(1008.3,856.7)],
        [(337.9,222),(359.6,222.8),(359.6,270.8),(337.9,270)],
        [(625.5,233.2),(648.3,233.4),(648.3,279.1),(625.5,278.9)],
        [(810.9,236.9),(833.9,237.3),(833.9,283.8),(810.9,283.4)],
    ]
    for quad in flags:
        project(world,(0,0),cloth,rectangle(605,139,737,367),quad,feather=.65)
    # The entrance piers carry red warning lamps. Retain their existing light
    # wash on the wall while replacing the glass, hood and mounting plate.
    source=Image.open(DONORS/'gate-pier.webp').convert('RGBA')
    lamp=component(source,[(67,68),(95,54),(111,31),(109,24),(116,19),(115,12),
        (121,4),(131,0),(138,5),(141,12),(138,23),(146,31),(147,39),
        (195,52),(195,62),(185,69),(185,139),(196,145),(195,162),(158,179),
        (62,167),(62,160),(70,153),(73,80),(61,73)])
    lamp=tint(lamp,[1.16,.47,.53])
    for quad in [
        [(570.4,816.4),(585.5,816.3),(585.4,840.6),(570.5,840.7)],
        [(723.1,815.5),(738,816.7),(737.9,840.9),(723.2,839.9)],
    ]:
        project(world,(0,0),lamp,rectangle(62,0,196,179),quad,feather=.6)


def rework_wall(output):
    world,atlas = assembled_wall()
    alpha = world.getchannel('A')
    stone = material_mask(world)
    fine_stone(world, stone)
    master = Image.open(DONORS/'wall.webp').convert('RGBA')
    faces = [(150,155,580,419),(747,154,1180,416),(196,152,585,415),(752,150,1164,419)]
    for i,quad in enumerate(BAYS):
        # Maintain the same physical stone size in the long terrace ranges.
        tl,tr,br,bl = np.asarray(quad,dtype=float)
        cols=max(1,round(np.linalg.norm(tr-tl)/53))
        rows=max(1,round(np.linalg.norm(bl-tl)/40))
        def uv(tx,ty):
            return (tl*(1-tx)+tr*tx)*(1-ty)+(bl*(1-tx)+br*tx)*ty
        for row in range(rows):
            for col in range(cols):
                left,right=col/cols,(col+1)/cols
                top,bottom=row/rows,(row+1)/rows
                part=[uv(left,top),uv(right,top),uv(right,bottom),uv(left,bottom)]
                repaint_face(world,part,master,rectangle(*faces[(i+row+col)%4]),stone,strength=.87)
    for quad in PIERS:
        repaint_face(world,quad,master,rectangle(29,114,131,414),stone,strength=.92)
    draw_culvert(world)
    fixtures(world,master)
    world.putalpha(alpha)
    # Reapply each original individual matte, including overlapping strips;
    # the renderer can still fade one strip without fading its neighbour.
    result = Image.new('RGBA',atlas.size)
    for u,v,x,y,w,h,_ in STRIPS:
        dest=(u*SCALE,v*SCALE,(u+w)*SCALE,(v+h)*SCALE)
        cropped=world.crop((x*SCALE,y*SCALE,(x+w)*SCALE,(y+h)*SCALE))
        cropped.putalpha(atlas.crop(dest).getchannel('A'))
        result.paste(cropped,dest[:2])
    result.save(output,lossless=True,method=3)
    return world


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--treads-only',action='store_true')
    parser.add_argument('--atlas',type=Path,help='Optional retained wall master path')
    args=parser.parse_args()
    draw_stairs()
    if args.treads_only: return
    draw_store_gate()
    with tempfile.TemporaryDirectory() as directory:
        path = args.atlas or Path(directory)/'masonry.webp'
        rework_wall(path)
        subprocess.run([sys.executable,'scripts/pack-railworks-wall-pages.py',str(path)],check=True)


if __name__=='__main__':
    main()
