import {mkdir} from 'node:fs/promises';
import {hunter} from './field-art/hunter.mjs';
import {outfit} from './field-art/crew.mjs';
import {expression,closedEyes} from './field-art/expressions.mjs';
import {portrait} from './field-art/portraits.mjs';
import {mask,part,pack,layer,output} from './field-art/pack.mjs';

await mkdir(output,{recursive:true});
const roles=['hunter','survivor','engineer','medic'];
const faces=new Map();
const portraits=new Map(roles.map(r=>[r,{}]));

// Register the same painting, mask and joint for every survivor. Apply the
// costume in the untrimmed frame so trims can never shift a role's sockets.
const front=await hunter(async(name,source,origin,scale,path,outline)=>{
 const original=path?await mask(source,path,outline):source;
 const [view,layerName]=name.split('/');
 const piece=layerName??name;
 const faceKey=role=>role+'/'+view;
 const looking=piece.startsWith('look');
 for(const role of roles){
  if(piece==='blink'){
   const eyelids=await closedEyes(faces.get(faceKey(role)),view,original);
   await part(role+'/'+name,await expression(eyelids,view,'blink'),origin,scale);
   continue;
  }
  const cut=role==='hunter'?original:await outfit(role,view,looking?'head':piece,original);
  if(piece==='head')faces.set(faceKey(role),cut);
  if(view==='down'&&['head','body','collar'].includes(piece))portraits.get(role)[piece]=cut;
  const painted=looking?await expression(cut,view,piece):cut;
  await part(role+'/'+name,painted,origin,scale);
  if(view==='down'&&piece==='head'){
   const eyelids=await expression(await closedEyes(cut,view),view,'blink');
   await part(role+'/down/blink',eyelids,origin,scale);
  }
 }
});
await portrait('hunter',front);
for(const [role,{head,body,collar}] of portraits){
 if(role==='hunter')continue;
 const shoulders=await outfit(role,'down','sleeve',front);
 await portrait(role,await layer(shoulders,body,collar,head));
}
await pack();
