// node scripts/check-crew-equipment.mjs
// Compare the production Skia draws, including source cropping and layer order,
// at the same input ticks for every role. Equipment is supplied to the fixture.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {build} from 'esbuild';
import CanvasKitInit from 'canvaskit-wasm';
import {collectStarterTools,reachCampLevel,supply} from './fixtures/camp-progression.mjs';

async function load(){
 const modules=['world-layout','studio-play','survival-engine','survivor-roles','player-gear','quick-items',
  'expedition-inventory','food-items','food-provisions','food-provisions-art','field-kit','equipment-change',
  'fishing','fishing-renderer','fishing-site-geometry','authored-world','imported-art',
  'run-progression','building-repair','camp-restoration','camp-materials','loot-chest','field-art','field-pose',
  'field-stride','worker-renderer','gameplay-artwork','skia-adapter'];
 const dir=mkdtempSync(join(tmpdir(),'crew-equipment-'));
 try{
  const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n')+
   "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';";
  const outfile=join(dir,'game.cjs');
  await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile});
  return createRequire(import.meta.url)(outfile);
 }finally{rmSync(dir,{recursive:true,force:true})}
}

const [g,skia]=await Promise.all([load(),CanvasKitInit()]);
const api=g.JsiSkApi(skia),adapter=g.createSkiaAdapter(api);
const width=352,height=320,foot=[width/2,216],surface=api.Surface.Make(width,height);
const canvas=surface.getCanvas(),font=api.Font(undefined,14),ctx=new adapter.SkiaContext(canvas,width,height,font);
const roles=g.SURVIVOR_ROLES.map(r=>r.id);
assert(roles.includes('hunter'));
roles.unshift(...roles.splice(roles.indexOf('hunter'),1));
const directions=Object.keys(g.DIRECTION_ANGLES);
assert.equal(roles.length,4);
assert.equal(directions.length,8);
const cuts=JSON.parse(readFileSync('src/field-upper.json'));
const origins=new Map(Object.entries(cuts).map(([id,f])=>[f.slice(0,4).join(),id]));
const redirects=Object.assign({},...readdirSync('server').filter(n=>n.endsWith('-redirects.json'))
 .map(n=>JSON.parse(readFileSync(join('server',n)))));
const decoded=new Map(),imageKeys=new Map();
// Use the real Play preload list. A tool missing from the registry must fail
// even if a previous character already loaded it.
function artwork(w){
 const sources={...g.playerMovementImagesForRole(w.survivorRole),...g.gameplayImageSources(w)};
 return new Proxy(Object.create(null),{get(cache,key){
  if(cache[key])return cache[key];
  const url=sources[key];if(!url)return;
  if(!decoded.has(url)){
   const bytes=api.Data.fromBytes(readFileSync(join('public',redirects[url]??url)));
   try{
    const image=api.Image.MakeImageFromEncoded(bytes);
    assert(image,'Decode '+url);
    decoded.set(url,image);
   }finally{bytes.dispose()}
  }
  const image=decoded.get(url);
  imageKeys.set(image,key);
  return cache[key]=image;
 }});
}

// Observe real Skia transforms at the point of each draw, without substituting
// a mock renderer. Every projection below is in normal walking-zoom pixels.
const draws=[],draw=ctx.drawImage.bind(ctx),move=ctx.moveTo.bind(ctx);
function record(id,args){
 const matrix=canvas.getTotalMatrix().get();
 draws.push({id,args,matrix,project:(x,y)=>skia.Matrix.mapPoints(matrix,[x,y])});
}
ctx.drawImage=(sheet,...args)=>{
 const key=imageKeys.get(sheet);
 const id=key==='fieldUpper'?origins.get(args.slice(0,4).join()):key;
 assert(id,'Unknown crop '+args);
 assert(args.every(Number.isFinite),'Invalid '+id+' bounds');
 if(args.length===8){
  const [x,y,w,h]=args;
  assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=sheet.width()+1e-5&&y+h<=sheet.height()+1e-5,'Clipped '+id+' crop');
 }
 record(id,args);
 draw(sheet,...args);
};
// The rod is a drawn path, with each pass beginning at the actual palm.
let rodHand;
ctx.moveTo=(x,y)=>{
 if(rodHand&&x===rodHand[0]&&y===rodHand[1])record('fishingRod',[x,y]);
 move(x,y);
};

