// Compare registered, uncropped Skia game frames to the original approved survey captures.
// Run after generating the PNGs, or independently: node scripts/check-depot-reference.mjs [capture-dir]
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

// The survey cameras retain the original palette and district composition. The
// walk cameras compare the fixed structural features of the new paintings with
// their original screen positions, independently of their higher-frequency detail.
const views=[
 {frame:'district-overview',reference:'reference-yard-v7',meanLimit:6,patchLimit:17},
 {frame:'district-detail-overview',reference:'reference-yard-v7',density:2,meanLimit:8,patchLimit:22},
 {frame:'main-gate',reference:'reference-gate-v7',regions:[
  ['left warning light and pier',210,8,580,445,.76],
  ['right gate pier',959,0,1370,540,.76],
  ['closed gate leaves',410,0,1070,496,.70],
 ]},
 {frame:'restoration-hall-exterior',reference:'reference-hall-v7',regions:[
  ['entrance and lintel',315,240,976,780,.73],
  ['service boilers',1030,129,1470,710,.60],
  ['roof ridges',280,10,1215,437,.60],
  ['west store',18,214,455,688,.78],
 ]},
];

export const depotReferenceFrames=views.map(view=>view.frame);

async function readRGB(image){
 return image.toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true});
}

// Average RGB error is in 8-bit channel levels. The 95th-percentile patch error
// also catches a missing roof, track or wall that a whole-frame average could hide.
function patchErrors(reference,actual){
 const {width,height,channels}=reference.info;
 assert.equal(channels,3);
 const side=32,errors=[],registered=[];
 let total=0,registeredTotal=0;
 for(let top=0;top<height;top+=side){
  for(let left=0;left<width;left+=side){
   const right=Math.min(width,left+side),bottom=Math.min(height,top+side);
   let error=0;
   const sums=[0,0,0];
   for(let y=top;y<bottom;y++){
    const end=(y*width+right)*channels;
    for(let i=(y*width+left)*channels;i<end;i++){
     const delta=reference.data[i]-actual.data[i];
     error+=Math.abs(delta);
     sums[i%channels]+=delta;
    }
   }
   total+=error;
   const samples=(right-left)*(bottom-top)*channels;
   const patch=sums.reduce((value,sum)=>value+Math.abs(sum),0);
   errors.push(error/samples);registered.push(patch/samples);registeredTotal+=patch;
  }
 }
 errors.sort((a,b)=>a-b);
 registered.sort((a,b)=>a-b);
 const p=Math.ceil(errors.length*.95)-1;
 return {mean:total/(width*height*channels),p95:errors[p],
  registeredMean:registeredTotal/(width*height*channels),registeredP95:registered[p]};
}

// Correlate mean luminance in fixed 32 px cells within each landmark. A new
// brick course or a brighter brass lamp can change individual pixels. Moving
// the arch, gable or piers changes which registered cells contain those forms.
function regionalStructure(reference,actual,[,left,top,right,bottom]){
 const size=32,ref=[],live=[];
 for(let y=top;y+size<=bottom;y+=size){
  for(let x=left;x+size<=right;x+=size){
   let a=0,b=0;
   for(let row=y;row<y+size;row++){
    const start=(row*reference.info.width+x)*3;
    for(let i=start;i<start+size*3;i+=3){
     a+=reference.data[i]*.299+reference.data[i+1]*.587+reference.data[i+2]*.114;
     b+=actual.data[i]*.299+actual.data[i+1]*.587+actual.data[i+2]*.114;
    }
   }
   ref.push(a);live.push(b);
  }
 }
 const mean=values=>values.reduce((sum,value)=>sum+value,0)/values.length;
 const refMean=mean(ref),liveMean=mean(live);
 let covariance=0,refVariance=0,liveVariance=0;
 for(let i=0;i<ref.length;i++){
  const a=ref[i]-refMean,b=live[i]-liveMean;
  covariance+=a*b;refVariance+=a*a;liveVariance+=b*b;
 }
 return covariance/(Math.sqrt(refVariance*liveVariance)||1);
}

export async function checkRemovedDepotLayers(normalFrame,changedFrame){
 // These areas lie inside the painted doors and engine shed at the survey camera.
 // Both must reveal different ground once the corresponding objects are removed.
 for(const [name,left,top,width,height] of [
  ['gate leaves',616,833,71,48],['engine shed',1152,271,158,99],
 ]){
  const region={left,top,width,height};
  const [before,after]=await Promise.all([normalFrame,changedFrame].map(frame=>readRGB(sharp(frame).extract(region))));
  const {mean}=patchErrors(before,after);
  assert(mean>10,name+' stayed visible in the terrain after removal (RGB error '+mean.toFixed(2)+')');
 }
}

export async function checkDepotReferenceViews(directory){
 for(const {frame,reference,density=1,meanLimit,patchLimit,regions} of views){
  const target=await readRGB(sharp(join('docs/qa/reclamation-depot',reference+'.webp')));
  const live=sharp(join(directory,frame+'.png'));
  const {width,height}=await live.metadata();
  assert.equal(width,target.info.width*density,frame+' camera width');
  assert.equal(height,target.info.height*density,frame+' camera height');
  // Compare the two real render paths at the same survey coordinates.
  const registered=await readRGB(density===1?live:live.resize(target.info.width,target.info.height));
  const {mean,p95,registeredMean,registeredP95}=patchErrors(target,registered);
  const metric=frame+': mean RGB error '+mean.toFixed(2)+', 95th-percentile 32 px patch error '+p95.toFixed(2);
  console.log(metric);
  if(!regions){
   // Compare each registered cell of the survey to the finished playable art.
   // A new shingle is allowed to move within its roof. A moved roof, changed
   // grass colour or missing yard feature changes the cell's mean colour.
   console.log(frame+' registered 32 px cell colours: mean '+registeredMean.toFixed(2)+', p95 '+registeredP95.toFixed(2));
   assert(Number(registeredMean.toFixed(1))<=meanLimit&&Number(registeredP95.toFixed(1))<=patchLimit,
    frame+' exceeds registered survey colour tolerance');
   continue;
  }
  for(const region of regions){
   const correlation=regionalStructure(target,registered,region),minimum=region[5];
   console.log(frame+' '+region[0]+' structure '+correlation.toFixed(3));
   assert(correlation>=minimum,frame+' no longer matches the registered '+region[0]);
  }
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 await checkDepotReferenceViews(resolve(process.argv[2]||'.qa/depot-render'));
}
