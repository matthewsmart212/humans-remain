// Run after reference-sets.mjs. Compare the visible artwork, not the atlas
// locations. Lossless WebP can assign arbitrary RGB to fully transparent pixels.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function measure(index,file){
 const cuts=JSON.parse(readFileSync(index)),result={};
 const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert(info.width<=2048&&info.height<=2048);
 for(const [key,[x,y,w,h,...box]] of Object.entries(cuts)){
  assert(x>=2&&y>=2&&x+w<=info.width-2&&y+h<=info.height-2,key);
  const rgba=Buffer.alloc(w*h*4),alpha=Buffer.alloc(w*h);
  let left=w,top=h,right=0,bottom=0;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const k=4*((y+j)*info.width+x+i),p=j*w+i;
   const a=alpha[p]=data[k+3];
   if(a)rgba.writeUInt32LE(data.readUInt32LE(k),4*p);
   if(a<128)continue;
   left=Math.min(left,i);right=Math.max(right,i+1);
   top=Math.min(top,j);bottom=Math.max(bottom,j+1);
  }
  assert(left<right&&top<bottom,key+' is empty');
  result[key]={w,h,box,paint:hash(rgba),mask:hash(alpha),
   size:[(right-left)*box[2]/w,(bottom-top)*box[3]/h,box[1]+top*box[3]/h]};
 }
 return result;
}

const current=await measure('src/field-upper.json','public/survival/field-motion/upper.webp');
for(const id of 'abc'){
 const root='.qa/looks/'+id;
 const set=await measure(root+'/src/field-upper.json',root+'/art/upper.webp');
 for(const [key,part] of Object.entries(current)){
  if(key.startsWith('hunter/')||/\/(hand|grip)$/.test(key))assert.deepEqual(set[key],part,id+' '+key);
 }
 const largest=[0,0,0];
 for(const role of ['survivor','engineer','medic']){
  let previous;
  // The three remaining views mirror these exact paintings.
  for(const view of ['down','down-right','right','up-right','up']){
   const prefix=role+'/'+view+'/',head=set[prefix+'head'];
   if(!view.startsWith('up')){
    const blink=set[prefix+'blink'];
    assert.deepEqual(blink.box,head.box,prefix+'blink pivot');
    assert.equal(blink.mask,head.mask,prefix+'blink silhouette');
    assert.notEqual(blink.paint,head.paint,prefix+'blink missing');
   }
   if(previous)head.size.forEach((n,i)=>largest[i]=Math.max(largest[i],Math.abs(n-previous[i])));
   previous=head.size;
  }
 }
 assert(largest[0]<3&&largest[1]<3&&largest[2]<2,id+' visible size jump');
 console.log(id.toUpperCase(),'largest turn changes in width, height and crown at 1×',largest.map(n=>n.toFixed(2)));
}
