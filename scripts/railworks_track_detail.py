"""Repaint the fixed rails along the curves in the registered yard illustration.

Track and ballast use original game materials; the crossing adds scanned oak.
Texture coordinates follow distance along each rail, so sleepers and footplates
turn with the tight engine siding.
Coordinates passed to paint_tracks are global output texels, including gutters.
"""
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree


ART = Path("public/survival")
# The painting has perspective. Transverse gauge is narrower on a track that
# runs left-to-right; distant sleepers on the trunk are also packed closer.
TRACES = {
    "trunk": [
        (1455.2, -8.4), (1464.2, 19.0), (1473.0, 46.5), (1479.7, 74.6), (1484.6, 103.1),
        (1488.5, 131.7), (1491.4, 160.4), (1494.0, 189.1), (1496.0, 217.8), (1497.2, 246.6),
        (1497.9, 275.5), (1498.5, 304.3), (1498.4, 333.1), (1498.5, 361.9), (1498.4, 390.7),
        (1498.5, 419.5), (1498.4, 448.3), (1497.9, 477.1), (1497.1, 505.9), (1496.7, 534.8),
        (1495.8, 563.6), (1494.2, 592.3), (1492.2, 621.1), (1489.4, 649.8), (1485.9, 678.4),
        (1481.6, 706.9), (1477.4, 735.4), (1473.9, 764.0), (1471.7, 792.7), (1469.4, 821.4),
        (1467.1, 850.2), (1465.1, 878.9), (1463.6, 907.7), (1463.4, 936.5), (1464.2, 965.3),
        (1465.8, 994.1), (1468.3, 1022.8), (1468.9, 1030.0),
    ],
    "yard": [
        (71.0, 523.0), (95.0, 529.0), (118.0, 543.0), (137.0, 550.0), (194.0, 561.5),
        (259.0, 573.7), (325.0, 586.0), (390.0, 599.0), (413.0, 604.1), (431.3, 606.4),
        (459.4, 612.7), (487.8, 617.7), (516.4, 621.4), (545.1, 623.7), (573.9, 625.1),
        (602.7, 626.0), (631.6, 625.1), (660.3, 626.5), (689.1, 626.8), (717.9, 626.1),
        (746.7, 625.4), (775.5, 624.3), (804.3, 623.3), (833.1, 621.9), (861.9, 621.7),
        (890.7, 620.9), (915.0, 620.7), (935.0, 621.7), (958.0, 624.3), (982.0, 628.9),
        (1005.4, 630.6), (1034.1, 633.3), (1062.8, 635.1), (1091.6, 636.7), (1120.4, 638.3),
        (1149.1, 640.0), (1177.9, 642.0), (1206.6, 644.4), (1235.3, 647.1), (1263.9, 650.7),
        (1307.0, 657.0), (1326.0, 661.9), (1348.6, 667.6), (1376.0, 676.6), (1402.8, 687.4),
        (1427.8, 701.7), (1448.9, 721.5), (1462.0, 743.0), (1468.0, 761.0), (1471.2, 777.0),
        (1471.4, 790.0),
    ],
    "engine": [
        (787.0, 623.9), (806.0, 623.1), (816.0, 621.6), (841.8, 607.7), (866.6, 594.9),
        (893.6, 584.2), (919.9, 571.2), (944.2, 554.3), (965.4, 532.0), (979.1, 504.9),
        (992.8, 482.6), (1010.0, 466.4), (1033.0, 451.6), (1058.8, 439.6), (1085.8, 429.7),
        (1113.2, 420.6), (1139.9, 409.0), (1151.0, 403.0), (1166.0, 392.9),
    ],
    "dispatch": [
        (912.0, 620.4), (937.0, 619.4), (957.0, 617.5), (977.0, 615.0), (1000.0, 612.0),
        (1022.0, 608.4), (1060.0, 602.2), (1103.0, 594.4), (1152.0, 584.0), (1213.0, 570.5),
        (1263.0, 558.2), (1307.0, 547.7), (1332.0, 542.1),
    ],
    "west_points": [
        (413.4, 586.8), (428.0, 590.8), (441.2, 596.8), (455.0, 605.3), (470.0, 613.5),
    ],
}
PARENT = {"yard":"trunk", "engine":"yard", "dispatch":"yard", "west_points":"yard"}


def fade(t):
    t = np.clip(t, 0, 1)
    return t*t*(3-2*t)


