// Original tile positions, saved object coordinates and texture phases stay fixed.
export const ORIGINAL_GROUND_BOUNDS={x:-7200,y:-6200,width:20000,height:20000} as const;
export const WORLD_GROUND_OVERLAP=200;
export const WORLD_GROUND_MATERIAL_SOURCES={worldGroundWarm:'/survival/world-ground-v2/warm.webp',worldGroundBrown:'/survival/world-ground-v2/brown.webp',worldGroundClear:'/survival/world-ground-v3/clear-earth.webp'};
export const WORLD_GROUND_TEXTURE_SPAN=1078/1254;
const base=ORIGINAL_GROUND_BOUNDS,count=16,reach=3;
const stride=(base.width-WORLD_GROUND_OVERLAP)/count,size=stride+WORLD_GROUND_OVERLAP;
const side=2*reach*stride+WORLD_GROUND_OVERLAP;
export const YARD_GATE_SOURCE={x:base.x+base.width,y:base.y};
// A short wing astride the old corner. Only this part of the frontier opens.
export const YARD_GROUND_BOUNDS={x:base.x+(count-reach)*stride,y:base.y-reach*stride,width:side,height:side};
// The broad shoulder above the abandoned camp narrows to a two-tile ridge.
const pass={col:3,cols:3,rows:2},ridge={cols:2,rows:4};
const northRows=pass.rows+ridge.rows;
export const WIND_PASS_GROUND_BOUNDS={
 x:base.x+pass.col*stride,y:base.y-pass.rows*stride,
 width:pass.cols*stride+WORLD_GROUND_OVERLAP,height:pass.rows*stride+WORLD_GROUND_OVERLAP,
};
export const WIND_RIDGE_GROUND_BOUNDS={
 x:WIND_PASS_GROUND_BOUNDS.x,y:base.y-northRows*stride,
 width:ridge.cols*stride+WORLD_GROUND_OVERLAP,height:ridge.rows*stride+WORLD_GROUND_OVERLAP,
};
const inPass=(r:number,c:number)=>r>=-pass.rows&&r<0&&c>=pass.col&&c<pass.col+pass.cols;
const inRidge=(r:number,c:number)=>r>=-northRows&&r< -pass.rows&&c>=pass.col&&c<pass.col+ridge.cols;
export const WORLD_GROUND_BOUNDS={x:base.x,y:WIND_RIDGE_GROUND_BOUNDS.y,width:base.width+reach*stride,height:base.height+northRows*stride};
const key=(row:number,col:number)=>`world-ground:v1:${row}:${col}`;
const onMap=(r:number,c:number)=>r>=0&&r<count&&c>=0&&c<count ||
 r>=-reach&&r<reach&&c>=count-reach&&c<count+reach||inPass(r,c)||inRidge(r,c);

function tile(row:number,col:number){
 const x=base.x+col*stride,y=base.y+row*stride;
 // Append ridge seeds after the original pass, preserving every existing phase.
 const i=inPass(row,col)?count*count+(2*reach)**2+(row+pass.rows)*pass.cols+col-pass.col
  :inRidge(row,col)?count*count+(2*reach)**2+pass.rows*pass.cols+(-row-pass.rows-1)*ridge.cols+col-pass.col
  :row>=0&&col<count?row*count+col:count*count+(row+reach)*(2*reach)+col-count+reach;
 const seed=Math.imul(i+1,0x45d9f3b),hash=Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
 const texturePhase=[(hash&0xffff)/65536,(hash>>>16)/65536] as const;
 const north=onMap(row-1,col),west=onMap(row,col-1);
 return {key:key(row,col),image:WORLD_GROUND_MATERIAL_SOURCES.worldGroundWarm,x,y,width:size,height:size,
  paintRight:0,paintBottom:0,fadeTop:north?WORLD_GROUND_OVERLAP:100,fadeLeft:west?WORLD_GROUND_OVERLAP:100,
  fadeRight:onMap(row,col+1)?0:100,fadeBottom:onMap(row+1,col)?0:100,
  northBlendKey:north?key(row-1,col):undefined,westKey:west?key(row,col-1):undefined,texturePhase};
}
export const WORLD_GROUND_TILES:ReturnType<typeof tile>[]=[];
for(let row=-northRows;row<count;row++)for(let col=0;col<count+reach;col++){
 if(onMap(row,col))WORLD_GROUND_TILES.push(tile(row,col));
}