const stats={frames:0,grips:0,supports:0,meals:0,bites:0,visible:0,minPixels:Infinity,maxGrip:0,maxFoot:0};
const gap=([x,y],[u,v])=>Math.hypot(x-u,y-v);
const at=(entry,u,v)=>{
 const [x,y,w,h]=entry.args.slice(-4);
 return entry.project(x+w*u,y+h*v);
};
// Registration points on the painted originals, before texture downsampling.
// Project through the destination rectangle too, so moving the painted handle
// within a correctly translated image would still fail.
const grips={
 woodenAxe:[455,1125],axe:[455,1125],repairHammer:[510,1180],
 woodenPickaxe:[530,1150],metalPickaxe:[530,1150],
 woodenKnife:[500,1130],scrapKnife:[475,1130],
 woodenSword:[513,1255],metalSword:[528,1215],
};
function gripPoint(entry,item){
 const [sx,sy,sw,sh]=entry.args;
 if(item==='fishingRod')return entry.project(sx,sy);
 if(item==='torch')return at(entry,11/36,.5);
 if(item==='scanner')return at(entry,96/sw,71/sh);
 if(item==='bow')return at(entry,(10.4/.174-sx)/sw,(256-sy)/sh);
 if(g.isSpear(item))return at(entry,.5,(875*sw/1024-sy)/sh);
 const [x,y]=grips[item];
 return at(entry,x/1024,y/1536);
}

const aliases={axe:'campAxe',bow:'bowCarry',scanner:'patchScenery'};
function checkProp(w,pose,body,palm,support){
 const {item,behind,bite}=pose;
 const props=draws.filter(d=>!d.id.includes('/')&&d.id!=='fieldStride');
 if(bite?bite.scale===0:!item){assert.equal(props.length,0,'Empty hands');return}
 const portion=bite?.food??g.heldMeal(w)??g.heldProvision(w);
 const key=portion?(g.isProvision(portion)?g.provisionImageKey(portion):g.foodImageKey(portion,true)):aliases[item]??item;
 const parts=props.filter(d=>d.id===key),split=g.isSpear(item)&&!behind;
 if(item==='fishingRod')assert(parts.length>=2,'Drawn rod and binding');
 else assert.equal(parts.length,item==='bow'?3:split?2:1,'Visible '+key);
 const arrows=props.filter(d=>d.id==='bowArrow');
 assert.equal(arrows.length,Number(!!pose.shooting&&!pose.shooting.released&&pose.aim>.01),'Nocked arrow');
 assert.equal(props.length,parts.length+arrows.length,'Only the selected prop');
 // At full draw the nock should sit in the second hand. At full extension
 // the support glove rests along the shaft, including the split spear crop.
 const second=support.project(0,0);
 if(arrows.length&&pose.aim===1){
  assert(gap(at(arrows[0],1,.5),second)<.002,'Arrow nock in support hand');
  stats.supports++;
 }
 if(pose.brace===1){
  const along=parts.at(-1).project(0,g.isSpear(item)?17:15);
  assert(gap(along,second)<.002,'Support hand on shaft');
  stats.supports++;
 }
 const hand=palm.project(0,0);
 for(const part of parts){
  assert.equal(draws.indexOf(part)<draws.indexOf(body),behind||split&&part===parts[0],key+' depth');
  assert(draws.indexOf(part)<draws.indexOf(palm),key+' covered by glove');
  if(portion){
   const [x,y]=at(part,.5,1);
   assert(Math.abs(x-hand[0])<=5&&Math.abs(y-hand[1])<=7,'Food rests against fingers');
   if(bite)stats.bites++;else stats.meals++;
  }else{
   const error=gap(gripPoint(part,item),hand);
   assert(error<.002,key+' grip error '+error);
   stats.maxGrip=Math.max(stats.maxGrip,error);
   stats.grips++;
  }
 }
}

