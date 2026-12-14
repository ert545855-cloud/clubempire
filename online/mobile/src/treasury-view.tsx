import React,{useEffect,useRef,useState} from 'react';
import {Animated,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Line,Path,Rect,Stop} from 'react-native-svg';

const mint='#50e6bd',red='#ff897c',gold='#f3cf83',ink='#eaf4ff';
export const cash=(n:number|string)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2}).format(Number(n)/100)+' ₺';
type Bucket={label:string;incoming:string;outgoing:string};
type Data={cash:string;debt:string;flow:{hours:Bucket[];days:Bucket[]};dailyNet:string;score:number;maxPrincipal:string};

function Skyline(){
 return <Svg width="100%" height="100%" viewBox="0 0 360 158" preserveAspectRatio="xMaxYMax slice">
  <Defs>
   <LinearGradient id="night" x1="0%" y1="0%" x2="100%" y2="80%"><Stop offset="0" stopColor="#101c35"/><Stop offset="1" stopColor="#246775"/></LinearGradient>
   <LinearGradient id="veil"><Stop offset="0" stopColor="#0d1c33"/><Stop offset=".48" stopColor="#0d1c33" stopOpacity=".88"/><Stop offset="1" stopColor="#0d1c33" stopOpacity="0"/></LinearGradient>
  </Defs>
  <Rect width="360" height="158" fill="url(#night)"/>
  <Circle cx="298" cy="69" r="54" fill="#87efde" opacity=".1"/>
  <Circle cx="298" cy="69" r="42" fill="#8ce9d5" opacity=".12"/>
  {[40,80,51,100,66,46,89,57,75,107,60,81].map((h,i)=><Rect key={i} x={149+i*19} y={158-h} width="18" height={h} fill="#132e47" opacity=".75"/>)}
  <Path d="M226 71L289 35L352 71Z M232 77H346V84H232Z M229 133H349V140H229Z M222 144H356V150H222Z" fill="#e4c785"/>
  <Path d="M244 66L289 42L334 66Z" fill="#17314a"/>
  <Circle cx="289" cy="56" r="6" fill={gold}/>
  {[239,262,285,308,331].map(x=><Path key={x} d={'M'+x+' 87h12l-2 4v35l2 4h-12l2-4V91Z'} fill="#f4dfac"/>)}
  <Rect width="360" height="158" fill="url(#veil)"/>
 </Svg>
}
export function Treasury({data:d}:{data:Data}){
 const [period,setPeriod]=useState(7),[cursor,setCursor]=useState<number|null>(null);
 const rows=period===1?d.flow.hours:d.flow.days.slice(-period);
 const selected=cursor===null?rows:rows.slice(cursor,cursor+1);
 const incoming=selected.reduce((s,r)=>s+Number(r.incoming),0),outgoing=selected.reduce((s,r)=>s+Number(r.outgoing),0);
 const peak=Math.max(1,...rows.flatMap(r=>[+r.incoming,+r.outgoing]));
 const progress=useRef(new Animated.Value(0)).current;
 useEffect(()=>{progress.setValue(0);const a=Animated.timing(progress,{toValue:1,duration:450,useNativeDriver:true});a.start();return ()=>a.stop()},[period,progress]);
 const dash=213.63;
 return <>
  <View style={[st.panel,{height:158,justifyContent:'center',overflow:'hidden'}]}>
   <View style={StyleSheet.absoluteFill}><Skyline/></View>
   <Text style={st.kicker}>DYNASTY   /   HAZİNE</Text>
   <Text style={st.sub}>Kullanılabilir nakit</Text>
   <Text numberOfLines={1} adjustsFontSizeToFit style={[st.sum,{maxWidth:'72%'}]}>{cash(d.cash)}</Text>
   <Text style={st.sub}>Toplam borç   <Text style={{color:gold}}>{cash(d.debt)}</Text></Text>
  </View>
  <View style={st.panel}>
   <View style={st.row}><Text style={st.title}>Nakit akışı</Text>
    <View style={{flexDirection:'row',gap:4}}>{[1,7,30].map(n=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:n===period}} onPress={()=>{setPeriod(n);setCursor(null)}} style={[st.pill,n===period&&{backgroundColor:'#255952'}]}><Text style={{fontSize:12,fontWeight:'800',color:n===period?mint:ink}}>{n===1?'24 sa':n+' g'}</Text></Pressable>)}</View>
   </View>
   <View style={st.row}><Text style={[st.sum,{fontSize:21,flex:1,color:incoming>=outgoing?mint:red}]} numberOfLines={1} adjustsFontSizeToFit>{incoming>outgoing?'+':''}{cash(incoming-outgoing)}</Text>
   <Pressable onPress={()=>setCursor(null)}><Text style={st.sub}>{cursor===null?'Dönem neti':rows[cursor]?.label+'  ×'}</Text></Pressable></View>
   <Animated.View style={{opacity:progress,height:116,flexDirection:'row',transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[9,0]})}]}}>
    {[0,28,56,84,112].map(t=><View key={t} style={{position:'absolute',left:0,right:0,top:t,height:1,backgroundColor:'#253a51'}}/>)}
    {rows.map((r,i)=><Pressable key={r.label} accessibilityRole="button" accessibilityLabel={r.label+' giriş '+cash(r.incoming)+' çıkış '+cash(r.outgoing)} onPress={()=>setCursor(cursor===i?null:i)} style={{flex:1,flexDirection:'row',justifyContent:'center',alignItems:'flex-end',paddingBottom:4,gap:1,opacity:cursor===null||cursor===i?1:.32}}>
     {[+r.incoming,+r.outgoing].map((v,j)=><View key={j} style={{width:'34%',maxWidth:13,borderTopLeftRadius:3,borderTopRightRadius:3,height:v?Math.max(2,108*v/peak):0,backgroundColor:j?red:mint}}/>)}
    </Pressable>)}
   </Animated.View>
   <View style={st.row}>{[0,Math.floor(rows.length/2),rows.length-1].map(i=><Text style={st.sub} key={i}>{rows[i]?.label.slice(-5)}</Text>)}</View>
   <View style={st.row}>{[incoming,outgoing].map((v,i)=><View style={{flex:1,gap:4}} key={i}><Text style={{fontSize:12,color:i?red:mint}}>{i?'↓  Çıkış':'↑  Giriş'}</Text><Text style={st.title} adjustsFontSizeToFit numberOfLines={1}>{cash(v)}</Text></View>)}</View>
   <Text style={st.sub}>{peak===1&&!incoming&&!outgoing?'Bu dönemde kayıt yok.':'Ayrıntı için sütuna dokun. Kayıt saati İstanbul.'}</Text>
  </View>
  <View style={[st.panel,st.row]}>
   <View style={{width:98,height:98,alignItems:'center',justifyContent:'center'}}>
    <View style={StyleSheet.absoluteFill}><Svg width="98" height="98" viewBox="0 0 98 98">
     <Circle cx="49" cy="49" r="34" stroke="#273d56" strokeWidth="7" fill="none"/>
     <Circle cx="49" cy="49" r="34" stroke={d.score>=750?mint:d.score>=600?gold:red} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={[dash*d.score/950,dash]} transform="rotate(-90 49 49)"/>
    </Svg></View>
    <Text style={st.title}>{d.score}</Text><Text style={{color:'#9fb4cc',fontSize:10}}>/ 950</Text>
   </View>
   <View style={{flex:1,gap:5}}><Text style={st.kicker}>KREDİ LİMİTİ</Text><Text style={st.title}>{cash(d.maxPrincipal)}</Text><Text style={st.sub}>Günlük faaliyet tahmini</Text><Text style={{color:Number(d.dailyNet)>=0?mint:red}}>{cash(d.dailyNet)}</Text></View>
  </View>
 </>
}
export function QuoteChart({history}:{history:number[]}){
 const min=Math.min(...history),range=Math.max(...history)-min;
 const end=history.length-1,delta=history[end]-history[0],color=delta>=0?mint:red;
 const y=(v:number)=>range?84-76*(v-min)/range:46;
 const path=history.map((v,i)=>(i?'L':'M')+(4+292*i/end)+' '+y(v)).join(' ');
 return <View style={{gap:8}}>
  <View style={st.row}><Text style={st.sub}>14 günlük değişim</Text><Text style={{color,fontWeight:'800'}}>{delta>=0?'+':''}{(100*delta/history[0]).toFixed(2).replace('.',',')}%</Text></View>
  <Svg width="100%" height="100" viewBox="0 0 300 94" preserveAspectRatio="none">
   <Defs><LinearGradient id="price" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0" stopColor={color} stopOpacity=".32"/><Stop offset="1" stopColor={color} stopOpacity="0"/></LinearGradient></Defs>
   {[10,46,82].map(t=><Line key={t} x1="0" x2="300" y1={t} y2={t} stroke="#314259" strokeDasharray="4 5"/>)}
   <Path d={path+'L296 94H4Z'} fill="url(#price)"/><Path d={path} stroke={color} strokeWidth="2.5" fill="none"/><Circle cx="296" cy={y(history[end])} r="4" fill={color}/>
  </Svg>
  <View style={st.row}><Text style={st.sub}>En düşük {cash(min)}</Text><Text style={st.sub}>En yüksek {cash(min+range)}</Text></View>
 </View>
}
const st=StyleSheet.create({
 panel:{padding:16,gap:10,borderRadius:18,borderWidth:1,borderColor:'#273e57',backgroundColor:'#0d1d34'},
 kicker:{color:gold,fontWeight:'900',fontSize:11,letterSpacing:1.5},sub:{fontSize:12,color:'#acbdd2'},
 sum:{fontWeight:'900',fontSize:27,color:ink},title:{color:ink,fontSize:16,fontWeight:'800'},
 row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 pill:{backgroundColor:'#20364f',paddingVertical:9,paddingHorizontal:9,borderRadius:9}
});
