import {useGameSettings} from './settings-context';
import React,{useEffect,useRef} from 'react';
import {Animated,AccessibilityInfo,useWindowDimensions,ImageBackground,Pressable,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
export const ART={
 office:require('../assets/premium/facility-hq.webp') as ImageSourcePropType,
 football:require('../assets/premium/stadium.webp') as ImageSourcePropType,
 basketball:require('../assets/premium/facility-basketball.webp') as ImageSourcePropType,
 esports:require('../assets/premium/facility-esports.webp') as ImageSourcePropType,
 boxing:require('../assets/premium/facility-boxing.webp') as ImageSourcePropType,
 ceo:require('../assets/dynasty/ceo.jpg') as ImageSourcePropType,
};
export const PORTFOLIO=[
 {key:'football',name:'Futbol',source:ART.football,description:'Stadyumlar, kulüpler ve uluslararası rekabet.'},
 {key:'basketball',name:'Basketbol',source:ART.basketball,description:'Spor salonları, takımlar ve şampiyonluk mücadelesi.'},
 {key:'esports',name:'E-spor',source:ART.esports,description:'Dijital arenalar, oyuncular ve turnuvalar.'},
 {key:'boxing',name:'Boks',source:ART.boxing,description:'Boks organizasyonları, antrenman kampları ve kemerler.'},
];
export function BrandMark(){return <View style={v.mark}><Text style={v.markText}>SD</Text><View style={v.markLine}/></View>}
export function ArtHero({source,kicker,title,subtitle}:{source:ImageSourcePropType;kicker:string;title:string;subtitle:string}){
 const {prefs}=useGameSettings();const {width,height}=useWindowDimensions(); const opacity=useRef(new Animated.Value(1)).current; const rise=useRef(new Animated.Value(0)).current;
 useEffect(()=>{let alive=true;void AccessibilityInfo.isReduceMotionEnabled().then(reduced=>{if(!alive||reduced||!prefs.animations)return;opacity.setValue(.65);rise.setValue(5);Animated.parallel([Animated.timing(opacity,{toValue:1,duration:220,useNativeDriver:true}),Animated.timing(rise,{toValue:0,duration:220,useNativeDriver:true})]).start()});return()=>{alive=false;opacity.stopAnimation();rise.stopAnimation()}},[title,opacity,rise,prefs.animations]);
 return <Animated.View style={{opacity,transform:[{translateY:rise}]}}><ImageBackground source={source} resizeMode="cover" style={[v.hero,{minHeight:height<480?142:width<360?180:218}]} imageStyle={{borderRadius:16}}><View style={v.shade}/><View style={v.heroContent}><Text style={v.kicker}>{kicker}</Text><Text style={[v.headline,{fontSize:width<360?23:height<480?25:31,lineHeight:width<360?28:height<480?29:35}]}>{title.replace('\\n','\n')}</Text><Text style={v.subtitle}>{subtitle}</Text></View></ImageBackground></Animated.View>;
}
export function SportTile({item,index,active,onPress}:{item:typeof PORTFOLIO[number];index:number;active:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={item.name+' '+(active?'Aktif':'Kulüp kur')} onPress={onPress} style={({pressed})=>[v.tile,pressed&&{opacity:.86,transform:[{scale:.98}]}]}>
 <ImageBackground source={item.source} style={v.tileImage} resizeMode="cover"><View style={v.tileShade}/><Text style={v.tileIndex}>0{index+1}</Text><View style={v.tileBottom}><Text style={v.tileTitle}>{item.name}</Text><View style={v.tileStatus}><View style={[v.dot,active&&{backgroundColor:'#63d5a4'}]}/><Text style={v.tileLabel}>{active?'AKTİF':'KULÜP KUR'}</Text><Text style={v.chevron}>›</Text></View></View></ImageBackground></Pressable>
}
type Ledger={id:string;balance_after:string;created_at:string};
export function FinanceTrend({ledger}:{ledger:Ledger[]}){
 const list=[...ledger].reverse().slice(-12);
 const values=list.map(x=>Number(x.balance_after)/100);
 const min=Math.min(...values),max=Math.max(...values),span=max-min||1;
 return <View style={v.trend}><Text style={v.kicker}>NAKİT / İŞLEM GEÇMİŞİ</Text>{list.length<2?<Text style={v.subtitle}>Grafik için yeni finans hareketleri bekleniyor.</Text>:<><View style={v.bars}>{values.map((n,i)=><View key={list[i].id} style={[v.bar,{height:Math.max(10,15+((n-min)/span)*67),backgroundColor:i===values.length-1?'#d9b36a':'#516d91'}]}/>)}</View><View style={v.axis}><Text style={v.axisText}>{new Date(list[0].created_at).toLocaleDateString('tr-TR')}</Text><Text style={v.axisText}>{new Date(list[list.length-1].created_at).toLocaleDateString('tr-TR')}</Text></View><Text style={v.axisText}>Son {list.length} gerçek işlem • göreli bakiye</Text></>}</View>
}
export function NavGlyph({index,active}:{index:number;active:boolean}){
 const color=active?'#d9b36a':'#8c9db2';
 // Native typographic symbols, no emoji or image-based hit targets.
 return <Text style={{fontSize:21,fontWeight:'700',color,lineHeight:24}}>{['⌂','▤','⇄','◇','◎'][index]}</Text>;
}
const v=StyleSheet.create({
 mark:{width:43,height:43,backgroundColor:'#101b2a',borderRadius:8,borderWidth:1,borderColor:'#a3844e',alignItems:'center',justifyContent:'center'},
 markText:{fontSize:21,fontWeight:'900',color:'#e1bf79',letterSpacing:-2},markLine:{width:23,height:2,backgroundColor:'#d9b36a',marginTop:2},
 hero:{minHeight:218,borderRadius:16,borderWidth:1,borderColor:'#655333',overflow:'hidden',justifyContent:'flex-end'},shade:{...StyleSheet.absoluteFillObject,backgroundColor:'rgba(4,9,18,0.56)'},heroContent:{padding:20,gap:9},kicker:{fontSize:10,fontWeight:'800',letterSpacing:1.4,color:'#e1bd77'},headline:{color:'#fff',fontSize:31,fontWeight:'900',lineHeight:35},subtitle:{color:'#c7d3e2',fontSize:13,lineHeight:19},
 tile:{width:'48%',flexGrow:1,borderRadius:13,borderWidth:1,borderColor:'#384252',overflow:'hidden'},tileImage:{height:176,justifyContent:'space-between'},tileShade:{...StyleSheet.absoluteFillObject,backgroundColor:'rgba(2,7,14,.25)'},tileIndex:{alignSelf:'flex-start',margin:10,color:'#f5d79c',fontSize:11,fontWeight:'900',backgroundColor:'#0b1018cf',paddingHorizontal:8,paddingVertical:4,borderRadius:4},tileBottom:{backgroundColor:'#080f1ce8',padding:11,gap:7,borderTopWidth:1,borderColor:'#d9b36a55'},tileTitle:{color:'#fff',fontSize:18,fontWeight:'800'},tileStatus:{flexDirection:'row',alignItems:'center',gap:5},dot:{width:6,height:6,borderRadius:3,backgroundColor:'#d9b36a'},tileLabel:{color:'#c7a770',fontSize:9,fontWeight:'800',letterSpacing:1},chevron:{marginLeft:'auto',fontSize:17,color:'#e1bd77'},
 trend:{backgroundColor:'#101a29',borderColor:'#28364a',borderWidth:1,borderRadius:12,padding:14,gap:10},bars:{height:85,flexDirection:'row',alignItems:'flex-end',gap:5,borderBottomWidth:1,borderColor:'#35455b'},bar:{flex:1,borderTopLeftRadius:3,borderTopRightRadius:3},axis:{flexDirection:'row',justifyContent:'space-between'},axisText:{color:'#9aaac0',fontSize:10}
});
