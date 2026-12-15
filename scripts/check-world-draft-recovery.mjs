// Only the packaged fixture and isolated browser storage, no API requests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';

const contents=['world-draft-recovery','world-layout','imported-art','authored-world']
 .map(id=>"export * from './src/"+id+"';").join('');
const result=await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false,logLevel:'error'});
const m=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const packaged=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
m.installImportedArt(packaged.records);
const applied={...packaged.layout,name:'Published camp',updatedAt:'2026-01-01T00:00:00.000Z'};
const draft={...applied,name:'Private cloud draft',updatedAt:'2026-02-01T00:00:00.000Z'};
const local={...applied,name:'Unsynced device edits',updatedAt:'2026-03-01T00:00:00.000Z'};
const publicWorld={canEdit:false,applied,draft:null};
const ownerWorld={canEdit:true,applied,draft};
const raw=JSON.stringify(local);
const values=new Map([[m.LAYOUT_KEY,raw]]);
let writes=0;
const storage={
 getItem:key=>values.get(key)??null,
 setItem(key,text){if(this.full)throw Error('quota');writes++;values.set(key,text)},
 removeItem(key){writes++;values.delete(key)}
};
const load=(world,external=true)=>m.resolveStartingLayout(m.readEditorDraft(storage),world,external);
assert.equal(load(publicWorld).name,applied.name);
assert.equal(load(ownerWorld).name,local.name);
assert.equal(load(ownerWorld,false).name,local.name);
assert.equal(load(undefined).name,local.name);
assert.equal(load({...ownerWorld,draft:{...draft,updatedAt:'2026-04-01T00:00:00.000Z'}}).name,draft.name);
assert.throws(()=>load({...publicWorld,applied:{...applied,items:[{}]}}),/could not be loaded/);

for(const before of [raw,'{damaged',null]){
 if(before===null)values.delete(m.LAYOUT_KEY);else values.set(m.LAYOUT_KEY,before);
 const cache=new m.EditorDraftCache(storage);
 cache.flush(applied); // before initial fetch finishes
 const world=m.prepareAuthoredWorld(load(publicWorld));
 cache.hydrate(world);
 cache.flush(world); // timer
 cache.flush(world); // unload / cleanup
 assert.equal(storage.getItem(m.LAYOUT_KEY),before,'Title Play must preserve exact editor storage');
}
assert.equal(writes,0);

values.set(m.LAYOUT_KEY,raw);
const editor=new m.EditorDraftCache(storage);
const preview=m.prepareAuthoredWorld(load(ownerWorld));
editor.hydrate(preview);editor.flush(preview);
assert.equal(writes,0,'Owner preview cannot save a migration as an edit');
const edited={...preview,name:'Moved the campfire'};
storage.full=true;
assert.throws(()=>editor.flush(edited),/quota/);
assert.equal(storage.getItem(m.LAYOUT_KEY),raw);
storage.full=false;
editor.flush(edited); // unload retries a pending edit
assert.equal(m.readEditorDraft(storage).layout.name,edited.name);
const otherTab=JSON.stringify({...edited,name:'Newer edits in another tab'});
values.set(m.LAYOUT_KEY,otherTab);
editor.flush(edited);
assert.equal(storage.getItem(m.LAYOUT_KEY),otherTab,'A clean unload does not overwrite later work');
editor.save(edited);
assert.equal(m.readEditorDraft(storage).layout.name,edited.name,'Explicit Save still writes');
editor.flush(m.emptyLayout());
assert.equal(JSON.parse(storage.getItem(m.DRAFT_BACKUP_KEY)).name,edited.name);
assert(!m.readEditorDraft(storage).unconfirmedEmpty);

const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
try{
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('Access denied','SecurityError')}});
 const unavailable=m.readEditorDraft();
 assert.deepEqual(unavailable,{layout:null,raw:null,unconfirmedEmpty:false});
 assert.equal(m.resolveStartingLayout(unavailable,publicWorld,true).name,applied.name);
}finally{
 if(prior)Object.defineProperty(globalThis,'localStorage',prior);
 else delete globalThis.localStorage;
}
console.log('PASS title hydration, owner preview, private drafts, offline recovery, explicit edits, quota and denied storage');
