#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {readFile, writeFile, mkdtemp, link, rm} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';

const root=fileURLToPath(new URL('../',import.meta.url));
const help=`Saved-world tools (offline; never overwrite or publish)

  inspect --world <snapshot.json> [--id <placement-id>] [--asset <asset-id>]
          [--bounds left,top,right,bottom] [--limit 50]
  assets --world <snapshot.json> [--id <asset-id> | --group <exact-group>] [--limit 50]
  validate --world <snapshot.json>
  prepare --world <snapshot.json> --out <new-prepared-snapshot.json>
  export-layout --world <snapshot.json> --out <new-layout.json>
  patch --world <snapshot.json> --patch <edits.json> --out <new-candidate.json>

Use engine world coordinates, degrees for rotation, and the editor's signed
integer layer (0: automatic depth). Inspect returns saved placement data and
computed sprite bounds and collision. Bounds filters select saved anchors.
Code-authored scenery isn't part of a saved snapshot and isn't edited here.
Prepare applies the game's current authored migrations to a new snapshot.
Use its new digest for patches to old snapshots; other commands never
apply migrations implicitly.
Export-layout writes the raw layout for World Editor Import, not artwork
records. Referenced custom artwork must already exist in the editor.

Edits file:
  {"version":1,"revision":115,"edits":[
    {"id":"placement-id","expect":{"assetId":"asset-id","x":123},
     "set":{"x":124,"scale":1.2,"layer":0}}
  ]}

For a public snapshot with schemaVersion 1 and no revision, use
"sourceSha256":"<inspect output>" in place of revision. The optional digest
guard works on revisioned snapshots too and is checked against exact bytes.
To place an existing asset, add e.g. to your patch:
  "adds":[{"id":"stable-new-placement","assetId":"known-asset-id",
           "set":{"x":123,"y":456,"scale":1.2,"layer":0}}]
Both edits and adds can be combined. IDs may not collide, even across them.

Editable fields: x, y, scale, rotation, layer, flipX, flipY, solid, roof,
                   collision, footprint, tierPositions.
Collision uses normalized artwork coordinates. An empty paths array means
explicitly no outline. Set collision or footprint to null to remove the
override. Other structured fields are replaced as a whole. When moving an
item with saved tier positions, update the intended tier position explicitly
in the same edit. Setting allowLocked:true permits a deliberate transform on
a locked object without changing its lock. Validate before reviewing or
capturing the candidate. No change to the authoritative snapshot occurs.
`;

