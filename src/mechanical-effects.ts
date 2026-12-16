const turn=Math.PI*2;

/** Small directional shower of hot filings. Sample the same event on replay
 * rather than appending simulated particles to the world or saves. */
export function filings(ctx:CanvasRenderingContext2D,x:number,y:number,angle:number,id:number,u:number,size:number,reduced=false){
 if(u<0||u>=1)return;
 ctx.save();
 ctx.translate(x,y);
 ctx.globalAlpha*=1-u*u;
 const count=reduced?3:size>45?11:7,p=reduced?.25:u;
 for(let i=0;i<count;i++){
  const a=angle+(i%3===0?Math.PI:0)+Math.sin(id+i*2.4)*1.35;
  const dx=Math.cos(a),dy=Math.sin(a)*.78,fall=p*p*size*.52;
  const d=4+p*size*(.7+.18*(i%4)),r=(1-p)*size*(.15+.04*(i%3));
  const px=dx*d,py=dy*d+fall-p*size*.34,thickness=(i%2?1:1.6)*(1-p*.7);
  ctx.beginPath();
  ctx.moveTo(px-dy*thickness,py+dx*thickness);
  ctx.lineTo(px+dx*r,py+dy*r);
  ctx.lineTo(px+dy*thickness,py-dx*thickness);
  ctx.lineTo(px-dx*r*.53,py-dy*r*.53);
  ctx.closePath();
  ctx.fillStyle=i%3===0?'#ff7830':i%3===1?'#ffe089':'#fff9de';
  ctx.fill();
 }
 ctx.restore();
}

/** Dust and grit at a tyre skid, footfall or falling casing. The origin is
 * fixed in world space so it never rides forward with the actor. */
export function scuff(ctx:CanvasRenderingContext2D,x:number,y:number,angle:number,u:number,size:number){
 if(u<0||u>=1)return;
 ctx.save();ctx.translate(x,y);
 ctx.globalAlpha*=1-u;
 for(let i=0;i<5;i++){
  const a=angle+(i-2)*.74,dist=size*(.13+u*(i%2?.83:.6)),dx=Math.cos(a)*dist,dy=Math.sin(a)*dist*.48;
  const r=size*(.12+.17*u)*(i%2?.8:1);
  ctx.fillStyle=i%2?'#ae866d79':'#e8c9996b';
  ctx.beginPath();ctx.ellipse(dx,dy-r*.4,r,r*.52,0,0,turn);ctx.fill();
  ctx.fillStyle=i%2?'#71543c':'#c59662';
  ctx.beginPath();ctx.ellipse(dx*1.45,dy-size*(i%2?.48:.28)*4*u*(1-u),2.1,1.4,0,0,turn);ctx.fill();
 }
 ctx.restore();
}
