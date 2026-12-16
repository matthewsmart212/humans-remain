// Exercise the same UVs, deformations and contact timing used by native Skia.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';

const temp=mkdtempSync(join(tmpdir(),'prey-animation-'));
try{
 const modules=['survival-engine','prey-rig','prey-motion','prey-renderer','deer-art','chicken-art','rabbit-art'];
 const contents=modules.map(name=>"export * from './src/"+name+"';").join('\n');
 const outfile=join(temp,'prey.cjs');
 await build({stdin:{contents,resolveDir:process.cwd()},platform:'node',format:'cjs',bundle:true,outfile});
 const g=createRequire(import.meta.url)(outfile);
 let samples=0;
 const largest={chicken:0,rabbit:0,doe:0,stag:0};
 // Sample each painted silhouette immediately before and after a frame
 // change. Barycentric weights follow the same triangle split as Skia.
 function centre(pixels,cell,mesh,f){
  const n=Math.sqrt(mesh.positions.length),startX=f%4*cell,startY=Math.floor(f/4)*cell;
  let sumX=0,sumY=0,count=0;
  for(let y=0;y<cell;y+=2)for(let x=0;x<cell;x+=2){
   if(pixels[((startY+y)*cell*4+startX+x)*4+3]<86)continue;
   const u=x*(n-1)/(cell-1),v=y*(n-1)/(cell-1),i=Math.floor(v)*n+Math.floor(u);
   const l=u%1,h=v%1,lower=l+h<=1;
   const a=mesh.positions[lower?i:i+n+1],b=mesh.positions[i+1],c=mesh.positions[i+n];
   const wb=lower?l:1-h,wc=lower?h:1-l,wa=1-wb-wc;
   sumX+=a.x*wa+b.x*wb+c.x*wc;sumY+=a.y*wa+b.y*wb+c.y*wc;count++;
  }
  return [sumX/count,sumY/count];
 }
 for(const kind of ['chicken','rabbit','doe','stag'])for(const direction of Object.keys(g.DIRECTION_ANGLES)){
  const deer=kind==='doe'||kind==='stag',key=deer?'DEER':kind.toUpperCase();
  const scale=deer?g.DEER_SCALE[kind]:g[key+'_SCALE'],cell=g[key+'_CELL'],anchor=g[key+'_ANCHOR'];
  const a={hp:32,x:0,y:0,moving:false};
  const m={direction,distance:0,since:0,state:'idle',seed:3};
  if(deer)Object.assign(m,{kind,stride:0});if(kind==='rabbit')m.hop=0;
  const view=deer?g.deerView(kind,direction):g[kind+'View'](direction);
  if(!view.mirror){
   const file='public'+g[key+'_IMAGES'][view.key];
   const pixels=await sharp(file).ensureAlpha().raw().toBuffer();
   for(const state of ['walk','run'])for(let slot=0;slot<4;slot++){
    const centres=[-.0001,.0001].map(offset=>{
     const motion={...m,state,[kind==='rabbit'?'hop':'stride']:(slot+.5)/4+offset};
     const frame=g.preyFrame({...a,moving:true},motion,0),pose=g.preyPose(motion,frame,0,scale);
     return centre(pixels,cell,g.preyMesh(motion,pose,cell),frame);
    });
    const jump=scale*Math.hypot(centres[0][0]-centres[1][0],centres[0][1]-centres[1][1]);
    assert(jump<2,kind+' '+direction+' frame '+slot+' jumped '+jump);
    largest[kind]=Math.max(largest[kind],+jump.toFixed(2));
   }
  }
  const frames=new Set();
  function sample(t){
   const f=g.preyFrame(a,m,t),p=g.preyPose(m,f,t,scale);
   const {uv,positions,indices}=g.preyMesh(m,p,cell);
   const x=f%4*cell,y=Math.floor(f/4)*cell;
   for(const q of uv)assert(q.x>x&&q.x<x+cell&&q.y>y&&q.y<y+cell,'Remain within one painted cell');
   for(let i=0;i<indices.length;i+=3){
    const A=positions[indices[i]],B=positions[indices[i+1]],C=positions[indices[i+2]];
    const area=(B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x);
    if(!(area>0))assert.fail('Folded triangle '+JSON.stringify({kind,direction,t,f,area,i,p}));
   }
   frames.add(f);samples++;
   return p;
  }
  for(const state of ['idle','peck']){
   m.state=state;
   for(let tick=0;tick<260;tick++)sample(tick/60);
  }
  a.moving=true;
  for(const state of ['walk','run']){
   m.state=state;
   const start=g.preyStride(m),dist=g.strideLength(m)/64;
   for(let i=0;i<66;i++){
    const x=a.x;a.x+=dist;
    g.advancePreyStride(m,a,x,a.y,dist,i/60);
    assert(Math.abs(g.preyStride(m)-start-(i+1)/64)<1e-7,'A gait change preserves the phase');
    sample(i/60);
   }
  }
  assert(m.footfall.x<a.x&&m.footfall.dx===1,'The last contact stays on the ground');
  if(kind==='stag'){
   m.retaliation={phase:'charge',since:0,angle:g.DIRECTION_ANGLES[direction]};
   for(let i=0;i<64;i++){m.stride=i/64;sample(i/60)}
   a.moving=false;m.retaliation.phase='warn';for(let i=0;i<33;i++)sample(i/60);
   delete m.retaliation;
  }
  a.moving=false;m.hitAt=0;
  for(let i=0;i<13;i++)sample(i/60);
  a.hp=0;m.deadAt=0;
  for(let i=0;i<60;i++)sample(i/60);
  assert.equal(frames.size,16,kind+' '+direction+' all painted exposures');
  const calls=[];
  const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},ellipse(){},fill(){},translate(){},scale(){},
   drawTexturedMesh(){calls.push('mesh')},drawImage(){calls.push('atlas')}};
  const before=JSON.stringify(m);
  for(const reduced of [false,true])g.drawPrey(ctx,{},a,m,.1,13,cell,anchor,scale,false,reduced,false);
  assert.deepEqual(calls,['mesh','atlas']);
  assert.equal(JSON.stringify(m),before,'Drawing cannot change the simulation');
 }
 console.log('Maximum centroid discontinuity in world pixels',largest);
 console.log('PASS',samples,'poses across chicken, rabbit, doe and stag in eight directions');
}finally{rmSync(temp,{recursive:true,force:true})}
