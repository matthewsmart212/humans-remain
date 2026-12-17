import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rescue-harness-'));
try{
 const modules=['studio-play','survival-engine','scene-travel','world-scenes','run-save','imported-art',
  'expedition-inventory','field-kit','backpack','chest-inventory','loot-chest','station-menu-model',
  'run-progression','station-access','camp-smithy','forge-recipes'];
 const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n');
 const outfile=path.join(temp,'game.cjs');
 await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile});
 const m=createRequire(import.meta.url)(outfile);
 const authored=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json'));
 m.installImportedArt(authored.records);
 const fresh=()=>m.createCampPlaySession(authored.layout,undefined,'survival');
 const trip=w=>new m.SceneTravel(w,{pin(){},prepare:async()=>{},ready:()=>true});
 const hud=new m.FieldKitController();
 const original=fresh();
 const plain=hud.sample(original);
 assert(!m.backpackItems(plain).some(item=>item.id==='rescueHarness'));
 assert(!m.sameFieldKit(plain,{...plain,rescueHarness:true}));
 assert.equal(m.addInventory(original,'stone',40),32);
 assert.equal(m.packLoad(original).capacity,24);
 assert.equal(m.packLoad(original).burden,1);
 assert.equal(m.addInventory(original,'fuel',1),0);
 m.setStoredCount(original,'pallets',6);
 const recipe=m.FORGE_RECIPES.find(r=>r.id==='woodenAxe');
 assert.equal(m.smithySupplyStatus(original,recipe),'Backpack full');
 original.lootChests={[m.LOOT_CHEST_ID]:{openedAt:0,contents:{repairHammer:1},rewardVersion:2}};
 assert.equal(m.canCarryLootChestReward(original,'repairHammer'),0);

 // The first Wind Pass release allowed the optional stories to be skipped.
 // Its fitted save has no separate equipment object or pack-size field.
 original.progression.windPass={pump:true,tank:true,harness:true};
 const travel=trip(fresh());
 await travel.restore(m.decodeRun(m.encodeRun(trip(original))));
 const w=travel.current;
 assert.deepEqual(m.packLoad(w),{weight:24,capacity:32,burden:0,speed:1,stamina:1,label:'Comfortable'});
 assert.equal(m.canCarryLootChestReward(w,'repairHammer'),1);
 assert.equal(m.smithySupplyStatus(w,recipe),'Ready to craft');
 const item=m.backpackItems(hud.sample(w)).find(i=>i.id==='rescueHarness');
 assert(item&&!item.droppable&&!item.useLabel);
 assert(!m.dropBackpackItem(w,item.id,'all').ok);
 assert(!m.useBackpackItem(w,item.id));
 assert(!m.chestItems(w,'pack').some(i=>i.id===item.id));
 assert(m.addInventoryBatch(w,[{kind:'stone',count:4},{kind:'scrap',count:5}]));
 assert.equal(m.packLoad(w).burden,.5);
 assert.deepEqual(m.menuPackReadout(28,'Heavy',true,m.packCapacity(w)),{amount:'28.0 / 32 kg',status:'Heavy pack'});
 assert(!m.addInventoryBatch(w,[{kind:'pallets',count:3},{kind:'stone',count:1}]));
 assert.equal(m.packWeight(w),28);

 // Enter a registered interior while already above the old limit.
 const portal=m.scenePortals(w).find(p=>p.destination.sceneId==='iron-mine');
 assert(portal);
 for(const [i,key] of ['x','y'].entries())w.player[key]=portal.area.reduce((sum,point)=>sum+point[i],0)/portal.area.length;
 for(let i=0;i<90;i++)travel.tick(m.STEP);
 const mine=travel.current;
 assert.equal(m.sceneId(mine),'iron-mine');
 assert.equal(m.packLoad(mine).capacity,32);
 assert.equal(m.addInventory(mine,'scrap',25),20);
 assert.equal(m.packLoad(mine).burden,1);
 assert.equal(m.addInventory(mine,'scrap',1),0);
 const resumed=trip(fresh());
 await resumed.restore(m.decodeRun(m.encodeRun(travel)));
 assert.equal(m.sceneId(resumed.current),'iron-mine');
 const home=resumed.returnToCamp();
 assert.equal(m.sceneId(home),'camp');
 assert.equal(m.packWeight(home),32);
 assert.equal(m.packCapacity(home),32);
 assert.equal(m.itemCount(home,'scrap'),25);
 assert.equal(m.menuPackReadout(32,'Heavy',false,m.packCapacity(home)).status,'Pack full');
 assert.equal(m.smithySupplyStatus(home,recipe),'Backpack full');

 // Use the normal headquarters chest to trade carried supplies for equipment.
 Object.assign(home.player,m.headquartersDock(m.headquartersBench(home)));
 const shown=hud.sample(home).action;
 assert.equal(shown.key,'headquarters');
 assert(hud.press(home,shown));hud.release();
 assert(m.restoreCampBuilding(home,'headquarters'));
 assert(m.openHeadquartersStorage(home));
 assert.equal(m.moveChestItem(home,item.id,'pack','all'),0);
 assert.equal(m.moveChestItem(home,item.id,'chest','all'),0);
 assert.equal(m.moveChestItem(home,'scrap','pack',20),20);
 home.gear.chest.axe=1;
 home.gear.chest.arrows=99;
 assert.equal(m.moveChestItem(home,'axe','chest',1),1);
 assert.equal(m.moveChestItem(home,'arrows','chest','all'),80);
 assert.equal(m.chestItemCount(home,'arrows','chest'),19);
 assert.equal(m.moveChestItem(home,'scrap','chest',1),0);
 assert.equal(m.packWeight(home),32);
 home.creativeMode=true;
 assert.equal(m.packLoad(home).burden,0);
 assert.equal(m.canCarryCount(home,'stone',99),99);
 assert.equal(m.packCapacity(fresh()),24,'Ownership is personal to this expedition');
 console.log('PASS Rescue harness capacity and load, old saves, gear, loot, crafting, storage, mine travel and indoor reload');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
