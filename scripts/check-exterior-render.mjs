// Render every playable outdoor tile through the normal Play camera.
// node scripts/check-exterior-render.mjs [output-dir] [snapshot.json | --published] [first-row last-row]
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const width=1100,height=520;
const view={zoom:1,playing:true,fullZoom:true,follow:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
const pad=index=>String(index).padStart(2,'0');

function cameraCentres(start,length,extent){
 const count=Math.max(1,Math.ceil((length-extent)/(extent*.86))+1);
 if(count===1)return [start+length/2];
 return Array.from({length:count},(_,i)=>start+extent/2+(length-extent)*i/(count-1));
}

function freePosition(game,world,target){
 if(!game.worldBlocked(world,target.x,target.y,19))return target;
 for(let distance=30;distance<3000;distance+=35){
  for(let i=0;i<40;i++){
   const angle=2*Math.PI*i/40;
   const point={x:target.x+Math.cos(angle)*distance,y:target.y+Math.sin(angle)*distance};
   if(!game.worldBlocked(world,point.x,point.y,19))return point;
  }
 }
 throw Error('No legal player position near '+JSON.stringify(target));
}

export async function captureExteriorRow({game,world,sources,sourceKeys,images,output,skia,adapter,font,row}){
 const ground=game.OUTDOOR_FOOTPRINT.bounds;
 const sourceBounds=game.OUTDOOR_SOURCE_BOUNDS;
 const scale=game.editorCamera(width,height,world,view,1).scale;
 const viewWidth=width/scale,viewHeight=height/scale;
 const xs=cameraCentres(ground.x,ground.width,viewWidth),ys=cameraCentres(ground.y,ground.height,viewHeight);
 assert(Number.isInteger(row)&&row>=1&&row<=ys.length,'Choose an exterior row in 1..'+ys.length);
 const folder=join(output,'frames');
 mkdirSync(folder,{recursive:true});
 const streams=game.createTerrainArtStreams(async assets=>{Object.assign(sources,assets)},keys=>{
  for(const key of keys)delete sources[key];
 });
 Object.assign(sources,game.EDITOR_IMAGE_SOURCES,game.editorTerrainDetail(world.layout.terrainImage),game.gameplayImageSources(world));
 game.setWorldTimeOfDay(world,'day',true);
 game.setWorldWeather(world,game.CLEAR_WEATHER);
 const summary={width,height,bounds:ground,sourceBounds,tileCount:game.OUTDOOR_TILES.length,
  districts:game.WORLD_PLAN_DISTRICTS.map(({id,name,centre,status})=>({id,name,centre,status})),
  cols:xs.length,rows:ys.length,placements:world.layout.items.length};
 writeFileSync(join(output,'inventory.json'),JSON.stringify(summary,null,2));
 const captures=[];
 try{
  for(const [col,x] of xs.entries()){
   const centre={x,y:ys[row-1]};
   const feet=freePosition(game,world,{x,y:centre.y+viewHeight*.03});
   Object.assign(world.player,feet,{direction:'up',moving:false,equipped:null});
   const playerCamera=game.editorCamera(width,height,world,view,1);
   const follow=Math.hypot(playerCamera.x+viewWidth/2-x,playerCamera.y+viewHeight/2-centre.y)<1;
   // If the player must stand off-centre to avoid an obstacle, maintain coverage of the grid.
   const camera=follow?view:{...view,follow:false,...centre};
   const {x:left,y:top}=game.editorCamera(width,height,world,camera,1);
   const bounds={x:left,y:top,width:viewWidth,height:viewHeight};
   streams.camp.update(bounds,scale);
   streams.rivers.update(bounds,scale);
   await streams.settled();
   const surface=skia.Surface.Make(width,height),ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
   const assets=new Set();
   const id='r'+pad(row)+'c'+pad(col+1);
   let screenshot;
   try{
    ctx.requestCampArtwork=()=>{};
    ctx.requestRiverArtwork=()=>{};
    ctx.riverTime=4;
    for(const method of ['drawImage','drawTerrainTile','drawRiverTerrainPatch','drawWaterfallSection','drawTexturedMesh']){
     if(!ctx[method])continue;
     const draw=ctx[method].bind(ctx);
     ctx[method]=(image,...args)=>{
      const key=sourceKeys.get(image);
      if(key)assets.add(key);
      return draw(image,...args);
     };
    }
    game.drawWorldEditor(ctx,{},images,world,camera);
    surface.flush();
    screenshot=surface.makeImageSnapshot();
    await sharp(Buffer.from(screenshot.encodeToBytes())).jpeg({quality:86}).toFile(join(folder,id+'.jpg'));
   }finally{
    screenshot?.dispose();
    ctx.dispose();
    surface.dispose();
   }
   const placements=world.layout.items.filter(item=>item.x>=left&&item.x<=left+viewWidth&&item.y>=top&&item.y<=top+viewHeight).length;
   const tiles=game.OUTDOOR_TILES.filter(tile=>game.terrainIntersects(tile,bounds)).map(tile=>tile.key);
   captures.push({id,bounds,feet,follow,placements,assets:[...assets].sort(),tiles});
  }
 }finally{streams.dispose()}
 writeFileSync(join(output,'row-'+pad(row)+'.json'),JSON.stringify(captures));
 console.log('Captured exterior row',row,'of',ys.length);
}

function verifyCoverage(output,inventory){
 const ground=inventory.bounds,epsilon=1e-5,tiles=new Set();
 let bottom=ground.y,captured=0,following=0;
 for(let row=1;row<=inventory.rows;row++){
  const frames=JSON.parse(readFileSync(join(output,'row-'+pad(row)+'.json'),'utf8'));
  assert.equal(frames.length,inventory.cols,'Missing exterior cameras in row '+row);
  let right=ground.x,rowBottom=Infinity;
  for(const [col,frame] of frames.entries()){
   const b=frame.bounds;
   assert.equal(frame.id,'r'+pad(row)+'c'+pad(col+1));
   assert(b.x<=right+epsilon&&b.y<=bottom+epsilon,'Gap before '+frame.id);
   right=b.x+b.width;
   rowBottom=Math.min(rowBottom,b.y+b.height);
   for(const key of frame.tiles)tiles.add(key);
   if(frame.follow)following++;
   captured++;
  }
  assert(right>=ground.x+ground.width-epsilon,'Row does not reach the eastern boundary');
  bottom=rowBottom;
 }
 assert(bottom>=ground.y+ground.height-epsilon,'Grid does not reach the southern boundary');
 assert.equal(tiles.size,inventory.tileCount,'Some terrain tiles were not captured');
 writeFileSync(join(output,'coverage.json'),JSON.stringify({...inventory,captured,ordinaryFollow:following,
  fixedCamera:captured-following,sourceTilesCaptured:tiles.size,geometricAreaPercent:100},null,2));
}

async function run(){
 const [, ,out='.qa/exterior-render',input='native/assets/world-snapshot.json',first='1',last]=process.argv;
 const output=resolve(out);
 mkdirSync(output,{recursive:true});
 const published=input==='--published';
 const publishedUrl='https://humans-remain.matthew-smart212.workers.dev/api/published-world';
 const snapshot=published?join(output,'world-snapshot.json'):resolve(input);
 if(published){
  const response=await fetch(publishedUrl,{headers:{Accept:'application/json'}});
  assert(response.ok,'Published world returned '+response.status);
  writeFileSync(snapshot,Buffer.from(await response.arrayBuffer()));
 }
 const bytes=readFileSync(snapshot);
 const saved=JSON.parse(bytes);
 assert(saved.layout&&Array.isArray(saved.records),'Expected a published or bundled world snapshot');
 const revision=spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'});
 const changed=spawnSync('git',['status','--porcelain','--','src','public','scripts']);
 const provenance={source:published?publishedUrl:input,baseCommit:revision.status===0?revision.stdout.trim():null,
  worktreeModified:changed.status===0?changed.stdout.length>0:null,snapshotSha256:createHash('sha256').update(bytes).digest('hex'),
  savedAt:saved.layout.updatedAt??null,renderer:'drawWorldEditor / SkiaContext',width,height,zoom:view.zoom,
  weather:'clear',timeOfDay:'day',sessionSeed:1079};
 writeFileSync(join(output,'source.json'),JSON.stringify(provenance,null,2));
 let row=Number(first),end=last===undefined?Infinity:Number(last);
 assert(Number.isInteger(row)&&row>=1&&(end===Infinity||Number.isInteger(end)&&end>=row),'Choose a valid inclusive row range');
 const capture=join(dirname(fileURLToPath(import.meta.url)),'check-depot-render.mjs');
 // Each row has its own native image cache and releases it before loading the next set of artwork.
 for(;row<=end;row++){
  const child=spawnSync(process.execPath,[capture,output,snapshot,'--exterior-row='+row],{stdio:'inherit'});
  if(child.error)throw child.error;
  assert.equal(child.status,0,'Exterior capture failed in row '+row);
  const inventory=JSON.parse(readFileSync(join(output,'inventory.json'),'utf8'));
  if(end===Infinity)end=inventory.rows;
  assert(end<=inventory.rows,'Last row exceeds '+inventory.rows);
  if(Number(first)===1&&row===inventory.rows)verifyCoverage(output,inventory);
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await run();
