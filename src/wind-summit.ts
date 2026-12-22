import type {TerrainView} from './outdoor-terrain';

const smooth=(n:number)=>{const v=Math.min(1,Math.max(0,n));return v*v*(3-2*v)};
type Relief={massif?:HTMLImageElement;spur?:HTMLImageElement;gorge?:HTMLImageElement};
type Brush=CanvasRenderingContext2D&{drawTexturedMesh?:(im:HTMLImageElement,m:ReturnType<typeof grid>)=>void};

// Normalized vertices let Skia reuse the same geometry as the camera moves.
function grid(cols:number,rows:number,sample:(u:number,v:number)=>number[]){
 const positions=[],uv=[],colors=[],indices=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i/cols,v=j/rows,[x,y,r,g,b,a]=sample(u,v);
  positions.push({x:u,y:v});uv.push({x,y});
  colors.push(new Float32Array([r,g,b,a]));
  if(i&&j){
   const k=positions.length-1;
   indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
 }
 return {positions,uv,colors,indices,immutable:true};
}
type Mesh=ReturnType<typeof grid>;
const edge=(x:number)=>smooth(Math.min(x,1-x)*6);
const faces={
 divide:()=>grid(24,12,(u,v)=>[768*u,256*v,.91,.98,1,edge(u)*smooth((1-v)*6)]),
 gorge:()=>grid(24,16,(u,v)=>[516*u,344*v,1,1,1,edge(u)*smooth((v-.27)*3.2)*smooth((1-v)*5)]),
 massif:()=>grid(16,16,(u,v)=>[520*u,780*v,.94,.98,1,smooth((.66-v+.04*Math.sin(11*u))/.29)]),
 spur:()=>grid(16,16,(u,v)=>[456*u,684*v,.84,.93,1,smooth((.84-v-.1*u)/.33)]),
};
const cache:Partial<Record<keyof typeof faces,Mesh>>={};
function stamp(ctx:Brush,im:HTMLImageElement,mesh:Mesh,x:number,y:number,w:number,h:number,alpha:number){
 if(alpha<.006)return;
 ctx.save();ctx.globalAlpha*=alpha;ctx.translate(x,y);ctx.scale(w,h);
 ctx.drawTexturedMesh!(im,mesh);ctx.restore();
}

// Two irregular banks of rime, built once. Sample one opaque patch of
// summit snow so the translucent edges use the same palette as the ridge.
function mist(seed:number){
 const shift=seed*.19;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 return grid(56,16,(u,v)=>{
  const spine=v-.5+.12*Math.sin(9*u+shift)+.07*Math.cos(21*u);
  const billow=.65+.18*Math.sin(13*u)+.1*Math.cos(37*u+v*9)+.19*random();
  const density=smooth(1-Math.abs(2.25*spine)/billow)*smooth(Math.min(u,1-u)*4);
  const light=1-.22*v;
  return [740.5,123.5,light,light+.04,1,density*(.64+.36*random())];
 });
}
let low:Mesh|undefined,high:Mesh|undefined;
function drift(ctx:Brush,im:HTMLImageElement,time:number,storm:number,near:boolean){
 const speed=near?75:39;
 const sweep=time*speed+17*Math.sin(.88*time)+6*Math.sin(1.62*time);
 for(let i=0;i<4;i++){
  const f=(sweep/1740+.25*i+(near?.13:.04))%1;
  const x=-90+1740*f,w=665+105*Math.sin(i*5);
  const y=(near?369:224)+44*Math.sin(6*f+i*5)+13*Math.sin(time*.62+i);
  const fade=smooth(f*4)*smooth((1-f)*4);
  stamp(ctx,im,i%2?(low??=mist(57)):(high??=mist(563)),x-w*.5,y-91,w,182,
   fade*((near?.84:.65)+.15*storm));
 }
}

