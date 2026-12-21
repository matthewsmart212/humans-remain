import {EAST_RELAY_ID} from './east-relay';
import {depotEnabled} from './depot-layout';
import {depotLength,depotPoint,yardPoint} from './depot-space';
import {ORIGINAL_GROUND_BOUNDS,YARD_GROUND_BOUNDS,WIND_PASS_GROUND_BOUNDS,WIND_RIDGE_GROUND_BOUNDS} from './world-ground';
import {returnTrail,windPassTrail} from './wind-pass-ground';
import {yardTrail} from './yard-approach';
import {robotYardRails} from './robot-yard-track';
import {robotYardFixtures} from './robot-yard-fixtures';
import {YARD_SHELL_OUTLINE,YARD_SHELL_WALL_RUNS} from './yard-shell-collision';
import {FISHING_PIER_ID} from './fishing-site-art';
import {EVACUATION_VAN_ID} from './evacuation-van-art';
import {SMALLHOLDING_COTTAGE_ID} from './smallholding-cottage';
import {IRON_MINE_ENTRANCE_ID} from './iron-mine-entrance';
import {ABANDONED_CAMP_ID} from './abandoned-camp-art';
import {MAP_WIDTH,MAP_HEIGHT} from './factory-map';
import {usesPaintedHomeTerrain} from './terrain-art';
import {OUTDOOR_FOOTPRINT} from './outdoor-terrain';
import {worldBounds,rectBounds,type WorldBounds} from './world-bounds';
import {ASSET_BY_ID,type WorldAsset} from './world-assets';
import {placementBounds,placementPoint,insideBuilding,type Placement,type WorldLayout} from './world-layout';
import {ASSET_CONNECTIONS,imagePoint} from './world-scenes';
import {TREE_ART} from './tree-chopping';
import {mapBuildingArt,mapWallsArt,type MapArtKind,type MapIllustration} from './player-map-art';
import {CAMP_MAP_WALL_PATHS,isCampMapWall,circularCampMapWallPaths} from './player-map-camp-wall';
import {pixels as paperSize} from '../public/maps/world-illustrated.json';
import type {Direction,Vec,World} from './survival-engine';

/** Illustrated cartography registered to the actual water masks and road data.
 * Only ground is baked: engraved objects and landmarks follow the live layout. */
export const PLAYER_MAP_TERRAIN_URL='/maps/world-illustrated.webp';
export const PLAYER_MAP_MAX_ZOOM=12;
export type PlayerMapImage={id:string;url:string;x:number;y:number;width:number;height:number;flipX?:boolean;flipY?:boolean;crop?:readonly [number,number,number,number];opacity?:number};
export type PlayerMapScene={id:string;name:string;bounds:WorldBounds;images:PlayerMapImage[];footprint:Vec[][]};
/** `parts` joined is `path`; `bounds` holds [left,top,right,bottom] for each
 * part so a region can be drawn from only the subpaths that reach it. */
export type PlayerMapPath={id:string;path:string;fill:string;stroke?:string;strokeWidth?:number;parts?:readonly string[];bounds?:readonly number[]};
export type PlayerMapLandmark={id:string;kind:'camp'|'well'|'bunker'|'mine'|'vehicle'|'fishing'|'depot'|'headquarters'|'storage'|'building'|'windmill'|'tent';label:string;x:number;y:number;caption?:Vec;minScale?:number};
// Centred 24-unit pen strokes for both the SVG and Skia atlas overlays.
export const WIND_MARKS={
 windmill:'M-5 11L-2 1H2L5 11M-4 7H4M-7 11H7M0 -5L-2 -11H2L0 -5L6 -7V-3L0 -5L2 1H-2L0 -5L-6 -3V-7Z',
 tent:'M-11 8L-3 -7L4 8ZM-3 -7L5 -8L11 5L4 8M-7 8L-3 0L0 8M-3 -7V-11',
};
export type PlayerMapFeatures={paths:PlayerMapPath[];landmarks:PlayerMapLandmark[];illustrations:MapIllustration[]};
export type PlayerMapView={x:number;y:number;width:number;height:number;scale:number};

const HEADINGS:Record<Direction,number>={up:0,'up-right':45,right:90,'down-right':135,down:180,'down-left':225,left:270,'up-left':315};
/** Clockwise degrees for an arrow initially pointing north. The game already
 * stores screen/world directions: +x is east and +y is south. */
export const playerMapHeading=(direction:Direction):number=>HEADINGS[direction]??0;
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const rectangle=(x:number,y:number,width:number,height:number):Vec[]=>[{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}];

