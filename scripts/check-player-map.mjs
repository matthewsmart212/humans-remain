import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const require=createRequire(import.meta.url),temp=fs.mkdtempSync(path.join(os.tmpdir(),'player-map-check-'));
const near=(actual,expected,message)=>assert(Math.abs(actual-expected)<1e-7,`${message}: ${actual} != ${expected}`);
try{
 await build({stdin:{contents:"export * from './src/player-map';export * from './src/player-map-labels';export * from './src/player-map-art';export * from './src/player-map-camp-wall';export * from './src/world-layout';export * from './src/factory-map';export * from './src/survival-engine';export * from './src/world-scenes';export * from './src/imported-art';export * from './src/authored-world';export * from './src/world-assets';export {yardPoint} from './src/depot-space';export {YARD_GROUND_BOUNDS,WORLD_GROUND_BOUNDS} from './src/world-ground';export {OUTDOOR_FOOTPRINT,OUTDOOR_TILES,outdoorTerrainReadyAt,terrainPaintRegion} from './src/outdoor-terrain';export * from './src/wind-pass-ground';export {placeWaypoint} from './src/waypoint';export {robotYardRails} from './src/robot-yard-track';export {YARD_SHELL_WALL_RUNS} from './src/yard-shell-collision';export {nativeMapLabel} from './native/map-presentation';export {editorCamera} from './src/placed-world-renderer';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'model.cjs'),logLevel:'error'});
 const m=require(path.join(temp,'model.cjs')),saved=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(saved.records);const layout=m.prepareAuthoredWorld(saved.layout),world=m.createWorld(layout),scene=m.playerMapScene(world);
 const scale=2400*Math.SQRT2/3600;
 const original={x:-7200,y:-6200,width:20000,height:20000};
 const source=m.WORLD_GROUND_BOUNDS,spur=m.YARD_GROUND_BOUNDS;
 const full=m.playerMapView(scene.bounds,2048,2048),base=scene.images.find(im=>im.id==='world-terrain');
 near(scene.bounds.left,(source.x-600)*scale,'Outdoor west');
 near(scene.bounds.top,(source.y-600)*scale,'Outdoor north');
 near(scene.bounds.width,source.width*scale,'Full outdoor width');near(scene.bounds.height,source.height*scale,'Full outdoor height');
 near(base.x,(original.x-600)*scale,'Registered paper west');near(base.y,(original.y-600)*scale,'Registered paper north');
 near(base.width,original.width*scale,'Registered paper width');near(base.height,original.height*scale,'Registered paper height');
 assert.equal(scene.images.length,5);
 for(const paper of scene.images.slice(1,4)){
  assert.equal(paper.url,base.url,'Extension reuses the engraved atlas texture');
  near(paper.x,base.x+(paper.flipX?base.width:0),'Paper joins along the eastern edge');
  near(paper.y,base.y-(paper.flipY?base.height:0),'Paper joins along the northern edge');
 }
 const ridge=scene.images[4],pixelsOnPaper=JSON.parse(fs.readFileSync('public/maps/world-illustrated.json','utf8')).pixels;
 assert.equal(ridge.url,base.url,'Ridge reuses the resident atlas texture');
 near(ridge.y,scene.bounds.top,'Paper reaches the ridge summit');
 near(ridge.crop[0]/pixelsOnPaper.width,(ridge.x-base.x)/base.width,'Ridge paper matches shoulder x');
 near(ridge.crop[2]/pixelsOnPaper.width,ridge.width/base.width,'Ridge paper matches shoulder width');
 near((ridge.crop[1]+ridge.crop[3])/pixelsOnPaper.height,(base.y-ridge.y-ridge.height)/base.height,'Ridge joins the reflected shoulder along one row');
 assert(ridge.crop[1]>=0&&ridge.crop[1]+ridge.crop[3]<pixelsOnPaper.height*.13,'Never copy the western river crossing into the pass');
 assert.equal(scene.footprint.length,1);assert.equal(scene.footprint[0].length,14,'Map traces only the joined playable areas');
 const samples=[[-7200,-6200],[0,0],[600,600],[2422.3919283440346,2268.9620145056724],[12800,13800],[spur.x,spur.y],[spur.x+spur.width,spur.y]];
 const pixels=(2048-64)/Math.max(source.width,source.height);
 for(const [x,y] of samples){
  const p=m.projectMapPoint({x:(x-600)*scale,y:(y-600)*scale},full);
  near(p.x,1024+(x-source.x-source.width/2)*pixels,'Source/world/map X registration with fit inset');
  near(p.y,1024+(y-source.y-source.height/2)*pixels,'Source/world/map Y registration with fit inset');
 }
 const ring=scene.footprint[0];
 for(let ix=0;ix<41;ix++)for(let iy=0;iy<41;iy++){
  const x=scene.bounds.left+scene.bounds.width*(ix+.5)/41,y=scene.bounds.top+scene.bounds.height*(iy+.5)/41;
  let inside=false;
  for(let k=0;k<ring.length;k++){
   const a=ring[k],b=ring[(k+1)%ring.length];
   if((a.y>y)!==(b.y>y)&&x<a.x)inside=!inside;
  }
  assert.equal(inside,m.OUTDOOR_FOOTPRINT.contains(x,y),'Atlas footprint matches the Yard, Wind Pass and the narrower northern ridge');
 }

 for(const [x,y] of [[-2750,-7660],[-1335,-7000],[-2440,-6400],[-2160,-6790],[-2200,-9140],[-2950,-10540],[-2160,-11820],[-2770,-12720]]){
  assert(m.OUTDOOR_FOOTPRINT.contains(x,y,19)&&m.placeWaypoint({...world},{x,y}),'Waypoint at the new sites and approach');
 }
 for(const x of [-3900,-120])assert(!m.placeWaypoint({...world},{x,y:-7060}),'Waypoint cannot spill beyond either side of Wind Pass');
 for(const [x,y] of [[-3900,-10540],[-1250,-10540],[-2770,-13450]])assert(!m.placeWaypoint({...world},{x,y}),'Waypoint cannot spill beyond the ridge');
 const phases=new Set(m.OUTDOOR_TILES.map(t=>t.texturePhase.join(',')));
 assert.equal(phases.size,m.OUTDOOR_TILES.length,'Terrain seeds remain distinct');
 const tileAt=(row,col)=>m.OUTDOOR_TILES.find(t=>t.key==='world-ground:v1:'+row+':'+col);
 for(const row of [-6,-5,-4,-3])assert.equal(tileAt(row,5),undefined,'Upper ridge narrows by one column');
 for(const col of [3,4,5])for(const row of col===5?[-2,-1]:[-6,-5,-4,-3,-2,-1]){
  const t=tileAt(row,col),south=tileAt(row+1,col);
  assert.equal(t.image,south.image,'Pass reuses resident earth');
  near(t.y+t.height,south.y+south.fadeTop,'Fades meet the next painted tile');
  assert.equal(t.fadeBottom,0);
  assert.equal(m.terrainPaintRegion(south,()=>false).fadeTop,0,'Southern tile stays usable while the next tile loads');
  const x=t.x+t.width/2,y=t.y+t.height/2;
  assert(!m.outdoorTerrainReadyAt(new Set(),x,y),'No walk onto missing terrain');
  assert(m.outdoorTerrainReadyAt(new Set([t.key]),x,y));
 }
 for(const track of [m.windPassTrail,m.foldTrail,m.returnTrail]){
  for(let i=1;i<track.length;i++){
   const [a,b]=track[i-1],[x,y]=track[i],steps=Math.ceil(Math.hypot(x-a,y-b)/6);
   for(let j=0;j<=steps;j++){
    const u=a+(x-a)*j/steps,v=b+(y-b)*j/steps;
    assert(!m.worldBlocked(world,u,v,19),'19-unit walking clearance along track at '+u+','+v);
   }
  }
 }
 // The pass used to stop at the pump. Following the old camera cap would
 // put the tank at the bottom of frame and lose the walker beyond it.
 const walker={...world,player:{...world.player}};
 for(const [width,height] of [[390,844],[844,390]])for(const zoom of [1,.7,.35])for(const [x,y] of [...m.windPassTrail,...m.returnTrail]){
  Object.assign(walker.player,{x,y});
  const camera=m.editorCamera(width,height,walker,{x,y,playing:true,zoom,follow:true,fullZoom:true},1,0,false);
  const vw=width/camera.scale,vh=height/camera.scale;
  assert(x>camera.x&&x<camera.x+vw&&y>camera.y&&y<camera.y+vh,'Walker stays inside the camera on both routes at '+x+','+y);
  if(zoom===1&&y< -7000)for(const u of [camera.x+1,camera.x+vw-1])for(const v of [camera.y+1,camera.y+vh-1]){
   assert(m.OUTDOOR_FOOTPRINT.contains(u,v),'Ordinary zoom follows the narrowing without exposing the void');
  }
 }
 const gate=m.yardPoint(716,1013);
 near(gate.x,(original.x+original.width-600)*scale,'Yard starts at the original eastern boundary');
 near(gate.y,(original.y-600)*scale,'South gate sits at the previous north edge');
 const taps={...world};
 for(const [width,height] of [[390,844],[844,390]])for(const zoom of [1,4,12])for(const target of [gate,m.yardPoint(768,620)]){
  const view=m.playerMapView(scene.bounds,width,height,zoom,target),tap=m.projectMapPoint(target,view);
  assert(m.placeWaypoint(taps,m.unprojectMapPoint(tap,view)),'Taps can set a waypoint at the gate and inside the yard');
  near(taps.waypoint.x,target.x,'Destination x');near(taps.waypoint.y,target.y,'Destination y');
 }
 const previous=taps.waypoint;
 assert(!m.placeWaypoint(taps,{x:scene.bounds.left+100,y:scene.bounds.top+100}),'No marker in the empty northwest corner');
 assert(!m.placeWaypoint(taps,{x:scene.bounds.right-100,y:scene.bounds.bottom-100}),'No marker in the empty southeast corner');
 assert.equal(taps.waypoint,previous,'Failed placement does not remove the existing waypoint');
 for(const [direction,degrees] of Object.entries({up:0,'up-right':45,right:90,'down-right':135,down:180,'down-left':225,left:270,'up-left':315})){
  assert.equal(m.playerMapHeading(direction),degrees);
  assert.equal(m.facing(Math.sin(degrees*Math.PI/180),-Math.cos(degrees*Math.PI/180)),direction,'Map heading follows the same direction as player movement');
 }
 for(const [width,height] of [[390,650],[844,320],[800,800]])for(const zoom of [1,2.5,12])for(const point of [{x:base.x,y:base.y},world.player,{x:base.x+base.width,y:base.y+base.height}]){
  const view=m.playerMapView(scene.bounds,width,height,zoom,point),screen=m.projectMapPoint(point,view),back=m.unprojectMapPoint(screen,view);
  near(back.x,point.x,'Projection round-trip x');near(back.y,point.y,'Projection round-trip y');
  assert(screen.x>=-1e-7&&screen.y>=-1e-7&&screen.x<=width+1e-7&&screen.y<=height+1e-7,'Focusing an edge position never loses its marker');
  near(view.width*view.scale,width,'Aspect-correct view width');near(view.height*view.scale,height,'Aspect-correct view height');
 }
 // The marker occupies screen pixels, so a world-unit collision margin (19)
 // alone is insufficient when the player stands at a far world boundary.
 for(const [width,height] of [[390,650],[844,320]])for(const zoom of [1,2.5,12])for(const edgeOffset of [0,19])for(const x of [scene.bounds.left+edgeOffset,scene.bounds.right-edgeOffset])for(const y of [scene.bounds.top+edgeOffset,scene.bounds.bottom-edgeOffset]){
  const point={x,y},view=m.playerMapView(scene.bounds,width,height,zoom,point),screen=m.projectMapPoint(point,view);
  assert(screen.x>=32-1e-7&&screen.x<=width-32+1e-7,'Find me retains the complete arrow at east/west edges');
  assert(screen.y>=32-1e-7&&screen.y<=height-32+1e-7,'Find me retains the complete arrow at north/south edges');
  const terrainOrigin=m.projectMapPoint({x:base.x,y:base.y},view);
  near(screen.x-terrainOrigin.x,(x-base.x)*view.scale,'Edge inset preserves art/player x alignment');
  near(screen.y-terrainOrigin.y,(y-base.y)*view.scale,'Edge inset preserves art/player y alignment');
 }
 const interior={...world,scene:m.BUNKER_SCENE,layout:m.emptyLayout(),player:{...world.player,x:936,y:649,direction:'down-left'}};
 const bunker=m.playerMapScene(interior);assert.equal(bunker.id,'bunker');assert.equal(bunker.images[0].url,m.BUNKER_SCENE.terrain.url);assert.equal(bunker.bounds.width,1254);assert.equal(bunker.bounds.left,0);
 const inside=m.projectMapPoint(interior.player,m.playerMapView(bunker.bounds,627,627));near(inside.x,32+936*(627-64)/1254,'Bunker player local x');near(inside.y,32+649*(627-64)/1254,'Bunker player local y');assert.notEqual(bunker.images[0].url,base.url);
 const interiorWell={...m.newPlacement('base_well_t1',360,482),role:'well',id:'interior-well'};
 const roomLayout={...interior.layout,items:[interiorWell]};
 const roomFeatures=m.playerMapFeatures(roomLayout,interior.scene);
 assert.deepEqual(roomFeatures.paths,[],'Bunker terrain has no outdoor depot geometry');
 assert.deepEqual(roomFeatures.landmarks.map(mark=>mark.id),[interiorWell.id],'A local landmark survives without an outdoor depot marker');
 const outdoorCopy=m.playerMapFeatures(roomLayout);
 assert(outdoorCopy.landmarks.some(mark=>mark.kind==='depot'),'Outdoor and indoor use of the same layout retain distinct atlas geometry');
 assert.equal(m.playerMapFeatures(roomLayout,interior.scene),roomFeatures,'Returning to a room reuses its original map geometry');
 const custom={id:'custom-map-test',url:'/api/asset-files/custom-map-test',name:'Test',mime:'image/png',width:4800,height:4800,bytes:1};
 for(const border of [0,600]){
  const customWorld={...world,layout:{...layout,terrainImage:custom,terrainBorder:border}},map=m.playerMapScene(customWorld),im=map.images[0];
  assert.equal(im.url,custom.url);near(map.bounds.width,m.MAP_WIDTH,'Custom image does not rescale world');
  const imageScale=m.MAP_WIDTH/(4800-border*2);near(im.x,-border*imageScale,'Custom border origin');near(im.width,4800*imageScale,'Custom image full extent');
  near(im.x+border/4800*im.width,0,'Custom inner playable origin remains world zero');
  near(im.x+(4800-border)/4800*im.width,m.MAP_WIDTH,'Custom inner playable far edge');
  const customFeatures=m.playerMapFeatures(customWorld.layout);
  assert(!customFeatures.paths.some(p=>p.id.startsWith('wind-'))&&!customFeatures.landmarks.some(p=>p.id.startsWith('wind-')),'No pass on custom maps');
  assert(!customFeatures.paths.some(p=>p.id.startsWith('depot-')),'A custom map has no yard pavement or walls');
  assert(!customFeatures.landmarks.some(p=>p.kind==='depot'),'A custom map has no depot marker');
 }
 const before=JSON.stringify(layout),features=m.playerMapFeatures(layout);assert.equal(m.playerMapFeatures(layout),features,'Static geometry cached by actual layout identity');
 const terrainBatches=['woodland','foliage','treeShadows','trees','treeInk','rocks','rockInk','puddles'];
 const wallBatches=['circular-camp-stone-base','circular-camp-spiked-timber','circular-camp-timber-shade'];
 const windBatches=[...Array.from({length:6},(_,i)=>'wind-wash-'+i),'wind-talus','wind-sun','wind-lee','wind-snow','wind-scree','wind-hatch','wind-crest','wind-ledge','wind-trail-edge','wind-trail'];
 const expectedBatches=[...windBatches,...terrainBatches,...wallBatches,...Array.from({length:9},(_,i)=>'depot-wash-'+(6200-i*400)),'depot-trail-edge','depot-trail','depot-paving','depot-paths','depot-steps','depot-rail','depot-buildings','depot-walls'];
 assert.deepEqual(features.paths.map(p=>p.id).sort(),expectedBatches.sort(),'One drawing batch for each installed atlas layer');
 for(const path of features.paths){
  assert(path.parts.length>0);
  assert.equal(path.path,path.parts.join(''),'Web draws the same paths the native tile renderer clips');
  assert.equal(path.bounds.length,path.parts.length*4,'Every subpath has its own clipping bounds');
 }

 const wind=features.landmarks.filter(p=>p.id.startsWith('wind-'));
 assert.deepEqual(wind.map(p=>p.label).sort(),['Lantern Fold','Wind Pass'],'Only the primary shelter and pump appear on the atlas');
 const relief=features.paths.filter(p=>p.id.startsWith('wind-'));
 assert.deepEqual(relief.map(p=>p.id),windBatches,'Both trails sit above the alpine relief');
 assert(relief.reduce((sum,p)=>sum+p.path.length,0)<32000,'Batched relief fits in 32k of SVG path data');
 const faces=relief.find(p=>p.id==='wind-sun'),ledge=relief.find(p=>p.id==='wind-ledge');
 assert(faces.parts.length>=2&&faces.bounds.every(Number.isFinite));
 assert(ledge.strokeWidth<relief.at(-1).strokeWidth&&ledge.parts.length>m.returnTrail.length,'Return track is broken and finer than the main route');
 for(let i=0;i<faces.bounds.length;i+=4){
  const [left,top,right,bottom]=faces.bounds.slice(i,i+4);
  assert(top>=scene.bounds.top&&bottom<base.y,'Peaks stay north of the original forest');
  for(const route of [m.windPassTrail,m.returnTrail])for(let j=1;j<route.length;j++){
   const [a,b]=route[j-1],dx=route[j][0]-a,dy=route[j][1]-b;
   const steps=Math.ceil(Math.hypot(dx,dy)/32);
   for(let k=0;k<=steps;k++){
    const x=a+dx*k/steps,y=b+dy*k/steps;
    assert(Math.hypot(Math.max(left-x,x-right,0),Math.max(top-y,y-bottom,0))>64,'The mountains leave both walks clear');
   }
  }
 }
 const engraved=features.paths.find(p=>p.id==='wind-trail');
 assert.equal(engraved.bounds[1],Math.min(...m.windPassTrail.map(([,y])=>y)),'Atlas trail reaches the end of the main walk');
 assert(engraved.bounds[1]< -12500,'Atlas trail reaches the upper pass');
 for(const pin of wind){
  const p=layout.items.find(p=>p.id===pin.id);
  near(pin.x,p.x,'Wind site X');near(pin.y,p.y,'Wind site Y');
  const edited={...layout,items:layout.items.map(item=>item===p?{...item,x:p.x+99}:item)};
  near(m.playerMapFeatures(edited).landmarks.find(mark=>mark.id===pin.id).x,pin.x+99,'Map follows editor moves');
 }
 const depot=features.landmarks.find(p=>p.id==='reclamation-depot');
 assert.deepEqual(depot,{id:'reclamation-depot',kind:'depot',label:'Reclamation Yard',...m.yardPoint(768,620)});
 assert.equal(features.landmarks.filter(p=>p.kind==='depot').length,1,'One destination pin marks the yard');
 assert(features.paths.find(p=>p.id==='depot-buildings').parts.length>=7,'Major yard buildings appear on the atlas');
 const east=features.landmarks.find(p=>p.id==='east-line-relay');
 const house=layout.items.find(p=>p.id==='east-line-relay');
 assert(east&&house&&east.label==='East Relay'&&east.x===house.x&&east.y<house.y,'The relay caption follows the house');
 const removed=m.playerMapFeatures({...layout,items:layout.items.filter(p=>p!==house)});
 assert(!removed.landmarks.some(p=>p.id===house.id));
 assert.equal(removed.paths.find(p=>p.id==='depot-buildings').parts.length+1,features.paths.find(p=>p.id==='depot-buildings').parts.length);
 const trail=features.paths.find(p=>p.id==='depot-trail');
 assert(trail.path.endsWith('L'+Number(gate.x.toFixed(2))+' '+Number(gate.y.toFixed(2))),'Approach meets the entrance');
 const railPath=features.paths.find(p=>p.id==='depot-rail');
 assert.deepEqual(railPath.parts,m.robotYardRails.map(line=>'M'+line.map(p=>[+p.x.toFixed(2),+p.y.toFixed(2)].join(' ')).join('L')),'Map tracks follow the yard railway');
 const wallPath=features.paths.find(p=>p.id==='depot-walls');
 assert.equal(wallPath.parts.length,m.YARD_SHELL_WALL_RUNS.length);
 for(const [index,points] of m.YARD_SHELL_WALL_RUNS.entries()){
  const coords=points.map(p=>[Number(p.x.toFixed(2)),Number(p.y.toFixed(2))]);
  assert.equal(wallPath.parts[index],'M'+coords.map(pair=>pair.join(' ')).join('L'),'Each wall remains open at its surveyed ends');
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  assert.deepEqual(wallPath.bounds.slice(index*4,index*4+4),[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],'Native atlas tiles use the same wall bounds');
 }
 const paving=features.paths.find(p=>p.id==='depot-paving');
 assert.equal(paving.parts.length,1,'The paved yard has one continuous ground tint');
 assert(paving.bounds[1]<depot.y&&paving.bounds[3]>depot.y,'Paving spans the courtyard');
 assert.match(fs.readFileSync('src/PlayerMap.tsx','utf8'),/\bdepot\s*:\s*BrickWall\b/,'Web marks the yard with its masonry symbol');
 assert.match(fs.readFileSync('native/PlayerMap.tsx','utf8'),/\bdepot\s*:\s*'M[^']+Z[^']*'/,'Native draws the masonry symbol for the yard');
 assert(features.landmarks.some(p=>p.kind==='camp'));assert(features.landmarks.some(p=>p.kind==='well'));assert(features.landmarks.some(p=>p.kind==='bunker'));
 const well=layout.items.find(p=>p.role==='well'),moved={...layout,items:layout.items.map(p=>p===well?{...p,x:p.x+147,y:p.y-92}:p)};
 const oldPin=features.landmarks.find(p=>p.id===well.id),newPin=m.playerMapFeatures(moved).landmarks.find(p=>p.id===well.id);near(newPin.x-oldPin.x,147,'Pin follows edited live well x');near(newPin.y-oldPin.y,-92,'Pin follows edited live well y');assert.equal(JSON.stringify(layout),before,'Map generation does not mutate the game');
 // Structures are atlas illustrations, independent of solid/collision shapes.
 assert(!features.paths.some(p=>['walls','buildings','objects','engraving'].includes(p.id)),'No collision hulls or rectangular structure fallback on the map');
 const art=features.illustrations,wellArt=art.find(p=>p.id===well.id),movedArt=m.playerMapFeatures(moved).illustrations.find(p=>p.id===well.id);
 assert(wellArt&&movedArt,'Well has its own round-basin illustration');
 near(movedArt.x-wellArt.x,147,'Illustration follows edited well x');near(movedArt.y-wellArt.y,-92,'Illustration follows edited well y');
 const withoutCollision={...layout,items:layout.items.map(p=>({...p,solid:false,collision:undefined}))};
 const wallTiles=art.filter(p=>p.kind==='palisade');
 const expectedRails=['smallholding-fence-gate',...Array.from({length:17},(_,i)=>'smallholding-yard-rail-'+(i+1)),'west-bank-dispatch-post-rail','logging-road-cable-works-barrier',...['west','west-end','rear','rear-end','fold','fold-end','fold-front','fold-gap','head','head-return','lee','lee-end','lee-side','lee-break'].map(id=>'wind-rail-'+id)];
 assert.deepEqual(wallTiles.map(tile=>tile.id).sort(),expectedRails.map(id=>id+':fence:0').sort(),'Outside fences retain their individual placements and leave camp roads open');
 const curvedWalls=layout.items.filter(p=>m.ASSET_BY_ID.get(p.assetId)?.perimeterCurve?.length>1);
 const stoneBase=features.paths.find(p=>p.id==='circular-camp-stone-base');
 assert(curvedWalls.length>0);
 assert.equal(stoneBase.parts.length,curvedWalls.length,'Every placed curved wall engraves its own footprint');
 const withoutOneWall={...layout,items:layout.items.filter(p=>p!==curvedWalls[0])};
 const shorter=m.playerMapFeatures(withoutOneWall).paths.find(p=>p.id===stoneBase.id);
 assert.deepEqual(shorter.parts,stoneBase.parts.slice(1),'Removing a wall opens that exact section of the atlas');
 // Older saved worlds assembled the camp from Base wall 2–8 rather than the curved kit.
 const legacyAssets=[...m.ASSET_BY_ID.values()].filter(a=>m.isCampMapWall(a.name));
 assert.equal(legacyAssets.length,7,'The old seven named base walls remain available');
 const legacyCamp={...m.emptyLayout(),items:legacyAssets.map((a,i)=>({...m.newPlacement(a.id,1000+i*100,1400),id:'legacy-wall-'+i}))};
 const legacyFeatures=m.playerMapFeatures(legacyCamp);
 assert.deepEqual(legacyFeatures.paths.filter(p=>p.id.startsWith('camp-palisade')),m.CAMP_MAP_WALL_PATHS,'Legacy camp reuses both circle drawing batches');
 assert(!legacyFeatures.illustrations.some(p=>p.kind==='palisade'),'Legacy base walls are not also drawn as individual tiles');
 assert.equal(m.CAMP_MAP_ROADS.length,6,'All six real camp exit routes are retained');
 const c=m.CAMP_MAP_WALL;
 for(const p of m.CAMP_MAP_STAKES){near(Math.hypot(p.x-c.x,p.y-c.y),c.radius,'Every stake follows the same circle');assert(m.campMapRoadClearance(p)>c.height+24,'Roads have clearance for full upright stakes');}
 const allowed=Array.from({length:c.posts},(_,i)=>{const a=i*Math.PI*2/c.posts;return m.campMapRoadClearance({x:c.x+Math.cos(a)*c.radius,y:c.y+Math.sin(a)*c.radius})>c.height+24});
 assert.equal(allowed.filter((v,i)=>!v&&allowed[(i+c.posts-1)%c.posts]).length,6,'Exactly six openings follow road crossings');
 assert(!m.playerMapFeatures(m.emptyLayout()).paths.some(p=>p.id.startsWith('camp-palisade')),'Empty/interior maps do not acquire camp walls');
 assert(!m.playerMapFeatures({...legacyCamp,terrainImage:custom}).paths.some(p=>p.id.startsWith('camp-palisade')),'The same legacy walls on custom terrain do not acquire the camp circle');
 assert.equal(m.playerMapFeatures(withoutCollision).illustrations.length,art.length,'Map art does not depend on collision bodies');
 for(const kind of ['headquarters','well','workshop','medical-tent','warehouse','bunker','camp'])assert(art.some(p=>p.kind===kind),'Dedicated illustration for '+kind);
 const hq=m.newPlacement('base_shelter_t1',1700,1450),room=m.ASSET_BY_ID.get(hq.assetId).interior;
 const chest={...m.newPlacement('art_hq_storage_chest',hq.x+room.x+room.width/2,hq.y+room.y+room.height/2),id:'legacy-hq-storage'};
 assert(m.insideBuilding(hq,chest.x,chest.y));
 const indoorChest={...m.emptyLayout(),items:[hq,chest]},storageMap=m.playerMapFeatures(indoorChest);
 assert(!storageMap.landmarks.some(p=>p.id===chest.id)&&!storageMap.illustrations.some(p=>p.id===chest.id),'Indoor storage does not put a symbol or label across the headquarters roof');
 const outdoorChest={...indoorChest,items:[hq,{...chest,x:chest.x-1600}]};
 assert(m.playerMapFeatures(outdoorChest).illustrations.some(p=>p.id===chest.id&&p.kind==='storage'),'An outdoor storage chest still gets its own illustration');
 const hearth=layout.items.find(p=>p.role==='hearth'),fireArt=art.find(p=>p.id===hearth.id);
 assert(fireArt&&fireArt.kind==='camp','Camp gets the approved fire illustration, not a tent icon');
 near(fireArt.x,hearth.x,'Campfire remains anchored to gameplay hearth x');near(fireArt.y,hearth.y,'Campfire remains anchored to gameplay hearth y');
 assert(features.landmarks.some(p=>p.label==='Workshop')&&features.landmarks.some(p=>p.label==='Treatment'),'Short map captions match the approved design');
 assert(fs.statSync('public'+m.PLAYER_MAP_PORTRAIT_URL).size<30000,'Portrait badge remains a small reusable texture');
 // Captions have a single anchor and constant screen-space type, never a collision-driven alternative.
 assert.equal(m.MAP_LABEL_FONT_SIZE,13);
 for(const [width,height] of [[390,844],[844,390],[320,568],[1024,768]])for(const zoom of [4,12,28]){
  const view=m.playerMapView(scene.bounds,width,height,zoom,world.player,40),pin=m.projectMapPoint(world.player,view),labels=m.playerMapLabels(features,view,width,height,zoom,pin,true);
  const shifted={...view,x:view.x+10,y:view.y+5},moved=m.playerMapLabels(features,shifted,width,height,zoom,{x:0,y:0},true);
  for(const label of labels){const a=label.box;if(!a)continue;
   assert(a.left>=8&&a.top>=8&&a.left+a.width<=width-8&&a.top+a.height<=height-8,'Captions are clipped, never slid against screen edges');
   assert.equal(a.height,15);assert.equal(a.width,label.mark.label.length*7+8,'Text size does not scale with the map');
   const b=moved.find(other=>other.mark.id===label.mark.id)?.box;if(b){near(b.left-a.left,-10*view.scale,'Caption follows its fixed world anchor horizontally');near(b.top-a.top,-5*view.scale,'Caption follows its fixed world anchor vertically')}
   const otherPlayer=m.playerMapLabels(features,view,width,height,zoom,{x:a.left,y:a.top},true).find(other=>other.mark.id===label.mark.id);assert.deepEqual(otherPlayer.box,a,'Portrait movement never relocates labels');
  }
 }
 const camp=features.landmarks.find(m=>m.kind==='camp');
 const overviewKinds=new Set(['camp','mine','vehicle','fishing','depot','windmill','tent']);
 const shelter=wind.find(mark=>mark.kind==='tent'),pump=wind.find(mark=>mark.kind==='windmill');
 for(const [width,height] of [[390,844],[844,390],[320,568]])for(const zoom of [1,2,2.5,4]){
  const view=m.playerMapView(scene.bounds,width,height,zoom,shelter);
  const labels=m.playerMapLabels(features,view,width,height,zoom,shelter,true);
  const tent=labels.find(label=>label.mark===shelter),mill=labels.find(label=>label.mark===pump);
  const native=m.nativeMapLabel(shelter,view,width,height,c.radius*2);
  assert.equal(native.opacity,tent?.opacity??0,'Wind shelter uses one visibility threshold on both clients');
  if(zoom>=2.5)assert(tent?.box,'Lantern Fold is legible at regional zoom');
  for(const site of [tent,mill])if(site?.box){
   assert(site.box.top+site.box.height<=site.anchor.y-33,'Site names clear the portrait and north arrow on approach');
   near(m.nativeMapLabel(site.mark,view,width,height,c.radius*2).top,site.box.top,'Native and Web use the same pass captions');
  }
  if(tent&&mill?.box)assert(mill.box.top>=tent.anchor.y+22-1e-7,'The windmill caption clears the shelter');
 }
 const campBuildings=features.landmarks.filter(mark=>!overviewKinds.has(mark.kind)&&Math.hypot(mark.x-c.x,mark.y-c.y)<c.radius);
 assert(campBuildings.length>=5,'The camp label fixture includes its buildings, well and bunker');
 for(const span of [120,260,280,300,600]){
  const scale=span/(m.CAMP_MAP_WALL.radius*2),width=1200,height=1000,view={x:camp.x-width/scale/2,y:camp.y-height/scale/2,width:width/scale,height:height/scale,scale};
  const labels=m.playerMapLabels(features,view,width,height,999,{x:0,y:0},true);
  if(span<=260)assert(labels.every(l=>overviewKinds.has(l.mark.kind)),'Only regional destinations and camp remain at wide zoom');
  else for(const mark of campBuildings){
   const label=labels.find(l=>l.mark.id===mark.id);
   assert(label,'Each visible camp building shares the detail threshold');
   assert.equal(label.opacity,span>=300?1:.5);
  }
  for(const kind of overviewKinds){
   const mark=features.landmarks.find(p=>p.kind===kind);
   assert(mark,'Published atlas has an overview landmark of kind '+kind);
   const focused={...view,x:mark.x-view.width/2,y:mark.y-view.height/2};
   const web=m.playerMapLabels(features,focused,width,height,1,mark,true).find(l=>l.mark.id===mark.id);
   assert(web?.box&&web.opacity===1,'Web keeps the centred '+kind+' label fully legible');
   const illustration=art.find(item=>item.id===mark.id);
   const native=m.nativeMapLabel({...mark,illustration},focused,width,height,c.radius*2);
   assert.equal(native.labelOpacity,1,'Native keeps the centred '+kind+' label fully legible');
   assert.deepEqual(native.anchor,web.anchor);
   near(native.left,web.box.left,'Native and web '+kind+' caption x');
   near(native.top,web.box.top,'Native and web '+kind+' caption y');
   assert.equal(native.width,web.box.width);
   if(kind==='depot')assert.equal(web.illustrated,false,'The factory glyph supplies the depot symbol at overview and detail zoom');
  }
  const fire=features.illustrations.find(a=>a.kind==='camp');assert(fire.width*scale*m.mapArtDisplayFactor(fire,scale)>=28-1e-7,'Camp overview symbol stays readable');
 }
 assert.equal(m.playerMapFeatures(layout),features,'Reading edited and custom maps never evicts or changes the original scene');
 assert.equal(JSON.stringify(layout),before,'Map construction, regional labels and view changes preserve the source world');
 const atlas=JSON.parse(fs.readFileSync('src/player-map-art.json','utf8'));
 for(const sprite of Object.values(atlas.sprites))assert(sprite.x>=0&&sprite.y>=0&&sprite.x+sprite.width<=atlas.width&&sprite.y+sprite.height<=atlas.height,'Every source rectangle lies within the shared texture');
 assert(fs.statSync('public/maps/camp-atlas-v2.webp').size<350000,'Camp illustrations stay under 350 KB');
 assert.equal(base.url,'/maps/world-illustrated.webp','Outdoor view uses the illustrated atlas');
 assert(fs.existsSync('public'+base.url),'Illustrated atlas is packaged with the app');
 const metadata=JSON.parse(fs.readFileSync('public/maps/world-illustrated.json','utf8'));for(const key of ['x','y','width','height'])near(base[key],metadata.worldBounds[key],'Illustrated image matches shared registration '+key);
 assert.equal(metadata.geography.riverSections,26);assert.equal(metadata.geography.sideFeatures,4);assert.equal(metadata.geography.bridges,4);assert(metadata.bytes>10000&&metadata.bytes<4e6,'Map remains one lightweight overview asset');
 console.log(JSON.stringify({result:'pass',checks:['Wind Pass footprint, approach, supply concealment, edited landmarks and waypoints','real negative world bounds','camp/source pixel registration','eight movement headings','portrait/landscape/zoom/pan projection round trips','32px boundary marker inset at fit/default/max zoom','edge art/player alignment','interior local map','custom terrain borders and depot exclusion','live moved landmark','immutable batched geometry','yard terrace paving, wall openings and landmark registration','baked geographic registration','dedicated movable camp art','placed curved walls, independent fences and six legacy road openings','approved illustrated campfire','small portrait texture','fixed captions and native/web regional overview parity','single bounded illustration atlas'],placements:layout.items.length,geometryPaths:features.paths.length,landmarks:features.landmarks.map(p=>p.label)}));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
