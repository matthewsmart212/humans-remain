import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const exports=['robot-yard-world-style','robot-yard-style-planting','depot-space','robot-yard-track',
 'authored-world','studio-play','survival-engine','outdoor-terrain','imported-art','world-layout','world-assets','foliage-display'];
const b=await build({stdin:{contents:exports.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},
 bundle:true,write:false,format:'esm',platform:'node'});
const g=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const file=process.argv[2]??'native/assets/world-snapshot.json';
const raw=JSON.parse(readFileSync(file,'utf8'));
g.installImportedArt(raw.records);
const prepared=g.prepareAuthoredWorld(raw.layout);
assert.equal(prepared.yardWorldStyleVersion,1);
const base={...prepared,items:prepared.items.filter(p=>!p.id.startsWith('yard-world-verge-'))};
const plants=prepared.items.filter(p=>p.id.startsWith('yard-world-verge-'));
assert(plants.length>5&&plants.length<=15,'Only a few quiet pockets get new plants');
const w=g.createCampPlaySession(base,base.spawn);
w.outdoorReady=new Set(g.OUTDOOR_TILES.map(p=>p.key));
const rail=g.yardRailSurvey.flat().map(([u,v])=>g.yardPoint(u,v));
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
