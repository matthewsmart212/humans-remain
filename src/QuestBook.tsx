import React,{useEffect,useRef,useState} from 'react';
import {BackHandler,Image,Platform,Pressable,ScrollView,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import type {World} from './survival-engine';
import type {MenuInsets} from './station-menu-layout';
import {boundBook,patchPlate,windPlate} from './wind-plates';
import {storyTitle,windRecords,type WindLeaf} from './wind-story-data';
import {isWindQuestStart,windPassNote} from './wind-pass-quest';
import {questLedger,markQuest,questMarked,type JournalPage,type Quest} from './quest-ledger';
import {useQuestReading} from './use-quest-reading';
import {currentWaypoint} from './waypoint';
import {campRaidNotice} from './camp-hud';

const web=Platform.OS==='web';
const zero={top:0,left:0,bottom:0,right:0};
const serif=Platform.select({web:'Georgia, "Times New Roman", serif',ios:'Georgia',default:'serif'});
const sans=web?'Barlow, sans-serif':undefined;
type Frame={world:World;safe?:MenuInsets};
type Props=Frame&{leaf?:WindLeaf;onClose:()=>void};
const photo=(entry:JournalPage)=>entry.id==='cup'?boundBook.cup:
 entry.plate==='bench'?boundBook.harness:entry.plate?windPlate(entry.plate):patchPlate(entry.id);

function Pins(){
 return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
  {[0,1,2,3].map(i=><Image key={i} source={boundBook.corner} style={[s.pin,i%2?{right:-1}:{left:-1},i<2?{top:-1}:{bottom:-1},{transform:[{rotate:(i===2?270:i===3?180:i*90)+'deg'}]}]}/>)}
 </View>;
}
function Action({label,text,onPress,disabled,hero}:{label:string;text?:string;onPress:()=>void;disabled?:boolean;hero?:boolean}){
 return <Pressable testID={text?"quest-icon":"quest-action"} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
  style={({pressed})=>[s.action,!!text&&s.icon,disabled&&s.disabled,pressed&&s.pressed]}>
  {!text&&<Image source={hero?boundBook.amber:boundBook.pine} style={s.texture} resizeMode="stretch"/>}
  <Text style={[s.actionLabel,!!text&&s.symbol]}>{text??label}</Text>
 </Pressable>;
}

// Keys belong to the open book only. The game still receives key releases
// so a step or a held interaction can't get stuck under the page.
function useBookKeys(actions:{onClose:()=>void;left:()=>void;right:()=>void;back:()=>void}){
 const root=useRef<React.ElementRef<typeof View>>(null),latest=useRef(actions);
 latest.current=actions;
 useEffect(()=>{
  if(!web){
   const handle=BackHandler.addEventListener('hardwareBackPress',()=>{latest.current.back();return true});
   return ()=>handle.remove();
  }
  const el=root.current as unknown as HTMLElement,prior=document.activeElement as HTMLElement|null;
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  el.tabIndex=-1;el.focus({preventScroll:true});
  const capture=(event:KeyboardEvent)=>{
   if(event.altKey||event.ctrlKey||event.metaKey)return;
   event.stopImmediatePropagation();
   const k=event.key.toLowerCase();
   if(k==='tab'){
    const buttons=Array.from(el.querySelectorAll<HTMLElement>('[role="button"]:not([aria-disabled="true"])'));
    const i=buttons.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();buttons[(i+(event.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();return;
   }
   if(!['escape','j','m','enter',' ','e','arrowleft','arrowright','backspace'].includes(k))return;
   event.preventDefault();
   if(event.repeat)return;
   if(k==='arrowleft')latest.current.left();
   else if(k==='arrowright')latest.current.right();
   else if(k==='backspace')latest.current.back();
   else if((k==='enter'||k===' ')&&document.activeElement instanceof HTMLElement&&document.activeElement.getAttribute('role')==='button')document.activeElement.click();
   else latest.current.onClose();
  };
  window.addEventListener('keydown',capture,true);
  return ()=>{window.removeEventListener('keydown',capture,true);if(prior?.isConnected)prior.focus({preventScroll:true})};
 },[]);
 return root;
}

export function QuestBook({world,leaf,safe=zero,onClose}:Props){
 useQuestReading(world);
 const {width,height}=useWindowDimensions();
 const [selected,select]=useState<Quest['id']|'find'|undefined>(leaf?'find':undefined);
 const [index,turn]=useState(0);
 const [,refresh]=useState(0);
 const quests=questLedger(world);
 if(leaf)quests.sort((a,b)=>Number(b.id==='wind')-Number(a.id==='wind'));
 const note=selected==='find'&&leaf?(windPassNote(world)??windRecords[leaf]):undefined;
 const quest=quests.find(q=>q.id===selected);
 const page=quest?.entries[index];
 const total=quest?.entries.length??0;
 const toIndex=()=>{turn(0);select(undefined)};
 const root=useBookKeys({onClose,back:quest?toIndex:onClose,
  left:()=>{if(index>0)turn(index-1)},right:()=>{if(index+1<total)turn(index+1)}});
 const w=width-safe.left-safe.right,h=height-safe.top-safe.bottom;
 const small=h<455||w<400,portrait=w<540,short=h<340;
 const max=small?620:740;
 const size=Math.min(max,w-(portrait?28:w<650?44:90));
 const pad=short?10:small?16:23;
 const plateW=portrait?Math.min(size-2*pad-8,320):Math.round(size*.39);
 const title=note?storyTitle:quest?.title??'Quest journal';
 const alert=campRaidNotice(world),night=world.phase==='night';
 const clock=(night?'Night ':'Day ')+world.round;
 const marked=quest&&questMarked(world,quest);
 const picture=note?windPlate(note.wind):page&&photo(page);
 const showPhoto=!!note||!!page?.plate&&page.plate!=='bench';
 const summary=note?(isWindQuestStart(world)?'New quest':note.provenance):page?.title;
 const body=small?18:21;
 return <View ref={root} testID="quest-book" accessibilityViewIsModal accessibilityLabel={title} style={[s.shade,!web&&{paddingLeft:safe.left,paddingRight:safe.right,paddingTop:safe.top,paddingBottom:safe.bottom}]}>
  <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose}/>
  <View style={[s.book,{width:size,maxWidth:'100%',maxHeight:Math.min(705,h-(short?20:small?40:72))}]}>
   <Image source={boundBook.cloth} style={s.texture} resizeMode="stretch"/>
   <View style={[s.header,{paddingLeft:quest?4:15}]}>
    {quest?<Action text="‹" label="All quests" onPress={toIndex}/>:<Image source={boundBook.icon} style={s.bookIcon}/>}
    <Text accessibilityRole="header" style={[s.title,{fontSize:portrait?21:small?24:28}]}>{title}</Text>
    {!portrait&&<Text style={s.clock}>{alert??clock}  ·  Paused</Text>}
    <Action label="Close quest journal" text="×" onPress={onClose}/>
   </View>
   <View style={s.paper}>
    <Image source={boundBook.paper} resizeMode="stretch" style={[s.texture,{opacity:.95}]}/>
    <ScrollView key={selected+'-'+index} style={{flexShrink:1}} contentContainerStyle={{paddingHorizontal:pad+3,paddingVertical:pad}} showsVerticalScrollIndicator>
     {!note&&!page?quests.map((item,i)=>
      <Pressable testID={i?"quest-next":"quest-first"} key={item.id} accessibilityLabel={item.title} accessibilityRole="button" onPress={()=>{select(item.id);turn(item.entries.length-1)}}
       style={({pressed})=>[s.row,{paddingVertical:short?7:small?10:15},i>0&&s.divider,pressed&&s.pressed]}>
       <Image source={item.id==='wind'?windPlate(item.entries[0].plate!):patchPlate(item.id==='relay'?'relay':item.entries[0].id)}
        resizeMode={item.id==='wind'?'cover':'contain'} style={{width:portrait?49:86,height:portrait?54:58,borderRadius:3}}/>
       <View style={{flex:1,gap:4}}>
        <Text style={[s.entryTitle,{fontSize:small?20:24}]}>{item.title}</Text>
        <Text style={[s.goal,{fontSize:small?17:19}]}>{item.complete?'✓  ':''}{item.goal}</Text>
       </View>
       <Text style={s.arrow}>›</Text>
      </Pressable>):
      <View style={{flexDirection:portrait?'column':'row',alignItems:'center',gap:pad+3}}>
       {!!picture&&<View style={[showPhoto&&s.print,{width:plateW,height:Math.round(plateW*(showPhoto ? .545 : .48))}]}>
        <Image source={picture} style={s.picture} resizeMode={showPhoto?'cover':'contain'}/>
        {showPhoto&&<View style={s.tape}/>}
       </View>}
       <View style={{flexShrink:1,alignSelf:'stretch',justifyContent:'center',gap:small?6:10}} accessibilityLiveRegion="polite">
        <Text style={note?s.kicker:[s.entryTitle,{fontSize:small?20:24}]}>{note?summary?.toUpperCase():summary}</Text>
        <Text testID="quest-ink" style={[s.body,{fontSize:body,lineHeight:Math.round(body*1.26)}]}>{note?.text??page?.text}</Text>
        {note&&<Text style={[s.underlined,{fontSize:body,lineHeight:Math.round(body*1.23)}]}>{note.annotation}</Text>}
       </View>
      </View>}
    </ScrollView>
   </View>
   {portrait&&<Text style={[s.clock,{paddingVertical:6,textAlign:'center'}]}>{alert??clock}  ·  Paused</Text>}
   {note&&<View style={s.footer}>
    <Action label="Close" onPress={onClose}/>
    <Action hero label="Quest journal" onPress={toIndex}/>
   </View>}
   {quest&&<View style={s.footer}>
    {total>1?<View style={s.pages}>
     <Action text="‹" label="Previous field note" disabled={index===0} onPress={()=>turn(index-1)}/>
     <Text style={s.count}>{index+1}/{total}</Text>
     <Action text="›" label="Next field note" disabled={index+1===total} onPress={()=>turn(index+1)}/>
    </View>:<Action label="All quests" onPress={toIndex}/>}
    {marked?<Text style={s.count}>✓ Marked</Text>:quest.destination?<Action hero label={currentWaypoint(world)?'Replace pin':w<365?'Set pin':'Mark on compass'} onPress={()=>{if(markQuest(world,quest))refresh(n=>n+1)}}/>:
     <Text style={s.count}>{quest.complete?'✓ Complete':world.scene||quest.id!=='wind'?'':'Nearby'}</Text>}
   </View>}
   <Pins/>
  </View>
 </View>;
}

// A single book button for all discovered quest lines, regardless of which
// one the player encountered first. A closed HUD never loads the paintings.
export function JournalShortcut({world,safe=zero,top=62,conceal=false}:Frame&{top?:number;conceal?:boolean}){
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  if(!web||open)return;
  const key=(e:KeyboardEvent)=>{
   if(e.key.toLowerCase()!=='j'||e.altKey||e.ctrlKey||e.metaKey||e.repeat||world.stationPanel)return;
   e.preventDefault();e.stopImmediatePropagation();setOpen(true);
  };
  window.addEventListener('keydown',key,true);
  return ()=>window.removeEventListener('keydown',key,true);
 },[open,world]);
 if(open)return <QuestBook world={world} safe={safe} onClose={()=>setOpen(false)}/>;
 if(conceal)return null;
 return <Pressable testID="quest-toggle" accessibilityRole="button" accessibilityLabel="Open quest journal" onPress={()=>setOpen(true)}
  style={({pressed})=>[s.tab,{top,left:Math.max(12,safe.left)},pressed&&s.pressed]}>
  <Image source={boundBook.cloth} style={s.texture} resizeMode="stretch"/>
  <Image source={boundBook.icon} style={s.bookIcon}/>
 </Pressable>;
}

const s=StyleSheet.create({
 shade:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:500,pointerEvents:'auto',backgroundColor:'#0911085c',alignItems:'center',justifyContent:'center'},
 tab:{position:'absolute',zIndex:8,width:44,height:44,justifyContent:'center',alignItems:'center',pointerEvents:'auto',borderRadius:12,borderColor:'#c8a876',borderWidth:1,backgroundColor:'#0f3838',overflow:'hidden'},
 book:{backgroundColor:'#103839',borderColor:'#d2b27b',borderWidth:1.5,borderRadius:7,padding:3,shadowColor:'#040b09',shadowOpacity:.75,shadowRadius:11,shadowOffset:{width:0,height:7},elevation:12},
 texture:{width:'100%',height:'100%',position:'absolute',left:0,top:0,borderRadius:4},
 pin:{position:'absolute',height:20,width:20},
 header:{flexDirection:'row',alignItems:'center',gap:9,minHeight:53,paddingRight:5},
 bookIcon:{width:24,height:24},
 title:{fontFamily:serif,color:'#ffe9bb',fontWeight:'700',flex:1},
 clock:{fontFamily:sans,fontSize:15,color:'#edce97',fontWeight:'600'},
 paper:{minHeight:0,backgroundColor:'#e5d6b4',flexShrink:1},
 row:{flexDirection:'row',gap:14,alignItems:'center',minHeight:70},
 divider:{borderTopWidth:1,borderTopColor:'#91724a75'},
 arrow:{fontFamily:serif,fontSize:34,color:'#714d28'},
 entryTitle:{color:'#382515',fontFamily:serif,fontWeight:'700'},
 goal:{color:'#344738',fontFamily:sans,fontWeight:'600'},
 print:{borderWidth:4,borderColor:'#faf0d8',backgroundColor:'#bb9e71',transform:[{rotate:'-2deg'}],shadowColor:'#33200d',shadowOpacity:.6,shadowRadius:3,shadowOffset:{width:1,height:2},elevation:4},
 tape:{position:'absolute',width:50,height:13,top:-10,alignSelf:'center',backgroundColor:'#cdb682b8',borderWidth:1,borderColor:'#b197704d',transform:[{rotate:'4deg'}]},
 picture:{width:'100%',height:'100%'},
 body:{fontFamily:serif,color:'#2b2118'},
 kicker:{fontFamily:sans,fontSize:15,fontWeight:'700',letterSpacing:1.2,color:'#88471e'},
 underlined:{fontFamily:serif,fontStyle:'italic',fontWeight:'700',color:'#6b321a'},
 footer:{paddingTop:4,paddingBottom:2,paddingHorizontal:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4,flexWrap:'wrap'},
 pages:{flexDirection:'row',alignItems:'center'},
 count:{fontSize:16,fontFamily:sans,color:'#ffe1a8',fontWeight:'600',paddingHorizontal:4},
 action:{minHeight:44,minWidth:44,paddingHorizontal:16,alignItems:'center',justifyContent:'center'},
 icon:{paddingHorizontal:0},
 actionLabel:{color:'#fff2c9',fontFamily:sans,fontSize:17,fontWeight:'700',textShadowColor:'#2d1907',textShadowOffset:{width:0,height:1},textShadowRadius:2},
 symbol:{fontSize:29,fontWeight:'400'},
 pressed:{opacity:.67},disabled:{opacity:.55},
});
