// node compose-pair.mjs .qa/pair
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const base=resolve(process.argv[2]||'.qa/pair');
const roles=['hunter','engineer'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const probe=Number(process.argv[3]);
const w=704,h=646,total=416;
const labels=[
 [0,'At rest'],[15,'Turn'],[29,'Walk   •   E'],[50,'Walk   •   NE'],[71,'Walk   •   N'],
 [86,'Walk   •   NW'],[101,'Walk   •   W'],[122,'Walk   •   SW'],[143,'Walk   •   S'],[158,'Walk   •   SE'],
 [173,'Sprint   •   E'],[190,'Sprint   •   NE'],[227,'Stop'],[242,'Equip   •   Wood axe'],[255,'Chop   •   E'],[389,'Four logs']
];
const headers=[
 'xstack=inputs=2:layout=0_0|708_0:fill=0x171f1d',
 'pad=1412:704:0:58:color=0x171f1d',
 'drawbox=x=0:y=56:w=1412:h=2:color=0x967a47:t=fill'
];
function draw(text,x,y,size,font,color,range){
 const label="drawtext=fontfile=public/fonts/"+font+".ttf:fontsize="+size+":text='"+text+"':fontcolor=0x"+color+":x="+x+":y="+y;
 return range?label+":enable='between(n,"+range[0]+","+range[1]+")'":label;
}
headers.push(draw('HUNTER','(704-text_w)/2',14,34,'barlow-condensed-black','ffe4ad'));
headers.push(draw('ENGINEER','708+(704-text_w)/2',14,34,'barlow-condensed-black','ffe4ad'));
for(const [i,[start,text]] of labels.entries()){
 const last=(labels[i+1]?.[0]??total)-1;
 if(probe&&(probe<815+2*start||probe>815+2*last))continue;
 headers.push(draw(text,'(w-text_w)/2','28-ascent/2',25,'barlow-medium','e6e0cc',probe?null:[start,last]));
}
const args=['-v','error','-xerror','-filter_complex_threads','2','-y'];
for(const role of roles){
 if(probe)args.push('-i',join(base,role,'sample-'+probe+'.png'));
 else{
  const raw=join(base,role,'harvest.rgba');
  assert.equal(statSync(raw).size,w*h*4*total);
  args.push('-f','rawvideo','-pix_fmt','rgba','-r','30','-s',w+'x'+h,'-i',raw);
 }
}
function run(exe,args){
 const result=spawnSync(exe,args,{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr||String(result.error));return result.stdout;
}
if(probe){
 run('ffmpeg',[...args,'-filter_complex',headers.join(',')+'[v]','-map','[v]','-frames:v','1','-threads','2',join(base,'pair-'+probe+'.png')]);
 process.exit();
}
const same=key=>{
 const pair=roles.map(role=>readFileSync(join(base,role,key+'.json')));
 assert.equal(digest(pair[0]),digest(pair[1]),'Mismatched '+key);
 return JSON.parse(pair[0]);
};
const trace=same('trace'),events=same('events');
assert.equal(trace.length,832);
assert.equal(events.at(-1).detail[0],4);
const file=join(base,'hunter-and-engineer.mp4');
run('ffmpeg',[...args,'-filter_complex',headers.join(',')+',scale=out_color_matrix=bt709[v]','-map','[v]','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-threads','3','-c:v','libx264','-preset','veryfast','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',file]);
run('ffmpeg',['-xerror','-v','error','-i',file,'-f','null','-']);
const stream=JSON.parse(run('ffprobe',['-v','error','-show_entries','stream=width,height,r_frame_rate,duration,nb_frames','-of','json',file])).streams[0];
assert.equal(Number(stream.nb_frames),total);assert.equal(stream.r_frame_rate,'30/1');
const summary={roles,stream,sha256:digest(readFileSync(file)),play:{width:1600,height:900,zoom:1,crop:[448,83,w,h]},simulation:{firstTick:815,ticks:trace.length,Hz:60,matched:roles,traceSha256:digest(JSON.stringify(trace))},events};
writeFileSync(join(base,'comparison.json'),JSON.stringify(summary,null,2)+'\n');
console.log('Both routes and pose traces match',stream,summary.sha256);
