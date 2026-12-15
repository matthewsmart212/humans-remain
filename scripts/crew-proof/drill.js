// The private clearing is a visual practice space. It never opens a run,
// touches persistent inventory or adds items to the title-screen game.
import {createWorld,movePlayer,requestAttack,stepAxe,stepSpear,stepSword,stepBow,
 doAction,dodgePlayer,timeOf,DIRECTION_ANGLES,STEP} from '../../src/survival-engine';
import {startExpedition} from '../../src/run-progression';
import {emptyLayout} from '../../src/world-layout';
import {gear,isGear,canChangeEquipment} from '../../src/player-gear';
import {ensurePatchQuest} from '../../src/patch-quest';
import {setItemCount,expeditionKit} from '../../src/expedition-inventory';
import {isProvision} from '../../src/food-provisions-data';
import {selectQuickItem,selectedQuickItem} from '../../src/quick-items';
import {stepPuddles} from '../../src/puddle-motion';
import {playerMovementImagesForRole} from '../../src/gameplay-artwork';
import {FIELD_GEAR_IMAGES} from '../../src/field-gear';
import {PATCH_SCENERY_IMAGE} from '../../src/patch-art';
import {PROVISION_IMAGES} from '../../src/food-provisions-art';
import {drawActorGroundShadow} from '../../src/actor-ground-shadow';
import {drawWorker} from '../../src/worker-renderer';
import {drawFootfalls} from '../../src/footfall';
import {bowArrowDrawables} from '../../src/bow-art';

export const roles=['hunter','survivor','engineer','medic'];
export const sources={...playerMovementImagesForRole('hunter'),...FIELD_GEAR_IMAGES,...PROVISION_IMAGES,
 patchScenery:PATCH_SCENERY_IMAGE,soil:'/survival/world-ground-v3/clear-earth.webp',grass:'/survival/camp-ground-v3/bonfire-clearing.webp'};
export const directions=['up','up-right','right','down-right','down','down-left','left','up-left'];
export const bearings=['N','NE','E','SE','S','SW','W','NW'];
const meals={meal:'cookedMeat',rabbitMeal:'cookedRabbit',venisonMeal:'cookedVenison',fishMeal:'cookedFish',carpMeal:'cookedCarp',pikeMeal:'cookedPike'};
const food=item=>isProvision(item)?item:meals[item];
export function actionLabel(item){
 if(food(item))return 'Eat';
 return ({torch:'Light',scanner:'Power',fists:'Punch',fishingRod:'Cast',repairHammer:'Mend',bow:'Draw',
  woodenPickaxe:'Mine',metalPickaxe:'Mine',woodenSpear:'Thrust',metalSpear:'Thrust'})[item]??'Swing';
}
const input=direction=>{
 const angle=DIRECTION_ANGLES[direction];
 return {x:Math.cos(angle),y:Math.sin(angle)};
};
const camera=stage=>1.41-.41*stage.wide*stage.wide*(3-2*stage.wide);
export function practice(role){
 const w=createWorld({...emptyLayout(),spawn:{x:1530,y:1560}});
 startExpedition(w);
 const p=w.player,bag=gear(w).bag;
 w.editorPreview=w.combatTest=w.tools.torch=true;
 w.survivorRole=role;
 p.direction='down';w.enemies=[];w.animals=[];w.breakables=[];
 Object.assign(ensurePatchQuest(w),{scannerLoaned:true,scannerOn:true,diagnosed:true});
 const stage={w,x:0,y:0,pace:0,wide:0,facing:4,item:'fists',cast:undefined};
 function equip(item){
  if(item===selectedQuickItem(w))return true;
  if(!canChangeEquipment(w))return false;
  const old=selectedQuickItem(w);
  if(food(item))setItemCount(w,food(item),2);
  if(isGear(item))bag[item]=1;
  if(item==='bow')bag.arrows=3;
  if(!selectQuickItem(w,item))return false;
  if(food(old))setItemCount(w,food(old),0);
  if(isGear(old))bag[old]=0;
  if(old==='bow')bag.arrows=0;
  stage.cast=undefined;
  return true;
 }
 function act(){
  const item=selectedQuickItem(w);
  if(item!==stage.item){
   stage.queued={item:stage.item,until:w.tick+16};return false;
  }
  if(food(item)){
   expeditionKit(w).mealReadyAt=0;w.hunger=40;w.thirst=40;p.stamina=55;
   setItemCount(w,food(item),2);
   return doAction(w,'eat');
  }
  if(item==='torch')w.torchOn=!w.torchOn;
  else if(item==='scanner')w.patchQuest.scannerOn=!w.patchQuest.scannerOn;
  else if(item==='repairHammer')w.repairHammerUntil=timeOf(w)+.55;
  else if(item==='fishingRod'){stage.cast=w.tick;stage.pace=0}
  else{
   if(item==='bow')bag.arrows=3;
   return requestAttack(w);
  }
  return true;
 }
 function dodge(){
  stage.cast=undefined;
  return dodgePlayer(w,input(directions[stage.facing]));
 }
 function step(){
  const ready=equip(stage.item);
  if(stage.queued){
   if(w.tick>stage.queued.until||stage.queued.item!==stage.item)stage.queued=undefined;
   else if(ready){stage.queued=undefined;act()}
  }
  stage.wide=Math.min(1,Math.max(0,stage.wide+(selectedQuickItem(w)==='fishingRod'?1:-1)/10));
  const facing=directions[stage.facing];
  if(!w.bowShot&&!w.dodge)p.direction=facing;
  p.stamina=95;
  const x=p.x,y=p.y;
  movePlayer(w,stage.pace?input(facing):{x:0,y:0},stage.pace===2);
  stage.x+=(p.x-x)*camera(stage);stage.y+=(p.y-y)*camera(stage);
  w.tick++;
  stepAxe(w);stepSpear(w);stepSword(w);stepBow(w);stepPuddles(w,STEP);
  w.effects=w.effects.filter(effect=>timeOf(w)-effect.born<1.2);
  if(stage.cast!==undefined&&(stage.pace||w.tick-stage.cast>82))stage.cast=undefined;
  // Scroll a continuous tile underneath the measured displacement. Rebase
  // every world-space attachment together before reaching a layout edge.
  if(Math.hypot(p.x-1530,p.y-1560)>700){
   const dx=p.x-1530,dy=p.y-1560;
   for(const v of [p,w.puddleMotion,...w.puddleMotion?.trail??[],...w.bowArrows??[]]){
    if(v){v.x-=dx;v.y-=dy}
   }
  }
 }
 Object.assign(stage,{act,step,dodge});
 stage.item='woodenAxe';
 for(let i=0;i<16;i++)step();
 return stage;
}

