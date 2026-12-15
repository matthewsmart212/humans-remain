import sharp from 'sharp';
import {mkdir} from 'node:fs/promises';
import {hunter} from './field-art/hunter.mjs';
import {outfit} from './field-art/crew.mjs';
import {engineerHead} from './field-art/engineer-head.mjs';
import {workwear} from './field-art/workwear.mjs';
import {expression,closedEyes} from './field-art/expressions.mjs';
import {portrait} from './field-art/portraits.mjs';
import {mask,part,pack,layer,output,svg} from './field-art/pack.mjs';

await mkdir(output,{recursive:true});
const roles=['hunter','survivor','medic'];
const faces=new Map();
const portraits=new Map(roles.map(r=>[r,{}]));
const workshop={};

// Preserve the original role paintings. Hunter's expressions are composited
// here so every Hunter or Engineer frame submits exactly one whole head.
const front=await hunter(async(name,source,origin,scale,path,outline)=>{
 const original=path?await mask(source,path,outline):source;
 const [view,layerName]=name.split('/');
 const piece=layerName??name;
 const faceKey=role=>role+'/'+view;
 const looking=piece.startsWith('look');
 for(const role of roles){
  const frame=(partName,art)=>part(role+'/'+view+'/'+partName,art,origin,scale);
  const bake=async expressionArt=>role==='hunter'?layer(faces.get(faceKey(role)),{input:expressionArt,blend:'atop'}):expressionArt;
  if(piece==='blink'){
   const eyelids=await closedEyes(faces.get(faceKey(role)),view,original);
   await frame('blink',await bake(await expression(eyelids,view,'blink')));
   continue;
  }
  const cut=role==='hunter'?original:await outfit(role,view,looking?'head':piece,original);
  if(piece==='head')faces.set(faceKey(role),cut);
  if(view==='down'&&['head','body','collar'].includes(piece))portraits.get(role)[piece]=cut;
  const painted=looking?await bake(await expression(cut,view,piece)):cut;
  await part(role+'/'+name,painted,origin,scale);
  if(view==='down'&&piece==='head'){
   const eyelids=await expression(await closedEyes(cut,view),view,'blink');
   await frame('blink',await bake(eyelids));
  }
 }

 if(piece==='head'){
  for(const alt of [false,true]){
   const key=alt?'engineer-alt':'engineer';
   const {head,blink}=await engineerHead(view,alt);
   await part(key+'/'+name,head,origin,scale);
   if(blink)await part(key+'/'+view+'/blink',blink,origin,scale);
   if(view==='down')workshop[key]=head;
  }
 }else if(piece==='grip'||piece==='hand'){
  await part('engineer/'+name,await outfit('engineer',view,piece,original),origin,scale);
 }else if(['sleeve','cuff','body','collar'].includes(piece)){
  for(const rust of [false,true]){
   const key=rust?'engineer-rust':'engineer';
   const art=await workwear(view,piece,original,rust);
   await part(key+'/'+name,art,origin,scale);
   if(view==='down'||piece==='sleeve')workshop[key+'/'+piece]=art;
  }
 }
});
await pack();
await portrait('hunter',front);
for(const [role,{head,body,collar}] of portraits){
 if(role==='hunter')continue;
 const shoulders=await outfit(role,'down','sleeve',front);
 await portrait(role,await layer(shoulders,body,collar,head));
}
for(const head of ['engineer','engineer-alt'])for(const rust of [false,true]){
 const fabric=rust?'engineer-rust':'engineer';
 const sleeve=workshop[fabric+'/sleeve'];
 const mirror=await layer(svg(283,436,''),sleeve,await sharp(sleeve).flop().png().toBuffer());
 await portrait(head+(rust?'-rust':''),await layer(mirror,workshop[fabric+'/body'],workshop[fabric+'/collar'],workshop[head]));
}
