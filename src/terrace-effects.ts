import {depotAccessReady} from './depot-gates';
import {nightStrength} from './camp-lighting';
import {yardPoint,yardUnit} from './depot-space';
import {stairLamps,worksLamps} from './robot-yard-works-lighting';
import {terraceCycle} from './terrace-cycle';
import {drawHallView} from './terrace-hall';
import {STEP,type World} from './survival-engine';
import {type YardBox} from './yard-shell-art';
import frames from './robot-yard-overview.json';

type Context=CanvasRenderingContext2D;
type Art=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
const origin=yardPoint(0,0);
const survey=(v:YardBox)=>({
 x:(v.x-origin.x)/yardUnit,y:(v.y-origin.y)/yardUnit,
 width:v.width/yardUnit,height:v.height/yardUnit,
});
function near(v:YardBox,x:number,y:number,w:number,h=w){
 return x+w>v.x&&y+h>v.y&&x-w<v.x+v.width&&y-h<v.y+v.height;
}
function begin(ctx:Context){
 ctx.save();ctx.translate(origin.x,origin.y);ctx.scale(yardUnit,yardUnit);
}

// Normalised gradient coordinates keep the Skia paint cache small even when
// the geometry moves. Screen preserves the grain of lit stone and ironwork.
const ink='#080d19',amber='#ffa236',orange='#ff5e0c',ice='#50d9ff';
function feather(ctx:Context,x:number,y:number,rx:number,ry:number,tint:string,alpha:number){
 if(alpha<.003)return;
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 ctx.globalAlpha*=Math.min(1,alpha);
 ctx.globalCompositeOperation=tint===ink?'source-over':'screen';
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,tint);g.addColorStop(.29,tint+'b0');g.addColorStop(.66,tint+'36');g.addColorStop(1,tint+'00');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

// A broad contact band sits beneath the traced footings. Smaller contacts
// ground the open doors, freestanding struts, lower belt and stacked crates.
const contacts=[
 [352,230,112,24],[271,231,26,8],[757,214,310,32],[649,222,47,10],[868,222,47,10],
 [1126,228,116,19],[308,478,226,30],[172,486,45,9],[477,484,46,11],
 [1050,470,187,36],[1049,502,108,13],[1342,497,120,19],[1199,481,46,11],
 [912,782,110,22],[1192,782,78,19],[994,817,36,9],[222,840,52,10],[1147,891,54,10],
];
// The yard's flush fittings stay in the same cached ground picture as the
// cobbles. Keep traffic, light spill and scan beams above every insert.
const aprons=[
 [758,226,173,45], // Hall threshold
 [312,483,253,47], // salvage inspection lane
 [920,774,222,74], // stamp and takeoff
 [1195,765,125,47], // crane foundation, short of the rail
 [1336,494,203,43], // lift service grille
 [716,918,186,46], // inside gate
];
const crests=[[731,834,158,77],[753,454,107,51]];
function platework(ctx:Context,v:YardBox,sheet:HTMLImageElement){
 for(const group of [aprons,crests])for(const [x,y,w,h] of group){
  if(!near(v,x,y,w*.59,h*.76))continue;
  feather(ctx,x,y+3,w*.7,h*.93,ink,.95);
  ctx.save();ctx.globalAlpha*=group===crests?.91:.83;
  if(group===crests)ctx.drawImage(sheet,0,0,702,340,x-w/2,y-h/2,w,h);
  else ctx.drawImage(sheet,0,346,760,281,x-w/2,y-h/2,w,h);
  ctx.restore();
 }
}

// Light broken across individual wet stones with a narrow, irregular core.
function spill(ctx:Context,x:number,y:number,size:number,colour:string,power:number){
 feather(ctx,x,y,size,size*.87,colour,power*.52);
 ctx.save();ctx.globalCompositeOperation='screen';ctx.fillStyle=colour;
 for(let i=0;i<7;i++){
  const f=i/7,offset=Math.sin(x+i*9.3);
  ctx.globalAlpha=power*(1-f)*(.19+.22*offset*offset);
  ctx.fillRect(x-size*(.18+.07*offset),y+size*(f-.2),size*(.36+.13*offset),1.6);
 }
 ctx.restore();
}
const servicePipes=[[189,564,122],[556,564,98],[877,564,72],[1250,565,134]];
function steam(ctx:Context,x:number,y:number,t:number,sign:number){
 const p=(t%6)/1.7;
 if(p>=1)return;
 for(let i=0;i<6;i++){
  const age=p*1.48-i*.095;
  if(age<=0||age>=1)continue;
  const r=2+age*16;
  feather(ctx,x+sign*(age*27+Math.sin(age*9+i)*3),y-age*age*40,r*1.35,r,'#bde5ec',.4*Math.sin(age*Math.PI));
 }
}

