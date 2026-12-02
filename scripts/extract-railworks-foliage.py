"""Separate the living vegetation in the registered four-texel Railworks painting.

Run from the repository root. An optional filename receives the survey-sized
clearance mask for rebuilding the unoccupied terrain behind the leaves.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, maximum_filter

SCALE = 4
ARCHIVE = Path("public/survival/reclamation-depot-v8")
OUTPUT = Path("public/survival/reclamation-depot-v11")
# Roots, traced crown outlines and the exposed trunk below each crown. Trees
# on the north boundary retain the painter's original fade into the world.
trees = [
    ((69,896), [(11,839),(19,785),(40,770),(48,739),(68,711),(81,715),(89,735),(109,744),(120,779),(137,791),(120,851),(88,848),(69,856),(43,843),(24,855)],
     [(37,805),(50,811),(66,836),(65,802),(72,794),(75,835),(97,815),(116,810),(96,826),(77,847),(76,879),(81,895),(72,900),(54,898),(64,876),(64,848)]),
    ((148,979), [(98,928),(100,902),(116,881),(124,867),(153,855),(170,866),(182,881),(194,898),(186,928),(171,949),(143,941),(116,953)],
     [(120,909),(141,929),(144,897),(153,898),(151,939),(178,916),(154,944),(153,969),(159,978),(143,985),(136,980),(143,968),(143,942)]),
    ((1072,998), [(1010,940),(1008,901),(1027,876),(1046,854),(1068,837),(1084,851),(1103,863),(1116,886),(1127,899),(1119,943),(1096,961),(1071,953),(1044,963)],
     [(1031,910),(1065,942),(1064,901),(1073,904),(1076,936),(1104,915),(1081,948),(1080,985),(1087,997),(1072,1003),(1057,998),(1065,986),(1066,951)]),
    ((1264,916), [(1196,855),(1203,814),(1220,786),(1239,761),(1257,751),(1278,769),(1297,782),(1305,808),(1323,830),(1318,859),(1292,871),(1264,858),(1230,881)],
     [(1210,827),(1238,852),(1236,825),(1242,820),(1245,855),(1249,906),(1241,915),(1236,901),(1233,860),(1218,847),(1236,854),(1259,873),(1256,832),(1262,804),(1267,812),(1266,861),(1282,838),(1304,819),(1280,856),(1271,874),(1272,899),(1280,913),(1266,923),(1252,918),(1259,900),(1258,874),(1240,858)]),
    ((22,337), [(0,239),(12,227),(28,239),(45,254),(46,285),(30,301),(6,293),(0,305)],
     [(1,270),(20,301),(19,281),(25,282),(23,304),(40,284),(27,309),(25,327),(29,338),(15,340),(19,325),(17,304)]),
    ((76,136), [(0,0),(143,0),(143,50),(131,73),(104,73),(94,88),(66,88),(57,105),(36,112),(8,98),(0,93)],
     [(24,70),(48,93),(51,58),(56,65),(57,103),(58,123),(65,139),(47,143),(49,128),(48,104),(35,88),(48,95),(76,91),(79,58),(72,12),(78,0),(89,0),(83,44),(92,70),(120,42),(128,37),(99,77),(89,93),(89,124),(98,135),(76,141),(69,133),(79,120),(80,95)]),
    ((630,60), [(577,0),(673,0),(664,19),(650,38),(613,33),(600,46),(583,35)],
     [(599,0),(612,0),(616,30),(622,44),(625,18),(636,0),(646,0),(640,23),(635,46),(636,63),(614,60),(612,46),(600,24)]),
    ((1305,52), [(1261,0),(1340,0),(1331,28),(1313,32),(1283,30)],
     [(1291,0),(1299,0),(1304,23),(1308,0),(1315,0),(1309,29),(1309,46),(1313,54),(1297,54),(1302,43),(1301,26)]),
    ((1386,59), [(1338,0),(1419,0),(1421,14),(1403,24),(1375,24),(1354,28)],
     [(1354,0),(1366,0),(1368,40),(1373,50),(1357,55),(1355,43),(1357,29),(1353,13),(1379,27),(1388,0),(1400,0),(1393,32),(1391,49),(1399,63),(1375,64),(1382,48),(1381,32)]),
    ((1351,1005), [(1311,954),(1310,917),(1326,891),(1346,881),(1364,893),(1374,915),(1385,944),(1372,970),(1349,963),(1326,981)],
     [(1327,929),(1346,949),(1348,923),(1354,927),(1353,948),(1373,926),(1355,955),(1356,987),(1357,1008),(1346,1009),(1349,991),(1347,955)]),
]
# Low fronds and broadleaf clumps have irregular margins and a single crown
# rooted in each ellipse. Positions are in the original 1536 x 1024 survey.
shrubs = [
    (0,123,35,48),(105,97,77,60),(0,176,32,40),(119,228,64,43),
    (194,0,89,67),(301,0,57,52),(350,0,70,60),(481,13,49,40),
    (690,0,72,36),(962,0,49,30),(1015,0,70,34),(1110,7,74,50),
    (1393,22,62,66),(1352,127,59,52),(1372,195,66,52),
    (1511,119,25,70),(1510,682,26,51),(1500,822,36,66),(1498,895,38,85),
    (0,686,30,42),(1,829,54,52),(159,812,51,44),(25,951,73,45),
    (203,874,37,38),(202,901,61,44),(296,939,78,60),(377,973,51,45),
    (426,985,48,36),(385,876,70,42),(513,890,53,35),(846,977,49,35),
    (888,889,88,50),(978,950,42,36),(1106,917,84,69),(1117,815,48,40),
    (1187,963,45,43),(1269,889,61,43),(1273,974,64,46),(1395,970,42,42),
    (1360,749,83,64),(1313,712,43,41),(1327,799,42,40),
]


def survey_image():
    canvas = Image.new("RGBA", (1536*SCALE, 1024*SCALE))
    for row in range(4):
        for col in range(6):
            with Image.open(ARCHIVE / f"ground-{col}-{row}.webp") as tile:
                x, y = 2*int(col>0), 2*int(row>0)
                canvas.paste(tile.crop((x,y,x+1024,y+1024)), (col*1024,row*1024))
    return canvas


def extract(image, box, crown, stem, root):
    x,y,r,b = box
    pic = image.crop(tuple(v*SCALE for v in box))
    rgb = np.asarray(pic.convert("RGB"), dtype="f")
    red,green,blue = rgb.transpose(2,0,1)
    # Leaf ridges are greener, brighter and locally sharper than the umber
    # soil behind them. A soft matte keeps the fine twigs between leaflets.
    falloff = Image.new("L", pic.size)
    pen = ImageDraw.Draw(falloff)
    poly = lambda shape: [((u-x)*SCALE,(v-y)*SCALE) for u,v in shape]
    if crown:
        pen.polygon(poly(crown), fill=255)
    else:
        pen.ellipse((0,0,pic.width-1,pic.height-1), fill=255)
    guide = gaussian_filter(np.asarray(falloff).astype("f")/255, 2.3*SCALE)
    hue = green - (.75*red + .25*blue)
    score = np.maximum(hue*1.3 + .12*(green-65), (green-86)*.47)
    tone = np.clip((score+1)/8,0,1)
    tone = maximum_filter(tone, size=5)
    alpha = guide*gaussian_filter(tone, .86)
    if stem:
        body = Image.new("L",pic.size)
        ImageDraw.Draw(body).polygon(poly(stem), fill=255)
        extra = {
            (1264,916):[
                [(1282,827),(1291,843),(1292,825),(1294,828),(1292,854),(1302,842),(1304,842),(1292,859),(1288,880),(1287,888),(1290,894),(1284,899),(1279,895),(1282,885),(1284,866),(1285,853)],
                [(1234,855),(1242,876),(1245,897),(1250,909),(1245,912),(1238,913),(1238,902),(1235,881)]],
            (76,136):[[(42,87),(55,99),(60,112),(60,125),(64,136),(56,140),(49,137),(51,124),(49,105)]]
        }
        for shape in extra.get(root,[]):
            ImageDraw.Draw(body).polygon(poly(shape),fill=255)
        alpha = np.maximum(alpha, gaussian_filter(np.asarray(body).astype("f")/255,1.1))
    # Keep adjoining stone, wall caps and wire in the terrain layer. The
    # clipped north birches disappear behind the coping at these coordinates.
    exclusions = {
        (1381,173):[[(1350,124),(1379,124),(1414,168),(1414,179),(1393,168)]],
        (1147,52):[[(1110,42),(1131,39),(1138,45),(1134,56),(1110,65)],
                   [(1135,49),(1185,44),(1187,58),(1132,68)]],
        (630,60):[[(605,60),(618,54),(624,51),(632,49),(644,50),(649,69),(605,70)]],
        (1351,1005):[[(1356,891),(1378,893),(1391,908),(1377,912),(1361,906)]],
        (151,266):[[(171,242),(183,243),(183,272),(156,270)]],
        (184,851):[[(151,831),(169,827),(174,833),(161,853),(151,855)]],
    }
    knockout=Image.new("L",pic.size,255)
    for shape in exclusions.get(root,[]):
        ImageDraw.Draw(knockout).polygon(poly(shape),fill=0)
    alpha *= gaussian_filter(np.asarray(knockout).astype("f")/255,1.4)
    # Keep the edge fade from the off-world side of the painting.
    alpha *= np.asarray(pic.getchannel("A")).astype("f")/255
    pic.putalpha(Image.fromarray(np.rint(alpha*255).astype("uint8")))
    return pic


def chop_frames(picture, anchor):
    """Use the trunk pixels at the root to make a small axe notch and stump."""
    ax,ay=anchor
    cut_y=ay-max(10,round(picture.height*.07))
    scan=np.asarray(picture.getchannel("A"))[cut_y]
    center=min(range(max(0,ax-18),min(len(scan),ax+19)),key=lambda x:(scan[x]<128,abs(x-ax)))
    left=right=center
    while left>0 and scan[left-1]>100: left-=1
    while right+1<len(scan) and scan[right+1]>100: right+=1
    if right-left<7:
        left,right=max(0,center-4),min(len(scan)-1,center+4)
    thickness=right-left+1
    h=max(6,round(thickness*.45))
    box=(max(0,left-2),max(0,cut_y-h),min(picture.width,right+3),min(picture.height,cut_y+h+1))
    damaged=picture.crop(box)
    bark=damaged.copy()
    pen=ImageDraw.Draw(damaged)
    pen.polygon([(0,1),(thickness*.64,h*.89),(0,2*h)],fill=(87,57,30,255))
    pen.polygon([(0,h*.8),(thickness*.64,h*.89),(0,2*h)],fill=(173,125,70,255))
    pen.polygon([(0,h*.61),(thickness*.29,h),(0,h*1.49)],fill=(0,0,0,0))
    damaged.putalpha(Image.fromarray(np.minimum(np.asarray(damaged.getchannel("A")),np.asarray(bark.getchannel("A")))))
    rx=max(3,round(thickness*.13))
    bounds=(max(0,min(left,ax)-thickness),cut_y-rx,min(picture.width,max(right,ax)+thickness+1),picture.height)
    stump=picture.crop(bounds)
    pen=ImageDraw.Draw(stump)
    pen.rectangle((0,0,stump.width,rx-1),fill=(0,0,0,0))
    pen.ellipse((left-bounds[0],0,right-bounds[0]+1,rx*2),fill=(161,119,74,255),outline=(86,59,36,255),width=2)
    pen.ellipse((left-bounds[0]+thickness*.19,rx*.44,right-bounds[0]-thickness*.13,rx*1.55),outline=(120,85,48,255))
    return (damaged,box[0:2]),(stump,bounds[0:2])


def main():
    source = survey_image()
    plantings = []
    for root,crown,stem in trees:
        us,vs=zip(*(crown+stem))
        box=(max(0,min(us)-3),max(0,min(vs)-3),min(1536,max(us)+4),min(1024,max(vs)+4))
        plantings.append((root,box,crown,stem))
    for x,y,w,h in shrubs:
        plantings.append(((x+w//2,y+int(h*.9)),(x,y,x+w,y+h),[],[]))
    # Pack rows tallest-first for a single regional texture allocation.
    atlas = Image.new("RGBA",(2304,4096))
    clear = Image.new("L",source.size)
    records=[]
    states=[]
    x,y,rowHeight=2,2,0
    for root,box,crown,stem in sorted(plantings,key=lambda p:p[1][1]-p[1][3]):
        pic=extract(source,box,crown,stem,root)
        w,h=pic.size
        if x+w+2>atlas.width:
            x,y,rowHeight=2,y+rowHeight+4,0
        atlas.paste(pic,(x,y))
        # Include every pixel carrying a visible leaf in the terrain repair.
        # The small dilation also clears archive compression fringes.
        matte=np.asarray(pic.getchannel("A"))
        mask=Image.fromarray(np.uint8(matte>15)*255)
        position=(box[0]*SCALE,box[1]*SCALE)
        clear.paste(255,position+(box[2]*SCALE,box[3]*SCALE),mask)
        records.append({"tree":bool(stem),"left":box[0],"top":box[1],"root":root,"crop":[x,y,w,h]})
        if stem:
            anchor=[(root[i]-box[i])*SCALE for i in range(2)]
            states.append((records[-1],anchor,chop_frames(pic,anchor)))
        x+=w+4
        rowHeight=max(rowHeight,h)
    # Pack damage patches below all mature plants. Ground extraction consumes
    # only each original crop and remains unchanged by its animation frames.
    x,y,rowHeight=2,y+rowHeight+4,0
    for record,anchor,frames in states:
        for name,(frame,(local_x,local_y)) in zip(("notch","stump"),frames):
            w,h=frame.size
            if x+w+2>atlas.width:
                x,y,rowHeight=2,y+rowHeight+4,0
            atlas.paste(frame,(x,y))
            record[name]={"crop":[x,y,w,h],"anchor":[anchor[0]-local_x,anchor[1]-local_y]}
            if name=="notch":
                record["damageRect"]=[local_x,local_y,w,h]
            x+=w+4
            rowHeight=max(rowHeight,h)
    if y+rowHeight+2>atlas.height:
        raise ValueError("foliage atlas overflow")
    OUTPUT.mkdir(exist_ok=True)
    atlas.crop((0,0,atlas.width,y+rowHeight+2)).save(OUTPUT/"survey-foliage.webp",quality=95,method=6)
    Path("src/railworks-foliage.json").write_text("[\n"+",\n".join(" "+json.dumps(p,separators=(",",":")) for p in records)+"\n]\n")
    if len(sys.argv)>1:
        clear.resize((1536,1024),Image.Resampling.BOX).save(sys.argv[1])


if __name__=="__main__":
    main()
