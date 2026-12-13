// Measured in hall artwork pixels. Each jet starts at the painted lip, bends
// over its own ledge and lands at the centre of the existing whitewater.
const falls=[
 {x:1444,y:432,cx:1432,cy:439,hitX:1425,hitY:484,width:8,spray:10,rate:1.82},
 {x:1336,y:562,cx:1354,cy:571,hitX:1347,hitY:590,width:10,spray:5,rate:2.19},
 {x:1306,y:621,cx:1298,cy:626,hitX:1296,hitY:639,width:5,spray:4,rate:2.52},
];
// Surface currents on either side of the bridge and between the rocks.
const channels=[
 {x:1285,y:491,dx:-30,dy:6,spread:7,count:5},
 {x:1398,y:483,dx:-79,dy:19,spread:6,count:10},
 {x:1350,y:550,dx:-14,dy:10,spread:2,count:4},
 {x:1347,y:591,dx:-43,dy:28,spread:6,count:7},
 {x:1296,y:641,dx:2,dy:12,spread:2,count:3},
];
const phase=(v:number)=>v-Math.floor(v);

/** Time in seconds. Keep the moving water behind the bridge traffic. */
export function drawHallWater(ctx:CanvasRenderingContext2D,t:number):void{
 ctx.save();
 const alpha=ctx.globalAlpha;
 // Short, broken ripples drift away from the pipe. Leave the front edge
 // open where the painted bridge posts interrupt the water.
 const pipe=falls[0];
 ctx.strokeStyle='#b5e9ec';ctx.lineWidth=1.15;
 for(let i=0;i<3;i++){
  const p=phase(t*.81+i/3),rx=10+p*15,ry=2+p*4;
  ctx.globalAlpha=alpha*.52*Math.sin(Math.PI*p);
  ctx.beginPath();
  for(let side=0;side<2;side++){
   for(let j=0;j<=7;j++){
    const a=(side?-.63:1.86)+j*.21+p*.18;
    const x=pipe.hitX-p*10+rx*Math.cos(a),y=pipe.hitY+ry*Math.sin(a);
    if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);
   }
  }
  ctx.stroke();
 }

 // Batch the three falls together. A broad moving shadow breaks up the
 // painted highlights, then narrow glints stretch as the stream accelerates.
 for(let light=0;light<2;light++){
  ctx.beginPath();
  for(const f of falls){
   for(let i=0;i<7;i++){
    const age=phase(t*f.rate*(.91+i*.026)+i*.383+light*.24);
    const length=(light ? .17 : .22)*Math.sin(Math.PI*age);
    const radius=light ? .86 : 2.15;
    const offset=(i-3)*f.width/3;
    let midX=0,midY=0;
    for(let j=-1;j<=1;j++){
     const p=age+length*j,q=1-p;
     const x=q*q*f.x+2*p*q*f.cx+p*p*f.hitX+offset*(.67+.46*p)+.66*Math.sin(9*p-6*t+i);
     const y=q*q*f.y+2*p*q*f.cy+p*p*f.hitY;
     if(j===-1)ctx.moveTo(x,y);
     else if(j===0){midX=x;midY=y;ctx.lineTo(x-radius,y)}
     else ctx.lineTo(x,y);
    }
    ctx.lineTo(midX+radius,midY);ctx.closePath();
   }
  }
  ctx.globalAlpha=alpha*(light ? .56 : .22);
  ctx.fillStyle=light?'#daf9ff':'#0c4961';ctx.fill();
 }

 // Crests and arcing droplets use short strokes so the spray tapers off
 // as it returns to the pool, with no persistent particle state.
 ctx.beginPath();
 for(const f of falls){
  for(let i=0;i<8;i++){
   const side=i%2?1:-1,p=phase(t*(2.16+.09*i)+i*.619);
   const size=Math.sin(p*Math.PI);
   const x=f.hitX+side*(i*.57+(8+i*.45)*p),y=f.hitY+Math.sin(i*4)*1.7;
   const height=4*p*(1-p)*f.spray*(.65+.16*(i%3));
   ctx.moveTo(x,y-height);ctx.lineTo(x+side*size,y-height+size*(p*3.5-1.6));
   ctx.moveTo(x-3*size,y);ctx.lineTo(x,y-size);ctx.lineTo(x+2*size,y-.6*size);
  }
 }
 ctx.strokeStyle='#f1ffff';ctx.globalAlpha=alpha*.68;ctx.lineWidth=1.25;ctx.stroke();

 // Foam slips downstream, catching cold skylight and warm lamp reflections.
 for(let warm=0;warm<2;warm++){
  ctx.beginPath();
  for(const c of channels){
   for(let i=warm;i<c.count;i+=2){
    const p=phase(t*(.44+.044*i)+i*.382+c.y*.07);
    const size=Math.sin(Math.PI*p)*(warm?2.5:3.7);
    const x=c.x+c.dx*p+Math.sin(i*2.28+t*2)*2;
    const y=c.y+c.dy*p+c.spread*Math.cos(i*2.4)+Math.sin(4*t+i);
    ctx.moveTo(x-size,y+size*.45);ctx.lineTo(x,y-.22*size);
    ctx.lineTo(x+.82*size,y-size*.12);ctx.lineTo(x,y+.16*size);ctx.closePath();
   }
  }
  ctx.fillStyle=warm?'#ffe6a2':'#c6f4fa';
  ctx.globalAlpha=alpha*(warm ? .51 : .64);ctx.fill();
 }
 ctx.restore();
}
