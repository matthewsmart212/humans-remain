// node scripts/check-field-motion.mjs
// Drive the shared field pose with the same quick bar, movement and action
// handlers as Play. All inputs are compared against all four outfits.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';
import {build} from 'esbuild';
import {collectStarterTools,reachCampLevel,supply} from './fixtures/camp-progression.mjs';

const modules=['survival-engine','studio-play','world-layout','field-stride','field-pose','field-art',
 'worker-renderer','survivor-roles','quick-items','player-gear','axe-combat',
 'run-progression','building-repair','camp-restoration','camp-materials','expedition-inventory',
 'authored-world','imported-art','loot-chest','skia-adapter'];
// One bundle is important here. Equipment changes are tracked on the same inventory
// by the quick bar and the pose sampler, including on an interpolated render world.
async function loadGame(){
 const temp=mkdtempSync(join(tmpdir(),'field-motion-'));
 try{
  const outfile=join(temp,'game.cjs'),contents=modules.map(id=>"export * from './src/"+id+"';").join('\n')+
   "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';";
  await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile});
  return createRequire(import.meta.url)(outfile);
 }finally{rmSync(temp,{recursive:true,force:true})}
}
const [game,skia]=await Promise.all([loadGame(),CanvasKitInit()]);
const roles=game.SURVIVOR_ROLES.map(r=>r.id),directions=Object.keys(game.DIRECTION_ANGLES);
assert.equal(roles.length,4);
assert.equal(directions.length,8);

// Walk every registered frame through Skia, including those a fast tick can skip.
const {views}=JSON.parse(readFileSync('src/field-stride-frames.json'));
const atlas=skia.MakeImageFromEncoded(readFileSync('public'+game.FIELD_MOTION_IMAGES.fieldStride));
assert(atlas&&atlas.width()<=2048&&atlas.height()<=2048);
const unique=new Set(),counts={idle:0,walk:0,run:0};
for(const [view,groups] of Object.entries(views))for(const [gait,{motion}] of Object.entries(groups)){
 const start=game.fieldStride(view,0,gait);
 for(const distance of [-112,112,224])assert.deepEqual(game.fieldStride(view,distance,gait),start);
 const end=game.fieldStride(view,112-1e-6,gait);
 assert(Math.abs(start.lift-end.lift)<.001&&Math.abs(start.sway-end.sway)<.001,'Waist wraps smoothly');
 for(let i=0;i<motion.length;i++){
  const label=view+' '+gait+' '+i,phase=(i+.5)/motion.length;
  const {sprite}=game.fieldStride(view,phase*112,gait);
  const [x,y,width,height]=sprite.crop;
  assert.equal(sprite.sheet,'fieldStride');
  assert(x>=0&&y>=0&&x+width<=atlas.width()&&y+height<=atlas.height(),label+' crop bounds');
  const pixels=atlas.readPixels(x,y,{...atlas.getImageInfo(),width,height,colorType:skia.ColorType.RGBA_8888,colorSpace:skia.ColorSpace.SRGB});
  assert(pixels,label+' decodes');
  const mask=Buffer.alloc(width*height);
  for(let j=0;j<mask.length;j++)if(pixels[j*4+3]>=128){
   if(j<width||j>=mask.length-width||j%width===0||j%width===width-1)assert.fail(label+' clipped boots');
   mask[j]=1;
  }
  assert(mask.includes(1),label+' painted boots');
  const bottom=Math.floor(mask.lastIndexOf(1)/width)+1,sole=(bottom-sprite.anchor[1])*sprite.scale;
  assert(sole<=1.5&&sole>=(gait==='run'?-6:-1.5),label+' planted or briefly airborne');
  unique.add(createHash('sha256').update(mask).digest('hex'));
  counts[gait]++;
 }
}
atlas.delete();
assert.deepEqual(counts,{idle:5,walk:88,run:66});
assert.equal(unique.size,159,'Every pose has a distinct silhouette');

const zero={x:0,y:0};
const stick=d=>({x:Math.cos(game.DIRECTION_ANGLES[d]),y:Math.sin(game.DIRECTION_ANGLES[d])});
const step=(w,input=zero,run=false,held=false)=>game.stepCampPlaySession(w,input,run,held);
const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const offset=p=>[p.hand[0]-p.near[0],p.hand[1]-p.near[1]];
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));

