// Run from the repository root with node scripts/field-art/predator-strides.mjs.
// Eight beats per gait: alternate the original paintings with these passing
// poses. Work at source resolution, drawing a single exposure per frame so the
// paws, claws, outlines and face stay inked even against bright ground.
import fs from 'node:fs/promises';
import sharp from 'sharp';

const cell=224, pad=2, root='public/survival', out=root+'/field-predators';
const cuts={},tiles=[];

// Each row starts with the source cel, head and tail offsets, then independent
// extremity targets [x,y,dx,dy]. The dog folds the wrists far under its chest
// before reaching out. The boar's short legs cycle closer to the belly.
// The last row is an idle listening beat, with one ear turning first.
const rigs={
 wolfLeft:[
  [0,-2,2, 64,197,11,0, 97,192,4,-4, 122,189,-6,-3, 161,196,4,0],
  [1,2,-5, 92,197,5,0, 61,187,-4,-4, 130,192,8,-3, 166,194,-6,-4],
  [2,-1,-2, 96,197,-10,0, 68,190,-4,-6, 128,191,-5,0, 166,196,5,0],
  [3,2,5, 71,197,-11,0, 68,185,4,3, 116,191,10,0, 167,196,-7,-4],
  [4,-4,-6, 111,196,-10,-1, 89,186,-11,-4, 127,185,10,3],
  [5,-5,-3, 61,187,-10,-6, 104,193,-11,-5, 171,187,10,-2],
  [7,-5,-4, 60,188,-8,-6, 99,196,-10,-4, 138,195,11,-4, 178,187,6,-3],
  [7,2,6, 60,188,12,-1, 99,196,7,0, 138,195,-4,-5, 178,187,-12,0],
  [8,-5,-13, 70,111,5,0, 53,110,-4,1]
 ],
 boarLeft:[
  [0,-1,4, 94,197,6,0, 80,193,0,-4, 133,194,7,0, 165,196,-5,0],
  [1,2,-4, 85,197,-5,0, 105,194,6,1, 135,195,-6,-3, 166,197,4,0],
  [2,-2,-2, 80,196,5,0, 112,195,-2,-3, 135,193,3,-6, 169,195,5,0],
  [3,2,3, 84,196,7,0, 137,196,-6,0, 171,191,-4,-5],
  [4,-4,-4, 101,189,-10,-2, 120,195,-5,0, 136,195,7,-3],
  [5,-6,-2, 70,189,-9,-2, 108,195,-9,-6, 165,187,9,-3, 186,188,4,-2],
  [7,-4,-5, 72,192,-9,-3, 103,195,-9,-6, 163,186,7,-1, 186,193,6,-4],
  [7,2,4, 72,192,9,-3, 103,195,9,0, 163,186,-11,3, 186,193,-8,-3],
  [8,5,-8, 97,135,4,-2]
 ],
 wolfDownLeft:[
  [0,-2,-4, 63,197,8,0, 112,197,-6,-3, 139,175,-9,-3, 151,188,5,-4],
  [1,2,6, 80,195,-10,0, 94,187,6,-3, 123,169,7,2, 152,180,6,-2],
  [2,-2,3, 63,196,9,0, 107,190,-6,4, 128,166,-5,3, 158,171,5,2],
  [3,2,4, 75,195,-7,0, 92,195,11,-2, 127,170,6,2, 163,181,-7,-1],
  [4,-4,-9, 106,195,-9,0, 89,184,-9,2, 130,187,11,-3],
  [5,-3,-2, 72,193,-11,-6, 178,170,8,-6],
  [7,-4,2, 65,196,-10,-6, 99,185,-8,0, 143,162,10,-5, 176,158,9,2],
  [7,2,10, 65,196,11,0, 99,185,-3,-6, 143,162,-5,6, 176,158,-11,7],
  [8,-5,-11, 78,111,5,2, 55,108,-4,0]
 ],
 boarDownLeft:[
  [0,-2,2, 73,188,7,-2, 108,195,6,0, 167,179,-4,-4],
  [1,2,-4, 83,189,-7,-4, 119,196,-4,0, 168,181,6,-1],
  [2,-1,-3, 78,187,-5,2, 99,194,11,0, 177,178,-6,-5],
  [3,2,3, 74,189,6,-4, 128,196,-10,0, 167,177,-4,3],
  [4,-4,-7, 98,189,-8,-1, 125,196,-9,-2, 146,188,9,-4],
  [5,-3,-3, 72,187,-6,-5, 125,194,-10,-2, 191,168,6,-6],
  [7,-3,-4, 87,194,-9,-5, 110,189,-4,-4, 160,171,10,-4],
  [7,3,5, 87,194,7,1, 110,189,6,-2, 160,171,-7,4],
  [8,5,-6, 112,125,6,0]
 ],
 wolfUpLeft:[
  [0,-2,4, 59,168,11,5, 102,172,-4,-5, 132,180,-6,-3, 151,197,5,0],
  [1,1,-6, 82,181,-6,-2, 96,166,6,-4, 123,174,-6,1, 147,196,7,0],
  [2,-2,-2, 73,174,11,1, 128,179,6,-4, 156,196,-7,0],
  [3,2,-4, 70,166,-9,-2, 95,176,7,-4, 132,181,-6,-5, 151,196,6,0],
  [4,-5,-9, 87,180,-11,-5, 106,195,-9,-3, 135,188,12,-1],
  [5,-4,-4, 56,154,-7,-6, 169,190,8,-1, 179,177,6,-2],
  [7,-7,-4, 51,167,2,-10, 89,164,-10,-4, 130,195,12,-5, 175,185,6,0],
  [7,4,8, 51,167,12,5, 89,164,4,9, 130,195,-9,0, 175,185,-10,0],
  [8,-5,-13, 61,89,-5,4, 88,82,5,1]
 ],
 boarUpLeft:[
  [0,-2,4, 89,172,-4,-4, 121,196,11,0, 167,191,-4,-6],
  [1,1,-3, 87,170,-5,5, 139,196,6,-1, 158,167,-6,2],
  [2,-2,-5, 80,174,6,-3, 122,170,5,-5, 151,196,6,-1],
  [3,2,2, 87,163,6,4, 124,184,0,8, 165,196,-7,-4],
  [4,-5,-8, 93,184,-9,-6, 112,195,9,0, 147,190,9,-3],
  [5,-5,-5, 82,156,-9,-7, 158,190,8,-1, 181,182,5,-5],
  [7,-7,-5, 57,153,6,-8, 107,188,12,-4, 175,193,6,-4],
  [7,3,6, 57,153,9,8, 107,188,6,6, 175,193,-11,-1],
  [8,5,-8, 66,78,-4,5]
 ],
 wolfDown:[
  [0,-3,4, 94,179,-2,8, 121,195,-2,-6],
  [1,2,-8, 101,193,3,-4, 126,180,5,6],
  [2,-2,-4, 101,187,-4,0, 125,194,3,-7],
  [3,2,7, 100,183,-5,-5, 113,194,6,0],
  [4,-4,10, 100,191,-4,-7, 133,186,-5,5],
  [5,-5,-9, 87,174,4,5, 115,191,7,-5],
  [6,3,7, 92,181,2,5, 135,181,-5,-4],
  [7,2,-11, 89,195,6,0, 129,180,3,4],
  [8,-4,-10, 92,118,-6,3, 132,118,4,4]
 ],
 boarDown:[
  [0,-1,4, 85,186,2,6, 123,194,2,-5],
  [1,2,-4, 87,189,-3,-4, 126,194,1,1],
  [2,-2,-3, 85,185,-3,6, 125,194,5,-4],
  [3,2,5, 95,195,-5,-5, 141,184,-5,4],
  [4,-4,4, 89,193,2,0, 131,191,-2,-6],
  [5,-5,-4, 94,191,-7,-6, 126,183,-2,-4, 158,155,7,-3],
  [6,2,-2, 71,173,6,7, 125,182,3,4, 171,144,-6,4],
  [7,1,3, 83,193,3,-4, 132,184,-3,5],
  [8,3,-7, 70,107,-3,6, 151,107,6,4]
 ],
 wolfUp:[
  [0,-2,-11, 95,174,-4,6, 122,193,4,-6],
  [1,2,9, 101,194,-4,-5, 127,177,3,7],
  [2,-1,-12, 96,194,2,-6, 128,189,3,-4],
  [3,1,10, 101,194,3,-6, 129,175,-2,9],
  [4,-6,-7, 99,183,-4,-6, 122,195,3,-3],
  [5,-4,6, 96,169,-3,8, 120,190,6,-5],
  [6,2,-8, 102,187,-3,5, 128,173,3,3],
  [7,3,5, 106,192,-4,-6, 131,172,-4,-5],
  [8,2,13, 96,50,-6,3, 128,50,6,3]
 ],
 boarUp:[
  [0,-2,4, 97,195,-4,-3, 133,168,6,5],
  [1,3,-4, 96,193,-4,-7, 132,168,5,9],
  [2,-3,-3, 90,183,-4,5, 128,194,4,1],
  [3,1,3, 90,180,4,9, 128,195,4,-7],
  [4,-6,5, 94,190,1,-6, 129,196,4,0],
  [5,-5,-4, 94,168,-3,5, 131,190,-4,-8],
  [6,2,-4, 91,182,-4,6, 127,173,4,4],
  [7,4,3, 89,194,3,-4, 131,181,-4,7],
  [8,3,6, 75,83,-6,-6, 150,83,4,4]
 ]
};

