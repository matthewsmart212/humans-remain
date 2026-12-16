import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import sharp from 'sharp';
const require=createRequire(import.meta.url);
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'predator-motion-'));

try{
 await build({stdin:{contents:`
  export * from './src/camp-predators';
  export * from './src/creature-art';
  export * from './src/predator-art';
  export * from './src/predator-motion';
  export * from './src/predator-renderer';
  export * from './src/predator-pose';
  export * from './src/survival-engine';
  export * from './src/world-layout';
 `,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'game.cjs')});
 const m=require(path.join(temp,'game.cjs'));
 const {data,info}=await sharp('public'+m.PREDATOR_STRIDE.predatorStride).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert(info.width<=2048&&info.height<=2048&&info.width*info.height<=1900000);
 const cuts=JSON.parse(fs.readFileSync('src/predator-strides.json'));
 const hashes=new Set(),occupied=new Uint8Array(info.width*info.height);
 for(const key of Object.keys(m.PREDATOR_IMAGES)){
  assert.equal(cuts[key].length,9);
  for(const [i,[sx,sy,w,h,x,y]] of cuts[key].entries()){
   assert(sx>=2&&sy>=2&&sx+w<=info.width-2&&sy+h<=info.height-2);
   const pixels=new Uint8Array((w+2)*(h+2));
   let ink=0,root=0,sole=-Infinity;
   for(let v=-1;v<=h;v++)for(let u=-1;u<=w;u++){
    const n=(sy+v)*info.width+sx+u,a=data[n*4+3];
    assert(!occupied[n],'Bleed between frames');occupied[n]=1;
    if(u<0||v<0||u===w||v===h)assert.equal(a,0,'Transparent atlas gutter');
    if(a<80)continue;
    pixels[(v+1)*(w+2)+u+1]=1;ink++;root=(v+1)*(w+2)+u+1;
    sole=Math.max(sole,v+y);
   }
   assert(ink>4000&&ink<15000&&Math.abs(x+w/2)<28);
   assert(sole>=-15&&sole<=0,key+' '+i+' paw registration');
   // Catch floating hoof tips and detached fur in silhouette space.
   const queue=[root];
   while(queue.length){
    const n=queue.pop();
    if(!pixels[n])continue;
    pixels[n]=0;ink--;
    for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
     const next=n+v*(w+2)+u;
     if(pixels[next])queue.push(next);
    }
   }
   assert.equal(ink,0,key+' '+i+' connected silhouette');
   const hash=createHash('sha256');
   for(let row=0;row<h;row++){
    const start=((sy+row)*info.width+sx)*4;
    hash.update(data.subarray(start,start+w*4));
   }
   hashes.add(hash.digest('hex'));
  }
 }
 assert.equal(hashes.size,90);
 const images={...m.PREDATOR_IMAGES,...m.PREDATOR_STRIDE};
 const draws=[],sparks=[];
 const context={
  save(){},restore(){},translate(){},scale(){},rotate(){},ellipse(){},beginPath(){},fill(){},lineTo(){},closePath(){},quadraticCurveTo(){},
  drawImage(...args){draws.push(args)},moveTo(x,y){sparks.push([x,y])}
 };
 function encounter(kind,gap){
  const w=m.createWorld({...m.emptyLayout(),spawn:{x:1500,y:1500}});
  w.editorPreview=true;w.combatTest=true;w.survivalEnabled=true;w.enemies=[];w.loot=[];
  const home={x:1500+gap,y:1500},hp=m.PREDATOR_RULES[kind].health;
  const p={kind,home,target:home,seed:703,direction:'left',distance:0,state:'idle',since:0,until:2,thinkAt:0,readyAt:0,engaged:false,angle:Math.PI};
  const a={...home,id:w.serial++,home:0,hp,maxHp:hp,moving:false,right:false,flashUntil:0,predator:p};
  w.animals=[a];return {w,a,p};
 }
 function render(w,textures=images){
  draws.length=0;sparks.length=0;
  for(const d of m.predatorDrawables(context,textures,w))d.draw();
  assert.equal(draws.length,1,'One sprite draw per animal');
  return draws[0];
 }
 const step=w=>{w.tick++;m.stepCampPredators(w,m.STEP)};
 for(const kind of ['wolf','boar']){
  const {w,a,p}=encounter(kind,70);
  for(const direction of ['left','up-left','up','up-right','right','down-right','down','down-left']){
   p.direction=direction;
   for(const state of ['walk','pursue']){
    p.state=state;a.moving=true;
    const poses=new Set();
    for(let i=0;i<8;i++){
     p.stride=i/8;
     const shot=render(w);
     assert.equal(shot[0]===images.predatorStride,!!(i%2));
     poses.add(shot.slice(0,3).join());
     const frame=m.predatorAnimalFrame(w,a),extra=m.predatorExtraFrame(p,0,frame);
     const pose=m.predatorPose(p,0,frame,extra,false);
     const [,sx,sy,width,height,x,y]=shot;
     const mesh=m.predatorMesh(p,pose,sx,sy,width,height,x,y);
     for(const uv of mesh.uv){
      assert(uv.x>sx&&uv.x<sx+width&&uv.y>sy&&uv.y<sy+height,'Mesh samples just one cel');
     }
     for(const pos of mesh.positions)assert(Number.isFinite(pos.x)&&Number.isFinite(pos.y));
     assert.equal(render(w,m.PREDATOR_IMAGES)[0],images[m.predatorView(kind,direction).key]);
    }
    assert.equal(poses.size,8);
   }
  }
  for(const gap of [70,180,259])for(const protectedPlayer of [false,true]){
   const {w,a,p}=encounter(kind,gap);
   if(protectedPlayer)w.resumeProtectionUntil=4;
   const tell=new Set(),attack=new Set();
   for(let i=0;i<90&&p.state!=='recover';i++){
    step(w);render(w);
    if(p.state==='warn')tell.add(m.predatorAnimalFrame(w,a));
    if(p.state==='attack')attack.add(m.predatorAnimalFrame(w,a));
   }
   assert.deepEqual([...tell],[10,11,12]);
   assert(attack.has(gap===70?(kind==='wolf'?14:12):13));
   if(kind==='wolf'&&gap>70)assert(!attack.has(15),'Lunge stays open until contact');
   assert.equal(p.state,'recover');assert.equal(!!p.strike,!protectedPlayer);
   assert.equal(w.player.hp===100,protectedPlayer);
   assert(sparks.length>0,'Attack arc at contact');
   w.weather={reducedMotion:true};render(w);
   assert.equal(sparks.length,0);
  }
  p.state='idle';a.moving=false;p.seed=0;
  const idle=new Set();
  for(let i=0;i<200;i++){w.tick=i;idle.add(render(w).slice(0,3).join())}
  assert.equal(idle.size,3,'Rest, blink and listening beat');
  m.hitAnimal(w,a,999);
  const collapse=new Set();
  for(let i=0;i<120;i++){render(w);collapse.add(m.predatorAnimalFrame(w,a));w.tick++}
  assert.deepEqual([...collapse],[20,21,22,23]);
  w.tick++;
  assert.equal(m.predatorDrawables(context,images,w).length,0);
 }
 console.log('90 distinct registered cuts, 8-way walk/run, fallback, 4 attacks, blocked damage, reduced motion, collapse and culling passed.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
