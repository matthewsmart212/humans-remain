import {createWebWorld} from '../../src/skia-web';
import {artFor,baseArt,cast,paint,scene} from './clearing';

const $=id=>document.getElementById(id),canvas=$('view');
const query=new URLSearchParams(location.search);
const windowFrames=240;
const bearings=['N','NE','E','SE','S','SW','W','NW'];
const start=cast.find(c=>c.id===query.get('id'))??cast[0];
const owned=new Set();
let wanted={};
let subject,shot,renderer,heading=6,night=false,wide=false,visible=true,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let last=0,rate=1,accumulator=0,revision=0,loading=false;
const mark=(parent,value)=>{
 for(const button of $(parent).querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.value===value));
};
function add(parent,value,label,click){
 const button=document.createElement('button');
 button.textContent=label;button.value=value;button.onclick=click;
 $(parent).append(button);return button;
}
function roster(group){
 mark('tabs',group);
 $('roster').replaceChildren();
 for(const c of cast.filter(c=>c.group===group)){
  const button=add('roster',c.id,c.name,()=>select(c));
  if(c.id==='yardkeeper'){
   const cut=document.createElement('span');cut.className='boss';cut.style.backgroundImage='url('+c.picture+')';button.prepend(cut);
  }else{const img=new Image();img.alt='';img.src=c.picture;button.prepend(img)}
 }
}
for(const group of new Set(cast.map(c=>c.group)))add('tabs',group,group,()=>select(cast.find(c=>c.group===group)));
const readout=document.createElement('span');$('compass').append(readout);
for(const [i,b] of bearings.entries()){
 const button=add('compass',b,'',()=>turn(i));
 button.setAttribute('aria-label','Face '+b);
 button.style.setProperty('--turn',i*45+'deg');
}
function turn(i){
 if(!shot||$('compass').hidden)return;
 heading=(i+8)%8;
 reset(shot.action,shot.frame);
}
function draw(){
 if(!shot||!renderer||loading)return;
 renderer.draw(shot.w);
 const position=shot.duration?shot.frame:shot.frame%windowFrames;
 $('seek').value=position;$('timer').textContent=(position/60).toFixed(2)+' s';
}
function reset(action,frame=0){
 if(!subject||loading)return;
 shot=scene(subject.id,action,heading);
 $('seek').max=(shot.duration||windowFrames)-1;
 $('compass').hidden=action==='On duty'||action==='Repair';
 mark('compass',bearings[heading]);readout.textContent=bearings[heading];
 mark('actions',action);
 shot.advanceTo(frame);
 canvas.setAttribute('aria-label',subject.name+' · '+action+' · '+bearings[heading]);
 last=0;accumulator=0;draw();
}
async function select(c,choice){
 const request=++revision;
 if(c.group!==subject?.group)roster(c.group);
 mark('roster',c.id);
 loading=true;$('loading').hidden=false;$('loading').textContent='Tracking '+c.name+'…';
 try{
  const sources=wanted=artFor(c.id);
  if(!renderer)renderer=await ready;
  if(request!==revision)return;
  // Load only the selected family. Keeping all five enemy atlases in memory
  // together would cost more than the playable scene on smaller phones.
  try{await renderer.loadImages(sources)}
  finally{
   // A previous selection can finish decoding after the current one.
   // Keep shared pages (e.g. predator strides) alive on either ordering.
   for(const key of Object.keys(sources))if(!(key in baseArt))owned.add(key);
   const unused=[...owned].filter(key=>!(key in wanted));
   if(unused.length)renderer.releaseImages(unused);
   for(const key of unused)owned.delete(key);
  }
  if(request!==revision)return;
  subject=c;loading=false;
  $('name').textContent=c.name;
  $('actions').replaceChildren();
  for(const a of c.actions)add('actions',a,a,()=>reset(a));
  const initial=choice&&c.actions.includes(choice)?choice:c.id==='patch'?'Walk':c.actions[3]??c.actions[0];
  reset(initial);
  $('loading').hidden=true;
  const url=new URL(location.href);url.searchParams.set('id',c.id);history.replaceState(null,'',url);
 }catch(error){
  if(request!==revision)return;
  loading=true;console.error(error);$('loading').textContent='Could not load this subject. Select it to retry.';
 }
}
function pause(value){
 playing=!value;
 $('pause').innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="'+
  (playing?'M5 4h5v16H5zM14 4h5v16h-5z':'M5 3v18l16-9z')+'"/></svg>';
 $('pause').setAttribute('aria-label',playing?'Pause':'Play');
 last=0;
}
function tick(){
 if(shot.duration&&shot.frame+1>=shot.duration)reset(shot.action);
 else shot.step();
}
$('pause').onclick=()=>pause(playing);
$('step').onclick=()=>{if(!shot||loading)return;pause(true);tick();draw()};
$('replay').onclick=()=>{if(shot)reset(shot.action);pause(false)};
$('rate').onclick=()=>{rate=rate===1?.5:rate===.5?.25:1;$('rate').textContent=rate+'×'};
$('seek').oninput=e=>{
 if(!shot||loading)return;
 pause(true);
 const start=shot.duration?0:shot.frame-shot.frame%windowFrames;
 reset(shot.action,start+Number(e.target.value));
};
$('night').onclick=()=>{night=!night;$('night').setAttribute('aria-pressed',String(night));draw()};
$('zoom').onclick=()=>{wide=!wide;$('zoom').setAttribute('aria-pressed',String(wide));draw()};
addEventListener('keydown',e=>{
 if(e.target instanceof HTMLInputElement||e.metaKey||e.altKey||e.ctrlKey)return;
 if(e.code==='ArrowRight'||e.code==='ArrowLeft'){e.preventDefault();turn(heading+(e.code==='ArrowRight'?1:-1))}
 if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();pause(playing)}
 if(e.code==='Period')$('step').click();
});
let resize;
new ResizeObserver(()=>{draw();clearTimeout(resize);resize=setTimeout(draw,180)}).observe(canvas);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0}).observe(canvas);
function animate(now){
 if(playing&&visible&&shot&&!loading){
  if(last)accumulator+=Math.min(now-last,100)*rate*.06;
  last=now;
  if(accumulator>=1){const n=Math.floor(accumulator);accumulator-=n;for(let i=0;i<n;i++)tick();draw()}
 }
 requestAnimationFrame(animate);
}
const ready=createWebWorld(canvas,(ctx,_atlas,imgs)=>{
 if(shot)paint(ctx,imgs,shot,canvas.width,canvas.height,night,wide?.72:1);
},{},{sources:baseArt,streamRivers:false});
pause(!playing);
select(start);
if(query.has('frames')){
 window.sampleCreature=n=>{
  if(!shot||loading)return null;
  reset(shot.action,n);
  return [shot.id,shot.action,heading,shot.frame,shot.w.player.hp];
 };
}else requestAnimationFrame(animate);
