// Shared look of the redesigned screens: deep navy panels with gold accents, line icons,
// chip tabs, stat tiles and section headers. Every redesigned screen builds from these parts.
import React,{useId} from 'react';
import {palette} from './premium-ui';
import {Pressable,StyleSheet,Text,View,type StyleProp,type ViewStyle} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';

export const T={
 bg:palette.bg,panel:palette.panel,panelHi:palette.raised,line:palette.border,lineSoft:'#173055',
 gold:palette.gold,goldSoft:palette.goldLight,goldDeep:'#b98a2a',text:palette.text,muted:palette.muted,dim:'#879cb7',
 green:palette.green,red:palette.red,blue:palette.blue,
};

export type IconName='home'|'shield'|'chart'|'building'|'coins'|'gem'|'bell'|'smile'|'people'|'calendar'|'stadium'|'trophy'|'bolt'|'swap'|'squad'|'tactic'|'cap'|'binoculars'|'edit'|'chevron'|'back'|'whistle'|'news'|'city'|'wallet'|'plus'|'star'|'heart'|'search'|'filter'|'scale'|'clock'|'ball'|'card'|'medical'|'media'|'gamepad'|'up';
const P:Record<IconName,string>={
 home:'M3 11.5 12 4l9 7.5M5.5 9.5V20h5v-5.5h3V20h5V9.5',
 shield:'M12 3 19.5 6v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z',
 chart:'M4 20h16M7 17v-5M12 17V7M17 17v-8',
 building:'M4 20V9l8-5 8 5v11M9 20v-5h6v5M8 11h.01M12 11h.01M16 11h.01',
 coins:'M4 8c0-1.4 2.7-2.5 6-2.5s6 1.1 6 2.5-2.7 2.5-6 2.5S4 9.4 4 8zm0 0v4c0 1.4 2.7 2.5 6 2.5M8 15.5v2c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4c0-1.4-2.7-2.5-6-2.5S8 12.1 8 13.5v2c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5',
 gem:'M6 4h12l3.5 5L12 20.5 2.5 9zM2.5 9h19M9 4 7.5 9 12 20.5 16.5 9 15 4',
 bell:'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
 smile:'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM8.5 14a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
 people:'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.8.7 3 2.5 3 5.2',
 calendar:'M4 6.5h16V20H4zM4 10.5h16M8 4v4M16 4v4M8 14h2M14 14h2M8 17h2',
 stadium:'M3 10c0-2 4-3.5 9-3.5s9 1.5 9 3.5-4 3.5-9 3.5S3 12 3 10zm0 0v6c0 2 4 3.5 9 3.5s9-1.5 9-3.5v-6M8 13v6M16 13v6',
 trophy:'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13v3.5M8.5 20h7M10 16.5h4V20h-4z',
 bolt:'M13 3 5 13.5h6L10 21l8-10.5h-6z',
 swap:'M4 8h14l-3.5-3.5M20 16H6l3.5 3.5',
 squad:'M12 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 11.5a2.4 2.4 0 1 0 0-4.8M18 11.5a2.4 2.4 0 1 0 0-4.8M6.5 20c0-3.2 2.4-5.5 5.5-5.5s5.5 2.3 5.5 5.5M2.5 18.5c0-2.3 1.4-4 3.6-4.3M21.5 18.5c0-2.3-1.4-4-3.6-4.3',
 tactic:'M5 5l4 4M9 5 5 9M17 15l3 3M20 15l-3 3M7 17a2 2 0 1 0 0 .01M7 15c0-5 4-8 10-8M14 4.5 17 7l-2.5 3',
 cap:'M2.5 9 12 4.5 21.5 9 12 13.5zM6.5 11v4.5c0 1.6 2.5 3 5.5 3s5.5-1.4 5.5-3V11M21.5 9v5',
 binoculars:'M6.5 19a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM17.5 19a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 15.5h4M4.5 12.5 6.5 5h3l.5 7M19.5 12.5 17.5 5h-3l-.5 7',
 edit:'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
 chevron:'M9.5 5.5 16 12l-6.5 6.5',
 back:'M14.5 5.5 8 12l6.5 6.5',
 whistle:'M3.5 11.5a5 5 0 1 0 10 0V9h7V6.5h-12a5 5 0 0 0-5 5zM8.5 11.5h.01',
 news:'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7.5 8.5h6M7.5 12h6M7.5 15.5h4',
 city:'M3 20h18M5 20V10h5v10M10 20V4h6v16M16 20v-7h4v7M12.5 7.5h1M12.5 11h1M12.5 14.5h1',
 wallet:'M4 7.5h15a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5h12M15.5 14h.01',
 plus:'M12 5v14M5 12h14',
 star:'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z',
 heart:'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10C19.5 15.4 12 20 12 20z',
 search:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
 filter:'M4 6h16M7 12h10M10 18h4',
 scale:'M12 4v16M5 20h14M4 8h16M7 8l-3 6.5a3.2 3.2 0 0 0 6 0zM17 8l-3 6.5a3.2 3.2 0 0 0 6 0z',
 clock:'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5V12l3 2',
 ball:'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 8l3.3 2.4-1.3 3.9h-4l-1.3-3.9zM12 3.5V8M15.3 10.4l4.6-1.3M14 14.3l2.6 4.2M10 14.3l-2.6 4.2M8.7 10.4 4.1 9.1',
 card:'M7 3.5h10a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z',
 medical:'M4 7h16v13H4zM9 7V4.5h6V7M12 10.5v6M9 13.5h6',
 media:'M3.5 5h17v11h-17zM9 20h6M12 16v4M10 8.5v4l3.5-2z',
 gamepad:'M7 8h10a4 4 0 0 1 4 4v3.5a2.5 2.5 0 0 1-4.5 1.5L15 15H9l-1.5 2A2.5 2.5 0 0 1 3 15.5V12a4 4 0 0 1 4-4zM7.5 11v3M6 12.5h3M15.5 12h.01M17.5 13.5h.01',
 up:'M6 13l6-6 6 6M6 19l6-6 6 6',
};
export function Icon({name,size=20,color=T.gold,width=1.8,fill}:{name:IconName;size?:number;color?:string;width?:number;fill?:string}){
 return <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={P[name]} fill={fill??"none"} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/></Svg>;
}

