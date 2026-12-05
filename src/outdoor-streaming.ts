import {OUTDOOR_TILES,terrainIntersects,type TerrainView} from './outdoor-terrain';

/** Stream artwork ahead of movement; player, props and round state stay in one world. */
export class OutdoorTerrainStream{
 readonly ready=new Set<string>();
 private pending=new Map<string,Promise<void>>();
 private failed=new Set<string>();
 private wanted=new Set<string>();
 private kept=new Set<string>();
 private visible=new Set<string>();
 private disposed=false;
 private message='';
 constructor(private load:(images:Record<string,string>)=>Promise<void>,private release:(keys:string[])=>void,private status:(message:string)=>void=()=>{}){}
 update(view:TerrainView,player:{x:number;y:number},enabled=true){
  if(this.disposed)return;
  const playerView={...player,width:0,height:0};
  this.wanted.clear();this.kept.clear();this.visible.clear();
  if(enabled)for(const tile of OUTDOOR_TILES){
   if(!terrainIntersects(tile,view,2200)&&!terrainIntersects(tile,playerView,2200))continue;
   this.kept.add(tile.key);
   if(!terrainIntersects(tile,view,1400)&&!terrainIntersects(tile,playerView,1400))continue;
   this.wanted.add(tile.key);
   if(terrainIntersects(tile,view)||terrainIntersects(tile,playerView,100))this.visible.add(tile.key);
  }
  for(const key of this.ready)if(!this.kept.has(key)){this.ready.delete(key);this.release([key])}
  for(const key of this.failed)if(!this.kept.has(key))this.failed.delete(key);
  for(const key of this.wanted)this.prepare(key);
  this.report();
 }
 private prepare(key:string){
  if(this.ready.has(key)||this.pending.has(key)||this.failed.has(key)||this.disposed)return;
  const tile=OUTDOOR_TILES.find(t=>t.key===key);if(!tile)return;
  const task=this.load({[tile.key]:tile.image}).then(()=>{
   if(this.disposed||!this.kept.has(key)){this.release([key]);return}
   this.ready.add(key);
  }).catch(()=>{if(!this.disposed)this.failed.add(key)}).finally(()=>{this.pending.delete(key);this.report()});
  this.pending.set(key,task);
 }
 private report(){
  if(this.disposed)return;
  const message=[...this.visible].some(k=>this.failed.has(k))?'The path ahead could not load. Retry when ready.':[...this.visible].some(k=>!this.ready.has(k))?'Preparing the path ahead…':'';
  if(message!==this.message){this.message=message;this.status(message)}
 }
 get error(){return [...this.visible].some(k=>this.failed.has(k))}
 retry(){this.failed.clear();for(const key of this.wanted)this.prepare(key);this.report()}
 async settled(){await Promise.all([...this.pending.values()])}
 dispose(){if(this.disposed)return;this.disposed=true;this.release([...this.ready]);this.ready.clear();this.failed.clear()}
}
