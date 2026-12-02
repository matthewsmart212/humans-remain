// Exercise generated depot planting through the same motion, axe and save paths as the world.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'depot-foliage-'));
try{
 const modules=['authored-world','imported-art','studio-play','survival-engine','world-assets','world-layout',
  'layout-views','depot-woodland','railworks-foliage','depot-foliage-art','depot-autumn','foliage-motion','tree-chopping','field-kit-target','placement-contact',
  'placed-world-renderer','resource-outlines','run-save','scene-travel'];
 const outfile=path.join(temporary,'model.cjs');
 await build({stdin:{contents:modules.map(name=>`export * from './src/${name}';`).join('\n'),resolveDir:process.cwd()},
  outfile,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const m=createRequire(import.meta.url)(outfile);
 const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const layout=m.prepareAuthoredWorld(m.validateLayout(snapshot.layout).layout),original=JSON.stringify(layout);
 const create=()=>{
  const world=m.createCampPlaySession(layout,undefined,'survival');
  world.enemies=[];world.animals=[];
  return world;
 };
 const world=create(),placements=m.visiblePlacements(world.layout);
 const savedIds=new Set(world.layout.items.map(p=>p.id));
 const treesInSurvey=world.layout.items.filter(p=>m.surveyPlantByAsset.get(p.assetId)?.tree);
 const fernsInSurvey=world.layout.items.filter(p=>m.surveyPlantByAsset.get(p.assetId)?.tree===false);
 assert(treesInSurvey.length&&fernsInSurvey.length,'The editor owns the registered canopies and ferns');
 for(const tree of treesInSurvey)assert(m.TREE_ART.has(tree.assetId),'The painted trunk can be harvested');
 for(const fern of fernsInSurvey)assert.deepEqual(m.placementBodies(fern),[],'The surveyed ferns allow walking');
 const removed=treesInSurvey[0],fern=fernsInSurvey.find(p=>p.assetId==='railworks-survey-fronds-1148-979');
 assert(fern,'The southern fern is present at its surveyed root');
 const moved={...fern,x:fern.x-80,scale:.8};
 const edited={...world.layout,items:world.layout.items.filter(p=>p.id!==removed.id).map(p=>p.id===moved.id?moved:p)};
 const checked=m.validateLayout(edited);
 assert(checked.layout,checked.errors.join(', '));
 const reloaded=m.prepareAuthoredWorld(checked.layout);
 const visible=m.visiblePlacements(reloaded);
 assert(!visible.some(p=>p.id===removed.id),'A deleted surveyed tree stays deleted after reloading');
 const found=visible.find(p=>p.id===moved.id);
 assert(found&&found.x===moved.x&&found.scale===moved.scale,'Moving and scaling a surveyed fern survives reload');
 const generated=placements.filter(p=>p.id.startsWith('reclamation-approach-plant-')&&!savedIds.has(p.id));
 const shrubs=generated.filter(p=>m.depotFoliageArt(p)?.tree===false);
 const trees=generated.filter(p=>m.depotFoliageArt(p)?.tree===true);
 assert(shrubs.length>10&&trees.length>10,'The shipped world composes both tree and understorey planting');

 const shrub=shrubs.find(p=>!m.worldBlocked(world,p.x-30,p.y,19));assert(shrub,'A real depot shrub has walkable contact ground');
 for(const p of shrubs){assert.equal(p.solid,false);assert.deepEqual(m.placementBodies(p),[],'Understorey never becomes a movement blocker')}

 const push=sprinting=>{
  const w=create();
  Object.assign(w.player,{x:shrub.x-30,y:shrub.y,moving:true,sprinting,direction:'right'});
  for(let i=0;i<40;i++){w.tick++;m.stepFoliage(w,m.STEP)}
  assert(w.foliageMotions?.[shrub.id],'Walking touches composed depot foliage');
  return w;
 };
 const walk=push(false),sprint=push(true);
 assert(walk.foliageMotions[shrub.id].x>.05);
 assert(sprint.foliageMotions[shrub.id].x>walk.foliageMotions[shrub.id].x*1.3,'Sprinting pushes the same plant further');

 const images={depotAutumnCanopy:{name:'canopy'},depotAutumnUnderstory:{name:'understorey'}};
 function capture(){
  const draws=[],meshes=[],rotations=[],contacts=[],outlines=[];
  const ctx={globalAlpha:1,stack:[],
   save(){this.stack.push(this.globalAlpha)},restore(){this.globalAlpha=this.stack.pop()},
   translate(){},scale(){},rotate(angle){rotations.push(angle)},fillRect(){},
   createRadialGradient(){contacts.push('contact');return{addColorStop(){}}},
   drawImage(image,...rect){draws.push({image,rect,alpha:this.globalAlpha})},
   drawTexturedMesh(image,mesh){meshes.push({image,mesh:structuredClone(mesh),alpha:this.globalAlpha})},
   drawSpriteOutline(draw,bounds,alpha,width){
    const start=draws.length,contactStart=contacts.length;draw();
    outlines.push({bounds,alpha,width,draws:draws.slice(start),contacts:contacts.length-contactStart});
   },
  };
  return{ctx,draws,meshes,rotations,contacts,outlines};
 }
 function render(w,p){
  const result=capture(),{ctx}=result;
  assert(m.drawDepotFoliage(ctx,images,w,p));
  assert.equal(ctx.globalAlpha,1,'Drawing restores the surrounding scene alpha');
  return result;
 }
 const idle=create();idle.foliageMotions={[shrub.id]:{x:0,y:0,vx:0,vy:0,lastTouch:0}};
 const straight=render(idle,shrub),bent=render(walk,shrub);
 assert.equal(straight.meshes.length,1);assert.equal(bent.meshes.length,1,'A contacted depot shrub uses the shared textured mesh path');
 const rest=straight.meshes[0].mesh,moving=bent.meshes[0].mesh;
 assert.equal(moving.positions.length,35);assert.equal(moving.indices.length,144);
 assert(moving.positions[2].x>rest.positions[2].x+1,'The painted crown responds to the contact spring');
 for(let i=25;i<35;i++)assert.deepEqual(moving.positions[i],rest.positions[i],'Root and lower contact pixels stay planted');
 assert.deepEqual(moving.uv,rest.uv,'Contact deforms geometry without moving the atlas crop');
 for(const p of [shrub,trees[0]])for(const side of [-1,1]){
  Object.assign(idle.player,{x:p.x,y:p.y+side*45});
  const result=render(idle,p);
  assert([...result.draws,...result.meshes].every(d=>d.alpha===1),'Walking behind plants preserves their painting opacity');
 }
 const reduced=create();reduced.weather={reducedMotion:true};reduced.foliageMotions=structuredClone(walk.foliageMotions);
 assert.equal(render(reduced,shrub).meshes.length,0,'Reduced Motion draws a stationary plant');
 m.stepFoliage(reduced,m.STEP);assert.equal(reduced.foliageMotions,undefined);
 Object.assign(walk.player,{x:layout.spawn.x,y:layout.spawn.y,moving:false});
 for(let i=0;i<300;i++){walk.tick++;m.stepFoliage(walk,m.STEP)}
 assert.equal(walk.foliageMotions,undefined,'A departed player lets the generated plants recover and sleep');

 // The viewport index must include the corners of the actual autumn painting,
 // even where it is wider/taller than the underlying species' original artwork.
 for(const p of generated){
  const b=m.placementBounds(p);
  for(const [x,y] of [[b.x+1,b.y+1],[b.x+b.width-1,b.y+b.height-1]])
   assert(m.visiblePlacements(world.layout,{x,y,width:2,height:2}).includes(p),'Actual painted bounds remain in the local render query');
 }

 let tree,angle;
 for(const p of trees){
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8,point={x:p.x+Math.cos(a)*85,y:p.y+Math.sin(a)*85};
   if(m.worldBlocked(world,point.x,point.y,19))continue;
   const contact=m.placementContact(p,point),aim=Math.atan2(contact.y-point.y,contact.x-point.x);
   if(!m.treeStrikePoint(p,point,aim,136,Math.PI*.34,(from,to)=>m.lineClear(from,to,world)))continue;
   tree=p;angle=aim;Object.assign(world.player,point);break;
  }
  if(tree)break;
 }
 assert(tree,'A generated depot tree can be approached through the real world colliders');
 assert(m.placementBodies(tree).some(body=>m.worldBlocked(world,body.x,body.y,3)),'The tree retains a solid trunk');
 m.setFieldKitTarget(world,{treeId:tree.id,x:tree.x,y:tree.y,label:'Tree'});
 world.player.equipped='axe';
 // The camera-owned atlas is sufficient after the unrelated species source
 // texture has retired. Both the actual draw and harvest hint must still appear.
 const bounds=m.placementBounds(tree),viewport={x:bounds.x-100,y:bounds.y-100,width:bounds.width+200,height:bounds.height+200,scale:1};
 const crop=m.DEPOT_CANOPY_FRAMES[m.depotFoliageArt(tree).frame].slice(0,4);
 assert.equal(images[m.assetImageKey(m.ASSET_BY_ID.get(tree.assetId).image)],undefined);
 const placed=capture();
 const treeDraws=m.placedDrawables(placed.ctx,images,world,false,viewport).filter(d=>d.y===tree.y);
 assert(treeDraws.length,'The production renderer submits the generated tree with only its depot atlas resident');
 for(const drawable of treeDraws)drawable.draw();
 assert(placed.draws.some(d=>d.image===images.depotAutumnCanopy&&d.rect.slice(0,4).every((n,i)=>n===crop[i])),
  'The world tree uses its registered autumn atlas crop without the original species image');
 const cues=m.nearbyResourceOutlines(world,viewport,false,[]);
 assert.equal(cues[0]?.placement?.id,tree.id,'The actual reachable generated tree receives its selected harvesting cue');
 const outlined=capture();m.drawResourceOutlines(outlined.ctx,images,world,viewport,false,[]);
 assert(outlined.outlines.length,'The harvesting outline survives unloading the original species texture');
 assert(outlined.outlines[0].draws.some(d=>d.image===images.depotAutumnCanopy&&d.rect.slice(0,4).every((n,i)=>n===crop[i])),
  'The selected outline follows the same autumn painting and crop as the visible tree');
 assert.equal(outlined.outlines[0].contacts,0,'The outline mask contains the tree painting without its ground-contact shadow');
 const art=m.TREE_ART.get(tree.assetId);assert(art);
 const swing=()=>{
  world.axeSwing={started:world.tick/60,angle,cut:1,resolved:false,queued:false,tool:'axe'};
  world.tick+=15;m.stepAxe(world);
  world.tick++;m.stepAxe(world);
 };
 world.axeSwing={started:world.tick/60,angle,cut:1,resolved:false,queued:false,tool:'axe'};
 world.tick+=15;m.stepAxe(world);assert.equal(world.treeChops,undefined,'The axe waits for its contact frame');
 world.tick++;m.stepAxe(world);assert.equal(world.treeChops[tree.id].hp,art.hp-40);
 world.tick++;m.stepAxe(world);assert.equal(world.treeChops[tree.id].hp,art.hp-40,'One axe swing hits once');
 while(world.treeChops[tree.id].hp>0){world.tick+=60;swing()}
 const state=structuredClone(world.treeChops[tree.id]);
 assert.equal(state.hp,0);
 const logs=()=>world.loot.filter(l=>l.sourceTreeId===tree.id);
 assert.equal(logs().length,1);assert.equal(logs()[0].appearance,'logs');assert(logs()[0].amount>=2);
 world.tick+=60;swing();assert.equal(logs().length,1,'A stump cannot produce repeated log drops');
 assert.equal(world.treeChops[tree.id].felledAt,state.felledAt);
 const resources={pin(){},async prepare(){}};
 const saved=m.encodeRun(new m.SceneTravel(world,resources));assert(saved);
 const restored=m.decodeRun(saved).worlds.find(([id])=>id==='camp')[1];
 assert.deepEqual(restored.treeChops[tree.id],world.treeChops[tree.id],'Reloading retains the generated tree damage and felling time');
 assert.equal(restored.loot.filter(l=>l.sourceTreeId===tree.id).length,1,'Reloading retains the one log drop');
 assert(m.visiblePlacements(restored.layout).some(p=>p.id===tree.id),'Reloading reconstructs the same tree ID');
 assert.equal(restored.foliageMotions,undefined,'Contact springs are transient session state');
 restored.tick=Math.round(state.felledAt*60)+600;assert.equal(m.treeGrowthScale(restored,restored.treeChops[tree.id]),0);
 restored.tick++;assert(m.treeGrowthScale(restored,restored.treeChops[tree.id])>0,'The same tree grows back from its root');
 restored.tick=Math.round(state.felledAt*60)+3600;assert.equal(m.activeTreeChop(restored,tree.id),undefined,'The tree matures on the shared world schedule');
 Object.assign(restored.player,world.player);
 m.setFieldKitTarget(restored,{treeId:tree.id,x:tree.x,y:tree.y,label:'Tree'});
 assert(m.chopTree(restored,angle,136,Math.PI*.34,40,(from,to)=>m.lineClear(from,to,restored)));
 assert.equal(restored.treeChops[tree.id].hp,art.hp-40,'The mature tree is harvestable again at full health');
 assert.equal(JSON.stringify(layout),original,'Runtime contact, chopping and reload never rewrite the authored layout');
 console.log('PASS depot foliage: composed planting contact/sprint, fixed roots, opaque painting, recovery, Reduced Motion, painted-bounds queries, atlas-only world/outline rendering, real axe contacts, one log drop, save/reload and regrowth.',{shrubs:shrubs.length,trees:trees.length,tree:tree.id});
}finally{fs.rmSync(temporary,{recursive:true,force:true})}
