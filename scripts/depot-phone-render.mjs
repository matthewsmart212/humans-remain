import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Retain the semantic draw checks across the native survey, the base artwork,
// and the independently streamed close view. Dedicated phone checks below also
// verify the exact URL, source rectangle and density of the latter.
export function walkingLandmarkBaseKey(key,game){
 if(key==='depotYardMedium')return 'depotYardPainting';
 if(key?.startsWith('depotWalkWall-'))return 'depotMasonryPainting';
 if(!key?.startsWith('depotWalk-'))return;
 const id=key.slice('depotWalk-'.length);
 return {gate:'depotGatePainting',hall:'depotHallPainting',entry:'depotDoorwayPainting'}[id]??game.assetImageKey(game.railworksSprite(id));
}

// Raster sizes cover portrait and landscape gameplay framing. The game uses pixelRatio for
// weather and screen-space effects. The CPU CanvasKit timings are comparable
// on the same host, but don't estimate frame rates on Apple/Android GPUs.
export async function runDepotPhoneChecks({game,world,images,sources,sourceKeys,output,skia,adapter,font,costOnly=false,captureOnly=false,landscapeOnly=false}){
 const view={zoom:1,playing:true,follow:true,fullZoom:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
 const dimensions=costOnly||landscapeOnly?[[1280,590,2]]:[[590,1064,1],[1280,590,2]];
 const timings=[],saves=[],frameKeys=new Set();
 const at=game.yardPoint,approach=game.DEPOT_PATHS.main;
 const piece=kind=>game.assetImageKey(game.railworksSprite(kind));
 const door=game.DEPOT_POINTS.workshopDoor;
 const inside={x:door.x,y:door.y-game.depotLength(130)},outside={x:door.x,y:door.y+game.depotLength(80)};
 const waypoints=[...approach,inside,outside,inside];
 let depotSprites=0,weatherPasses=0,enemyPeak=0,walkSteps=0;
 const storm={rain:true,fog:true,heavyRain:true,lightning:false};
 function draw(surface,ctx,name,active=world){
  frameKeys.clear();
  Object.assign(sources,game.gameplayImageSources(active),game.nearbyPlacedArtwork(active));
  const start=performance.now();
  game.drawWorldEditor(ctx,{},images,active,view);
  surface.flush();
  const elapsed=performance.now()-start;
  if(name){
   const image=surface.makeImageSnapshot();
   try{writeFileSync(join(output,name+'.png'),image.encodeToBytes())}finally{image.dispose()}
   saves.push(name);
  }
  assert(active.scene?frameKeys.has(active.scene.terrain.key):[...frameKeys].some(k=>k.startsWith('outdoor')||k==='depotYardPainting'||k.startsWith('depotGroundTile-')||k==='depotSurface'||k==='depotInterior'),'The camera draws the active terrain');
  assert([...frameKeys].some(key=>key.startsWith('survivor')||key.startsWith('runnerCycle')),'The normal gameplay survivor is drawn');
  enemyPeak=Math.max(enemyPeak,world.enemies.filter(e=>e.depot).length);
  return elapsed;
 }
 function updateWeather(opts){
  game.setWorldWeather(world,opts);
  for(let n=0;n<20;n++)game.stepWeather(world,.1);
 }
 for(const [width,height,dpr] of dimensions){
  const surface=skia.Surface.Make(width,height);assert(surface);
  const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
  ctx.pixelRatio=dpr;
  for(const name of ['drawImage','drawDepotMaterial','drawTexturedMesh']){
   const original=ctx[name].bind(ctx);
   ctx[name]=(image,...args)=>{
    const key=sourceKeys.get(image);
    if(key){
     frameKeys.add(key);
     const base=walkingLandmarkBaseKey(key,game);
     if(base)frameKeys.add(base);
     if(key.startsWith('depot'))depotSprites++;
    }
    return original(image,...args);
   };
  }
  const weather=ctx.drawWeather.bind(ctx);
  ctx.drawWeather=(state,...args)=>{if(state.rain===1&&state.heavy===1)weatherPasses++;return weather(state,...args)};
  try{
   if(dpr===2&&!costOnly&&!captureOnly){
    view.zoom=1;
    // The perimeter starts shut. Release its actual interior latch before the
    // surface-road walk; entering the base itself is covered by the shaft test.
    Object.assign(world.player,game.DEPOT_GATE_CONTROL);
    const latch=game.playInteraction(world);
    assert.equal(latch?.target?.id,'depot-main');assert(latch.perform());
    assert(!game.depotMainGateOpen(world),'The opening doors initially still block the threshold');
    for(let n=0;n<75;n++)game.stepCampPlaySession(world,{x:0,y:0},false,false);
    assert(game.depotMainGateOpen(world),'The interior latch opens the actual animated doors');
    // Exercise movement/collision, approaching patrols and player-follow camera.
    // The survivor starts on the authored woodland road, then walks the whole
    // boulevard normally and physically crosses the workshop cutaway boundary.
    Object.assign(world.player,waypoints[0]);
    game.setWorldTimeOfDay(world,'day',true);
    updateWeather({rain:true,fog:false,lightning:false});
    let firstKeeper;
    const namedStops=new Map([[2,'gate-walk'],[6,'boulevard-walk'],[approach.length-1,'door-walk'],[approach.length,'first-entry'],[approach.length+1,'exit-walk'],[approach.length+2,'reentry']]);
    for(const [index,target] of waypoints.entries()){
     let steps=0;
     while(Math.hypot(target.x-world.player.x,target.y-world.player.y)>8){
      const dx=target.x-world.player.x,dy=target.y-world.player.y,len=Math.hypot(dx,dy);
      game.stepCampPlaySession(world,{x:dx/len,y:dy/len},false,false);
      game.stepWeather(world,game.STEP);
      assert(++steps<1800,'The survivor can walk to depot road waypoint '+index);
      if(++walkSteps%42===0){
       draw(surface,ctx);
      }
     }
     const name=namedStops.get(index);
     if(name){
      draw(surface,ctx,name);
      if(name==='first-entry'||name==='reentry'){
       assert(frameKeys.has('depotYardkeeper')&&frameKeys.has('depotReceivers'),'Both the live guardian and left-side Patch units are visible on entry');
       const keeper=world.enemies.find(e=>e.depot==='yardkeeper');
       assert(keeper&&!world.depotRaid.bayActive&&!world.patchQuest.depotCabinetScanned);
       if(firstKeeper===undefined)firstKeeper=keeper.id;
       else assert.equal(keeper.id,firstKeeper,'Exiting and entering keeps the same Yardkeeper');
      }
      if(name==='exit-walk')assert(frameKeys.has('depotHallPainting'),'The roof closes after walking out');
     }
    }
    assert(firstKeeper!==undefined,'The walked approach reaches the live repair bay');
   }
   // The camera cuts through six deliberately different workloads. First
   // draw warms the decoded images before recording samples on each visit.
   updateWeather(game.CLEAR_WEATHER);
   const shots=[
    {id:'gate-day',feet:at(658,920),key:'depotGatePainting'},
    {id:'parts-library',feet:at(260,707),key:piece('parts-library')},
    {id:'reclaim',feet:at(220,577),key:piece('wreck-crane')},
    {id:'rail-apron',feet:at(1215,583),key:piece('dispatch-platform')},
    {id:'upper-stairs',feet:at(774,220),key:'depotMasonryPainting'},
    {id:'signal-box',feet:at(877,174),key:piece('control-room')},
    {id:'workshop-front',feet:outside,key:'depotHallPainting'},
    {id:'workshop-bay',feet:game.DEPOT_POINTS.cabinetApproach,key:'depotCabinet'},
    {id:'gate-night',feet:at(658,920),key:'depotGatePainting',night:true},
    {id:'wet-yard-wide',feet:game.DEPOT_POINTS.vehicleApron,key:'depotYardPainting',wet:true,zoom:.35},
   ];
   const selected=shots.filter(shot=>(!shot.landscapeOnly||width>height)&&(!costOnly||['gate-day','rail-apron','wet-yard-wide'].includes(shot.id)));
   for(const shot of selected){
    console.log(`Rendering ${shot.id} at ${width} × ${height} (DPR ${dpr})`);
    Object.assign(world.player,shot.feet,{moving:false,direction:'up',equipped:shot.night?'torch':null});
    game.setWorldTimeOfDay(world,shot.night?'night':'day',true);
    world.torchOn=!!shot.night;
    if(shot.night)world.tools.torch=true;
    updateWeather(shot.wet?storm:game.CLEAR_WEATHER);
    view.zoom=shot.zoom??1;
    world.tick=Math.ceil(world.tick/24)*24;
    game.stepDepotRoster(world,game.spawnCombatEnemyAt);
    const framing=width<height?'portrait':'landscape';
    draw(surface,ctx,!costOnly&&(dpr===2||width<height)?framing+'-'+shot.id:undefined);
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),shot.id+' has clear player footing');
    if(['intake','reclaim','recharge','restoration-bank','intake-dispatch','dispatch','workshop-front'].includes(shot.id)){
     const route=game.pathTo(game.DEPOT_GATE_CONTROL,world.player,world,Infinity,21);
     assert(route.length,shot.id+' is reachable through the ordinary depot collision routes');
    }
    if(shot.key==='depotGatePainting'&&world.gateMotions?.['depot-main']?.amount===1){
     assert([...frameKeys].some(k=>k==='depotYardPainting'||k.startsWith('depotGroundTile-'))&&!frameKeys.has('depotGatePainting'),'The fully open gateway reveals the walkable approach');
    }else assert(frameKeys.has(shot.key)||(shot.key==='depotYardPainting'&&[...frameKeys].some(k=>k.startsWith('depotGroundTile-'))),shot.id+' draws its landmark at regular player camera height');
    const samples=[],startDraws=depotSprites;
    for(let n=0;n<(captureOnly?0:5);n++){
     world.tick++;game.stepWeather(world,game.STEP);
     samples.push(draw(surface,ctx));
    }
    if(samples.length)timings.push({view:shot.id,width,height,dpr,depotDrawsPerFrame:(depotSprites-startDraws)/samples.length,samplesMs:samples.map(n=>+n.toFixed(2))});
   }
   if(dpr===2&&!costOnly&&!captureOnly){
    // Inspect the actual scanned, powered and looted room in low light. The
    // cabinet switches paintings via the same quest actions as a live run.
    const points=game.DEPOT_POINTS;
    view.zoom=1;
    updateWeather(game.CLEAR_WEATHER);
    game.setWorldTimeOfDay(world,'night',true);
    Object.assign(world.player,points.cabinetApproach,{direction:'up',equipped:'scanner'});
    assert(game.stepPatchScanner(world,true),'The field scanner identifies the W-6');
    Object.assign(world.player,points.scanner);
    assert(game.examinePatchSite(world,'bay'),'The cabinet lock powers up');
    world.tick=Math.ceil(world.tick/24)*24;
    game.stepDepotRoster(world,game.spawnCombatEnemyAt);
    const keeper=world.enemies.find(e=>e.depot==='yardkeeper');assert(keeper);
    // Capture the live guardian after its normal spawn fade.
    world.tick+=24;game.stepDepotEnemy(world,keeper);
    Object.assign(world.player,points.cabinetApproach,{direction:'up',equipped:'torch'});
    world.tools.torch=world.torchOn=true;
    draw(surface,ctx,'powered-room-night');
    assert(frameKeys.has('depotCabinet')&&frameKeys.has('depotYardkeeper'));
    for(let i=0;i<24&&!game.yardkeeperDefeated(world);i++){
     world.bowArrows=[{id:world.serial++,x:keeper.x,y:keeper.y,born:game.timeOf(world),angle:0,travelled:0}];
     game.stepBow(world);
    }
    assert(game.yardkeeperDefeated(world)&&game.examinePatchSite(world,'cabinet'),'Defeating the Yardkeeper releases the W-6');
    for(let i=0;i<120;i++){world.tick++;game.stepCombatEnemies(world)}
    draw(surface,ctx,'cleared-room-night');
    assert(frameKeys.has('depotEmptyCabinet')&&!frameKeys.has('depotCabinet'));
   }
  }finally{ctx.dispose();surface.dispose()}
 }
 if(!costOnly){
  const shaft=game.DEPOT_SHAFT_SCENE;
  Object.assign(sources,shaft.images,{[shaft.terrain.key]:shaft.terrain.url});
  const indoor=game.createWorld(game.emptyLayout());
  indoor.scene=shaft;indoor.editorPreview=true;indoor.survivorRole='survivor';
  for(const [width,height,dpr] of [[590,1064,1],[1280,590,2]]){
   const surface=skia.Surface.Make(width,height),ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);ctx.pixelRatio=dpr;
   const drawImage=ctx.drawImage.bind(ctx);
   ctx.drawImage=(image,...args)=>{const key=sourceKeys.get(image);if(key)frameKeys.add(key);return drawImage(image,...args)};
   try{
    for(const [location,feet] of Object.entries({stairs:shaft.spawns.outside,pipes:{x:2130,y:1246},ladder:shaft.spawns.inside})){
     Object.assign(indoor.player,feet,{direction:'up-right'});indoor.tick=300;
     assert(!game.worldBlocked(indoor,feet.x,feet.y,19),'The tunnel capture uses the walkable passage');
     view.zoom=1;
     draw(surface,ctx,(width<height?'portrait':'landscape')+'-tunnel-'+location,indoor);
     if(location==='pipes'){
      const first=surface.makeImageSnapshot();indoor.tick+=39;
      draw(surface,ctx,(width<height?'portrait':'landscape')+'-tunnel-pipes-flow-b',indoor);const second=surface.makeImageSnapshot();
      try{
       assert.notDeepEqual(Buffer.from(first.encodeToBytes()),Buffer.from(second.encodeToBytes()),'Water and lamp animation changes the production tunnel frame');
      }finally{first.dispose();second.dispose()}
      indoor.tick+=39;draw(surface,ctx,(width<height?'portrait':'landscape')+'-tunnel-pipes-flow-c',indoor);
     }
    }
   }finally{ctx.dispose();surface.dispose()}
  }
 }
 if(!captureOnly)assert(enemyPeak>0&&weatherPasses>0,'Active patrols and heavy rain both participated in the stress render');
 const ms=timings.flatMap(s=>s.samplesMs).sort((a,b)=>a-b);
 const report={renderer:'Production world renderer / CanvasKit CPU raster surface',walkSteps,enemyPeak,weatherPasses,depotDraws:depotSprites,
  warmedFrames:ms.length,medianMs:ms[Math.floor(ms.length*.5)],p95Ms:ms[Math.floor(ms.length*.95)],timings,captures:saves};
 writeFileSync(join(output,costOnly?'cost-checks.json':captureOnly?'capture-checks.json':'phone-checks.json'),JSON.stringify(report,null,2)+'\n');
 if(captureOnly)console.log(`PASS curated depot: ${saves.length} portrait/landscape captures with reachable landmarks and animated tunnel frames.`);
 else console.log(`PASS phone depot: ${walkSteps} gameplay steps, ${ms.length} timed frames, ${saves.length} screenshots. Median ${report.medianMs} ms, p95 ${report.p95Ms} ms (software renderer).`);
}

