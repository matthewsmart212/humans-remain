import {WIND_VERGE} from './wind-art';
import type {Placement} from './world-layout';

type Box={x:number;y:number;width:number;height:number};
type Point={x:number;y:number};
type Mesh={positions:Point[];uv:Point[];colors:Float32Array[];indices:number[];immutable:true};
type Brush=CanvasRenderingContext2D&{drawTexturedMesh?:(im:HTMLImageElement,mesh:Mesh)=>void};
const verge='placed:'+WIND_VERGE;

// Trace only the surfaces that can hold snow, in each painting's own
// coordinates. Each strip gives the two ends of a ledge and the depth
// of its drift. Keep moving cloth, taps and the bronze bell free.
type Ledge=[number,number,number,number,number];
const ledges:Record<string,[number,number,...Ledge[]]>={
 'wind-bell':[384,384,
  [32,55,185,10,24],[179,10,220,16,17],[219,17,335,49,15],
  [17,81,103,54,22],[111,50,148,43,9],[245,48,310,64,13],
  [10,96,54,90,8],[74,85,160,75,9],[290,84,366,95,13],
  [28,316,61,320,10],[307,322,350,314,8]],
 'wind-tent':[590,426,
  [197,85,315,51,29],[327,50,394,35,15],[44,265,145,143,16],
  [218,157,284,214,15],[258,200,303,214,17],[311,218,406,248,25],[440,257,503,277,10]],
 'wind-bench':[324,232,[23,15,100,16,12],[100,15,189,14,7],[222,14,304,13,10]],
 'wind-pipe':[495,97,
  [15,27,126,22,36],[198,33,303,30,17],[313,23,436,17,27],
  [82,72,216,73,29],[259,73,328,69,11],[386,69,474,84,24]],
 'wind-spring':[416,329,
  [87,22,143,25,11],[145,21,260,21,14],[262,21,347,27,8],
  [5,152,84,104,16],[335,106,402,141,12],[304,202,394,177,13]],
 'wind-post':[256,335,[36,8,69,6,10],[0,53,60,47,11],[82,42,132,47,7],
  [12,312,52,307,9],[77,282,107,297,7]],
 'wind-cairn':[190,163,[60,79,87,74,8],[75,101,131,94,10],[52,121,89,115,6],[109,122,154,117,10]],
 'wind-tank':[478,631,[29,122,125,74,13],[59,135,133,139,9],[195,15,286,15,20],
  [277,39,391,91,12],[280,145,341,139,8],[388,137,437,119,12]],
};

// Sample a swath of the same snowy ridge used on the hillside. Irregular,
// tapered top edges catch light, with a blue undercut below each overhang.
// Batch all ledges on each fixture into one immutable draw.
function frostMesh([,,...strips]:typeof ledges[string]){
 const mesh:Mesh={positions:[],uv:[],colors:[],indices:[],immutable:true};
 const {positions,uv,colors,indices}=mesh;
 for(const [x,y,X,Y,depth] of strips){
  const steps=Math.max(6,Math.ceil((X-x)/4));
  for(let i=0;i<=steps;i++){
   const t=i/steps,seed=i+x+Y;
   const taper=Math.min(1,t*5,(1-t)*5);
   const h=depth*taper*(.85+.25*Math.sin(seed*.61)+.17*Math.sin(seed*2.3));
   const base=y+(Y-y)*t+.08*h*Math.cos(seed*1.61);
   const u=562+90*t;
   for(const [v,opacity,value] of [[0,0,1],[.18,1,1],[.6,1,1],[.83,.9,.74],[1,0,.56]]){
    positions.push({x:x+(X-x)*t,y:base+(v-.56)*h});
    uv.push({x:u,y:90-(u-562)*.06+v*10});
    colors.push(new Float32Array([value,value+.09*(1-value),1-.68*(1-value),opacity*taper]));
    if(i&&v){
     const k=positions.length-1;
     indices.push(k-6,k-1,k,k-6,k,k-5);
    }
   }
  }
 }
 return mesh;
}
const snow=new Map<string,Mesh>();
export function drawWindFrost(c:Brush,p:Placement,b:Box,imgs:Record<string,HTMLImageElement>,time:number){
 const id=p.assetId,art=ledges[id];
 if(!art||!c.drawTexturedMesh||p.y> -8700)return;
 const im=imgs[verge];
 if(!im)return;
 let mesh=snow.get(id);
 if(!mesh){mesh=frostMesh(art);snow.set(id,mesh)}
 c.save();c.translate(b.x,b.y);c.scale(b.width/art[0],b.height/art[1]);
 c.globalAlpha*=Math.min(1,(-p.y-8700)/1200);
 c.drawTexturedMesh(im,mesh);
 // Use the same passing gust as the exposed cliffs. A wisp lifts from
 // the ridgepole, scattering east as it clears the pitch of the roof.
 if(time&&(id==='wind-bell'||id==='wind-tent')&&!p.rotation&&!p.flipX&&!p.flipY){
  const gust=Math.sin(time*.95-p.x*.002+p.y*.0013);
  if(gust>.38){
   const [x,y,X,Y]=art[2];
   c.globalAlpha*=.81*(gust-.38);
   c.beginPath();
   for(let i=0;i<13;i++){
    const f=(time*(.88+.17*Math.sin(4*i))+i*.618)%1;
    const u=(i*.327)%1,arc=f*(1-f)*4;
    const px=x+(X-x)*u+f*(58+28*Math.sin(5*i));
    const py=y+(Y-y)*u-6-arc*(12+10*Math.cos(i*3))-f*21;
    c.moveTo(px,py);c.lineTo(px+arc*(2+i%5),py+arc*(2*f-1));
   }
   c.lineWidth=id==='wind-bell'?1.6:2.4;c.strokeStyle='#e1f4ff';c.stroke();
  }
 }
 c.restore();
}

// Let the soil come through the perimeter of the paved aprons and the
// crumbling banks along the main. Keep pipe joints and flagstones solid.
function bedMesh(pipe:boolean,high:boolean){
 const mesh:Mesh={positions:[],uv:[],colors:[],indices:[],immutable:true};
 const {positions,uv,colors,indices}=mesh;
 const cols=22,rows=10;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i/cols,v=j/rows,x=u*2-1,y=v*2-1;
  const rim=pipe?Math.max(Math.abs(x),Math.abs(y*.92)):Math.hypot(x,y);
  const edge=Math.max(0,Math.min(1,(rim-.52)*2.22+.1*Math.sin(19*u+27*v)));
  const cold=high?.74+.26*edge:.23*edge;
  positions.push({x:u,y:v});
  uv.push({x:u*(pipe?495:650),y:v*(pipe?97:153)});
  colors.push(new Float32Array([1-.32*cold,1-.11*cold,1,1-edge*(pipe?.83:.95)]));
  if(i&&j){
   const k=positions.length-1;
   indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
 }
 return mesh;
}
const beds=new Map<number,Mesh>();
export function drawWindBed(c:Brush,p:Placement,b:Box,im:HTMLImageElement){
 if(!c.drawTexturedMesh){c.drawImage(im,b.x,b.y,b.width,b.height);return}
 const pipe=p.assetId==='wind-pipe',high=p.y< -9350,key=(pipe?2:0)+(high?1:0);
 let mesh=beds.get(key);
 if(!mesh){mesh=bedMesh(pipe,high);beds.set(key,mesh)}
 c.save();c.translate(b.x,b.y);c.scale(b.width,b.height);
 c.drawTexturedMesh(im,mesh);c.restore();
}