// The ordinary sandbox chest provides gear not already in the starting pack.
function ground(role,direction,...items){
 const layout=game.emptyLayout();
 if(items.length)layout.items.push({id:'kit',assetId:'art_hq_storage_chest',x:layout.spawn.x,y:layout.spawn.y-50,scale:1,solid:false,role:'chest'});
 const w=game.createWorld(layout);
 w.survivorRole=role;
 for(const id of items)if(id!=='fists'&&!game.hasGear(w,id))assert(game.transferGear(w,id,true),id);
 if(items.length)assert(game.selectQuickItem(w,items[0]));
 step(w,stick(direction));
 return w;
}

let checked=0;
function replay(name,scenario,facings=directions){
 const traces=new Map();
 for(const role of roles)for(const facing of facings){
  const trace=[];
  function sample(w,expected=facing??w.player.direction){
   const p=game.fieldPose(w),{direction,mirror,shooting,...local}=p;
   assert.equal(direction,expected,name+' facing');
   assert.equal(p.view,direction.replace('left','right'));
   assert.equal(mirror,direction.includes('left'));
   assert.equal(p.item,w.player.equipped);
   // Compare *local* poses at every tick, independent of the world-space aim.
   // Opposite bearings may differ at machine precision after sin/cos.
   trace.push(JSON.stringify({...local,released:shooting?.released},(_,v)=>{
    if(typeof v!=='number')return v;
    assert(Number.isFinite(v),name+' finite motion');
    return Math.round(v*1e6)/1e6;
   }));
   checked++;
   return p;
  }
  scenario(role,facing,sample);
  const key=facing?.replace('left','right'),reference=traces.get(key);
  if(!reference){traces.set(key,trace);continue}
  const label=name+' '+role+' '+facing;
  assert.equal(trace.length,reference.length,label+' duration');
  trace.forEach((frame,i)=>assert.equal(frame,reference[i],label+' frame '+i));
 }
}

replay('movement',(role,d,sample)=>{
 const w=ground(role,d),input=stick(d);
 for(const run of [false,true,false]){
  let wraps=0;
  for(let i=0;i<48;i++){
   const last=w.player.walkDistance;
   step(w,input,run);
   const p=sample(w),advance=(w.player.walkDistance-last+112)%112;
   assert(w.player.moving&&advance>0&&advance<10,'No phase reset on speed changes');
   assert(Math.abs(p.stride.phase-w.player.walkDistance/112)<1e-8);
   if(last>w.player.walkDistance)wraps++;
  }
  assert(wraps>0);
  assert.deepEqual(game.fieldPose(w).stride,game.fieldStride(d,w.player.walkDistance,run?'run':'walk'));
 }
 const stopped=w.player.walkDistance,planted=game.fieldStride(d,0,'idle');
 let last=game.fieldPose(w);
 for(let i=0;i<70;i++){
  step(w);
  const p=sample(w);
  assert.equal(w.player.walkDistance,stopped);
  assert.deepEqual(p.stride,planted,'Idle plants immediately and holds');
  assert(Math.abs(p.swing)<=Math.abs(last.swing)+1e-8,'No alternating arm swing at rest');
  if(i>32)assert(gap(offset(p),offset(last))<1e-6,'Only breathing moves the resting hand');
  last=p;
 }
 step(w,input,true);
 assert(sample(w).stride.phase!==0,'Motion resumes on travel');
});

// The rear end of the 1536px shaft runs from the 875px grip to the
// butt. A low carry used to let the end peek through a boot for one frame.
for(const item of ['woodenSpear','metalSpear']){
 replay(item+' clearance',(role,d,sample)=>{
  const w=ground(role,d,item),input=stick(d);
  for(let tick=0;tick<100;tick++){
   const p=sample(w),end=p.hand[1]+Math.cos(p.pitch)*(1536-875)*.094;
   assert(end<-5,item+' '+d+' clears the boots at tick '+tick+' ('+end+')');
   step(w,input,tick>=40);
  }
 });
}

replay('blocked sprint',(role,d,sample)=>{
 const layout=game.emptyLayout(),{x,y}=layout.spawn,input=stick(d);
 layout.items.push({id:'well',assetId:game.CAMP_REPAIRS.well.assetId,x:x+175,y:y+15,scale:1,solid:true,role:'well'});
 const w=game.createWorld(layout);
 w.survivorRole=role;
 for(let i=0;i<40;i++)step(w,input,true);
 const phase=w.player.walkDistance,edge=w.player.x;
 assert(!w.player.moving&&edge>x&&edge<layout.items[0].x,'Stopped against the well');
 for(let i=0;i<45;i++){
  step(w,input,true);
  assert.equal(w.player.walkDistance,phase);
  assert.equal(w.player.x,edge);
  assert.deepEqual(sample(w).stride,game.fieldStride(d,phase,'idle'),'No marching while blocked');
 }
},['right']);

