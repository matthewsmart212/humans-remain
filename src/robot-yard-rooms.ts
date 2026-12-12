import {BRUTE_IMAGE_SOURCES} from './brute-sprites';
import type {CollisionPoint} from './asset-collision';
import {robotYardFixtures} from './robot-yard-fixtures';
import type {SceneDefinition, ScenePortal} from './scene-model';

type YardBuilding = 'restoration-hall' | 'dispatch-office';
const sceneId = (building:YardBuilding) => 'robot-yard-' + building;
const names:Record<YardBuilding,string>={
  'restoration-hall':'Restoration Hall', 'dispatch-office':'Factory Control',
};

// Register a door by its façade, so moving or resizing the fixture carries the
// threshold and the outdoor return point along with its painted foundations.
function entrance(building:YardBuilding,left:number,top:number,right:number,bottom:number,returnV:number):ScenePortal {
  const fixture=robotYardFixtures.find(f=>f.id===building);
  if(!fixture)throw new Error('Missing yard building '+building);
  const b=fixture.bounds;
  const xy=(u:number,v:number):CollisionPoint=>[b.x+u*b.width,b.y+v*b.height];
  const [x,y]=xy((left+right)/2,returnV);
  const id=sceneId(building);
  return {id:'door:'+id,approachLabel:names[building],area:[xy(left,top),xy(right,top),xy(right,bottom),xy(left,bottom)],
    destination:{sceneId:id,spawnId:'door'},returnSpawn:{x,y,direction:'down'}};
}

export const robotYardEntrances=[
  entrance('restoration-hall',.405,.76,.595,.895,1.054),
  entrance('dispatch-office',.244,.85,.363,.974,1.064),
];

export const RESTORATION_HALL_ID=sceneId('restoration-hall');
const approach=robotYardEntrances[0].returnSpawn;
export const hallDoor={x:approach.x,y:approach.y,label:'Restoration Hall',kind:'door' as const};
const hallWidth=1792;
// Feet stay on the floor immediately below the centre drawer of the lit bench.
export const hallBench={x:hallWidth/2,y:542*hallWidth/1536,label:'W-6 workbench',kind:'bench' as const};
export const hallGuardPost={x:hallWidth/2,y:633*hallWidth/1536};

type RoomSurvey = {
  building:YardBuilding; art:string; worldWidth:number;
  floor:CollisionPoint[]; blockers:CollisionPoint[][]; foreground:CollisionPoint[][];
  entryX:number; exitWidth:number;
};

// Survey points are source pixels in each 1536 × 1024 interior. The desk and
// work counters use the same registration as the visible background.
function room(survey:RoomSurvey):SceneDefinition {
  const scale=survey.worldWidth/1536;
  const project=(points:CollisionPoint[]):CollisionPoint[]=>points.map(([x,y])=>[x*scale,y*scale]);
  const id=sceneId(survey.building);
  const x=survey.entryX, half=survey.exitWidth/2;
  const spawn={x:x*scale,y:804*scale,direction:'up' as const};
  return {
    id,name:names[survey.building],
    // Warm the five facing atlases with the room, before the first combat tick.
    images:id===RESTORATION_HALL_ID?Object.fromEntries(Object.entries(BRUTE_IMAGE_SOURCES).filter(([key])=>key.startsWith('brute-')&&!key.includes('claw'))):undefined,
    width:survey.worldWidth,height:1024*scale,
    lighting:'baked',weather:'sheltered',background:'#29231e',
    terrain:{key:'scene:'+id+':interior',url:'/survival/reclamation-robot-yard/'+survey.art+'-interior.webp'},
    walkable:project(survey.floor),blockers:survey.blockers.map(project),foreground:survey.foreground.map(project),
    spawns:{door:spawn},
    portals:[{id:'exit:'+id,approachLabel:'Return to yard',
      area:project([[x-half,890],[x+half,890],[x+half,947],[x-half,947]]),
      destination:{return:true},returnSpawn:spawn}],
  };
}

export const robotYardRooms:SceneDefinition[]=[
  room({
    building:'restoration-hall',art:'restoration-hall',worldWidth:hallWidth,
    floor:[[216,505],[1312,505],[1468,958],[58,958]],
    blockers:[
      [[534,484],[1006,484],[1006,508],[534,508]],
      [[189,544],[226,520],[259,550],[241,616],[189,617]],
      [[1224,488],[1296,488],[1301,537],[1278,546],[1228,536]],
    ],
    foreground:[[[48,952],[396,952],[396,995],[48,995]],
      [[1122,952],[1487,952],[1487,996],[1122,996]]],
    entryX:768,exitWidth:396,
  }),
  room({
    building:'dispatch-office',art:'signal-box',worldWidth:1008,
    floor:[[212,449],[1327,449],[1477,951],[63,951]],
    blockers:[
      [[204,389],[503,389],[507,495],[205,497]],
      [[319,475],[388,475],[392,511],[320,511]],
      [[524,408],[1071,408],[1094,488],[524,488]],
      [[1268,439],[1316,439],[1324,479],[1298,492],[1263,483]],
    ],
    foreground:[[[58,950],[1480,950],[1480,985],[58,985]]],
    entryX:768,exitWidth:215,
  }),
];
