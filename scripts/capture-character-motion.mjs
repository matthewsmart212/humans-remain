// Offline actor review, with a Play-sized reference and a magnified view.
// node scripts/capture-character-motion.mjs .qa/actors --roles=hunter --items=none,woodenAxe
// node scripts/capture-character-motion.mjs .qa/ab --compare=../before --directions=left,right --items=bow
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';

const {values:options,positionals,tokens}=parseArgs({tokens:true,allowPositionals:true,options:{
 roles:{type:'string',default:'hunter'},items:{type:'string',default:'none,woodenAxe,woodenSpear,woodenSword,scrapKnife,bow'},
 directions:{type:'string',default:'all'},scales:{type:'string'},fps:{type:'string'},compare:{type:'string'},
 'boards-only':{type:'boolean'},'clips-only':{type:'boolean'},lineup:{type:'boolean'},kit:{type:'boolean'},help:{type:'boolean'},
}});
if(options.help){
 console.log(`Usage: node scripts/capture-character-motion.mjs [empty-output-directory]
  --roles=hunter --items=none,woodenAxe --directions=right,up-left --scales=play,close
  --boards-only | --clips-only       Default is both. MP4 export requires ffmpeg.
  --compare=../before                Split before/after clips from a second checkout.
  --kit                             Record the interactive crew practice routine.
  --lineup                          Four roles on one continuous movement and gear timeline.
  --fps=20                           10, 12, 15, 20, 30 or 60. Comparison defaults to 60.
Lists accept all. Items use quickbar ids, including fists (or none), scanner and meals.`);
 process.exit(0);
}
const output=resolve(positionals[0]??'.qa/character-motion');
const fps=Number(options.fps??(options.compare?60:20));
assert(!(options['boards-only']&&options['clips-only']),'Choose boards or clips, or omit both switches.');
assert(!options.compare||(!options.scales&&!options['boards-only']),'Comparison clips always include both scales.');
assert(!options.kit||tokens.every(t=>t.type!=='option'||['kit','fps'].includes(t.name)),'Use --kit with an optional --fps.');
assert(!options.lineup||tokens.every(t=>t.type!=='option'||['lineup','fps'].includes(t.name)),'Use --lineup with an optional --fps.');
assert(positionals.length<=1&&[10,12,15,20,30,60].includes(fps),'Expected one output directory and a supported fps.');
if(!options['boards-only'])assert.equal(spawnSync('ffmpeg',['-version']).status,0,'Install ffmpeg or use --boards-only.');
const require=createRequire(import.meta.url),temp=mkdtempSync(join(tmpdir(),'character-motion-'));
const decoded=new Map(),imageKeys=new WeakMap();
let font,typeface,adapter,skia;

function choose(input,all){
 const list=input==='all'?all:input.split(',');
 for(const v of list)assert(all.includes(v),'Unknown '+v+'. Choose from '+all.join(', '));
 return [...new Set(list)];
}

async function load(root,label){
 const outfile=join(temp,label+'.cjs');
 const modules=['survival-engine','world-layout','studio-play','gameplay-artwork','player-gear','survivor-roles',
  'survivor-art','axe-renderer','axe-combat','pickaxes','sword-combat','spear-combat','bow-combat','actor-ground-shadow',
  'run-progression','quick-items','food-provisions-art','food-provisions-data','expedition-inventory',
  'worker-renderer','placed-world-renderer','patch-scanner-renderer','patch-quest','patch-scanner','skia-adapter'];
 if(existsSync(join(root,'src/field-pose.ts')))modules.push('field-pose');
 if(existsSync(join(root,'src/bow-art.ts')))modules.push('bow-art');
 await build({stdin:{contents:(options.kit?"export * as drill from './scripts/crew-proof/drill.js';\n":"")+modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:root},
  bundle:true,outfile,platform:'node',format:'cjs',logLevel:'error'});
 const g=require(outfile);
 assert.equal(g.STEP,1/60);
 const commit=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).stdout?.trim()||null;
 const info={label,commit,bundleSha256:createHash('sha256').update(readFileSync(outfile)).digest('hex'),imageSha256:{}};
 const redirects=Object.assign({},...readdirSync(join(root,'server')).filter(n=>n.endsWith('-redirects.json'))
  .map(n=>JSON.parse(readFileSync(join(root,'server',n)))));
 return {root,g,info,redirects};
}

