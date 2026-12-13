import React,{useState,useRef,useEffect} from 'react';
import {Animated,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,Defs,G,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {cash} from './treasury-view';

type Design={type:'homes'|'office'|'mall';name:string;hours:number;price:number;rent:number};
type Asset={id:string;building:Design['type']|null;started:string|null;ready:string|null;rent:number;earned:string;sale:number};
type Plot={district:'park'|'centre'|'marina';name:string;size:number;price:number;asset:Asset|null;choices:Design[]};
export type Estates={cash:string;now:string;plots:Plot[]};
export type Deal={district:string;action:'buy'|'build'|'sell';building:Design['type']|null;price:number;assetId:string|null};
const mint='#6be4c4',gold='#ffcf83',white='#f3f7ff';
const themes={park:['#236457','#89ecac'],centre:['#3e4b91','#9fb9ff'],marina:['#814867','#ffae8b']};

function Tower({x,y,floors,colour,frame=false}:{x:number;y:number;floors:number;colour:string;frame?:boolean}){
 const h=floors*10;
 return <G transform={'translate('+x+' '+y+')'}>
  <Path d="M-30 0L12 -19L64 -4L0 15Z" fill="#061828" opacity=".45"/>
  <Path d={'M-30 0v-'+h+'l30 13v'+h+'Z'} fill={frame?'#26354a':'#436084'}/>
  <Path d={'M0 13v-'+h+'l30 -13v'+h+'Z'} fill="#18334f"/>
  {Array.from({length:floors},(_,i)=><G key={i} transform={'translate(0 '+(-10*i)+')'}>
   <Path d="M-30 -1L0 12L30 -1" stroke={frame?'#e9b975':'#a7bdd3'} strokeWidth="1.3" fill="none"/>
   {[-1,1].map(side=><G key={side} transform={'scale('+side+' 1)'}>
    {[3,12,21].map((a,k)=><Path key={k} d={'M'+a+' '+(9-a*.43)+'v-5l6 -2.6v5Z'} fill={frame?'#0c1e33':(k+i+side)%4===0?'#ffd995':colour} opacity={frame?1:side===1?.76:1}/>)}
   </G>)}
  </G>)}
  <G transform={'translate(0 '+(-h)+')'}>
   <Path d="M-30 0L0 -13L30 0L0 13Z" fill={frame?'#988567':'#c9dae4'}/>
   <Path d="M-23 0L0 -10L23 0L0 10Z" fill="#586e85"/>
   {!frame&&<Path d="M-12 0v-5l10 -4l11 5v5l-10 4Z" fill="#e6e8dc"/>}
  </G>
 </G>
}
function DistrictArt({plot:p,work,progress}:{plot:Plot;work:boolean;progress:number}){
 const [sky,accent]=themes[p.district],type=p.asset?.building;
 return <Svg width="100%" height="100%" viewBox="0 0 340 182">
  <Defs><LinearGradient id="estateSky" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0" stopColor="#121e3a"/><Stop offset=".8" stopColor={sky}/></LinearGradient></Defs>
  <Rect width="340" height="182" fill="url(#estateSky)"/>
  <Circle cx="267" cy="44" r="33" fill={accent} opacity=".12"/><Circle cx="267" cy="44" r="21" fill="#ffe0a4"/>
  {[23,46,35,55,17,32,16,40,23,28,11,38,53].map((y,i)=><Circle key={i} cx={17+i*25} cy={y} r=".9" fill="#fff" opacity=".73"/>)}
  {[63,42,77,59,86,69,49,61,85,94,62,69,78,58,49,70].map((y,i)=><G key={i}>
   <Rect x={i*22} y={y} width="21" height="70" fill="#132743" opacity=".79"/>
   {[0,1,2].map(n=><Rect key={n} x={i*22+n*5+3} y={y+6+n%2*5} width="2" height="3" fill="#ffde9d" opacity=".72"/>)}
  </G>)}
  <Path d="M0 99L340 85V182H0Z" fill={p.district==='marina'?'#195671':'#172d41'}/>
  {p.district==='marina'&&[0,1,2,3,4].map(i=><Path key={i} d={'M'+(275+i%2*16)+' '+(105+i*11)+'h33'} stroke="#71cbd1" strokeWidth="2" opacity=".57"/>)}
  <Path d="M-10 103L172 180L360 100M-5 143L181 65L360 139" fill="none" stroke="#34465a" strokeWidth="12"/>
  <Path d="M-10 103L172 180L360 100M-5 143L181 65L360 139" fill="none" stroke="#9cacc1" strokeWidth="1" strokeDasharray="7 6"/>
  <Path d="M61 120L170 75L279 120V126L170 171L61 126Z" fill="#0a1727"/>
  <Path d="M61 120L170 75L279 120L170 165Z" fill={work?'#84634e':'#327460'} stroke={accent} strokeWidth="1.4"/>
  {!type&&<G>
   <Path d="M79 120L170 82L261 120L170 158Z" stroke="#ecf9d7" strokeWidth="2" fill="none" strokeDasharray="5 4"/>
   <Path d="M170 119V72H207L197 82L207 92H170" fill={gold} stroke="#ffedbe" strokeWidth="2"/>
   <Circle cx="170" cy="118" r="5" fill="#fff"/>
  </G>}
  {work?<G>
   <Tower x={160} y={121} floors={2+Math.floor(progress*5)} colour={accent} frame/>
   <Path d="M224 119V26H234V119M224 30L234 45L224 60L234 75L224 90L234 105M120 37H263V44H120ZM151 37L229 16L254 37" stroke={gold} strokeWidth="2.4" fill="none"/>
   <Path d="M139 44V70" stroke="#f4e5c5" strokeWidth="1.5"/><Rect x="132" y="68" width="14" height="8" fill="#ffad52"/>
   <Rect x="244" y="44" width="15" height="12" fill="#b08b6d"/>
  </G>:type==='homes'?<G><Tower x={147} y={111} floors={5} colour="#9bdcc8"/><Tower x={199} y={123} floors={4} colour="#92d6ca"/></G>:
    type==='office'?<G><Tower x={170} y={117} floors={9} colour="#74ceff"/><Tower x={207} y={124} floors={4} colour="#74ceff"/></G>:
    type==='mall'?<G><Tower x={169} y={103} floors={3} colour="#ffb591"/><Tower x={133} y={121} floors={3} colour="#ffd691"/><Tower x={200} y={126} floors={3} colour="#ffa48c"/><Tower x={163} y={136} floors={2} colour="#fdd681"/></G>:null}
  {[27,56,84,109,232,266,308].map((x,i)=><G key={x} transform={'translate('+x+' '+[112,101,123,136,133,121,109][i]+')'}>
   <Path d="M0 0V-14" stroke="#dbc391" strokeWidth="2"/><Circle cy="-13" r="7" fill="#1b6359"/><Circle cx="-2" cy="-16" r="5" fill="#5dc599"/>
  </G>)}
 </Svg>
}
function remaining(ms:number){
 const n=Math.max(0,Math.ceil(ms/1000));
 return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');
}
export function EstateView({data,busy,order,refresh}:{data:Estates;busy:boolean;order:(d:Deal,body:string)=>void;refresh:()=>void}){
 const [index,select]=useState(0),[design,pick]=useState(0),[elapsed,tick]=useState(0);
 const fade=useRef(new Animated.Value(1)).current;
 const p=data.plots[index],a=p.asset,choice=p.choices[design],ready=Date.parse(a?.ready??''),started=Date.parse(a?.started??'');
 const now=Date.parse(data.now)+elapsed,work=ready>now;
 const progress=work?Math.min(1,Math.max(0,(now-started)/(ready-started))):1;
 useEffect(()=>{
  const base=Date.parse(data.now),origin=Date.now();
  tick(0);
  const next=Math.min(...data.plots.map(x=>{
   if(!x.asset?.ready)return Infinity;
   const t=Date.parse(x.asset.ready);
   return t>base?t:t+(1+Math.floor((base-t)/3600000))*3600000;
  }));
  if(!Number.isFinite(next))return;
  const timer=setInterval(()=>{const delta=Date.now()-origin;tick(delta);if(base+delta>=next){clearInterval(timer);refresh()}},1000);
  return ()=>clearInterval(timer);
 },[data,refresh]);
 useEffect(()=>{fade.setValue(.3);const anim=Animated.timing(fade,{toValue:1,duration:300,useNativeDriver:true});anim.start();return ()=>anim.stop()},[index,work,a?.building,fade]);
 const daily=data.plots.reduce((sum,x)=>sum+(x.asset?.ready&&Date.parse(x.asset.ready)<=now?x.asset.rent*24:0),0);
 const action=!a?'buy':!a.building?'build':'sell';
 const price=action==='buy'?p.price:action==='build'?choice.price:a!.sale;
 const locked=action!=='sell'&&BigInt(data.cash)<BigInt(price);
 const send=(sell=false)=>{
  const deal=sell?'sell':action;
  const amount=sell?a!.sale:price;
  order({district:p.district,action:deal,assetId:a?.id??null,building:deal==='build'?choice.type:null,price:amount},
   p.name+' · '+(deal==='buy'?cash(amount)+' arsa bedeli. Bina ayrıca yapılır.':deal==='build'?choice.name+' için '+cash(amount)+' ödenecek. İnşaat '+choice.hours+' saat sürer.':cash(amount)+' kasaya döner. Arsanın %85’i ve inşaat bedelinin %70’i geri alınır. Tamamlanmamış kira saati ödenmez.'));
 };
 return <>
  <View style={s.row}><View style={{flex:1}}><Text style={s.tag}>DYNASTY   /   EMLAK</Text><Text style={s.title}>Gayrimenkuller</Text></View>
   <View style={{alignItems:'flex-end'}}><Text style={s.note}>Günlük kira</Text><Text style={s.value}>{cash(daily)}</Text></View>
  </View>
  <View style={s.row}>{data.plots.map((x,i)=><Pressable key={x.district} accessibilityRole="tab" accessibilityState={{selected:i===index}} onPress={()=>{select(i);pick(0)}} style={[s.tab,index===i&&s.active]}>
   <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit>{x.name}</Text>
   <Text style={s.note}>{!x.asset?'Satılık':!x.asset.ready?'Arsa':Date.parse(x.asset.ready)>now?'İnşaat':'Kirada'}</Text>
  </Pressable>)}</View>
  <View style={s.card}>
   <Animated.View style={{aspectRatio:340/182,width:'100%',opacity:fade}}><DistrictArt plot={p} work={work} progress={progress}/></Animated.View>
   <View style={{padding:16,gap:12}}>
    <View style={s.row}><Text style={s.tag}>{p.name.toLocaleUpperCase('tr-TR')}  ·  {p.size} m²</Text><Text style={s.note}>Kasa {cash(data.cash)}</Text></View>
    {!a?<><Text style={s.title}>{cash(p.price)}</Text><Text style={s.note}>Arsayı aldıktan sonra üç projeden birini seçebilirsin. İnşaat maliyeti arsa fiyatına dahil değil.</Text>
    {p.choices.map(b=><View key={b.type} style={s.row}><Text style={s.label}>{b.name}</Text><Text style={s.note}>{cash(b.price)} · {b.hours} sa</Text></View>)}</>:
    !a.building?<><Text style={s.title}>Proje seç</Text>{p.choices.map((b,i)=><Pressable key={b.type} accessibilityRole="button" accessibilityState={{selected:i===design}} onPress={()=>pick(i)} style={[s.option,i===design&&s.active]}>
     <View style={s.row}><Text style={s.label}>{b.name}</Text><Text style={s.label}>{cash(b.price)}</Text></View>
     <Text style={s.note}>{b.hours} sa inşaat   ·   {cash(b.rent*24)} günlük kira</Text></Pressable>)}
     <Text style={s.note}>Geri dönüş süresi yaklaşık {Math.ceil((p.price+choice.price)/(choice.rent*24))} gün. Arsa bedeli dahildir.</Text></>:
    <><Text style={s.title}>{p.choices.find(b=>b.type===a.building)?.name}</Text>
     {work?<><View style={s.row}><Text style={s.label}>İnşaat %{Math.floor(progress*100)}</Text><Text style={s.value}>{remaining(ready-now)}</Text></View>
      <View style={s.bar}><View style={{width:(progress*100+'%') as `${number}%`,height:7,backgroundColor:gold}}/></View>
      <Text style={s.note}>İnşaat tamamlandığında bina otomatik kiraya verilir. O zamana kadar satılamaz.</Text></>:
      <><View style={s.row}><Text style={s.note}>Tahsil edilen kira</Text><Text style={s.value}>{cash(a.earned)}</Text></View>
       <View style={s.row}><Text style={s.note}>Sonraki kira ödemesi</Text><Text style={s.label}>{remaining(3600000-(now-ready)%3600000)}</Text></View></>}
     <View style={s.row}><Text style={s.note}>Saatlik kira</Text><Text style={s.label}>{cash(a.rent)}</Text></View>
     <View style={s.row}><Text style={s.note}>Günlük kira</Text><Text style={s.value}>{cash(a.rent*24)}</Text></View>
    </>}
    {locked&&<Text style={{color:'#ffaa95'}}>Eksik nakit {cash(price-Number(data.cash))}</Text>}
    {!work&&<Pressable accessibilityRole="button" disabled={busy||locked} onPress={()=>send()} style={[s.cta,{opacity:busy||locked?.5:1,backgroundColor:action==='sell'?'#482c3b':gold}]}>
     <Text style={{color:action==='sell'?'#ffb4a4':'#112033',fontWeight:'900'}}>{{buy:'Arsa al',build:'İnşaatı başlat',sell:'Mülkü sat'}[action]} · {cash(price)}</Text></Pressable>}
    {a&&!a.building&&<Pressable disabled={busy} style={{padding:10,alignItems:'center'}} onPress={()=>send(true)}><Text style={{color:'#ffb2a3'}}>Arsayı sat · {cash(a.sale)}</Text></Pressable>}
   </View>
  </View>
 </>
}
const s=StyleSheet.create({
 card:{borderRadius:18,borderColor:'#2c4760',borderWidth:1,overflow:'hidden',backgroundColor:'#101f34'},
 row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:5,flexWrap:'wrap'},
 tab:{flex:1,alignItems:'center',padding:10,borderRadius:12,borderColor:'#30435f',backgroundColor:'#112036',borderWidth:1,gap:5},
 option:{padding:12,borderWidth:1,borderRadius:12,borderColor:'#344b64',gap:6},
 active:{backgroundColor:'#163a43',borderColor:mint},title:{fontSize:20,color:white,fontWeight:'900'},
 tag:{fontSize:11,color:gold,fontWeight:'800',letterSpacing:1.2,lineHeight:20},label:{color:white,fontSize:14,fontWeight:'800'},
 value:{fontSize:16,color:mint,fontWeight:'900'},note:{fontSize:12,color:'#b6c6da',lineHeight:17},
 bar:{height:7,borderRadius:6,backgroundColor:'#334960',overflow:'hidden'},cta:{alignItems:'center',paddingVertical:15,borderRadius:12}
});