// A valid matrix can still leave a hidden prop. Render again without the
// texture (same pose, gloves, lights, etc.), then count changed Play pixels.
function checkVisible(render){
 function pixels(){
  surface.flush();
  const image=surface.makeImageSnapshot();
  try{return image.readPixels()}finally{image.dispose()}
 }
 const normal=pixels(),observe=ctx.drawImage;
 ctx.drawImage=(image,...args)=>{
  if(Object.hasOwn(g.FIELD_MOTION_IMAGES,imageKeys.get(image)))draw(image,...args);
 };
 try{render()}finally{ctx.drawImage=observe}
 const without=pixels();
 let count=0;
 for(let i=0;i<normal.length;i+=4){
  for(let c=i;c<i+4;c++)if(Math.abs(normal[c]-without[c])>16){count++;break}
 }
 stats.minPixels=Math.min(stats.minPixels,count);
 stats.visible++;
 assert(count>32,'Only '+count+' visible equipment pixels');
 return count;
}

function frame(w,images,direction,held,ready){
 const role=w.survivorRole,pose=g.fieldPose(w,!!held),{view,mirror,stride,item}=pose;
 assert.equal(pose.direction,direction,'Facing');
 assert.equal(view,direction.replace('left','right'));
 assert.equal(mirror,direction.includes('left'));
 assert.equal(pose.behind,direction.startsWith('up'));
 assert.equal(item,held||w.player.downedUntil?null:w.player.equipped);
 draws.length=0;
 rodHand=item==='fishingRod'?pose.hand:undefined;
 function render(){
  canvas.clear(api.Color('transparent'));
  ctx.save();ctx.translate(...foot);ctx.translate(-w.player.x,-w.player.y);
  g.drawWorker(ctx,images,w,undefined,held);
  ctx.restore();
 }
 render();
 const visible=ready&&item&&item!=='fishingRod'?checkVisible(render):0;
 const only=id=>{
  const list=draws.filter(d=>d.id===id);
  assert.equal(list.length,1,'Single '+id);
  return list[0];
 };
 const feet=only('fieldStride');
 assert.deepEqual(feet.args.slice(0,4),stride.sprite.crop,'Gait crop');
 const [ax,ay]=stride.sprite.anchor;
 const error=gap(at(feet,ax/feet.args[2],ay/feet.args[3]),foot);
 assert(error<.002,'Foot anchor '+error);
 stats.maxFoot=Math.max(stats.maxFoot,error);
 const prefix=role+'/'+view+'/';
 const body=only(prefix+'body'),collar=only(prefix+'collar');
 const heads=draws.filter(d=>/\/(head|blink|look\d+)$/.test(d.id));
 assert.equal(heads.length,1,'One whole painted head');
 const glance='look'+Math.round(pose.glance*5);
 const expression=pose.blink&&cuts[prefix+'blink']?'blink':cuts[prefix+glance]?glance:'head';
 assert.equal(heads[0].id,prefix+expression);
 assert.deepEqual(heads[0].args.slice(4),cuts[prefix+'head'].slice(4),'Head registration');
 const arms=draws.filter(d=>d.id===role+'/sleeve'||d.id===role+'/cuff');
 assert.deepEqual(arms.map(d=>d.id.split('/')[1]),['sleeve','cuff','sleeve','cuff']);
 const palms=draws.filter(d=>d.id===role+'/grip'||d.id===role+'/hand');
 assert.equal(palms.length,2,'Two palms');
 const socket=p=>palms.find(d=>gap(d.project(0,0),feet.project(...p))<.002);
 const primary=socket(pose.hand);
 assert(primary,'Hand on socket');
 if(item)assert.equal(primary.id,role+'/grip');
 let off=pose.off;
 if(w.fishingSession&&item==='fishingRod'){
  const s=g.fishingRenderState(w),rig=g.fishingRodRig(w,s,pose.hand,view,mirror);
  const reel=g.fishingReelHand(w,s,rig);
  off=off.map((v,i)=>v+(reel[i]-v)*pose.fishingBlend);
 }
 const support=palms.find(d=>d!==primary);
 assert(gap(support.project(0,0),feet.project(...off))<.002,'Support hand on socket');
 checkProp(w,pose,body,primary,support);
 stats.frames++;
 // Retain the painted outfits' own crop sizes. Compare their transforms,
 // shared hand/foot registration and complete equipment draws against Hunter.
 const joints=[body,collar,heads[0],...arms].map(d=>d.matrix);
 const layers=draws.filter(d=>d===feet||palms.includes(d)||!d.id.includes('/'))
  .map(d=>[d.id.split('/').at(-1),d.args.slice(palms.includes(d)?4:0),d.matrix]);
 // The bow shot in the pose changes in place at release. Freeze this tick.
 return {visible,pose:structuredClone(pose),joints,layers};
}

