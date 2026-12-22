import {nightStrength} from './camp-lighting';
import {activeTreeChop,treeGrowthScale} from './tree-chopping';
import {WIND_ACCENTS,WIND_ROTOR} from './wind-art';
import {ASSET_BY_ID,assetImageKey} from './world-assets';
import type {World} from './survival-engine';
import type {Placement} from './world-layout';

type Box={x:number;y:number;width:number;height:number};
type Brush=CanvasRenderingContext2D&{
 drawDepotShadow?:(image:HTMLImageElement,bounds:Box,crop:undefined,opacity:number)=>void;
};
type Images=Record<string,HTMLImageElement>;
const stone=assetImageKey(WIND_ACCENTS);
const fixtures=new Set(['wind-pump','wind-tank','wind-bell','wind-post','wind-bench','wind-tent','wind-spring','wind-cairn']);
const props=new Set(['wind-slab','wind-pipe','wind-satchel','wind-cart','art_hq_supply_bundle',
 'art_hq_boots','art_hq_field_shelf','smallholding-watering-can','art_wooden_loot_chest']);
export const windRotorAngle=(time:number)=>time*.83+.15*Math.sin(time*1.6);

// Match the camp sun, including the narrowing of the shade in fog. Project
// the painted cutouts into the ground plane with the existing Skia tint pass.
// The sail casts the very same pose as the one turning above the tower.
function cast(ctx:Brush,p:Placement,b:Box,w:World,imgs:Images,time:number){
 const shade=ctx.drawDepotShadow;
 const daylight=(1-nightStrength(w))*(1-.65*Math.max(w.weather?.rain??0,w.weather?.fog??0));
 if(!shade||daylight<.01)return;
 const source=ASSET_BY_ID.get(p.assetId)?.image;
 const image=source&&imgs[assetImageKey(source)];
 if(!image)return;
 const r=(p.rotation??0)*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
 const dx=(.32*c+.22*s)*(p.flipX?-1:1),dy=(.22*c-.32*s)*(p.flipY?-1:1);
 const alpha=ctx.globalAlpha*.24*daylight;
 ctx.save();ctx.translate(p.x,p.y);ctx.transform(1,0,-dx,-dy,0,0);
 const x=b.x-p.x,y=b.y-p.y;
 shade.call(ctx,image,{x,y,width:b.width,height:b.height},undefined,alpha);
 if(p.assetId==='wind-pump'){
  const wheel=imgs[assetImageKey(WIND_ROTOR)];
  if(wheel){
   ctx.translate(x+b.width*.505,y+b.height*.35);
   ctx.scale(b.width/550,b.height/788*.93);
   if(w.progression?.windPass?.pump)ctx.rotate(windRotorAngle(time));
   shade.call(ctx,wheel,{x:-267,y:-275,width:534,height:550},undefined,alpha);
  }
 }
 ctx.restore();
}

// All contacts use the same unit paint as the mountain skirts.
function shade(ctx:Brush,x:number,y:number,rx:number,ry:number,opacity:number,r=0){
 ctx.save();ctx.translate(x,y);if(r)ctx.rotate(r);ctx.scale(rx,ry);ctx.globalAlpha*=opacity;
 const paint=ctx.createRadialGradient(0,0,0,0,0,1);
 paint.addColorStop(0,'#121a22cd');paint.addColorStop(.62,'#121a2259');paint.addColorStop(1,'#121a2200');
 ctx.fillStyle=paint;ctx.fillRect(-1,-1,2,2);
 ctx.restore();
}

