import {worksMetalFilter} from './robot-yard-world-style';
import {nightStrength} from './camp-lighting';
import {drawSemaphore} from './terrace-semaphore';
import {drawCalibrationArm} from './terrace-calibration';
import {yardPoint,yardUnit} from './depot-space';
import type {RobotYardFixture} from './robot-yard-fixtures';
import {drawTerraceBelt} from './terrace-belt';
import {terraceCycle} from './terrace-cycle';
import {drawTerraceFoundry} from './terrace-foundry';
import {drawTerraceCrane,drawTerracePress} from './terrace-press';
import {drawTerraceReceiver} from './terrace-receiver';
import {drawTerraceCar,drawTerraceCoupling} from './terrace-train-art';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import type {YardCover} from './railworks-cover';
import {STEP,type World} from './survival-engine';

type Draw={y:number;draw:()=>void};
type Context=CanvasRenderingContext2D;
type Art=Record<string,HTMLImageElement>;
type Cycle=ReturnType<typeof terraceCycle>;
const origin=yardPoint(0,0);
const dims:Record<string,[number,number]>={
 'dispatch-office':[882,697],'calibration-annex':[973,653],
 'ore-foundry':[1868,776],'ingot-incline':[800,1243],
 'flywheel-press':[752,686],'loading-jib':[1023,719],
};

export function animatedMachine(ctx:Context,images:Art,f:RobotYardFixture,cycle:Cycle,draws:Draw[],night:number,cover?:YardCover){
 const image=images[f.key],size=dims[f.id];
 if(!image||!size)return false;
 const crane=f.id==='loading-jib';
 if((crane||f.id==='flywheel-press')&&(!images['robot-yard:terrace-press']||!images['robot-yard:terrace-crane']))return false;
 const b=f.bounds;
 const draw=(hoist:boolean)=>{
  ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width/size[0],b.height/size[1]);
  if(crane||f.id==='flywheel-press'||f.id==='ingot-incline')ctx.filter=worksMetalFilter;
  switch(f.id){
   case 'calibration-annex':drawCalibrationArm(ctx,image,cycle.t);break;
   case 'dispatch-office':drawSemaphore(ctx,image,cycle.t,night);break;
   case 'ore-foundry':drawTerraceFoundry(ctx,image,cycle.foundry,cycle.t);break;
   case 'ingot-incline':drawTerraceBelt(ctx,image,cycle.t);break;
   case 'flywheel-press':drawTerracePress(ctx,image,cycle.press);break;
   case 'loading-jib':drawTerraceCrane(ctx,image,cycle.press,cycle.slot,hoist?'hoist':'tower');break;
  }
  ctx.restore();
 };
 const body={y:f.depth,draw:()=>draw(false)};
 draws.push(body);cover?.(body,b);
 if(crane){
  // The tower stands behind the wagon, but its chain lowers over the deck.
  const hoist={y:yardPoint(0,817).y,draw:()=>draw(true)};
  draws.push(hoist);cover?.(hoist,{...b,x:b.x-55*yardUnit,width:b.width+55*yardUnit});
 }
 return true;
}

export function addTerraceFreight(ctx:Context,images:Art,w:World,view:YardBox,draws:Draw[],cover?:YardCover){
 const cycle=terraceCycle(w),reduced=!!w.weather?.reducedMotion;
 const {wagon,engine,returning,bars,distance,t}=cycle;
 function add(x:number,y:number,width:number,height:number,depth:number,paint:()=>void){
  const bounds={...yardPoint(x,y),width:width*yardUnit,height:height*yardUnit};
  if(!yardOverlaps(view,bounds))return;
  const drawable={y:origin.y+depth*yardUnit,draw:()=>{
   ctx.save();ctx.translate(origin.x,origin.y);ctx.scale(yardUnit,yardUnit);
   paint();ctx.restore();
  }};
  draws.push(drawable);cover?.(drawable,bounds);
 }
 if(images['robot-yard:terrace-wagon']&&images.terraceShunter){
  add(wagon.x-90,wagon.y-100,280,220,wagon.y-2,()=>drawTerraceCoupling(ctx,wagon,engine));
  for(const car of [wagon,engine]){
   const motor=car===engine;
   add(car.x-(motor?150:95),car.y-160,motor?300:190,motor?263:226,car.y+(motor?.3:0),
    ()=>drawTerraceCar(ctx,images,car,motor,bars,distance,w.tick*STEP,returning,reduced,nightStrength(w)));
  }
 }
 add(1575,1010,175,185,1183,()=>drawTerraceReceiver(ctx,images,t,reduced));
}
