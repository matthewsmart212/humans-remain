import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import sharp from 'sharp';

const names=['depot-art-stream','robot-yard-floors','depot-space'];
const {outputFiles}=await build({stdin:{contents:names.map(n=>`export * from './src/${n}';`).join('\n'),
 resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false,logLevel:'error'});
const m=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const images={},waiting=[];
const stream=m.createDepotArtStream(async (sources,priority)=>{
 if(priority==='background')await new Promise(resolve=>waiting.push(resolve));
 for(const key of Object.keys(sources))images[key]={key};
},keys=>keys.forEach(k=>delete images[k]));
const view={...m.yardPoint(818,555),width:180*m.yardUnit,height:174*m.yardUnit,scale:.80};
const expected=Object.keys(m.visibleYardFloorSources(view,0)).filter(k=>k.startsWith('yard-floor-earth-'));
assert(expected.length>0);
const draws=[];
const draw=(override=view)=>{
 draws.length=0;
 m.drawYardFloor({drawImage(image,...args){draws.push({key:image.key,args})}},images,override,'earth');
 return [...draws];
};
try {
 stream.request(true,view);
 await stream.prepareVisible();
 const cold=draw();
 assert(cold.length>0&&cold.every(({key,args})=>key==='yard-floor-earth'&&args.length===8),
  'Pending pages show registered earth overview crops rather than disappearing');
 for(const complete of waiting.splice(0))complete();
 await new Promise(resolve=>setImmediate(resolve));
 const warm=draw();
 assert.deepEqual(warm.map(d=>d.key),expected,'Walking camera uses the restored 4× pages once warm');
 assert.deepEqual(warm.map(d=>d.args.slice(4)),cold.map(d=>d.args.slice(4)),'Cold and warm placements are identical');
 for(const d of warm){
  const coldPatch=cold.find(c=>String(c.args.slice(4))===String(d.args.slice(4)));
  assert.equal(d.args[2],coldPatch.args[2]*4);
  assert.equal(d.args[3],coldPatch.args[3]*4);
 }
 // Zooming out keeps the compact existing overview rather than flooding the texture budget.
 assert.deepEqual(draw({...view,scale:.10}).map(d=>d.key),['yard-floor-earth']);
}finally{stream.dispose()}

const f=JSON.parse(readFileSync('src/robot-yard-floor-pages.json','utf8')).earth;
const root='public/survival/reclamation-robot-yard/';
for(const [col,row,sx,sy] of f.pages){
 const info=await sharp(root+'yard-floor-earth-'+col+'-'+row+'.webp').metadata();
 assert(info.width>=1024+sx&&info.height>=1024+sy,'Full-density walking page '+[col,row]);
}
const bytes=await sharp(root+'yard-floor-earth.webp').metadata();
assert.deepEqual([bytes.width,bytes.height],[f.bounds[2]-f.bounds[0],f.bounds[3]-f.bounds[1]]);
if(process.argv.includes('--compare-reference')){
 const read=async(path,input)=>{
  return sharp(input??path).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 };
 const lum=(buffer,i)=>.2126*buffer[i]+.7152*buffer[i+1]+.0722*buffer[i+2];
 for(const [ix,iy] of [[1,2],[2,2],[3,2],[4,2],[5,2]]){
  const p=root+'yard-floor-earth-'+ix+'-'+iy+'.webp';
  const raw=execFileSync('git',['show','52bef01:'+p],{maxBuffer:8*1024*1024});
  const [{data:a,info},{data:b}]=await Promise.all([read(p),read(null,raw)]);
  let visible=0,stepA=0,stepB=0,meanA=0,meanB=0;
  for(let i=3;i<a.length;i+=4)assert.equal(a[i],b[i],'Factory reference alpha stays pixel-exact');
  for(let y=3;y<info.height-4;y+=3)for(let x=3;x<info.width-4;x+=3){
   const i=(y*info.width+x)*4,j=i+8;
   if(a[i+3]<245||a[j+3]<245)continue;
   const aa=lum(a,i), bb=lum(b,i);
   visible++;meanA+=aa;meanB+=bb;
   stepA+=Math.abs(aa-lum(a,j));stepB+=Math.abs(bb-lum(b,j));
  }
  assert(visible>10000);
  assert(Math.abs(meanA-meanB)/visible<2.0,'Low-frequency earth tonality remains stable');
  assert(stepA>stepB*1.22,'Measured fine earth detail improves');
  const baseSize=raw.length,releaseSize=readFileSync(p).length;
  console.log([ix,iy].join(',')+': detail '+(stepA/stepB).toFixed(2)+'×; '+Math.round(baseSize/1024)+'→'+Math.round(releaseSize/1024)+' KiB; unchanged alpha');
 }
}
console.log('Earth floor remains registered at cold/warm walking zoom and uses compact overview when zoomed out.');
