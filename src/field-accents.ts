import type {FieldPose} from './field-pose';
import {secondsSinceEquip} from './equipment-change';
import {isKnife,isSpear,isSword} from './player-gear';
import type {World} from './survival-engine';

type Context=CanvasRenderingContext2D;
type Item=NonNullable<FieldPose['item']>;
// Painted highlight segment, in each item's local drawing coordinates.
// Wooden parts keep their matte finish. No extra cold light on the axe handle.
const edges:Partial<Record<Item,readonly [number,number,number,number]>>={
 axe:[15,-25,17,-39],metalPickaxe:[-13,-43,-20,-38],repairHammer:[-12,-34,-12,-41],
 scrapKnife:[4,-15,4,-25],metalSword:[4,-21,4,-55],metalSpear:[4,-60,2,-72]
};
const rush:Partial<Record<Item,number>>={
 metalSword:60,woodenSword:62,metalSpear:75,woodenSpear:76,scrapKnife:26,woodenKnife:25
};

/** Two curved, short-lived speed lines. Their forward edge never passes
 * the painted point, even on a turn or an interrupted return. */
function streak(ctx:Context,length:number,drive:number,colour:string){
 ctx.globalAlpha*=Math.min(1,drive*1.5);
 ctx.fillStyle=colour;
 for(const side of [-1,1]){
  const tip=-length+(side<0?6:12),tail=tip+length*drive*(side<0?.64:.4);
  ctx.beginPath();
  ctx.moveTo(side*5,tip);
  ctx.quadraticCurveTo(side*11,(tip+tail)/2,side*9,tail);
  ctx.quadraticCurveTo(side*8,(tip+tail)/2,side*5,tip);
  ctx.fill();
 }
}
export function drawRush(ctx:Context,w:World,pose:FieldPose){
 const {item,hand,drive,pitch}=pose;
 const length=item&&rush[item];
 if(!length||drive<.07||w.weather?.reducedMotion)return;
 ctx.save();ctx.translate(...hand);ctx.rotate(pitch);
 streak(ctx,length,drive,edges[item]?'#d4f8ffe6':'#ffe2a6df');
 ctx.restore();
}

/** A single travelling glint just as a metal tool seats in the hand. */
export function drawEdgeLight(ctx:Context,w:World,pose:FieldPose){
 const {item,hand,pitch,flip}=pose,edge=item&&edges[item];
 if(!edge||!item||w.weather?.reducedMotion||pose.load||pose.drive)return;
 const t=(secondsSinceEquip(w)-.105)/.205;
 if(t<=0||t>=1)return;
 const [x,y,u,v]=edge,pulse=Math.sin(Math.PI*t);
 ctx.save();ctx.translate(...hand);ctx.rotate(pitch);
 if(!isKnife(item)&&!isSpear(item)&&!isSword(item))ctx.scale(flip,1);
 ctx.translate(x+(u-x)*t,y+(v-y)*t);
 ctx.rotate(.41-t*.55);
 ctx.globalAlpha*=pulse;
 ctx.fillStyle='#fff4b44f';ctx.beginPath();ctx.ellipse(0,0,4.8,4.8,0,0,Math.PI*2);ctx.fill();
 const k=pulse*7;
 ctx.fillStyle='#fffbe3';
 ctx.beginPath();ctx.moveTo(0,-k);
 ctx.quadraticCurveTo(.6,-.6,k*.74,0);ctx.quadraticCurveTo(.6,.6,0,k);
 ctx.quadraticCurveTo(-.6,.6,-k*.74,0);ctx.quadraticCurveTo(-.6,-.6,0,-k);ctx.fill();
 ctx.restore();
}
