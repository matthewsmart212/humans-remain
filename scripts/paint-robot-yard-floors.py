"""Rebuild the robot yard's registered overview and walking-resolution ground pages."""
from pathlib import Path
import json
import re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/survival/reclamation-robot-yard"
SOURCE = ROOT / "art-source/railworks"
SCALE, CELL = 4, 256
SIZE = (1536, 1024)
GUTTER = 2

def polygon(points, blur=0):
    image = Image.new("L", SIZE)
    ImageDraw.Draw(image).polygon(points, fill=255)
    return image.filter(ImageFilter.GaussianBlur(blur)) if blur else image

# These masks nest inside the stone lips, newel posts, railings and stair landings.
upper = [(343,108),(390,87),(458,72),(532,66),(610,63),(925,63),(1000,67),
         (1076,74),(1139,91),(1190,112),(1234,143),(1262,180),(1265,197),
         (1257,215),(1237,232),(1211,242),(1172,249),(1134,250),(810,249),
         (807,225),(787,225),(784,249),(709,249),(710,225),(687,225),(683,237),
         (349,237),(310,230),(284,220),(300,193),(315,163),(331,126)]
middle = [(282,243),(318,282),(353,288),(678,288),(675,321),(700,322),
          (701,317),(783,317),(785,324),(807,324),(808,290),(1147,292),
          (1202,282),(1241,269),(1263,252),(1284,223),(1290,211),(1298,243),
          (1306,278),(1306,300),(1297,324),(1283,343),(1262,359),(1242,375),
          (1217,388),(1189,397),(1160,400),(1080,399),(1060,385),(1038,385),
          (1026,401),(1000,410),(982,414),(949,414),(945,399),(928,399),
          (925,415),(588,409),(586,395),(565,395),(559,411),(488,411),
          (486,392),(464,392),(460,407),(299,408),(274,392),(251,372),
          (242,350),(242,328),(250,302),(266,273)]
paving = np.maximum(np.asarray(polygon(upper, 2.4)), np.asarray(polygon(middle, 2.4)))
survey = (ROOT / "src/yard-shell-collision.ts").read_text().split("const perimeter:Station[] = [",1)[1].split("];",1)[0]
stations = [list(map(int, p.split(","))) for p in re.findall(r"\[([\d,]+)\]", survey)]
perimeter = [((p[0]+p[2])/2,(p[1]+p[3])/2) for p in stations]
# Carry the yard earth between the open piers and a short way down the rail approach.
soil = polygon(perimeter + [(1418,866),(1440,920),(1447,960),(1423,963),(1390,930),(1366,895)], .7)
shell = Image.open(ROOT / "public/survival/reclamation-walls-v1/yard-overview.webp").getchannel("A")
under_wall = np.asarray(shell.filter(ImageFilter.MinFilter(11)), dtype=float)/255


def field(seed, size):
    """Low-frequency variations have the same coordinates on both sides of a page."""
    rng = np.random.default_rng(seed)
    b = Image.fromarray(rng.integers(0,256,size=(size,round(size*1.5)),dtype=np.uint8))
    return np.asarray(b.resize(SIZE,Image.Resampling.BICUBIC),dtype=np.float32)/255

broad, wear, fine = field(5,13),field(16,38),field(9,94)
yy,xx = np.mgrid[:SIZE[1],:SIZE[0]]
# Soften the transition only around the opening. Exposed patches of meadow
# break up the edges of the track bed as it leaves the worked ground.
gate = np.clip((xx-1270)/55,0,1) * np.clip((yy-770)/53,0,1)
soft_soil = np.asarray(soil.filter(ImageFilter.GaussianBlur(13)),dtype=float)/255
mixed_edge = 4*soft_soil*(1-soft_soil)
soft_soil = np.clip(soft_soil + (.36*(wear-.5)+.19*(fine-.5))*mixed_edge,0,1)
earth = (np.asarray(soil)*(1-gate) + soft_soil*255*gate)*(1-under_wall)
earth *= np.clip((1536-xx)/74,0,1)
# Grass survives beside the foundations, walls and on a few islands in the mud.
grass = np.zeros_like(wear)
for cx,cy,rx,ry,weight in [(1180,523,290,86,1.25),(1430,675,97,235,.85),
    (113,544,100,190,1.1),(109,813,160,105,.85),(357,896,200,53,.85),
    (1010,907,245,74,1.08),(739,597,87,49,.72),(601,662,42,37,.7),
    (424,481,143,44,.7),(768,473,235,66,.4)]:
    grass += weight*np.exp(-((xx-cx)/rx)**2-((yy-cy)/ry)**2)
