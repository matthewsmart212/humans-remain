import {WIND_CUTS} from './wind-art';
import type {Placement} from './world-layout';

type Point={x:number;y:number};
type Mesh={positions:Point[];uv:Point[];colors:Float32Array[];indices:number[];immutable:true};
type Brush=CanvasRenderingContext2D&{drawTexturedMesh?:(image:HTMLImageElement,mesh:Mesh)=>void};
const ease=(x:number)=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)};

// Extents and uphill bends, relative to each tread's foot. Arms run
// into the local buttresses and dip under the soil at accessible ends.
// The short arms at the pump, spring and bell leave the work areas open.
const shoulders:Record<string,[number,number,number,number]>={
 'wind-ridge-2358-5734':[864,606,116,34],
 'wind-ridge-2446-6392':[686,767,47,128],
 'wind-ridge-2475-7856':[416,741,102,80],
 'wind-ridge-2881-8394':[665,609,112,29],
 'wind-ridge-2842-9570':[656,612,92,6],
 'wind-ridge-2867-9822':[737,587,63,105],
 'wind-ridge-2609-10688':[471,634,114,43],
 'wind-ridge-2451-11015':[754,434,53,71],
 'wind-ridge-2367-11836':[624,426,41,13],
 'wind-ridge-2940-12273':[488,621,105,-14],
 'wind-ridge-2971-12461':[479,524,68,81],
 'wind-ridge-2770-12778':[357,493,79,19],
};
const terraces=new Map<string,Mesh>();

// Sample the fractured flanks of the stair painting, excluding the
// carved centre. An overlapping upper bed and a lower, irregular face
// share a fault line. Vary their exposure to avoid mirrored end caps.
function terrace(id:string,row:number,height:number):Mesh{
 const [west,east,leftBend,rightBend]=shoulders[id];
 const positions:Point[]=[],uv:Point[]=[],indices:number[]=[],colors:Float32Array[]=[];
 const cols=20,rows=8;
 for(const side of [-1,1]){
  const extent=side<0?west:east,turn=side<0?leftBend:rightBend;
  const seed=extent*.71;
  for(let band=0;band<2;band++){
   const outer=band===0;
   const from=outer?extent*.37:93,to=outer?extent:extent*.76;
   const left=(side<0)===outer;
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows;
    const reach=from+(to-from)*u;
    const d=reach/extent,phase=d*10+seed;
    const fault=7*Math.sin(phase)+4*Math.cos(phase*2.1)+2*Math.cos(phase*5.8);
    const brow=height*(.87+.16*Math.sin(phase*.53))*(outer?(row===0?1.43:1.2):.96);
    const base=-turn*d*d+fault-(outer?17:4);
    const x=side*(reach+13*(v-.5)*Math.cos(phase*.78));
    const y=base+(v-.86)*brow;
    const tip=ease(u/.27)*ease((1-u)/.33);
    const lip=ease((v-.02)/.28)*ease((1-v)/.26);
    const light=.79+(1-v)*.23+.045*Math.sin(phase);
    const a=tip*lip*(outer?.78:.93);
    positions.push({x,y});
    const along=outer?u:1-u;
    uv.push({x:left?263-248*along:482+330*along,y:row*172+4+v*163});
    colors.push(new Float32Array([light,light,light+(row?.042:0),a]));
    if(i&&j){
     const k=positions.length-1;
     indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
    }
   }
  }
 }
 return {positions,uv,colors,indices,immutable:true};
}
export function drawTerrace(ctx:Brush,p:Placement,imgs:Record<string,HTMLImageElement>,row:number,height:number){
 const image=imgs['placed:'+WIND_CUTS];
 if(!image||!ctx.drawTexturedMesh||!Object.hasOwn(shoulders,p.id))return;
 let mesh=terraces.get(p.id);
 if(!mesh){mesh=terrace(p.id,row,height);terraces.set(p.id,mesh)}
 ctx.save();ctx.scale(p.scale,p.scale);
 ctx.drawTexturedMesh(image,mesh);
 ctx.restore();
}
