import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const scratch=mkdtempSync(join(tmpdir(),'environment-world-'));
const authoritative=new URL('../native/assets/world-snapshot.json',import.meta.url);
const originalBytes=readFileSync(authoritative),original=JSON.parse(originalBytes);
const world=join(scratch,'source.json'),patch=join(scratch,'edit.json'),out=join(scratch,'candidate.json');
const cli=new URL('./environment-world.mjs',import.meta.url);
const script=decodeURIComponent(cli.pathname);
const run=(cmd,args=[])=>JSON.parse(execFileSync(process.execPath,[script,cmd,'--world',world,...args],{encoding:'utf8'}));
const tryPatch=(candidate=out,source=world)=>spawnSync(process.execPath,[script,'patch','--world',source,'--patch',patch,'--out',candidate],{encoding:'utf8'});
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
function writePatch(edits,revision=original.revision){writeFileSync(patch,JSON.stringify({version:1,revision,edits}))}
function rejects(edits,expected,revision=original.revision){
 const path=join(scratch,'not-written.json');writePatch(edits,revision);
 const r=tryPatch(path);
 assert.equal(r.status,1,r.stdout+r.stderr);assert.match(r.stderr,expected);
 assert(!existsSync(path),'Invalid patch never leaves a candidate');
}

try{
 // Exercise the CLI against an actual shipped snapshot, adding future
 // fields in a disposable copy to guard against a lossy validation roundtrip.
 const s=structuredClone(original);
 const tiered=s.layout.items.find(p=>p.tierPositions&&p.collision&&!p.locked);
 const item=s.layout.items.find(p=>!p.tierPositions&&!p.locked&&p.solid&&p.role==='prop'&&p.scale<2.9);
 const locked=s.layout.items.find(p=>p.locked&&!p.tierPositions&&p.role==='prop');
 assert(tiered&&item&&locked,'Test needs unlocked solid, edited tier and locked placements');
 s.layout.futureLayoutFlag={keep:true};
 s.futureBundleMetadata=['do not reserialize through validator'];
 item.futurePlacementAttribute={order:17};
 if(s.records.length)s.records[0].futureArtMetadata='keep';
 const sourceBytes=JSON.stringify(s);
 writeFileSync(world,sourceBytes);
 const baseline=run('validate');
 assert.deepEqual(baseline,{valid:true,name:s.layout.name,revision:s.revision,sourceSha256:sha256(sourceBytes),placements:s.layout.items.length,records:s.records.length});

 // Find a registered railworks asset without an instantiated placement.
 const gantry=run('assets',['--id','railworks-gantry']);
 assert(!s.layout.items.some(p=>p.assetId==='railworks-gantry'),'Catalogue lookup must not rely on placed items');
 assert.equal(gantry.matches,1);
 const [asset]=gantry.assets;
 assert.equal(asset.group,'Reclamation railworks');assert.equal(asset.id,'railworks-gantry');
 assert.match(asset.artUrl,/\/gantry\.webp$/);
 assert(asset.fullImageSize.every(n=>n>0)&&asset.crop.length===4);
 assert(asset.worldSize.width>0&&asset.worldSize.height>0);
 assert.deepEqual(asset.anchorNormalized,[.5,.97]);
 assert.equal(asset.sortPointNormalized,null);
 assert.equal(asset.defaultSolid,true);assert.equal(asset.defaultCollision.body.length,2);
 const browse=run('assets',['--group','Reclamation railworks','--limit','2']);
 assert(browse.matches>2);assert.equal(browse.shown,2);
 assert(browse.assets.every(a=>a.group==='Reclamation railworks'));
 const unknown=spawnSync(process.execPath,[script,'assets','--world',world,'--id','not-a-real-artwork-id'],{encoding:'utf8'});
 assert.equal(unknown.status,1);assert.match(unknown.stderr,/Unknown registered asset ID/);

 const match=run('inspect',['--id',item.id]);
 assert.equal(match.matches,1);
 assert.deepEqual(match.placements[0].saved,item);
 assert.equal(match.placements[0].effective.layer,item.layer??0);
 const area=run('inspect',['--asset',item.assetId,'--bounds',[item.x-1,item.y-1,item.x+1,item.y+1].join(','),'--limit','1']);
 assert(area.placements.some(p=>p.id===item.id));

 const collision={lineWidth:.009,paths:[{closed:true,points:[[.1,.75],[.85,.75],[.85,.88],[.1,.88]]}]};
 const good={id:item.id,expect:{assetId:item.assetId,x:item.x},set:{x:item.x+1,y:item.y+2,scale:item.scale+.05,rotation:35,layer:4,collision}};
 writePatch([good]);
 const result=run('patch',['--patch',patch,'--out',out]);
 assert.equal(result.published,false);
 assert.equal(result.changedPlacements,1);
 assert.deepEqual(result.changes[0].after,good.set);
 const candidate=JSON.parse(readFileSync(out,'utf8'));
 const expected=structuredClone(s);
 Object.assign(expected.layout.items.find(p=>p.id===item.id),good.set);
 assert.deepEqual(candidate,expected,'Only explicitly edited placement fields may change');
 const candInspect=JSON.parse(execFileSync(process.execPath,[script,'inspect','--world',out,'--id',item.id],{encoding:'utf8'}));
 assert.equal(candInspect.placements[0].effective.colliders[0].shape,'polygon','Actual engine geometry reflects collision patch');
 assert.notDeepEqual(candInspect.placements[0].effective.artBounds,match.placements[0].effective.artBounds);
 assert.equal(candInspect.placements[0].effective.layer,4);
 for(const path of [world,out]){
  const same=tryPatch(path);assert.equal(same.status,1);assert.match(same.stderr,/already exists/);
 }
 const alias=join(scratch,'link.json');symlinkSync(world,alias);
 assert.match(tryPatch(alias).stderr,/already exists/);
 assert.equal(readFileSync(world,'utf8'),sourceBytes);
 assert.deepEqual(readFileSync(authoritative),originalBytes);

 rejects([good],/Stale patch/,original.revision+1);
 rejects([{...good,expect:{...good.expect,x:item.x+100}}],/is stale/);
 rejects([{...good,id:'no-such-saved-placement'}],/did not find saved placement/);
 rejects([{...good,expect:{x:item.x}}],/expect.assetId is required/);
 rejects([good,good],/duplicates placement ID/);
 rejects([{...good,set:{depth:2}}],/unsupported field "depth"/);
 rejects([{...good,set:{rotation:null}}],/cannot set rotation to null/);
 rejects([{...good,set:{scale:9}}],/invalid placement data/);
 rejects([{...good,set:{x:1e8}}],/invalid placement data/);
 rejects([{...good,set:{layer:1.2}}],/invalid placement data/);
 rejects([{...good,set:{collision:{lineWidth:.009,paths:[{closed:true,points:[[.1,.1],[.1,.1],[.3,.3]]}]}}}],/overlapping points/);
 rejects([{...good,set:{x:item.x}}],/makes no change/);
 rejects([{id:locked.id,expect:{assetId:locked.assetId},set:{x:locked.x+1}}],/locked placement/);
 rejects([{id:tiered.id,expect:{assetId:tiered.assetId},set:{y:tiered.y+1}}],/explicit tierPositions/);
 const lockedCandidate=join(scratch,'explicit-locked.json');
 writePatch([{id:locked.id,allowLocked:true,expect:{assetId:locked.assetId,locked:true},set:{rotation:1}},
  {id:tiered.id,expect:{assetId:tiered.assetId,collision:tiered.collision},set:{collision:null}}]);
 assert.equal(tryPatch(lockedCandidate).status,0);
 const explicit=JSON.parse(readFileSync(lockedCandidate,'utf8'));
 assert.equal(explicit.layout.items.find(p=>p.id===locked.id).locked,true);
 assert(!Object.hasOwn(explicit.layout.items.find(p=>p.id===tiered.id),'collision'));
 // The server's real published response deliberately omits revision. Verify
 // digest against raw bytes and preserve the schema instead of injecting one.
 const publicPath=join(scratch,'public.json'),publicOut=join(scratch,'public-candidate.json');
 const {revision,...withoutRevision}=s;
 const published={schemaVersion:1,updatedAt:s.layout.updatedAt,...withoutRevision};
 const publicBytes=JSON.stringify(published,null,1)+'\n';
 writeFileSync(publicPath,publicBytes);
 const localInspect=JSON.parse(execFileSync(process.execPath,[script,'inspect','--world',publicPath,'--id',item.id],{encoding:'utf8'}));
 assert.equal(localInspect.schemaVersion,1);assert.equal(localInspect.updatedAt,published.updatedAt);
 assert.equal(localInspect.sourceSha256,sha256(publicBytes));assert(!Object.hasOwn(localInspect,'revision'));
 const addition={id:'workflow-sample-prop-01',assetId:item.assetId,set:{x:item.x+30,y:item.y+15,scale:1.2,layer:-1}};
 const pubPatch={version:1,sourceSha256:localInspect.sourceSha256,edits:[good],adds:[addition]};
 writeFileSync(patch,JSON.stringify(pubPatch));
 const pubResult=tryPatch(publicOut,publicPath);
 assert.equal(pubResult.status,0,pubResult.stderr);
 const addedResult=JSON.parse(pubResult.stdout);
 assert.equal(addedResult.changedPlacements,1);assert.equal(addedResult.addedPlacements,1);assert.equal(addedResult.published,false);
 const pubCandidate=JSON.parse(readFileSync(publicOut,'utf8')),newPlacement=pubCandidate.layout.items.at(-1);
 assert.deepEqual(pubCandidate,{...published,layout:{...expected.layout,items:[...expected.layout.items,newPlacement]}});
 assert.deepEqual(newPlacement,{id:addition.id,assetId:addition.assetId,role:item.role,solid:item.solid,roof:'auto',...addition.set});
 assert.equal(readFileSync(publicPath,'utf8'),publicBytes);
 const rawLayoutPath=join(scratch,'editor-import-layout.json');
 const exportArgs=[script,'export-layout','--world',publicOut,'--out',rawLayoutPath];
 const rawExport=JSON.parse(execFileSync(process.execPath,exportArgs,{encoding:'utf8'}));
 assert.equal(rawExport.artworkRecordsIncluded,false);assert.equal(rawExport.published,false);
 assert.deepEqual(JSON.parse(readFileSync(rawLayoutPath,'utf8')),pubCandidate.layout,'Editor Import receives raw layout, not snapshot wrapper');
 const reuse=spawnSync(process.execPath,exportArgs,{encoding:'utf8'});
 assert.equal(reuse.status,1);assert.match(reuse.stderr,/already exists/);
 const never=join(scratch,'public-do-not-create.json');
 function badPublic(value,match){
  writeFileSync(patch,JSON.stringify(value));
  const result=tryPatch(never,publicPath);
  assert.equal(result.status,1,result.stdout+result.stderr);assert.match(result.stderr,match);assert(!existsSync(never));
 }
 badPublic({...pubPatch,sourceSha256:undefined},/require sourceSha256/);
 badPublic({...pubPatch,revision},/has no revision/);
 badPublic({...pubPatch,sourceSha256:'0'.repeat(64)},/did not match the exact snapshot bytes/);
 writeFileSync(publicPath,publicBytes+' ');
 badPublic(pubPatch,/did not match the exact snapshot bytes/);
 writeFileSync(publicPath,publicBytes);
 badPublic({...pubPatch,adds:[{...addition,id:item.id}]},/duplicates placement ID/);
 badPublic({...pubPatch,adds:[addition,addition]},/duplicates placement ID/);
 badPublic({...pubPatch,adds:[{...addition,assetId:'missing-asset-id'}]},/existing asset ID/);
 badPublic({...pubPatch,adds:[{...addition,set:{...addition.set,x:-1e8}}]},/invalid placement data/);
 const onlyAdd=join(scratch,'revision-add-only.json');
 writeFileSync(patch,JSON.stringify({version:1,revision,sourceSha256:baseline.sourceSha256,adds:[addition]}));
 const onlyAddResult=tryPatch(onlyAdd);
 assert.equal(onlyAddResult.status,0,onlyAddResult.stderr);assert.equal(JSON.parse(onlyAddResult.stdout).changedPlacements,0);
 // Reproduce an old published world clearing authored props inside the
 // retired yard. The same staged prop must survive when added after prepare.
 const legacyPath=join(scratch,'legacy-yard.json'),preparedPath=join(scratch,'prepared-yard.json');
 const legacy=structuredClone(published);
 delete legacy.layout.railworksVersion;
 delete legacy.layout.yardLocationVersion;
 const survey=await build({entryPoints:[fileURLToPath(new URL('../src/depot-space.ts',import.meta.url))],
  bundle:true,write:false,format:'esm',platform:'node'});
 const {yardPoint}=await import('data:text/javascript;base64,'+Buffer.from(survey.outputFiles[0].contents).toString('base64'));
 const yardProp={id:'workflow-yard-runtime-prop',assetId:'railworks-spares',
  set:{...yardPoint(1080,315),scale:.65,solid:false}};
 legacy.layout.items.push({id:yardProp.id,assetId:yardProp.assetId,...yardProp.set,role:'prop',roof:'auto'});
 const legacyBytes=JSON.stringify(legacy);writeFileSync(legacyPath,legacyBytes);
 const rawPatchOutput=join(scratch,'legacy-patch-should-not-exist.json');
 writeFileSync(patch,JSON.stringify({version:1,sourceSha256:sha256(legacyBytes),edits:[{
  id:yardProp.id,expect:{assetId:yardProp.assetId},set:{scale:.75},
 }]}));
 const removedByRuntime=tryPatch(rawPatchOutput,legacyPath);
 assert.notEqual(removedByRuntime.status,0);
 assert.match(removedByRuntime.stderr,/Runtime preparation would remove or rewrite/);
 assert(!existsSync(rawPatchOutput));
 const prepareArgs=(source,target)=>[script,'prepare','--world',source,'--out',target];
 const preparedMeta=JSON.parse(execFileSync(process.execPath,prepareArgs(legacyPath,preparedPath),{encoding:'utf8'}));
 const preparedBytes=readFileSync(preparedPath);
 const prepared=JSON.parse(preparedBytes);
 assert.equal(preparedMeta.sourceSha256,sha256(legacyBytes));
 assert.equal(preparedMeta.preparedSha256,sha256(preparedBytes));
 assert.equal(preparedMeta.beforePlacements,legacy.layout.items.length);
 assert.equal(preparedMeta.afterPlacements,prepared.layout.items.length);
 assert.equal(preparedMeta.beforeRailworksVersion,null);
 assert.equal(preparedMeta.afterRailworksVersion,5);
 assert(!prepared.layout.items.some(p=>p.id===yardProp.id),'Old yard migration strips raw props placed before preparation');
 assert.deepEqual({...prepared,layout:legacy.layout},legacy,'Prepare keeps records and envelope metadata');
 assert.equal(readFileSync(legacyPath,'utf8'),legacyBytes);
 const migratedAgain=join(scratch,'candidate-runtime-pass.json'),authoredPath=join(scratch,'prepared-and-patched.json');
 writeFileSync(patch,JSON.stringify({version:1,sourceSha256:preparedMeta.preparedSha256,adds:[yardProp]}));
 const performed=tryPatch(authoredPath,preparedPath);assert.equal(performed.status,0,performed.stderr);
 execFileSync(process.execPath,prepareArgs(authoredPath,migratedAgain));
 assert.deepEqual(readFileSync(authoredPath),readFileSync(migratedAgain),'The actual runtime re-prepare keeps the authored yard prop at its registered coordinate');
 assert.equal(JSON.parse(readFileSync(migratedAgain,'utf8')).layout.items.at(-1).id,yardProp.id);
 console.log('Saved-world CLI: browse registered assets, inspect engine geometry, validate shipped and public schemas, patch by guarded ID, place known props after runtime migrations, preserve unrelated data, reject unsafe edits/overwrite.');
}finally{rmSync(scratch,{recursive:true,force:true})}
