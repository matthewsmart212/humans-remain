import assert from 'node:assert/strict';
import {build} from 'esbuild';

// The combat checks separately drive the actual simulation and CanvasKit.
// Here we can inspect every in-between triangle, including both mirrored views.
const modules=['brute-model','brute-sprites','hound-model','hound-sprites','mechanical-pose','yardkeeper-sprites','depot-raid-state'];
const result=await build({
 stdin:{contents:modules.map(name=>'export * from "./src/'+name+'";').join('\n'),resolveDir:process.cwd()},
 bundle:true,platform:'node',format:'esm',write:false,logLevel:'error',
});
const bundle=Buffer.from(result.outputFiles[0].contents).toString('base64');
const {HOUND:H,BRUTE:B,YARDKEEPER_PRESS:P,...art}=await import('data:text/javascript;base64,'+bundle);
let samples=0,triangles=0;
const testMesh=(pose,cell,description)=>{
 assert.equal(typeof pose,'function',description);
 const image={};
 const context={drawTexturedMesh(texture,mesh){
  assert.equal(texture,image);
  const {positions,uv,indices}=mesh;
  for(let i=0;i<indices.length;i+=3){
   const j=indices[i],k=indices[i+1],l=indices[i+2];
   const a=positions[j],b=positions[k],c=positions[l];
   const area=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);
   const ratio=area/(cell/12)**2;
   assert(ratio>.22&&ratio<1.85,description+' has folded or stretched metal at triangle '+i/3);
   triangles++;
  }
  // Check the registration of markers in both halves of a grid quad. The
  // result must match Skia interpolation, not just the analytic joint curve.
  for(const i of [468,471]){
   const ids=indices.slice(i,i+3),mean=(points,key)=>ids.reduce((n,id)=>n+points[id][key],0)/3;
   const point=art.onPose(pose,mean(uv,'x')-2*cell,mean(uv,'y')-cell,cell);
   assert(Math.abs(point.x-mean(positions,'x'))<1e-8&&Math.abs(point.y-mean(positions,'y'))<1e-8,description);
  }
  samples++;
 }};
 art.drawPose(context,image,2*cell,cell,cell,pose);
};
assert(!art.canPose({},false));
assert(!art.canPose({drawTexturedMesh(){}},true));
assert(!art.canPose({drawTexturedMesh(){}},false,true));
assert.deepEqual(art.onPose(undefined,29,122),{x:29,y:122});
for(const [index,direction] of ['right','down-right','down','down-left','left','up-left','up','up-right'].entries()){
 const angle=index*Math.PI/4;
 const state={direction,angle,since:0,phase:'stalk'};
 const e={id:3,moving:true,walkDistance:0,brute:state,hound:state};
 for(let i=0;i<64;i++){
  const u=i/16;
  e.walkDistance=u*H.stride;
  testMesh(art.houndPose(e,1,art.houndFrame(e,1)),384,'hound gait '+direction);
  e.walkDistance=u*B.stride;
  testMesh(art.brutePose(e,1,art.bruteFrame(e,1)),384,'brute gait '+direction);
  testMesh(art.yardkeeperPose(e,1,art.yardkeeperRow(e,1)),288,'keeper gait '+direction);
 }
 e.moving=false;
 for(const [phase,time] of [['stalk',1],['charge',H.charge],['pounce',H.flight],['bite-windup',H.biteWindup],['bite',H.biteStrike],['recover',H.recovery],['stagger',H.stagger]]){
  Object.assign(state,{phase,last:'pounce'});
  for(let i=0;i<=30;i++){
   const age=time*i/30;
   testMesh(art.houndPose(e,age,art.houndFrame(e,age)),384,'hound '+phase+' '+direction);
  }
 }
 state.phase='bite-windup';
 assert.equal(art.houndFrame(e,H.biteWindup-.01),6);
 state.phase='bite';
 assert.equal(art.houndFrame(e,H.biteContact-.001),6);
 assert.equal(art.houndFrame(e,H.biteContact),7);
 e.siegeTarget=true;state.phase='bite-windup';
 assert.equal(art.houndFrame(e,.31),4);
 assert.equal(art.houndFrame(e,.38),6);
 state.phase='bite';
 assert.equal(art.houndFrame(e,0),7,'A raid bite has no delay after entering strike');
 for(const [phase,duration,keeper] of [['stalk',1,1],['melee-windup',B.meleeWindup,P.windup],['melee-strike',B.meleeStrike,P.strike],['slam-recover',B.recovery,P.recovery],['stagger',B.stagger,B.stagger]]){
  Object.assign(state,{phase,last:'melee'});
  for(let i=0;i<=60;i++){
   const age=duration*i/60,guardian=keeper*i/60;
   testMesh(art.brutePose(e,age,art.bruteFrame(e,age)),384,'brute '+phase+' '+direction);
   testMesh(art.yardkeeperPose(e,guardian,art.yardkeeperRow(e,guardian)),288,'keeper '+phase+' '+direction);
  }
 }
 for(const phase of ['jump-windup','airborne','hook-windup','hook-out','hook-return','pull','hold','crush','release']){
  state.phase=phase;
  assert.equal(art.brutePose(e,.1,art.bruteFrame(e,.1)),undefined,'Fixed grip or warning silhouette '+phase);
 }
}
for(let tick=0;tick<60;tick++)testMesh(art.yardkeeperCollapse(tick/60),288,'keeper collapse');
console.log('PASS: all eight headings, bite and siege contacts, fixed grip and warning keys, reduced motion, '+samples+' poses and '+triangles+' triangles with interpolated lights.');
