import {recordResourceImpact} from './resource-impacts';
import {placementContact as rockContact} from './placement-contact';
export {rockContact};
import {isPickaxe,PICKAXE_GEAR} from './pickaxes';
import {hasGear} from './player-gear';
import {ORE_BONUS_CHANCE} from './ironworks-data';
import {visiblePlacements} from './layout-views';
import {placementBodies,placementBounds,type Placement} from './world-layout';
import {withinActionReach,lineClear,worldBlocked,timeOf,type World,type Vec} from './survival-engine';
import {chooseInteractionFocus} from './interaction-focus';

import {drawRockFace,rockMaterials} from './rock-surface';
import {MINEABLE_ROCKS} from './mining-rocks';
export {MINEABLE_ROCKS} from './mining-rocks';
export type RockMiningState={hp:number;hitAt:number;contact:Vec;ore?:number;brokenAt?:number};
export type MiningTarget={placement:Placement;point:Vec;distance:number;hp:number;maxHp:number;stone:number;ore:number;metalOnly:boolean};
/** One fixed roll per boulder per run, independent of hit count, tool tier and serial allocations. */
export function bonusIronOre(w:World,id:string){
 let n=(w.miningSeed??0x19341)>>>0;for(let i=0;i<id.length;i++)n=Math.imul(n^id.charCodeAt(i),16777619)>>>0;
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);n=(n^(n>>>16))>>>0;
 return n/0x100000000<ORE_BONUS_CHANCE?1:0;
}
export const canMineRock=(w:World,target:MiningTarget)=>isPickaxe(w.player.equipped)&&hasGear(w,w.player.equipped)&&(!target.metalOnly||w.player.equipped==='metalPickaxe');
export function nearbyMineableRock(w:World,angle?:number,reach=76):MiningTarget|null{
 if(!w.layout)return null;
 const candidates:MiningTarget[]=[];
 for(const p of visiblePlacements(w.layout,{x:w.player.x-reach-450,y:w.player.y-reach-450,width:2*(reach+450),height:2*(reach+450)})){
  const spec=MINEABLE_ROCKS.get(p.assetId);if(!spec||p.solid===false||w.rockMining?.[p.id]?.hp===0)continue;
  const point=rockContact(p,w.player),dx=point.x-w.player.x,dy=point.y-w.player.y,distance=Math.hypot(dx,dy);
  if(distance>reach||angle!==undefined&&Math.cos(Math.atan2(dy,dx)-angle)<Math.cos(Math.PI*.34))continue;
  const ratio=Math.max(0,distance-9)/(distance||1),near={x:w.player.x+dx*ratio,y:w.player.y+dy*ratio};
  if(!lineClear(w.player,near,w))continue;
  candidates.push({placement:p,point,distance,hp:w.rockMining?.[p.id]?.hp??spec.hp,maxHp:spec.hp,stone:spec.stone,ore:spec.ore??0,metalOnly:!!spec.metalOnly});
 }
 return chooseInteractionFocus(w,candidates.map(value=>({id:`rock:${value.placement.id}`,...value.point,available:canMineRock(w,value),value})));
}
// Keep drops in reach on clear ground beside the boots. Prefer the
// source side of the player's depth plane, so they don't cross a face.
// Split ore and stone, then try the remaining angles in a narrow gap.
function mineralLanding(w:World,from:Vec,index:number){
 const {x,y}=w.player;
 const horizontal=(from.x<x?-1:1)*(index?-1:1),vertical=from.y<y?-1:1;
 let fallback:Vec|undefined;
 for(const distance of [58,44,30]){
  for(const side of [horizontal,-horizontal])for(const turn of [1,-1,3,-3,5,-5]){
   const angle=turn*Math.PI/12;
   const point={x:x+side*distance*Math.cos(angle),y:y+vertical*distance*Math.sin(angle)};
   if(worldBlocked(w,point.x,point.y,12)||!withinActionReach(w,point))continue;
   const gap=w.loot.reduce((smallest,l)=>Math.min(smallest,Math.hypot(l.x-point.x,l.y-point.y)),Infinity);
   if(gap>=45&&Math.abs(point.x-x)>=42)return point;
   if(!fallback&&gap>=28)fallback=point;
  }
 }
 return fallback??{x,y};
}

