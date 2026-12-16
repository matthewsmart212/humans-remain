// Production movement, bounds, streaming and saved-camp preservation. No live writes.
import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createRequire} from 'node:module';import {build} from 'esbuild';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'world-ground-check-'));
try{
 await build({stdin:{contents:"export * from './src/world-assets';export * from './src/world-scenes';export {inSceneArea} from './src/scene-collision';export * from './src/east-approach';export * from './src/outdoor-terrain';export * from './src/terrain-colour-field';export * from './src/outdoor-streaming';export * from './src/world-bounds';export * from './src/world-layout';export * from './src/imported-art';export * from './src/studio-play';export * from './src/scene-travel';export * from './src/weather-model';export * from './src/world-master-plan';export {createWorld,worldBlocked,movePlayer,STEP} from './src/survival-engine';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'model.cjs')});
 const m=createRequire(import.meta.url)(path.join(temp,'model.cjs')),saved=JSON.parse(fs.readFileSync('docs/qa/camp-moss-no-gates-v1/layout-after.json')),art=JSON.parse(fs.readFileSync('docs/qa/camp-moss-no-gates-v1/source-artwork.json'));m.installImportedArt(art.records);
 const s=m.EAST_TERRAIN_SCALE,p=(x,y)=>({x:(x-600)*s,y:(y-600)*s}),ready=new Set(m.OUTDOOR_TILES.map(t=>t.key));let steps=0;
 assert.deepEqual(m.OUTDOOR_SOURCE_BOUNDS,m.WORLD_PLAN_BOUNDS);
 assert.equal(m.OUTDOOR_TILES.length,256+27+6+8);
 // Even at the outermost painted edges, no linear sample may reach one
 // of the empty atlas corners omitted by the colour-field startup pass.
 const bounds=m.OUTDOOR_SOURCE_BOUNDS,size=m.TERRAIN_COLOUR_FIELD_SIZE,pixels=m.terrainColourPixels();
 assert.equal(pixels.byteLength,4*1024*1024);
 for(const tile of m.OUTDOOR_SOURCE_TILES){
  const x=(tile.x-bounds.x)*size/bounds.width,y=(tile.y-bounds.y)*size/bounds.height;
  const right=Math.min(size,Math.ceil(x+tile.width*size/bounds.width)+1),bottom=Math.min(size,Math.ceil(y+tile.height*size/bounds.height)+1);
  for(let row=Math.max(0,Math.floor(y)-1);row<bottom;row++)for(let col=Math.max(0,Math.floor(x)-1);col<right;col++){
   if(pixels[(row*size+col)*4+3]<128)assert.fail('Missing terrain colour sample on '+tile.key);
  }
 }
 // A viewport touching an edge must paint the same tiles, in the same order.
 // Along the northern row the base painting cannot mask a missing tile.
 const sparse=new Set(m.OUTDOOR_TILES.filter((_,i)=>i%3===0).map(t=>t.key));
 for(const tile of m.OUTDOOR_TILES.filter(t=>t.y===m.OUTDOOR_TILES[0].y)){
  for(const offset of [-.001,0,.001]){
   const x=tile.x+tile.width+offset,y=tile.y+tile.height/2;
   const view={x,y,width:150,height:120},drawn=[];
   m.visitOutdoorTiles(view,t=>drawn.push(t.key));
   assert.deepEqual(drawn,m.OUTDOOR_TILES.filter(t=>m.terrainIntersects(t,view)).map(t=>t.key));
   for(const r of [0,19]){
    const expected=[x-r,x+r].every(px=>[y-r,y+r].every(py=>m.OUTDOOR_TILES.some(t=>
     sparse.has(t.key)&&px>=t.x&&px<=t.x+t.width&&py>=t.y&&py<=t.y+t.height)));
    assert.equal(m.outdoorTerrainReadyAt(sparse,x,y,r),expected);
   }
  }
 }
 const travelFor=world=>new m.SceneTravel(world,{ready:()=>true,prepare:async()=>{},pin:()=>{}});
 const walk=(world,travel,target)=>{
  for(let i=0;i<15000;i++){
   const dx=target.x-world.player.x,dy=target.y-world.player.y,length=Math.hypot(dx,dy);
   if(length<5)return;
   const {x,y}=world.player;
   m.movePlayer(world,{x:dx/length,y:dy/length});travel.tick(m.STEP);steps++;
   assert(Math.hypot(world.player.x-x,world.player.y-y)>0,'Blocked ground journey at '+JSON.stringify({x,y,target}));
   assert.equal(travel.current,world);assert.equal(travel.opacity,0,'Outdoor crossing must not change scene');
  }
  assert.fail('Ground journey did not reach '+JSON.stringify(target));
 };
 const clear=(world,from,to)=>{
  const distance=Math.hypot(to.x-from.x,to.y-from.y),samples=Math.ceil(distance/8);
  for(let i=0;i<=samples;i++){
   const t=i/samples;
   const x=from.x+(to.x-from.x)*t,y=from.y+(to.y-from.y)*t;
   // An open workshop threshold is a valid entrance, not an outdoor crossing.
   if(m.worldBlocked(world,x,y,22)||m.scenePortals(world).some(p=>m.inSceneArea(p.area,x,y)))return false;
  }
  return true;
 };
 const empty=m.emptyLayout(),world=m.createCampPlaySession(empty),travel=travelFor(world);world.outdoorReady=ready;
 const player=world.player,bag=world.bag;world.bag.rawMeat=2;world.stock.scrap=19;
 m.setWorldWeather(world,{rain:true,fog:false,lightning:false},true);const weather=world.weather;world.nightAmount=1;world.phase='night';
 // The river, town and railworks now occupy parts of the original bare-ground tour.
 // Walk a real, dry crossing at each shared tile seam. Start and end beyond the
 // overlap, so the player's feet leave one tile and enter the adjoining tile.
 // Keep the original 256-tile journey and travel across every new tile.
 // Zigzag across rows so we never cut through an unpainted map corner.
 const byKey=new Map(m.OUTDOOR_TILES.map(t=>[t.key,t]));
 const atTile=(row,col)=>byKey.get(`world-ground:v1:${row}:${col}`);
 const originalTour=Array.from({length:256},(_,i)=>{
  const row=Math.floor(i/16),col=i%16;
  return atTile(row,row%2?15-col:col);
 });
 const spur=[];
 for(let row=-3;row<3;row++){
  const left=row<0?13:16;
  for(let col=left;col<=18;col++)spur.push(atTile(row,row%2?col:18-col+left));
 }
 spur.push(atTile(2,15));
 const pass=[
  atTile(-6,3),atTile(-6,4),atTile(-5,4),atTile(-5,3),
  atTile(-4,3),atTile(-4,4),atTile(-3,4),atTile(-3,3),
  atTile(-2,3),atTile(-2,4),atTile(-2,5),atTile(-1,5),atTile(-1,4),atTile(-1,3),atTile(0,3),
 ];
 const seams=[originalTour,spur,pass].flatMap(run=>run.slice(1).map((b,i)=>[run[i],b]));
 for(const [a,b] of seams){
  const horizontal=a.y===b.y;
  assert(horizontal?a.x<b.x+b.width&&b.x<a.x+a.width:a.x===b.x&&b.y<a.y+a.height);
  const along=horizontal?'x':'y',across=horizontal?'y':'x',extent=horizontal?'width':'height',span=horizontal?'height':'width';
  const low=Math.max(a[along],b[along]),high=Math.min(a[along]+a[extent],b[along]+b[extent]);
  const start=Math.max(a[across],b[across]),end=Math.min(a[across]+a[span],b[across]+b[span]);
  let crossed=false;
  for(let j=0;j<31;j++){
   const fraction=.5+(j%2?1:-1)*Math.ceil(j/2)/32,side=start+(end-start)*fraction;
   const endpoints=[{[along]:low-25,[across]:side},{[along]:high+25,[across]:side}];
   if(a[along]>b[along])endpoints.reverse();
   const [from,to]=endpoints;
   if(!clear(world,from,to))continue;
   Object.assign(player,from);walk(world,travel,to);crossed=true;break;
  }
  assert(crossed,'No walkable tile seam from '+a.key+' to '+b.key);
 }
 assert.equal(new Set(seams.flat().map(tile=>tile.key)).size,m.OUTDOOR_TILES.length);
 assert.equal(world.player,player);assert.equal(world.bag,bag);assert.equal(world.weather,weather);assert.equal(world.bag.rawMeat,2);assert.equal(world.stock.scrap,19);assert.equal(world.nightAmount,1);travel.dispose();
 // The owner's saved camp remains unchanged and has a traversable return trip.
 const before=JSON.stringify(saved.draft),camp=m.createCampPlaySession(saved.draft),campTravel=travelFor(camp);camp.outdoorReady=ready;
 // Follow the authored southwest opening rather than asking the creature's
 // coarse path grid to route through thin camp fences.
 const exit=[[2250,2850],[1780,3160],[1797,3322],[1550,3460],[900,3830],[100,4530],[-500,5000]].map(at=>p(...at));
 for(const at of exit)walk(camp,campTravel,at);
 const original=m.originalCampBounds();
 assert(camp.player.x<original.left&&camp.player.y>original.bottom,'Saved camp route exits the original southwest bounds');
 for(const at of [...exit].reverse())walk(camp,campTravel,at);walk(camp,campTravel,saved.draft.spawn);assert.equal(JSON.stringify(saved.draft),before);campTravel.dispose();
 // All grid contacts and district footprints lie in the installed union.
 let coverageSamples=0;
 for(let y=-6100;y<=13700;y+=200)for(let x=-7100;x<=12700;x+=200){const q=p(x,y);assert(m.campContains(undefined,q.x,q.y,19));coverageSamples++}
 for(const d of m.WORLD_PLAN_DISTRICTS)for(const at of [d.centre,...d.outline]){const q=p(...at);assert(m.campContains(undefined,q.x,q.y,19))}
 for(const at of [[-7210,0],[12810,0],[2000,-6210],[0,-8685],[0,13810],[-3500,-11500],[-800,-11500],[-2300,-13650]]){const q=p(...at);assert(m.worldBlocked(world,q.x,q.y,19),'Outer edge must block')}
 const point=p(-6500,-5500),tile=m.OUTDOOR_TILES.find(t=>point.x>t.x&&point.x<t.x+t.width&&point.y>t.y&&point.y<t.y+t.height);
 world.outdoorReady=new Set();assert(m.worldBlocked(world,point.x,point.y,19));world.outdoorReady.add(tile.key);assert(!m.worldBlocked(world,point.x,point.y,19));
 for(const t of m.OUTDOOR_TILES){if(t.westKey)assert.equal(m.terrainPaintRegion(t,()=>false).fadeLeft,0);if(t.northBlendKey)assert.equal(m.terrainPaintRegion(t,()=>false).fadeTop,0)}
 const custom={...saved.draft,terrainImage:{...saved.draft.terrainImage,id:'custom',url:'/api/asset-files/custom'}};assert(m.worldBlocked(m.createWorld(custom),point.x,point.y,19));
 let fail=true;const releases=[],stream=new m.OutdoorTerrainStream(async()=>{if(fail)throw Error('offline')},keys=>releases.push(...keys)),view=q=>({x:q.x-400,y:q.y-200,width:800,height:400});
 stream.update(view(point),point);await stream.settled();assert(stream.error);fail=false;stream.retry();await stream.settled();assert(!stream.error);assert(stream.ready.has(tile.key));
 const far=p(12000,13000);stream.update(view(far),far);await stream.settled();assert(!stream.ready.has(tile.key));assert(releases.includes(tile.key));stream.dispose();
 const result={result:'pass',terrainSquares:m.OUTDOOR_TILES.length,districtAreas:m.WORLD_PLAN_DISTRICTS.length,sourceBounds:m.OUTDOOR_SOURCE_BOUNDS,walkingSteps:steps,walkedAdjacentTileSeams:seams.length,coverageSamples,campPlacements:saved.draft.items.length,checks:['colour masks cover every tile including linear sampling gutters','physical crossings through every original and new tile including the junction','same world, player, inventory, weather and night state; no scene fades','saved-camp exit and return without changing draft','all seven district centres and outlines covered','missing downloads and world edges block safely','retry, prefetch and distant image release','custom terrain bounds preserved'],limitations:'Saved camp fixture tested, not a new live database read; no physical iPhone test.'};fs.mkdirSync('docs/qa/world-ground-v1',{recursive:true});fs.writeFileSync('docs/qa/world-ground-v1/game-checks.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
