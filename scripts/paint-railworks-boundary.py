"""Build the transparent, depth-registered store enclosure and perimeter fittings.

Coordinates are surveyed feet, in the approved map's 1536 × 1024 grid. The
diamond mesh uses its real painted wire alpha. The timber faces use the same
CC0 aged planks as the yard crossings, with separate corner battens and nails.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from railworks_boundary_ground import STORE_LEDGE

ART = Path('public/survival')
HD = ART/'reclamation-depot-v9'
OUT = ART/'reclamation-depot-v13'
SOURCE = Path('art-source/railworks')
D = 8
SAMPLES = []
RES = Image.Resampling


def box(x0,y0,x1,y1):
    return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]


def quad(image, dst, src=None, density=D):
    q = np.asarray(dst, dtype=float)
    lo = np.floor(q.min(axis=0)-1).astype(int)
    hi = np.ceil(q.max(axis=0)+1).astype(int)
    points = (q-lo)*density
    coeff, values = [],[]
    for (x,y),(u,v) in zip(points,src or box(0,0,*image.size)):
        coeff.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]])
        values.extend([u,v])
    image = image.transform(tuple((hi-lo)*density),Image.Transform.PERSPECTIVE,
                           np.linalg.solve(coeff,values),RES.BICUBIC)
    mask = Image.new('L',image.size)
    ImageDraw.Draw(mask).polygon([tuple(p) for p in points],fill=255)
    matte = np.asarray(mask.filter(ImageFilter.GaussianBlur(.48)),dtype='f')
    image.putalpha(Image.fromarray((matte*np.asarray(image.getchannel('A'))/255).astype('uint8')))
    return tuple(lo),image


def cropped(image,hull):
    mask=Image.new('L',image.size)
    ImageDraw.Draw(mask).polygon(hull,fill=255)
    result=image.copy()
    a=np.asarray(mask.filter(ImageFilter.GaussianBlur(.7)),dtype='f')*np.asarray(image.getchannel('A'))/255
    result.putalpha(Image.fromarray(a.astype('uint8')))
    return result


def item(name,foot,*parts,ground=False):
    minxy=np.min([loc for loc,im in parts],axis=0)
    size=np.max([(np.asarray(loc)-minxy)*D+im.size for loc,im in parts],axis=0)
    result=Image.new('RGBA',tuple(size))
    for loc,im in parts:
        result.alpha_composite(im,tuple((np.asarray(loc)-minxy)*D))
    SAMPLES.append((name,*[int(v) for v in minxy],float(foot),ground,result))


def lantern():
    im=Image.open(HD/'gate-pier.webp').convert('RGBA')
    return cropped(im,[(67,68),(95,54),(111,31),(109,24),(116,19),(115,12),
        (121,4),(131,0),(138,5),(141,12),(138,23),(146,31),(147,39),
        (195,52),(195,62),(185,69),(185,139),(196,145),(195,162),(158,179),
        (62,167),(62,160),(70,153),(73,80),(61,73)])


def enclose():
    wire=Image.open(HD/'wire-fence.webp').convert('RGBA')
    lamp=lantern()
    # Each entry is x, contact with the floor, and top bar. The original
    # east/west returns converge with the storage shed behind the loose crates.
    survey=json.loads(Path('src/railworks-store-fence.json').read_text())
    # The final short spans and slim receivers are fitted separately below.
    rails=[line[:-1] for line in survey]
    light_posts={(1082,123),(1005,155),(1043,170),(1297,174),(1323,154)}
    poles={}
    for line in rails:
        for left,right in zip(line,line[1:]):
            start,end = np.array(left),np.array(right)
            n = max(1,round(np.linalg.norm((end-start)[:2])/22))
            for k in range(n):
                a=start+(end-start)*k/n
                b=start+(end-start)*(k+1)/n
                x,foot,top = a
                x2,foot2,top2=b
                # Project in left-to-right order so wire pitch and weave stay
                # constant across both returns. No color or terrain in openings.
                if x>x2:
                    x,x2=x2,x;foot,foot2=foot2,foot;top,top2=top2,top
                mesh=quad(wire,[(x,top),(x2,top2),(x2,foot2-.6),(x,foot-.6)],
                          box(52,48,626,468))
                item('wire', (foot+foot2)*.5,mesh)
                for point in [a,b]:
                    poles[tuple(np.round(point,2))]=True
    # The outer fence tubes and the two square gate receiver channels are
    # separate fixed parts. A short iron return joins them without leaving
    # a gap between a closed leaf and its post.
    for x0,x1 in [(1137.5,1144.6),(1185.3,1191)]:
        y=178.1
        item('receiver',y,quad(wire,box(x0,148.6,x1,y),box(55,48,627,468)))
        inner=x1 if x0<1150 else x0
        item('receiver-post',y+.12,quad(wire,box(inner-.58,148.3,inner+.58,y+.3),box(2,0,52,495)))
    for (x,foot,top) in poles:
        is_gate=abs(x-1137.5)<.1 or abs(x-1191)<.1
        rad = 2.7 if is_gate else 1.15
        post=quad(wire,box(x-rad,top-1.65,x+rad,foot+.45),box(1,0,54,495))
        parts = [post]
        if (x,foot) in light_posts:
            parts.append(quad(lamp,box(x-2.8,top-5.8,x+2.8,top+.9),box(60,0,197,179)))
        item('gate-pier' if is_gate else 'fence-post',foot+.12,*parts)


def freight_boxes():
    source=Image.open(SOURCE/'service-court-props.webp').convert('RGBA')
    small=cropped(source,[(416,303),(514,270),(631,289),(632,409),(538,440),
                          (532,441),(416,424)]).crop((414,268,634,443))
    group=source.crop((34,574,718,1023))
    # Side and front edges follow the independently painted cases. The
    # stacked pair at the rear each reads through a different row of wire.
    for x,y,width,height,which,flip in [
        (1073.7,144.7,33.4,22.5,group,False),
        (1275.6,146.9,32.6,22.7,group,True),
        (1263.0,176.5,20.4,15.3,small,False),
    ]:
        obj=ImageOps.mirror(which) if flip else which
        item('case',y,quad(obj,box(x-width/2,y-height,x+width/2,y)))
    lamp=source.crop((1027,569,1149,1014))
    for x,top,y,width in [(282.0,237.8,267.5,8),(584,247.6,292.6,11.5),
                           (791.3,253.4,302.8,12.4),(954,251.4,300.6,12.0)]:
        item('terrace-light',y,quad(lamp,box(x-width/2,top,x+width/2,y)))


def outlet():
    donor=Image.open(HD/'culvert.webp').convert('RGBA')
    line = np.array([(315.7,821.9),(321.8,824),(330.2,826),(337.2,828),(343.4,831.6),
                     (346.3,835.8),(346.7,842.5),(347.1,847.8),(349.4,852.7),
                     (355,856),(362.2,858.2),(368.2,860.9),(372,865.1),
                     (373.1,870.2),(373.4,878.4),(373.4,883.0)])
    lengths=np.r_[0,np.cumsum(np.linalg.norm(np.diff(line,axis=0),axis=1))]
    curve=CubicSpline(lengths,line,axis=0)
    t=np.linspace(0,lengths[-1],round(lengths[-1]*50))
    centers,directions=curve(t),curve(t,1)
    directions/=np.linalg.norm(directions,axis=1)[:,None]
    origin=np.array([305,812])
    yy,xx=np.mgrid[0:79*D,0:80*D]
    points=np.stack((xx+.5,yy+.5),axis=2)/D+origin
    dist,idx=cKDTree(centers).query(points)
    travel=t[idx];delta=points-centers[idx]
    cross=delta[...,1]*directions[idx,0]-delta[...,0]*directions[idx,1]
    along=(delta*directions[idx]).sum(axis=2)
    radius=np.full(dist.shape,5.95);uv=(cross/radius+1)*.5
    im=np.asarray(donor)
    sx=(644+abs((travel*5.3)%139-69)).astype(int);sy=(105+uv.clip(0,1)*69).astype(int)
    copper=im[sy,sx,:3].astype(float)
    for center,width in [(2.4,2.7),(16,1.65),(27.9,2.35),(42,1.35),(53.5,1.7),
                        (65.3,1.7),(82,2),(lengths[-1]-1.2,2.1)]:
        off=travel-center;ring=abs(off)<width;radius[ring]=7.2
        tx=((off[ring]/width+1)*.5*42+727).astype(int)
        ty=np.clip(95+(cross[ring]/7.2+1)*.5*101,95,195).astype(int)
        copper[ring]=im[ty,tx,:3]
    a=np.clip((radius-dist)*D+.5,0,1)
    a[((idx==0)&(along<-.5))|((idx==len(t)-1)&(along>.55))]=0
    pipe=Image.fromarray(np.uint8(np.clip(copper*[.9,.88,.85],0,255)))
    pipe.putalpha(Image.fromarray(np.uint8(a*255)))
    # The terminal flange is oriented almost toward the floor. An iron rim,
    # bolt heads and a dark mouth close the hollow barrel above the wet pad.
    d=ImageDraw.Draw(pipe)
    def oval(x,y,rx,ry,fill):
        d.ellipse(((x-rx-origin[0])*D,(y-ry-origin[1])*D,
                   (x+rx-origin[0])*D,(y+ry-origin[1])*D),fill=fill)
    oval(373.4,883.2,7.45,2.55,(60,37,26,255))
    oval(373.4,882.7,7.35,2.25,(129,76,46,255))
    oval(373.4,883.2,5.63,1.48,(36,29,25,255))
    for f in [-2.5,-.6,.4,2.55]:
        oval(373.4+6.35*math.cos(f),882.7+1.55*math.sin(f),.40,.29,(196,139,90,255))
    item('drain-pipe',886,(tuple(origin),pipe))
    # A small low-sheen wet patch softens into the same ground it darkens.
    # Water is clear except for the reflected rim interrupted by sediment.
    h,w=12*D,28*D
    py,px=np.mgrid[0:h,0:w]/D
    theta=np.arctan2((py-6)/3.1,(px-14)/11)
    radial=np.hypot((py-6)/3.1,(px-14)/11)
    edge=1+.07*np.sin(theta*5+.8)+.04*np.sin(theta*9-.5)
    wet=np.clip((edge-radial)*4,0,1)
    basin=np.clip((.69-radial)*8,0,1)
    rgba=np.empty((h,w,4),dtype='uint8')
    rgba[...,:3]=np.uint8(np.stack((39+basin*13,37+basin*13,28+basin*13),axis=2))
    rgba[...,3]=np.uint8(wet*(45+basin*54))
    puddle=Image.fromarray(rgba)
    item('drain-pad',0,((359,883),puddle),ground=True)


def upper_barrier():
    wall=Image.open(HD/'wall.webp').convert('RGBA')
    for i in range(7):
        left=558+i*20.9
        top=127.2-i*.32; bottom=140.2-i*.30
        part=quad(wall,[(left,top),(left+20.9,top-.32),(left+20.9,bottom-.3),(left,bottom)],
                  [(175,5),(264,5),(264,109),(175,109)])
        item('service-railing',bottom,part)


def store_ledge():
    rail=Image.open(HD/'wall.webp').convert('RGBA')
    xs,ys=np.asarray(STORE_LEDGE).T
    # Shared post pitch follows the physical curved edge, rather than the
    # arbitrary masonry-strip width. Each new span has truly clear air.
    points=np.linspace(xs[0],xs[-1],17)
    for a,b in zip(points,points[1:]):
        ya,yb=np.interp([a,b],xs,ys)
        item('terrace-railing',(ya+yb)*.5+36,
             quad(rail,[(a,ya-17.0),(b,yb-17.0),(b,yb+.4),(a,ya+.4)],
                  [(175,5),(264,5),(264,107),(175,107)]))


def entrance_lamps():
    lamp=lantern()
    for x,y in [(578.8,797.5),(730.6,797.5)]:
        item('entrance-lamp',900,quad(lamp,box(x-7.2,y-20.6,x+7.2,y+1.7),box(59,0,198,179)))


def gate():
    # The retained painting has individually riveted braces, but the old
    # light seam looked transparent through the striped warning plate. Roll
    # the two meeting edges in dark iron with narrow worn bronze highlights.
    leaf=Image.open(ART/'reclamation-depot-v12/store-gate.webp').convert('RGBA')
    alpha=leaf.getchannel('A')
    d=ImageDraw.Draw(leaf)
    d.line((78,3,78,117),fill=(80,61,45),width=1)
    d.line((79,4,79,117),fill=(34,29,24),width=1)
    d.line((80,4,80,117),fill=(39,34,27),width=1)
    d.line((81,3,81,117),fill=(123,95,63),width=1)
    leaf.putalpha(alpha)
    leaf.save(OUT/'store-gate.webp',quality=97,method=6,exact=True)


def pack():
    # The small components share one structural sheet at every zoom. The
    # individually trimmed frames still use real world feet for depth sorting.
    OUT.mkdir(exist_ok=True)
    width=1536; rowh=x=y=0; frames=[];parts=[]
    for name,sx,sy,foot,ground,im in sorted(SAMPLES,key=lambda p:-p[-1].height):
        if x+im.width+4>width: x=0;y+=rowh;rowh=0
        ux=x+2;uy=y+2
        parts.append((im,ux,uy))
        frames.append([name,ux,uy,im.width,im.height,sx,sy,foot])
        x+=im.width+4;rowh=max(rowh,im.height+4)
    full=Image.new('RGBA',(width,y+rowh))
    for im,u,v in parts:full.paste(im,(u,v))
    full.save(OUT/'boundary.webp',quality=93,method=5,exact=True)
    Path('src/railworks-boundary.json').write_text('[\n'+',\n'.join(' '+json.dumps(a,separators=(',',':')) for a in frames)+'\n]\n')


if __name__=='__main__':
    enclose();freight_boxes();outlet();entrance_lamps();upper_barrier();store_ledge();pack();gate()
