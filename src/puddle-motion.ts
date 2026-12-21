import {FOOTFALL_LIFE,type Footfall} from './footfall';
import {ASSET_BY_ID} from './world-assets';
import {placementBounds,placementPoint,type Placement,type WorldLayout} from './world-layout';
import type {World} from './survival-engine';
import {liquidRain} from './wind-weather';

export type PuddleRipple={placementId:string;x:number;y:number;age:number;power:number;side:number};
export type PuddleMotion={layout?:WorldLayout;x:number;y:number;phase:number;trail?:Footfall[];wet?:string;effects:PuddleRipple[]};
const puddles=new WeakMap<WorldLayout,Placement[]>();
function waterPlacements(layout:WorldLayout){let list=puddles.get(layout);if(!list){list=layout.items.filter(p=>ASSET_BY_ID.get(p.assetId)?.puddle);puddles.set(layout,list)}return list}

/** The same water outline is used for foot contact and ripple clipping. */
export function pointInPuddle(p:Placement,x:number,y:number){
 const pool=ASSET_BY_ID.get(p.assetId)?.puddle;if(!pool)return false;
 const b=placementBounds(p);
 // Reject distant feet before inverse-rotating into each puddle. This bound
 // encloses all four corners at any angle, including off-centre anchors.
 const extent=Math.max(p.x-b.x,b.x+b.width-p.x)+Math.max(p.y-b.y,b.y+b.height-p.y);
 if(Math.abs(x-p.x)>extent||Math.abs(y-p.y)>extent)return false;
 const [lx,ly]=placementPoint(p,x,y,true),u=(lx-b.x)/b.width,v=(ly-b.y)/b.height;
 if(u<0||u>1||v<0||v>1)return false;
 if(!insideContour(pool.water,u,v))return false;
 if(pool.islands)for(const rock of pool.islands)if(insideContour(rock,u,v))return false;
 return true;
}
function insideContour(water:number[][],u:number,v:number){
 let inside=false;for(let i=0,j=water.length-1;i<water.length;j=i++){
  const [ax,ay]=water[i],[bx,by]=water[j];if((ay>v)!==(by>v)&&u<(bx-ax)*(v-ay)/(by-ay)+ax)inside=!inside;
 }return inside;
}

/** Fixed-step, distance-driven contacts. Rendering never creates effects. */
export function stepPuddles(w:World,dt:number){
 const p=w.player;
 let s=w.puddleMotion;
 if(!s||s.layout!==w.layout){s=w.puddleMotion={layout:w.layout,x:p.x,y:p.y,phase:p.walkDistance,effects:[]};return}
 for(const e of s.effects)e.age+=dt;
 if(s.effects.length)s.effects=s.effects.filter(e=>e.age<1.15);
 const dx=p.x-s.x,dy=p.y-s.y,distance=Math.hypot(dx,dy),oldPhase=s.phase;
 s.x=p.x;s.y=p.y;s.phase=p.walkDistance;
 const suppressed=!w.layout||w.scene||w.phase==='over'||w.bruteGrab||p.downedUntil||p.hp<=0||distance>40;
 if(s.trail?.length){
  if(suppressed||w.weather?.reducedMotion)s.trail.length=0;
  else{
   for(const mark of s.trail)mark.age+=dt;
   while(s.trail.length&&s.trail[0].age>=FOOTFALL_LIFE)s.trail.shift();
  }
 }
 if(!w.layout||suppressed||!p.moving||distance<.01){s.wet=undefined;return}
 // The leading boot lands about 1/8 of a stride into each half-cycle.
 // Use the painted phase for the foot, even when entering from dry ground.
 const half=(d:number)=>Math.floor((d+98)%112/56);
 const footfall=half(oldPhase)!==half(p.walkDistance);
 const side=(half(p.walkDistance)?-1:1)*(dx<-.01?-1:1);
 const vx=dx/distance,vy=dy/distance;
 const fx=p.x-vy*9*side+vx*8,fy=p.y+vx*4*side;
 const wet=waterPlacements(w.layout).find(item=>pointInPuddle(item,fx,fy));
 if(wet&&(footfall||s.wet!==wet.id)){
  const b=placementBounds(wet),[x,y]=placementPoint(wet,fx,fy,true);
  s.effects.push({placementId:wet.id,x:(x-b.x)/b.width,y:(y-b.y)/b.height,age:0,power:p.sprinting?1:.48,side});
  if(s.effects.length>36)s.effects.splice(0,s.effects.length-36);
 }
 if(!w.weather?.reducedMotion&&(footfall||wet&&s.wet!==wet.id)){
  const run=Math.min(1,p.runBlend??(p.sprinting?1:0));
  const water=!!wet||liquidRain(w)>.55;
  const power=water?.57+.43*run:.34+.66*run;
  const trail=s.trail??=[];
  trail.push({x:fx,y:fy,dx:vx,dy:vy,side,age:0,wet:water,power});
  if(trail.length>3)trail.shift();
 }
 s.wet=wet?.id;
}
