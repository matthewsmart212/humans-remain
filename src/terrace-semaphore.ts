// Coordinates are local to the 882 × 697 signal-box painting. Keep the wire,
// cast-iron pivot and post fixed as the lower-quadrant blade swings.
type Context=CanvasRenderingContext2D;
const outline=(...points:[number,number][])=>points.map(([x,y])=>({x,y}));
const station=[
 outline([0,0],[882,0],[882,697],[0,697]),
 outline([137,110],[137,182],[322,253],[365,250],[365,200],[173,124]),
];
const blade=[outline([133,116],[164,122],[355,200],[362,215],[356,235],[342,249],[326,248],[128,169])];
const bracket=[outline([115,110],[143,117],[170,126],[164,151],[152,169],[115,161])];

function clip(ctx:Context,rings:typeof station){
 const native=ctx as Context&{clipStaticCompoundPath?:(rings:typeof station)=>void};
 if(native.clipStaticCompoundPath){native.clipStaticCompoundPath(rings);return}
 ctx.beginPath();
 for(const ring of rings){
  ctx.moveTo(ring[0].x,ring[0].y);
  for(let i=1;i<ring.length;i++)ctx.lineTo(ring[i].x,ring[i].y);
  ctx.closePath();
 }
 ctx.clip();
}

function ease(t:number){
 const p=Math.min(1,Math.max(0,t/.88));
 return p*p*(3-2*p);
}

export function drawSemaphore(ctx:Context,image:HTMLImageElement,t:number,night:number){
 // The lever is thrown in advance. Keep the blade down on the final
 // approach, then rewind it when the clock wraps to the loading stop.
 const clear=1-ease(t)+ease(t-23.12)-ease(t-33)+ease(t-38.92);
 const green=t>=24&&t<33||t>=39.8;
 ctx.save();
 clip(ctx,station);ctx.drawImage(image,0,0,882,697);ctx.restore();
 // Continue the vertical operating rod behind the blade.
 ctx.drawImage(image,127,184,17,27,127,150,17,34);
 ctx.save();
 ctx.translate(165.5,408.5);ctx.scale(.93,1);
 ctx.beginPath();ctx.arc(0,0,37,0,Math.PI*2);ctx.clip();
 ctx.rotate(-1.86*clear);
 ctx.scale(1/.93,1);
 ctx.drawImage(image,127,370,77,77,-38.5,-38.5,77,77);
 ctx.restore();
 ctx.save();
 ctx.translate(148.5,147);ctx.rotate(-.376+.875*clear);ctx.translate(-148.5,-147);
 clip(ctx,blade);
 ctx.drawImage(image,126,111,240,142,126,111,240,142);ctx.restore();
 ctx.save();clip(ctx,bracket);
 ctx.drawImage(image,114,107,56,74,114,107,56,74);ctx.restore();

 // Keep the polished glass and the dark metal rim from the original lens.
 ctx.save();
 ctx.translate(5,-5);
 ctx.globalAlpha*=(green ? .90 : .72)+.10*night;
 const lens=ctx.createRadialGradient(74,149,0,74,149,38);
 lens.addColorStop(0,green?'#edfff8':'#fff3c6');
 lens.addColorStop(.17,green?'#9affcf':'#ffc581');
 lens.addColorStop(.28,green?'#54f7bac9':'#ff6947cd');
 lens.addColorStop(.33,green?'#58ffc9ee':'#ff7853dd');
 lens.addColorStop(.55,green?'#0dc988eb':'#ff2f15e5');
 lens.addColorStop(.7,green?'#16b780fe':'#fd1f0fbe');
 lens.addColorStop(.86,green?'#009053f0':'#ff271260');
 lens.addColorStop(1,green?'#00594100':'#e8110000');
 ctx.fillStyle=lens;ctx.fillRect(36,111,76,76);
 ctx.save();ctx.translate(74,149);ctx.rotate(-.8);
 ctx.fillStyle='#ffffe48c';
 ctx.beginPath();ctx.ellipse(3,-17,8,3,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#fffde663';
 ctx.beginPath();ctx.ellipse(4,25,4,1.6,0,0,Math.PI*2);ctx.fill();ctx.restore();
 const glow=ctx.createRadialGradient(74,149,0,74,149,103);
 glow.addColorStop(0,green?'#aaffce82':'#ffad797c');
 glow.addColorStop(.38,green?'#31f3a346':'#ff2a1559');
 glow.addColorStop(1,green?'#10c87d00':'#f01b0000');
 ctx.globalAlpha*=.48+night*.52;
 ctx.fillStyle=glow;ctx.fillRect(-29,46,206,206);ctx.restore();
}
