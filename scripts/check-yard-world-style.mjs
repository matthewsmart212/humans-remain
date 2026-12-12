import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const exports=['railworks-survey','robot-yard-world-style','robot-yard-style-planting','depot-space','robot-yard-track','yard-approach','tree-shade',
 'authored-world','studio-play','survival-engine','outdoor-terrain','imported-art','world-layout','world-assets','foliage-display','railworks-placement'];
const b=await build({stdin:{contents:exports.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},
 bundle:true,write:false,format:'esm',platform:'node'});
const g=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const file=process.argv[2]??'native/assets/world-snapshot.json';
const raw=JSON.parse(readFileSync(file,'utf8'));
g.installImportedArt(raw.records);
const prepared=g.prepareAuthoredWorld(raw.layout);
assert.equal(prepared.yardWorldStyleVersion,1);
assert.equal(prepared.yardLocationVersion,1);
assert.equal(prepared.yardApproachVersion,3);
const priorBirch=prepared.items.find(p=>p.id==='yard-canopy-43');
const original={...priorBirch,...g.yardPoint(290,1133)};
const locked={...original,locked:true};
const withCanopy=items=>g.plantYardWorldStyle({...prepared,yardApproachVersion:2,items}).items;
assert.deepEqual(withCanopy([original]),[priorBirch],'Clear the west hatch on existing runs');
assert.deepEqual(withCanopy([locked]),[locked],'Respect editor locks');
const lid=g.CULVERT;
assert(prepared.items.filter(p=>p.id.startsWith('yard-canopy-')).every(p=>{
 const b=g.placementBounds(p);
 return lid.x<b.x-22*g.yardUnit||lid.x>b.x+b.width+22*g.yardUnit||lid.y<b.y||lid.y>b.y+b.height;
}),'No seeded tree hides the hatch');
const oldOak=prepared.items.find(p=>p.id==='yard-canopy-51');
const oldDeadwood=prepared.items.find(p=>p.id==='yard-approach-bend-6-720');
const olderApproach={...prepared,yardApproachVersion:1,items:[
 {...oldOak,...g.yardPoint(1426,1030)},{...oldDeadwood,...g.yardPoint(870,1144)},
]};
const replanted=g.plantYardWorldStyle(olderApproach);
assert.deepEqual(replanted.items,[oldOak,oldDeadwood],'A saved approach receives the same rail and guard clearance as new planting');
const afterEdit={...olderApproach,items:[{...oldOak,...g.yardPoint(1146,1148)}]};
assert.deepEqual(g.plantYardWorldStyle(afterEdit).items,afterEdit.items,'Leave a moved tree where its owner put it');
const woodland=prepared.items.filter(p=>p.id.startsWith('yard-approach-'));
assert(woodland.some(p=>p.assetId.startsWith('art_tree_deadwood')));
assert(woodland.some(p=>p.assetId.startsWith('art_foliage_world_')));
assert(woodland.every(p=>g.OUTDOOR_FOOTPRINT.contains(p.x,p.y,19)));
assert.equal(g.vergeGradeIndex.size,g.vergeGrades.length,'Every grade has its own Skia paint key');
for(const assetId of ['art_tree_yard_oak','art_tree_yard_birch','art_foliage_world_silver_sage']){
 const p={assetId},colours=new Set();
 for(let u=50;u<=1450;u+=50){
  const [x,y]=g.yardSource(u,115);
  const grade=g.yardVergeGrade(p,x,y,false);
  assert.equal(grade,g.yardVergeGrade({...p},x,y,false),'Reloading keeps the colour anchored to the same roots');
  if(g.yardAsh(x,y)===1)colours.add(grade.filter);
 }
 assert(colours.size>=3,'Even the deepest ash zone retains variation within a species');
 assert.equal(g.yardVergeGrade(p,2400,2400,false),undefined,'Moving a tree to camp removes the yard grade');
 if(assetId.startsWith('art_tree_')){
  const images=g.requiredImages([assetId]);
  assert.equal(images.treeCanopyShade,g.TREE_SHADE_IMAGE,'Yard trees independently request the shared canopy shadows');
 }
}
const thinned=g.validateLayout({...prepared,items:prepared.items.filter(p=>p!==woodland[0])}).layout;
assert(!g.prepareAuthoredWorld(thinned).items.some(p=>p.id===woodland[0].id),'Keep owner edits to the approach');
assert.deepEqual(g.validateLayout(prepared).errors,[]);

// Simulate a v5 owner save containing an edited tree, a deleted verge, an
// interior prop and a tree growing outside the old enclosure's curved edge.
const canopy=prepared.items.find(p=>p.id.startsWith('yard-canopy-'));
const owner={...canopy,id:'owner-crate',assetId:'railworks-spares',...g.previousTerracePoint(613,730),
 tierPositions:{base:g.previousTerracePoint(613,730),2:g.previousTerracePoint(620,722)}};