// The engraved river, bridges and camp are registered to the original map.
// Reflect its unmarked corner along each edge to continue the grain without
// a hard seam. Both clients clip these draws to the joined terrain outline.
function atlasRect(r:{x:number;y:number;width:number;height:number}){
 return {...depotPoint(r.x,r.y),width:depotLength(r.width),height:depotLength(r.height)};
}
const home=atlasRect(ORIGINAL_GROUND_BOUNDS),wing=atlasRect(YARD_GROUND_BOUNDS),pass=atlasRect(WIND_PASS_GROUND_BOUNDS);
const ridge=atlasRect(WIND_RIDGE_GROUND_BOUNDS);
function atlasPaper():PlayerMapImage[]{
 const base={id:'world-terrain',url:PLAYER_MAP_TERRAIN_URL,...home};
 const side=home.x+(wing.x>home.x?home.width:-home.width),north=home.y-home.height;
 // Beyond the shoulder, a longer reflection would copy the western river
 // and a bridge onto the ridge. Fold the blank edge back at the shoulder,
 // meeting the same row of paper pixels. Bleed outside the footprint clip.
 const x=ridge.x-100,width=ridge.width+200;
 const paper:PlayerMapImage={...base,id:'ridge-paper',x,width,y:ridge.y,height:pass.y-ridge.y,
  crop:[(x-home.x)*paperSize.width/home.width,0,width*paperSize.width/home.width,(home.y-pass.y)*paperSize.height/home.height]};
 return [base,{...base,id:'yard-paper-north',y:north,flipY:true},
  {...base,id:'yard-paper-side',x:side,flipX:true},
  {...base,id:'yard-paper-corner',x:side,y:north,flipX:true,flipY:true},paper];
}
function atlasOutline(){
 // Trace the union once so the inside corner has no overlapping border lines.
 const east=wing.x>home.x;
 const [far,near]=east?[home.x,home.x+home.width]:[home.x+home.width,home.x];
 const [inner,outer]=east?[wing.x,wing.x+wing.width]:[wing.x+wing.width,wing.x];
 const [west,eastEdge]=east?[pass.x,pass.x+pass.width]:[pass.x+pass.width,pass.x];
 const shoulder=east?ridge.x+ridge.width:ridge.x;
 return [{x:far,y:home.y},{x:west,y:home.y},{x:west,y:ridge.y},{x:shoulder,y:ridge.y},
  {x:shoulder,y:pass.y},{x:eastEdge,y:pass.y},{x:eastEdge,y:home.y},
  {x:inner,y:home.y},{x:inner,y:wing.y},{x:outer,y:wing.y},
  {x:outer,y:wing.y+wing.height},{x:near,y:wing.y+wing.height},
  {x:near,y:home.y+home.height},{x:far,y:home.y+home.height}];
}

/** Scene-local coordinates stay local. In particular, a bunker player must
 * never be plotted at those same numbers on the outdoor world. */
export function playerMapScene(world:World):PlayerMapScene{
 const bounds=worldBounds(world);
 if(world.scene){
  const scene=world.scene;
  const images=scene.terrain.tiles?.length?scene.terrain.tiles.map((t,i)=>({id:t.key+':'+i,url:t.url,x:t.x,y:t.y,width:t.width,height:t.height,crop:t.crop,opacity:t.opacity})):[{id:scene.terrain.key,url:scene.terrain.url,x:0,y:0,width:scene.width,height:scene.height}];
  // Retain the complete interior artwork, including walls and furnishings.
  // Walkability describes movement, not which parts belong on its map.
  return{id:scene.id,name:scene.name,bounds,images,footprint:[rectangle(bounds.left,bounds.top,bounds.width,bounds.height)]};
 }
 const layout=world.layout,custom=layout?.terrainImage;
 if(custom&&!usesPaintedHomeTerrain(custom)){
  const border=layout?.terrainBorder||0;
  const sx=border>0?MAP_WIDTH/(custom.width-border*2):MAP_WIDTH/custom.width;
  const sy=border>0?MAP_HEIGHT/(custom.height-border*2):MAP_HEIGHT/custom.height;
  return{id:'camp',name:'World map',bounds,images:[{id:'custom-terrain:'+custom.id,url:custom.url,x:-border*sx,y:-border*sy,width:custom.width*sx,height:custom.height*sy}],footprint:[rectangle(bounds.left,bounds.top,bounds.width,bounds.height)]};
 }
 return{id:'camp',name:'World map',bounds,images:atlasPaper(),footprint:[atlasOutline()]};
}

