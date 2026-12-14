// Trophy room: league honours, cup wins, board goals, records and the badge wall of a president.
import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View,ImageBackground} from 'react-native';
import Svg,{Defs,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import {CrestView,defaultCrest,type Crest} from './club-identity';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Museum={company:string;league:{rank:number;sport:string;ends_at:string;club:string;crest:Crest|null;division:number;peers:number}[];cups:{sport:string;week_start:string;club:string;crest:Crest|null}[];
 board:{met:number;total:number};records:{key:string;label:string;value:number;money?:boolean}[];badges:{count:number;total:number;top:{code:string;title:string;icon:string;tier:string}[]}};
const GOLD='#f0d38c';
const METAL:Record<number,[string,string,string]>={1:['#fff1b8','#e0b24a','#8a6418'],2:['#f4f6f8','#b9c3cd','#6c7785'],3:['#f6d2b4','#c98552','#7a4520']};
const SPORT:Record<string,string>={football:'Futbol',basketball:'Basketbol',esports:'E-spor',boxing:'Boks'};
const month=(d:string)=>new Date(d).toLocaleDateString('tr-TR',{month:'short',year:'numeric'});
const money=(v:number)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:0}).format(v/100)+' ₺';

export function Trophy({rank=1,size=54,cup=false}:{rank?:number;size?:number;cup?:boolean}){
 const [hi,mid,lo]=METAL[rank]??METAL[1],id='t'+rank+(cup?'c':'');
 return <Svg width={size} height={size*1.1} viewBox="0 0 100 110" accessibilityLabel={cup?'Kupa':rank+'. sıra kupası'}>
  <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={hi}/><Stop offset=".55" stopColor={mid}/><Stop offset="1" stopColor={lo}/></LinearGradient></Defs>
  {cup?<Path d="M28 10 H72 V40 C72 58 62 68 50 70 C38 68 28 58 28 40 Z M28 18 C14 18 12 38 28 44 M72 18 C86 18 88 38 72 44" fill={`url(#${id})`} stroke={lo} strokeWidth={3}/>
   :<Path d="M30 8 H70 C70 40 64 60 50 66 C36 60 30 40 30 8 Z M30 14 C18 14 16 34 31 40 M70 14 C82 14 84 34 69 40" fill={`url(#${id})`} stroke={lo} strokeWidth={3}/>}
  <Rect x={44} y={68} width={12} height={16} fill={mid}/><Rect x={30} y={84} width={40} height={10} rx={2} fill={lo}/><Rect x={26} y={94} width={48} height={10} rx={2} fill="#3b2a12"/>
 </Svg>;
}

