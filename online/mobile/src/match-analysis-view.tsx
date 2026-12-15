// "Analiz" tab of the match screen: verdict, key numbers, momentum, player ratings and heat maps.
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import {Icon,Panel,SectionHead,T} from './ui-kit';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
type Player={id:string;name:string;side:0|1;position:string;rating:number;goals:number;assists:number;saves:number;minutes:number;yellow:boolean;red:boolean;starter:boolean};
type Bucket={from:number;to:number;xg:[number,number];possession:[number,number];goals:[number,number]};
type Analysis={available:false;score:[number,number];partial:boolean}|{available:true;partial:boolean;names:[string,string];score:[number,number];weather:{label:string}|null;my_side:0|1;
 stats:{possession:[number,number];xg:[number,number];shots:[number,number];onTarget:[number,number];passAccuracy:[number,number];fouls:[number,number];corners:[number,number];yellows:[number,number];reds:[number,number];penalties:[number,number];penaltiesScored:[number,number]};
 momentum:Bucket[];players:Player[];motm:Player|null;verdict:{headline:string;result:'win'|'loss'|'draw';summary:string;reasons:string[];advice:string[]};
 heat:{cols:number;rows:number;team:[number[],number[]];players:Record<string,number[]>}};

const SIDE=[T.green,T.blue];
const f1=(n:number)=>n.toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});
const ratingColor=(r:number)=>r>=8?T.green:r>=7?T.gold:r>=6?T.text:T.red;

