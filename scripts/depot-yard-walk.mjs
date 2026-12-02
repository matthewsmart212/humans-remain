import assert from 'node:assert/strict';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// Visit each sector in a continuous run. Grid cameras can see roof tops and
// bedrock; this pass records where the actual actor can travel on each side.
export function replayYardRoute({game,world,view,capture,makeFree,span,unit,survey,save}){
 const w=world,trace=[],sectors=[],frames=[];
 let ticks=0;
 const step=(dx,dy,sprint=false)=>{
  game.stepCampPlaySession(w,{x:dx,y:dy},sprint,false);ticks++;
  assert(w.phase!=='over','The inspection run remains active');
  if(ticks%15===0)trace.push(survey(w.player));
 };
 function clearLine(from,to){
  const d=distance(from,to),n=Math.max(1,Math.ceil(d/20));
  for(let k=1;k<=n;k++){
   const x=from.x+(to.x-from.x)*k/n,y=from.y+(to.y-from.y)*k/n;
   if(game.worldBlocked(w,x,y,21))return false;
  }
  return true;
 }
 function walkLine(to){
  let stalled=0;
  for(let tries=0;tries<3000;tries++){
   const previous=distance(w.player,to);if(previous<7)return true;
   const dx=(to.x-w.player.x)/previous,dy=(to.y-w.player.y)/previous;
   step(dx,dy);
   stalled=distance(w.player,to)>previous-.1?stalled+1:0;
   if(stalled>8)return false;
  }
  return false;
 }
 function walkTo(to){
  if(clearLine(w.player,to))return walkLine(to);
  const route=game.pathTo(w.player,to,w,Infinity,21);
  if(!route.length)return distance(w.player,to)<20;
  route.push(to);
  for(let i=0;i<route.length;i++){
   // Use the longest collision-tested direct reach to cut harmless grid
   // corners, then feed the ordinary joystick and movement simulation.
   while(i+1<route.length&&clearLine(w.player,route[i+1]))i++;
   if(!walkLine(route[i]))return false;
  }
  return distance(w.player,to)<20;
 }
 w.playTestTools={invincible:true,unlimitedHealth:true,unlimitedStamina:false,freezeDayNight:true};
 Object.assign(w.player,game.DEPOT_GATE_CONTROL);
 const latch=game.playInteraction(w);
 assert.equal(latch?.target?.id,'depot-main');
 frames.push(capture('route','gate-closed',w,view,{step:0}));
 assert(latch.perform());
 for(let i=0;i<80;i++){
  step(0,0);
  if(i===32){
   const amount=game.depotAccessAmount(w,'depot-main');
   assert(amount>.1&&amount<.9,'The real leaves are in transit');
   frames.push(capture('route','gate-opening',w,view,{step:ticks,amount}));
  }
 }
 assert(game.depotMainGateOpen(w),'The ordinary interior release opens the gate for the continuous traverse');
 frames.push(capture('route','gate-open',w,view,{step:ticks}));
 const c=game.editorCamera(1280,590,w,view,1);
 const vw=1280/c.scale/unit,vh=590/c.scale/unit,cols=span(1536,vw),rows=span(1024,vh);
 // Start at the southern approach. Alternate direction each row to stay local.
 for(const [n,row] of [...rows.keys()].reverse().entries()){
  const line=n%2?[...cols.keys()].reverse():[...cols.keys()];
  for(const col of line){
   const id=String.fromCharCode(65+row)+(col+1);
   const mx=cols[col],my=rows[row]+vh*.03;
   const offsets=[[0,0],[-.16,0],[.16,0],[0,-.25],[0,.25],[-.23,-.26],[.23,-.26],[-.23,.26],[.23,.26],
    [-.42,-.41],[.42,-.41],[-.42,.41],[.42,.41]];
   const old=ticks;
   let reached;
   for(const [dx,dy] of offsets){
    const point=makeFree(w,game.yardPoint(mx+dx*vw,my+dy*vh));
    if(Math.abs(point.x-game.yardPoint(mx,my).x)>vw*unit*.47||Math.abs(point.y-game.yardPoint(mx,my).y)>vh*unit*.47)continue;
    if(walkTo(point)){reached=point;break}
   }
   sectors.push({id,reachable:!!reached,feet:reached?survey(w.player):null,steps:ticks-old});
   if(reached&&[0,3,6].includes(col)){
    frames.push(capture('route',id,w,view,{step:ticks}));
   }
   console.log('Route '+id+': '+(reached?'walked':'camera only')+' · '+(ticks-old)+' steps');
   save('route',{steps:ticks,sectors,trace,frames});
  }
 }
 assert(sectors.length===cols.length*rows.length);
 assert(sectors.every(s=>s.reachable),'The survivor can visit every previously reachable yard sector: '+sectors.filter(s=>!s.reachable).map(s=>s.id).join(', '));

}