/** Navy panel with a faint top light; `gold` gives the highlighted gold rim. */
export function Panel({children,gold=false,style,pad=14}:{children:React.ReactNode;gold?:boolean;style?:StyleProp<ViewStyle>;pad?:number}){
 const gradient='panel'+useId().replace(/[^a-zA-Z0-9]/g,'');return <View style={[k.panel,gold&&k.panelGold,{padding:pad},style]}>
  <Svg pointerEvents="none" style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100"><Defs><LinearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#173462" stopOpacity={.55}/><Stop offset=".55" stopColor="#0d1d34" stopOpacity={0}/></LinearGradient></Defs><Rect width="100" height="100" fill={"url(#"+gradient+")"}/></Svg>
  {children}
 </View>;
}

export function SectionHead({icon,title,action,onAction,detail}:{icon?:IconName;title:string;action?:string;onAction?:()=>void;detail?:string}){
 return <View style={k.head}>
  {icon&&<Icon name={icon} size={19}/>}
  <Text style={k.headTitle} numberOfLines={1}>{title}</Text>
  {detail&&<Text style={k.headDetail}>{detail}</Text>}
  {action&&<Pressable accessibilityRole="button" onPress={onAction} hitSlop={10} style={k.headAction}><Text style={k.headActionText}>{action}</Text><Icon name="chevron" size={13} color={T.goldSoft} width={2.2}/></Pressable>}
 </View>;
}

