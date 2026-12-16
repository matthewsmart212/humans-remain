// Check the friendly mechanical actors through their production drawing paths.
// check-patch-animation.mjs and check-hall-animation.mjs exercise the rasterizers.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'friendly-robots-'));
try{
 const outfile=join(temp,'actors.cjs');
 const modules=['patch-animation','mechanical-pose','walker-sprites','yard-resident-art','yard-resident-motion','combat-renderer','skitter-sprites'];
 const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n');
 await build({stdin:{contents,resolveDir:process.cwd()},platform:'node',bundle:true,format:'cjs',outfile});
 const g=createRequire(import.meta.url)(outfile);
 const directions=['down','down-right','right','up-right','up','up-left','left','down-left'];
 for(const d of directions){
  const f=g.patchSpriteFrame('idle',d);
  const posed=g.patchRestPose(f,.95,false,0);
  assert(posed);
  for(const x of [85,128,171])assert.deepEqual(g.onPose(posed,x,228,256),{x,y:228});
  const lamp=g.onPose(posed,...f.lamp,256);
  assert(Math.hypot(lamp.x-f.lamp[0],lamp.y-f.lamp[1])>2);
  for(const step of ['walk','run'])assert.equal(g.patchRestPose(g.patchSpriteFrame(step,d),.95,true,0),undefined);
 }
 const injured=g.patchRestPose(g.patchSpriteFrame('damaged','down-right'),.15,true,.84);
 assert.deepEqual(injured(106,186),{x:106,y:186},'The repair socket stays fixed as the head lifts');
 const view={x:-500,y:-500,width:1000,height:1000};
 const worker=(id,kind,direction,duty,activity='inspect')=>({
  id,kind,direction,duty,activity,x:0,y:0,activityTime:0,remaining:6,next:0,moving:false,walkDistance:0,
 });
 const west=worker('gate-west','iron-brute','down','lookout');
 const hammer=worker('hall-machinist','scrap-walker','up','hammer','work');
 const scan=worker('freight-inspector','skitter','left','verify');
 const patrol=worker('signal-patrol','scrap-walker','left','lookout');
 function paint(actor,time,reduced=false,images=g.visibleResidentImages([actor],view)){
  const result={meshes:[],images:[],turns:[],pools:0,lines:0};
  const ctx=new Proxy({
   globalAlpha:1,drawImage:(...args)=>result.images.push(args),rotate:x=>result.turns.push(x),
   drawTexturedMesh:(source,m)=>result.meshes.push({source,positions:structuredClone(m.positions)}),
   createRadialGradient(){result.pools++;return {addColorStop(){}}},
   lineTo(){result.lines++},
  },{get:(obj,key)=>obj[key]??(()=>{})});
  const r=Object.freeze({...actor,activityTime:time});
  const draws=g.residentDrawables(ctx,{repairHammer:'tool',...images},[r],view,reduced,time);
  assert.equal(draws.length,1);
  assert.equal(draws[0].y,r.y);
  draws[0].draw();
  return result;
 }
 for(const r of [west,hammer,scan,patrol]){
  assert.deepEqual(paint(r,.45,true),paint(r,1.7,true),'No decorative clock in reduced motion');
  assert.deepEqual(g.visibleResidentImages([r],{...view,x:99999}),{});
 }
 const rest=paint(west,0).meshes[0],grip=paint(west,1.2).meshes[0];
 assert.notDeepEqual(rest.positions,grip.positions);
 const posed=g.residentRestPose(west,384,0,1.2);
 for(const x of [128,160,192,224,256])assert.deepEqual(posed(x,320),{x,y:320},'Guard boots remain down');
 assert(paint(west,1.8).pools>0);
 assert.equal(paint({...west,id:'gate-east'},1.8).pools,0,'The gate checks alternate');
 assert(paint(scan,1.1).pools>0);
 assert.equal(paint({...scan,duty:'lookout'},1.1).pools,0,'No inspection fan on patrol');
 const keys=new Set();
 for(let i=0;i<132;i++){
  const t=i/60,p=paint(hammer,t),stroke=g.machinistStroke(t);
  const [tool,body]=p.images;
  assert.equal(tool[0],'tool');
  assert.equal(p.turns[0],stroke.angle);
  assert.equal(body[0],g.WALKER_IMAGE_SOURCES[g.walkerAttackView('up').key]);
  const cell=body[1]/body[3]+body[2]/body[4]*g.WALKER_V4_COLS;
  assert.deepEqual(stroke.fist,g.walkerAttackFistOffset('up',cell));
  if(i===60)assert.equal(cell,g.WALKER_ATTACK_CONTACT_FRAME);
  assert.equal(p.lines>0,t>=1&&t<1.34,'Only bench contact throws chips');
  keys.add(cell);
 }
 assert.equal(keys.size,32);
 assert.equal(paint({...hammer,duty:'diagnose'},1.05).lines,0,'No hammer or chips on diagnostic duty');
 const compact={yardResidentWalker:g.residentImageSources.yardResidentWalker};
 assert.equal(paint(hammer,1.05,false,compact).images[1][0],compact.yardResidentWalker,'The bench stays staffed during streaming');
 for(const direction of directions)for(const r of [scan,patrol]){
  const moving={...r,direction,moving:true};
  const a=paint(moving,0).meshes[0],b=paint({...moving,walkDistance:16},.2).meshes[0];
  assert.notDeepEqual(a.positions,b.positions);
  assert.deepEqual(a,paint(moving,3).meshes[0],'Gait follows distance');
  assert.equal(paint(moving,.1,true).meshes.length,0);
  if(r===patrol){
   assert.deepEqual(a,paint(moving,0,false,g.WALKER_IMAGE_SOURCES).meshes[0],'Depot alias and combat page agree');
   assert.equal(paint(moving,.1,false,compact).images[0][0],compact.yardResidentWalker);
  }
 }
 // On alarm the combat controller takes over the same visible body,
 // sometimes before even one full directional sheet has finished decoding.
 for(const [i,direction] of directions.entries())for(const actor of [patrol,scan]){
  const row=[0,1,2,3,4,3,2,1][i],cell=actor===patrol?256:192;
  const images=g.visibleResidentImages([actor],view),page=Object.values(images)[0];
  const full=actor===patrol?g.WALKER_IMAGE_SOURCES:g.SKITTER_IMAGE_SOURCES;
  const enemy={...actor,id:1,yardPatrol:actor.id,hp:1,maxHp:1,flashUntil:0,moving:false,
   motion:{direction,angle:0,phase:'windup',since:0,hitAt:0}};
  const world={tick:1,enemies:[enemy],effects:[]};
  const draws=[];
  const ctx=new Proxy({
   globalAlpha:1,drawImage:(...args)=>draws.push(args),
   drawTexturedMesh:(source,mesh)=>draws.push([source,mesh.uv]),
  },{get:(obj,key)=>obj[key]??(()=>{})});
  const body=art=>{g.combatDrawables(ctx,art,world)[0].draw();return draws.pop()};
  assert.deepEqual(body(images),[page,4*cell,row*cell,cell,cell,0,0,384,384],'The compact sheet supplies the same wind-up pose');
  enemy.motion.phase='stagger';
  assert.equal(body(images)[1],0,'Stagger falls back to a valid resident cell');
  enemy.motion.phase='chase';enemy.moving=true;
  const [art,source]=body(images);
  assert.equal(art,page);
  if(actor===scan)assert(source.every(p=>p.y>=row*cell&&p.y<(row+1)*cell),'Crawl samples stay in the correct row');
  assert(Object.values(full).includes(body({...images,...full})[0]),'A ready combat page always wins');
 }
 console.log('Friendly robots passed. Eight headings, stationary sockets and feet, alternating guards, work-only scans, 32 tool poses, culling, reduced motion and alarm handover.');
}finally{rmSync(temp,{recursive:true,force:true})}
