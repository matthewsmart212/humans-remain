import type {TerrainView} from './outdoor-terrain';

const smooth=(n:number)=>{const v=Math.min(1,Math.max(0,n));return v*v*(3-2*v)};
// The ridge rises out of cloud on three sides. Feather the cloud into
// the snow at the bell's feet and keep the two mountain walls exposed.
function panorama(night:boolean){
 const positions=[],uv=[],colors=[],indices=[];
 const cols=24,rows=16;
 for(let j=-1;j<=rows;j++)for(let i=0;i<=cols;i++){
  const x=i/cols,y=j/rows;
  const edge=Math.min(x,1-x);
  const mist=smooth((edge-.025)/.175)*smooth((1-y+.024*Math.sin(x*31))/.205)*smooth(1+y*16);
  const high=smooth((.56-y)*3);
  positions.push({x:x*1640,y:y<0?-156:y*602});
  uv.push({x:x*768,y:Math.max(0,y*288)});
  colors.push(new Float32Array(night?[.46-.34*high,.72-.42*high,1-.34*high,mist]:[1,1,1,mist]));
  if(i&&j>=0){
   const k=positions.length-1;
   indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
 }
 return {positions,uv,colors,indices,immutable:true};
}
type Brush=CanvasRenderingContext2D&{drawTexturedMesh?:(im:HTMLImageElement,m:ReturnType<typeof panorama>)=>void};
let dayMesh:ReturnType<typeof panorama>|undefined,nightMesh:ReturnType<typeof panorama>|undefined;
function glow(ctx:Brush,x:number,y:number,w:number,h:number,col:string){
 ctx.save();ctx.translate(x,y);ctx.scale(w,h);
 const paint=ctx.createRadialGradient(0,0,0,0,0,1);
 paint.addColorStop(0,col);paint.addColorStop(1,col.slice(0,7)+'00');
 ctx.fillStyle=paint;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

// The birds glide in and out behind the spurs. Wing beats come in
// short bursts with a longer spread-wing glide between them.
function ravens(ctx:Brush,time:number){
 const phase=(time/31+.4)%1;
 ctx.save();ctx.globalAlpha*=smooth(phase*7)*smooth((1-phase)*7);
 ctx.fillStyle='#29384b';
 for(let i=0;i<3;i++){
  const t=time-i*1.73;
  const beat=smooth((Math.cos(1.39*t)+.2)*2)*Math.sin(12*t);
  const wing=5+8*beat;
  ctx.save();ctx.translate(310+1040*phase-i*48,170+27*Math.sin(t*.51)+i*12);
  ctx.scale(1-i*.17,1-i*.17);ctx.rotate(.16*Math.cos(t*.5));
  ctx.beginPath();ctx.moveTo(-15,-wing);
  ctx.quadraticCurveTo(-7,-wing-2,0,-1);ctx.quadraticCurveTo(7,-wing-2,15,-wing);
  ctx.quadraticCurveTo(7,-wing+1,1,3);ctx.lineTo(-2,3);
  ctx.quadraticCurveTo(-6,-wing+1,-15,-wing);ctx.fill();ctx.restore();
 }
 ctx.restore();
}
export function drawSummit(ctx:Brush,image:HTMLImageElement,v:TerrainView,time:number,night:number,storm:number){
 // Follow a fraction of the camera travel. The shelf stays fixed in
 // world space, while the horizon recedes during the bell reveal.
 const pan=Math.max(-70,Math.min(70,(v.x+v.width*.5+2770)*.24));
 const lift=Math.min(214,Math.max(0,-13410-v.y));
 const stretch=(552+lift)/602;
 ctx.save();ctx.translate(-3640+pan,-13437-lift);ctx.scale(1,stretch);
 if(!ctx.drawTexturedMesh){
  ctx.drawImage(image,0,0,1640,602);ctx.restore();return;
 }
 ctx.drawTexturedMesh(image,dayMesh??=panorama(false));
 if(night>0){
  ctx.save();ctx.globalAlpha*=night;
  ctx.drawTexturedMesh(image,nightMesh??=panorama(true));
  ctx.globalAlpha*=1-storm;
  ctx.fillStyle='#e1f9ff';
  for(let i=0;i<48;i++){
   const x=371+(i*379)%893,y=54+(i*97)%119;
   if(x>997&&y>79)continue;
   const r=1.6+Math.cos(time*1.3+i*7);
   ctx.fillRect(x,y,r,r);
  }
  ctx.restore();
 }
 ctx.save();ctx.globalAlpha*=1-storm;
 ctx.translate(579,166);ctx.scale(1,1/stretch);
 // Crossfade the sun and moon with the survival clock.
 for(const moon of [false,true]){
  const strength=moon?night:1-night;
  if(strength<=0)continue;
  ctx.save();ctx.globalAlpha*=strength;
  glow(ctx,0,0,158,134,moon?'#b8efffc5':'#ffb343bd');
  glow(ctx,0,0,68,68,moon?'#ccf8ffff':'#fff6c6ff');
  ctx.fillStyle=moon?'#e7fbff':'#fffde1';ctx.beginPath();ctx.arc(0,0,20,0,2*Math.PI);ctx.fill();
  ctx.restore();
 }
 ctx.restore();
 ctx.save();ctx.globalAlpha*=(1-night)*(1-storm);
 ravens(ctx,time);ctx.restore();
 // Thin streamers of blown snow moving off the illuminated crest.
 for(let i=0;i<3;i++){
  const f=(time*.109+i/3)%1;
  ctx.save();ctx.globalAlpha*=Math.sin(f*Math.PI)*.54;
  glow(ctx,1170+f*253,91-60*f+Math.sin(time+i)*7,55+f*115,9+f*16,'#fff8e3b8');
  ctx.restore();
 }
 glow(ctx,823,506,671,110,'#d2e3f08a');
 if(storm>0){
  ctx.globalAlpha*=storm;
  glow(ctx,818,278,1050,420,'#b2c8dcfa');
 }
 ctx.restore();
}