/** Row of chip tabs; the active one is filled gold. */
export function ChipTabs<V extends string>({items,value,onChange,scroll=false}:{items:{value:V;label:string;icon?:IconName}[];value:V;onChange:(v:V)=>void;scroll?:boolean}){
 return <View style={[k.chips,scroll&&{flexWrap:'wrap'}]} accessibilityRole="tablist">{items.map(i=>{const on=i.value===value;return <Pressable key={i.value} accessibilityRole="tab" accessibilityState={{selected:on}} onPress={()=>onChange(i.value)} style={({pressed})=>[k.chip,on&&k.chipOn,pressed&&{opacity:.85}]}>
  {i.icon&&<Icon name={i.icon} size={14} color={on?'#2a1a02':T.muted} width={2}/>}<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[k.chipText,on&&k.chipTextOn]}>{i.label}</Text></Pressable>})}</View>;
}

export function StatTile({icon,label,value,color=T.text,bar,note,noteColor=T.green}:{icon:IconName;label:string;value:string;color?:string;bar?:number;note?:string;noteColor?:string}){
 return <View style={k.tile} accessible accessibilityLabel={label+' '+value}>
  <View style={{flexDirection:'row',alignItems:'center',gap:6}}><Icon name={icon} size={18} color={icon==='smile'?T.green:icon==='people'?T.blue:T.gold}/><Text style={k.tileLabel} numberOfLines={1}>{label}</Text></View>
  <Text style={[k.tileValue,{color}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7}>{value}</Text>
  {bar!==undefined&&<Bar value={bar}/>}
  {note&&<Text style={[k.tileNote,{color:noteColor}]} numberOfLines={1}>{note}</Text>}
 </View>;
}

export function Bar({value,color=T.green,height=6}:{value:number;color?:string;height?:number}){
 return <View style={[k.bar,{height}]}><View style={{width:`${Math.max(0,Math.min(100,value))}%`,height:'100%',borderRadius:height,backgroundColor:color}}/></View>;
}

/** Big square shortcut used in "Hızlı işlemler". */
export function QuickAction({icon,label,onPress}:{icon:IconName;label:string;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>[k.quick,pressed&&{transform:[{scale:.96}],borderColor:T.gold}]}>
  <Icon name={icon} size={26} color={T.goldSoft}/><Text style={k.quickText} numberOfLines={1} adjustsFontSizeToFit>{label}</Text></Pressable>;
}

/** Low-emphasis navigation button with an icon. */
export function LinkButton({icon,label,onPress}:{icon:IconName;label:string;onPress:()=>void}){
 return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[k.link,pressed&&{borderColor:T.gold}]}><Icon name={icon} size={17} color={T.goldSoft}/><Text style={k.linkText} numberOfLines={1}>{label}</Text><Icon name="chevron" size={14} color={T.muted} width={2.2}/></Pressable>;
}

export function GoldButton({title,icon,onPress,disabled=false}:{title:string;icon?:IconName;onPress:()=>void;disabled?:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>[k.goldBtn,disabled&&{opacity:.5},pressed&&{transform:[{scale:.98}]}]}>
  <View pointerEvents="none" style={k.goldShine}/>
  {icon&&<Icon name={icon} size={20} color="#2a1a02" width={2.2}/>}<Text style={k.goldBtnText}>{title}</Text></Pressable>;
}

/** Header balance pill: coin or gem, value and a plus that opens the shop. */
export function BalancePill({kind,value,onPress}:{kind:'cash'|'gold';value:string;onPress?:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={(kind==='cash'?'Nakit ':'Altın ')+value} onPress={onPress} style={k.pill}>
  {kind==='cash'?<Svg width={20} height={20} viewBox="0 0 24 24"><Circle cx={12} cy={12} r={10} fill="#e0a92e"/><Circle cx={12} cy={12} r={7.2} fill="#f6cd5a" stroke="#b07c17" strokeWidth={1}/><Path d="M10 8v8M10 12.5 15 10M10 15.5l5-2.5" stroke="#8a5d0b" strokeWidth={1.6} strokeLinecap="round"/></Svg>
   :<Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M6 4h12l3.5 5L12 20.5 2.5 9z" fill="#3fa8ff"/><Path d="M2.5 9h19L12 20.5zM9 4 7.5 9 12 20.5 16.5 9 15 4" fill="#7fd0ff" opacity={.7}/></Svg>}
  <Text style={k.pillText} numberOfLines={1} adjustsFontSizeToFit>{value}</Text><Icon name="plus" size={12} color={T.green} width={2.8}/></Pressable>;
}

/** 48,7M ₺ style compact money from kuruş. */
export function shortMoney(v:string|number|bigint){
 const n=Number(v)/100,a=Math.abs(n),f=(x:number,s:string)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1}).format(x)+s+' ₺';
 return a>=1e9?f(n/1e9,'Mr'):a>=1e6?f(n/1e6,'M'):a>=1e4?f(n/1e3,'B'):new Intl.NumberFormat('tr-TR',{maximumFractionDigits:0}).format(n)+' ₺';
}
export const shortCount=(v:number)=>v>=1e6?new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(v/1e6)+'M':v>=1e4?new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1}).format(v/1e3)+'B':new Intl.NumberFormat('tr-TR').format(v);

