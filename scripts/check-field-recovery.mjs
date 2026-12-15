// Run the two simulation loops separately. Survival ends at zero HP. Only
// the original generator mode offers a crawl back to base and a lifeline.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';
import {collectStarterTools} from './fixtures/camp-progression.mjs';

const modules=['survival-engine','studio-play','studio-combat','survivor-roles','world-layout','quick-items',
 'loot-chest','weather-model','expedition-inventory','brute-control','brute-renderer','field-art',
 'field-gear','field-pose','worker-renderer','skia-adapter','fishing','placed-world-renderer'];
// --native selects the Expo dependencies, still running on host CanvasKit.
const native=process.argv.includes('--native');
const skia=resolve(native?'native':'.','node_modules/@shopify/react-native-skia');
const require=createRequire(join(skia,'package.json'));
const temp=mkdtempSync(join(tmpdir(),'field-recovery-'));
let g;
try{
 const outfile=join(temp,'game.cjs');
 const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from "+JSON.stringify(join(skia,'lib/module/skia/web/JsiSkia.js'))+';';
 await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile});
 g=require(outfile);
}finally{rmSync(temp,{recursive:true,force:true})}

const kit=await require('canvaskit-wasm')({locateFile:f=>join(dirname(require.resolve('canvaskit-wasm')),f)});
const api=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(api),images={};
const surface=api.Surface.Make(256,240),canvas=surface.getCanvas(),font=api.Font(undefined,14);
const ctx=new adapter.SkiaContext(canvas,256,240,font),draw=ctx.drawImage.bind(ctx);
const heads=new Set(Object.entries(JSON.parse(readFileSync('src/field-upper.json')))
 .filter(([key])=>/\/(head|blink|look\d+)$/.test(key)).map(([,cut])=>cut.slice(0,4).join()));
