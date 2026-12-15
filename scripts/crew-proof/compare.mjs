// From the root, with hydrated art, npm dependencies and FFmpeg with drawtext.
// node scripts/crew-proof/compare.mjs probe  published.json .qa/crew-preview
// node scripts/crew-proof/compare.mjs record published.json .qa/crew
// Use compose in place of record to re-encode a completed recording.
import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync,openSync,readFileSync,readSync,statSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {promisify} from 'node:util';

const [mode,world,out]=process.argv.slice(2);
assert(world&&out&&['probe','record','compose'].includes(mode),'Supply probe, record or compose, a world JSON file and an output directory');
const base=resolve(out),roles=['hunter','survivor','engineer','medic'];
const preview=mode==='probe',samples=[825,941,1119,1181,1281,1321,1341,1431,1593,1641,1655,1677];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const worldHash=hash(readFileSync(world));
const file=(role,name)=>join(base,role,name);
if(mode!=='compose')await Promise.all(roles.map(async role=>{
 const args=['scripts/engineer-proof/capture-pair.mjs',mode,role,base,world,'crew'];
 await promisify(execFile)(process.execPath,args,{env:{...process.env,TICKS:samples.join(',')}});
 console.log('Captured',role);
}));

// Match every simulation tick, even the ones between recorded frames.
function shared(name){
 const bytes=readFileSync(file(roles[0],name));
 for(const role of roles.slice(1))assert(readFileSync(file(role,name)).equals(bytes),role+' differs from Hunter in '+name);
 return bytes;
}
const capture=JSON.parse(shared('capture.json')),events=JSON.parse(shared('events.json')),trace=shared('trace.json');
const {first,ticks,crop:[left,top,w,h]}=capture,total=ticks/2;
assert.equal(capture.frames,preview?samples.length:total);
assert.equal(JSON.parse(trace).length,ticks);
assert.equal(events[0].detail[0],worldHash);
assert.equal(events.at(-1).name,'Collected');
assert.equal(events.at(-1).detail[0],4);
assert(shared('field-upper.json').equals(readFileSync('src/field-upper.json')),'Sprite positions changed during recording');
const upper=shared('upper.webp');
assert(upper.equals(readFileSync('public/survival/field-motion/upper.webp')),'Sprite art changed during recording');
const rendererHash=hash(shared('renderer.cjs'));

const gap=4,header=48,width=roles.length*(w+gap)-gap,height=h+header;
const filters=[
 'xstack=inputs=4:layout='+roles.map((_,i)=>i*(w+gap)+'_0').join('|')+':fill=0x16221e',
 'pad='+width+':'+height+':0:'+header+':color=0x16221e',
 'drawbox=x=0:y='+(header-2)+':w=iw:h=2:color=0x9b7c46:t=fill'
];
for(const [i,role] of roles.entries()){
 const x=i*(w+gap);
 if(i)filters.push('drawbox=x='+(x-3)+':y=12:w=2:h=22:color=0x746343:t=fill');
 filters.push("drawtext=fontfile=public/fonts/barlow-condensed-black.ttf:fontsize=29:fontcolor=0xffe8bb:text='"+role.toUpperCase()+"':x="+(x+w/2)+"-text_w/2:y=23-ascent/2");
}
const raw=role=>file(role,'harvest.rgba');
const ffmpeg=args=>execFileSync('ffmpeg',['-v','error','-xerror','-y','-filter_complex_threads','2',...args]);
const graph=filters.join(',');
if(preview){
 for(const tick of samples){
  const inputs=roles.flatMap(role=>['-i',file(role,'sample-'+tick+'.png')]);
  ffmpeg([...inputs,'-filter_complex',graph+'[v]','-map','[v]','-frames:v','1','-threads','2',join(base,'crew-'+tick+'.png')]);
 }
 console.log('Matched all four pose traces. Wrote',samples.length,'stills to',base);
 process.exit(0);
}

// Ignore the actor's footprint. The world, particles and camera must agree
// everywhere else, and no character may fall back to the Hunter sprite.
const pixels=roles.map(()=>new Uint32Array(w*h));
const files=roles.map(role=>{
 assert.equal(statSync(raw(role)).size,total*w*h*4);
 return openSync(raw(role),'r');
});
const cx=capture.width/2-left,feet=Math.round(capture.height*.53)-top;
const minimum=roles.map(()=>w*h);
for(let f=0;f<total;f++)for(const [i,fd] of files.entries()){
 const frame=pixels[i];
 assert.equal(readSync(fd,frame),frame.byteLength);
 if(!i)continue;
 let changed=0;
 for(let p=0;p<frame.length;p++)if(frame[p]!==pixels[0][p]){
  const x=p%w,y=Math.floor(p/w);
  if(Math.abs(x-cx)>100||y<feet-160||y>feet+16)assert.fail(roles[i]+' scenery differs at tick '+(first+2*f)+' at '+x+', '+y);
  changed++;
 }
 assert(changed>1000,roles[i]+' missing outfit at tick '+(first+2*f));
 minimum[i]=Math.min(minimum[i],changed);
}
files.forEach(fd=>closeSync(fd));
const video=join(base,'crew-at-the-oak.mp4');
const inputs=roles.flatMap(role=>['-f','rawvideo','-pix_fmt','rgba','-r','30','-s',w+'x'+h,'-i',raw(role)]);
ffmpeg([...inputs,'-filter_complex',graph+',scale=out_color_matrix=bt709[v]','-map','[v]',
 '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-threads','3',
 '-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',video]);
ffmpeg(['-i',video,'-f','null','-']);
const [stream]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height,r_frame_rate,duration,nb_frames','-of','json',video])).streams;
assert.deepEqual([stream.width,stream.height,stream.r_frame_rate,Number(stream.nb_frames)],[width,height,'30/1',total]);
const minimumDifferentPixels=Object.fromEntries(roles.slice(1).map((role,i)=>[role,minimum[i+1]]));
const report={roles,capture,stream,events,minimumDifferentPixels,sha256:{world:worldHash,upper:hash(upper),renderer:rendererHash,trace:hash(trace),video:hash(readFileSync(video))}};
writeFileSync(join(base,'comparison.json'),JSON.stringify(report,null,2)+'\n');
console.log('Matched',ticks,'simulation ticks for each role and verified',video,stream);
