import React,{useEffect,useRef,useState} from 'react';
import {Animated,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Defs,G,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {cash} from './treasury-view';
const brands={
 restaurant:['Restoran','#ffac76','#844344'],
 hotel:['Konaklama','#75e1df','#146276'],
 factory:['Üretim','#c2afff','#56458c'],
 media:['Yayıncılık','#ff9bb5','#902e60']
};
export type Asset={sector:keyof typeof brands;name:string;level:number;invested:number;nextPrice:number;revenue:number;costs:number;daily:number;nextDaily:number;sale:number};
export type Portfolio={cash:string;assets:Asset[]};
export type Order='buy'|'upgrade'|'sell';

function Property({item:a}:{item:Asset}){
 const [_,light,shade]=brands[a.sector],id='sky'+a.sector;
 const windows=(x:number,y:number,n:number,m:number)=>Array.from({length:m*n},(_,i)=>
  <Rect key={i} x={x+i%n*12} y={y+Math.floor(i/n)*12} width={7} height={7} rx={1} fill={(i*7)%5<2?'#ffe3a3':light} opacity={i%4===0?.4:.95}/>);
 return <Svg width="100%" height="100%" viewBox="0 0 170 124" preserveAspectRatio="xMidYMax slice">
  <Defs><LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0" stopColor="#101b33"/><Stop offset="1" stopColor={shade}/></LinearGradient></Defs>
  <Rect width="170" height="124" fill={'url(#'+id+')'}/>
  <Circle cx="125" cy="37" r="27" fill={light} opacity=".13"/><Circle cx="125" cy="37" r="19" fill={light} opacity=".78"/>
  {[36,17,43,21,9,23,42,16].map((y,i)=><Circle key={i} cx={13+i*19} cy={y} r="1" fill="#fff" opacity=".6"/>)}
  {[48,61,45,54,74,58,40,64,51,38].map((y,i)=><Rect key={i} x={i*18} y={y} width="17" height="80" fill="#111e38" opacity=".64"/>)}
  <Path d="M0 99L170 93V124H0Z" fill="#0c1829"/>
  <Path d="M13 105L105 90L160 100L65 115Z" fill={light} opacity=".22"/>
  {a.sector==='restaurant'&&<G>
   <Path d="M26 55L110 48L143 60V99L110 107L26 100Z" fill={shade}/>
   <Path d="M26 55L110 48V107L26 100Z" fill="#182237"/>
   <Path d="M34 69L102 67V98L34 94Z" fill="#ffcf7a"/>
   {[45,59,75,93].map(x=><Rect key={x} x={x} y="65" width="3" height="33" fill="#572e2c"/>)}
   <Path d="M26 52L110 46L144 57L113 62L18 66Z" fill="#ff734c"/>
   {[0,1,2,3,4,5].map(i=><Path key={i} d={'M'+(27+i*14)+' '+(52-i)+'l-7 14h8l7-14Z'} fill="#ffe2ac"/>)}
   <Path d="M118 70L136 67V89L118 94Z" fill="#ffb86a"/>
   <Rect x="52" y="29" width="36" height="20" rx="4" fill="#342231" stroke={light} strokeWidth="2"/>
   <Path d="M60 42h20M62 40a8 7 0 0 1 16 0Z" fill={light} stroke={light}/>
  </G>}
  {a.sector==='hotel'&&<G>
   <Path d="M38 30L97 17L128 31V98L97 106L38 99Z" fill="#112c45"/>
   <Path d="M97 17L128 31V98L97 106Z" fill={shade}/>
   <Path d="M38 30L97 17L128 31" stroke={light} strokeWidth="3" fill="none"/>
   {windows(46,34,4,5)}{windows(104,37,2,5)}
   <Path d="M27 84H105L142 88V101L104 109L27 102Z" fill="#193147"/>
   <Path d="M27 84H105L142 88" stroke={light} strokeWidth="3" fill="none"/>
   {windows(34,91,6,1)}
  </G>}
  {a.sector==='factory'&&<G>
   {[42,63].map(x=><G key={x}><Rect x={x} y="30" width="12" height="49" fill="#8778b3"/><Rect x={x} y="34" width="12" height="8" fill="#f2c7ac"/></G>)}
   <Path d="M19 69L51 51V69L83 51V69L115 51L150 65V98L115 106L19 98Z" fill="#20243f"/>
   <Path d="M115 51L150 65V98L115 106Z" fill={shade}/>
   <Path d="M19 69L51 51V69L83 51V69L115 51L150 65" fill="none" stroke={light} strokeWidth="3"/>
   {windows(25,76,7,1)}{windows(122,71,2,2)}
   <Rect x="69" y="87" width="30" height="15" fill="#8477b7"/>
  </G>}
  {a.sector==='media'&&<G>
   <Path d="M26 49L98 35L141 52V98L98 107L26 99Z" fill="#28213a"/>
   <Path d="M98 35L141 52V98L98 107Z" fill={shade}/>
   {windows(106,56,3,4)}
   <Rect x="33" y="54" width="58" height="36" rx="3" fill="#571d49" stroke={light} strokeWidth="2"/>
   <Path d="M55 61L74 72L55 83Z" fill={light}/>
   <Path d="M67 42L77 14L88 38M70 32H84" stroke={light} strokeWidth="2" fill="none"/>
   <Circle cx="77" cy="14" r="4" fill="#ffe2b1"/>
  </G>}
  {[15,151].map(x=><G key={x}><Rect x={x} y="81" width="2" height="24" fill="#90abc6"/><Circle cx={x} cy="81" r="9" fill={light} opacity=".14"/><Circle cx={x} cy="81" r="3" fill="#ffe7ac"/></G>)}
 </Svg>
}
export function InvestmentView({data,busy,order}:{data:Portfolio;busy:boolean;order:(a:Asset,o:Order)=>void}){
 const [sector,select]=useState<Asset['sector']>('restaurant');
 const a=data.assets.find(b=>b.sector===sector)!,colour=brands[sector][1];
 const owned=data.assets.filter(b=>b.level),net=owned.reduce((n,b)=>n+b.daily,0);
 const fade=useRef(new Animated.Value(0)).current;
 useEffect(()=>{fade.setValue(0);const anim=Animated.timing(fade,{toValue:1,duration:270,useNativeDriver:true});anim.start();return ()=>anim.stop()},[sector,a.level,fade]);
 const locked=BigInt(data.cash)<BigInt(a.nextPrice);
 const gain=a.nextDaily-a.daily;
 return <>
  <View style={s.summary}><Text style={s.tag}>DYNASTY   /   YATIRIMLAR</Text>
   <Text style={s.heading}>İşletme portföyü</Text>
   <Text style={s.small}>{owned.length} / 4 işletme    ·    Kasa {cash(data.cash)}</Text>
   <Text style={s.profit}>+{cash(net)} <Text style={s.small}>/ gün net</Text></Text>
  </View>
  <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:10}}>
   {data.assets.map(b=><Pressable accessibilityRole="button" accessibilityState={{selected:b.sector===sector}} key={b.sector} onPress={()=>select(b.sector)} style={[s.card,{borderColor:b.sector===sector?colour:'#243951'}]}>
    <View style={{aspectRatio:170/124,width:'100%'}}><Property item={b}/></View>
    <View style={{padding:10,gap:5}}>
     <Text style={s.name} numberOfLines={1} adjustsFontSizeToFit>{b.name}</Text>
     <Text style={[s.small,{color:brands[b.sector][1]}]}>{b.level?'Sv. '+b.level+' · +'+cash(b.daily)+'/gün':cash(b.nextPrice)}</Text>
    </View>
   </Pressable>)}
  </View>
  <Animated.View style={[s.summary,{opacity:fade,transform:[{translateY:fade.interpolate({inputRange:[0,1],outputRange:[6,0]})}]}]}>
   <Text style={[s.tag,{color:colour}]}>{brands[sector][0].toLocaleUpperCase('tr-TR')}   /   {a.level?'SEVİYE '+a.level:'SATIŞTA'}</Text>
   <Text style={s.heading}>{a.name}</Text>
   <View style={{flexDirection:'row',gap:5}}>{[1,2,3].map(n=><View key={n} style={{flex:1,height:4,borderRadius:2,backgroundColor:n<=a.level?colour:'#30445e'}}/>)}</View>
   {!!a.level&&<>
    <Text style={s.small}>Günlük ciro {cash(a.revenue*1440)}   ·   Gider {cash(a.costs*1440)}</Text>
    <Text style={s.name}>Günlük net {cash(a.daily)}</Text>
   </>}
   {a.level<3?<><Text style={s.name}>{a.level?'Büyütme sonrası':'Satın alma sonrası'} +{cash(a.nextDaily)} / gün</Text>
    <Text style={s.small}>Ek getiriyle yatırımın geri dönüşü yaklaşık {Math.ceil(a.nextPrice/gain)} gün.</Text>
    {locked&&<Text style={{color:'#ffb19a'}}>Eksik nakit {cash(a.nextPrice-Number(data.cash))}</Text>}
    <Pressable accessibilityRole="button" disabled={busy||locked} style={[s.buy,{backgroundColor:colour,opacity:busy||locked?.5:1}]} onPress={()=>order(a,a.level?'upgrade':'buy')}><Text style={{fontSize:15,color:'#101928',fontWeight:'900'}}>{a.level?'Büyüt':'Satın al'}  ·  {cash(a.nextPrice)}</Text></Pressable>
   </>:<Text style={s.small}>En yüksek seviyeye ulaştın.</Text>}
   {!!a.level&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>order(a,'sell')} style={{alignItems:'center',padding:12}}><Text style={{color:'#ffa89c',fontWeight:'800'}}>İşletmeyi sat  ·  {cash(a.sale)}</Text></Pressable>}
  </Animated.View>
 </>
}
const s=StyleSheet.create({
 summary:{padding:16,borderRadius:17,gap:10,backgroundColor:'#101f34',borderWidth:1,borderColor:'#293c55'},
 card:{width:'48.6%',backgroundColor:'#101f34',borderRadius:15,borderWidth:1.5,overflow:'hidden'},
 heading:{fontSize:21,fontWeight:'900',color:'#f4f7ff'},tag:{color:'#ebc97c',fontSize:11,fontWeight:'800',letterSpacing:1.5},
 name:{fontWeight:'800',color:'#f5f7fe',fontSize:15},small:{fontSize:12,lineHeight:17,color:'#acbfd6'},
 profit:{fontSize:22,color:'#63e3bc',fontWeight:'900'},buy:{padding:14,borderRadius:12,alignItems:'center'}
});