// Joint positions are in the 224px painting. The idle beat keeps the feet
// planted. Run lift is registered against the same ground as the source cels.
const heads={Left:[54,145],DownLeft:[58,157],UpLeft:[68,115],Up:[112,72],Down:[112,155]};
const tails={Left:[187,157],DownLeft:[185,142],UpLeft:[179,169],Up:[112,176],Down:[113,77]};
const ground=[201,201,201,201,200,194,195,201,201];

function pose(file,species,view,index,[frame,nod,flick,...ends]){
 const ox=frame%4*cell,oy=Math.floor(frame/4)*cell;
 const axial=view==='Up'||view==='Down',idle=index===8,wolf=species==='wolf';
 const [hx,hy]=heads[view],[tx,ty]=tails[view];
 const pins=[],steps=5;
 function joint(x,y,dx,dy,r,turn){
  // Inverse rigid transform for one bone, measured at its distal end.
  pins.push({x:x+dx,y:y+dy,dx:dx/steps,dy:dy/steps,r2:r*r,c:Math.cos(turn/steps)-1,s:Math.sin(turn/steps)});
 }
 const lean=axial?(index%2===0?-2:2):0;
 joint(hx,hy,lean,nod,axial?48:62,axial?lean/68:nod/55);
 joint(tx,ty+(view==='UpLeft'&&!wolf?-26:0),axial?flick:0,axial?-1:flick,
       wolf?51:38,(axial?(view==='Up'?1:-1):-1)*flick/75);
 joint(115,137,0,idle?0:nod*.6,75,0);
 for(let p=0;p<ends.length;p+=4){
  const [x,y,dx,dy]=ends.slice(p,p+4);
  joint(x,y,dx,dy,idle?24:axial?28:35,(idle?-1:1)*dx/(idle?21:48));
 }
 const pixels=Buffer.alloc(cell*cell*4);
 let left=cell,top=cell,right=0,bottom=0,sole=0;
 for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
  // Integrate in short arcs so adjacent paws can pass without folding
  // their outlines over each other or pulling ink out of the silhouette.
  let sx=x,sy=y;
  for(let k=0;k<steps;k++){
   let du=0,dv=0,total=.06;
   for(const pin of pins){
    const u=sx-pin.x+k*pin.dx,v=sy-pin.y+k*pin.dy,q=(u*u+v*v)/pin.r2;
    if(q>=1)continue;
    const w=(1-q)**2/(.12+q);
    du+=w*(pin.c*u-pin.s*v-pin.dx);
    dv+=w*(pin.s*u+pin.c*v-pin.dy);
    total+=w;
   }
   sx+=du/total;sy+=dv/total;
  }
  if(sx<0||sy<0||sx>=cell-1||sy>=cell-1)continue;
  const ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy;
  let a=0,r=0,g=0,b=0;
  // Interpolate premultiplied ink at the *original* resolution. Blending
  // neighboring keyframes would double every line at moving joints.
  for(let j=0;j<2;j++)for(let i=0;i<2;i++){
   const src=((oy+iy+j)*cell*4+ox+ix+i)*4;
   const weight=(i?fx:1-fx)*(j?fy:1-fy)*file[src+3];
   r+=file[src]*weight;g+=file[src+1]*weight;b+=file[src+2]*weight;a+=weight;
  }
  if(a<.5)continue;
  const dst=(y*cell+x)*4;
  pixels[dst]=Math.round(r/a);pixels[dst+1]=Math.round(g/a);
  pixels[dst+2]=Math.round(b/a);pixels[dst+3]=Math.round(a);
  left=Math.min(x,left);right=Math.max(x,right);
  top=Math.min(y,top);bottom=Math.max(y,bottom);
  if(a>64)sole=Math.max(y,sole);
 }
 // Match the ink contrast of the untouched cels after sampling. Avoid
 // halos by excluding all semi-transparent pixels and their neighbours.
 const original=Buffer.from(pixels),stride=cell*4;
 for(let y=top+1;y<bottom;y++)for(let x=left+1;x<right;x++){
  const n=(y*cell+x)*4;
  if(original[n+3]<245||original[n-1]<245||original[n+7]<245||
     original[n+3-stride]<245||original[n+3+stride]<245)continue;
  for(let k=n;k<n+3;k++){
   const detail=original[k]*4-original[k-4]-original[k+4]-original[k-stride]-original[k+stride];
   const delta=Math.max(-12,Math.min(12,detail*.14));
   pixels[k]=Math.round(Math.max(0,Math.min(255,original[k]+delta)));
  }
 }
 const width=right-left+1,height=bottom-top+1;
 const cut=[0,0,width,height,left-112,top-204+(idle?0:ground[index]-sole)];
 return {pixels,left,top,width,height,cut};
}
for(const [key,beats] of Object.entries(rigs)){
 const [,species,view]=key.match(/^(wolf|boar)(.+)$/);
 const direction=view.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()).slice(1);
 const file=await sharp(root+'/predators-v1/'+species+'/'+direction+'.webp').ensureAlpha().raw().toBuffer();
 cuts[key]=beats.map((beat,i)=>{
  const tile=pose(file,species,view,i,beat);
  tiles.push(tile);
  return tile.cut;
 });
}

