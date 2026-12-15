// From the repository root with hydrated art and FFmpeg with drawtext.
// node scripts/crew-proof/sites.mjs probe published.json .qa/sites-preview
// node scripts/crew-proof/sites.mjs record published.json .qa/sites
// Use compose instead of record to reuse a completed capture.
import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,statSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {promisify} from 'node:util';
import {sites,siteSamples,siteTicks} from './site-routes.mjs';

const [mode,world,out]=process.argv.slice(2);
assert(world&&out&&['probe','record','compose'].includes(mode),'Expected probe, record or compose, world JSON and output directory');
const base=resolve(out),panels=Object.entries(sites),preview=mode==='probe';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const worldHash=hash(readFileSync(world));
const file=(role,name)=>join(base,role,name);
if(mode!=='compose')await Promise.all(panels.map(async ([id,{role}])=>{
 const args=['scripts/engineer-proof/capture-pair.mjs',mode,role,base,world,'site',id];
 await promisify(execFile)(process.execPath,args,{env:{...process.env,TICKS:siteSamples.join(',')}});
 console.log('Captured',role,id);
}));

// Never mix two sprite builds or renders made from different world copies.
const upper=readFileSync('public/survival/field-motion/upper.webp'),cuts=readFileSync('src/field-upper.json');
const renderer=hash(readFileSync(file('hunter','renderer.cjs')));
const raw=role=>file(role,'harvest.rgba');
const total=siteTicks/2;
const shots=panels.map(([id,{role}])=>{
 const capture=JSON.parse(readFileSync(file(role,'capture.json')));
 const events=JSON.parse(readFileSync(file(role,'events.json')));
 const trace=JSON.parse(readFileSync(file(role,'trace.json')));
 assert(readFileSync(file(role,'upper.webp')).equals(upper));
 assert(readFileSync(file(role,'field-upper.json')).equals(cuts));
 assert.equal(hash(readFileSync(file(role,'renderer.cjs'))),renderer);
 assert.equal(events[0].detail[0],worldHash);
 assert.equal(events.at(-1).name,id==='workshop'?'Restored':id==='farm'?'Harvested':'Collected');
 assert.equal(capture.site,id);assert.equal(capture.role,role);
 assert.equal(capture.ticks,siteTicks);assert.equal(capture.zoom,1);
 assert.equal(capture.frames,preview?siteSamples.length:total);
 assert.equal(trace.length,siteTicks);
 assert(trace.every(([tick],i)=>tick===capture.first+i));
 assert(events.at(-1).tick>=capture.first&&events.at(-1).tick<capture.first+capture.ticks);
 return {id,role,capture,events};
});
const [,,w,h]=shots[0].capture.crop;
for(const shot of shots)assert.deepEqual(shot.capture.crop,shots[0].capture.crop);
const header=42,gap=4,width=2*w+gap,height=2*(h+header)+gap;
const font='fontfile=public/fonts/barlow-condensed-black.ttf';
const filters=panels.map(([,panel],i)=>[
 '['+i+':v]pad=iw:ih+'+header+':0:'+header+':color=0x16221e',
 'drawbox=x=0:y='+(header-2)+':w=iw:h=2:color=0x9b7c46:t=fill',
 "drawtext="+font+":fontsize=27:fontcolor=0xffe8bb:text='"+panel.role.toUpperCase()+"':x=16:y=20-ascent/2",
 "drawtext="+font+":fontsize=21:fontcolor=0xd6bb88:text='"+panel.label.toUpperCase()+"':x=w-text_w-16:y=20-ascent/2[p"+i+"]",
].join(','));
const layout=['0_0',w+gap+'_0','0_'+(h+header+gap),w+gap+'_'+(h+header+gap)].join('|');
const divider=y=>'drawbox=x='+(w+1)+':y='+y+':w=2:h=22:color=0x746343:t=fill';
filters.push(['[p0][p1][p2][p3]xstack=inputs=4:layout='+layout+':fill=0x16221e',
 divider(10),divider(h+header+gap+10),...(preview?[]:['scale=out_color_matrix=bt709'])].join(',')+'[v]');
const ffmpeg=args=>execFileSync('ffmpeg',['-v','error','-xerror','-y','-filter_complex_threads','2',...args]);
const graph=['-filter_complex',filters.join(';'),'-map','[v]','-threads','2'];
if(mode!=='compose'){
 for(const tick of siteSamples){
  const inputs=shots.flatMap(({role})=>['-i',file(role,'sample-'+tick+'.png')]);
  ffmpeg([...inputs,...graph,'-frames:v','1',join(base,'sites-'+tick+'.png')]);
 }
 console.log('Verified the four routes. Wrote',siteSamples.length,'frames to',base);
}
if(!preview){
 const video=join(base,'crew-at-work.mp4');
 const inputs=shots.flatMap(({role})=>{
  assert.equal(statSync(raw(role)).size,w*h*4*total);
  return ['-f','rawvideo','-pix_fmt','rgba','-r','30','-s',w+'x'+h,'-i',raw(role)];
 });
 ffmpeg([...inputs,...graph,'-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',video]);
 ffmpeg(['-i',video,'-f','null','-']);
 const [stream]=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height,r_frame_rate,duration,nb_frames','-of','json',video])).streams;
 assert.deepEqual([stream.width,stream.height,stream.r_frame_rate,Number(stream.nb_frames)],[width,height,'30/1',total]);
 const report={shots,stream,sha256:{world:worldHash,upper:hash(upper),renderer,video:hash(readFileSync(video))}};
 writeFileSync(join(base,'sites.json'),JSON.stringify(report,null,2)+'\n');
 console.log('Verified',video,stream);
}