export async function replayShaftRoute({game,world,view,capture,images,sources,save}){
 const scene=game.DEPOT_SHAFT_SCENE;
 Object.assign(sources,scene.images,{[scene.terrain.key]:scene.terrain.url});
 // The test uses the shipped Skia decoder synchronously. SceneTravel still
 // chooses and transfers to the real destinations with their own collisions.
 const prepared=new Set();
 const resources={pin(){},ready:id=>prepared.has(id),async prepare(id){
  if(id===scene.id){assert(images[scene.terrain.key]);prepared.add(id)}
 }};
 const travel=new game.SceneTravel(world,resources);
 const trace=[],frames=[];
 const opened=new Set();
 let steps=0;
 const sim=(x=0,y=0)=>{
  if(!travel.busy)game.stepCampPlaySession(travel.current,{x,y},false,false);
  travel.tick(game.STEP);
  steps++;
  if(steps%12===0&&travel.current.scene)trace.push([Math.round(travel.current.player.x),Math.round(travel.current.player.y)]);
 };
 async function hatch(key){
  const session=travel.current;
  const action=game.playInteraction(session);
  assert.equal(action?.key,key,'The real hatch interaction is available');
  assert(action.perform(),'The survivor lifts '+key);opened.add(key);
  for(let i=0;i<300;i++){
   sim();await Promise.resolve();
   if(i===16)frames.push(capture('passage',key+'-opening',session,view,{step:steps}));
   if(travel.current!==session&&!travel.busy)return;
  }
  throw Error('The animated hatch did not transfer the survivor: '+key+' '+travel.error);
 }
 try{
  Object.assign(world.player,game.DEPOT_SHAFT_ENTRANCE,{moving:false,direction:'up'});
  await hatch('depot-hatch-outside');
  assert.equal(travel.current.scene?.id,scene.id);
  const start={...travel.current.player},end=scene.portals[1].area;
  const goal=end.reduce((p,[x,y])=>({x:p.x+x/end.length,y:p.y+y/end.length}),{x:0,y:0});
  let nextFrame=0;
  while(distance(travel.current.player,goal)>7){
   const p=travel.current.player,d=distance(p,goal);
   sim((goal.x-p.x)/d,(goal.y-p.y)/d);
   assert(!game.worldBlocked(travel.current,p.x,p.y,19),'Real shaft footsteps stay on the walkway');
   const progress=1-distance(p,goal)/distance(start,goal);
   if(progress>=nextFrame*.1&&nextFrame<10){
    frames.push(capture('passage','walk-'+String(nextFrame).padStart(2,'0'),travel.current,view,{step:steps}));
    nextFrame++;
   }
   assert(steps<2500,'The passage is traversable from its street stairs to the yard ladder');
  }
  frames.push(capture('passage','ladder',travel.current,view,{step:steps}));
  await hatch('depot-hatch-inside');
  assert(!travel.current.scene,'The second ladder returns to the playable yard');
  assert(distance(travel.current.player,game.DEPOT_SHAFT_HATCH)<110,'Return footing is beside the inner hatch');
  frames.push(capture('passage','return-to-yard',travel.current,view,{step:steps}));
  save('passage',{steps,opened:[...opened],trace,frames});
 }finally{travel.dispose()}
}