// Best shelf width within a single mobile-friendly texture. Transparent
// gutters keep linear sampling at the edges clear of other frames.
tiles.sort((a,b)=>b.height-a.height);
function pack(width){
 let x=pad,y=pad,h=0;
 for(const tile of tiles){
  if(x+tile.width+pad>width){x=pad;y+=h+pad*2;h=0}
  tile.cut[0]=x;tile.cut[1]=y;
  x+=tile.width+pad*2;h=Math.max(h,tile.height);
 }
 return y+h+pad;
}
let width=1024;
for(let w=896;w<=1800;w+=4){
 const h=pack(w);
 if(h<=2048&&w*h<width*pack(width))width=w;
}
const height=pack(width),atlas=Buffer.alloc(width*height*4);
if(height>2048||width*height>1900000)throw Error('Sprite sheet too large');
for(const t of tiles)for(let row=0;row<t.height;row++){
 const at=((t.top+row)*cell+t.left)*4;
 t.pixels.copy(atlas,((t.cut[1]+row)*width+t.cut[0])*4,at,at+t.width*4);
}
await fs.mkdir(out,{recursive:true});
const result=await sharp(atlas,{raw:{width,height,channels:4}}).webp({lossless:true}).toFile(out+'/stride.webp');
const rows=Object.entries(cuts).map(([key,frames])=>'  "'+key+'": '+JSON.stringify(frames));
await fs.writeFile('src/predator-strides.json','{\n'+rows.join(',\n')+'\n}\n');
console.log(tiles.length+' registered poses',width+'×'+height,result.size+' bytes');
