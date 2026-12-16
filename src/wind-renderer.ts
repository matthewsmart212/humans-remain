import {drawActorGroundShadow} from './actor-ground-shadow';
import type {LightViewport,CampLight} from './lighting-model';
import type {World} from './survival-engine';
import {WIND_ROTOR,WIND_LAMP} from './wind-art';
import {assetImageKey} from './world-assets';
import {placementArtPoint,type Placement,type WorldLayout} from './world-layout';

// Match the lamp mounts in normalized sprite coordinates, including editor transforms.
const mounts:Record<string,[number,number,number]>={
 'wind-post':[.095,.366,425], 'wind-pump':[.505,.35,435],
 'wind-tent':[.277,.57,380], 'wind-tank':[.174,.475,335],
};
const posts=new WeakMap<WorldLayout,Placement[]>();
export function windLights(layout:WorldLayout,view:LightViewport):CampLight[]{
 let lamps=posts.get(layout);
 if(!lamps){
  lamps=layout.items.filter(p=>Object.hasOwn(mounts,p.assetId));
  posts.set(layout,lamps);
 }
 const out:CampLight[]=[];
 for(const p of lamps){
  const [u,v,r]=mounts[p.assetId];
  const radius=r*p.scale;
  if(p.x+radius*2<view.x||p.y+radius<view.y||p.x-radius*2>view.x+view.width||p.y-radius*3>view.y+view.height)continue;
  const {x,y}=placementArtPoint(p,u,v);
  if(x+radius>=view.x&&y+radius>=view.y&&x-radius<=view.x+view.width&&y-radius<=view.y+view.height)
   out.push({x,y,radius,strength:.96});
 }
 return out;
}

type Box={x:number;y:number;width:number;height:number};
export function drawWindFixture(ctx:CanvasRenderingContext2D,w:World,p:Placement,b:Box,im:HTMLImageElement,
 imgs:Record<string,HTMLImageElement>,time:number){
 const id=p.assetId,post=id==='wind-post',pump=id==='wind-pump';
 if(id==='wind-slab'||id==='wind-pipe'){
  ctx.drawImage(im,b.x,b.y,b.width,b.height);
  return;
 }
 const width=b.width*(pump ? .61 : post ? .48 : 1);
 const progress=w.progression?.windPass;
 drawActorGroundShadow(ctx,p.x,p.y-width*.05,width*.62,width*.16);
 ctx.drawImage(im,b.x,b.y,b.width,b.height);
 ctx.save();
 if(pump){
  const wheel=imgs[assetImageKey(WIND_ROTOR)];
  if(wheel){
   // Front-on axle, with the blade circle foreshortened in the vertical plane.
   ctx.translate(b.x+b.width*.505,b.y+b.height*.35);
   ctx.scale(b.width/550,b.height/788*.93);
   if(progress?.pump)ctx.rotate(time*.83+.15*Math.sin(time*1.6));
   ctx.drawImage(wheel,-267,-275,534,550);
  }
 }else if(post){
  const x=b.x+b.width*.095,y=b.y+b.height*.366;
  for(const [r,c] of [[.14,'#ffb44222'],[.072,'#ffc04b5c'],[.031,'#ffe492']] as const){
   ctx.beginPath();ctx.arc(x,y,r*b.width*(1+.055*Math.sin(time*6)),0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
  }
 }else if(id==='wind-spring'&&progress?.tank){
  // Flow starts only when the upstream valve is open.
  ctx.translate(b.x+b.width*.488,b.y+b.height*.382);
  ctx.scale(b.width/239,b.height/189);
  ctx.lineCap='round';
  for(const [weight,color] of [[7,'#478e93cc'],[3,'#b7ecdddc']] as const){
   ctx.lineWidth=weight;ctx.strokeStyle=color;
   ctx.beginPath();ctx.moveTo(0,1);ctx.quadraticCurveTo(-3,8,-2,26);ctx.stroke();
  }
  for(let i=0;i<3;i++){
   const t=(time*1.5+i/3)%1;
   ctx.strokeStyle='rgba(205,247,226,'+(.88*(1-t))+')';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.ellipse(-2,27,3+t*24,2+t*6,0,0,Math.PI*2);ctx.stroke();
  }
 }
 ctx.restore();
 if(!post&&mounts[id]){
  const [u,v]=mounts[id],x=b.x+b.width*u,y=b.y+b.height*v;
  const lamp=imgs[assetImageKey(WIND_LAMP)];
  const r=(pump?21:14)*p.scale;
  if(lamp){
   ctx.save();
   ctx.drawImage(lamp,x-r,y-r*1.12,r*2,r*2.24);
   if(pump&&progress?.pump||id==='wind-tank'&&progress?.tank){
    ctx.fillStyle='#ffca5066';
    ctx.beginPath();ctx.arc(x,y,r*(1+.32*Math.cos(time*3.32)),0,Math.PI*2);ctx.fill();
   }
   ctx.restore();
  }
 }
}
