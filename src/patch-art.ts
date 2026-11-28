import type {AssetCollision} from './asset-collision';
import type {CatalogueEntry} from './catalogue-model';
import type {Direction} from './survival-engine';
import type {SurvivorRoleId} from './survivor-roles';

export const PATCH_STATION_ID='art_patch_maintenance_station';
export const PATCH_LOCKER_ID='art_patch_service_locker';
export const PATCH_STATION_IMAGE='/survival/patch-v1/station.webp';
export const PATCH_LOCKER_IMAGE='/survival/patch-v1/locker.webp';
export const PATCH_STATION_SIZE=[1100,825] as const;
export const PATCH_LOCKER_SIZE=[256,256] as const;
export const PATCH_STATION_WIDTH=420;
export const PATCH_LOCKER_WIDTH=66;
export const PATCH_STATION_ANCHOR=[.5,.90] as const;
export const PATCH_LOCKER_ANCHOR=[.5,.9] as const;
export const PATCH_IMAGES={
 patchRobot:'/survival/patch-rescue-v1/robot.webp',patchDamaged:'/survival/patch-rescue-v1/damaged.webp',
 patchWalk:'/survival/patch-rescue-v2/walk.webp',patchRun:'/survival/patch-rescue-v2/run.webp',
};
export const PATCH_PORTRAIT='/survival/patch-rescue-v1/portrait.webp';
export const PATCH_SCENERY_IMAGE='/survival/patch-v6/scenery.webp';
/** Pixel frames have transparent gutters. Track cells face right before world rotation. */
export const PATCH_SCENERY_FRAMES={
 hoist:[4,4,204,328],gantry:[212,4,450,342],sign:[666,4,185,250],scanner:[856,4,163,160],
 gear:[4,350,188,185],brake:[196,350,230,177],tread:[432,350,116,74],scrape:[551,350,126,56],
 crawler:[682,350,155,88],ropeDrag:[841,350,175,61],human:[432,443,79,49],
 puddle:[644,443,198,64],taut:[4,541,420,70],slack:[428,541,420,88],
 sled:[4,640,310,150],socket:[320,640,118,135],paw:[448,640,120,95],path:[574,640,440,151],
 fern:[4,796,274,219],reeds:[282,796,238,219],parcel:[528,799,222,170],letter:[762,799,180,159],
 birch:[856,165,163,178],log:[853,541,164,83],
} as const;

export const PATCH_ROBOT_CELL=256;
export const PATCH_ROBOT_ANCHOR=[128,228] as const;
// Crown-to-sole heights measured on the playable sheets. Match those to
// Patch’s solid carry handle, allowing his thin beacon to stand above the player.
const playerStandingHeight:Record<SurvivorRoleId,number>={survivor:112,medic:112,engineer:114,hunter:118};
const standingHandleHeight=189; // Median across the eight registered facings.
// Extents of the painted sprites, including the beacon and swinging hands.
const upright={height:202,halfWidth:82} as const;
const running={height:214,halfWidth:86} as const;
const seated={height:160,halfWidth:72} as const;
export function patchSpriteScale(role:SurvivorRoleId='survivor'){
 return playerStandingHeight[role]/standingHandleHeight;
}
export function patchSilhouette(damaged:boolean,isRunning=false){return damaged?seated:isRunning?running:upright}
export const PATCH_ROBOT_FRAMES:Record<Direction,number>={down:0,'down-right':1,right:2,'up-right':3,up:4,'up-left':5,left:6,'down-left':7};
export const PATCH_WALK_PHASES=24;
// Saved phase uses the original 112-unit clock for a complete left/right stride.
export const PATCH_WALK_CYCLE_DISTANCE=112;

