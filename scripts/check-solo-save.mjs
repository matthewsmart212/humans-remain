// A real run and two tabs sharing one synchronous, fault-injected Storage.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'web-solo-save-'));
try{
 const contents=['solo-run','run-save','scene-travel','studio-play','imported-art','survival-engine','field-kit','loot-chest'].map(id=>"export * from './src/"+id+"';").join('');
 await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'model.cjs'),logLevel:'error'});
 const m=createRequire(import.meta.url)(path.join(temp,'model.cjs'));
 const authored=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(authored.records);
 const trip=(mode='survival')=>new m.SceneTravel(m.createCampPlaySession(authored.layout,undefined,mode),{pin(){},prepare:async()=>{},ready:()=>true});
 const storage={
  value:null,full:false,
  getItem(key){assert.equal(key,m.RUN_SAVE_KEY);return this.value},
  setItem(key,text){assert.equal(key,m.RUN_SAVE_KEY);if(this.full)throw Error('quota');this.value=text}
 };
 const open=choice=>new m.BrowserRunSlot(storage,choice);
 assert.throws(()=>open('continue'));
 const one=open('fresh'),stale=open('fresh'),travel=trip();
 travel.current.bag.pallets=4;
 one.write(m.encodeRun(travel));
 const first={camp:0,round:1,phase:'day'};
 assert.deepEqual(m.runSummary(one.text),first);
 assert.deepEqual(m.runSummary(JSON.stringify({version:2,nativeStorage:'compact',run:JSON.parse(one.text)})),first);
 assert.equal(m.runSummary('not json'),undefined);
 const inside=JSON.parse(one.text);
 inside.currentId='bunker';inside.worlds.push(['bunker',{round:3,phase:'night',progression:{campLevel:2}}]);
 assert.deepEqual(m.runSummary(JSON.stringify(inside)),{camp:2,round:3,phase:'night'});
 inside.worlds[1][1].progression.campLevel=91;
 assert.equal(m.runSummary(JSON.stringify(inside)),undefined);
 assert.throws(()=>open('fresh'));
 assert.throws(()=>stale.write('late start'),/Another tab/);

 const two=open('continue'),resumed=trip();
 await resumed.restore(m.decodeRun(two.text));
 assert.equal(resumed.current.bag.pallets,4);
 const quiet=resumed.current,box=m.campLootChest(quiet);
 assert.equal(quiet.player.hurtUntil,travel.current.player.hurtUntil);
 assert(!m.encodeRun(resumed).includes('resumeProtectionUntil'));
 assert(!m.damagePlayer(quiet,3),'The first second is still protected');
 Object.assign(quiet.player,{x:box.x,y:box.y+60});
 const kit=new m.FieldKitController();
 assert.equal(kit.sample(quiet).action.key,'rare-chest:'+box.id,'A safe Continue can interact immediately');
 quiet.tick+=60;
 assert(m.damagePlayer(quiet,3),'Grace expires after one second');
 assert.notEqual(kit.sample(quiet).action.key,'rare-chest:'+box.id,'Actual damage still has priority');
 resumed.current.bag.pallets=7;
 storage.full=true;
 assert.throws(()=>two.write(m.encodeRun(resumed)),/quota/);
 assert.equal(storage.value,one.text);
 storage.full=false;
 two.write(m.encodeRun(resumed));
 assert.throws(()=>one.write(m.encodeRun(travel)),/Another tab/);
 assert.equal(m.decodeRun(storage.value).worlds[0][1].bag.pallets,7);
 resumed.phase='loading';
 assert.equal(m.encodeRun(resumed),null);
 assert.equal(m.encodeRun(trip('sandbox')),null);

 for(const damaged of ['','{broken','{"version":9}']){
  storage.value=damaged;
  assert.throws(()=>m.decodeRun(open('continue').text));
  assert.throws(()=>open('fresh'));
  const replacement=open('replace');
  assert.equal(storage.value,damaged,'Opening a replacement does not delete the previous run');
  replacement.write(m.encodeRun(travel));
  assert(m.decodeRun(storage.value));
 }
 console.log('PASS web solo saves, retry, stale tab, protected replacement, travel and sandbox');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
