import {HQ_SOUTH_ROOF} from './headquarters-south-art';
import {TREATMENT_IDLE_FRAMES} from './treatment-animation-art';
import {WORKSHOP_IDLE_FRAMES} from './workshop-animation-art';
import {BUNKER_IMAGE} from './camp-fixture-collision';
import type {Placement} from './world-layout';

type Point={x:number;y:number};
type Mesh={uv:Point[];positions:Point[];indices:number[]};
type Canvas=CanvasRenderingContext2D&{drawTexturedMesh?:(image:HTMLImageElement,m:Mesh)=>void};
type Bounds={x:number;y:number;width:number;height:number};
type Cloth={width:number;height:number;left:number;right:number;pin:number;hem:number;travel:number};

// Trace only the hanging cloth on each original painting. A fixed collar of
// vertices isolates the motion from masonry, tent poles, ropes and floor.
const fabrics=new Map<string,Cloth>([
 [HQ_SOUTH_ROOF,{width:1536,height:1024,left:324,right:430,pin:537,hem:711,travel:10}],
 [WORKSHOP_IDLE_FRAMES[0],{width:627,height:627,left:144,right:177,pin:265,hem:323,travel:3.7}],
 [BUNKER_IMAGE,{width:896,height:819,left:488,right:540,pin:449,hem:545,travel:6}],
 [TREATMENT_IDLE_FRAMES[0],{width:1254,height:1254,left:406,right:644,pin:298,hem:482,travel:6}],
]);
const meshes=new WeakMap<Placement,Mesh>();

export function campBreeze(t:number){
 return .58+.3*Math.sin(.91*t)+.17*Math.sin(1.63*t+.4);
}

/** A single textured draw replaces the ordinary sprite. No copied silhouette,
 * alpha seam, extra image or simulation state. The top row stays nailed down. */
export function paintCampCloth(ctx:Canvas,p:Placement,image:HTMLImageElement,source:string,b:Bounds,t:number){
 if(!ctx.drawTexturedMesh)return false;
 const fabric=fabrics.get(source);
 if(!fabric)return false;
 const {width,height,left,right,pin,hem,travel}=fabric;
 let mesh=meshes.get(p);
 if(!mesh){
  mesh={uv:[],positions:[],indices:[]};
  const margin=travel*2.2;
  const columns=[0,left-margin,left,(left+right)/2,right,right+margin,width];
  const rows=[0,pin,pin+(hem-pin)*.35,pin+(hem-pin)*.72,hem,hem+margin,height];
  for(const y of rows)for(const x of columns){
   const i=mesh.uv.length,n=columns.length;
   mesh.uv.push({x,y});mesh.positions.push({x:0,y:0});
   if(x&&y)mesh.indices.push(i-n-1,i-n,i-1,i-n,i,i-1);
  }
  meshes.set(p,mesh);
 }
 const awning=source===TREATMENT_IDLE_FRAMES[0],wind=campBreeze(t)*travel;
 for(let i=0;i<mesh.uv.length;i++){
  const {x,y}=mesh.uv[i],v=mesh.positions[i];
  v.x=b.x+b.width*x/width;v.y=b.y+b.height*y/height;
  if(y<=pin||y>hem||x<left||x>right)continue;
  const u=(x-left)/(right-left),drop=(y-pin)/(hem-pin);
  const wave=Math.sin(3.1*t+p.x*.012+u*1.6-drop*2.3);
  const lift=wind*drop*(.63+.37*Math.sin(4.7*t-u*2.5-drop));
  v.x+=wind*drop*(.34+.66*wave)*b.width/width;
  v.y-=lift*(awning?1:.45)*b.height/height;
 }
 ctx.drawTexturedMesh(image,mesh);
 return true;
}
