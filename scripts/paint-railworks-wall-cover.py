"""Separate the depot's stone, mature wall ivy and physical drain from survey artwork.

The same registered painting is sampled for all three camera distances. Both
foliage states are complete opaque masonry surfaces, so another layer never
has to guess which vine pixels to cover.
"""
import importlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps


previous=importlib.import_module('paint-railworks-masonry')
ART=Path('public/survival')
OUT=ART/'reclamation-depot-v13'
HD=ART/'reclamation-depot-v9'
D=4
R=Image.Resampling
# Original individual groups, measured from the registered masonry. The final
# flag distinguishes ivy trailing from the coping from plants at the footing.
VINES=[
 (238,213,271,261,0),(297,210,329,258,0),(374,215,396,253,0),(394,217,419,245,0),
 (523,225,552,270,0),(563,225,583,251,0),(593,227,618,267,0),
 (659,247,689,280,0),(683,226,713,274,0),(731,228,763,289,0),(840,230,863,265,0),
 (921,259,941,294,1),(543,253,561,285,1),(661,274,680,295,1),(980,236,1003,273,0),
 (1074,191,1105,231,0),(1111,192,1139,235,0),(1139,191,1171,236,0),
 (1196,191,1220,232,0),(1245,191,1265,222,0),
 (118,746,130,778,0),(143,771,160,798,1),(195,766,227,816,0),
 (183,792,201,816,1),(204,809,231,844,1),(230,830,254,855,1),
 (254,793,276,813,0),(264,839,277,861,1),
 (411,852,434,879,1),(449,824,469,852,0),(505,874,518,891,1),
 (536,863,557,892,1),(538,818,549,845,0),
 (743,889,764,905,1),(782,827,805,857,0),(782,856,808,900,1),
 (883,872,909,894,1),(925,828,945,848,0),(925,847,956,883,1),
 (984,825,995,848,0),(985,851,1001,872,1),(1083,823,1098,843,1),
 (1130,781,1143,805,0),(1193,755,1207,780,0),
 (377,64,403,88,0),(454,68,489,95,1),(544,63,565,84,0),
 (1086,61,1104,79,0),(1130,57,1150,78,0),
]
# These pieces are outside the old strip's alpha; keep the complete, single
# outlet in the boundary atlas. Its invisible substrate must carry stone here.
PIPE=[(315.7,821.9),(331,826),(341.6,829.4),(346.5,834.6),(347,847.8),(350,853),
      (362.7,858.5),(370,862.1),(373.2,869.2),(373.4,883)]
STRIPS=json.loads(Path('src/railworks-masonry.json').read_text())
FRAMES=json.loads(Path('src/railworks-wall-pages.json').read_text())


def slope(x,y):
    if y>600:
        return float(np.interp(x,[1,90,155,232,320,410,500,625,750,900,1045,1200,1320],
                                 [1,.68,.43,.30,.20,.13,.08,0,-.08,-.17,-.31,-.46,-.6]))
    if x>1004 and y>149:
        return float(np.interp(x,[1004,1065,1130,1200,1260,1340],[-.28,.10,.05,0,-.06,-.25]))
    if y>178: return .023 if x>490 else .071
    return float(np.interp(x,[100,400,750,1000,1200,1370],[-.65,-.18,-.02,.04,.17,.38]))


# Individual original stones with their real chisel damage, veins and bevels.
# All UV coordinates below are inside stone; no source sample contains an
# adjacent lamp, pier, banner, vegetation or transparent matte.
BRICKS=[(230,149,369,198),(373,149,494,198),(274,201,416,255),(421,201,539,255),
        (199,259,340,310),(347,259,465,310),(298,314,434,365),(439,314,550,365),
        (225,370,368,415),(374,370,495,415),(272,202,411,253)]