export function terraceContacts(ctx:Context,view:YardBox,images:Art){
 const v=survey(view);
 begin(ctx);
 if(images.terraceIronwork)platework(ctx,v,images.terraceIronwork);
 for(const [x,y,rx,ry] of contacts)if(near(v,x,y,rx,ry))feather(ctx,x,y,rx,ry,ink,ry>15?.68:.87);
 if(near(v,1024,612,124,135)){
  ctx.save();ctx.translate(1061,615);ctx.rotate(.515);
  feather(ctx,0,0,28,142,ink,.57);ctx.restore();
 }
 ctx.restore();
}

export function terraceReflections(ctx:Context,w:World,view:YardBox){
 const v=survey(view),night=nightStrength(w);
 const t=w.weather?.reducedMotion?0:w.tick*STEP;
 begin(ctx);
 for(const [x,y] of crests)if(near(v,x,y,90,60)){
  const pulse=.48+.17*Math.sin(t*2.3);
  const alarm=w.yardScan?.locked||w.middleScan?.locked;
  const span=x===731?34:23;
  for(const side of [-1,1])for(const d of [-1,1]){
   feather(ctx,x+side*span,y+d*span*.74,17,11,alarm?'#ff2813':ice,pulse);
  }
 }
 for(const [x,y,span,colour] of [[543,224,37,amber],[757,238,46,ice],[908,225,33,amber],
  [387,241,37,amber],[273,492,29,ice],[395,493,31,ice],[1059,499,47,orange],
  [1118,236,23,ice],[877,792,32,amber]] as const){
  if(near(v,x,y,span,span))spill(ctx,x,y,span,colour,.45+.32*night);
 }
 if(near(v,758,233,201,83)){
  // The two receding rows of lights continue out of the open hall.
  for(const side of [-1,1]){
   ctx.save();ctx.translate(758+side*60,220);ctx.transform(1,0,side*.37,1,0,0);
   feather(ctx,0,8,36,61,amber,.16+night*.38);
   feather(ctx,0,2,17,23,'#ffce62',.18+night*.23);ctx.restore();
  }
  feather(ctx,758,235,91,53,amber,.035+.11*night);
 }
 if(near(v,1038,470,170,102)){
  const melt=w.weather?.reducedMotion?0:terraceCycle(w).foundry;
  const tap=Math.max(0,Math.min(1,(melt-5.35)*2.8,(7.8-melt)*2.7));
  const fire=.9+.065*Math.sin(t*6.6)+.035*Math.sin(t*10);
  feather(ctx,1068,489,100,48,orange,(.075+.2*night+.19*tap)*fire);
  feather(ctx,941,468,31,19,amber,.17+.15*night);
 }
 if(near(v,341,472,257,91)){
  feather(ctx,287,480,117,36,amber,.06+.21*night);
  feather(ctx,403,477,48,27,ice,(.043+.08*night)*(1+.14*Math.sin(t*4)));
 }
 if(near(v,1116,232,100,42))feather(ctx,1117,229,68,32,amber,.05+.21*night);
 if(near(v,380,224,91,48))feather(ctx,387,231,72,32,amber,.045+.14*night);
 if(near(v,1347,944,135,91)){
  const clear=depotAccessReady(w,'depot-rail');
  for(const [x,y] of [[1295,967],[1391,931]]){
   feather(ctx,x,y,32,13,ink,.78);
   feather(ctx,x,y+5,51,30,clear?'#21f59b':'#ff3414',.10+night*.34);
  }
 }
 if(near(v,898,752,104,76)){
  const stroke=terraceCycle(w).press;
  const hit=w.weather?.reducedMotion?0:Math.max(0,1-Math.abs(stroke-1.1)*4);
  feather(ctx,893,782,75,23,amber,.035+.12*night+.18*hit);
 }
 for(const [x,y] of stairLamps)if(near(v,x,y,67)){
  feather(ctx,x,y+7,64,32,amber,.055+.27*night);
 }
 ctx.restore();
}

// Re-use the bearing, glass dial and lantern crops from the wall manifolds.
function bearing(ctx:Context,sheet:HTMLImageElement,x:number,y:number,r:number,angle:number,dial=false){
 ctx.save();ctx.translate(x,y);
 ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.clip();
 ctx.rotate(angle);
 if(dial)ctx.drawImage(sheet,191,638,76,76,-r,-r,2*r,2*r);
 else ctx.drawImage(sheet,333,672,123,123,-r,-r,2*r,2*r);
 ctx.restore();
}

function workLight(ctx:Context,sheet:HTMLImageElement,x:number,y:number,n:number){
 ctx.drawImage(sheet,164,846,80,88,x-6,y-7,12,14);
 lamp(ctx,x,y,n,.76);
}

