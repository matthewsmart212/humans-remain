import {yardPoint} from './depot-space';
import {depotEnabled} from './depot-layout';
import type {Placement,WorldLayout} from './world-layout';

const ochre='art_foliage_ochre_meadow_grass';
const fern='art_foliage_fern';
const tufts:readonly (readonly [number,number,number,string])[]=[
 [1146,686,1.10,ochre],[1158,691,.78,ochre],[1170,695,.76,fern],
 [1249,676,.86,ochre],[1264,681,1.05,fern],[1274,692,.74,ochre],
 [1328,682,.91,ochre],[1341,689,.84,fern],
 [1356,768,.88,ochre],[1365,775,.74,ochre],
 [856,859,.74,fern],[870,864,.92,ochre],
 [634,848,.88,ochre],[648,855,.82,ochre],[1441,896,.93,ochre],
];

// The grounds crew works the track and transfer lanes. Only less-used
// shoulders get the same small plants that grow in the rest of the world.
// Seed once, after retiring the old yard. An owner can move or delete any tuft.
export function plantYardWorldStyle(layout:WorldLayout):WorldLayout{
 if(layout.yardWorldStyleVersion===1||!depotEnabled(layout))return layout;
 const seen=new Set(layout.items.map(p=>p.id)),items=[...layout.items];
 tufts.forEach(([u,v,scale,assetId],i)=>{
  const id='yard-world-verge-'+(i+1),point=yardPoint(u,v);
  if(seen.has(id)||items.some(p=>Math.abs(p.x-point.x)<45&&Math.abs(p.y-point.y)<34))return;
  const plant:Placement={id,assetId,...point,scale,flipX:i%3===1,solid:false,role:'prop',roof:'auto'};
  items.push(plant);
 });
 return {...layout,items,yardWorldStyleVersion:1};
}
