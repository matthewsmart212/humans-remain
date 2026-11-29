import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Raster sizes match landscape phone screenshots. The game uses pixelRatio for
// weather and screen-space effects. The CPU CanvasKit timings are comparable
// on the same host, but don't estimate frame rates on Apple/Android GPUs.
export async function runDepotPhoneChecks({game,world,images,sources,sourceKeys,output,skia,adapter,font,costOnly=false}){
 const view={zoom:1,playing:true,follow:true,fullZoom:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
 const dimensions=costOnly?[[1280,590,2]]:[[844,390,1],[1280,590,2]];
 const timings=[],saves=[],frameKeys=new Set();
 const at=game.depotPoint,approach=game.DEPOT_PATHS.main;
 const door=game.DEPOT_POINTS.workshopDoor;
 const inside={x:door.x,y:door.y-game.depotLength(130)},outside={x:door.x,y:door.y+game.depotLength(80)};
 const waypoints=[...approach,inside,outside,inside];
 let depotSprites=0,weatherPasses=0,enemyPeak=0,walkSteps=0;
 const storm={rain:true,fog:true,heavyRain:true,lightning:false};
 function draw(surface,ctx,name){
  frameKeys.clear();
  Object.assign(sources,game.gameplayImageSources(world),game.nearbyPlacedArtwork(world));
  const start=performance.now();
  game.drawWorldEditor(ctx,{},images,world,view);
  surface.flush();
  const elapsed=performance.now()-start;
  if(name){
   const image=surface.makeImageSnapshot();
   try{writeFileSync(join(output,name+'.png'),image.encodeToBytes())}finally{image.dispose()}
   saves.push(name);
  }
  assert(frameKeys.has('depotSurface'),'The camera draws the depot surface');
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
    if(key){frameKeys.add(key);if(key.startsWith('depot'))depotSprites++}
    return original(image,...args);
   };
  }
  const weather=ctx.drawWeather.bind(ctx);
  ctx.drawWeather=(state,...args)=>{if(state.rain===1&&state.heavy===1)weatherPasses++;return weather(state,...args)};
  try{
   if(dpr===2&&!costOnly){
    view.zoom=1;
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
      if(name==='exit-walk')assert(frameKeys.has('depotWorkshop'),'The roof closes after walking out');
     }
    }
    assert(firstKeeper!==undefined,'The walked approach reaches the live repair bay');
   }
   // The camera cuts through six deliberately different workloads. First
   // draw warms the decoded images before recording samples on each visit.
   updateWeather(game.CLEAR_WEATHER);
   const shots=[
    {id:'gate-day',feet:at(8980,-1070),key:'depotPier'},
    {id:'scrap-annex',feet:at(8695,-2195),key:'depotCrusher'},
    {id:'chargers',feet:game.DEPOT_POINTS.chargingYard,key:'depotCharger'},
    {id:'rail-apron',feet:at(10910,-2368),key:'depotDock'},
    {id:'motor-pool',feet:game.DEPOT_POINTS.vehicleApron,key:'depotVan'},
    {id:'workshop-front',feet:at(9874,-2540),key:'depotWorkshop'},
    {id:'workshop-bay',feet:game.DEPOT_POINTS.cabinetApproach,key:'depotCabinet'},
    {id:'gate-night',feet:game.DEPOT_POINTS.mainGate,key:'depotPier',night:true},
    {id:'wet-yard-wide',feet:game.DEPOT_POINTS.chargingYard,key:'depotCharger',wet:true,zoom:.35},
   ];
   const selected=costOnly?shots.filter(shot=>['gate-day','rail-apron','wet-yard-wide'].includes(shot.id)):shots;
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
    draw(surface,ctx,dpr===2&&!costOnly?shot.id:undefined);
    assert(frameKeys.has(shot.key),shot.id+' draws its landmark at regular player camera height');
    const samples=[],startDraws=depotSprites;
    for(let n=0;n<5;n++){
     world.tick++;game.stepWeather(world,game.STEP);
     samples.push(draw(surface,ctx));
    }
    timings.push({view:shot.id,width,height,dpr,depotDrawsPerFrame:(depotSprites-startDraws)/samples.length,samplesMs:samples.map(n=>+n.toFixed(2))});
   }
   if(dpr===2&&!costOnly){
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
 assert(enemyPeak>0&&weatherPasses>0,'Active patrols and heavy rain both participated in the stress render');
 const ms=timings.flatMap(s=>s.samplesMs).sort((a,b)=>a-b);
 const report={renderer:'Production world renderer / CanvasKit CPU raster surface',walkSteps,enemyPeak,weatherPasses,depotDraws:depotSprites,
  warmedFrames:ms.length,medianMs:ms[Math.floor(ms.length*.5)],p95Ms:ms[Math.floor(ms.length*.95)],timings,captures:saves};
 writeFileSync(join(output,costOnly?'cost-checks.json':'phone-checks.json'),JSON.stringify(report,null,2)+'\n');
 console.log(`PASS phone depot: ${walkSteps} gameplay steps, ${ms.length} timed frames, ${saves.length} screenshots. Median ${report.medianMs} ms, p95 ${report.p95Ms} ms (software renderer).`);
}
