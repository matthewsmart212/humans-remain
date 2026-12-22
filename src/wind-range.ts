import {drawTerrace} from './wind-terraces';
import {drawSummit} from './wind-summit';
import {drawWindStone} from './wind-peaks';
import {WIND_MASSIF,WIND_SPUR,WIND_DIVIDE,WIND_CUTS,WIND_VERGE,WIND_ACCENTS,WIND_GORGE} from './wind-art';
import type {TerrainView} from './outdoor-terrain';
import type {Placement} from './world-layout';

type Brush=CanvasRenderingContext2D;
type Images=Record<string,HTMLImageElement>;
const granite='placed:'+WIND_SPUR,ice='placed:'+WIND_MASSIF,sky='placed:'+WIND_DIVIDE,gorge='placed:'+WIND_GORGE;
const cuts='placed:'+WIND_CUTS,verge='placed:'+WIND_VERGE,accents='placed:'+WIND_ACCENTS;

// Faces behind the near, climbable shelf, painted north to south. Each row
// gives the western toe, foot elevation, signed width (mirror) and rise.
// Let the far faces recede behind the iron pockets and the two corners
// of the switchback. The climbable ore and tree roots need level ground.
const range:[string,number,number,number,number][]=[

 [ice,-4498,-12804,720,1370],
 [ice,-1508,-12926,-880,1350],
 [granite,-4306,-12276,-623,1120],
 [ice,-1420,-11938,-820,1485],
 [ice,-4330,-11480,682,1290],
 [granite,-1338,-11340,812,1210],
 [granite,-4440,-11010,-584,1080],
 [ice,-1305,-10570,-682,1122],
 [ice,-4405,-10220,639,1130],
 [granite,-4405,-9722,-665,1216],
 [granite,-1270,-9950,586,1046],
 [ice,-4162,-9184,737,1256],
 [ice,-1384,-9310,-1010,1444],
 [ice,-1225,-8510,-1010,1280],
 [granite,-1360,-8729,712,1130],
 [granite,-4385,-8630,-642,1160],
 [ice,-4410,-7870,650,1230],
 [granite,-246,-7800,534,983],
 [granite,-4365,-7230,-658,1180],
 [granite,-285,-6860,-593,970],
 [granite,-4280,-6679,529,986],
 [granite,-236,-5938,412,736],
 [granite,-4240,-6000,-630,960],
];
type Point={x:number;y:number};
function wash(ctx:Brush,x:number,y:number,rx:number,ry:number,fog=false){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,fog?'#cee2edf9':'#101824bf');
 g.addColorStop(.52,fog?'#acc9e4aa':'#10182455');
 g.addColorStop(1,fog?'#95b8d600':'#10182400');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
const ease=(n:number)=>{const v=Math.max(0,Math.min(n,1));return v*v*(3-2*v)};
// The outer shelf is still walkable. Where the player slips between two
// rocks, open the same view of the floor as the foreground crags do.
function cover(player:Point,x:number,y:number,w:number,h:number){
 const side=Math.min(player.x-x,x+w-player.x);
 const end=Math.min(y-player.y,player.y+h-y);
 return 1-.88*ease((Math.min(side,end)+22)/125);
}
export function drawWindRange(ctx:Brush,imgs:Images,v:TerrainView,player?:Point,time=0,night=0,storm=0){
 if(v.y> -5900||v.x>340||v.x+v.width< -4500)return;
 if(imgs[sky]&&v.y< -12889&&v.y+v.height> -14200){
  ctx.save();
  if(player)ctx.globalAlpha*=1-.86*ease((-player.y-12995)/246);
  wash(ctx,-2640,-13433,1830,478,true);
  drawSummit(ctx,imgs[sky],v,time,night,storm,{massif:imgs[ice],spur:imgs[granite],gorge:imgs[gorge]});
  ctx.restore();
 }
 for(const [art,x,y,width,h] of range){
  const w=Math.abs(width),im=imgs[art];
  if(!im||v.y>y+h*.05||v.x>x+w*1.08||v.y+v.height<y-h||v.x+v.width<x-w*.08)continue;
  ctx.save();
  if(player)ctx.globalAlpha*=cover(player,x,y,w,h);
  wash(ctx,x+w*.5,y-h*.165,w*.55,h*.19);
  ctx.globalAlpha*=.962-.09*storm;
  if(width<0){ctx.translate(x+w,0);ctx.scale(-1,1)}
  drawWindStone(ctx,im,art===ice?'massif':'spur',y,width<0?0:x,y-h,w,h);
  ctx.restore();
 }
}