// Gusts peel snow off the two windward tips. Fine grains shoot ahead
// of the denser plume, arc over its crest and settle into the ravine.
function crest(ctx:Brush,im:HTMLImageElement,x:number,y:number,time:number,size:number){
 const gust=.68+.22*Math.sin(time*1.7)+.1*Math.cos(time*4.1);
 ctx.save();ctx.translate(x,y);ctx.scale(size,size);
 for(let i=0;i<3;i++){
  const f=(time*.35+i/3)%1;
  const w=65+138*f;
  stamp(ctx,im,low??=mist(57),f*258-w*.5,4-55*Math.sin(f*2.7)-37*f,w,25+65*f,
   .91*gust*Math.sin(f*Math.PI));
 }
 ctx.beginPath();
 for(let i=0;i<44;i++){
  const f=(time*(.45+.11*Math.sin(i*8))+i*.618)%1;
  const arc=f*(1-f)*4;
  const u=312*f+7*Math.sin(i*31),v=9-23*f-arc*(48+32*Math.sin(i*5.8))+8*Math.cos(i);
  ctx.moveTo(u,v);ctx.lineTo(u+arc*(3+i%9),v-arc*(1-f)*4);
 }
 ctx.lineWidth=1.9;ctx.strokeStyle='#f1f7fc';ctx.globalAlpha*=gust;ctx.stroke();ctx.restore();
}

// The birds alternate brief wingbeats with longer glides across the cut.
function ravens(ctx:Brush,time:number){
 const phase=(time/23+.42)%1;
 ctx.save();ctx.globalAlpha*=smooth(phase*6)*smooth((1-phase)*6);
 ctx.fillStyle='#223142';
 for(let i=0;i<3;i++){
  const t=time-i*1.73;
  const beat=smooth((Math.cos(1.39*t)+.2)*2)*Math.sin(12*t);
  const wing=6+10*beat;
  ctx.save();ctx.translate(280+1220*phase-i*53,111+27*Math.sin(t*.51)+i*14+130*phase*phase);
  ctx.scale(1-i*.14,1-i*.14);ctx.rotate(.25*Math.cos(t*.5));
  ctx.beginPath();ctx.moveTo(-18,-wing);
  ctx.quadraticCurveTo(-8,-wing-3,0,-1);ctx.quadraticCurveTo(7,-wing-3,18,-wing);
  ctx.quadraticCurveTo(8,-wing+1,2,3);ctx.lineTo(0,6);ctx.lineTo(-3,3);
  ctx.quadraticCurveTo(-7,-wing+1,-18,-wing);ctx.fill();ctx.restore();
 }
 ctx.restore();
}

export function drawSummit(ctx:Brush,image:HTMLImageElement,v:TerrainView,time:number,night:number,storm:number,art:Relief={}){
 // The foreground shelf stays fixed. Distant terrain follows more of
 // the camera motion than the closer horns, including the bell reveal.
 const pan=Math.max(-155,Math.min(155,v.x+v.width*.5+2770));
 const lift=Math.min(214,Math.max(0,-13410-v.y));
 ctx.save();ctx.translate(-3640,-13437);
 if(!ctx.drawTexturedMesh){
  ctx.drawImage(image,-170,-98-lift,2060,657);ctx.restore();return;
 }
 function face(name:keyof typeof faces,im:HTMLImageElement|undefined,x:number,y:number,w:number,h:number,opacity:number){
  if(im)stamp(ctx,im,cache[name]??=faces[name](),x,y,w,h,opacity);
 }
 // Keep the same slate, pine and snow as the playable sidewalls. The
 // mist between each pair of slopes gives the valley its depth.
 face('divide',image,1860+pan*.7,-130-lift,-1850,545,.45);
 face('divide',image,-246+pan*.52,12-lift*.76,1910,534,.81);
 face('gorge',art.gorge,358+pan*.39,-49-lift*.55,1050,588+lift*.55,.76);
 ctx.save();ctx.translate(pan*.44,-lift*.61);
 drift(ctx,image,time,storm,false);
 ctx.globalAlpha*=(1-night)*(1-storm);
 ravens(ctx,time);ctx.restore();
 const left=562+pan*.32,right=1163+pan*.28;
 face('spur',art.spur,left-382,188-lift*.52,416,403,.75);
 face('massif',art.massif,right-128,91-lift*.61,494,591,.93);
 ctx.save();ctx.globalAlpha*=1-night*.42;
 crest(ctx,image,left,193-lift*.52,time+1.7,.7);
 crest(ctx,image,right,92-lift*.61,time,1);
 ctx.translate(pan*.14,-lift*.18);
 drift(ctx,image,time,storm,true);
 ctx.restore();ctx.restore();
}
