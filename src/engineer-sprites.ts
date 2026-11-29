import type {Direction} from './survival-engine';
import type {RunnerSprite} from './runner-cycles';

/** Engineer v2 idle, strike and fallback walk poses, with full walk cycles loaded separately. */
export const ENGINEER_IMAGE_SOURCES:Record<string,string>={
 engineerFront:'/survival/engineer-v2/front.webp',
 engineerRear:'/survival/engineer-v2/rear.webp',
 engineerWalkFront:'/survival/engineer-v2/walk-front.webp',
 engineerWalkRear:'/survival/engineer-v2/walk-rear.webp',
 engineerWalkNorth:'/survival/engineer-v2/walk-north.webp',
 engineerWalkNortheast:'/survival/engineer-v2/walk-northeast.webp',
 engineerWalkEast:'/survival/engineer-v2/walk-east.webp',
 engineerWalkSoutheast:'/survival/engineer-v2/walk-southeast.webp',
 engineerWalkSouth:'/survival/engineer-v2/walk-south.webp',
};

const CELL=314;
const SCALE=.42;
const ANCHOR:readonly [number,number]=[157,297];
type EngineerView={sheet:string;passing:string;row:number};
const SHEETS:Record<Direction,EngineerView>={
 down:{sheet:'engineerFront',passing:'engineerWalkFront',row:0},
 'down-right':{sheet:'engineerFront',passing:'engineerWalkFront',row:1},
 right:{sheet:'engineerFront',passing:'engineerWalkFront',row:2},
 'up-right':{sheet:'engineerFront',passing:'engineerWalkFront',row:3},
 up:{sheet:'engineerRear',passing:'engineerWalkRear',row:0},
 'up-left':{sheet:'engineerRear',passing:'engineerWalkRear',row:1},
 left:{sheet:'engineerRear',passing:'engineerWalkRear',row:2},
 'down-left':{sheet:'engineerRear',passing:'engineerWalkRear',row:3},
};
export const ENGINEER_DIRECTIONS=Object.keys(SHEETS) as Direction[];
const frame=(sheet:string,row:number,column:number):RunnerSprite=>({
 sheet,crop:[column*CELL,row*CELL,CELL,CELL],anchor:ANCHOR,scale:SCALE
});
type EngineerPoses={
 idle:RunnerSprite;
 walk:readonly [RunnerSprite,RunnerSprite,RunnerSprite,RunnerSprite];
 punch:RunnerSprite;
};
export const ENGINEER_ART:Record<Direction,EngineerPoses>=Object.fromEntries(
 (Object.entries(SHEETS) as [Direction,EngineerView][]).map(([direction,{sheet,passing,row}])=>[
  direction,{
   idle:frame(sheet,row,0),
   walk:[
    frame(sheet,row,1),   // forward contact
    frame(passing,row,0), // planted passing step, matching arm A
    frame(sheet,row,2),   // opposite foot contact
    frame(passing,row,1), // planted passing step, matching arm B
   ],
   punch:frame(sheet,row,3),
  }
 ])
) as unknown as Record<Direction,EngineerPoses>;

const WALK_COLUMNS=6;
const WALK_WIDTH=200;
const WALK_HEIGHT=294;
const WALK_ANCHOR:readonly [number,number]=[100,289];

const WALK_NORTH={sheet:'engineerWalkNorth',count:25,row:0};
const WALK_NORTHEAST={sheet:'engineerWalkNortheast',count:23,row:0};
const WALK_EAST={sheet:'engineerWalkEast',count:26,row:0};
const WALK_SOUTHEAST={sheet:'engineerWalkSoutheast',count:23,row:0};
const WALK_SOUTH={sheet:'engineerWalkSouth',count:30,row:0};

const mirroredWalk=(view:typeof WALK_EAST)=>({...view,row:Math.ceil(view.count/WALK_COLUMNS)});
const WALK_VIEWS:Record<Direction,typeof WALK_EAST>={
 down:WALK_SOUTH,
 'down-right':WALK_SOUTHEAST,
 right:WALK_EAST,
 'up-right':WALK_NORTHEAST,
 up:WALK_NORTH,
 'up-left':mirroredWalk(WALK_NORTHEAST),
 left:mirroredWalk(WALK_EAST),
 'down-left':mirroredWalk(WALK_SOUTHEAST),
};

/** Use the full painted cycle while keeping the original stride and equipment phase. */
export function engineerCycle(direction:Direction,distance:number,running:boolean,images?:Readonly<Record<string,unknown>>){
 const progress=(((distance%112)+112)%112)/112;
 const phase=Math.min(3,Math.floor(progress*4));
 const {sheet,count,row}=WALK_VIEWS[direction];
 const index=Math.floor(progress*count);
 const sprite:RunnerSprite=!images||images[sheet]?{
  sheet,
  crop:[index%WALK_COLUMNS*WALK_WIDTH,(row+Math.floor(index/WALK_COLUMNS))*WALK_HEIGHT,WALK_WIDTH,WALK_HEIGHT],
  anchor:WALK_ANCHOR,
  scale:SCALE,
 }:ENGINEER_ART[direction].walk[phase];
 return {
  sprite,
  mirror:false,
  frame:phase,
  bob:-(running?.55:.2)*(1-Math.cos(progress*Math.PI*4))
 };
}
