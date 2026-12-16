import type {PredatorMotion} from './camp-predators';
import {predatorStride} from './predator-motion';
import {BOAR_ATTACKS} from './boar-hunt';
import {WOLF_ATTACKS} from './wolf-hunt';
import type {Vec} from './survival-engine';

const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const arc=(v:number)=>4*clamp(v)*(1-clamp(v));
const tau=2*Math.PI;
// In the north paintings the head swings 20–27 degrees to the right
// mid-attack. Rotate about the spine, preserve the trunk's ink mass and
// replant the lowest paw at the same height. [x,y,rotation,scale]
const north:Record<string,Record<number,number[]>>={
 wolf:{13:[34,-15,-.38,.86],14:[43,-14,-.47,.86],15:[16,1,-.22,.94],16:[11,2,-.14,.94]},
 boar:{12:[12,-10,-.18,.97],13:[32,-15,-.36,.91],14:[39,-18,-.46,.91],15:[36,-21,-.42,.91]},
};
const paintedLift=[0,1,3,7,10,6,0,0];

/** All distances here are in original artwork pixels, relative to the paws.
 * Additional beats have the same anchor, regardless of the packing trim. */
export function predatorPose(m:PredatorMotion,t:number,frame:number,extra:number,reduced:boolean){
 const wolf=m.kind==='wolf',up=m.direction==='up',down=m.direction==='down',side=!up&&!down;
 const facing=up||down?0:m.direction.includes('-')?.71:1;
 const age=t-m.since,dead=t-(m.deadAt??-Infinity),hit=t-(m.hitAt??-Infinity);
 const clock=t+m.seed*.731;
 const registration=up?north[m.kind][frame]:undefined;
 const spec=m.wolf?WOLF_ATTACKS[m.wolf.attack]:m.boar?BOAR_ATTACKS[m.boar.attack]:undefined;
 let x=0,y=0,air=0,weight=0,plant=0,tail=0,warning=0;
 let scale=1;
 if(frame>=21){
  scale=up?(wolf?.87:.9):down?.89:1;
 }else if(wolf&&frame===14&&m.wolf?.attack==='bite'){
  // Same open jaws as the leap, but a bite is planted.
  y=13;
 }
 if(!reduced){
  if(frame<8){
   const phase=predatorStride(m)%1,run=frame>=4;
   if(run){
    air=arc((phase-.13)/.62);
    const slot=extra>=0?extra*2-7:frame*2-8;
    y=paintedLift[slot]-air*(wolf?14:12);
    weight=2.5*Math.cos(phase*tau);
   }else weight=1.65*Math.cos(phase*tau*2);
   // Only the planted part of the leg travels against the body.
   plant=(phase*8%1-.5)*facing*(run?10:8)*(1-air);
   tail=(wolf?3.5:2.5)*Math.sin(phase*tau-.5);
  }else if(frame<=9||frame===17){
   weight=(wolf?1.9:2.2)*Math.sin(clock*(wolf?3.6:3.05));
   tail=(wolf?5:3)*Math.sin(clock*4.7);
  }else if(frame<=12&&spec){
   warning=clamp((age-spec.warning+spec.commit)/spec.commit);
   const rake=Math.sin(age*(wolf?27:35));
   weight=frame===10?-2.5:2+warning*3.2;
   x=facing*(3.5+warning*2);
   plant=rake*facing*(wolf?2:6);
   tail=-5*warning+3*rake;
  }else if(frame<=15){
   const launch=m.state==='attack';
   const close=m.wolf?.attack==='bite'||m.boar?.attack==='gore';
   const push=launch?(close?clamp(age/.09):0):1-clamp(age/.19);
   x-=facing*push*(close?8:4);
   if(wolf&&!close){
    // Continue the same arc through contact. A short pounce meets
    // its target at a different height than a maximum-range leap.
    const flight=launch?age:m.since-(m.footfall?.at??m.since);
    air=arc(flight/(spec?.duration??.42))*(launch?1:1-clamp(age/.105));
    y+=(frame===15?3:12)-air*16;
   }
   weight=launch?0:arc(age/.19)*4;
  }else if(frame===16){
   weight=2.6*Math.sin(age*14);
  }else if(frame<=19){
   weight=-3*arc(hit/.16);
  }else if(frame===20){
   x=5*facing*clamp(dead/.1);weight=5*clamp(dead/.1);
  }else if(frame===21){
   y=-8*arc((dead-.1)/.14);
  }else weight=5*arc((dead-.24)/.12);
  if(hit<.16){
   const recoil=arc(hit/.16);
   x+=facing*recoil*5;
   y-=recoil*2.6;
  }
 }
 return {x,y,scale,registration,air,weight,plant,tail,warning,side,up,dead};
}
export type PredatorPose=ReturnType<typeof predatorPose>;

type Mesh={positions:Vec[];uv:Vec[];indices:number[]};
const cache=new WeakMap<PredatorMotion,Mesh>();
const indices:number[]=[];
// Tighten the bands near the ankles; keep the head, face and chest together.
const rows=[-210,-130,-75,-49,-32,-17,-7,20];
const columns=[-112,-56,0,36,62,87,112];
for(let j=0;j<rows.length-1;j++)for(let i=0;i<columns.length-1;i++){
 const a=j*columns.length+i,b=a+columns.length;
 indices.push(a,b,a+1,a+1,b,b+1);
}

/** Reuse one set of local vertices per animal. Both sheets stay in the
 * same coordinate system, so a trimmed cel never shifts the ankle hinge. */
export function predatorMesh(m:PredatorMotion,p:PredatorPose,sx:number,sy:number,w:number,h:number,x:number,y:number){
 let mesh=cache.get(m);
 if(!mesh){
  const points=()=>Array.from({length:columns.length*rows.length},()=>({x:0,y:0}));
  mesh={positions:points(),uv:points(),indices};cache.set(m,mesh);
 }
 let i=0;
 for(const row of rows){
  const py=Math.min(y+h,Math.max(row,y)),ankle=clamp((py+44)/32);
  for(const col of columns){
   const px=Math.min(x+w,Math.max(col,x));
   const pos=mesh.positions[i],uv=mesh.uv[i++];
   const tail=p.side?clamp((px-35)/50):0;
   const tip=p.up?clamp((py+54)/36)*clamp((24-Math.abs(px))/19):0;
   pos.x=px+ankle*p.plant+tip*p.tail;
   pos.y=py+(1-ankle)*p.weight+tail*p.tail*(1-ankle);
   uv.x=sx+.5+(px-x)*(w-1)/w;
   uv.y=sy+.5+(py-y)*(h-1)/h;
  }
 }
 return mesh;
}
