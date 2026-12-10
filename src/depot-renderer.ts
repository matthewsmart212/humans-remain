import {yardFixtureMaterialFilter} from './robot-yard-world-style';
import {yardReferenceShunterDrawables} from './robot-yard-service-shunt';
import {yardWorksFreightDrawables} from './robot-yard-works-freight';
import {drawYardWorksDispatch} from './robot-yard-works-dispatch';
import {drawYardWorksGround,yardWorksDrawables} from './robot-yard-works-art';
import {yardWorksResidentsAt,yardWorksRoomResidentsAt} from './robot-yard-works-residents';
import {factoryYardDrawables} from './robot-yard-fabrication-art';
import {yardResidentsForWorld} from './yard-residents';
import {drawYardPivotArm,yardPivotArmBounds} from './robot-yard-pivot-arm';
import {yardRailOperationDrawables} from './robot-yard-rail-operations';
import {clipYardGantryStructure,drawYardGantryContacts,yardGantryDrawables} from './robot-yard-gantry-operations';
import {residentDrawables} from './yard-resident-art';
import {robotYardDetailVisible,robotYardOverview,type DepotArtworkRequest} from './depot-art-stream';
import {repairBayPosts,robotYardFixtures} from './robot-yard-fixtures';
import {drawYardFloor} from './robot-yard-floors';
import {drawRobotYardGround,yardTrackVisible} from './robot-yard-ground';
import fixtureFrames from './robot-yard-overview.json';
import {depotEnabled} from './depot-layout';
import {yardPoint,yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';
import type {YardCover} from './railworks-cover';
import {STEP,type World} from './survival-engine';
import type {CoopPeer} from './coop-protocol';
import {layoutViews,visiblePlacements} from './layout-views';
import {placementBounds,type WorldLayout} from './world-layout';
import {yardBounds,yardDetailVisible,yardOverlaps,yardOverview,yardStoneFilter,yardTiles,type YardBox} from './yard-shell-art';
import {yardWallFaces} from './yard-shell-faces';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
const overviewFrames:Record<string,number[]>=fixtureFrames;
// The depot's buildings and walls are fixed in the same survey coordinates.
const facesOverFixtures=new Set(yardWallFaces.filter(face=>robotYardFixtures.some(
 fixture=>fixture.depth<=face.depth&&yardOverlaps(face.bounds,fixture.bounds)
)));

// Survey rectangles verified 100% opaque across earth + walls + paving (both overview
// and full-resolution tiles, eroded inward by 6 survey units for linear-filter safety).
// Outdoor terrain inside these boxes is completely overwritten by the depot ground pass.
const yardOpaqueRects:readonly YardBox[]=(
 [[337,87,696,813],[1033,402,396,362],[109,414,228,355],[1033,107,218,273],[554,900,399,92]] as const
).map(([u,v,w,h])=>({...yardPoint(u,v),width:w*yardUnit,height:h*yardUnit}));

export function depotOpaqueAreas(images:Images,layout?:WorldLayout):readonly YardBox[]{
 if(!depotEnabled(layout))return [];
 if(!images['yard-floor-earth']||!images['yard-floor-paving']||!images[yardOverview.key])return [];
 return yardOpaqueRects;
}

function drawCropped(ctx:CanvasRenderingContext2D,image:HTMLImageElement,sx:number,sy:number,sw:number,sh:number,b:YardBox,region:YardBox){
 const pad=2;
 const left=Math.max(b.x,region.x-pad),top=Math.max(b.y,region.y-pad);
 const right=Math.min(b.x+b.width,region.x+region.width+pad),bottom=Math.min(b.y+b.height,region.y+region.height+pad);
 const dw=right-left,dh=bottom-top;
 if(dw<=0||dh<=0)return;
 const kx=sw/b.width,ky=sh/b.height;
 ctx.drawImage(image,sx+(left-b.x)*kx,sy+(top-b.y)*ky,dw*kx,dh*ky,left,top,dw,dh);
}

function imageSize(image:HTMLImageElement){
 const raw=image as unknown as {width:number|(()=>number);height:number|(()=>number)};
 return {w:typeof raw.width==='function'?raw.width():raw.width,h:typeof raw.height==='function'?raw.height():raw.height};
}

function drawWalls(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport,region:YardBox){
 const overview=images[yardOverview.key];
 if(!yardDetailVisible(view)&&overview){
  const {w,h}=imageSize(overview);
  drawCropped(ctx,overview,0,0,w,h,yardBounds,region);
  return;
 }
 for(const tile of yardTiles){
  const b=tile.bounds;
  if(!yardOverlaps(region,b))continue;
  const image=images[tile.key];
  if(image){
   drawCropped(ctx,image,tile.sourceX,tile.sourceY,tile.width,tile.height,b,region);
  }else if(overview){
   drawCropped(ctx,overview,tile.x/5,tile.y/5,tile.width/5,tile.height/5,b,region);
  }
 }
}

// Keep contact shading on the terrain beneath the actors. Structural props
// share their surveyed foundations with collision; an open gantry has two feet.
function drawFixtureContacts(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport){
 const overview=images[robotYardOverview.key];
 ctx.save();
 ctx.fillStyle='#20170f45';
 ctx.strokeStyle='#21180f12';
 for(const f of robotYardFixtures){
  if(!yardOverlaps(view,f.bounds)||!(overview||images[f.key]))continue;
  for(const footprint of f.footprints){
   if(footprint.shape!=='polygon')continue;
   const offset=Math.min(5*yardUnit,footprint.hw*.16,footprint.hh*.28);
   ctx.beginPath();
   footprint.points.forEach(([x,y],i)=>{
    if(i===0)ctx.moveTo(x+offset*.75,y+offset);
    else ctx.lineTo(x+offset*.75,y+offset);
   });
   ctx.closePath();
   ctx.lineWidth=offset*2.8;ctx.stroke();
   ctx.lineWidth=offset*1.1;ctx.stroke();
   ctx.fill();
  }

 }
 ctx.restore();
}

/** The native renderer can replay these world-space commands as one SkPicture.
 * Keep all clock-, player- and scene-dependent work outside this pass. */
export type DrawStaticDepotGround=(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport)=>void;
export type DepotGroundPicture=(view:FoliageViewport,images:Images,draw:DrawStaticDepotGround)=>void;
const drawStaticDepotGround:DrawStaticDepotGround=(ctx,images,view)=>{
 drawRobotYardGround(ctx,images,view);
 if(!yardOverlaps(view,yardBounds,150))return;
 const wallRegion=(view as FoliageViewport&{cropBounds?:YardBox}).cropBounds??view;
 ctx.save();
 ctx.filter=yardStoneFilter;
 drawWalls(ctx,images,view,wallRegion);
 ctx.restore();
 drawYardFloor(ctx,images,view,'paving');
 drawFixtureContacts(ctx,images,view);
 drawYardWorksGround(ctx,images,view);
};

export function drawDepotGround(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport){
 const shellVisible=yardOverlaps(view,yardBounds,150);
 const visible=!w.scene&&depotEnabled(w.layout)&&(shellVisible||yardTrackVisible(view,150));
 const residents=w.scene?[...yardResidentsForWorld(w),...yardWorksRoomResidentsAt(w.scene.id,w.tick*STEP,!!w.weather?.reducedMotion)]
  :visible&&shellVisible?yardResidentsForWorld(w):[];
 const depot=ctx as CanvasRenderingContext2D&{requestDepotArtwork?:DepotArtworkRequest;drawDepotGroundPicture?:DepotGroundPicture};
 depot.requestDepotArtwork?.(visible,view,residents);
 if(!visible)return;
 if(depot.drawDepotGroundPicture)depot.drawDepotGroundPicture(view,images,drawStaticDepotGround);
 else drawStaticDepotGround(ctx,images,view);
 drawYardGantryContacts(ctx,view,w.tick*STEP,!!w.weather?.reducedMotion);
}

const placedBounds=new WeakMap<ReturnType<typeof layoutViews>,YardBox[]>();
function propsAtWalls(layout:WorldLayout){
 const index=layoutViews(layout);
 const cached=placedBounds.get(index);
 if(cached)return cached;
 const props=visiblePlacements(layout,yardBounds).map(p=>{
  const b=placementBounds(p);
  if(!p.rotation)return b;
  const radius=Math.max(Math.hypot(b.x-p.x,b.y-p.y),Math.hypot(b.x+b.width-p.x,b.y+b.height-p.y),
   Math.hypot(b.x-p.x,b.y+b.height-p.y),Math.hypot(b.x+b.width-p.x,b.y-p.y));
  return {x:p.x-radius,y:p.y-radius,width:radius*2,height:radius*2};
 });
 const boxes=props.filter(b=>yardWallFaces.some(face=>yardOverlaps(b,face.bounds)));
 placedBounds.set(index,boxes);
 return boxes;
}

export function addDepotDrawables(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,draws:Draw[],cover?:YardCover,peers:readonly CoopPeer[]=[]){
 const shellVisible=yardOverlaps(view,yardBounds);
 const reducedMotion=!!w.weather?.reducedMotion;
 const clock=w.tick*STEP;
 const machinery: (Draw&{bounds:YardBox;occludes?:(bounds:YardBox)=>boolean})[]=[];
 if(!w.scene){
  if(!depotEnabled(w.layout)||(!shellVisible&&!yardTrackVisible(view)))return;
  machinery.push(...yardRailOperationDrawables(ctx,images,view,reducedMotion?0:clock,reducedMotion));
  machinery.push(...yardGantryDrawables(ctx,images,view,clock,reducedMotion),...yardWorksFreightDrawables(ctx,images,view,clock,reducedMotion));
  if(shellVisible)machinery.push(...factoryYardDrawables(ctx,images,view,clock,reducedMotion),
   ...yardWorksDrawables(ctx,images,view,clock,reducedMotion),
   ...yardReferenceShunterDrawables(ctx,images,view,clock,reducedMotion));
  draws.push(...machinery);
  for(const operation of machinery)cover?.(operation,operation.bounds,operation.occludes);
  if(!shellVisible)return;
 }
 const residents=yardResidentsForWorld(w);
 const visibleResidents=residentDrawables(ctx,images,w.scene?[...residents,...yardWorksRoomResidentsAt(w.scene.id,clock,reducedMotion)]
  :[...residents,...yardWorksResidentsAt(clock,reducedMotion)],view,reducedMotion);
 draws.push(...visibleResidents);
 for(const resident of visibleResidents)cover?.(resident,resident.bounds);
 if(w.scene)return;
 // Only narrow faces are painted over actors. The decks, landings and stair treads are walked on.
 const depths=draws.map(drawable=>drawable.y);
 const fixtureDetail=robotYardDetailVisible(view);
 const overview=images[robotYardOverview.key];
 for(const fixture of robotYardFixtures){
  const b=fixture.bounds;
  const visualBounds=fixture.id==='crane-service-arm'?yardPivotArmBounds(b,clock,reducedMotion):b;
  if(!yardOverlaps(view,visualBounds))continue;
  const image=fixtureDetail||!overview?images[fixture.key]:undefined;
  const frame=overviewFrames[fixture.key];
  if(!image&&(!overview||!frame))continue;
  const materialFilter=yardFixtureMaterialFilter(fixture.id);
  const drawOriginalFixture=()=>{
   if(materialFilter){ctx.save();ctx.filter=materialFilter;}
   if(image)ctx.drawImage(image,b.x,b.y,b.width,b.height);
   else ctx.drawImage(overview,frame[0],frame[1],frame[2],frame[3],b.x,b.y,b.width,b.height);
   if(materialFilter)ctx.restore();
  };
  const drawFixture=fixture.id==='overhead-gantry'?()=>clipYardGantryStructure(ctx,b,drawOriginalFixture)
   :fixture.id==='crane-service-arm'?()=>drawYardPivotArm(ctx,b,clock,reducedMotion,drawOriginalFixture)
   :fixture.id==='dispatch-office'?()=>drawYardWorksDispatch(ctx,b,clock,reducedMotion,drawOriginalFixture)
   :drawOriginalFixture;
  const drawable={y:fixture.depth,draw:drawFixture};
  draws.push(drawable);
  cover?.(drawable,visualBounds);
  if(fixture.id==='mechanical-bay'){
   // The back wall sorts behind people working on the open floor. Replay
   // the shelter's posts and lintel in front of feet that are still inside.
   const front=b.y+b.height*.996;
   if(depths.some(y=>y>=fixture.depth&&y<front)){
    const face={y:front,draw:()=>{
     ctx.save();ctx.beginPath();
     const band=(left:number,top:number,right:number,bottom:number)=>{
      ctx.moveTo(b.x+left*b.width,b.y+top*b.height);
      ctx.lineTo(b.x+right*b.width,b.y+top*b.height);
      ctx.lineTo(b.x+right*b.width,b.y+bottom*b.height);
      ctx.lineTo(b.x+left*b.width,b.y+bottom*b.height);ctx.closePath();
     };
     band(0,0,1,.30);
     for(const [left,right] of repairBayPosts)band(left,.30,right,1);
     ctx.clip();drawFixture();ctx.restore();
    }};
    draws.push(face);cover?.(face,b);
   }
  }
 }
 // Limit wall-face replays to spans that an occupant, moving actor, or placed
 // prop actually overlaps behind the face, at both overview and walking zoom.
 const moving:{x:number;y:number;depth?:number}[]=[w.player,...w.enemies,...w.animals,...w.effects,...(w.bowArrows??[]),
  ...peers.filter(p=>p.sceneId==='camp')];
 for(const l of w.loot)moving.push({x:l.x,y:l.y,depth:l.flight?Math.min(l.y,l.flight.from.y):l.y});
 if(w.patchQuest)moving.push(w.patchQuest.position);
 const occupants:{bounds:YardBox;y?:number}[]=[
  ...(w.layout?propsAtWalls(w.layout).map(bounds=>({bounds})):[]),
  ...visibleResidents.map(r=>({bounds:r.bounds,y:r.y})),
  ...machinery.map(r=>({bounds:r.bounds,y:r.y})),
  ...moving.map(p=>({bounds:{x:p.x-160,y:p.y-300,width:320,height:340},y:p.depth??p.y})),
 ];
 for(const face of yardWallFaces){
  if(!yardOverlaps(view,face.bounds))continue;
  // Empty spans are already visible in the ground pass. Replay only where a
  // depth-sorted sprite or its contact shadow could appear behind this face.
  if(!facesOverFixtures.has(face)){
   if(!depths.some(y=>y>=face.bounds.y-40&&y<=face.depth))continue;
   if(!occupants.some(o=>(o.y===undefined||o.y<=face.depth)&&yardOverlaps(face.bounds,o.bounds)))continue;
  }
  const drawable={y:face.depth,draw:()=>{
   ctx.save();
   const native=ctx as CanvasRenderingContext2D&{clipStaticPolygon?:(points:readonly {x:number;y:number}[])=>void};
   if(native.clipStaticPolygon)native.clipStaticPolygon(face.points);
   else{
    ctx.beginPath();ctx.moveTo(face.points[0].x,face.points[0].y);
    for(let i=1;i<face.points.length;i++)ctx.lineTo(face.points[i].x,face.points[i].y);
    ctx.closePath();ctx.clip();
   }
   ctx.filter=yardStoneFilter;
   drawWalls(ctx,images,view,face.bounds);ctx.restore();
  }};
  draws.push(drawable);cover?.(drawable,face.bounds);
 }
}
