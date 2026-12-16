// Local review stage. No profile, run save, network world or editor mutations.
// Encounters run production AI. Isolated loops use the same registered poses,
// measured travel, mortality clocks and depth-sorted draw calls as a run.
import {createWorld,STEP,DIRECTION_ANGLES,timeOf} from '../../src/survival-engine';
import {emptyLayout} from '../../src/world-layout';
import {SPAWNABLES,spawnImages,spawnPlayCreature} from '../../src/play-spawns';
import {stepCombatEnemies} from '../../src/studio-combat';
import {stepCampPredators} from '../../src/camp-predators';
import {stepCampDeer} from '../../src/camp-deer';
import {advancePreyStride} from '../../src/prey-motion';
import {advancePredatorStride} from '../../src/predator-motion';
import {ENEMY_TYPES} from '../../src/enemy-types';
import {combatLights} from '../../src/camp-lighting';
import {drawActorGroundShadow} from '../../src/actor-ground-shadow';
import {playerOutlinePass} from '../../src/foliage-visibility';
import {drawWorker} from '../../src/worker-renderer';
import {FIELD_MOTION_IMAGES} from '../../src/field-art';
import {FIELD_GEAR_IMAGES} from '../../src/field-gear';
import {brutePlayerCarried} from '../../src/brute-control';
import {chickenDrawables} from '../../src/chicken-renderer';
import {rabbitDrawables} from '../../src/rabbit-renderer';
import {deerDrawables} from '../../src/deer-renderer';
import {predatorDrawables} from '../../src/predator-renderer';
import {drawCombatFeedback,combatDrawables,drawCombatGround,drawWalkerEmissives} from '../../src/combat-renderer';
import {drawBomberGround,drawBomberEmissives} from '../../src/bomber-renderer';
import {drawAnimalHitFeedback} from '../../src/animal-combat-renderer';
import {residentDrawables,visibleResidentImages} from '../../src/yard-resident-art';
import {PATCH_IMAGES,PATCH_STATION_ID,PATCH_LOCKER_ID,PATCH_PORTRAIT} from '../../src/patch-art';
import {PATCH_STATION_PLACEMENT_ID,PATCH_LOCKER_PLACEMENT_ID,patchRescueSite} from '../../src/patch-placement';
import {ensurePatchQuest} from '../../src/patch-quest';
import {patchDrawables,drawPatchFeedback,drawPatchGroundContacts,patchNightLight} from '../../src/patch-renderer';
import {HALL_GUARD} from '../../src/creature-art';
import {RESTORATION_HALL_ID,hallGuardPost,robotYardRooms} from '../../src/robot-yard-rooms';

export const directions=['up','up-right','right','down-right','down','down-left','left','up-left'];
const portraits=Object.fromEntries(SPAWNABLES.map(v=>[v.id,v.image]));
const names=Object.fromEntries(SPAWNABLES.map(v=>[v.id,v.name]));
const jobs={
 sentry:['gate-west','iron-brute','down','lookout','inspect'],
 machinist:['hall-machinist','scrap-walker','up','hammer','work'],
 fitter:['salvage-fitter','scrap-walker','left','diagnose','work'],
 inspector:['freight-inspector','skitter','left','verify','inspect'],
};
const attacks={
 wolf:['Lunge','Bite'],boar:['Charge','Gore'],stag:['Rush'],'scrap-walker':['Punch'],
 'scrap-bomber':['Detonate'],skitter:['Beam'],'scrap-hound':['Pounce','Bite'],
 'iron-brute':['Leap','Grapple','Slam'],yardkeeper:['Press'],
};
const reach={wolf:[209,69],boar:[225,72],stag:[210],'scrap-hound':[224,66],'scrap-walker':[66],
 'scrap-bomber':[78],skitter:[232],'iron-brute':[225,268,86],yardkeeper:[124]};
