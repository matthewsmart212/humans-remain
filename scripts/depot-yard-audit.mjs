import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {replayYardRoute,replayShaftRoute} from './depot-yard-walk.mjs';

const width=1280,height=590,zoom=1;
const span=(end,size)=>{
 const count=Math.ceil((end-size)/(size*.8))+1;
 return Array.from({length:count},(_,i)=>size/2+(end-size)*i/(count-1));
};
const label=(row,col)=>String.fromCharCode(65+row)+(col+1);
const round=n=>+n.toFixed(3);

export async function runYardAudit(context,section=process.env.YARD_AUDIT_SECTION||'all'){
 const sections=['grid','shaft','landmarks','occlusion','passage','route','streaming','contacts'];
 if(section==='all'){
  for(const part of sections)await runYardAudit({...context,world:structuredClone(context.world)},part);
  return;
 }
 assert(sections.includes(section),'Unknown yard audit section '+section);
 // The scene remains the real authored game. Seed ambient decisions so a
 // rerun of one section gets the same incidental animals and particle timing.
 const random=Math.random;
 let seed=7307+sections.indexOf(section);
 Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 try{await captureSection(context,section)}finally{Math.random=random}
}

async function captureSection(context,section){
 const {game,world,images,sources,sourceKeys,output,skia,adapter,font}=context;
 const view={zoom,playing:true,follow:true,fullZoom:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
 const origin=game.yardPoint(0,0),unit=game.yardUnit;
 game.setWorldTimeOfDay(world,'day',true);
 game.setWorldWeather(world,game.CLEAR_WEATHER);
 const survey=p=>[(p.x-origin.x)/unit,(p.y-origin.y)/unit].map(round);
 const makeFree=(w,p)=>{
  if(!game.worldBlocked(w,p.x,p.y,19))return p;
  for(let radius=24;radius<=1800;radius+=24){
   const count=Math.max(8,Math.ceil(radius/12));
   for(let k=0;k<count;k++){
    const a=Math.PI*2*k/count,q={x:p.x+radius*Math.cos(a),y:p.y+radius*Math.sin(a)};
    if(!game.worldBlocked(w,q.x,q.y,19))return q;
   }
  }
  throw Error('No free player position beside '+JSON.stringify(p));
 };
 const folders=new Set();
 // A replacement of the bytes for one already-registered image can update
 // just its consumers. Recompute all game inputs, routes and camera bounds;
 // reuse an earlier PNG only when its actual draw calls omitted that source.
 const refreshSource=process.env.YARD_AUDIT_REFRESH_SOURCE;
 const previousGroups=new Map();
 function earlier(group,id){
  if(!refreshSource)return;
  const manifest=group==='placements'?'occlusion':group;
  if(!previousGroups.has(manifest)){
   const file=join(output,manifest+'.json');
   const frames=existsSync(file)?JSON.parse(readFileSync(file)).frames:[];
   previousGroups.set(manifest,new Map(frames.map(f=>[f.id,f])));
  }
  return previousGroups.get(manifest).get(id);
 }
 const plantRects=new Map(JSON.parse(readFileSync('src/railworks-foliage.json'))
  .map(({crop,tree,root})=>[crop.join(','),(tree?'birch-':'fronds-')+root.join('-')]));
 const fixtureRects=world.layout?.railworksFixturesVersion?
  new Map(Object.entries(JSON.parse(readFileSync('src/railworks-yard-fixture-atlas.json')).frames)
   .map(([name,rect])=>[rect.join(','),name])):new Map();
 function actorVisibility(normal,world,camera){
  const results=[];
  const c=game.editorCamera(width,height,world,camera,1);
  const x=Math.floor((world.player.x-c.x)*c.scale)-40,y=Math.floor((world.player.y-c.y)*c.scale)-86;
  const size={...normal.getImageInfo(),width:80,height:94};
  const pixels=[normal.readPixels(x,y,size)];
  for(const omitActor of [false,true]){
   const surface=skia.Surface.Make(width,height),ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
   ctx.pixelRatio=1;
   // The control changes only the masked player outline, then the actor.
   // Shadows remain in all three passes and do not inflate visible body area.
   ctx.drawMaskedSpriteOutline=()=>{};
   if(omitActor)for(const method of ['drawImage','drawTexturedMesh']){
    const draw=ctx[method].bind(ctx);
    ctx[method]=(image,...args)=>{
     const key=sourceKeys.get(image);
     if(!key?.startsWith('survivor')&&!key?.startsWith('runnerCycle'))return draw(image,...args);
    };
   }
   try{
    game.drawWorldEditor(ctx,{},images,world,camera);surface.flush();
    const frame=surface.makeImageSnapshot();
    try{pixels.push(frame.readPixels(x,y,size))}finally{frame.dispose()}
   }finally{ctx.dispose();surface.dispose()}
  }
  assert(pixels.every(Boolean),'Read back the actual visible actor and mask');
  for(const [a,b] of [[pixels[1],pixels[2]],[pixels[0],pixels[1]]]){
   let sum=0;
   for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>36)sum++;
   results.push(sum);
  }
  return {visibleBodyPixels:results[0],outlinePixels:results[1]};
 }
 function capture(group,id,w,camera,extra={},available=images){
  const folder=join(output,group);
  if(!folders.has(group)){mkdirSync(folder,{recursive:true});folders.add(group)}
  const c=game.editorCamera(width,height,w,camera,1);
  const bounds=[c.x,c.y,width/c.scale,height/c.scale];
  const registered=w.scene?bounds.map(round):[...survey(c),round(bounds[2]/unit),round(bounds[3]/unit)];
  const feet=w.scene?[w.player.x,w.player.y].map(round):survey(w.player);
  const mode=camera.follow?'player-follow':'camera-pan';
  const old=earlier(group,id);
  if(old&&!old.sources.includes(refreshSource)&&old.mode===mode&&old.step===extra.step&&
      old.bounds.every((x,i)=>x===registered[i])&&old.feet.every((x,i)=>x===feet[i])&&existsSync(join(folder,id+'.png'))){
   console.log('Preserved '+group+'/'+id+' (did not draw '+refreshSource+')');
   return old;
  }
  const surface=skia.Surface.Make(width,height);assert(surface);
  const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font),keys=new Set(),fixtures=new Set(),plants=new Set();ctx.pixelRatio=1;
  Object.assign(sources,game.gameplayImageSources(w),game.nearbyPlacedArtwork(w));
  for(const method of ['drawImage','drawTerrainTile','drawTexturedMesh']){
   const draw=ctx[method].bind(ctx);
   ctx[method]=(image,...args)=>{
    const key=sourceKeys.get(image);
    if(key)keys.add(key);
    if(method==='drawImage'&&sources[key]?.endsWith('/yard-fixtures.webp')){
     const fixture=fixtureRects.get(args.slice(0,4).join(','));
     if(fixture)fixtures.add(fixture);
    }
    if(sources[key]?.endsWith('/woodland.webp')){
     let crop;
     if(method==='drawImage')crop=args.slice(0,4);
     if(method==='drawTexturedMesh'){
      const uv=args[0].uv,xs=uv.map(p=>p.x),ys=uv.map(p=>p.y);
      const x=Math.min(...xs),y=Math.min(...ys);
      crop=[x,y,Math.max(...xs)-x,Math.max(...ys)-y];
     }
     const plant=crop&&plantRects.get(crop.join(','));
     if(plant)plants.add(plant);
    }
    return draw(image,...args);
   };
  }
  try{
   game.drawWorldEditor(ctx,{},available,w,camera);surface.flush();
   const picture=surface.makeImageSnapshot();
   try{
    writeFileSync(join(folder,id+'.png'),picture.encodeToBytes());
    if(group==='occlusion')Object.assign(extra,actorVisibility(picture,w,camera));
   }finally{picture.dispose()}
  }finally{ctx.dispose();surface.dispose()}
  assert([...keys].some(k=>k.startsWith('survivor')||k.startsWith('runnerCycle'))||!camera.follow,
   'The normal survivor appears in the followed camera at '+id);
  console.log('Captured '+group+'/'+id);
  return {id,mode,bounds:registered,feet,
   sources:[...keys].filter(k=>k.startsWith('depot')||k.startsWith('scene:')||k.includes('railworks')||k.includes('reclamation-depot')).sort(),fixtures:[...fixtures].sort(),plants:[...plants].sort(),...extra};
 }
 function save(name,value){writeFileSync(join(output,name+'.json'),JSON.stringify(value,null,2)+'\n')}
 function matrix(zone,w,extentX,extentY,coord,units){
  const scale=game.editorCamera(width,height,w,view,1).scale;
  const vw=width/scale/units,vh=height/scale/units;
  const cols=span(extentX,vw),rows=span(extentY,vh),frames=[];
  for(const [row,y] of rows.entries())for(const [col,x] of cols.entries()){
   // The ordinary Play follow anchor puts the feet at 53% of screen height.
   const focus=coord(x,y),wanted=coord(x,y+vh*.03);
   const feet=makeFree(w,wanted);
   Object.assign(w.player,feet,{moving:false,direction:'up',equipped:null});
   w.tick=240;
   const followed={...view,follow:true};
   const bounds=game.editorCamera(width,height,w,followed,1);
   const actualX=bounds.x+width/bounds.scale/2,actualY=bounds.y+height/bounds.scale/2;
   const aligned=Math.hypot(actualX-focus.x,actualY-focus.y)<1;
   const camera=aligned?followed:{...view,follow:false,x:focus.x,y:focus.y};
   frames.push(capture(zone,label(row,col),w,camera,{row,col}));
  }
  for(const [i,f] of frames.entries()){
   const [left,top,wide,tall]=f.bounds;
   if(!f.col)assert(left<.5);
   if(!f.row)assert(top<.5);
   if(f.col===cols.length-1)assert(left+wide>=extentX-.5);
   if(f.row===rows.length-1)assert(top+tall>=extentY-.5);
   if(f.col)assert(left<frames[i-1].bounds[0]+wide*.85,'Horizontal coverage overlaps by at least 15%');
   if(f.row)assert(top<frames[i-cols.length].bounds[1]+tall*.85,'Vertical coverage overlaps by at least 15%');
  }
  save(zone,{width,height,zoom,extent:[extentX,extentY],rows:rows.length,cols:cols.length,frames});
  return frames;
 }
 function shortWalk(w,preferred){
  // A clear short approach lets both zoom samples exercise actual gait, sorting
  // and occlusion while retaining the same landmark in the frame.
  const directions=[preferred,Math.PI/2,0,Math.PI,-Math.PI/2,Math.PI/4,-Math.PI/4];
  for(const angle of directions){
   const dx=Math.cos(angle),dy=Math.sin(angle);
   if(![15,30,45,60,75].every(n=>!game.worldBlocked(w,w.player.x+dx*n,w.player.y+dy*n,21)))continue;
   const start={...w.player};
   for(let i=0;i<18;i++)game.stepCampPlaySession(w,{x:dx,y:dy},false,false);
   if(Math.hypot(w.player.x-start.x,w.player.y-start.y)>16)return;
  }
  throw Error('No ordinary short walk from '+JSON.stringify(survey(w.player)));
 }
 if(section==='landmarks'||section==='streaming'){
  const targets=[
   ['01-store-open',1165,174,'Open stores gate and shelf',0],
   ['02-store-closed',1120,191,'Closed stores gate and forecourt',Math.PI],
   ['03-control-and-jib',773,130,'Control house and jib crane',0],
   ['04-grand-stair',457,323,'Grand stair, parapet and crate outline',Math.PI],
   ['05-terrace-exchange',355,380,'Exchange shelving and crates beneath the stair',0],
   ['06-salvage-shelves',402,724,'Salvage shelving and ground below the siding',Math.PI],
   ['07-salvage-hatch',254,655,'Sorting sheds, salvage hatch and recessed pit',0],
   ['08-woodland-culvert',310,885,'Orange woodland, sewer bend and culvert',0],
   ['09-freight-gate',656,908,'Hazard doors and two guards',0],
   ['north-stair',778,249,'Upper stair, workshops and masonry',0],
   ['hall-exchange',595,559,'Hall exchange awning, front stairs and crates',0],
   ['east-shed',1250,420,'Engine shed, turnouts and railway',Math.PI],
   ['service-platform',1150,595,'Dispatch shunter and raised platform',Math.PI],
  ];
  const framing={'01-store-open':.8,'02-store-closed':.8,'03-control-and-jib':.72,'04-grand-stair':.8,
   '05-terrace-exchange':.85,'06-salvage-shelves':.85,'07-salvage-hatch':.78,'08-woodland-culvert':.78,'09-freight-gate':.7};
  const frames=[];
  // Model a newly panned walking cell while its high-resolution textures
  // are in flight. Other resident gameplay art is available in both passes.
  const pending=new Proxy(images,{get(target,key){
   if(typeof key==='string'&&/^(depotGroundTile-|depotWalk(?:-|Wall-|BareWall-|Foliage$))/.test(key))return;
   return target[key];
  }});
  Object.assign(world,{playTestTools:{invincible:true,unlimitedHealth:true,unlimitedStamina:false,freezeDayNight:true}});
  for(const [id,u,v,title,angle] of targets){
   if(section==='streaming'&&!id.startsWith('0'))continue;
   const p=makeFree(world,game.yardPoint(u,v));
   Object.assign(world.player,p,{moving:false,direction:'up',equipped:null});world.tick=240;
   game.stepDepotRoster(world,game.spawnCombatEnemyAt);
   world.tick+=96; // Let newly visible guards finish their normal arrival fade.
   const z=framing[id]??1;
   if(section==='streaming'){
    const camera={...view,zoom:z},meta={title,zoom:z};
    const waiting=capture('streaming',id+'-pending',world,camera,meta,pending);
    const ready=capture('streaming',id+'-ready',world,camera,meta);
    const fallback=game.DEPOT_IMAGES.depotBoundary?'depotYardMedium':'depotYardPainting';
    assert(waiting.sources.includes(fallback),'Resident ground covers the pending walking tiles with '+fallback);
    assert(!waiting.sources.some(k=>k.startsWith('depotGroundTile-')||k.startsWith('depotWalk-')),
     'A delayed walking image was never submitted before it was available');
    assert(ready.sources.some(k=>k.startsWith('depotGroundTile-')),'Ready high-resolution ground replaces the fallback');
    frames.push(waiting,ready);continue;
   }
   const standing=capture('landmarks',id+'-standing',world,{...view,zoom:z},{title,zoom:z});frames.push(standing);
   if(id==='01-store-open'||id==='02-store-closed')assert.equal(standing.sources.includes('depotStoreGate'),id==='02-store-closed',
    'The actual stores opening is uncovered nearby and shut from the forecourt');
   if(id==='09-freight-gate'){
    assert(standing.sources.includes('depotWatchmen')&&standing.sources.includes('depotWalk-gate'),
     'The watchmen and the actual animated hazard leaves are drawn');
    const [left,top,width,height]=standing.bounds;
    for(const patrol of ['outer-west','outer-east']){
     const guard=world.enemies.find(e=>e.depot===patrol&&e.hp>0);
     assert(guard,'The live gate patrol '+patrol+' has spawned');
     const [x,y]=survey(guard);
     assert(x>left&&x<left+width&&y>top&&y<top+height,'The full gate includes '+patrol);
    }
   }
   shortWalk(world,angle);
   const movingZoom=z===1?.82:Math.min(1,z+.13);
   frames.push(capture('landmarks',id+'-moving',world,{...view,zoom:movingZoom},{title,zoom:movingZoom}));
   // The overview/detail texture transition should stay registered when a
   // player pinches through it. The world, clock and position are identical.
   const threshold=2.8/(Math.max(width/1800,height/900)*unit);
   for(const [sample,k] of [['zoom-out',-.001],['zoom-in',.001]]){
    const z=threshold+k;
    frames.push(capture('landmarks',id+'-'+sample,world,{...view,zoom:z},{title,zoom:z}));
   }
  }
  if(section==='streaming'){save('streaming',{width,height,frames});return}
  const door=game.DEPOT_POINTS.workshopDoor;
  Object.assign(world.player,{x:door.x,y:door.y-game.depotLength(120),moving:false,direction:'up'});
  game.stepDepotRoster(world,game.spawnCombatEnemyAt);
  frames.push(capture('landmarks','hall-interior',world,view,{title:'Restoration Hall interior and receivers',zoom:1}));
  save('landmarks',{width,height,frames});
 }
 if(section==='occlusion'){
  const frames=[];
  for(const [id,x,y] of [
   ['shed-left-behind',168,623],['shed-left-front',168,658],['shed-centre-behind',244,634],
   ['shed-centre-front',244,682],['shed-right-behind',341,646],['shed-right-front',341,696],
   ['west-parapet',356,270],['centre-parapet',562,270],['east-parapet',768,270],
   ['west-exchange-front',285,377],['main-gate-inside',687,866],['main-gate-outside',687,909],
  ]){
   const feet=makeFree(world,game.yardPoint(x,y));
   Object.assign(world.player,feet,{moving:false,direction:'up',equipped:null});world.tick=336;
   assert(!game.worldBlocked(world,feet.x,feet.y,19),'Walkable footing at '+id);
   frames.push(capture('occlusion',id,world,view));
  }
  // Hide the editable objects in an independent world. The adjacent normal
  // camera verifies that any remaining apron silhouette is in the terrain.
  for(const [id,u,v,items] of [
   ['dispatch',1200,559,['railworks-dispatch-platform','railworks-dispatch-engine']],
   ['salvage',339,597,['railworks-incoming-1','railworks-incoming-2','railworks-incoming-3','railworks-incoming-4']],
   ['sheds',254,667,['railworks-parts-library','railworks-reclaim-counter']],
   ['western-workshop',292,352,['railworks-west-shelter']],
   ['engine',1249,385,['railworks-engine-shed']],
   ['stair-cargo',536,346,['railworks-service-stair-stores-536-346']],
   ['jib-court',619,185,['railworks-service-service-lamp-574-165','railworks-service-service-bollard-563-165','railworks-service-jib-service-tank-682-180']],
   ['salvage-lamp',309,775,['railworks-service-service-lamp-308-766']],
  ]){
   const w=structuredClone(world),feet=makeFree(w,game.yardPoint(u,v));
   Object.assign(w.player,feet,{moving:false,direction:'up',equipped:null});
   frames.push(capture('placements',id+'-present',w,view));
   const remaining=w.layout.items.filter(p=>!items.includes(p.id));
   const expected=items[0].startsWith('railworks-service-')&&!w.layout.railworksFixturesVersion?0:items.length;
   assert.equal(w.layout.items.length-remaining.length,expected,'All surveyed placements exist at '+id);
   w.layout={...w.layout,items:remaining};
   const empty=capture('placements',id+'-removed',w,view,{removed:items});
   for(const name of items)assert(!empty.sources.includes('depotWalk-'+name.slice('railworks-'.length)),
    'Removed object leaves the renderer at '+name);
   frames.push(empty);
  }
  const byId=Object.fromEntries(frames.map(f=>[f.id,f]));
  assert(byId['shed-centre-front'].visibleBodyPixels>1500&&!byId['shed-centre-front'].outlinePixels,
   'The shed leaves the survivor visible in front');
  assert(byId['shed-centre-behind'].visibleBodyPixels<200&&byId['shed-centre-behind'].outlinePixels>160,
   'The roof hides the body and preserves the masked outline behind');
  if(game.DEPOT_IMAGES.depotBoundary){
   for(const key of ['west-parapet','centre-parapet','east-parapet']){
    assert(byId[key].visibleBodyPixels<150&&byId[key].outlinePixels>140,
     'The retaining masonry covers the body while keeping the outline visible at '+key);
   }
   assert(byId['main-gate-inside'].outlinePixels>100,'The closed hazard leaves preserve a masked survivor outline inside');
   assert(byId['main-gate-outside'].visibleBodyPixels>1600,'The survivor stands visibly outside the closed leaves');
  }
  save('occlusion',{width,height,frames});
 }
 if(section==='passage')await replayShaftRoute({game,world,view,capture,images,sources,save});
 if(section==='route')replayYardRoute({game,world,view,capture,makeFree,span,unit,survey,save});
 if(section==='grid'){
  const frames=matrix('yard',world,1536,1024,game.yardPoint,unit);
  const keys=new Set(frames.flatMap(f=>f.sources));
  const fixtureKeys=new Set(frames.flatMap(f=>f.fixtures));
  for(const fixture of fixtureRects.values())assert(fixtureKeys.has(fixture),'Missing submitted fixture painting '+fixture);
  if(game.DEPOT_IMAGES.depotTerraceWings){
   for(const id of ['C1','C7'])assert(frames.find(f=>f.id===id).sources.includes('depotTerraceWings'),
    'The actual rail-topped terrace return is rendered at '+id);
  }
  if(game.DEPOT_IMAGES.depotBoundary){
   const plantKeys=new Set(frames.flatMap(f=>f.plants));
   for(const id of plantRects.values())assert(plantKeys.has(id),'Missing surveyed canopy or frond '+id);
  }
  for(const tile of game.yardTiles)assert(keys.has(tile.key),'Missing streamed yard tile '+tile.key);
  for(const piece of Object.keys(JSON.parse(readFileSync('src/railworks-survey-atlas.json')))){
   assert(keys.has('depotWalk-'+piece),'Missing walking landmark '+piece);
  }
 }
 if(section==='contacts'){
  const fixtures=[];
  for(const p of world.layout.items.filter(p=>p.id.startsWith('railworks-service-'))){
   const geometry=game.ASSET_BY_ID.get(p.assetId),b=game.placementBounds(p);
   const without={...world,layout:{...world.layout,items:world.layout.items.filter(other=>other.id!==p.id)}};
   const contact=[],clear=[];
   for(let sy=1;sy<=15;sy++)for(let sx=1;sx<=12;sx++){
    const xy=game.placementPoint(p,b.x+b.width*sx/13,b.y+b.height*sy/16);
    const free=!game.worldBlocked(world,...xy,19);
    if(free)clear.push([sx,sy]);
    else if(!game.worldBlocked(without,...xy,19))contact.push([sx,sy]);
   }
   fixtures.push({id:p.id,foot:survey(p),expectedSolid:p.solid,polygonCount:geometry.collision?.paths?.filter(path=>path.closed).length??geometry.body?.length??0,
    samples:180,blockedByThisObject:contact.length,open:clear.length});
  }
  const fixedCases=[];
  if(world.layout.railworksFixturesVersion){
   for(const [u,v] of [[1073,140],[1272,142],[1262,172]]){
    const p=game.yardPoint(u,v),blocks=game.worldBlocked(world,p.x,p.y,19);
    assert(blocks,'The fixed store case has a physical base at '+u+', '+v);
    assert(game.depotBlocked(p.x,p.y,19,false,true)&&!game.depotBlocked(p.x,p.y,19,false,false),
     'The traced case, independently of the surrounding wire, supplies this contact');
    fixedCases.push({foot:[u,v],blocked:blocks});
   }
  }
  save('contacts',{fixtures,fixedCases});
  if(world.layout.railworksFixturesVersion)assert.equal(fixtures.length,17,'All 17 restored fixtures were probed');
  for(const f of fixtures){
   assert(f.expectedSolid&&f.polygonCount>0,'The registered rigid object has a traced foot at '+f.id);
   assert(f.blockedByThisObject>0,'Painted foot makes real contact at '+f.id);
   assert(f.open>0,'Space beside the painted foot remains accessible at '+f.id);
  }
 }
 if(section==='shaft'){
  const scene=game.DEPOT_SHAFT_SCENE,indoor=game.createWorld(game.emptyLayout());
  Object.assign(indoor,{scene,editorPreview:true,survivorRole:'survivor'});
  Object.assign(sources,scene.images,{[scene.terrain.key]:scene.terrain.url});
  const measures=matrix('shaft',indoor,scene.width,scene.height,(x,y)=>({x,y}),1);
  assert(measures.every(f=>f.sources.includes(scene.terrain.key)),'Each underground view samples the authored shaft texture');
 }
}
