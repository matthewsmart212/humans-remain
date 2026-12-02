"""Extract the rail-topped terrace returns at their original 4× survey registration.

The west return meets the grand stair and the east return emerges from behind
the signal house. The original wall atlas omitted both. Separate covered faces,
caps and iron from the surrounding ground so holes show the actual ground,
characters or foliage behind the railing.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "public/survival"
MASTER = ART / "reclamation-depot-v8"
OUT = ART / "reclamation-depot-v13/terrace-wings.webp"
CONTACTS = ROOT / "src/railworks-terrace-wings.json"
FRAMES = ROOT / "src/railworks-terrace-wing-frames.json"
SCALE = 4


def extract(box):
    x, y, r, b = box
    out = Image.new("RGB", ((r-x)*SCALE,(b-y)*SCALE))
    for row in range(y//256,(b-1)//256+1):
        for col in range(x//256,(r-1)//256+1):
            with Image.open(MASTER / f"ground-{col}-{row}.webp") as tile:
                u,v=2*int(col>0),2*int(row>0)
                out.paste(tile.crop((u,v,u+1024,v+1024)),((col*256-x)*SCALE,(row*256-y)*SCALE))
    return out


def plane(image,quad,size):
    """Sample a rectangular source on the four corners of the painted face."""
    w,h=image.size
    equations=[]
    values=[]
    for (x,y),(u,v) in zip(quad,[(0,0),(w-1,0),(w-1,h-1),(0,h-1)]):
        equations.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]])
        values.extend([u,v])
    matrix=np.linalg.solve(equations,values)
    return image.transform(size,Image.Transform.PERSPECTIVE,matrix,Image.Resampling.BICUBIC)


def relief(image,mask,box):
    # Chips and tool wear sampled inside real carved blocks. Bend the surface
    # coordinates with the surveyed course; leave projecting ironwork alone.
    source=Image.open(ART/"reclamation-depot-v9/wall.webp").convert("RGB")
    chips=[]
    for bounds in [(234,154,363,194),(279,207,409,249),(350,265,456,303),(305,320,428,358)]:
        stone=source.crop(bounds).resize((91,42),Image.Resampling.LANCZOS)
        tint=np.asarray(stone,dtype="f")-np.asarray(stone.filter(ImageFilter.GaussianBlur(6)),dtype="f")
        chips.append(tint*.27)
    px,py=box[:2]
    y,x=np.mgrid[:image.height,:image.width]
    gx=x+px*4
    if px>1000:
        height=np.interp(gx/4,[1354,1377,1406,1434,1451],[267,280,305,326,353])
    else:
        height=np.interp(gx/4,[52,104,138,174,229,296,373],[365,341,317,302,293,299,315])
    gy=np.floor(y+py*4-height*4).astype(int)
    col=gx//91; row=gy//42
    grain=np.asarray(chips)[(row*3+col)%4,gy%42,(gx+23*(row%3))%91]
    rgb=np.asarray(image,dtype="f")+grain*np.asarray(mask,dtype="f")[...,None]/255
    return Image.fromarray(rgb.clip(0,255).astype("uint8"))


class Tracing:
    def __init__(self,box):
        self.box=box
        self.image=extract(box)
        self.mask=Image.new("L", self.image.size)
        self.ink=ImageDraw.Draw(self.mask)
        self.stone=Image.new("L",self.image.size)
        self.masonry=ImageDraw.Draw(self.stone)

    def face(self,points):
        self.ink.polygon(points,fill=255)
        self.masonry.polygon(points,fill=255)

    def iron(self,points,width):
        self.ink.line(points,fill=255,width=width,joint="curve")
        for x,y in (points[0],points[-1]):
            r=(width-1)/2
            self.ink.ellipse((x-r,y-r,x+r,y+r),fill=255)

    def done(self):
        result=relief(self.image,self.stone,self.box).convert("RGBA")
        result.putalpha(self.mask.filter(ImageFilter.GaussianBlur(.55)))
        return result


def west():
    # Coordinates are pixels of the native, registered v8 artwork.
    a=Tracing((45,256,246,372))
    # Four bays, traced separately from their raised rails and capstones.
    a.face([(69,373),(93,350),(127,321),(159,294),(194,265),(228,243),(238,262),(235,339),
            (212,348),(179,374),(149,394),(115,422),(81,448),(65,457)])
    a.face([(264,211),(289,195),(320,176),(352,157),(375,151),(378,226),(348,245),(306,272),(272,298),(259,307)])
    a.face([(399,122),(435,107),(474,94),(506,85),(510,173),(474,184),(433,198),(399,208)])
    a.face([(550,83),(592,75),(651,69),(721,68),(734,132),(687,141),(642,143),(589,153),(551,160)])
    # Through-rail apertures stay transparent at all camera tiers.
    a.iron([(77,345),(103,316),(138,279),(165,258),(189,241),(208,224),(213,215)],5)
    a.iron([(81,360),(108,329),(137,299),(165,277),(191,256),(216,238)],6)
    a.iron([(96,352),(100,324)],5); a.iron([(139,304),(143,276)],5)
    a.iron([(174,277),(176,254)],5); a.iron([(199,252),(201,233)],4)
    a.iron([(263,181),(281,171),(300,157),(326,142),(344,130),(349,124)],6)
    a.iron([(272,198),(303,177),(330,161),(351,149)],5)
    a.iron([(297,179),(299,154)],5); a.iron([(328,161),(329,138)],5)
    a.iron([(399,104),(431,92),(458,82),(492,70)],5)
    a.iron([(403,115),(441,100),(491,83)],5)
    a.iron([(448,105),(449,79)],5);a.iron([(409,119),(410,101)],4)
    a.iron([(552,61),(600,59),(645,53),(681,52),(719,49)],5)
    a.iron([(554,74),(604,70),(675,62),(719,61)],5)
    a.iron([(612,69),(613,51)],6);a.iron([(671,62),(672,44)],5)
    # Brick pier shafts and their separate projecting bevelled coping.
    for polygon in [
        [(193,193),(201,182),(218,171),(229,167),(247,169),(271,177),(274,188),(275,198),(279,209),(273,222),(273,318),(254,331),(242,343),(229,346),(228,249),(226,219),(205,214),(200,209)],
        [(339,106),(347,97),(371,88),(388,93),(405,100),(408,109),(408,117),(408,202),(405,238),(373,250),(367,224),(368,163),(354,154),(353,126),(342,122)],
        [(483,41),(488,37),(522,31),(532,32),(553,46),(557,50),(555,63),(552,68),(553,178),(524,184),(507,194),(503,180),(501,109),(493,96),(492,68),(487,61)],
        [(710,38),(717,29),(732,21),(746,19),(772,21),(777,24),(768,33),(768,46),(770,147),(719,152),(717,88),(715,48)]
    ]: a.face(polygon)

    b=Tracing((217,245,406,337))
    b.face([(72,116),(114,113),(162,115),(213,118),(280,122),(287,211),(238,207),(180,202),(123,200),(71,197)])
    b.face([(343,140),(378,144),(422,155),(466,167),(513,180),(566,194),(608,204),(611,273),(577,266),(540,254),(491,244),(443,232),(394,223),(343,218)])
    b.face([(604,182),(635,179),(662,170),(673,173),(638,253),(601,274),(598,245)])
    b.iron([(73,92),(122,93),(177,96),(226,99),(280,102)],5)
    b.iron([(80,111),(127,112),(179,114),(230,117),(281,119)],5)
    for x,h in [(129,83),(180,89),(230,93)]:
        b.iron([(x-1,h+31),(x,h)],5)
    b.iron([(350,113),(391,124),(444,138),(495,151),(549,166),(593,178)],5)
    b.iron([(351,127),(397,137),(449,151),(497,165),(554,181),(596,194)],5)
    for x,y in [(396,118),(450,132),(515,149),(560,164),(589,174)]:
        b.iron([(x-2,y+28),(x,y)],5)
    for polygon in [
        [(24,77),(32,70),(50,62),(67,62),(86,66),(89,69),(76,80),(76,93),(80,192),(39,195),(26,197),(25,99)],
        [(280,93),(284,86),(299,78),(317,77),(349,81),(351,85),(338,96),(337,109),(352,120),(353,218),(319,226),(282,215),(282,146)],
        [(593,176),(598,168),(616,158),(633,158),(657,162),(665,168),(658,177),(649,185),(645,202),(623,251),(599,267),(597,213)]
    ]: b.face(polygon)

    # An old clump of leaves had been flattened across the coping and stones
    # on the approach to the stair. Fill this short section with an adjacent
    # clean bay, projecting its rail spacing, coping and courses together.
    patch=b.image.crop((83,89,278,195))
    mat=plane(patch,[(348,111),(595,175),(595,269),(348,219)],b.image.size)
    yy,xx=np.mgrid[:b.image.height,:b.image.width]
    weight=np.clip(np.minimum((xx-350)/30,(535-xx)/35),0,1)
    top=108+(xx-348)*.27
    bottom=223+(xx-348)*.22
    weight*=np.clip((yy-top+2)/3,0,1)*np.clip((bottom-yy)/4,0,1)
    # Copy the courses below the iron. Keep the authentic rail alignment;
    # repair the small golden leaf that crosses the top rod independently.
    topofstone=141+(xx-348)*.26
    surface=np.clip((yy-topofstone+1)/4,0,1)
    b.image.paste(mat,(0,0),Image.fromarray(np.uint8(255*weight*surface)))
    raw=np.array(b.image)
    plant=(xx>415)&(xx<489)&(yy<topofstone+2)&(yy>top-3)&(raw[...,1]>.73*raw[...,0])&(raw[...,1]>1.35*raw[...,2])
    for channel,gain in enumerate([.84,.72,.61]):
        raw[...,channel]=np.where(plant,np.mean(raw,axis=2)*gain,raw[...,channel])
    b.image=Image.fromarray(raw)

    # Both samples are from the same world painting. Join through the centre
    # of the fourth stone pier with exact source pixels on both sides.
    image=Image.new("RGBA",((385-45)*4,(372-245)*4))
    first=a.done()
    join=(230-45)*4
    image.paste(first.crop((0,0,join,first.height)),(0,(256-245)*4))
    second=b.done()
    start=(230-217)*4
    image.paste(second.crop((start,0,second.width,second.height)),(join,0))
    return image,45,245


def east():
    a=Tracing((1348,232,1465,361))
    # The ends of the original rail run were interrupted by the signal-house
    # cutaway, leaving tapered patches of floor where there should be masonry.
    # Lay the opposite-facing stone courses from the same return into those
    # bounds, then retain the original rail and coping above them.
    face=extract((217,245,406,337)).crop((89,118,275,196)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    def stones(quad):
        rgb=plane(face,quad,a.image.size)
        matte=Image.new("L",a.image.size)
        ImageDraw.Draw(matte).polygon(quad,fill=245)
        a.image.paste(rgb,(0,0),matte.filter(ImageFilter.GaussianBlur(1.2)))
        a.face(quad)
    stones([(26,96),(209,180),(209,278),(26,147)])
    stones([(251,232),(313,278),(313,339),(250,285)])
    stones([(346,329),(405,407),(405,470),(346,375)])
    a.face([(26,84),(59,96),(104,114),(152,138),(185,157),(208,169),(213,183),(208,193),(166,167),(112,139),(66,116),(26,100)])
    a.face([(250,217),(270,225),(291,241),(313,258),(321,275),(312,287),(281,256),(249,235)])
    a.face([(346,307),(360,323),(382,355),(399,388),(408,408),(410,425),(403,432),(390,403),(370,367),(346,334)])
    a.iron([(27,47),(63,64),(94,77),(126,94),(163,114),(192,132),(210,144)],5)
    a.iron([(26,59),(64,74),(111,96),(159,120),(205,147)],4)
    for x,y in [(28,44),(63,61),(120,92),(171,114)]:
        a.iron([(x-4,y+36),(x,y)],6)
    a.iron([(259,181),(278,199),(295,215),(314,241)],5)
    a.iron([(270,205),(291,224),(314,247)],5)
    a.iron([(291,240),(295,213)],5)
    a.iron([(351,278),(366,294),(382,320),(396,348),(408,373)],5)
    a.iron([(347,291),(364,311),(383,339),(402,376)],4)
    a.iron([(378,350),(384,325)],5)
    for polygon in [
        [(207,143),(211,137),(237,129),(253,128),(265,132),(282,146),(281,151),(269,158),(258,164),(257,176),(255,227),(246,292),(226,297),(220,279),(210,269),(207,234),(208,174),(202,157)],
        [(309,238),(315,232),(345,227),(355,227),(375,243),(382,251),(378,260),(363,265),(356,270),(348,339),(337,368),(327,363),(323,345),(308,335),(310,278),(305,259)]
    ]:a.face(polygon)
    return a.done(),1348,232


def main():
    contacts=json.loads(CONTACTS.read_text())
    frames=[]
    rows=[]
    for name,(image,ox,oy) in (("west",west()),("east",east())):
        foot=np.asarray(contacts[name])
        # Continuous floor depth at the centre of short contiguous sections.
        # The subrects use one-pixel gutters to protect edge sampling.
        for x in range(0,image.width,8*SCALE):
            band=image.crop((x,0,min(x+8*SCALE,image.width),image.height))
            box=band.getchannel("A").getbbox()
            if not box: continue
            l,t,r,b=box
            sprite=band.crop(box)
            anchor=ox+(x+l)/SCALE
            centre=anchor+sprite.width/(2*SCALE)
            depth=round(float(np.interp(centre,foot[:,0],foot[:,1])),2)
            frames.append([0,0,sprite.width,sprite.height,anchor,oy+t/SCALE,depth])
            rows.append(sprite)
    atlas=Image.new("RGBA",(1024,1024))
    x=y=1
    maxh=0
    for frame,piece in zip(frames,rows):
        if x+piece.width+1>=atlas.width:
            x=1; y+=maxh+2; maxh=0
        frame[0:2]=[x,y]
        atlas.paste(piece,(x,y))
        # Repeat the neighbouring edge only in atlas space. The clipped
        # destination extents continue to meet at the exact survey sample.
        atlas.paste(piece.crop((0,0,1,piece.height)),(x-1,y))
        atlas.paste(piece.crop((piece.width-1,0,piece.width,piece.height)),(x+piece.width,y))
        x+=piece.width+2; maxh=max(maxh,piece.height)
    atlas=atlas.crop((0,0,atlas.width,y+maxh+1))
    atlas.save(OUT,quality=94,method=6,exact=True)
    FRAMES.write_text(json.dumps(frames,separators=(",",":"))+"\n")
    print(f"{len(frames)} wall strips in {atlas.size}")


if __name__=="__main__":
    main()