/** A contact resolves once. Damage and yield cannot be supplied by another weapon or repeated on depleted nodes. */
export function mineRock(w:World,angle:number){
 const tool=w.player.equipped;
 if(!isPickaxe(tool)||!hasGear(w,tool)||w.phase==='over'||w.player.hp<=0||w.player.downedUntil||w.stationPanel||w.dodge)return false;
 const target=nearbyMineableRock(w,angle);if(!target||!canMineRock(w,target))return false;
 const {placement:p}=target,t=timeOf(w),hp=Math.max(0,target.hp-PICKAXE_GEAR[tool].damage);
 const ore=w.rockMining?.[p.id]?.ore??(target.ore||bonusIronOre(w,p.id));
 (w.rockMining??={})[p.id]={hp,hitAt:t,contact:target.point,ore,...(hp===0?{brokenAt:t}:{})};
 // Ground contacts are at the boulder's feet. Bring fresh chips up onto
 // the rock face. Lift south-facing labels clear of the survivor's face.
 const {x,y}=target.point;
 recordResourceImpact(w,target.metalOnly?'iron':'stone',{x:x+Math.max(-10,Math.min(10,(p.x-x)*.15)),y:y-34},hp===0);
 w.effects.push({x,y:Math.min(y,w.player.y-18),id:w.serial++,type:'hit',target:'rock',born:t,label:hp===0?(ore?'IRON ORE':'STONE'):String(PICKAXE_GEAR[tool].damage)});
 if(!w.weather?.reducedMotion)w.shakeUntil=Math.max(w.shakeUntil,t+.07);
 if(!hp){
  // Only this run's collision is opened. The authored placement and editor stay intact.
  const ignored=w.minedRockColliders??=new Set<string>();for(const c of placementBodies(p))ignored.add(c.id);
  for(const [index,kind,amount]of [[0,'stone',target.stone],[1,'ironOre',ore]] as const){
   if(!amount)continue;
   const drop=mineralLanding(w,target.point,index);
   w.loot.push({...drop,id:w.serial++,kind,amount,sourceRockId:p.id,flight:{from:target.point,born:t,lands:t+.45+index*.08}});
  }
  w.notice=`Boulder broken · ${target.stone} stone${ore?` + ${ore} iron ore`:''}`;w.noticeUntil=t+2.5;
 }
 return true;
}


type RockBounds = ReturnType<typeof placementBounds>;
type RockPoint = readonly [number, number];

function fillFace(ctx:CanvasRenderingContext2D, points:readonly RockPoint[], color:string) {
 ctx.beginPath();
 ctx.moveTo(...points[0]);
 for (let i=1; i<points.length; i++) ctx.lineTo(...points[i]);
 ctx.closePath();
 ctx.fillStyle=color;
 ctx.fill();
}

// Narrow, tapered clefts and a light-catching lip expose fresh material under the weathered face.
const split:RockPoint[]=[[.35,.34],[.43,.44],[.414,.50],[.52,.567],[.504,.64],[.56,.735],[.489,.646],[.502,.578],[.397,.511],[.417,.45]];
const splitLip:RockPoint[]=[[.349,.342],[.418,.449],[.398,.511],[.495,.575],[.389,.514],[.41,.451]];
const leftBranch:RockPoint[]=[[.409,.509],[.349,.533],[.313,.509],[.259,.552],[.314,.522],[.349,.547]];
const rightBranch:RockPoint[]=[[.501,.637],[.57,.604],[.6,.536],[.671,.51],[.611,.547],[.58,.618]];