# Surveyed top of coping, foot of facade. Curves are continuous; joints on a
# projecting corner follow its own normal and never stretch across the corner.
BANDS=[
 ([(232,210,258.8),(270,211.5,261),(312,213.3,265.8),(349,215.2,272),
   (386,217.5,279),(409,218.8,284)],.98),
 ([(520,223.1,292),(562,224.4,293),(610,225.2,295),(670,226.4,297),
   (735,227.8,299),(811,229.6,300),(898,230.1,301)],.98),
 ([(916,231,300),(949,235,301),(980,238,301),(996,236,297)],1),
 ([(1059,190.5,227.7),(1080,191.6,230),(1106,192.0,232.8),(1132,192.2,234.4),
   (1162,192.5,235.6),(1192,192.3,235.4),(1220,191.5,233.8),
   (1250,190.2,230.2),(1275,187.8,226),(1294,185.4,221.4)],1.02),
]
# The external compound steps back at every projecting pier. The masonry
# between consecutive piers is one complete face, including its lower courses.
# Repainting an entire face avoids disconnected dark rectangles behind vines.
for face in previous.BAYS[:14]:
    tl,tr,br,bl=face
    BANDS.append(([(tl[0],tl[1]-5.7,bl[1]+.2),(tr[0],tr[1]-5.7,br[1]+.2)],1.02))
STONE_SAMPLES=None


def stone_samples():
    global STONE_SAMPLES
    if STONE_SAMPLES is None:
        master=Image.open(HD/'wall.webp').convert('RGB')
        STONE_SAMPLES=[]
        for bounds in BRICKS:
            im=master.crop(bounds).resize((78,41),R.LANCZOS)
            values=np.asarray(im,dtype='f')
            # A district of grey sandstone; retain the actual fracture,
            # roughness and individual tonal character of each stone.
            residual=values-values.mean(axis=(0,1))
            STONE_SAMPLES.append(residual*.78)
    return STONE_SAMPLES


def wall_field(bounds, guide, face_gain=1):
    # Paint a continuous stone plane in its own perspective; all nearby
    # repairs use these same world coordinates, including the cap, courses
    # and lower ambient shadow. No shifted copy of existing scenery.
    x0,y0,x1,y1=bounds
    yy,xx=np.mgrid[y0:y1,x0:x1]/D
    gx,gt,gb=np.array(guide).T
    top=np.interp(xx,gx,gt);bottom=np.interp(xx,gx,gb)
    height=np.maximum(15,bottom-top)
    v=yy-top
    course_h=7.25
    n=np.floor((v-6.0)/course_h).astype(int)
    sy=(v-6.0)-n*course_h
    shift=((n%2)*8.25)+(n%5)*.73
    # Irregular mortar offsets are deterministic and shared at all scales.
    period=17.35
    bx=np.floor((xx+shift)/period).astype(int)
    lx=(xx+shift)-bx*period
    jitter=((bx*23+n*7)%7-3)*.64
    nxt=(((bx+1)*23+n*7)%7-3)*.64
    left=lx<jitter
    bx=bx-left
    lx=np.where(left,lx+period,lx)
    jitter=((bx*23+n*7)%7-3)*.64
    nxt=(((bx+1)*23+n*7)%7-3)*.64
    # If a right joint lies before the nominal end of the period, assign
    # that sliver to the next stone instead of drawing a double mortar joint.
    right=lx>=period+nxt
    bx=bx+right; lx=np.where(right,lx-period,lx)
    jitter=((bx*23+n*7)%7-3)*.64
    nxt=(((bx+1)*23+n*7)%7-3)*.64
    u=np.clip((lx-jitter)/(period+nxt-jitter),0,1)
    fy=np.clip(sy/course_h,0,1)
    idx=(bx*3+n*11)%len(BRICKS)
    samples=np.asarray(stone_samples())
    relief=samples[idx,np.uint8(fy*40),np.uint8(u*77)]
    # Gentle light variation follows the entire curved terrace. Stone edges
    # recess into visibly darker narrow mortar beds, not arbitrary rectangles.
    energy=np.mean(relief,axis=2)*1.02
    tone=np.stack((98+energy,87+energy*.93,69+energy*.88),axis=2)
    variation=((bx*17+n*7)%17-8)*.85
    tone+=variation[...,None]+(relief-relief.mean(axis=2,keepdims=True))*.42
    for lx,ly in [(282,245.5),(584,255.5),(791.3,261.8),(954,259.7)]:
        warmth=np.exp(-((xx-lx)/14)**2-((yy-ly)/18)**2)
        tone+=warmth[...,None]*[19,10,-1]
    fog=np.clip(v/height,0,1)
    tone*=((1-.12*fog)*face_gain)[...,None]
    mortar=np.minimum.reduce([u*period,(1-u)*period,sy,course_h-sy])
    t=np.clip((mortar-.02)/.46,0,1)
    tone=tone*(.49+.51*t[...,None])
    rim=(np.clip(1-abs(sy-.65)/.47,0,1)*7+np.clip(1-abs(u*period-.6)/.4,0,1)*4)
    tone+=rim[...,None]
    cap=v<6
    if cap.any():
        capx=xx+2.8;cc=np.floor(capx/17.0).astype(int);cu=capx%17
        cv=np.clip(v/6,0,1);cj=(cc*5)%len(BRICKS)
        f=samples[cj,np.uint8(cv*40),np.uint8(cu/17*77)]
        red=140+f[...,0]*.65+(cc%5-2)*3
        lit=np.where(v<1.35,17,np.where(v<2.65,3,-15))
        col=np.stack([red+lit,red*.91+lit,red*.77+lit],axis=2)
        col*=(.5+.5*np.clip(np.minimum(cu,17-cu)/.45,0,1))[...,None]
        tone[cap]=col[cap]
    return Image.fromarray(np.uint8(tone.clip(0,255))),top,bottom