const cooked=Object.fromEntries(g.FOOD_SPECIES.map(species=>[
 species==='chicken'?'meal':species+'Meal',g.FOOD_RECIPES[species].cooked
]));
function grant(w,id){
 if(id==='torch')w.tools.torch=true;
 else if(id==='scanner')Object.assign(w.patchQuest,{discovered:true,diagnosed:true,scannerLoaned:true,scannerOn:true});
 else if(g.isGear(id)){
  w.gear.bag[id]=1;
  if(id==='bow')w.gear.bag.arrows=2;
 }else if(id!=='fists')g.setItemCount(w,cooked[id]??id,1);
}
const zero={x:0,y:0};
function replay(id,direction,exercise){
 let reference;
 for(const role of roles){
  const trace=[];
  const sample=(w,images,label,held,face=direction)=>{
   const {visible,...state}=frame(w,images,face,held,label==='ready');
   if(reference){
    const hunter=reference[trace.length];
    assert.deepEqual(state,hunter.state,label+' matches Hunter');
    assert(visible>=hunter.visible*.75,'Outfit obscures over a quarter of Hunter’s visible prop');
   }
   trace.push({visible,state});
   return state.pose;
  };
  try{
   exercise(role,sample);
   if(reference)assert.equal(trace.length,reference.length);
   else reference=trace;
  }catch(error){
   console.error(role,id,direction,'sample',trace.length);
   if(error.code==='ERR_ASSERTION'&&error.message.length>1200)throw new Error(error.message.slice(0,1200));
   throw error;
  }
 }
}

