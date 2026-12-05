// Production clock, exact ingot ownership and optional painted Skia proof.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';
const temp=mkdtempSync(join(tmpdir(),'yard-ingot-casting-'));
const require=createRequire(import.meta.url);
try{
 const file=join(temp,'game.cjs');
 await build({stdin:{resolveDir:process.cwd(),contents:[
  'export * from "./src/robot-yard-ingot-casting";',
  'export * from "./src/robot-yard-reference";',
  'export * from "./src/robot-yard-works-cycle";',
  'export * from "./src/robot-yard-fixtures";',
  'export * from "./src/depot-space";',
  'export * from "./src/robot-yard-ingot-art";',
  'export * from "./src/robot-yard-downhill-art";',
  'export * from "./src/skia-adapter";',
  'export {JsiSkApi} from "@shopify/react-native-skia/lib/module/skia/web/JsiSkia";',
 ].join('\n')},bundle:true,platform:'node',format:'cjs',outfile:file,logLevel:'error'});
 const g=require(file),at=t=>g.yardIngotCastingAt(g.yardWorksAt(t-g.yardWorksPhaseOffsetSeconds));
 const [first,second]=g.yardIngotCastPins;
 assert.deepEqual(first,g.refPin(1009,211));
 assert.deepEqual(second,g.refPin(1033,211));
 assert.equal(g.yardDownhillArtSources['robot-yard:works-ingot'],g.yardCampIngotWorldImage);
 assert.equal(g.yardIngotCastRelease,31);
 assert.equal(g.yardIngotCastingSources['robot-yard:works-ingot'],g.yardCampIngotWorldImage,
  'Poured iron uses the prefiltered copy of the camp furnace inventory sprite');
 const one=at(28.65),traverse=at(29.27),two=at(29.75),warm=at(30.28),settled=at(30.95),claimed=at(31);
 assert.equal(one.stream.to[0],first[0]);
 assert(one.stream.from[1]<one.stream.to[1]);
 assert(one.pockets[0].fill>.44&&one.pockets[1].fill===0);
 assert(!traverse.stream,'Closed spout during traverse cannot spill across the middle rail');
 assert.equal(two.stream.to[0],second[0]);
 assert(two.pockets[0].solid===1&&two.pockets[1].fill>0);
 assert(warm.pockets[1].hot>.96&&warm.pockets[1].fill>.95);
 assert(settled.pockets.every(p=>p.hot>0&&p.solid===1),'Both solid casts stay visible until workers take them');
 assert(claimed.pockets.every(p=>p.fill===0&&p.solid===0),'No casting duplicates after production takes ownership');
 assert(g.yardWorksAt(31-g.yardWorksPhaseOffsetSeconds).products.every(p=>p.visible&&p.station==='cooling'&&p.progress===0),
  'The cooling line accepts both tokens at the registered release time');
 for(let step=0;step<350;step++){
  const t=27.7+step/100,cur=at(t),next=at(t+.01);
  assert(Math.hypot(cur.axis[0]-next.axis[0],cur.axis[1]-next.axis[1])<1.2,'The pouring head moves continuously');
  const guide=g.yardCastingGuide;
  assert(cur.carriage[0]>guide.left[0]+5&&cur.carriage[0]<guide.right[0]-5,'Traveling shoe stays captured within fixed guide ends');
  assert.equal(cur.carriage[1],guide.left[1]);
  for(const [index,journal] of cur.journals.entries()){
   assert(journal[1]>cur.carriage[1]+9&&journal[1]<cur.carriage[1]+26,'Steel links reach the crucible at all positions');
   const [tx,ty]=index?[.84,.374]:[.263,.564],c=Math.cos(cur.tilt),s=Math.sin(cur.tilt);
   const dx=(tx-.5)*21.315,dy=(ty-.5)*18.705;
   assert(Math.abs(journal[0]-cur.axis[0]-(dx*c-dy*s))<1e-8,'Journal stays registered to its painted pixel as the vessel tilts');
   assert(Math.abs(journal[1]-cur.axis[1]-(dx*s+dy*c))<1e-8);
  }
  if(cur.stream){
   assert.deepEqual(cur.stream.from,cur.spout);
   assert(cur.stream.from[1]<cur.stream.to[1]);
   assert(Math.abs(cur.stream.from[0]-cur.stream.to[0])<2.9,'The discharge stays over the intended mold, not over the neighboring table');
  }
 }
 assert.deepEqual(g.yardIngotCastingAt({time:29.5},true),g.yardIngotCastingAt({time:30.8},true));
 const far={...g.yardPoint(100,100),width:20*g.yardUnit,height:20*g.yardUnit};
 assert.deepEqual(g.yardIngotCastingDrawables({}, {},far,{time:28.8},20,false),[]);
 const out=process.argv[2];
 if(out){
  mkdirSync(out,{recursive:true});
  const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
  const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia);
  const props=g.robotYardFixtures.filter(f=>f.id==='ore-foundry'||f.id==='foundry-casting-molds');
  const entries=[...Object.entries(g.yardIngotCastingSources),...props.map(p=>[p.key,p.url])];
  const images={};
  for(const [key,url] of entries){
   const bytes=readFileSync(join('public',url));
   const data=skia.Data.fromBytes(bytes);
   try{images[key]=skia.Image.MakeImageFromEncoded(data);assert(images[key],key)}finally{data.dispose()}
  }
  const focus=g.yardPoint(...g.refPin(1000,170)),view={...g.yardPoint(...g.refPin(920,100)),width:121*g.yardUnit,height:76*g.yardUnit};
  for(const t of [27.75,28.62,29.28,29.83,30.96,31.04]){
   const width=720,height=496,scale=6/g.yardUnit;
   const surface=skia.Surface.Make(width,height),ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,undefined);
   try{
    ctx.fillStyle='#605247';ctx.fillRect(0,0,width,height);
    ctx.translate(360,215);ctx.scale(scale,scale);ctx.translate(-focus.x,-focus.y);
    const draws=g.yardIngotCastingDrawables(ctx,images,view,{time:t},t,false);
    assert(draws.length>=1);
    for(const p of props)draws.push({y:p.depth,draw:()=>ctx.drawImage(images[p.key],p.bounds.x,p.bounds.y,p.bounds.width,p.bounds.height)});
    draws.sort((a,b)=>a.y-b.y).forEach(p=>p.draw());
    surface.flush();
    const shot=surface.makeImageSnapshot();
    try{writeFileSync(join(out,t+'.png'),shot.encodeToBytes())}finally{shot.dispose()}
   }finally{ctx.dispose();surface.dispose()}
  }
  Object.values(images).forEach(i=>i.dispose());
 }
 console.log('Foundry casting: bolted rail and tracked yoke journals, separately metered pockets, fully cooled exact handoff, and reduced-motion/viewport checks passed.');
}finally{rmSync(temp,{recursive:true,force:true})}