def course_material(source,bounds,guide,gain):
    field,top,bottom=wall_field(bounds,guide,gain)
    x0,y0,x1,y1=bounds
    yy,xx=np.mgrid[y0:y1,x0:x1]/D
    cx,cy=xx.mean(),yy.mean()
    # Sources are hand-verified uninterrupted stone courses of the same
    # district. None contains a pier, separate fixture, fabric or edge matte.
    if cy<365 and cx>1000: a,b,st,sl,end=1226,1240,191.4,-.036,228
    elif cy<365 and cx>450: a,b,st,sl,end=869,890,230.5,.015,293
    elif cy<365 and cx>185: a,b,st,sl,end=365.4,373.7,216,.042,272
    elif cx>650: a,b,st,sl,end=896,916,829,-.15,877
    else: a,b,st,sl,end=427,449,821,.095,875
    # Reflect alternately to join chips at the ends of a clean course.
    # Alternate courses select different offsets so the bricks do not line up.
    v=yy-top
    width=b-a-1
    sx=a+.5+abs((xx+np.floor(np.maximum(v,0)/7.7)*3.1)%(2*width)-width)
    available=end-st-3
    folded=available-abs(np.maximum(v,0)%(2*available)-available)
    sy=st+sl*(sx-a)+folded
    ib=(int(a*D)-2,int((st-8)*D),int(b*D)+3,int((end+5)*D))
    src=np.asarray(source.crop(ib))
    ix=np.clip(np.round(sx*D-ib[0]).astype(int),0,src.shape[1]-1)
    iy=np.clip(np.round(sy*D-ib[1]).astype(int),0,src.shape[0]-1)
    orig=src[iy,ix].astype(float)
    # Retain the old olive/reddish weathering and jagged mortar. New high
    # frequency pits, edge fissures and warm stone colour come from the donor.
    new=np.asarray(field,dtype=float)
    from scipy.ndimage import gaussian_filter
    relief=new-gaussian_filter(new,(D*1.25,D*1.25,0))
    amount=np.clip((orig[...,3]-200)/48,0,1)[...,None]
    rgb=(.85*orig[...,:3]+.15*new+relief*.49)*amount+new*(1-amount)
    return Image.fromarray(np.uint8(rgb.clip(0,255)))