def smooth_trace(pins):
    points = np.asarray(pins, dtype=float)
    chord = np.r_[0., np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
    spline = CubicSpline(chord, points, axis=0)
    stations = np.linspace(0, chord[-1], int(chord[-1]*2)+1)
    path = spline(stations)
    tangent = spline(stations, 1)
    tangent /= np.linalg.norm(tangent, axis=1)[:,None]
    normal = np.c_[-tangent[:,1], tangent[:,0]]
    arc = np.r_[0.,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]
    gauge = np.hypot(normal[:,0]*(12.15+.0043*path[:,1]),normal[:,1]*8.0)
    # The camera foreshortens sleeper spacing more strongly along Y than X.
    pitch = np.hypot(tangent[:,0]*9.25,tangent[:,1]*(6.55+.0018*path[:,1]))
    ties = np.r_[0.,np.cumsum(np.diff(arc)/((pitch[1:]+pitch[:-1])*.5))]
    return dict(path=path, tangent=tangent, normal=normal, gauge=gauge,
                pitch=pitch, ties=ties, spatial=cKDTree(path))


@lru_cache(maxsize=1)
def materials():
    traces = {name:smooth_trace(pins) for name,pins in TRACES.items()}
    for name,parent in PARENT.items():
        traces[name]["separation"] = traces[parent]["spatial"].query(traces[name]["path"])[0]
    track = np.asarray(Image.open(ART/"reclamation-depot-v1/track.webp").convert("RGBA"))
    stone = np.asarray(Image.open(ART/"reclamation-depot-v2/rail-ballast.webp").convert("RGB"))
    timber = np.asarray(Image.open("art-source/railworks/crossing-timber.webp").convert("RGB"))
    return traces, track, stone, timber


def sample(texture, u, v, wrap=False):
    h,w = texture.shape[:2]
    x = np.floor(u).astype("int32")
    y = np.floor(v).astype("int32")
    dx = (u-x)[:,None]; dy = (v-y)[:,None]
    a = x%w if wrap else x.clip(0,w-1)
    b = (x+1)%w if wrap else (x+1).clip(0,w-1)
    y0,y1 = y%h,(y+1)%h
    upper = texture[y0,a]*(1-dx)+texture[y0,b]*dx
    lower = texture[y1,a]*(1-dx)+texture[y1,b]*dx
    return upper*(1-dy)+lower*dy


def coordinates(trace, size, box, scale):
    path = trace["path"]
    x0,y0,x1,y1 = np.asarray(box)/scale
    close = ((path[:,0]>=x0-22)&(path[:,0]<=x1+22)&
             (path[:,1]>=y0-22)&(path[:,1]<=y1+22))
    if not close.any():
        return None
    indices = np.flatnonzero(close)
    mask = Image.new("L", size)
    pen = ImageDraw.Draw(mask)
    # Parts of a curved route can visit a tile twice.
    for run in np.split(indices, np.flatnonzero(np.diff(indices)>1)+1):
        side = trace["normal"][run]*23
        outline = np.vstack([path[run]+side,(path[run]-side)[::-1]])
        pen.polygon(list(map(tuple,(outline-[x0,y0])*scale)),fill=255)
    rows, cols = np.nonzero(mask)
    if not len(rows):
        return None
    xy = (np.c_[cols+box[0],rows+box[1]]+.5)/scale
    idx = trace["spatial"].query(xy)[1]
    delta = xy-path[idx]
    distance = (delta*trace["normal"][idx]).sum(axis=1)
    ahead = (delta*trace["tangent"][idx]).sum(axis=1)
    return rows, cols, dict(x=xy[:,0], y=xy[:,1], d=distance,
                           idx=idx, tie=trace["ties"][idx]+ahead/trace["pitch"][idx],
                           gauge=trace["gauge"][idx])


def protection(size, box, scale):
    # The pier, rail stops and shed mouth occlude the surveyed line.
    polygons = [
        [(1298,615),(1319,608),(1334,627),(1328,686),(1294,690)],
        [(48,516),(82,502),(91,516),(78,533),(51,538)],
        [(1144,390),(1179,391),(1190,353),(1148,351)],
        [(1331,539),(1344,539),(1348,559),(1338,553)],
    ]
    im=Image.new("L",size,255)
    pen=ImageDraw.Draw(im)
    for polygon in polygons:
        points=np.asarray(polygon)*scale-np.asarray(box[:2])
        pen.polygon(list(map(tuple,points)),fill=0)
    return np.asarray(im)


def deck_inlays(result,box,scale,wood):
    # At-grade access planks sit on the sleepers and below the running heads.
    # Their weathered oak fibres run with the tracks. Countersunk bolts anchor
    # the transverse ends of each panel; a narrow groove clears the flanges.
    decks=[
        [(616,621),(687,618),(685,633),(615,637)],
        [(802,618),(849,614),(859,623),(853,627),(806,631)],
    ]
    for polygon in decks:
        vertices=np.asarray(polygon)
        lo=np.maximum(np.min(vertices,axis=0)*scale,box[:2])
        hi=np.minimum((np.max(vertices,axis=0)+1)*scale,box[2:])
        if np.any(hi<=lo):continue
        shape=tuple(hi-lo)
        mask=Image.new("L",shape)
        ImageDraw.Draw(mask).polygon(list(map(tuple,vertices*scale-lo)),fill=255)
        rows,cols=np.nonzero(mask)
        x=(cols+lo[0]+.5)/scale
        y=(rows+lo[1]+.5)/scale
        along=x-polygon[0][0]
        width=y-polygon[0][1]+along*.05
        u=along*13+47
        v=width*19+127
        pigment=sample(wood,u,v,True)
        shade=1+.08*np.sin(width*1.8)+.04*np.cos(along*.13)
        board=np.clip((pigment*[1.42,1.34,1.18]+[13,11,8])*shade[:,None],0,255)
        joint=(along+np.floor(width/3)*9)%22
        breakline=fade((.18-np.minimum(joint,22-joint))/.16)
        board*=1-breakline[:,None]*.60
        bolt=np.hypot(np.minimum(abs(joint-1.2),abs(joint-20.8)),
                      (width+.7)%3-1.5)
        iron=fade((.31-bolt)/.13)[:,None]
        board+=([53,50,43]-board)*iron
        result[rows+lo[1]-box[1],cols+lo[0]-box[0],:3]=board.clip(0,255).astype("uint8")


def paint_tracks(image, box, scale, *, omit=()):
    """Return the tile with UV-mapped sleepers, switches and rails in-place on the survey."""
    traces, track, stone, timber = materials()
    overlays={}
    for name,trace in traces.items():
        if name in omit:
            continue
        mapped=coordinates(trace,image.size,box,scale)
        if mapped is not None:
            overlays[name]=mapped
    if not overlays:
        return image
    keep=protection(image.size, box, scale)
    result=np.asarray(image.convert("RGBA")).copy()
    for name,(rows,cols,coords) in overlays.items():
        d=coords["d"]; gauge=coords["gauge"]; x=coords["x"]; y=coords["y"]
        # Crushed reddish aggregate is darker directly below a steel flange
        # and is scattered irregularly outside the timber ends.
        pebbles=sample(stone,x*7.4+y*.7,y*9.15-x*.32,True)
        relief=(pebbles.mean(axis=1)-65)/32
        halfbed=gauge*.89+3.2+1.1*relief+.65*np.sin(x*.18+y*.13)
        opacity=fade((halfbed-np.abs(d))/2.35)*keep[rows,cols]/255
        if name in PARENT:
            # A turnout has one shared bed. A siding enters it tangentially.
            opacity*=fade(traces[name]["separation"][coords["idx"]]/(gauge*.6))
        bed=pebbles*np.array([.94,.83,.77])+[5,4,3]
        target=result[rows,cols,:3]
        result[rows,cols,:3]=(target+(bed-target)*opacity[:,None]).clip(0,255)
    # Two passes place all timbers and plates beneath all steel, even where a
    # switch crosses another ribbon. Taper the point rail into the stock rail.
    for rails in (False,True):
        if rails:
            deck_inlays(result,box,scale,timber)
        for name,(rows,cols,c) in overlays.items():
            g,t,d=c["gauge"],c["tie"],c["d"]
            u=112+d*113/g
            v=(t/4%1)*track.shape[0]
            on_rail=fade((10.2-np.minimum(np.abs(u-55),np.abs(u-168)))/2)
            if not rails:
                u=np.where((np.floor(t/4).astype(int)%2==1)&(on_rail<.02),223-u,u)
            tex=sample(track,u,v)
            light=1+.035*np.sin(c["x"]*.027+c["y"]*.018)
            rgb=(tex[:,:3]*light[:,None])*[1.08,1.05,.99]+[5,4,3]
            a=tex[:,3]/255*(on_rail if rails else 1-on_rail)*keep[rows,cols]/255
            a*=fade((g*.99-np.abs(d))/.55)
            if name in PARENT:
                separation=traces[name]["separation"][c["idx"]]
                if rails:
                    a*=fade(separation/(g*.15))
                else:
                    a*=fade((separation/g-.58)/.75)
            if rails:
                # Short staggered expansion joints with a dark oxidised cut
                # appear in the running surface at the standard panel length.
                phase=((t+(d>0)*5.25+.35)%13)
                notch=1-fade(np.minimum(phase,13-phase)/.065)
                rgb*=1-.6*notch[:,None]
            target=result[rows,cols,:3]
            result[rows,cols,:3]=(target+(rgb-target)*a[:,None]).clip(0,255)
    return Image.fromarray(result)