export function MatchAnalysisView({path,token,request,status}:{path:string;token:string;request:Request;status:string}){
 const [a,setA]=useState<Analysis|null>(null),[error,setError]=useState(''),[side,setSide]=useState<0|1|null>(null),[player,setPlayer]=useState<string|null>(null);
 const load=useCallback(async()=>{try{setA(await request<Analysis>(path+'/analysis',token));setError('')}catch(e){setError(e instanceof Error?e.message:'Analiz alınamadı')}},[path,token,request]);
 useEffect(()=>{void load();if(status!=='live')return;const t=setInterval(()=>void load(),30000);return()=>clearInterval(t)},[load,status]);
 if(error)return <Panel><Text style={s.muted}>{error}</Text></Panel>;
 if(!a)return <Panel><ActivityIndicator color={T.gold}/></Panel>;
 if(!a.available)return <Panel><SectionHead icon="chart" title="Maç analizi"/><Text style={s.muted}>Bu maç eski motorla oynandığı için ayrıntılı analiz yok. Yeni maçlarda xG, oyuncu puanları ve ısı haritası burada görünür.</Text></Panel>;
 const me=a.my_side,view=side??me,v=a.verdict,st=a.stats;
 const rows:[string,number,number,string?][]=[['xG',st.xg[0],st.xg[1],'xg'],['Topa sahip olma %',st.possession[0],st.possession[1]],['Şut',st.shots[0],st.shots[1]],['İsabetli şut',st.onTarget[0],st.onTarget[1]],['Pas isabeti %',st.passAccuracy[0],st.passAccuracy[1]],['Korner',st.corners[0],st.corners[1]],['Faul',st.fouls[0],st.fouls[1]],['Sarı / kırmızı',st.yellows[0]+st.reds[0]*10,st.yellows[1]+st.reds[1]*10,'cards']];
 const list=a.players.filter(p=>p.side===view),heat=player?a.heat.players[player]:a.heat.team[view],chosen=a.players.find(p=>p.id===player);
 const maxXg=Math.max(.3,...a.momentum.flatMap(b=>b.xg));
 return <>
  <Panel gold>
   <View style={s.rowBetween}><Text style={[s.badge,{backgroundColor:v.result==='win'?T.green:v.result==='loss'?T.red:T.dim}]}>{a.partial?'CANLI':v.result==='win'?'GALİBİYET':v.result==='loss'?'YENİLGİ':'BERABERLİK'}</Text>{a.weather&&<Text style={s.muted}>{a.weather.label}</Text>}</View>
   <Text style={s.headline}>{v.headline}</Text>
   <Text style={s.muted}>{v.summary}</Text>
   <View style={{gap:8,marginTop:6}}>{v.reasons.map((r,i)=><View key={i} style={s.reason}><Text style={s.bullet}>{i+1}</Text><Text style={s.body}>{r}</Text></View>)}</View>
   {!!v.advice.length&&<View style={s.advice}><Text style={s.adviceTitle}>Ne yapmalı?</Text>{v.advice.map((x,i)=><Text key={i} style={s.body}>• {x}</Text>)}</View>}
  </Panel>
  <Panel>
   <SectionHead icon="chart" title="Sayılarla maç"/>
   <View style={s.rowBetween}><Text style={[s.team,{color:SIDE[0]}]} numberOfLines={1}>{a.names[0]}</Text><Text style={[s.team,{color:SIDE[1],textAlign:'right'}]} numberOfLines={1}>{a.names[1]}</Text></View>
   {rows.map(([label,x,y,kind])=>{const tot=Math.max(.01,x+y),fmt=(n:number)=>kind==='xg'?f1(n):kind==='cards'?(Math.floor(n/10)?Math.floor(n/10)+' 🟥 ':'')+(n%10)+' 🟨':String(n);
    return <View key={label} style={{gap:3}}><View style={s.rowBetween}><Text style={s.val}>{fmt(x)}</Text><Text style={s.label}>{label}</Text><Text style={s.val}>{fmt(y)}</Text></View>
     <View style={s.bar}><View style={{flex:x/tot||.0001,backgroundColor:SIDE[0],borderRadius:3}}/><View style={{width:3}}/><View style={{flex:y/tot||.0001,backgroundColor:SIDE[1],borderRadius:3}}/></View></View>})}
   {st.penalties[0]+st.penalties[1]>0&&<Text style={s.muted}>Penaltı: {st.penaltiesScored[0]}/{st.penalties[0]} · {st.penaltiesScored[1]}/{st.penalties[1]}</Text>}
  </Panel>
  <Panel>
   <SectionHead icon="bolt" title="Maçın gidişatı" detail="10 dakikalık xG"/>
   <View style={s.momentum} accessibilityLabel="Her 10 dakikada üretilen pozisyon kalitesi">
    {a.momentum.map(b=><View key={b.from} style={s.col}>
     <View style={s.half}>{b.goals[0]>0&&<Text style={s.goal}>{'⚽'.repeat(b.goals[0])}</Text>}<View style={{height:Math.round(40*b.xg[0]/maxXg),backgroundColor:SIDE[0],borderRadius:2,alignSelf:'stretch'}}/></View>
     <View style={s.axis}/>
     <View style={[s.half,{justifyContent:'flex-start'}]}><View style={{height:Math.round(40*b.xg[1]/maxXg),backgroundColor:SIDE[1],borderRadius:2,alignSelf:'stretch'}}/>{b.goals[1]>0&&<Text style={s.goal}>{'⚽'.repeat(b.goals[1])}</Text>}</View>
     <Text style={s.tick}>{b.to}'</Text>
    </View>)}
   </View>
  </Panel>
  <Panel>
   <SectionHead icon="star" title="Oyuncu puanları"/>
   <View style={s.toggle}>{([me,(1-me) as 0|1]).map(x=><Pressable key={x} accessibilityRole="button" accessibilityState={{selected:view===x}} onPress={()=>{setSide(x);setPlayer(null)}} style={[s.chip,view===x&&s.chipOn]}><Text style={[s.chipText,view===x&&{color:T.gold}]} numberOfLines={1}>{x===me?'Takımım':a.names[x]}</Text></Pressable>)}</View>
   {list.map(p=><Pressable key={p.id} accessibilityRole="button" accessibilityState={{selected:player===p.id}} accessibilityLabel={p.name+' puan '+p.rating+', ısı haritasını göster'} onPress={()=>setPlayer(x=>x===p.id?null:p.id)} style={[s.player,player===p.id&&s.playerOn]}>
    <Text style={[s.rating,{color:ratingColor(p.rating)}]}>{f1(p.rating)}</Text>
    <View style={{flex:1}}><Text style={s.name} numberOfLines={1}>{p.name}{a.motm?.id===p.id?'  ★ Maçın oyuncusu':''}</Text>
     <Text style={s.muted}>{p.position} · {p.minutes}'{p.goals?' · '+p.goals+' gol':''}{p.assists?' · '+p.assists+' asist':''}{p.saves?' · '+p.saves+' kurtarış':''}{p.red?' · 🟥':p.yellow?' · 🟨':''}{p.starter?'':' · yedekten'}</Text></View>
   </Pressable>)}
  </Panel>
  <Panel>
   <SectionHead icon="stadium" title="Isı haritası" detail={chosen?chosen.name:'Takım · '+(view===me?'Takımım':a.names[view])}/>
   <View style={s.pitch}>
    <View style={s.centre}/><View style={[s.box,{left:0}]}/><View style={[s.box,{right:0}]}/>
    {heat&&<View style={StyleSheet.absoluteFill}>{Array.from({length:a.heat.rows},(_,r)=><View key={r} style={{flex:1,flexDirection:'row'}}>{Array.from({length:a.heat.cols},(_,c)=>{const v2=heat[r*a.heat.cols+c]??0;return <View key={c} style={{flex:1,backgroundColor:v2>.04?'rgba(255,'+Math.round(200-150*v2)+',60,'+(.15+.6*v2).toFixed(2)+')':'transparent'}}/>})}</View>)}</View>}
   </View>
   <Text style={s.muted}>Hücum yönü sağa. Oyuncu puanlarından birine dokununca o oyuncunun haritası görünür.</Text>
  </Panel>
 </>;
}

