import React from 'react';
import {Image,Platform,StyleSheet,Text,useWindowDimensions,View,type ImageSourcePropType} from 'react-native';
import type {WindCaption} from './wind-trail';
import type {MenuInsets} from './station-menu-layout';
import {boundBook} from './wind-plates';

const zero={top:0,left:0,bottom:0,right:0};
export function WindCaptionHUD({cue,portrait,safe=zero,narrowWaypoint=false}:{cue:WindCaption;portrait:ImageSourcePropType;safe?:MenuInsets;narrowWaypoint?:boolean}){
 const {width,height}=useWindowDimensions(),wide=width-safe.left-safe.right>570&&width>height;
 const thought=cue.kind==='thought',gear=cue.kind==='gear',size=width>=1000?21:18;
 return <View pointerEvents="none" testID="wind-caption" style={[s.wrap,wide?
  {bottom:safe.bottom+18,left:safe.left+96,right:safe.right+148}:
  {top:safe.top+(narrowWaypoint?165:115),left:safe.left+12,right:safe.right+12}]}>
  {gear?<View style={s.gear} accessibilityLiveRegion="polite">
   <Image source={boundBook.cloth} resizeMode="stretch" style={[s.background,{opacity:.47}]}/>
   <View style={s.badge}>
    <Image source={boundBook.harness} resizeMode="contain" style={{width:51,height:53}}/>
   </View>
   <View style={{flexShrink:1,gap:2}}>
    <Text style={s.earned}>Rescue harness fitted</Text>
    <Text style={[s.line,s.reward,{fontSize:size-1,lineHeight:size+2}]}>{cue.text}</Text>
   </View>
  </View>:<View style={s.plate}>
   <Image source={boundBook.speech} resizeMode="stretch" style={s.background}/>
   {thought&&<Image source={portrait} resizeMode="contain" style={{width:39,height:39}}/>}
   <Text accessibilityLiveRegion="polite" style={[s.line,{fontSize:size,lineHeight:size+4},thought?s.voice:cue.kind==='reward'?s.reward:null]}>{thought?'“'+cue.text+'”':cue.text}</Text>
  </View>}
 </View>;
}
const s=StyleSheet.create({
 wrap:{position:'absolute',alignItems:'center',zIndex:5},
 gear:{flexDirection:'row',gap:12,paddingHorizontal:13,paddingVertical:7,alignItems:'center',
  backgroundColor:'#1a201d',borderWidth:2,borderColor:'#cd9959',borderRadius:10,overflow:'hidden',maxWidth:'100%'},
 badge:{backgroundColor:'#594028',borderRadius:7,borderWidth:1,borderColor:'#deb572',width:58,height:58,alignItems:'center',justifyContent:'center'},
 earned:{color:'#fff1ce',fontSize:20,textAlign:'center',fontFamily:Platform.select({web:'Georgia, serif',ios:'Georgia',default:'serif'}),fontWeight:'700'},
 plate:{alignItems:'center',flexDirection:'row',gap:8,paddingHorizontal:19,paddingVertical:9,minHeight:47,maxWidth:'100%'},
 background:{position:'absolute',top:0,left:0,width:'100%',height:'100%'},
 line:{flexShrink:1,color:'#fff3d5',textAlign:'center',fontFamily:Platform.OS==='web'?'Barlow, sans-serif':undefined,fontWeight:'600'},
 voice:{fontFamily:Platform.select({web:'Georgia, serif',ios:'Georgia',default:'serif'}),fontWeight:'400'},
 reward:{fontWeight:'700',color:'#ffcf7e'},
});