// Use the actual per-role and equipped art registries. The second checkout may have
// different files at exactly the same URLs, so cache by absolute filename.
function imagesFor({g,root,redirects,info},w,extra={}){
 const movement=g.playerMovementImagesForRole(w.survivorRole);
 // Before the shared sheets, Play pinned these separately. Never supplement
 // the current preload list with test art, even if a held item goes missing.
 const legacy=movement.fieldUpper?{}:{...g.SURVIVOR_IMAGE_SOURCES,...g.AXE_IMAGE_SOURCES,...g.PROVISION_IMAGES};
 const sources={...legacy,...movement,...g.gameplayImageSources(w),...extra};
 return new Proxy(Object.create(null), {get(cache,key){
  if(cache[key])return cache[key];
  const url=sources[key];if(!url)return;
  const file=join(root,'public',redirects[url]??url);
  if(!decoded.has(file)){
   const raw=readFileSync(file);
   const bytes=skia.Data.fromBytes(raw);
   try{
    const image=skia.Image.MakeImageFromEncoded(bytes);
    assert(image,'Hydrate artwork '+file);
    decoded.set(file,{image,sha256:createHash('sha256').update(raw).digest('hex')});
   }finally{bytes.dispose()}
  }
  const {image,sha256}=decoded.get(file);
  info.imageSha256[url]=sha256;
  imageKeys.set(image,key);
  cache[key]=image;
  return image;
 }});
}

const meals={meal:'cookedMeat',rabbitMeal:'cookedRabbit',venisonMeal:'cookedVenison',fishMeal:'cookedFish',carpMeal:'cookedCarp',pikeMeal:'cookedPike'};
function actor(g,role,item,direction){
 // A clear test floor keeps targets, walls and weather out of the facing comparison.
 const w=g.createWorld(g.emptyLayout());
 g.startExpedition(w);
 w.survivorRole=role;w.editorPreview=true;w.combatTest=true;w.player.direction=direction;
 if(item==='scanner')Object.assign(g.ensurePatchQuest(w),{scannerLoaned:true,scannerOn:true,diagnosed:true});
 if(item==='torch')w.tools.torch=true;
 if(item==='bow')g.gear(w).bag.arrows=4;
 if(g.isGear(item))g.gear(w).bag[item]=1;
 if(g.isProvision(item)||meals[item])g.setItemCount(w,meals[item]??item,1);
 const id=item==='none'?'fists':item;
 assert(g.selectQuickItem(w,id)&&g.selectedQuickItem(w)===id,'Equip '+id);
 const angle=g.DIRECTION_ANGLES[direction];
 return {w,direction,input:{x:Math.cos(angle),y:Math.sin(angle)}};
}

function sequence(g,item){
 const active=item==='none'||item==='fists'||item==='bow'||g.isAxe(item)||g.isPickaxe(item)||g.isKnife(item)||g.isSpear(item)||g.isSword(item);
 const poses=[['Idle',20],['Walk',68],['Run',133]];
 const phases=[[0,'Idle'],[42,'Walk'],[102,'Run'],[162,'Settle']];
 if(active){
  let contact=.12;
  if(item==='bow')contact=g.BOW_SHOT.release-.06;
  if(g.isAxe(item)||g.isPickaxe(item))contact=g.axeProfile({tool:item}).contact;
  if(g.isSpear(item))contact=g.SPEAR_THRUST.contact;
  if(g.isSword(item))contact=g.SWORD_THRUST.contact;
  const offset=Math.round(contact/g.STEP);
  poses.push(['Action',180+offset]);
  if(item==='bow'){
   const release=180+Math.ceil(g.BOW_SHOT.release/g.STEP);
   poses.push(['Last held',release-1],['Release',release],['Flight',release+2]);
  }
  if(g.isAxe(item))poses.push(['Return',180+Math.ceil(g.AXE_CHAIN.start/g.STEP)+Math.round(g.AXE_RETURN.contact/g.STEP)]);
  // A bow shot plants the feet even when the player keeps walking.
  const second=item==='bow'?'From walk':'Walk + action';
  poses.push([second,270+offset]);
  phases.push([180,'Action'],[246,'Walk'],[270,second]);
 }
 const stow=active?336:180;
 phases.push([stow,item==='none'||item==='fists'?'Idle':'Stow']);
 return {active,combo:g.isAxe(item),poses,phases,stow,ticks:active?360:240};
}

