import {HOUND_NATIVE_ART} from './hound-art';
import {BRUTE_NATIVE_ART} from './brute-art';
import {WALKER_NATIVE_ART} from './walker-art';
import {SKITTER_NATIVE_ART} from './skitter-art';
import React,{useState} from 'react';
import {View,Text,Pressable,Image,StyleSheet} from 'react-native';
import {COMBAT_ENEMY_LIMIT} from '../src/enemy-types';
import {ALL_ROBOTS_SPAWN,ALL_ROBOTS_SPAWN_ID,ROBOT_SPAWNABLES,ROBOT_SPAWN_KINDS,SPAWNABLES,type SpawnSelection} from '../src/play-spawns';
import {stationPalette} from '../src/station-palette';
import {BUNDLED_ART} from './bundled-art';

type Props={onSpawn:(kind:SpawnSelection,count:number)=>Promise<string>;onBack:()=>void;onClear:()=>void;onHeal:()=>void;robotsOnly?:boolean;activeEnemies?:number};
const ALL_OPTIONS=[...SPAWNABLES,ALL_ROBOTS_SPAWN] as const;
const MAX_ALL_ROBOTS_EACH=Math.ceil(COMBAT_ENEMY_LIMIT/ROBOT_SPAWN_KINDS.length);
const thumbFor=(image:string)=>HOUND_NATIVE_ART[image]??BRUTE_NATIVE_ART[image]??SKITTER_NATIVE_ART[image]??WALKER_NATIVE_ART[image]??BUNDLED_ART[image];

export default function NativeSpawnPanel({onSpawn,onBack,onClear,onHeal,robotsOnly=false,activeEnemies}:Props){
 const [filter,setFilter]=useState<'Robots'|'Animals'|'All'>('Robots'),[kind,setKind]=useState<SpawnSelection>('scrap-walker'),[count,setCount]=useState(1),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const options=robotsOnly?[...ROBOT_SPAWNABLES,ALL_ROBOTS_SPAWN]:filter==='Robots'?[...ROBOT_SPAWNABLES,ALL_ROBOTS_SPAWN]:filter==='Animals'?SPAWNABLES.filter(v=>v.group==='Animals'):ALL_OPTIONS;
 const selected=ALL_OPTIONS.find(v=>v.id===kind)??ROBOT_SPAWNABLES[0];
 const isAllRobots=selected.id===ALL_ROBOTS_SPAWN_ID,isRobot=selected.group==='Robots';
 const maxCount=isAllRobots?MAX_ALL_ROBOTS_EACH:isRobot?COMBAT_ENEMY_LIMIT:5;
 const clampedCount=Math.max(1,Math.min(maxCount,count));
 const presets=isAllRobots?[1,2,3]:isRobot?[1,2,3,5,10]:[1,3,5];
 const selectKind=(next:SpawnSelection)=>{
  const nextItem=ALL_OPTIONS.find(v=>v.id===next)??ROBOT_SPAWNABLES[0];
  const nextMax=nextItem.id===ALL_ROBOTS_SPAWN_ID?MAX_ALL_ROBOTS_EACH:nextItem.group==='Robots'?COMBAT_ENEMY_LIMIT:5;
  setKind(next);
  setCount(prev=>Math.max(1,Math.min(nextMax,prev)));
  setMessage('');
 };
 const adjustCount=(next:number)=>setCount(Math.max(1,Math.min(maxCount,next)));
 const spawn=async()=>{if(busy)return;setBusy(true);setMessage('');try{setMessage(await onSpawn(selected.id,clampedCount))}catch{setMessage('Artwork could not load. Please try again.')}finally{setBusy(false)}};
 const button=(label:string,action:()=>void,selectedState=false,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:busy||disabled,selected:selectedState}} disabled={busy||disabled} onPress={action} style={[s.button,selectedState&&s.selected,primary&&s.primary,(busy||disabled)&&s.disabled]}><Text style={[s.text,primary&&s.primaryText]}>{label}</Text></Pressable>;
 const spawnLabel=busy?'Loading…':isAllRobots?`Spawn ${clampedCount} each · All robots (${Math.min(COMBAT_ENEMY_LIMIT,clampedCount*ROBOT_SPAWN_KINDS.length)})`:`Spawn ${clampedCount} · ${selected.name}`;
 return <View style={s.panel}>
  <Text style={s.eyebrow}>{robotsOnly?'DEV TOOLS':'PLAY TOOLS'}</Text>
  <Text accessibilityRole="header" style={s.title}>{robotsOnly?'Spawn robots':'Spawn'}</Text>
  <Text style={s.note}>{robotsOnly?'Choose a robot type and how many to spawn on clear ground nearby.':'Choose a robot or animal and how many to spawn on clear ground nearby.'}{activeEnemies!==undefined?` Active robots: ${activeEnemies}/${COMBAT_ENEMY_LIMIT}.`:''}</Text>
  {!robotsOnly&&<View style={s.row}>{(['Robots','Animals','All'] as const).map(group=><React.Fragment key={group}>{button(group,()=>{setFilter(group);const groupOptions=group==='Robots'?[...ROBOT_SPAWNABLES,ALL_ROBOTS_SPAWN]:group==='Animals'?SPAWNABLES.filter(v=>v.group==='Animals'):ALL_OPTIONS;if(!groupOptions.some(v=>v.id===kind))selectKind(groupOptions[0].id);else setMessage('')},group===filter)}</React.Fragment>)}</View>}
  <View style={s.grid}>{options.map(v=><Pressable key={v.id} accessibilityRole="button" accessibilityLabel={`Select ${v.name}`} accessibilityState={{selected:selected.id===v.id,disabled:busy}} disabled={busy} onPress={()=>selectKind(v.id)} style={[s.card,selected.id===v.id&&s.selected]}>
   {v.id===ALL_ROBOTS_SPAWN_ID?<View style={s.allThumbs}>{ROBOT_SPAWNABLES.slice(0,4).map(r=><Image key={r.id} source={thumbFor(r.image)} style={s.miniThumb} resizeMode="contain"/>)}</View>:<Image source={thumbFor(v.image)} style={s.thumb} resizeMode="contain"/>}
   <View style={s.cardText}><Text style={s.text}>{v.name}</Text><Text style={s.cardNote}>{v.note}</Text></View>
  </Pressable>)}</View>
  <Text style={s.note}>{isAllRobots?`Count per robot type (1–${maxCount})`:`Quantity (1–${maxCount})`}</Text>
  <View style={s.stepperRow}>
   <Pressable accessibilityRole="button" accessibilityLabel="Decrease spawn count" accessibilityState={{disabled:busy||clampedCount<=1}} disabled={busy||clampedCount<=1} onPress={()=>adjustCount(clampedCount-1)} style={[s.stepButton,(busy||clampedCount<=1)&&s.disabled]}><Text style={s.stepText}>−</Text></Pressable>
   <View style={s.countBox}><Text style={s.countText}>{clampedCount}</Text></View>
   <Pressable accessibilityRole="button" accessibilityLabel="Increase spawn count" accessibilityState={{disabled:busy||clampedCount>=maxCount}} disabled={busy||clampedCount>=maxCount} onPress={()=>adjustCount(clampedCount+1)} style={[s.stepButton,(busy||clampedCount>=maxCount)&&s.disabled]}><Text style={s.stepText}>+</Text></Pressable>
  </View>
  <View style={s.row}>{presets.map(n=><React.Fragment key={n}>{button(String(n),()=>adjustCount(n),n===clampedCount)}</React.Fragment>)}</View>
  {button(spawnLabel,()=>{void spawn()},false,true)}
  {!!message&&<Text accessibilityRole="alert" style={s.note}>{message}</Text>}
  <View style={s.row}>{button(robotsOnly?'Clear robots':'Clear spawned',()=>{onClear();setMessage(robotsOnly?'Spawned robots cleared.':'Spawned creatures cleared.')})}{button('Restore health',()=>{onHeal();setMessage('Health restored.')})}</View>
  {button('Back to dev tools',onBack)}
 </View>;
}

