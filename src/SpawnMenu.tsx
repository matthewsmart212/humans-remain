import React,{useRef,useEffect,useState} from 'react';
import {ArrowLeft,Plus,Trash2,HeartPulse} from 'lucide-react';
import {COMBAT_ENEMY_LIMIT} from './enemy-types';
import {ALL_ROBOTS_SPAWN,ALL_ROBOTS_SPAWN_ID,ROBOT_SPAWNABLES,ROBOT_SPAWN_KINDS,SPAWNABLES,type SpawnSelection} from './play-spawns';
export type PlaySpawnControls={onSpawn:(kind:SpawnSelection,count:number)=>Promise<string>;onClear:()=>void;onHeal:()=>void;robotsOnly?:boolean;activeEnemies?:()=>number};
const ALL_OPTIONS=[...SPAWNABLES,ALL_ROBOTS_SPAWN] as const;
const MAX_ALL_ROBOTS_EACH=Math.ceil(COMBAT_ENEMY_LIMIT/ROBOT_SPAWN_KINDS.length);
export default function SpawnMenu({controls,onBack}:{controls:PlaySpawnControls;onBack:()=>void}){
 const robotsOnly=!!controls.robotsOnly;
 const [filter,setFilter]=useState<'Robots'|'Animals'|'All'>('Robots'),[kind,setKind]=useState<SpawnSelection>('scrap-walker'),[count,setCount]=useState(1),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[,refresh]=useState(0);
 const heading=useRef<HTMLHeadingElement>(null);
 const options=robotsOnly?[...ROBOT_SPAWNABLES,ALL_ROBOTS_SPAWN]:filter==='Robots'?[...ROBOT_SPAWNABLES,ALL_ROBOTS_SPAWN]:filter==='Animals'?SPAWNABLES.filter(s=>s.group==='Animals'):ALL_OPTIONS;
 const selected=ALL_OPTIONS.find(s=>s.id===kind)??ROBOT_SPAWNABLES[0];
 const isAllRobots=selected.id===ALL_ROBOTS_SPAWN_ID,isRobot=selected.group==='Robots';
 const maxCount=isAllRobots?MAX_ALL_ROBOTS_EACH:isRobot?COMBAT_ENEMY_LIMIT:5;
 const clampedCount=Math.max(1,Math.min(maxCount,count));
 const presets=isAllRobots?[1,2,3]:isRobot?[1,2,3,5,10]:[1,3,5];
 const activeCount=controls.activeEnemies?.();
 useEffect(()=>{heading.current?.focus()},[]);
 const selectKind=(next:SpawnSelection)=>{
  const nextItem=ALL_OPTIONS.find(s=>s.id===next)??ROBOT_SPAWNABLES[0];
  const nextMax=nextItem.id===ALL_ROBOTS_SPAWN_ID?MAX_ALL_ROBOTS_EACH:nextItem.group==='Robots'?COMBAT_ENEMY_LIMIT:5;
  setKind(next);
  setCount(prev=>Math.max(1,Math.min(nextMax,prev)));
  setMessage('');
 };
 const adjustCount=(next:number)=>setCount(Math.max(1,Math.min(maxCount,next)));
 const spawn=async()=>{if(busy)return;setBusy(true);setMessage('');try{setMessage(await controls.onSpawn(selected.id,clampedCount));refresh(n=>n+1)}catch{setMessage('Artwork could not load. Please try again.')}finally{setBusy(false)}};
 const spawnLabel=busy?'Loading…':isAllRobots?`Spawn ${clampedCount} each · All robots (${Math.min(COMBAT_ENEMY_LIMIT,clampedCount*ROBOT_SPAWN_KINDS.length)})`:`Spawn ${clampedCount} · ${selected.name}`;
 return <div className={`game-spawn-panel${robotsOnly?' robots-only':''}`}>
  <header><small>{robotsOnly?'DEV TOOLS':'PLAY TOOLS'}</small><h1 ref={heading} tabIndex={-1}>{robotsOnly?'Spawn robots':'Spawn'}</h1><p>{robotsOnly?'Choose a robot type and how many to spawn on clear ground nearby.':'Choose a robot or animal and how many to spawn on clear ground nearby.'}{activeCount!==undefined?` Active robots: ${activeCount}/${COMBAT_ENEMY_LIMIT}.`:''}</p></header>
  {!robotsOnly&&<div className="game-spawn-filters" role="group" aria-label="Spawn categories">{(['Robots','Animals','All'] as const).map(group=><button type="button" key={group} aria-pressed={filter===group} onClick={()=>{setFilter(group);const groupOptions=group==='Robots'?[...ROBOT_SPAWNABLES,ALL_ROBOTS_SPAWN]:group==='Animals'?SPAWNABLES.filter(s=>s.group==='Animals'):ALL_OPTIONS;if(!groupOptions.some(s=>s.id===kind))selectKind(groupOptions[0].id);else setMessage('')}}>{group}</button>)}</div>}
  <div className="game-spawn-grid" role="group" aria-label={robotsOnly?'Robot types':'Spawnable creatures'}>{options.map(s=><button type="button" key={s.id} className="game-spawn-card" aria-pressed={selected.id===s.id} aria-label={`Select ${s.name}`} onClick={()=>selectKind(s.id)}>{s.id===ALL_ROBOTS_SPAWN_ID?<span className="game-spawn-all-thumbs" aria-hidden="true">{ROBOT_SPAWNABLES.slice(0,4).map(r=><img key={r.id} src={r.image} alt=""/>)}</span>:<img src={s.image} alt=""/>}<span><strong>{s.name}</strong><small>{s.note}</small></span></button>)}</div>
  <fieldset className="game-spawn-count">
   <legend>{isAllRobots?`Count per robot type (1–${maxCount})`:`Quantity (1–${maxCount})`}</legend>
   <div className="game-spawn-stepper">
    <button type="button" aria-label="Decrease spawn count" disabled={busy||clampedCount<=1} onClick={()=>adjustCount(clampedCount-1)}>−</button>
    <output aria-live="polite" aria-label="Spawn quantity">{clampedCount}</output>
    <button type="button" aria-label="Increase spawn count" disabled={busy||clampedCount>=maxCount} onClick={()=>adjustCount(clampedCount+1)}>+</button>
   </div>
   <div className="game-spawn-presets" role="group" aria-label="Quick quantities">{presets.map(n=><button type="button" key={n} disabled={busy} aria-pressed={clampedCount===n} onClick={()=>adjustCount(n)}>{n}</button>)}</div>
  </fieldset>
  <button type="button" className="game-resume" disabled={busy} onClick={()=>void spawn()}><Plus size={18}/>{spawnLabel}</button>
  {!!message&&<p role="status">{message}</p>}
  <div className="game-spawn-utilities"><button type="button" disabled={busy} onClick={()=>{controls.onClear();refresh(n=>n+1);setMessage(robotsOnly?'Spawned robots cleared.':'Spawned creatures cleared.')}}><Trash2 size={16}/>{robotsOnly?'Clear robots':'Clear spawned'}</button><button type="button" disabled={busy} onClick={()=>{controls.onHeal();setMessage('Health restored.')}}><HeartPulse size={16}/>Restore health</button></div>
  <button type="button" disabled={busy} onClick={onBack}><ArrowLeft size={18}/>Back to dev tools</button>
 </div>;
}
