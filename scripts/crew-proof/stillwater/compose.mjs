// Compose normal-speed excerpts captured by web.mjs. Requires FFmpeg
// with drawtext and ffprobe. Run from the checkout with hydrated fonts.
// node scripts/crew-proof/stillwater/compose.mjs world.json .qa/lake
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const [file,folder]=process.argv.slice(2);
assert(file&&folder,'Expected world JSON and output directory');
const out=resolve(folder);
const path=(...args)=>join(out,...args);
const read=(...args)=>JSON.parse(readFileSync(path(...args)));
const hash=(...args)=>createHash('sha256').update(readFileSync(path(...args))).digest('hex');
const worldHash=createHash('sha256').update(readFileSync(file)).digest('hex');
const ffmpeg=args=>execFileSync('ffmpeg',['-v','error','-xerror','-y','-filter_complex_threads','2',...args]);
const probe=file=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height,r_frame_rate,duration,nb_frames','-of','json',file])).streams[0];
const w=652,h=430,header=42,gap=4,fps=20,step=60/fps;
const video=path('stillwater.mp4'),font='fontfile=public/fonts/barlow-condensed-black.ttf';
const actors=['hunter-day','medic-night'];
const clips=actors.map(name=>{
 const dir='final-'+name;
 const {commit,dirty,bundleHash,artHash,role,light,clock,count,ticks,receipt,events,first,trace,worldHash:world}=read(dir,'play.json');
 assert.equal(world,worldHash);assert.equal(role+'-'+light,name);assert.equal(clock.night,light==='night');
 assert.equal(count,Math.floor(ticks/step)+1);assert.equal(trace.length,ticks+1);
 assert.equal(receipt.rewardLabel,'1 raw perch portion');
 assert(trace.every(([tick],i)=>tick===i));
 const stream=probe(path(dir,'play.mp4'));
 assert.deepEqual([stream.width,stream.height,stream.r_frame_rate,Number(stream.nb_frames)],[w,h,fps+'/1',count]);
 const baseline='baseline-'+name;
 const compared=existsSync(path(baseline,'play.json'));
 if(compared){
  const old=read(baseline,'play.json');
  assert.equal(old.worldHash,worldHash);
  for(const key of ['receipt','events','trace']){
   const fresh={receipt,events,trace}[key];
   if(JSON.stringify(fresh)!==JSON.stringify(old[key])){
    const i=Array.isArray(fresh)?fresh.findIndex((v,i)=>JSON.stringify(v)!==JSON.stringify(old[key][i])):0;
    throw Error(name+' '+key+' differs at '+i);
   }
  }
 }
 // Align each beat to its own observed tick. A different fish can
 // arrive earlier or later, so fixed offsets would misalign the bites.
 const frame=label=>{
  const event=events.find(e=>e.name===label);
  assert(event,'Missing '+label+' in '+name);
  return Math.round((event.tick-first)/step);
 };
 const cuts=[
  [0,78,'PICKUP AND CAST'],
  [frame('bite')-25,52,'NIBBLE AND HOOK'],
  [frame('14-warning')-12,46,'EASE THE LINE'],
  [count-68,68,'LAND THE PERCH'],
 ];
 assert(cuts.every(([start,n])=>start>=0&&start+n<=count));
 let replay;
 const rerun='replay-'+name;
 if(existsSync(path(rerun,'play.json'))){
  const run=read(rerun,'play.json');
  assert.equal(run.worldHash,worldHash);
  const frames=readdirSync(path(dir)).filter(f=>f.endsWith('.png'));
  const identical=frames.filter(f=>hash(dir,f)===hash(rerun,f)).length;
  const identicalTrace=JSON.stringify(run.trace)===JSON.stringify(trace);
  replay={commit:run.commit,dirty:run.dirty,bundleHash:run.bundleHash,identical,stillCount:frames.length,identicalTrace};
  console.log(name,'still matches',identical,'of',frames.length,'trace',identicalTrace);
 }
 return {name,role,light,commit,dirty,bundleHash,artHash,clock,count,ticks,first,receipt,events,cuts,compared,replay,stream};
});
assert.equal(clips[0].bundleHash,clips[1].bundleHash,'Renderer changed during capture');
assert.equal(clips[0].artHash,clips[1].artHash,'Sprite art changed during capture');
const panel=(title,caption)=>[
 'pad=iw:ih+'+header+':0:'+header+':color=0x16221e',
 'drawbox=x=0:y='+(header-2)+':w=iw:h=2:color=0x9b7c46:t=fill',
 'drawtext='+font+':fontsize=27:fontcolor=0xffe8bb:text='+title+':x=16:y=20-ascent/2',
 'drawtext='+font+':fontsize=21:fontcolor=0xd6bb88:text='+caption+':x=w-text_w-16:y=20-ascent/2'
].join(',');
const graph=[];
for(let i=0;i<clips.length;i++){
 const {cuts,role,light}=clips[i];
 graph.push('['+i+':v]split='+cuts.length+cuts.map((_,j)=>'[s'+i+j+']').join(''));
 cuts.forEach(([start,n,label],j)=>{
  graph.push('[s'+i+j+']trim=start_frame='+start+':end_frame='+(start+n)+',setpts=PTS-STARTPTS,'+
   panel(role.toUpperCase()+'   /   '+light.toUpperCase(),label)+'[c'+i+j+']');
 });
 graph.push(cuts.map((_,j)=>'[c'+i+j+']').join('')+'concat=n='+cuts.length+':v=1:a=0[p'+i+']');
}
graph.push('[p0][p1]xstack=inputs=2:layout=0_0|'+(w+gap)+'_0:fill=0x16221e,scale=out_color_matrix=bt709[v]');
ffmpeg([...actors.flatMap(name=>['-i',path('final-'+name,'play.mp4')]),'-filter_complex',graph.join(';'),'-map','[v]','-threads','2',
 '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-r',String(fps),
 '-c:v','libx264','-preset','veryfast','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',video]);
