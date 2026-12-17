import {WIND_GORGE,WIND_ACCENTS} from './wind-art';
import {WIND_PASS_GROUND_BOUNDS as pass,WIND_RIDGE_GROUND_BOUNDS as ridge} from './world-ground';
import {EAST_TERRAIN_SCALE as scale} from './east-approach';
import {HOME_TERRAIN} from './terrain-art';
import type {TerrainView} from './outdoor-terrain';
import type {Placement} from './world-layout';

type Brush=CanvasRenderingContext2D;
const left=(pass.x-HOME_TERRAIN.border)*scale,right=left+ridge.width*scale;
const top=(ridge.y-HOME_TERRAIN.border)*scale,shoulder=(pass.y-HOME_TERRAIN.border)*scale;
const outside=left+pass.width*scale;
const gorge='placed:'+WIND_GORGE,stone='placed:'+WIND_ACCENTS;
const clamp=(v:number)=>Math.max(0,Math.min(v,1));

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
 ctx.restore();
 return true;
}

// A single atlas of low stonework, sorted below walkers and gear. The
// same transform as the parent placement carries the aprons in the editor.
export function windFooting(ctx:Brush,p:Placement,imgs:Record<string,HTMLImageElement>){
 const id=p.assetId;
 if(id!=='wind-steps'&&id!=='wind-post'&&id!=='wind-tent'&&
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
  switch(id){
   case 'wind-steps':{
    const wide=p.y> -8000||p.id==='wind-ridge-2971-12461';
    stamp(high?'pavers':'kerb',1,12,wide?1.15:.85,1,true);
    stamp(snow,-121,-64,reverse ? .7 : .91,5);
    stamp(snow,121,-85,reverse ? .86 : .68,-3,true);
    if(wide)stamp('kerb',0,-120,1.12);
    break;
   }
   case 'wind-post':stamp(snow,4,-1,.44,2,reverse);break;
   case 'wind-tent':
    stamp('kerb',0,21,1.26);
    stamp('scree',-198,5,.78);
    stamp('kerb',227,14,.66,-6);
    break;
   case 'wind-bell':
    stamp('kerb',0,4,1.93);
    stamp('pavers',0,27,1.1);
    stamp('thaw',-164,6,.85);stamp('thaw',162,7,.78,0,true);
    break;
   case 'wind-bench':
    stamp('pavers',14,4,1.28);
    stamp('thaw',152,-16,.67);
    break;
   case 'wind-spring':
    stamp('kerb',45,20,1.29);
    stamp('thaw',-115,0,.64);stamp('thaw',149,-5,.78,0,true);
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
  const size=((p.x+side*5)%7===0 ? .72 : .59)+(side===1 ? .09 : 0);
  ctx.translate(171*side,-21);
  // Face each fan down the slope regardless of the bearing of the pipe.
  ctx.rotate(-(p.rotation??0)*Math.PI/180+.095*side);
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
 const mountain=id==='wind-tooth'||id==='wind-rampart'||id==='wind-scarp';
 const near=ease((-dy-(mountain?b.height*.048:0))/48)*ease((dy+b.height+24)/82);
 const side=ease((b.width*.52+18-Math.abs(dx))/(b.width*.15+24));
 return 1-.72*side*near;
}
