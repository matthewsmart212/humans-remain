import {yardPoint,yardUnit as U} from './depot-space';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {residentDrawables} from './yard-resident-art';
import {walkerFistOffset,WALKER_DISPLAY} from './walker-sprites';
import type {YardResident} from './yard-residents';
import type {Direction} from './survival-engine';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Draw={y:number;bounds:YardBox;draw:()=>void};
const headings:Direction[]=['right','down-right','down','down-left','left','up-left','up','up-right'];
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)};
const blend=(a:Pin,b:Pin,t:number):Pin=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const distance=(a:Pin,b:Pin)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function walkOn(path:readonly Pin[],amount:number){
 const legs=path.slice(1).map((p,i)=>distance(path[i],p));
 let total=legs.reduce((a,b)=>a+b,0),d=total*amount,part=d;
 let i=0;while(i<legs.length-1&&part>legs[i])part-=legs[i++];
 const a=path[i],b=path[i+1],len=legs[i]||1;
 return {at:blend(a,b,part/len),heading:[(b[0]-a[0])/len,(b[1]-a[1])/len] as Pin,steps:d*U};
}
export type YardWorksHaul={
 cargo:Pin; foot:Pin; contact:Pin; fist:Pin; bed?:Pin; handle?:Pin; heading:Pin;
 walker:YardResident; mode:'carry'|'cart'; engagement:number;segment?:string;
};
type Segment={id:string;start:number;end:number;route:readonly Pin[];mode?:'carry'|'cart';transfer?:number;
 walkerId?:string;gaitOffset?:number;pickupDirection?:Direction;departAt?:number;arriveAt?:number};
const halfBed=213/370;
const halfHeight=150/278;
const cartWidth=23,cartHeight=17;
const cartDeck=5.1;
const gripX=(58/370-halfBed)*cartWidth;
const gripY=(26/278-halfHeight)*cartHeight;

/**
 * The part and worker are sampled together. A walk gait is drawn pass-by-pass
 * below the same upper-body grip frame; the authored metal grip and wheel
 * contacts use the actual cart art registration rather than a bounding box.
 */