grass = np.clip((grass + (broad-.45)*.7 + (wear-.5)*.69 + (fine-.5)*.36-.35)*1.8,0,1)
apron = np.asarray(polygon([(605,776),(658,681),(745,630),(832,607),(1033,616),
    (1108,609),(1252,611),(1333,640),(1384,707),(1367,750),(1301,775),(1131,786),
    (1014,780),(908,790),(766,781),(708,786)],15),dtype=float)/255
apron = np.clip((apron + (wear-.5)*.64 + (broad-.5)*.31 + (fine-.5)*.28-.36)*1.65,0,1)
textures = {name:np.asarray(Image.open(SOURCE / ("yard-"+name+".webp")).convert("RGB"))
            for name in ("terrace-cobblestones","rail-yard-earth","crane-apron","perimeter-meadow")}

def sample(texture, x, y, density, bend):
    # Overlap opposite borders rather than reflecting puddles or grass clumps
    # about a visible axis. The warp and transition are continuous between pages.
    im = textures[texture]
    px = x*density + bend*(9*np.sin(y*.021+x*.009) + 5*np.cos(x*.037-y*.011))
    py = y*density + bend*(8*np.sin(x*.021+y*.013) + 6*np.cos(y*.033+x*.007))
    def axis(coord, extent):
        overlap=112
        period=extent-overlap
        index=np.rint(coord).astype(int)%period
        t=np.clip(index/overlap,0,1)
        return index, (index+period).clip(max=extent-1), (t*t*(3-2*t))[:,:,None]
    ix,jx,wx=axis(px,im.shape[1])
    iy,jy,wy=axis(py,im.shape[0])
    return (im[iy,ix]*wx + im[iy,jx]*(1-wx))*wy + (im[jy,ix]*wx + im[jy,jx]*(1-wx))*(1-wy)

def sampled_map(arr, x, y):
    # Bilinear reconstruction avoids stepping the fine feather at walking zoom.
    a,b=np.floor(x).astype(int),np.floor(y).astype(int)
    dx,dy=x-a,y-b
    c,d=np.minimum(a+1,SIZE[0]-1),np.minimum(b+1,SIZE[1]-1)
    return ((1-dy)*((1-dx)*arr[b,a]+dx*arr[b,c])+dy*((1-dx)*arr[d,a]+dx*arr[d,c]))

def tread_marks():
    from scipy.interpolate import PchipInterpolator
    trace=np.array([(617,362),(643,382),(693,393),(748,391),(798,378),(849,362),(914,358),(951,366)])
    distance=np.r_[0,np.cumsum(np.linalg.norm(np.diff(trace,axis=0),axis=1))]
    path=PchipInterpolator(distance,trace)
    marks=[]
    for i,station in enumerate(np.arange(5,distance[-1]-2,15)):
        point=path(station)
        tangent=path.derivative()(station)
        tangent/=np.linalg.norm(tangent)
        normal=np.array([-tangent[1],tangent[0]])
        centre=point+normal*(1 if i%2 else -1)*2.9
        marks.append((centre,tangent,normal,.59-.26*station/distance[-1]))
    return marks

footprints=tread_marks()

def boot_wear(x,y):
    ink=np.zeros_like(x)
    for (cx,cy),(dx,dy),(nx,ny),opacity in footprints:
        if cx<x.min()-10 or cx>x.max()+10 or cy<y.min()-10 or cy>y.max()+10:
            continue
        along=(x-cx)*dx+(y-cy)*dy
        across=(x-cx)*nx+(y-cy)*ny
        toe=((along-1.9)/4.9)**4+(across/2.65)**4
        heel=((along+4)/1.9)**4+(across/2.2)**4
        edge=np.clip((1-np.minimum(toe,heel))*2.4,0,1)
        breaks=.78+.22*np.sin(along*3.2+np.sign(across)*across*2.4)
        ink+=edge*breaks*opacity
    return ink

def pixels(layer,x,y,alpha):
    broad_here=sampled_map(broad,x,y)
    if layer=="paving":
        rgb=sample("terrace-cobblestones",x,y,3.7,1.1)
        rgb = rgb*np.array([.88,.94,1.03]) + [9,10,12]
        rgb *= (.94+.12*broad_here[:,:,None])*(1-boot_wear(x,y)[:,:,None])
    else:
        rgb=sample("rail-yard-earth",x,y,2.9,1.75)
        for name,mask,density,bend in [("perimeter-meadow",grass,2.65,1.2),("crane-apron",apron,2.4,.55)]:
            w=sampled_map(mask,x,y)[:,:,None]
            rgb=rgb*(1-w)+sample(name,x,y,density,bend)*w
        rgb = rgb*np.array([.95,.98,1.07])+[3,4,5]
        rgb *= (.90+.19*broad_here[:,:,None])
    # Lamplight catches individual high points of the cobbles and the wet,
    # scuffed gantry apron; gaps in the slabs retain their contact shadows.
    cx,cy,rx,ry = (623,372,39,17) if layer=="paving" else (876,735,46,18)
    glow=np.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)
    grain=np.clip((rgb.mean(axis=2)-33)/88,0,1)
    light=glow*(.3+grain*.8)
    rgb+=light[:,:,None]*np.array([66,33,6])
    if layer=="earth":
        glint=np.exp(-((x-876)/19)**2-((y-746)/4.1)**2)
        ripples=np.maximum(0,np.cos(y*3.2+np.sin(x*.13)*1.1))**3
        rgb+=(glint*grain*ripples)[:,:,None]*[88,58,19]
    rgba=np.dstack((np.clip(rgb,0,255),sampled_map(alpha,x,y))).astype(np.uint8)
    return Image.fromarray(rgba)

