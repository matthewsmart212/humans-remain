import React,{useEffect,useRef} from 'react';
import {Animated,Image,Platform,StyleSheet,Text,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import type {WindCaption} from './wind-trail';
import type {MenuInsets} from './station-menu-layout';
const font=Platform.OS==='web'?'Barlow, sans-serif':undefined;
const web=Platform.OS==='web';
const zero={top:0,left:0,bottom:0,right:0};

export function WindCaptionHUD({cue,portrait,safe=zero,reduced}:{cue:WindCaption;portrait:ImageSourcePropType;safe?:MenuInsets;reduced?:boolean}){
 const {width,height}=useWindowDimensions();
 const opacity=useRef(new Animated.Value(1)).current;
 useEffect(()=>{
  if(reduced||web&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  opacity.setValue(.25);
  const a=Animated.timing(opacity,{toValue:1,duration:300,useNativeDriver:!web});
  a.start();return ()=>a.stop();
 },[cue.place,opacity,reduced]);
 const wide=width>height&&width-safe.left-safe.right>=570;
 const tiny=height<350||width<370;
 const large=width>=1100&&height>=620;
 const room=width-safe.left-safe.right-(wide?244:28);
 const show=cue.line&&!tiny;
 const top=!wide?safe.top+(height<500?60:108):undefined;
 const bottom=wide?safe.bottom+(large?54:12):undefined;
 const size=large?23:tiny?17:19;
 return <Animated.View pointerEvents="none" testID="wind-caption" style={[s.wrap,{opacity,top,bottom,left:safe.left+(wide?96:14),right:safe.right+(wide?148:14)}]}>
  <View accessibilityLiveRegion="polite" style={[s.panel,{maxWidth:Math.min(720,room),paddingVertical:tiny?6:10}]}>
   {show&&room>400&&<Image source={portrait} resizeMode="contain" style={s.portrait}/>}
   <View style={{flexShrink:1,gap:3}}>
    {cue.line?<Text style={[s.voice,{fontSize:size,lineHeight:Math.round(size*1.18)}]}>“{cue.line}”</Text>
     :<Text style={s.name}>{cue.place.toUpperCase()}</Text>}
    <Text style={[s.task,{fontSize:size,lineHeight:Math.round(size*1.16)}]}>{cue.task}</Text>
   </View>
  </View>
 </Animated.View>;
}
const s=StyleSheet.create({
 wrap:{position:'absolute',alignItems:'center',zIndex:5},
 panel:{flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:15,borderLeftWidth:3,borderLeftColor:'#e7a54f',borderRadius:5,backgroundColor:'#071a1cf2'},
 portrait:{width:54,height:54},
 name:{fontFamily:font,fontSize:14,color:'#d8c395',letterSpacing:1.4,fontWeight:'700'},
 voice:{fontFamily:Platform.select({web:'Georgia, serif',ios:'Georgia',default:'serif'}),color:'#fff7e7'},
 task:{fontFamily:font,fontWeight:'700',color:'#ffcf84'},
});