function quickItem(id,direction){
 const angle=g.DIRECTION_ANGLES[direction],stick={x:Math.cos(angle),y:Math.sin(angle)};
 replay(id,direction,(role,sample)=>{
  const w=g.createCampPlaySession({...g.emptyLayout(),spawn:{x:1500,y:1500}},undefined,'survival');
  w.enemies=[];w.animals=[];w.breakables=[];w.loot=[];w.survivorRole=role;
  const kit=new g.FieldKitController(),p=w.player;
  const advance=(count,input=zero,sprint=false)=>{
   for(let i=0;i<count;i++)g.stepCampPlaySession(w,input,sprint,kit.holdingAttack);
  };
  grant(w,id);
  advance(1,stick);
  const empty=g.fieldPose(w).hand;
  assert(g.selectQuickItem(w,id));
  assert.equal(kit.sample(w).selected,id);
  let images=artwork(w);
  function show(label,count=0,input=zero,sprint=false){
   advance(count,input,sprint);
   return sample(w,images,label);
  }
  assert(gap(show('equip').hand,empty)<.002,'Equip starts at the current hand');
  show('draw',5);
  show('ready',7);
  let distance=p.walkDistance;
  show('walk',7,stick);
  show('stride',12,stick);
  assert(p.walkDistance>distance&&p.moving&&!p.sprinting);
  distance=p.walkDistance;
  show('sprint',8,stick,true);
  assert(show('run',12,stick,true).run>.8&&p.walkDistance!==distance&&p.sprinting);
  show('plant',1);
  distance=p.walkDistance;
  show('rest',12);
  assert(!p.moving&&p.walkDistance===distance);
  sample(w,images,'carried',{x:p.x,y:p.y,tilt:.28});
  p.downedUntil=g.timeOf(w)+2;
  show('downed');
  p.downedUntil=0;
  if(id==='fists'||id==='bow'||id==='torch'){
   assert(g.dodgePlayer(w,stick));
   assert.equal(show('dodge',5).run,1);
   show('recover',20);
   assert(!w.dodge);
  }

  w.hunger=40;w.thirst=40;p.stamina=50;
  const action=kit.sample(w).action,portion=g.heldMeal(w)??g.heldProvision(w);
  const resting=g.fieldPose(w).hand;
  const remote=id==='repairHammer'||id==='fishingRod';
  assert.equal(action.disabled,remote,'Availability on open ground');
  assert.equal(kit.press(w,action),!remote);
  kit.release('primary');
  if(action.attack){
   assert(w.attackReady>g.timeOf(w));
   let drive=0;
   for(const ticks of [2,3,6,5,7,7,11]){
    const pose=show('action',ticks);
    drive=Math.max(drive,pose.drive);
   }
   assert(drive>.45,'Full extension');
   show('recover',24);
   if(id==='bow')assert.equal(w.gear.bag.arrows,1);
  }else if(id==='torch'||id==='scanner'){
   assert(!(id==='torch'?w.torchOn:w.patchQuest.scannerOn));
   show('power off',3);
  }else if(!remote){
   assert.equal(g.itemCount(w,cooked[id]??id),0);
   assert.equal(g.selectedQuickItem(w),'fists');
   assert.equal(g.secondsSinceEquip(w),0,'Last portion auto-stows');
   // Fetch a fresh registry after the stack empties. An already cached
   // icon would hide a missing preload for the last bite.
   images=artwork(w);
   const first=show('bite');
   assert.equal(first.bite?.food,portion);
   assert(gap(first.hand,resting)<.002,'No jump while auto-stowing the last portion');
   const lift=show('lift',8),high=show('eat',7);
   assert(lift.bite.lift>0&&high.bite.lift>.98&&high.bite.scale>0,'Visible portion at mouth');
   assert(high.hand[1]<first.hand[1]-8,'Lift the hand to the face');
   const swallow=show('swallow',7);
   assert.equal(swallow.bite.scale,0);
   assert(!show('finish',17).bite);
   return;
  }
  const before=g.fieldPose(w).hand;
  if(g.selectedQuickItem(w)!=='fists')assert(g.selectQuickItem(w,'fists'));
  assert.equal(kit.sample(w).selected,'fists');
  assert(gap(show('stow').hand,before)<.002,'Stow starts at the current hand');
  show('stowing',5);
  show('clear',9);
 });
}