function drawFracture(ctx:CanvasRenderingContext2D, b:RockBounds, damage:number, iron:boolean) {
 ctx.save();
 ctx.translate(b.x,b.y);
 ctx.scale(b.width,b.height);
 // The split lengthens toward the base as the boulder loses strength.
 const length=.48+damage*.52;
 ctx.translate(.42*(1-length),.51*(1-length));
 ctx.scale(length,length);
 fillFace(ctx,split,'rgba(41,34,28,.85)');
 fillFace(ctx,splitLip,iron?'rgba(213,167,119,.78)':'rgba(211,199,167,.69)');
 if(damage>=.35) fillFace(ctx,leftBranch,'rgba(48,39,32,.75)');
 if(damage>=.65) fillFace(ctx,rightBranch,'rgba(45,37,31,.83)');
 ctx.restore();
}

// Offset into separate areas of the original painted surface for each broken fragment.
const rubble = [
 {x:.08,y:-.22,width:.22,height:.18,u:.49,v:.47,flip:false},
 {x:-.20,y:-.11,width:.32,height:.24,u:.39,v:.58,flip:true},
 {x:.245,y:-.035,width:.23,height:.15,u:.48,v:.62,flip:false},
 {x:-.035,y:.015,width:.16,height:.105,u:.52,v:.60,flip:false},
 {x:-.29,y:.038,width:.084,height:.063,u:.42,v:.44,flip:true},
];
const shard:RockPoint[]=[[-.51,-.40],[-.19,-.92],[.21,-1],[.49,-.65],[.39,-.21],[.10,0],[-.34,-.13]];
const cleavedEdge:RockPoint[]=[[-.51,-.40],[-.19,-.24],[.20,-.34],[.49,-.65],[.39,-.21],[.1,0],[-.34,-.13]];

function drawRubble(ctx:CanvasRenderingContext2D, image:HTMLImageElement, crop:readonly number[], p:Placement, b:RockBounds, iron:boolean) {
 const [sx,sy,sw,sh]=crop;
 for(const piece of rubble) {
  ctx.save();
  ctx.translate(p.x+piece.x*b.width,p.y+piece.y*b.height);
  ctx.scale(piece.width*b.width*(piece.flip?-1:1),piece.height*b.height);
  ctx.beginPath();
  ctx.ellipse(.03,-.06,.55,.18,0,0,Math.PI*2);
  ctx.fillStyle='rgba(32,32,24,.24)';
  ctx.fill();
  fillFace(ctx,shard,iron?'#665445':'#716b59');
  ctx.clip();
  ctx.drawImage(image,sx+(piece.u-.07)*sw,sy+(piece.v-.07)*sh,.14*sw,.14*sh,-.52,-1,1.04,1.01);
  fillFace(ctx,cleavedEdge,iron?'rgba(60,41,31,.55)':'rgba(52,49,38,.49)');
  ctx.restore();
 }
}

export function drawMineableRock(ctx:CanvasRenderingContext2D,image:HTMLImageElement,w:World,p:Placement,crop:readonly number[]){
 const spec=MINEABLE_ROCKS.get(p.assetId);
 if(!spec)return false;
 const b=placementBounds(p),state=w.rockMining?.[p.id];
 const age=state?Math.max(0,timeOf(w)-state.hitAt):Infinity;
 const motion=!w.weather?.reducedMotion,iron=!!spec.metalOnly;
 if(state?.hp===0){
  drawRubble(ctx,image,crop,p,b,iron);
 }else{
  ctx.save();
  if(motion&&age<.18)ctx.translate(Math.sin(age*90)*(1-age/.18)*2*p.scale,0);
  drawRockFace(ctx,image,crop,b,rockMaterials.get(p.assetId)!);
  if(state)drawFracture(ctx,b,1-state.hp/spec.hp,iron);
  ctx.restore();
 }
 return true;
}