const extras={doe:'Doe',boar:'Wild boar',yardkeeper:'Yardkeeper',patch:'Patch',sentry:'Gate sentry',machinist:'Hall machinist',fitter:'Salvage fitter',inspector:'Freight inspector'};
const ids=['wolf','boar','stag','doe','rabbit','chicken','scrap-walker','skitter','scrap-hound','scrap-bomber','iron-brute','yardkeeper','patch',...Object.keys(jobs)];
export const cast=ids.map((id,i)=>{
 const actions=jobs[id]?['On duty']:id==='patch'?['Idle','Walk','Run','Repair']:
  ['Idle','Walk','Run',...(attacks[id]??[id==='chicken'?'Peck':'Graze']),'Hit','Fall'];
 const picture=id==='yardkeeper'?HALL_GUARD.depotYardkeeper:id==='patch'?PATCH_PORTRAIT:portraits[jobs[id]?.[1]??(id==='yardkeeper'?'iron-brute':id)];
 return {id,name:extras[id]??names[id],picture,actions,group:i<6?'Wildlife':i<12?'Robots':'Crew'};
});
export const baseArt={...FIELD_MOTION_IMAGES,soil:'/survival/world-ground-v3/clear-earth.webp',
 grass:'/survival/camp-ground-v3/bonfire-clearing.webp',fern:'/survival/foliage-v4/blue-fern.webp',
 boulder:'/survival/world-rocks-v1/moss-capped-boulder.webp',flowers:'/survival/foliage-v4/white-woodland-flowers.webp',
 meadow:'/survival/foliage-v4/ochre-meadow-grass.webp'};
export function artFor(id){
 if(id==='patch')return PATCH_IMAGES;
 if(jobs[id]){
  const [post,kind,direction]=jobs[id];
  const images=visibleResidentImages([{id:post,kind,direction,x:0,y:0,moving:false}],{x:-320,y:-230,width:640,height:500});
  if(id==='machinist')images.repairHammer=FIELD_GEAR_IMAGES.repairHammer;
  return images;
 }
 if(id==='yardkeeper')return {...spawnImages('iron-brute'),...HALL_GUARD};
 return spawnImages(id);
}


