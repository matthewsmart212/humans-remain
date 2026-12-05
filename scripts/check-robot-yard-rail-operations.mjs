import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'yard-rail-'));
try{
 const outfile=path.join(temporary,'yard.cjs');
 await build({stdin:{contents:`export * from './src/robot-yard-rail-operations';
 export {yardRailSurvey,yardRailNormal,yardRailGauge} from './src/robot-yard-track';
 export {yardRailTurnoutFrog} from './src/robot-yard-ground';
 export {referenceServiceShuntAt} from './src/robot-yard-service-shunt';
 export {yardPoint,yardUnit} from './src/depot-space';`,resolveDir:process.cwd()},bundle:true,outfile,platform:'node',format:'cjs',logLevel:'error'});
 const {yardRailOperationAt:at,visibleYardRailOperationSources:sources,yardRailOperationDrawables:draws,yardRailMarkersAt:markers,
  yardRailSurvey:survey,yardRailNormal:normalAt,yardRailGauge:gauge,yardRailTurnoutFrog:frog,referenceServiceShuntAt:shunter,yardPoint,yardUnit,yardRailCycleSeconds:cycle}=createRequire(import.meta.url)(outfile);
 const near=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 const approx=(a,b,tolerance)=>assert(Math.abs(a-b)<tolerance,`${a} vs ${b}`);
 const inView=(u,v,w=120,h=120)=>{
  const p=yardPoint(u-w/2,v-h/2);return {...p,width:w*yardUnit,height:h*yardUnit};
 };
 const polygons=survey.map(line=>line.slice(1).map(([x,y],i)=>({x,y,a:line[i][0],b:line[i][1]}))).flat();
 const railDistance=({x,y})=>Math.min(...polygons.map(s=>{
  const dx=s.x-s.a,dy=s.y-s.b,t=Math.min(1,Math.max(0,((x-s.a)*dx+(y-s.b)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(x-s.a-dx*t,y-s.b-dy*t);
 }));
 // Both measured red-stop railhead ends and the old shed threshold are
 // checked independently from the path's nominal centreline.
 for(const [index,expected] of [[0,[[360.1,679.15],[389.7,678.85]]],[1,[[709.3,594.9],[719.3,589.7]]]]){
  const [a,b]=survey[index],n=normalAt(b[0]-a[0],b[1]-a[1],0,index);
  for(const [i,[x,y]] of expected.entries()){
   const sign=i?1:-1;
   assert(near({x:a[0]+n.nx*gauge*.5*sign,y:a[1]+n.ny*gauge*.5*sign},{x,y})<.1);
  }
 }
 const last=survey[0].at(-1),previous=survey[0].at(-2);
 assert(last[0]>=1535&&last[1]===previous[1],'East approach reaches its surveyed map seam with a level tangent');
 assert(frog&&frog.x>990&&frog.x<1120&&frog.y>760&&frog.y<798,'The frog is at the crossing of the real main and siding heads');
 assert(Math.sign(frog.main.y)!==Math.sign(frog.side.y),'Distinct crossing steel directions');
 for(let i=0;i<51;i+=.125){
  const frame=shunter(i);
  assert(frame.frontAxle.u>frame.rearAxle.u&&frame.frontAxle.v>frame.rearAxle.v,'Near axle contacts run forward along the head');
  assert(near({x:frame.u,y:frame.v},{x:frame.frontAxle.u,y:frame.frontAxle.v})<23&&
   near({x:frame.u,y:frame.v},{x:frame.rearAxle.u,y:frame.rearAxle.v})<23,'Engine remains astride both measured near wheels');
 }
 assert.equal(cycle,58);
 for(const [time,phase] of [[0,'load'],[12.99,'load'],[13,'depart'],[29,'outside'],[40,'return'],[58,'load']]){
  assert.equal(at(time).phase,phase);
 }
 assert.deepEqual(at(0),at(cycle));assert.deepEqual(at(0),at(Number.NaN));assert.deepEqual(at(-2),at(56));
 approx(at(0).wagon.x,920,1);
 assert(at(29).wagon.y>1100,'Freight reaches the track outside the compound');
 assert(near(at(0).wagon,at(12).wagon)<1e-8,'The crane has a stationary loading window');
 assert(near(at(29).wagon,at(39).wagon)<1e-8,'The freight dwells at the outside transfer point');
 for(const edge of [13,29,40,58]){
  assert(near(at(edge-.01).wagon,at(edge+.01).wagon)<.05,'No visible jumps at phase boundaries');
  assert(near(at(edge-.01).tractor,at(edge+.01).tractor)<.05,'Tug remains coupled through stops');
 }
 assert.deepEqual(markers(21),{tractor:{end:-1,head:false,parked:false},wagon:{end:1,head:true,parked:false}});
 assert.deepEqual(markers(49),{tractor:{end:-1,head:true,parked:false},wagon:{end:1,head:false,parked:false}});
 assert(markers(35).tractor.parked,'Dwell lights indicate the exterior unloading wait');
 assert(markers(39).tractor.head,'The return lead lights change before the departure from the exterior dock');
 const gateDirections=new Set();
 for(let i=0;i<cycle*30;i++){
  const time=i/30,state=at(time),next=at(time+1/30);
  assert(near(state.wagon,next.wagon)<3.5,'No runaway speed or frame jumps');
  for(const stock of [state.wagon,state.tractor]){
   assert(railDistance(stock)<4,'Vehicle wheelbase chord stays registered to the surveyed rails');
   assert(near(stock,state.wagon)<65,'The two vehicles stay coupled around the switch');
  }
  if(state.wagon.x>1344&&state.wagon.x<1380&&state.wagon.y>817&&state.wagon.y<881)gateDirections.add(state.phase);
  assert(state.cargoDepth>state.cargoAnchor.y,'Cargo has contact depth distinct from its raised deck');
 }
 assert.deepEqual([...gateDirections].sort(),['depart','return'],'Train crosses the actual east opening in both directions');
 assert.deepEqual(sources(inView(230,130)),{},'Does not stream rail stock in a distant corner');
 assert.deepEqual(sources(inView(5000,1000)),{},'Does not stream stock off site');
 const art=sources(inView(920,696));assert.equal(Object.keys(art).length,5);
 const [imageKey,motorKey,paintAngle,paintSide,paintRear]=Object.keys(art);
 const commands=[];
 const ctx=new Proxy({},{get:(_,method)=>method==='createRadialGradient'?()=>({addColorStop(){}}):(...args)=>commands.push([method,...args]),set:()=>true});
 assert.equal(draws(ctx,{},inView(920,696),0).length,0,'Wait for artwork instead of a missing sprite');
 assert.equal(draws(ctx,{[imageKey]:{}},inView(5000,1000),0).length,0);
 const angle={kind:'angle'},side={kind:'side'},rear={kind:'rear'},marker={kind:'original-painted-lens'};
 const assets={[imageKey]:{},[motorKey]:marker,[paintAngle]:angle,[paintSide]:side,[paintRear]:rear};
 const yard=draws(ctx,assets,inView(920,696,240,240),0);assert.equal(yard.length,2);
 for(const render of yard)render.draw();
 assert.equal(commands.filter(([m])=>m==='drawImage').length,13);
 assert(commands.some(([method,image])=>method==='drawImage'&&image===rear),'Powered cart uses a real painted casing');
 assert(commands.some(([method,image])=>method==='drawImage'&&image===marker),'Original rail steel and painted lights are present');
 for(const [seconds,expected] of [[21,angle],[49,rear]]){
  commands.length=0;
  const gate=draws(ctx,assets,inView(1353,850,240,340),seconds);
  assert.equal(gate.length,2,'Both vehicles reach the actual east gate');
  for(const draw of gate)draw.draw();
  assert(commands.some(([method,image])=>method==='drawImage'&&image===expected),'Painted direction at gate: '+seconds);
 }
 for(const [,a,b,c,d,e,f] of commands.filter(([m])=>m==='transform')){
  assert([a,b,c,d,e,f].every(Number.isFinite));assert(Math.abs(a*d-b*c)>1e-7,'No projected surface collapses at the transfer pose');
 }
 const outside=draws(ctx,{[imageKey]:{}},inView(1500,1150,220,240),30);
 assert.equal(outside.length,2,'Track outside the shell still shows both vehicles');
 console.log('yard rail: surveyed turnout/east gate, steady coupled travel, reversible markers, stationary transfer, wrap and rendering passed');
}finally{fs.rmSync(temporary,{recursive:true,force:true})}
