// node scripts/check-engineer-anchors.mjs [--report file.json]
// Replay both characters through the production movement and Skia draw calls.
// The test floor keeps a straight path open for a complete stride on every turn.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';
import CanvasKitInit from 'canvaskit-wasm';
import {collectStarterTools} from './fixtures/camp-progression.mjs';

const {values}=parseArgs({options:{report:{type:'string'}}});
const cuts=JSON.parse(readFileSync('src/field-upper.json'));
const origins=new Map(Object.entries(cuts).map(([id,f])=>[f.slice(0,4).join(),id]));
const modules=['survival-engine','studio-play','world-layout','field-stride','field-pose','field-art','field-gear',
 'worker-renderer','quick-items','player-gear','loot-chest','run-progression','placed-world-renderer','skia-adapter'];
async function load(){
 const dir=mkdtempSync(join(tmpdir(),'engineer-anchors-'));
 try{
  const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n')+
   "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';";
  const outfile=join(dir,'model.cjs');
  await build({stdin:{contents,resolveDir:process.cwd()},platform:'node',bundle:true,format:'cjs',outfile});
  return createRequire(import.meta.url)(outfile);
 }finally{rmSync(dir,{recursive:true,force:true})}
}
const [g,kit]=await Promise.all([load(),CanvasKitInit()]);
const api=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(api),images={};
const width=300,height=242,foot=[width/2,184],surface=api.Surface.Make(width,height);
const canvas=surface.getCanvas(),font=api.Font(undefined,14),ctx=new adapter.SkiaContext(canvas,width,height,font);
const camera={width:1600,height:900,zoom:1};
const results={camera,ticks:0,actors:0,grips:0,contacts:0,maxGripError:0,maxFootError:0,heads:{},maxTurn:{},maxHeadOffset:0};
const turns=['down','down-right','right','up-right','up','up-left','left','down-left'];
const actors=[['hunter'],['medic'],['survivor'],['engineer'],['engineer',{head:'bun'}],['engineer',{palette:'rust'}],['engineer',{head:'bun',palette:'rust'}]];
const gap=([x,y],[a,b])=>Math.hypot(x-a,y-b);
const zero={x:0,y:0};
// Work in Play pixels, resolving the visible outline past any transparent
// padding. Use the same alpha threshold for a painted hood and loose hair.
function measureHeads(){
 const sheet=images.fieldUpper,rgba=sheet.readPixels(),row=sheet.width();
 const profiles=['hunter','medic','survivor','engineer','engineer-alt'];
 for(const role of profiles){
  const shapes=results.heads[role]={};
  for(const view of turns.slice(0,5)){
   const [x,y,w,h,,dy,dw,dh]=cuts[role+'/'+view+'/head'];
   let left=w,right=0,top=h,bottom=0,area=0;
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const a=rgba[4*((y+j)*row+x+i)+3];
    if(a<128)continue;
    left=Math.min(i,left);right=Math.max(i+1,right);
    top=Math.min(j,top);bottom=Math.max(j+1,bottom);
    area++;
   }
   assert(area>0,role+' '+view+' opaque head');
   const shape={top:dy+dh*top/h,width:(right-left)*dw/w,height:(bottom-top)*dh/h,area:area*(dw/w)*(dh/h)};
   shapes[view]=shape;
   const hunter=results.heads.hunter[view];
   const offset=Math.abs(shape.top-hunter.top);
   results.maxHeadOffset=Math.max(results.maxHeadOffset,offset);
   assert(offset<=1.6,role+' '+view+' crown differs from Hunter by '+offset+' px');
   assert(Math.abs(shape.width-hunter.width)<6&&Math.abs(shape.height-hunter.height)<5,role+' '+view+' head bounds');
  }
  const turn=results.maxTurn[role]={width:0,height:0,top:0};
  for(const [i,d] of turns.entries()){
   const next=turns[(i+1)%turns.length];
   const a=shapes[d.replace('left','right')],b=shapes[next.replace('left','right')];
   for(const key of Object.keys(turn))turn[key]=Math.max(turn[key],Math.abs(a[key]-b[key]));
  }
  if(role!=='hunter'){
   assert(turn.width<3&&turn.height<3&&turn.top<2,role+' size pop on turn');
  }
 }
}
function spawn([role,style]){
 const layout=g.emptyLayout();
 layout.items.push({id:'fire',role:'hearth',assetId:'base_hearth_t1',x:layout.spawn.x-980,y:layout.spawn.y,solid:true,scale:1});
 const w=g.createWorld(layout);
 g.startExpedition(w);
 assert(!g.hasGear(w,'woodenAxe'));
 collectStarterTools(g,w);
 Object.assign(w.player,layout.spawn);
 w.survivorRole=role;
 if(style)w.engineerStyle=style;
 return w;
}
const recorded=[],draw=ctx.drawImage.bind(ctx);
ctx.drawImage=(sheet,...args)=>{
 const id=sheet===images.fieldStride?'feet':sheet===images.woodenAxe?'axe':origins.get(args.slice(0,4).join());
 assert(id,'Unregistered crop '+args);
 const matrix=canvas.getTotalMatrix().get();
 const project=(x,y)=>kit.Matrix.mapPoints(matrix,[x,y]);
 recorded.push({id,matrix,args,project});
 draw(sheet,...args);
};
function frame(w,d,t){
 const role=w.survivorRole,style=w.engineerStyle;
 const pose=g.fieldPose(w),{view,mirror,stride,item}=pose;
 const label=d+' '+t+' '+role;
 assert.equal(pose.direction,d,label+' facing');
 assert.equal(mirror,d.includes('left'));
 const {scale}=g.editorCameraFraming(camera.width,camera.height,w,camera.zoom,true);
 assert.equal(scale,1,'Follow camera at normal Play zoom');
 const where=([x,y])=>[foot[0]+(mirror?-x:x)*scale,foot[1]+y*scale];
 // Render just the central crop of the Play viewport with no magnification.
 recorded.length=0;
 canvas.clear(api.Color('transparent'));
 ctx.save();ctx.translate(...foot);ctx.scale(scale,scale);ctx.translate(-w.player.x,-w.player.y);
 g.drawWorker(ctx,images,w);
 ctx.restore();
 const only=id=>{
  const entries=recorded.filter(r=>r.id===id);
  assert.equal(entries.length,1,label+' draws '+id+' once');
  return entries[0];
 };
 const feet=only('feet');
 assert.deepEqual(feet.args.slice(0,4),stride.sprite.crop,label+' stride index');
 const [,,sw,sh,dx,dy,dw,dh]=feet.args,[ax,ay]=stride.sprite.anchor;
 const origin=feet.project(dx+ax*dw/sw,dy+ay*dh/sh);
 const footError=gap(origin,foot);
 results.maxFootError=Math.max(results.maxFootError,footError);
 assert(footError<.002,label+' planted anchor');
 const coat=style?.palette==='rust'?'engineer-rust':role;
 const hair=style?.head==='bun'?'engineer-alt':role;
 const head=recorded.filter(r=>/\/(head|blink|look\d+)$/.test(r.id));
 assert.equal(head.length,1,label+' a single complete head');
 const prefix=hair+'/'+view+'/';
 const look=Math.round(pose.glance*5);
 const expression=pose.blink&&!pose.behind?'blink':role==='hunter'&&look?'look'+look:'head';
 assert.equal(head[0].id,prefix+expression,label+' expression');
 assert.deepEqual(head[0].args.slice(4),cuts[prefix+'head'].slice(4),label+' full head registration');
 const body=only(coat+'/'+view+'/body'),collar=only(coat+'/'+view+'/collar');
 const sleeves=recorded.filter(r=>r.id===coat+'/sleeve'),cuffs=recorded.filter(r=>r.id===coat+'/cuff');
 assert.equal(sleeves.length,2,label+' shoulders');
 assert.equal(cuffs.length,2,label+' cuffs');
 const wrists=recorded.filter(r=>r.id===role+'/grip'||r.id===role+'/hand');
 assert.equal(wrists.length,2,label+' wrists');
 for(const p of [pose.hand,pose.off]){
  assert(wrists.some(r=>gap(r.project(0,0),where(p))<.002),label+' palm on socket');
 }
 if(item){
  const tool=only('axe');
  const grips=recorded.filter(r=>r.id===role+'/grip');
  // Measure the painted handle inside its destination rectangle. Comparing
  // translations alone would miss a shift of the artwork inside the sprite.
  const [x,y,w,h]=tool.args;
  const handle=tool.project(x+w*455/1024,y+h*1125/1536);
  const glove=grips.find(hand=>gap(hand.project(0,0),where(pose.hand))<.002);
  assert(glove&&recorded.indexOf(glove)>recorded.indexOf(tool),label+' palm covers handle');
  const error=gap(glove.project(0,0),handle);
  results.maxGripError=Math.max(results.maxGripError,error);
  assert(error<.002,label+' grip error '+error);
  results.grips++;
 }else assert(!recorded.some(r=>r.id==='axe'),label+' bare hands');
 results.actors++;
 const joints=[feet,body,collar,head[0],...sleeves,...cuffs,...wrists];
 if(item)joints.push(only('axe'));
 const cape=role==='hunter'||role==='medic'||role==='survivor'&&['right','up-right','up'].includes(view);
 if(cape)only(role+'/'+view+'/cape');
 assert.equal(recorded.length,joints.length+Number(cape),label+' unexpected extra layer');
 return {pose,contact:!!w.axeSwing?.resolved,transforms:joints.map(r=>r.matrix),feet:feet.args,wrists:wrists.map(r=>r.args.slice(4))};
}
function replay(d){
 const worlds=actors.map(spawn);
 const angle=g.DIRECTION_ANGLES[d],stick={x:Math.cos(angle),y:Math.sin(angle)};
 let contact=false,blink=false,glance=false;
 // A one-step turn and rest cross the blink and glance before the walk.
 // Count from the first walking tick through the return to a settled grip.
 for(let t=-172;t<210;t++){
  const moving=t===-172||(t>=0&&t<96);
  let hunter;
  for(const w of worlds){
   if(t===130)assert(g.selectQuickItem(w,'woodenAxe'));
   if(t===148)assert(g.requestAttack(w));
   g.stepCampPlaySession(w,moving?stick:zero,t>=48&&t<96,false);
   const sample=frame(w,d,t);
   if(t===24)assert(w.player.moving&&!w.player.sprinting);
   if(t===84)assert(w.player.sprinting);
   if(t>=96)assert.deepEqual(sample.pose.stride,g.fieldStride(d,0,'idle'));
   if(w.axeSwing?.resolved)contact=true;
   if(sample.pose.blink)blink=true;
   if(sample.pose.glance>.98)glance=true;
   if(!hunter)hunter=sample;
   else assert.deepEqual(sample,hunter,d+' tick '+t+' Hunter timing and registration');
  }
  results.ticks++;
 }
 assert(contact,d+' swing reached contact');
 results.contacts+=actors.length;
 assert(blink,d+' blink timing');
 if(d==='down')assert(glance,'Full upward glance');
}
try{
 for(const [id,url] of Object.entries({...g.FIELD_MOTION_IMAGES,woodenAxe:g.FIELD_GEAR_IMAGES.woodenAxe})){
  const data=api.Data.fromBytes(readFileSync('public'+url));
  try{images[id]=api.Image.MakeImageFromEncoded(data);assert(images[id],url)}finally{data.dispose()}
 }
 measureHeads();
 for(const d of turns)replay(d);
 if(values.report)writeFileSync(values.report,JSON.stringify(results,(_,v)=>typeof v==='number'?+v.toFixed(5):v,2)+'\n');
 console.log('PASS',results.actors,'renders at Play zoom 1,',results.grips,'wooden axe grips, maximum offsets in pixels',results.maxFootError,'at feet and',results.maxGripError,'at grip,',results.maxHeadOffset.toFixed(2),'at crown');
}finally{
 ctx.dispose();surface.dispose();font.dispose();adapter.disposeLighting();
 for(const image of Object.values(images))image.dispose();
}
