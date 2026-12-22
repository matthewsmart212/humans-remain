import {hasWindCut} from './wind-range';
import {drawWindStone,windCrag,windSkyline} from './wind-peaks';
import {WIND_GORGE,WIND_WALL,WIND_VERGE,WIND_ACCENTS} from './wind-art';
import {WIND_PASS_GROUND_BOUNDS as pass,WIND_RIDGE_GROUND_BOUNDS as ridge} from './world-ground';
import {EAST_TERRAIN_SCALE as scale} from './east-approach';
import {HOME_TERRAIN} from './terrain-art';
import type {TerrainView} from './outdoor-terrain';
import type {Placement} from './world-layout';

type Brush=CanvasRenderingContext2D;
const left=(pass.x-HOME_TERRAIN.border)*scale,right=left+ridge.width*scale;
const top=(ridge.y-HOME_TERRAIN.border)*scale,shoulder=(pass.y-HOME_TERRAIN.border)*scale;
const outside=left+pass.width*scale;
const cliff='placed:'+WIND_WALL,verge='placed:'+WIND_VERGE;
const gorge='placed:'+WIND_GORGE,stone='placed:'+WIND_ACCENTS;
const clamp=(v:number)=>Math.max(0,Math.min(v,1));

// Painted strata hang from the terrain in world space. The broken ends
// overlap under the individual crags. Leave the bell's distant vista open.
const westWall=[
 [-330,1100,354], [496,860,259], [1124,1210,327], [2070,841,302],
 [2620,1124,377], [3486,996,294], [4260,1308,324], [5318,1024,282], [6140,838,332],
];
const eastWall=[
 [-394,1200,373], [572,1136,294], [1428,818,279], [2030,1377,369],
 [3142,946,293], [3908,903,338],
];
// The ore pocket opens onto a second, lower shelf further east.
const lowerWall=[[4640,1120,345],[5540,820,278],[6160,942,302]];
function ledge(ctx:Brush,image:HTMLImageElement,v:TerrainView,edge:number,sign:number,panels:number[][]){
 if(v.x>edge+420||v.x+v.width<edge-420)return;
 ctx.save();ctx.translate(edge,top);ctx.scale(sign,1);
 for(const [offset,h,w] of panels){
  if(top+offset+h<v.y||top+offset>v.y+v.height)continue;
  drawWindStone(ctx,image,'wall',top+offset+h,-102,offset,w+42,h);
 }
 ctx.restore();
}

// Far below the walkable shelf. The camera crosses the valley much more
// slowly than the near crags. Leave enough image for the entire bell pan.
export function drawWindValley(ctx:Brush,imgs:Record<string,HTMLImageElement>,v:TerrainView){
 const {x,y,width:w,height:h}=v;
 if(y> -6360||x>outside+900||x+w<left-900||y+h<top-980)return false;
 const edge=y<shoulder+100?right:outside;
 if(x>=left+100&&x+w<=edge-100&&y>=top+100)return false;
 const image=imgs[gorge];
 if(!image)return false;
 const cx=x+w*.5,cy=y+h*.5;
 const amount=clamp((-cy-6200)/920)*clamp((1250-cx)/1060)*clamp((cx+5310)/1040);
 if(!amount)return false;
 const width=Math.max(2320,w+780,h*1.5+1340),height=width/1.5;
 // Keep the field of view fixed on the world even when the lens widens.
 const dx=Math.max(-375,Math.min(375,(cx+2550)*.15));
 const dy=Math.max(-430,Math.min(430,(cy+10230)*.115));
 ctx.save();
 // Shade only the exposed border. There is no valley to draw under
 // the opaque centre of the map, even when the camera is over a ledge.
 ctx.beginPath();
 ctx.moveTo(left-8000,top-8000);
 ctx.lineTo(left+8000,top-8000);
 ctx.lineTo(left+8000,shoulder+3900);
 ctx.lineTo(outside-100,shoulder+3900);
 ctx.lineTo(outside-100,shoulder+100);
 ctx.lineTo(right-100,shoulder+100);
 ctx.lineTo(right-100,top+100);
 ctx.lineTo(left+100,top+100);
 ctx.lineTo(left+100,shoulder+3900);
 ctx.lineTo(left-8000,shoulder+3900);
 ctx.closePath();ctx.clip();
 ctx.globalAlpha*=amount;
 ctx.drawImage(image,cx-width*.5-dx,cy-height*.5-dy,width,height);
 const wall=imgs[cliff];
 if(wall){
  ctx.globalAlpha*=.95;
  ledge(ctx,wall,v,left,-1,westWall);
  ledge(ctx,wall,v,right,1,eastWall);
  ledge(ctx,wall,v,outside,1,lowerWall);
 }
 ctx.restore();
 return true;
}

