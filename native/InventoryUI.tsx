import {PACK_CAPACITY,packComfort} from '../src/expedition-inventory';
import {stationPalette as palette} from '../src/station-palette';
import React,{useState} from 'react';
import {View,Text,Image,Pressable,ScrollView,StyleSheet} from 'react-native';
import {backpackDetail, type BagItem, type BagItemId} from '../src/backpack';
import {FIELD_KIT_NATIVE_ART as art} from './field-kit-art';
import {ItemArt} from './FieldItemArt';
export {ItemArt};
export function InventoryHeader({title,eyebrow,kind,onClose,compact=false,image,closeLabel}:{image?:number;closeLabel?:string;title:string;eyebrow:string;kind:'chest'|'backpack';onClose:()=>void;compact?:boolean}){
 return <View style={[s.header,compact&&{paddingBottom:6,gap:7}]}><Image source={image??art[kind]} resizeMode="contain" style={[s.emblem,compact&&{width:38,height:38}]}/><View style={{flex:1}}><Text style={[s.eyebrow,compact&&{fontSize:7,letterSpacing:.5}]}>{eyebrow}</Text><Text style={[s.title,compact&&{fontSize:26}]}>{title}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={closeLabel??`Close ${kind}`} onPress={onClose} style={s.close}><Image source={art.close} style={{width:18,height:18}}/></Pressable></View>;
}
export function InventoryCapacity({weight,label,capacity=PACK_CAPACITY}:{weight:number;label:string;capacity?:number}){
 const comfort=packComfort(capacity);
 return <View style={s.capacity}><Image source={art.backpack} style={{width:26,height:30}}/><View style={{flex:1}}><View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={s.small}>Carry weight</Text><Text style={s.weight}>{weight.toFixed(1)} <Text style={s.small}>/ {capacity} kg</Text></Text></View><View style={s.meter} accessibilityRole="progressbar" accessibilityLabel={`Backpack weight. Movement slows above ${comfort} kilograms.`} accessibilityValue={{min:0,max:capacity,now:weight}}><View style={{height:4,width:`${Math.min(100,weight/capacity*100)}%`,backgroundColor:weight>comfort?'#d6a369':'#b7c58c'}}/><View style={{position:'absolute',left:'75%',height:4,width:1,backgroundColor:palette.brass}}/></View></View><Text style={[s.loadLabel,weight>comfort&&{color:palette.danger}]}>{label}</Text></View>;
}
export function InventoryGrid({items,selected,equipped,onSelect,showCounts=false,columns=2}:{items:BagItem[];selected?:BagItemId;equipped?:string;onSelect:(id:BagItemId)=>void;showCounts?:boolean;columns?:2|3}){
 const rows=Array.from({length:Math.ceil(items.length/columns)},(_,i)=>items.slice(i*columns,i*columns+columns));
 return <View style={{gap:8}}>{rows.map((row,index)=><View key={index} style={s.row}>{Array.from({length:columns},(_,column)=>{const i=row[column];return i?<Pressable key={i.id} accessibilityRole="button" accessibilityLabel={`${i.name}, ${i.count}${i.worn?', worn':equipped===i.id?', equipped':''}`} accessibilityState={{selected:i.id===selected}} onPress={()=>onSelect(i.id)} style={[s.slot,i.id===selected&&s.slotOn]}><ItemArt id={i.id} size={40}/><Text style={s.slotName}>{i.name}</Text>{i.worn?<Text style={[s.equipped,{fontSize:9}]}>WORN</Text>:equipped===i.id&&<Text style={s.equipped}>IN HAND</Text>}{(showCounts||i.count>1)&&<Text style={s.count}>×{i.count}</Text>}</Pressable>:<View key={column} style={{flex:1}}/>})}</View>)}</View>;
}
export function InventoryDetail({item,wide,maxHeight=340,children,showInfo=true,compact=false}:{item:BagItem;wide:boolean;maxHeight?:number;children?:React.ReactNode;showInfo?:boolean;compact?:boolean}){
 const [more,setMore]=useState(false);
 const {benefits,benefitLabel,keyFact,otherFacts} = backpackDetail(item);
 const size=item.worn?(wide||maxHeight>=200?72:42):36;
 const facts = <View style={s.facts}>{otherFacts.map(([name,value])=><View key={name} style={s.fact}>
  <Text style={s.factLabel}>{name}</Text><Text style={[s.factValue,item.worn&&{fontSize:15}]}>{value}</Text>
 </View>)}</View>;
 return <View style={[s.detail, wide ? {flex:1} : {maxHeight,flexShrink:1}]}>
  <ScrollView style={{flexShrink:1}} contentContainerStyle={{padding:compact?8:12,paddingBottom:0}}>
   <View style={s.itemHeading}>
    <View style={[s.itemArt,{width:size,height:size}]}><ItemArt id={item.id} size={size}/></View>
    <View style={{flex:1}}><Text style={s.itemTitle}>{item.name}</Text>
     {keyFact&&<Text style={[s.small,item.worn&&{fontSize:14}]}>{keyFact.join(' · ')}</Text>}
    </View>
   </View>
   {!!benefitLabel&&<Text style={item.worn?{fontSize:15,fontWeight:'600',color:palette.brass,marginVertical:6}:s.eyebrow}>{benefitLabel}</Text>}
   {benefits.length>0&&<View style={s.benefits}>{benefits.map(b=><View key={b.label} style={s.benefit}>
    <Image source={art[b.icon]} style={s.benefitIcon}/><Text style={s.gain}>+{b.amount}</Text><Text style={s.small}>{b.label}</Text>
   </View>)}</View>}
   {!item.worn&&showInfo&&<Pressable accessibilityRole="button" accessibilityLabel="Item details" accessibilityState={{expanded:more}}
    onPress={()=>setMore(!more)} style={{minHeight:44,justifyContent:'center'}}>
    <Text style={s.hint}>{more?'Hide details':'Item details'}</Text>
   </Pressable>}
   {(item.worn||!showInfo||more)&&facts}
   {showInfo&&(item.worn||more)&&<><Text style={[s.description,item.worn&&{fontSize:14,lineHeight:19,marginVertical:6,color:palette.text}]}>{item.description}</Text><Text style={s.hint}>{item.hint}</Text></>}
  </ScrollView>
  <View style={{padding:compact?8:12,paddingTop:compact?6:0,flexShrink:0}}>{children}</View>
 </View>;
}
export function InventoryEmpty({kind,title,children}:{kind:'chest'|'backpack';title:string;children:React.ReactNode}){
 return <View style={s.empty}><Image source={art[kind]} style={{width:75,height:75}}/><Text style={s.itemTitle}>{title}</Text>{children}</View>;
}
export function InventoryAction({label,onPress,primary=false,disabled=false,icon}:{label:string;onPress:()=>void;primary?:boolean;disabled?:boolean;icon?:'chest'|'backpack'}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.action,primary&&s.actionPrimary,disabled&&s.disabled]}>{icon&&<Image source={art[icon]} style={{width:24,height:24}}/>}<Text style={[s.actionText,primary&&s.ink]}>{label}</Text></Pressable>;
}
const font='FieldKitBarlow';
export const s=StyleSheet.create({
 overlay:{...StyleSheet.absoluteFill,backgroundColor:'#06191dc2',alignItems:'center',justifyContent:'center'},bag:{width:'100%',maxWidth:760,borderWidth:2,borderColor:palette.line,borderRadius:20,backgroundColor:palette.panel,gap:10,padding:16,overflow:'hidden'},stitches:{position:'absolute',left:6,top:6,right:6,bottom:6,borderWidth:1,borderColor:palette.line,borderStyle:'dashed',borderRadius:13},header:{flexDirection:'row',alignItems:'center',gap:10,paddingBottom:10,borderBottomWidth:1,borderBottomColor:palette.line,flexShrink:0},emblem:{width:49,height:49,transform:[{rotate:'-5deg'}]},title:{fontFamily:font,fontSize:29,color:palette.text},eyebrow:{fontSize:8,letterSpacing:1,color:palette.muted},close:{width:44,height:44,borderWidth:1,borderColor:palette.line,borderRadius:22,backgroundColor:palette.inset,alignItems:'center',justifyContent:'center'},capacity:{flexDirection:'row',gap:9,alignItems:'center',flexShrink:0,paddingTop:10,borderTopWidth:1,borderTopColor:palette.line},weight:{fontSize:12,fontWeight:'600',color:palette.text},small:{fontSize:12,color:palette.muted},loadLabel:{fontSize:9,color:palette.muted,maxWidth:70,textAlign:'right'},meter:{height:4,borderRadius:2,marginTop:6,backgroundColor:palette.inset,overflow:'hidden'},layout:{gap:11,flex:1,minHeight:0},wide:{flexDirection:'row',alignItems:'stretch'},inventory:{flex:1,minHeight:74},packLabel:{flexDirection:'row',justifyContent:'space-between',paddingBottom:8},row:{flexDirection:'row',gap:8},slot:{flex:1,minWidth:0,height:76,padding:5,borderWidth:1,borderBottomWidth:3,borderColor:palette.line,borderBottomColor:palette.line,borderRadius:8,backgroundColor:palette.surface,alignItems:'center',justifyContent:'center',gap:5},slotOn:{borderColor:palette.brass,borderBottomColor:palette.brass,backgroundColor:palette.line},slotName:{fontSize:12,lineHeight:15,color:palette.text,textAlign:'center',fontWeight:'600'},equipped:{position:'absolute',top:5,left:5,fontSize:7,fontWeight:'700',color:palette.ink,backgroundColor:palette.brass,borderRadius:2,padding:3},count:{position:'absolute',right:5,top:4,fontSize:11,color:palette.brass,backgroundColor:palette.inset,padding:3,borderRadius:4},detail:{minHeight:0,borderWidth:1,borderColor:palette.line,borderRadius:10,backgroundColor:palette.surface},itemHeading:{flexDirection:'row',alignItems:'center',gap:6,marginBottom:4},itemArt:{width:36,height:36,alignItems:'center',justifyContent:'center',backgroundColor:palette.inset,borderRadius:31},itemTitle:{fontFamily:font,fontSize:22,color:palette.text},description:{fontSize:12,lineHeight:17,color:palette.muted},benefits:{flexDirection:'row',alignItems:'center',gap:12,flexWrap:'wrap',marginTop:8},benefit:{flexDirection:'row',alignItems:'center',gap:4},benefitIcon:{width:20,height:20},gain:{fontFamily:font,fontSize:19,color:palette.brass},facts:{flexDirection:'row',gap:6,marginVertical:4},fact:{flex:1,gap:2,padding:4,borderWidth:1,borderColor:palette.line,borderRadius:5,backgroundColor:palette.inset},factLabel:{fontSize:11,color:palette.muted},factValue:{fontSize:12,fontWeight:'600',color:palette.text},hint:{fontSize:12,lineHeight:17,color:palette.muted},actions:{flexDirection:'row',gap:7,flexWrap:'wrap'},action:{minHeight:46,flexGrow:1,paddingVertical:8,paddingHorizontal:12,borderWidth:1,borderColor:palette.line,borderRadius:7,backgroundColor:palette.surface,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},actionPrimary:{backgroundColor:palette.brass,borderColor:palette.brass,borderBottomWidth:3,borderBottomColor:palette.line},actionText:{fontSize:14,fontWeight:'700',color:palette.text},ink:{color:palette.ink},disabled:{opacity:.42},feedback:{fontSize:11,lineHeight:15,color:palette.brass},empty:{alignItems:'center',justifyContent:'center',gap:12,padding:20,flex:1},tabs:{flexDirection:'row',gap:6,padding:4,borderWidth:1,borderColor:palette.line,backgroundColor:palette.inset,borderRadius:10},tab:{flex:1,minHeight:42,borderWidth:1,borderColor:'transparent',borderRadius:7,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},tabOn:{borderColor:palette.brass,backgroundColor:palette.line},transfer:{borderTopWidth:1,borderTopColor:palette.line,paddingTop:10,gap:9},route:{flexDirection:'row',alignItems:'center',gap:6},quantity:{flexDirection:'row',alignItems:'center',gap:4},step:{height:44,width:44,borderWidth:1,borderColor:palette.line,borderRadius:6,alignItems:'center',justifyContent:'center',backgroundColor:palette.surface},
});