function contact(p,rest){
 const {x,y}=stick(p.view);
 assert(p.drive>.5&&gap(p.near,p.hand)>gap(rest.near,rest.hand),'Action extends the lead arm');
 assert((p.hand[0]-rest.hand[0])*x+(p.hand[1]-rest.hand[1])*y>0,'Contact reaches forward');
 if(x>.1)assert(p.lean>rest.lean,'Body leans into contact');
 else assert((p.y-rest.y)*y>0,'Body shifts into vertical contact');
}
function settled(p,rest){
 assert(!p.jab&&!p.drive&&!p.load&&!p.follow&&!p.bowDraw&&!p.aim&&!p.brace);
 assert(gap(offset(p),offset(rest))<.001&&angle(p.pitch,rest.pitch)<.001,'Returns to the original carry pose');
 assert.equal(p.lean,rest.lean);
}

// Contact is sampled on the engine's resolved/released tick. Fists and knives
// resolve at input, so watch their subsequent extension through the full jab.
const items=['fists','woodenKnife','scrapKnife','woodenSpear','metalSpear','woodenSword','metalSword',
 'bow','woodenPickaxe','metalPickaxe','woodenAxe','axe'];
for(const item of items)for(const mode of game.isAxe(item)?['tap','hold','late']:['tap']){
 replay(item+' '+mode,(role,d,sample)=>{
  const w=ground(role,d,item);
  for(let i=0;i<18;i++)step(w);
  const rest=sample(w),arrows=w.gear.bag.arrows;
  assert(game.requestAttack(w),item+' starts');
  assert(!game.selectQuickItem(w,'fists'),'Cannot cancel active contact by stowing');
  const contacts=[],windups=[];
  let last=rest,prior=rest,previousCut=1;
  for(let i=0;i<100;i++){
   const p=sample(w);
   const action=w.axeSwing??w.swordThrust??w.spearThrust??w.bowShot,cut=action?.cut??1;
   if(!action&&!p.jab)break;
   if(cut!==previousCut){
    // A late tap links from the *current* recovery pose, never an earlier frame.
    assert(gap(p.hand,last.hand)<=2*gap(last.hand,prior.hand)+.5,'Smooth return stroke');
    assert(angle(p.pitch,last.pitch)<=2*angle(last.pitch,prior.pitch)+.05,'Continuous tool angle');
   }
   if(p.load>.9&&!windups[cut-1])windups[cut-1]=p;
   const hit=action?!!(action.resolved||action.released):p.drive>.95;
   if(hit&&!contacts[cut-1]){
    contact(p,rest);
    contacts[cut-1]=p;
    if(w.axeSwing)assert(windups[cut-1],'Swing winds up before impact');
    if(game.isSpear(item)||game.isSword(item)){
     const {x,y}=stick(p.view);
     assert(x*Math.sin(p.pitch)-y*Math.cos(p.pitch)>.99,'Thrust follows committed facing');
    }
    if((game.isSpear(item)||w.axeSwing)&&!p.behind)assert(p.brace>.95,'Support hand engages at contact');
    if(w.bowShot){
     assert(p.aim>.95&&last.bowDraw>.95&&p.bowDraw<last.bowDraw,'Draw releases with the projectile');
     const {angle:shot}=w.bowArrows[0];
     assert(angle(shot,Math.atan2(Math.sin(p.pitch),Math.cos(p.pitch)*(p.mirror?-1:1)))<.001);
    }
   }
   if(item==='bow')assert.equal(w.gear.bag.arrows,arrows-Number(hit),'Exactly one arrow at release');
   prior=last;last=p;previousCut=cut;
   const held=mode==='hold'||mode==='late'&&game.timeOf(w)-action.started>=game.AXE_CHAIN.close-2*game.STEP;
   step(w,zero,false,held&&cut===1);
  }
  assert.equal(contacts.length,mode==='tap'?1:2,item+' contacts');
  if(contacts.length===2){
   assert(contacts[0],'First cut still resolves');
   assert(angle(windups[0].pitch,windups[1].pitch)>.2,'Return winds from the other side');
  }
  assert(!w.axeSwing&&!w.spearThrust&&!w.swordThrust&&!w.bowShot);
  settled(sample(w),rest);
  assert(game.selectQuickItem(w,item==='fists'?'woodenSpear':'fists'));
  for(let i=0;i<20;i++){step(w);assert(!sample(w).jab,'Stowing must not start another jab')}
 });
}