def restore_stone(world):
    reference=world.copy()
    repairs=list(VINES)
    # Precise old lamp silhouettes. Their new lanterns cast a readable shadow
    # through real alpha; original glow on exposed masonry remains in place.
    for cx,top,bottom in [(282,238,267),(584,248,293),(791.3,253,303),(954,251,301)]:
        repairs.extend([(cx-5,top,cx+5,top+16,2),(cx-2.3,top+13,cx+2.3,bottom,2)])
    for x,y,r,b,kind in repairs:
        cx,cy=(x+r)/2,(y+b)/2
        options=[(g,ga) for g,ga in BANDS if g[0][0]-5<=cx<=g[-1][0]+5 and
                 min(p[1] for p in g)-8<=cy<=max(p[2] for p in g)+6]
        if options: guide,gain=options[0]
        else:
            sl=slope(cx,cy);ref=y-2 if not kind else y-24
            guide=[(x-8,ref-8*sl,b+5),(r+8,ref+(r-x+8)*sl,b+5+(r-x)*sl)]
            gain=.97
        bounds=(int((x-4)*D),int((y-4)*D),int((r+4)*D),int((b+4)*D))
        src=reference.crop(bounds)
        tint=course_material(reference,bounds,guide,gain)
        x0,y0,x1,y1=bounds;yy,xx=np.mgrid[y0:y1,x0:x1]/D
        tx=(xx-x)/(r-x);ty=(yy-y)/(b-y)
        width=(.38+.23*(ty if kind else 1-ty)) if kind!=2 else .52
        extent=np.minimum.reduce([(width-abs(tx-.5))*(r-x),yy-y+1,b+1-yy])
        w=np.clip((extent+2.5)/3.8,0,1)
        raw=np.asarray(src,dtype=float)
        red,green,blue=raw[...,:3].transpose(2,0,1)
        # Keep clean brick even within a vine's bounding area. Remove stems,
        # floral shadows, and the spaces enclosed by the old mass of leaves.
        from scipy.ndimage import maximum_filter,gaussian_filter
        leaves=np.clip(((green-blue)/np.maximum(green,20)-.23)*6,0,1)
        halo=gaussian_filter(maximum_filter(leaves,size=10),2.5)
        if kind!=2:w*=.64+.36*halo
        w*=raw[...,3]/255
        old=world.crop(bounds)
        repaired=Image.composite(tint,old.convert('RGB'),Image.fromarray(np.uint8(255*w)))
        repaired.putalpha(old.getchannel('A'));world.paste(repaired,bounds[:2])


def physical_matte(atlas):
    from railworks_boundary_ground import STORE_LEDGE, PIER_BACKDROPS
    cover=Image.new('L',(1536*D,1024*D),255)
    d=ImageDraw.Draw(cover)
    def cut(points):
        d.polygon([(round(x*D),round(y*D)) for x,y in points],fill=0)
    for outline in PIER_BACKDROPS: cut(outline)
    # The old depth strip stored soil behind these two open fence rails.
    # Remove that ink from every LOD and let the independent iron span draw.
    cut([(x,y-24) for x,y in STORE_LEDGE]+list(reversed(STORE_LEDGE)))
    # The right sewer's two obsolete flower/splash stars extended into the
    # foreground matte. The facade ends along the wall footing and the copper
    # projects into the separately painted ground-level pool.
    cut([(303,866.7),(319,869.0),(337,872.1),(352,874.6),(373,878.0),
         (393,881.2),(394,912),(302,912)])
    # Remove both old cut-off gate lanterns before drawing a full amber hood.
    for cx in (578.8,730.6):
        cut([(cx-8.2,775),(cx+8.1,775),(cx+8.0,794.6),(cx+6.5,797.0),
             (cx-6.1,797.4),(cx-8.1,794.5)])
    original=atlas.getchannel('A')
    result=original.copy()
    for u,v,x,y,w,h,_ in STRIPS:
        dst=(u*D,v*D,(u+w)*D,(v+h)*D)
        mask=np.asarray(cover.crop((x*D,y*D,(x+w)*D,(y+h)*D)),dtype='f')
        alpha=np.asarray(original.crop(dst),dtype='f')
        result.paste(Image.fromarray(np.uint8(alpha*mask/255)),dst[:2])
    return result