/** A single isotropic transform is shared by art, pins, touch input and player.
 * Fit leaves room for the complete direction arrow. Zoomed camera bounds keep
 * that same screen-space inset, so Find me also works at the world's edges. */
export function playerMapView(bounds:WorldBounds,screenWidth:number,screenHeight:number,zoom=1,focus?:Vec,maxZoom=PLAYER_MAP_MAX_ZOOM):PlayerMapView{
 const sw=Math.max(1,Number.isFinite(screenWidth)?screenWidth:1),sh=Math.max(1,Number.isFinite(screenHeight)?screenHeight:1);
 const inset=Math.min(32,sw*.2,sh*.2);
 const scale=Math.min((sw-inset*2)/bounds.width,(sh-inset*2)/bounds.height)*clamp(Number.isFinite(zoom)?zoom:1,1,maxZoom);
 const width=sw/scale,height=sh/scale,c=focus??{x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2};
 const margin=inset/scale;
 const origin=(start:number,end:number,size:number,centre:number)=>{
  const first=start-margin,last=end+margin-size;
  return first>last?(start+end-size)/2:clamp(centre-size/2,first,last);
 };
 const x=origin(bounds.left,bounds.right,width,c.x),y=origin(bounds.top,bounds.bottom,height,c.y);
 return{x,y,width,height,scale};
}
export const projectMapPoint=(point:Vec,view:PlayerMapView):Vec=>({x:(point.x-view.x)*view.scale,y:(point.y-view.y)*view.scale});
export const unprojectMapPoint=(point:Vec,view:PlayerMapView):Vec=>({x:point.x/view.scale+view.x,y:point.y/view.scale+view.y});

const n=(value:number)=>Number(value.toFixed(2));
type Batch={parts:string[];bounds:number[]};
const batch=():Batch=>({parts:[],bounds:[]});
function addShape(target:Batch,points:readonly Vec[],closed=true){
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const v of points){if(v.x<left)left=v.x;if(v.x>right)right=v.x;if(v.y<top)top=v.y;if(v.y>bottom)bottom=v.y}
 target.parts.push(points.length||!closed?'M'+points.map(p=>`${n(p.x)} ${n(p.y)}`).join('L')+(closed?'Z':''):'');
 target.bounds.push(left,top,right,bottom);
}
const transformed=(p:Placement,points:readonly Vec[])=>points.map(v=>{const [x,y]=placementPoint(p,v.x,v.y);return{x,y}});
function ellipse(p:Placement,cx:number,cy:number,rx:number,ry:number){
 // Eight vertices are enough at map scale; both mirroring and placement
 // rotation are the exact production transforms, including custom anchors.
 return transformed(p,Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return{x:cx+Math.cos(a)*rx,y:cy+Math.sin(a)*ry}}));
}
function landmark(p:Placement,a:WorldAsset):PlayerMapLandmark|undefined{
 const b=placementBounds(p),centre=()=>{const [x,y]=placementPoint(p,b.x+b.width/2,b.y+b.height*.58);return{x,y}};
 const contact=()=>{const [x,y]=placementPoint(p,p.x,p.y);return{x,y}};
 if(p.assetId===IRON_MINE_ENTRANCE_ID){
  const [x,y]=imagePoint(p,ASSET_CONNECTIONS[p.assetId].returnPoint);
  return{id:p.id,kind:'mine',label:'Iron mine',x,y};
 }
 if(p.assetId===FISHING_PIER_ID)return{id:p.id,kind:'fishing',label:'Stillwater Lake',...contact()};
 if(p.assetId===EVACUATION_VAN_ID)return{id:p.id,kind:'vehicle',label:'Evacuation van',...centre()};
 if(p.assetId===SMALLHOLDING_COTTAGE_ID)return{id:p.id,kind:'building',label:'Overgrown smallholding',...centre()};
 if(p.assetId===ABANDONED_CAMP_ID)return{id:p.id,kind:'building',label:'Abandoned camp',...centre()};
 if(p.role==='hearth')return{id:p.id,kind:'camp',label:'Camp',...contact()};
 if(p.role==='well')return{id:p.id,kind:'well',label:'Well',...contact()};
 if(ASSET_CONNECTIONS[p.assetId]?.destination.sceneId==='bunker')return{id:p.id,kind:'bunker',label:'Bunker',...centre()};
 if(a.interior||/^headquarters$/i.test(a.name))return{id:p.id,kind:'headquarters',label:'Headquarters',...centre()};
 if(p.role==='storage'||a.openFrames?.length)return{id:p.id,kind:'storage',label:'Storage',...contact()};
 if(b.width>170&&/warehouse|workshop|treatment centre/i.test(a.name))return{id:p.id,kind:'building',label:/workshop/i.test(a.name)?'Workshop':/treatment/i.test(a.name)?'Treatment':a.name,...centre()};
 return undefined;
}
// A few overlapping ink washes keep the parchment grain visible and fade
// back into the old woodland. The map footprint clips them at the frontier.
function yardMapInk():PlayerMapPath[]{
 const paths:PlayerMapPath[]=[];
 const centre=yardPoint(716,815);
 for(let radius=6200;radius>=3000;radius-=400){
  const wash=batch();
  addShape(wash,Array.from({length:64},(_,i)=>{
   const a=Math.PI*i/32,r=radius*(1+.046*Math.cos(a*7)+.028*Math.sin(a*11));
   return {x:centre.x+Math.cos(a)*r,y:centre.y+Math.sin(a)*r};
  }));
  paths.push({id:'depot-wash-'+radius,...wash,path:wash.parts[0],fill:'#293e5114'});
 }
 const trail=batch();
 addShape(trail,yardTrail.map(([x,y])=>depotPoint(x,y)),false);
 paths.push({id:'depot-trail-edge',...trail,path:trail.parts[0],fill:'transparent',stroke:'#514b3e',strokeWidth:58});
 paths.push({id:'depot-trail',...trail,path:trail.parts[0],fill:'transparent',stroke:'#b5a381',strokeWidth:34});
 return paths;
}

