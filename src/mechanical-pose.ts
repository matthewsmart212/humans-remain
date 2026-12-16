import type {Vec} from './survival-engine';

export type Pose=(x:number,y:number)=>Vec;
type MeshCanvas=CanvasRenderingContext2D&{
 drawTexturedMesh?:(image:HTMLImageElement,mesh:{positions:Vec[];uv:Vec[];indices:number[]})=>void;
};

export function ease(n:number){
 const u=Math.max(0,Math.min(1,n));
 return u*u*(3-2*u);
}

// A single textured draw for a painted cell. Vertices are split at 32px
// intervals (24 on the Yardkeeper) so the plates can move around their joints
// without splitting a seam or decoding a second set of sheets on mobile.
const segments=12,columns=segments+1,indices:number[]=[];
const cache=new Map<number,Vec[]>();
for(let y=0;y<segments;y++)for(let x=0;x<segments;x++){
 const i=y*columns+x;
 indices.push(i,i+1,i+columns,i+1,i+columns+1,i+columns);
}
function sourcePoints(sx:number,sy:number,cell:number){
 const key=cell*1e8+sx*1e4+sy;
 let uv=cache.get(key);
 if(!uv){
  uv=[];
  const step=cell/segments;
  for(let y=0;y<=segments;y++)for(let x=0;x<=segments;x++)uv.push({x:sx+x*step,y:sy+y*step});
  cache.set(key,uv);
 }
 return uv;
}

// The Skia adapter's hit flash is an image paint, so use the exact painted
// key and unmodified light anchors for that instant and on plain canvases.
export const canPose=(ctx:MeshCanvas,reduced:boolean,flash=false)=>!!ctx.drawTexturedMesh&&!reduced&&!flash;

export function drawPose(ctx:MeshCanvas,image:HTMLImageElement,sx:number,sy:number,cell:number,pose?:Pose){
 if(!pose||!ctx.drawTexturedMesh){ctx.drawImage(image,sx,sy,cell,cell,0,0,cell,cell);return}
 const uv=sourcePoints(sx,sy,cell),positions:Vec[]=[];
 for(const p of uv)positions.push(pose(p.x-sx,p.y-sy));
 ctx.drawTexturedMesh(image,{uv,positions,indices});
}

// Interpolate in the same triangle as the renderer, including at the mirrored
// atlas edge. Lights, warning silhouettes and tool flares then follow the art.
export function onPose(pose:Pose|undefined,x:number,y:number,cell=384){
 if(!pose)return{x,y};
 const step=cell/segments,x0=Math.min(cell-step,Math.floor(x/step)*step),y0=Math.min(cell-step,Math.floor(y/step)*step);
 const u=(x-x0)/step,v=(y-y0)/step;
 const b=pose(x0+step,y0),c=pose(x0,y0+step);
 const far=u+v>1,a=far?pose(x0+step,y0+step):pose(x0,y0);
 const wb=far?1-v:u,wc=far?1-u:v;
 return{x:a.x+(b.x-a.x)*wb+(c.x-a.x)*wc,y:a.y+(b.y-a.y)*wb+(c.y-a.y)*wc};
}