// Keep the centre of the stair tread on the old footfall. The broken
// shoulders continue into the seams lit by the terrain colour field.
const flights:Record<string,[number,number,number]>={
 'wind-ridge-2358-5734':[0,768,147],
 'wind-ridge-2446-6392':[0,-875,186],
 'wind-ridge-2475-7856':[0,890,164],
 'wind-ridge-2881-8394':[1,-874,180],
 'wind-ridge-2842-9570':[1,786,168],
 'wind-ridge-2867-9822':[1,-742,149],
 'wind-ridge-2609-10688':[1,-789,155],
 'wind-ridge-2451-11015':[2,816,137],
 'wind-ridge-2367-11836':[2,-884,171],
 'wind-ridge-2940-12273':[2,711,144],
 'wind-ridge-2971-12461':[2,-664,148],
 'wind-ridge-2770-12778':[2,681,146],
};
export function hasWindCut(p:Placement,imgs:Images){
 return !!imgs[cuts]&&Object.hasOwn(flights,p.id);
}
// Centre and pitch of the painted steps in each climate row. Ease the
// actor and its shadow onto each flat and across each riser. Position
// drives the phase in both directions, even when the player stops.
const treads=[[85,21],[95,23],[88,23]];
export function windTreadOffset(steps:Placement[],imgs:Images,player:Point){
 for(const p of steps){
  const dx=(player.x-p.x)/p.scale,dy=(player.y-p.y)/p.scale;
  if(Math.abs(dx)>210||Math.abs(dy)>210||p.flipY||!hasWindCut(p,imgs))continue;
  const [row,width,h]=flights[p.id];
  const angle=(((p.rotation??0)+540)%360-180)*.7*Math.PI/180;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const across=dx*cos+dy*sin;
  const v=.88+(dy*cos-dx*sin+sin*across*.65)/h;
  const weight=ease((.086-Math.abs(across/width))/.04)*ease((v-.19)/.13)*ease((.92-v)/.12);
  if(!weight)continue;
  const [middle,pitch]=treads[row];
  const phase=(v*172-middle)*Math.PI*2/pitch;
  return -Math.sin(phase)*weight*p.scale*h/172*pitch/(2*Math.PI);
 }
 return 0;
}
// The sheet has a straight lower edge. Bend its ends back into the hill
// and let the ground show through between the outcrops. Keep the worn
// treads (around column 362) sharp right down to the path.
function cutMesh(row:number,rake:number){
 const positions:Point[]=[],uv:Point[]=[],colors:Float32Array[]=[],indices:number[]=[];
 const cols=32,rows=10;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i/cols,v=j/rows,x=u-.435,side=Math.abs(x);
  const bank=ease((side-.07)/.12);
  const end=ease((side-.14)/.36);
  const fault=.06*Math.sin(31*u+row)+.042*Math.cos(57*u-row);
  const lip=.145+bank*(.10+fault)+.17*end;
  const foot=.93-bank*(.13+fault)-.13*end;
  const opacity=ease((v-lip+.08)/.25)*ease((foot-v+.05)/.23)*(1-.96*end);
  // Level the treads across the path while the shoulders follow the ridge.
  const rise=rake*x*(1-ease((side-.075)/.21));
  positions.push({x,y:v-.88+bank*fault*.65-end*.26-rise});
  uv.push({x:u*832,y:(row+v)*172});
  colors.push(new Float32Array([1,1,1,opacity]));
  if(i&&j){
   const k=positions.length-1;
   indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
 }
 return {positions,uv,colors,indices,immutable:true as const,rake};
}
const meshes=new Map<string,ReturnType<typeof cutMesh>>();
type CutBrush=Brush&{drawTexturedMesh?:(im:HTMLImageElement,mesh:Omit<ReturnType<typeof cutMesh>,'rake'>)=>void};

// Overlap the seam with loose material on the downhill side. The scree
// thins towards the path and gives way to drifts above Lantern Fold.
function bank(ctx:Brush,imgs:Images,w:number,h:number,side:number,snow:boolean,large:boolean){
 ctx.save();
 ctx.scale(side,1);
 const extent=w*(side<0?.38:.47);
 ctx.save();
 ctx.globalAlpha*=.38;
 wash(ctx,extent*.61,-h*.14,extent*.67,h*.46);
 ctx.restore();
 const rubble=imgs[verge];
 if(rubble){
  ctx.save();ctx.translate(extent*(large?.71:.82),-h*(large?.64:.45));
  ctx.rotate(large?.11:-.19);
  const span=large?383:265;
  if(snow)ctx.scale(-1,1);
  ctx.globalAlpha*=large?.78:.63;
  ctx.drawImage(rubble,snow?416:0,0,416,160,-span*.38,-span*.21,span,span*.36);
  ctx.restore();
 }
 ctx.restore();
}
function scree(ctx:Brush,imgs:Images,w:number,h:number,side:number,snow:boolean,large:boolean){
 const rubble=imgs[verge],chips=imgs[accents];
 ctx.save();ctx.scale(side,1);
 if(rubble&&!snow&&large){
  ctx.drawImage(rubble,832,side<0?0:80,192,80,w*.298,-h*.43,146,61);
 }
 if(chips){
  const size=large?204:158;
  ctx.translate(w*.085,-h*(large?.084:.14));ctx.rotate(large?-.13:.07);
  ctx.globalAlpha*=large?.93:.77;
  ctx.drawImage(chips,snow?240:0,0,240,snow?82:86,0,-size*.17,size,size*.34);
 }
 ctx.restore();
}
export function drawWindCut(ctx:CutBrush,p:Placement,imgs:Images){
 if(!hasWindCut(p,imgs))return false;
 const [row,width,h]=flights[p.id],w=Math.abs(width);
 const a=(((p.rotation??0)+540)%360-180)*Math.PI/180;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-a*.3);
 drawTerrace(ctx,p,imgs,row,h);
 ctx.scale(width<0?-p.scale:p.scale,p.scale);
 const snow=p.y< -9300,largeLeft=a>0;
 bank(ctx,imgs,w,h,-1,snow,largeLeft);
 bank(ctx,imgs,w,h,1,snow,!largeLeft);
 if(ctx.drawTexturedMesh){
  ctx.save();ctx.scale(w,h);
  const rake=Math.sin(a*.7)*width/h*.65;
  let mesh=meshes.get(p.id);
  if(mesh?.rake!==rake){
   mesh=cutMesh(row,rake);
   meshes.set(p.id,mesh);
  }
  ctx.drawTexturedMesh(imgs[cuts],mesh);ctx.restore();
 }else ctx.drawImage(imgs[cuts],0,row*172,832,172,-w*.435,-h*.88,w,h);
 scree(ctx,imgs,w,h,-1,snow,largeLeft);
 scree(ctx,imgs,w,h,1,snow,!largeLeft);
 ctx.restore();
 return true;
}