def prep_culvert(world):
    source=world.copy()
    # Reconstruct just the hidden stone behind the pipe, including the
    # correctly oriented original pier. Shadow and bright cast copper are not
    # retained in the ground at the pipe's feet or between its two bends.
    area=(305*D,810*D,387*D,888*D)
    target=source.crop(area); hh,ww=target.height,target.width
    yy,xx=np.indices((hh,ww));gx=xx/D+305;gy=yy/D+810
    donor_x=np.where(gx<318,gx-22,np.where(gx<339,gx,390+(gx%10)-5))
    donor_y=np.where(gx<318,gy-4,np.where(gx<339,797+(gy-797)%17,gy+(donor_x-gx)*.17))
    rgb=np.asarray(source.crop((280*D,790*D,405*D,905*D)))
    ix=np.clip(np.round((donor_x-280)*D).astype(int),0,rgb.shape[1]-1)
    iy=np.clip(np.round((donor_y-790)*D).astype(int),0,rgb.shape[0]-1)
    back=Image.fromarray(rgb[iy,ix,:3])
    m=Image.new('L',target.size);d=ImageDraw.Draw(m)
    p=[((x-305)*D,(y-810)*D) for x,y in PIPE]
    d.line(p,fill=255,width=round(17.0*D),joint='curve')
    for x,y in p:d.ellipse((x-8.5*D,y-8.5*D,x+8.5*D,y+8.5*D),fill=255)
    fixed=Image.composite(back,target.convert('RGB'),m.filter(ImageFilter.GaussianBlur(2)))
    fixed.putalpha(target.getchannel('A'));world.paste(fixed,area[:2])
    # The painted spray extends onto the very last masonry courses, above
    # the edge trimmed from the ground plate. Restore those stone pixels too.
    corner=(331*D,856*D,365*D,881*D)
    patch=world.crop(corner)
    stone=course_material(source,corner,[(331,804,871),(365,811,877)],1)
    m=Image.new('L',patch.size);brush=ImageDraw.Draw(m)
    hull=[(332,875),(333,868),(339.5,861.9),(346,859.8),(352.4,863),
          (357.8,868.8),(361.3,875),(361,881),(334,881)]
    brush.polygon([((x-331)*D,(y-856)*D) for x,y in hull],fill=255)
    clean=Image.composite(stone,patch.convert('RGB'),m.filter(ImageFilter.GaussianBlur(2.4)))
    clean.putalpha(patch.getchannel('A'));world.paste(clean,corner[:2])
    donor=Image.open(HD/'culvert.webp').convert('RGBA')
    arch=previous.component(donor,[(210,429),(210,323),(216,271),(234,218),(266,173),(307,139),
        (348,116),(400,104),(445,101),(486,106),(534,118),(573,139),(612,166),(640,205),
        (661,246),(673,286),(677,324),(677,430)])
    # The donor's inspection lamp touches one left voussoir. Mirror the same
    # hand-painted stone from the right arch flank under the old yellow halo.
    pix=np.array(arch); yy,xx=np.indices(pix.shape[:2]);red,green,blue=pix[...,:3].astype(float).transpose(2,0,1)
    gold=(xx<306)&(yy>165)&(yy<260)&(red>green*1.24)&(green>blue*1.5)
    pix[gold,:3]=pix[yy[gold],np.clip(886-xx[gold],0,pix.shape[1]-1),:3]
    arch=previous.tint(Image.fromarray(pix),[.76,.81,.82],1)
    previous.project(world,(0,0),arch,previous.rectangle(210,101,677,430),
                     [(262,807.2),(320.5,819.8),(319.7,868.9),(262.3,859.1)])


