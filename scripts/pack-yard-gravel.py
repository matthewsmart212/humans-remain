"""Prepare a periodic ground swatch from the approved lower-yard material."""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image

p = argparse.ArgumentParser()
p.add_argument("reference")
p.add_argument("--out",default="public/survival/reclamation-robot-yard/works-ground-gravel.webp")
args = p.parse_args()
n=768
src=Image.open(args.reference).convert("RGB").resize((n,n),Image.Resampling.LANCZOS)
image=np.asarray(src,dtype=np.float32)
# Place the continuous central source at the repeat edges, feathering the
# shifted image through the middle of each axis so the native repeat has no seam.
for axis in (0,1):
    fraction=np.minimum(np.arange(n),np.arange(n)[::-1])/n
    weight=np.clip((.19-fraction)/.19,0,1)
    weight=weight*weight*(3-2*weight)
    weight=weight[:,None,None] if axis==0 else weight[None,:,None]
    image=image*(1-weight)+np.roll(image,n//2,axis=axis)*weight
# Match the yard's existing median brown, with the generated fine grit intact.
image=np.clip(image*.95+[11.5,9.1,5.8],0,255).astype(np.uint8)
out=Path(args.out)
Image.fromarray(image).save(out,"WEBP",quality=84,method=6)