const speed={rabbit:[72,215],chicken:[48,165],doe:[78,275],stag:[78,275],wolf:[60,335],boar:[62,315],patch:[106,245],yardkeeper:[54,108]};
export function scene(id,action,heading=5,reduced=false){
 const origin=id==='yardkeeper'?hallGuardPost:{x:1200,y:1200};
 const layout={...emptyLayout(),spawn:{...origin}};
 if(id==='patch')layout.items=[
  {id:PATCH_STATION_PLACEMENT_ID,assetId:PATCH_STATION_ID,x:3,y:90,scale:1,solid:false,role:'prop',roof:'auto'},
  {id:PATCH_LOCKER_PLACEMENT_ID,assetId:PATCH_LOCKER_ID,x:-237,y:-70,scale:1,solid:false,role:'prop',roof:'auto'}];
 const w=createWorld(layout);
 Object.assign(w,{survivorRole:'hunter',editorPreview:true,combatTest:true,enemies:[],animals:[],loot:[],effects:[],tick:0});
 w.weather={reducedMotion:reduced};
 const direction=directions[heading],angle=DIRECTION_ANGLES[direction],dx=Math.cos(angle),dy=Math.sin(angle);
 const attack=attacks[id]?.indexOf(action)??-1,encounter=attack>=0;
 const range=encounter?reach[id][attack]:0;
 const focus={x:origin.x+dx*range*.5,y:origin.y+dy*range*.5};
 const pace=action==='Walk'?1:action==='Run'?2:0,job=jobs[id];
 let actor,animal,enemy,crew=[],motion;
 if(job){
  const [post,kind,facing,duty,activity]=job;
  actor={...origin,id:post,kind,direction:facing,duty,activity,activityTime:0,remaining:20,next:0,moving:false,walkDistance:0};
  crew=[actor];
 }else if(id==='patch'){
  w.progression={};
  const q=ensurePatchQuest(w),repair=action==='Repair';
  Object.assign(q,{servoInstalled:!repair,direction,moving:!!pace,running:pace===2});
  actor=repair?patchRescueSite(layout).robot:q.position;
  if(repair)w.patchRepair={held:true,worked:0,duration:6};
  Object.assign(focus,actor);
 }else{
  const kind=id==='yardkeeper'?'iron-brute':id;
  const result=spawnPlayCreature(w,kind,1);
  if(!result.spawned)throw Error(result.message);
  animal=w.animals[0];enemy=w.enemies[0];actor=enemy??animal;
  Object.assign(actor,origin,{moving:!!pace,walkDistance:0,spawnedAt:-1,attackAt:0});
  Object.assign(w.player,{x:origin.x+dx*range,y:origin.y+dy*range,direction:directions[(heading+4)%8],equipped:'fists'});
  if(enemy){
   for(const m of [enemy.motion,enemy.hound,enemy.brute])if(m)Object.assign(m,{direction,angle});
   if(id==='yardkeeper'){enemy.depot='yardkeeper';w.scene=robotYardRooms.find(room=>room.id===RESTORATION_HALL_ID);enemy.hp=enemy.maxHp=260}
   if(action==='Grapple')enemy.brute.next='grab';
   if(action==='Slam')enemy.brute.meleeAt=0;
   if(enemy.hound)enemy.hound.biteAt=0;
  }else{
   motion=animal.chicken??animal.deer??animal.rabbit??animal.predator;
   const state=pace===2?(animal.predator?'pursue':'run'):pace?'walk':['Graze','Peck'].includes(action)?'peck':'idle';
   Object.assign(motion,{direction,state,angle,home:{...origin},target:{...origin},readyAt:0,since:0});
   if(encounter&&id==='stag')motion.hitAt=0;
  }
 }
 let clock=0;
 const travel=pace?(speed[id]?.[pace-1]??ENEMY_TYPES[id].speed*(pace===2?1:.42))*STEP:0;
 const duration=action==='Grapple'?159:action==='Detonate'?170:action==='Press'?143:encounter?(action==='Bite'?54:action==='Punch'?65:action==='Slam'?42:action==='Pounce'?87:92):
  action==='Hit'?56:action==='Fall'?(animal?127:enemy?.brute?103:75):action==='Repair'?360:0;
 function step(ticks=1){
  clock+=ticks;w.tick+=ticks;
  const t=w.tick*STEP;
  if(encounter){
   if(enemy)stepCombatEnemies(w);
   else if(id==='stag')stepCampDeer(w,STEP);
   else stepCampPredators(w,STEP);
  }else if(job)actor.activityTime=t;
  else if(id==='patch'){
   if(w.patchRepair)w.patchRepair.worked=t;
   w.patchQuest.gaitDistance=clock*travel;
  }else if(pace){
   const from={x:actor.x,y:actor.y};
   const moved=ticks*travel;
   actor.x+=dx*moved;actor.y+=dy*moved;
   if(enemy)enemy.walkDistance+=moved;
   else if(animal.predator)advancePredatorStride(motion,from,actor,moved,t);
   else advancePreyStride(motion,actor,from.x,from.y,moved,t);
  }else if(clock===9&&(action==='Fall'||action==='Hit')){
   const dead=action==='Fall';
   actor.hp=dead?0:actor.maxHp*.7;
   if(animal){
    motion.hitAt=t;
    if(dead)motion.deadAt=t;
    else if(animal.predator){
     // A hunt reacts to damage measured against the previous health value.
     // Let it decide whether the blow actually interrupts the animal.
     animal.healthFrom=animal.maxHp;
     stepCampPredators(w,STEP);
    }
   }
   else if(!dead){
    for(const m of [actor.motion,actor.hound,actor.brute])if(m)Object.assign(m,{phase:'stagger',since:t,hitAt:t,hitAngle:angle+Math.PI});
    actor.flashUntil=t+.05;
   }
   w.effects.push({...origin,id:123,type:dead?'kill':'hit',born:t,enemyKind:enemy?.kind,
    yardkeeper:id==='yardkeeper',target:animal?'animal':undefined,label:'',direction,angle:angle+Math.PI});
  }else if(clock===29&&action==='Hit'&&enemy){
   enemy.motion.phase='chase';if(enemy.hound)enemy.hound.phase='stalk';if(enemy.brute)enemy.brute.phase='stalk';
  }
  w.effects=w.effects.filter(f=>t-f.born<(f.type==='kill'&&enemy?.brute?1.7:1.2));
 }
 // Straight travel and ambient loops have no AI decisions. Skip long
 // uninterrupted stretches, then replay recent steps to reconstruct dust.
 // Every attack, hit and fall still advances one simulation tick at a time.
 function advanceTo(frame){
  if(!duration&&frame-clock>60)step(frame-clock-60);
  while(clock<frame)step();
 }
 return {id,w,crew,encounter,focus,actor,action,heading,range,duration,step,advanceTo,get frame(){return clock},get travel(){return travel*clock}};
}

