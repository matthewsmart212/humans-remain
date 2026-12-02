"""Rebuild the vegetation-free survey from surface materials and game coordinates."""
import json
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

SCALE = 6
SIZE = (1536, 1024)
DEST = Path("public/survival/reclamation-depot-v9")
source = """
import {DEPOT_OUTLINE,DEPOT_PATHS,DEPOT_RAIL} from './src/depot-layout';
import {yardPoint,yardUnit} from './src/depot-space';
const origin=yardPoint(0,0);
const pins=line=>line.map(p=>[(p.x-origin.x)/yardUnit,(p.y-origin.y)/yardUnit]);
console.log(JSON.stringify({outline:pins(DEPOT_OUTLINE),rails:DEPOT_RAIL.map(pins),
  paths:Object.fromEntries(Object.entries(DEPOT_PATHS).map(([id,line])=>[id,pins(line)]))}));
"""
bundle = subprocess.check_output(["node_modules/.bin/esbuild", "--loader=ts", "--bundle",
                                  "--platform=node", "--format=cjs"], input=source.encode())
survey = json.loads(subprocess.check_output(["node"], input=bundle))
materials = np.array(Image.open("art-source/railworks/ground-materials.webp").convert("RGB"))
half = materials.shape[0] // 2
samples = [materials[y+5:y+half-5, x+5:x+half-5] for y,x in
           [(0,half),(0,0),(half,0),(half,half)]]
lanes = [
    (survey["paths"]["main"],32), (survey["paths"]["service"],16),
    (survey["paths"]["scrap"],17), (survey["paths"]["shaft"],13),
    ([(96,565),(165,410),(301,375),(446,315),(560,354),(670,396)],17),
    ([(170,696),(365,717),(527,676),(665,648),(928,610),(1180,561),(1380,551)],19),
    ([(1372,563),(1390,469),(1330,416),(1175,411),(993,425),(845,542),(690,575)],20),
    ([(120,704),(250,810),(460,850),(655,880),(890,838),(1125,766),(1325,683)],14),
    ([(226,258),(446,245),(677,248),(936,255),(1270,237)],18),
    ([(380,178),(560,180),(774,160),(1000,174),(1200,182)],15),
]
aprons = [
    [(103,481),(239,454),(318,517),(279,565),(110,550)],
    [(135,650),(287,639),(397,685),(371,711),(152,699)],
    [(493,455),(831,425),(910,496),(800,554),(670,589),(495,520)],
    [(1046,528),(1320,449),(1399,484),(1346,530),(1073,582)],
    [(1068,359),(1343,322),(1383,396),(1298,430),(1075,425)],
    [(243,170),(398,115),(957,95),(1205,125),(1300,168),(1164,197),(420,195)],
]
def distance(lines=(), polygons=()):
    mask = np.zeros(SIZE[::-1], np.uint8)
    for points,radius in lines:
        cv2.polylines(mask,[np.int32(points)],False,255,radius*2,cv2.LINE_8)
    for polygon in polygons:
        cv2.fillPoly(mask,[np.int32(polygon)],255)
    return cv2.distanceTransform(mask,cv2.DIST_L2,5)-cv2.distanceTransform(255-mask,cv2.DIST_L2,5)
paving = distance(lanes)
workfloor = distance(polygons=aprons)
ballast = distance([(line,11) for line in survey["rails"]])
perimeter = distance(polygons=[survey["outline"]])
def ramp(v):
    t = np.clip(v,0,1)
    return t*t*(3-2*t)
def tile(left,top,right,bottom):
    y,x = np.mgrid[top:bottom,left:right].astype(np.float32)/SCALE
    def field(d): return cv2.remap(d,x,y,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    def material(i,pitch,aspect,angle):
        # Reflect outside the art bounds so neighbouring patches meet on the same pixel.
        u=x*np.cos(angle)+y*np.sin(angle)
        v=y*np.cos(angle)-x*np.sin(angle)
        u+=1.5*np.sin(y*.047)+1.2*np.sin(x*.051+y*.025)
        v+=1.1*np.sin(x*.044)+.8*np.cos(y*.061-x*.031)
        size=samples[i].shape[0]
        return cv2.remap(samples[i],(u*(size/pitch)).astype('f'),(v*(size*aspect/pitch)).astype('f'),
                         cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101).astype('f')
    noise = 1.6*np.sin(x*.25+y*.13)+2.4*np.cos(y*.12-x*.08)+3.1*np.sin(x*.075+y*.045)
    grit=material(0,55,1.42,.17)
    stone=material(1,66,1.38,.08)
    ballast_stone=material(2,40,1.33,-.37)
    flags=material(3,44,1.35,-.09)
    grey=grit.mean(axis=2)
    erosion=(grey-100)*.09+noise
    yard=field(perimeter)
    verge=ramp((26-yard)/65)
    dirt=grit*np.array([.81,.80,.71],np.float32)+np.array([8,10,8],np.float32)
    patina=ramp(.54+.26*np.sin(x*.033+y*.014)+.22*np.cos(y*.057-x*.012)+.22*verge)
    dirt+=patina[...,None]*np.array([-10,-1,-8],np.float32)
    dirt+=verge[...,None]*np.array([-4,0,-4],np.float32)
    def mix(a,b,t):return a+(b-a)*t[...,None]
    surface=mix(dirt,flags*.85,ramp((field(workfloor)+erosion+6)/9))
    surface=mix(surface,stone*.96,ramp((field(paving)+erosion+4)/7))
    surface=mix(surface,ballast_stone*.82,ramp((field(ballast)+erosion*.48+4)/7))
    shade=1+.044*np.sin(x*.037+y*.016)+.035*np.cos(y*.041-x*.029)+.032*np.sin(x*.10+y*.051)
    alpha=ramp((yard+103+noise*1.6)/64)
    # Fade all external survey edges into the surrounding world.
    edge=np.minimum.reduce([x,y,SIZE[0]-x,SIZE[1]-y])
    alpha*=ramp((edge+noise*.65)/28)
    rgba=np.dstack([surface*shade[...,None],alpha*255]).clip(0,255).astype('uint8')
    return Image.fromarray(rgba)
DEST.mkdir(parents=True,exist_ok=True)
overview=Image.new("RGBA",SIZE)
cell=256*SCALE
for row in range(4):
    for col in range(6):
        x,y=col*cell,row*cell
        left,top=max(0,x-2),max(0,y-2)
        im=tile(left,top,min(SIZE[0]*SCALE,x+cell+2),min(SIZE[1]*SCALE,y+cell+2))
        im.save(DEST/f"ground-{col}-{row}.webp",quality=86,method=4)
        core=im.crop((x-left,y-top,x-left+cell,y-top+cell))
        overview.paste(core.resize((256,256),Image.Resampling.LANCZOS),(col*256,row*256))
overview.save(DEST/"yard.webp",quality=89,method=5)