/** Watercolour over the valley, then two engraved ridgelines. The folded
 * paper north of the pass needs no extra texture. Keep the fixed geography
 * between layout edits; the grove symbols and pins still follow placements. */
let windInk:PlayerMapPath[]|undefined;
function windMapInk():PlayerMapPath[]{
 if(windInk)return windInk;
 const paths:PlayerMapPath[]=[];
 const layer=(name:string,b:Batch,fill:string,stroke?:string,strokeWidth?:number)=>{
  paths.push({id:'wind-'+name,...b,path:b.parts.join(''),fill,stroke,strokeWidth});
 };
 // Successive washes follow the high shoulders; the warm garden extends
 // further uphill than either of the bare walls. The scene clips the edges.
 for(const [i,colour] of ['#425d651f','#415c6b24','#50718224','#65839324','#a4b6ad26','#dde4d22a'].entries()){
  const wash=batch(),rim:Vec[]=[];
  for(let x=-3900;x<0;x+=100){
   const saddle=Math.abs(x+2480),garden=530*Math.exp(-(((x+1030)/535)**2));
   const y=-6080-i*1050-Math.min(450,saddle*.38)-garden+115*Math.sin(x*.006+i)+50*Math.sin(x*.015-i*2);
   rim.push({x,y:Math.round(y)});
  }
  addShape(wash,[{x:rim[0].x,y:ridge.y},...rim,{x:rim[rim.length-1].x,y:ridge.y}]);
  layer('wash-'+i,wash,colour);
 }
 const shade=batch(),lit=batch(),lee=batch(),ice=batch(),hatch=batch(),ink=batch(),scree=batch();
 // Join the individual peaks with shadow on the inside of each ridge.
 // Draw into existing ink batches so opening the atlas needs no new tile
 // workers. Short downhill strokes break off at saddles and the garden.
 function escarpment(edge:number,sign:number,spurs:number[][]){
  const foot=spurs.map(([y,w])=>({x:edge+w*sign,y}));
  addShape(shade,[{x:edge,y:foot[0].y},...foot,{x:edge,y:foot[foot.length-1].y}]);
  addShape(scree,foot,false);
  for(let i=1;i<foot.length;i++){
   const a=foot[i-1],b=foot[i],length=b.y-a.y;
   if(length<230||sign*(a.x-edge)<130)continue;
   const x=a.x-sign*(i%2?105:74);
   addShape(scree,[{x,y:a.y+26},{x:x+sign*26,y:a.y+88},{x:a.x-sign*42,y:a.y+155}],false);
  }
 }
 escarpment(-3860,1,[
  [-13406,396],[-12960,632],[-12780,504],[-12240,328],[-11904,515],
  [-11450,724],[-11240,566],[-10840,494],[-10460,652],[-10090,349],
  [-9710,572],[-9300,696],[-8815,366],[-8140,552],[-7660,742],[-7160,433],[-6630,124],
 ]);
 escarpment(-1328,-1,[
  [-13406,682],[-12952,972],[-12830,569],[-12503,387],[-12170,261],
  [-11777,163],[-11250,417],[-10902,194],[-10517,358],[-10023,420],
  [-9555,245],[-8960,145],[-8730,302],
 ]);
 escarpment(-162,-1,[[-8730,1170],[-8410,971],[-8266,465],[-7730,223],[-7420,351],[-6750,106]]);
 // Each profile has a broken skyline and asymmetric buttresses. Keep the
 // bright face west, even where the crest leans into the pass.
 function fell(x:number,y:number,w:number,h:number,bend:number,spur:-1|0|1){
  const pt=(u:number,v:number)=>({x:Math.round(x+w*u+h*bend*v),y:Math.round(y+h*v)});
  const top=pt(0,0),left=pt(-1,.94),right=pt(1,.89);
  const west=spur===-1
   ?[left,pt(-.84,.51),pt(-.73,.45),pt(-.57,.17),pt(-.42,.39),pt(-.21,.26),pt(-.12,.09),top]
   :[left,pt(-.73,.72),pt(-.49,.39),pt(-.38,.36),pt(-.2,.1),pt(-.14,.16),top];
  const east=spur===1
   ?[top,pt(.13,.03),pt(.29,.29),pt(.39,.33),pt(.47,.45),pt(.68,.23),pt(.78,.46),pt(.84,.49),right]
   :[top,pt(.27,.31),pt(.41,.38),pt(.48,.54),pt(.66,.57),pt(.72,.69),right];
  const fold=[pt(-.1,.83),pt(.03,.64),pt(-.09,.66),pt(.07,.39),pt(0,.31),pt(.02,.2)];
  const base=[pt(.67,.81),pt(.78,.88),pt(.5,.81),pt(.6,.94),pt(.26,.84),pt(.34,.93)];
  addShape(shade,[pt(-1.19,.98),pt(-.43,.35),pt(.74,.58),pt(1.22,.97),pt(.62,.93),pt(.21,1.08),pt(.17,.97),pt(-.86,1.04),pt(-.6,.95)]);
  addShape(lit,[...west,...east.slice(1),...base,fold[0],pt(-.43,.99),pt(-.27,.83),pt(-.76,.91),pt(-.71,.84)]);
  const leeRim=spur===1?[...east.slice(0,5),pt(.56,.54),pt(.69,.64),pt(.62,.42),...east.slice(5)]:east;
  addShape(lee,[...leeRim,...base,...fold]);
  if(spur===-1)addShape(lee,[west[3],west[4],pt(-.65,.67),pt(-.56,.47)]);
  if(y< -9600)addShape(ice,[...west.slice(-3),east[1],pt(.11,.25),pt(.03,.2),pt(-.03,.4),pt(-.1,.26),pt(-.34,.46),pt(-.22,.27),pt(-.38,.36)]);
  addShape(ink,[...west,...east.slice(1)],false);
  addShape(ink,[pt(-.23,.38),pt(-.32,.58),pt(-.41,.6),pt(-.71,.84)],false);
  addShape(hatch,[pt(.1,.41),pt(.21,.53),pt(.28,.73),pt(.48,.84)],false);
  addShape(hatch,[pt(.1,.26),pt(.34,.52),pt(.42,.71)],false);
  addShape(hatch,[pt(.11,.6),pt(.13,.74),pt(.26,.84)],false);
  addShape(hatch,[pt(-.21,.54),pt(-.36,.74),pt(-.56,.84)],false);
  addShape(scree,[pt(-1.21,1.13),pt(-.68,1.05),pt(-.52,1.08),pt(-.24,.99),pt(.47,1.03)],false);
  addShape(scree,[pt(.01,1.12),pt(.81,.98),pt(1.13,1.01)],false);
 }
 // West rim, bell saddle, eastern rim and the short spur above the orchard.
 fell(-3495,-13212,390,550,.05,1);
 fell(-3550,-12160,343,424,.13,0);
 fell(-3100,-11730,330,494,-.12,-1);
 fell(-3650,-11320,301,435,.08,0);
 fell(-3580,-10270,285,584,.23,1);
 fell(-3410,-9510,367,412,.35,-1);
 fell(-3610,-8625,315,495,.18,0);
 fell(-3330,-7315,389,455,-.31,-1);
 fell(-3570,-6800,309,312,.24,0);
 fell(-1992,-13274,627,585,-.09,-1);
 fell(-1490,-12387,247,407,.07,-1);
 fell(-1512,-11392,215,558,.15,0);
 fell(-1470,-10178,276,565,-.04,-1);
 fell(-1442,-9525,196,502,.02,0);
 fell(-1046,-8642,415,486,-.06,1);
 fell(-504,-8366,281,524,.09,0);
 layer('talus',shade,'#26384345');
 layer('sun',lit,'#c6c3a8cd');
 layer('lee',lee,'#516465d9');
 layer('snow',ice,'#f4ecd2');
 layer('scree',scree,'transparent','#34454b93',6);
 layer('hatch',hatch,'transparent','#334748',6);
 layer('crest',ink,'transparent','#334548',9);

 const ledge=batch(),trail=batch();
 for(let i=1;i<returnTrail.length;i++){
  const [a,b]=returnTrail[i-1],dx=returnTrail[i][0]-a,dy=returnTrail[i][1]-b;
  const count=Math.ceil(Math.hypot(dx,dy)/133);
  for(let j=0;j<count;j++)addShape(ledge,[j,j+.53].map(t=>({x:a+t*dx/count,y:b+t*dy/count})),false);
 }
 layer('ledge',ledge,'transparent','#e7d8b69c',16);
 addShape(trail,windPassTrail.map(([x,y])=>({x,y})),false);
 layer('trail-edge',trail,'transparent','#503e2cce',48);
 layer('trail',trail,'transparent','#f2d399',27);
 windInk=paths;
 return windInk;
}