const k=StyleSheet.create({
 panel:{borderRadius:16,borderWidth:1,borderColor:T.line,backgroundColor:T.panel,overflow:'hidden',gap:12},
 panelGold:{borderColor:'#9c7a32',borderWidth:1.5,shadowColor:T.gold,shadowOpacity:.25,shadowRadius:10,elevation:4},
 head:{flexDirection:'row',alignItems:'center',gap:8},
 headTitle:{flex:1,color:T.text,fontSize:16,fontWeight:'800'},
 headDetail:{color:T.blue,fontSize:12,fontWeight:'700'},
 headAction:{flexDirection:'row',alignItems:'center',gap:2,minHeight:44},
 headActionText:{color:T.goldSoft,fontSize:12,fontWeight:'800'},
 chips:{flexDirection:'row',gap:6},
 chip:{flexGrow:1,flexShrink:1,minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:5,borderRadius:10,borderWidth:1,borderColor:T.line,backgroundColor:'#0b1830'},
 chipOn:{backgroundColor:T.gold,borderColor:'#ffe29a'},
 chipText:{flexShrink:1,color:T.muted,fontSize:12,fontWeight:'700'},
 chipTextOn:{color:'#2a1a02',fontWeight:'900'},
 tile:{flex:1,gap:6,padding:10,borderRadius:13,borderWidth:1,borderColor:T.line,backgroundColor:'#0a1730'},
 tileLabel:{color:T.muted,fontSize:11,fontWeight:'700'},
 tileValue:{fontSize:18,fontWeight:'900'},
 tileNote:{fontSize:11,fontWeight:'800'},
 bar:{borderRadius:6,backgroundColor:'#20314f',overflow:'hidden'},
 quick:{flex:1,aspectRatio:.95,alignItems:'center',justifyContent:'center',gap:7,borderRadius:13,borderWidth:1,borderColor:T.line,backgroundColor:'#0f2142'},
 quickText:{color:T.text,fontSize:11.5,fontWeight:'800'},
 link:{flex:1,flexDirection:'row',alignItems:'center',gap:7,minHeight:44,paddingHorizontal:12,borderRadius:12,borderWidth:1,borderColor:T.line,backgroundColor:'#0d1d34'},linkText:{flex:1,color:T.text,fontSize:13,fontWeight:'800'},goldBtn:{backgroundColor:'#e9b440',minHeight:52,borderRadius:14,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,overflow:'hidden',borderWidth:1,borderColor:'#ffe7a6'},
 goldShine:{position:'absolute',left:0,right:0,top:0,height:'50%',backgroundColor:'rgba(255,240,190,.35)'},goldBtnText:{color:'#2a1a02',fontSize:17,fontWeight:'900'},
 pill:{flexDirection:'row',alignItems:'center',gap:4,paddingLeft:5,paddingRight:7,height:32,borderRadius:16,borderWidth:1,borderColor:T.line,backgroundColor:'#0a1730',flexShrink:1},
 pillText:{color:T.text,fontWeight:'800',fontSize:13,flexShrink:1},
});
