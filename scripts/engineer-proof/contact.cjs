const fs=require('node:fs'),sharp=require('node:module').createRequire(process.cwd()+'/package.json')('sharp'),path=require('path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const out=process.argv[2]||'.qa/pair';
const takes=[['S',825],['S',1119],['SE',1145],['E',887],['NE',941],['N',971],['NW',1001],['W',1035],['SW',1075],['E',1181],['NE',1237],['E',1341]];
const cw=128,ch=168,sy=91,g=2,x=i=>159+i*(cw+g)+(i>=1?8:0)+(i>=9?8:0)+(i>=11?8:0),y=i=>sy+i*(ch+g);
const width=x(11)+cw+20,height=y(2)+ch+20;
function locate(dir,role,index){
 const fd=fs.openSync(path.join(dir,role,'harvest.rgba'),'r');
 const x=Buffer.alloc(704*646*4);
 const count=fs.readSync(fd,x,0,x.length,x.length*((index-815)/2));
 fs.closeSync(fd);
 if(count!==x.length)throw Error('Frame unavailable '+index+' for '+role);
 return sharp(x,{raw:{width:704,height:646,channels:4}});
}
(async()=>{
 const entries=[],filters=[];
 function text(s,xx,yy,size=22,bold=false,color='e9ddc4',center=true){
  filters.push("drawtext=fontfile=public/fonts/"+(bold?'barlow-condensed-black':'barlow-medium')+".ttf:fontsize="+size+":text='"+s+"':fontcolor=0x"+color+":x="+xx+(center?'-text_w/2':'')+":y="+yy+"-ascent/2");
 }
 for(const [j,id] of ['hunter','engineer','alt/engineer'].entries()){
  const ty=y(j)+ch/2;
  text(j===0?'HUNTER':'ENGINEER',20,ty-12,28,true,'ffe4ad',false);
  text(['Reference','Copper bun','Dark + rust'][j],20,ty+16,19,false,'c2c9b3',false);
  for(const [i,[dir,tick]] of takes.entries()){
   const b=await locate(out,id,tick).extract({left:i===11?307:288,top:246,width:cw,height:ch}).png().toBuffer();
   entries.push({input:b,left:x(i),top:y(j)});
   if(j===0)text(dir,x(i)+cw/2,68,22);
  }
 }
 for(const [title,a,b] of [['REST',0,0],['WALK',1,8],['SPRINT',9,10],['WOOD AXE',11,11]]){
  text(title,(x(a)+x(b)+cw)/2,25,23,true,'ffe4ad');
  filters.push('drawbox=x='+x(a)+':y=45:w='+(x(b)-x(a)+cw)+':h=1:color=0x967a47:t=fill');
 }
 const input=await sharp({create:{width,height,channels:3,background:'#151f1c'}}).composite(entries).png().toBuffer();
 const result=spawnSync('ffmpeg',['-y','-v','error','-i','pipe:0','-vf',filters.join(','),'-threads','2','-frames:v','1',path.join(out,'eight-directions.png')],{input});
 assert.equal(result.status,0,String(result.stderr));
})();
