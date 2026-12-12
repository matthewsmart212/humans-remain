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
export function terraceContacts(ctx:Context,view:YardBox){
 const v=survey(view);
 begin(ctx);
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
 if(!still&&near(v,765,-3,196,71)){
  // Exhaust rises from the two flues, drifts with the same breeze as the
  // foundry and thins before the next wisp passes it.
  add(197,()=>{
   for(const x of [648,869]){
    for(let i=0;i<5;i++){
     const age=(t*.27+i*.2+(x===648?0:.47))%1;
     const drift=age*(31+Math.sin(t*1.4+i)*6);
     const r=8+age*15;
     feather(ctx,x+drift,27-61*age,r*1.22,r,'#8594a0',(.11+night*.06)*Math.sin(age*Math.PI));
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
   feather(ctx,401,409,35,29,ice,(.27+.37*night)*pulse);
   feather(ctx,274,432,26,17,ice,.11+.26*night);
   if(!still){
    // Current travels up the exposed windings, then arcs to one contact.
    const f=(t*.72)%1;
    feather(ctx,401,418-17*f,7,4,'#a6f8ff',.9*Math.sin(f*Math.PI));
    if(f>.76&&f<.92){
     const q=(f-.76)/.16,side=Math.floor(t*.72)%2?-1:1;
     ctx.globalAlpha*=Math.sin(q*Math.PI);
     ctx.strokeStyle='#96edff';ctx.lineWidth=.68;
     ctx.beginPath();ctx.moveTo(401,406);
     for(let i=1;i<=6;i++)ctx.lineTo(401+i*side*2.7,406+Math.sin(5*i+q*10)*1.65+i*.68);
     ctx.stroke();
    }
   }
  });
 }
}