const editFields=new Set(['x','y','scale','rotation','layer','flipX','flipY','solid','roof','collision','footprint','tierPositions']);
const transformFields=new Set(['x','y','scale','rotation','flipX','flipY','tierPositions']);
const expectFields=new Set(['assetId','locked',...editFields]);
const optionalRemove=new Set(['collision','footprint','tierPositions']);
const isObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const fail=message=>{throw Error(message)};
const output=value=>console.log(JSON.stringify(value,null,2));
function keysOnly(value,allowed,label){
 if(!isObject(value))fail(label+' must be an object');
 for(const key of Object.keys(value))if(!allowed.has(key))fail(label+' has unsupported field '+JSON.stringify(key));
}
async function json(path,label){
 try{
  const bytes=await readFile(path);
  return {value:JSON.parse(bytes.toString('utf8')),sha256:createHash('sha256').update(bytes).digest('hex')};
 }catch(e){fail(label+' '+JSON.stringify(path)+': '+e.message)}
}
async function engine(withAuthoredWorld){
 const result=await build({stdin:{contents:[
  "export {validateLayout,newPlacement,placementEditable,placementBounds,placementPoint,placementBodies,placementFrame} from './src/world-layout';",
  "export {installImportedArt} from './src/imported-art';",
  ...(withAuthoredWorld?["export {prepareAuthoredWorld} from './src/authored-world';"]:[]),
  "export {ASSET_BY_ID,imageDimensions} from './src/world-assets';",
 ].join('\n'),resolveDir:root},bundle:true,write:false,platform:'node',format:'esm',logLevel:'error'});
 return await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
function snapshotBasics(value){
 if(!isObject(value)||!isObject(value.layout)||!Array.isArray(value.layout.items)||!Array.isArray(value.records))
  fail('Expected a local world snapshot with layout.items and records.');
 if(Object.hasOwn(value,'revision')){
  if(!Number.isSafeInteger(value.revision)||value.revision<0)fail('Invalid snapshot revision.');
 }else if(value.schemaVersion!==1||typeof value.updatedAt!=='string'||!Number.isFinite(Date.parse(value.updatedAt))){
  fail('Expected an integer snapshot revision or a public schemaVersion 1 snapshot with updatedAt.');
 }
 for(const [index,p] of value.layout.items.entries())
  if(!isObject(p))fail('Invalid saved placement at layout.items['+index+'].');
 for(const [index,record] of value.records.entries())
  if(!isObject(record)||typeof record.id!=='string'||!isObject(record.config)||!isObject(record.config.base)||
   !Array.isArray(record.config.frames))fail('Invalid artwork metadata at records['+index+'].');
 return value;
}
function validate(g,snapshot,assets){
 const result=g.validateLayout(snapshot.layout,false,assets);
 if(!result.layout||result.errors.length)fail('World editor validation failed: '+result.errors.join(' '));
 return result;
}
function range(value){
 const fields=value.split(',').map(s=>s.trim()),n=fields.map(Number);
 if(fields.length!==4||fields.some(v=>!v)||!n.every(Number.isFinite)||n[0]>n[2]||n[1]>n[3])
  fail('--bounds requires left,top,right,bottom in world coordinates');
 return n;
}
function readLimit(values){
 const limit=values.limit===undefined?50:Number(values.limit);
 if(!Number.isInteger(limit)||limit<1||limit>500)fail('--limit must be an integer from 1 to 500');
 return limit;
}
function inspect(g,world,assets,values,sourceSha256){
 const limit=readLimit(values);
 const area=values.bounds===undefined?undefined:range(values.bounds);
 const matches=world.layout.items.filter(p=>(values.id===undefined||p.id===values.id)
  &&(values.asset===undefined||p.assetId===values.asset)
  &&(!area||p.x>=area[0]&&p.x<=area[2]&&p.y>=area[1]&&p.y<=area[3]));
 if(values.id!==undefined&&!matches.length)fail('No saved placement matched exact ID '+JSON.stringify(values.id));
 output({
  name:world.layout.name,...sourceMetadata(world),sourceSha256,spawn:world.layout.spawn,totalSavedPlacements:world.layout.items.length,
  source:'saved snapshot only',matches:matches.length,shown:Math.min(limit,matches.length),
  placements:matches.slice(0,limit).map(p=>{
   const b=g.placementBounds(p,assets),corners=[[b.x,b.y],[b.x+b.width,b.y],[b.x+b.width,b.y+b.height],[b.x,b.y+b.height]]
    .map(([x,y])=>g.placementPoint(p,x,y,false,assets));
   const xs=corners.map(point=>point[0]),ys=corners.map(point=>point[1]);
   return {id:p.id,assetId:p.assetId,assetName:assets.get(p.assetId).name,
    saved:p,effective:{anchor:{x:p.x,y:p.y},rotation:p.rotation??0,layer:p.layer??0,locked:p.locked??false,
    frame:g.placementFrame(p,assets),artBounds:{left:Math.min(...xs),top:Math.min(...ys),right:Math.max(...xs),bottom:Math.max(...ys)},
    colliders:g.placementBodies(p,assets)}};
  }),
 });
}
function browseAssets(g,world,assets,values,sourceSha256){
 const limit=readLimit(values);
 if(values.id!==undefined&&values.group!==undefined)fail('Use either --id or --group to filter assets');
 const definitions=[...assets.values()];
 const groups=[...new Set(definitions.map(a=>a.group))].sort();
 const matches=values.id!==undefined?[assets.get(values.id)].filter(Boolean):
  definitions.filter(a=>values.group===undefined||a.group===values.group).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 if(values.id!==undefined&&!matches.length)fail('Unknown registered asset ID '+JSON.stringify(values.id));
 output({name:world.layout.name,...sourceMetadata(world),sourceSha256,groups,totalRegisteredAssets:definitions.length,
  matches:matches.length,shown:Math.min(limit,matches.length),assets:matches.slice(0,limit).map(a=>({
   id:a.id,name:a.name,group:a.group,role:a.role,artUrl:a.image,fullImageSize:g.imageDimensions[a.image]??null,
   crop:a.crop,worldSize:{width:a.width,height:a.height},anchorPixels:a.anchor,
   anchorNormalized:[a.anchor[0]/a.crop[2],a.anchor[1]/a.crop[3]],sortPointNormalized:a.sortPoint??null,
   defaultSolid:a.solid,defaultCollision:{outline:a.collision??null,body:a.body,segments:a.segments??[],dynamicGate:!!a.gate},
  }))});
}
function setFields(n,fields,label){
 for(const [key,value] of Object.entries(fields)){
   if(value===null){
    if(!optionalRemove.has(key))fail(label+' cannot set '+key+' to null');
    delete n[key];
   }else{
    if(key==='footprint')keysOnly(value,new Set(['width','depth']),label+' footprint');
    if(key==='tierPositions'){
     if(!isObject(value))fail(label+' tierPositions must be an object');
     for(const [tier,point] of Object.entries(value))keysOnly(point,new Set(['x','y']),label+' tierPositions.'+tier);
    }
    if(key==='collision'){
     keysOnly(value,new Set(['lineWidth','paths']),label+' collision');
     if(Array.isArray(value.paths))for(const path of value.paths)keysOnly(path,new Set(['closed','points']),label+' collision path');
    }
    n[key]=value;
   }
  }
}
function sourceMetadata(world){
 return Object.hasOwn(world,'revision')?{revision:world.revision}:{schemaVersion:world.schemaVersion,updatedAt:world.updatedAt};
}
function applyEdits(g,world,patch,assets,sourceSha256){
 keysOnly(patch,new Set(['version','revision','sourceSha256','edits','adds']),'Patch');
 const {edits=[],adds=[]}=patch;
 if(patch.version!==1||!Array.isArray(edits)||!Array.isArray(adds)||!(edits.length+adds.length))
  fail('Patch requires version 1 and at least one edit or addition');
 if(Object.hasOwn(world,'revision')){
  if(!Number.isSafeInteger(patch.revision))fail('Patch requires an integer revision for this source');
  if(patch.revision!==world.revision)fail('Stale patch: expected revision '+patch.revision+' but source is revision '+world.revision);
 }else{
  if(Object.hasOwn(patch,'revision'))fail('This public snapshot has no revision; use sourceSha256');
  if(!Object.hasOwn(patch,'sourceSha256'))fail('Public snapshots require sourceSha256 from inspect or validate');
 }
 if(Object.hasOwn(patch,'sourceSha256')){
  if(typeof patch.sourceSha256!=='string'||! /^[a-f0-9]{64}$/.test(patch.sourceSha256))
   fail('Patch sourceSha256 must be a lowercase SHA-256 hex digest');
  if(patch.sourceSha256!==sourceSha256)fail('Stale patch: sourceSha256 did not match the exact snapshot bytes');
 }
 const original=new Map(world.layout.items.map(p=>[p.id,p])),updated=new Map(),changes=[];
 for(const [index,edit] of edits.entries()){
  const label='Edit '+(index+1);
  keysOnly(edit,new Set(['id','expect','set','allowLocked']),label);
  if(typeof edit.id!=='string'||!edit.id)fail(label+' requires an exact saved placement ID');
  if(updated.has(edit.id))fail(label+' duplicates placement ID '+edit.id);
  const p=original.get(edit.id);
  if(!p)fail(label+' did not find saved placement '+edit.id);
  keysOnly(edit.expect,expectFields,label+' expect');
  if(typeof edit.expect.assetId!=='string'||!edit.expect.assetId)fail(label+' expect.assetId is required');
  for(const [key,value] of Object.entries(edit.expect)){
   if(!isDeepStrictEqual(p[key],value)&&!(value===null&&!Object.hasOwn(p,key)))
    fail(label+' is stale for '+edit.id+': expected '+key+' did not match the snapshot');
  }
  keysOnly(edit.set,editFields,label+' set');
  if(!Object.keys(edit.set).length)fail(label+' requires at least one editable field');
  if(Object.hasOwn(edit,'allowLocked')&&typeof edit.allowLocked!=='boolean')fail(label+' allowLocked must be boolean');
  if(edit.allowLocked!==true&&(!g.placementEditable(p,edit.set)||(p.locked&&Object.keys(edit.set).some(key=>transformFields.has(key)))))
   fail(label+' targets locked placement '+edit.id+'; confirm intent with allowLocked:true');
  const n={...p};
  if(p.tierPositions&&['x','y'].some(k=>Object.hasOwn(edit.set,k)&&edit.set[k]!==p[k])&&!Object.hasOwn(edit.set,'tierPositions'))
   fail(label+' moves a tier-positioned placement; include explicit tierPositions in the same edit');
  setFields(n,edit.set,label);
  const fields=Object.keys(edit.set).filter(k=>!isDeepStrictEqual(p[k],n[k]));
  if(!fields.length)fail(label+' makes no change to '+edit.id);
  updated.set(edit.id,n);
  changes.push({id:n.id,assetId:n.assetId,before:Object.fromEntries(fields.map(k=>[k,p[k]??null])),
   after:Object.fromEntries(fields.map(k=>[k,n[k]??null]))});
 }
 const added=new Map();
 for(const [index,addition] of adds.entries()){
  const label='Add '+(index+1);
  keysOnly(addition,new Set(['id','assetId','set']),label);
  const {id,assetId,set}=addition;
  if(typeof id!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(id))
   fail(label+' requires a stable placement ID (1–100 letters, digits, underscore, dot or hyphen)');
  if(original.has(id)||added.has(id))fail(label+' duplicates placement ID '+id);
  if(typeof assetId!=='string'||!assets.has(assetId))fail(label+' requires an existing asset ID');
  keysOnly(set,editFields,label+' set');
  if(!Number.isFinite(set.x)||!Number.isFinite(set.y))fail(label+' requires finite set.x and set.y');
  // Editor defaults keep role, solidity and initially locked scenery behavior
  // consistent with Add in the real editor; only the generated ID is replaced.
  const placed={...g.newPlacement(assetId,set.x,set.y),id};
  setFields(placed,set,label);
  added.set(id,placed);
 }
 const candidate={...world,layout:{...world.layout,items:[...world.layout.items.map(p=>updated.get(p.id)??p),...added.values()]}};
 validate(g,candidate,assets);
 // A raw published export can validate yet still be rewritten by Play.
 // Refuse an edit that would disappear or move; don't silently migrate it.
 const runtime=new Map(g.prepareAuthoredWorld(candidate.layout).items.map(p=>[p.id,p]));
 for(const {id,set} of [...edits,...adds]){
  const placed=runtime.get(id),proposed=updated.get(id)??added.get(id);
  if(!placed||placed.assetId!==proposed.assetId||Object.keys(set).some(key=>!isDeepStrictEqual(placed[key],proposed[key])))
   fail('Runtime preparation would remove or rewrite '+id+'. Run prepare first and inspect the new baseline.');
 }
 return {candidate,changes,added:[...added.values()]};
}
const candidateBytes=candidate=>JSON.stringify(candidate)+'\n';
async function saveCandidate(path,candidate){
 const out=resolve(path);
 if(out===resolve(root,'native/assets/world-snapshot.json'))
  fail('The bundled snapshot is authoritative; choose a separate candidate output.');
 const scratch=await mkdtemp(resolve(dirname(out),'.environment-world-'));
 try{
  const staged=resolve(scratch,'candidate.json');
  await writeFile(staged,candidateBytes(candidate),{flag:'wx'});
  // A same-directory hard link publishes the complete file atomically to
  // a previously unused name and fails closed even with a concurrent writer.
  try{await link(staged,out)}catch(e){
   if(e.code==='EEXIST')fail('Output already exists. Choose a new candidate filename: '+out);
   throw e;
  }
 }finally{await rm(scratch,{recursive:true,force:true})}
 return out;
}
async function main(argv){
 const [command,...args]=argv;
 if(!command||command==='--help'||command==='help'){console.log(help);return}
 const spec={inspect:['world','id','asset','bounds','limit'],assets:['world','id','group','limit'],validate:['world'],prepare:['world','out'],'export-layout':['world','out'],patch:['world','patch','out']}[command];
 if(!Array.isArray(spec))fail('Unknown command '+JSON.stringify(command)+' (use --help)');
 const {values,tokens}=parseArgs({args,options:{help:{type:'boolean',short:'h'},...Object.fromEntries(spec.map(k=>[k,{type:'string'}]))},tokens:true});
 const flags=new Set();
 for(const {name} of tokens)if(name){
  if(flags.has(name))fail('Duplicate option --'+name);
  flags.add(name);
 }
 if(values.help){console.log(help);return}
 for(const name of command==='patch'?['world','patch','out']:['prepare','export-layout'].includes(command)?['world','out']:['world'])
  if(!values[name]?.trim())fail('--'+name+' is required');
 const input=await json(values.world,'World snapshot');
 const world=snapshotBasics(input.value),sourceSha256=input.sha256;
 const g=await engine(command==='prepare'||command==='patch');
 g.installImportedArt(world.records);
 const assets=g.ASSET_BY_ID;
 validate(g,world,assets);
 if(command==='inspect')return inspect(g,world,assets,values,sourceSha256);
 if(command==='assets')return browseAssets(g,world,assets,values,sourceSha256);
 if(command==='validate')return output({valid:true,name:world.layout.name,...sourceMetadata(world),sourceSha256,
  placements:world.layout.items.length,records:world.records.length});
 if(command==='prepare'){
  const layout=g.prepareAuthoredWorld(world.layout);
  const prepared={...world,layout};
  validate(g,prepared,assets);
  const out=await saveCandidate(values.out,prepared);
  const preparedSha256=createHash('sha256').update(candidateBytes(prepared)).digest('hex');
  return output({prepared:out,...sourceMetadata(prepared),sourceSha256,preparedSha256,
   beforePlacements:world.layout.items.length,afterPlacements:layout.items.length,
   beforeRailworksVersion:world.layout.railworksVersion??null,afterRailworksVersion:layout.railworksVersion??null,published:false});
 }
 if(command==='export-layout'){
  const out=await saveCandidate(values.out,world.layout);
  return output({layout:out,...sourceMetadata(world),sourceSha256,artworkRecordsIncluded:false,published:false});
 }
 const {value:patch}=await json(values.patch,'Patch');
 const {candidate,changes,added}=applyEdits(g,world,patch,assets,sourceSha256);
 const out=await saveCandidate(values.out,candidate);
 output({candidate:out,...sourceMetadata(candidate),sourceSha256,changedPlacements:changes.length,
  addedPlacements:added.length,changes,added,published:false});
}
main(process.argv.slice(2)).catch(e=>{console.error('environment-world: '+e.message);process.exitCode=1});