// Repair and cast become available only at their real sites. Here the game
// picks a facing from the target, instead of the stick choosing a direction.
function onSite(){
 // Freeze a live pose at contact and replay just its facing on presentation
 // copies. Some bearings cannot be targeted from the actual well or pier.
 function otherViews(w,images,sample){
  for(const direction of directions)if(direction!==w.player.direction){
   const view={...w,player:{...w.player,direction}};
   if(w.fishingSession)view.fishingSession={...w.fishingSession,direction};
   sample(view,images,'site turn',undefined,direction);
  }
 }
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json'));
 g.installImportedArt(snapshot.records);
 const layout=g.prepareAuthoredWorld(snapshot.layout);
 function enter(role){
  const w=g.createCampPlaySession(layout,undefined,'survival');
  w.enemies=[];w.animals=[];w.loot=[];w.survivorRole=role;
  return w;
 }
 replay('repairHammer','well',(role,sample)=>{
  const w=enter(role),kit=new g.FieldKitController();
  collectStarterTools(g,w);reachCampLevel(g,w,1);
  const {x,y}=g.campRepairSite(w,'well');
  Object.assign(w.player,{x,y});w.stationPanel=undefined;
  supply(g,w,g.CAMP_REPAIRS.well.cost);
  assert(g.selectQuickItem(w,'repairHammer'));
  const images=artwork(w);
  assert(kit.press(w,kit.sample(w).action)&&kit.holdingRepair);
  const face=w.player.direction;
  let contact=false,finish=false;
  for(let i=0;i<430;i++){
   w.tick++;g.stepBuildingRepair(w,zero);
   if(i<42||i>=358){
    const p=sample(w,images,'well repair',undefined,face);
    if(p.drive>.95){
     if(!contact||!w.buildingRepair&&!finish)otherViews(w,images,sample);
     if(w.buildingRepair)contact=true;
     else finish=true;
    }
   }
   if(!w.buildingRepair&&g.timeOf(w)>=w.repairHammerUntil)break;
  }
  kit.release('primary');
  assert(contact&&finish&&g.buildingRestored(w,'well'),'Work stroke and completion');
 });

 replay('fishingRod','pier',(role,sample)=>{
  const w=enter(role),kit=new g.FieldKitController();
  grant(w,'fishingRod');
  Object.assign(g.fishingProgress(w),{claimed:true,bait:10});
  assert(g.selectQuickItem(w,'fishingRod'));
  const images=artwork(w);
  const pier=g.fishingPiers(w.layout)[0],b=g.fishingPierGeometry(pier).deckBounds;
  let cast;
  for(let y=b.y+15;y<b.y+b.height&&!cast;y+=12)for(let x=b.x+15;x<b.x+b.width&&!cast;x+=12){
   if(!g.fishingPierDeckContains(pier,x,y,19))continue;
   Object.assign(w.player,{x,y});
   const {action}=kit.sample(w);
   if(action.fishing&&!action.disabled)cast=action;
  }
  assert(cast&&kit.press(w,cast)&&kit.holdingFishing);
  function advance(ticks){
   for(let i=0;i<ticks;i++){w.tick++;g.stepFishing(w,g.STEP)}
   const phase=w.fishingSession.phase;
   return sample(w,images,phase,undefined,w.fishingSession.direction);
  }
  advance(4);advance(29);
  kit.release('primary');
  assert.equal(w.fishingSession.phase,'casting');
  assert(advance(20).drive>.95,'Forward cast');
  otherViews(w,images,sample);
  advance(25);
  assert.equal(w.fishingSession.phase,'waiting');
  for(let i=0;i<50&&w.fishingSession.phase!=='bite';i++)advance(6);
  assert.equal(w.fishingSession.phase,'bite');
  const press=()=>assert(kit.press(w,kit.sample(w).action));
  press();kit.release('primary');
  assert.equal(w.fishingSession.phase,'reeling');
  press();advance(2);advance(8);
  otherViews(w,images,sample);
  kit.release('primary');advance(2);
 });
}
try{
 onSite();
 for(const {id} of g.QUICK_ITEMS)for(const direction of directions)quickItem(id,direction);
 assert(stats.supports>0);
 assert.equal(stats.bites,3*(g.FOOD_SPECIES.length+g.PROVISION_IDS.length)*roles.length*directions.length);
 console.log('PASS',roles.length,'roles ×',directions.length,'directions ×',g.QUICK_ITEMS.length,'quick items',stats);
}finally{
 ctx.dispose();surface.dispose();font.dispose();adapter.disposeLighting();
 for(const image of decoded.values())image.dispose();
}