const s=StyleSheet.create({
 rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 badge:{color:'#06111f',fontSize:11,fontWeight:'900',letterSpacing:.8,paddingHorizontal:8,paddingVertical:3,borderRadius:6,overflow:'hidden'},
 headline:{color:T.text,fontSize:20,fontWeight:'900',marginTop:6},
 muted:{color:T.muted,fontSize:12.5,lineHeight:18},
 body:{color:T.text,fontSize:13.5,lineHeight:19,flex:1},
 reason:{flexDirection:'row',gap:10,alignItems:'flex-start'},
 bullet:{color:T.gold,fontWeight:'900',fontSize:13,width:16,textAlign:'center'},
 advice:{marginTop:10,padding:10,borderRadius:10,backgroundColor:'rgba(242,193,78,.08)',borderWidth:1,borderColor:'rgba(242,193,78,.35)',gap:4},
 adviceTitle:{color:T.gold,fontWeight:'900',fontSize:13},
 team:{fontSize:13,fontWeight:'800',flex:1},
 val:{color:T.text,fontSize:13.5,fontWeight:'800',minWidth:52},
 label:{color:T.muted,fontSize:12,flex:1,textAlign:'center'},
 bar:{flexDirection:'row',height:6},
 momentum:{flexDirection:'row',gap:4,height:120,marginTop:4},
 col:{flex:1,alignItems:'stretch'},
 half:{flex:1,justifyContent:'flex-end',alignItems:'center'},
 axis:{height:1,backgroundColor:T.line},
 goal:{fontSize:9},
 tick:{color:T.dim,fontSize:9.5,textAlign:'center',marginTop:2},
 toggle:{flexDirection:'row',gap:8},
 chip:{flex:1,borderWidth:1,borderColor:T.line,borderRadius:10,paddingVertical:8,paddingHorizontal:10,alignItems:'center'},
 chipOn:{borderColor:T.gold,backgroundColor:'rgba(242,193,78,.08)'},
 chipText:{color:T.muted,fontSize:12.5,fontWeight:'800'},
 player:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:8,paddingHorizontal:6,borderRadius:10},
 playerOn:{backgroundColor:'rgba(242,193,78,.08)'},
 rating:{fontSize:17,fontWeight:'900',width:40,textAlign:'center'},
 name:{color:T.text,fontSize:14,fontWeight:'800'},
 pitch:{height:170,borderRadius:10,backgroundColor:'#1b5a34',borderWidth:1.5,borderColor:'rgba(255,255,255,.35)',overflow:'hidden',marginVertical:6},
 centre:{position:'absolute',left:'50%',top:0,bottom:0,width:1.5,backgroundColor:'rgba(255,255,255,.35)'},
 box:{position:'absolute',top:'25%',bottom:'25%',width:'13%',borderWidth:1.5,borderColor:'rgba(255,255,255,.35)'},
});