// Paired wheel furrows splay apart at the wreck. Follow the broken rim
// with a gouge and a few splinters. Keep the child's scarf unobscured.
function wheelRuts(ctx:Brush){
 ctx.save();
 for(const [width,color] of [[18,'#281d1344'],[7,'#251e1873'],[2,'#c6a46879']] as const){
  ctx.lineWidth=width;ctx.strokeStyle=color;
  if(width===2)ctx.translate(3,3);
  ctx.beginPath();
  ctx.moveTo(-68,-78);ctx.quadraticCurveTo(-75,-45,-61,0);
  ctx.moveTo(-58,9);ctx.quadraticCurveTo(-54,27,-42,46);
  ctx.moveTo(-36,54);ctx.quadraticCurveTo(-29,66,-16,77);
  ctx.moveTo(-5,90);ctx.lineTo(3,96);
  ctx.moveTo(75,-52);ctx.lineTo(59,-20);ctx.lineTo(57,-6);
  ctx.moveTo(58,2);ctx.quadraticCurveTo(62,17,71,29);
  ctx.moveTo(72,34);ctx.lineTo(89,52);
  ctx.moveTo(98,62);ctx.lineTo(123,83);
  ctx.stroke();
 }
 ctx.restore();
 ctx.beginPath();ctx.moveTo(96,-47);ctx.lineTo(119,-59);ctx.moveTo(110,-35);ctx.lineTo(124,-36);
 ctx.moveTo(127,-47);ctx.lineTo(135,-54);ctx.moveTo(97,-21);ctx.lineTo(101,-25);
 ctx.lineWidth=5;ctx.strokeStyle='#351e13';ctx.stroke();
 ctx.lineWidth=2;ctx.strokeStyle='#b4864d';ctx.stroke();
 ctx.beginPath();ctx.moveTo(56,33);ctx.lineTo(63,31);ctx.moveTo(67,38);ctx.lineTo(70,34);
 ctx.moveTo(-36,32);ctx.lineTo(-31,33);ctx.moveTo(-49,16);ctx.lineTo(-45,14);
 ctx.moveTo(-55,50);ctx.lineTo(-47,48);ctx.moveTo(80,24);ctx.lineTo(86,25);
 ctx.lineWidth=6;ctx.strokeStyle='#281d13b3';ctx.stroke();
 ctx.lineWidth=3;ctx.strokeStyle='#896944c9';ctx.stroke();
}

// Windward guy ropes run out from beneath the eaves. The peg, lashing
// and scuff in the dirt are a single flat detail behind the walker.
function guy(ctx:Brush,direction:number,x:number,y:number){
 ctx.save();ctx.translate(x,y);ctx.scale(direction,1);
 shade(ctx,4,0,32,10,.80);
 for(const [weight,paint] of [[5,'#2e2119'],[2,'#cc9f69']] as const){
  ctx.lineWidth=weight;ctx.strokeStyle=paint;
  ctx.beginPath();ctx.moveTo(-148,-188);ctx.lineTo(-3,-13);
  ctx.lineTo(8,-12);ctx.lineTo(3,-6);ctx.lineTo(-5,-7);ctx.stroke();
 }
 ctx.lineWidth=9;ctx.strokeStyle='#241b1a';
 ctx.beginPath();ctx.moveTo(0,1);ctx.lineTo(6,-21);ctx.stroke();
 ctx.lineWidth=5;ctx.strokeStyle='#936949';ctx.stroke();
 ctx.lineWidth=2;ctx.strokeStyle='#e1b575';
 ctx.beginPath();ctx.moveTo(-3,-10);ctx.lineTo(7,-8);ctx.moveTo(2,-19);ctx.lineTo(9,-18);ctx.stroke();
 ctx.restore();
}

function roots(ctx:Brush,p:Placement,imgs:Images,b:Box,w:World){
 const growth=treeGrowthScale(w,activeTreeChop(w,p.id));
 if(growth<.05)return;
 const bank=imgs[stone],snow=p.y< -9400;
 const fir=p.assetId==='wind-fir';
 const width=b.width*growth;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(width,width);
 shade(ctx,.025,-.014,fir?.32:.37,.109,.56);
 // Sheltered earth shows through the snow on the lee side of the trunk.
 // Use irregular gaps so neighbouring roots never read as a row of rocks.
 if(bank&&Math.abs(p.x)%5<3){
  if(p.y%2===0)ctx.scale(-1,1);
  ctx.globalAlpha*=.89;
  ctx.drawImage(bank,snow?240:0,0,240,snow?82:86,-.35,-.102,.44,.146);
 }
 ctx.restore();
}

// Small drifts cross the toes of the uprights. Keep the centre open for
// the crank, camp entrance, water bucket and passage under the bell.
// Signed widths turn the painted tufts towards the sheltered side.
const toes:Record<string,[number,number,number][]>={
 'wind-bell':[[-174,-1,108],[145,-2,-84]],
 'wind-tent':[[-186,-5,84],[182,-3,-115]],
 'wind-cart':[[-83,-78,55],[83,-45,-41]],
 'wind-pump':[[-140,3,116],[136,4,-91]],
 'wind-tank':[[-112,1,76],[127,-4,-111]],
 'wind-bench':[[-79,2,47],[85,2,-39],[151,-5,66]],
 'wind-spring':[[-75,-8,108],[108,-18,-48]],
};
export function drawWindFootingEdges(ctx:Brush,p:Placement,imgs:Images){
 const im=imgs[stone],points=toes[p.assetId];
 if(!im||!points)return;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
 const snow=p.y< -9050;
 for(const [x,y,width] of points){
  ctx.save();ctx.translate(x,y);ctx.scale(width,Math.abs(width));
  ctx.drawImage(im,snow?240:0,0,240,snow?82:86,-.5,-.17,1,.26);
  ctx.restore();
 }
 ctx.restore();
}

