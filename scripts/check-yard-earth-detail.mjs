import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import sharp from 'sharp';

const names=['depot-art-stream','depot-renderer','yard-shell-art','robot-yard-floors','depot-space'];
const {outputFiles}=await build({stdin:{contents:names.map(n=>`export * from './src/${n}';`).join('\n'),
 resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false,logLevel:'error'});
const m=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
// The current terrace combines paving and earth in the wall survey. Straddle
// both tile seams so a one-texel overlap or a missing page is observable.
const view={...m.yardPoint(700,440),width:180*m.yardUnit,height:174*m.yardUnit,scale:.80};
const tiles=m.yardTiles.filter(t=>m.yardOverlaps(view,t.bounds));
assert.equal(tiles.length,4);
assert.equal(m.yardPixelsPerUnit,3);
const sizes={};
for(const tile of [m.yardOverview,...m.yardTiles]){
 const {width,height}=await sharp('public'+tile.url).metadata();
 assert.deepEqual([width,height],tile===m.yardOverview?[1536,1024]:[tile.encodedWidth,tile.encodedHeight],tile.key);
 sizes[tile.key]={key:tile.key,width,height};
}
const images={},waiting=[];
const stream=m.createDepotArtStream(async (sources,priority)=>{
 if(priority==='background')await new Promise(resolve=>waiting.push(resolve));
 for(const [key,url] of Object.entries(sources))if(key in sizes){
  assert.equal(url,m.yardImageSources[key]);
  images[key]=sizes[key];
 }
},keys=>keys.forEach(k=>delete images[k]));
const render=viewport=>{
 const draws=[];
 const ctx=new Proxy({
  requestDepotArtwork:stream.request,
  drawImage({key},...args){draws.push({key,args})},
  createRadialGradient:()=>({addColorStop(){}}),
  createLinearGradient:()=>({addColorStop(){}}),
 },{get:(obj,key)=>obj[key]??(()=>{})});
 ctx.drawDepotGroundPicture=(region,art,draw)=>draw(ctx,art,region);
 m.drawDepotGround(ctx,images,{layout:{},tick:0,yardResidents:[]},viewport);
 return draws;
};
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b);
function registered({key,args},tile){
 const [sx,sy,sw,sh,x,y,w,h]=args,unit=m.yardUnit/(tile?m.yardPixelsPerUnit:1);
 assert(sw>0&&sh>0&&sx>=0&&sy>=0&&sx+sw<=sizes[key].width+1e-7&&sy+sh<=sizes[key].height+1e-7);
 near(x,m.yardBounds.x+(sx+(tile?tile.x-tile.sourceX:0))*unit);
 near(y,m.yardBounds.y+(sy+(tile?tile.y-tile.sourceY:0))*unit);
 near(w,sw*unit);
 near(h,sh*unit);
}
try{
 render(view); // Renderer requests the overview and nearby pages through its normal hook.
 await stream.prepareVisible();
 const cold=render(view);
 assert.deepEqual(cold.map(d=>d.key),tiles.map(()=>m.yardOverview.key));
 for(const complete of waiting.splice(0))complete();
 await new Promise(resolve=>setImmediate(resolve));
 const warm=render(view);
 assert.deepEqual(warm.map(d=>d.key),tiles.map(t=>t.key));
 for(const [i,tile] of tiles.entries()){
  registered(cold[i]);
  registered(warm[i],tile);
  const [x,y,w,h]=cold[i].args.slice(4),[u,v,r,s]=warm[i].args.slice(4);
  near(x+w,u+r);
  near(y+h,v+s);
  // Adjacent pages use the first shared pixel at their left and upper edges.
  near(x-u,tile.bounds.x>view.x?m.yardUnit/3:0);
  near(y-v,tile.bounds.y>view.y?m.yardUnit/3:0);
 }
 const map=render({...view,scale:.1});
 assert.deepEqual(map.map(d=>d.key),[m.yardOverview.key]);
 registered(map[0]);
}finally{stream.dispose()}

// The retained 4× earth pages have their own renderer, separate from the
// terrace stream. Check that their original crops and full density survive.
{
 const images={};
 const view={...m.yardPoint(818,555),width:180*m.yardUnit,height:174*m.yardUnit,scale:.80};
 const expected=Object.keys(m.visibleYardFloorSources(view,0)).filter(k=>k.startsWith('yard-floor-earth-'));
 assert(expected.length>0);
 const draws=[];
 const draw=(override=view)=>{
  draws.length=0;
  m.drawYardFloor({drawImage(image,...args){draws.push({key:image.key,args})}},images,override,'earth');
  return [...draws];
 };
 for(const key of Object.keys(m.visibleYardFloorOverviews(view,0)))images[key]={key};
 const cold=draw();
 assert(cold.length>0&&cold.every(({key,args})=>key==='yard-floor-earth'&&args.length===8),
  'Pending pages show registered earth overview crops rather than disappearing');
 for(const key of Object.keys(m.visibleYardFloorSources(view,0)))images[key]={key};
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
}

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
console.log('Terrace ground and legacy earth pages stay registered across walking detail swaps and map zoom.');