export function yardWorksHaulAt(segment:Segment,t:number,anchorAt:(n:number)=>Pin):YardWorksHaul|undefined {
 if(t<segment.start||t>segment.end)return;
 const local=(t-segment.start)/(segment.end-segment.start),mode=segment.mode??'carry';
 const start=segment.departAt??segment.transfer??.10,end=segment.arriveAt??1-(segment.transfer??.11);
 const attach=smooth(local/start),detach=smooth((local-end)/(1-end));
 const travelling=local>start&&local<end;
 const walk=walkOn(segment.route,clamp((local-start)/(end-start)));
 const a=segment.route[0],b=segment.route[segment.route.length-1];
 const base=distance(a,b)||1;
 const [dx,dy]=mode==='carry'?[(b[0]-a[0])/base,(b[1]-a[1])/base]:walk.heading;
 const travelDirection=headings[(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8];
 const turn=segment.pickupDirection?smooth((local-start)/.084):1;
 const direction=segment.pickupDirection&&turn<.5?segment.pickupDirection:travelDirection;
 const sign=dx<-.03?-1:1;
 const shear=dy*.10;
 const f=walkerFistOffset(direction,5);
 const bed:Pin|undefined=mode==='cart'?[walk.at[0],walk.at[1]-cartDeck]:undefined;
 const handle:Pin|undefined=bed?[bed[0]+gripX*sign,bed[1]+gripY+shear*gripX]:undefined;
 const foot:Pin=handle?[handle[0]-f.x/U-dx*.48,handle[1]-f.y/U+.24]:walk.at;
 const plant=yardPoint(...foot);
 const fist:Pin=[foot[0]+f.x/U,foot[1]+f.y/U];
 const gripA=segment.pickupDirection?walkerFistOffset(segment.pickupDirection,5):f;
 const gripB=walkerFistOffset(travelDirection,5);
 const grip=blend([gripA.x/U,gripA.y/U],[gripB.x/U,gripB.y/U],turn);
 const contact:Pin=handle??[foot[0]+grip[0],foot[1]+grip[1]];
 const carried:Pin=bed??[contact[0]+dx*2,contact[1]-1.2];
 const cargo=blend(blend(anchorAt(segment.start),carried,attach),anchorAt(segment.end),detach);
 const engagement=mode==='cart'?1:attach*(1-detach);
 const walker:YardResident={...plant,id:segment.walkerId??'works-hauler-'+segment.id,kind:'scrap-walker',direction,
  moving:travelling,walkDistance:(segment.gaitOffset??0)+walk.steps,next:0,activity:travelling?'walk':'work',
  activityTime:.86,remaining:0,duty:'controls'};
 return {cargo,foot,contact,fist,bed,handle,heading:walk.heading,walker,mode,engagement,segment:segment.id};
}

function stroke(ctx:CanvasRenderingContext2D,a:Pin,b:Pin,color:string,width:number){
 ctx.lineWidth=width*U;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
}
function drawWorldLink(ctx:CanvasRenderingContext2D,a:Pin,b:Pin,power:number){
 const A=yardPoint(...a),B=yardPoint(...b);
 if(Math.hypot(A.x-B.x,A.y-B.y)<.75*U)return;
 ctx.save();ctx.globalAlpha*=power;ctx.lineCap='round';
 const source=[A.x,A.y] as const,dest=[B.x,B.y] as const;
 stroke(ctx,source,dest,'#221b17',2.6);
 stroke(ctx,source,dest,'#75604c',1.32);
 stroke(ctx,source,dest,'#b88d58',.46);
 ctx.restore();
}
function mask(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,draw:()=>void){
 ctx.save();ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w,y);ctx.lineTo(x+w,y+h);
 ctx.lineTo(x,y+h);ctx.closePath();ctx.clip();draw();ctx.restore();
}

/** Matching leg gait and posed arms preserve the illustrated character's
 * silhouette while its cargo is an independent object with one owner. */
export function drawYardWorksHauler(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:YardBox,
 haul:YardWorksHaul,reduced:boolean):Draw[]{
 const result:Draw[]=[],r=haul.walker;
 if(haul.bed){
  const p=yardPoint(...haul.bed),[dx,dy]=haul.heading,sign=dx<-.03?-1:1;
  const bounds={x:p.x-cartWidth*.62*U,y:p.y-cartHeight*.7*U,width:cartWidth*1.24*U,height:cartHeight*1.6*U};
  if(yardOverlaps(view,bounds))result.push({y:p.y+cartDeck*U,bounds,draw:()=>{
   const cargoCart=images['robot-yard:factory-handcart'];
   drawActorGroundShadow(ctx,p.x,p.y+(cartDeck+.5)*U,12*U,2.8*U);
   if(cargoCart){ctx.save();ctx.translate(p.x,p.y);ctx.transform(sign,dy*.1*sign,0,1,0,0);
    ctx.drawImage(cargoCart,-cartWidth*halfBed*U,-cartHeight*halfHeight*U,cartWidth*U,cartHeight*U);ctx.restore()}
  }});
 }
 const upper=residentDrawables(ctx,images,[{...r,moving:false,activity:'work',activityTime:.86}],view,reduced)[0];
 const legs=residentDrawables(ctx,images,[r],view,reduced)[0];
 if(upper&&legs){
  const b=upper.bounds,cut=r.y-WALKER_DISPLAY*.30;
  result.push({y:r.y,bounds:b,draw:()=>{
   if(haul.engagement)drawWorldLink(ctx,haul.fist,haul.contact,haul.engagement);
   mask(ctx,b.x-1,b.y-1,b.width+2,cut-b.y+1,upper.draw);
   mask(ctx,b.x-1,cut,b.width+2,b.y+b.height+6-cut,legs.draw);
  }});
 }
 return result;
}