// At tick two, inferring elapsed time from attackReady has different floating
// point rounding than the integer equip clock. No frame may flicker in or out.
for(const item of ['fists','scrapKnife'])replay('quick swap to '+item,(role,d,sample)=>{
 const other=item==='fists'?'scrapKnife':'fists';
 const w=ground(role,d,other,item);
 step(w);
 assert(game.selectQuickItem(w,item)&&game.requestAttack(w));
 for(let i=0;i<60&&!game.canChangeEquipment(w);i++){
  assert(sample(w).jab,'Same-tick attack stays visible');
  step(w);
 }
 assert(game.selectQuickItem(w,other));
 assert(game.timeOf(w)<w.attackReady,'Swapped during cooldown');
 for(let i=0;i<24;i++){
  const p=sample(w);
  assert(!p.jab&&!p.drive,'No phantom strike after stowing');
  step(w);
 }
});

// Strafe against the swing. The first cut stays committed and the return
// adopts the new facing without cancelling travel or resetting the feet.
replay('steering',(role,d,sample)=>{
 const w=ground(role,d,'woodenAxe'),turn=d==='left'?'right':'left';
 assert(game.requestAttack(w));
 const hits=new Set();
 for(let i=0;i<90&&w.axeSwing;i++){
  const first=w.axeSwing.cut===1,before=w.player.walkDistance;
  step(w,stick(turn),true,first);
  const cut=w.axeSwing?.cut;
  const p=sample(w,cut===1?d:turn);
  assert.notEqual(before,w.player.walkDistance);
  if(w.axeSwing?.resolved&&p.drive>.95)hits.add(cut);
 }
 assert.deepEqual([...hits],[1,2]);
 assert(!w.axeSwing);
},['left','right']);

// Exercise actual held repairs and the short completion animation at the well.
const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json'));
game.installImportedArt(snapshot.records);
const camp=game.prepareAuthoredWorld(snapshot.layout);
replay('repair',(role,_,sample)=>{
 const w=game.createCampPlaySession(camp,undefined,'survival');
 w.survivorRole=role;
 collectStarterTools(game,w);
 reachCampLevel(game,w,1);
 const {x,y}=game.campRepairSite(w,'well');
 Object.assign(w.player,{x,y});
 w.stationPanel=undefined;
 supply(game,w,game.CAMP_REPAIRS.well.cost);
 assert(game.selectQuickItem(w,'repairHammer'));
 assert(!game.requestAttack(w),'Hammer does not punch');
 assert(game.beginBuildingRepair(w,'well'));
 for(let i=0;i<18;i++)step(w);
 const rest=sample(w);
 assert(game.holdBuildingRepair(w,true));
 let loaded=false,beats=0,completion=false;
 for(let i=0;i<500&&(w.buildingRepair||w.repairHammerUntil>game.timeOf(w));i++){
  step(w);
  const p=sample(w);
  if(p.load>.9)loaded=true;
  if(loaded&&p.drive>.95){
   contact(p,rest);
   if(w.buildingRepair)beats++;else completion=true;
   loaded=false;
  }
 }
 assert(beats>1&&completion&&game.buildingRestored(w,'well'),'Repeated hammer strokes and final repair');
 settled(sample(w),rest);
},[undefined]);