function lamp(ctx:Context,x:number,y:number,n:number,r=1){
 feather(ctx,x,y,30*r,32*r,amber,.14+.39*n);
 feather(ctx,x,y,8*r,10*r,'#ffe9a1',.42+.46*n);
}
// Copy the cast brass lantern from the pit railing. A left and right
// edge silhouette removes the railing without clipping the cap or finial.
const ironLamp=[[42,40],[49,32],[58,32],[64,41],[61,49],[84,65],[81,75],[76,108],[78,115],[63,126],[68,133],[66,149],[39,149],[37,132],[44,124],[27,114],[27,108],[23,78],[21,66],[45,49]];
function stairLight(ctx:Context,images:Art,x:number,y:number,n:number){
 const image=images['robot-yard:terrace-foundry'],atlas=images.robotYardOverview;
 if(!image&&!atlas)return;
 feather(ctx,x,y+1,13,5,ink,.91);
 ctx.save();ctx.translate(x,y+2);ctx.scale(.263,.263);ctx.translate(-53,-149);
 ctx.beginPath();
 for(const [i,[u,v]] of ironLamp.entries())if(!i)ctx.moveTo(u,v);else ctx.lineTo(u,v);
 ctx.closePath();ctx.clip();
 if(image)ctx.drawImage(image,1235,536,110,163,0,0,110,163);
 else{
  const [u,v,w,h]=frames['robot-yard:terrace-foundry'];
  ctx.drawImage(atlas,u+1235*w/1868,v+536*h/776,110*w/1868,163*h/776,0,0,110,163);
 }
 ctx.restore();
 lamp(ctx,x,y-12,n,1.06);
}