const outdoorFeatures=new WeakMap<WorldLayout,PlayerMapFeatures>();
const interiorFeatures=new WeakMap<WorldLayout,PlayerMapFeatures>();
const emptyFeatures:PlayerMapFeatures={paths:[],landmarks:[],illustrations:[]};
/** Static geometry is batched into a handful of paths once per layout, never
 * thousands of UI nodes or a fresh world scan for every marker update. */
export function playerMapFeatures(layout?:WorldLayout,scene?:World['scene']):PlayerMapFeatures{
 if(!layout)return emptyFeatures;
 const cache=scene?interiorFeatures:outdoorFeatures;
 const old=cache.get(layout);if(old)return old;
 const batches={woodland:batch(),foliage:batch(),treeShadows:batch(),trees:batch(),treeInk:batch(),rocks:batch(),rockInk:batch(),puddles:batch()};
 const landmarks:PlayerMapLandmark[]=[],walls:{p:Placement;a:WorldAsset}[]=[],buildings:MapIllustration[]=[];
 const outdoors=!scene&&usesPaintedHomeTerrain(layout.terrainImage);
 const shelters=layout.items.filter(p=>ASSET_BY_ID.get(p.assetId)?.interior);
 for(const p of layout.items){
  const a=ASSET_BY_ID.get(p.assetId);if(!a||['animal','enemySpawn','scrap','fuel','pallets'].includes(p.role))continue;
  // One landmark per site. Supplies and the freshwater source stay hidden.
  if(outdoors&&p.assetId===p.id&&(p.id==='wind-pump'||p.id==='wind-tent')){
   const [x,y]=placementPoint(p,p.x,p.y),pump=p.id==='wind-pump';
   landmarks.push({id:p.id,kind:pump?'windmill':'tent',label:pump?'Wind Pass':'Lantern Fold',x,y});
   continue;
  }
  const b=placementBounds(p),pin=p.id==='wind-supply'?undefined:landmark(p,a);
  // Indoor contents belong to their building. A chest hidden beneath the
  // headquarters must not put a second icon or a caption across its roof.
  if(pin?.kind==='storage'&&shelters.some(building=>insideBuilding(building,p.x,p.y)))continue;
  if(pin)landmarks.push(pin);
  if(TREE_ART.has(a.id)||a.id==='prop_tree'){
   // A small engraved tree, rooted at the actual placement. The same root,
   // scale, rotation and mirroring are used by the game; this is an atlas
   // symbol rather than a miniature rendering of the canopy sprite.
   const w=b.width*.65,h=Math.max(w*1.2,b.height*.56),x=p.x,y=p.y;
   const conifer=/pine|fir|spruce|cedar/i.test(a.id+' '+a.name);
   addShape(batches.woodland,ellipse(p,x,y-h*.32,w*1.45,h*.88));
   addShape(batches.treeShadows,ellipse(p,x+w*.1,y-h*.08,w*.52,h*.11));
   const points=conifer?[{x,y:y-h},{x:x+w*.27,y:y-h*.62},{x:x+w*.12,y:y-h*.65},{x:x+w*.42,y:y-h*.35},{x:x+w*.24,y:y-h*.38},{x:x+w*.5,y:y-h*.09},{x:x-w*.5,y:y-h*.09},{x:x-w*.24,y:y-h*.38},{x:x-w*.42,y:y-h*.35},{x:x-w*.12,y:y-h*.65},{x:x-w*.27,y:y-h*.62}]:
    Array.from({length:18},(_,i)=>{const t=i*Math.PI/9,r=i%2?.94:1.08;return{x:x+Math.cos(t)*w*.49*r,y:y-h*.58+Math.sin(t)*h*.38*r}});
   addShape(batches.trees,transformed(p,points));
   const line=(points:Vec[])=>addShape(batches.treeInk,transformed(p,points),false);
   line([{x,y:y+h*.03},{x,y:y-h*.77}]);
   for(let i=0;i<3;i++){const level=y-h*(.3+i*.18),reach=w*(conifer?.34-i*.065:.31);line([{x:x-reach,y:level-h*.09},{x,y:level},{x:x+reach*.84,y:level-h*.12}])}
   continue;
  }
  if(a.foliage){
   // Tiny tufts provide a woodland wash without thousands of coloured dots.
   const x=p.x,y=p.y,w=b.width*.18,h=b.height*.14;
   addShape(batches.foliage,transformed(p,[{x:x-w,y},{x:x-w*.6,y:y-h*.85},{x:x-w*.2,y:y-h*.2},{x:x+w*.08,y:y-h},{x:x+w*.3,y:y-h*.18},{x:x+w*.75,y:y-h*.7},{x:x+w,y}]));continue;
  }
  if(a.puddle){
   // Use the same opposing winding as the shallow water on foot.
   const contour=(path:number[][])=>addShape(batches.puddles,transformed(p,path.map(([x,y])=>({x:b.x+x*b.width,y:b.y+y*b.height}))));
   contour(a.puddle.water);
   a.puddle.islands?.forEach(contour);
   continue;
  }
  if(a.groundDetail)continue;
  const wall=!!a.perimeter||/\bwall\b|stockade|palisade/i.test(a.name);
  const rock=/^art_rock_|boulder|\brock\b/i.test(a.id+' '+a.name);
  if(rock){const x=b.x+b.width*.5,y=b.y+b.height*.72,w=b.width*.36,h=b.height*.28;
   addShape(batches.rocks,transformed(p,[{x:x-w,y},{x:x-w*.7,y:y-h*.7},{x:x-w*.14,y:y-h},{x:x+w*.55,y:y-h*.77},{x:x+w,y:y-h*.1},{x:x+w*.45,y:y+h*.2},{x:x-w*.5,y:y+h*.15}]));
   addShape(batches.rockInk,transformed(p,[{x:x-w*.14,y:y-h},{x:x+w*.13,y:y-h*.33},{x:x+w*.45,y:y+h*.2},{x:x+w,y:y-h*.1},{x:x+w*.55,y:y-h*.77}]));continue;}
  if(wall){walls.push({p,a});continue;}
  if(!pin||pin.kind==='depot'||pin.kind==='mine'||pin.kind==='vehicle'||pin.kind==='fishing'||pin.kind==='windmill'||pin.kind==='tent')continue;
  const kind:MapArtKind=pin.kind==='building'?(/workshop/i.test(a.name)?'workshop':/treatment/i.test(a.name)?'medical-tent':'warehouse'):pin.kind;
  const art=mapBuildingArt(p,kind);
  buildings.push(art);
  // Captions sit at the foot of the illustration. The actual landmark stays
  // at its gameplay position, and shares the same camera as every sprite.
  pin.caption={x:art.x,y:art.y+(Math.abs(Math.sin(art.rotation))*art.width+Math.abs(Math.cos(art.rotation))*art.height)*.45};

 }
 const styles:Record<keyof typeof batches,Omit<PlayerMapPath,'id'|'path'>>={
  woodland:{fill:'#536b2c2b'},foliage:{fill:'#59752f50'},treeShadows:{fill:'#3741273b'},trees:{fill:'#7e8b4d',stroke:'#3c4e2d',strokeWidth:4.8},treeInk:{fill:'transparent',stroke:'#3d512e',strokeWidth:3.2},
  rocks:{fill:'#c4b08b',stroke:'#6e6343',strokeWidth:4},rockInk:{fill:'#887c4f60',stroke:'#716343',strokeWidth:2},
  puddles:{fill:'#5a9390',stroke:'#315e64',strokeWidth:3},
 };
 const paths:PlayerMapPath[]=(Object.keys(batches) as (keyof typeof batches)[]).filter(id=>batches[id].parts.length).map(id=>({id,path:batches[id].parts.join(''),parts:batches[id].parts,bounds:batches[id].bounds,...styles[id]}));
 if(outdoors){
  // A 48px caption offset plus the portrait's 22px radius. Use the real
  // spacing even after editor moves, leaving room for both glyphs and type.
  const pump=landmarks.find(m=>m.kind==='windmill'),tent=landmarks.find(m=>m.kind==='tent');
  if(pump&&tent)tent.minScale=1/Math.max(Math.abs(tent.x-pump.x)/96,Math.abs(tent.y-pump.y)/70,1);
  paths.push(...windMapInk());
 }
 if(!scene&&depotEnabled(layout)){
  paths.push(...yardMapInk());
  const paving=batch(),rails=batch(),yardsideBuildings=batch(),masonry=batch(),walks=batch(),steps=batch();
  addShape(walks,[yardPoint(716,1013),yardPoint(716,849),yardPoint(748,682),yardPoint(750,399),yardPoint(760,211)],false);
  addShape(walks,[yardPoint(716,849),yardPoint(538,767),yardPoint(399,675)],false);
  for(const [x,y] of [[403,580],[746,580],[762,284]]){
   for(let i=0;i<6;i++)addShape(steps,[yardPoint(x-55,y+12*i),yardPoint(x+55,y+12*i)],false);
  }
  addShape(paving,YARD_SHELL_OUTLINE);
  for(const line of robotYardRails)addShape(rails,line,false);
  // Register the signal house on the same engraved layer as the yard.
  // Its discovery and wayfinding still come from the survivor's journal.
  const house=layout.items.find(p=>p.id===EAST_RELAY_ID&&p.assetId==='railworks-signal-house');
  if(house){
   const b=placementBounds(house);
   addShape(yardsideBuildings,transformed(house,rectangle(b.x+b.width*.05,b.y+b.height*.63,b.width*.9,b.height*.33)));
   const [x,y]=placementPoint(house,b.x+b.width*.5,b.y+b.height*.67);
   landmarks.push({id:house.id,kind:'building',label:'East Relay',x,y});
  }
  const buildingsOnMap=new Set(['restoration-hall','dispatch-office','mechanical-bay','ore-foundry','calibration-annex','loading-jib','flywheel-press']);
  for(const fixture of robotYardFixtures){
   if(!buildingsOnMap.has(fixture.id))continue;
   for(const body of fixture.footprints)addShape(yardsideBuildings,body.points.map(([x,y])=>({x,y})));
  }
  for(const run of YARD_SHELL_WALL_RUNS)addShape(masonry,run,false);
  paths.push({id:'depot-paving',...paving,path:paving.parts.join(''),fill:'#8e9289'});
  paths.push({id:'depot-paths',...walks,path:walks.parts.join(''),fill:'transparent',stroke:'#c5b794',strokeWidth:66});
  paths.push({id:'depot-steps',...steps,path:steps.parts.join(''),fill:'transparent',stroke:'#50595c',strokeWidth:11});
  paths.push({id:'depot-rail',...rails,path:rails.parts.join(''),fill:'transparent',stroke:'#584a3a',strokeWidth:11});
  paths.push({id:'depot-buildings',...yardsideBuildings,path:yardsideBuildings.parts.join(''),fill:'#5f6462',stroke:'#343d3c',strokeWidth:8});
  paths.push({id:'depot-walls',...masonry,path:masonry.parts.join(''),fill:'transparent',stroke:'#303e42',strokeWidth:30});
  landmarks.push({id:'reclamation-depot',kind:'depot',label:'Reclamation Yard',...yardPoint(768,620)});
 }
 const campWall=!scene&&usesPaintedHomeTerrain(layout.terrainImage)&&walls.filter(w=>isCampMapWall(w.a.name)).length>=6;
 if(campWall)paths.push(...CAMP_MAP_WALL_PATHS);
 const curvedWalls=walls.filter(w=>(w.a.perimeterCurve?.length??0)>1);
 paths.push(...circularCampMapWallPaths(curvedWalls));
 const otherWalls=walls.filter(w=>!w.a.perimeterCurve?.length&&(!campWall||!isCampMapWall(w.a.name)));
 const result={paths,landmarks,illustrations:[...mapWallsArt(otherWalls),...buildings.sort((a,b)=>a.y-b.y)]};cache.set(layout,result);return result;
}

/** Retained for geographic checks and callers that need the exact outdoor
 * image registration without constructing a run. */
export const playerMapOutdoorBounds=()=>{const b=OUTDOOR_FOOTPRINT.bounds;return rectBounds(b.x,b.y,b.width,b.height)};
