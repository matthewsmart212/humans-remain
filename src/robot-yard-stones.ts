import {yardPoint} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';
import {drawRockFace, rockMaterials} from './rock-surface';
import rockArt from './world-rock-art.json';
import {yardOverlaps} from './yard-shell-art';

type StonePin = [u:number, v:number, scale:number];

// Only the world's walkable rock groups belong in this ground pass. Their
// painted feet, world widths and material grades match stones outside the gate.
function placeStones(key:string, assetId:string, pins:StonePin[]) {
  const art = rockArt.find(a=>a.id===assetId);
  const material = rockMaterials.get(assetId);
  if(!art?.walkable || !material)throw new Error('Expected walkable stone artwork: '+assetId);
  const [w,h] = art.size;
  const crop = [0,0,w,h];
  return pins.map(([u,v,scale])=>{
    const foot = yardPoint(u,v);
    const width = art.worldWidth*scale, height = width*h/w;
    const bounds = {x:foot.x-width*art.anchor[0], y:foot.y-height*art.anchor[1], width, height};
    return {key, url:art.image, material, crop, bounds};
  });
}

const stones = [
  ...placeStones('yardForestPebbles','art_rock_forest_pebble_patch',[
    [326,491,.74], [471,622,.58], [671,632,.86], [650,650,.45],
    [835,507,.75], [1317,549,.71], [350,843,.62],
  ]),
  ...placeStones('yardRiverShingle','art_rock_river_shingle_patch',[
    [510,609,.67], [598,797,.51], [971,745,.55], [1197,678,.72],
    [1169,681,.46], [1359,826,.61],
  ]),
  ...placeStones('yardDryScree','art_rock_dry_scree_scatter',[
    [381,751,.58], [913,691,.49], [771,892,.64], [1098,755,.53],
  ]),
];

export const yardStoneSources:Record<string,string> = Object.fromEntries(stones.map(s=>[s.key,s.url]));

export function visibleYardStoneSources(view:FoliageViewport,padding=0):Record<string,string> {
  const sources:Record<string,string> = {};
  for(const stone of stones){
    if(yardOverlaps(view,stone.bounds,padding))sources[stone.key]=stone.url;
  }
  return sources;
}

export function drawYardStones(ctx:CanvasRenderingContext2D, images:Record<string,HTMLImageElement>, view:FoliageViewport) {
  for(const stone of stones){
    if(!yardOverlaps(view,stone.bounds))continue;
    const image = images[stone.key];
    if(image)drawRockFace(ctx,image,stone.crop,stone.bounds,stone.material,true);
  }
}