// Use a unit gradient for both kinds of ground contact. Only the transform
// changes, so all placements can share a cached paint.
function contact(ctx:Brush,x:number,y:number,rx:number,ry:number){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 const shade=ctx.createRadialGradient(0,0,0,0,0,1);
 shade.addColorStop(0,'#121a22cd');shade.addColorStop(.62,'#121a2259');shade.addColorStop(1,'#121a2200');
 ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

// Loose rock fans run under the toes of the solid crags. Draw these with
// the terrain so walking behind a peak never makes its footprint disappear.
function rockFan(ctx:Brush,p:Placement,img:HTMLImageElement,size:number){
 const fan=p.y< -8910?'drift':'fan',large=size>500*p.scale,turn=(Math.abs(p.y)%9-4)*.028;
 // The outboard edge drops into the gorge. Keep the snow on the shelf.
 const west=p.x-size*.55<left,east=p.x+size*.55>right&&p.y<shoulder;
 const inward=west?1:east?-1:0;
 const mirror=inward!==0&&((inward===1)!==!!p.flipX);
 const ledgeSpace=west?(p.x-left)/size:east?(right-p.x)/size:1;
 const width=Math.min(large?.84:.94,.56+Math.max(0,ledgeSpace));
 return ()=>{
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(size,size);
  if(mirror)ctx.scale(-1,1);
  contact(ctx,inward?-.15:.025,-.083,inward?.5:.666,.257);
  ctx.rotate(turn);
  drawWindStone(ctx,img,fan,p.y,-.59,-.157,width,.252);
  if(large&&!inward){
   ctx.scale(-1,1);ctx.rotate(turn-.13);
   drawWindStone(ctx,img,fan,p.y,-.61,-.164,.62,.224);
  }
  ctx.restore();
 };
}

// A single atlas of low stonework, sorted below walkers and gear. The
// same transform as the parent placement carries the aprons in the editor.
export function windFooting(ctx:Brush,p:Placement,imgs:Record<string,HTMLImageElement>,b:Box){
 const id=p.assetId,bank=imgs[verge];
 if(id==='wind-steps'&&hasWindCut(p,imgs))return;
 // Loose stones on the highest shelf must stay on the landward face.
 if(windCrag(id)&&p.y< -13200)return;
 if(windCrag(id))return bank&&rockFan(ctx,p,bank,b.width);
 if(id==='art_scenery_hollow_birch_log'){
  return ()=>{
   ctx.save();ctx.translate(b.x+b.width*.51,b.y+b.height*.73);
   ctx.rotate(.426);
   contact(ctx,0,0,b.width*.59,b.height*.235);
   ctx.restore();
  };
 }
 if(id==='smallholding-kindling')return ()=>contact(ctx,p.x,p.y-b.height*.08,b.width*.6,b.height*.31);
 if(id==='wind-pools'){
  if(!bank)return;
  return ()=>{
   ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
   ctx.drawImage(bank,832,0,192,80,-294,-96,129,54);
   ctx.drawImage(bank,832,80,192,80,162,-255,103,43);
   ctx.restore();
  };
 }
 if(id!=='wind-steps'&&id!=='wind-post'&&id!=='wind-tent'&&id!=='wind-cairn'&&
    id!=='wind-cart'&&id!=='wind-tank'&&id!=='wind-pump'&&
    id!=='wind-bell'&&id!=='wind-bench'&&id!=='wind-spring')return;
 const im=imgs[stone];
 if(!im)return;
 const high=p.y< -9500;
 const snow=high?'thaw':'scree';
 const reverse=p.x%3===0;
 return ()=>{
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
  const stamp=(name:keyof typeof insets,x:number,y:number,s:number,r=0,flip=false)=>{
   const [u,v,h]=insets[name];
   ctx.save();ctx.translate(x,y);
   if(r)ctx.rotate(r*Math.PI/180);
   ctx.scale(flip?-s:s,s);
   ctx.drawImage(im,u,v,240,h,-120,-h*.59,240,h);
   ctx.restore();
  };
  const flowers=(x:number,y:number,w:number,purple=false)=>{
   if(bank)ctx.drawImage(bank,832,purple?0:80,192,80,x-w/2,y-w*.27,w,w*80/192);
  };
  switch(id){
   case 'wind-steps':{
    const wide=p.y> -8000||p.id==='wind-ridge-2971-12461';
    stamp(high?'pavers':'kerb',1,12,wide?1.15:.85,1,true);
    stamp(snow,-121,-64,reverse ? .7 : .91,5);
    stamp(snow,121,-85,reverse ? .86 : .68,-3,true);
    if(wide)stamp('kerb',0,-120,1.12);
    if(!high&&p.y> -7000)flowers(reverse?142:-145,-36,112);
    if(p.id==='wind-ridge-2451-11015')flowers(164,-102,136,true);
    break;
   }
   // Rest the uneven bases on broken stone, keeping the entrance
   // to the spring and the open ground between the pump legs clear.
   case 'wind-cairn':stamp(snow,reverse?12:-10,-2,high?.53:.43,reverse?6:-4,reverse);break;
   case 'wind-cart':
    stamp('scree',-84,-69,.51,16,true);
    stamp('scree',82,-45,.28,-22);
    break;
   case 'wind-tank':
    stamp('kerb',-5,0,1.21);
    stamp('thaw',118,-3,.58,-9,true);
    stamp('scree',-99,3,.46);
    break;
   case 'wind-pump':
    stamp('scree',-168,-7,.71,7);
    stamp('scree',156,-12,.62,-5,true);
    break;
   case 'wind-post':
    stamp(snow,reverse?-15:7,-1,.34+Math.abs(p.y%7)*.037,reverse?6:-3,reverse);
    break;
   case 'wind-tent':
    stamp('kerb',-26,8,1.15);
    stamp('thaw',-198,5,.78);
    stamp('kerb',198,12,.53,-6);
    stamp('thaw',211,-12,.55,-12,true);
    flowers(-219,-26,86);
    break;
   case 'wind-bell':
    stamp('thaw',-217,-17,1.04,-12,true);
    stamp('thaw',206,-14,1.2,9);
    stamp('kerb',0,4,1.93);
    stamp('pavers',0,27,1.1);
    flowers(208,-14,116,true);
    stamp('thaw',-164,6,.85);stamp('thaw',162,7,.78,0,true);
    break;
   case 'wind-bench':
    stamp('pavers',-9,4,1.25);
    stamp('thaw',144,-5,.72);
    stamp('thaw',-79,3,.50,-12);
    break;
   case 'wind-spring':
    stamp('pavers',6,7,1.1);
    stamp('thaw',-123,4,.64);stamp('thaw',137,-5,.71,0,true);
  }
  ctx.restore();
 };
}
const insets={scree:[0,0,86],thaw:[240,0,82],kerb:[0,90,48],pavers:[240,90,80]} as const;

// Unlike the stone foundations, the loose fans cover the actual ends of
// the buried conduit. Keep the centre and bolted collars exposed.
export function drawPipeBanks(ctx:Brush,p:Placement,imgs:Record<string,HTMLImageElement>){
 const im=imgs[stone];
 if(!im)return;
 const snow=p.y< -9400;
 const [u,v,h]=insets[snow?'thaw':'scree'];
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
 for(const side of [-1,1]){
  ctx.save();
  const size=.53+Math.abs((p.x+side*5)%7)*.036;
  ctx.translate((148+Math.abs(p.y+side*6)%18)*side,-32);
  // Face each fan down the slope regardless of the bearing of the pipe.
  ctx.rotate(-(p.rotation??0)*Math.PI/180+.16*side);
  ctx.scale(side*size,size);
  ctx.drawImage(im,u,v,240,h,-100,-h*.52,240,h);
  ctx.restore();
 }
 ctx.restore();
}

// Cover comes in smoothly across the moving sails and high canopies.
// Only the local survivor opens a gap. A distant co-op player never
// makes the whole mountainside fade in and out.
type Point={x:number;y:number};
type Box={x:number;y:number;width:number;height:number};
const ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)};
export function windCover(p:Placement,b:Box,player:Point){
 const id=p.assetId;
 const dx=player.x-(b.x+b.width*.5),dy=player.y-p.y;
 if(dy>=0||dy<=-b.height-36||Math.abs(dx)>b.width*.61+55||p.rotation||p.flipY)return 1;
 if(id==='wind-pump'){
  const hub=player.y-50-b.y-.35*b.height;
  const sail=ease((.60*b.width-Math.hypot(dx,hub))/(.18*b.width));
  const frame=ease((.33*b.width-Math.abs(dx))/(.12*b.width))*ease(1+hub/(.22*b.height));
  return 1-.78*Math.max(sail,frame)*ease(-dy/72);
 }
 if(id==='wind-post'){
  const pole=p.flipX?2*b.x+b.width-p.x:p.x;
  return 1-.68*ease((56-Math.abs(player.x-pole))/30)*ease(-dy/28)*ease((dy+b.height-20)/60);
 }
 const mountain=windCrag(id);
 const crest=mountain?b.y+b.height*windSkyline(p,.5+dx/b.width):p.y-b.height;
 const near=ease((-dy-(mountain?b.height*.035:0))/48)*ease((player.y-crest+24)/82);
 const side=ease((b.width*.52+18-Math.abs(dx))/(b.width*.15+24));
 return 1-.72*side*near;
}