export function TrophyMuseum({userId,token,request,onClose}:{userId:string;token:string;request:Request;onClose:()=>void}){
 const [d,setD]=useState<Museum|null>(null),[error,setError]=useState('');
 useEffect(()=>{request<Museum>('/community/profiles/'+userId+'/museum',token).then(setD).catch(e=>setError(e instanceof Error?e.message:'Yüklenemedi'))},[request,token,userId]);
 const titles=d?.league.filter(x=>x.rank===1).length??0;
 return <Modal visible animationType="slide" onRequestClose={onClose}><View style={s.screen}>
  <View style={s.top}><Pressable accessibilityRole="button" onPress={onClose} style={s.close}><Text style={s.gold}>‹ Kapat</Text></Pressable><Text style={s.label}>KUPA MÜZESİ</Text><View style={{width:70}}/></View>
  {!d?<View style={{padding:30,alignItems:'center'}}>{error?<Text style={s.err}>{error}</Text>:<ActivityIndicator color={GOLD}/>}</View>:
  <ScrollView contentContainerStyle={{padding:14,gap:14}}>
   <ImageBackground source={require('../assets/premium/museum.webp')} resizeMode="cover" imageStyle={{borderRadius:14}} style={[s.hero,{minHeight:176,overflow:'hidden'}]}><View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#08090ab0'}]}/><Trophy rank={1} size={70}/><View style={{flex:1}}><Text style={s.title}>{d.company}</Text><Text style={s.small}>{titles} şampiyonluk · {d.league.length} derece · {d.cups.length} kupa · {d.badges.count}/{d.badges.total} rozet</Text></View></ImageBackground>
   <View style={s.shelf}><Text style={s.label}>LİG DERECELERİ</Text>
    {d.league.length?<View style={s.grid}>{d.league.map((x,i)=><View key={i} style={s.item}><Trophy rank={x.rank} size={50}/><Text style={s.itemTitle}>{x.rank}. sıra</Text><View style={s.clubLine}><CrestView crest={x.crest??defaultCrest(x.club)} size={16}/><Text numberOfLines={1} style={s.itemSub}>{x.club}</Text></View><Text style={s.itemSub}>{SPORT[x.sport]??x.sport} · {x.division}. Lig · {month(x.ends_at)}</Text></View>)}</View>
     :<Text style={s.small}>Henüz lig derecesi yok. Bir sezonu ilk üçte bitiren kulüpler burada kupasını sergiler.</Text>}
    <View style={s.plank}/></View>
   <View style={s.shelf}><Text style={s.label}>KUPA ZAFERLERİ</Text>
    {d.cups.length?<View style={s.grid}>{d.cups.map((x,i)=><View key={i} style={s.item}><Trophy cup size={50}/><Text style={s.itemTitle}>{SPORT[x.sport]??x.sport} kupası</Text><View style={s.clubLine}><CrestView crest={x.crest??defaultCrest(x.club)} size={16}/><Text numberOfLines={1} style={s.itemSub}>{x.club}</Text></View><Text style={s.itemSub}>{month(x.week_start)}</Text></View>)}</View>
     :<Text style={s.small}>Henüz kupa yok. Haftalık kupalara katılıp finali kazan.</Text>}
    <View style={s.plank}/></View>
   <View style={s.card}><Text style={s.label}>REKORLAR</Text><View style={s.records}>{[...d.records,{key:'board',label:'Tutulan yönetim hedefi',value:d.board.met,suffix:'/'+d.board.total}].map(r=><View key={r.key} style={s.record}><Text style={s.recordValue}>{'money' in r&&r.money?money(r.value):String(r.value)+('suffix' in r?r.suffix:'')}</Text><Text style={s.small}>{r.label}</Text></View>)}</View></View>
   <View style={s.card}><Text style={s.label}>ROZET DUVARI · {d.badges.count}/{d.badges.total}</Text>
    {d.badges.top.length?<View style={s.badges}>{d.badges.top.map(b=><View key={b.code} style={[s.badge,{borderColor:b.tier==='gold'?'#f2ce7c':b.tier==='silver'?'#c9d4e0':'#d29a6a'}]}><Text style={{fontSize:22}}>{b.icon}</Text><Text numberOfLines={2} style={s.badgeText}>{b.title}</Text></View>)}</View>:<Text style={s.small}>Henüz açılmış rozet yok.</Text>}</View>
  </ScrollView>}
 </View></Modal>;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:'#061020'},
 top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:12,paddingTop:10},
 close:{minHeight:44,justifyContent:'center',width:70},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 gold:{color:GOLD,fontWeight:'800',fontSize:13},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 title:{color:'#fff',fontWeight:'900',fontSize:18},
 small:{color:'#a6bbd3',fontSize:11,lineHeight:16},
 hero:{flexDirection:'row',alignItems:'center',gap:12,padding:14,borderRadius:14,borderWidth:1,borderColor:'#806a45',backgroundColor:'#16120a'},
 shelf:{gap:10,padding:14,paddingBottom:0,borderRadius:14,borderWidth:1,borderColor:'#3b2f1d',backgroundColor:'#120e09',overflow:'hidden'},
 plank:{height:12,marginHorizontal:-14,backgroundColor:'#5a3f1f',borderTopWidth:2,borderColor:'#7d5a2e'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:10},
 item:{width:'30%',alignItems:'center',gap:3,paddingBottom:4},
 itemTitle:{color:'#fff',fontWeight:'900',fontSize:12},
 itemSub:{color:'#b9a688',fontSize:9.5,textAlign:'center'},
 clubLine:{flexDirection:'row',alignItems:'center',gap:4,maxWidth:'100%'},
 card:{gap:10,padding:14,borderRadius:14,borderWidth:1,borderColor:'#2b4668',backgroundColor:'#0d1d34'},
 records:{flexDirection:'row',flexWrap:'wrap',gap:8},
 record:{width:'48%',padding:10,borderRadius:10,backgroundColor:'#061020',gap:2},
 recordValue:{color:'#fff',fontWeight:'900',fontSize:18},
 badges:{flexDirection:'row',flexWrap:'wrap',gap:8},
 badge:{width:'22%',minHeight:78,alignItems:'center',justifyContent:'center',gap:3,borderWidth:1.5,borderRadius:12,padding:4,backgroundColor:'#061020'},
 badgeText:{color:'#f5f8ff',fontSize:9,fontWeight:'800',textAlign:'center'},
});