def vines_on(world):
    ivy=[Image.open(HD/f'ivy-{i}.webp').convert('RGBA') for i in range(3)]
    ground=[Image.open(ART/'foliage-v4'/f'{name}.webp').convert('RGBA')
            for name in ['forest-ivy','white-woodland-flowers','berry-bramble']]
    for i,(x,y,r,b,up) in enumerate(VINES):
        width,height=r-x,b-y
        if up:
            # Real upright forest plants at the wall footing. Do not turn a
            # dangling ivy branch upside down to represent a flowering herb.
            raw=ground[i%3]
        else:
            raw=ivy[1 if width/height<.59 else 2 if width/height>1.55 else 0]
        image=raw.crop(raw.getchannel('A').getbbox())
        if i%2:image=ImageOps.mirror(image)
        image=previous.tint(image,[.87+(i%3)*.02,.89+(i%2)*.02,.78])
        aspect=image.width/image.height
        if up:
            w=round(width*D*1.08);h=round(w/aspect)
            px=round((x+width/2)*D-w/2);py=round(b*D-h)
        else:
            h=height*D
            # Retain leaf proportions across broad and slender vine varieties.
            w=round(np.clip(width*D,aspect*h*.80,aspect*h*1.20))
            px=round((x+width/2)*D-w/2);py=y*D
        im=image.resize((w,h),R.LANCZOS)
        shadow=Image.new('RGBA',im.size,(30,29,18))
        shadow.putalpha(im.getchannel('A').filter(ImageFilter.GaussianBlur(2.1)).point(lambda a:a*.38))
        world.alpha_composite(shadow,(px+2,py+4))
        world.alpha_composite(im,(px,py))


def register_world(world,old):
    result=Image.new('RGBA',old.size)
    old_alpha=physical_matte(old)
    for u,v,x,y,w,h,_ in STRIPS:
        dst=(u*D,v*D,(u+w)*D,(v+h)*D)
        part=world.crop((x*D,y*D,(x+w)*D,(y+h)*D))
        part.putalpha(old_alpha.crop(dst));result.paste(part,dst[:2])
    return result


def save(im,path,quality=93):
    temp=path.with_suffix('.tmp')
    im.save(temp,format='WEBP',quality=quality,method=4,exact=True)
    temp.replace(path)


def export(world,original,prefix):
    atlas=register_world(world,original)
    for label,density in [('overview',1),('medium',2)]:
        name=prefix+'masonry-'+label+'.webp'
        reduced=Image.new('RGBA',(atlas.width*density//4,atlas.height*density//4))
        for u,v,_,_,w,h,_ in STRIPS:
            part=atlas.crop((u*4,v*4,(u+w)*4,(v+h)*4)).resize((w*density,h*density),R.LANCZOS)
            reduced.paste(part,(u*density,v*density))
        save(reduced,OUT/name)
    # Preserve the v12 registered subrectangles and their own two-pixel border
    # at every mip and LOD. Pad each strip after downsampling separately.
    entries={}
    for row,frame in zip(STRIPS,FRAMES):
        u,v,_,_,w,h,_=row;c,r,s,t=frame
        entries.setdefault((c,r),[]).append((u*D,v*D,w*D,h*D,s,t))
    for (c,r),lst in entries.items():
        width=max(s+w+2 for _,_,w,_,s,_ in lst)
        height=max(t+h+2 for _,_,_,h,_,t in lst)
        page=Image.new('RGBA',(width,height))
        for u,v,w,h,s,t in lst:
            a=atlas.crop((u,v,u+w,v+h))
            extended=Image.fromarray(np.pad(np.asarray(a),((2,2),(2,2),(0,0)),mode='edge'))
            page.paste(extended,(s-2,t-2))
        save(page,OUT/f'{prefix}wall-{c}-{r}.webp')


def main():
    OUT.mkdir(exist_ok=True)
    original,atlas=previous.assembled_wall()
    alpha=original.getchannel('A')
    # Use the approved wall's continuous mortar lines through bends and piers.
    # Granular hewn faces come from the native stone donor without imposing a
    # second brick grid across the painted wall.
    previous.fine_stone(original,previous.material_mask(original))
    restore_stone(original)
    prep_culvert(original)
    master=Image.open(HD/'wall.webp').convert('RGBA')
    previous.fixtures(original,master)
    original.putalpha(alpha)
    export(original,atlas,'bare-')
    vines_on(original);original.putalpha(alpha)
    export(original,atlas,'')


if __name__=='__main__':
    main()
