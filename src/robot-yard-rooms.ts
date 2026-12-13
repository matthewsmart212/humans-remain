import {BRUTE_IMAGE_SOURCES} from './brute-sprites';
import {hallMachinery,hallTraining} from './hall-art';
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
// The two new stair flights and catwalks are part of the hall floor.
// Use the same 1586 × 992 survey for physics, sprites and animation.
const hallWidth=3800;
export const hallScale=hallWidth/1586;
export const hallBench={x:793*hallScale,y:454*hallScale,label:'W-6 workbench',kind:'bench' as const};
export const hallGuardPost={x:821*hallScale,y:648*hallScale};

type RoomSurvey = {
  building:YardBuilding; art:string; worldWidth:number;
  floor:CollisionPoint[]; blockers:CollisionPoint[][]; foreground:CollisionPoint[][];
  entryX:number; entryY:number; exitWidth:number; exitTop:number; exitBottom:number;
};

// Each interior uses its own painting coordinates, projected once into world units.
function room(survey:RoomSurvey):SceneDefinition {
  const isHall=survey.building==='restoration-hall';
  const scale=isHall?hallScale:survey.worldWidth/1536;
  const project=(points:CollisionPoint[]):CollisionPoint[]=>points.map(([x,y])=>[x*scale,y*scale]);
  const id=sceneId(survey.building);
  const {entryX:x,exitTop:top,exitBottom:bottom}=survey, half=survey.exitWidth/2;
  const spawn={x:x*scale,y:survey.entryY*scale,direction:'up' as const};
  return {
    id,name:names[survey.building],
    // Warm the moving machinery, training course and guard atlases on entry.
    images:isHall?{
      hallMachinery,hallTraining,
      ...Object.fromEntries(Object.entries(BRUTE_IMAGE_SOURCES).filter(([key])=>key.startsWith('brute-')&&!key.includes('claw'))),
    }:undefined,
    width:survey.worldWidth,height:(isHall?992:1024)*scale,
    lighting:'baked',weather:'sheltered',background:'#29231e',
    terrain:{key:'scene:'+id+':interior',url:'/survival/reclamation-robot-yard/'+survey.art+'-interior.webp'},
    walkable:project(survey.floor),blockers:survey.blockers.map(project),foreground:survey.foreground.map(project),
    spawns:{door:spawn},
    portals:[{id:'exit:'+id,approachLabel:'Return to yard',
      area:project([[x-half,top],[x+half,top],[x+half,bottom],[x-half,bottom]]),
      destination:{return:true},returnSpawn:spawn}],
  };
}

export const robotYardRooms:SceneDefinition[]=[
  room({
    building:'restoration-hall',art:'restoration-hall',worldWidth:hallWidth,
    // Trace both edges of each elevated walkway as one continuous floor.
    // The only way onto a gallery is up the flight at its end.
    floor:[
      // West inspection walk, return past the hoist and down the left stairs.
      [136,186],[568,186],[568,221],[152,221],[129,276],[534,276],
      [582,334],[627,334],[627,361],[586,447],[586,486],
      // Accessible W-6 counter between solid stair cheeks.
      [603,486],[637,435],[950,435],[985,486],[1000,486],
      // Right stairs to the rescue gallery and the observation booth landing.
      [1000,447],[962,361],[962,334],[1008,334],[1053,276],[1458,276],
      [1433,221],[1350,221],[1350,186],[1447,186],[1505,314],
      [1068,314],[1038,346],[1073,445],[1073,486],[1099,486],
      // Field test enclosure, south aisle and the open entrance threshold.
      [1157,695],[1183,728],[1549,728],[1549,814],[1457,814],[1407,865],
      [1380,865],[1380,900],[985,900],[948,878],[884,841],[884,967],
      [692,967],[692,841],[625,878],[589,900],[206,900],[206,865],
      // Parts racks, incoming rail trolley, repair table and intake bay.
      [164,865],[117,815],[40,815],[40,790],[137,790],[137,739],
      [142,636],[185,672],[259,645],[234,578],[191,539],[264,566],
      [389,562],[397,495],[345,457],[511,457],[511,444],[551,346],[518,314],[86,314],
    ],
    blockers:[
      // The mechanic's desk and stool project into the aisle.
      [[137,737],[270,737],[271,801],[235,801],[235,811],[210,811],[210,801],[137,801]],
    ],
    // Replay the fronts of the two doors and the metalwork on the near
    // edges of the galleries over passing boots. Keep the walk lanes visible.
    foreground:[
      [[552,892],[625,879],[647,855],[689,838],[689,955],[629,982],[552,979]],
      [[884,838],[922,854],[950,879],[1024,892],[1024,980],[946,981],[884,955]],
      [[137,196],[568,196],[568,200],[137,200]],
      [[128,211],[568,211],[568,215],[128,215]],
      [[1350,196],[1446,196],[1446,200],[1350,200]],
      [[1350,211],[1451,211],[1451,215],[1350,215]],
      [[82,288],[318,288],[318,311],[82,311]],
      [[319,286],[531,286],[531,291],[319,291]],
      [[316,302],[530,302],[530,307],[316,307]],
      [[1055,286],[1477,286],[1477,291],[1055,291]],
      [[1055,302],[1483,302],[1483,307],[1055,307]],
    ],
    entryX:788,entryY:811,exitWidth:184,exitTop:902,exitBottom:960,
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
    entryX:768,entryY:804,exitWidth:215,exitTop:890,exitBottom:947,
  }),
];