// Check each role’s actual garment cuts and complete expressions.
const cuts=JSON.parse(readFileSync('src/field-upper.json'));
const upper=skia.MakeImageFromEncoded(readFileSync('public'+game.FIELD_MOTION_IMAGES.fieldUpper));
assert(upper&&upper.width()<=2048&&upper.height()<=2048);
const keys=new Set(),pieces=['sleeve','cuff','hand','grip'];
const faces=['down/blink','down-right/blink','right/blink',...Object.keys(views).map(v=>v+'/head')];
const clothes=['sleeve','cuff',...Object.keys(views).flatMap(view=>[view+'/body',view+'/collar'])];
const capeAt=(role,view)=>role==='hunter'||role==='medic'||role==='survivor'&&['right','up-right','up'].includes(view);
for(const role of roles){
 for(const part of [...pieces,...faces,...clothes])keys.add(role+'/'+part);
 for(const view of Object.keys(views))if(capeAt(role,view))keys.add(role+'/'+view+'/cape');
 if(role==='hunter')for(let i=1;i<=5;i++)keys.add(role+'/down/look'+i);
}
for(const piece of faces)keys.add('engineer-alt/'+piece);
for(const piece of clothes)keys.add('engineer-rust/'+piece);
assert.deepEqual(new Set(Object.keys(cuts)),keys);
const masks=new Map(),painted=new Map();
for(const [key,cut] of Object.entries(cuts)){
 const [x,y,width,height]=cut;
 assert(x>=2&&y>=2&&x+width+2<=upper.width()&&y+height+2<=upper.height(),key+' crop bounds');
 for(const [other,[u,v,w,h]] of Object.entries(cuts)){
  if(other>=key)continue;
  assert(x+width+4<=u||u+w+4<=x||y+height+4<=v||v+h+4<=y,key+' padding next to '+other);
 }
 const pixels=upper.readPixels(x,y,{...upper.getImageInfo(),width,height,colorType:skia.ColorType.RGBA_8888,colorSpace:skia.ColorSpace.SRGB});
 assert(pixels,key+' decodes');
 const alpha=Buffer.alloc(width*height);
 for(let i=0;i<alpha.length;i++)alpha[i]=pixels[4*i+3];
 assert(alpha.includes(255),key+' painted');
 masks.set(key,alpha);
 painted.set(key,createHash('sha256').update(pixels).digest('hex'));
}
upper.delete();
// Breathing, looking up and leaning all move the painted head against
// the collar. Check the actual ink overlap, including the alternate head,
// at each side of the neck as well as directly under the chin.
function neckline(key,x,fromTop){
 const [,,w,h,left,top,width,height]=cuts[key],alpha=masks.get(key);
 const u=Math.floor((x-left)*w/width);
 assert(u>=0&&u<w,key+' neck width');
 for(let row=0;row<h;row++){
  const y=fromTop?row:h-row-1;
  if(alpha[y*w+u]>=192)return top+(y+Number(!fromTop))*height/h;
 }
 assert.fail(key+' missing under the chin');
}
for(const id of [...roles,'engineer-alt'])for(const view of Object.keys(views)){
 const prefix=id+'/'+view+'/';
 const garment=id.startsWith('engineer')?'engineer/'+view+'/body':prefix+'collar';
 for(let x=-7;x<=7;x++){
  const overlap=neckline(prefix+'head',x,false)-neckline(garment,x,true);
  assert(overlap>1.75,prefix+'neck overlap '+overlap+' at '+x);
 }
}
const registered=(a,b)=>{
 assert.deepEqual(cuts[a].slice(2),cuts[b].slice(2),a+' follows '+b+' pivot');
 assert(masks.get(a).equals(masks.get(b)),a+' follows '+b+' outline');
};
for(const key of keys){
 const [role,...rest]=key.split('/'),piece=rest.join('/');
 if(role==='engineer-rust')registered(key,'engineer/'+piece);
 if(role!=='hunter'&&pieces.includes(piece)){
  const ref='hunter/'+piece;
  assert.deepEqual(cuts[key].slice(2),cuts[ref].slice(2),'Same '+piece+' joint');
  if(piece==='hand'||piece==='grip')registered(key,ref);
  else{
   // Solid work sleeves fill the narrow holes inside Hunter's fur trim.
   const fabric=masks.get(key),trim=masks.get(ref);
   assert(trim.every((v,i)=>v<=fabric[i]),key+' all overlap pixels retained');
   assert(trim.filter((v,i)=>(v>=128)!==(fabric[i]>=128)).length<=12,key+' small fur notches');
  }
 }
 if(/\/(blink|look\d)$/.test(piece)){
  const head=key.slice(0,key.lastIndexOf('/'))+'/head';
  registered(key,head);
  assert.notEqual(painted.get(key),painted.get(head),key+' changes the expression');
 }
}
for(const view of Object.keys(views)){
 const distinct=(part,ids)=>assert.equal(new Set(ids.map(id=>painted.get(id+'/'+view+'/'+part))).size,ids.length,view+' distinct '+part);
 distinct('head',[...roles,'engineer-alt']);
 distinct('cape',roles.filter(id=>capeAt(id,view)));
 distinct('body',[...roles,'engineer-rust']);
 distinct('collar',[...roles,'engineer-rust']);
 for(const part of ['body','sleeve'])assert.notEqual(painted.get('engineer/'+(part==='body'?view+'/':'')+part),
  painted.get('engineer-rust/'+(part==='body'?view+'/':'')+part));
}


