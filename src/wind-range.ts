import {WIND_MASSIF,WIND_SPUR,WIND_DIVIDE,WIND_CUTS,WIND_VERGE} from './wind-art';
import type {TerrainView} from './outdoor-terrain';
import type {Placement} from './world-layout';

type Brush=CanvasRenderingContext2D;
type Images=Record<string,HTMLImageElement>;
const granite='placed:'+WIND_SPUR,ice='placed:'+WIND_MASSIF,sky='placed:'+WIND_DIVIDE;
const cuts='placed:'+WIND_CUTS,verge='placed:'+WIND_VERGE;

// Faces behind the near, climbable shelf, painted north to south. Each row
// gives the western toe, foot elevation, signed width (mirror) and rise.
const range:[string,number,number,number,number][]=[

 [ice,-3950,-12974,1010,1410],
 [ice,-1620,-12692,-790,1320],
 [granite,-3990,-12276,-818,1252],
 [ice,-1638,-11938,-820,1485],
 [ice,-4050,-11480,894,1560],
 [granite,-1678,-11340,823,1210],
 [granite,-4280,-11010,-650,1350],
 [ice,-1552,-10570,-812,1272],
 [ice,-4130,-10220,653,1290],
 [granite,-4230,-9722,-838,1266],
 [granite,-1436,-9950,586,1046],
 [ice,-3890,-9184,737,1256],
 [ice,-1694,-9310,-1120,1534],
 [ice,-1225,-8510,-1010,1280],
 [granite,-1780,-8729,782,1330],
 [granite,-4204,-8630,-774,1232],
 [ice,-4255,-7870,658,1230],
 [granite,-626,-7800,690,1180],
 [granite,-4196,-7230,-918,1334],
 [granite,-565,-6860,653,1140],
 [granite,-3810,-6679,-712,986],
 [granite,-1880,-5938,594,624],
 [granite,-3816,-6000,-780,1100],
];
type Point={x:number;y:number};
function wash(ctx:Brush,x:number,y:number,rx:number,ry:number,fog=false){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,fog?'#cee2edf9':'#101824cd');
 g.addColorStop(.52,fog?'#acc9e4aa':'#10182468');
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
export function drawWindRange(ctx:Brush,imgs:Images,v:TerrainView,player?:Point){
 if(v.y> -5900||v.x>340||v.x+v.width< -4500)return;
 if(imgs[sky]&&v.y< -12889&&v.y+v.height> -14200){
  ctx.save();
  if(player)ctx.globalAlpha*=1-.86*ease((-player.y-12995)/246);
  wash(ctx,-2640,-13433,1830,478,true);
  ctx.drawImage(imgs[sky],-3830,-13412,2180,518);
  ctx.restore();
 }
 for(const [art,x,y,width,h] of range){
  const w=Math.abs(width),im=imgs[art];
  if(!im||v.y>y+h*.05||v.x>x+w*1.08||v.y+v.height<y-h||v.x+v.width<x-w*.08)continue;
  ctx.save();
  if(player)ctx.globalAlpha*=cover(player,x,y,w,h);
  wash(ctx,x+w*.5,y-h*.143,w*.58,h*.192);
  if(width<0){ctx.translate(x+w,0);ctx.scale(-1,1)}
  ctx.drawImage(im,width<0?0:x,y-h,w,h);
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
// The first two steps sit on woodland, below the snow shader. Their
// roots disappear into old moss and loose slabs sloping off each end.
function grassyEnds(ctx:Brush,bank:HTMLImageElement,w:number,first:boolean){
 wash(ctx,0,-24,w*.84,121);
 ctx.save();ctx.translate(w*.418,-60);ctx.rotate(first?.12:-.245);
 ctx.drawImage(bank,0,0,416,160,-74,-74,first?283:341,first?109:124);
 if(!first)ctx.drawImage(bank,832,80,192,80,102,-34,132,55);
 ctx.restore();
 ctx.save();ctx.translate(-w*.348,-54);ctx.scale(-1,1);ctx.rotate(first?-.22:.17);
 ctx.drawImage(bank,0,0,416,160,-58,-55,first?318:264,first?129:91);
 if(first)ctx.drawImage(bank,832,0,192,80,21,-6,165,69);
 ctx.restore();
}
export function drawWindCut(ctx:Brush,p:Placement,imgs:Images){
 if(!hasWindCut(p,imgs))return false;
 const [row,width,h]=flights[p.id],w=Math.abs(width);
 const a=((p.rotation??0)+540)%360-180;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-a*.3*Math.PI/180);
 ctx.scale(width<0?-p.scale:p.scale,p.scale);
 if(row===0&&p.y> -6600&&imgs[verge])grassyEnds(ctx,imgs[verge],w,p.y> -5900);
 wash(ctx,w*.036,-h*.222,w*.51,h*.402);
 wash(ctx,0,-h*.07,w*.204,h*.24);
 ctx.drawImage(imgs[cuts],0,row*172,832,172,-w*.435,-h*.88,w,h);
 ctx.restore();
 return true;
}
