import sharp from 'sharp';
import {mkdir} from 'node:fs/promises';
import {hunter} from './field-art/hunter.mjs';
import {crewArm} from './field-art/crew-arms.mjs';
import {alternateHead} from './field-art/engineer-head.mjs';
import {paintedHead} from './field-art/turnarounds.mjs';
import {crewWear} from './field-art/workwear.mjs';
import {expression,closedEyes} from './field-art/expressions.mjs';
import {portrait} from './field-art/portraits.mjs';
import {mask,part,pack,layer,output,svg} from './field-art/pack.mjs';

await mkdir(output,{recursive:true});
const heads=['survivor','medic','engineer','engineer-alt'];
const coats={survivor:'survivor',medic:'medic',engineer:'engineer','engineer-rust':'engineer'};
const hoods={},frontArt={};

// One set of painted joints and one replacement head per expression. The
// original hood, look and blink paintings are combined here, never in Play.
const front=await hunter(async(name,source,origin,scale,path,outline)=>{
 const original=path?await mask(source,path,outline):source;
 const [view,layerName]=name.split('/');
 const piece=layerName??name;
 // The head tilts independently from the scarf. Back its neckline with
 // the ink shadow under the jaw, keeping the original collar on top.
 // This also covers the narrow transparent crescent in Hunter's scarf.
 const add=async(key,art)=>{
  // The Engineer’s shoulder straps sit on the body, below the collar.
  if(piece===(key.startsWith('engineer')?'body':'collar')){
   const rx=key.startsWith('engineer')?42:61;
   const shadow=svg(283,436,`<ellipse fill="#281511" cx="142" cy="205" rx="${rx}" ry="27"/>`);
   art=await layer(shadow,art);
  }
  return part(key,art,origin,scale);
 };
 const bake=async(painting,frame)=>add('hunter/'+view+'/'+frame,await layer(hoods[view],
  {input:await expression(painting,view,frame),blend:'atop'}));
 if(piece.startsWith('look'))return bake(original,piece);
 if(piece==='blink')return bake(await closedEyes(hoods[view],view,original),'blink');
 await add('hunter/'+name,original);
 if(piece==='head'){
  hoods[view]=original;
  if(view==='down')await bake(await closedEyes(original,view),'blink');
  for(const key of heads){
   const {head,blink}=key==='engineer-alt'?await alternateHead(view):await paintedHead(key,view);
   await add(key+'/'+name,head);
   if(blink)await add(key+'/'+view+'/blink',blink);
   if(view==='down')frontArt[key]=head;
  }
 }else if(piece==='grip'||piece==='hand'){
  for(const role of ['survivor','medic','engineer'])await add(role+'/'+name,await crewArm(role,piece,original));
 }else{
  for(const [key,role] of Object.entries(coats)){
   const rust=key==='engineer-rust';
   const art=layerName?await crewWear(role,view,piece,rust):await crewArm(role,piece,original,rust);
   if(!art)continue;
   await add(key+'/'+name,art);
   if(view==='down'||piece==='sleeve')frontArt[key+'/'+piece]=art;
  }
 }
});
await pack();
await portrait('hunter',front);
for(const [fabric,role] of Object.entries(coats)){
 const sleeve=frontArt[fabric+'/sleeve'];
 const mirror=await layer(svg(283,436,''),sleeve,await sharp(sleeve).flop().png().toBuffer());
 for(const key of role==='engineer'?['engineer','engineer-alt']:[role]){
  await portrait(key+(fabric==='engineer-rust'?'-rust':''),await layer(mirror,
   frontArt[fabric+'/body'],frontArt[fabric+'/collar'],frontArt[key]));
 }
}