// Off-site previews sample the installed hammer and rod poses only. The
// interactive stations, real fish and rewards belong to the field runs.
export function actorWorld(stage){
 const {w,cast}=stage;
 if(cast===undefined)return w;
 const p=w.player,direction=p.direction,v=input(direction),age=w.tick-cast;
 const target={x:p.x+v.x*118,y:p.y+v.y*58};
 return {...w,fishingSession:{phase:age<30?'aiming':age<71?'casting':'escaped',direction,target,
  started:(cast+(age<30?0:age<71?30:71))/60,charge:Math.min(30,age)/72,tension:0,holding:age<30,
  fish:{...target,angle:0,size:1,variant:0},castValid:true}};
}

function floor(ctx,{grass,soil},width,height,x,y){
 const size=1344;
 const left=Math.floor(x/size),top=Math.floor(y/size);
 for(let j=top;j*size<height+y;j++)for(let i=left;i*size<width+x;i++){
  ctx.save();
  ctx.translate(i*size-x,j*size-y);
  // The clearing has feathered alpha around the edge. Lay opaque earth
  // underneath and overlap a subpixel at the joins to avoid dark gutters.
  ctx.drawImage(soil,-.5,-.5,size+1,size+1);
  ctx.drawImage(grass,0,0,size,size);
  ctx.restore();
 }
 ctx.fillStyle='#0c211d4a';ctx.fillRect(0,0,width,height);
}
export function drawFormation(ctx,imgs,team,columns=4){
 const width=336*columns,height=354*(4/columns),stage=team[0];
 // One camera for all four. The full rod reaches 220 px above the
 // feet and 156 to either side. Ease out only when taking it out,
 // never when turning, moving or casting.
 const unit=camera(stage);
 floor(ctx,imgs,width,height,Math.round(stage.x),Math.round(410+stage.y));
 for(const [i,actor] of team.entries()){
  const w=actorWorld(actor),p=w.player,x=i%columns*336,y=Math.floor(i/columns)*354;
  ctx.save();
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+336,y);ctx.lineTo(x+336,y+354);ctx.lineTo(x,y+354);ctx.closePath();ctx.clip();
  ctx.translate(x+168,y+232);ctx.scale(unit,unit);ctx.translate(-p.x,-p.y);
  drawFootfalls(ctx,w);
  const arrows=bowArrowDrawables(ctx,imgs,w);
  for(const arrow of arrows)if(arrow.y<p.y)arrow.draw();
  drawActorGroundShadow(ctx,p.x,p.y+2,26,7.5);
  drawWorker(ctx,imgs,w);
  for(const arrow of arrows)if(arrow.y>=p.y)arrow.draw();
  ctx.restore();
 }
}

// Shared 60 Hz score for the on-page demo and the equipment reel.
export const routine=[
 // Tick, item, facing (0..7 from north), pace (0..2), action tick within shot.
 [0,'fists',4,0,21],
 [62,'woodenAxe',3,1],
 [112,'woodenAxe',2,2],
 [156,'metalPickaxe',1,0,18],
 [230,'woodenKnife',0,1,20],
 [295,'metalSpear',7,1,21],
 [370,'metalSword',6,0,18],
 [437,'bow',5,0,19],
 [527,'fishingRod',3,0,20],
 [643,'repairHammer',2,0,17],
 [715,'torch',1,2],
 [788,'scanner',4,1],
 [845,'carrot',3,0,18],
 [927,'apple',4,0,21],
 [1010,'fists',5,1,'dodge'],
 [1072,'fists',4,0],
];
export const duration=1110;
export function perform(actor,tick){
 const [start,item,facing,pace,action]=routine.findLast(shot=>shot[0]<=tick);
 if(tick===start)Object.assign(actor,{item,facing,pace});
 if(tick-start===action)actor.act();
 if(action==='dodge'&&tick===start+16)actor.dodge();
 actor.step();
}
