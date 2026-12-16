import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Animated,BackHandler,Easing,Image,Platform,Pressable,ScrollView,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import type {World} from './survival-engine';
import type {MenuInsets} from './station-menu-layout';
import {windFrames,type WindMode} from './wind-story-data';
import {windPlate} from './wind-plates';
import {windReading} from './wind-moment';

type Props={world:World;mode:WindMode;onClose:()=>void;safe?:MenuInsets};
const ink='#101e1f',gold='#ffc87a',cream='#fff3d9';
const serif=Platform.select({web:'Georgia, "Times New Roman", serif',ios:'Georgia',default:'serif'});
const sans=Platform.OS==='web'?'Barlow, sans-serif':undefined;
const web=Platform.OS==='web';
const zero={left:0,top:0,right:0,bottom:0};

/** All changes of page are explicit. The reader can wait indefinitely, even
 * during a night crossing. Closing it leaves no pending action or save flag. */
export function WindStory({world,mode,onClose,safe=zero}:Props){
 const {width,height}=useWindowDimensions();
 const pages=windFrames(world,mode);
 const [index,setIndex]=useState(0);
 const n=Math.min(index,pages.length-1),page=pages[n],last=n===pages.length-1;
 const next=()=>last?onClose():setIndex(n+1);
 const back=()=>setIndex(Math.max(0,n-1));
 const root=useRef<React.ElementRef<typeof View>>(null),actions=useRef({next,back,onClose});
 actions.current={next,back,onClose};
 const reduce=!!world.weather?.reducedMotion||web&&typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const light=useRef(new Animated.Value(reduce?1:0)).current;
 const copy=useRef(new Animated.Value(reduce?1:0)).current;
 useLayoutEffect(()=>{
  if(reduce){light.setValue(1);return}
  light.setValue(.24);
  const a=Animated.timing(light,{toValue:1,duration:590,easing:Easing.out(Easing.cubic),useNativeDriver:!web});
  a.start();return ()=>a.stop();
 },[page.art,reduce,light]);
 useLayoutEffect(()=>{
  if(reduce){copy.setValue(1);return}
  copy.setValue(.18);
  const a=Animated.timing(copy,{toValue:1,duration:350,easing:Easing.out(Easing.quad),useNativeDriver:!web});
  a.start();return ()=>a.stop();
 },[n,copy,reduce]);
 useLayoutEffect(()=>{
  windReading.add(world);
  return ()=>{windReading.delete(world)};
 },[world]);
 useEffect(()=>{
  if(!web){
   const handler=BackHandler.addEventListener('hardwareBackPress',()=>{actions.current.onClose();return true});
   return ()=>handler.remove();
  }
  const el=root.current as unknown as HTMLElement;
  const prior=document.activeElement as HTMLElement|null;
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  el.tabIndex=-1;el.focus({preventScroll:true});
  const capture=(e:KeyboardEvent)=>{
   if(e.altKey||e.metaKey||e.ctrlKey)return;
   e.stopImmediatePropagation();
   const k=e.key.toLowerCase();
   if(k==='tab'){
    const buttons=Array.from(el.querySelectorAll<HTMLElement>('[role="button"]:not([aria-disabled="true"])'));
    const i=buttons.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();return;
   }
   if(k==='enter'||k===' '){
    const focused=document.activeElement;
    if(focused instanceof HTMLElement&&focused.getAttribute('role')==='button'){
     e.preventDefault();if(!e.repeat)focused.click();return;
    }
   }
   if(!['e',' ','enter','escape','arrowright','arrowleft','m'].includes(k))return;
   e.preventDefault();if(e.repeat)return;
   if(k==='escape'||k==='m')actions.current.onClose();
   else if(k==='arrowleft')actions.current.back();
   else actions.current.next();
  };
  window.addEventListener('keydown',capture,true);
  return ()=>{window.removeEventListener('keydown',capture,true);if(prior?.isConnected)prior.focus({preventScroll:true})};
 },[]);
 const w=width-safe.left-safe.right,h=height-safe.top-safe.bottom;
 const split=w>h*1.12&&w>=510;
 const shallow=h<=346,compact=h<=460||w<380;
 const pad=shallow?12:compact?18:Math.min(46,Math.round(w*.057));
 const title=shallow?26:compact?30:Math.min(48,Math.round(29+w*.015));
 const body=shallow?18:compact?19:Math.min(26,Math.round(18+w*.006));
 const right=split?Math.min(650,Math.max(w*.46,Math.min(w*.626,436))):undefined;
 const imageH=split?undefined:Math.min(w*.606,h*.35,396);
 // Keep both faces in the lantern scene even when the art column is
 // nearly square. The other plates have a single central subject.
 const matte=right&&page.art==='tent'?Math.min(h,Math.floor((Math.min(w,1600)-right)/1.72)):undefined;
 const lead=last?(mode==='journal'?'Close journal':'Back to the trail'):mode==='journal'?'Next entry':'Continue';
 const controls=<View style={[s.controls,{marginTop:shallow?4:12}]}>
  {n>0&&<Pressable accessibilityRole="button" accessibilityLabel="Previous page" style={({pressed})=>[s.back,pressed&&s.pressed]} onPress={back}><Text style={s.backText}>‹</Text></Pressable>}
  {pages.length>1&&<Text style={s.count}>{n+1}/{pages.length}</Text>}
  <View style={{flex:1}}/>
  <Pressable testID="wind-continue" accessibilityRole="button" accessibilityLabel={lead} onPress={next} style={({pressed})=>[s.button,pressed&&s.pressed]}>
   <Text style={s.buttonText}>{lead}  ›</Text>
  </Pressable>
 </View>;
 return <View ref={root} testID="wind-story" accessibilityViewIsModal accessibilityLabel="The Eighteenth Cup" style={[s.root,!web&&{paddingTop:safe.top,paddingBottom:safe.bottom,paddingLeft:safe.left,paddingRight:safe.right}]}>
  <View style={[s.frame,{flexDirection:split?'row':'column',maxWidth:1600}]}>
   <View style={[s.picture,split?{flex:1}:{height:imageH}]}>
    <Animated.View style={[matte?{height:matte,maxHeight:'100%'}:StyleSheet.absoluteFill,{opacity:light}]}>
     <Image key={page.art} source={windPlate(page.art)} style={s.plate} resizeMode="cover" accessibilityIgnoresInvertColors/>
    </Animated.View>
    <View pointerEvents="none" style={s.fillet}/>
    <Pressable accessibilityRole="button" accessibilityLabel="Close story" onPress={onClose} style={({pressed})=>[s.close,pressed&&s.pressed]}>
     <Text style={{fontSize:30,lineHeight:33,color:cream}}>×</Text>
    </Pressable>
   </View>
   <View style={[s.page,split?{width:right}:{flex:1},{paddingHorizontal:pad,paddingVertical:shallow?8:Math.min(32,pad)}]}>
    <ScrollView key={n} style={{flex:1}} contentContainerStyle={{flexGrow:1,justifyContent:'center'}} showsVerticalScrollIndicator>
     <Animated.View accessibilityLiveRegion="polite" style={{opacity:copy,paddingVertical:4}}>
      <Text style={[s.kicker,{fontSize:compact?14:16,letterSpacing:compact?1:1.7}]}>{page.label.toUpperCase()}</Text>
      <Text accessibilityRole="header" style={[s.heading,{fontSize:title,lineHeight:Math.ceil(title*1.11),marginTop:shallow?4:10}]}>{page.title}</Text>
      <View style={[s.rule,{marginVertical:shallow?8:compact?12:20}]}/>
      {page.reward&&<View style={{marginBottom:compact?10:18}}>
       <Text style={[s.effect,{fontSize:title+3}]}>Sprint cost −20%</Text>
       <Text style={[s.body,{fontSize:body,lineHeight:Math.ceil(body*1.25)}]}>Use less stamina on every sprint for the rest of this run.</Text>
      </View>}
      <Text style={[s.body,{fontSize:body,lineHeight:Math.round(body*(compact?1.25:1.38))}]}>{page.body}</Text>
      {!page.reward&&!!(page.goal||page.line)&&<Text style={[s.tail,{fontSize:body,lineHeight:Math.round(body*1.23),marginTop:shallow?8:compact?13:20}]}>{page.goal||page.line}</Text>}
     </Animated.View>
    </ScrollView>
    {controls}
   </View>
  </View>
 </View>;
}
const s=StyleSheet.create({
 root:{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:'#060e10f7',zIndex:500,alignItems:'center',justifyContent:'center',pointerEvents:'auto'},
 frame:{width:'100%',height:'100%',maxHeight:890,backgroundColor:ink},
 picture:{overflow:'hidden',justifyContent:'center',backgroundColor:'#081516'},
 plate:{width:'100%',height:'100%'},
 fillet:{position:'absolute',left:10,right:10,bottom:10,top:10,borderColor:'#f6cf8d69',borderWidth:1},
 close:{position:'absolute',left:15,top:15,width:46,height:46,borderRadius:23,borderColor:'#e2bc7c99',borderWidth:1,backgroundColor:'#091616dc',alignItems:'center',justifyContent:'center'},
 page:{backgroundColor:ink,minHeight:0},
 kicker:{fontFamily:sans,fontWeight:'700',color:gold},
 heading:{fontFamily:serif,fontWeight:'700',color:cream},
 rule:{width:56,height:2,backgroundColor:'#d7894c'},
 body:{fontFamily:serif,color:'#fff5e4'},
 effect:{fontFamily:sans,fontWeight:'800',color:gold},
 tail:{fontFamily:sans,fontWeight:'600',color:'#ffe0a6'},
 controls:{flexDirection:'row',gap:10,alignItems:'center',minHeight:46},
 button:{borderRadius:4,backgroundColor:'#ffc775',minHeight:46,justifyContent:'center',alignItems:'center',paddingHorizontal:18},
 pressed:{opacity:.68},
 buttonText:{fontFamily:sans,fontSize:18,color:'#132120',fontWeight:'800'},
 count:{flexShrink:0,fontFamily:sans,fontWeight:'600',fontSize:16,color:'#d8cfbc'},
 back:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:4,borderWidth:1,borderColor:'#c4a77988'},
 backText:{color:gold,fontSize:32,lineHeight:35},
});