ffmpeg(['-i',video,'-f','null','-']);
const stream=probe(video),frames=clips[0].cuts.reduce((n,c)=>n+c[1],0);
assert.deepEqual([stream.width,stream.height,stream.r_frame_rate,Number(stream.nb_frames)],[2*w+gap,h+header,fps+'/1',frames]);
const contactSheet=(name,panels)=>{
 const inputs=panels.flatMap(([dir,tag])=>['-i',path(dir,tag+'.png')]);
 const graph=panels.map(([, ,title,caption],i)=>'['+i+':v]'+panel(title,caption)+'[v'+i+']');
 const layout=panels.map((_,i)=>(i%2)*(w+gap)+'_'+Math.floor(i/2)*(h+header+gap)).join('|');
 graph.push(panels.map((_,i)=>'[v'+i+']').join('')+'xstack=inputs='+panels.length+':layout='+layout+':fill=0x16221e[v]');
 ffmpeg([...inputs,'-filter_complex',graph.join(';'),'-map','[v]','-frames:v','1','-threads','2',path(name+'.png')]);
};
if(clips.every(c=>c.compared)){
 const comparison=[['medic-night','10-settle','MEDIC   /   FLOAT'],['medic-night','12-bite','MEDIC   /   BITE'],['hunter-day','19-catch','HUNTER   /   CATCH']];
 contactSheet('comparison',comparison.flatMap(([dir,f,title])=>[['baseline-'+dir,f,'BEFORE',title],['final-'+dir,f,'AFTER',title]]));
}
const roles=['hunter-day','medic-night','engineer-day','survivor-night'];
const peers=[];
const proof=existsSync(path('source-proof.json'))?read('source-proof.json'):null;
const sourceRevision=renderer=>proof?.renderer===renderer&&proof?.worldHash===worldHash?proof.commit:undefined;
if(roles.every(role=>existsSync(path('final-'+role,'play.json')))){
 const extra=roles.slice(2).map(name=>read('final-'+name,'play.json'));
 for(let i=0;i<extra.length;i++){
  const partner=read('final-'+roles[i],'play.json');
  const {trace,events,receipt,bundleHash,artHash,role,light}=extra[i];
  assert.equal(role+'-'+light,roles[i+2]);
  assert.equal(extra[i].worldHash,worldHash);
  assert.equal(artHash,partner.artHash,'Sprite art changed between roles');
  if(bundleHash!==partner.bundleHash)console.warn(role+' probe used a different bundle from '+partner.role);
  assert.equal(JSON.stringify(trace)===JSON.stringify(partner.trace),true,'Grip/feet and controller traces diverged by role');
  assert.deepEqual(events,partner.events);assert.deepEqual(receipt,partner.receipt);
  peers.push({role:extra[i].role,partner:partner.role,identicalTicks:trace.length,bundleHash,source:sourceRevision(bundleHash),receipt,light:extra[i].light});
 }
 contactSheet('four-roles',roles.map(name=>['final-'+name,'12-bite',name.toUpperCase().replace('-','   /   '),'BITE']));
}
const camera={zoom:1,width:1600,height:900,region:[338,231,w,h],pixelRatio:1};
const renderer='Chromium WebGL, CanvasKit via SkiaContext, drawWorldEditor in Play';
writeFileSync(path('stillwater.json'),JSON.stringify({worldHash,source:sourceRevision(clips[0].bundleHash),renderer,camera,
 physicalIPhoneTested:false,simulationHz:60,clips,peers,stream,sha256:hash('stillwater.mp4')},null,2)+'\n');
console.log('Verified',video,stream);