frames={}
for layer,mask in [("earth",earth),("paving",paving)]:
    base="yard-floor-"+layer
    overview=Image.new("RGBA",SIZE)
    pages=[]
    for row in range(SIZE[1]//CELL):
        for col in range(SIZE[0]//CELL):
            u,v=col*CELL,row*CELL
            if mask[v:v+CELL,u:u+CELL].max()<1: continue
            left,top=max(0,u*SCALE-GUTTER),max(0,v*SCALE-GUTTER)
            right,bottom=min(SIZE[0]*SCALE,(u+CELL)*SCALE+GUTTER),min(SIZE[1]*SCALE,(v+CELL)*SCALE+GUTTER)
            gy,gx=np.mgrid[top:bottom,left:right].astype(np.float32)/SCALE
            image=pixels(layer,gx,gy,mask)
            sx,sy=u*SCALE-left,v*SCALE-top
            image.save(OUT/(f"{base}-{col}-{row}.webp"),quality=86,method=4)
            inside=image.crop((sx,sy,sx+CELL*SCALE,sy+CELL*SCALE)).resize((CELL,CELL),Image.Resampling.LANCZOS)
            overview.paste(inside,(u,v))
            pages.append([col,row,sx,sy])
    bounds=overview.getchannel("A").getbbox()
    overview.crop(bounds).save(OUT/(base+".webp"),quality=89,method=5)
    frames[layer]={"bounds":list(bounds),"pages":pages}
(ROOT/"src/robot-yard-floor-pages.json").write_text(json.dumps(frames,indent=1)+"\n")

# The timber panels fit between and outside the running heads so both rails
# stay continuous through the crossing. The skew follows the service path.
def crossing():
    px=8
    h,w=31*px,82*px
    y,x=np.mgrid[:h,:w]/px
    across=x+.28*(y-15.5)
    inside=np.minimum(36-abs(across-41),15-abs(y-15.5))
    rail_gap=abs(abs(y-15.5)-6.55)-1.65
    face=np.minimum(rail_gap,inside)
    texture=np.asarray(Image.open(SOURCE/"crossing-timber.webp").convert("RGB"))
    boards=texture[np.int32(across*10)%768,np.int32(y*11+42)%768].astype(float)
    light=.91+.12*(across/6%1)+.12*(y<14)
    shade=1-np.clip(.55-(across%6),0,.55)
    rgba=np.dstack((np.clip(boards*(light*shade)[:,:,None]+5,0,255),255*np.clip(face*4,0,1))).astype(np.uint8)
    im=Image.fromarray(rgba)
    pins=ImageDraw.Draw(im)
    for row in [4,12,19,27]:
        for col in range(9,77,12):
            cx=int((col-.28*(row-15.5))*px)
            pins.ellipse((cx-3,row*px-2,cx+3,row*px+3),fill=(48,41,35,245))
    im.save(OUT/"crossing-deck.webp", quality=92)
crossing()

# Downsample heavily minified art before GPU upload. Accentuate only the
# burnished rail crowns, which otherwise occupy a fraction of an overview pixel.
def overview_track():
    rail=np.array(Image.open(OUT/"rail-and-ballast.webp").convert("RGBA"))
    x=np.arange(rail.shape[1])
    # The 890-pixel sleeper bed has 352 source pixels of graded ballast on each side.
    scale=rail.shape[1]/(890+2*352)
    head=sum(np.exp(-((x-(source+352)*scale)/(16*scale))**2) for source in (247,645))
    rgb=rail[:,:,:3].astype(float)
    rgb+=(208-rgb)*head[None,:,None]*.74
    rail[:,:,:3]=rgb.clip(0,255).astype("uint8")
    Image.fromarray(rail).resize((104,84),Image.Resampling.LANCZOS).save(OUT/"rail-survey.webp",lossless=True)
    Image.open(OUT/"crossing-deck.webp").resize((90,34),Image.Resampling.LANCZOS).save(OUT/"crossing-survey.webp",lossless=True)
overview_track()