// Trace the painted masonry and pump footing, not the roof silhouette. This
// abandoned shed is scenery; both quest interactions live on the clear ground
// outside it, so no survivor can disappear beneath its baked roof painting.
export const PATCH_STATION_COLLISION:AssetCollision={lineWidth:.012,paths:[
 {closed:true,points:[[.366,.832],[.245,.762],[.247,.681],[.625,.565],[.943,.762],[.945,.787],[.563,.916]]},
 {closed:true,points:[[.043,.767],[.117,.709],[.232,.759],[.365,.831],[.359,.863],[.280,.903],[.169,.849],[.114,.858],[.046,.811]]},
]};
export const PATCH_LOCKER_COLLISION:AssetCollision={lineWidth:.01,paths:[
 {closed:true,points:[[.285,.836],[.456,.788],[.706,.836],[.531,.92]]},
]};
const shared={
 family:'Woodland scenery',category:'World scenery',group:'A Light Left On',
 recordType:'environment prop',phase:'B1',priority:'Normal',tier:null,
 lastUpdatedAt:'2026-11-24T00:00:00.000Z',art:true,conceptApproved:true,
 exportComplete:true,implemented:true,tested:false,presentInPrototype:true,
 improvement:'',artLinks:[],implementationDependencies:[],blockers:[],
 playerUnlock:'Follow the note beyond Stillwater Lake',resourceCost:'None',inputs:'',
 outputs:'P-04 rescue quest',buildMenuVisibility:'World editor',availability:'Current world asset',capacity:'',
 testScope:'Saved placement, dry routes, transformed anchors and companion depth.',
 evidence:'docs/qa/patch-v1/README.md',
} satisfies Partial<CatalogueEntry>;
export const patchStationEntry:CatalogueEntry={
 ...shared,id:PATCH_STATION_ID,name:'Lakeside maintenance station',
 purpose:'An abandoned service shed beyond Stillwater Lake, where P-04 waits for help.',
 appearance:'Weathered timber, a broken roof, stone footing and a rusted lifting hoist.',
 states:'Abandoned',image:PATCH_STATION_IMAGE,crop:[0,0,...PATCH_STATION_SIZE],
 artPreview:{worldWidth:PATCH_STATION_WIDTH},artworkExports:[PATCH_STATION_IMAGE],
};
export const patchLockerEntry:CatalogueEntry={
 ...shared,id:PATCH_LOCKER_ID,name:'Maintenance service locker',
 purpose:'P-04’s old tool locker outside the first-aid shelter.',
 appearance:'A small weathered industrial service locker with an amber rescue chevron.',
 states:'Empty service locker',
 image:PATCH_LOCKER_IMAGE,crop:[0,0,...PATCH_LOCKER_SIZE],
 artPreview:{worldWidth:PATCH_LOCKER_WIDTH},artworkExports:[PATCH_LOCKER_IMAGE],
};

export type PatchRouteKind='shelter'|'dispatch'|'hauler';
export const PATCH_ROUTE_ART={
 shelter:{id:'art_patch_rescue_shelter',name:'Rescue shelter',width:235,
  image:'/survival/patch-v5/shelter.webp',purpose:'P-04’s first-aid tarp, stretcher and laid-out bedding beside the west-bank shed.'},
 dispatch:{id:'art_patch_signal_post',name:'Signal post',width:265,
  image:'/survival/patch-v5/dispatch.webp',purpose:'The abandoned evacuation mast and its last dispatch ledger.'},
 hauler:{id:'art_patch_cable_hauler',name:'Cable works',width:365,
  image:'/survival/patch-v5/hauler.webp',purpose:'A stranded cable hauler off the logging road, with an exposed drive and a hand brake.'},
} as const;
export const PATCH_ROUTE_SIZE=[960,720] as const;
export const patchRouteEntries:CatalogueEntry[]=Object.values(PATCH_ROUTE_ART).map(a=>({
 ...shared,id:a.id,name:a.name,purpose:a.purpose,states:'Abandoned evacuation route',
 image:a.image,crop:[0,0,...PATCH_ROUTE_SIZE],artPreview:{worldWidth:a.width},artworkExports:[a.image],
}));
// Normalized outlines around the painted ground contacts leave the workbench and brake accessible.
export const PATCH_ROUTE_COLLISIONS:Record<PatchRouteKind,AssetCollision>={
 shelter:{lineWidth:.012,paths:[
  {closed:true,points:[[.15,.76],[.23,.74],[.25,.81],[.15,.84]]},
  {closed:true,points:[[.30,.74],[.47,.63],[.78,.72],[.67,.90],[.56,.87]]},
  {closed:true,points:[[.73,.89],[.81,.83],[.80,.92],[.73,.95]]},
 ]},
 dispatch:{lineWidth:.012,paths:[{closed:true,points:[[.25,.76],[.39,.66],[.68,.60],[.77,.75],[.77,.84],[.51,.94],[.28,.88]]}]},
 hauler:{lineWidth:.012,paths:[{closed:true,points:[[.035,.68],[.12,.57],[.55,.53],[.91,.65],[.96,.77],[.52,.94],[.39,.94],[.11,.78]]}]}
};
