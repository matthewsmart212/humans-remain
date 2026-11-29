import {placementBounds,placementFrame,type Placement} from './world-layout';
import type {WorldAsset} from './world-assets';
import type {World} from './survival-engine';

export type FoliageViewport={x:number;y:number;width:number;height:number;scale?:number};
type Mesh={positions:{x:number;y:number}[];uv:{x:number;y:number}[];indices:number[]};
type FoliageContext=CanvasRenderingContext2D&{drawTexturedMesh?:(image:HTMLImageElement,mesh:Mesh)=>void};
export type FoliagePainting={crop:number[];anchor:number;flipX?:boolean};
type Geometry={mesh:Mesh;u:number[];v:number[];weight:number[];signature:string};
const meshes=new WeakMap<Placement,Geometry>();

/** Conservative even after rotation and bending, with no image-pixel reads. */
export function foliageVisible(p:Placement,view?:FoliageViewport){
 if(!view)return true;const b=placementBounds(p),radius=Math.hypot(b.width,b.height)*1.2;
 return p.x+radius>=view.x&&p.x-radius<=view.x+view.width&&p.y+radius>=view.y&&p.y-radius<=view.y+view.height;
}

/** The scene applies the placement transform after drawing. Convert the push
 * from walking direction to the local axes of the painted leaves. */
export function localFoliageMotion(p:Placement,motion:{x:number;y:number}){
 const angle=(p.rotation||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 return {x:(motion.x*c+motion.y*s)*(p.flipX?-1:1),y:(-motion.x*s+motion.y*c)*(p.flipY?-1:1)};
}

export function foliageMesh(p:Placement,a:WorldAsset,motion:{x:number;y:number},_time:number,reduced=false,painting?:FoliagePainting):Mesh{
 const b=placementBounds(p),anchor=painting?.anchor??placementFrame(p).anchor[1],crop=painting?.crop??a.crop;
 const signature=[...crop,anchor,!!painting?.flipX].join(',');let g=meshes.get(p);
 if(!g||g.signature!==signature){
  const rows=[0,anchor*.2,anchor*.4,anchor*.6,anchor*.8,anchor,1];
  g={mesh:{positions:[],uv:[],indices:[]},u:[],v:[],weight:[],signature};
  for(const v of rows)for(let col=0;col<=4;col++){
   const u=col/4;g.u.push(u);g.v.push(v);g.weight.push(Math.pow(Math.max(0,(anchor-v)/Math.max(.01,anchor)),1.5));
   g.mesh.positions.push({x:0,y:0});g.mesh.uv.push({x:crop[0]+(painting?.flipX?1-u:u)*crop[2],y:crop[1]+v*crop[3]});
  }
  for(let row=0;row<rows.length-1;row++)for(let col=0;col<4;col++){const i=row*5+col;g.mesh.indices.push(i,i+1,i+5,i+1,i+6,i+5)}
  meshes.set(p,g);
 }
 const local=localFoliageMotion(p,motion);
 const bx=reduced?0:b.width*local.x*.22,by=reduced?0:b.height*(local.y*.17+Math.abs(local.x)*.045);
 for(let i=0;i<g.mesh.positions.length;i++){
  const v=g.mesh.positions[i],weight=g.weight[i];
  v.x=b.x+g.u[i]*b.width+bx*weight;
  v.y=b.y+g.v[i]*b.height+by*weight;
 }
 return g.mesh;
}

export function drawFoliage(ctx:FoliageContext,image:HTMLImageElement,w:World,p:Placement,a:WorldAsset,animate=true,painting?:FoliagePainting){
 const reduced=!!w.weather?.reducedMotion,b=placementBounds(p),motion=w.foliageMotions?.[p.id];
 if(!ctx.drawTexturedMesh||reduced||!animate||!motion){
  if(painting?.flipX){ctx.save();ctx.translate(b.x*2+b.width,0);ctx.scale(-1,1)}
  ctx.drawImage(image,...(painting?.crop??a.crop) as [number,number,number,number],b.x,b.y,b.width,b.height);
  if(painting?.flipX)ctx.restore();
  return;
 }
 ctx.drawTexturedMesh(image,foliageMesh(p,a,motion,w.tick/60,false,painting));
}
