import {yardPoint,yardUnit as U} from './depot-space';
import {yardWorksHaulAt,type YardWorksHaul} from './robot-yard-works-haul';
import type {Direction} from './survival-engine';
import type {YardResident} from './yard-residents';

type Pin=readonly [number,number];
const clamp=(p:number)=>Math.max(0,Math.min(1,p));
const ease=(p:number)=>{const a=clamp(p);return a*a*(3-2*a)};
const heading:Direction[]=['right','down-right','down','down-left','left','up-left','up','up-right'];
const span=(a:Pin,b:Pin)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const direction=(a:Pin,b:Pin)=>heading[(Math.round(Math.atan2(b[1]-a[1],b[0]-a[0])/(Math.PI/4))+8)%8];
function routePose(path:readonly Pin[],amount:number){
 const lengths=path.slice(1).map((p,i)=>span(path[i],p));
 const d=lengths.reduce((a,b)=>a+b,0)*clamp(amount);
 let leg=0,rem=d;
 while(leg<lengths.length-1&&rem>lengths[leg])rem-=lengths[leg++];
 const a=path[leg],b=path[leg+1],u=rem/(lengths[leg]||1);
 return {pin:[a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])] as Pin,distance:d*U,face:direction(a,b)};
}

export const yardDispatchTracks={
 sort:{id:'works-dispatch-sorter',path:[[1001,579],[1059,577]],start:.22,end:.47},
 cart:{id:'works-dispatch-cart',path:[[1073,578],[1077,601],[1080,627]],start:.47,end:.68},
 pack:{id:'works-dispatch-packer',path:[[1094,637],[1005,636],[1002,643]],start:.68,end:.88},
 archive:{id:'works-dispatch-rack',path:[[992,581],[992,603],[948,620],[950,673],[929,676]],start:.15,end:.82},
} as const;
export const yardDispatchCrewIds=Object.values(yardDispatchTracks).map(x=>x.id);
export type DispatchRole=keyof typeof yardDispatchTracks;
type FootTour={approach:readonly Pin[];back:readonly Pin[];leave:number;finish:number;home:number;face:Direction};
const tours:Record<Exclude<DispatchRole,'cart'>,FootTour>={
 sort:{approach:[[1051,563],[1049,590],[1010,590],yardDispatchTracks.sort.path[0]],
  back:[yardDispatchTracks.sort.path.at(-1)!,[1054,566],[1051,563]],leave:.113,finish:.51,home:.76,face:'up-left'},
 pack:{approach:[[1103,650],[1097,639],yardDispatchTracks.pack.path[0]],
  back:[yardDispatchTracks.pack.path.at(-1)!,[1042,650],[1082,653],[1103,650]],leave:.54,finish:.91,home:1.5,face:'up-left'},
 archive:{approach:[[959,611],[975,598],yardDispatchTracks.archive.path[0]],
  back:[yardDispatchTracks.archive.path.at(-1)!,[949,674],[952,645],[955,626],[959,611]],leave:-.09,finish:.89,home:1.58,face:'up'},
};
export function yardDispatchHaul(role:DispatchRole,t:number,anchorAt:(n:number)=>Pin){
 const s=yardDispatchTracks[role],tour=role==='cart'?undefined:tours[role];
 const toJob=tour?routePose(tour.approach,1).distance:0;
 return yardWorksHaulAt({id:role==='archive'?'housing-archive':
  role==='sort'?'plates-dispatch-sort-pickup':role==='cart'?'plates-dispatch-ground':'plates-dispatch-stock-carry',
  start:s.start,end:s.end,route:s.path,mode:role==='cart'?'cart':'carry',
  transfer:role==='sort'?.19:undefined,cartSide:role==='cart'?-1:undefined,walkerId:s.id,gaitOffset:toJob},t,anchorAt);
}

function dispatchAge(local:number,begin:number,work:number){
 // Keep the previous worker's return after the 70-second production clock
 // rolls over. These tours finish long before this clock reaches their start again.
 const age=local<45?local+70:local;
 return (age-begin)/work;
}
function emptyWorker(role:Exclude<DispatchRole,'cart'>,local:number,reduced:boolean):YardResident{
 const s=yardDispatchTracks[role],r=tours[role];
 const t=reduced?-4:dispatchAge(local,role==='archive'?79:71,role==='archive'?13:24);
 let pose=t>r.leave&&t<s.start?routePose(r.approach,ease((t-r.leave)/(s.start-r.leave))):
  t>r.finish&&t<r.home?routePose(r.back,ease((t-r.finish)/(r.home-r.finish))):undefined;
 const beside=t>=s.end&&t<=r.finish,waiting=t>=s.start&&t<s.end;
 const p=pose?.pin??(beside?s.path.at(-1)!:waiting?s.path[0]:r.approach[0]);
 return {...yardPoint(...p),id:s.id,kind:'scrap-walker',direction:pose?.face??r.face,
  moving:!!pose,walkDistance:(t>r.finish?routePose(r.approach,1).distance+routePose(s.path,1).distance:0)+(pose?.distance??0),
  activity:pose?'walk':'inspect',activityTime:0,remaining:0,next:0,duty:'lookout'};
}

/** The same cart and hauler are visible while parked, loaded, emptied,
 * and backed to the loading position. Empty and loaded poses share the
 * same painted handle contact and the caster route. */
export function yardEmptyDispatchCart(local:number,reduced:boolean):YardWorksHaul{
 const s=yardDispatchTracks.cart,p=reduced?-.5:dispatchAge(local,71,24);
 const returnStart=.82,returnEnd=1.23;
 const returning=p>returnStart&&p<returnEnd;
 const parkedAtUnload=p>=s.end&&p<=returnStart;
 const progress=returning?1-ease((p-returnStart)/(returnEnd-returnStart)):parkedAtUnload?1:0;
 // Match the exact facing and handle used on the way in. A wheeled dolly
 // can reverse on the same guide lane rather than jump through a 180° turn.
 const at=s.start+(.10+progress*.79)*(s.end-s.start);
 const pose=yardDispatchHaul('cart',at,()=>[0,0])!;
 // Run the step frames backwards with the return distance while the handle remains in view.
 const returnFeet=routePose(s.path,progress).distance;
 return {...pose,walker:{...pose.walker,moving:returning,walkDistance:returning?returnFeet:0,
  activity:returning?'walk':'work'}};
}
export function yardDispatchCrew(local:number,reduced:boolean){
 return (['sort','pack','archive'] as const).map(role=>emptyWorker(role,local,reduced));
}