const s=StyleSheet.create({
 panel:{gap:12},
 eyebrow:{fontSize:11,letterSpacing:1.6,color:stationPalette.muted,textAlign:'center',fontWeight:'700'},
 row:{flexDirection:'row',gap:8},
 stepperRow:{flexDirection:'row',gap:8,alignItems:'center'},
 stepButton:{width:52,minHeight:44,borderRadius:10,borderWidth:1,borderColor:stationPalette.line,backgroundColor:stationPalette.surface,justifyContent:'center',alignItems:'center'},
 stepText:{fontSize:22,fontWeight:'800',color:stationPalette.text},
 countBox:{flex:1,minHeight:44,borderRadius:10,borderWidth:1,borderColor:stationPalette.line,backgroundColor:stationPalette.inset,justifyContent:'center',alignItems:'center'},
 countText:{fontSize:18,fontWeight:'900',color:stationPalette.text,fontVariant:['tabular-nums']},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'space-between'},
 card:{width:'48.5%',minHeight:78,padding:8,borderRadius:10,borderWidth:1,borderColor:stationPalette.line,backgroundColor:stationPalette.surface,flexDirection:'row',alignItems:'center',gap:8},
 cardText:{flex:1,gap:2},
 cardNote:{fontSize:11,lineHeight:14,color:stationPalette.muted},
 thumb:{width:46,height:46},
 allThumbs:{width:46,height:46,flexDirection:'row',flexWrap:'wrap',gap:2,alignContent:'center',justifyContent:'center'},
 miniThumb:{width:21,height:21},
 button:{flex:1,minHeight:44,paddingHorizontal:10,paddingVertical:10,borderRadius:10,borderWidth:1,borderColor:stationPalette.line,backgroundColor:stationPalette.surface,justifyContent:'center',alignItems:'center'},
 selected:{borderColor:stationPalette.brass,backgroundColor:'#38392e'},
 primary:{backgroundColor:stationPalette.brass,borderColor:stationPalette.brass},
 primaryText:{color:stationPalette.ink},
 disabled:{opacity:.4},
 text:{flexShrink:1,fontSize:13,fontWeight:'800',color:stationPalette.text},
 title:{fontSize:28,fontWeight:'900',color:stationPalette.text,textAlign:'center'},
 note:{fontSize:13,lineHeight:18,color:stationPalette.muted,textAlign:'center'},
});