function decorate(ctx,imgs,x,y,width,height,travel,heading){
 const a=DIRECTION_ANGLES[directions[heading]],tile=1080;
 const baseX=x+width/2-(Math.cos(a)*travel+tile/2)%tile,baseY=y+height/2-(Math.sin(a)*travel+tile/2)%tile;
 for(let i=Math.floor((x-baseX)/tile);baseX+i*tile<x+width;i++)for(let j=Math.floor((y-baseY)/tile);baseY+j*tile<y+height;j++){
  const left=baseX+i*tile,top=baseY+j*tile;
  ctx.drawImage(imgs.soil,left-.5,top-.5,tile+1,tile+1);
  ctx.drawImage(imgs.grass,left,top,tile,tile);
 }
 ctx.fillStyle='#0a201f41';ctx.fillRect(x,y,width,height);
 // Clusters sit at the edge of the aperture, away from the footing.
 for(const [key,u,v,s,ratio] of [['boulder',.05,.06,.34,.71],['meadow',.118,.09,.22,.58],['fern',.04,.15,.32,.6],
 ['flowers',.85,.04,.19,.55],['fern',.99,.06,.4,.6],['meadow',.94,.13,.22,.58],['fern',.92,1,.35,.6],
 ['boulder',1,.93,.26,.71],['flowers',.93,.98,.19,.55],['meadow',.13,1,.24,.58],['fern',0,.94,.37,.6],['flowers',.08,.98,.18,.55]]){
  const size=height*s;
  ctx.drawImage(imgs[key],x+width*u-size*.5,y+height*v-size*ratio*.5,size,size*ratio);
 }
}
export function paint(ctx,imgs,s,width,height,night=false,zoom=1){
 const {w,id,actor,encounter,focus,heading}=s;
 const large=['iron-brute','yardkeeper','sentry'].includes(id);
 const radius=encounter?Math.max(430,s.range*Math.abs(Math.sin(DIRECTION_ANGLES[directions[heading]]))+320,large?570:435):
  large?395:id==='rabbit'||id==='chicken'?190:id==='patch'?215:id==='skitter'||id==='scrap-bomber'?230:295;
 const span=encounter?(large?525:Math.max(350,s.range+235)):radius*1.12;
 const portrait=width/height<1.4;
 const scale=zoom*Math.min(height/(radius*(portrait&&large?1.13:1)),width/span);
 const centre=encounter?focus:actor;
 const offset=large?(encounter?(id==='yardkeeper'?146:115):114):encounter?67:id==='rabbit'||id==='chicken'?23:id==='patch'?42:id==='skitter'||id==='scrap-bomber'?42:62;
 const view={x:centre.x-width/scale/2,y:centre.y-height/scale/2-offset,width:width/scale,height:height/scale,scale};
 ctx.save();ctx.scale(scale,scale);ctx.translate(-view.x,-view.y);
 decorate(ctx,imgs,view.x,view.y,view.width,view.height,s.travel,heading);
 if(id==='patch')drawPatchGroundContacts(ctx,w,view);
 const outline=encounter&&!brutePlayerCarried(w)?playerOutlinePass(ctx,imgs,w,scale):undefined;
 const stack=[...chickenDrawables(ctx,imgs,w),...deerDrawables(ctx,imgs,w),...rabbitDrawables(ctx,imgs,w),
  ...predatorDrawables(ctx,imgs,w),...combatDrawables(ctx,imgs,w,outline),...patchDrawables(ctx,imgs,w,view),
  ...residentDrawables(ctx,imgs,s.crew,view,false,timeOf(w))];
 if(encounter&&!brutePlayerCarried(w))stack.push({y:w.player.y,draw:()=>{
  drawActorGroundShadow(ctx,w.player.x,w.player.y+2,26,7.5);drawWorker(ctx,imgs,w);
 }});
 const edge=outline?.drawable();if(edge)stack.push(edge);
 stack.sort((a,b)=>a.y-b.y).forEach(d=>d.draw());
 if(night){
  const lamp=id==='patch'?patchNightLight(w,view,imgs):undefined;
  const p=encounter?w.player:actor;
  const footing={x:p.x,y:p.y-32,radius:240,strength:.48};
  ctx.drawNightLighting([],.73,view,undefined,combatLights(w,view),lamp,undefined,undefined,footing);
 }
 drawCombatGround(ctx,w,imgs);drawBomberGround(ctx,w);
 drawWalkerEmissives(ctx,w,imgs);drawBomberEmissives(ctx,w);
 if(id==='patch')drawPatchFeedback(ctx,imgs,w,view);
 drawCombatFeedback(ctx,w,imgs);drawAnimalHitFeedback(ctx,w,scale);
 ctx.restore();
}