const oldTree={...canopy,...g.previousTerracePoint(124,45),scale:1.24};
const untouched={...oldTree,id:'woodland-tree'};
const legacy={...prepared,spawn:g.previousTerracePoint(718,797),items:[owner,oldTree,untouched]};
delete legacy.yardLocationVersion;
const migrated=g.placeRailworks(legacy);
const at=(p,expected)=>assert(Math.hypot(p.x-expected.x,p.y-expected.y)<1e-6);
at(migrated.spawn,g.yardPoint(718,797));
at(migrated.items[0],g.yardPoint(613,730));
at(migrated.items[0].tierPositions[2],g.yardPoint(620,722));
at(migrated.items[1],g.yardPoint(124,45));
assert.equal(migrated.items[1].scale,oldTree.scale);
assert.equal(migrated.items[2],untouched);
at(owner,g.previousTerracePoint(613,730));
assert.equal(g.placeRailworks(migrated),migrated);
assert.equal(g.validateLayout(migrated).layout?.yardLocationVersion,1);
assert(!g.plantYardWorldStyle(migrated).items.some(p=>p.id.startsWith('yard-world-verge-')));
const older=g.placeRailworks({...legacy,railworksVersion:4});
assert.equal(older.items[0],owner,'No relocation of unrelated pre-terrace woodland');
const recovered=migrated.items.filter(p=>p.id.startsWith('world-plant-v1-'));
assert(recovered.some(p=>p.assetId.startsWith('art_tree_pine'))&&
 recovered.some(p=>p.assetId.startsWith('art_tree_oak')),'Original forest groups return to the clearing');
assert(!recovered.some(p=>Math.abs(p.y+3500)<100&&p.solid),'Open east-west route through the clearing');
const removed=recovered[0],edited={...removed,x:removed.x+25};
const withEdit=g.placeRailworks({...legacy,items:[...legacy.items,edited]});
assert.deepEqual(withEdit.items.filter(p=>p.id===edited.id),[edited],'A retained woodland ID belongs to the owner');
const pruned={...migrated,items:migrated.items.filter(p=>p.id!==removed.id)};
assert.equal(g.placeRailworks(pruned),pruned,'Deleting a restored tree does not reseed the clearing');
const base={...prepared,items:prepared.items.filter(p=>!p.id.startsWith('yard-world-verge-'))};
const plants=prepared.items.filter(p=>p.id.startsWith('yard-world-verge-'));
assert(plants.length>5&&plants.length<=15,'Only a few quiet pockets get new plants');
const w=g.createCampPlaySession(base,base.spawn);
w.outdoorReady=new Set(g.OUTDOOR_TILES.map(p=>p.key));
const rail=g.yardRailSurvey.flat().map(([u,v])=>g.yardPoint(u,v));
assert(rail.some(q=>q.y>g.yardPoint(0,912).y&&g.worldBlocked(w,q.x,q.y,19)),'Closed grille blocks the railway');
w.gateMotions={'depot-rail':{amount:1,target:1}};
for(const q of rail){
 if(q.x>g.yardPoint(1200,0).x&&q.x<rail.at(-1).x-24)
  // Cross the platform once the train is outside, and the receiving end
  // while the shunter is parked at the crane.
  assert(!g.worldBlocked({...w,terraceSeconds:q.x<g.yardPoint(1400,0).x?35:0},q.x,q.y,19),
   'Players can follow the rails through the exit and woods after the train clears');
}
for(const p of prepared.items.filter(p=>/^yard-(canopy|approach)-/.test(p.id))){
 const b=g.placementBounds(p),pad=25*g.yardUnit;
 assert(!rail.some(q=>q.x>=b.x-pad&&q.x<=b.x+b.width+pad&&q.y>=b.y-pad&&q.y<=b.y+b.height+pad),
  p.id+' is clear of the sleepers, including its crown');
}
for(const p of plants){
 assert.equal(p.solid,false,'Visual planting must not add collision');
 assert.equal(p.locked,undefined,'Placement must be editable');
 assert(g.isFoliageAsset(g.ASSET_BY_ID.get(p.assetId)),'Using already registered world plants');
 assert(!g.worldBlocked(w,p.x,p.y,65),'Plant must not touch a wall or structure');
 assert(Math.min(...rail.map(q=>Math.hypot(q.x-p.x,q.y-p.y)))>35*g.yardUnit,'Foliage must stay off running rails and shoulders');
}
const persisted=g.validateLayout(JSON.parse(JSON.stringify(base)));
assert.equal(persisted.layout?.yardWorldStyleVersion,1,'World export keeps migration marker');
assert(!g.prepareAuthoredWorld(persisted.layout).items.some(p=>p.id.startsWith('yard-world-verge-')),'An editor deletion must not respawn');
const changed={...plants[0],x:plants[0].x+9};
const moved={...prepared,items:prepared.items.map(p=>p.id===changed.id?changed:p)};
assert.equal(g.prepareAuthoredWorld(moved).items.find(p=>p.id===changed.id)?.x,changed.x);
assert.equal(g.yardFixtureMaterialFilter('foundry-casting-molds'),undefined,'Preserve hot material art');
assert(g.yardFixtureMaterialFilter('overhead-gantry'),'Dusty safety steel treatment');
const texture={};
const draw=(u,v)=>{
 const center=g.yardPoint(u,v),meshes=[];
 const ctx={drawDepotMaterial(image,mesh){assert.equal(image,texture);meshes.push(mesh);}};
 g.drawYardWorldStyleGround(ctx,{worldGroundClear:texture},{x:center.x-425,y:center.y-425,width:850,height:850});
 return meshes;
};
const freight=draw(1140,685);
assert(freight.length>0&&freight.length<=8,'Localized, culled surface strokes');
assert(freight.every(m=>m.alpha.some(x=>x===0)&&m.alpha.some(x=>x>.3)&&m.alpha.every(x=>x<=1)),'Feathered soft edges, only reused terrain');
assert.equal(draw(-100,-100).length,0,'No terrain coverage outside the yard');
console.log(plants.length+' editable verge plants, rail/structure clearance, acquisition-free brushwork and saved deletion passed.');
