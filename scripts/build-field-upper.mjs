import sharp from 'sharp';
import {mkdir} from 'node:fs/promises';
import {hunter} from './field-art/hunter.mjs';
import {stitchGloves} from './field-art/gloves.mjs';
import {engineerHead} from './field-art/engineer-head.mjs';
import {survivorHead} from './field-art/survivor-head.mjs';
import {medicHead} from './field-art/medic-head.mjs';
import {crewWear} from './field-art/workwear.mjs';
import {expression,closedEyes} from './field-art/expressions.mjs';
import {portrait} from './field-art/portraits.mjs';
import {mask,part,pack,layer,output,svg} from './field-art/pack.mjs';

await mkdir(output,{recursive:true});
const heads={survivor:survivorHead,medic:medicHead,engineer:view=>engineerHead(view,false),'engineer-alt':view=>engineerHead(view,true)};
const coats={survivor:'survivor',medic:'medic',engineer:'engineer','engineer-rust':'engineer'};
const hoods={},frontArt={};

// One set of painted joints and one replacement head per expression. The
// original hood, look and blink paintings are combined here, never in Play.
const front=await hunter(async(name,source,origin,scale,path,outline)=>{
 const original=path?await mask(source,path,outline):source;
 const [view,layerName]=name.split('/');
 const piece=layerName??name;
 const add=(key,art)=>part(key,art,origin,scale);
 const bake=async(painting,frame)=>add('hunter/'+view+'/'+frame,await layer(hoods[view],
  {input:await expression(painting,view,frame),blend:'atop'}));
 if(piece.startsWith('look'))return bake(original,piece);
 if(piece==='blink')return bake(await closedEyes(hoods[view],view,original),'blink');
 await add('hunter/'+name,original);
 if(piece==='head'){
  hoods[view]=original;
  if(view==='down')await bake(await closedEyes(original,view),'blink');
  for(const [key,paint] of Object.entries(heads)){
   const {head,blink}=await paint(view);
   await add(key+'/'+name,head);
   if(blink)await add(key+'/'+view+'/blink',blink);
   if(view==='down')frontArt[key]=head;
  }
 }else if(piece==='grip'||piece==='hand'){
  const gloves=await stitchGloves(piece,original);
  await add('survivor/'+name,original);
  for(const key of ['engineer','medic'])await add(key+'/'+name,gloves);
 }else{
  for(const [key,role] of Object.entries(coats)){
   const art=await crewWear(role,view,piece,original,key==='engineer-rust');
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
