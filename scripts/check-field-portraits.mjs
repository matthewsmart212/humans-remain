// Verify the real selector, web paths and Expo static require graph without
// emulating the device's renderer. The HUD and menu checks exercise switching.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,realpathSync,rmSync,statSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';

const dir=mkdtempSync(join(tmpdir(),'field-portraits-'));
try{
 const out=join(dir,'selector.cjs');
 await build({stdin:{contents:`
  export {default as selector} from './src/SurvivorSelector';
  export * from './src/survivor-roles';
  export * from './src/field-portraits';
  export * from './native/field-portraits';`,resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'cjs',outfile:out,plugins:[{name:'component-hosts',setup(build){
   build.onResolve({filter:/^react-native$/},()=>({path:'rn',namespace:'test'}));
   build.onLoad({filter:/.*/,namespace:'test'},()=>({contents:"export const StyleSheet={create:s=>s},Text='text',View='view',Pressable='button',Image='image'"}));
   build.onLoad({filter:/\.webp$/},a=>({contents:`module.exports=${JSON.stringify(a.path)}`}));
  }}]});
 const m=createRequire(import.meta.url)(out);
 const roles=m.SURVIVOR_ROLES.map(r=>r.id);
 const nodes=v=>Array.isArray(v)?v.flatMap(nodes):v?.props?[v,...nodes(v.props.children)]:[];
 assert.deepEqual(roles,['survivor','engineer','hunter','medic']);
 for(const portraitFor of [m.webPortrait,role=>m.NATIVE_PORTRAITS[role]])for(const selected of roles){
  let picked;
  const selector=m.selector({selected,portraitFor,onSelect:role=>picked=role});
  const cards=nodes(selector).filter(n=>n.props.accessibilityRole==='radio');
  assert.equal(cards.length,4);
  for(const [i,role] of roles.entries()){
   const card=cards[i],images=nodes(card).filter(n=>n.type==='image');
   assert.equal(card.props['aria-checked'],role===selected);
   assert.equal(images.length,1);
   assert.deepEqual(images[0].props.source,portraitFor(role),'Each portrait follows its own card');
   card.props.onPress();
   assert.equal(picked,role);
  }
 }
 const pixels=path=>sharp(path).ensureAlpha().raw().toBuffer();
 const rim=await pixels('public/maps/survivor-map-portrait-v2.webp');
 for(const [variant,bindings] of [[undefined,m.NATIVE_PORTRAITS],['map',m.NATIVE_MAP_PORTRAITS],['badge',m.NATIVE_BADGES]]){
  const hashes=new Set();
  for(const role of roles){
   const file='public'+m.portraitUrl(role,variant);
   assert.equal(bindings[role],realpathSync(file),'Web and native resolve the same file');
   const {width,height,hasAlpha}=await sharp(file).metadata();
   assert(hasAlpha);
   const data=await pixels(file);
   hashes.add(createHash('sha256').update(data).digest('hex'));
   const alpha=(x,y)=>data[(y*width+x)*4+3];
   if(variant==='map'){
    assert.deepEqual([width,height],[192,192]);
    assert(statSync(file).size<30000,'Map marker remains a small reusable image');
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     if(Math.hypot(x-95.5,y-95.5)>81)assert.equal(alpha(x,y),rim[(y*width+x)*4+3],'Preserve the outer brass rim');
    }
   }else if(variant==='badge'){
    assert.deepEqual([width,height],[200,210]);
    assert.equal(alpha(80,90),255);
    for(const [x,y] of [[18,183],[166,43],[166,184],[183,108]])assert.equal(alpha(x,y),0,'Leave the hardware and stitching visible');
   }else{
    assert(width>=192&&height>=192);
    assert.equal(alpha(0,0),0);
   }
  }
  assert.equal(hashes.size,roles.length,'Four distinct '+(variant??'profile')+' portraits');
 }
 console.log('All four character cards, static Expo portraits, HUD insets and brass map markers passed.');
}finally{rmSync(dir,{recursive:true,force:true})}