let faces,feet,items,anchor,frames=0;
ctx.drawImage=(sheet,...args)=>{
 const matrix=canvas.getTotalMatrix().get();
 if(sheet===images.fieldUpper&&heads.has(args.slice(0,4).join())){
  // Foreshortening the coat must never flatten the face.
  const [a,b,,c,d]=matrix;
  for(const norm of [Math.hypot(a,c),Math.hypot(b,d),Math.abs(a*d-b*c)])assert(Math.abs(norm-1)<.001,'Squashed head');
  faces++;
 }else if(sheet===images.fieldStride){
  const [,,sw,sh,x,y,width,height]=args;
  const [u,v]=kit.Matrix.mapPoints(matrix,[x+anchor[0]*width/sw,y+anchor[1]*height/sh]);
  assert(Math.hypot(u-128,v-184)<.002,'Boot pivot moved');
  feet++;
 }else if(sheet===images.repairHammer||sheet===images.torch)items++;
 draw(sheet,...args);
};
function frame(w){
 const held=g.brutePlayerCarried(w)?g.bruteHeldPose(w,g.bruteCaptor(w)):undefined;
 const pose=g.fieldPose(w,!!held),p=w.player;
 assert.equal(pose.item,held||p.downedUntil?null:p.equipped);
 for(const n of [pose.dash,pose.slump,pose.recoil,pose.escape])assert(n>=0&&n<=1,'Finite pose blend');
 if(w.weather.reducedMotion)assert.equal(pose.dash+pose.escape+pose.recoil,0);
 anchor=pose.stride.sprite.anchor;faces=feet=items=0;
 ctx.save();ctx.translate(128-(held?.x??p.x),184-(held?.y??p.y));
 g.drawWorker(ctx,images,w,undefined,held);ctx.restore();
 assert.deepEqual([faces,feet,items],[1,1,Number(!!pose.item)],'Painted once with equipment only when active');
 frames++;
 return pose;
}
const idle={x:0,y:0},up={x:0,y:-1};
function check(role,reduced,legacy){
 const layout={...g.emptyLayout(),spawn:{x:1500,y:1500}};
 layout.items.push(g.newPlacement('base_hearth_t1',1500,1730));
 const w=legacy?g.createWorld():g.createCampPlaySession(layout,undefined,'survival'),p=w.player;
 w.survivorRole=role;w.weather=g.createWeather(undefined,reduced);
 w.animals=[];w.enemies=[];w.loot=[];w.breakables=[];
 if(legacy)Object.assign(p,{x:g.BASE.x,y:g.BASE.y+236});
 else collectStarterTools(g,w);
 g.setItemCount(w,'carrot',2);
 assert(g.selectQuickItem(w,legacy?'torch':'repairHammer'));
 const inventory=()=>JSON.stringify([p.equipped,w.gear,w.bag,w.stock,w.tools,w.kit.provisions]);
 const before=inventory();
 const step=(ticks,input=idle)=>{
  for(let i=0;i<ticks;i++)legacy?g.stepWorld(w,input):g.stepCampPlaySession(w,input,false,false);
 };
 step(18);
 if(legacy){
  assert(!g.nearBase(w)&&g.damagePlayer(w,p.hp));
  assert(p.downedUntil&&!g.selectQuickItem(w,'fists'));
  step(14,up);
  const a=frame(w),nextPalm=p.walkDistance+28;
  for(let i=0;i<60&&p.walkDistance<nextPalm;i++)step(1,up);
  const b=frame(w);
  assert(p.moving&&!p.sprinting&&a.slump===1&&b.slump===1);
  const support=pose=>pose.hand[1]-pose.off[1];
  if(reduced)assert.deepEqual(a.hand,b.hand);
  else assert(support(a)*support(b)<0,'Opposite palms take the load');
  for(let i=0;i<40&&!p.revive;i++)step(1,up);
  assert(g.nearBase(w)&&p.revive>0);
  step(107);
  const rising=frame(w);
  if(!reduced)assert(rising.slump>0&&rising.slump<1,'Rises during the lifeline');
  step(15);
  assert(!p.downedUntil&&p.hp===50&&p.lifeline===0&&w.revives===1);
  assert.equal(frame(w).slump,0);
 }else{
  const x=p.x;
  assert(g.dodgePlayer(w,{x:1,y:0}));
  step(7);
  assert(p.x>x&&w.dodge&&!g.damagePlayer(w,10));
  assert.equal(frame(w).dash>.8,!reduced);
  step(18);
  assert.equal(frame(w).dash,0);
  assert(g.damagePlayer(w,10)&&p.hp===90);
  step(5);
  assert.equal(frame(w).recoil>.6,!reduced);
  step(45);
  assert.equal(frame(w).recoil,0);
  const brute=g.spawnCombatEnemyAt(w,'iron-brute',{x:p.x-300,y:p.y});
  brute.attackAt=0;brute.brute.next='grab';
  for(let i=0;i<200&&!g.brutePlayerCarried(w);i++)step(1);
  assert(g.brutePlayerCarried(w)&&g.requestAttack(w));
  step(7);
  assert.equal(frame(w).escape>.8,!reduced);
  for(let i=0;i<3;i++){step(9);assert(g.requestAttack(w))}
  assert(!w.bruteGrab);
  g.clearCombatEnemies(w);g.restoreCombatHealth(w);step(125);
  assert.equal(p.hp,100);
  assert.equal(frame(w).escape,0);
  assert(g.damagePlayer(w,1,true));step(5);
  assert.equal(frame(w).recoil,0,'Needs damage has no impact animation');
  assert(g.damagePlayer(w,p.hp));step(1);
  assert.equal(w.phase,'over');
  const end=w.tick;
  assert.equal(frame(w).slump,1,'Final damage must read on the frozen frame');
  step(12,up);assert.equal(w.tick,end);
 }
 assert.equal(inventory(),before,'Recovery preserves the equipped slot and inventory');
}
function checkPeer(){
 const host=g.createCampPlaySession({...g.emptyLayout(),spawn:{x:1500,y:1500}},undefined,'survival');
 host.weather=g.createWeather(undefined,false);
 const peer={id:'2',name:'Guest',role:'medic',sceneId:'camp',joinedAt:0,x:1650,y:1490,
  direction:'up-left',moving:true,sprinting:true,walkDistance:38};
 const remote=()=>g.peerRenderWorld(host,peer);
 host.patchRepair={held:true,worked:1,duration:2};
 assert.equal(g.fieldPose(host).work.action,'install');
 assert(!frame(remote()).work,'Only the player at Patch works on the repair');
 host.patchRepair=undefined;
 g.fishingProgress(host).pendingCatch={id:1,species:'perch',kg:.7,water:{x:1600,y:1500}};
 assert(g.resolveFishingCatch(host,true));
 assert.equal(g.fishingRenderState(host).aftermath.kind,'keep');
 assert.equal(g.fishingRenderState(remote()),null,'A kept fish appears on its owner only');
 assert(g.damagePlayer(host,host.player.hp));
 g.stepCampPlaySession(host,idle,false,false);
 const pose=frame(remote());
 assert.equal(pose.slump,0);assert.equal(pose.run,1);assert.equal(pose.direction,peer.direction);
 assert.equal(host.phase,'over');assert.equal(host.player.hp,0);
}
try{
 const {torch,repairHammer}=g.FIELD_GEAR_IMAGES;
 for(const [key,url] of Object.entries({...g.FIELD_MOTION_IMAGES,torch,repairHammer})){
  const bytes=api.Data.fromBytes(readFileSync('public'+url));
  try{images[key]=api.Image.MakeImageFromEncoded(bytes);assert(images[key],key)}finally{bytes.dispose()}
 }
 for(const {id} of g.SURVIVOR_ROLES)for(const reduced of [false,true])for(const legacy of [false,true])check(id,reduced,legacy);
 checkPeer();
 console.log('PASS',native?'Expo CanvasKit':'Web CanvasKit',frames,'poses across all roles and both motion settings. Survival dodge, damage, grab, escape, defeat, generator-mode revival and independent co-op peers.');
}finally{
 ctx.dispose();surface.dispose();font.dispose();adapter.disposeLighting();
 for(const image of Object.values(images))image.dispose();
}