function advance(g,{w,input},target,seq){
 while(w.tick<target){
  const tick=w.tick,moving=tick>=42&&tick<162||tick>=246&&tick<330;
  g.stepCampPlaySession(w,moving?input:{x:0,y:0},tick>=102&&tick<162,false);
  assert.equal(w.tick,tick+1,'The play clock stopped');
  if(seq.active&&(w.tick===180||w.tick===270))assert(g.requestAttack(w),'Action rejected on tick '+w.tick);
  if(seq.combo&&(w.tick===192||w.tick===282))assert(g.requestAttack(w),'Follow-up rejected on tick '+w.tick);
  if(w.tick===seq.stow)assert(g.selectQuickItem(w,'fists'),'Item did not stow');
 }
}

function surface(width,height){
 const image=skia.Surface.Make(width,height);assert(image,'Cannot allocate '+width+' x '+height);
 const ctx=new adapter.SkiaContext(image.getCanvas(),width,height,font);
 return {ctx,width,height,bytes(raw=false){
  image.flush();const frame=image.makeImageSnapshot();
  try{return raw?frame.readPixels():frame.encodeToBytes()}finally{frame.dispose()}
 },dispose(){ctx.dispose();image.dispose()}};
}
const fill=(ctx,x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
function label(ctx,x,y,string,size=15,color='#dbdcd5'){
 ctx.font=size+'px sans-serif';ctx.fillStyle=color;ctx.textAlign='left';ctx.fillText(string,x,y);
}
function cell(ctx,x,y,width,height,scale,{g,images,used},w,row){
 fill(ctx,x+1,y+1,width-2,height-2,row%2?'#354341':'#30403f');
 const feet=y+height/2+scale*53;
 fill(ctx,x+8,feet,width-16,1,'#596662');
 ctx.save();
 // In play the projectile changes from an actor layer to a depth-sorted
 // world draw. Clip that flight to this cell so it never enters another view.
 const arrows=w.bowArrows?.length&&g.bowArrowDrawables?g.bowArrowDrawables(ctx,images,w):[];
 if(arrows.length){
  ctx.beginPath();ctx.moveTo(x+1,y+1);ctx.lineTo(x+width-1,y+1);
  ctx.lineTo(x+width-1,y+height-1);ctx.lineTo(x+1,y+height-1);ctx.closePath();ctx.clip();
 }
 ctx.translate(x+width/2,feet);ctx.scale(scale,scale);ctx.translate(-w.player.x,-w.player.y);
 // Older builds compose the borrowed scanner outside drawWorker in the world renderer.
 const field=g.fieldAnimationAvailable?.(w,images);
 const scan=w.player.equipped==='scanner'&&!field?g.samplePatchScan(w):undefined;
 const scanner=scan&&g.heldPatchScanner(w,scan,images);
 // Count actual draws. Reading a texture does not prove that the sprite appeared.
 const draw=ctx.drawImage;
 const drawn=new Set();
 let scanners=0;
 ctx.drawImage=function(image,...args){
  const key=imageKeys.get(image);
  if(key){used.add(key);drawn.add(key);if(key==='patchScenery')scanners++}
  return draw.call(this,image,...args);
 };
 for(const arrow of arrows)if(arrow.y<w.player.y)arrow.draw();
 if(scanner?.behind)g.drawHeldPatchScanner(ctx,images.patchScenery,scanner,scan.opacity);
 if(w.survivorRole==='hunter'||field)g.drawActorGroundShadow(ctx,w.player.x,w.player.y+2,26,7.5);
 g.drawWorker(ctx,images,scanner?{...w,player:{...w.player,equipped:null}}:w);
 if(scanner&&!scanner.behind)g.drawHeldPatchScanner(ctx,images.patchScenery,scanner,scan.opacity);
 for(const arrow of arrows)if(arrow.y>=w.player.y)arrow.draw();
 ctx.drawImage=draw;
 ctx.restore();
 assert(drawn.size,'No actor artwork drawn for '+w.survivorRole);
 if(field){
  assert(drawn.has('fieldUpper')&&drawn.has('fieldStride'),'Missing field body for '+w.survivorRole);
  // The fishing renderer draws its rod with paths.
  if(w.player.equipped&&w.player.equipped!=='fishingRod')assert(drawn.size>2,'Missing item '+w.player.equipped);
 }
 if(w.player.equipped==='scanner')assert.equal(scanners,1,'Scanner should be drawn exactly once');
}

function grid(take,actors,seq,{scale,width,height}){
 const {poses}=seq;
 const board=surface(118+poses.length*width,76+height*actors.length),c=board.ctx;
 try{
  fill(c,0,0,board.width,board.height,'#1e2b2d');label(c,18,28,take.title,19,'#f2c983');
  for(const [i,a] of actors.entries())label(c,12,80+(i+.5)*height,a.direction);
  for(const [j,[name,tick]] of poses.entries()){
   label(c,128+j*width,59,name);
   for(const [i,a] of actors.entries()){
    advance(take.g,a,tick,seq);
    cell(c,118+j*width,76+i*height,width,height,scale,take,a.w,i+j);
   }
  }
  writeFileSync(join(output,take.id+'.png'),board.bytes());
 }finally{board.dispose()}
}

async function video(id,width,height,frames,draw){
 const view=surface(width,height);
 const encoder=spawn('ffmpeg',['-nostdin','-v','error','-f','rawvideo','-pixel_format','rgba',
  '-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-threads','2',
  '-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',join(output,id+'.mp4')],
  {stdio:['pipe','ignore','inherit']});
 const done=once(encoder,'close');
 try{
  for(let i=0;i<frames;i++){
   fill(view.ctx,0,0,width,height,'#1e2b2d');draw(view.ctx,i);
   // Pipe raw pixels with backpressure. Never advance the animation to catch up with wall time.
   const bytes=view.bytes(true);assert.equal(bytes?.length,width*height*4);
   if(!encoder.stdin.write(bytes))await once(encoder.stdin,'drain');
  }
 }finally{view.dispose();encoder.stdin.end()}
 assert.equal((await done)[0],0,'ffmpeg encode failed');
 return {width,height,frames,fps};
}

const even=x=>Math.ceil(x/2)*2;
const phase=(seq,tick)=>seq.phases.findLast(([start])=>tick>=start)[1];
async function movie(take,actors,seq,{scale,width,height}){
 const cols=actors.length===4&&scale>1?2:Math.min(actors.length,4);
 const length=seq.ticks*fps/60,frameWidth=Math.max(380,cols*width);
 return video(take.id,frameWidth,54+Math.ceil(actors.length/cols)*(height+24),length,(ctx,index)=>{
  const tick=index*60/fps;
  label(ctx,14,27,take.title,17,'#f2c983');label(ctx,14,46,phase(seq,tick),14);
  for(const [i,a] of actors.entries()){
   const x=i%cols*width+(frameWidth-cols*width)/2,y=54+Math.floor(i/cols)*(height+24);
   advance(take.g,a,tick,seq);label(ctx,x+10,y+17,a.direction,14);
   cell(ctx,x,y+24,width,height,scale,take,a.w,i);
  }
 });
}

// One pose per item, measured at Play scale. The four columns each
// advance a separate practice inventory and action clock.
function kitSheets(game,images){
 const {g}=game,{roles,practice,actorWorld,bearings}=g.drill;
 const groups=[
  ['Tools',[
   ['fists',3,6],['woodenAxe',2,13],['axe',1,18],['woodenPickaxe',7,12],
   ['metalPickaxe',2,20],['repairHammer',3,13],['torch',5,2],['scanner',4,6],['fishingRod',3,32]
  ]],
  ['Field gear',[
   ['bow',2,23],['woodenKnife',5,6],['scrapKnife',3,6],['woodenSpear',7,7],
   ['metalSpear',2,8],['woodenSword',6,7],['metalSword',3,7]
  ]],
  ['Food',g.QUICK_ITEMS.filter(({id})=>g.isProvision(id)||id==='meal'||id.endsWith('Meal'))
   .map(({id},i)=>[id,[3,5,2,6,4][i%5],0])]
 ];
 const all=groups.flatMap(([,items])=>items.map(([id])=>id));
 assert.deepEqual(all.slice().sort(),g.QUICK_ITEMS.map(({id})=>id).sort());
 return groups.map(([name,items])=>{
  const row=182,cell=254,margin=194,width=4*cell+margin,header=65;
  const sheet=surface(width,header+items.length*row),c=sheet.ctx;
  const file=name.toLowerCase().replace(' ','-')+'.png';
  try{
   fill(c,0,0,width,sheet.height,'#12221f');
   label(c,20,42,name.toUpperCase(),20,'#ffcf83');
   const center=i=>margin+cell*(i+.5);
   c.font='21px sans-serif';c.textAlign='center';c.fillStyle='#fff1ce';
   for(const [i,role] of roles.entries())c.fillText(role.toUpperCase(),center(i),42);
   for(const [j,[id,facing,age]] of items.entries()){
    const y=header+j*row;
    fill(c,0,y,width,row-1,j%2?'#213632':'#273d37');
    const title=g.QUICK_ITEMS.find(item=>item.id===id).label;
    label(c,20,y+85,title,21,'#ffeac5');
    label(c,20,y+111,bearings[facing],16,'#a1bcae');
    let reference;
    for(const [i,role] of roles.entries()){
     const a=practice(role);a.item=id;a.facing=facing;
     for(let n=0;n<17;n++)a.step();
     assert.equal(g.selectedQuickItem(a.w),id);
     if(age&&id!=='torch'&&id!=='scanner')assert(a.act(),id);
     for(let n=0;n<age;n++)a.step();
     const w=actorWorld(a),pose=g.fieldPose(w);
     if(reference)assert.deepEqual(pose,reference);else reference=pose;
     const feet=y+153;
     fill(c,margin+i*cell,y,cell-1,row-1,j%2?'#354c44':'#3d544c');
     c.save();c.translate(center(i),feet);c.translate(-w.player.x,-w.player.y);
     g.drawActorGroundShadow(c,w.player.x,w.player.y+2,26,7.5);
     g.drawWorker(c,images,w);c.restore();
    }
   }
   writeFileSync(join(output,file),sheet.bytes());
  }finally{sheet.dispose()}
  return {file,items};
 });
}

async function fieldKit(game){
 const {g}=game,{roles,duration,practice,perform,drawFormation,sources,routine}=g.drill;
 const team=roles.map(practice),images=imagesFor(game,team[0].w,sources);
 const sheets=kitSheets(game,images);
 let next=0;
 const clip=await video('kit',1344,394,Math.ceil(duration*fps/60),(ctx,index)=>{
  const tick=Math.min(duration-1,(index+1)*60/fps-1);
  while(next<=tick){
   for(const actor of team)perform(actor,next);
   const [hunter,...others]=team.map(actor=>g.fieldPose(g.drill.actorWorld(actor)));
   for(const pose of others)assert.deepEqual(pose,hunter,'Desynchronised at tick '+next);
   next++;
  }
  const first=team[0],item=g.QUICK_ITEMS.find(entry=>entry.id===first.item);
  assert.equal(g.selectedQuickItem(first.w),item.id,'Missing '+item.id+' at '+tick);
  fill(ctx,0,0,1344,40,'#16221e');
  label(ctx,22,28,'HUMANS REMAIN    /    FIELD CREW',21,'#ffda98');
  ctx.textAlign='right';ctx.fillStyle='#d1e5d6';
  ctx.fillText(item.label.toUpperCase()+'    /    '+g.drill.bearings[first.facing],1320,28);
  // The infinite floor extends above the crop as the actors move.
  ctx.save();ctx.translate(0,40);
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(1344,0);ctx.lineTo(1344,354);ctx.lineTo(0,354);ctx.closePath();ctx.clip();
  drawFormation(ctx,images,team);
  for(const [i,role] of roles.entries()){
   if(i)fill(ctx,336*i,0,1,354,'#08170b60');
   fill(ctx,336*i,310,336,44,'#0c1a17ca');
   ctx.textAlign='center';ctx.fillStyle='#ffebca';ctx.fillText(role.toUpperCase(),336*i+168,339);
  }
  ctx.restore();
 });
 return {id:'kit',roles,routine,clip,sheets};
}

async function lineup(game){
 const {g}=game,roles=['hunter','survivor','engineer','medic'];
 const columns=roles.map(role=>{
  const {w}=actor(g,role,'none','down');
  Object.assign(g.gear(w).bag,{woodenAxe:1,bow:1,arrows:4});
  return {w,g,role,images:imagesFor(game,w),used:new Set()};
 });
 const turns=[[0],[230,'down'],[258,'down-right'],[295,'right'],[325,'up-right'],[349,'up'],
  [379,'up-left'],[403,'left'],[436],[512,'down-left'],[537,'down'],[556,'down-right'],
  [580,'right'],[604],[683,'down-right'],[710,'down'],[737]];
 const changes=new Map([[412,'woodenAxe'],[524,'fists'],[564,'bow'],[680,'fists']]);
 const beats=[[0,'At rest'],[230,'Walk'],[305,'Sprint'],[412,'Wood axe'],[444,'Double cut'],
  [524,'Stow'],[564,'Bow'],[610,'Draw and release'],[680,'Stow'],[737,'At rest']];
 function advanceColumn(w,target){
  while(w.tick<target){
   const tick=w.tick,[,direction]=turns.findLast(([start])=>start<=tick);
   const angle=g.DIRECTION_ANGLES[direction];
   const stick=direction?{x:Math.cos(angle),y:Math.sin(angle)}:{x:0,y:0};
   g.stepCampPlaySession(w,stick,tick>=305&&tick<403,false);
   assert.equal(w.tick,tick+1);
   if(changes.has(w.tick))assert(g.selectQuickItem(w,changes.get(w.tick)),'Change item on '+w.tick);
   if([444,456,610].includes(w.tick))assert(g.requestAttack(w),'Action on '+w.tick);
  }
 }
 const width=400,height=344,scale=2,first=60,ticks=720;
 const clip=await video('lineup',roles.length*width,height+64,ticks*fps/60,(ctx,index)=>{
  const tick=first+index*60/fps;
  label(ctx,20,42,'HUMANS REMAIN',27,'#f2c983');
  label(ctx,width*roles.length-214,42,beats.findLast(([t])=>tick>=t)[1],23,'#aad2c6');
  for(const [i,column] of columns.entries()){
   advanceColumn(column.w,tick);
   cell(ctx,i*width,64,width,height,scale,column,column.w,i);
   label(ctx,i*width+18,97,column.role.toUpperCase(),20,'#f2dcb4');
  }
 });
 return {id:'lineup',roles,first,ticks,scale,clip,artwork:columns.map(c=>[...c.used].sort())};
}

// Two directions per page. Both columns use the same ticks and input schedule.
// Each column includes an independent landscape-scale draw beside the detail draw.
async function compare(id,sides,directions,seq,dimensions){
 const play=dimensions(1),detail=dimensions(2.25),span=play.width+detail.width;
 const length=seq.ticks*fps/60,rows=Math.min(2,directions.length);
 const width=116+2*span,height=90+rows*detail.height;
 return video(id,width,height,length*Math.ceil(directions.length/2),(ctx,index)=>{
  const tick=index%length*60/fps,first=Math.floor(index/length)*2;
  label(ctx,18,33,sides[1].title,23,'#f2c983');
  label(ctx,width-195,33,phase(seq,tick),20);
  for(const [column,side] of sides.entries()){
   const x=116+column*span;
   const color=column?'#a7daca':'#efc990';
   label(ctx,x+12,69,column?'Candidate':'Before',20,color);
   label(ctx,x+play.width+12,69,'Detail  2.25×',16,color);
   fill(ctx,x,83,span-2,2,color);
   for(let row=0;row<rows;row++){
    const a=side.actors[first+row];if(!a)continue;
    const y=90+row*detail.height+(rows>1&&first===directions.length-1?detail.height/2:0);
    if(!column)label(ctx,14,y+detail.height/2,a.direction,17);
    advance(side.g,a,tick,seq);
    cell(ctx,x,y,play.width,detail.height,play.scale,side,a.w,row);
    cell(ctx,x+play.width,y,detail.width,detail.height,detail.scale,side,a.w,row);
   }
  }
 });
}

try{
 const game=await load(process.cwd(),'candidate'),{g}=game;
 const builds=options.compare?[await load(resolve(options.compare),'before'),game]:[game];
 const roles=choose(options.roles,g.SURVIVOR_ROLES.map(r=>r.id));
 const directions=choose(options.directions,Object.keys(g.DIRECTION_ANGLES));
 const items=choose(options.items==='all'?'all':options.items.split(',').map(id=>id==='fists'?'none':id).join(','),
  g.QUICK_ITEMS.map(({id})=>id==='fists'?'none':id));
 const scales=choose(options.scales??'play,close',['play','close']);
 mkdirSync(output,{recursive:true});
 assert(!readdirSync(output).length,'Use an empty output folder for each take.');
 const kit=await require('canvaskit-wasm')({locateFile:f=>join(dirname(require.resolve('canvaskit-wasm')),f)});
 skia=g.JsiSkApi(kit);adapter=g.createSkiaAdapter(skia);
 const data=skia.Data.fromBytes(readFileSync('public/fonts/barlow-medium.ttf'));
 try{typeface=skia.Typeface.MakeFreeTypeFaceFromData(data);assert(typeface)}finally{data.dispose()}
 font=skia.Font(typeface,15);
 const report={builds:builds.map(b=>b.info),simulationHz:1/g.STEP,directions,renderer:'drawWorker via Skia / CanvasKit',takes:[]};
 if(options.lineup||options.kit){
  report.takes.push(options.kit?await fieldKit(game):await lineup(game));
  writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
 }else for(const role of roles)for(const item of items){
  const seq=sequence(g,item);
  const title=role.toUpperCase()+'   /   '+(g.GEAR[item]?.name??g.QUICK_ITEMS.find(i=>i.id===item)?.label??'Empty hands');
  const sides=builds.map(build=>{
   const used=new Set(),fresh=()=>directions.map(d=>actor(build.g,role,item,d));
   const actors=fresh(),images=imagesFor(build,actors[0].w);
   return {g:build.g,images,used,title,actors,fresh};
  });
  const current=sides.at(-1),w=current.actors[0].w;
  const play=g.editorCameraFraming(960,540,w,1,true).scale;
  const long=g.isSpear(item)||g.isSword(item)||item==='fishingRod';
  const dimensions=factor=>({scale:play*factor,width:even(play*factor*(long?398:284)),height:even(play*factor*(long?328:256))});
  const id=role+'-'+item;
  const take={id,playScale:play,...seq,outputs:[]};
  if(options.compare){
   take.detailScale=dimensions(2.25).scale;
   take.outputs.push({id:id+'-compare',...await compare(id+'-compare',sides,directions,seq,dimensions)});
  }else for(const mode of scales){
   const size=dimensions(mode==='play'?1:3);
   const view={...current,id:id+'-'+mode,title:title+'   /   '+mode};
   const entry={id:view.id,scale:size.scale};
   if(!options['clips-only'])grid(view,view.fresh(),seq,size);
   if(!options['boards-only'])entry.video=await movie(view,view.fresh(),seq,size);
   take.outputs.push(entry);
  }
  take.artwork=sides.map(side=>[...side.used].sort());
  report.takes.push(take);
  writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(id);
 }
}finally{
 for(const {image} of decoded.values())image.dispose();
 font?.dispose();typeface?.dispose();adapter?.disposeLighting();rmSync(temp,{recursive:true,force:true});
}
