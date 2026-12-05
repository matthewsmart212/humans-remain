#!/usr/bin/env python3
"""Paint leg cycles into the shared Walker's measured frame-5 carry pose.

All cells preserve the source atlas foot anchor and grip measurements. The
layer junction follows the chassis, keeping painted wrist armor in front of
the hips. Each runtime cell is one transparent full-body sprite.
"""
from pathlib import Path
from PIL import Image
import math
root = Path(__file__).resolve().parents[1] / 'public/survival/reclamation-robot-yard'
base = Image.open(root / 'residents-scrap-walker-v3.webp').convert('RGBA')
cell = 256
tile = 192
result = Image.new('RGBA', (4 * tile, 5 * tile))
# North-facing fists extend high above this blend; front-facing gauntlets
# reach down beside the hips and must remain on the upper segment.
hips = [144, 143, 145, 145, 143]
side_gates = [(76,173,67,195),(77,154,65,156),(101,164,42,196),(78,150,77,183),(70,164,60,173)]
fists = [(263,200), (92,226), (337,177), (275,130), (257,96)]

def smooth(a, b, x):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)

def sprite(row, col):
    return base.crop((col*cell, row*cell, (col+1)*cell, (row+1)*cell))

for row in range(5):
    posed = sprite(row,5)
    fist_x,fist_y = (n*cell/384 for n in fists[row])
    for frame in range(4):
        foot = sprite(row,frame)
        c = Image.new('RGBA', (cell,cell))
        a,b,out = posed.load(),foot.load(),c.load()
        for y in range(34,219):
            for x in range(14,255):
                # The curved abdominal plate is above the gait layer, with a
                # slight shoulder/arm recess at either side of the hip joint.
                seam = hips[row] + 11*(1-min(1, abs(x-131)/43))
                leg = smooth(seam-6,seam+10,y)
                dx,dy = (x-fist_x)/19,(y-fist_y)/21
                gasket = 1-smooth(.65,1.20,math.hypot(dx,dy))
                # The swinging fists in the walk cell are not legs. Limit
                # the lower layer to the shin silhouette at the junction.
                l0,r0,l1,r1=side_gates[row]
                if row==1 and frame==0:
                    r1=177
                gate=smooth(169 if row!=2 else 174,185,y)
                left=l0+(l1-l0)*gate
                right=r0+(r1-r0)*gate
                knee=smooth(left-3,left,x)*(1-smooth(right,right+2,x))
                weight_upper=max(1-leg,gasket)
                weight_lower=leg*knee*(1-gasket)
                pa,pb=a[x,y],b[x,y]
                oa,ob=pa[3]*weight_upper,pb[3]*weight_lower
                weight=oa+ob
                if weight:
                    out[x,y]=tuple(round((pa[k]*oa+pb[k]*ob)/weight) for k in range(3))+(min(255,round(weight)),)
        # Tiny transparent islands from overlapping swing armor are not part
        # of the body. Keep the one joined painted chassis.
        visited=set()
        for y in range(34,219):
            for x in range(14,255):
                if (x,y) in visited or out[x,y][3]<25:
                    continue
                points=[(x,y)]
                visited.add((x,y))
                for px,py in points:
                    for nx,ny in ((px-1,py),(px+1,py),(px,py-1),(px,py+1)):
                        if 0<=nx<256 and 0<=ny<256 and (nx,ny) not in visited and out[nx,ny][3]>=25:
                            points.append((nx,ny))
                            visited.add((nx,ny))
                if len(points)<122:
                    for px,py in points: out[px,py]=(0,0,0,0)
        result.alpha_composite(c.resize((tile,tile),Image.Resampling.LANCZOS),(frame*tile,row*tile))
result.save(root / 'residents-walker-carry.webp', quality=92, alpha_quality=100, method=6)