// Check the worker path as well as the pose sampler. Compare the transforms
// actually submitted to the canvas for every visible layer.
const api=game.JsiSkApi(skia),adapter=game.createSkiaAdapter(api);
const font=api.Font(undefined,14),surface=api.Surface.Make(220,160),canvas=surface.getCanvas();
const ctx=new adapter.SkiaContext(canvas,220,160,font),images={},draws=[];
try{
 for(const [key,url] of Object.entries(game.FIELD_MOTION_IMAGES)){
  const bytes=api.Data.fromBytes(readFileSync('public'+url));
  try{images[key]=api.Image.MakeImageFromEncoded(bytes);assert(images[key],url)}finally{bytes.dispose()}
 }
 const draw=ctx.drawImage.bind(ctx);
 ctx.drawImage=(sheet,...args)=>{
  draws.push({sheet,crop:args.slice(0,4),matrix:canvas.getTotalMatrix().get()});
  draw(sheet,...args);
 };
 const render=w=>{
  draws.length=0;
  ctx.save();ctx.translate(110-w.player.x,140-w.player.y);
  game.drawWorker(ctx,images,w);
  ctx.restore();
 };
 const part=key=>{
  const cut=cuts[key];
  assert(cut,key);
  const found=draws.find(f=>f.sheet===images.fieldUpper&&f.crop.every((v,i)=>v===cut[i]));
  assert(found,key+' rendered');
  return found;
 };
 for(const role of roles)for(const d of ['down','down-right','right']){
  const w=ground(role,d),prefix=role+'/'+d+'/',seen=new Set();
  for(let tick=1;tick<226;tick++){
   step(w);
   const p=game.fieldPose(w),look=Math.round(p.glance*5);
   const feature=p.blink?'blink':look?'look'+look:undefined;
   if(!feature||seen.has(feature))continue;
   render(w);
   const expected=role!=='hunter'&&look&&!p.blink?'head':feature;
   part(prefix+expected);
   const faces=Object.entries(cuts).filter(([key])=>key.startsWith(prefix)&&/\/(head|blink|look\d)$/.test(key));
   const frames=draws.filter(f=>f.sheet===images.fieldUpper&&faces.some(([,a])=>f.crop.every((v,i)=>v===a[i])));
   assert.equal(frames.length,1,prefix+feature+' one complete head');
   seen.add(feature);
  }
  assert.equal(seen.size,d==='down'?6:1,prefix+' idle expressions');
 }
 for(const d of directions)for(const gait of ['idle','walk','run']){
  const clothing=new Set();
  let reference,cape;
  for(const role of roles){
   const w=ground(role,d);
   for(let n=0;n<35;n++)step(w,gait==='idle'?zero:stick(d),gait==='run');
   const p=game.fieldPose(w),prefix=role+'/'+p.view+'/';
   render(w);
   const feet=draws.filter(f=>f.sheet===images.fieldStride);
   assert.deepEqual(feet.map(f=>f.crop),[p.stride.sprite.crop],prefix+gait+' shared boots');
   const body=part(prefix+'body'),head=part(prefix+'head');
   clothing.add(body.crop.join());
   if(capeAt(role,p.view)){
    const m=part(prefix+'cape').matrix;
    if(role!=='hunter'){
     if(cape)assert.deepEqual(m,cape,prefix+gait+' pack and mantle drift');
     cape=m;
    }
   }
   const transforms=[feet[0],body,part(prefix+'collar'),head].map(draw=>draw.matrix);
   for(const [a,b,,c,e] of transforms)assert.equal(a*e-b*c<0,p.mirror,'Mirror head, clothing and feet together');
   if(reference)assert.deepEqual(transforms,reference,prefix+gait+' registered to the same joints');
   else reference=transforms;
  }
  assert.equal(clothing.size,roles.length,d+' distinct clothing for each role');
 }
}finally{
 ctx.dispose();surface.dispose();font.dispose();adapter.disposeLighting();
 for(const image of Object.values(images))image.dispose();
}

console.log('PASS',checked,'field poses, 4 rendered outfits × 8 directions × 3 gaits, '+keys.size+' checked cuts, blink and glance, 159 stride silhouettes, movement, attack cycles, swaps and hammer repair');