/** Sorted above the stone aprons but below all actors. The caller applies
 * the placement's rotation, mirroring and any canopy transparency. */
export function windContacts(ctx:Brush,p:Placement,imgs:Images,b:Box,w:World,time:number){
 const id=p.assetId;
 if(id==='wind-fir'||id==='wind-spruce')return ()=>roots(ctx,p,imgs,b,w);
 // A broken lip of frost follows the two lobes of the runoff. Leave the
 // actual water surface clear for reflections, footsteps and splashes.
 if(id==='art_puddle_lobed'&&p.y< -9400){
  const ice=imgs[stone];
  if(!ice)return;
  return ()=>{
   ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width,b.height);
   ctx.drawImage(ice,240,0,240,82,.24,.065,.43,.17);
   ctx.drawImage(ice,240,0,240,82,.39,.69,.36,.14);
   ctx.restore();
  };
 }
 const fixture=fixtures.has(id);
 if(!fixture&&!props.has(id)&&!id.startsWith('smallholding-fence-'))return;
 return ()=>{
  if(fixture)cast(ctx,p,b,w,imgs,w.weather?.reducedMotion?0:time);
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.scale,p.scale);
  const width=b.width/p.scale;
  switch(id){
   case 'wind-pipe':
    shade(ctx,4,-31,226,44,.74);
    shade(ctx,3,-21,172,15,.66);
    break;
   case 'wind-slab':
    shade(ctx,8,-44,278,71,.4);
    break;
   case 'wind-cart':
    wheelRuts(ctx);
    shade(ctx,4,-71,134,46,.71,.19);
    shade(ctx,-64,-76,44,15,.86);
    shade(ctx,83,-43,45,14,.75,-.37);
    break;
   case 'wind-post':
    shade(ctx,2,-4,49,12,.79);
    break;
   case 'wind-pump':
    shade(ctx,5,-4,186,33,.94);
    break;
   case 'wind-tank':
    shade(ctx,-102,-2,66,25,.92);
    shade(ctx,109,-2,66,25,.92);
    break;
   case 'wind-tent':
    guy(ctx,-1,-251,12);guy(ctx,1,239,18);
    shade(ctx,4,-6,258,43,.80);
    shade(ctx,-181,-10,55,22,.84);
    shade(ctx,182,-11,64,19,.87);
    break;
   case 'wind-spring':
    shade(ctx,9,-23,166,52,.84);
    shade(ctx,81,-2,44,14,.91);
    break;
   case 'wind-bell':
    shade(ctx,-136,-11,91,28,.92);
    shade(ctx,138,-11,91,28,.92);
    break;
   case 'wind-bench':
    shade(ctx,-72,0,38,13,.99);
    shade(ctx,73,0,38,13,.99);
    if(p.id===id)shade(ctx,151,-7,39,12,.94);
    break;
   case 'art_hq_field_shelf':{
    const footing=imgs[stone];
    if(footing)ctx.drawImage(footing,240,90,240,80,-86,-23,183,58);
    shade(ctx,1,-5,width*.65,18,.83);
    break;
   }
   case 'smallholding-fence-back':case 'smallholding-fence-side':
   case 'smallholding-fence-front':case 'smallholding-fence-gate':case 'smallholding-fence-shoulder':{
    // The fence sprites have 17 units of side padding and 98 above/below.
    const dx=width-34,dy=b.height/p.scale-98;
    const footing=imgs[stone],snow=p.y< -9350;
    if(footing){
     ctx.drawImage(footing,snow?240:0,0,240,snow?82:86,-dx*.5-32,-dy*.5-14,63,21);
     if(id!=='smallholding-fence-back'||p.x%3===0)
      ctx.drawImage(footing,snow?240:0,0,240,snow?82:86,dx*.5-27,dy*.5-10,50,16);
    }
    shade(ctx,6,7,Math.hypot(dx,dy)*.67,22,.34,Math.atan2(dy,dx));
    shade(ctx,-dx*.5,-dy*.5,26,10,.72);
    shade(ctx,dx*.5,dy*.5,26,10,.72);
    break;
   }
   default:shade(ctx,3,-width*.037,width*.64,width*.18,.71);
  }
  ctx.restore();
 };
}
