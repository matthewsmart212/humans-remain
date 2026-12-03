import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'yard-clearing-'));
try{
 const modules=['authored-world','depot-space','foliage-composition','imported-art','layout-views',
  'railworks-placement','scrap-salvage','studio-play','wildlife-population','world-layout','yard-shell-collision'];
 const file=path.join(temp,'model.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},outfile:file,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const m=createRequire(import.meta.url)(file);
 const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const bundled=snapshot.layout,layout=m.prepareAuthoredWorld(bundled);
 assert.equal(bundled.railworksVersion,5);
 assert.equal(m.placeRailworks(layout),layout,'The upgrade is idempotent');
 assert.equal(m.validateLayout(layout).errors.length,0);
 assert(!m.visiblePlacements(layout).some(p=>m.yardShellContains(p.x,p.y)),'No placements inside the yard');
 assert(m.visiblePlacements(layout).some(p=>p.id.startsWith('world-plant-v1-factory-ridge-')),'Ordinary woodland remains outside');
 const tree=layout.items.find(p=>p.assetId==='art_tree_pine');
 assert(tree);
 const inside={...tree,id:'old-world-yard-tree',...m.yardPoint(745,700)};
 const overhang={...tree,id:'old-world-overhang',...m.yardPoint(700,1015)};
 assert(!m.yardShellContains(overhang.x,overhang.y));
 const bounds=m.foliageEnvelope(overhang);
 assert(m.yardShellOverlapsRect(bounds.x,bounds.y,bounds.x+bounds.width,bounds.y+bounds.height));
 const legacyIds=['railworks-service-lamp-139-400','railworks-dispatch-platform',
  'reclamation-survey-plant-1072-998','reclamation-approach-plant-9000--610',
  'reclamation-breakers-toolbox','reclamation-dispatch-cache'];
 const oldBelongings=legacyIds.map(id=>({...tree,id}));
 const legacy={...layout,railworksVersion:4,items:[...layout.items,inside,overhang,...oldBelongings]};
 const migrated=m.placeRailworks(legacy);
 assert.deepEqual(migrated.items,layout.items,'Migrating v4 removes depot objects and overhang, preserves all other authored placements');
 assert.equal(legacy.items.length,layout.items.length+oldBelongings.length+2,'Source is not mutated');
 assert.equal(m.placeRailworks({...migrated,items:[...migrated.items,inside]}).items.at(-1),inside,'Later manual editing remains possible');
 const custom={...legacy,terrainImage:{...legacy.terrainImage,url:'/custom/terrain.png'}};
 assert.equal(m.placeRailworks(custom),custom);
 const auto=m.composeFoliageClusters(layout,{seed:42,count:4,bounds:{x:inside.x-200,y:inside.y-200,width:400,height:400}});
 assert.equal(auto.added,0,'Automatic foliage composition keeps the courtyard open');
 const world=m.createCampPlaySession(legacy,undefined,'survival');
 assert(!m.visiblePlacements(world.layout).some(p=>m.yardShellContains(p.x,p.y)),'Raw legacy play snapshots migrate');
 for(const seed of [7,19,123456]){
  world.loot=[];
  assert.equal(m.seedScrapSalvage(world,seed),64);
  assert(!world.loot.some(p=>m.yardShellContains(p.x,p.y,80)),'Scatter never puts scrap against or inside a wall');
 }
 assert(!world.ecology.slots.some(s=>m.yardShellContains(s.home.x,s.home.y)),'Resident wildlife homes are outside the yard');
 const moved=world.ecology.slots.filter(s=>s.group==='east-copse');
 assert.equal(moved.length,4);
 const expected=moved.map(s=>({...s.home}));
 for(const slot of moved)slot.home.y-=1320;
 m.migrateRailworksGrazing(world);
 assert.deepEqual(moved.map(s=>s.home),expected);
 console.log('Yard clearing verified for bundled layouts, migrated saves, neighboring canopies, procedural foliage, scrap, and wildlife.');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