// Each emission belongs to the depth of its fixture, so in front of a
// building the character still occludes both lamp glass and reflected light.
export function addTerraceEffects(ctx:Context,images:Art,w:World,view:YardBox,draws:Draw[]){
 const v=survey(view),night=nightStrength(w),still=!!w.weather?.reducedMotion;
 const t=still?0:w.tick*STEP;
 function add(depth:number,draw:()=>void){
  draws.push({y:origin.y+depth*yardUnit,draw:()=>{begin(ctx);draw();ctx.restore()}});
 }
 for(const [x,y] of stairLamps)if(near(v,x,y,57))add(y+1,()=>stairLight(ctx,images,x,y,night));
 for(const [x,y] of worksLamps)if(near(v,x,y,39)){
  const depth=y<200?209:y<360?441:459;
  add(depth,()=>lamp(ctx,x,y,night*(.956+.044*Math.sin(t*2.8+x))));
 }
 const iron=images.terraceIronwork;
 const cycle=terraceCycle(w);
 const alert=w.yardScan?.locked||w.middleScan?.locked;
 for(const [x,y,width] of servicePipes){
  if(!iron||!near(v,x,y,width*.75,59))continue;
  add(600,()=>{
   const height=width*.38;
   feather(ctx,x,y+2,width*.65,height*.76,ink,.77);
   ctx.drawImage(iron,0,635,785,301,x-width/2,y-height/2,width,height);
   for(const side of [-1,1])lamp(ctx,x+side*width*.238,y+height*.32,night,.65);
   if(!still)steam(ctx,x+width*.44,y-4,t+x,1);
  });
 }
 if(near(v,755,142,260,114))add(203,()=>{
  for(const x of [632,884]){
   feather(ctx,x,106,38,30,ice,.33+.17*night);
   for(const dx of [-8,8])feather(ctx,x+dx,106,9,12,'#70ecff',.52+.12*Math.sin(t*2.2));
  }
  // Both tower alarms are visible at the head of the stairs.
  const alarm=alert?.68+.32*Math.cos(t*8):.24;
  feather(ctx,758,94,alert?69:31,alert?62:26,'#ff3013',alarm);
  for(const x of [543,908,974])feather(ctx,x,173,31,38,amber,.25+.33*night);
 });
 if(near(v,1119,181,72,66))add(206,()=>{
  const flash=still?0:Math.max(0,1-Math.abs(cycle.t%12-4.83)*3);
  feather(ctx,1124,197,22,15,ice,.18+.74*flash);
  feather(ctx,1119,165,22,29,amber,.28+.2*night);
 });
 if(near(v,307,375,34))add(442,()=>{
  // Turn the geared drive above the workbench inside its fixed collar.
  const source=images['robot-yard:terrace-salvage'];
  if(!source||still)return;
  ctx.save();ctx.translate(306.6,374.6);ctx.scale(1,.995);
  ctx.beginPath();ctx.arc(0,0,19.8,0,Math.PI*2);ctx.clip();
  ctx.rotate(t*.68);ctx.drawImage(source,542,197,115,116,-20.73,-20.83,41.46,41.66);ctx.restore();
 });
 if(iron&&near(v,894,692,100,110))add(780,()=>{
  const pressure=still?0:Math.max(0,1-Math.abs(cycle.press-1.07)*1.3);
  bearing(ctx,iron,888,654,12,pressure*2.15-1.1,true);
  workLight(ctx,iron,860,669,night);
  workLight(ctx,iron,916,669,night);
  if(!still&&cycle.press>1.17&&cycle.press<2.87)steam(ctx,912,645,cycle.press-1.17,1);
 });
 if(iron&&near(v,1192,694,77,98))add(786,()=>{
  const turn=still?0:Math.max(0,Math.min(1,(cycle.press-3.6)/1.75,(8-cycle.press)/1.3));
  bearing(ctx,iron,1201,619,10,turn*3.14);
  workLight(ctx,iron,1200,702,night);
  workLight(ctx,iron,1256,677,night);
  feather(ctx,1189,753,34,19,amber,.14+.31*night);
 });
 if(iron&&near(v,1025,356,168,109))add(452,()=>{
  // The chimney bleeds off pressure as a mould starts filling.
  const pour=Math.max(0,Math.min(1,(cycle.foundry-5.45)*3,(7.68-cycle.foundry)*3));
  bearing(ctx,iron,1047,359,10,still?0:pour*1.45-.9,true);
  if(!still&&cycle.foundry>5.48)steam(ctx,1084,310,cycle.foundry-5.48,-1);
  feather(ctx,1035,422,87,57,orange,.19+.13*night+.12*pour);
  feather(ctx,1085,465,45,39,orange,.1+.47*pour);
 });
 if(near(v,1145,867,60,35))add(895,()=>{
  for(const x of [1132,1164])feather(ctx,x,x===1132?869:875,13,8,ice,.46+.15*Math.cos(t*2));
 });
 if(!still&&near(v,765,-3,196,71)){
  // Exhaust rises from the two flues, drifts with the same breeze as the
  // foundry and thins before the next wisp passes it.
  add(197,()=>{
   for(const x of [646,870]){
    for(let i=0;i<5;i++){
     const age=(t*.27+i*.2+(x===646?0:.47))%1;
     const drift=age*(31+Math.sin(t*1.4+i)*6);
     const r=8+age*15;
     feather(ctx,x+drift,13-61*age,r*1.22,r,'#8594a0',(.11+night*.06)*Math.sin(age*Math.PI));
    }
   }
  });
 }
 if(near(v,760,136,293,160)){
  // Just behind the actor reaching the doorway, immediately over the hall.
  if(near(v,758,170,82,56))add(177,()=>drawHallView(ctx,images,w,v.x+v.width/2,t,night));
  add(202,()=>{
   const warm=.14+.39*night;
   for(const x of [540,903,964])feather(ctx,x,175,20,37,amber,warm);
   for(const x of [539,898])feather(ctx,x,x===539?137:118,35,18,amber,warm*.78);
   for(const x of [715,803])feather(ctx,x,64,35,22,amber,warm*.63);
   for(const side of [-1,1]){
    for(const d of images.terraceHallView?[48]:[48,33,24,17,12]){
     const x=758+side*d;
     feather(ctx,x,167-d*.23,d*.29,d*.39,'#ffc35a',.23+.37*night);
    }
   }
   feather(ctx,758,202,86,25,amber,.035+.12*night);
   feather(ctx,758,98,13,13,'#ff5223',.22+.2*night+.09*Math.sin(t*1.6));
  });
 }
 if(near(v,391,136,77,58))add(208,()=>feather(ctx,388,134,57,25,amber,.11+.3*night));
 if(near(v,310,415,241,116)){
  add(441,()=>{
   feather(ctx,121,420,19,35,amber,.18+.39*night);
   const pulse=.74+.16*Math.sin(t*3.14)+.1*Math.sin(t*7.85);
   feather(ctx,395,413,35,29,ice,(.27+.37*night)*pulse);
   feather(ctx,274,432,26,17,ice,.11+.26*night);
   if(!still){
    // Current travels up the exposed windings, then arcs to one contact.
    const f=(t*.72)%1;
    feather(ctx,395,420-19*f,7,4,'#a6f8ff',.9*Math.sin(f*Math.PI));
    if(f>.76&&f<.92){
     const q=(f-.76)/.16,side=Math.floor(t*.72)%2?-1:1;
     ctx.globalAlpha*=Math.sin(q*Math.PI);
     ctx.strokeStyle='#96edff';ctx.lineWidth=.68;
     ctx.beginPath();ctx.moveTo(395,410);
     for(let i=1;i<=6;i++)ctx.lineTo(395+i*side*2.7,410+Math.sin(5*i+q*10)*1.65+i*.68);
     ctx.stroke();
    }
   }
  });
 }
}
