import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles}=await build({
 stdin:{contents:`export {createArtworkLoader} from './src/artwork-loading';
 export {createDepotArtStream} from './src/depot-art-stream';
 export {WALKER_IMAGE_SOURCES} from './src/walker-sprites';
 export {EDITOR_IMAGE_SOURCES} from './src/editor-image-sources';`,resolveDir:process.cwd()},
 bundle:true,format:'esm',platform:'node',write:false,
});
const {createArtworkLoader,createDepotArtStream,WALKER_IMAGE_SOURCES,EDITOR_IMAGE_SOURCES}=
 await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const dropped=[];
const loader=createArtworkLoader(async url=>({url}),image=>dropped.push(image.url));
await loader.load({old:'/shared'});
const binding=loader.load({next:'/shared',other:'/shared'});
const duplicate=loader.load({next:'/shared'});
loader.release(['old']);
await Promise.all([binding,duplicate]);
assert.deepEqual(dropped,[],'An in-flight alias owns its cached image before the previous key is retired');
assert.equal(loader.images.next,loader.images.other);
loader.release(['next','next']);
assert.deepEqual(dropped,[],'Releasing one alias twice preserves the remaining key');
loader.release(['other']);
loader.dispose();
assert.deepEqual(dropped,['/shared'],'The last owner releases the image exactly once');

const pending=new Map(),replaced=[];
const overlapping=createArtworkLoader(url=>new Promise(resolve=>pending.set(url,()=>resolve(url))),url=>replaced.push(url));
const first=overlapping.load({slot:'/first'}),second=overlapping.load({slot:'/second'});
pending.get('/second')();await second;
pending.get('/first')();await first;
assert.equal(overlapping.images.slot,'/first');
assert.deepEqual(replaced,['/second']);
overlapping.dispose();
assert.deepEqual(replaced,['/second','/first']);

for(const [key,url] of Object.entries(WALKER_IMAGE_SOURCES))assert.equal(EDITOR_IMAGE_SOURCES[key],url);
const unusedFallbacks=new Set(['yardResidentWalker']),loads=[];
const yard=createDepotArtStream(async sources=>loads.push(...Object.keys(sources)),()=>{},unusedFallbacks);
const room={x:20,y:10,width:550,height:400};
const crew=[{kind:'scrap-walker',x:300,y:200},{kind:'skitter',x:320,y:200}];
yard.request(false,room,crew);
await yard.prepareVisible();
assert.deepEqual(loads,['yardResidentSkitter'],'A complete set of full-resolution Walker sheets needs no duplicate resident page');
unusedFallbacks.clear();
yard.request(false,{...room,x:120},crew);
await yard.prepareVisible();
assert.deepEqual(loads,['yardResidentSkitter','yardResidentWalker'],'Partial heading coverage still loads the resident page');
yard.dispose();
console.log('PASS: shared image ownership, overlapping loads, release, and resident sprite fallback selection.');
