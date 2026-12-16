import {readStartProfile,START_PROFILE_KEY} from '../../src/start-profile';
import {survivorRole} from '../../src/survivor-roles';
import {createWebWorld} from '../../src/skia-web';
import {QUICK_ITEMS,selectedQuickItem} from '../../src/quick-items';
import {roles,practice,perform,duration,actionLabel,drawFormation,sources,bearings} from './drill';

const $=id=>document.getElementById(id);
const canvas=$('actors'),width=matchMedia('(max-width:610px) and (min-height:501px), (max-width:610px) and (orientation:portrait)');
let chosen='hunter',demo=-1,team,renderer;
function mark(buttons,test){
 for(const [index,button] of Array.from(buttons).entries()){
  button.setAttribute('aria-pressed',String(test(button,index)));
 }
}
function choose(id){
 chosen=id;
 mark($('crew').children,button=>button.value===id);
 $('play').querySelector('span').textContent='Play '+survivorRole(id).label;
}
for(const id of roles){
 const button=document.createElement('button');
 button.textContent=survivorRole(id).label;
 button.value=id;
 button.onclick=()=>choose(id);
 $('crew').append(button);
}
choose('hunter');
$('play').onclick=()=>{
 try{
  const profile=readStartProfile(localStorage.getItem(START_PROFILE_KEY));
  localStorage.setItem(START_PROFILE_KEY,JSON.stringify({...profile,role:chosen}));
 }catch{
  $('note').textContent='Enable local storage to keep your choice when you open the game.';
  return;
 }
 location.href='/?proof='+chosen;
};

for(const {id,label} of QUICK_ITEMS)$('gear').add(new Option(label,id));
function sync(){
 const {facing,pace,item}=team[0];
 $('direction').textContent=bearings[facing];
 $('gear').value=item;
 const w=team[0].w;
 const lit=item==='torch'?w.torchOn:item==='scanner'?w.patchQuest.scannerOn:undefined;
 $('use').textContent=lit===undefined?actionLabel(item):lit?'Turn off':'Turn on';
 mark($('pace').children,(_,i)=>i===pace);
 $('routine').querySelector('span').textContent=demo<0?'Show moves':'Stop demo';
}
function manual(command){
 if(!renderer)return;
 demo=-1;
 for(const actor of team)command(actor);
 sync();
}
const turn=direction=>manual(a=>a.facing=(a.facing+direction+8)%8);
$('left').onclick=()=>turn(-1);
$('right').onclick=()=>turn(1);
$('gear').onchange=()=>manual(a=>a.item=$('gear').value);
$('use').onclick=()=>manual(a=>a.act());
$('dodge').onclick=()=>manual(a=>a.dodge());
Array.from($('pace').children).forEach((button,i)=>button.onclick=()=>manual(a=>a.pace=i));
$('routine').onclick=()=>{
 if(!renderer)return;
 if(demo>=0)return manual(a=>a.pace=0);
 team=roles.map(practice);demo=0;sync();
};
window.addEventListener('keydown',event=>{
 if(event.altKey||event.metaKey||event.ctrlKey||['VIDEO','SELECT'].includes(event.target.tagName))return;
 if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
  event.preventDefault();turn(event.key==='ArrowRight'?1:-1);
 }
});

const captions={
 'crew-at-the-oak':'Four fresh Survival runs at walking zoom. Watch the turns, sprint, stop and first four logs.',
 fieldwork:'From the oak to the smallholding. The workshop, rock and crops use prepared starts for the close comparison.',
 stillwater:'Stillwater in daylight and at night. Follow the float through the bite, reel and catch.',
 kit:'The practice clearing in motion. The crew switch gear together, cast, mend, eat and dodge.'
};
const film=document.querySelector('video');
for(const button of $('reels').children)button.onclick=()=>{
 const name=button.dataset.film;
 mark($('reels').children,b=>b===button);
 film.removeAttribute('poster');
 film.src='/docs/qa/character-motion/media/crew/'+name+'.mp4';
 $('caption').textContent=captions[name];
 film.play().catch(()=>{});
};

function resize(){
 const columns=width.matches?2:4;
 canvas.style.aspectRatio=(columns*336)+' / '+(354*(4/columns));
}
async function init(){
 // Show the outfits unobstructed. Keep the scripted gear changes in the motion demo.
 team=roles.map(practice);
 for(const actor of team){actor.item='fists';for(let i=0;i<22;i++)actor.step()}
 sync();resize();
 renderer=await createWebWorld(canvas,(ctx,_atlas,imgs)=>{
  // WebWorld owns the physical surface and debounces rotation. Use the
  // dimensions it actually drew, including the current device pixel ratio.
  const columns=canvas.width/canvas.height>2?4:2;
  ctx.scale(canvas.width/(336*columns),canvas.height/(354*4/columns));
  drawFormation(ctx,imgs,team,columns);
 },{},{sources,streamRivers:false});
 let time=0,last=0,visible=true;
 const draw=()=>renderer.draw(team[0].w);
 const tick=()=>{
  if(demo<0){
   const before=team[0].w.player.equipped;
   for(const actor of team)actor.step();
   if(before!==team[0].w.player.equipped)sync();
  }
  else{
   for(const actor of team)perform(actor,demo);
   if(++demo>=duration)demo=-1;
   if(demo<0||demo%3===1)sync();
  }
 };
 width.addEventListener('change',resize);
 let resizeTimer;
 new ResizeObserver(()=>{
  draw();clearTimeout(resizeTimer);resizeTimer=setTimeout(draw,150);
 }).observe(canvas);
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0}).observe(canvas);
 function animate(now){
  if(visible){
   if(last)time+=Math.min(100,now-last);
   if(time>=1000/60){
    while(time>=1000/60){tick();time-=1000/60}
    draw();
   }
   last=now;
  }
  requestAnimationFrame(animate);
 }
 draw();
 $('loading').hidden=true;
 // Explicit frame stepping for the headless preview test. Never enters Play.
 if(new URLSearchParams(location.search).has('frames')){
  window.advanceFrames=n=>{
   while(n-->0)tick();
   draw();
   return team.map(({w})=>[w.survivorRole,selectedQuickItem(w),w.player.direction,w.player.walkDistance,w.tick]);
  };
 }else requestAnimationFrame(animate);
}
init().catch(error=>{
 console.error(error);
 $('loading').textContent='The clearing could not load. Refresh to retry.';
});