// Render actual survivor-follow frames, with the same logical viewport at both
// device pixel ratios. Camera scale, ground and landmark draws come from Play.
export async function runDepotWalkingDetail({game,world,images,sources,sourceKeys,output,skia,adapter,font}){
 const view={zoom:1,playing:true,follow:true,fullZoom:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
 const stops=[
  {id:'hall-east-jamb',u:795,v:587,zoom:.82,focus:['hall']},
  {id:'hall-west-awning',u:595,v:571,zoom:.82,focus:['hall','hall-stores']},
  {id:'salvage-wagons',u:371,v:627,focus:['incoming-4','parts-library']},
 ];
 game.setWorldTimeOfDay(world,'day',true);
 game.setWorldWeather(world,game.CLEAR_WEATHER);
 const results=[];
 let previous;
 for(const stop of stops){
  const feet=game.yardPoint(stop.u,stop.v);
  view.zoom=stop.zoom??1;
  assert(!game.worldBlocked(world,feet.x,feet.y,19),stop.id+' has clear player footing');
  if(previous)assert(game.pathTo(previous,feet,world,Infinity,21).length,stop.id+' can be reached from the previous stop');
  previous=feet;
  Object.assign(world.player,feet,{moving:false,direction:'up',equipped:null});
  world.tick=240;
  Object.assign(sources,game.gameplayImageSources(world),game.nearbyPlacedArtwork(world));
  const cameras=[];
  for(const dpr of [1,2]){
   const width=590*dpr,height=1064*dpr;
   const surface=skia.Surface.Make(width,height);assert(surface);
   const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
   ctx.pixelRatio=dpr;
   const camera=game.editorCamera(width,height,world,view,dpr);
   cameras.push({...camera,scale:camera.scale/dpr});
   const drawn=new Map(),drawImage=ctx.drawImage.bind(ctx);
   const requested=new Map();
   const stream=game.createDepotArtStream(async batch=>{
    for(const [key,url] of Object.entries(batch))requested.set(key,url);
   },()=>{});
   ctx.requestDepotArtwork=(...args)=>stream.request(...args);
   ctx.drawImage=(image,...args)=>{
    const key=sourceKeys.get(image);
    if(key){
     const [x,y,w,h]=args.slice(-4);
     const sourceWidth=args.length===8?args[2]:image.width();
     const sourceHeight=args.length===8?args[3]:image.height();
     if(key.startsWith('depotWalk-')||key.startsWith('depotGroundTile-')){
      const [sx,sy]=args.length===8?args:[0,0];
      assert(sx>=0&&sy>=0&&sx+sourceWidth<=image.width()&&sy+sourceHeight<=image.height(),key+' samples inside its decoded bitmap');
     }
     drawn.set(key,{key,source:sources[key],sourceWidth,sourceHeight,
      visible:x+w>camera.x&&x<camera.x+width/camera.scale&&y+h>camera.y&&y<camera.y+height/camera.scale,
      texelsPerPixel:+Math.min(sourceWidth/(w*camera.scale),sourceHeight/(h*camera.scale)).toFixed(3)});
    }
    return drawImage(image,...args);
   };
   try{
    game.drawWorldEditor(ctx,{},images,world,view);
    surface.flush();
    await stream.prepareVisible();
    const keys=[...drawn.keys()];
    assert(keys.some(k=>k.startsWith('survivor')),'The survivor is drawn in the Play camera');
    const ground=[...drawn.values()].filter(a=>a.key.startsWith('depotGroundTile-'));
    assert(ground.length&&ground.every(a=>a.visible),'Walking uses the intersecting terrain tiles');
    assert(ground.every(a=>a.source.startsWith(game.railworksCurrentRoot)&&requested.get(a.key)===a.source),
     'The Play stream requests the same ground textures that Skia draws');
    const closeRequests=[...requested.keys()].filter(key=>key.startsWith('depotWalk-'));
    const offscreen=stop.id==='salvage-wagons'?'hall':'incoming-4';
    assert(!closeRequests.includes('depotWalk-'+offscreen),'Walking at '+stop.id+' leaves distant landmarks out of memory');
    const landmarks=stop.focus.map(id=>{
     const draw=drawn.get('depotWalk-'+id);
     assert(draw?.visible,stop.id+' must show the walking artwork for '+id);
     assert(draw.source===game.DEPOT_IMAGES['depotWalk-'+id]&&draw.source.endsWith('/'+id+'.webp')&&requested.get(draw.key)===draw.source,
      'The Play stream requests the actual drawn '+id+' walking texture');
     assert(draw.texelsPerPixel*dpr>=1,'At least one source pixel per logical phone pixel on '+id);
     return draw;
    });
    const name='portrait-'+stop.id+'-'+dpr+'x';
    const frame=surface.makeImageSnapshot();
    try{writeFileSync(join(output,name+'.png'),frame.encodeToBytes())}finally{frame.dispose()}
    results.push({name,width,height,dpr,zoom:view.zoom,surveyFeet:[stop.u,stop.v],ground,landmarks,closeRequests});
    console.log('Verified '+name+' at the normal survivor-follow camera');
   }finally{stream.dispose();ctx.dispose();surface.dispose()}
  }
  for(const key of ['x','y','scale'])assert(Math.abs(cameras[0][key]-cameras[1][key])<.001,
   stop.id+' has the same world framing on standard and high-density phones');
 }
 writeFileSync(join(output,'walking-detail.json'),JSON.stringify(results,null,2)+'\n');
}
